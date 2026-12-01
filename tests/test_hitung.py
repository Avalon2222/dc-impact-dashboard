"""
Tes kecil untuk rumus di src/hitung.py.

Jalankan dengan:  python -m pytest tests/ -v
Kalau semua hijau (PASSED), rumusnya masih benar.
"""

import pandas as pd
import pytest

from src import hitung
from src.muat_data import muat_data_center, muat_parameter, muat_parameter_lengkap


def test_listrik_contoh_di_docstring():
    # 10 MW, utilisasi 0.6, PUE 1.5 -> 78.84 GWh (lihat docstring fungsinya)
    assert hitung.listrik_tahunan_gwh(10, 0.6, 1.5) == pytest.approx(78.84)


def test_air_contoh_di_docstring():
    # 10 MW, utilisasi 0.6, WUE 1.8 -> 94.608 m3
    assert hitung.air_tahunan_m3(10, 0.6, 1.8) == pytest.approx(94_608)


def test_pue_lebih_tinggi_listrik_lebih_banyak():
    assert hitung.listrik_tahunan_gwh(10, 0.6, 1.8) > hitung.listrik_tahunan_gwh(10, 0.6, 1.2)


def test_wue_nol_berarti_tanpa_air():
    assert hitung.air_tahunan_m3(100, 1.0, 0.0) == 0


def test_setara_penduduk_listrik():
    # 1 GWh = 1 juta kWh; kalau per orang 1000 kWh/tahun -> 1000 orang
    assert hitung.setara_penduduk_listrik(1, 1000) == pytest.approx(1000)


def test_setara_penduduk_air():
    # 365 m3 = 365.000 liter; 100 L/orang/hari x 365 hari = 36.500 L/orang/tahun -> 10 orang
    assert hitung.setara_penduduk_air(365, 100) == pytest.approx(10)


def test_format_angka_gaya_indonesia():
    assert hitung.format_angka(1234567.891, 1) == "1.234.567,9"
    assert hitung.format_ringkas(1_500_000) == "1,5 juta"


def test_dataset_bisa_dimuat_dan_valid():
    df = muat_data_center()
    assert len(df) > 10
    # Tidak ada koordinat yang kosong & semuanya di sekitar Indonesia
    assert df["lat"].between(-11, 6).all()
    assert df["lon"].between(95, 141).all()
    assert df["kapasitas_it_mw"].gt(0).all()
    assert set(df["status"].unique()) <= {"beroperasi", "dibangun", "rencana"}


def test_tambah_kolom_estimasi():
    df = muat_data_center()
    p = muat_parameter()
    hasil = hitung.tambah_kolom_estimasi(
        df, p["utilisasi"], p["pue"], p["wue"],
        p["listrik_per_kapita_kwh_tahun"], p["air_per_orang_liter_hari"],
    )
    for kolom in ["listrik_gwh_tahun", "air_m3_tahun", "setara_orang_listrik", "setara_orang_air"]:
        assert kolom in hasil.columns
        assert (hasil[kolom] >= 0).all()


def test_format_ringkas_semua_tingkat():
    assert hitung.format_ringkas(2_300_000_000) == "2,3 miliar"
    assert hitung.format_ringkas(12_500) == "12,5 ribu"
    assert hitung.format_ringkas(999) == "999"


def test_format_ringkas_naik_satuan_setelah_dibulatkan():
    assert hitung.format_ringkas(999_960) == "1,0 juta"          # bukan "1.000,0 ribu"
    assert hitung.format_ringkas(999_999_999) == "1,0 miliar"    # bukan "1.000,0 juta"
    assert hitung.format_ringkas(-2_500_000) == "-2,5 juta"


def test_format_nan_jadi_strip():
    assert hitung.format_angka(float("nan")) == "-"
    assert hitung.format_ringkas(float("nan")) == "-"


