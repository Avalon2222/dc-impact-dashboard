"""Tes src/laporan.py: cek kualitas, laporan Markdown, teks bagikan."""
import pandas as pd

from src import hitung, laporan
from src.muat_data import muat_data_center


def _idx(hasil: pd.DataFrame) -> pd.DataFrame:
    return hasil.set_index("pemeriksaan")


def _estimasi(df: pd.DataFrame) -> pd.DataFrame:
    return hitung.tambah_kolom_estimasi(df, utilisasi=0.6, pue=1.5, wue=1.8,
                                        kwh_per_kapita_tahun=1300, liter_per_orang_hari=150, orang_per_rumah_tangga=4)


def test_cek_kualitas_dataset_asli_bersih():
    df = muat_data_center()
    hasil = _idx(laporan.cek_kualitas(df))
    assert hasil.loc["Jumlah fasilitas", "nilai"] == str(len(df))
    assert (hasil["status"] == "ok").all(), hasil[hasil["status"] != "ok"]


def test_cek_kualitas_menangkap_masalah():
    df = muat_data_center().head(6).copy()
    df["keyakinan"] = df["keyakinan"].astype(str)
    df.loc[df.index[1], "id"] = df.loc[df.index[0], "id"]
    df.loc[df.index[2], "lon"] = 50.0
    df.loc[df.index[3], "kapasitas_it_mw"] = 0
    df.loc[df.index[4], "tahun"] = 1980
    df.loc[df.index[5], "keyakinan"] = "pasti"
    df.loc[df.index[0], "keyakinan"] = "tinggi"
    df.loc[df.index[0], "url_sumber"] = ""
    hasil = _idx(laporan.cek_kualitas(df))
    assert hasil.loc["ID ganda", "nilai"] == "1"
    assert hasil.loc["Koordinat kosong atau di luar Indonesia", "nilai"] == "1"
    assert hasil.loc["Kapasitas IT kosong atau ≤ 0 MW", "status"] == "perhatian"
    assert hasil.loc["Tahun di luar 1995–2040", "nilai"] == "1"
    assert hasil.loc["Keyakinan di luar tinggi/sedang/rendah", "nilai"] == "1"
    assert hasil.loc["Keyakinan tinggi tanpa URL sumber", "nilai"] == "1"


def test_cek_kualitas_kosong():
    hasil = laporan.cek_kualitas(muat_data_center().iloc[0:0])
    assert len(hasil) == 1 and hasil.iloc[0]["status"] == "perhatian"
