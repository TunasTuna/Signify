"""Replay previously extracted test clips through the actual TypeScript decision logic."""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np


def hand(data):
    return [dict(x=float(x), y=float(y), z=float(z)) for x, y, z in data] if data.any() else None


def run(root):
    clips = []
    metadata = json.loads(Path('src/words/dynasl.json').read_text())['labels']
    if (root / 'X_data.npy').exists():
        from ml.words.dynasl import load, partition
        x, y, labels = load(root)
        ids = partition(x, y)[2]
        raw = np.load(root / 'X_data.npy', mmap_mode='r', allow_pickle=False)
        for i in ids:
            track = raw[i, :, 92:218].reshape(25, 2, 21, 3)
            frames = [dict(t_ms=j*80, left_hand=hand(l), right_hand=hand(r), pose=None)
                      for j, (l, r) in enumerate(track)]
            clips.append(dict(label=labels[y[i]], frames=frames))
        return compare(clips)

    for row in json.loads((root / "manifest.json").read_text()):
        if row["split"] != "test" or row["gloss"].upper() not in metadata:
            continue
        with np.load((root / row["file"]).with_suffix(".npz"), allow_pickle=False) as d:
            frames = [dict(t_ms=int(t), left_hand=hand(l), right_hand=hand(r), pose=None)
                      for t, (l, r) in zip(d["t"], d["hands"])]
        clips.append(dict(label=row["gloss"].upper(), frames=frames))
    compare(clips)


def compare(clips):
    if not clips:
        raise ValueError("No known test signs")
    subprocess.run(["node", "--import", "tsx", "ml/compare.mts"],
                   input=json.dumps(clips).encode(), check=True)


if __name__ == "__main__":
    run(Path(sys.argv[1]))