def test_rumah_tangga_turunan_dari_orang():
    df = pd.DataFrame({"kapasitas_it_mw": [10.0, 50.0]})
    hasil = hitung.tambah_kolom_estimasi(
        df, utilisasi=0.6, pue=1.5, wue=1.8,
        kwh_per_kapita_tahun=1200, liter_per_orang_hari=120, orang_per_rumah_tangga=4,
    )
    assert hasil["setara_rumah_tangga_listrik"].tolist() == pytest.approx(
        (hasil["setara_orang_listrik"] / 4).tolist()
    )
    assert hasil["air_liter_hari"].iloc[0] == pytest.approx(hasil["air_m3_tahun"].iloc[0] * 1000 / 365)
    # Data center 5x lebih besar -> estimasi juga 5x (rumusnya linear)
    assert hasil["listrik_gwh_tahun"].iloc[1] == pytest.approx(5 * hasil["listrik_gwh_tahun"].iloc[0])


def test_parameter_lengkap_sejalan_dengan_parameter():
    from src.muat_data import muat_parameter_lengkap

    lengkap = muat_parameter_lengkap()
    assert not lengkap.isna().any().any()                      # NaN sudah diganti string kosong
    assert set(lengkap["parameter"]) == set(muat_parameter())  # tabel tampilan = tabel hitung
    assert (lengkap["satuan"] != "").all()
    url = lengkap.loc[lengkap["url_sumber"] != "", "url_sumber"]
    assert url.str.startswith("http").all()


def test_status_dan_keyakinan_tidak_hilang_jadi_nan():
    # Kolom kategori: nilai di luar daftar urutan diam-diam berubah jadi NaN, jadi dicek di sini.
    df = muat_data_center()
    assert df["status"].notna().all()
    assert df["keyakinan"].notna().all()


def test_contoh_di_docstring_tetap_benar():
    # Angka contoh di docstring dipakai di dokumentasi BELAJAR.md, jadi harus sesuai rumus.
    assert hitung.listrik_tahunan_gwh(10, 0.6, 1.5) == pytest.approx(78.84)
    assert hitung.air_tahunan_m3(10, 0.6, 1.8) == pytest.approx(94_608)


@pytest.mark.parametrize("x, teks", [
    (999_960, "1,0 juta"),          # dibulatkan dulu, bukan "1.000,0 ribu"
    (-1_500_000, "-1,5 juta"),
    (9_999, "9.999"),               # di bawah 10 ribu ditulis utuh
    (float("nan"), "-"),
])
def test_format_ringkas_kasus_tepi(x, teks):
    assert hitung.format_ringkas(x) == teks


def test_format_angka_negatif_dan_nan():
    assert hitung.format_angka(-1234.5, 1) == "-1.234,5"
    assert hitung.format_angka(float("nan")) == "-"


@pytest.mark.parametrize("x, desimal", [(-0.4, 0), (-0.04, 1), (-0.0, 2)])
def test_format_angka_tidak_menampilkan_nol_negatif(x, desimal):
    assert not hitung.format_angka(x, desimal).startswith("-")


def _csv_data_center(tmp_path, status, keyakinan="tinggi"):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        f"DC Uji,-6.2,106.8,10,2024,{status},{keyakinan},,,\n"
    )
    return csv


def test_status_dirapikan_dari_huruf_besar_dan_spasi(tmp_path):
    df = muat_data_center(_csv_data_center(tmp_path, " Beroperasi ", "Sedang"))
    assert df["status"].tolist() == ["beroperasi"]
    assert df["keyakinan"].tolist() == ["sedang"]


def test_status_asing_langsung_error(tmp_path):
    with pytest.raises(ValueError, match="operasional"):
        muat_data_center(_csv_data_center(tmp_path, "operasional"))


def test_parameter_dobel_ditolak(tmp_path):
    csv = tmp_path / "param.csv"
    csv.write_text("parameter,nilai\npue,1.5\nwue,1.8\npue,1.3\n")
    with pytest.raises(ValueError, match="pue"):
        muat_parameter(csv)


def test_kolom_teks_kosong_tetap_string(tmp_path):
    df = muat_data_center(_csv_data_center(tmp_path, "rencana"))
    assert df.loc[0, "catatan"] == ""
    assert df.loc[0, "url_sumber"] == ""


