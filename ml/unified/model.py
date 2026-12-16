"""Temporal classifier over five ordered bins of a 25-frame window."""
from copy import deepcopy

import torch
from torch import nn

from .data import LABELS


def features(x):
    # Same slots and absence convention as src/words/features.ts.
    wrist = x[..., :1, :]
    shape = x - wrist
    scale = torch.linalg.vector_norm(shape, dim=-1).amax(-1, keepdim=True)
    seen = (scale >= .001).float()
    shape = shape.flatten(-2) / scale.clamp(min=.001) * seen
    pos = (2 * wrist.squeeze(-2)[..., :2] - 1) * seen
    mean = pos.sum(1, keepdim=True) / seen.sum(1, keepdim=True).clamp(min=1)
    data = torch.cat([shape, pos, (pos - mean) * 2 * seen, seen], -1)
    return data.reshape(-1, 5, 5, 136).mean(2).flatten(1)


def encode(x):
    return torch.cat([features(t) for t in torch.from_numpy(x).split(128)])


def model():
    return nn.Sequential(nn.Linear(680, 192), nn.ReLU(), nn.Dropout(.3),
                         nn.Linear(192, 96), nn.ReLU(), nn.Dropout(.2),
                         nn.Linear(96, len(LABELS)))


def macro(y, pred, width=len(LABELS)):
    cm = torch.bincount(y * width + pred, minlength=width**2).view(width, width)
    support = cm.sum(1)
    score = 2 * cm.diag() / (support + cm.sum(0)).clamp(min=1)
    return score[support > 0].mean().item()


def fit(train, val, seed, epochs=45, patience=8, network=model, width=len(LABELS)):
    torch.manual_seed(seed)
    x, y = train
    vx, vy = val
    net = network()
    opt = torch.optim.AdamW(net.parameters(), lr=.002)
    loss = nn.CrossEntropyLoss(label_smoothing=.025)
    weights = 1 / y.bincount()[y].float()
    best = -1.
    for epoch in range(1, epochs + 1):
        net.train()
        ids = torch.multinomial(weights, min(5000, len(y)), replacement=True)
        for idx in ids.split(128):
            opt.zero_grad()
            err = loss(net(x[idx]), y[idx])
            err.backward()
            opt.step()
        net.eval()
        with torch.no_grad():
            score = macro(vy, net(vx).argmax(1), width)
        if score > best:
            best, selected, state = score, epoch, deepcopy(net.state_dict())
        if epoch - selected >= patience:
            break
    net.load_state_dict(state)
    return net.eval(), dict(epoch=selected, validation_f1=best)


def probe(train, val, test):
    # Source prediction is a diagnostic. The full task confounds label and source.
    def inputs(pair):
        x, rows = pair
        labels = ["alphabet", "dynasl", "wlasl"]
        ids = [i for i, s in enumerate(rows) if s.source in labels]
        return x[ids], torch.tensor([labels.index(rows[i].source) for i in ids])
    net, _ = fit(inputs(train), inputs(val), 42, epochs=12, width=3,
                 network=lambda: nn.Sequential(nn.Linear(680, 32), nn.ReLU(), nn.Linear(32, 3)))
    x, y = inputs(test)
    pred = net(x).argmax(1)
    return {k: float((pred[y == i] == i).float().mean())
            for i, k in enumerate(["alphabet", "dynasl", "wlasl"]) if (y == i).any()}


def export(net, path):
    weights = torch.cat([v.detach().flatten() for v in net.parameters()])
    path.write_bytes(weights.numpy().astype("<f4").tobytes())
    return path.stat().st_size


def gates(letters, reference, words, unknown, size, idle=None, latency=None):
    # Missing evidence fails closed. Do not substitute simulated idle for field results.
    return dict(letters=letters >= reference - .01, words=words >= 666 / 714,
                unknown=unknown is not None and unknown <= .05, size=size < 1_000_000,
                idle=idle is not None and idle < 1, latency=latency is not None and latency < 10)
