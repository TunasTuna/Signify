# Contributing to Signify

Signify recognizes fingerspelled letters and includes an [experimental isolated-word model](ml/words/DYNASL.md). The [Stage 3 training exercise](ml/words/README.md) runs locally with synthetic motions only. Read the [private recording guide](docs/data/CONTRIBUTING_DATA.md), [format](docs/data/SPEC.md), [privacy notes](docs/data/PRIVACY.md) and [maintainer checklist](docs/data/DECISIONS.md). No public submissions are accepted.

## Frontend

Use Node 24 and npm at the repository root.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

Use the printed preview URL with `/#/contribute`. For development use `npm run dev` on port 3000. The first dev or build step downloads the pinned Hand Landmarker and Pose Landmarker Lite assets from Google, verifies their digests and caches them under ignored `.cache/signify`. WASM comes from the locked Tasks Vision package. Vite embeds these in the lazy contribution page. Expect a large chunk warning (about 16.5 MB compressed). Do not commit these assets. On restricted networks prepopulate the two .task files in that cache from a trusted build. The same checksum checks apply.

After initial page load, use the browser Network panel offline to test consent, cancellation, replay and download. Practice loads its own legacy Hands assets and communicates with the backend. The recorder does neither. The existing practice suite uses Node's test runner and recorder logic uses Vitest. Use synthetic points only in automated tests.

## Python

Use Python 3.11 in a virtual environment. Run `python -m venv .venv`, then `.\.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in bash.

```sh
python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt
python -m pytest -q backend tools
python -m uvicorn main:app --app-dir backend --port 8000
```

For practice, run the frontend dev server in another terminal. Check [health](http://127.0.0.1:8000/health), start the camera and hold a letter. Confirm one insertion, lower your hand and repeat. See [the API contract](CONTRACT.md). For overrides see [.env.example](.env.example). Set process environment variables before starting the service. Only public frontend configuration belongs in VITE_ variables.

## Review a change

- Branch from current main. Use one branch and PR per task with an imperative Conventional Commit summary.
- Describe why, how to test and what changed. Justify new dependencies. Keep the [API contract](CONTRACT.md) synchronized with API changes.
- Run the commands above and `python .github/guard.py` after committing. The local default compares HEAD to HEAD^. CI checks the PR base. Wait for backend, frontend and repo-guard.
- For data edits run `python tools/generate_fixtures.py` and review the diff. The tiny arithmetic examples in tools/fixtures are the only recording fixtures. The validator must reject the two invalid examples.
- Keep secrets, real recordings, datasets and archives out of Git. The MIT license covers code. Only consented data under approved open terms can be considered for the future separate dataset. Do not redistribute WLASL or ASL Citizen, or ship weights trained on non-commercial data. Never put personal information in an issue.
