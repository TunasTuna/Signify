# Local sign recognition

One camera, one draft and explicit speech. Old #/words links return to practice. Press and hold Space outside editable controls, or hold the sign button. Release once the letter is steady or the word ends. Motion suppresses letter output for the entire press. Review three matches manually. Low scores do not insert text, and a low-confidence suggestion needs an explicit selection. Auto detection is opt-in, with a 700 ms post-motion letter lockout. The help menu includes handedness and vocabulary. J and Z are unsupported. Debug state, progress, hand preference and scores are local to ?debug=1.

No new inference dependencies. The browser uses the repository's frozen letter and word networks. Classifier weights total 343,368 bytes. The larger lazy tracker bundle is separate. Letter parity compares all 26 logits on 64 deterministic vectors. The measured maximum absolute error was 0.00002289. The letter hold ignores the two motion labels.

## Paired gate

Run from the repo root after npm ci with Python 3.11 and backend requirements installed.

```sh
python ml/export_letters.py
python -m ml.compare ../dynasl
python -m ml.compare ../popsign
node --import tsx ml/replay.mts --idle
npm run lint
npm test
npm run build
npm run preview
```

The first comparison uses pinned [DynASL](words.md) arrays with the shipped test partition. The second accepts external tracks with a manifest.json list of file, split and gloss values and one .npz per file stem containing t in ms and hands shaped frames × 2 × 21 × 3. Use no recordings from evaluation for training.

The baseline runs the original Words check on full clip boundaries. Push receives the same frame sequence between press and release. Auto receives the clip and six empty tail frames. Count only the single correct first suggestion at the existing confidence threshold. A rejection, wrong answer or stray letter is a miss. Top-three inclusion precedes the confidence cutoff. No manual correction is credited. DynASL has no reliable FPS, so its 25 samples receive 80 ms spacing. PopSign preserves measured timestamps.

| Source | Old correct | Push correct | Old top 3 | Push top 3 | Auto correct |
| --- | ---: | ---: | ---: | ---: | ---: |
| DynASL, single signer | 655/714 | 647/714 | 710/714 | 695/714 | 612/714 |
| PopSign, unseen signer IDs | 1/40 | 1/40 | 5/40 | 5/40 | 10/40 |

The manual replay differences are −1.12 and 0 percentage points. Both are inside the five-point tolerance. Ten DynASL word clips produced a letter under push. Replays start with already extracted landmarks, so missed frames, camera startup, press timing and user selections still need live testing. Auto emitted zero tokens in the synthetic 10-minute development exercise. Keep auto experimental until an independent ten-minute real idle and wandering-hand test produces fewer than ten tokens.

PopSign ASL v1.0 by Thad Starner et al., Georgia Institute of Technology and Deaf Professional Arts Network, [source](https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We resized game clips, extracted hand landmarks and evaluated replayed windows. No endorsement is implied. The 40 attempts cover HELLO, YES, NO, PLEASE, HAPPY, SAD, GO and FINISH. No PopSign weights ship here.
