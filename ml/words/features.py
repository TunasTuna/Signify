"""Convert validated v1 frames to time-aligned, body-relative features."""
import numpy as np

STEPS = 24
HAND = 21 * 3 + 1  # wrist-relative xyz, present
POSE = 8 * 4 + 1   # shoulder-relative xyz and visibility, present
WRIST = 3          # torso-relative xy, present (hand and torso z origins differ)
WIDTH = 2 * HAND + POSE + 2 * WRIST
EPS = 1e-6


def _xyz(points, capture):
    xyz = np.array([[p["x"], p["y"], p["z"]] for p in points], dtype=float)
    if capture["mirrored"]:
        xyz[:, 0] = 1 - xyz[:, 0]  # The recorder already assigned anatomical sides.
    xyz[:, 1] *= capture["height"] / capture["width"]
    return xyz


def _frame(frame, capture):
    row = np.zeros(WIDTH, dtype=np.float32)
    pose = frame["pose"]
    torso = row[2 * HAND:2 * HAND + POSE]
    if pose:
        body = _xyz(pose, capture)
        center = body[:2].mean(axis=0)
        span = np.linalg.norm(body[0] - body[1])
        if span > EPS:
            joints = torso[:-1].reshape(8, 4)
            joints[:, :3] = (body - center) / span
            joints[:, 3] = [p["visibility"] for p in pose]
            torso[-1] = 1

    wrists = row[-2 * WRIST:].reshape(2, WRIST)
    for side, key in enumerate(("left_hand", "right_hand")):
        if not frame[key]:
            continue
        hand = _xyz(frame[key], capture)
        shape = hand - hand[0]
        scale = np.linalg.norm(shape, axis=1).max()
        if scale <= EPS:
            continue
        block = row[side * HAND:(side + 1) * HAND]
        block[:-1] = (shape / scale).ravel()
        block[-1] = 1
        if torso[-1]:
            wrists[side, :2] = (hand[0, :2] - center[:2]) / span
            wrists[side, -1] = 1
    return row


def encode(take):
    if take.get("sign_status", "approved") != "approved":
        raise ValueError("proposed recordings excluded from training")
    frames = take["frames"]
    times = np.array([f["t_ms"] for f in frames])
    grid = np.linspace(0, times[-1], STEPS)
    # Nearest observations preserve nulls without inventing movement across gaps.
    distance = np.abs(grid[:, None] - times)
    rows = np.zeros((STEPS, WIDTH), dtype=np.float32)
    for i, j in enumerate(distance.argmin(axis=1)):
        if distance[i, j] <= 250:  # half a frame interval at the v1 minimum of 2 Hz
            rows[i] = _frame(frames[j], take["capture"])
    if not rows[:, [HAND - 1, 2 * HAND - 1]].any():
        raise ValueError("no usable hand after resampling")
    return rows
