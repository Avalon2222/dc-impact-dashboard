# Metode Aquarius

Halaman ini menjelaskan dari mana setiap angka di [aquarius.adammucoffa.com](https://aquarius.adammucoffa.com) berasal,
rumus apa yang dipakai, dan di mana batasnya. Kode yang menghitungnya ada di `scripts/atlas/` (data) dan `web/lib/` (web),
jadi setiap langkah di bawah bisa diperiksa sendiri.

> **In English, briefly.** Published figures always win. Where none exist, power is estimated from building floor area,
> electricity from power and a climate-based PUE, water from a climate-based WUE, and every estimate is shown as a range.
> Six physical risks are scored from 0 to 100 using open global datasets. The formulas and constants below are exactly
> the ones in the code.

## 1. Tiga jenis angka

| Tanda | Arti | Contoh |
|---|---|---|
| ● Langsung | Dibaca dari sumber publik beberapa menit lalu. Yang lebih tua dari enam jam tidak ditampilkan. | Bauran listrik jam ini, cuaca, gempa |
| ■ Dilaporkan | Diumumkan operator, regulator, atau lembaga statistik | PUE dan air per lokasi milik Google |
| ◇ Perkiraan | Dihitung analis atau model di halaman ini, selalu dengan rentang | Daya gedung tanpa pengumuman resmi |

Untuk daya, dasarnya dirinci lagi menjadi empat: `reported` (diumumkan), `analyst` (Epoch AI, dari citra satelit dan izin
bangunan), `mapped` (ditulis pemeta di OpenStreetMap), dan `model` (dihitung dari luas gedung).

Tiap lokasi juga punya nilai bukti:

- **A** ada dokumen resmi dan angka daya dari operator atau analis.
- **B** ada dokumen resmi, atau dua sumber yang saling cocok.
- **C** operator dan denah gedungnya sudah dipetakan.
- **D** baru diketahui letaknya, atau letaknya masih perkiraan.

## 2. Menyusun daftar lokasi

1. **OpenStreetMap** menjadi dasarnya: semua objek bertanda data center diambil lewat Overpass. Titik tanpa gedung hanya
   dipakai kalau namanya jelas menyebut data center, supaya warnet dan toko komputer yang salah tanda tidak ikut masuk.
2. Gedung yang berdekatan dan operatornya sama **digabung menjadi satu kampus**.
3. **Data Center Atlas** menambah lokasi dari dokumen izin dan status pembangunannya.
4. **Epoch AI** menambah kampus AI terbesar beserta garis waktu dayanya. Kolom daya mereka dibaca sebagai daya TI.
   Titik yang ternyata hanya pusat kota dibetulkan tangan di `scripts/atlas/bahan/koreksi_titik.csv`.
5. **Kurasi Indonesia** (`scripts/atlas/bahan/kurasi_indonesia.csv`) menambah kapasitas dan alamat yang tidak ada di sumber global.
6. Nama operator disamakan (`operator_dc.py`), sehingga "AWS", "Amazon Web Services", dan "Amazon Data Services" dihitung sebagai satu.

Alamat halaman tiap lokasi dipertahankan antar pembaruan, jadi tautan yang sudah dibagikan tetap menuju gedung yang sama.

## 3. Daya

Angka resmi atau angka analis selalu didahulukan. Kalau tidak ada:

```
MW = luas tapak gedung (ribu m²) × kepadatan
```

| Jenis | Batas bawah | Tengah | Batas atas |
|---|---:|---:|---:|
| Cloud | 0,9 | 2,3 | 5,3 |
| AI | 1,0 | 2,6 | 6,8 |
| Kolokasi | 0,8 | 2,4 | 5,5 |
| Telekomunikasi | 0,2 | 0,7 | 2,0 |
| Lainnya | 0,2 | 0,7 | 2,4 |

Kepadatan ini adalah persentil 10, 50, dan 90 dari 138 kampus yang luas dan dayanya sama-sama diketahui. Dua penyesuaian:

- Gedung cloud, AI, dan kolokasi di bawah 4.000 m² dikalikan 0,5 / 0,6 / 0,8, karena biasanya ruang lama di tengah kota.
- Kampus di atas 20.000 m² dikalikan `(luas / 20.000)^−0,17`, karena ada jalan, gardu, dan kantor di antara aulanya.

Model ini menjelaskan sekitar separuh perbedaan antar kampus (R² ≈ 0,55 pada skala log). Untuk satu gedung hasilnya bisa
meleset jauh, jadi rentangnya sengaja lebar. Gedung di bawah 400 m² tidak diberi angka sama sekali.

## 4. Listrik

```
GWh per tahun = MW × beban × PUE × 8,76
```

- **Beban** adalah bagian kapasitas yang rata-rata benar-benar terpakai: 0,62 untuk cloud dan AI (batas 0,45 dan 0,80),
  serta 0,30 untuk ruang sewaan, telekomunikasi, dan milik perusahaan (batas 0,20 dan 0,55). Ruang sewaan terisi bertahap,
  jadi listriknya jauh di bawah daya terpasang. Kedua angka ini dicari dengan mencocokkan total atlas dengan angka yang
  diumumkan di enam negara yang petanya lengkap, lihat [bagian 11](#11-seberapa-masuk-akal).
- **PUE** memakai angka resmi kalau operatornya mengumumkan. Kalau tidak: `1,05 + 0,0098 × suhu bola basah rata-rata`
  ditambah 0,05 (cloud), 0,08 (AI), 0,28 (kolokasi), atau 0,45 (telekomunikasi dan lainnya). Kemiringannya dihitung dari
  62 lokasi yang mengumumkan PUE (r = 0,57).

Kalau operator mengumumkan pemakaian listrik untuk satu lokasi, angka itu menggantikan seluruh hitungan. Pengecualiannya
kampus AI, karena ukurannya sekarang sudah jauh dari laporan tahun lalu.

## 5. Air

```
liter per kWh = exp(0,176 × suhu bola basah rata-rata − 3,74)
m³ per tahun  = MW × beban × 8.760 × liter per kWh
```

Kurva ini dihitung dari 26 wilayah AWS yang mengumumkan WUE-nya (r = 0,75 pada skala log). Rentangnya dari seperlima sampai
tiga kali nilai tengah, dengan batas atas 4,5 L/kWh. Yang dihitung hanya air di lokasi. Air yang dipakai pembangkit
listriknya tidak termasuk.

Di studio lokasi, jenis pendingin bisa dipilih:

| Pendingin | PUE | Air |
|---|---|---|
| Menara basah | sesuai kurva | sesuai kurva |
| Campuran | + 0,02 + 0,0015 × suhu bola basah | × 0,35 |
| Kering | + 0,05 + 0,004 × suhu bola basah | 0,01 L/kWh |

## 6. Karbon

```
ribu ton CO₂ = GWh × intensitas jaringan (g/kWh) ÷ 1.000
```

Berbasis lokasi: yang dihitung adalah emisi jaringan listrik setempat, apa pun sertifikat hijau yang dibeli operatornya.
Intensitas tahunan berasal dari Ember, per negara dan per negara bagian Amerika Serikat. Jaringan yang tampil langsung
dihitung dari bauran jam itu dengan median siklus hidup IPCC AR5: batu bara 820, minyak 650, gas 490, biomassa 230,
surya 45, panas bumi 38, air 24, nuklir 12, angin 11, dan 400 g/kWh untuk sumber yang tidak dirinci.

## 7. Risiko tempat

Enam nilai dari 0 (aman) sampai 100 (paling berat):

| Risiko | Bobot | Cara menghitung | Sumber |
|---|---:|---|---|
| Air | 30% | tekanan air dasar ÷ 5 | WRI Aqueduct 4.0 |
| Banjir | 20% | yang terburuk dari banjir sungai dan pesisir ÷ 5 | WRI Aqueduct 4.0 |
| Panas | 15% | (bola basah bulan terpanas − 8) ÷ 19 | WorldClim 2.1 |
| Gempa | 15% | log₁₀(1 + gempa M5+ di sekitarnya) ÷ 2,3, ditambah 0,12 per gempa M7+ (paling banyak 3) | USGS, 1976 sampai sekarang |
| Siklon | 10% | log₁₀(1 + lintasan sekuat topan) ÷ 1,5 | NOAA IBTrACS, 1980 sampai sekarang |
| Kekeringan | 10% | risiko kekeringan ÷ 5 | WRI Aqueduct 4.0 |

```
nilai gabungan = 60% × rata-rata berbobot + 40% × risiko terburuk
```

Yang terburuk dihitung lebih berat karena satu bencana saja sudah cukup untuk mematikan sebuah gedung. Nilai ini
menggambarkan **tempatnya**, bukan mutu bangunan atau kesiapan operatornya.

## 8. Studio lokasi

Mengklik titik mana pun akan menilai enam hal untuk ukuran dan jenis pendingin yang dipilih: air (70% tekanan air + 30%
kekeringan), karbon jaringan, panas, bahaya alam (yang terburuk dari banjir, gempa, dan siklon), jarak ke titik pendaratan
kabel laut (`(km ÷ 1.500)^0,7`), dan jumlah orang dalam radius sekitar 250 km. Bobot keenamnya bisa diubah. Hasilnya
dibandingkan dengan semua lokasi yang sudah ada, dan jaringan listrik yang terlalu kecil (beban lebih dari 1% pemakaian
nasional) diberi peringatan.

## 9. Data langsung

| Isi | Sumber | Jeda |
|---|---|---|
| Bauran listrik 17 jaringan | Operator jaringan masing-masing (CAISO, NESO, ONS, PSE, dan lainnya) | beberapa menit |
| Peta panas dunia | NOAA GFS, berkas GRIB dibaca langsung di server | 6 jam |
| Cuaca per lokasi | MET Norway | saat dibuka |
| Gempa | USGS | beberapa menit |
| Banjir, kebakaran, siklon, kekeringan, gunung api | GDACS, NASA EONET | beberapa menit |
| Status layanan cloud | Halaman status tiap penyedia | beberapa menit |
| Berita | Umpan media industri | 15 menit |

Kalau satu sumber mati, halaman tetap jalan dengan rata-rata tahunannya dan sumber itu ditandai tidak menjawab di
[halaman sumber](https://aquarius.adammucoffa.com/sources).

## 10. Jawaban AI

Pencarian, chatbot, dan ringkasan memakai model bahasa terbuka yang dijalankan Groq. Model tidak pernah diminta mengingat
angka. Ia harus mengambil datanya dari atlas lewat alat yang disediakan, menerimanya sebagai kalimat yang sudah
diformat, lalu menyusun jawabannya. Kartu di bawah jawaban menampilkan data yang diambil. Kalau modelnya sedang tidak
tersedia, jawabannya disusun langsung dari data tanpa AI.

## 11. Seberapa masuk akal?

Di 14 negara, listrik data center sudah dihitung pihak lain: badan statistik, operator jaringan, atau analis. Enam yang
petanya lengkap dipakai untuk menetapkan beban di bagian 4. Sisanya hanya dicocokkan, tidak ikut menentukan apa pun.

| Negara | Atlas, TWh | Diumumkan, TWh | Tahun | Sumber | Dipakai |
|---|---:|---:|---|---|---|
| Amerika Serikat | 229 | 224 | 2025 | [International Energy Agency](https://www.iea.org/data-and-statistics/data-product/key-questions-on-energy-and-ai) | ya |
| Irlandia | 9,3 | 7,7 | 2025 | [Central Statistics Office](https://www.cso.ie/en/releasesandpublications/ep/p-dcmec/datacentresmeteredelectricityconsumption2025/keyfindings/) | ya |
| Britania Raya | 8,6 | 7,6 | 2025 | [NESO](https://www.datacenterdynamics.com/en/news/uk-grid-operator-high-uncertainty-on-data-center-growth-makes-forecasting-hard-could-range-from-30-71twh-by-2050/) | ya |
| Prancis | 5,3 | 4,3 sampai 6,0 | 2024 | [SDES](https://www.statistiques.developpement-durable.gouv.fr/la-consommation-delectricite-des-data-centers-en-2024) | ya |
| Australia | 6,6 | 5,1 | 2026 | [AEMO](https://www.aemo.com.au/-/media/files/electricity/nem/planning_and_forecasting/nem_esoo/2026/2026-esoo-data-centre-forecasting-overview.pdf) | ya |
| Belanda | 5,0 | 5,1 | 2024 | [Statistics Netherlands](https://www.cbs.nl/en-gb/news/2025/51/data-centres-consume-4-6-percent-of-the-netherlands-electricity) | ya |
| Tiongkok | 14,8 | 117 | 2025 | [International Energy Agency](https://www.iea.org/data-and-statistics/data-product/key-questions-on-energy-and-ai) |  |
| Jerman | 7,1 | 21,3 | 2025 | [Borderstep Institute for Bitkom](https://www.bitkom.org/print/pdf/node/25611) |  |
| Jepang | 1,5 | 19,0 | 2024 | [Wood Mackenzie](https://www.woodmac.com/press-releases/japan-data-centers-power-demand/) |  |
| India | 1,8 | 10,0 sampai 15,0 | 2024 | [Deloitte](https://thewire.in/energy/indias-data-centre-capacity-estimated-to-increase-six-fold-to-put-more-pressure-on-state-grids) |  |
| Malaysia | 7,1 | 10,5 | 2026 | [Ministry of Energy Transition](https://www.nst.com.my/amp/news/nation/2026/07/1477411/data-centre-power-demand-peninsular-malaysia-surge-31pct-2035) |  |
| Korea Selatan | 0,4 | 8,2 | 2025 | [11th Basic Plan for electricity](https://cm.asiae.co.kr/en/article/2025031717174507098) |  |
| Norwegia | 0,7 | 3,3 | 2025 | [NVE and Elhub](https://www.nve.no/media/20262/metodenotat-framskriving-datasentre-2026.pdf) |  |
| Indonesia | 2,8 | 2,4 | 2026 | [PLN](https://katadata.co.id/berita/energi/6ab78979234da/konsumsi-listrik-data-center-yang-dilayani-pln-capai-2378-gwh) |  |

Setelah angka yang diumumkan dibawa ke tahun 2026 (dengan anggapan tumbuh 17% setahun di Amerika Serikat dan 8% di negara
lain), selisih di enam negara pertama antara 16% di bawah dan 31% di atas. Angka itu tersimpan di
[`acuan_negara.csv`](../scripts/atlas/bahan/acuan_negara.csv) dan tampil di halaman tiap negara.

Total atlas untuk semua lokasi yang berjalan sekitar 340 TWh setahun, dengan rentang 150 sampai 1.060 TWh.
International Energy Agency menghitung 485 TWh untuk seluruh dunia pada 2025. Selisihnya terutama lokasi yang belum
terpetakan: di Tiongkok saja lebih dari 100 TWh. Kecocokan total juga tidak membuktikan tiap gedungnya benar.

## 12. Yang belum tercakup

- Ruang server kecil dan bangunan tanpa tanda belum tercatat. Tiongkok, Jepang, Korea Selatan, India, Rusia, dan
  sebagian Afrika jauh lebih sepi daripada kenyataannya karena pemetanya lebih sedikit. Di negara yang total atlasnya
  kurang dari 60% angka yang diumumkan, halamannya menyarankan pembaca memakai angka yang diumumkan.
- Sebagian besar operator tidak mengumumkan daya atau air per lokasi.
- Aqueduct menilai Singapura tidak punya tekanan air karena daerah alirannya kecil dan impor airnya tidak dihitung.
- Iklim memakai rata-rata 1970 sampai 2000, jadi panas sekarang cenderung sedikit lebih tinggi.
- Indonesia, India, Jepang, dan sebagian besar Asia belum punya data jaringan listrik langsung yang terbuka.

## 13. Menjalankan ulang

```bash
pip install -r scripts/atlas/requirements.txt
python scripts/atlas/segarkan.py        # unduh sumber, gabungkan, hitung, periksa
```

Skrip itu dijalankan GitHub Actions setiap minggu. Data baru ditolak kalau jumlah lokasi, negara, operator, atau total
dayanya melompat tidak wajar dibanding versi sebelumnya. Lapisan lingkungan dibangun terpisah karena bahan mentahnya lebih
dari 1 GB:

```bash
pip install rasterio scipy
python scripts/atlas/bangun_grid.py <folder data mentah>
python scripts/atlas/lingkungan.py <folder data mentah>
python scripts/atlas/petak.py <folder data mentah>
```

Lokasi baru yang belum dihitung `lingkungan.py` memakai nilai dari kisi 0,1 derajat.

## 14. Sumber dan lisensi

| Data | Lisensi |
|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL 1.0 |
| [Epoch AI, Frontier Data Centers](https://epoch.ai/data/data-centers) | CC BY 4.0 |
| [Data Center Atlas](https://github.com/kiankyars/datacenter-atlas) | CC BY 4.0 |
| [WRI Aqueduct 4.0](https://www.wri.org/data/aqueduct-global-maps-40-data) | CC BY 4.0 |
| [Ember](https://ember-energy.org/data/yearly-electricity-data/) | CC BY 4.0 |
| [Our World in Data](https://github.com/owid/energy-data) | CC BY 4.0 |
| [WorldPop](https://www.worldpop.org) | CC BY 4.0 |
| [WRI Global Power Plant Database](https://datasets.wri.org/datasets/global-power-plant-database) | CC BY 4.0 |
| [World Bank](https://data.worldbank.org/indicator/SP.POP.TOTL) | CC BY 4.0 |
| [GeoNames](https://www.geonames.org) | CC BY 4.0 |
| [MET Norway](https://api.met.no) | CC BY 4.0 |
| [WorldClim 2.1](https://www.worldclim.org) | Bebas untuk pemakaian nonkomersial |
| [TeleGeography](https://www.submarinecablemap.com) | CC BY-NC-SA 3.0 |
| [USGS](https://earthquake.usgs.gov), [NOAA](https://www.ncei.noaa.gov/products/international-best-track-archive), [NASA Black Marble](https://blackmarble.gsfc.nasa.gov), [Natural Earth](https://www.naturalearthdata.com) | Domain publik |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Lihat atribusi tiap sumbernya |
| [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org), Esri World Imagery | Lihat kredit di peta |
| Mona Sans | SIL Open Font License 1.1 |

Lisensi MIT di repo ini berlaku untuk kodenya. Datanya tetap mengikuti lisensi masing-masing di atas; dua di antaranya
(WorldClim dan TeleGeography) tidak boleh dipakai untuk tujuan komersial.
