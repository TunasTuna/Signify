import json
import subprocess
import sys

import pytest

from generate_fixtures import FIXTURES, example
from validate_recording import MAX_BYTES, VALIDATOR, validate


def write(tmp_path, item):
    path = tmp_path / "take.json"
    path.write_text(json.dumps(item), encoding="utf8")
    return path


def test_examples():
    VALIDATOR.check_schema(VALIDATOR.schema)
    assert json.loads((FIXTURES / "valid.json").read_text()) == example()
    validate(FIXTURES / "valid.json")
    for path in FIXTURES.glob("invalid*.json"):
        with pytest.raises(ValueError):
            validate(path)


@pytest.mark.parametrize("path,value", [
    ("format_version", 2), ("contributor_id", "real name"), ("sign", "UNKNOWN"),
    ("signer_experience", "custom"), ("consent.license_id", "MIT"),
    ("consent.agreed_at", "2026-02-31T00:00:00.000Z"), ("consent.text_version", "old"),
    ("capture.fps", 61), ("capture.fps", 20), ("capture.width", 0),
    ("capture.mirrored", 1), ("capture.version", "contact@example.com"),
    ("frames.0.t_ms", 1), ("frames.2.t_ms", 50), ("frames.1.t_ms", 0),
    ("frames.0.left_hand", []), ("frames.0.right_hand", [{}] * 22),
    ("frames.1.left_hand.0.x", -1), ("frames.1.left_hand.1.z", 10),
    ("frames.1.left_hand.1.y", float("nan")), ("frames.1.left_hand.1.y", float("inf")),
    ("frames.1.pose", [None] * 33), ("frames.1.left_hand", None),
    ("video", "blob"), ("capture.email", "text"), ("consent.age", 20),
    ("frames.2.image", "bytes"), ("frames.1.left_hand.2.name", "text"),
])
def test_bad_field(tmp_path, path, value):
    item = example()
    keys = path.split(".")
    parent = item
    for key in keys[:-1]:
        parent = parent[int(key) if key.isdigit() else key]
    parent[keys[-1]] = value
    with pytest.raises(ValueError):
        validate(write(tmp_path, item))


def test_missing_consent(tmp_path):
    item = example()
    del item["consent"]
    with pytest.raises(ValueError):
        validate(write(tmp_path, item))


def test_pose(tmp_path):
    item = example()
    for f in item["frames"]:
        f["pose"] = [dict(x=0, y=0, z=0, visibility=1) for _ in range(8)]
    validate(write(tmp_path, item))
    for f in item["frames"]:
        f["left_hand"] = None
    with pytest.raises(ValueError, match="no hands"):
        validate(write(tmp_path, item))
    item["frames"][0]["pose"][0]["visibility"] = 2
    with pytest.raises(ValueError, match="visibility"):
        validate(write(tmp_path, item))


def test_size_and_duplicate_keys(tmp_path):
    path = tmp_path / "file.json"
    for content, reason in [('{"a":1,"a":2}', "duplicate"), (" " * (MAX_BYTES + 1), "2 MB")]:
        path.write_text(content)
        with pytest.raises(ValueError, match=reason):
            validate(path)


def test_directory(tmp_path):
    command = [sys.executable, str(FIXTURES.parent / "validate_recording.py"), str(tmp_path)]
    assert subprocess.run(command).returncode != 0
    write(tmp_path, example())
    assert subprocess.run(command).returncode == 0
    (tmp_path / "bad.json").write_text("{")
    assert subprocess.run(command).returncode != 0
