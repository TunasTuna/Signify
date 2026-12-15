# Stage 3 · Training on synthetic movements

For the separate browser model trained on 24 ASL signs, see [Stage 4](DYNASL.md).

This experiment tests whether a small sequence model can distinguish four directions of motion in a single, pre-trimmed clip. It has no ASL examples. Even a perfect score tells us nothing about accuracy on ASL signs.

## Run locally

From the repository root, use the [Python 3.11 environment](../../CONTRIBUTING.md#python) used for backend tests. No camera, dataset or running server is needed.

```sh
python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt
python -m ml.words.train --synthetic --seed 42 --epochs 40
python -m pytest -q tools/test_word_training.py
```

Each run creates a separate ignored folder under `runs/words/`. Open `metrics.json` to see split sizes, selected epoch, validation loss, accuracy, per-class and macro F1, and the confusion matrix. Rows are expected motions and columns are predictions in the order of `motions`. The balanced baseline for guessing is 25%. Eight test clips make this a small software check.

`synthetic-gru.pt` contains the selected weights and report. Keep it local. The website and letter service never load it. Tests reload the checkpoint and verify the reported scores. Reuse the seed and dependency versions for comparisons.

## How it works

1. Generate four moving point patterns for each of ten artificial groups. Vary the shoulder span, position, mirroring and wrist jitter. Use the first four vocabulary entries only as placeholders for the standard [v1 validator](../../docs/data/SPEC.md). The labels in the checkpoint are directions. No raw sequences are saved.
2. Divide complete groups into six for training, two for validation and two for testing. Each group has all four directions. Reject a split missing a class. No ID, consent field or prompt enters the feature tensor.
3. Undo pixel mirroring once and convert y to image-width units. Center each hand on its wrist, divide by maximum wrist distance, and normalize the eight pose joints by shoulder midpoint and span. Retain wrist movement in shoulder-relative x and y. Keep visibility and presence flags. Missing or degenerate tracks get zeroes. Sample 24 evenly spaced instants using the nearest observation within 250 ms. Reject a sequence with no usable hand.
4. Feed 167 features per step into a 32-unit GRU. Train on CPU with full-batch Adam and cross-entropy. Select the epoch with the lowest validation loss before scoring the held-out test set.

## Before using real recordings

The command only generates synthetic data. It has no file import or upload option. Keep collection closed until maintainers resolve the [six decisions](../../docs/data/DECISIONS.md). A future importer will need a privately reviewed release with consent, license and withdrawal checks and duplicate screening. Exclude every proposed take, including those whose gloss was added later. Follow the [review process](../../docs/data/REVIEW.md).

A recorder ID lasts one visit. A returning signer can have several IDs. Before claiming performance on unseen signers, arrange a privacy-preserving way to keep each person's sessions in a single split. Evaluate with ASL-fluent reviewers, including regional variants and unfamiliar movements. A four-way classifier always picks a direction, even for an unfamiliar input. It cannot detect sign boundaries or translate sentences.
