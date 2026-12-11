# 📒 Kamus data · Dashboard Dampak Data Center Indonesia

Dibuat otomatis dari isi folder `data/` pada 11 Des 2026 20:03 WIB dengan `python -m src.kamus_data`. 9 berkas data, 82 kolom, 5.888 baris. Jenis kolom: 17 angka bulat, 35 angka desimal, 13 kategori, 17 teks.

| Berkas | Baris | Kolom | Jenis kolom |
|---|---:|---:|---|
| `data_center_indonesia.csv` | 27 | 16 | 2 angka bulat, 3 angka desimal, 5 kategori, 6 teks |
| `evaluasi_pue_oof.csv` | 868 | 8 | 3 angka bulat, 3 angka desimal, 1 kategori, 1 teks |
| `evaluasi_wue_oof.csv` | 71 | 6 | 1 angka bulat, 3 angka desimal, 2 kategori |
| `iklim_kuartalan.csv` | 3.816 | 14 | 4 angka bulat, 9 angka desimal, 1 teks |
| `lokasi_kampus.csv` | 53 | 6 | 2 angka desimal, 2 kategori, 2 teks |
| `meta_listrik_air_tahunan.csv` | 77 | 4 | 3 angka bulat, 1 kategori |
| `parameter_asumsi.csv` | 10 | 6 | 1 angka desimal, 5 teks |
| `prediksi_lokasi.csv` | 26 | 17 | 2 angka bulat, 12 angka desimal, 2 kategori, 1 teks |
| `pue_google_kuartalan.csv` | 940 | 5 | 2 angka bulat, 2 angka desimal, 1 teks |

## `data_center_indonesia.csv`

