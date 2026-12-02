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


def test_laporan_markdown_lengkap():
    df = _estimasi(muat_data_center())
    teks = laporan.laporan_markdown(df, 0.6, 1.5, 1.8)
    assert teks.startswith("# Data Center Impact: estimasi listrik dan air")
    assert "Asumsi: utilisasi 60%, PUE 1.50, WUE 1.80 L/kWh." in teks
    assert f"Fasilitas: **{len(df)}**" in teks
    assert "## Provinsi dengan estimasi listrik terbesar" in teks and "| Jawa Barat |" in teks
    assert "## Operator teratas" in teks


def test_laporan_markdown_pue_per_lokasi_dan_kosong():
    df = _estimasi(muat_data_center())
    teks = laporan.laporan_markdown(df, 0.6, pd.Series([1.4, 1.6]), 1.8)
    assert "PUE 1.50 (rata-rata model per lokasi)" in teks
    assert "Tidak ada fasilitas" in laporan.laporan_markdown(df.iloc[0:0], 0.6, 1.5, 1.8)


def test_teks_bagikan_lengkap_dan_dipotong():
    df = _estimasi(muat_data_center())
    teks = laporan.teks_bagikan(df)
    assert teks.startswith(f"Data Center Impact: {len(df)} data center (")
    prov_teratas = hitung.per_provinsi(df).iloc[0]["provinsi"]
    assert "GWh listrik/tahun, setara" in teks and f"{prov_teratas} menyerap" in teks
    assert teks.endswith("#DataCenter #Energi") and len(teks) <= 280
    pendek = laporan.teks_bagikan(df, batas=40)
    assert len(pendek) <= 40 and pendek.endswith("…")


def test_teks_bagikan_kosong():
    assert "tidak ada fasilitas" in laporan.teks_bagikan(_estimasi(muat_data_center()).iloc[0:0])
