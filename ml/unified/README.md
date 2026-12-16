# Private unified-model experiment

This code never loads recorder files. Keep all datasets, intermediate landmarks, checkpoints and replays outside the checkout. The public build contains only the existing specialists. Never redistribute experimental outputs under the repository license.

## Inputs and reproduction

Read the [WLASL terms](https://github.com/dxli94/WLASL/blob/master/start_kit/C-UDA-1.0.pdf) and the [official repository](https://github.com/dxli94/WLASL) first. Proceed only if you accept the agreement for the intended noncommercial computational use. Credit Dongxu Li, Cristian Rodriguez, Xin Yu and Hongdong Li, *Word-level Deep Sign Language Recognition from Video*, WACV 2020. Use the official v0.3 annotations with [Voxel51's video mirror](https://huggingface.co/datasets/Voxel51/WLASL). The private extractor fetches only selected clips, uses temporary video files and stores raw two-hand coordinates. Python MediaPipe and OpenCV are isolated preparation tools for decoding and tracking. They add no site or API dependencies.

Use the two verified [DynASL files](../../docs/models/words.md) in ../dynasl. Download [Boris Graudt's public ASL Alphabet Hand Landmarks](https://www.kaggle.com/datasets/borisgraudt/asl-alphabet-hand-landmarks) (listed CC0) to ../wlasl/abc.zip. Alternatively pass --letters-csv PATH instead of --letters-zip, with label and 63 ordered xyz columns, in capture order. Letter provenance is separate from WLASL.

From the repo root, with Node 24 and Python 3.11 and the backend requirements installed, run these commands in PowerShell. The acceptance flag records your choice for this invocation only.

```powershell
npm ci
node tools/prepare-vision.mjs
New-Item -ItemType Directory -Force ../wlasl
curl.exe -fSL https://raw.githubusercontent.com/dxli94/WLASL/master/start_kit/WLASL_v0.3.json -o ../wlasl/labels.json
curl.exe -fSL https://huggingface.co/api/datasets/Voxel51/WLASL -o ../wlasl/voxel.json
python -m venv ../wlasl/env
../wlasl/env/Scripts/python.exe -m pip install mediapipe==0.10.21 opencv-contrib-python==4.11.0.86 numpy==1.26.4
../wlasl/env/Scripts/python.exe ml/unified/prepare.py ../wlasl --accepted-cuda
python -m ml.unified.train --wlasl ../wlasl --letters-zip ../wlasl/abc.zip --dynasl ../dynasl --out ../wlasl/base
```

Review missing downloads and compare the sample digest. The mirror may change. Model training uses official signer IDs and video IDs. The only gloss alias is THANK YOU → THANKS, pending ASL advisor review. J and Z are excluded. The classifier sees 24 static letters, 24 isolated words and NONE. It averages each five-frame bin while retaining order and uses two hidden layers. No pose or face coordinates enter the model.

## Seed 42 baseline, private run

SHA-256 of ordered examples and assignments was `552ee1c1cd358cefaac5a072c77ec7fd8acfabcd49fa42d347b0169ba64904f7`. Letter frames are ordered per class with gaps. WLASL signers are disjoint between folds. DynASL uses the buffered split from the [audit](../../docs/models/words.md). All figures below use held-out examples. These are isolated windows, before live segmentation.

| Source | Train / validation / test | Top-1 correct |
| --- | --- | --- |
| Alphabet excluding J/Z | 5829 / 1457 / 1442 | 1341/1442 |
| DynASL, single signer | 2121 / 239 / 714 | 669/714 |
| WLASL known words | 108 / 41 / 54 | 37/54 |
| WLASL unknown words | 30 / 11 / 13 | 4/13 falsely accepted as words at 0.70 |

The frozen letter MLP got 322/1442 on these raw frames. This unusually weak external baseline can reflect mirroring or other domain differences. It is not the original model's validation set. The strict retrained DynASL reference got 666/714. The private model uses 616,132 bytes. The unknown-word gate failed and the idle and latency gates require separate evidence. Only 23/54 known WLASL examples cleared the word threshold. Source-probe recall was 100% for letters, 95.2% for DynASL and 77.8% for WLASL. Label and source are confounded. Do not promote this model or claim it is source invariant.
