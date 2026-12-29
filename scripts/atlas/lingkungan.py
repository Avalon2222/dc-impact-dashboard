"""
lingkungan.py - Keadaan lingkungan di sekitar tiap kampus, dihitung dari data resolusi penuh.

Kisi 0,1 derajat cukup untuk peta, tetapi terlalu kasar untuk satu alamat di tepi
laut atau di batas daerah aliran sungai. Skrip ini membaca poligon Aqueduct, raster
penduduk 1 km, katalog gempa, dan lintasan siklon langsung di titik kampusnya, lalu
menyimpan hasilnya di data/atlas/lingkungan.json. Kampus baru yang belum ada di berkas
itu memakai nilai kisi sampai skrip ini dijalankan lagi.

    python scripts/atlas/lingkungan.py /path/ke/data-mentah
"""

from __future__ import annotations

import csv
import glob
import json
import sys
import zipfile
from pathlib import Path

import geopandas as gpd
import numpy as np
import pyogrio
import rasterio
from rasterio.io import MemoryFile
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).parent))
from bangun_grid import bola_basah, radius, xyz  # noqa: E402

AKAR = Path(__file__).resolve().parents[2]


def kunci(lat: float, lon: float) -> str:
    return f"{lat:.3f},{lon:.3f}"


def bulat(v, n=2):
    return None if v is None or not np.isfinite(v) or v < -9000 else round(float(v), n)


def air(pts: gpd.GeoDataFrame, mentah: Path, hasil: list[dict]) -> None:
    gdb = glob.glob(str(mentah / "aq/**/*.gdb"), recursive=True)[0]
    kol = {"bws_score": "ws", "bws_raw": "wsr", "bws_cat": "wsc", "bwd_score": "wd", "iav_score": "iav", "sev_score": "sv",
           "gtd_score": "gt", "rfr_score": "rf", "cfr_score": "cf", "drr_score": "dr"}
    g = pyogrio.read_dataframe(gdb, layer="baseline_annual", columns=list(kol), use_arrow=True)
    pas = gpd.sjoin(pts[["geometry"]], g, how="left", predicate="within")
    pas = pas[~pas.index.duplicated()]
    luput = pas.index[pas["index_right"].isna()]
    if len(luput):  # titik di garis pantai jatuh di luar poligon, pakai poligon terdekat dalam 0,2 derajat
        d = gpd.sjoin_nearest(pts.loc[luput, ["geometry"]], g, how="left", max_distance=0.2)
        pas.loc[luput] = d[~d.index.duplicated()].reindex(luput)
    for i, r in pas.iterrows():
        hasil[i].update({v: bulat(r[k]) for k, v in kol.items()})
        for v in ("ws", "wd", "iav", "sv", "gt", "rf", "cf", "dr"):
            if hasil[i][v] is not None and hasil[i][v] < 0:
                hasil[i][v] = None
    f = {"bau30_ws_x_s": "ws30", "bau50_ws_x_s": "ws50", "opt50_ws_x_s": "ws50o", "pes50_ws_x_s": "ws50p"}
    g = pyogrio.read_dataframe(gdb, layer="future_annual", columns=list(f), use_arrow=True)
    d = gpd.sjoin_nearest(pts[["geometry"]], g, how="left", max_distance=0.2)
    d = d[~d.index.duplicated()]
    for i, r in d.iterrows():
        for k, v in f.items():
            x = bulat(r[k])
            hasil[i][v] = x if x is not None and x >= 0 else None


def penduduk(lat, lon, mentah: Path, hasil: list[dict]) -> None:
    with rasterio.open(mentah / "pop.tif") as r:
        px = r.res[0]
        for i, (a, o) in enumerate(zip(lat, lon)):
            jari = 50 / 111.2 / px
            jx = jari / max(np.cos(np.deg2rad(a)), 0.05)
            b, k = r.index(o, a)
            w = ((b - int(jari) - 1, b + int(jari) + 2), (int(k - jx) - 1, int(k + jx) + 2))
            p = r.read(1, window=w, boundless=True, masked=True).filled(0)
            p = np.clip(p, 0, None)
            yy = (np.arange(w[0][0], w[0][1]) - b) * px * 111.2
            xx = (np.arange(w[1][0], w[1][1]) - k) * px * 111.2 * np.cos(np.deg2rad(a))
            d2 = yy[:, None] ** 2 + xx[None, :] ** 2
            hasil[i]["p10"], hasil[i]["p25"], hasil[i]["p50"] = (int(p[d2 <= q * q].sum()) for q in (10, 25, 50))


