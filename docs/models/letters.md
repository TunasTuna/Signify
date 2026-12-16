# Static letter study

The production checkpoint stays unchanged. J and Z require motion and are unsupported. A static prediction cannot establish that either movement occurred.

## Evidence

[Boris Graudt's ASL Alphabet Hand Landmarks](https://www.kaggle.com/datasets/borisgraudt/asl-alphabet-hand-landmarks) supplies the external archive. The script pins its SHA-256. We used 24 static letters, removed exact duplicate frames globally, sorted each letter by frame number, and assigned 0–60% to training, 65–80% to validation and 85–100% to evaluation. Two gaps separate the blocks. Counts were 5,829 / 1,457 / 1,442.

**There are no signer IDs.** Neighbors and signer-specific cues may recur across blocks. The origin of the frozen model's training frames also prevents excluding overlap. No consented recorder takes were available. The 90% unseen-person target remains unmeasured.

| Test transform | Frozen correct / 1,442 | New mean over five runs |
| --- | ---: | ---: |
| Original | 322 | 96.06% |
| Horizontal reflection | 948 | 96.63% |
| Multiply x by 0.75 | 362 | 94.37% |
| Multiply x by 1.33 | 309 | 94.40% |

Each candidate uses a 63 → 128 → 64 → 24 network trained with class balancing, reflection, noise and horizontal scaling. Seeds 42–46 used validation accuracy for early stopping. Original-frame counts were 1,384, 1,436, 1,409, 1,438 and 1,259. No seed was selected using the test block. The frozen checkpoint has 26 outputs and can be wrong by choosing J or Z.

Wrist centering and division by maximum radius cancel translation and uniform zoom. Horizontal scaling approximates distorted framing. It cannot model clipping or failed tracking. The large reflection difference warrants testing both hands before changing the camera. Keep the original pixels for tracking and mirror only the preview.

## Reproduce

Use the backend Python environment from the repository root. Keep the unmodified archive and output outside the checkout.

```powershell
python -m pytest -q tools/test_alphabet.py
python -m ml.alphabet ../alphabet/abc.zip ../alphabet/study
npm test
npm run lint
npm run build
```

The output directory contains letter-report.json and five experimental parameter files. None are loaded by the app.

## Private checks

Collection remains closed. Use a simulated camera for development. In the local recorder at `#/contribute`, choose **Letter check**, pick a letter and hold it for three seconds after the countdown. Replay, keep and download the JSON. The private format `signify-letter-check-1` wraps a letter and a consent-checked landmark take. The word validator rejects this wrapper even with proposed signs enabled. Keep files private. Do not upload them or use them for training.

For an approved, separately consented evaluation, keep one folder per new participant outside Git. Confirm independently that each person was absent from training. Run once per folder, using a distinct output directory each time.

```powershell
python -m ml.alphabet ../alphabet/abc.zip ../alphabet/check-01 --field ../alphabet/person-01
```

The evaluator compares the frozen model and predeclared seed 42 on one median hand from the central half of each take. Use one visible hand. It stops on invalid consent or missing central tracking. Log tracking failures separately and count them as misses for an end-to-end assessment. A session ID cannot establish a unique person. Balance letters, hand preference, lighting, framing and devices. Have an ASL-fluent reviewer verify prompts and labels. Report per-person performance and the macro average before any release.
