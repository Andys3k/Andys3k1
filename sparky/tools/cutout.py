"""Remove the grey textured background from the source poses and align them on the feet.

Usage: python3 tools/cutout.py   (run from the sparky/ folder)
Writes sprites/<pose>.png: transparent, same canvas size, feet on the same baseline.
"""
from PIL import Image
import numpy as np
from scipy import ndimage

POSES = ["idle", "wave", "cheer", "think", "type"]
SRC = {"idle": "wave", "wave": "wave", "cheer": "cheer", "think": "think", "type": "type"}
OUT = 512  # output canvas, half the 1024 source

def cutout(path):
    rgb = np.array(Image.open(path).convert("RGB")).astype(int)
    mx, mn = rgb.max(2), rgb.min(2)
    sat = mx - mn
    # background candidates: greyish, mid brightness (the grey wall and its soft shadow)
    bgish = (sat < 42) & (mx < 222) & (mx > 55)
    lab, _ = ndimage.label(bgish)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    fg = ~bg
    fg = ndimage.binary_opening(fg, iterations=2)
    lab, n = ndimage.label(fg)
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool)
    body = 1 + int(np.argmax(sizes))
    keep[body] = True
    # keep sparkles: small saturated blobs (yellow / blue)
    for i in range(1, n + 1):
        if 25 < sizes[i - 1] and i != body:
            m = lab == i
            if (sat[m] > 70).mean() > 0.35:
                keep[i] = True
    fg = keep[lab]
    fg = ndimage.binary_fill_holes(ndimage.binary_closing(fg, iterations=2)) | fg
    rgba = np.dstack([rgb, fg * 255]).astype(np.uint8)
    return Image.fromarray(rgba), (lab == body)

imgs = {}
for pose in ["wave", "cheer", "think", "type"]:
    im, body = cutout(f"sprites/src/{pose}.png")
    ys, xs = np.nonzero(body)
    imgs[pose] = (im, ys.max())  # feet baseline
base = max(b for _, b in imgs.values())
for pose, (im, foot) in imgs.items():
    canvas = Image.new("RGBA", im.size, (0, 0, 0, 0))
    canvas.paste(im, (0, base - foot), im)
    canvas = canvas.resize((OUT, OUT), Image.NEAREST)
    canvas.save(f"sprites/{pose}.png")
    print(pose, "foot", foot, "->", base)
