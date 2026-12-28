"""Rebuild the offline elevation samples. Requires Python, numpy and Pillow.
Run from repo root. These are numerical DEM samples, never displayed as images.
Mapzen Terrain Tiles (Terrarium) on AWS, see docs/V3.10更新说明.md.
"""
import base64
from concurrent.futures import ThreadPoolExecutor
import json
import math
from pathlib import Path
import re
import subprocess

import numpy as np
from PIL import Image

cache = Path("logs/elevation")
cache.mkdir(parents=True, exist_ok=True)
level = 8
size = 256 * (2**level)
samples = 72
cities = re.findall(r'\["([^"]+)", "(?:wei|shu|wu)", ([\d.]+), ([\d.]+),', Path("src/kingdoms/atlas.ts").read_text("utf8"))
assert len(cities) == 45


def grid(lon, lat):
    rad = math.radians(float(lat))
    cx = (float(lon) + 180) * size / 360
    cy = (1 - math.asinh(math.tan(rad)) / math.pi) * size / 2
    # North up, 96 km wide. Average the terrain within each sample.
    side = round(96 * size / (40075 * math.cos(rad)))
    return round(cx - side / 2), round(cy - side / 2), side


def tiles(x, y, side):
    for j in range(y // 256, (y + side - 1) // 256 + 1):
        for i in range(x // 256, (x + side - 1) // 256 + 1):
            yield i, j


def download(key):
    i, j = key
    file = cache / f"{level}-{i}-{j}.png"
    if not file.exists():
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{level}/{i}/{j}.png"
        temp = file.with_suffix(".part")
        subprocess.run(["curl", "-fsS", "--retry", "3", "--max-time", "45", url, "-o", str(temp)], check=True)
        with Image.open(temp) as dem:
            assert dem.size == (256, 256)
            dem.verify()
        temp.replace(file)
    return file


coordinates = {name: grid(x, y) for name, x, y in cities}
keys = sorted(set(k for box in coordinates.values() for k in tiles(*box)))
print(len(keys), "DEM tiles", flush=True)
with ThreadPoolExecutor(max_workers=5) as pool:
    for index, file in enumerate(pool.map(download, keys), 1):
        if index % 10 == 0:
            print(index, file, flush=True)

out = {}
for name, (x, y, side) in coordinates.items():
    heights = np.zeros((side, side))
    for i, j in tiles(x, y, side):
        with Image.open(download((i, j))) as dem:
            rgb = np.asarray(dem, dtype=float)
            meters = rgb[:,:,0]*256 + rgb[:,:,1] + rgb[:,:,2]/256 - 32768
        a, b = i*256 - x, j*256 - y
        left, right = max(0,a), min(side,a+256)
        top, bottom = max(0,b), min(side,b+256)
        heights[top:bottom,left:right] = meters[top-b:bottom-b,left-a:right-a]
    idx = np.arange(side)*samples//side
    bins = (idx[:, None] * samples + idx).ravel()
    reduced = np.bincount(bins, heights.ravel()) / np.bincount(bins)
    out[name] = base64.b64encode(reduced.round().astype("<i2").tobytes()).decode()
Path("data/seats-elevation.json").write_text(json.dumps(out, indent=2, ensure_ascii=False)+"\n", "utf8")
print("Done", len(out))
