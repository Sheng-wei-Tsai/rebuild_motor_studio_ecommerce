"""Turns the light measured by neon.py and photo.py into pictures that brighten whatever lies under them.

    uv run --with pillow --with numpy python scripts/chest/light.py /tmp/neon /tmp/chest public/neon

A picture cannot add light, so each pixel gets the colour and the opacity that turn the wall (or the dark metal) under it into
the same thing lit. No blend modes: only opacity changes on the page, which every phone can do without repainting.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

# the tubes that go on and off together on the page
LAYERS = {"frame": ["frame"], "name": ["hao", "fa"], "road": ["road"], "da": ["da"]}
HALO = 2.6  # as in neon.py
ROOM = dict(wide=2.2, tall=5)  # the eye opens up a little for the darker parts of the room
WALL = np.array([0x55, 0x5A, 0x5F]) / 255  # what the light falls on where the sign's own picture is empty
GAIN, HOT, BLOOM = 1.15, 5.0, ((2.2, 0.10), (7, 0.05), (20, 0.03), (56, 0.018))
# where the page shows the sign (chest.css, the numbers of SIGN in photo.py), and the frame of its picture (neon.py)
SIGN, FRAME = dict(wide=(0.57, 0.284), tall=(0.45, -0.235)), (-58, -42, 560, 300)


def to_linear(v):
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def to_screen(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


def blur(a, s):
    h, w = a.shape[:2]
    p = int(min(3 * s, 200)) + 1
    a = np.pad(a, ((p, p), (p, p), (0, 0)))
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None, None], np.fft.rfftfreq(a.shape[1])[None, :, None]
    out = np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * np.exp(-2 * np.pi**2 * s * s * (fx * fx + fy * fy)), s=a.shape[:2], axes=(0, 1))
    return np.maximum(out[p:p + h, p:p + w], 0)


def bloom(light, k):
    """The veil a lens lays around something this bright. k: pixels of this picture per pixel of a 1960 wide one."""
    hot = np.minimum(light, 30)
    veil = sum(blur(hot, s * k) * a for s, a in BLOOM)
    top = light.max(axis=2, keepdims=True)
    return light * np.minimum(1, HOT / np.maximum(top, 1e-6)) + veil  # the glass itself keeps its colour


def lit(under, light, gain=GAIN):
    """under: colours on screen, 0 to 1. Returns those colours with the light added, the way film would take it."""
    x = -np.log1p(-np.clip(to_linear(under), 0, 0.995))
    return to_screen(1 - np.exp(-(x + light * gain)))


def layer(under, light, gain=GAIN, keep=1):
    """The picture that, laid over `under`, shows it lit."""
    t = lit(under, light, gain)
    a = np.clip(((t - under) / np.maximum(1 - under, 0.02)).max(axis=2, keepdims=True), 0, 1)
    c = np.where(a > 0.002, np.clip((t - under * (1 - a)) / np.maximum(a, 0.002), 0, 1), 0)
    return np.dstack([c, a * keep])


def edge(h, w, share):
    """1 inside, falling softly to 0 at the border."""
    def ramp(n, m):
        d = np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / m
        d = np.clip(d, 0, 1)
        return d * d * (3 - 2 * d)
    m = share * w
    return (ramp(h, m)[:, None] * ramp(w, m)[None])[..., None]


def save(a, path, width, quality=70, alpha=60):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
    im = im.resize((width, round(width * im.height / im.width)), Image.LANCZOS)
    im.save(path + ".webp", quality=quality, alpha_quality=min(alpha, 60), method=6)  # only for browsers without AVIF
    im.save(path + ".avif", quality=max(quality - 8, 40), speed=3, subsampling="4:2:0")
    print(os.path.basename(path), im.size, *(os.path.getsize(path + e) for e in (".webp", ".avif")))


def over(under, top):
    return under * (1 - top[..., 3:]) + top[..., :3] * top[..., 3:]


if __name__ == "__main__":
    src, room, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    off = np.asarray(Image.open(f"{src}/sign.png").convert("RGBA")) / 255
    h, w = off.shape[:2]
    off = off.copy()
    off[..., 3:] *= edge(h, w, 0.05)  # the shadow ends softly
    under = over(np.broadcast_to(WALL, (h, w, 3)), off)
    window = edge(h, w, 0.11)
    seen, places = under, {}
    for name, members in LAYERS.items():
        light = sum(bloom(np.load(f"{src}/lit-{g}.npy"), w / 1960) for g in members)
        pic = layer(under, light, keep=window)
        seen = over(seen, pic)
        # only the part that shines, in shares of the sign's picture
        ys, xs = (np.nonzero((pic[..., 3] > 0.012).any(axis=a))[0] for a in (1, 0))
        x0, x1, y0, y1 = xs[0], xs[-1] + 1, ys[0], ys[-1] + 1
        places[name] = [round(float(v), 4) for v in (x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h)]
        save(pic[y0:y1, x0:x1], f"{out}/lit-{name}", round(1000 * (x1 - x0) / w), 58, 85)
    save(off, f"{out}/sign", 1280, 58, 85)  # the first thing a phone waits for after the bench
    # the rest of the light, on the room
    def rest(name, rect):
        light = np.load(f"{name}.npy")
        gh, gw = light.shape[:2]
        inner = np.zeros((gh, gw, 1))
        x0, y0, x1, y1 = (round(v) for v in (rect[0] * gw, rect[1] * gh, rect[2] * gw, rect[3] * gh))
        win = np.asarray(Image.fromarray(window[..., 0].astype(np.float32)).resize((x1 - x0, y1 - y0), Image.BILINEAR))
        cy0, cy1, cx0, cx1 = max(0, y0), min(gh, y1), max(0, x0), min(gw, x1)
        if cy1 > cy0:
            inner[cy0:cy1, cx0:cx1, 0] = win[cy0 - y0:cy1 - y0, cx0 - x0:cx1 - x0]
        return np.minimum(light, 3), 1 - inner
    light, keep = rest(f"{src}/halo", ((1 - 1 / HALO) / 2,) * 2 + ((1 + 1 / HALO) / 2,) * 2)
    gh, gw = light.shape[:2]
    save(layer(np.broadcast_to(WALL, light.shape), blur(light, 3), GAIN, keep * edge(gh, gw, 0.2)), f"{out}/halo", 320, 60, 100)
    for layout, ratio in (("wide", 2.4), ("tall", 0.98)):
        width, bottom = SIGN[layout]
        u = width / 442  # one unit of the sign in stage heights
        x0, y0 = 0.5 + (FRAME[0] - 222) * u / ratio, bottom - (204 - FRAME[1]) * u
        light, keep = rest(f"{room}/glow-{layout}", (x0, y0, x0 + FRAME[2] * u / ratio, y0 + FRAME[3] * u))
        save(layer(np.broadcast_to(WALL * 0.9, light.shape), blur(light, 0.5), GAIN * ROOM[layout], keep), f"{out}/glow-{layout}", 1700 if layout == "wide" else 760, 52, 90)
    # the things on the wall, with soft ends to their shadows
    for name in ("phone-body", "phone-lead", "phone-handset", "calendar", "pull"):
        pic = np.asarray(Image.open(f"{src}/{name}.png").convert("RGBA")) / 255
        if name != "pull":
            pic = pic * np.concatenate([np.ones((*pic.shape[:2], 3)), edge(*pic.shape[:2], 0.07)], 2)
        save(pic, f"{out}/{name}", dict(calendar=440, pull=96).get(name, 520), 74, 85)
    json.dump(places, open(os.path.join(os.path.dirname(__file__), "../../src/lib/neon.json"), "w"), indent=1)
    Image.fromarray((np.clip(np.vstack([under, seen]), 0, 1) * 255).astype(np.uint8)).save(f"{src}/preview.png")
