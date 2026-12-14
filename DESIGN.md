---
name: "Signify"
description: "Focus pairs a mirrored ASL practice view with an editable message."
colors:
  paper: "#ffffff"
  ink: "#1e2733"
  sub: "#526072"
  accent: "#00685b"
  on-accent: "#ffffff"
  line: "#dbe0e7"
  error: "#a5332a"
  camera: "#20232a"
  start: "#abcaff"
  on-start: "#092248"
  hold: "#93f6dd"
typography:
  letter:
    fontFamily: "Roboto, Segoe UI, sans-serif"
    fontSize: "4.75rem"
    fontWeight: 550
    lineHeight: 1
  message:
    fontFamily: "Roboto, Segoe UI, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 400
    lineHeight: 1.35
  feedback:
    fontFamily: "Roboto, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 550
    lineHeight: 1.45
  body:
    fontFamily: "Roboto, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  action:
    fontFamily: "Roboto, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Roboto, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
rounded:
  field: "0.25rem"
  help: "1rem"
  button: "2rem"
spacing:
  gap: "0.5rem"
  inset: "1rem"
  edge: "1.75rem"
components:
  start-camera:
    backgroundColor: "{colors.start}"
    textColor: "{colors.on-start}"
    rounded: "{rounded.button}"
    padding: "0.5rem 1.25rem"
    typography: "{typography.action}"
  camera-tool:
    backgroundColor: "#111923db"
    textColor: "#ffffff"
    rounded: "{rounded.button}"
    padding: "0.5rem 1rem"
    typography: "{typography.label}"
  prediction:
    textColor: "#ffffff"
    typography: "{typography.letter}"
  hold-line:
    backgroundColor: "{colors.hold}"
    height: "0.25rem"
  message:
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0.125rem 0"
    typography: "{typography.message}"
  edit-tool:
    textColor: "{colors.sub}"
    rounded: "{rounded.button}"
    padding: "0.5rem 0.75rem"
    typography: "{typography.label}"
  speak:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.button}"
    padding: "1rem 1.65rem"
    typography: "{typography.action}"
  help:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.help}"
    padding: "1.5rem"
    width: "min(28rem, 92vw)"
---

# Design System: Signify

## Overview
**Creative North Star: "Focus"**

The hand and predicted letter share a single camera view. A learner can read the cue beside the letter while watching the hand move.

Below the video, a plain writing surface keeps the draft available even when the camera is off. Only the learner chooses when to speak.

**Key Characteristics:**
- White feedback over mirrored video
- A mint line for hold progress
- An editable draft with one teal speech action

## Colors
### Primary
Teal marks Speak, the caret, selection and keyboard focus in the editor. The dark theme switches accent and foreground to #90e6d4 and #0b312a.

### Secondary
Pale blue marks Start camera and its retry or cancel states. Mint shows elapsed hold time. White text stays constant over the camera.

### Neutral
Paper, ink, secondary text and dividers switch together in dark mode (#17191e, #f2f5fb, #b6c0cf and #404650 respectively). Speech errors use the error color (#ffb2aa in dark mode).

## Typography
Use locally hosted Roboto with Segoe UI and sans-serif fallbacks. The predicted letter is the largest type. The message comes second, with a smaller size (1.375rem) after 30 characters. Tabular numerals keep confidence readings steady.

## Layout
The camera fills the width and takes the space above the editor. Keep the prediction and camera tools in opposite lower corners so learners can swap sides. Align camera and editor content to the same edge. Place Speak beside the editor with a 1.5rem gap.

At widths up to 39rem, use 1rem edges, stack feedback below the 3rem letter and move Speak beside the editing tools. Keep accessible names when hiding labels. In landscape up to 32rem tall, reduce the camera minimum height from 20rem to 16rem.

## Elevation & Depth
The camera and editor meet at a flat edge. Shade the top and bottom of live video and leave the center clear. Prediction text uses `0 1px 6px #000b`. The help popover casts the only box shadow (`0 12px 48px rgb(0 0 0 / .18)`).

## Shapes
Keep the frame square at the edges. Round the ends of controls and the hold line. Reserve the larger panel radius for help and the small field radius for text focus.

## Components
- **Prediction.** Pair the tentative letter with a short instruction and a confidence reading. Show “Added” when the hold completes. Keep the line and feedback visible together.
- **Camera.** Center Start camera in the idle frame. Put tracking errors and an underlined retry action over the preview. Fit the whole image by default. Fill preview allows cropping. Keep Contribute a sign visible in the header. Expand hides the editor until restored.
- **Message.** Grow the borderless field to 8rem. Keep editing controls below it. Offer Undo clear next to the label and show speech errors beneath the tools.
- **Buttons.** Use a minimum 2.75rem target on both axes. Tint enabled buttons on hover, move them down 1px on press and reduce disabled opacity to 58%. Use a 3px focus outline with a 2px offset, white on camera controls and teal in the editor.

## Do's and Don'ts
### Do:
- **Do** keep the predicted letter separate from the editable draft.
- **Do** disable button and hold transitions when reduced motion is requested.

### Don't:
- **Don't** treat model confidence as a grade for the learner.
- **Don't** require the camera or audio to review and edit a message.
