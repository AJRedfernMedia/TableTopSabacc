"""Trace a black-on-white (or transparent) reference image into a square badge SVG: python3 tools/trace_badge.py ref.png out.svg"""
import sys, potrace, numpy as np
from PIL import Image
def trace(src, out, pad=0.06, drop=None):
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
    rgb = np.array(bg.convert("RGB")).astype(int); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    a = rgb.min(axis=2) < 170                      # any strong colour or black counts as ink
    if drop == "blue": a &= ~((b > r + 40) & (b > g))  # leave out blue fills (New Republic disc)
    ys, xs = np.nonzero(a); a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = a.shape; side = max(h, w); scale = 512 * (1 - 2 * pad) / side
    ox = (512 - w * scale) / 2; oy = (512 - h * scale) / 2
    a = np.pad(a, 2); ox -= 2 * scale; oy -= 2 * scale
    paths = potrace.Bitmap(~a).trace(turdsize=int(__import__("os").environ.get("TURD", "20")), alphamax=1.0, opttolerance=0.3)
    P = lambda pt: f"{ox + pt.x * scale:.0f} {oy + pt.y * scale:.0f}"
    d = []
    for c in paths:
        d.append("M" + P(c.start_point))
        for s in c.segments:
            d.append(("L" + P(s.c) + "L" + P(s.end_point)) if s.is_corner else ("C" + P(s.c1) + " " + P(s.c2) + " " + P(s.end_point)))
        d.append("Z")
    open(out, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><path fill="currentColor" fill-rule="evenodd" d="{"".join(d)}"/></svg>\n')
if __name__ == "__main__": trace(sys.argv[1], sys.argv[2], drop=sys.argv[3] if len(sys.argv) > 3 else None)