def iklim(lat, lon, mentah: Path, hasil: list[dict]) -> None:
    def baca(z, m):
        with zipfile.ZipFile(mentah / z) as f:
            n = next(x for x in f.namelist() if x.endswith(f"_{m:02d}.tif"))
            with MemoryFile(f.read(n)) as mem, mem.open() as r:
                a = r.read(1).astype(float)
                a[(a < -1000) | (a > 1e4)] = np.nan
                return a, r.transform

    t, basah = [], []
    for m in range(1, 13):
        (a, tr), (u, _) = baca("wc_tavg.zip", m), baca("wc_vapr.zip", m)
        nilai = []
        for la, lo in zip(lat, lon):
            c, b = int((lo - tr.c) / tr.a), int((la - tr.f) / tr.e)
            jw = (np.nan, np.nan)
            for s in range(0, 4):  # sel laut kosong, cari sel darat terdekat
                w = a[max(b - s, 0):b + s + 1, max(c - s, 0):c + s + 1]
                v = u[max(b - s, 0):b + s + 1, max(c - s, 0):c + s + 1]
                if np.isfinite(w).any():
                    jw = (np.nanmean(w), np.nanmean(v))
                    break
            nilai.append(jw)
        n = np.array(nilai)
        t.append(n[:, 0])
        basah.append(bola_basah(n[:, 0], n[:, 1]))
    t, basah = np.array(t).T, np.array(basah).T
    for i in range(len(hasil)):
        hasil[i]["tb"] = [bulat(x, 1) for x in t[i]]
        hasil[i]["wb"] = [bulat(x, 1) for x in basah[i]]


def gempa(lat, lon, mentah: Path, hasil: list[dict]) -> None:
    ev = []
    for b in sorted(glob.glob(str(mentah / "gempa/*.csv"))):
        for r in csv.DictReader(open(b, encoding="utf-8")):
            if r["type"] == "earthquake" and r["mag"]:
                ev.append((float(r["latitude"]), float(r["longitude"]), float(r["mag"]), r["time"][:10], r["place"], float(r["depth"] or 0)))
    pohon = cKDTree(xyz(np.array([e[0] for e in ev]), np.array([e[1] for e in ev])))
    q = xyz(np.array(lat), np.array(lon))
    dekat = pohon.query_ball_point(q, radius(150))
    for i, d in enumerate(dekat):
        km = {j: 2 * 6371 * np.arcsin(np.linalg.norm(pohon.data[j] - q[i]) / 2) for j in d}
        hasil[i]["q5"] = sum(1 for j in d if km[j] <= 100)
        hasil[i]["q7"] = sum(1 for j in d if ev[j][2] >= 7)
        if d:
            j = max(d, key=lambda x: (ev[x][2], -km[x]))
            hasil[i]["qmax"] = [ev[j][2], ev[j][3], ev[j][4], round(km[j])]


def siklon(lat, lon, mentah: Path, hasil: list[dict]) -> None:
    titik, info = [], []
    with open(mentah / "ibtracs.csv", encoding="utf-8") as f:
        r = csv.DictReader(f)
        next(r)
        for b in r:
            a = [float(b[k]) for k in ("USA_WIND", "WMO_WIND") if b[k].strip()]
            if a and max(a) >= 34 and b["TRACK_TYPE"].strip() == "main":
                titik.append((float(b["LAT"]), float(b["LON"])))
                info.append((b["SID"], b["NAME"].title(), b["ISO_TIME"][:4], max(a)))
    t = np.array(titik)
    pohon = cKDTree(xyz(t[:, 0], t[:, 1]))
    for i, d in enumerate(pohon.query_ball_point(xyz(np.array(lat), np.array(lon)), radius(110))):
        hasil[i]["c1"] = len({info[j][0] for j in d if info[j][3] >= 64})
        hasil[i]["c0"] = len({info[j][0] for j in d})
        if d:
            j = max(d, key=lambda x: info[x][3])
            hasil[i]["cmax"] = [info[j][1], int(info[j][2]), round(info[j][3] * 1.852)]


if __name__ == "__main__":
    mentah = Path(sys.argv[1])
    kampus = json.loads((AKAR / ".cache/atlas/gabungan.json").read_text(encoding="utf-8"))["kampus"]
    lokasi = sorted({(k["lat"], k["lon"]) for k in kampus})
    lat, lon = [a for a, _ in lokasi], [b for _, b in lokasi]
    hasil: list[dict] = [{} for _ in lokasi]
    bagian = {"air": lambda: air(gpd.GeoDataFrame(geometry=gpd.points_from_xy(lon, lat), crs=4326), mentah, hasil),
              "penduduk": lambda: penduduk(lat, lon, mentah, hasil), "iklim": lambda: iklim(lat, lon, mentah, hasil),
              "gempa": lambda: gempa(lat, lon, mentah, hasil), "siklon": lambda: siklon(lat, lon, mentah, hasil)}
    pilih = sys.argv[2:]
    if pilih != ["gabung"]:
        for n in pilih or bagian:
            hasil[:] = [{} for _ in lokasi]
            bagian[n]()
            (AKAR / f".cache/atlas/ling_{n}.json").write_text(json.dumps(hasil), encoding="utf-8")
            print(n, "selesai")
    if not pilih or pilih == ["gabung"]:
        semua = [{} for _ in lokasi]
        for n in bagian:
            for a, b in zip(semua, json.loads((AKAR / f".cache/atlas/ling_{n}.json").read_text(encoding="utf-8"))):
                a.update(b)
        isi = ",\n".join(f"{json.dumps(kunci(a, b))}: {json.dumps(s, ensure_ascii=False, separators=(',', ':'))}" for (a, b), s in zip(lokasi, semua))
        (AKAR / "data/atlas/lingkungan.json").write_text("{\n" + isi + "\n}\n", encoding="utf-8")
        print(len(semua), "lokasi disimpan")
