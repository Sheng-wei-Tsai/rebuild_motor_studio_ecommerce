"""Single-image rembg background remover. Call: python3 rembg_one.py <path>"""
import sys
from pathlib import Path
from rembg import remove, new_session
from PIL import Image

def main():
    if len(sys.argv) < 2:
        print("Usage: rembg_one.py <image_path>")
        sys.exit(1)

    path = Path(sys.argv[1])
    if not path.exists():
        print(f"File not found: {path}")
        sys.exit(1)

    session = new_session("u2net")

    with open(path, "rb") as f:
        data = f.read()

    output = remove(data, session=session)

    img = Image.open(__import__("io").BytesIO(output))
    img.save(str(path), "WEBP", lossless=True)

    final = Image.open(path)
    print(f"OK {path.name} {final.size} {final.mode}")

if __name__ == "__main__":
    main()
