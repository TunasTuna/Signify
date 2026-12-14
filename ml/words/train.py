"""Train and evaluate an isolated-sequence baseline on synthetic motion only."""
import argparse
import copy
import json
from pathlib import Path
import random
from tempfile import mkdtemp

import numpy as np
import torch
from torch import nn

from .features import STEPS, WIDTH, encode
from .synthetic import MOTIONS, SLOTS, generate

HIDDEN = 32
LR = .01


def split_groups(takes, seed):
    groups = sorted({item["contributor_id"] for item in takes})
    random.Random(seed).shuffle(groups)
    held = max(1, len(groups) // 5)
    parts = {"train": groups[2 * held:], "validation": groups[held:2 * held],
             "test": groups[:held]}
    splits = {}
    for name, ids in parts.items():
        subset = [t for t in takes if t["contributor_id"] in ids]
        if {t["sign"] for t in subset} != set(SLOTS):
            raise ValueError(f"{name} needs examples of all four motions")
        splits[name] = subset
    return splits


def tensors(takes):
    inputs = np.stack([encode(t) for t in takes])
    labels = [SLOTS.index(t["sign"]) for t in takes]
    return torch.from_numpy(inputs), torch.tensor(labels)


class MotionGRU(nn.Module):
    def __init__(self):
        super().__init__()
        self.gru = nn.GRU(WIDTH, HIDDEN, batch_first=True)
        self.head = nn.Linear(HIDDEN, len(MOTIONS))

    def forward(self, x):
        _, hidden = self.gru(x)
        return self.head(hidden[-1])


def metrics(actual, predicted):
    k = len(MOTIONS)
    matrix = torch.bincount(actual * k + predicted, minlength=k * k).reshape(k, k)
    hits = matrix.diag()
    f1 = 2 * hits / (matrix.sum(0) + matrix.sum(1)).clamp_min(1)
    return {"accuracy": hits.sum().item() / len(actual), "macro_f1": f1.mean().item(),
            "f1": dict(zip(MOTIONS, f1.tolist())), "confusion_matrix": matrix.tolist()}


def fit(seed, epochs):
    if epochs < 1:
        raise ValueError("epochs must be positive")
    splits = split_groups(list(generate(seed)), seed)
    x, y = tensors(splits["train"])
    val_x, val_y = tensors(splits["validation"])
    torch.manual_seed(seed)
    model = MotionGRU()
    optimizer = torch.optim.Adam(model.parameters(), lr=LR)
    loss_fn = nn.CrossEntropyLoss()
    best_loss = float("inf")
    for epoch in range(1, epochs + 1):
        model.train()
        optimizer.zero_grad()
        loss = loss_fn(model(x), y)
        loss.backward()
        optimizer.step()
        model.eval()
        with torch.no_grad():
            val_loss = loss_fn(model(val_x), val_y).item()
        if not np.isfinite(val_loss):
            raise ValueError("nonfinite validation loss")
        if val_loss < best_loss:
            best_loss = val_loss
            best_epoch = epoch
            best_state = copy.deepcopy(model.state_dict())

    model.load_state_dict(best_state)
    test_x, test_y = tensors(splits["test"])
    with torch.no_grad():
        test = metrics(test_y, model(test_x).argmax(1))
    counts = {key: {"takes": len(part), "groups": len({t["contributor_id"] for t in part})}
              for key, part in splits.items()}
    report = {
        "synthetic_only": True, "motions": list(MOTIONS), "seed": seed,
        "steps": STEPS, "features": WIDTH, "hidden": HIDDEN, "learning_rate": LR,
        "epochs": epochs, "selected_epoch": best_epoch, "validation_loss": best_loss,
        "splits": counts, "test": test, "torch": str(torch.__version__),
    }
    return best_state, report


def save_run(root, state, report):
    root.mkdir(parents=True, exist_ok=True)
    run = Path(mkdtemp(prefix="synthetic-", dir=root))
    torch.save({"state_dict": state, "report": report}, run / "synthetic-gru.pt")
    (run / "metrics.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
    return run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--synthetic", action="store_true", required=True,
                        help="use generated motion probes only")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--epochs", type=int, default=40)
    args = parser.parse_args()
    if args.epochs < 1 or not 0 <= args.seed < 2**63:
        parser.error("use positive epochs and a nonnegative 63-bit seed")
    torch.set_num_threads(1)
    state, report = fit(args.seed, args.epochs)
    run = save_run(Path("runs/words"), state, report)
    print("Synthetic motions only. These scores do not measure ASL recognition.")
    print(f"Selected epoch {report['selected_epoch']} of {args.epochs}")
    print(f"Test accuracy {report['test']['accuracy']:.1%}, "
          f"macro F1 {report['test']['macro_f1']:.3f}")
    print(f"Report and synthetic checkpoint in {run}")


if __name__ == "__main__":
    main()
