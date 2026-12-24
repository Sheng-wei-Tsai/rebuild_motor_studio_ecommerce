"""Two small tiles for the site's surfaces: roller-painted wall and brushed steel.

    uv run --with pillow --with numpy python scripts/brand/textures.py
"""
import numpy as np
from PIL import Image

rng = np.random.default_rng(8)


def blur(a, sx, sy):
    """Gaussian blur that wraps round, so the tile has no seam."""
    h, w = a.shape
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
    a = np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi**2 * ((fx * sx) ** 2 + (fy * sy) ** 2))).real
    return (a - a.mean()) / a.std()


def save(name, light, strength, quality):
    """White where the surface catches light, black where it falls away; strength is the opacity."""
    v = np.clip(light, -2.4, 2.4) / 2.4
    rgb = np.repeat(((v > 0) * 255).astype(np.uint8)[..., None], 3, 2)
    alpha = (np.abs(v) * strength * 255).astype(np.uint8)
    Image.fromarray(np.dstack([rgb, alpha]), "RGBA").save(f"public/assets/{name}.webp", quality=quality, alpha_quality=40, method=6)


bumps = blur(rng.normal(size=(150, 150)), 1.5, 1.5) + 0.7 * blur(rng.normal(size=(150, 150)), 3.2, 3.2)
save("wall", bumps - np.roll(bumps, (1, 1), (0, 1)) * 0.75, 0.085, 10)
save("steel", blur(rng.normal(size=(96, 512)), 60, 0.45), 0.16, 10)
