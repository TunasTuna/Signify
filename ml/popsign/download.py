"""Bounded PopSign v1 game subset. Run from the project root."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import tarfile
import time
from urllib.request import Request, urlopen

URL = "https://signdata.cc.gatech.edu/data/popsign_v1_0/game"
WORDS = "hello yes no please happy sad go finish".split()
UNKNOWN = {"val": ["water", "hungry"], "test": ["wait", "where"]}
NEG_COUNT = {"water": 5, "hungry": 6, "wait": 6, "where": 6}
COUNTS = {"train": 8, "val": 4, "test": 5}


def fetch(url, start, size):
    for attempt in range(3):
        try:
            request = Request(url, headers={"Range": f"bytes={start}-{start+size-1}"})
            with urlopen(request, timeout=65) as f:
                if f.status != 206 or not f.headers["Content-Range"].startswith(f"bytes {start}-{start+size-1}/"):
                    raise ValueError("Archive server did not honor requested range")
                data = f.read(size)
                if len(data) != size:
                    raise OSError("Incomplete download")
                return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def sample(root, split, gloss, count):
    url = f"{URL}/{split}/{gloss}.tar"
    offset = 0
    seen = set()
    for _ in range(120):
        header = fetch(url, offset, 4096)
        with tarfile.open(fileobj=io.BytesIO(header), mode="r:") as tf:
            info = tf.next()
            if info is None:
                break
            if info.isdir():
                info = tf.next()
        pos = offset + info.offset_data
        offset = pos + (info.size + 511) // 512 * 512
        match = re.fullmatch(r"(?:gtsignstudy)?4a\.(\d+)-" + gloss + r"-.+\.mp4", Path(info.name).name)
        if not info.isfile() or not match or not 0 < info.size <= 25_000_000:
            raise ValueError((gloss, info.name, info.size))
        signer = match[1]
        if signer in seen:
            continue
        seen.add(signer)
        path = root / f"{split}-{gloss}-{signer}.mp4"
        if not path.exists() or path.stat().st_size != info.size:
            if shutil.disk_usage(root).free < 1_500_000_000:
                raise OSError("Insufficient disk space")
            data = fetch(url, pos, info.size)
            if data[4:8] != b"ftyp":
                raise ValueError("Invalid MP4 header")
            path.write_bytes(data)
        yield dict(split=split, gloss=gloss, signer=signer, file=path.name,
                   sha256=hashlib.sha256(path.read_bytes()).hexdigest(), start=pos, size=info.size)
        if len(seen) == count:
            return
    raise ValueError(f"Insufficient distinct IDs for {gloss}")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    root = p.parse_args().root.resolve()
    if root.is_relative_to(Path.cwd()):
        p.error("Choose a directory outside the checkout")
    root.mkdir(parents=True, exist_ok=True)
    jobs = [(split, g, count) for g in WORDS for split, count in COUNTS.items()]
    jobs += [(s, g, NEG_COUNT[g]) for s, signs in UNKNOWN.items() for g in signs]

    def run(job):
        rows = list(sample(root, *job))
        if len(rows) != job[-1]:
            raise ValueError(job)
        print(job, flush=True)
        return rows

    with ThreadPoolExecutor(4) as workers:
        rows = [r for batch in workers.map(run, jobs) for r in batch]
    (root / "manifest.json").write_text(json.dumps(rows, indent=2))


if __name__ == "__main__":
    main()
