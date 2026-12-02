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


def laporan_markdown(df: pd.DataFrame, utilisasi: float, pue: float | pd.Series, wue: float, n_teratas: int = 5) -> str:
    """Laporan Markdown: asumsi, total estimasi, provinsi dan operator teratas (butuh kolom hasil tambah_kolom_estimasi)."""
    pue_teks = f"{float(pue):.2f}" if not isinstance(pue, pd.Series) else f"{pue.mean():.2f} (rata-rata model per lokasi)"
    baris = [
        "# Data Center Impact: estimasi listrik dan air",
        "",
        f"Asumsi: utilisasi {utilisasi:.0%}, PUE {pue_teks}, WUE {wue:.2f} L/kWh.",
        "",
    ]
    if df.empty:
        baris.append("_Tidak ada fasilitas yang cocok dengan filter._")
        return "\n".join(baris)
    baris += [
        f"- Fasilitas: **{len(df)}** dengan kapasitas IT **{hitung.format_angka(df['kapasitas_it_mw'].sum())} MW**",
        f"- Estimasi listrik: **{hitung.format_angka(df['listrik_gwh_tahun'].sum())} GWh/tahun** "
        f"(setara {hitung.format_ringkas(df['setara_orang_listrik'].sum())} orang)",
        f"- Estimasi air: **{hitung.format_ringkas(df['air_m3_tahun'].sum())} m³/tahun** "
        f"(setara {hitung.format_ringkas(df['setara_orang_air'].sum())} orang)",
    ]
    for kalimat in hitung.temuan_cepat(df):
        baris.append(f"- {kalimat}")
    prov = hitung.per_provinsi(df).head(n_teratas)
    baris += ["", "## Provinsi dengan estimasi listrik terbesar", "", "| Provinsi | Fasilitas | MW | GWh/tahun | Porsi |", "|---|---|---|---|---|"]
    baris += [f"| {r.provinsi} | {r.fasilitas} | {hitung.format_angka(r.kapasitas_it_mw)} | "
              f"{hitung.format_angka(r.listrik_gwh_tahun)} | {r.porsi_listrik_persen:.0f}% |" for r in prov.itertuples()]
    oper = hitung.per_operator(df).head(n_teratas)
    baris += ["", "## Operator teratas", "", "| Operator | Fasilitas | MW | GWh/tahun |", "|---|---|---|---|"]
    baris += [f"| {r.operator} | {r.fasilitas} | {hitung.format_angka(r.kapasitas_it_mw)} | {hitung.format_angka(r.listrik_gwh_tahun)} |"
              for r in oper.itertuples()]
    baris += ["", "_Estimasi dari kapasitas IT yang dipublikasikan; bukan pengukuran. Diolah di Data Center Impact Dashboard._"]
    return "\n".join(baris)


def teks_bagikan(df: pd.DataFrame, batas: int = 280) -> str:
    """Satu paragraf pendek (maks. `batas` karakter) yang merangkum estimasi saat ini, siap ditempel ke media sosial."""
    if df.empty:
        return "Data Center Impact: tidak ada fasilitas yang cocok dengan filter saat ini."
    prov = hitung.per_provinsi(df)
    teks = (
        f"Data Center Impact: {len(df)} data center ({hitung.format_angka(df['kapasitas_it_mw'].sum())} MW IT) diperkirakan "
        f"memakai {hitung.format_angka(df['listrik_gwh_tahun'].sum())} GWh listrik/tahun, setara "
        f"{hitung.format_ringkas(df['setara_orang_listrik'].sum())} orang. "
    )
    if not prov.empty:
        teks += f"{prov.iloc[0]['provinsi']} menyerap {prov.iloc[0]['porsi_listrik_persen']:.0f}%. "
    teks += "#DataCenter #Energi"
    if len(teks) > batas:
        teks = teks[: batas - 1].rstrip() + "…"
    return teks
