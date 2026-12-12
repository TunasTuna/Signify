<div align="center">

<img src="./docs/signify-banner.png" alt="Signify — ASL fingerspelling translator" width="700">

# Signify
![Python](https://img.shields.io/badge/Python-3.11-blue?logo=python)
![TypeScript](https://img.shields.io/badge/TypeScript-React-blue?logo=typescript)
![License](https://img.shields.io/badge/License-MIT-green)
![Status](https://img.shields.io/badge/Status-In%20Development-yellow)

</div>

Computer vision powered sign language fingerspelling translator. Signify watches your hand through a webcam, recognizes ASL fingerspelling letters in real time, lets you build up a message by holding each sign steady to confirm it, and speaks the finished message aloud.

Built as a two-person portfolio project: computer vision and backend by [TunasTuna](https://github.com/TunasTuna), frontend by [V2.0](https://github.com/Version-20).

## How it works

1. **MediaPipe Hands** runs in the browser and extracts 21 hand landmark points from the live webcam feed.
2. Those landmarks are sent to a **FastAPI backend**, which runs them through a small trained classifier and returns the predicted letter and a confidence score.
3. Holding a sign steady for a set duration **confirms** it, locking the letter into a running message buffer. This avoids false triggers from noisy, momentary predictions.
4. Once you're done spelling, the message is read aloud using the browser's **Web Speech API**.

## Tech stack

| Layer | Tech |
|---|---|
| Hand tracking | [MediaPipe Hands](https://developers.google.com/mediapipe) |
| Sign classifier | PyTorch MLP (63 → 128 → 64 → 26) trained on landmark coordinates |
| Backend | FastAPI |
| Frontend | React + TypeScript + Vite |
| Text-to-speech | Web Speech API (`speechSynthesis`) |

## Model

The classifier is trained on the [ASL Alphabet dataset](https://www.kaggle.com/datasets/grassknoted/asl-alphabet), with MediaPipe used to extract hand landmarks from each training image rather than training directly on pixels. This keeps the model small and fast enough to run in real time on CPU.

- **Input:** 63 values (21 landmarks × x, y, z), normalized for translation and scale so hand position/distance from camera doesn't affect predictions
## Limitations

The reported 99.18% validation accuracy comes from a visually homogeneous
dataset. Webcam performance can be lower across signers, lighting and
backgrounds. M and N can be difficult to distinguish. J and Z involve motion
in ASL, while this classifier sees a single pose at a time. Signify supports
fingerspelling only.

## Project structure

```
signify/
├── backend/                  # FastAPI service + trained model
│   ├── main.py                 # API entrypoint — POST /predict, GET /health
│   ├── predict.py               # SignPredictor class wrapping the model
│   ├── requirements.txt
│   └── model/
│       └── model.pt              # trained classifier checkpoint
├── ml/                        # training pipeline (run manually, not at request time)
│   ├── extract_landmarks.py     # runs MediaPipe over a raw image dataset
│   ├── train_classifier.py      # trains the MLP on extracted landmarks
│   └── requirements.txt
├── src/                       # frontend (React + TypeScript + Vite)
│   ├── App.tsx
│   ├── useSignPredictor.ts      # MediaPipe extraction + live backend calls
│   ├── main.tsx
│   └── types.ts
├── CONTRACT.md                # the frontend/backend API contract
└── .env.example
```

## Running it locally

You'll need the backend and frontend running at the same time, in separate terminals.

Use Python 3.11 in an activated virtual environment and Node 24.
See the [contributor guide](CONTRIBUTING.md) for setup, tests and optional
training. The bundled model works without retraining.

**Backend** from the repository root

    python -m pip install -r backend/requirements.txt
    python -m uvicorn main:app --app-dir backend --reload --port 8000

**Frontend** from the repository root

    npm ci
    npm run dev

Open [localhost on port 3000](http://localhost:3000), allow camera access and
check for a live backend. Hold a sign until it locks. Lower your hand before
repeating the same letter. Select Speak Message to read the buffer aloud.
The browser loads tracking assets from jsDelivr and sends landmarks to the
configured prediction service. See [.env.example](.env.example) for overrides.

## API contract

The frontend/backend interface is documented in [`CONTRACT.md`](./CONTRACT.md) — request/response shape, error cases, and the current confidence threshold.

## Status

Experimental. Live prediction is the default. Developers can open the simulator with `?mock=1`. Real-world evaluation is ongoing.

## License

MIT — see [`LICENSE`](./LICENSE).
