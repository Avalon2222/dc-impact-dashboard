"""
perkaya.py - Melengkapi daftar kampus lalu menulis data yang dibaca web.

Setiap angka membawa dasarnya sendiri:
  reported   diumumkan operator atau dokumen resmi, dengan tautan dan tanggal
  analyst    perkiraan Epoch AI dari citra satelit dan izin bangunan
  mapped     ditulis pemeta di OpenStreetMap
  model      dihitung dari luas gedung, selalu berupa rentang

Keluaran:
  web/public/data/sites.json       daftar ringkas untuk peta, pencarian, dan tabel
  web/public/data/footprints.json  jejak gedung untuk peta
  web/public/data/tabel/*.csv      tabel lokasi dan negara untuk dipakai di tempat lain
  web/public/data/cables.json      kabel laut dan titik pendaratannya
  web/data/detail/*.json           rincian per kampus, dibaca server
  web/data/countries.json, operators.json, frontier.json, meta.json
  web/data/ranges.json             batas bawah dan atas daya, listrik, dan air tiap lokasi

    python scripts/atlas/perkaya.py /path/ke/data-mentah
"""

from __future__ import annotations

import collections
import csv
import datetime as dt
import json
import math
import sys
import zlib
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from geo import jarak_km, kunci  # noqa: E402

AKAR = Path(__file__).resolve().parents[2]
CACHE = AKAR / ".cache" / "atlas"
KURASI = Path(__file__).parent / "bahan"
PUBLIK = AKAR / "web" / "public" / "data"
SERVER = AKAR / "web" / "data"
PECAHAN = 64

# Alamat yang ditulis operator kadang memakai kota besar di negara bagian sebelah.
KOTA_BETUL = {"colossus-2": "Southaven", "google-council-bluffs-east": "Council Bluffs"}

# MW TI per 1.000 m2 tapak gedung: batas bawah, tengah, batas atas (persentil 10, 50, 90).
# Dikalibrasi terhadap 138 kampus yang dayanya diketahui, lihat docs/METODE.md.
KEPADATAN = {"cloud": (0.9, 2.3, 5.3), "ai": (1.0, 2.6, 6.8), "colo": (0.8, 2.4, 5.5), "telecom": (0.2, 0.7, 2.0), "other": (0.2, 0.7, 2.4)}
# Bagian kapasitas TI yang rata-rata terpakai: batas bawah, tengah, batas atas. Gedung sewaan terisi bertahap, jadi jauh
# lebih rendah. Dicocokkan dengan angka resmi enam negara di bahan/acuan_negara.csv, lihat docs/METODE.md.
BEBAN = {"cloud": (0.45, 0.62, 0.80), "ai": (0.45, 0.62, 0.80), "colo": (0.20, 0.30, 0.55), "telecom": (0.20, 0.30, 0.55), "other": (0.20, 0.30, 0.55)}
SUMBER_LISTRIK = ["Coal", "Gas", "Other fossil", "Nuclear", "Hydro", "Wind", "Solar", "Bioenergy", "Other renewables"]


def b(v, n=2):
    if v is None or (isinstance(v, float) and not math.isfinite(v)):
        return None
    return round(v) if n == 0 else round(float(v), n)


def rapi(v: float) -> float:
    """Dua angka penting. Model kasar tidak pantas ditulis sampai satuan terkecil."""
    if not v:
        return 0
    p = 10 ** (math.floor(math.log10(abs(v))) - 1)
    r = round(v / p) * p
    return round(r) if r >= 10 else round(r, 2)


# --- listrik -----------------------------------------------------------------


def listrik(mentah: Path) -> tuple[dict, dict]:
    e = pd.read_csv(mentah / "ember_yearly.csv")
    u = pd.read_csv(mentah / "ember_us.csv")

    def ringkas(d: pd.DataFrame) -> dict | None:
        total = d[d["Electricity source"] == "Total generation"].dropna(subset=["Emissions intensity (gCO2e/kWh)"])
        if total.empty:
            return None
        akhir = int(total["Year"].max())
        x = d[d["Year"] == akhir].set_index("Electricity source")
        bagi = {s: b(x["Share of generation (%)"].get(s, 0) or 0, 1) for s in SUMBER_LISTRIK if s in x.index}
        total = total[total["Year"] >= 2005].sort_values("Year")
        minta = d[(d["Electricity source"] == "Demand") & (d["Year"] == akhir)]["Generation (TWh)"]
        return {
            "y": akhir,
            "ci": b(float(x["Emissions intensity (gCO2e/kWh)"]["Total generation"]), 0),
            "mix": [bagi.get(s) or 0 for s in SUMBER_LISTRIK],
            "twh": b(float(minta.iloc[0]) if len(minta) and pd.notna(minta.iloc[0]) else float(x["Generation (TWh)"]["Total generation"]), 1),
            "hist": [[int(t), b(c, 0)] for t, c in zip(total["Year"], total["Emissions intensity (gCO2e/kWh)"])],
        }

    negara = {k: r for k, d in e[e["ISO 3 code"].notna()].groupby("ISO 3 code") if (r := ringkas(d))}
    dunia = ringkas(e[e["Area"] == "World"])
    if dunia:
        negara["WLD"] = dunia
    orang = pd.read_csv(mentah / "owid.csv", usecols=["iso_code", "year", "electricity_demand_per_capita", "per_capita_electricity"])
    orang["kwh"] = orang["electricity_demand_per_capita"].fillna(orang["per_capita_electricity"])
    for k, d in orang.dropna(subset=["kwh", "iso_code"]).groupby("iso_code"):
        k = "WLD" if k == "OWID_WRL" else k
        if k in negara:
            akhir = d.sort_values("year").iloc[-1]
            negara[k]["person"] = [int(akhir["year"]), rapi(float(akhir["kwh"]))]  # kWh per orang per tahun
    negbag = {k: r for k, d in u.groupby("State code") if (r := ringkas(d))}
    return negara, negbag


