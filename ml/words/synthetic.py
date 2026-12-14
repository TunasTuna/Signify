"""Arithmetic motion probes. The four vocabulary slots have no linguistic meaning."""
import json
import random

from tools.generate_fixtures import example
from tools.validate_recording import parse_recording, vocabulary

MOTIONS = ("x-increasing", "x-decreasing", "y-increasing", "y-decreasing")
SLOTS = vocabulary["enum"][:len(MOTIONS)]


def generate(seed):
    rng = random.Random(seed)
    for group in range(10):
        cx = rng.uniform(.45, .55)
        cy = rng.uniform(.3, .4)
        span = rng.uniform(.2, .3)
        mirrored = group % 2 == 1

        def point(x, y):
            return dict(x=1 - x if mirrored else x, y=y, z=0.)

        for label, sign in enumerate(SLOTS):
            item = example()
            item["contributor_id"] = f"00000000-0000-4000-8000-{group + 1:012d}"
            item["sign"] = sign
            item["sign_status"] = "approved"
            item["capture"]["mirrored"] = mirrored
            frames = []
            for t in range(12):
                d = (t / 11 - .5) * span * (-1 if label % 2 else 1)
                x = cx + rng.uniform(-.008, .008) + (d if label < 2 else 0)
                y = cy + .12 + rng.uniform(-.008, .008) + (d if label >= 2 else 0)
                hand = [point(x + i % 5 * .01, y - i // 5 * .02) for i in range(21)]
                body = [(cx + span / 2, cy), (cx - span / 2, cy),
                        (cx + span, cy + .16), (cx - span, cy + .16),
                        (cx + span, cy + .25), (x, y),
                        (cx + span / 2, cy + .4), (cx - span / 2, cy + .4)]
                pose = [dict(**point(px, py), visibility=1.) for px, py in body]
                frames.append(dict(t_ms=t * 100, left_hand=None, right_hand=hand, pose=pose))
            item["frames"] = frames
            yield parse_recording(json.dumps(item).encode("utf8"))
