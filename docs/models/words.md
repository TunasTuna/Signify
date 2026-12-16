# Model card · Signify Words

## Intended use

This experimental browser classifier helps learners practice one isolated ASL sign and review a possible word before editing their message. It cannot interpret conversations or assess a person's signing ability.

Open **Words** from practice. Choose the hand you sign with, frame your hands and upper body, start the camera, then start the countdown. Sign once during the two-second window. Review the suggestion and add it to your draft or retry. No word is inserted or spoken automatically. The camera stops after each attempt.

## Source and attribution

Youssef Farhan and Abdessalam Ait Madi, [DynASL-24 v1.0](https://zenodo.org/records/21462002), 2026. DOI [10.5281/zenodo.21462002](https://doi.org/10.5281/zenodo.21462002). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The authors do not endorse Signify.

The [study](https://journal.binus.ac.id/index.php/commit/article/view/14176) describes a **single signer**. The dataset contains 3,600 clips, 150 per sign, with 25 frames each. Signify filtered the clips, converted hand coordinates into motion features and trained a new model. See [attribution and redistribution](../../ATTRIBUTION.md).

## Vocabulary in output order

BAD, BOOK, BUS, BUSY, CORRECT, FATHER, FINE, FINISH, FORGET, GO, GOOD, HAPPY, HELLO, HELP, MORE, MOTHER, NO, NOT, PLEASE, SAD, SCHOOL, THANKS, WRONG, YES.

The [24 model labels](../../src/words/dynasl.json) come from this release. The separate [contribution vocabulary](../../docs/data/vocabulary.json) governs recorder exports. Training only accepts the two pinned upstream files. It never imports community takes or proposals. No raw dataset is included.

## Retrain

Use Node 24 and Python 3.11 from the [setup guide](../../CONTRIBUTING.md). Download [X_data.npy](https://zenodo.org/records/21462002/files/X_data.npy?download=1) and [y_labels.npy](https://zenodo.org/records/21462002/files/y_labels.npy?download=1) into a folder outside the checkout. Run from the repository root.

```sh
npm ci
python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt
python -m ml.words.dynasl ../dynasl
python -m pytest -q backend tools
npm test
npm run build
```

The trainer verifies SHA-256 before opening either NumPy file with pickle disabled. It writes weights, model settings and a report with confusion matrices to ignored `runs/dynasl/`. Rows are actual labels and columns are predictions. To publish a retrain, review the metrics, then copy only `dynasl.bin` and `dynasl.json` together to `src/words/` and rebuild. The shipped binary has SHA-256 `0262852db672206e76e9eef5da47408b4c8e77d1e21beb628687cb996c929b77`.

## Training and evaluation

The released pose block repeated the same four values across all 23 slots within each frame. We use only the 126 hand coordinates at offsets 92 through 217. The browser runs Hand Landmarker on unflipped frames. The left-handed option reflects x and exchanges the two hand slots once. The preview is always mirrored. No camera frames or landmarks leave the tab.

Both paths use [the same encoder](../../src/words/features.ts). Sample 25 instants and require hand visibility in at least 13. For each hand, keep normalized wrist-relative shape, wrist position, displacement from the clip mean and a presence flag. Average within five consecutive bins. A small neural network maps 680 inputs through 96 ReLU units to 24 scores. The baseline uses only the center frame with displacement disabled. Each classifier uses the same training budget.

Within each label, reserve the first 100 recordings for training, the next 20 for validation and the last 30 for testing. Drop 31 poorly tracked clips and 17 repeated feature sequences. This leaves 2,359 training, 479 validation and 714 test clips. The trainer chooses the epoch and temperature by validation loss, then uses validation predictions to select a suggestion threshold. No test labels enter those choices.

| Classifier | Correct across all 714 test clips | Macro F1 |
| --- | ---: | ---: |
| Center frame | 576 (80.7%) | 0.791 |
| Five time bins | 667 (93.4%) | 0.924 |

At the 0.70 score threshold, the sequence model withheld 22 predictions. Of 692 remaining predictions, 655 were correct. The browser also asks for a retry if too few frames arrive or motion is negligible. These are dataset results before those additional live checks.

## Split and leakage audit

Run `python -m ml.words.audit ../dynasl` after the setup above. It retrains both models on CPU with seed 42 and prints aggregate JSON. It leaves the shipped model unchanged.

The [source arrays](https://zenodo.org/records/21462002) are ordered alphabetically by sign, then by sequence number. The trainer numbers the 150 rows of each sign **before** filtering. It excludes missing encodings and retains the first occurrence of each exact 680-feature vector across all signs. There is no random split. The audit removes two ten-take blocks from the retained training and validation sets without renumbering or replacing the test clips.

| Per-sign sequence numbers (inclusive) | Train | Validation | Test | Top-1 before retries | Macro F1 |
| --- | --- | --- | --- | ---: | ---: |
| Original, shipped | 1–100 (2,359) | 101–120 (479) | 121–150 (714) | 667/714 (93.42%) | 0.9241 |
| Buffered retrain | 1–90 (2,121) | 101–110 (239) | 121–150 (714) | 666/714 (93.28%) | 0.9236 |

The original split places consecutive takes across train/validation (100 and 101) and validation/test (120 and 121) for all 24 signs. No same-sign training take is immediately adjacent to a test take. Validation affects checkpoint and score selection, so correlated neighbors can still inflate results. The buffered run excludes 91–100 and 111–120, reducing this risk while also reducing the amount of training and validation data. The one-clip difference cannot isolate the effect of leakage.

### How close are test clips to training clips?

For each test clip, take its smallest Euclidean distance to **any** training clip in the unscaled 680-dimensional model input, across all labels. These are percentiles of the 714 distances. Smaller values indicate closer feature vectors.

| Split | Minimum | 5th percentile | Median | 95th percentile | Maximum |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 0.229 | 0.501 | 1.656 | 4.397 | 7.024 |
| Buffered | 0.229 | 0.501 | 1.725 | 4.423 | 7.637 |

Neither run had a zero-distance test neighbor or a byte-identical nonempty raw hand frame shared between any two splits. Near-duplicates, shared recording conditions and signer-specific cues can remain. **All clips are from one signer.** Neither split measures generalization to a new signer or an independent session.

### Mirrored held-out test

For each test clip, reflect every x coordinate with `1 − x` and exchange hand slots. Score that input once with the default setting, then with the browser encoder's left-handed correction. Agreement compares the corrected prediction with the prediction on the original clip, including wrong answers.

| Model | Original correct | Mirrored without correction | Mirrored with correction | Agreement |
| --- | ---: | ---: | ---: | ---: |
| Shipped | 667/714 | 547/714 | 667/714 | 714/714 |
| Buffered | 666/714 | 534/714 | 666/714 | 714/714 |

This checks reflection and side assignment on existing landmarks. It does not test a left-handed signer, the camera or hand detection on flipped video.

## Unfamiliar signs

**The current score cutoff is a poor detector of unfamiliar signs.** In a held-out class experiment, 587 of 714 unfamiliar clips (82.2%) received a known label above or at the cutoff. Only 127 were rejected. A high score means the model favors one of its available labels. It cannot establish that the input belongs to the vocabulary.

Run `python -m ml.words.unknown ../dynasl` to reproduce the six runs. Each run removes four consecutive labels in alphabetical order from the buffered training and validation sets and trains a fresh 20-output classifier. Selection uses validation loss on the remaining signs. Each of the 714 test clips is scored once, only in the run where its true label is absent. The experiment keeps the original model's temperature (0.75) and maximum softmax threshold (≥ 0.70) fixed. Every accepted output is a false match.

| Signs excluded from the model | Accepted / unfamiliar test clips |
| --- | ---: |
| BAD, BOOK, BUS, BUSY | 93 / 119 |
| CORRECT, FATHER, FINE, FINISH | 108 / 120 |
| FORGET, GO, GOOD, HAPPY | 115 / 120 |
| HELLO, HELP, MORE, MOTHER | 92 / 119 |
| NO, NOT, PLEASE, SAD | 100 / 120 |
| SCHOOL, THANKS, WRONG, YES | 79 / 116 |

This estimates the score rule on filtered clips from the same signer. The original 24-class validation set informed the fixed settings. The six smaller models do not measure the shipped model's false matches on truly new signs, background activity or live cameras. No rejection threshold was tuned on these probes. Words displays **Closest match** and asks the user to check it before adding anything. A low score yields **Not recognized, try again.** Open-set recognition remains unresolved.

## Limitations

The dataset used MediaPipe Holistic. Webcam framing, signing speed, tracking software, left-handed signing and regional variation may all change results. A confident guess can still be wrong, especially for unlisted signs. This model has no sentence segmentation, facial grammar or dedicated unknown class. Before claiming reliability for other people, evaluate with independent signers, fluent reviewers, varied cameras and out-of-vocabulary movements.

## PopSign v1.0 pilot on unseen signer IDs

The [pilot recipe and commands](../../ml/popsign/README.md) use 159 original game clips (799,569,419 video bytes). We selected 26 training, eight validation and eight test signer IDs with no overlap. The 120 portrait clips at 1944×2592 and 39 at 1080×1920 all reported zero additional rotation. See [PopSign attribution and changes](../../ATTRIBUTION.md). No PopSign checkpoint ships.

All 24 outputs competed on eight shared words. The holdout includes five attempts per word and 12 clips of two completely unseen words. Motion and tracking failures count as misses. Only 18/64 known training clips and 16/40 known test clips passed the existing input checks. This caps measured test accuracy at 40% before classification. Results are specific to this small one-handed phone pilot.

| Model | Top 1 / 40 | Top 3 / 40 | Unknown accepted / 12 | Accepted known / 40 |
| --- | ---: | ---: | ---: | ---: |
| Shipped | 1 | 5 | 4 | 12 |
| Seed 42 | 4 | 8 | 0 | 0 |
| Seed 43 | 6 | 9 | 0 | 0 |
| Seed 44 | 6 | 9 | 0 | 0 |
| Seed 45 | 6 | 8 | 0 | 0 |
| Seed 46 | 4 | 8 | 0 | 0 |

Five-seed mean top-1 was 13%, top-3 was 21%. Temperatures were 2.5, 2.5, 1.5, 3.0 and 2.0. No cutoff attained 95% validation precision with at least five accepts. Zero false accepts under full abstention provides no evidence of useful rejection. **Retain the shipped model.** Investigate coverage on training footage and have an ASL-fluent advisor review the one-handed variants. Use new evaluation clips for future design choices.

Manifest plus encoded-input SHA-256 for this run was `a18520f723728402efc6b50d61d4b01f69b00aa07a1b37db37a789aeefbf8235`. The extractor and code use local storage. Keep media and derived features outside Git.
