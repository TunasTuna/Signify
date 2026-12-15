import numpy as np
import pytest
import torch

from ml.words.dynasl import WIDTH, evaluate, load, partition
from ml.words.audit import buffered, neighbors, overlap


def test_training_rejects_unverified_data(tmp_path):
    (tmp_path / "X_data.npy").write_bytes(b"example")
    with pytest.raises(ValueError, match="Unexpected"):
        load(tmp_path)


def test_split_drops_missing_and_duplicate_motion_across_partitions():
    labels = np.repeat([0, 1], 150)
    rows = np.zeros((len(labels), WIDTH + 136), np.float32)
    rows[:, 0] = np.arange(len(rows))
    rows[115, 0] = rows[4, 0]
    rows[270, 0] = rows[100, 0]
    train, val, test = partition(rows, labels)
    assert 0 not in train and 115 not in val and 270 not in test
    assert 4 in train and 100 in val and 120 in test
    assert len(set(train + val + test)) == 297
    with pytest.raises(ValueError, match="Missing class"):
        partition(rows[:100], labels[:100])


def test_retries_are_counted_in_unfiltered_score():
    logits = torch.zeros(3, 24)
    logits[0, 0] = logits[1, 1] = 10
    result = evaluate(logits, torch.tensor([0, 0, 1]), dict(temperature=1, threshold=.7))
    assert result["accepted"] == 2 and result["accepted_correct"] == 1
    assert result["total"] == 3 and result["correct"] == 1


def test_buffer_keeps_original_numbers_after_filtering_and_same_test_set():
    labels = np.repeat([0, 1], 150)
    rows = np.zeros((300, WIDTH), dtype=np.float32)
    rows[:, 0] = np.arange(1, 301)
    rows[4] = 0
    rows[104] = rows[42]
    split = partition(rows, labels)
    train, val, test = buffered(split, labels)
    assert test == split[2]
    for offset in (0, 150):
        assert offset + 89 in train and offset + 90 not in train
        assert offset + 100 in val and offset + 109 in val and offset + 110 not in val
        assert offset + 120 in test and offset + 149 in test
    assert (len(train), len(val), len(test)) == (179, 19, 60)


def test_nearest_training_distance_for_each_test_clip():
    x = torch.tensor([[0, 0], [20, 0], [3, 4], [19, 0], [20, 0]])
    result = neighbors(x, [0, 1], [2, 3, 4])
    assert (result["min"], result["median"], result["max"]) == (0, 1, 5)


def test_shared_frames_ignore_missing_hands():
    hands = np.array([[[0], [1]], [[0], [2]], [[1], [0]]])
    assert overlap(hands, ([0], [1], [2])) == [0, 0, 1]