27 baris · 16 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `id` | angka bulat | 27 | 27 | 1 | 27 | 1 · 2 · 3 |
| `nama` | teks | 27 | 27 |  |  | DCI Indonesia Kampus H1 (JK1-JK5) · DCI Indonesia Kampus H2 (Karawang) · NTT Jakarta 3 Data Center |
| `operator` | teks | 27 | 18 |  |  | DCI Indonesia · NTT Global Data Centers · Princeton Digital Group (PDG) |
| `lokasi` | teks | 27 | 24 |  |  | Cibitung (kawasan MM2100) · Kawasan industri Karawang · Cikarang |
| `kabupaten_kota` | kategori | 27 | 11 |  |  | Kab. Bekasi · Kota Batam · Kota Jakarta Selatan |
| `provinsi` | kategori | 27 | 5 |  |  | Jawa Barat · DKI Jakarta · Kepulauan Riau |
| `lat` | angka desimal | 27 | 24 | -7.29 | 1.18 | -6.28 · -6.37 · -6.33 |
| `lon` | angka desimal | 27 | 25 | 104.05 | 112.73 | 107.08 · 107.31 · 107.14 |
| `kapasitas_it_mw` | angka desimal | 27 | 21 | 2 | 1000 | 83 · 27 · 15 |
| `status` | kategori | 27 | 3 |  |  | beroperasi · rencana · dibangun |
| `tahun` | angka bulat | 27 | 14 | 2012 | 2030 | 2013 · 2023 · 2021 |
| `tipe` | kategori | 27 | 3 |  |  | kolokasi · hyperscale · cloud hyperscale |
| `keyakinan` | kategori | 27 | 3 |  |  | rendah · sedang · tinggi |
| `sumber` | teks | 27 | 26 |  |  | Pernyataan DCI 2024 (total 83 MW) & lip… · Direktori Baxtel (H2-01 15 MW + H2-02 1… · Siaran pers NTT 2021 (fase 1; total ren… |
| `url_sumber` | teks | 25 (92.6%) | 22 |  |  | https://southeastasiainfra.com/dci-indo… · https://baxtel.com/news/dci-indonesia-i… · https://baxtel.com/data-center/princeto… |
| `catatan` | teks | 25 (92.6%) | 23 |  |  | JK6 (~30-36 MW) menyusul 2026. Kampus t… · Lahan 791 ha; potensi sampai 600 MW. · Angka fase 1 dari ingatan liputan, belu… |

## `evaluasi_pue_oof.csv`

868 baris · 8 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `kampus` | teks | 868 | 35 |  |  | Berkeley County, South Carolina · Changhua County, Taiwan · Council Bluffs, Iowa |
| `negara` | kategori | 868 | 10 |  |  | Amerika Serikat · Singapura · Belgia |
| `tahun` | angka bulat | 868 | 11 | 2016 | 2026 | 2016 · 2017 · 2018 |
| `kuartal` | angka bulat | 868 | 4 | 1 | 4 | 2 · 3 · 4 |
| `pue_kuartalan` | angka desimal | 868 | 23 | 1.04 | 1.29 | 1.13 · 1.2 · 1.1 |
| `pue_prediksi_oof` | angka desimal | 868 | 549 | 1.06 | 1.23 | 1.15 · 1.17 · 1.13 |
| `bola_basah_rata` | angka desimal | 868 | 741 | -7.51 | 27.31 | 19.83 · 23.48 · 14.61 |
| `umur_kuartal` | angka bulat | 868 | 17 | 0 | 16 | 0 · 1 · 2 |

## `evaluasi_wue_oof.csv`

71 baris · 6 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `situs` | kategori | 71 | 16 |  |  | Altoona (IA) · Clonee (Ireland) · Forest City (NC) |
| `negara` | kategori | 71 | 4 |  |  | Amerika Serikat · Denmark · Irlandia |
| `tahun` | angka bulat | 71 | 5 | 2020 | 2024 | 2020 · 2021 · 2022 |
| `liter_per_kwh` | angka desimal | 71 | 70 | 0.03 | 1.46 | 0.15 · 0.15 · 0.19 |
| `wue_prediksi_oof` | angka desimal | 71 | 16 | 0.24 | 0.31 | 0.31 · 0.24 · 0.3 |
| `bola_basah_rata` | angka desimal | 71 | 70 | 1.36 | 16.51 | 7.88 · 8.52 · 6.93 |

## `iklim_kuartalan.csv`

3.816 baris · 14 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `lokasi_id` | teks | 3.816 | 72 |  |  | -33.36,-70.73 · -6.19,106.94 · -6.20,106.85 |
| `lat` | angka desimal | 3.816 | 69 | -33.36 | 65.58 | -33.36 · -6.19 · -6.2 |
| `lon` | angka desimal | 3.816 | 69 | -121.18 | 140.15 | -70.73 · 106.94 · 106.85 |
| `tahun` | angka bulat | 3.816 | 11 | 2016 | 2026 | 2016 · 2017 · 2018 |
| `kuartal` | angka bulat | 3.816 | 5 | 0 | 4 | 0 · 1 · 2 |
| `suhu_rata` | angka desimal | 3.816 | 2.493 | -10.07 | 34.23 | 15.67 · 21.31 · 11.72 |
| `suhu_maks_rata` | angka desimal | 3.816 | 2.485 | -7.82 | 42.03 | 23.24 · 29.2 · 18.39 |
| `rh_rata` | angka desimal | 3.816 | 2.499 | 13.62 | 98.97 | 42.09 · 34.13 · 53.2 |
| `titik_embun_rata` | angka desimal | 3.816 | 2.488 | -10.59 | 25.91 | 0.49 · 2.71 · 1.21 |
| `bola_basah_rata` | angka desimal | 3.816 | 2.469 | -10.33 | 27.68 | 8.08 · 12.01 · 6.47 |
| `bola_basah_p90` | angka desimal | 3.816 | 2.257 | -3.92 | 28.18 | 12.88 · 15.13 · 9.77 |
| `hari_panas_lembap` | angka bulat | 3.816 | 172 | 0 | 366 | 0 · 366 · 91 |
| `cdd18` | angka desimal | 3.816 | 2.134 | 0 | 3916.33 | 452.2 · 303.44 · 0.36 |
| `jumlah_hari` | angka bulat | 3.816 | 5 | 90 | 366 | 366 · 91 · 92 |

## `lokasi_kampus.csv`

53 baris · 6 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `perusahaan` | kategori | 53 | 2 |  |  | google · meta |
| `kampus` | teks | 53 | 53 |  |  | Berkeley County, South Carolina · Bristow, Virginia · Central Ohio (Columbus), Ohio |
| `negara` | kategori | 53 | 11 |  |  | Amerika Serikat · Denmark · Irlandia |
| `lat` | angka desimal | 53 | 46 | -33.36 | 65.58 | 33.19 · 38.72 · 39.96 |
| `lon` | angka desimal | 53 | 45 | -121.18 | 140.15 | -80.01 · -77.55 · -82.99 |
| `catatan` | teks | 16 (30.2%) | 12 |  |  | Moncks Corner; sebelum 2024 ditulis Low… · sebelum 2025 ditulis New Albany, Ohio · Kawasan industri pesisir Changhua |

## `meta_listrik_air_tahunan.csv`

77 baris · 4 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `situs` | kategori | 77 | 18 |  |  | Altoona (IA) · Clonee (Ireland) · Forest City (NC) |
| `tahun` | angka bulat | 77 | 5 | 2020 | 2024 | 2020 · 2021 · 2022 |
| `listrik_mwh` | angka bulat | 77 | 77 | 0 | 1728291 | 980000 · 950705 · 1043606 |
| `air_megaliter` | angka bulat | 77 | 68 | 0 | 928 | 151 · 140 · 199 |

## `parameter_asumsi.csv`

10 baris · 6 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `parameter` | teks | 10 | 10 |  |  | pue · wue · utilisasi |
| `nilai` | angka desimal | 10 | 10 | 0.6 | 8760 | 1.5 · 1.8 · 0.6 |
| `satuan` | teks | 10 | 8 |  |  | rasio · liter per kWh · kWh per orang per tahun |
| `sumber` | teks | 10 | 9 |  |  | Rata-rata industri (survei Uptime Insti… · Rata-rata industri AS (US DOE) dikutip… · Asumsi kami |
| `url_sumber` | teks | 7 (70%) | 6 |  |  | https://www.datacenterknowledge.com/coo… · https://akcp.com/blog/data-center-water… · https://industri.kontan.co.id/news/masi… |
| `catatan` | teks | 9 (90%) | 9 |  |  | PUE = total listrik fasilitas / listrik… · Rentang 0 (tanpa air) sampai ~4 L/kWh.… · Server jarang jalan 100% kapasitas. 0.6… |

## `prediksi_lokasi.csv`

26 baris · 17 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `lokasi_id` | teks | 26 | 26 |  |  | 1.08,104.12 · 1.05,104.45 · 1.18,104.11 |
| `lat` | angka desimal | 26 | 23 | -7.29 | 1.18 | 1.08 · 1.05 · 1.18 |
| `lon` | angka desimal | 26 | 24 | 104.05 | 112.73 | 104.12 · 104.45 · 104.11 |
| `kabupaten_kota` | kategori | 26 | 11 |  |  | Kab. Bekasi · Kota Batam · Kota Jakarta Selatan |
| `provinsi` | kategori | 26 | 5 |  |  | Jawa Barat · DKI Jakarta · Kepulauan Riau |
| `pue_q1` | angka desimal | 26 | 6 | 1.12 | 1.13 | 1.13 · 1.13 · 1.13 |
| `pue_q2` | angka desimal | 26 | 6 | 1.13 | 1.14 | 1.14 · 1.14 · 1.14 |
| `pue_q3` | angka desimal | 26 | 6 | 1.13 | 1.14 | 1.14 · 1.14 · 1.14 |
| `pue_q4` | angka desimal | 26 | 6 | 1.13 | 1.14 | 1.14 · 1.14 · 1.14 |
| `pue_prediksi` | angka desimal | 26 | 6 | 1.13 | 1.14 | 1.14 · 1.14 · 1.14 |
| `wue_prediksi` | angka desimal | 26 | 1 | 0.3 | 0.3 | 0.3 |
| `suhu_rata` | angka desimal | 26 | 6 | 24.99 | 28.26 | 28.26 · 28.16 · 27.64 |
| `rh_rata` | angka desimal | 26 | 6 | 80.93 | 86.99 | 82.43 · 82.78 · 82.9 |
| `bola_basah_rata` | angka desimal | 26 | 6 | 23.76 | 26.62 | 26.62 · 26.54 · 26.02 |
| `hari_panas_lembap` | angka bulat | 26 | 1 | 365 | 365 | 365 |
| `cdd18` | angka desimal | 26 | 6 | 2551.68 | 3745.38 | 3745.38 · 3706.7 · 3516.66 |
| `tahun_iklim` | angka bulat | 26 | 1 | 2025 | 2025 | 2025 |

## `pue_google_kuartalan.csv`

940 baris · 5 kolom

| Kolom | Jenis | Terisi | Unik | Min | Maks | Contoh |
|---|---|---:|---:|---|---|---|
| `kampus` | teks | 940 | 36 |  |  | Fleet · Berkeley County, South Carolina · Changhua County, Taiwan |
| `tahun` | angka bulat | 940 | 19 | 2008 | 2026 | 2008 · 2009 · 2010 |
| `kuartal` | angka bulat | 940 | 4 | 1 | 4 | 3 · 4 · 1 |
| `pue_kuartalan` | angka desimal | 939 (99.9%) | 23 | 1.04 | 1.29 | 1.23 · 1.16 · 1.15 |
| `pue_ttm` | angka desimal | 883 (93.9%) | 19 | 1.04 | 1.22 | 1.21 · 1.2 · 1.19 |
