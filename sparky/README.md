# Sparky – animated

Open `index.html` in a browser (or serve the folder) to see Sparky come alive.

![preview](preview.gif)

Sparky is a **puppet**, not a slideshow of the 4 drawings. He is rebuilt every frame from parts, so his
hands travel from one pose to the next and his fingers really type.

## How it's built

`tools/build_rig.py` cuts the 4 original drawings (`sprites/src/`) into parts in `sprites/rig/`:

- **Body**: all 4 drawings share the same body, so the pixel most of them agree on gives a clean body
  with no arms, hands or sparkles. The pupils are filled in, so the eyes can move.
- **Gloves** (7 hand shapes), **shoes** (walking and standing) and **mouths**, each with its joint
  (wrist, ankle) marked.
- `rig.json` / `rig.js`: where every part sits, plus the eye shapes, pupil size and each pose's gaze.

`index.html` animates the parts. Everything drawn in code uses the same pixel size as the drawings:

- **Arms and legs** are rubber-hose tubes (outline, shading, highlight), drawn in code between the shoulder or hip
  and the glove or shoe. Arms grow out of a spiky "fur core", so they seem to come out of the fluff.
- **Hands move between poses** along an arc around the body. They swap glove shape halfway with a small
  squash, overshoot a little on a spring, and trail behind fast moves (follow-through). The hand that travels
  farther leaves first.
- **Typing**: a pixel keyboard pops in. Two code-drawn gloves seen from above type on it, and each
  keystroke presses one finger onto a key, which lights up. In between, he sometimes lifts a hand to point.
  If you type, he presses the same keys.
- **Feet** stay flat on the ground in every pose.
- **Face**: the pupils follow your cursor and blink (with a closed-eye lash line). The brows move with
  each mood, and the mouth pops closed and open when it changes.
- **Body**: breathing squash and stretch, a dip before each pose change, happy bounces that keep his feet on the
  ground, a jelly wobble, sparks, lightning crackles, and thought bubbles while thinking.
- **Embed mode**: `index.html?embed` shows just Sparky on a transparent background, steered by the page around him
  with `postMessage` (`pose`, `tap`, `look`, `bounce`). Sparky Chat (`../chat`) uses this.

## Controls
Click him to cheer, type to make him type, or press the buttons to pick a pose. Turn `auto` off to stop the
pose cycle.

## Rebuild the parts
```
pip install numpy scipy pillow
python3 tools/build_rig.py
```

`preview.mp4` / `preview.gif` are a recorded loop.
