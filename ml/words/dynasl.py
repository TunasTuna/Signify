"""Train the browser word classifier. Run from the repo root after npm ci."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import torch
from torch import nn

FILES = {
    "X_data.npy": "5db278be48c547daec606daff9e9d525b4255cdcbf105c9172bd060e29634678",
    "y_labels.npy": "210c8bd1b3674872dfbf7154f1330f50454fef57af71fb2652c2be0c469d6f1e",
}
WIDTH = 680
HIDDEN = 96
SEED = 42


def load(root, *, view="original"):
    for name, expected in FILES.items():
        with (root / name).open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise ValueError(f"Unexpected {name}. Use the original DynASL-24 v1 files.")
    x = np.load(root / "X_data.npy", mmap_mode="r", allow_pickle=False)
    labels, y = np.unique(np.load(root / "y_labels.npy", allow_pickle=False), return_inverse=True)
    # 92 pose values, two 21x3 hands, then engineered features. Use hands alone.
    result = subprocess.run(["node", "--import", "tsx", "ml/words/encode.mts", view],
                            input=x[:, :, 92:218].tobytes(), stdout=subprocess.PIPE, check=True)
    rows = np.frombuffer(result.stdout, dtype="<f4").reshape(len(y), WIDTH + 136)
    return rows, y, [label.upper() for label in labels]


def partition(rows, y):
    # The source has one performer. Hold out contiguous recording numbers
    # within each class. Drop unusable rows and repeated encoded clips globally.
    buckets = [[], [], []]
    seen = set()
    for label in np.unique(y):
        for number, i in enumerate(np.flatnonzero(y == label)):
            features = rows[i, :WIDTH]
            key = hashlib.sha256(features.tobytes()).digest()
            if not features.any() or key in seen:
                continue
            seen.add(key)
            buckets[0 if number < 100 else 1 if number < 120 else 2].append(i)
    if any(len(set(y[ids])) != len(np.unique(y)) for ids in buckets):
        raise ValueError("Missing class in split")
    return buckets


def fit(x, y, train, val, *, classes=24, seed=SEED):
    torch.manual_seed(seed)
    model = nn.Sequential(nn.Linear(x.shape[1], HIDDEN), nn.ReLU(),
                          nn.Dropout(.3), nn.Linear(HIDDEN, classes))
    optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
    loss_fn = nn.CrossEntropyLoss()
    best = float("inf")
    for epoch in range(50):
        model.train()
        for ids in torch.tensor(train)[torch.randperm(len(train))].split(128):
            optimizer.zero_grad()
            loss = loss_fn(model(x[ids]), y[ids])
            loss.backward()
            optimizer.step()
        model.eval()
        with torch.no_grad():
            loss = loss_fn(model(x[val]), y[val]).item()
        if loss < best:
            best, selected = loss, epoch + 1
            state = {k: v.clone() for k, v in model.state_dict().items()}
    model.load_state_dict(state)
    logits = model(x[val]).detach()
    temperature = min([.75, 1., 1.25, 1.5, 2., 2.5, 3.],
                      key=lambda t: loss_fn(logits / t, y[val]).item())
    # Look for at least 95% correct on accepted validation clips.
    probs, pred = (logits / temperature).softmax(1).max(1)
    threshold = .95
    for cutoff in (.70, .75, .80, .85, .90, .95):
        keep = probs >= cutoff
        if keep.any() and (pred[keep] == y[val][keep]).float().mean() >= .95:
            threshold = cutoff
            break
    return model, dict(epoch=selected, temperature=temperature, threshold=threshold)


def evaluate(logits, y, settings):
    confidence, pred = (logits / settings["temperature"]).softmax(1).max(1)
    keep = confidence >= settings["threshold"]
    correct = pred == y
    matrix = torch.bincount(y * 24 + pred, minlength=24**2).reshape(24, 24)
    f1 = 2 * matrix.diag() / (matrix.sum(0) + matrix.sum(1)).clamp_min(1)
    return dict(total=len(y), correct=int(correct.sum()), macro_f1=f1.mean().item(),
                accepted=int(keep.sum()), accepted_correct=int((keep & correct).sum()),
                confusion=matrix.tolist(), **settings)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--out", type=Path, default=Path("runs/dynasl"))
    args = parser.parse_args()
    torch.set_num_threads(1)
    rows, labels, names = load(args.folder)
    train, val, test = partition(rows, labels)
    y = torch.tensor(labels, dtype=torch.long)
    args.out.mkdir(parents=True, exist_ok=True)
    report = dict(labels=names, splits=list(map(len, (train, val, test))), seed=SEED)
    print(report, flush=True)
    for name, data in [("middle", rows[:, WIDTH:]), ("sequence", rows[:, :WIDTH])]:
        x = torch.tensor(data)
        model, settings = fit(x, y, train, val)
        with torch.no_grad():
            report[name] = evaluate(model(x[test]), y[test], settings)
        print(name, {k: v for k, v in report[name].items() if k != "confusion"}, flush=True)
        if name == "sequence":
            weights = torch.cat([v.flatten() for v in model.state_dict().values()])
            (args.out / "dynasl.bin").write_bytes(weights.numpy().astype("<f4").tobytes())
            metadata = dict(labels=names, hidden=HIDDEN, **settings)
            (args.out / "dynasl.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf8")
    (args.out / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
