# 🏭 Model lab: Dashboard Dampak Data Center Indonesia

> Bagian dari [Aquarius](../README.md). Dashboard ini lahir lebih dulu dan tetap jalan sebagai laboratorium:
> tempat rumus, model, dan SQL bisa dibongkar satu per satu untuk 27 fasilitas di Indonesia.
> Semua perintah di bawah dijalankan dari folder utama repo.

[![tests](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/tests.yml) [![Python 3.12](https://img.shields.io/badge/python-3.12-blue.svg)](https://www.python.org/) [![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](../LICENSE) [![Streamlit App](https://static.streamlit.io/badges/streamlit_badge_black_white.svg)](https://dc-impact-dashboard.streamlit.app)

> Peta interaktif dan estimasi konsumsi **listrik** dan **air** data center di Indonesia,
> dibandingkan dengan kebutuhan **warga**. Di belakangnya: database DuckDB, pipeline data mingguan,
> model prediksi PUE dari iklim (dilatih dari data Google & Meta), dan API FastAPI.

## 🇬🇧 In English

**How thirsty is the cloud?** An interactive dashboard that maps 27 data centers in Indonesia and estimates how much electricity and cooling water each one uses, then translates those numbers into something people can feel: how many residents, households, or water trucks that equals.

- **Map** every facility by IT capacity (MW) and status: operating, under construction, or planned.
- **Estimate** power and water from PUE, WUE and utilization, with three cooling-technology scenarios.
- **Compare** a single facility against the needs of a neighborhood, village, or district.
- **Query** everything with SQL: the data lives in a DuckDB file with saved queries and a read-only SQL explorer.
- **Predict** PUE from climate: a Ridge model trained on 868 campus-quarters of Google's published PUE,
  evaluated with leave-campus-out cross-validation (MAE 0.019 vs 0.026 baseline, R² 0.34),
  then applied to Indonesian sites. The water model honestly failed its quality gate, and the dashboard says so.
- **Serve** the same numbers over HTTP with a FastAPI service (Docker image included).

**Built with:** Python, pandas, DuckDB, scikit-learn, FastAPI, Plotly, Streamlit  
**Data:** Public company announcements and news for Indonesian facilities, Google's quarterly per-campus PUE, Meta's per-site electricity and water, and NASA POWER climate reanalysis (every row has a source and a confidence level)  
**Engineering:** Weekly data pipeline on GitHub Actions (download → validate → train → rebuild DB), 5 test modules, CI, Dockerfile, and a built-in learning mode that explains every formula and model

*The rest of this page is in Indonesian.*

**🚀 Coba langsung di browser:** [dc-impact-dashboard.streamlit.app](https://dc-impact-dashboard.streamlit.app)

![Peta data center Indonesia](screenshots/01_peta.png)

## Kenapa project ini ada?

Indonesia sedang jadi tujuan investasi data center (koridor Bekasi-Cikarang-Karawang dan Batam).
Data center butuh listrik besar dan, tergantung teknologi pendinginnya, air dalam jumlah besar.
Dua kebutuhan itu bersaing dengan kebutuhan warga di daerah yang sama. Dashboard ini mencoba
menjawab pertanyaan sederhana secara visual:

1. **Di mana** data center Indonesia berada, dan seberapa besar?
2. **Berapa listrik dan air** yang kira-kira mereka pakai?
3. **Setara berapa orang / rumah tangga** kebutuhan itu?
4. Apa yang berubah kalau **asumsi** (PUE, WUE, utilisasi) diubah?
5. Bisakah **iklim** lokasi dipakai untuk menebak seberapa boros pendingin data center?

Project ini lahir dari rasa penasaran pribadi setelah membaca berita investasi data center di Bekasi dan Batam.
Versi pertamanya hanya peta + rumus. Versi sekarang menambahkan database, pipeline otomatis, model prediksi,
dan API, supaya angkanya bisa ditanya dengan SQL, diperbarui sendiri tiap minggu, dan dipakai program lain.

## 🚀 Mulai dari sini

**Berapa listrik dan air yang dipakai data center di Indonesia, dan apa artinya bagi warga?** Buka aplikasinya, lalu coba tiga langkah ini:

1. **🗺️ Map**: Lihat sebaran data center, lalu atur PUE dan WUE di sidebar. Semua angka ikut dihitung ulang.
2. **💧 Water**: Lihat perkiraan pemakaian air pendingin setiap fasilitas beserta cara menghitungnya.
3. **🏘️ Impact on Residents**: Pilih satu fasilitas untuk melihat pemakaian listrik dan airnya dalam ukuran sehari-hari.

Langkah yang sama juga tampil di aplikasi, di expander **🚀 Mulai dari sini** di atas deretan tab.

## Fitur

| Tab | Isi |
|---|---|
| 🗺️ Map | Scatter map: ukuran = kapasitas IT (MW), warna = status (beroperasi / dibangun / rencana) |
| ⚡ Electricity | 15 fasilitas terboros, total per kabupaten/kota, kapasitas beroperasi vs pipeline |
| 💧 Water | Estimasi air pendingin per fasilitas + 3 skenario teknologi pendingin (WUE 0,3 / 1,8 / 3,5) |
| 🏘️ Impact on Residents | Pilih satu fasilitas → setara berapa orang, rumah tangga, truk tangki; skala log vs RW/kelurahan/kecamatan |
| 🤖 ML Prediction | Model PUE dari iklim: observasi vs prediksi, perbandingan kandidat, pentingnya fitur, prediksi per lokasi Indonesia, dan hasil negatif model air |
| 🗄️ SQL Explorer | 8 query tersimpan (JOIN, window function, QUALIFY) + editor SELECT bebas di atas DuckDB, grafik cepat, download CSV |
| 🔌 API | Daftar endpoint FastAPI + "coba langsung" yang menjalankan API di dalam proses |
| 📋 Data & Sources | Tabel lengkap + link sumber + tingkat keyakinan + download CSV + daftar keterbatasan |
| 🧭 How it works | Diagram alur: sumber data → pipeline → DuckDB & model → dashboard & API |
| 🎓 Learning mode | Toggle di sidebar: tiap tab dapat expander berisi rumus, potongan kode, dan latihan |

Semua asumsi bisa digeser lewat slider di sidebar dan seluruh dashboard langsung menghitung ulang.
Toggle **PUE from climate model** mengganti PUE tunggal dengan PUE hasil model untuk tiap lokasi.

![Tab prediksi ML](screenshots/08_ml_prediksi.png)
![Tab SQL Explorer](screenshots/11_sql_explorer.png)
![Tab dampak ke warga](screenshots/04_warga.png)

**💡 Tips per tab.** Setiap tab menampilkan satu tips singkat tentang apa yang bisa dicoba di sana, bergiliran setiap hari (WIB) sehingga pengunjung yang kembali tetap menemukan hal baru. Semua tips terkumpul di expander **💡 Semua tips** di tab **🧭 How it works**, dan tipsnya bisa disembunyikan lewat toggle **💡 Tips per tab** di sidebar. Daftarnya ada di `src/panduan.py` dan diperiksa otomatis oleh tes (setiap tab punya tips, tidak ada yang terlalu panjang atau ganda).

## Cara menjalankan

```bash
git clone <url-repo-ini>
cd dc-impact-dashboard
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
streamlit run app.py
```

Buka `http://localhost:8501`. Jalankan tes dengan `python -m pytest tests/ -v`.

```bash
# API (dokumentasi interaktif di http://127.0.0.1:8000/docs)
uvicorn api.main:app --reload
# atau lewat Docker
docker build -t dc-impact-api . && docker run -p 8000:8000 dc-impact-api

# Pipeline data: unduh PUE Google + iklim NASA POWER, validasi, latih model, bangun DuckDB
python scripts/pipeline.py              # butuh internet, ~2 menit
python scripts/pipeline.py --tanpa-unduh
```

## Arsitektur

```mermaid
flowchart LR
    subgraph Sumber
        A[data_center_indonesia.csv<br/>27 fasilitas, dikurasi manual]
        G[Google: PUE kuartalan<br/>per kampus 2008-2026]
        M[Meta: listrik & air<br/>per situs 2020-2024]
        N[NASA POWER: iklim<br/>72 lokasi]
    end
    P[scripts/pipeline.py<br/>unduh → validasi → latih → bangun DB<br/>GitHub Actions tiap Senin]
    DB[(data/dc_impact.duckdb<br/>8 tabel + VIEW)]
    ML[models/*.joblib<br/>+ metrik.json]
    H[src/hitung.py<br/>listrik = MW × util × PUE × 8760<br/>air = kWh server × WUE]
    S[Streamlit app.py<br/>peta, grafik, SQL Explorer, ML]
    F[FastAPI api/main.py<br/>/fasilitas /estimasi /prediksi /sql]
    A --> P; G --> P; M --> P; N --> P
    P --> DB; P --> ML
    DB --> H; ML --> H
    H --> S; DB --> S
    DB --> F; ML --> F; H --> F
```

Satu logika (`src/`), tiga pintu: dashboard untuk manusia, API untuk program, SQL untuk pertanyaan baru.

### Rumus estimasi

Semua ada di `src/hitung.py` (dengan docstring dan contoh angka) dan ditulis ulang sebagai VIEW SQL `v_estimasi`
di DuckDB; tes memastikan keduanya memberi angka yang sama.

| Besaran | Rumus | Default |
|---|---|---|
| Listrik per tahun (GWh) | kapasitas IT (MW) × utilisasi × PUE × 8.760 jam ÷ 1.000 | utilisasi 0,6; PUE 1,5 |
| Air per tahun (m³) | kapasitas IT (MW) × utilisasi × 8.760 × 1.000 × WUE ÷ 1.000 | WUE 1,8 L/kWh |
| Setara orang (listrik) | GWh × 1.000.000 ÷ 1.411 kWh/orang/tahun | ESDM 2024 |
| Setara orang (air) | m³ × 1.000 ÷ (150 L/orang/hari × 365) | SNI kota besar |

### Database & SQL

`data/dc_impact.duckdb` dibangun oleh `scripts/bangun_db.py` dari semua CSV. Tabel: `fasilitas`, `parameter`,
`pue_google`, `meta_situs`, `lokasi_kampus`, `iklim`, `prediksi_lokasi`, `metrik_model`; VIEW: `v_estimasi`,
`v_meta_intensitas_air`. Folder `sql/` berisi 8 query siap pakai, misalnya:

```sql
-- PUE terbaru tiap kampus Google (sql/04_pue_google_terbaru.sql)
SELECT kampus, tahun, kuartal, pue_kuartalan
FROM pue_google
WHERE kampus <> 'Fleet'
QUALIFY ROW_NUMBER() OVER (PARTITION BY kampus ORDER BY tahun DESC, kuartal DESC) = 1
ORDER BY pue_kuartalan DESC;
```

`src/db.py` hanya mengizinkan `SELECT`/`WITH` (satu pernyataan, tanpa kata kunci pengubah data), dan membangun
database di memori dari CSV kalau filenya tidak ada.

### Pipeline otomatis

`scripts/pipeline.py` = `ambil_pue_google.py` (parser HTML halaman efisiensi Google) → `ambil_iklim.py`
(NASA POWER harian → ringkasan kuartalan & tahunan) → validasi skema dan rentang nilai → `latih_model.py` →
`bangun_db.py`. Workflow `perbarui-data.yml` menjalankannya tiap Senin 03:17 UTC dan membuat commit
"Perbarui data mingguan" hanya kalau ada CSV yang berubah.

### Model prediksi PUE & WUE dari iklim

Hipotesis: pendingin bekerja lebih berat di udara panas-lembap, jadi iklim lokasi seharusnya bisa menebak PUE
(dan mungkin WUE). Data latih nyata: PUE kuartalan per kampus Google (868 baris, 35 kampus) dan
intensitas air per situs Meta (71 baris, 16 situs), masing-masing di-JOIN dengan iklim NASA POWER
lokasinya. Empat kandidat (baseline rata-rata, Ridge, Random Forest, Gradient Boosting) diuji dengan
**GroupKFold per kampus** (kampus yang diuji tidak pernah dilihat saat latih) plus uji waktu (latih ≤ 2023, uji ≥ 2024).
Model hanya dipakai kalau lolos gerbang: MAE ≤ 85% baseline dan R² ≥ 0,2.

| Target | Terpilih | MAE CV | R² CV | MAE baseline | MAE uji ≥2024 | Lolos? |
|---|---|---|---|---|---|---|
| PUE kuartalan | ridge | 0.0186 | 0.34 | 0.0259 | 0.0211 | ya |
| WUE tahunan | baseline rata rata | 0.222 | -0.12 | 0.222 | – | tidak |

Prediksi PUE kelas hyperscale untuk lokasi Indonesia: 1.13–1.14 (Bekasi paling rendah, Batam paling tinggi),
konsisten dengan kampus Google Singapura (1,12–1,15). Fasilitas kolokasi biasa umumnya 1,4–1,7, jadi angka itu
batas bawah. Model WUE **gagal** di gerbang: situs Meta yang paling boros air (Clonee, Odense) justru di iklim
sejuk, jadi teknologi pendingin dan sumber air yang menentukan, bukan cuaca. Pipeline memilih baseline dan
dashboard menampilkannya apa adanya. Semua angka: `models/metrik.json`.

### API

| Metode | Endpoint | Fungsi |
|---|---|---|
| GET | `/fasilitas`, `/fasilitas/{id}` | Data fasilitas, filter status/provinsi/keyakinan/min_mw |
| GET | `/ringkasan`, `/estimasi` | Total per provinsi dan estimasi satu fasilitas dengan asumsi dari query string |
| GET | `/prediksi/lokasi` | Prediksi PUE/WUE per lokasi Indonesia |
| POST | `/prediksi/pue`, `/prediksi/wue` | Prediksi dari ringkasan iklim yang dikirim |
| GET | `/model/metrik` | Metrik evaluasi model |
| GET/POST | `/sql/tersimpan`, `/sql` | Query tersimpan dan SELECT bebas (hanya-baca) |

Input divalidasi Pydantic (`kapasitas_it_mw=-1` → 422), dokumentasi otomatis di `/docs`.

## Data dan kejujuran soal estimasi

Dataset (`data/data_center_indonesia.csv`) berisi **27 fasilitas** yang dikumpulkan dari sumber publik
(siaran pers operator, liputan media, direktori industri) per Oktober 2026. Setiap baris punya
kolom `keyakinan`:

- **tinggi** – angka dari operator / liputan langsung, URL tercantum.
- **sedang** – direktori industri atau sumber sekunder.
- **rendah** – kapasitas **tidak dipublikasikan** (misalnya AWS, Microsoft, Google); angka adalah
  estimasi kasar kami dan ditulis terang-terangan di kolom `catatan`.

Koordinat adalah perkiraan area, bukan alamat persis. Daftar sumber dan alasan tiap angka ada di
[`data/SUMBER_DATA.md`](../data/SUMBER_DATA.md). Dataset ini bukan daftar lengkap; mohon buka *issue*
atau *pull request* kalau punya angka yang lebih baik.

Keterbatasan penting: PUE dan WUE per fasilitas di Indonesia hampir tidak pernah dipublikasikan,
jadi semua angka air adalah **skenario**, bukan pengukuran. Itu justru pertanyaan lanjutan yang menarik.

## Struktur repo

```
dc-impact-dashboard/
├── app.py                      # tampilan Streamlit (baca dari atas ke bawah)
├── api/main.py                 # FastAPI di atas src/, DuckDB, dan model
├── src/
│   ├── muat_data.py            # baca & rapikan CSV
│   ├── hitung.py               # rumus estimasi (murni Python, mudah dites)
│   ├── db.py                   # koneksi DuckDB hanya-baca, penjaga SQL, query tersimpan
│   └── model.py                # fitur + muat model + prediksi (dipakai app, API, skrip)
├── scripts/
│   ├── pipeline.py             # orkestrasi: unduh → validasi → latih → bangun DB
│   ├── ambil_pue_google.py     # parser halaman efisiensi Google
│   ├── ambil_iklim.py          # NASA POWER harian → ringkasan kuartalan/tahunan
│   ├── latih_model.py          # kandidat model, GroupKFold, gerbang kelayakan
│   └── bangun_db.py            # CSV → DuckDB + VIEW
├── sql/                        # 8 query siap pakai (judul = komentar baris pertama)
├── data/
│   ├── data_center_indonesia.csv, parameter_asumsi.csv
│   ├── pue_google_kuartalan.csv, meta_listrik_air_tahunan.csv, lokasi_kampus.csv, iklim_kuartalan.csv
│   ├── prediksi_lokasi.csv, evaluasi_pue_oof.csv, evaluasi_wue_oof.csv
│   ├── dc_impact.duckdb        # database (dibangun ulang pipeline)
│   └── SUMBER_DATA.md
├── models/                     # model_pue.joblib, model_wue.joblib, metrik.json
├── tests/                      # test_hitung, test_db, test_model, test_api, test_pipeline
├── docs/                       # BELAJAR.md, LATIHAN.md, screenshots/
├── .github/workflows/          # tests.yml (CI), perbarui-data.yml (pipeline mingguan)
├── Dockerfile                  # image API
└── requirements.txt
```

## Belajar dari project ini

Jika kamu baru mulai Python/data, baca [`docs/BELAJAR.md`](BELAJAR.md) dulu (alur, konsep
pandas & Streamlit, kenapa kodenya dipisah begini), lalu kerjakan [`docs/LATIHAN.md`](LATIHAN.md).
Nyalakan **Mode belajar** di sidebar supaya tiap grafik menunjukkan kode di baliknya.

## Rencana berikutnya

- [x] Deploy ke Streamlit Community Cloud.
- [x] Database SQL, pipeline otomatis, model prediksi, API.
- [ ] Verifikasi ulang fasilitas berkeyakinan rendah; tambah fasilitas kecil (enterprise/edge).
- [ ] Tambah sumber listrik per wilayah (bauran PLTU vs terbarukan) → estimasi emisi CO₂.
- [ ] Tambah lapisan ketersediaan air (cekungan air tanah kritis, wilayah PDAM) untuk konteks dampak.
- [ ] Cari data WUE per situs dari operator lain (Microsoft, Equinix) supaya model air punya cukup data.
- [ ] Deploy API ke layanan gratis (Render/Fly) dan hubungkan ke chatbot talk-to-the-data.

## 📒 Kamus data

Setiap kolom di berkas CSV dan JSON folder `data/` dirangkum otomatis: jenis (angka bulat, angka desimal, tanggal,
boolean, kategori, atau teks), jumlah baris terisi, nilai unik, nilai terkecil dan terbesar, serta beberapa contoh.
Bagian **📒 Kamus data** di tab penjelasan menampilkannya per berkas dan bisa diunduh sebagai Markdown; salinan
yang sudah dibuat tersimpan di [`docs/KAMUS_DATA.md`](KAMUS_DATA.md). Jenisnya ditebak dari isinya, jadi
kolom berisi `ya/tidak` tercatat sebagai boolean dan kolom tanggal berformat ISO 8601 tercatat sebagai tanggal.

Setelah data berubah, perbarui kamusnya:

```bash
python -m src.kamus_data          # tulis ulang docs/KAMUS_DATA.md
python -m src.kamus_data --cek    # pastikan berkas dan kolomnya masih sama (keluar 1 kalau beda)
```

## 🔗 Korelasi dua kolom

Di tab penjelasan ada ekspander **🔗 Korelasi dua kolom**. Pilih satu berkas data lalu satu pasangan kolom angka;
hasilnya diagram pencar dengan garis tren dan dua ukuran sekaligus. **Pearson** mengukur hubungan garis lurus dan mudah
tertarik satu nilai ekstrem, **Spearman** memakai peringkat sehingga lebih tahan. Kalau keduanya jauh berbeda, ringkasannya
mengingatkan untuk melihat grafiknya dulu. Semua pasangan di berkas itu diurutkan dari yang paling erat dan bisa diunduh
sebagai CSV.

Dari terminal:

```bash
python -m src.korelasi                                  # berkas dan kolom contoh
python -m src.korelasi data/iklim_kuartalan.csv   # semua pasangan kolom angka
python -m src.korelasi data/iklim_kuartalan.csv suhu_rata rh_rata
```

Semua logikanya murni di `src/korelasi.py` dan diuji di `tests/test_korelasi.py`. Hanya baris yang kedua kolomnya terisi
yang dihitung, dan jumlah baris yang dilewati selalu disebut. Korelasi tidak membuktikan sebab-akibat: dua kolom bisa
searah hanya karena sama-sama dipengaruhi hal lain, misalnya waktu atau ukuran.

## 📐 Sebaran & pencilan

Di tab penjelasan ada ekspander **📐 Sebaran & pencilan**. Pilih satu berkas data dan satu kolom angka; ringkasannya
memakai minimum, kuartil 1, median, kuartil 3, dan maksimum, yang tidak mudah tergeser satu nilai ekstrem seperti
rata-rata. Baris yang nilainya di bawah `Q1 - k × IQR` atau di atas `Q3 + k × IQR` (aturan Tukey, `k` = 1,5 untuk
pencilan umum atau 3 untuk pencilan ekstrem) ditandai sebagai pencilan, diurutkan dari yang paling jauh dari median,
dan bisa diunduh sebagai CSV untuk dicek satu per satu. Histogramnya menandai median dan kedua pagar.

Dari terminal:

```bash
python -m src.sebaran                                   # berkas dan kolom contoh
python -m src.sebaran data/data_center_indonesia.csv kapasitas_it_mw   # kolom lain di berkas mana pun
python -m src.sebaran data/data_center_indonesia.csv kapasitas_it_mw --pengali 3
```

Semua logikanya murni di `src/sebaran.py` dan diuji di `tests/test_sebaran.py`. Kuartil dihitung dengan interpolasi
linear seperti bawaan pandas, nilai yang tepat di pagar tidak dihitung sebagai pencilan, dan sel yang kosong atau bukan
angka tidak ikut dihitung tetapi jumlahnya selalu disebut di ringkasan. Pencilan bukan berarti salah: bisa salah ketik,
kejadian luar biasa, atau memang begitu datanya.

## 🧮 Tabel silang

Di tab penjelasan ada ekspander **🧮 Tabel silang**. Pilih satu berkas data lalu dua kolom kategori, satu untuk baris
dan satu untuk kolom; tiap sel berisi jumlah baris, total, atau rata-rata satu kolom angka untuk pasangan kategori itu.
Kolom tanggal ikut ditawarkan sebagai sumbu tahun. Paling banyak 6, 12, atau 25 kategori per sumbu yang dipertahankan;
sisanya dilipat menjadi satu baris atau kolom "lainnya" supaya jumlah di tepi tabel tetap utuh. Angkanya bisa dibaca
sebagai persen dari total, per baris, atau per kolom, digambar sebagai peta panas, dan diunduh sebagai CSV.

Dari terminal:

```bash
python -m src.tabel_silang                      # berkas contoh dengan pasangan kolom contoh
python -m src.tabel_silang data/data_center_indonesia.csv provinsi status  # jumlah baris per pasangan kategori
python -m src.tabel_silang data/data_center_indonesia.csv provinsi status total kapasitas_it_mw
python -m src.tabel_silang data/data_center_indonesia.csv provinsi status --persen baris
```

Semua logikanya murni di `src/tabel_silang.py` dan diuji di `tests/test_tabel_silang.py`. Sumbu kategori memakai
aturan yang sama dengan 🏆 Klasemen, ditambah kolom angka bulat dengan sedikit nilai berbeda (tahun, kuartal). Sumbu
angka diurutkan menaik dan yang dilipat adalah nilai-nilai paling awal; sumbu lain diurutkan dari jumlah terbesar.
Baris yang salah satu kategorinya kosong tidak dihitung, tetapi jumlahnya selalu disebut di ringkasan.

## 🎛️ Saring tabel per kolom

Di tab penjelasan ada ekspander **🎛️ Saring tabel per kolom**. Pilih satu berkas data lalu kolom yang ingin disaring:
kolom angka disaring dengan penggeser rentang, kolom kategori dengan daftar nilai, dan kolom teks dengan potongan kata.
Semua syarat berlaku sekaligus, jumlah baris yang lolos selalu dilaporkan (juga kalau nol), dan hasilnya bisa diunduh
sebagai CSV lengkap walau layar hanya menampilkan 200 baris pertama.

Dari terminal, syarat ditulis sebagai teks pendek: `kolom=a..b` (rentang angka), `kolom=a|b` (salah satu nilai), dan
`kolom~kata` (mengandung potongan teks):

```bash
python -m src.penyaring                                 # berkas contoh dengan syarat contoh
python -m src.penyaring data/data_center_indonesia.csv  # tanpa syarat: jenis dan isi tiap kolom
python -m src.penyaring data/data_center_indonesia.csv "provinsi=Jawa Barat" "status=beroperasi"
```

Semua logikanya murni di `src/penyaring.py` dan diuji di `tests/test_penyaring.py`. Jenis kolom dikenali dari isinya
(angka kalau 80 % selnya terbaca sebagai angka, kategori kalau nilai berbedanya 30 atau kurang, selebihnya teks), sel
kosong tidak pernah lolos syarat, dan pencocokan teks tidak peka huruf besar maupun aksen, sama seperti pencarian
global.

## ⚖️ Konsentrasi

Di tab penjelasan ada ekspander **⚖️ Konsentrasi**. Klasemen menunjukkan siapa yang terbesar, bagian ini menjawab
seberapa besar kendalinya: berapa operator yang cukup untuk mencapai 80 % dari total (targetnya bisa diganti 50 atau 90 %),
lengkap dengan diagram Pareto dan unduh CSV. Sebarannya dirangkum dengan indeks Herfindahl-Hirschman (HHI), yaitu jumlah
kuadrat pangsa, dari mendekati 0 (tersebar) sampai 10.000 (semuanya milik satu kategori).

Dari terminal:

```bash
python -m src.konsentrasi                                # berkas dan ukuran bawaan
python -m src.konsentrasi data/data_center_indonesia.csv operator   # menurut jumlah baris
python -m src.konsentrasi data/data_center_indonesia.csv --target 50
```

Semua logikanya murni di `src/konsentrasi.py` dan diuji di `tests/test_konsentrasi.py`. Sebutan "tersebar" (di bawah
1.000), "cukup terpusat", dan "terpusat" (1.800 ke atas) mengikuti patokan pedoman merger Amerika Serikat edisi 2023,
jadi untuk data selain pasar anggap sebagai gambaran kasar. Angkanya hanya menggambarkan isi berkas data di repo ini:
kategori yang tidak tercatat tentu tidak ikut terhitung.

## 🏆 Klasemen

Di tab penjelasan ada ekspander **🏆 Klasemen**. Pilih satu berkas data, kolom kategorinya (misalnya negara atau
provinsi), dan ukurannya: total, rata-rata, atau maksimum satu kolom angka, atau sekadar jumlah baris. Kategori lalu
diurutkan dari yang terbesar (atau terkecil) dalam grafik batang dan tabel, lengkap dengan pangsanya terhadap total;
kategori di luar daftar dilipat menjadi satu baris supaya totalnya tetap utuh.
Bawaannya `operator` menurut total `kapasitas_it_mw` pada `data_center_indonesia.csv`, sepuluh teratas.
Tabelnya bisa diunduh sebagai CSV dengan angka mentah (bukan teks berformat).

Dari terminal:

```bash
python -m src.klasemen                       # berkas contoh, kategori dan ukuran bawaan, 10 teratas
python -m src.klasemen data/data_center_indonesia.csv operator "jumlah baris" - 5 terbawah
```

Semua logikanya murni di `src/klasemen.py` dan diuji di `tests/test_klasemen.py`. Kolom kategori dikenali dari isinya
(teks dengan 2–500 nilai berbeda; tautan, pengenal, dan keterangan panjang dilewati), peringkat memakai aturan
kompetisi (nilai sama berbagi posisi dan posisi berikutnya dilompati), dan baris tanpa kategori dihitung lalu
dilaporkan, bukan dibuang diam-diam.

## 📈 Tren per periode

Di tab penjelasan ada ekspander **📈 Tren per periode**. Membandingkan dua periode bisa menyesatkan kalau salah satunya
kebetulan ekstrem, jadi bagian ini menampilkan seluruh perjalanannya: total, rata-rata, atau jumlah baris untuk setiap
tahun, bulan, minggu, hari, atau jam, lengkap dengan rata-rata bergerak dan unduh CSV. Datanya bisa dipersempit ke satu
kelompok saja. Bawaannya rata-rata `listrik_mwh` per tahun pada `meta_listrik_air_tahunan.csv`.

Dari terminal:

```bash
python -m src.tren_periode                     # berkas dan ukuran bawaan
python -m src.tren_periode data/meta_listrik_air_tahunan.csv tahun --ukuran "jumlah baris" --jendela 5
python -m src.tren_periode data/meta_listrik_air_tahunan.csv --hanya "situs=Altoona (IA)"
```

Semua logikanya murni di `src/tren_periode.py` dan diuji di `tests/test_tren_periode.py`. Periode tanpa baris tetap
ditampilkan: nilainya 0 untuk total dan jumlah baris, kosong untuk rata-rata. Kalau data periode terakhir belum sampai
ujung periodenya, periode itu digambar pucat dan tidak ikut dibandingkan, supaya tahun yang baru berjalan tidak terbaca
sebagai penurunan. Untuk kolom yang hanya berisi tahun, penuh tidaknya tahun terakhir tidak bisa diketahui dari datanya.

## 📆 Bandingkan dua periode

Di tab penjelasan ada ekspander **📆 Bandingkan dua periode**. Pilih satu berkas data, kolom waktunya, dan satuan
periode (tahun, bulan, minggu, hari, atau jam), lalu dua periode ditampilkan berdampingan: jumlah baris serta total
dan rata-rata tiap kolom angka, dengan selisih dan persentase perubahannya. Bawaannya dua periode terakhir yang ada
datanya, misalnya `2023` dan `2024` pada `meta_listrik_air_tahunan.csv`. Tabelnya bisa diunduh sebagai CSV dengan
angka mentah (bukan teks berformat) supaya mudah diolah lagi.

Dari terminal:

```bash
python -m src.dua_periode                      # berkas contoh, dua periode terakhir
python -m src.dua_periode data/meta_listrik_air_tahunan.csv tahun tahun 2023 2024
```

Semua logikanya murni di `src/dua_periode.py` dan diuji di `tests/test_dua_periode.py`. Kolom waktu dikenali dari
isinya (tanggal ISO, tahun, atau stempel waktu Unix), kolom pengenal seperti id, kode, IMO, dan MMSI serta koordinat
sengaja tidak dijumlahkan, dan periode yang kosong tidak ditawarkan supaya perbandingannya selalu punya isi.

## 🔍 Cari di semua data

Pertanyaan yang paling sering muncul saat membuka folder `data/` adalah "kata ini ada di berkas mana?". Bagian
**🔍 Cari di semua data** di tab penjelasan menjawabnya dengan satu kotak: ketik kata atau angka (minimal 2
karakter), lalu semua berkas CSV dan JSON di `data/` diperiksa sekaligus tanpa peka huruf besar maupun aksen.
Hasilnya berupa tabel berkas yang cocok (jumlah baris cocok, total baris, kolom tempat kata itu muncul) dan
beberapa contoh baris dengan kata kuncinya ditebalkan. Hasil lengkapnya bisa diunduh sebagai CSV.

Logikanya ada di `src/pencarian.py` dan bisa dipakai langsung dari Python:

```python
from src import pencarian

for cocokan in pencarian.cari_di_data("Jakarta"):
    print(cocokan.berkas, cocokan.baris_cocok, cocokan.nama_kolom)
```

## 🔄 Apa yang berubah sejak cuplikan terakhir

Berkas di `data/` bisa berubah tanpa terasa, apalagi yang diperbarui otomatis. `data/cuplikan_data.json`
menyimpan cuplikan setiap berkas data pada satu titik waktu: jumlah baris, daftar kolom, ukuran, dan sidik
SHA-256 isinya. Bagian **🔄 Apa yang berubah sejak cuplikan terakhir** di tab penjelasan membandingkan data
yang sedang dipakai aplikasi dengan cuplikan itu, lalu menandai berkas yang baru, hilang, bertambah atau
berkurang baris, dan kolom yang berubah.

Setelah data baru diperiksa, perbarui cuplikannya:

```bash
python -m src.cuplikan          # tulis cuplikan baru
python -m src.cuplikan --cek    # hanya tampilkan perbedaan (keluar 1 kalau ada yang berubah)
```

## 🖨️ Halaman cetak

Mencetak aplikasinya langsung dari peramban ikut membawa menu dan tombol. Bagian **🖨️ Halaman cetak** menyusun satu
berkas data menjadi halaman A4 yang bersih: ringkasan setiap kolom, tabel dengan judul kolom yang berulang di setiap
lembar, dan sumber datanya. Kolom dan jumlah barisnya bisa dipilih, dan kertasnya otomatis mendatar untuk tabel lebar.
Unduh berkas `.html`-nya, buka di peramban, lalu cetak atau simpan sebagai PDF.

Dari terminal:

```bash
python -m src.halaman_cetak data/meta_listrik_air_tahunan.csv
python -m src.halaman_cetak data/meta_listrik_air_tahunan.csv --kolom "situs,tahun,listrik_mwh" --baris 50 --keluar cetak.html
```

Kalau hanya sebagian baris atau kolom yang dicetak, halamannya menyebutkan berapa dari keseluruhannya. Logikanya ada di
`src/halaman_cetak.py` dan diuji di `tests/test_halaman_cetak.py`.

## 📗 Ekspor ke Excel

Lebih nyaman mengolah angka di spreadsheet? Bagian **📗 Ekspor ke Excel** di aplikasi menyediakan satu buku kerja
`.xlsx` berisi semua berkas tabel di `data/`: lembar **Daftar isi** di depan (nama lembar, berkas asal, jumlah baris
dan kolom, lengkap dengan tautan ke tiap lembar), lalu satu lembar per berkas dengan baris judul yang dibekukan dan
lebar kolom yang disesuaikan. Isi JSON bersarang ditulis sebagai teks, dan tabel yang melebihi batas baris Excel
dipotong dengan catatan di daftar isi. Isi yang sama selalu menghasilkan berkas yang sama persis.

Buku kerja yang sama bisa dibuat dan diperiksa dari terminal:

```bash
python -m src.ekspor_excel                       # tulis dc-impact-dashboard-semua-tabel.xlsx
python -m src.ekspor_excel --cek dc-impact-dashboard-semua-tabel.xlsx   # cocokkan isi lembar dengan data/ saat ini
```

## 📦 Paket data lengkap

Ingin mengolah ulang angkanya sendiri? Bagian **📦 Paket data lengkap** di aplikasi menyediakan satu ZIP berisi
semua berkas di `data/`, ditambah `docs/KAMUS_DATA.md`, `data/SUMBER_DATA.md`, `CITATION.cff`, dan `LICENSE`.
Di dalamnya ada `BACA_DULU.txt` dan `MANIFEST.csv` yang mencatat jumlah baris, ukuran, dan sidik SHA-256 setiap
berkas. Isi yang sama selalu menghasilkan ZIP yang sama persis, jadi dua unduhan mudah dibandingkan.

Paket yang sama bisa dibuat dan diperiksa dari terminal:

```bash
python -m src.paket_data                     # tulis dc-impact-dashboard-paket-data.zip
python -m src.paket_data --cek dc-impact-dashboard-paket-data.zip   # cocokkan isi ZIP dengan MANIFEST.csv
```

## 📚 Cara mengutip

Kalau angka, grafik, atau kode dari proyek ini kamu pakai di tulisan, presentasi, atau laporan, kutip seperti ini (gaya APA):

> Avalon2222. (2026). Dashboard Dampak Data Center Indonesia [Perangkat lunak]. GitHub. https://github.com/Avalon2222/dc-impact-dashboard. Aplikasi web: https://dc-impact-dashboard.streamlit.app.

Versi BibTeX, kutipan untuk setiap sumber data, dan tombol unduh `.bib` ada di aplikasi, bagian **📚 Cara mengutip** (satu tempat dengan glosarium). GitHub juga membaca [`CITATION.cff`](../CITATION.cff), jadi tombol **Cite this repository** di sidebar repo langsung memberi format APA dan BibTeX.

Yang paling penting tetap sumber aslinya. Sebutkan juga:

- [Data center Indonesia: kapasitas, lokasi, dan tingkat keyakinan](https://github.com/Avalon2222/dc-impact-dashboard/blob/main/data/SUMBER_DATA.md), Avalon2222. Lisensi: MIT
- [Google Data Center Efficiency (PUE)](https://www.google.com/about/datacenters/efficiency/), Google
- [2025 Environmental Data Index](https://sustainability.atmeta.com/), Meta
- [NASA POWER Daily API](https://power.larc.nasa.gov/), NASA Langley Research Center. Lisensi: Domain publik

## 🔢 Format angka ringkas

Angka besar lebih enak dibaca dalam bentuk ringkas. Modul `src/angka_singkat.py` menyediakan helper kecil
yang bisa dipakai di mana saja:

| Fungsi | Contoh | Hasil |
|---|---|---|
| `singkat(nilai)` | `singkat(2_500_000)` | `2,5 jt` |
| `ribuan(nilai, desimal)` | `ribuan(1234.5, 2)` | `1.234,50` |
| `persen_dari(bagian, total)` | `persen_dari(25, 200)` | `12,5%` |
| `format_tabel(df)` | semua kolom angka | teks siap tampil |

Satuan yang dipakai: `rb` (ribu), `jt` (juta), `M` (miliar), `T` (triliun). Nilai kosong ditampilkan sebagai `–`.
Coba langsung dari terminal:

```bash
python -m src.angka_singkat 1234567
# 1,2 jt	1.234.567
```

## Lisensi

Kode: MIT. Data: kompilasi dari sumber publik yang disebutkan; gunakan dengan menyebut sumber aslinya.
