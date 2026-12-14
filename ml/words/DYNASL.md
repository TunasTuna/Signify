# Stage 4 · One sign at a time

Open **Words** from practice. Choose the hand you sign with, frame your hands and upper body, start the camera, then start the countdown. Sign once during the two-second window. Review the suggestion and add it to your draft or retry. No word is inserted or spoken automatically. The camera stops after each attempt.

## Source and attribution

Youssef Farhan and Abdessalam Ait Madi, [DynASL-24 v1.0](https://zenodo.org/records/21462002), 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [associated study](https://journal.binus.ac.id/index.php/commit/article/view/14176) describes one performer. Signify extracted hand coordinates, normalized and pooled them, and trained a new classifier. The resulting `src/words/dynasl.bin` and `dynasl.json` are provided under CC BY 4.0. Retain attribution and indicate changes when redistributing them. Signify source code remains MIT licensed.

The [24 model labels](../../src/words/dynasl.json) come from this release. The separate [contribution vocabulary](../../docs/data/vocabulary.json) governs recorder exports. Training only accepts the two pinned upstream files. It never imports community takes or proposals. No raw dataset is included.

## Reproduce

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

**Limits.** The same person appears in every split. Similar takes can remain even after exact deduplication. The dataset used MediaPipe Holistic. Webcam framing, signing speed, tracking software, left-handed signing and regional variation may all change results. A confident guess can still be wrong, especially for unlisted signs. This model has no sentence segmentation, facial grammar or dedicated unknown class. Before claiming reliability for other people, evaluate with independent signers, fluent reviewers, varied cameras and out-of-vocabulary movements.
