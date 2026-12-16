"""Private WLASL preparation. Only after reading and accepting C-UDA."""
import argparse
import base64
import concurrent.futures
import json
from pathlib import Path
import tempfile
import urllib.request

import cv2
import mediapipe as mp
import numpy as np

REV = '3cf8daaac08088798f539d62fa511028bf5e6fd0'
NEGATIVE = 'drink computer before chair clothes who candy cousin deaf thin walk year'.split()


def extract(path, task):
    video = cv2.VideoCapture(str(path))
    frames = []
    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_buffer=task),
        running_mode=mp.tasks.vision.RunningMode.VIDEO, num_hands=2)
    try:
        with mp.tasks.vision.HandLandmarker.create_from_options(options) as tracker:
            while len(frames) < 250:
                ok, frame = video.read()
                if not ok:
                    break
                image = mp.Image(image_format=mp.ImageFormat.SRGB,
                                 data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                result = tracker.detect_for_video(image, 40 * len(frames))
                hands = np.zeros((2, 21, 3), dtype=np.float32)
                scores = [-1., -1.]
                for label, points in zip(result.handedness, result.hand_landmarks):
                    side = int(label[0].category_name == 'Right')
                    if label[0].score > scores[side]:
                        scores[side] = label[0].score
                        hands[side] = [[p.x, p.y, p.z] for p in points]
                frames.append(hands)
    finally:
        video.release()
    if not frames:
        raise ValueError('unreadable clip')
    return np.stack(frames)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('--accepted-cuda', action='store_true', required=True)
    root = parser.parse_args().root
    if root.resolve().is_relative_to(Path.cwd().resolve()):
        parser.error('Use a private folder outside the repository')
    out = root / 'hands'
    out.mkdir(exist_ok=True)
    task = base64.b64decode(Path('.cache/signify/hand_landmarker.txt').read_bytes())
    paths = {Path(s['rfilename']).stem: s['rfilename']
             for s in json.loads((root / 'voxel.json').read_text())['siblings']
             if s['rfilename'].endswith('.mp4')}
    labels = json.loads(Path('src/words/dynasl.json').read_text())['labels']
    jobs = []
    for row in json.loads((root / 'labels.json').read_bytes()):
        g = row['gloss']
        if g.upper() in labels or g in NEGATIVE or g == 'thank you':
            jobs.extend(i['video_id'] for i in row['instances'] if i['video_id'] in paths)

    def prepare(key):
        dest = out / (key + '.npy')
        if dest.exists():
            return
        url = f'https://huggingface.co/datasets/Voxel51/WLASL/resolve/{REV}/' + paths[key]
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            path = Path(tmp) / 'clip.mp4'
            for _ in range(3):
                try:
                    with urllib.request.urlopen(url, timeout=25) as stream:
                        path.write_bytes(stream.read())
                    np.save(dest, extract(path, task))
                    return
                except Exception as e:
                    error = str(e)
            print('Skipped', key, error, flush=True)

    cv2.setNumThreads(1)
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for n, _ in enumerate(pool.map(prepare, jobs)):
            if n % 20 == 0:
                print(n + 1, '/', len(jobs), flush=True)


if __name__ == '__main__':
    main()
