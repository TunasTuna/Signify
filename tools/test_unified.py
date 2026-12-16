"""Small synthetic-only coverage in the existing backend CI job."""
import csv
from types import SimpleNamespace

import numpy as np
import torch

from ml.unified.data import (LETTERS, WORDS, LABELS, NONE, Sample, alphabet, examples,
                             signer_split, checksum)
from ml.unified.evaluation import augment, calibrate, metrics
from ml.unified.model import encode, export, fit, gates
from ml.unified.train import targets


def test_letter_blocks(tmp_path):
    path = tmp_path / "letters.csv"
    with path.open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["label", *range(63)])
        for n, g in enumerate("ABCDEFGHIJKLMNOPQRSTUVWXYZ"):
            for i in range(20):
                writer.writerow([g, *np.arange(i + 100*n, i + 100*n + 63)])
    rows = list(alphabet(path))
    assert set(r.label for r in rows) == set(LETTERS)
    assert len(rows) == len(LETTERS) * 18
    assert checksum(rows) == checksum(list(alphabet(path)))
    assert {s.split for s in rows} == {0, 1, 2}


def test_signed_windows(tmp_path):
    torch.set_num_threads(1)
    rng = np.random.default_rng(7)
    hands = rng.random((25, 2, 21, 3), dtype="f")
    rows = [Sample("wlasl", str(i), -1, g, hands, i) for i in range(10) for g in WORDS]
    mapping = signer_split(rows)
    assert set(mapping.values()) == {0, 1, 2}
    assert mapping == signer_split(rows)
    rows = [Sample("dynasl", str(i), 0, g, hands, i) for i, g in enumerate(WORDS)]
    rows += [Sample("alphabet", g, 0, g, hands[0, 1]) for g in LETTERS]
    raw, samples = examples(rows, 0)
    y = targets(samples)
    assert set(y.tolist()) == set(range(len(LABELS)))
    x = encode(raw)
    a = augment(torch.from_numpy(raw), ["timing", "mirror", "camera", "tracking"])
    assert a.shape == raw.shape and torch.isfinite(a).all()
    assert not a[len(rows)].any()
    net, settings = fit((x, y), (x, y), 42, epochs=2)
    other, _ = fit((x, y), (x, y), 42, epochs=2)
    assert torch.equal(net(x), other(x))
    assert settings["epoch"] in (1, 2)
    t, threshold = calibrate(net(x).detach(), y)
    report = metrics(net(x), samples, t, threshold, repeats=10)
    assert 0 <= report["macro_f1"] <= 1 and 0 <= report["ece"] <= 1
    size = export(net, tmp_path / "test.bin")
    assert size == 616132
    result = gates(.99, 1., 1., .06, size)
    assert not result["unknown"] and not result["idle"] and not result["latency"]


def test_precision_and_abstention():
    logits = torch.zeros((10, len(LABELS)))
    y = torch.full((10,), NONE)
    t, cut = calibrate(logits, y)
    assert cut > 1
    result = metrics(logits, [SimpleNamespace(target=NONE, signer=i % 3) for i in range(10)], t, cut)
    assert result["accepted"] == 0 and result["accepted_precision"] is None
    assert result["bootstrap_unit"] == "signer"
