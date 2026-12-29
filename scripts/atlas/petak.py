"""
petak.py - Menyiapkan data lingkungan per titik untuk studio lokasi dan API.

Empat belas lapisan 0,1 derajat dijadikan petak 10 x 10 derajat yang dipadatkan satu-satu, supaya server cukup
membaca satu petak kecil ketika seseorang menilai satu titik di peta.

Keluaran:
  web/data/ground.bin   petak yang dipadatkan, disambung jadi satu
  web/data/ground.json  urutan lapisan dan letak tiap petak
  web/data/places.json  kota di atas 50.000 jiwa untuk pencarian tempat (GeoNames, CC BY 4.0)
  web/public/data/cities.json  kota di atas 100.000 jiwa dengan enam nilai kriteria, calon lokasi di studio

    python scripts/atlas/petak.py <folder data mentah>
"""

from __future__ import annotations

import csv
import io
import json
import sys
import zipfile
import zlib
from pathlib import Path

import numpy as np
from PIL import Image

AKAR = Path(__file__).resolve().parents[2]
GRID = AKAR / "web/public/data/grid"
KELUAR = AKAR / "web/data"
CACHE = AKAR / ".cache/atlas"
LAPIS = ["stress", "stress30", "stress50", "riverine", "coastal", "drought", "wetbulb", "wetbulbmax", "quakes", "quakes7", "cyclones", "carbon", "cable", "people"]


def petak() -> None:
    a = np.stack([np.array(Image.open(GRID / f"{n}.png")) for n in LAPIS])
    darat = a[LAPIS.index("carbon")] != 255
    isi, letak, di = [], {}, 0
    for b in range(18):
        for k in range(36):
            s = np.s_[b * 100 : b * 100 + 100, k * 100 : k * 100 + 100]
            if not darat[s].any():
                continue
            z = zlib.compress(a[(slice(None), *s)].tobytes(), 9)
            letak[f"{b}-{k}"] = [di, len(z)]
            isi.append(z)
            di += len(z)
    (KELUAR / "ground.bin").write_bytes(b"".join(isi))
    (KELUAR / "ground.json").write_text(json.dumps({"layers": LAPIS, "step": 0.1, "tile": 100, "at": letak}, separators=(",", ":")))
    print(f"{len(letak)} petak, {di / 1e6:.1f} MB")


def tempat() -> None:
    berkas = CACHE / "cities5000.txt"
    baris = open(berkas, encoding="utf-8") if berkas.exists() else io.TextIOWrapper(zipfile.ZipFile(CACHE / "cities5000.zip").open("cities5000.txt"), encoding="utf-8")
    kota = []
    for r in csv.reader(baris, delimiter="\t", quoting=3):
        orang = int(r[14] or 0)
        if orang < 50_000 and r[7] != "PPLC" or r[7] == "PPLX":
            continue
        kota.append([r[1], r[2] if r[2] != r[1] else "", r[8], r[10] if r[8] == "US" else "", round(float(r[4]), 3), round(float(r[5]), 3), orang])
    kota.sort(key=lambda k: -k[6])
    (KELUAR / "places.json").write_text(json.dumps(kota, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(kota)} kota")


def calon(mentah: Path) -> None:
    """Kota yang jadi calon lokasi. Nilainya dibaca dari gambar yang sama dengan warna di peta, 0 bagus dan 100 buruk."""
    import geopandas as gpd
    import pandas as pd

    # Pemakaian listrik nasional, supaya negara yang jaringannya terlalu kecil bisa disisihkan.
    peta = gpd.read_file(CACHE / "adm0.zip", ignore_geometry=True)
    kode = dict(zip(peta["ISO_A3_EH"], peta["ISO_A2_EH"]))
    e = pd.read_csv(mentah / "ember_yearly.csv")
    e = e[e["Electricity source"].isin(["Demand", "Total generation"]) & e["Generation (TWh)"].notna()].sort_values(["Year", "Electricity source"], ascending=[True, False])
    twh = {kode[k]: round(float(v), 1) for k, v in e.groupby("ISO 3 code")["Generation (TWh)"].last().items() if k in kode}
    a, b, c = (np.array(Image.open(GRID / f"siting-{n}.png")).astype(int) for n in "abc")
    kota, tiap = [], {}
    for nama, _, iso2, daerah, lat, lon, orang in json.loads((KELUAR / "places.json").read_text(encoding="utf-8")):
        tiap[iso2] = tiap.get(iso2, 0) + 1
        if orang < 30_000 or orang < 100_000 and tiap[iso2] > 6 or iso2 not in twh:
            continue
        i, j = min(899, int((90 - lat) / 0.2)), int((lon + 180) / 0.2) % 1800
        if c[i, j, 2] < 128:
            continue
        nilai = (a[i, j, 0], b[i, j, 2], b[i, j, 1], max(a[i, j, 1], a[i, j, 2], b[i, j, 0]), c[i, j, 0], c[i, j, 1])
        kota.append([nama, iso2, daerah, round(lat, 2), round(lon, 2), round(orang / 1000), *(round(int(v) / 2.54) for v in nilai)])
    (AKAR / "web/public/data/cities.json").write_text(json.dumps({"twh": twh, "rows": kota}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(kota)} calon")


if __name__ == "__main__":
    petak()
    tempat()
    calon(Path(sys.argv[1]))