# --- lingkungan --------------------------------------------------------------


class Kisi:
    """Cadangan untuk kampus yang belum dihitung lingkungan.py."""

    def __init__(self):
        self.a = {p.stem: np.array(Image.open(p)) for p in (PUBLIK / "grid").glob("*.png")}

    def nilai(self, n: str, lat: float, lon: float):
        y, x = min(int((90 - lat) * 10), 1799), int((lon + 180) * 10) % 3600
        for s in range(4):
            w = self.a[n][max(y - s, 0):y + s + 1, max(x - s, 0):x + s + 1]
            w = w[w != 255]
            if w.size:
                return float(np.median(w))
        return None

    def ambil(self, lat: float, lon: float) -> dict:
        def s(n):
            v = self.nilai(n, lat, lon)
            return None if v is None else v / 50

        t, h, r = (self.nilai(n, lat, lon) for n in ("wetbulb", "wetbulbmax", "temp"))
        return {
            "ws": s("stress"), "ws30": s("stress30"), "ws50": s("stress50"), "sv": s("season"), "rf": s("riverine"),
            "cf": s("coastal"), "dr": s("drought"), "q5": int(self.nilai("quakes", lat, lon) or 0),
            "q7": int(self.nilai("quakes7", lat, lon) or 0), "c1": int(self.nilai("cyclones", lat, lon) or 0),
            "wba": None if t is None else t / 4 - 30, "wbx": None if h is None else h / 4 - 30,
            "tba": None if r is None else r / 4 - 30, "kisi": True,
        }


def risiko(e: dict) -> dict:
    """Enam ancaman fisik berskala 0-100 dan satu indeks gabungan. Rumusnya ditulis lengkap di halaman metode."""
    def dari(v):
        return None if v is None else max(0.0, min(1.0, v / 5))

    banjir = [x for x in (e.get("rf"), e.get("cf")) if x is not None]
    n = {
        "water": dari(e.get("ws")),
        "flood": dari(max(banjir)) if banjir else None,
        "heat": None if e.get("wbx") is None else max(0.0, min(1.0, (e["wbx"] - 8) / 19)),
        "quake": min(1.0, math.log10(1 + e.get("q5", 0)) / 2.3 + 0.12 * min(e.get("q7", 0), 3)),
        "storm": min(1.0, math.log10(1 + e.get("c1", 0)) / 1.5),
        "drought": dari(e.get("dr")),
    }
    bobot = {"water": 0.30, "flood": 0.20, "heat": 0.15, "quake": 0.15, "storm": 0.10, "drought": 0.10}
    ada = {k: v for k, v in n.items() if v is not None}
    rata = sum(ada[k] * bobot[k] for k in ada) / sum(bobot[k] for k in ada)
    total = 0.6 * rata + 0.4 * max(ada.values())
    return {**{k: None if v is None else round(v * 100) for k, v in n.items()}, "total": round(total * 100)}


# --- daya, energi, air -------------------------------------------------------


def daya_ti(t: dict) -> float:
    """Daya TI pada satu titik garis waktu Epoch. Kalau kosong, daya gedung dibagi rasio lazimnya."""
    return t["it"] if t["it"] is not None else round((t["mw"] or 0) / 1.3, 1)


