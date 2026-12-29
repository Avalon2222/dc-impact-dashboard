"""
segarkan.py - Memperbarui data atlas dari internet, dijalankan tiap minggu oleh GitHub Actions.

Yang diunduh ulang hanya sumber yang memang berubah: OpenStreetMap, Epoch AI, daftar
fasilitas terbuka, listrik Ember, kabel laut, dan nama kota. Lapisan air, iklim, gempa,
dan penduduk hampir tidak berubah dan ukurannya lebih dari 1 GB, jadi hasil hitungnya
tersimpan di repo dan dibangun terpisah lewat bangun_grid.py dan lingkungan.py.

Satu sumber yang sedang mati tidak menghentikan pembaruan selama unduhan sebelumnya masih
ada. Hasil akhirnya diperiksa dulu: kalau jumlah kampus atau dayanya melompat tidak wajar,
data lama dikembalikan dan skrip berhenti dengan galat.

    python scripts/atlas/segarkan.py
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
import zipfile
from pathlib import Path

import requests

AKAR = Path(__file__).resolve().parents[2]
CACHE = AKAR / ".cache" / "atlas"
MENTAH = CACHE / "mentah"
SKRIP = Path(__file__).parent
SITUS = AKAR / "web" / "public" / "data" / "sites.json"
META = AKAR / "web" / "data" / "meta.json"

EPOCH = "https://epoch.ai/data/data_centers"
TERBUKA = "https://kiankyars.github.io/datacenter-atlas/downloads/latest"
EMBER = "https://files.ember-energy.org/public-downloads/generation/outputs"
BATAS = "https://naciscdn.org/naturalearth/10m/cultural"
KABEL = "https://www.submarinecablemap.com/api/v3"

# tujuan: (alamat, ukuran terkecil yang masuk akal dalam KB, potongan teks yang harus ada di awal berkas)
SUMBER = {
    CACHE / "epoch" / "data_centers.csv": (f"{EPOCH}/data_centers.csv", 40, "Current power (MW)"),
    CACHE / "epoch" / "data_center_timelines.csv": (f"{EPOCH}/data_center_timelines.csv", 100, "Construction status"),
    CACHE / "terbuka" / "projects.csv": (f"{TERBUKA}/projects.csv", 2000, "last_observed_physical_status"),
    CACHE / "terbuka" / "sites.csv": (f"{TERBUKA}/sites.csv", 600, "country"),
    CACHE / "terbuka" / "evidence.csv": (f"{TERBUKA}/evidence.csv", 1500, "url"),
    CACHE / "cities5000.zip": ("https://download.geonames.org/export/dump/cities5000.zip", 3000, None),
    MENTAH / "ember_yearly.csv": (f"{EMBER}/release_generation_yearly_global.csv", 8000, "Emissions intensity"),
    MENTAH / "ember_us.csv": (f"{EMBER}/release_us_subnational_generation_yearly.csv", 900, "State code"),
    MENTAH / "owid.csv": ("https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv", 4000, "iso_code"),
    MENTAH / "gppd.csv": ("https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv", 6000, "primary_fuel"),
    MENTAH / "cables.json": (f"{KABEL}/cable/cable-geo.json", 300, "FeatureCollection"),
    MENTAH / "landings.json": (f"{KABEL}/landing-point/landing-point-geo.json", 150, "FeatureCollection"),
    MENTAH / "penduduk.json": ("https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&per_page=400&mrnev=1", 20, "SP.POP.TOTL"),
    MENTAH / "adm0.zip": (f"{BATAS}/ne_10m_admin_0_countries.zip", 3000, None),
    MENTAH / "adm1.zip": (f"{BATAS}/ne_10m_admin_1_states_provinces.zip", 8000, None),
}


def unduh(tujuan: Path, alamat: str, kb: int, tanda: str | None) -> bool:
    tujuan.parent.mkdir(parents=True, exist_ok=True)
    for ke in range(3):
        try:
            r = requests.get(alamat, timeout=120, headers={"User-Agent": "aquarius-atlas/1.0"})
            r.raise_for_status()
            if len(r.content) < kb * 1024:
                raise ValueError(f"hanya {len(r.content) // 1024} KB")
            if tanda and tanda.encode() not in r.content[:20_000]:
                raise ValueError(f"bentuknya berubah, '{tanda}' tidak ada")
            tujuan.write_bytes(r.content)
            print(f"  {tujuan.name}: {len(r.content) // 1024} KB")
            return True
        except Exception as e:  # noqa: BLE001 - satu sumber boleh gagal
            print(f"  {alamat}: {e}", file=sys.stderr)
            time.sleep(4 * (ke + 1))
    return False


def ambil() -> None:
    for tujuan, (alamat, kb, tanda) in SUMBER.items():
        if unduh(tujuan, alamat, kb, tanda):
            continue
        if not tujuan.exists():
            sys.exit(f"::error::{tujuan.name} gagal diunduh dan belum ada salinan lama.")
        print(f"::warning::{tujuan.name} gagal diunduh, memakai salinan sebelumnya.")
    with zipfile.ZipFile(CACHE / "cities5000.zip") as z:
        z.extract("cities5000.txt", CACHE)


def tetap(a: dict, b: dict) -> bool:
    """Sama isinya, di luar tanggal pembuatan dan tanggal basis data OpenStreetMap."""
    abai = {"asOf", "osm"}
    return {k: v for k, v in a.items() if k not in abai} == {k: v for k, v in b.items() if k not in abai}


def periksa(lama: dict, baru: dict) -> list[str]:
    """Alasan untuk menolak data baru. Kosong berarti aman."""
    masalah = []
    for nama, bawah, atas in (("sites", 0.93, 1.25), ("countries", 0.95, 1.2), ("operators", 0.9, 1.3), ("buildings", 0.9, 1.3), ("mw", 0.85, 1.35), ("mwKnown", 0.85, 1.4)):
        r = baru[nama] / lama[nama]
        if not bawah <= r <= atas:
            masalah.append(f"{nama} dari {lama[nama]} menjadi {baru[nama]}")
    return masalah


def main() -> int:
    situs_lama, meta_lama = (json.loads(p.read_text(encoding="utf-8")) for p in (SITUS, META))
    print("Mengunduh sumber")
    ambil()
    for perintah in (["ambil_osm.py"], ["gabung.py"], ["perkaya.py", str(MENTAH)]):
        subprocess.run([sys.executable, str(SKRIP / perintah[0]), *perintah[1:]], check=True)

    situs, meta = (json.loads(p.read_text(encoding="utf-8")) for p in (SITUS, META))
    kembali = ["git", "-C", str(AKAR), "checkout", "--", "web/public/data", "web/data"]
    if masalah := periksa(meta_lama, meta):
        subprocess.run(kembali, check=True)
        print("::error::Data baru ditolak: " + "; ".join(masalah))
        return 1
    if tetap(situs_lama, situs) and tetap(meta_lama, meta):
        subprocess.run(kembali, check=True)
        print("Tidak ada yang berubah.")
        return 0
    a, b = ({r[0] for r in d["rows"]} for d in (situs_lama, situs))
    print(f"Berubah: {len(b - a)} kampus baru, {len(a - b)} hilang, total {len(b)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