@pytest.mark.parametrize("utilisasi", [-0.1, 60, 1.01])
def test_utilisasi_di_luar_0_sampai_1_ditolak(utilisasi):
    with pytest.raises(ValueError, match="utilisasi"):
        hitung.listrik_tahunan_gwh(10, utilisasi, 1.5)
    with pytest.raises(ValueError, match="utilisasi"):
        hitung.air_tahunan_m3(10, utilisasi, 1.8)


def test_setara_penduduk_pembagi_nol_ditolak():
    with pytest.raises(ValueError, match="kwh_per_kapita_tahun"):
        hitung.setara_penduduk_listrik(10, 0)
    with pytest.raises(ValueError, match="liter_per_orang_hari"):
        hitung.setara_penduduk_air(1000, -5)


def test_tambah_kolom_estimasi_tolak_rumah_tangga_nol():
    df = pd.DataFrame({"kapasitas_it_mw": [10.0]})
    with pytest.raises(ValueError, match="orang_per_rumah_tangga"):
        hitung.tambah_kolom_estimasi(df, 0.6, 1.5, 1.8, 1200, 150, orang_per_rumah_tangga=0)


def test_listrik_tolak_pue_di_bawah_satu():
    with pytest.raises(ValueError, match="PUE"):
        hitung.listrik_tahunan_gwh(10, 0.6, 0.9)
    with pytest.raises(ValueError, match="PUE"):
        hitung.listrik_tahunan_gwh(pd.Series([10.0, 5.0]), 0.6, pd.Series([1.4, 0.8]))
    # PUE per baris dari model (bisa NaN untuk lokasi tanpa iklim) tetap diterima.
    hasil = hitung.listrik_tahunan_gwh(pd.Series([10.0, 5.0]), 0.6, pd.Series([1.0, float("nan")]))
    assert hasil.iloc[0] == pytest.approx(52.56)


def test_air_tolak_wue_negatif():
    with pytest.raises(ValueError, match="WUE"):
        hitung.air_tahunan_m3(10, 0.6, -0.5)
    assert hitung.air_tahunan_m3(10, 0.6, 0.0) == 0


def test_format_angka_tak_hingga_jadi_strip():
    assert hitung.format_angka(float("inf")) == "-"
    assert hitung.format_angka(float("-inf"), 1) == "-"
    assert hitung.format_ringkas(float("inf")) == "-"


def test_muat_parameter_rapikan_spasi_nama(tmp_path):
    csv = tmp_path / "param.csv"
    csv.write_text("parameter,nilai\npue ,1.5\n wue,1.8\n")
    assert muat_parameter(csv) == {"pue": 1.5, "wue": 1.8}
    csv.write_text("parameter,nilai\npue,1.5\npue ,1.6\n")
    with pytest.raises(ValueError, match="dobel"):
        muat_parameter(csv)


def test_muat_parameter_nilai_harus_angka(tmp_path):
    csv = tmp_path / "param.csv"
    csv.write_text('parameter,nilai\npue,"1,5"\nwue,1.8\n,\n')
    assert muat_parameter(csv) == {"pue": 1.5, "wue": 1.8}
    csv.write_text("parameter,nilai\npue,\nwue,banyak\n")
    with pytest.raises(ValueError, match=r"pue.*wue"):
        muat_parameter(csv)


def test_parameter_lengkap_rapikan_nama_seperti_muat_parameter(tmp_path):
    from src.muat_data import muat_parameter_lengkap

    csv = tmp_path / "param.csv"
    csv.write_text("parameter,nilai,sumber\npue ,1.5,Uptime\n wue,1.8,\n,,\n")
    lengkap = muat_parameter_lengkap(csv)
    assert lengkap["parameter"].tolist() == ["pue", "wue"]
    assert set(lengkap["parameter"]) == set(muat_parameter(csv))


def test_pembagi_nan_ditolak():
    nan = float("nan")
    with pytest.raises(ValueError, match="kwh_per_kapita_tahun"):
        hitung.setara_penduduk_listrik(10, nan)
    with pytest.raises(ValueError, match="liter_per_orang_hari"):
        hitung.setara_penduduk_air(1000, nan)
    df = pd.DataFrame({"kapasitas_it_mw": [10.0]})
    with pytest.raises(ValueError, match="orang_per_rumah_tangga"):
        hitung.tambah_kolom_estimasi(df, 0.6, 1.5, 1.8, 1200, 150, orang_per_rumah_tangga=nan)