def kapasitas(k: dict) -> tuple[dict | None, dict | None]:
    """Kapasitas TI yang berjalan dan kapasitas penuh yang direncanakan, masing-masing dengan dasarnya."""
    kini = rencana = None
    resmi = [m for m in k["mw_tag"] if m["sumber"] in ("kurasi", "atlas")]
    jalan = [m for m in resmi if m["tahap"] in ("operating", "operational", "partially_operational")]
    penuh = [m for m in resmi if m not in jalan and m["mw"]]
    if jalan:
        m = max(jalan, key=lambda x: (x["tanggal"] or "", x["mw"]))
        kini = {"v": m["mw"], "basis": "reported", "kind": "it", "date": m["tanggal"], "url": m.get("url")}
    if penuh:
        m = max(penuh, key=lambda x: x["mw"])
        rencana = {"v": m["mw"], "basis": "reported", "kind": "it", "date": m["tanggal"], "url": m.get("url")}
    ep = k.get("epoch")
    if ep:
        if ep["mw_kini"] and not (kini and k["sumber"].count("kurasi")):
            # Kolom "Current power" milik Epoch adalah daya TI, sama dengan titik terakhir kolom daya TI di garis waktunya.
            kini = {"v": ep["mw_kini"], "basis": "analyst", "kind": "it", "date": None, "url": "https://epoch.ai/data/data-centers"}
        puncak = max((daya_ti(t) for t in ep["garis"]), default=0)
        if puncak > 1.15 * (kini["v"] if kini else 0) and not rencana:
            t = next(t for t in ep["garis"] if daya_ti(t) == puncak)
            rencana = {"v": rapi(puncak), "basis": "analyst", "kind": "it", "date": t["t"], "url": "https://epoch.ai/data/data-centers"}
    if kini is None:
        it = sum(g["mw"] or 0 for g in k["gedung"])
        li = sum(g["mw_listrik"] or 0 for g in k["gedung"])
        if it:
            kini = {"v": round(it, 2), "basis": "mapped", "kind": "it", "date": None, "url": f"https://www.openstreetmap.org/{jenis_osm(k['osm'][0])}"}
        elif li:
            kini = {"v": round(li, 2), "basis": "mapped", "kind": "facility", "date": None, "url": f"https://www.openstreetmap.org/{jenis_osm(k['osm'][0])}"}
    luas = sum(g["luas"] for g in k["gedung"] if g["status"] == "operating")
    if kini is None and k["status"] == "operating" and luas >= 400:
        lo, md, hi = KEPADATAN[k["seg"]]
        if k["seg"] in ("cloud", "colo", "ai") and luas < 4000:  # gedung kota kecil biasanya ruang lama
            lo, md, hi = lo * 0.5, md * 0.6, hi * 0.8
        # Kampus besar punya jalan, gardu, dan gedung kantor di antara aulanya, jadi kepadatannya turun.
        turun = (luas / 20000) ** -0.17 if luas > 20000 else 1.0
        lo, md, hi = lo * turun, md * turun, hi * turun
        kini = {"v": rapi(luas * md / 1000), "lo": rapi(luas * lo / 1000), "hi": rapi(luas * hi / 1000), "basis": "model", "kind": "it", "date": None}
    return kini, rencana


def jenis_osm(o: str) -> str:
    return {"n": "node", "w": "way", "r": "relation"}[o[0]] + "/" + o[1:]


def cari_laporan(k: dict, laporan: list[dict]) -> list[dict]:
    cocok = [r for r in laporan if r["operator"] == k["op"] and jarak_km(k["lat"], k["lon"], r["lat"], r["lon"]) <= r["radius_km"]]
    for tingkat in ("site", "region", "theatre"):
        d = [r for r in cocok if r["cakupan"] == tingkat]
        if d:
            dekat = min(d, key=lambda r: jarak_km(k["lat"], k["lon"], r["lat"], r["lon"]))["label"]
            return sorted((r for r in d if r["label"] == dekat), key=lambda r: r["tahun"])
    return []


def jejak(k: dict, kini: dict | None, e: dict, lap: list[dict], ci: int | None) -> dict | None:
    """Energi, air, dan emisi setahun. Selalu rentang, karena beban nyatanya tidak dibuka."""
    if not kini or k["status"] != "operating":
        return None
    wb = e.get("wba")
    pue_l = next((r["pue"] for r in reversed(lap) if r["pue"]), None)
    wue_l = next((r["wue"] for r in reversed(lap) if r["wue"]), None)
    if pue_l:
        pue = (pue_l, pue_l, pue_l)
    else:
        dasar = 1.05 + 0.0098 * max(wb if wb is not None else 10, 0)  # garis tren 62 lokasi resmi, r = 0,57
        tambah = {"cloud": 0.05, "ai": 0.08, "colo": 0.28, "telecom": 0.45, "other": 0.45}[k["seg"]]
        pue = (dasar + tambah * 0.4, dasar + tambah, dasar + tambah * 1.7)
    if wue_l:
        wue = (wue_l, wue_l, wue_l)
    else:
        t = math.exp(0.176 * (wb if wb is not None else 10) - 3.74)  # tren 26 wilayah AWS, r = 0,75 pada skala log
        wue = (t * 0.2, t, min(max(t * 3, 0.6), 4.5))
    if kini["kind"] == "it":
        it = kini["v"]
    else:
        it = kini["v"] / pue[1]
    lo, hi = kini.get("lo", it), kini.get("hi", it)
    beban = BEBAN[k["seg"]]
    it3 = (lo * beban[0], it * beban[1], hi * beban[2])
    gwh = [x * p * 8.76 for x, p in zip(it3, pue)]
    air = [x * 8.76e6 * w / 1000 for x, w in zip(it3, wue)]  # m3
    j = {"gwh": [rapi(x) for x in gwh], "m3": [rapi(x) for x in air], "pue": [b(x, 2) for x in pue], "wue": [b(x, 2) for x in wue],
         "pueBasis": "reported" if pue_l else "model", "wueBasis": "reported" if wue_l else "model"}
    if ci:
        j["kt"] = [rapi(x * ci / 1000) for x in gwh]  # ribu ton CO2e
    # Kampus AI tumbuh begitu cepat sehingga laporan tahun lalu tidak lagi menggambarkan ukurannya sekarang.
    nyata = [r for r in lap if r["cakupan"] == "site"] if kini["basis"] != "analyst" else []
    if nyata and nyata[-1]["listrik_mwh"]:
        r = nyata[-1]
        g = r["listrik_mwh"] / 1000
        j.update({"gwh": [b(g, 0)] * 3, "gwhBasis": "reported", "gwhYear": r["tahun"]})
        if ci:
            j["kt"] = [b(g * ci / 1000, 1)] * 3
    if nyata and nyata[-1]["air_ambil_m3"] is not None:
        r = nyata[-1]
        j.update({"m3": [r["air_ambil_m3"]] * 3, "m3Basis": "reported", "m3Year": r["tahun"], "m3Used": r["air_konsumsi_m3"]})
    return j


