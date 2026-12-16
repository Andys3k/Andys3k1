# Sparky – animated

Open `index.html` in a browser (or serve the folder) to see Sparky come alive.

![preview](preview.gif)

## How it moves
- **Cut out and lined up**: `tools/cutout.py` removes the grey background from the 4 source poses
  (`sprites/src/`) and lines every pose up on the same foot line, so pose changes don't jump.
- **Breathing**: a constant small squash and stretch, anchored at the feet. Each pose has its own rhythm
  (sway while waving, a fast bob while typing, a slow tilt while thinking, bouncing while cheering).
- **Smooth pose changes**: he squashes down, the drawing swaps at the bottom of the squash
  with a short crossfade, then he springs back up with a little overshoot.
- **Blinking**: eyelids are drawn over the eye whites (found by `tools/eyes.py`) every 2–5 s, sometimes a double blink.
- **Electric life**: pixel sparks, short lightning crackles and a brightness flicker.
- **Hops**: jumps with gravity, squashes on landing, and the shadow shrinks while he's in the air.

## Controls
Click him to cheer, type to make him type, press `1`–`4` to pick a pose, and turn `auto` off to stop the pose cycle.
He also leans toward your cursor.

`preview.mp4` / `preview.gif` are a recorded loop.
