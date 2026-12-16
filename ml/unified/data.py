"""Private training inputs. Partition originals before deriving any windows."""
import csv
from dataclasses import dataclass
import hashlib
import io
import json
from pathlib import Path
import string
import zipfile

import numpy as np

from ml.words.audit import buffered
from ml.words.dynasl import load, partition

LETTERS = [x for x in string.ascii_uppercase if x not in "JZ"]
WORDS = json.loads(Path("src/words/dynasl.json").read_text())["labels"]
LABELS = LETTERS + WORDS + ["NONE"]
NONE = len(LABELS) - 1
NEG = "drink computer before chair clothes who candy cousin deaf thin walk year".upper().split()


@dataclass
class Sample:
    source: str
    key: str
    split: int
    label: str
    hands: np.ndarray
    signer: int = -1

    @property
    def target(self):
        return LABELS.index(self.label) if self.label in LABELS else NONE


def alphabet(path):
    groups = {x: [] for x in LETTERS}
    if path.suffix.lower() == ".zip":
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                p = Path(name)
                if p.suffix == ".npy" and p.parent.name in groups:
                    points = np.load(io.BytesIO(archive.read(name)), allow_pickle=False)
                    groups[p.parent.name].append((int(p.stem.split("_")[-1]), points))
    else:
        with path.open(encoding="utf-8-sig", newline="") as f:
            for i, row in enumerate(csv.DictReader(f)):
                label = row.pop("label").upper()
                if label in groups:
                    groups[label].append((i, np.array(list(row.values()), dtype="f")))
    seen = set()
    for g, items in groups.items():
        if len(items) < 10:
            raise ValueError(f"Too few ordered letter samples for {g}")
        for i, (n, points) in enumerate(sorted(items, key=lambda a: a[0])):
            x = points.astype("f").reshape(21, 3)
            if not np.isfinite(x).all() or not np.ptp(x):
                raise ValueError("Invalid letter landmarks")
            if x.tobytes() in seen:
                continue
            seen.add(x.tobytes())
            fraction = i / len(items)
            split = 0 if fraction < .6 else 1 if .65 <= fraction < .8 else 2 if fraction >= .85 else -1
            if split >= 0:
                yield Sample("alphabet", f"{g}-{n}", split, g, x)


def dynasl(root):
    rows, y, names = load(root)
    assert names == WORDS
    data = np.load(root / "X_data.npy", mmap_mode="r", allow_pickle=False)
    for split, ids in enumerate(buffered(partition(rows, y), y)):
        for i in ids:
            yield Sample("dynasl", str(i), split, names[y[i]], data[i, :, 92:218].reshape(25, 2, 21, 3))


def signer_split(rows):
    # Optimize label coverage using metadata alone. Never inspect model outputs.
    people = sorted({s.signer for s in rows})
    if len(people) < 3:
        raise ValueError("Need at least three WLASL signers")
    counts = np.zeros((len(people), len(WORDS + NEG)), dtype=int)
    for s in rows:
        counts[people.index(s.signer), (WORDS + NEG).index(s.label)] += 1
    rng = np.random.default_rng(192)
    best = np.inf
    for _ in range(4000):
        fold = rng.permutation(np.arange(len(people))) % 5
        fold = np.minimum(fold, 2)
        split = np.array([2, 1, 0])[fold]
        sizes = np.stack([counts[split == i].sum(0) for i in range(3)])
        known = sizes[:, :len(WORDS)]
        loss = (known == 0).sum() * 100 + (known[0] < 2).sum() * 30
        loss += np.abs(known - np.outer([.6, .2, .2], known.sum(0))).mean()
        if loss < best:
            best, mapping = loss, dict(zip(people, split.tolist()))
    return mapping


def wlasl(root):
    rows, seen = [], set()
    for entry in json.loads((root / "labels.json").read_bytes()):
        label = entry["gloss"].upper()
        if label == "THANK YOU":
            label = "THANKS"
        if label not in WORDS + NEG:
            continue
        for inst in entry["instances"]:
            key, signer = inst["video_id"], inst["signer_id"]
            path = root / "hands" / (key + ".npy")
            if not path.exists() or signer < 0:
                continue
            x = np.load(path, allow_pickle=False)
            if x.shape[1:] != (2, 21, 3) or not np.isfinite(x).all():
                raise ValueError(key)
            if x.tobytes() in seen:
                continue
            seen.add(x.tobytes())
            rows.append(Sample("wlasl", key, -1, label, x, signer))
    mapping = signer_split(rows)
    for s in rows:
        s.split = mapping[s.signer]
        if s.label in NEG:
            if NEG.index(s.label) // 4 != s.split:
                continue
            s.source = "unknown"
        yield s


def checksum(rows):
    h = hashlib.sha256()
    for s in rows:
        h.update(json.dumps([s.source, s.key, s.split, s.label, s.signer]).encode())
        h.update(s.hands.tobytes())
    return h.hexdigest()


def window(s, rng):
    x = s.hands
    if x.ndim == 2:
        out = np.zeros((25, 2, 21, 3), dtype="f")
        time = np.linspace(0, 1, 25) ** rng.uniform(.8, 1.2)
        out[:, 1] = (x + time[:, None, None] * rng.normal(0, .008, (1, 3))
                     + rng.normal(0, .001, (25, 21, 3)))
        return out
    return x[np.rint(np.linspace(0, len(x) - 1, 25)).astype(int)].astype("f")


def examples(rows, split, seed=123):
    rng = np.random.default_rng(seed)
    samples = [s for s in rows if s.split == split]
    x = [window(s, rng) for s in samples]
    # Derive negatives within their parent partition. Never reuse withheld glosses.
    for i, sample in enumerate(samples.copy()):
        if sample.source != "dynasl" or i % 4 != 0:
            continue
        clip = x[i].copy()
        mode = (i // 4) % 6
        if mode == 0:
            clip[:] = 0
        elif mode == 1:
            clip[:18] = 0
        elif mode == 2:
            clip[7:] = 0
        elif mode in (3, 4):
            clip = np.repeat(clip[:5] if mode == 3 else clip[-5:], 5, axis=0)
        else:
            clip = clip[rng.permutation(25)]
        samples.append(Sample("negative", sample.key, split, "NONE", clip))
        x.append(clip)
    return np.stack(x), samples
