# What the portal on contentarchitecture.dev does, and what Stackyard took from it

Recon done with the Playwright MCP on Nov 8, 2026: read the page's own script chunks (the spiral scene is one 16 KB chunk), watched the gestures, read the shaders. Nothing was copied. The Stackyard version in `src/app/fx/portalRings.ts` is written from this description, with its own words, palette and shaders.

## The effect
- One WebGL2 canvas, one instanced draw call. About thirty concentric rings of glyphs, each ring turning at its own speed (inner rings faster, neighbours in opposite directions).
- Each glyph is an instance: ring radius, start angle, speed, size, atlas index, ring number. The vertex shader does everything: turn, melt, ripple, hold.
- Letters live in one arc of a ring; the rest of the slots are dots. Words repeat with one to three empty slots between.
- Hover: letters within a radius of the pointer melt to dots (a hashed threshold makes it a stipple, not a hard disc).
- Click and hold: charge climbs over about 0.9 s. Rings tighten toward the centre, a hashed subset of glyphs trembles, a few flicker to dots, the natural turning stops. The label under the pointer changes: "Click & hold", "Keep holding", "Release".
- Release after a full hold: a ripple leaves the centre (smoothstep radius, bell falloff, fade in and out). Glyphs under the wave melt, grow and are pushed outward; each ring gets an angular kick as the wave passes.
- Scroll: the page's scroll drives a camera (zoom, twist, a "light" circle that crumbles glyphs and reveals the next section). Scroll speed spins the rings.
- Entrance: rings fade in as an expanding ripple reaches their radius.
- Pauses off screen and in hidden tabs; reduced motion draws one still frame.

## What Stackyard does with it
- The words are HyperTalk ("ON MOUSEUP GO TO NEXT CARD."), in Pixelify Sans, cream on night plum, warming to lantern yellow while held.
- Hold and release is the way into the computer: release after a full charge dives the rings and an iris grows out of the portal onto `/stackyard`. A short click only ripples.
- Scroll zooms and twists the rings slowly as the hero leaves; fast scrolling spins them.
- Pip's glove points at the rings.
- Keyboard: the portal is a button; Enter or Space dives. Reduced motion: still picture, no dive animation. No WebGL2: the old wave lines come back.