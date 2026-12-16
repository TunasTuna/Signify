"""Private experiment. No copy-to-production option."""
import argparse
import collections
import json
from pathlib import Path

import numpy as np
import torch

from ml.export_letters import load
from .data import LABELS, LETTERS, NONE, alphabet, checksum, dynasl, examples, wlasl
from .model import encode, export, fit, gates, probe


def options():
    p = argparse.ArgumentParser()
    p.add_argument("--wlasl", type=Path, required=True)
    p.add_argument("--dynasl", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument("--letters-csv", type=Path)
    source.add_argument("--letters-zip", type=Path)
    args = p.parse_args()
    if args.out.resolve().is_relative_to(Path.cwd().resolve()):
        p.error("Store non-commercial outputs outside the repository")
    args.out.mkdir(parents=True, exist_ok=True)
    return args


def inputs(args):
    rows = list(wlasl(args.wlasl)) + list(alphabet(args.letters_csv or args.letters_zip)) + list(dynasl(args.dynasl))
    summary = dict(sha256=checksum(rows), counts=dict(collections.Counter(
        f"{r.split}/{r.source}" for r in rows)), labels=LABELS)
    for i in range(3):
        subset = [r for r in rows if r.split == i and r.source == "wlasl"]
        if len({s.label for s in subset}) != 24:
            raise ValueError(f"WLASL split {i} lacks a target word")
        summary[f"signers_{i}"] = sorted({s.signer for s in subset})
    print(summary, flush=True)
    return rows, summary


def targets(samples):
    return torch.tensor([s.target for s in samples])


def baseline(rows):
    subset = [r for r in rows if r.source == "alphabet" and r.split == 2]
    x = torch.tensor(np.stack([s.hands for s in subset]))
    x = x - x[:, :1]
    x /= x.norm(dim=2).amax(1, keepdim=True).clamp(min=1e-8).unsqueeze(-1)
    pred = load()(x.flatten(1)).argmax(1)
    return sum(chr(65 + int(p)) == r.label for p, r in zip(pred, subset)) / len(subset)


def assess(net, pair, threshold, temperature):
    x, samples = pair
    score, pred = (net(x) / temperature).softmax(1).max(1)
    y = targets(samples)
    result = {}
    for source in ["alphabet", "dynasl", "wlasl", "unknown", "negative"]:
        ids = [i for i, r in enumerate(samples) if r.source == source]
        known = (pred[ids] >= len(LETTERS)) & (pred[ids] < NONE) & (score[ids] >= threshold)
        result[source] = dict(n=len(ids), correct=int((pred[ids] == y[ids]).sum()),
                              accepted_words=int(known.sum()))
    return result


def gate_report(metrics, ref, size):
    def ratio(source, key="correct"):
        m = metrics[source]
        return m[key] / m["n"] if m["n"] else None
    return gates(ratio("alphabet"), ref, ratio("dynasl"), ratio("unknown", "accepted_words"), size)


def main():
    torch.set_num_threads(1)
    args = options()
    rows, summary = inputs(args)
    pairs = []
    for split in range(3):
        x, samples = examples(rows, split)
        pairs.append((encode(x), samples))
        del x
    net, config = fit(*[(x, targets(r)) for x, r in pairs[:2]], 42)
    size = export(net, args.out / "candidate.bin")
    scores = assess(net, pairs[2], .70, 1.)
    reference = baseline(rows)
    report = dict(data=summary, seed=42, model=config, size=size, threshold=.70, temperature=1.,
                  scores=scores, reference=reference, gates=gate_report(scores, reference, size),
                  source_recall=probe(*pairs))
    (args.out / "report.json").write_text(json.dumps(report, indent=2))
    print(report, flush=True)


if __name__ == "__main__":
    main()