def test_format_ringkas_sampai_triliun():
    # Liter air per tahun skenario besar bisa tembus triliun; jangan tampil "2.500,0 miliar".
    assert hitung.format_ringkas(2_500_000_000_000) == "2,5 triliun"
    assert hitung.format_ringkas(999_960_000_000) == "1,0 triliun"
    assert hitung.format_ringkas(-3_000_000_000_000) == "-3,0 triliun"


def test_kapasitas_negatif_ditolak_dengan_nama(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "DC Benar,-6.2,106.8,10,2024,beroperasi,tinggi,,,\n"
        "DC Minus,-6.3,106.9,-5,2025,dibangun,sedang,,,\n"
    )
    with pytest.raises(ValueError, match="DC Minus"):
        muat_data_center(csv)


def test_status_spasi_saja_dianggap_kosong(tmp_path):
    df = muat_data_center(_csv_data_center(tmp_path, "   ", "  "))
    assert df["status"].isna().all() and df["keyakinan"].isna().all()


def test_muat_parameter_tolak_tak_hingga(tmp_path):
    csv = tmp_path / "param.csv"
    csv.write_text("parameter,nilai\npue,inf\nwue,1.8\nutilisasi,-Infinity\n")
    with pytest.raises(ValueError, match=r"pue.*utilisasi"):
        muat_parameter(csv)


def test_muat_parameter_lengkap_nilai_sama_dengan_yang_dipakai(tmp_path):
    csv = tmp_path / "param.csv"
    csv.write_text('parameter,nilai,satuan\npue,"1,5",rasio\nwue,1.8,\n')
    tabel = muat_parameter_lengkap(csv)
    assert tabel["nilai"].tolist() == [1.5, 1.8]
    assert dict(zip(tabel["parameter"], tabel["nilai"])) == muat_parameter(csv)
    assert tabel["satuan"].tolist() == ["rasio", ""]


def test_muat_data_center_tolak_koordinat_di_luar_rentang(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "DC Benar,-6.2,106.8,10,2024,beroperasi,tinggi,,,\n"
        "DC Tertukar,106.8,-6.2,10,2024,beroperasi,tinggi,,,\n"
        "DC Tanpa Titik,,,5,2024,rencana,rendah,,,\n"
    )
    with pytest.raises(ValueError, match="DC Tertukar"):
        muat_data_center(csv)


def test_format_angka_desimal_negatif_dianggap_nol():
    assert hitung.format_angka(1234.56, desimal=-2) == "1.235"


@pytest.mark.parametrize("nilai", [float("nan"), float("inf")])
def test_pue_dan_wue_tunggal_harus_terhingga(nilai):
    with pytest.raises(ValueError):
        hitung.listrik_tahunan_gwh(10, 0.6, nilai)
    with pytest.raises(ValueError):
        hitung.air_tahunan_m3(10, 0.6, nilai)
    # Per baris, PUE yang belum diketahui tetap boleh kosong.
    hasil = hitung.listrik_tahunan_gwh(10, 0.6, pd.Series([1.5, float("nan")]))
    assert hasil.isna().tolist() == [False, True]


def test_pembagi_setara_tak_hingga_ditolak():
    inf = float("inf")
    with pytest.raises(ValueError):
        hitung.setara_penduduk_listrik(10, inf)
    with pytest.raises(ValueError):
        hitung.setara_penduduk_air(1000, inf)
    df = pd.DataFrame({"kapasitas_it_mw": [10.0]})
    with pytest.raises(ValueError):
        hitung.tambah_kolom_estimasi(df, 0.6, 1.5, 1.8, 1000, 150, orang_per_rumah_tangga=inf)


def test_kapasitas_tak_hingga_ditolak(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "DC Uji,-6.2,106.8,inf,2024,beroperasi,tinggi,,,\n"
    )
    with pytest.raises(ValueError, match="tak hingga"):
        muat_data_center(csv)


