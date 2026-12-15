"""Measure false accepts when entire sign classes are missing from training."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from .audit import buffered
from .dynasl import WIDTH, fit, load, partition


def folds(labels, split, held=4):
    classes = np.unique(labels)
    if not 0 < held < len(classes) or len(classes) % held:
        raise ValueError("Use equal nonempty groups with at least one known class")
    train, val, test = map(np.asarray, split)
    for excluded in np.split(classes, len(classes) // held):
        known = np.setdiff1d(classes, excluded)
        # Keep an invalid sentinel for all excluded rows. Never give the
        # classifier an output for those labels, even during validation.
        mapped = np.full(len(labels), -1, dtype=np.int64)
        for i, label in enumerate(known):
            mapped[labels == label] = i
        yield (excluded, torch.from_numpy(mapped), train[mapped[train] >= 0],
               val[mapped[val] >= 0], test[mapped[test] < 0])


def accepts(logits, settings):
    scores = (logits / settings["temperature"]).softmax(1).amax(1)
    return int((scores >= settings["threshold"]).sum())


def run(root):
    rows, labels, names = load(root)
    settings = json.loads(Path("src/words/dynasl.json").read_text(encoding="utf8"))
    if names != settings["labels"]:
        raise ValueError("Class order differs from the deployed labels")
    x = torch.tensor(rows[:, :WIDTH])
    groups = buffered(partition(rows, labels), labels)
    results = []
    for excluded, y, train, val, unknown in folds(labels, groups):
        model, _ = fit(x, y, train, val, classes=len(names) - len(excluded))
        # Only checkpoint selection uses the known validation set. Keep the
        # deployed temperature and threshold fixed for all six comparisons.
        with torch.no_grad():
            count = accepts(model(x[unknown]), settings)
        results.append(dict(held_out=[names[i] for i in excluded], train=len(train),
                            validation=len(val), total=len(unknown), accepted=count))
    total = sum(r["total"] for r in results)
    accepted = sum(r["accepted"] for r in results)
    return dict(folds=results, total=total, accepted=accepted, rate=accepted / total,
                threshold=settings["threshold"], temperature=settings["temperature"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    print(json.dumps(run(args.folder), indent=2))
