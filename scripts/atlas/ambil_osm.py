"""
ambil_osm.py - Mengunduh semua data center yang dipetakan di OpenStreetMap.

Hasilnya disimpan mentah di .cache/atlas/osm.json (tidak masuk repo) dan dibaca
oleh gabung.py. Data OpenStreetMap berlisensi ODbL 1.0, (c) kontributor OpenStreetMap.

    python scripts/atlas/ambil_osm.py
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import requests

CACHE = Path(__file__).resolve().parents[2] / ".cache" / "atlas"
CERMIN = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
KUERI = """
[out:json][timeout:170];
(
  nwr["telecom"="data_center"];
  nwr["telecom"="data_centre"];
  nwr["building"="data_center"];
  nwr["building"="data_centre"];
  nwr["man_made"="data_center"];
  nwr["office"="data_center"];
  nwr["proposed:telecom"="data_center"];
  nwr["construction:telecom"="data_center"];
  nwr["construction"="data_center"];
);
out geom qt;
"""


def main() -> int:
    CACHE.mkdir(parents=True, exist_ok=True)
    tujuan = CACHE / "osm.json"
    for url in CERMIN:
        for _ in range(2):
            try:
                r = requests.post(url, data={"data": KUERI}, timeout=200, headers={"User-Agent": "landfall-atlas/1.0"})
                r.raise_for_status()
                isi = r.json()
                n = len(isi["elements"])
                if n < 4000:  # jawaban terpotong lebih berbahaya daripada data lama
                    raise ValueError(f"hanya {n} objek")
                tujuan.write_text(json.dumps(isi), encoding="utf-8")
                print(f"OSM: {n} objek, basis data per {isi['osm3s']['timestamp_osm_base']}")
                return 0
            except Exception as e:  # noqa: BLE001 - pindah ke server cermin berikutnya
                print(f"  {url}: {e}", file=sys.stderr)
                time.sleep(8)
    if tujuan.exists():
        print("::warning::Semua server Overpass gagal, memakai unduhan sebelumnya.")
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
