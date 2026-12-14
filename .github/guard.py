"""Inspect the proposed merge tree, including files ignored by the working copy."""
import os
from pathlib import Path
import subprocess
import sys

MODEL = "backend/model/model.pt"
REQUIRED = {"backend/main.py", "backend/predict.py", MODEL, "CONTRACT.md"}


def git(*args):
    return subprocess.check_output(["git", *args])


def violations(base, head="HEAD"):
    changed = set(git("diff", "--no-renames", "--name-only", "-z", base, head).split(b"\0"))
    missing = REQUIRED.copy()
    for entry in git("ls-tree", "-rlz", head).split(b"\0"):
        if not entry:
            continue
        meta, raw = entry.split(b"\t", 1)
        mode, _, _, size = meta.split()
        name = os.fsdecode(raw)
        parts = name.lower().split("/")
        if mode in (b"100644", b"100755"):
            missing.discard(name)
        if mode == b"160000" or ".gitmodules" in parts or ".git" in parts:
            yield f"Nested repository or submodule: {name!r}"
        if parts[0] == "web" and len(parts) > 1:
            yield f"Unexpected WEB directory: {name!r}"
        if raw in changed:
            if name.lower().endswith((".csv", ".zip")):
                yield f"Dataset file: {name!r}"
            if size.isdigit() and int(size) > 5_000_000 and name != MODEL:
                yield f"File exceeds 5 MB: {name!r}"
    for path in sorted(missing):
        yield f"Missing required file: {path}"
    for root, dirs, _ in os.walk("."):
        if ".git" in dirs:
            dirs.remove(".git")
            if Path(root) != Path("."):
                yield f"Nested .git directory in {root!r}"


if __name__ == "__main__":
    base = os.environ.get("BASE") or "HEAD^"
    if not base.strip("0"):
        base = subprocess.check_output(["git", "mktree"], input=b"").decode().strip()
    problems = list(violations(base))
    if problems:
        sys.exit("\n".join(problems))
