"""Find the two big eye whites in each pose sprite and write sprites/eyes.json (for blinking)."""
from PIL import Image
import numpy as np, json
from scipy import ndimage
out = {}
for p in ["wave", "cheer", "think", "type"]:
    a = np.array(Image.open(f"sprites/{p}.png")).astype(int)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    cream = (al > 0) & (r > 215) & (g > 205) & (b > 165) & (r - b < 70)
    lab, n = ndimage.label(cream)
    cands = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        cnt = (lab[sl] == i).sum()
        fill = cnt / (h * w)
        cy, cx = (sl[0].start + sl[0].stop) / 2, (sl[1].start + sl[1].stop) / 2
        if h > 25 and w > 25 and fill > 0.55 and 130 < cy < 300 and 150 < cx < 380:
            cands.append((cnt, [sl[1].start, sl[0].start, w, h]))
    cands.sort(reverse=True)
    out[p] = [c[1] for c in cands[:2]]
    print(p, cands[:3])
json.dump(out, open("sprites/eyes.json", "w"))
