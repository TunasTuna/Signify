# Signify sequence format v1

One UTF-8 JSON object represents one isolated sign. Use [Draft 2020-12](sequence.schema.json) with the adjacent [vocabulary](vocabulary.json) registered locally by its $id. The example-domain identifiers are names only. Never fetch schemas. Reject unknown keys at every depth, duplicate keys, nonfinite numbers and files over 2,000,000 bytes. No media, free text or face points.

| Field | Meaning and reason |
| --- | --- |
| format_version | Integer 1 selects this interpretation. Increment on incompatible changes. |
| sign | English gloss chosen by the signer. Approved labels must match the [vocabulary](vocabulary.json) exactly. Proposed labels follow the restricted spelling below. |
| sign_status | Optional `"approved"` or `"proposed"`. Omission means `"approved"` so existing v1 files retain the vocabulary check. New downloads always include this field. This describes the label only. Consent, review and release decisions are separate. |
| contributor_id | Lowercase random UUIDv4 per visit, shared by takes in memory. Groups repeats for review and helps withdrawal. Different sessions can still belong to the same person. |
| consent | text_version and license_id identify the displayed draft and proposed terms. agreed_at is the agreement instant in UTC ISO 8601 with milliseconds, e.g. 2026-01-02T03:04:05.000Z. This is provenance, not proof of permission to publish. See [decisions](DECISIONS.md). |
| signer_experience | Optional native, fluent, learning or prefer_not_to_say for coverage review. Omit if skipped. |
| capture | fps is observed mean sample rate in Hz, package and version identify the tracker for reproducibility. width and height are source pixels for aspect correction. mirrored describes input pixels for reconstruction. |
| frames | Ordered samples preserve motion and missing detections. t_ms is integer elapsed milliseconds from the first retained sample. |

## Proposed words

The vocabulary enum is the only source of approved labels. Typing a listed gloss selects the standard path. For a new word, the recorder exports e.g. `"sign": "3D-PRINT", "sign_status": "proposed"`. The recorder capitalizes ASCII letters. Both recorder and validator enforce the schema's proposedWord rule, 1–32 characters matching `^[A-Z0-9]+(-[A-Z0-9]+)*$`. No whitespace, punctuation other than single internal hyphens, notes or personal information. A spelling check cannot identify every name.

The standard validator rejects every proposed file. The review flag permits explicitly proposed files alongside standard ones. It does not relax timing, size, metadata, consent or frame checks. An unknown label with absent or approved status fails in both modes. A proposal is never training-ready, even if the word later enters the vocabulary. See [review and approval](REVIEW.md).

## Geometry

Use raw normalized MediaPipe image landmarks. Top left is (0, 0), x grows right in image widths and y down in image heights. Smaller z is closer. Hand z is relative to its wrist and pose z to the hip midpoint, approximately in image-width units. Allow x and y from −0.5 to 1.5 for offscreen estimates and z from −5 to 5. Reject outliers instead of clipping. Do not store world coordinates.

Each left_hand and right_hand is null when missing or an ordered array of 21 {x,y,z} points (wrist 0, thumb 1–4, index 5–8, middle 9–12, ring 13–16, little 17–20). Pose is null or exactly eight {x,y,z,visibility} points with visibility in [0,1]. In order these are MediaPipe indices **11,12,13,14,15,16,23,24** (left/right shoulders, elbows, wrists, hips). Discard all other indices immediately.

Sides refer to the signer. [Tasks Hand Landmarker](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/python/vision/hand_landmarker.py) labels unflipped inputs anatomically. Legacy Hands has a different convention. Use raw camera pixels (mirrored=false). A selfie-style CSS preview never changes the labels. For horizontally flipped input (mirrored=true), exchange Left/Right labels and adjacent pose pairs once when assigning slots. Preserve x. Treat unknown sides as missing and keep the strongest detection for a duplicate side. Training can undo a pixel flip with x → 1−x if mirrored, without swapping slots again. Verify with a known left-hand motion when changing tracker versions.

Later, correct aspect ratio, center each hand on its wrist and scale by maximum wrist distance. Center pose at the shoulder midpoint and divide by shoulder span. Mask missing or degenerate samples. Preserve original wrist trajectories relative to the torso for location-sensitive signs. Never normalize during collection.

## Timing and quality

Trim only empty edges and rebase to zero. Keep 3–300 frames within 10 seconds with strictly increasing times. Compute fps as 1000 × (count−1) / last t_ms, rounded to two decimals. Require 2–60 Hz within 0.01 Hz of the measured rate. At most 25% of frames may have all three tracks null. Require a hand somewhere. Reviewers still check coverage and meaning. A typical take is three seconds.

The existing letter API remains separate. Never POST a sequence to it.

## Validate a take locally

Use Python 3.11 in a virtual environment from the repository root.

```sh
python -m pip install -r backend/requirements-dev.txt
python tools/generate_fixtures.py
python tools/validate_recording.py tools/fixtures/valid.json
python tools/validate_recording.py path/to/private-folder
python tools/validate_recording.py --allow-proposed path/to/signify-proposed-1.json
python -m pytest -q tools
```

Directories are checked recursively for *.json. An invalid file or empty folder returns nonzero. Review mode identifies proposals as `PROPOSED (review only)`. A successful exit in this mode must never be used as a training filter. The synthetic fixtures folder deliberately contains two failures. Keep real takes outside the checkout. File paths appear in local output so avoid publishing logs.
