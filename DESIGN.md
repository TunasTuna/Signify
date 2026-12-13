---
name: Signify
description: A mirrored camera and an editable message for ASL fingerspelling practice.
colors:
  action: "#19513c"
  on-action: "#fff"
  paper: "#f8f8f3"
  ink: "#193f30"
  sub: "#536859"
  lens: "#e3ece3"
  line: "#ced9ce"
  danger: "#9e302a"
  action-dark: "#efad63"
  on-action-dark: "#180e01"
  paper-dark: "#0c0d0f"
  ink-dark: "#f6f4ee"
  sub-dark: "#b6bac2"
  lens-dark: "#1c1e22"
  line-dark: "#3a3d43"
  danger-dark: "#ffaca3"
  video: "#101211"
  live: "#9fe6aa"
typography:
  message:
    fontFamily: Fraunces, Georgia, serif
    fontSize: 4.5rem
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: -0.035em
  message-long:
    fontFamily: Fraunces, Georgia, serif
    fontSize: 2rem
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: -0.035em
  wordmark:
    fontFamily: DM Sans, sans-serif
    fontSize: 1.875rem
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: -0.04em
  letter:
    fontFamily: DM Sans, sans-serif
    fontSize: 1.75rem
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: DM Sans, sans-serif
    fontSize: 1.25rem
    fontWeight: 700
    lineHeight: 1.5
  body:
    fontFamily: DM Sans, sans-serif
    fontSize: 1rem
    fontWeight: 500
    lineHeight: 1.5
  primary:
    fontFamily: DM Sans, sans-serif
    fontSize: 1rem
    fontWeight: 700
    lineHeight: 1.3
  tool:
    fontFamily: DM Sans, sans-serif
    fontSize: 0.9375rem
    fontWeight: 600
    lineHeight: 1.3
  label:
    fontFamily: DM Sans, sans-serif
    fontSize: 0.875rem
    fontWeight: 700
    lineHeight: 1.5
    letterSpacing: 0.09em
  detail:
    fontFamily: DM Sans, sans-serif
    fontSize: 0.875rem
    fontWeight: 500
    lineHeight: 1.5
rounded:
  field: 0.4rem
  tool: 0.75rem
  instructions: 1rem
  lens: 1.5rem
  status: 2rem
  pill: 3rem
  circle: 50%
spacing:
  tools: 0.25rem
  compact: 0.5rem
  icon: 0.55rem
  inset: 0.75rem
  composer: 1rem
  overlay: 1.125rem
  section: 1.25rem
  instructions: 1.5rem
  gap: clamp(2rem, 4vw, 4rem)
  edge: clamp(1rem, 5vw, 5.5rem)
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    typography: "{typography.primary}"
    rounded: "{rounded.pill}"
    padding: 0.8rem 1.65rem
  button-primary-dark:
    backgroundColor: "{colors.action-dark}"
    textColor: "{colors.on-action-dark}"
  button-primary-disabled:
    textColor: "{colors.sub}"
  button-speech:
    width: 100%
    rounded: "{rounded.pill}"
    typography: "{typography.primary}"
  button-tool:
    textColor: "{colors.ink}"
    typography: "{typography.tool}"
    rounded: "{rounded.tool}"
    padding: 0.55rem 0.5rem
  button-icon:
    textColor: "{colors.ink}"
    width: 2.75rem
    rounded: "{rounded.circle}"
    padding: "0"
  button-camera-stop:
    textColor: "{colors.on-action}"
    width: 2.75rem
    rounded: "{rounded.status}"
    padding: "0"
  button-undo:
    textColor: "{colors.ink}"
    typography: "{typography.tool}"
    rounded: "{rounded.tool}"
    padding: 0.55rem 0.75rem
  camera:
    backgroundColor: "{colors.lens}"
    rounded: "{rounded.lens}"
    width: 100%
  prediction:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: 0.5rem 1.25rem 0.5rem 0.5rem
  editor:
    textColor: "{colors.ink}"
    typography: "{typography.message}"
    rounded: "{rounded.field}"
    width: 100%
  instructions:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.instructions}"
    padding: 1.5rem
    width: min(28rem, 92vw)
---

# Design System: Signify

## Overview

**Creative North Star: "Daylight"**

A learner can watch their hand and read their message in the same view. The larger camera frame holds the tentative letter. The editable draft sits directly on the page in large serif type.

The camera starts only when the learner chooses **Start camera**. They can type with the camera off and keep editing after they stop it. Workbench brings charcoal and amber to the same layout after dark.

**Key Characteristics:**

- A mirrored camera with a hand outline before capture.
- A progress ring around one tentative letter.
- A borderless serif editor with plain editing tools.
- Separate controls for starting the camera and speaking the message.

## Colors

The two themes share semantic roles. The default tokens describe Daylight. Each matching `-dark` token supplies its Workbench color.

### Primary

