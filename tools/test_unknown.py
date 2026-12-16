import numpy as np
import pytest
import torch

from ml.words.unknown import accepts, folds


def test_entire_signs_are_unseen_and_each_test_take_is_scored_once():
    labels = np.repeat(np.arange(24), 3)
    split = [np.arange(i, len(labels), 3) for i in range(3)]
    tested = []
    for excluded, targets, train, val, probes in folds(labels, split):
        assert len(excluded) == 4
        assert set(labels[probes]) == set(excluded)
        assert (targets[probes] == -1).all()
        for ids in (train, val):
            assert not set(labels[ids]) & set(excluded)
            assert set(targets[ids].tolist()) == set(range(20))
        tested.extend(probes)
    assert sorted(tested) == split[2].tolist()
    with pytest.raises(ValueError):
        list(folds(labels, split, held=5))


def test_unknown_acceptance_uses_fixed_temperature_and_inclusive_cutoff():
    logits = torch.tensor([[0., 0.], [0., .75]])
    assert accepts(logits, dict(temperature=.75, threshold=.7)) == 1
    assert accepts(logits, dict(temperature=1., threshold=.7)) == 0
    assert accepts(logits, dict(temperature=1., threshold=.5)) == 2
