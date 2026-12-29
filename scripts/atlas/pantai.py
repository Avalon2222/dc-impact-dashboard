"""
pantai.py - Garis pantai sebagai medan jarak, untuk studio lokasi.

Kisi penilaian lokasinya 0,2 derajat, terlalu kasar untuk menggambar pantai. Berkas ini
menyimpan jarak tiap titik ke pantai terdekat (128 tepat di pantai, lebih besar di darat),
sehingga kartu grafis bisa menarik garis pantai yang halus dari gambar yang kecil.
Batas daratnya dari Natural Earth 1:10 juta.

    python scripts/atlas/pantai.py <folder data mentah>
"""

from __future__ import annotations

import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt

HALUS = 0.04  # derajat per piksel saat menghitung
KASAR = 3  # diperkecil sekian kali untuk berkas akhirnya
JANGKAU = 9  # piksel halus yang masih terekam di tiap sisi pantai


def main() -> None:
    w, h = round(360 / HALUS), round(180 / HALUS)
    darat = gpd.read_file(Path(sys.argv[1]) / "adm0.zip")["geometry"]
    m = rasterize(((g, 1) for g in darat), out_shape=(h, w), transform=from_origin(-180, 90, HALUS, HALUS), all_touched=True, dtype="uint8")
    d = distance_transform_edt(m).astype("float32") - distance_transform_edt(1 - m).astype("float32")
    d = np.clip(d / JANGKAU, -1, 1).reshape(h // KASAR, KASAR, w // KASAR, KASAR).mean(axis=(1, 3))
    keluar = Path(__file__).resolve().parents[2] / "web" / "public" / "data" / "grid" / "land.png"
    # 32 tingkat cukup: kartu grafis menghaluskan sisanya, dan berkasnya jadi seperempatnya.
    Image.fromarray((np.round((d * 0.5 + 0.5) * 31) * 255 / 31).astype("uint8")).save(keluar, optimize=True)
    print(keluar.name, d.shape, keluar.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
