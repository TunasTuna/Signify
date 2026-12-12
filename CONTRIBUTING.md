# Contributing to Signify

Read the [Code of Conduct](CODE_OF_CONDUCT.md) and [API contract](CONTRACT.md).
Fork the repository if needed, clone your copy and work from the repository root.

## Run and test

Use Python 3.11 and Node 24 or the current Node LTS. Create an environment with
`python -m venv .venv`. Activate it with `.\.venv\Scripts\Activate.ps1` in
PowerShell or `source .venv/bin/activate` in bash. On Windows, use
`py -3.11` to create it if necessary.

In the first terminal, run

```sh
python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt
python -m pytest -q backend
python -m uvicorn main:app --app-dir backend --reload --port 8000
```

Check [health](http://127.0.0.1:8000/health) for `{"status":"ok"}`.
The service uses the bundled checkpoint. Set MODEL_PATH to override it.
The optional predict.py CSV command also needs pandas from the ML requirements.

In another terminal, run

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). Allow camera access.
The tracker fetches MediaPipe assets from jsDelivr. Hold a sign, lower your
hand and repeat. Confirm the buffer changes once per hold. Try Speak, then
stop the API and check that the UI reports an unreachable backend. Use
[the simulator](http://localhost:3000/?mock=1) for deterministic manual input.

Defaults work without an env file. For overrides, copy [.env.example](.env.example)
to .env at the root and restart both processes. VITE_BACKEND_URL is the full
prediction URL. Its sibling health endpoint must be available. CORS_ORIGINS
accepts comma-separated browser origins without spaces. Keep secrets out of
VITE_ variables because they are included in the browser build.

## Reproduce training locally

Use a separate Python 3.11 environment. Keep MediaPipe at 0.10.14 because
extraction uses mp.solutions. Obtain an authorized local copy of ASL Alphabet.
Replace the example image path with the directory containing A through Z.

```sh
python -m pip install -r ml/requirements.txt
python ml/extract_landmarks.py --data_dir path/to/asl_alphabet_train --out landmarks.csv
python ml/train_classifier.py --data landmarks.csv --out checkpoints/local.pt
```

Create the ignored checkpoints directory first. Compare validation results
and test across signers and backgrounds before proposing model changes.
Keep training and inference normalization identical. Subtract the wrist and
divide by the largest wrist distance, using one when the distance is zero.

## Data and licensing

Code is MIT licensed. Keep datasets, recordings, landmark exports and archives
out of Git. Any future data contribution requires informed consent and an
open license allowing reuse and redistribution. Document provenance, consent
scope and license before collection. Never commit weights trained on
non-commercial data. Do not redistribute WLASL or ASL Citizen here.

## Submit a change

1. Branch from updated main using feature/, fix/, test/ or docs/. Keep one
   branch and one PR per task. If a prefix collides with a branch, use
   another allowed prefix. Never push to main or force-push.
2. Use imperative Conventional Commits with a summary around 50 characters
   or less, such as `test: cover empty frames`. Use feat, fix, test, docs,
   refactor or chore.
3. Explain what changed, why, and how to test it. Justify new dependencies.
   Include test outcomes and any remaining manual checks.
4. Update CONTRACT.md for API changes. Review the diff for secrets, .env files,
   datasets, generated output, nested repositories and accidental deletions.
5. Run the checks above and `python .github/guard.py` after committing.
   The local guard compares with HEAD^ by default. CI checks the full PR.
   Wait for backend, frontend and repo-guard before merging.
