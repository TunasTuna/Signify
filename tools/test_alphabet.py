"""Synthetic input and privacy boundary checks."""
import json
from pathlib import Path

import pytest
import torch

from ml.alphabet import field, normalize
from tools.validate_recording import validate


def test_letter_capture_is_separate(tmp_path):
    item = json.loads(Path("tools/fixtures/valid.json").read_text())
    item.update(sign="LETTER-A", sign_status="proposed")
    path = tmp_path / "letter.json"
    envelope = dict(format="signify-letter-check-1", letter="A", take=item)
    path.write_text(json.dumps(envelope))
    x, y = field(path)
    assert x.shape == (21, 3) and y == 0
    with pytest.raises(ValueError):
        validate(path, allow_proposed=True)
    for g in ["J", "Z", "B"]:
        path.write_text(json.dumps(dict(envelope, letter=g)))
        with pytest.raises(ValueError):
            field(path)
    del item["consent"]
    path.write_text(json.dumps(envelope))
    with pytest.raises(ValueError):
        field(path)


def test_scale_and_translation():
    x = torch.arange(63, dtype=torch.float32).reshape(1, 21, 3)
    torch.testing.assert_close(normalize(x), normalize(x * .7 + 3))
    assert torch.isfinite(normalize(torch.zeros_like(x))).all()
