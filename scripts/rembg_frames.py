"""
AI background removal using rembg for all 360 frames with scene/gradient backgrounds,
and for static bike images that still have non-transparent backgrounds.
"""
import os
import glob
import sys
from PIL import Image
from rembg import remove, new_session

BASE = os.path.join(os.path.dirname(__file__), "..", "public", "bikes")
BASE = os.path.abspath(BASE)

# 360 frame bikes with scene/gradient backgrounds (not flood-fillable)
FRAME_BIKES = [
    ("kymco-ak550-2024", 6),
    ("kymco-dtx360", 9),
    ("kymco-like-125", 8),
    ("sym-adxtg-399", 7),
    ("sym-clbcu-125", 12),
    ("sym-duke-125", 8),
    ("sym-e-woo", 6),
    ("sym-jet-sr-125", 8),
    ("sym-krnbt-125", 6),
    ("sym-maxsym-gt-399", 14),
    ("sym-z1-attila-125", 6),
]

# Static image bikes that may still have backgrounds
STATIC_BIKES = [
    "sym-maxsym-tl-508",
    "sym-vivo-125",
    "sym-woo-115",
    "sym-ttlbt-508",
    "sym-legend-125",
    "sym-wolf-125-new",
    "sym-cruisym-278",
]


def needs_removal(path: str) -> bool:
    """Return True if the image corner pixel is opaque (not already transparent)."""
    try:
        img = Image.open(path).convert("RGBA")
        tl = img.getpixel((0, 0))
        return tl[3] > 10
    except Exception:
        return False


def process(path: str, session) -> None:
    try:
        with open(path, "rb") as f:
            data = f.read()
        output = remove(data, session=session)
        with open(path, "wb") as f:
            f.write(output)
        img = Image.open(path)
        print(f"    OK {os.path.basename(path)} {img.size} {img.mode}")
    except Exception as e:
        print(f"    ERR {path}: {e}")


def main():
    print("Loading rembg session (u2net model)...")
    session = new_session("u2net")
    print("Session ready.\n")

    # Process 360 frames
    for bike, frame_count in FRAME_BIKES:
        frame_dir = os.path.join(BASE, bike, "360")
        if not os.path.isdir(frame_dir):
            print(f"[SKIP] {bike} — no 360 dir")
            continue
        print(f"[{bike}] {frame_count} frames")
        for i in range(frame_count):
            p = os.path.join(frame_dir, f"{i}.webp")
            if not os.path.exists(p):
                print(f"  frame {i} missing")
                continue
            if not needs_removal(p):
                print(f"  frame {i} already transparent — skip")
                continue
            print(f"  frame {i}...", end=" ", flush=True)
            process(p, session)

    # Process static images
    print("\n── Static images ──")
    for bike in STATIC_BIKES:
        p = os.path.join(BASE, bike, "main.webp")
        if not os.path.exists(p):
            print(f"[SKIP] {bike} — no main.webp")
            continue
        if not needs_removal(p):
            print(f"[OK] {bike} already transparent")
            continue
        print(f"[{bike}]...", end=" ", flush=True)
        process(p, session)

    print("\nDone.")


if __name__ == "__main__":
    main()
