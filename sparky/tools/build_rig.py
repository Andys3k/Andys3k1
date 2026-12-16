"""Cut Sparky into puppet parts so every limb can be animated on its own.

Run from the sparky/ folder:  python3 tools/build_rig.py
Reads  sprites/src/{wave,cheer,think,type}.png  (the 4 original 1024px poses)
Writes sprites/rig/*.png  and  sprites/rig/rig.json  (all coordinates in 512px stage space)

How it works
- The four poses share the same body drawing, so a per-pixel "medoid" across them
  (the pixel most poses agree on) gives a body with no arms, hands or sparkles.
- Gloves, shoes, mouths and brows are cut out of the pose where each appears.
- Arms, legs, pupils, eyelids and the keyboard are drawn in code (see index.html),
  which is what lets the hands travel smoothly from one pose to the next.
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = "sprites/src"
OUT = "sprites/rig"
POSES = ["wave", "cheer", "think", "type"]
os.makedirs(OUT, exist_ok=True)


def cutout(path):
    """Remove the grey background. Returns RGBA uint8 array (1024 px)."""
    rgb = np.array(Image.open(path).convert("RGB")).astype(int)
    mx, mn = rgb.max(2), rgb.min(2)
    sat = mx - mn
    bgish = (sat < 42) & (mx < 222) & (mx > 55)
    lab, _ = ndimage.label(bgish)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = ~np.isin(lab, list(edge))
    fg = ndimage.binary_opening(fg, iterations=2)
    return np.dstack([rgb, fg * 255]).astype(np.uint8)


A = {p: cutout(f"{SRC}/{p}.png") for p in POSES}
I = {p: A[p].astype(int) for p in POSES}


def colors(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return r, g, b


def is_blue(a):
    r, g, b = colors(a)
    return (b > r + 60) & (b > 120)


def is_yellow(a):
    r, g, b = colors(a)
    return (r > 190) & (g > 120) & (b < 120)


def is_cream(a):
    r, g, b = colors(a)
    return (r > 200) & (g > 185) & (b > 140) & (r - b < 90)


def largest(mask):
    lab, n = ndimage.label(mask)
    if n == 0:
        return mask
    s = ndimage.sum(mask, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(s)))


def save_part(name, rgba, mask, pivot_src=None):
    """Crop the masked pixels, downscale 2x (nearest) and save. Returns placement info in 512 space."""
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    # snap to even coordinates so the 2x downscale lines up with the body
    y0 -= y0 % 2; x0 -= x0 % 2; y1 += y1 % 2; x1 += x1 % 2
    part = rgba[y0:y1, x0:x1].copy()
    part[..., 3] = np.where(mask[y0:y1, x0:x1], 255, 0)
    im = Image.fromarray(part).resize(((x1 - x0) // 2, (y1 - y0) // 2), Image.NEAREST)
    im.save(f"{OUT}/{name}.png")
    info = {"src": f"{name}.png", "x": int(x0 // 2), "y": int(y0 // 2), "w": im.width, "h": im.height}
    if pivot_src:
        info["px"] = pivot_src[0] / 2 - x0 / 2   # pivot inside the image
        info["py"] = pivot_src[1] / 2 - y0 / 2
    return info


rig = {"size": 512}

# ---------------------------------------------------------------- body
stack = np.stack([I[p] for p in POSES])
dist = np.zeros(stack.shape[:3])
for i in range(4):
    for j in range(4):
        dist[i] += np.abs(stack[i] - stack[j]).sum(-1)
best = dist.argmin(0)
body = np.take_along_axis(stack, best[None, ..., None], 0)[0]
# face: upper face from "type" (no brows), lower face from "wave" (no mouth)
body[300:500, 400:700] = I["type"][300:500, 400:700]
body[500:610, 470:660] = I["wave"][500:610, 470:660]
# lower-left edge: arms overlap there in two poses, "type" is clean
body[540:700, 150:380] = I["type"][540:700, 150:380]
body[540:700, 380:440] = I["cheer"][540:700, 380:440]
# bottom-right: the raised shoe overlaps here in 3 poses; "think" stands flat
body[640:700, 600:820] = I["think"][640:700, 600:820]
al = body[..., 3] > 0
# eyes: fill the pupils with eye-white so pupils can be drawn (and moved) in code
cream = al & is_cream(body)
lab, _ = ndimage.label(cream)
eyes = []
for i, sl in enumerate(ndimage.find_objects(lab), 1):
    h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
    cy, cx = (sl[0].start + sl[0].stop) / 2, (sl[1].start + sl[1].stop) / 2
    if h > 50 and w > 50 and 300 < cy < 560 and 380 < cx < 720 and (lab[sl] == i).mean() > 0.5:
        m = ndimage.binary_fill_holes(lab == i)
        eyes.append(m)
eyes.sort(key=lambda m: np.nonzero(m)[1].mean())  # left eye first
white = np.median(body[cream & (eyes[0] | eyes[1])][:, :3], 0)
for m in eyes:
    body[m, :3] = white
al[700:] = False                     # legs + shoes are separate parts
al = ndimage.binary_fill_holes(largest(al))
body[..., 3] = al * 255
body8 = body.astype(np.uint8)
rig["body"] = save_part("body", body8, al)
rig["eyeWhite"] = "#%02x%02x%02x" % tuple(int(v) for v in white)
rig["eyes"] = []
for m in eyes:
    ys, xs = np.nonzero(m)
    rig["eyes"].append({"cx": (xs.min() + xs.max() + 1) / 4, "cy": (ys.min() + ys.max() + 1) / 4,
                        "rx": (xs.max() - xs.min() + 1) / 4, "ry": (ys.max() - ys.min() + 1) / 4})

# eye-white masks: pupils and eyelids are clipped to these. The left eye sits in front,
# so the right eye's mask leaves out the left eye and its outline.
eyeimg = body8.copy()
eyeimg[..., :3] = white
rig["eyeMask"] = [save_part("eye_L", eyeimg, eyes[0]),
                  save_part("eye_R", eyeimg, eyes[1] & ~ndimage.binary_dilation(eyes[0], iterations=9))]

# pupils in the original poses (gaze), relative to eye centre, normalised to the eye radius
rig["gaze"] = {}
for p in POSES:
    g = []
    for k, m in enumerate(eyes):
        r, gg, b = colors(I[p])
        dark = m & (r < 70) & (gg < 70) & (b < 80)
        dark = ndimage.binary_erosion(m, iterations=10) & dark   # ignore the outline
        ys, xs = np.nonzero(dark)
        e = rig["eyes"][k]
        g.append([round((xs.mean() / 2 - e["cx"]) / e["rx"], 3), round((ys.mean() / 2 - e["cy"]) / e["ry"], 3)])
    rig["gaze"][p] = g
    if p == "wave":   # pupil size, from the big left pupil
        lab2, n2 = ndimage.label(ndimage.binary_erosion(eyes[0], iterations=10) & (colors(I[p])[0] < 70))
        s2 = ndimage.find_objects(lab2)
        big = max(s2, key=lambda sl: (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start))
        rig["pupil"] = [(big[1].stop - big[1].start) / 4, (big[0].stop - big[0].start) / 4]

# ---------------------------------------------------------------- face overlays (mouths, brows)
eye_inner = ndimage.binary_erosion(eyes[0] | eyes[1], iterations=3)
face_box = np.zeros(al.shape, bool)
face_box[290:600, 400:700] = True
rig["face"] = {}
for p in POSES:
    if p == "wave":
        continue                    # no mouth in the waving drawing
    fb = face_box.copy()
    if p == "think":
        fb[522:, 560:] = False      # the thinking hand sits here
    d = np.abs(I[p][..., :3] - body[..., :3].astype(int)).sum(-1)
    fb[:480] = False                # mouth only; brows are drawn in code
    m = fb & (d > 90) & ~eye_inner & (I[p][..., 3] > 0)
    m = ndimage.binary_opening(m, iterations=1)
    m = ndimage.binary_dilation(m, iterations=2) & (d > 30) & fb & ~eye_inner
    lab, n = ndimage.label(m)
    r, g, b = colors(I[p])
    inky = ((r < 90) & (g < 90) & (b < 110)) | ((r > 180) & (g < 120) & (b < 140))   # outline or red/pink
    mouth = np.zeros_like(m)
    for i in range(1, n + 1):
        c = lab == i
        if c.sum() > 60 and inky[c].mean() > 0.3:
            mouth |= c
    mouth = largest(ndimage.binary_closing(mouth & ~is_blue(I[p]), iterations=2))
    mouth = ndimage.binary_fill_holes(mouth)
    ys, xs = np.nonzero(mouth)
    rig["face"][p] = save_part(f"mouth_{p}", A[p], mouth, ((xs.min() + xs.max()) / 2, ys.min()))

# ---------------------------------------------------------------- gloves
# name: (pose, clip box x0,y0,x1,y1 in 1024 src, wrist pivot in src)
GLOVES = {
    "wave":  ("wave",  (722, 300, 872, 470), (764, 446)),
    "open":  ("wave",  (250, 612, 382, 748), (346, 632)),
    "point": ("type",  (748, 418, 880, 528), (762, 494)),
    "cheerL": ("cheer", (150, 290, 296, 440), (278, 414)),
    "cheerR": ("cheer", (725, 236, 864, 372), (752, 360)),
    "chin":  ("think", (566, 522, 694, 636), (684, 600)),
    "fist":  ("think", (336, 622, 456, 730), (394, 636)),
}
rig["gloves"] = {}
for name, (p, (x0, y0, x1, y1), piv) in GLOVES.items():
    a = A[p]
    box = np.zeros(al.shape, bool)
    box[y0:y1, x0:x1] = True
    # glove = everything in the box that is not the clean body, not the blue arm and not a sparkle
    diff = np.abs(a[..., :3].astype(int) - body[..., :3].astype(int)).sum(-1)
    notbody = ~al | (diff > 70)
    m = box & (a[..., 3] > 0) & notbody & ~is_blue(a) & ~is_yellow(a)
    m = ndimage.binary_opening(m, iterations=1)
    m = ndimage.binary_fill_holes(largest(m))
    # drop thin strays (bits of the arm outline): keep only what sits next to the solid hand
    m &= ndimage.binary_dilation(ndimage.binary_opening(m, iterations=4), iterations=5)
    m = largest(m)
    core = m & is_cream(a)
    # keep only the hand itself once it is at stage size (drops single stray pixels)
    small = m[::2, ::2]
    lab_s, n_s = ndimage.label(small)
    if n_s > 1:
        keep = np.isin(lab_s, 1 + np.argsort(ndimage.sum(small, lab_s, range(1, n_s + 1)))[-1:])
        m = m & np.kron(keep, np.ones((2, 2), bool))[:m.shape[0], :m.shape[1]]
    info = save_part("glove_" + name, a, m, piv)
    # direction from the wrist toward the centre of the hand: used to aim the forearm
    ys, xs = np.nonzero(core)
    info["ang"] = float(np.arctan2(ys.mean() - piv[1], xs.mean() - piv[0]))
    # fingertip: the glove pixel farthest from the wrist (512 space, relative to the wrist)
    ys, xs = np.nonzero(m)
    k = int(np.argmax((xs - piv[0]) ** 2 + (ys - piv[1]) ** 2))
    info["tip"] = [float(xs[k] - piv[0]) / 2, float(ys[k] - piv[1]) / 2]
    rig["gloves"][name] = info

# ---------------------------------------------------------------- shoes
SHOES = {
    "walkL": ("wave",  (362, 732, 572, 892), (432, 748)),
    "walkR": ("wave",  (592, 664, 820, 842), (622, 694)),
    "standL": ("think", (326, 730, 510, 886), (464, 748)),
    "standR": ("think", (526, 720, 736, 872), (566, 738)),
}
rig["shoes"] = {}
for name, (p, (x0, y0, x1, y1), piv) in SHOES.items():
    a = A[p]
    box = np.zeros(al.shape, bool)
    box[y0:y1, x0:x1] = True
    m = box & (a[..., 3] > 0) & ~is_blue(a) & ~al     # not blue leg, not body
    m = ndimage.binary_opening(m, iterations=2)
    m = ndimage.binary_fill_holes(largest(m))
    rig["shoes"][name] = save_part("shoe_" + name, a, m, piv)

# hips (where the legs leave the body) and shoulders, src/2
rig["hips"] = [[226, 340], [286, 340]]
rig["shoulders"] = [[205, 262], [312, 250]]

with open(f"{OUT}/rig.json", "w") as f:
    json.dump(rig, f, indent=1)
with open(f"{OUT}/rig.js", "w") as f:      # same data as a script, so index.html also works from file://
    f.write("window.RIG = " + json.dumps(rig) + ";\n")
print(json.dumps({k: (v if k in ("eyes", "gaze") else "...") for k, v in rig.items()}, indent=1))
