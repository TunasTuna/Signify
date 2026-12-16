# PopSign v1 pilot

[Georgia Tech's data card](https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/) licenses the isolated v1 videos under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [credit](../../ATTRIBUTION.md). The [download guide](https://signdata.cc.gatech.edu/view/guides/downloading_popsign/) offers original tar archives by category, split and sign, or batches. Preview videos have altered scale and timing. Use only the original game archives. Store everything outside the repository. Video includes recognizable people.

## Sampling plan for ASL review

Use HELLO, YES, NO, PLEASE, HAPPY, SAD, GO and FINISH. These are shared labels for greetings, responses, requests, feelings and actions. Review one-handed variants against the DynASL definitions with a fluent signer before any release. Avoid silently equating dad, mom or thankyou with different label names. Hold back WATER and HUNGRY for validation, WAIT and WHERE for testing. No withheld sign enters training. This pilot cannot certify the other 16 output words.

Use the [published signer partitions](https://signdata.cc.gatech.edu/res/doc/popsign_v1_0/popsign_v1_0_supplemental.pdf). Select the first distinct filename IDs in archive order for each word, with eight train, four validation and five test clips. Choose six distinct signers per withheld gloss where available. WATER supplied five. Abort on overlapping IDs, duplicate clips or incomplete counts. The ID is the numeric component after 4a. No link between subjects in different datasets is available.

## Reproduce

Use Python 3.11, Node 24, npm ci and the existing backend requirements. Use a separate virtual environment for the two offline extraction tools to avoid changing the browser or API dependencies. From the repo root in PowerShell:

```powershell
node tools/prepare-vision.mjs
python -m venv ../popsign/env
../popsign/env/Scripts/python.exe -m pip install mediapipe==0.10.35 opencv-contrib-python==4.11.0.86 numpy==1.26.4
python -m ml.popsign.download ../popsign
../popsign/env/Scripts/python.exe -m ml.popsign.extract ../popsign
python -m ml.popsign.train ../popsign ../dynasl
python -m pytest -q tools/test_popsign.py
```

The downloader uses bounded byte ranges within tar files, retaining only selected MP4 members. A server that ignores ranges fails closed. The manifest records source byte offsets, hashes and ID assignments. [DynASL inputs](../../docs/models/words.md) are checksum verified. No recorder submissions enter this experiment.

Extract with a fresh VIDEO HandLandmarker per clip, two hands, default thresholds and the same pinned task as the browser. Decode orientation metadata once. Fit the long edge within 960 pixels, preserve aspect ratio, leave x unflipped and keep the highest-scoring detection per SDK hand slot. Practice mirrors only the preview. No forced swap for left-dominant signers. Take timestamps from the decoder at roughly the recorder cadence, using nominal FPS only if timestamps are unavailable. The actual TypeScript encoder chooses 25 instants and returns 680 features. The mobile portrait vs webcam landscape mismatch and ambiguous handedness remain limitations.

Both systems predict all 24 words. The frozen network keeps its 0.75 temperature and 0.70 cutoff. Train the same architecture on buffered DynASL training clips and eight copies of eligible PopSign training clips per seed. Choose the epoch using combined known validation data. Fit temperature by validation cross-entropy, then use the lowest 0.01-step cutoff from 0.50 meeting 95% accepted precision on PopSign validation including unknowns, with at least five accepted. If infeasible, abstain and mark calibration failed. Freeze all five seeds before test. Include all attempts in accuracy denominators. Require coverage and motion for both systems, apply the score cutoff only to accepted counts. Inspect results.json, including accepted known counts and coverage, before interpreting unknown rejection. Never ship a reject-all result.
