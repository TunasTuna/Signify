# Try a sign recording privately

**Collection is in preparation. Submissions are closed.** This recorder lets adults test the proposed data format locally. The separate [word model](../../ml/words/DYNASL.md) uses an external dataset. It never learns from your takes. Participation is optional. Read the [draft](CONSENT_DRAFT.md), [privacy notes](PRIVACY.md) and [pending decisions](DECISIONS.md) first.

## Make one take

1. Follow [frontend setup](../../CONTRIBUTING.md). Use a current browser with WebGL and WebAssembly SIMD over HTTPS or localhost. Select **Contribute a sign** in the practice header, or go directly to [the local recorder](http://localhost:3000/#/contribute). Returning to practice in the same tab restores the message. Refreshing clears it. The recorder does not need the letter API.
2. Let the page finish loading. Review the proposed terms. If eligible and willing, check the agreement and continue. Skip experience or select a category. You can leave without starting the camera.
3. Choose **From list** for an existing [English gloss](VOCABULARY.md) or **Other word** to enter a new prompt. Skip unclear meanings. Sign alone in even front lighting, with a still camera and a plain background.
4. Select **Start camera** and allow camera access. In the mirrored live view, frame your full upper body from head to hips. Leave room on both sides for moving hands. Keep the same orientation during a take.
5. Choose **Start countdown**. Wait for the three-second countdown, then produce the sign once at a natural speed during the three-second recording. Leave a small pause on each side. Escape cancels capture.
6. Review the moving skeleton. Pause or scrub to check the hands, shoulders and timing. Missing or crossed tracks can make a sign ambiguous. Choose **Re-record**, **Discard** or **Keep take**. Use **Record another take** for a repeat or **Next sign** to change prompts.
7. Use **Download JSON** for each kept take before leaving. The download contains numeric landmarks and limited metadata. A random UUID links takes within this visit. Movement may identify you. Keep downloads outside source control and shared or synced folders. Discarding in the app does not delete downloaded copies.

Tab and Enter operate the controls. Alt + R opens the camera or starts the countdown when ready. Alt + K keeps the take and Alt + N advances the prompt when idle. Everything works without sound.

## Record another word

Select **Other word**, enter a word such as COFFEE or 3D-PRINT and follow the same camera steps. Use 1–32 characters with letters, digits and single internal hyphens. Letters are capitalized automatically. Spaces are not allowed. A listed word follows the standard path.

If accepted for publication, the word will be public in the dataset. Never enter a person's name or any personal information. New words are marked **Proposed word, not in the vocabulary yet**. They are reviewed and may be discarded. The file remains private unless you share it. Submissions are closed.

To suggest adding the label, use the [Propose a new sign template](https://github.com/TunasTuna/Signify/issues/new?template=propose-sign.md) without attaching your file. Only a reviewed, merged PR adding the word to [vocabulary.json](vocabulary.json) approves the label. [Proposed recordings](REVIEW.md) never become training-ready automatically.

## Check a download

From the project root with a Python 3.11 environment active, replace the example path with your private file or folder.

```sh
python -m pip install -r backend/requirements-dev.txt
python tools/validate_recording.py "path/to/signify-HELLO-1.json"
```

The normal command rejects proposed words. For private review only, run `python tools/validate_recording.py --allow-proposed "path/to/signify-proposed-1.json"`. It checks the same recording rules and labels proposals for review.

An OK result means structural checks passed. Only a fluent reviewer can check the label and movement. If validation fails, try a fresh take. Never edit the agreement or status fields or share the file for troubleshooting. See the [format and limits](SPEC.md).

## Future submission process

TODO 6 · Wait for [approved instructions](SUBMISSION.md). There is no upload button. Never post a recording, UUID, private link or agreement details in a public issue, discussion or pull request. Local test files carry draft terms and must stay private.

After launch, review the final terms, record a fresh take, validate it and choose whether to send it privately. Keep the private receipt and file digest for withdrawal. Maintainers would check the agreement and arrange [ASL-fluent review](REVIEW.md) before publication in a separate dataset repository or on Hugging Face. No destination is configured.

TODO 5 · Use the [pending private contact](DECISIONS.md) for conduct or withdrawal before merge and publication. Published copies cannot be recalled. A public error report can reference a released version and public item code only.
