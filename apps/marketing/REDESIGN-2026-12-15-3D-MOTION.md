# 3D station model: motion pass (2026-12-15)

Owner: "yes add motion to the 3d model". Files: `public/dollhouse/scene.js`, `public/dollhouse/index.html`.

The model already had an opening sequence, crane moves between rooms, ambient life and
signal rings. All of it is off for a visitor whose system asks for reduced motion
(owner rule 2026-09-27), which is why it looked still on the Production PC.

Added:
- **Motion chip** in the view bar. The system setting stays the default; the chip is the
  visitor's own choice for the visit (sessionStorage `bc-motion`), on or off. Turning it on
  replays the opening sequence. `?motion=1|0` still outranks it for QA.
- **Weight**: a drag that is still moving glides to a stop; the wheel eases to its new
  distance about the cursor (one notch is still about 12%).
- **Closed building breathes**: left alone 5 s it lifts its floors slightly and sets them
  down, three times at most.
- **Room arrival**: numbered pins land one after another; the rail's copy rises in; the back
  button rises into place; controls answer a press (scale 0.97).
- **First frame**: the canvas fades in once the first frame is drawn.
- **Reduced motion**: camera cuts dip and dissolve (a fade, no movement); rail copy fades.

Measured in headless Edge (1440x900, 53-60 fps): wheel 219.9 -> 196.7 (want 196.4) over
~350 ms; glide +13.6 units over ~0.8 s after release, none after a held release; peek
13.14 -> 14.25 -> 13.14; overview framing identical to the previous build (219.6).
Reduced: zoom and pan instant, no peek, no pin animation, `dfade` only.
Not measured: Safari, Firefox, a real phone.