def bukti(k: dict, kini: dict | None) -> str:
    """Seberapa kuat catatannya: A dokumen dan angka resmi, B dokumen resmi, C terpetakan, D perkiraan lokasi."""
    resmi = bool(k["bukti"]) or "epoch" in k["sumber"]
    if resmi and kini and kini["basis"] in ("reported", "analyst"):
        return "A"
    if k["kasar"] and not resmi:
        return "D"
    if resmi or len(set(k["sumber"])) > 1:
        return "B"
    if k["op"] and k["gedung"]:
        return "C"
    return "D"


def main() -> None:
    mentah = Path(sys.argv[1])
    NAMA_NEGARA = {"United States of America": "United States", "Czechia": "Czech Republic", "Dem. Rep. Congo": "DR Congo", "Dominican Rep.": "Dominican Republic", "Bosnia and Herz.": "Bosnia and Herzegovina"}
    kampus = json.loads((CACHE / "gabungan.json").read_text(encoding="utf-8"))
    per, kampus = kampus["osm_per"], kampus["kampus"]
    negara_l, negbag_l = listrik(mentah)
    ling = json.loads((KURASI / "lingkungan.json").read_text(encoding="utf-8"))
    kisi = Kisi()
    laporan = []
    for r in csv.DictReader(open(KURASI / "laporan_operator.csv", encoding="utf-8")):
        for x in ("lat", "lon", "radius_km", "pue", "wue", "air_ambil_m3", "air_konsumsi_m3", "listrik_mwh"):
            r[x] = float(r[x]) if r[x] else None
        r["tahun"] = int(r["tahun"])
        laporan.append(r)

    titik = gpd.GeoDataFrame(geometry=gpd.points_from_xy([k["lon"] for k in kampus], [k["lat"] for k in kampus]), crs=4326)
    a0 = gpd.read_file(mentah / "adm0.zip")[["ADM0_A3", "ISO_A2_EH", "ISO_A3_EH", "NAME", "CONTINENT", "SUBREGION", "POP_EST", "geometry"]]
    a1 = gpd.read_file(mentah / "adm1.zip")[["name", "name_en", "postal", "adm0_a3", "geometry"]]
    n0 = gpd.sjoin_nearest(titik, a0, how="left", max_distance=1.0)
    n0 = n0[~n0.index.duplicated()]
    n1 = gpd.sjoin_nearest(titik, a1, how="left", max_distance=1.0)
    n1 = n1[~n1.index.duplicated()]

    pl = pd.read_csv(mentah / "gppd.csv", low_memory=False, usecols=["name", "capacity_mw", "latitude", "longitude", "primary_fuel"])
    pl = pl[pl["capacity_mw"] >= 50].reset_index(drop=True)
    darat = json.loads((mentah / "landings.json").read_text(encoding="utf-8"))["features"]
    dl = np.array([f["geometry"]["coordinates"][::-1] for f in darat])
    kota = [r for r in csv.reader(open(CACHE / "cities5000.txt", encoding="utf-8"), delimiter="\t", quoting=3) if int(r[14] or 0) >= 500000]
    kt = np.array([[float(r[4]), float(r[5])] for r in kota])

    def terdekat(arr: np.ndarray, lat: float, lon: float) -> np.ndarray:
        dlat = np.radians(arr[:, 0] - lat)
        dlon = np.radians(arr[:, 1] - lon)
        h = np.sin(dlat / 2) ** 2 + np.cos(np.radians(lat)) * np.cos(np.radians(arr[:, 0])) * np.sin(dlon / 2) ** 2
        return 2 * 6371 * np.arcsin(np.sqrt(h))

    for p in (PUBLIK, SERVER / "detail"):
        p.mkdir(parents=True, exist_ok=True)
    rinci: dict[int, dict] = collections.defaultdict(dict)
    ringkas, jejak_gedung = [], []
    pl_arr = pl[["latitude", "longitude"]].to_numpy()
    for i, k in enumerate(kampus):
        c = n0.loc[i]
        iso2, iso3 = str(c["ISO_A2_EH"]), str(c["ISO_A3_EH"])
        prov = n1.loc[i]
        prov_n = prov["name_en"] if isinstance(prov["name_en"], str) else prov["name"] if isinstance(prov["name"], str) else ""
        e = ling.get(kunci(k["lat"], k["lon"]))
        if e is None:
            e = kisi.ambil(k["lat"], k["lon"])
        else:
            if e["wb"][0] is not None:
                e["wba"], e["wbx"], e["tba"] = np.mean(e["wb"]), max(e["wb"]), np.mean(e["tb"])
        g = negara_l.get(iso3)
        kode = str(prov["postal"])
        g_lokal = negbag_l.get(kode) if iso3 == "USA" else None
        if iso3 == "USA" and kode == "DC":  # hampir semua listriknya dikirim dari negara bagian sekitarnya
            prov_n, g_lokal = "Washington, D.C.", None
        ci = (g_lokal or g or {}).get("ci")
        kini, rencana = kapasitas(k)
        lap = cari_laporan(k, laporan)
        jj = jejak(k, kini, e, lap, ci)
        r = risiko(e)
        luas = sum(x["luas"] for x in k["gedung"])
        nilai = bukti(k, kini)
        d = terdekat(pl_arr, k["lat"], k["lon"])
        dekat_pl = sorted((j for j in np.where(d < 60)[0]), key=lambda j: -pl["capacity_mw"][j] / (15 + d[j]))[:4]
        ddl = terdekat(dl, k["lat"], k["lon"])
        dkt = terdekat(kt, k["lat"], k["lon"])
        jl, jk = int(ddl.argmin()), int(dkt.argmin())
        det = {
            "id": k["id"], "name": k["nama"], "op": k["op"], "seg": k["seg"], "status": k["status"], "lat": k["lat"], "lon": k["lon"],
            "approx": k["kasar"], "iso2": iso2, "iso3": iso3, "country": NAMA_NEGARA.get(c["NAME"], c["NAME"]), "admin": prov_n, "city": KOTA_BETUL.get(k["id"], k["kota"]), "street": k["jalan"],
            "year": k["tahun"], "site": k["situs"], "note": k.get("catatan"), "area": round(luas), "land": sum(x["luas"] for x in k["lahan"]) or None,
            "mw": kini, "plan": rencana, "foot": jj, "risk": r, "grade": nilai,
            "env": {x: (int(e[x]) if x in ("p10", "p25", "p50", "q5", "q7", "c0", "c1") else b(e.get(x)) if isinstance(e.get(x), (int, float)) else e.get(x)) for x in
                    ("ws", "wsc", "wd", "sv", "iav", "gt", "rf", "cf", "dr", "ws30", "ws50", "ws50o", "ws50p", "p10", "p25", "p50", "wb", "tb",
                     "q5", "q7", "qmax", "c0", "c1", "cmax", "wba", "wbx", "tba", "kisi") if e.get(x) is not None},
            "grid": {"scope": "state" if g_lokal else "country", "area": prov_n if g_lokal else NAMA_NEGARA.get(c["NAME"], c["NAME"]), **{x: (g_lokal or g)[x] for x in ("y", "ci", "mix", "hist")}, "person": (g or {}).get("person")} if (g_lokal or g) else None,
            "reports": [{"scope": x["cakupan"], "label": x["label"], "y": x["tahun"], "pue": x["pue"], "wue": x["wue"], "draw": x["air_ambil_m3"],
                         "used": x["air_konsumsi_m3"], "mwh": x["listrik_mwh"], "url": x["url"], "note": x["catatan"] or None} for x in lap],
            "plants": [{"name": pl["name"][j], "mw": b(float(pl["capacity_mw"][j]), 0), "fuel": pl["primary_fuel"][j], "km": round(float(d[j]))} for j in dekat_pl],
            "landing": {"name": darat[jl]["properties"]["name"], "km": round(float(ddl[jl])), "lat": b(dl[jl][0], 3), "lon": b(dl[jl][1], 3)},
            "metro": {"name": kota[jk][1], "km": round(float(dkt[jk])), "pop": int(kota[jk][14])},
            "buildings": [{"osm": x["osm"], "name": x["nama"], "m2": x["luas"], "h": x["tinggi"], "fl": x["lantai"], "st": x["status"], "mw": x["mw"], "r": x["cincin"]} for x in k["gedung"]],
            "lands": [x["cincin"] for x in k["lahan"]],
            "osm": k["osm"][:12], "sources": sorted(set(k["sumber"])),
            "evidence": [x for n, x in enumerate(k["bukti"]) if x["url"] and x["url"] not in [y["url"] for y in k["bukti"][:n]]][:6],
            "epoch": k.get("epoch"),
        }
        rinci[zlib.crc32(k["id"].encode()) % PECAHAN][k["id"]] = det
        ringkas.append(det)
        for x in k["gedung"]:
            if x["cincin"]:
                jejak_gedung.append([i, x["tinggi"] or (x["lantai"] or 0) * 5 or None, [[[round(a, 5), round(z, 5)] for a, z in q] for q in x["cincin"]]])

    ringkas_ke_web(ringkas, jejak_gedung, negara_l, a0, laporan, per, mentah)
    for n in range(PECAHAN):
        (SERVER / "detail" / f"{n:02d}.json").write_text(json.dumps(rinci.get(n, {}), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    kabel(mentah)


def ringkas_ke_web(s: list[dict], jg: list, negara_l: dict, a0, laporan: list[dict], per: str, mentah: Path) -> None:
    ops = [o for o, _ in collections.Counter(x["op"] or "" for x in s).most_common()]
    io = {o: i for i, o in enumerate(ops)}
    neg = sorted({(x["iso2"], x["iso3"], x["country"]) for x in s})
    ineg = {n[0]: i for i, n in enumerate(neg)}
    kode = {"seg": ["cloud", "ai", "colo", "telecom", "other"], "status": ["operating", "construction", "planned"], "basis": ["reported", "analyst", "mapped", "model"]}
    kolom = ["id", "name", "op", "seg", "status", "lat", "lon", "c", "admin", "city", "mw", "mwBasis", "plan", "water", "flood", "heat", "quake", "storm", "drought", "risk", "ci", "grade", "year", "area", "p25", "ws50", "gwh", "m3", "wbx", "approx"]

    def baris(x: dict) -> list:
        m, f, r, e = x["mw"], x["foot"], x["risk"], x["env"]
        return [x["id"], x["name"], io[x["op"] or ""], kode["seg"].index(x["seg"]), kode["status"].index(x["status"]), x["lat"], x["lon"], ineg[x["iso2"]],
                x["admin"], x["city"], m and m["v"], m and kode["basis"].index(m["basis"]), x["plan"] and x["plan"]["v"], r["water"], r["flood"], r["heat"],
                r["quake"], r["storm"], r["drought"], r["total"], x["grid"] and x["grid"]["ci"], x["grade"], x["year"], x["area"] or None,
                e.get("p25"), None if e.get("ws50") is None else round(e["ws50"] * 20), f and f["gwh"][1], f and f["m3"][1], b(e.get("wbx"), 1), 1 if x["approx"] else 0]

    tulis = lambda p, o: p.write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # noqa: E731
    tulis(PUBLIK / "sites.json", {"asOf": HARI, "osm": per, "columns": kolom, "ops": ops, "countries": [[a, c, n] for a, c, n in neg], **kode, "rows": [baris(x) for x in s]})
    tulis(PUBLIK / "footprints.json", jg)
    batas = lambda r: [b(r[0], 1), b(r[2], 1)] if r else [0, 0]  # noqa: E731
    tulis(SERVER / "ranges.json", {x["id"]: [b(x["mw"].get("lo", x["mw"]["v"]), 1), b(x["mw"].get("hi", x["mw"]["v"]), 1), *batas(x["foot"]["gwh"]), *batas(x["foot"].get("m3"))]
                                   for x in s if x["status"] == "operating" and x["mw"] and x["foot"]})

    # Satu kode negara bisa punya beberapa baris (pulau kecil, wilayah sengketa). Yang dipakai baris yang penduduknya terbanyak.
    benua: dict[str, tuple] = {}
    for _, r in a0.sort_values("POP_EST").iterrows():
        benua[r["ISO_A2_EH"]] = (int(r["POP_EST"]), r["CONTINENT"], r["SUBREGION"])
    warga = {r["country"]["id"]: int(r["value"]) for r in json.loads((mentah / "penduduk.json").read_text(encoding="utf-8"))[1] if r["value"]}
    acuan = {r["iso2"]: r for r in pd.read_csv(KURASI / "acuan_negara.csv", keep_default_na=False, dtype=str).to_dict("records")}
    cc = []
    for a, i3, n in neg:
        d = [x for x in s if x["iso2"] == a]
        op = [x for x in d if x["status"] == "operating"]
        g = negara_l.get(i3)
        mw = [x["mw"]["v"] for x in op if x["mw"]]
        cc.append({
            "iso2": a, "iso3": i3, "name": n, "continent": benua.get(a, (0, "", ""))[1], "sub": benua.get(a, (0, "", ""))[2], "pop": warga.get(a) or benua.get(a, (0,))[0] or None,
            "n": len(d), "operating": len(op), "construction": sum(x["status"] == "construction" for x in d), "planned": sum(x["status"] == "planned" for x in d),
            "mw": b(sum(mw), 0), "mwLo": b(sum(x["mw"].get("lo", x["mw"]["v"]) for x in op if x["mw"]), 0), "mwHi": b(sum(x["mw"].get("hi", x["mw"]["v"]) for x in op if x["mw"]), 0),
            "mwKnown": b(sum(x["mw"]["v"] for x in op if x["mw"] and x["mw"]["basis"] != "model"), 0), "sized": len(mw),
            "gwh": b(sum(x["foot"]["gwh"][1] for x in op if x["foot"]), 0), "gwhLo": b(sum(x["foot"]["gwh"][0] for x in op if x["foot"]), 0), "gwhHi": b(sum(x["foot"]["gwh"][2] for x in op if x["foot"]), 0),
            "plan": b(sum(x["plan"]["v"] for x in d if x["plan"]), 0), "ref": acuan_negara(acuan.get(a)),
            "risk": b(float(np.mean([x["risk"]["total"] for x in d])), 0), "stressed": sum((x["risk"]["water"] or 0) >= 60 for x in d),
            "ops": collections.Counter(x["op"] for x in d if x["op"]).most_common(8), "seg": [sum(x["seg"] == q for x in d) for q in kode["seg"]],
            "grid": g, "bbox": [min(x["lon"] for x in d), min(x["lat"] for x in d), max(x["lon"] for x in d), max(x["lat"] for x in d)],
        })
    tulis(SERVER / "countries.json", sorted(cc, key=lambda x: -x["n"]))
    tabel(s, cc)
    oo = []
    for o, n in collections.Counter(x["op"] for x in s if x["op"]).most_common():
        d = [x for x in s if x["op"] == o]
        if n < 2 and not any(x["mw"] and x["mw"]["basis"] in ("reported", "analyst") for x in d):
            continue
        lp = [r for r in laporan if r["operator"] == o]
        oo.append({
            "name": o, "slug": siput_op(o), "seg": collections.Counter(x["seg"] for x in d).most_common(1)[0][0], "n": n,
            "countries": collections.Counter(x["iso2"] for x in d).most_common(12), "nCountries": len({x["iso2"] for x in d}),
            "mw": b(sum(x["mw"]["v"] for x in d if x["mw"] and x["status"] == "operating"), 0),
            "mwKnown": b(sum(x["mw"]["v"] for x in d if x["mw"] and x["status"] == "operating" and x["mw"]["basis"] != "model"), 0),
            "plan": b(sum(x["plan"]["v"] for x in d if x["plan"]), 0),
            "construction": sum(x["status"] == "construction" for x in d), "planned": sum(x["status"] == "planned" for x in d),
            "risk": b(float(np.mean([x["risk"]["total"] for x in d])), 0), "stressed": sum((x["risk"]["water"] or 0) >= 60 for x in d),
            "reports": [{"scope": r["cakupan"], "label": r["label"], "y": r["tahun"], "pue": r["pue"], "wue": r["wue"], "draw": r["air_ambil_m3"], "mwh": r["listrik_mwh"], "url": r["url"]} for r in lp if r["tahun"] >= 2024],
        })
    tulis(SERVER / "operators.json", oo)
    tulis(PUBLIK / "frontier.json", [
        {"id": x["id"], "name": x["name"], "op": x["op"], "lat": x["lat"], "lon": x["lon"], "iso2": x["iso2"], "users": x["epoch"]["pemakai"],
         "line": [[t["t"], daya_ti(t), t["h100"], t["usd"]] for t in x["epoch"]["garis"] if t["mw"] is not None or t["it"] is not None]} for x in s if x["epoch"]])
    basis = collections.Counter(x["mw"]["basis"] for x in s if x["mw"])
    op = [x for x in s if x["status"] == "operating"]
    meta = {
        "asOf": HARI, "osm": per, "sites": len(s), "countries": len(neg), "operators": len(ops) - 1, "buildings": sum(len(x["buildings"]) for x in s),
        "floor": round(sum(x["area"] for x in s)), "status": dict(collections.Counter(x["status"] for x in s)), "basis": dict(basis), "grade": dict(collections.Counter(x["grade"] for x in s)),
        "mw": b(sum(x["mw"]["v"] for x in op if x["mw"]), 0), "mwKnown": b(sum(x["mw"]["v"] for x in op if x["mw"] and x["mw"]["basis"] != "model"), 0),
        "mwLo": b(sum(x["mw"].get("lo", x["mw"]["v"]) for x in op if x["mw"]), 0), "mwHi": b(sum(x["mw"].get("hi", x["mw"]["v"]) for x in op if x["mw"]), 0),
        "gwh": [b(sum(x["foot"]["gwh"][q] for x in op if x["foot"]), 0) for q in range(3)], "m3": [b(sum(x["foot"]["m3"][q] for x in op if x["foot"]), 0) for q in range(3)],
        "kt": [b(sum((x["foot"].get("kt") or [0, 0, 0])[q] for x in op if x["foot"]), 0) for q in range(3)],
        "stressed": sum((x["risk"]["water"] or 0) >= 60 for x in s), "stressed80": sum((x["risk"]["water"] or 0) >= 80 for x in s),
        "people25": int(sum(x["env"].get("p25") or 0 for x in s)), "world": negara_l.get("WLD", {}),
    }
    tulis(SERVER / "meta.json", meta)
    print(json.dumps({k: v for k, v in meta.items() if k != "world"}, indent=1))


def acuan_negara(r: dict | None) -> dict | None:
    """Angka listrik data center dari lembaga negara atau analis, dipajang di sebelah hitungan atlas."""
    if not r:
        return None
    angka = {k: float(r[a]) for k, a in (("twh", "twh"), ("lo", "bawah"), ("hi", "atas"), ("share", "persen")) if r[a]}
    j = {"y": int(r["tahun"]), **angka, "kind": r["jenis"], "fit": r["dipakai"] == "1", "by": r["sumber"], "url": r["url"]}
    return j | ({"note": {"en": r["catatan_en"], "id": r["catatan_id"]}} if r["catatan_en"] else {})


def tabel(s: list[dict], cc: list[dict]) -> None:
    """Dua tabel CSV siap pakai untuk dibuka di Excel, notebook, atau proyek lain."""
    jenis = {"cloud": "cloud", "ai": "AI", "colo": "kolokasi", "telecom": "telekomunikasi", "other": "perusahaan/publik"}
    status = {"operating": "beroperasi", "construction": "dibangun", "planned": "direncanakan"}
    dasar = {"reported": "dilaporkan", "analyst": "analis", "mapped": "peta", "model": "perkiraan"}
    f = lambda x, k: x["foot"] and x["foot"][k][1]  # noqa: E731
    situs = [{
        "nama": x["name"], "operator": x["op"], "jenis": jenis[x["seg"]], "status": status[x["status"]], "negara": x["country"], "wilayah": x["admin"], "kota": x["city"],
        "lat": x["lat"], "lon": x["lon"], "tahun": x["year"], "mw": x["mw"] and x["mw"]["v"], "dasar_mw": x["mw"] and dasar[x["mw"]["basis"]], "mw_rencana": x["plan"] and x["plan"]["v"],
        "listrik_gwh": f(x, "gwh"), "air_juta_liter": b(f(x, "m3") and f(x, "m3") / 1000, 1), "co2_g_kwh": x["grid"] and x["grid"]["ci"], "risiko": x["risk"]["total"], "risiko_air": x["risk"]["water"],
        "bukti": x["grade"], "alamat": f"https://aquarius.adammucoffa.com/site/{x['id']}"} for x in sorted(s, key=lambda x: (-(x["mw"]["v"] if x["mw"] else 0), x["name"], x["id"]))]
    negara = [{
        "negara": c["name"], "benua": c["continent"], "penduduk": c["pop"], "jumlah": c["n"], "beroperasi": c["operating"], "dibangun": c["construction"], "direncanakan": c["planned"],
        "mw": c["mw"], "mw_rencana": c["plan"], "listrik_gwh": c["gwh"], "persen_listrik_negara": b(c["gwh"] / c["grid"]["twh"] / 10, 2) if c["grid"] and c["grid"].get("twh") else None,
        "listrik_resmi_gwh": c["ref"] and round(c["ref"]["twh"] * 1000), "tahun_resmi": c["ref"] and c["ref"]["y"],
        "co2_g_kwh": c["grid"] and c["grid"]["ci"], "risiko": c["risk"], "rawan_air": c["stressed"]} for c in sorted(cc, key=lambda x: -x["n"])]
    (PUBLIK / "tabel").mkdir(exist_ok=True)
    for nama, baris in (("data_center_dunia.csv", situs), ("data_center_negara.csv", negara)):
        with open(PUBLIK / "tabel" / nama, "w", encoding="utf-8", newline="") as w:
            t = csv.DictWriter(w, list(baris[0]), lineterminator="\n")
            t.writeheader()
            t.writerows(baris)


def siput_op(o: str) -> str:
    from geo import siput
    return siput(o) or "operator"


def kabel(mentah: Path) -> None:
    k = json.loads((mentah / "cables.json").read_text(encoding="utf-8"))["features"]
    d = json.loads((mentah / "landings.json").read_text(encoding="utf-8"))["features"]

    def halus(ls):  # satu titik per 0,3 derajat sudah cukup untuk skala dunia
        h = [ls[0]]
        for p in ls[1:-1]:
            if math.hypot(p[0] - h[-1][0], p[1] - h[-1][1]) > 0.3:
                h.append(p)
        return [[round(x, 2), round(y, 2)] for x, y in [*h, ls[-1]]]

    f = [{"id": x["properties"]["id"], "name": x["properties"]["name"], "l": [halus(ls) for ls in (x["geometry"]["coordinates"] if x["geometry"]["type"] == "MultiLineString" else [x["geometry"]["coordinates"]])]} for x in k]
    (PUBLIK / "cables.json").write_text(json.dumps({"cables": f, "landings": [[x["properties"]["name"], *[round(q, 3) for q in x["geometry"]["coordinates"]]] for x in d]}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


HARI = dt.date.today().isoformat()

if __name__ == "__main__":
    main()