Use Forest on warm paper for actions, focus outlines, the caret and the hold ring. In Workbench, use Amber on charcoal for those same roles. Pair solid actions with White by day and Espresso after dark. A 9% tint of the action color marks quiet controls and disabled primary buttons.

**The Theme Rule.** Switching themes changes colors while keeping the camera, message and controls in place.

### Neutral

Warm paper and Charcoal cover the page, the prediction background and the help popover. Pine and Ivory carry the draft and main text. Sage and Silver carry counts, the placeholder and guidance. Mist and Graphite fill the idle camera. Leaf grey and Slate separate the tools and form the unfilled ring.

### Status

Video black fills the space around the live image. Pair the Live green dot with “Camera on” in white. Use Brick or Coral for service and speech errors. Keep camera permission guidance inside the frame.

## Typography

The locally hosted faces separate the learner’s writing from the interface. Fraunces falls back to Georgia and serif. DM Sans falls back to sans-serif.

### Hierarchy

- **Message.** Fraunces 500 gives short drafts the largest type. The placeholder starts at 3rem. When the draft exceeds 30 UTF-16 code units, reduce the type and open the line spacing.
- **Wordmark and titles.** DM Sans 700 sets the wordmark, the predicted letter and the headings in help and the simulator. The letter uses a single line inside the ring.
- **Body and controls.** DM Sans 500 carries instructions and details. Editing tools use 600 and primary actions use 700. Tabular figures steady the confidence readout.
- **Field label.** The uppercase “Your message” label stays visible when the placeholder disappears. Associate it with the textarea.

## Layout

Center the workspace within 76rem. Fluid page edges and a fluid column gap leave room for a larger camera (1.38fr) beside the message (1fr). Place the wordmark at the start of the header and help and theme controls at its end. Keep the repeat-letter tip below the camera.

- **Compact.** At widths up to 70rem or heights up to 45rem, shorten the header to a 5rem minimum, reduce the main top margin to 0.5rem and set short drafts at 3.5rem.
- **Stacked.** At widths up to 54rem, center one column within 38rem. Show the camera, tip and editor in that order. Set the editor height to 8rem, short drafts to 3rem and long drafts to 1.5rem.
- **Phone.** At widths up to 29rem, let the header wrap. Reduce the wordmark to 1.55rem and the editing tools to 0.875rem while retaining their 2.75rem minimum height.

## Elevation & Depth

Keep the camera and editor flat. A thin divider separates the writing area from editing tools. Live status and stop controls use a translucent dark background (`rgb(13 18 14 / .8)`) over the video.

**Shadow Vocabulary.** Only the instructions popover casts a shadow (`0 12px 48px rgb(0 0 0 / .18)`). Its backdrop dims the view with `rgb(0 8 5 / .38)`.

## Shapes

The video inherits the rounded corners of its frame. The hand illustration uses an outlined palm and four open corners. The small hand mark in the header tilts nine degrees counterclockwise. Circular controls hold single icons. Long rounded buttons carry the camera and speech actions, and the prediction uses the same rounded ends.

## Components

### Camera

Reserve a 4∶3 frame and allow it to grow for permission guidance. Center the hand guide above **Start camera**. Offer **Cancel** while waiting and **Retry camera** after an error. Once connected, mirror the full video with `object-fit: contain`. Keep the state at the upper left and the stop control at the upper right.

### Letter confirmation

Anchor the prediction at the lower left of the live frame. Place the action-colored ring around the letter and show a short instruction beside it. Present confidence on its own line. Expose the progress and letter together to assistive technology.

**The Hold Rule.** The ring tracks the hold. The percentage describes model confidence. Add the letter to the draft once when the hold reaches 100%.

### Message editor

Leave the text area open against the page. Show counts beside the field label while text is present. Put Space and Backspace together below the divider and align Clear to the far end. After clearing a draft, offer an underlined Undo clear beside the field label.

### Buttons and feedback

Center the primary camera action and stretch the speech button across the editor. Both have a minimum height of 3.5rem. Leave speech disabled for a blank draft and offer Stop speaking during playback. Underline retry actions beside service errors.

On hover, mix the primary fill with 14% of its text color. Give plain tools a 9% action tint and circular theme and close controls a 17% tint. Enabled buttons move down 1px on press. Disabled buttons use secondary text. Use a 3px focus outline with a 3px offset, switching to white on the stop control over video.

Button transitions take 180ms with ease-out. The ring follows progress linearly over 145ms. Remove both transitions for reduced motion. In forced colors, outline buttons and use the system highlight for ring progress.

### Help

Open the native instructions popover from How to use. Center it within 92vw and 88svh, up to 28rem wide. Follow the numbered instructions with the camera privacy explanation and a divided list of service status, hold time and model confidence.

## Do's and Don'ts

### Do:

- **Do** wait for Start camera before requesting camera access.
- **Do** keep the draft editable when the camera is off.
- **Do** pair the ring with plain text that explains what to do next.

### Don't:

- **Don't** change the column order when switching themes.
- **Don't** present model confidence as a grade for the learner.
- **Don't** start speech automatically when a letter is added.
