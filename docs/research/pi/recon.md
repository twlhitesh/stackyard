# Recon: previouslyinstalled.com (Nov 10, 2026)

Method: map, observe, build, compare. Screens in this folder; numbers read from the site's public CSS and JS bundle
(`site.css`, `site.js`, downloaded for study only, not shipped). We adapt the interaction; we copy no art, photos,
sounds, cursors or code. Everything Stackyard ships for this is drawn and synthesized in our own code.

## Map
- One full-screen scene: a dark floor with grain, an open CD tray hanging from the top edge (drive housing, tray,
  door as separate layers), and six discs scattered at fixed spots below it (`x .19-.76`, `y .44-.84` of the floor),
  each rotated a little, overlapping.
- A yellow help balloon beside the tray: "Insert a disc to begin." It changes with state: "Release to insert.",
  "Occupied! Take the other disc out first.", "Take out the disc.", "One disc at a time".
- Each disc is a `<button>` with the label "Pick up NAME; press Enter to insert", so it works without a mouse.
- Bottom line: a one-line intro and a "Browse all at once" escape hatch.

## Observe: the insert sequence (timings from the bundle)
| t (ms) | what happens |
|---|---|
| 0 | disc released over the tray (drop tolerance: within 0.44 of the recess) |
| 0-520 | disc settles: `scale 1.045 -> 0.998 -> 1` (cubic-bezier(.2,.7,.3,1)) and its shadow shrinks from a lifted 7px 15px 8px blur to a contact 0 1px 1px |
| 0-700 | disc glides to the tray centre (`seat`, cubic-bezier(.2,.8,.25,1)) |
| 700-1600 | tray, door and seated disc slide up into the drive together (`close`, cubic-bezier(.55,.04,.38,1), 900 ms) |
| 1600 | drive LED turns green (stage 4) and the disc spins in the drive: 0 -> 720 deg (ease in), -> 2160 (linear), -> 2880 (ease out) |
| 4160 | "ready"; 5510 the archive page is revealed and the scene fades out (0.26 s) |
| reduced motion | the whole thing takes 80 ms |

- 16% of the time the tray hesitates while opening (pauses at 45% for 170 ms): a small imperfection that makes it feel mechanical.
- Held disc: lifts (18 px), grows a bigger shadow (9px 22px 10px), tilts toward the pointer's motion; its rainbow sheen
  (a conic gradient masked to the data area) turns with the tilt and the disc's position on screen.
- Drop away from the tray: the disc springs back to its spot (0.46 s, cubic-bezier(.22,.8,.3,1.08): a tiny overshoot).
- Sound: a recorded pick-up click, a contact click, a drive whirr; tones for UI.
- After reading, the page header shows the mounted disc with an eject button; ejecting reverses the tray.

## What makes it feel good
1. Physical layering: housing, tray, door and disc move as separate pieces with one shared easing.
2. Weight: lift + bigger shadow on pick-up, a squash on landing, a spring-back with overshoot.
3. Waiting is a show: tray closes, LED, spin-up, spin-down. Nobody minds 4 seconds.
4. Words follow state in one balloon instead of many labels.
5. A keyboard path (Enter to insert) and a reduced-motion path (80 ms) exist from the start.

## How Stackyard uses it (see docs/build-log.md, 11-10)
- Every stack is a disc: the label is a 1-bit print of its first card plus a handwritten-style name, like a CD-R.
- The drive is the way in: drag a disc to the tray (or click it, or press Enter), the tray closes, the disc spins, the stack opens.
- The AI burns a new disc while it builds: a blank CD-R in a burner, a laser ring moving outward, the dye darkening behind it.
  When the build passes its checks the tray opens with the finished disc, and you put it in to play.
- A blank stack is a blank CD-R you write on yourself.
- Eject from a stack puts the disc back on the desk.
