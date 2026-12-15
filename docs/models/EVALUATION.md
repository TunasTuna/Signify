# Evaluation protocol and release decision

**Keep the two browser classifiers.** The private WLASL experiment did not pass the release gates. Do not copy its weights into the application. No community data is loaded. Public code contains no WLASL clips or derived checkpoints.

## Reproduce

Use [the input and consent instructions](../../ml/unified/README.md) first. Run at the repository root with the same environments. All outputs are private.

```sh
python -m ml.unified.train --wlasl ../wlasl --letters-zip ../wlasl/abc.zip --dynasl ../dynasl --out ../wlasl/base
python -m ml.unified.program --wlasl ../wlasl --letters-zip ../wlasl/abc.zip --dynasl ../dynasl --out ../wlasl/audit
python -m ml.unified.specialists --wlasl ../wlasl --letters-zip ../wlasl/abc.zip --dynasl ../dynasl --out ../wlasl/audit
python -m ml.unified.review ../wlasl/audit --limit 30
node --import tsx ml/replay.mts --idle
python -m pytest -q backend tools
```

Use --letters-csv PATH in place of --letters-zip for ordered local landmarks. Each run saves settings, sample checksum, label order and split information. The measured SHA-256 fingerprint is in the [experiment notes](../../ml/unified/README.md). The extractor used MediaPipe 0.10.21 and the site's hand task. Video availability, decoding and hardware can affect reproduction. CI uses only synthetic arrays for training checks.

Open the generated private review.html locally. Use Previous, Next and Pause to inspect errors in descending confidence. Compare visible hand shape, motion and timing against the label. Ask a fluent signer to distinguish a valid variant, wrong label, occlusion, tracking failure or model error. Keep original labels and log disagreements separately. No uploading or retraining from review clips.

## Freeze before test

