"""
relief.py - Menyimpan relief dunia versi ringan untuk tampilan awal bola dunia.

Ubin ketinggian aslinya ada di Terrain Tiles (AWS Open Data). Zoom 0 sampai 3 disalin ke
web/public/data/dem supaya bentuk benua langsung tampil sebelum ubin rinci datang.
Ketinggian dibulatkan (4 m di darat, 32 m di laut) supaya berkasnya kecil.

    python scripts/atlas/relief.py
"""

from __future__ import annotations

import io
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

TUJUAN = Path(__file__).resolve().parents[2] / "web" / "public" / "data" / "dem"
ASAL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"
ZOOM = 3


def satu(z: int, x: int, y: int) -> int:
    with urllib.request.urlopen(ASAL.format(z, x, y), timeout=60) as r:
        a = np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB")).astype(float)
    t = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    bulat = np.where(t >= 0, np.maximum(np.round(t / 4) * 4, 1), np.minimum(np.round(t / 32) * 32, -2)) + 32768
    k = np.zeros(a.shape, np.uint8)
    k[..., 0], k[..., 1] = bulat // 256, bulat % 256
    p = TUJUAN / str(z) / str(x) / f"{y}.webp"
    p.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(k).save(p, lossless=True, quality=100, method=6)
    return p.stat().st_size


if __name__ == "__main__":
    ubin = [(z, x, y) for z in range(ZOOM + 1) for x in range(2**z) for y in range(2**z)]
    with ThreadPoolExecutor(8) as kerja:
        besar = list(kerja.map(lambda u: satu(*u), ubin))
    print(len(besar), "ubin,", round(sum(besar) / 1e6, 2), "MB")
