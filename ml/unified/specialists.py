"""Audit the frozen browser classifiers and strict word retrains separately."""
import json
import subprocess
from types import SimpleNamespace
import numpy as np
import torch
from torch import nn

from ml.export_letters import load
from .data import WORDS, examples
from .evaluation import calibrate, metrics
from .model import encode, fit
from .train import inputs, options


def diagnostic(val, test, labels, classes, none=-1):
    vy, ty = labels
    t, cut = calibrate(val.detach(), vy)
    rows = [SimpleNamespace(target=int(y), signer=-1) for y in ty]
    return dict(t=t, cutoff=cut, metrics=metrics(test, rows, t, cut, classes, none))


def main():
    torch.set_num_threads(1)
    args = options()
    rows, summary = inputs(args)
    external = [r for r in rows if r.split == 2 and r.source in ("wlasl", "unknown")]
    results = json.loads(subprocess.check_output(
        ["node", "--import", "tsx", "ml/unified/streams.mts"],
        input=json.dumps([r.hands.tolist() for r in external]).encode()))
    for source in ["wlasl", "unknown"]:
        pairs = [(s.label, r) for s, r in zip(external, results) if s.source == source]
        summary[source] = dict(n=len(pairs),
                               isolated_correct=sum(r["isolated"] == label for label, r in pairs),
                               isolated_accepted=sum(bool(r["isolated"]) for label, r in pairs),
                               segmented_correct=sum(r["tokens"] == [label] for label, r in pairs),
                               segmented_word=sum(any(t in WORDS for t in r["tokens"]) for label, r in pairs),
                               segmented_any=sum(bool(r["tokens"]) for label, r in pairs))
        print(source, summary[source], flush=True)

    letters = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    net = load()
    for mirror in [False, True]:
        logits, ys = [], []
        for split in [1, 2]:
            subset = [r for r in rows if r.split == split and r.source == 'alphabet']
            x = torch.tensor(np.stack([r.hands for r in subset]))
            x = x - x[:, :1]
            if mirror:
                x[..., 0] *= -1
            x /= x.norm(dim=2).amax(1, keepdim=True).clamp(min=1e-8).unsqueeze(-1)
            logits.append(net(x.flatten(1)).detach())
            ys.append(torch.tensor([letters.index(r.label) for r in subset]))
        report = diagnostic(*logits, ys, letters)
        summary[f"letter_mirror_{mirror}"] = report
        print("letter", mirror, report["metrics"]["accuracy"], flush=True)

    parts = []
    for split in range(3):
        subset = [r for r in rows if r.split == split and r.source == "dynasl"]
        x, _ = examples(subset, split)
        parts.append((encode(x[:len(subset)]), torch.tensor([WORDS.index(r.label) for r in subset])))
    (vx, vy), (tx, ty) = parts[1:]
    summary['word_retrains'] = []
    for seed in range(42, 47):
        word, config = fit(*parts[:2], seed, width=len(WORDS),
                           network=lambda: nn.Sequential(nn.Linear(680, 96), nn.ReLU(),
                                                         nn.Dropout(.3), nn.Linear(96, len(WORDS))))
        report = diagnostic(word(vx), word(tx), [vy, ty], WORDS)
        summary['word_retrains'].append(dict(config=config, seed=seed, **report))
    for k in ['accuracy', 'macro_f1', 'coverage', 'ece']:
        series = [r['metrics'][k] for r in summary['word_retrains']]
        summary[k] = [float(np.mean(series)), float(np.std(series, ddof=1))]
        print(k, summary[k])
    (args.out / "specialists.json").write_text(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