- WLASL v0.3 supplies official signer and video IDs. Group by signer before any window expansion. With three or more identified signers require disjoint IDs across all splits. The deterministic seed-192 search uses only class counts to balance label coverage. All 24 words are present across the three folds. Known examples have 21/9/8 signer IDs. Source IDs do not guarantee distinct people across datasets.
- Only the alias THANK YOU → THANKS is used. Reserve DRINK, COMPUTER, BEFORE and CHAIR as whole-sign NONE training examples. Use CLOTHES, WHO, CANDY and COUSIN only for validation negatives. DEAF, THIN, WALK and YEAR are completely withheld until test. Discard any negative whose signer belongs to a different fold. The [existing six-fold audit](words.md#unfamiliar-signs) separately drops four target classes at a time.
- DynASL-24 is **single signer**. Preserve contiguous per-sign sequence numbers 1–90 / 101–110 / 121–150 with two ten-clip gaps. Use the same checksums, deduplication and missing-hand filter as the strict audit. Drop the unreliable pose block. The word specialist reference is the seed-42 strict retrain. For unknown or fewer than three identified signers use contiguous blocks rather than claiming signer independence.
- The public alphabet archive has no signer metadata. Numerically sort frame numbers per letter. Keep the first 60%, 65–80%, and 85–100% by zero-based fractional rank. Remove identical samples globally. Nearby frames may still correlate. Exclude J and Z. Simulate a held sign with slight drift, landmark noise and nonlinear timing. The letter benchmark compares the frozen MLP on the same held-out originals, not its historic validation set.
- Generate negatives only within a partition. Include empty windows, entering and leaving hands, slowed partial beginnings and endings, and shuffled motion. A real resting hand can resemble a valid letter. These proxies cannot establish live idle behavior.
- Each input spans 25 relative instants. The 680 features retain hand shape, wrist position, displacement, visibility and five ordered time bins. Use the same 49 labels for all seeds. A sliding buffer can supply the windows. Candidate evaluation uses isolated clips, with no claim about live segmentation.

## Selection and uncertainty

The candidate uses 192 and 96 hidden units, dropout 0.30 and 0.20, AdamW at 0.002, inverse-frequency sampling, smoothing 0.025 and batches of 128. The five-seed program adds eight extra copies of the WLASL training subset before balancing to reduce dominance by one DynASL signer. Select by validation macro-F1 with patience eight and a 45-epoch cap. Test labels do not select features, thresholds, checkpoints or a winning seed.

At seed 42, compare each augmentation group against the best retained validation recipe. Keep improvements only. Spatial transforms simulate changes of camera distance, viewpoint, crop and aspect. Timing simulates tempo and uneven capture. Noise and dropout simulate tracker errors. Mirroring reflects x and exchanges hand slots while preserving missing hands. The camera and tracking groups were tested together within each group, so no inference about individual transforms is warranted.

| Validation trial | Macro-F1 | Decision |
| --- | ---: | --- |
| No optional augmentation | 0.8920 | Control |
| Scale 0.9–1.1, ±15° rotation, translation ±0.04, shear ±0.03, aspect ±7% | 0.8876 | Drop |
| Speed 0.8–1.2, shift/crop up to two frames, 6% dropped frames | 0.8953 | Keep |
| Retained timing plus noise and 4% random hand dropout | 0.8919 | Drop |
| Retained timing plus 50% handed reflection | 0.8914 | Drop |

Fit temperature by validation cross-entropy. Choose the lowest validation cutoff from 0.50 to 1.00 in 0.01 steps meeting 95% accepted precision, otherwise abstain. Reject NONE. Test coverage counts accepted predictions divided by all windows, including negatives. ECE is the weighted absolute gap between top-class confidence and accuracy in ten bins before rejection. See program.json for reliability bins, per-class precision/recall, top confusion pairs and confidence intervals. Bootstrap 500 replicates over signer IDs for WLASL and over windows otherwise. Window intervals ignore within-signer correlation. Overall mixed intervals are descriptive. Macro-F1 averages classes with true support.

## Results on held-out examples

Mean ± sample standard deviation in percentage points across seeds 42–46. The last column is the seed-42 bootstrap 95% interval for accuracy. Do not interpret the mixture as the frequency of signs in daily practice.

| Candidate source | Accuracy | Macro-F1 | Coverage | ECE | 95% interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1,442 static letters | 96.55 ± 1.87 | 96.13 ± 2.11 | 95.88 ± 2.09 | 3.22 ± 1.02 | 95.21–97.23 |
| 714 DynASL words, single signer | 93.11 ± 0.96 | 92.67 ± 1.06 | 96.72 ± 2.06 | 2.44 ± 0.71 | 89.92–93.91 |
| 54 WLASL words, unseen signer IDs | 66.67 ± 1.31 | 60.63 ± 3.77 | 77.04 ± 10.19 | 13.44 ± 3.78 | 59.42–78.29 |
| All windows including 191 negatives | 91.11 ± 1.37 | 90.37 ± 1.50 | 91.50 ± 1.94 | 3.79 ± 1.06 | 89.36–91.80 |

Seed 42 used temperature 0.875 and cutoff 0.57. Overall accepted precision was 92.40% at 90.38% coverage. WLASL accepted precision was 77.5%. Aggregate ECE worsened from 3.68% to 4.67% with calibration. M → N accounted for 48 errors and MOTHER → FATHER for 23. A source probe recovered 100% of alphabet, 93.28% of DynASL and 75.93% of WLASL examples. Source shortcuts remain plausible. Letters and words are confounded with the source. Even the two overlapping word sources are distinguishable.

### Comparison and gates

- Letters pass on this external set only. The original MLP scored 22.33% directly and 65.74% on reflected x, evidence that framing or handedness needs investigation. Do not replace its input convention based on these test results.
- The seed-42 baseline reached 669/714 on DynASL. The program mean of 93.11% misses the fixed 666/714 (93.28%) word gate. Separate five-seed specialist retrains on strict blocks achieved 93.47 ± 0.39% accuracy and 92.47 ± 0.23% macro-F1. These are research retrains, separate from the shipped checkpoint.
- The baseline at 0.70 accepted 4/13 unfamiliar signs as words. With validation-selected cutoffs the program accepted 8, 6, 10, 9 and 6 of 13 as words (60% mean). Both fail the 5% gate. Even zero errors in 13 examples would offer weak evidence. No open-set guarantee.
- The shipped classifiers replayed with the browser state machine emitted exactly the correct token on 21/54 known WLASL clips and emitted a word for 6/13 unknowns. Replay uses every other frame at nominal 25 fps and six empty tail frames. With supplied full boundaries and the word confidence/motion checks alone, 15/54 were correct and 31/54 accepted. These measures include rejection and cannot be compared directly to candidate top-1.
- Classifier files alone are 343,368 bytes combined for the existing pair and 616,132 bytes for the private candidate. The larger MediaPipe tracking assets are separate. Headless Edge on a Ryzen 5 4500U measured 0.3 ms p95 for the seed-42 candidate forward pass over 500 calls after 20 warmups. This excludes tracking and rendering. To repeat, run the local Vite dev server, create a file input in the console using the snippet below and select the private candidate locally.
- The ten-minute synthetic wandering-hand development replay emitted 50 tokens before tightening the settling requirement and zero afterward. It was used for development. The independent real idle gate remains unverified. The private candidate has no live release path.

```js
const input = document.createElement('input')
input.type = 'file'
input.onchange = async () => console.log(await (await import('/ml/unified/bench.ts')).benchmark(input.files[0]))
document.body.prepend(input)
```

## Historical comparison

For continuity with the previous audit, the original adjacent split had 667/714 correct, 547/714 after mirroring without correction and 667/714 after correction. The median nearest train–test distance was 1.656. Buffered values are in the [model card](words.md). Use only the buffered comparison for release decisions.

## Field accuracy — pending

With permission, use the existing recorder locally for isolated supported words. Use different cameras, near and far distances, daylight and low light, dominant hands and varied signers. Keep takes private and outside every training folder. Never use field recordings for training, augmentation or threshold selection. Record attempted labels, failures, corrections, timeouts and rejected inputs. Replay individual takes with ml/replay.mts. Separately practice repeated letters, mixed sequences and ten uninterrupted minutes of rest, entering, leaving and wandering in the live app. Count false pending tokens before cancellation. Fewer than ten in ten minutes passes the idle criterion. Report exact-token accuracy, coverage, false tokens per minute, signer count and equipment as field accuracy separately from all tables. Ask an ASL advisor to check gloss equivalence and variants. More independent signers and varied negative examples are the priority for future gains.
