# Peabody House: how the motion actually works

Read from their public JS bundles on 2026-11-08 (saved in `C:\Users\hites\Desktop\ai-website-cloner-template\docs\research\peabodyhouse\src\`). This is a description of behaviour and algorithms, to be reimplemented from scratch. Their model, fonts and artwork are not reused.

## 1. Wave lines ("line displacement")
- WebGL 1, one `<canvas>` appended inside each `.js-line-displacement` element (hero aside, footer). `pointer-events: none`, `powerPreference: low-power`, no antialias, alpha on.
- Each line is a triangle-strip ribbon, not a 1 px GL line. The vertex shader pushes vertices along the curve normal. Stroke half-width is `uMaxThickness` (0.8 px) and tapers to 0.6 of that where the line is steep. Analytic edge anti-aliasing in the fragment shader; sub-pixel strokes keep a 1 px core and fade alpha.
- Line spacing: 10 px (`Wo`). Line count is `round(height/10)+1` plus margin, clamped 16..200. Horizontal resolution: one sample per 6 px.
- Shape: each line's Y offset is domain-warped fractal noise (value noise, 2 octaves, warp strength 1.35 and 0.9) sampled in a frame rotated by 0.45 rad. Noise seeds differ for hero [885.1, 357.3] and footer [613.2, 291.5]. Amplitude is 10.5 x spacing x 2 (hero x1.5), clamped to 13 x spacing. Hero amplitude fades in from the top (zo = 1/12) and a smoothstep keeps the bottom flat.
- After shaping, lines are made not to cross: a forward and backward pass applies a smooth-min / smooth-max with a minimum gap of 0.5 x spacing and smoothing 1.5 x spacing, averaged.
- Curves are drawn through Hermite (Catmull-Rom style) interpolation, 1 to 48 sub-steps per segment.
- Pointer: on `mousemove` anywhere (window), if inside the element, each line gets a target offset `sign(d) * 12.5 * exp(-d^2 / 60^2)` where `d` is the vertical distance from the pointer to that line at the pointer's x. Current offsets chase targets with `+= (target - current) * 0.2` per frame and targets decay `*= 0.9` per frame. The shader adds a Gaussian bump in x (radius 60 px) so lines bulge away from the cursor and settle back. Rendering stops when all offsets are under 0.05.
- Music mode adds `sin(t*2.5 + idx*0.6 + x*0.015) * 6` jiggle, eased in over 700 ms.
- Pauses: IntersectionObserver (100 px margin) so only visible instances animate; stops when the tab is hidden; a global "pause all animations" toggle and `prefers-reduced-motion` render one still frame.
- Colours: line `rgb(30,30,30)` on paper, `#FAF6F3` when a dark mode toggle is on.

## 2. The hand (desktop only, width >= 767)
- Three.js scene in a fixed canvas on the right (`~me` of the viewport width, full height), orthographic camera at 45 deg elevation, pointer-events none, lazy-loaded after idle (2 s timeout).
- A rigged GLB (`/models/hand.glb`): bones `bone_palm_*`, `bone_finger_{index,middle,ring,pinky}_{01,02,03}`, thumb bones. Finger curl per finger: index .18, middle .42, ring .7, pinky .95.
- Intro: starts 26 units below its rest pose, fingers half curled, then after 0.6 s tweens up and into rest over 1.6 s (`power2.out` position, `power2.inOut` rotation and fingers).
- Scroll: first 0.52 x viewport height, the hand "leans" by up to 0.4 as scrollY grows (`quickTo`, 0.35 s). Past that point it exits: canvas slides right (`xPercent`), 0.35 s `power2.out` pose change, 0.4 s `power2.in` slide. Scrolling back to the top re-enters it over 0.45 s.
- `data-hand-point="cta"`: on certain tiles the hand "snaps" to point at the call to action. Sequence: slide in 0.55 s `power3.out`, fold pinky/ring/middle fingers into a fist-point pose over 0.6 s, hold ~1.23 s, then slide out 0.5 s `power3.in` with 8 deg rotation.
- One "conductor" owns the animation: only one of intro / enter / exit / snap runs at a time; a new one kills the old.

## 3. Smooth scroll and links
- Lenis 1.3.23 (`html.lenis`).
- CTA lines: a 200-point SVG `<path>` of quadratic segments with a 2 px radius dot at the end. On hover the path ripples (wave amplitude 18, speed, decay 0.15). Source constants in `displacement-engine.js` (function `nl`, past the part excerpted here).
- Nav links have two stacked text layers (`nav-label__text--regular`, `--active`) for a swap on hover.

## 4. Other pieces in the fixed header
- Spotify embed button (flyout player with a waveform: 4 to 8 bars, GSAP scaleY loops), search button, contact (copy email, light/dark pill toggle, "Pause all animations"), mobile menu.
- First-load reveal keyframe `first-load-reveal`.

## 5. Eyes
Six `eye-cell` tokens, each an SVG: coloured iris, black pupil, white highlight. Pupils follow the pointer.

## 6. CTA line (read from `nl` in the bundle)
- Each `.cta` gets a `span.cta-line` holding an `<svg>` with one `<path>` and one `<circle r=2>` at the right end.
- The path is built from N points along the line (one per 4 px, between 12 and 160 points) joined by `Q` segments: `M0 y`, then `Q x_i y_i midX midY`, ending at the last point.
- Pointer influence: distance from the pointer to the link's box; inside 200 px it counts, with weight `1 - d/200`. A Gaussian bump of height `22 * weight * (1 - |dy|/halfHeight)` (sign flips with which side of the line the pointer is on) centred on the pointer x, sigma 18 px.
- Scroll influence: scroll speed (px per 16.7 ms) is smoothed (`*0.82` per frame), scaled by 1.1 and clamped to [-8, 8+] to drive a standing cosine wave along the line, with a negative lobe `0.55` times as tall on each side and a fade-out `0.45`-wide skirt.
- Both amounts chase their targets with `+= (target - current) * 0.12`; the loop sleeps when they are under 0.05. The end 72 px of the line is eased flat with a smoothstep so the ends stay pinned.
- Only instances in view (IntersectionObserver, 100 px margin) are updated. The whole thing pauses on `visibilitychange` and the pause-all toggle.

## 7. Hero eyes
- SVG `viewBox 0 0 816 137`: a dark first cell (white eye) then five cells with 1 px dividers; each eye is `circle` (iris) + `g.pupil-group` (pupil circle `#26211E` + highlight circle `#FAF6F3`). The pupil group moves toward the pointer, limited to a small radius (constants in `chunks_B2syyq62.js`, function `uf`: base radius 50, iris 49, pupil 25, travel `i - n - 16`). Class `twinkle` on the highlight.
