"""Run validation ablations, freeze settings and evaluate five seeds."""
import json
import numpy as np
import torch

from .data import examples, LABELS
from .model import encode, features, fit, export, probe
from .evaluation import augment, calibrate, metrics
from .train import options, inputs, targets, assess, gate_report, baseline


def augmented(raw, groups):
    return torch.cat([features(augment(chunk, groups, 77 + i))
                      for i, chunk in enumerate(torch.from_numpy(raw).split(128))])


def main():
    torch.set_num_threads(1)
    args = options()
    rows, summary = inputs(args)
    raw, tr = examples(rows, 0)
    vx, va = examples(rows, 1)
    train, val = encode(raw), encode(vx)
    del vx
    y, vy = targets(tr), targets(va)
    # Give the small independent-signer pool representation within each class.
    extra = torch.tensor([i for i, s in enumerate(tr) if s.source in ('wlasl', 'unknown')] * 8)
    ids = torch.cat((torch.arange(len(y)), extra))
    labels = y[ids].repeat(2)

    def bank(groups):
        second = augmented(raw, groups) if groups else train
        return torch.cat((train[ids], second[ids]))

    best, selected, sweep = -1, [], {}
    for group in ['control', 'camera', 'timing', 'tracking', 'mirror']:
        trial = selected + ([group] if group != 'control' else [])
        _, config = fit((bank(trial), labels), (val, vy), 42)
        score = config['validation_f1']
        sweep[group] = score
        print('validation', trial, score, flush=True)
        if score > best:
            selected, best = trial, score
    x = bank(selected)
    del raw
    summary.update(augmentation=selected, sweep=sweep, seeds=list(range(42, 47)),
                   target_precision=.95, training_windows=len(labels))
    candidates = []
    for seed in summary['seeds']:
        net, config = fit((x, labels), (val, vy), seed)
        t, cut = calibrate(net(val).detach(), vy)
        config.update(seed=seed, temperature=t, threshold=cut)
        print(config, flush=True)
        candidates.append((net, config))

    raw, te = examples(rows, 2)
    test = encode(raw)
    ref = baseline(rows)
    summary['letter_reference'] = ref
    summary['source_recall'] = probe((x, [tr[i] for i in ids.tolist()] * 2), (val, va), (test, te))
    reports = []
    for net, config in candidates:
        seed, t, cut = (config[k] for k in ('seed', 'temperature', 'threshold'))
        logits = net(test).detach()
        size = export(net, args.out / f'candidate-{seed}.bin')
        result = assess(net, (test, te), cut, t)
        report = dict(config=config, size=size, counts=result, gates=gate_report(result, ref, size),
                      before=metrics(logits, te, 1., .70), calibrated=metrics(logits, te, t, cut))
        for name in sorted({r.source for r in te}):
            subset = [i for i, r in enumerate(te) if r.source == name]
            report[name] = metrics(logits[subset], [te[i] for i in subset], t, cut)
        if seed == 42:
            score, pred = (logits / t).softmax(1).max(1)
            errors = sorted([i for i, r in enumerate(te) if pred[i] != r.target],
                            key=lambda i: -float(score[i]))
            records = [dict(key=te[i].key, source=te[i].source, actual=te[i].label,
                            predicted=LABELS[pred[i]], confidence=float(score[i])) for i in errors]
            (args.out / 'errors.json').write_text(json.dumps(records, indent=2))
            np.save(args.out / 'errors.npy', raw[errors])
        print(seed, result, flush=True)
        reports.append(report)
    stats = {}
    for name in ['calibrated', 'alphabet', 'dynasl', 'wlasl', 'unknown', 'negative']:
        stats[name] = {}
        for key in ['accuracy', 'macro_f1', 'coverage', 'ece']:
            a = [r[name][key] for r in reports]
            stats[name][key] = dict(mean=np.mean(a), sd=np.std(a, ddof=1))
    summary['stats'] = stats
    (args.out / 'program.json').write_text(json.dumps(dict(summary=summary, runs=reports), indent=2))


if __name__ == '__main__':
    main()
