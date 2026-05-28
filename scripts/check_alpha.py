"""Print alpha statistics for an image. Output: semi=X.X% opaque=Y.Y% mode=Z"""
import sys
from pathlib import Path
from PIL import Image
import numpy as np

def main():
    if len(sys.argv) < 2:
        print("Usage: check_alpha.py <image_path>")
        sys.exit(1)
    path = Path(sys.argv[1])
    img = Image.open(path).convert("RGBA")
    a = np.array(img)[:, :, 3]
    total = a.size
    semi = int(np.sum((a > 10) & (a < 245)))
    opaque = int(np.sum(a >= 245))
    print(f"semi={100*semi/total:.1f}% opaque={100*opaque/total:.1f}% mode={img.mode} size={img.size}")

if __name__ == "__main__":
    main()
