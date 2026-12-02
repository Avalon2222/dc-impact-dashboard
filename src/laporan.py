"""Laporan dan pemeriksaan kualitas dataset data center.

Fungsi murni (tanpa Streamlit) supaya mudah diuji: memeriksa kesehatan tabel fasilitas, menyusun laporan
Markdown dari estimasi yang sedang ditampilkan, dan membuat teks ringkas yang siap dibagikan.
"""
from __future__ import annotations

import pandas as pd

from src import hitung

KEYAKINAN_SAH = {"tinggi", "sedang", "rendah"}
# Kotak kasar wilayah Indonesia; titik di luar kotak hampir pasti salah ketik.
LAT_MIN, LAT_MAX, LON_MIN, LON_MAX = -11.5, 6.5, 94.5, 141.5


def cek_kualitas(df: pd.DataFrame) -> pd.DataFrame:
    """Pemeriksaan kualitas tabel fasilitas: kolom pemeriksaan, nilai, status ("ok" / "perhatian")."""
    baris: list[tuple[str, str, str]] = []

    def catat(nama: str, nilai: int | float | str, bermasalah: bool) -> None:
        baris.append((nama, str(nilai), "perhatian" if bermasalah else "ok"))

    catat("Jumlah fasilitas", len(df), len(df) == 0)
    if df.empty:
        return pd.DataFrame(baris, columns=["pemeriksaan", "nilai", "status"])

    dobel = int(df["id"].duplicated().sum())
    catat("ID ganda", dobel, dobel > 0)

    lat = pd.to_numeric(df["lat"], errors="coerce")
    lon = pd.to_numeric(df["lon"], errors="coerce")
    luar = int((lat.isna() | lon.isna() | (lat < LAT_MIN) | (lat > LAT_MAX) | (lon < LON_MIN) | (lon > LON_MAX)).sum())
    catat("Koordinat kosong atau di luar Indonesia", luar, luar > 0)

    mw = pd.to_numeric(df["kapasitas_it_mw"], errors="coerce")
    mw_aneh = int((mw.isna() | (mw <= 0)).sum())
    catat("Kapasitas IT kosong atau ≤ 0 MW", mw_aneh, mw_aneh > 0)

    tahun = pd.to_numeric(df["tahun"], errors="coerce")
    tahun_aneh = int(((tahun < 1995) | (tahun > 2040)).sum())
    catat("Tahun di luar 1995–2040", tahun_aneh, tahun_aneh > 0)

    keyakinan = df["keyakinan"].fillna("").astype(str).str.strip().str.lower()
    keyakinan_asing = int((~keyakinan.isin(KEYAKINAN_SAH)).sum())
    catat("Keyakinan di luar tinggi/sedang/rendah", keyakinan_asing, keyakinan_asing > 0)

    url = df["url_sumber"].fillna("").astype(str).str.strip()
    tinggi_tanpa_url = int(((keyakinan == "tinggi") & url.eq("")).sum())
    catat("Keyakinan tinggi tanpa URL sumber", tinggi_tanpa_url, tinggi_tanpa_url > 0)

    return pd.DataFrame(baris, columns=["pemeriksaan", "nilai", "status"])
