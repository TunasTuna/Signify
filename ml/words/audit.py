"""Reproduce the blocked evaluation and repeat it with two ten-take gaps."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch

from .dynasl import WIDTH, evaluate, fit, load, partition


def buffered(split, labels):
    # Preserve original sequence numbers even when an earlier take was dropped.
    numbers = np.empty(len(labels), dtype=int)
    for label in np.unique(labels):
        numbers[labels == label] = np.arange(1, 1 + np.count_nonzero(labels == label))
    train, val, test = split
    result = ([i for i in train if numbers[i] <= 90],
              [i for i in val if 101 <= numbers[i] <= 110], test)
    if any(set(labels[ids]) != set(labels) for ids in result):
        raise ValueError("Missing class after buffering")
    return result


def neighbors(x, train, test):
    # Distances in the actual classifier space, with no scaling fit on test data.
    d = torch.cdist(x[test].double(), x[train].double()).amin(dim=1).numpy()
    return dict(zip(("min", "p05", "median", "p95", "max"),
                    np.percentile(d, [0, 5, 50, 95, 100]).tolist()))


def overlap(hands, groups):
    # Hash nonempty raw frames, before temporal pooling. Ignore all-zero padding.
    frames = [{hashlib.sha256(f.tobytes()).digest() for i in group for f in hands[i] if f.any()}
              for group in groups]
    return [len(frames[a] & frames[b]) for a, b in [(0, 1), (1, 2), (0, 2)]]


def run(root):
    rows, labels, _ = load(root)
    hands = np.load(root / "X_data.npy", mmap_mode="r", allow_pickle=False)[:, :, 92:218]
    split = partition(rows, labels)
    y = torch.tensor(labels, dtype=torch.long)
    x = torch.tensor(rows[:, :WIDTH])
    views = {}
    for view in ("mirrored", "corrected"):
        other, other_labels, _ = load(root, view=view)
        if not np.array_equal(labels, other_labels):
            raise ValueError("Label order changed")
        views[view] = torch.tensor(other[split[2], :WIDTH])
    report = {}
    for name, groups in [("original", split), ("buffered", buffered(split, labels))]:
        train, val, test = groups
        model, settings = fit(x, y, train, val)
        with torch.no_grad():
            logits = model(x[test])
            metrics = evaluate(logits, y[test], settings)
            metrics.pop("confusion")
            metrics["splits"] = list(map(len, groups))
            metrics["shared_frames_train_val_val_test_train_test"] = overlap(hands, groups)
            metrics["nearest"] = neighbors(x, train, test)
            for view, inputs in views.items():
                pred = model(inputs).argmax(1)
                metrics[view] = dict(correct=int((pred == y[test]).sum()),
                                     agreement=int((pred == logits.argmax(1)).sum()))
        report[name] = metrics
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    print(json.dumps(run(args.folder), indent=2))
