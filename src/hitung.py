"""
hitung.py - Rumus estimasi dampak listrik & air data center.

Semua rumus di sini SEDERHANA dan TRANSPARAN. Tujuannya bukan angka yang
presisi, tapi angka yang masuk akal (order of magnitude) dan bisa diubah
asumsinya lewat slider di dashboard.

Istilah penting:
  - Kapasitas IT (MW) : daya maksimum yang bisa dipakai server.
  - Utilisasi         : seberapa penuh kapasitas itu terpakai (0-1).
  - PUE               : Power Usage Effectiveness = listrik total / listrik server.
                        PUE 1.5 -> tiap 1 kWh ke server, fasilitas total pakai 1.5 kWh.
  - WUE               : Water Usage Effectiveness = liter air per kWh listrik server.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

JAM_PER_TAHUN = 8760  # 365 hari x 24 jam
HARI_PER_TAHUN = 365


def _cek_utilisasi(utilisasi: float) -> None:
    """Utilisasi adalah porsi kapasitas yang terpakai, jadi harus di antara 0 dan 1 (bukan persen)."""
    if not 0 <= utilisasi <= 1:
        raise ValueError(f"utilisasi harus 0-1 (misalnya 0.6, bukan 60), dapat {utilisasi}")


def _cek_pue(pue) -> None:
    """PUE = listrik total / listrik server, jadi tidak mungkin di bawah 1. Bisa skalar atau Series per baris."""
    nilai = np.asarray(pue, dtype=float)
    if np.any(nilai < 1):
        raise ValueError(f"PUE tidak boleh di bawah 1 (listrik total selalu >= listrik server), dapat {pue}")
    # Asumsi tunggal NaN/inf lolos dari "< 1" lalu membuat semua estimasi ikut kosong/tak hingga.
    # Untuk Series per baris, NaN tetap boleh (fasilitas yang PUE-nya belum diketahui).
    if nilai.ndim == 0 and not np.isfinite(nilai):
        raise ValueError(f"PUE harus angka terhingga, dapat {pue}")
    # inf di Series per baris juga ditolak: satu fasilitas inf membuat total nasional ikut tak hingga.
    if np.any(np.isinf(nilai)):
        raise ValueError(f"PUE tidak boleh tak hingga, dapat {pue}")


def listrik_tahunan_gwh(kapasitas_it_mw: float, utilisasi: float, pue: float) -> float:
    """Estimasi konsumsi listrik total fasilitas per tahun, dalam GWh.

    Rumus:
        MW x utilisasi            -> daya server rata-rata (MW)
        x PUE                     -> daya total fasilitas (MW)
        x 8760 jam                -> energi per tahun (MWh)
        / 1000                    -> GWh

    Contoh: 10 MW, utilisasi 0.6, PUE 1.5
        10 x 0.6 x 1.5 x 8760 / 1000 = 78.84 GWh/tahun
    """
    _cek_utilisasi(utilisasi)
    _cek_pue(pue)
    return kapasitas_it_mw * utilisasi * pue * JAM_PER_TAHUN / 1000


def air_tahunan_m3(kapasitas_it_mw: float, utilisasi: float, wue_liter_per_kwh: float) -> float:
    """Estimasi pemakaian air pendingin per tahun, dalam meter kubik (m3).

    WUE didefinisikan per kWh LISTRIK SERVER (bukan listrik total), jadi
    di sini PUE tidak ikut dikalikan.

    Rumus:
        MW x utilisasi x 8760     -> energi server per tahun (MWh)
        x 1000                    -> kWh
        x WUE                     -> liter
        / 1000                    -> m3  (1 m3 = 1000 liter)

    Contoh: 10 MW, utilisasi 0.6, WUE 1.8
        10 x 0.6 x 8760 x 1000 x 1.8 / 1000 = 94608 m3/tahun (sekitar 94,6 ribu m3)
    """
    _cek_utilisasi(utilisasi)
    wue = np.asarray(wue_liter_per_kwh, dtype=float)
    if np.any(wue < 0):
        raise ValueError(f"WUE tidak boleh negatif (0 = tanpa air), dapat {wue_liter_per_kwh}")
    if wue.ndim == 0 and not np.isfinite(wue):
        raise ValueError(f"WUE harus angka terhingga, dapat {wue_liter_per_kwh}")
    if np.any(np.isinf(wue)):
        raise ValueError(f"WUE tidak boleh tak hingga, dapat {wue_liter_per_kwh}")
    kwh_server = kapasitas_it_mw * utilisasi * JAM_PER_TAHUN * 1000
    return kwh_server * wue_liter_per_kwh / 1000


def setara_penduduk_listrik(listrik_gwh: float, kwh_per_kapita_tahun: float) -> float:
    """Berapa orang Indonesia yang konsumsi listrik setahunnya setara angka ini?

    1 GWh = 1.000.000 kWh.
    """
    # "not >" juga menolak NaN; tak hingga ditolak karena hasilnya diam-diam jadi 0 orang.
    if not (kwh_per_kapita_tahun > 0 and np.isfinite(kwh_per_kapita_tahun)):
        raise ValueError("kwh_per_kapita_tahun harus lebih dari 0 dan terhingga")
    return listrik_gwh * 1_000_000 / kwh_per_kapita_tahun


def setara_penduduk_air(air_m3_tahun: float, liter_per_orang_hari: float) -> float:
    """Berapa orang yang kebutuhan air setahunnya setara angka ini?"""
    if not (liter_per_orang_hari > 0 and np.isfinite(liter_per_orang_hari)):
        raise ValueError("liter_per_orang_hari harus lebih dari 0 dan terhingga")
    liter_per_orang_tahun = liter_per_orang_hari * HARI_PER_TAHUN
    return air_m3_tahun * 1000 / liter_per_orang_tahun


def tambah_kolom_estimasi(
    df: pd.DataFrame,
    utilisasi: float,
    pue: float,
    wue: float,
    kwh_per_kapita_tahun: float,
    liter_per_orang_hari: float,
    orang_per_rumah_tangga: float = 4,
) -> pd.DataFrame:
    """Tambahkan kolom-kolom estimasi ke DataFrame data center.

    Kolom baru:
      listrik_gwh_tahun, air_m3_tahun, air_liter_hari,
      setara_orang_listrik, setara_orang_air,
      setara_rumah_tangga_listrik, setara_rumah_tangga_air
    """
    if not (orang_per_rumah_tangga > 0 and np.isfinite(orang_per_rumah_tangga)):
        raise ValueError("orang_per_rumah_tangga harus lebih dari 0 dan terhingga")
    hasil = df.copy()
    mw = hasil["kapasitas_it_mw"]

    hasil["listrik_gwh_tahun"] = listrik_tahunan_gwh(mw, utilisasi, pue)
    hasil["air_m3_tahun"] = air_tahunan_m3(mw, utilisasi, wue)
    hasil["air_liter_hari"] = hasil["air_m3_tahun"] * 1000 / HARI_PER_TAHUN

    hasil["setara_orang_listrik"] = setara_penduduk_listrik(
        hasil["listrik_gwh_tahun"], kwh_per_kapita_tahun
    )
    hasil["setara_orang_air"] = setara_penduduk_air(hasil["air_m3_tahun"], liter_per_orang_hari)

    hasil["setara_rumah_tangga_listrik"] = hasil["setara_orang_listrik"] / orang_per_rumah_tangga
    hasil["setara_rumah_tangga_air"] = hasil["setara_orang_air"] / orang_per_rumah_tangga

    return hasil


def format_angka(x: float, desimal: int = 0) -> str:
    """Format angka gaya Indonesia: titik ribuan, koma desimal. 1234567.8 -> '1.234.568'."""
    if pd.isna(x) or np.isinf(x):
        return "-"   # inf (mis. hasil bagi nol) jangan tampil sebagai "inf" di kartu metrik
    desimal = max(int(desimal), 0)   # presisi negatif membuat f-string ValueError
    if round(x, desimal) == 0:
        x = 0.0  # supaya -0.4 tidak tampil sebagai "-0"
    teks = f"{x:,.{desimal}f}"  # gaya Inggris: 1,234,567.8
    return teks.replace(",", "X").replace(".", ",").replace("X", ".")


def format_ringkas(x: float) -> str:
    """Angka besar jadi ringkas: 1.500.000 -> '1,5 juta', 12.300 -> '12,3 ribu', 2e12 -> '2,0 triliun'.
    Di bawah 10.000 ditulis utuh (2.300 tetap '2.300')."""
    if pd.isna(x) or np.isinf(x):
        return "-"
    # Cek dari satuan terbesar. Pakai nilai SETELAH dibulatkan, supaya
    # 999.960 jadi "1,0 juta" dan bukan "1.000,0 ribu".
    satuan = ((1_000_000_000_000, " triliun"), (1_000_000_000, " miliar"), (1_000_000, " juta"), (1_000, " ribu"))
    for batas, akhiran in satuan:
        if abs(round(x / batas, 1)) >= 1 and (batas > 1_000 or abs(round(x)) >= 10_000):
            return format_angka(x / batas, 1) + akhiran
    return format_angka(x, 0)


def per_operator(df: pd.DataFrame) -> pd.DataFrame:
    """Agregat per operator: jumlah fasilitas, kapasitas IT, listrik, dan air; urut dari listrik terbesar.

    Butuh kolom hasil ``tambah_kolom_estimasi``. Operator kosong digabung sebagai "Tidak diketahui".
    """
    kolom = ["operator", "fasilitas", "kapasitas_it_mw", "listrik_gwh_tahun", "air_m3_tahun", "porsi_listrik_persen"]
    if df.empty:
        return pd.DataFrame(columns=kolom)
    nama = df["operator"].fillna("").astype(str).str.strip().replace("", "Tidak diketahui")
    hasil = (
        df.assign(operator=nama)
        .groupby("operator", as_index=False)
        .agg(fasilitas=("operator", "size"), kapasitas_it_mw=("kapasitas_it_mw", "sum"),
             listrik_gwh_tahun=("listrik_gwh_tahun", "sum"), air_m3_tahun=("air_m3_tahun", "sum"))
    )
    total = hasil["listrik_gwh_tahun"].sum()
    hasil["porsi_listrik_persen"] = hasil["listrik_gwh_tahun"] / total * 100 if total else 0.0
    hasil = hasil.sort_values(["listrik_gwh_tahun", "operator"], ascending=[False, True], kind="mergesort")
    return hasil.reset_index(drop=True)[kolom]


# Intensitas karbon jaringan listrik Indonesia, perkiraan kasar: ~0,7 kg CO2 per kWh
# (didominasi PLTU batu bara; kisaran publik sekitar 0,65-0,85 tergantung tahun dan sistem).
FAKTOR_EMISI_KG_PER_KWH = 0.7


def emisi_ton_co2(listrik_gwh: float, faktor_kg_per_kwh: float = FAKTOR_EMISI_KG_PER_KWH) -> float:
    """Emisi CO2 (ton/tahun) dari konsumsi listrik: GWh x 1.000.000 kWh x kg/kWh / 1.000.

    Contoh: 100 GWh dengan 0,7 kg/kWh -> 70.000 ton CO2. Faktor negatif/inf/NaN ditolak.
    """
    if not (faktor_kg_per_kwh >= 0 and np.isfinite(faktor_kg_per_kwh)):
        raise ValueError("faktor_kg_per_kwh harus 0 atau lebih dan terhingga")
    return listrik_gwh * 1_000_000 * faktor_kg_per_kwh / 1000


def per_provinsi(df: pd.DataFrame) -> pd.DataFrame:
    """Agregat per provinsi: fasilitas, kapasitas IT, listrik, air, dan porsi listrik nasional; urut dari listrik terbesar.

    Butuh kolom hasil ``tambah_kolom_estimasi``. Provinsi kosong digabung sebagai "Tidak diketahui".
    """
    kolom = ["provinsi", "fasilitas", "kapasitas_it_mw", "listrik_gwh_tahun", "air_m3_tahun", "porsi_listrik_persen"]
    if df.empty:
        return pd.DataFrame(columns=kolom)
    nama = df["provinsi"].fillna("").astype(str).str.strip().replace("", "Tidak diketahui")
    hasil = (
        df.assign(provinsi=nama)
        .groupby("provinsi", as_index=False)
        .agg(fasilitas=("provinsi", "size"), kapasitas_it_mw=("kapasitas_it_mw", "sum"),
             listrik_gwh_tahun=("listrik_gwh_tahun", "sum"), air_m3_tahun=("air_m3_tahun", "sum"))
    )
    total = hasil["listrik_gwh_tahun"].sum()
    hasil["porsi_listrik_persen"] = hasil["listrik_gwh_tahun"] / total * 100 if total else 0.0
    hasil = hasil.sort_values(["listrik_gwh_tahun", "provinsi"], ascending=[False, True], kind="mergesort")
    return hasil.reset_index(drop=True)[kolom]


def bandingkan_fasilitas(df: pd.DataFrame, nama_a: str, nama_b: str) -> pd.DataFrame:
    """Dua fasilitas berdampingan: operator, status, kapasitas, listrik, air, dan setara orang.

    Kolom ``rasio`` = nilai A dibagi nilai B untuk baris angka (kosong bila B nol atau baris teks).
    Nama yang tidak ada di data ditolak dengan ValueError.
    """
    baris = {}
    for nama in (nama_a, nama_b):
        cocok = df[df["nama"] == nama]
        if cocok.empty:
            raise ValueError(f"Fasilitas {nama!r} tidak ada di data.")
        baris[nama] = cocok.iloc[0]
    a, b = baris[nama_a], baris[nama_b]
    metrik = [
        ("Operator", "operator", False), ("Status", "status", False),
        ("Kapasitas IT (MW)", "kapasitas_it_mw", True), ("Listrik (GWh/tahun)", "listrik_gwh_tahun", True),
        ("Air (m³/tahun)", "air_m3_tahun", True), ("Setara orang (listrik)", "setara_orang_listrik", True),
        ("Setara orang (air)", "setara_orang_air", True),
    ]
    hasil = []
    for label, kolom, angka in metrik:
        nilai_a, nilai_b = a.get(kolom), b.get(kolom)
        if angka:
            rasio = float(nilai_a) / float(nilai_b) if nilai_b and np.isfinite(nilai_b) else float("nan")
            hasil.append({"metrik": label, "a": format_ringkas(nilai_a), "b": format_ringkas(nilai_b), "rasio": rasio})
        else:
            hasil.append({"metrik": label, "a": str(nilai_a), "b": str(nilai_b), "rasio": float("nan")})
    return pd.DataFrame(hasil, columns=["metrik", "a", "b", "rasio"])


def temuan_cepat(df: pd.DataFrame) -> list[str]:
    """Kalimat temuan singkat: konsentrasi provinsi, fasilitas terbesar, porsi pipeline (dibangun + rencana).

    Butuh kolom hasil ``tambah_kolom_estimasi``. Data kosong menghasilkan list kosong.
    """
    if df.empty:
        return []
    kalimat = []
    prov = per_provinsi(df)
    if len(prov) and prov["listrik_gwh_tahun"].sum() > 0:
        kalimat.append(f"{prov.loc[0, 'provinsi']} menyerap {prov.loc[0, 'porsi_listrik_persen']:.0f}% "
                       f"estimasi listrik data center ({prov.loc[0, 'fasilitas']} fasilitas).")
    mw = pd.to_numeric(df["kapasitas_it_mw"], errors="coerce")
    if mw.notna().any():
        terbesar = df.loc[mw.idxmax()]
        kalimat.append(f"Fasilitas terbesar: {terbesar['nama']} ({format_angka(mw.max())} MW).")
    total_mw = mw.sum()
    if total_mw > 0 and "status" in df.columns:
        pipeline = mw[df["status"].isin(["dibangun", "rencana"])].sum()
        kalimat.append(f"{pipeline / total_mw * 100:.0f}% kapasitas masih dibangun atau direncanakan; "
                       "beban listrik dan air akan naik saat semuanya beroperasi.")
    return kalimat