def test_muat_parameter_nama_huruf_besar_dirapikan(tmp_path):
    csv = tmp_path / "param.csv"
    csv.write_text("parameter,nilai\nPUE,1.5\nWue ,1.8\n")
    assert muat_parameter(csv) == {"pue": 1.5, "wue": 1.8}
    assert muat_parameter_lengkap(csv)["parameter"].tolist() == ["pue", "wue"]
    csv.write_text("parameter,nilai\npue,1.5\nPUE,1.6\n")
    with pytest.raises(ValueError, match="dobel"):
        muat_parameter(csv)


def test_muat_data_center_tahun_tak_hingga_ditolak(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "DC Uji,-6.2,106.8,10,inf,beroperasi,tinggi,,,\n"
    )
    with pytest.raises(ValueError, match="DC Uji"):
        muat_data_center(csv)


def test_muat_data_center_tahun_pecahan_ditolak(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "DC Utuh,-6.2,106.8,10,2024,beroperasi,tinggi,,,\n"
        "DC Pecahan,-6.2,106.8,10,2024.5,beroperasi,tinggi,,,\n"
        "DC Tanpa Tahun,-6.2,106.8,10,,rencana,rendah,,,\n"
    )
    with pytest.raises(ValueError, match="DC Pecahan"):
        muat_data_center(csv)


def test_pue_wue_per_baris_tak_hingga_ditolak():
    mw = pd.Series([10.0, 20.0])
    with pytest.raises(ValueError, match="PUE"):
        hitung.listrik_tahunan_gwh(mw, 0.6, pd.Series([1.4, float("inf")]))
    with pytest.raises(ValueError, match="WUE"):
        hitung.air_tahunan_m3(mw, 0.6, pd.Series([1.8, float("inf")]))
    # NaN per baris tetap boleh (PUE fasilitas belum diketahui).
    assert hitung.listrik_tahunan_gwh(mw, 0.6, pd.Series([1.4, float("nan")])).isna().tolist() == [False, True]


def test_kolom_teks_berspasi_dirapikan(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,provinsi,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        " DC Satu ,Jawa Barat ,-6.2,106.8,10,2024,beroperasi,tinggi,,,\n"
        "DC Dua, Jawa Barat,-6.3,106.9,5,2025,dibangun,sedang,,,\n"
    )
    df = muat_data_center(csv)
    assert df["nama"].tolist() == ["DC Satu", "DC Dua"]
    assert df["provinsi"].unique().tolist() == ["Jawa Barat"]


def test_muat_data_center_tahun_mustahil_ditolak(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "DC Benar,-6.2,106.8,10,2024,beroperasi,tinggi,,,\n"
        "DC Salah Ketik,-6.3,106.9,5,20245,dibangun,sedang,,,\n"
    )
    with pytest.raises(ValueError, match="DC Salah Ketik"):
        muat_data_center(csv)


def test_muat_data_center_id_ganda_ditolak(tmp_path):
    csv = tmp_path / "dc.csv"
    csv.write_text(
        "id,nama,lat,lon,kapasitas_it_mw,tahun,status,keyakinan,catatan,url_sumber,sumber\n"
        "1,DC Satu,-6.2,106.8,10,2024,beroperasi,tinggi,,,\n"
        "1,DC Kembar,-6.3,106.9,5,2025,dibangun,sedang,,,\n"
        "2,DC Dua,-6.4,107.0,5,2025,dibangun,sedang,,,\n"
    )
    with pytest.raises(ValueError, match="DC Kembar"):
        muat_data_center(csv)


def test_per_operator_menjumlahkan_dan_mengurutkan():
    df = pd.DataFrame({
        "operator": ["DCI", "NTT ", "DCI", None],
        "kapasitas_it_mw": [10.0, 30.0, 5.0, 1.0],
        "listrik_gwh_tahun": [80.0, 200.0, 40.0, 0.0],
        "air_m3_tahun": [1.0, 2.0, 3.0, 4.0],
    })
    hasil = hitung.per_operator(df)
    assert list(hasil["operator"]) == ["NTT", "DCI", "Tidak diketahui"]
    dci = hasil[hasil["operator"] == "DCI"].iloc[0]
    assert dci["fasilitas"] == 2 and dci["kapasitas_it_mw"] == 15.0 and dci["air_m3_tahun"] == 4.0
    assert hasil["porsi_listrik_persen"].sum() == pytest.approx(100.0)
    assert hitung.per_operator(df.iloc[0:0]).empty


