"""
bangun_grid.py - Meringkas data lingkungan global menjadi kisi 0,1 derajat.

Sumber mentahnya besar (lebih dari 1 GB), jadi skrip ini cukup dijalankan saat
ada rilis baru, bukan tiap minggu. Hasilnya PNG 8-bit yang dipakai dua kali:
sebagai lapisan peta di web dan sebagai tabel angka untuk titik mana pun di bumi.

Sumber:
  Aqueduct 4.0 (WRI, CC BY 4.0)      tekanan air, banjir, kekeringan, proyeksi 2030 dan 2050
  WorldClim 2.1                      suhu dan uap air bulanan, diolah menjadi suhu bola basah
  WorldPop 2026 (CC BY 4.0)          kepadatan penduduk
  Katalog gempa USGS                 gempa M5+ sejak 1976
  IBTrACS v04r01 (NOAA NCEI)         lintasan siklon tropis sejak 1980

    python scripts/atlas/bangun_grid.py /path/ke/data-mentah
"""

from __future__ import annotations

import csv
import glob
import json
import sys
import warnings
import zipfile
from pathlib import Path

import numpy as np
import pyogrio
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.io import MemoryFile
from rasterio.transform import from_origin
from scipy.spatial import cKDTree

AKAR = Path(__file__).resolve().parents[2]
KELUAR = AKAR / "web" / "public" / "data" / "grid"
W, H, D = 3600, 1800, 0.1
T = from_origin(-180, 90, D, D)
KOSONG = 255


def simpan(nama: str, a: np.ndarray) -> None:
    p = KELUAR / f"{nama}.png"
    Image.fromarray(a.astype(np.uint8), "L").save(p, optimize=True)
    print(f"  {nama:10s} {p.stat().st_size / 1024:7.0f} KB")


def skor(v: np.ndarray) -> np.ndarray:
    """Skor Aqueduct 0-5 disimpan sebagai 0-250. Tanpa data = 255."""
    ok = np.isfinite(v) & (v >= 0)
    return np.where(ok, np.clip(np.round(np.where(ok, v, 0) * 50), 0, 250), KOSONG)


def aqueduct(mentah: Path) -> None:
    gdb = glob.glob(str(mentah / "aq/**/*.gdb"), recursive=True)[0]
    kolom = ["bws_score", "bws_cat", "sev_score", "gtd_score", "rfr_score", "cfr_score", "drr_score"]
    g = pyogrio.read_dataframe(gdb, layer="baseline_annual", columns=kolom, use_arrow=True)
    idx = rasterize(((s, i + 1) for i, s in enumerate(g.geometry) if s is not None), (H, W), transform=T, dtype="int32")
    for nama, k in [("stress", "bws_score"), ("season", "sev_score"), ("riverine", "rfr_score"),
                    ("coastal", "cfr_score"), ("drought", "drr_score")]:
        v = np.append([np.nan], g[k].to_numpy(float))
        simpan(nama, skor(v[idx]))
    g = pyogrio.read_dataframe(gdb, layer="future_annual", columns=["bau30_ws_x_s", "bau50_ws_x_s"], use_arrow=True)
    idx = rasterize(((s, i + 1) for i, s in enumerate(g.geometry) if s is not None), (H, W), transform=T, dtype="int32")
    for nama, k in [("stress30", "bau30_ws_x_s"), ("stress50", "bau50_ws_x_s")]:
        v = np.append([np.nan], g[k].to_numpy(float))
        simpan(nama, skor(v[idx]))


def bola_basah(t: np.ndarray, uap: np.ndarray) -> np.ndarray:
    """Suhu bola basah dari suhu (C) dan tekanan uap (kPa), rumus Stull (2011)."""
    jenuh = 0.6108 * np.exp(17.27 * t / (t + 237.3))
    rh = np.clip(100 * uap / jenuh, 5, 99)
    return (t * np.arctan(0.151977 * np.sqrt(rh + 8.313659)) + np.arctan(t + rh) - np.arctan(rh - 1.676331)
            + 0.00391838 * rh**1.5 * np.arctan(0.023101 * rh) - 4.686035)


