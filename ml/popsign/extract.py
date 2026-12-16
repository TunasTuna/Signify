"""Extract unflipped MediaPipe video tracks at the recorder's nominal cadence."""
import argparse
import hashlib
import json
from pathlib import Path
import time

import cv2
import mediapipe as mp
import numpy as np

TASK = Path(".cache/signify/hand_landmarker.task")
DIGEST = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"


def extract(path):
    # New tracker per clip so video tracking never crosses a split boundary.
    opts = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(TASK)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO, num_hands=2)
    capture = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 2])
    if not capture.isOpened():
        raise ValueError(path)
    rotation = int(capture.get(cv2.CAP_PROP_ORIENTATION_META))
    capture.set(cv2.CAP_PROP_ORIENTATION_AUTO, 0)
    fps = capture.get(cv2.CAP_PROP_FPS)
    stamps, tracks = [], []
    try:
        with mp.tasks.vision.HandLandmarker.create_from_options(opts) as tracker:
            while capture.grab():
                t = round(capture.get(cv2.CAP_PROP_POS_MSEC))
                if t <= 0:
                    t = round((capture.get(cv2.CAP_PROP_POS_FRAMES) - 1) * 1000 / fps)
                if stamps and t < stamps[-1] + 60:
                    continue
                ok, frame = capture.retrieve()
                if not ok:
                    raise ValueError("Undecodable frame")
                if rotation:
                    frame = cv2.rotate(frame, {90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180,
                                               270: cv2.ROTATE_90_COUNTERCLOCKWISE}[rotation % 360])
                height, width = frame.shape[:2]
                # Uniform scaling, no crop or stretch. CSS mirrors the preview only.
                ratio = min(1., 960 / max(height, width))
                frame = cv2.resize(frame, (round(width * ratio), round(height * ratio)))
                image = mp.Image(image_format=mp.ImageFormat.SRGB,
                                 data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                result = tracker.detect_for_video(image, t)
                hands = np.zeros((2, 21, 3), dtype="f")
                scores = [-1., -1.]
                for labels, points in zip(result.handedness, result.hand_landmarks):
                    side = ["Left", "Right"].index(labels[0].category_name)
                    if labels[0].score > scores[side]:
                        hands[side] = [[p.x, p.y, p.z] for p in points]
                        scores[side] = labels[0].score
                tracks.append(hands)
                stamps.append(t)
    finally:
        capture.release()
    if not tracks:
        raise ValueError("No decoded frames")
    np.savez_compressed(path.with_suffix(".npz"), t=np.array(stamps) - stamps[0],
                        hands=tracks, dimensions=[width, height], rotation=rotation,
                        sha256=hashlib.sha256(path.read_bytes()).hexdigest())


def main():
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--watch", action="store_true")
    args = p.parse_args()
    if args.root.resolve().is_relative_to(Path.cwd()):
        p.error("Keep the data outside the repo")
    if mp.__version__ != "0.10.35" or hashlib.sha256(TASK.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Install the pinned tracker and verify assets")
    cv2.setNumThreads(1)
    manifest = args.root / "manifest.json"
    while True:
        done = manifest.exists()
        paths = ([args.root / r["file"] for r in json.loads(manifest.read_text())] if done
                 else sorted(args.root.glob("*-*-*.mp4")))
        for path in paths:
            if not path.with_suffix(".npz").exists() and (done or time.time()-path.stat().st_mtime > 2):
                extract(path)
                print(path.stem, flush=True)
        if done or not args.watch:
            return
        time.sleep(3)


if __name__ == "__main__":
    main()
