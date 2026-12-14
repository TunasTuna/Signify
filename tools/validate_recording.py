"""Offline v1 validation. Never echo submitted values in diagnostics."""
import argparse
import json
import math
from datetime import datetime
from pathlib import Path

from jsonschema import Draft202012Validator

DATA = Path(__file__).resolve().parents[1] / "docs" / "data"
MAX_BYTES = 2_000_000
schema = json.loads((DATA / "sequence.schema.json").read_text(encoding="utf8"))
vocabulary = json.loads((DATA / "vocabulary.json").read_text(encoding="utf8"))
# Inline the one local reference. No remote resolution is needed.
schema["properties"]["sign"] = vocabulary
VALIDATOR = Draft202012Validator(schema)


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate property")
    return result


def finite(value):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError("nonfinite number")
    return number


def validate(path):
    with path.open("rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("file exceeds 2 MB")
    item = json.loads(raw.decode("utf8"), object_pairs_hook=unique,
                      parse_constant=finite, parse_float=finite)
    error = next(VALIDATOR.iter_errors(item), None)
    if error:
        field = ".".join(map(str, error.absolute_path)) or "recording"
        raise ValueError(f"{field} failed {error.validator}")
    try:
        datetime.fromisoformat(item["consent"]["agreed_at"])
    except ValueError:
        raise ValueError("invalid consent date") from None
    frames = item["frames"]
    times = [frame["t_ms"] for frame in frames]
    if times[0] != 0 or any(a >= b for a, b in zip(times, times[1:])):
        raise ValueError("times must start at zero and strictly increase")
    fps = 1000 * (len(times) - 1) / times[-1]
    if not 2 <= fps <= 60 or abs(fps - item["capture"]["fps"]) > 0.010001:
        raise ValueError("implausible or inconsistent fps")
    hands = [f["left_hand"] or f["right_hand"] for f in frames]
    if not any(hands):
        raise ValueError("no hands")
    if sum(not hand and not f["pose"] for hand, f in zip(hands, frames)) * 4 > len(frames):
        raise ValueError("more than 25% empty frames")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    target = parser.parse_args().path
    paths = sorted(target.rglob("*.json")) if target.is_dir() else [target]
    if not paths:
        parser.error("no JSON files found")
    failed = False
    for path in paths:
        try:
            if path.is_symlink() or not path.is_file():
                raise ValueError("expected a regular file")
            validate(path)
            print(f"OK {path}")
        except (OSError, ValueError, RecursionError, OverflowError) as exc:
            failed = True
            reason = str(exc) if type(exc) is ValueError else "unreadable or malformed JSON"
            print(f"INVALID {path}: {reason}")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
