# Aquarius

**Where the cloud touches the ground.** Atlas hidup berisi 3.700+ data center di 120 negara: listrik yang ditarik,
air yang diminum, karbon yang dilepas, dan bencana yang bisa menghentikannya.

### [Buka aquarius.adammucoffa.com →](https://aquarius.adammucoffa.com)

[![web](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/web.yml/badge.svg)](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/web.yml)
[![tests](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/tests.yml)
[![data](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/segarkan-atlas.yml/badge.svg)](https://github.com/Avalon2222/dc-impact-dashboard/actions/workflows/segarkan-atlas.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[![Halaman depan Aquarius: bola dunia dengan ribuan data center](docs/screenshots/aquarius/home.webp)](https://aquarius.adammucoffa.com)

Setiap pesan, film, dan jawaban AI keluar dari sebuah bangunan. Bangunan itu punya alamat, tagihan listrik, dan sumber
air, tetapi hampir tidak pernah terlihat. Aquarius mengumpulkan yang diumumkan, mengukur yang bisa diukur dari luar,
lalu menaruh semuanya di satu bola dunia yang bisa diputar siapa pun. Namanya diambil dari Aquarius, si pembawa air.

## 🇬🇧 In English

**Aquarius is an interactive atlas of the world's data centers**: 3,700+ sites, 120 countries, about 890 operators.

- **A living globe**, lit by the real position of the sun, with six lenses: power, water, carbon, heat, hazards and network.
- **A full page for every site**: satellite view, a 3D model of the campus and its ground, power, electricity, water,
  emissions, six physical risks, the local grid, nearby power plants and every source.
- **Live data**: 17 power grids by the hour, a global wet-bulb heat map from NOAA, weather, earthquakes, floods, fires,
  cloud status and industry news. Anything older than six hours is dropped.
- **A siting studio**: set what matters, watch the planet repaint, click any point on Earth and get a verdict.
- **AI that has to show its data**: search in plain language, a chatbot, and written briefings. Every answer is built from
  figures fetched from the atlas and shown next to it.
- **Open**: CSV, GeoJSON and a public API without a key. English and Indonesian. Works on phones.

Every number says how it is known: ● live, ■ reported, ◇ estimated. Estimates always come with a range, and the
[full method](docs/METODE.md) is public.

*The rest of this README is in Indonesian.*

## Isinya

| | |
|---|---|
| [**Atlas**](https://aquarius.adammucoffa.com/atlas) | Enam lensa di satu bola dunia. Daftar di sampingnya mengikuti bagian bumi yang sedang terlihat, lengkap dengan saringan dan garis waktu kampus AI. |
| [**Halaman lokasi**](https://aquarius.adammucoffa.com/site/colossus-2) | Citra satelit, model 3D, daya, listrik, air, emisi, enam risiko, jaringan listrik setempat, cuaca saat ini, dan sumbernya. Bisa dicetak jadi laporan. |
| [**Negara**](https://aquarius.adammucoffa.com/country/id) dan [**operator**](https://aquarius.adammucoffa.com/operator/google) | Total, sebaran, rencana, dan perbandingannya dengan pemakaian listrik nasional. |
| [**Studio lokasi**](https://aquarius.adammucoffa.com/siting) | Atur yang penting, bumi mengganti warnanya, lalu klik titik mana pun untuk dinilai. |
| [**Bandingkan**](https://aquarius.adammucoffa.com/compare) | Sampai empat lokasi berdampingan, denahnya digambar dengan skala yang sama. |
| [**Semua lokasi**](https://aquarius.adammucoffa.com/sites) | Tabel lengkap yang bisa dicari, disaring, dan diunduh sebagai CSV atau GeoJSON. |
| [**Sumber**](https://aquarius.adammucoffa.com/sources) | Asal setiap angka, dan sumber langsung mana yang sedang menjawab. |

Tekan <kbd>/</kbd> di halaman mana pun lalu ketik seperti bicara: *"data center di Jawa Barat"*, *"AI campuses above
500 MW with water stress"*, atau *"seberapa rawan air di Bekasi?"*.

![Lensa panas: suhu bola basah jam ini dari NOAA](docs/screenshots/aquarius/heat.webp)

![Halaman lokasi Colossus 2](docs/screenshots/aquarius/site.webp)

![Studio lokasi](docs/screenshots/aquarius/siting.webp)

![Model 3D sebuah kampus dan tanah di bawahnya](docs/screenshots/aquarius/model.webp)

![Aquarius di ponsel](docs/screenshots/aquarius/phone.webp)

## Tiga jenis angka

Data center jarang terbuka soal pemakaiannya, jadi atlas ini tidak pernah mencampur yang pasti dengan yang diperkirakan.

| Tanda | Arti |
|---|---|
| ● **Langsung** | Dibaca dari sumber publik beberapa menit lalu |
| ■ **Dilaporkan** | Diumumkan operator, regulator, atau lembaga statistik |
| ◇ **Perkiraan** | Dihitung analis atau model, selalu dengan rentang |

Hanya sedikit lokasi yang mengumumkan dayanya, tetapi yang sedikit itu justru yang raksasa: sekitar sepertiga dari
seluruh megawatt di atlas berasal dari pengumuman atau hitungan analis. Sisanya dihitung dari luas bangunan dengan model
yang dikalibrasi pada 138 kampus. Total
listriknya dicocokkan dengan angka yang diumumkan di 14 negara, dan keduanya dipajang berdampingan di halaman
[Sources](https://aquarius.adammucoffa.com/sources#check).

Semua rumus, bobot, dan batasnya ada di [**docs/METODE.md**](docs/METODE.md).

## Cara kerjanya

```mermaid
flowchart LR
    subgraph Mingguan["Tiap minggu, GitHub Actions"]
        A[OpenStreetMap<br/>Epoch AI<br/>Data Center Atlas] --> G[gabung.py<br/>objek jadi kampus]
        B[Ember, Our World in Data<br/>TeleGeography, GeoNames] --> P[perkaya.py<br/>daya, air, karbon, risiko]
        G --> P
        L[Aqueduct, WorldClim, WorldPop<br/>USGS, IBTrACS] --> P
        P --> C{periksa}
        C -->|wajar| D[(web/data<br/>web/public/data)]
        C -->|janggal| X[data lama dipertahankan]
    end
    subgraph Web["Next.js di Vercel"]
        D --> H[Halaman, API, gambar pratinjau]
        V[17 jaringan listrik, NOAA GFS<br/>MET Norway, USGS, GDACS] -->|langsung| H
        M[Model bahasa terbuka<br/>lewat Groq] <-->|alat: cari, nilai, bandingkan| H
        H --> Q[Bola dunia WebGL<br/>MapLibre + shader sendiri]
    end
```

- **Bola dunianya** memakai MapLibre GL ditambah lapisan WebGL sendiri: siang dan malam mengikuti matahari, lampu kota
  dari NASA, tiang daya, arus kabel laut, dan medan warna yang dihitung di kartu grafis, sehingga studio lokasi bisa
  mewarnai ulang seluruh bumi setiap kali penggesernya bergerak.
- **Peta panas** dibaca langsung dari berkas GRIB2 milik NOAA. Pembacanya ditulis di TypeScript, tanpa pustaka tambahan.
- **Model 3D** disusun dari denah asli di OpenStreetMap dan elevasi tanah di sekitarnya.
- **AI** tidak pernah diminta mengingat angka. Ia memanggil alat yang membaca atlas, dan kartu di bawah jawabannya
  menunjukkan data yang dipakai. Kalau modelnya tidak tersedia, jawabannya disusun langsung dari data.

## API

Tanpa kunci, bebas dipanggil dari mana saja. Dokumentasinya di [/developers](https://aquarius.adammucoffa.com/developers).

```bash
curl "https://aquarius.adammucoffa.com/api/v1/sites?country=ID&limit=5"
curl "https://aquarius.adammucoffa.com/api/v1/sites/colossus-2"
curl "https://aquarius.adammucoffa.com/api/v1/score?lat=-6.3&lon=107.1&mw=50"
```

## Menjalankan sendiri

```bash
git clone https://github.com/Avalon2222/dc-impact-dashboard
cd dc-impact-dashboard/web
npm install
npm run dev          # http://localhost:3000
```

Semua fitur jalan tanpa pengaturan apa pun. Untuk jawaban AI, isi `GROQ_API_KEY` di `web/.env.local`; tanpa itu,
pencarian dan chatbot tetap menjawab langsung dari data.

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

Memperbarui datanya:

```bash
pip install -r scripts/atlas/requirements.txt
python scripts/atlas/segarkan.py
```

## Isi repo

```
web/                    Aquarius: Next.js, TypeScript, MapLibre, three.js
  app/                  halaman, API, gambar pratinjau
  components/           tampilan, dikelompokkan per halaman
  lib/globe/            lapisan WebGL bola dunia
  lib/server/           data langsung, pembaca GRIB, alat AI
  data/, public/data/   keluaran pipeline
scripts/atlas/          pipeline atlas (Python) dan data kurasinya di bahan/
docs/METODE.md          semua rumus, sumber, dan keterbatasan
app.py, src/, api/      Model lab: dashboard Streamlit dan FastAPI, lihat di bawah
```

## Model lab

Aquarius tumbuh dari sebuah [dashboard Streamlit](https://dc-impact-dashboard.streamlit.app) tentang data center di
Indonesia. Dashboard itu tetap jalan sebagai laboratorium: rumusnya bisa digeser, datanya bisa ditanya dengan SQL, dan ada
model PUE dari iklim yang dilatih dengan data Google serta diuji per kampus. Panduannya di
[docs/MODEL_LAB.md](docs/MODEL_LAB.md).

## Data dan lisensi

Kodenya berlisensi [MIT](LICENSE). Datanya mengikuti lisensi masing-masing sumber: OpenStreetMap (ODbL), Epoch AI,
Data Center Atlas, WRI Aqueduct, Ember, Our World in Data, WorldPop, World Bank, dan GeoNames (CC BY), WorldClim (nonkomersial),
TeleGeography (CC BY-NC-SA), serta USGS, NOAA, dan NASA (domain publik). Daftar lengkap dengan tautannya ada di
[docs/METODE.md](docs/METODE.md#14-sumber-dan-lisensi).

Menemukan lokasi yang salah atau belum tercatat? Buka [issue](https://github.com/Avalon2222/dc-impact-dashboard/issues/new),
atau betulkan langsung di [OpenStreetMap](https://www.openstreetmap.org) dan perbaikannya ikut masuk minggu berikutnya.

Untuk mengutip, pakai tombol **Cite this repository** di halaman ini.

---

Dibuat oleh [Adam Mucoffa](https://adammucoffa.com).