def iklim(mentah: Path) -> None:
    def baca(z: str, m: int) -> np.ndarray:
        with zipfile.ZipFile(mentah / z) as f:
            n = next(x for x in f.namelist() if x.endswith(f"_{m:02d}.tif"))
            with MemoryFile(f.read(n)) as mem, mem.open() as r:
                a = r.read(1, out_shape=(H, W), resampling=Resampling.nearest).astype(float)
                a[(a < -1000) | (a > 1e4)] = np.nan
                return a

    suhu, basah = [], []
    for m in range(1, 13):
        t, u = baca("wc_tavg.zip", m), baca("wc_vapr.zip", m)
        suhu.append(t)
        basah.append(bola_basah(t, u))
    basah = np.stack(basah)
    with np.errstate(all="ignore"):
        import warnings
        warnings.simplefilter("ignore")
        for nama, v in [("wetbulb", np.nanmean(basah, 0)), ("wetbulbmax", np.nanmax(basah, 0)), ("temp", np.nanmean(np.stack(suhu), 0))]:
            # 0,25 derajat per langkah, mulai dari -30 C
            simpan(nama, np.where(np.isfinite(v), np.clip(np.round((v + 30) * 4), 0, 254), KOSONG))


def penduduk(mentah: Path) -> None:
    with rasterio.open(mentah / "pop.tif") as r:
        baris = []
        for y in range(0, r.height - r.height % 12, 12 * 60):
            t = min(12 * 60, r.height - r.height % 12 - y)
            b = np.clip(r.read(1, window=((y, y + t), (0, r.width)), masked=True).filled(0).astype("float64"), 0, None)
            baris.append(b.reshape(t // 12, 12, W, 12).sum(axis=(1, 3)))
        a, atas = np.concatenate(baris), r.bounds.top
    penuh = np.zeros((H, W))
    y0 = round((90 - atas) / D)
    n = min(a.shape[0], H - y0)
    penuh[y0:y0 + n] = a[:n]
    lintang = np.deg2rad(90 - (np.arange(H) + 0.5) * D)
    padat = penuh / (123.2 * np.maximum(np.cos(lintang), 0.02))[:, None]
    simpan("people", np.clip(np.round(np.log10(padat + 1) * 50), 0, 254))
    np.save(mentah / "padat.npy", padat.astype("float32"))


def xyz(lat, lon) -> np.ndarray:
    a, b = np.deg2rad(lat), np.deg2rad(lon)
    return np.c_[np.cos(a) * np.cos(b), np.cos(a) * np.sin(b), np.sin(a)]


def radius(km: float) -> float:
    return 2 * np.sin(km / 6371 / 2)


def kisi_kasar(langkah: float = 0.2):
    la = 90 - (np.arange(int(180 / langkah)) + 0.5) * langkah
    lo = -180 + (np.arange(int(360 / langkah)) + 0.5) * langkah
    A, B = np.meshgrid(la, lo, indexing="ij")
    return A, B


def gempa(mentah: Path) -> None:
    lat, lon, mag = [], [], []
    for b in sorted(glob.glob(str(mentah / "gempa/*.csv"))):
        for r in csv.DictReader(open(b, encoding="utf-8")):
            if r["type"] == "earthquake" and r["mag"]:
                lat.append(float(r["latitude"])), lon.append(float(r["longitude"])), mag.append(float(r["mag"]))
    mag = np.array(mag)
    p = xyz(np.array(lat), np.array(lon))
    A, B = kisi_kasar()
    q = xyz(A.ravel(), B.ravel())
    n5 = cKDTree(p).query_ball_point(q, radius(100), return_length=True, workers=-1).reshape(A.shape)
    n7 = cKDTree(p[mag >= 7]).query_ball_point(q, radius(150), return_length=True, workers=-1).reshape(A.shape)
    print(f"  {len(mag)} gempa M5+ 1976-2026")
    simpan("quakes", np.kron(np.clip(n5, 0, 254), np.ones((2, 2))))
    simpan("quakes7", np.kron(np.clip(n7, 0, 254), np.ones((2, 2))))


def siklon(mentah: Path) -> None:
    A, B = kisi_kasar()
    pohon = cKDTree(xyz(A.ravel(), B.ravel()))
    badai: dict[str, list] = {}
    with open(mentah / "ibtracs.csv", encoding="utf-8") as f:
        r = csv.DictReader(f)
        next(r)
        for b in r:
            try:
                angin = max(float(b[k]) for k in ("USA_WIND", "WMO_WIND") if b[k].strip())
            except ValueError:
                continue
            if angin >= 64 and b["TRACK_TYPE"].strip() == "main":
                badai.setdefault(b["SID"], []).append((float(b["LAT"]), float(b["LON"])))
    hit = np.zeros(A.size, dtype=np.int32)
    for titik in badai.values():
        t = np.array(titik)
        if len(t) > 1:  # rapatkan titik 3 jam menjadi sekitar 1 jam
            i = np.linspace(0, len(t) - 1, (len(t) - 1) * 3 + 1)
            lo = np.unwrap(np.deg2rad(t[:, 1]))
            t = np.c_[np.interp(i, range(len(t)), t[:, 0]), np.rad2deg(np.interp(i, range(len(t)), lo))]
        kena = pohon.query_ball_point(xyz(t[:, 0], t[:, 1]), radius(100))
        hit[np.unique(np.concatenate([np.array(k, dtype=int) for k in kena]))] += 1
    print(f"  {len(badai)} badai kategori 1 ke atas sejak 1980")
    simpan("cyclones", np.kron(np.clip(hit.reshape(A.shape), 0, 254), np.ones((2, 2))))


def jaringan(mentah: Path) -> None:
    """Intensitas karbon listrik per negara (per negara bagian untuk AS) dan jarak ke pendaratan kabel laut."""
    from perkaya import listrik

    negara, negbag = listrik(mentah)
    a0 = pyogrio.read_dataframe(f"/vsizip/{mentah}/adm0.zip", columns=["ISO_A3_EH"])
    a1 = pyogrio.read_dataframe(f"/vsizip/{mentah}/adm1.zip", columns=["postal", "adm0_a3"])
    bentuk = [(g, min(int(negara[k]["ci"] / 4), 254)) for g, k in zip(a0.geometry, a0["ISO_A3_EH"]) if k in negara]
    bentuk += [(g, min(int(negbag[k]["ci"] / 4), 254)) for g, k, n in zip(a1.geometry, a1["postal"], a1["adm0_a3"]) if n == "USA" and k in negbag]
    simpan("carbon", rasterize(bentuk, (H, W), transform=T, fill=KOSONG, dtype="uint8", all_touched=True))
    d = json.loads((mentah / "landings.json").read_text(encoding="utf-8"))["features"]
    q = np.array([f["geometry"]["coordinates"] for f in d])
    A, B = kisi_kasar()
    jarak, _ = cKDTree(xyz(q[:, 1], q[:, 0])).query(xyz(A.ravel(), B.ravel()), workers=-1)
    km = 2 * 6371 * np.arcsin(jarak / 2).reshape(A.shape)
    simpan("cable", np.kron(np.clip(np.round(km / 10), 0, 254), np.ones((2, 2))))


def malam(mentah: Path) -> None:
    """Cahaya kota dari NASA Black Marble 2016 (proyeksi Mercator, dijahit dari ubin GIBS)."""
    a = np.array(Image.open(mentah / "night_merc.png").convert("RGB")).astype(float)
    terang = a[..., 0] * 0.6 + a[..., 1] * 0.4
    latar = np.clip(a[..., 2] - a[..., 0], 0, 60)  # laut dan daratan gelap kebiruan
    v = np.clip((terang - 18 - latar * 0.4) / (255 - 18), 0, 1) ** 0.8 * 255
    p = KELUAR.parent / "night.webp"
    Image.fromarray(v.astype(np.uint8), "L").resize((4096, 4096)).save(p, quality=62, method=6)
    print(f"  night {p.stat().st_size / 1024:.0f} KB")


def lokasi(mentah: Path) -> None:
    """Tiga gambar ringkas untuk studio lokasi: tiap saluran satu kriteria, 0 bagus dan 254 buruk."""
    from scipy.ndimage import distance_transform_edt, uniform_filter

    def baca(n: str) -> np.ndarray:
        a = np.array(Image.open(KELUAR / f"{n}.png")).astype(float)
        a[a == KOSONG] = np.nan
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            return np.nanmean(a.reshape(H // 2, 2, W // 2, 2), axis=(1, 3))

    def isi(a: np.ndarray) -> np.ndarray:  # tepi pantai diisi tetangga terdekat supaya tidak pudar
        i = distance_transform_edt(np.isnan(a), return_distances=False, return_indices=True)
        return a[tuple(i)]

    air, kering, sungai, rob = (baca(n) / 250 for n in ("stress", "drought", "riverine", "coastal"))
    q5, q7, badai = (np.nan_to_num(baca(n)) for n in ("quakes", "quakes7", "cyclones"))
    panas = (baca("wetbulbmax") / 4 - 30 - 8) / 19
    karbon = baca("carbon") * 4 / 800
    kabel = np.nan_to_num(baca("cable")) * 10
    darat = ~np.isnan(baca("stress")) & ~np.isnan(karbon) & (np.linspace(89.9, -89.9, H // 2)[:, None] > -57)
    # Penduduk dalam jangkauan sekitar 250 km, pengganti kedekatan dengan pengguna.
    padat = np.nan_to_num(10 ** (baca("people") / 50) - 1)
    luas = (111.2 * 0.2) ** 2 * np.cos(np.radians(np.linspace(89.9, -89.9, H // 2)))[:, None]
    orang = uniform_filter(padat * luas, size=23, mode=("nearest", "wrap")) * 23 * 23
    dekat = np.clip((np.log10(orang + 1) - 5.5) / 2.8, 0, 1)
    g = lambda v: np.where(np.isfinite(v), np.clip(v, 0, 1), 0) * 254  # noqa: E731
    lapis = {
        "siting-a": (isi(0.7 * air + 0.3 * np.where(np.isnan(kering), air, kering)), np.fmax(isi(sungai), np.nan_to_num(rob)), np.log10(1 + q5) / 2.3 + 0.12 * np.minimum(q7, 3)),
        "siting-b": (np.log10(1 + badai) / 1.5, isi(panas), isi(karbon)),
        "siting-c": (np.clip(kabel / 1500, 0, 1) ** 0.7, 1 - dekat, darat.astype(float) * 255 / 254),
    }
    for n, sal in lapis.items():
        p = KELUAR / f"{n}.png"
        Image.fromarray(np.dstack([g(x) if i < 2 or n != "siting-c" else darat * 255 for i, x in enumerate(sal)]).astype(np.uint8), "RGB").save(p, optimize=True)
        print(f"  {n} {p.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    mentah = Path(sys.argv[1])
    KELUAR.mkdir(parents=True, exist_ok=True)
    langkah = {f.__name__: f for f in (aqueduct, iklim, penduduk, gempa, siklon, jaringan, lokasi, malam)}
    for nama in sys.argv[2:] or langkah:
        print(nama)
        langkah[nama](mentah)
    (KELUAR / "grid.json").write_text(json.dumps({
        "width": W, "height": H, "step": D, "nodata": KOSONG,
        "layers": {
            "stress": "Aqueduct 4.0 baseline water stress score x 50",
            "stress30": "Aqueduct 4.0 projected water stress 2030, business as usual, score x 50",
            "stress50": "Aqueduct 4.0 projected water stress 2050, business as usual, score x 50",
            "season": "Aqueduct 4.0 seasonal variability score x 50",
            "riverine": "Aqueduct 4.0 riverine flood risk score x 50",
            "coastal": "Aqueduct 4.0 coastal flood risk score x 50",
            "drought": "Aqueduct 4.0 drought risk score x 50",
            "wetbulb": "Mean annual wet-bulb temperature, (C + 30) x 4",
            "wetbulbmax": "Wet-bulb temperature of the hottest month, (C + 30) x 4",
            "temp": "Mean annual air temperature, (C + 30) x 4",
            "people": "log10(people per km2 + 1) x 50",
            "quakes": "Earthquakes M5+ within 100 km since 1976",
            "quakes7": "Earthquakes M7+ within 150 km since 1976",
            "cyclones": "Hurricane-strength cyclones within 100 km since 1980",
            "carbon": "Carbon intensity of the local grid, gCO2e per kWh / 4 (Ember, latest year)",
            "cable": "Distance to the nearest submarine cable landing, km / 10",
        },
    }, indent=1), encoding="utf-8")
