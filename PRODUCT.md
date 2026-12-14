# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Signify serves ASL learners practicing individual fingerspelled letters. Prioritize
practice with a desktop or laptop webcam and support learners using a phone.

## Product Purpose

Learners practice one letter at a time and combine letters into a message.
A successful interaction lets the learner see what Signify captured, correct
the message and decide whether to have it read aloud.

## Positioning

Signify is an open-source ASL fingerspelling tool. The learner can see a
tentative prediction before a steady hold adds the letter to the message.
Model confidence describes the classifier's prediction. It does not grade
the learner's signing technique.

## Operating Context

1. Allow camera access and keep one hand in view. The mirrored preview helps
   the learner position their hand.
2. Check the predicted letter and hold the sign steady until it is confirmed.
   Lower the hand between repeated letters.
3. Review the message. Type corrections, insert spaces, delete the last
   character or clear the message.
4. Choose Speak to hear the current message if the browser supports speech
   synthesis. The learner can also stop the camera and keep editing.

## Capabilities and Constraints

- Practice recognizes individual A–Z handshapes. J and Z involve motion in
  ASL, which the current static classifier cannot evaluate.
- [Words](ml/words/DYNASL.md) is a separate experiment for 24 isolated signs.
  It runs locally and waits for the learner to add each suggestion. The
  training data comes from one signer. Continuous signing remains future work.
- In letter practice, MediaPipe extracts 21 hand landmarks. The prediction service
  receives coordinates. Webcam frames stay in the browser. Mirroring applies
  only to the preview.
- Live letter recognition depends on camera permission, hand tracking and a reachable
  prediction service. The simulator is a developer tool.
- The current hold duration is one second. Keep confidence handling consistent
  with the implementation and [API contract](CONTRACT.md) when changing it.
- Keep datasets out of the repository. Future contributed data must be
  collected with consent and openly licensed.

## Evidence on Hand

- [README](README.md) describes the training data and reported validation
  results. The homogeneous dataset does not establish accuracy for learners
  across different cameras, lighting or backgrounds.
- [App](src/App.tsx) implements the hold, message editing and speech workflow.
  [The prediction hook](src/useSignPredictor.ts) connects tracking to the API.
- [Project banner](docs/signify-banner.png) is an existing Signify asset.

## Product Principles

- Distinguish the letter being considered from letters already added.
- Let learners correct recognition errors without repeating the entire message.
- Keep speech optional and under the learner's control.
- Explain when the camera, tracking or service needs attention so learners
  can distinguish a technical interruption from an uncertain prediction.

## Accessibility & Inclusion

Learners must be able to review and correct the message visually without
hearing speech output. Preserve that workflow on both desktop and phone.
No formal accessibility conformance target has been selected.