def test_emisi_ton_co2_contoh_docstring():
    assert hitung.emisi_ton_co2(100, 0.7) == pytest.approx(70_000)
    assert hitung.emisi_ton_co2(100, 0) == 0
    seri = hitung.emisi_ton_co2(pd.Series([1.0, 2.0]), 1.0)
    assert list(seri) == [1000.0, 2000.0]


@pytest.mark.parametrize("faktor", [-0.1, float("inf"), float("nan")])
def test_emisi_ton_co2_menolak_faktor_aneh(faktor):
    with pytest.raises(ValueError):
        hitung.emisi_ton_co2(10, faktor)


def test_per_provinsi_menjumlahkan_dan_porsi():
    df = pd.DataFrame({
        "provinsi": ["Jawa Barat", "Jawa Barat", "Batam ", None],
        "kapasitas_it_mw": [10.0, 20.0, 5.0, 5.0],
        "listrik_gwh_tahun": [60.0, 120.0, 15.0, 5.0],
        "air_m3_tahun": [1.0, 2.0, 3.0, 4.0],
    })
    hasil = hitung.per_provinsi(df)
    assert list(hasil["provinsi"]) == ["Jawa Barat", "Batam", "Tidak diketahui"]
    assert hasil.loc[0, "fasilitas"] == 2
    assert hasil.loc[0, "porsi_listrik_persen"] == pytest.approx(90.0)
    assert hasil["porsi_listrik_persen"].sum() == pytest.approx(100.0)


def test_per_provinsi_kosong():
    assert hitung.per_provinsi(pd.DataFrame(columns=["provinsi"])).empty


def test_bandingkan_fasilitas_rasio_dan_teks():
    df = pd.DataFrame({
        "nama": ["Besar", "Kecil"], "operator": ["Op A", "Op B"], "status": ["beroperasi", "rencana"],
        "kapasitas_it_mw": [100.0, 25.0], "listrik_gwh_tahun": [800.0, 200.0], "air_m3_tahun": [1e6, 0.0],
        "setara_orang_listrik": [5e5, 1.25e5], "setara_orang_air": [2e4, 0.0],
    })
    hasil = hitung.bandingkan_fasilitas(df, "Besar", "Kecil").set_index("metrik")
    assert hasil.loc["Operator", "a"] == "Op A" and pd.isna(hasil.loc["Operator", "rasio"])
    assert hasil.loc["Kapasitas IT (MW)", "rasio"] == pytest.approx(4.0)
    # Air fasilitas B nol: rasio tidak terdefinisi, bukan inf.
    assert pd.isna(hasil.loc["Air (m³/tahun)", "rasio"])
    with pytest.raises(ValueError, match="tidak ada"):
        hitung.bandingkan_fasilitas(df, "Besar", "Fiktif")


def test_temuan_cepat_konsentrasi_dan_pipeline():
    df = pd.DataFrame({
        "nama": ["A", "B", "C"], "provinsi": ["Jawa Barat", "Jawa Barat", "Banten"],
        "status": ["beroperasi", "dibangun", "rencana"],
        "kapasitas_it_mw": [50.0, 30.0, 20.0],
        "listrik_gwh_tahun": [300.0, 180.0, 120.0], "air_m3_tahun": [1.0, 1.0, 1.0],
    })
    kalimat = hitung.temuan_cepat(df)
    assert kalimat[0] == "Jawa Barat menyerap 80% estimasi listrik data center (2 fasilitas)."
    assert kalimat[1] == "Fasilitas terbesar: A (50 MW)."
    assert kalimat[2].startswith("50% kapasitas masih dibangun atau direncanakan")
    assert hitung.temuan_cepat(df.iloc[0:0]) == []
