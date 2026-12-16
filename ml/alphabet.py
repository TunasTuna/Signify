"""External ASL Alphabet block study and separate local-only field evaluation."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile

import numpy as np
import torch
from torch import nn

from tools.validate_recording import MAX_BYTES, finite, parse_recording, unique

LETTERS = "ABCDEFGHIKLMNOPQRSTUVWXY"
DIGEST = "6314f5693f512d6ea193b76d2f88b0c0b62ccbb8909011839a66ad8348394685"


def blocks(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected ASL Alphabet archive")
    data = [[], [], []]
    seen = set()
    with zipfile.ZipFile(path) as archive:
        for label, g in enumerate(LETTERS):
            files = sorted((n for n in archive.namelist() if n.startswith(f"landmarks/{g}/frame_")
                            and n.endswith(".npy")), key=lambda n: int(Path(n).stem[6:]))
            for i, name in enumerate(files):
                x = np.load(io.BytesIO(archive.read(name)), allow_pickle=False).reshape(21, 3).astype("f")
                if not np.isfinite(x).all() or x.tobytes() in seen:
                    continue
                seen.add(x.tobytes())
                f = i / len(files)
                bucket = 0 if f < .6 else 1 if .65 <= f < .8 else 2 if f >= .85 else None
                if bucket is not None:
                    data[bucket].append((x, label))
    for group in data:
        x, y = zip(*group)
        if len(set(y)) != 24:
            raise ValueError("Missing letter")
        yield torch.tensor(np.stack(x)), torch.tensor(y)


def normalize(x):
    x = x - x[:, :1]
    return (x / x.norm(dim=2).amax(1, keepdim=True).clamp_min(1e-8).unsqueeze(-1)).flatten(1)


def network(width):
    return nn.Sequential(nn.Linear(63, 128), nn.ReLU(), nn.Dropout(.2), nn.Linear(128, 64),
                         nn.ReLU(), nn.Dropout(.2), nn.Linear(64, width))


def frozen():
    model = network(26)
    ckpt = torch.load("backend/model/model.pt", map_location="cpu", weights_only=True)
    assert ckpt["label_classes"] == list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    model.load_state_dict({k.removeprefix("net."): v for k, v in ckpt["model_state_dict"].items()})
    return model.eval()


def fit(train, val, seed):
    torch.manual_seed(seed)
    net = network(24)
    opt = torch.optim.AdamW(net.parameters(), lr=.003)
    x, y = train
    vx, vy = val
    weight = 1 / y.bincount()[y].float()
    best = -1
    for epoch in range(50):
        net.train()
        for ids in torch.multinomial(weight, len(y), replacement=True).split(128):
            batch = x[ids].clone()
            # Reflection, sensor noise and camera aspect variation before normalization.
            batch[:, :, 0] *= torch.where(torch.rand(len(ids), 1) < .5, -1., 1.)
            batch[:, :, 0] *= .85 + torch.rand(len(ids), 1) * .3
            batch += torch.randn_like(batch) * .0015
            opt.zero_grad()
            loss = nn.functional.cross_entropy(net(normalize(batch)), y[ids], label_smoothing=.02)
            loss.backward()
            opt.step()
        net.eval()
        with torch.no_grad():
            score = int((net(normalize(vx)).argmax(1) == vy).sum())
        if score > best:
            best, selected = score, epoch
            state = {k: v.clone() for k, v in net.state_dict().items()}
        if epoch - selected >= 7:
            break
    net.load_state_dict(state)
    return net.eval(), selected + 1


def evaluate(net, x, y, original=False):
    if original:
        y = torch.tensor([ord(LETTERS[i]) - 65 for i in y])
    mirror = x.clone()
    mirror[:, :, 0] = 1 - mirror[:, :, 0]
    results = {}
    for name, data in [("raw", x), ("mirror", mirror), ("wider", x * torch.tensor([.75, 1., 1.])),
                       ("taller", x * torch.tensor([1.33, 1., 1.]))]:
        pred = net(normalize(data)).argmax(1)
        results[name] = int((pred == y).sum())
    return results


def field(path):
    """Read a private letter export and validate the shared capture and consent schema."""
    with path.open("rb") as f:
        raw = f.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("Take too large")
    item = json.loads(raw.decode(), object_pairs_hook=unique, parse_constant=finite, parse_float=finite)
    if set(item) != {"format", "letter", "take"} or item["format"] != "signify-letter-check-1":
        raise ValueError("Expected private letter check")
    g = item["letter"]
    if not isinstance(g, str) or len(g) != 1 or g not in LETTERS:
        raise ValueError("Unsupported letter")
    take = item["take"]
    if take["sign"] != "LETTER-" + g or take["sign_status"] != "proposed":
        raise ValueError("Mismatched prompt")
    parse_recording(json.dumps(take, allow_nan=False).encode(), allow_proposed=True)
    hands = [f["right_hand"] or f["left_hand"] for f in take["frames"]]
    middle = [h for h in hands[len(hands)//4:3*len(hands)//4] if h]
    if not middle:
        raise ValueError("No central hand track")
    a = np.array([[[p[k] for k in "xyz"] for p in h] for h in middle], dtype="f")
    return np.median(a, axis=0), LETTERS.index(g)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("archive", type=Path)
    p.add_argument("out", type=Path)
    p.add_argument("--field", type=Path)
    args = p.parse_args()
    if args.out.resolve().is_relative_to(Path.cwd()):
        p.error("Use an external output directory")
    torch.set_num_threads(1)
    args.out.mkdir(parents=True, exist_ok=True)
    train, val, test = blocks(args.archive)
    old = frozen()
    candidates = [fit(train, val, seed) for seed in range(42, 47)]
    report = dict(source=DIGEST, splits=[len(g[1]) for g in [train, val, test]], signer_gate=None,
                  frozen=evaluate(old, *test, True), runs=[])
    for seed, (model, epoch) in enumerate(candidates, 42):
        report["runs"].append(dict(seed=seed, epoch=epoch, **evaluate(model, *test)))
        weights = nn.utils.parameters_to_vector(model.parameters()).detach().numpy()
        weights.astype("<f4").tofile(args.out / f"letter-{seed}.bin")
    if args.field:
        # Field takes are never concatenated with training or used to select a seed.
        rows = [field(f) for f in sorted(args.field.glob("*.json"))]
        if not rows:
            p.error("No letter checks")
        points, labels = zip(*rows)
        x, y = torch.tensor(np.stack(points)), torch.tensor(labels)
        report["field"] = dict(n=len(rows), frozen=evaluate(old, x, y, True),
                               candidate42=evaluate(candidates[0][0], x, y))
    (args.out / "letter-report.json").write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == "__main__":
    main()
