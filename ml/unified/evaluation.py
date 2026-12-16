"""Validation-only calibration and held-out reports."""
from collections import Counter

import numpy as np
import torch

from .data import LABELS, NONE


def calibrate(logits, y, target=.95):
    temperatures = [.5, .625, .75, .875, 1., 1.25, 1.5, 2., 2.5, 3.]
    temperature = min(temperatures, key=lambda t: torch.nn.functional.cross_entropy(logits / t, y).item())
    score, pred = (logits / temperature).softmax(1).max(1)
    for threshold in np.arange(50, 101) / 100:
        ids = (score >= threshold) & (pred != NONE)
        if ids.any() and (pred[ids] == y[ids]).double().mean() >= target:
            return temperature, float(threshold)
    return temperature, 1.01  # abstain if no feasible operating point


def rates(cm):
    support = cm.sum(-1)
    counts = cm.sum(-2)
    tp = np.diagonal(cm, axis1=-2, axis2=-1)
    f1 = 2 * tp / np.maximum(1, support + counts)
    return (tp / np.maximum(1, counts), tp / np.maximum(1, support),
            f1.sum(-1) / np.maximum(1, (support > 0).sum(-1)))


def metrics(logits, rows, temperature, cutoff, names=LABELS, abstain=NONE, repeats=500):
    y = np.array([r.target for r in rows])
    conf, pred = (logits.detach() / temperature).softmax(1).max(1)
    conf, pred = conf.numpy(), pred.numpy()
    correct = y == pred
    keep = (pred != abstain) & (conf >= cutoff)
    bins, ece = [], 0.
    for b in range(10):
        idx = np.minimum((conf * 10).astype(int), 9) == b
        if idx.any():
            a, c = correct[idx].mean(), float(conf[idx].mean())
            bins.append(dict(bin=b, count=int(idx.sum()), accuracy=a, confidence=c))
            ece += idx.mean() * abs(a - c)
    w = len(names)
    cm = np.bincount(y * w + pred, minlength=w*w).reshape(w, w)
    precision, recall, macro = rates(cm)
    # Cluster by signer if possible, otherwise bootstrap original sample indices.
    rng = np.random.default_rng(100)
    groups = np.array([s.signer for s in rows])
    ids = np.unique(groups)
    if len(ids) >= 2 and (ids >= 0).all():
        grouped = np.stack([np.bincount((y * w + pred)[groups == i], minlength=w*w) for i in ids])
        draws = rng.multinomial(len(ids), np.full(len(ids), 1 / len(ids)), size=repeats) @ grouped
        unit = 'signer'
    else:
        draws = rng.multinomial(len(rows), cm.flatten() / len(rows), size=repeats)
        unit = 'window'
    sampled = draws.reshape(-1, w, w)
    ci = lambda x: np.percentile(x, [2.5, 97.5]).tolist()
    pairs = Counter((names[i], names[j]) for i, j in zip(y, pred) if i != j)
    return dict(n=len(y), accuracy=correct.mean(), macro_f1=macro, ece=ece,
                accuracy_ci=ci(sampled.trace(axis1=1, axis2=2) / draws.sum(1)),
                f1_ci=ci(rates(sampled)[-1]), bootstrap_unit=unit,
                coverage=keep.mean(), accepted=int(keep.sum()),
                accepted_precision=correct[keep].mean() if keep.any() else None,
                reliability=bins, confusions=pairs.most_common(10),
                classes={name: dict(n=int(cm[i].sum()), precision=precision[i], recall=recall[i])
                         for i, name in enumerate(names) if cm[i].sum() or cm[:, i].sum()})


def augment(x, groups, seed=77):
    """Apply camera and temporal perturbations to training windows only."""
    gen = torch.Generator().manual_seed(seed)

    def random(*size):
        return torch.rand(size, generator=gen)

    x = x.clone()
    n = len(x)
    if 'timing' in groups:
        scale = .8 + .4 * random(n, 1)
        time = ((torch.arange(25) - 12) * scale + 12 + random(n, 1) * 4 - 2).round().long()
        dropped = random(n, 25) < .06
        time = torch.where(dropped, time.roll(1, 1), time)
        time[:, 0] = 0
        x = x[torch.arange(n)[:, None], time.clamp(0, 24)]
    visible = x.abs().sum((-1, -2), keepdim=True) > 0
    if 'camera' in groups:
        theta = (random(n) - .5) * np.pi / 6
        cos, sin = theta.cos(), theta.sin()
        shift = (random(n, 1, 1, 1, 2) - .5) * .08
        shear = (random(n) - .5) * .06
        mat = torch.stack([cos, -sin + shear, sin, cos], 1).reshape(n, 2, 2)
        size = .9 + .2 * random(n, 1, 1, 1, 1)
        x[..., :2] = (torch.bmm(x[..., :2].reshape(n, -1, 2) - .5, mat)
                      .reshape(n, 25, 2, 21, 2) * size * (.93 + .14 * random(n, 1, 1, 1, 2)) + shift + .5)
        x[..., 2:] *= size
    if 'tracking' in groups:
        x += .0015 * torch.randn(x.shape, generator=gen)
        visible &= random(n, 25, 2, 1, 1) > .04
    x *= visible
    if 'mirror' in groups:
        mirrored = x.flip(2)
        mirrored[..., 0] = (1 - mirrored[..., 0]) * visible.flip(2).squeeze(-1)
        x = torch.where(random(n, 1, 1, 1, 1) < .5, mirrored, x)
    return x
