"""Compare the frozen 24-output checkpoint with PopSign-assisted retrains."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import torch
from torch import nn

from ml.words import dynasl
from ml.words.audit import buffered
from .download import COUNTS, WORDS, UNKNOWN, NEG_COUNT


def check(rows):
    seen, owners = set(), {}
    groups = collections.Counter()
    for row in rows:
        s, g, key = row["split"], row["gloss"], row["signer"]
        if row["sha256"] in seen or owners.setdefault(key, s) != s:
            raise ValueError("Repeated clip or signer leakage")
        if row["file"] != f"{s}-{g}-{key}.mp4" or not key.isdigit():
            raise ValueError("Inconsistent identity")
        seen.add(row["sha256"])
        groups[s, g] += 1
    expected = {(s, g): count for s, count in COUNTS.items() for g in WORDS}
    expected.update({(s, g): NEG_COUNT[g] for s, gs in UNKNOWN.items() for g in gs})
    if groups != expected or len({r["file"] for r in rows}) != len(rows):
        raise ValueError("Incomplete pilot or repeated signer within class")
    return collections.Counter(owners.values())


def dataset(root):
    rows = json.loads((root / "manifest.json").read_text())
    counts = check(rows)
    clips, geometry = [], collections.Counter()
    for row in rows:
        with np.load((root / row["file"]).with_suffix(".npz"), allow_pickle=False) as data:
            t, h = data["t"], data["hands"]
            if (str(data["sha256"]) != row["sha256"] or h.shape != (len(t), 2, 21, 3)
                    or not np.isfinite(h).all() or (np.diff(t) <= 0).any()):
                raise ValueError("Unexpected track")
            geometry[str((data["dimensions"].tolist(), int(data["rotation"])))] += 1
            clips.append(dict(t=t.tolist(), hands=h.tolist()))
    result = subprocess.check_output(["node", "--import", "tsx", "ml/popsign/encode.mts"],
                                     input=json.dumps(clips).encode())
    encoded = json.loads(result)
    x = torch.tensor([r["input"] for r in encoded])
    eligible = torch.tensor([r["eligible"] for r in encoded])
    return rows, x, eligible, counts, geometry


def frozen():
    meta = json.loads(Path("src/words/dynasl.json").read_text())
    net = nn.Sequential(nn.Linear(680, 96), nn.ReLU(), nn.Linear(96, 24))
    raw = torch.from_numpy(np.fromfile("src/words/dynasl.bin", dtype="<f4"))
    nn.utils.vector_to_parameters(raw, net.parameters())
    return net.eval(), meta


def calibrate(logits, y, eligible):
    valid = (y >= 0) & eligible
    if not valid.any():
        raise ValueError("No tracked validation words")
    temp = min([.5, .75, 1., 1.25, 1.5, 2., 2.5, 3.],
               key=lambda t: nn.functional.cross_entropy(logits[valid] / t, y[valid]).item())
    score, pred = (logits / temp).softmax(1).max(1)
    for i in range(50, 101):
        keep = eligible & (score >= i / 100)
        if keep.sum() >= 5 and (pred[keep] == y[keep]).double().mean() >= .95:
            return temp, i / 100
    return temp, None


def metrics(logits, y, eligible, temp, threshold):
    probs = (logits / temp).softmax(1)
    top = probs.topk(3).indices
    known = y >= 0
    correct = (top[:, 0] == y) & eligible
    accept = eligible & (probs.max(1).values >= (threshold if threshold is not None else 2))
    hits = (correct & accept).sum().item()
    return dict(known=int(known.sum()), unknown=int((~known).sum()),
                eligible_known=int((known & eligible).sum()), top1=int(correct.sum()),
                top3=int(((top == y[:, None]).any(1) & eligible).sum()),
                accepted_known=int((accept & known).sum()), accepted_correct=hits,
                accepted_unknown=int((accept & ~known).sum()),
                precision=hits / int(accept.sum()) if accept.any() else None)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("dynasl", type=Path)
    args = p.parse_args()
    if args.root.resolve().is_relative_to(Path.cwd()):
        p.error("Keep artifacts outside the checkout")
    torch.set_num_threads(1)
    records, x, ok, counts, geometry = dataset(args.root)
    base, meta = frozen()
    data, target, labels = dynasl.load(args.dynasl)
    assert labels == meta["labels"]
    train, val, _ = buffered(dynasl.partition(data, target), target)
    y = torch.tensor([labels.index(r["gloss"].upper()) if r["gloss"] in WORDS else -1 for r in records])
    tr, va, te = [torch.tensor([r["split"] == s for r in records]) for s in COUNTS]
    use = tr & ok
    # Extra copies give the small smartphone subset influence within the 24-class fit.
    dx = torch.tensor(data[:, :680])
    dy = torch.tensor(target, dtype=torch.long)
    xx = torch.cat([dx[train], x[use].repeat(8, 1), dx[val], x[va & ok & (y >= 0)]])
    yy = torch.cat([dy[train], y[use].repeat(8), dy[val], y[va & ok & (y >= 0)]])
    cut = len(train) + 8 * int(use.sum())
    models = []
    for seed in range(42, 47):
        net, config = dynasl.fit(xx, yy, list(range(cut)), list(range(cut, len(yy))), seed=seed)
        pred = net(x[va]).detach()
        t, c = calibrate(pred, y[va], ok[va])
        models.append((net, dict(seed=seed, epoch=config["epoch"], temperature=t, threshold=c,
                                 validation=metrics(pred, y[va], ok[va], t, c))))
    # No model choices after this point. Count every test clip including tracker failures.
    summary = dict(signers=counts, geometry=geometry, training_eligible=int(use.sum()),
                   inputs=hashlib.sha256((args.root / "manifest.json").read_bytes() + x.numpy().tobytes()).hexdigest(),
                   shipped=metrics(base(x[te]), y[te], ok[te], meta["temperature"], meta["threshold"]), runs=[])
    for net, run in models:
        run["test"] = metrics(net(x[te]), y[te], ok[te], run["temperature"], run["threshold"])
        summary["runs"].append(run)
        np.array(nn.utils.parameters_to_vector(net.parameters()).detach().tolist(),
                 dtype="<f4").tofile(args.root / f"pilot-{run['seed']}.bin")
    (args.root / "results.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
