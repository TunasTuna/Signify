"""Synthetic tests. No recordings or external downloads in CI."""
import pytest
import torch

from ml.popsign.download import COUNTS, UNKNOWN, WORDS, NEG_COUNT
from ml.popsign.train import calibrate, check, metrics


def test_disjoint_and_complete():
    rows = []
    for k, (split, count) in enumerate(COUNTS.items()):
        for g in WORDS + UNKNOWN.get(split, []):
            for i in range(count if g in WORDS else NEG_COUNT[g]):
                key = str(10*k + i)
                rows.append(dict(split=split, signer=key, gloss=g,
                                 sha256=str(len(rows)), file=f"{split}-{g}-{key}.mp4"))
    assert check(rows) == dict(train=8, val=6, test=6)
    with pytest.raises(ValueError):
        check(rows[:-1])
    rows[-1].update(signer="0", file="test-where-0.mp4")
    with pytest.raises(ValueError, match="leakage"):
        check(rows)


def test_calibration_and_all_attempt_denominators():
    logits = torch.tensor([[8., 0., 1.]] * 7)
    ok = torch.tensor([True]*6 + [False])
    y = torch.tensor([0]*5 + [-1, 0])
    t, cut = calibrate(logits, y, ok)
    assert cut is None
    assert metrics(logits, y, ok, t, cut)["precision"] is None
    out = metrics(logits, y, ok, 1., .7)
    assert out["known"] == 6 and out["top1"] == out["top3"] == 5
    assert out["accepted_unknown"] == 1
    assert calibrate(logits[:5], y[:5], ok[:5])[1] == .5
