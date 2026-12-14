"""Deterministic arithmetic only. No input files, cameras or people."""
import json
from pathlib import Path

FIXTURES = Path(__file__).parent / "fixtures"


def example():
    frames = []
    for t in range(3):
        hand = [dict(x=(i + t) / 32, y=i / 32, z=0) for i in range(21)]
        frames.append(dict(t_ms=t * 100, left_hand=hand, right_hand=None, pose=None))
    return dict(format_version=1, sign="HELLO",
                contributor_id="00000000-0000-4000-8000-000000000001",
                consent=dict(text_version="draft-1", license_id="CC-BY-4.0",
                             agreed_at="2026-01-02T03:04:05.000Z"),
                capture=dict(fps=10, package="@mediapipe/tasks-vision", version="0.10.35",
                             width=640, height=480, mirrored=False), frames=frames)


if __name__ == "__main__":
    FIXTURES.mkdir(exist_ok=True)
    for name in ("valid", "invalid-sign", "invalid-time"):
        data = example()
        if name == "invalid-sign":
            data["sign"] = "UNKNOWN"
        if name == "invalid-time":
            data["frames"][1]["t_ms"] = 0
        (FIXTURES / f"{name}.json").write_text(
            json.dumps(data, separators=(",", ":")) + "\n", encoding="utf8")
