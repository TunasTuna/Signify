import copy
import json

import numpy as np
import pytest
import torch

from ml.words.features import HAND, STEPS, WIDTH, encode
from ml.words.synthetic import generate
from ml.words.train import MotionGRU, fit, metrics, save_run, split_groups, tensors
from tools.generate_fixtures import example
from tools.validate_recording import parse_recording


def test_mirror_aspect_and_hand_location():
    take = next(generate(7))
    before = copy.deepcopy(take)
    rows = encode(take)
    assert take == before
    assert rows.shape == (STEPS, WIDTH)
    assert not rows[:, :HAND].any()
    assert rows[:, 2 * HAND - 1].all()
    # The moving wrist remains visible even though local hand shape is fixed.
    np.testing.assert_allclose(rows[0, HAND:2 * HAND], rows[-1, HAND:2 * HAND])
    assert rows[0, -3] < rows[-1, -3]
    take["capture"].update(mirrored=True, height=960)
    for frame in take["frames"]:
        for point in frame["right_hand"] + frame["pose"]:
            point["x"] = 1 - point["x"]
            point["y"] /= 2
    np.testing.assert_allclose(encode(take), rows, atol=1e-6)


def test_nulls_gaps_and_degenerate_geometry():
    take = example()
    take["frames"][1]["left_hand"] = None
    rows = encode(take)
    assert rows[0, HAND - 1] == 1 and not rows[STEPS // 2].any()
    assert not rows[:, HAND:].any()
    take["frames"][1]["left_hand"] = take["frames"][0]["left_hand"]
    take["frames"][-1]["t_ms"] = 1000
    assert not encode(take)[STEPS // 2].any()
    for frame in take["frames"]:
        frame["left_hand"] = [dict(x=0, y=0, z=0)] * 21
    with pytest.raises(ValueError, match="usable hand"):
        encode(take)
    take = next(generate(1))
    for frame in take["frames"]:
        frame["pose"][1] = frame["pose"][0]
    assert not encode(take)[:, 2 * HAND:].any()


def test_proposed_stays_excluded_even_if_listed_and_reviewed():
    take = example()
    take["sign_status"] = "proposed"
    raw = json.dumps(take).encode()
    with pytest.raises(ValueError, match="proposed"):
        parse_recording(raw)
    reviewed = parse_recording(raw, allow_proposed=True)
    with pytest.raises(ValueError, match="proposed"):
        encode(reviewed)


def test_metrics_count_mistakes_and_missed_classes():
    scores = metrics(torch.arange(4), torch.tensor([0, 1, 2, 0]))
    assert scores["accuracy"] == .75
    assert scores["macro_f1"] == pytest.approx((2 / 3 + 1 + 1) / 4)
    assert scores["confusion_matrix"][3][0] == 1


def test_group_holdout_and_checkpoint(tmp_path):
    data = list(generate(42))
    splits = split_groups(data, 42)
    ids = [{item["contributor_id"] for item in part} for part in splits.values()]
    assert sum(map(len, ids)) == len(set.union(*ids)) == 10
    reversed_splits = split_groups(data[::-1], 42)
    assert ids == [{t["contributor_id"] for t in part} for part in reversed_splits.values()]
    with pytest.raises(ValueError, match="all four"):
        split_groups(data[:4], 42)

    threads = torch.get_num_threads()
    try:
        torch.set_num_threads(1)
        with torch.random.fork_rng(devices=[]):
            state, report = fit(seed=42, epochs=40)
            run = save_run(tmp_path, state, report)
            saved = torch.load(run / "synthetic-gru.pt", weights_only=True)
            assert saved["report"] == json.loads((run / "metrics.json").read_text())
            assert report["synthetic_only"] and "contributor_id" not in json.dumps(report)
            assert 1 <= report["selected_epoch"] <= 40
            model = MotionGRU()
            model.load_state_dict(saved["state_dict"])
            model.eval()
            x, y = tensors(splits["test"])
            with torch.no_grad():
                predictions = model(x).argmax(1)
            assert metrics(y, predictions) == report["test"]
            assert report["test"]["accuracy"] > .25
    finally:
        torch.set_num_threads(threads)
