"""
gabung.py - Menyatukan semua sumber menjadi satu daftar kampus data center.

Alur:
  1. OpenStreetMap  -> gedung dan lahan, disaring dari objek yang bukan data center
  2. Pengelompokan  -> gedung satu operator yang berdekatan menjadi satu kampus
  3. Atlas terbuka  -> status pembangunan dari dokumen resmi (CC BY 4.0)
  4. Epoch AI       -> kampus AI raksasa beserta garis waktu dayanya (CC BY 4.0)
  5. Kurasi         -> data center Indonesia yang ditelusuri satu per satu

Keluaran: .cache/atlas/gabungan.json (dibaca perkaya.py).

    python scripts/atlas/gabung.py
"""

from __future__ import annotations

import collections
import csv
import io
import json
import math
import re
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from geo import Gabungan, angka_mw, jarak_km, luas_m2, pusat, siput  # noqa: E402
from operator_dc import dari_nama, samakan  # noqa: E402

AKAR = Path(__file__).resolve().parents[2]
CACHE = AKAR / ".cache" / "atlas"
KURASI = Path(__file__).parent / "bahan"
csv.field_size_limit(10**9)

# Titik (node) tanpa gedung hanya dipakai kalau namanya jelas menyebut data center.
# Tanpa saringan ini warnet dan toko komputer yang salah tag ikut masuk.
JELAS_DC = re.compile(
    r"data ?-?cent(er|re)|datacent|data ?hall|rechenzentrum|centro de (datos|dados)|centre de donn|"
    r"データセンター|数据中心|データ ?センタ|데이터센터|дата.?центр|цод\b|colocation|\bcolo\b|\bIDC\b|serverfarm|\bDC ?\d",
    re.I,
)
BUKAN_DC = re.compile(
    r"akshaya|cyber ?caf|internet caf|warnet|foto ?copy|fotocopy|computer (centre|center|repair|shop|lab)|gis!|"
    r"tutorial|school|sekolah|mobile shop|repair|training|laborat[oó]rio|\blab \d",
    re.I,
)


def cincin_dari(e: dict) -> list[list[tuple[float, float]]]:
    """Ambil cincin luar (lon, lat) dari way atau relation."""
    if e["type"] == "way" and e.get("geometry"):
        r = [(p["lon"], p["lat"]) for p in e["geometry"] if p]
        return [r] if len(r) >= 4 and r[0] == r[-1] else []
    if e["type"] == "relation":
        potongan = [
            [(p["lon"], p["lat"]) for p in m["geometry"] if p]
            for m in e.get("members", [])
            if m.get("type") == "way" and m.get("role") in ("outer", "outline", "perimeter", "") and m.get("geometry")
        ]
        jadi: list[list[tuple[float, float]]] = []
        while potongan:  # sambung potongan garis menjadi cincin tertutup
            r = potongan.pop(0)
            maju = True
            while r[0] != r[-1] and maju:
                maju = False
                for i, p in enumerate(potongan):
                    if p[0] == r[-1]:
                        r = r + p[1:]
                    elif p[-1] == r[-1]:
                        r = r + p[::-1][1:]
                    elif p[-1] == r[0]:
                        r = p[:-1] + r
                    elif p[0] == r[0]:
                        r = p[::-1][:-1] + r
                    else:
                        continue
                    potongan.pop(i)
                    maju = True
                    break
            if len(r) >= 4 and r[0] == r[-1]:
                jadi.append(r)
        return jadi
    return []


def status_osm(t: dict) -> str:
    if any(k.startswith("proposed") for k in t):
        return "planned"
    if (
        "construction:telecom" in t
        or t.get("construction") == "data_center"
        or t.get("building") == "construction"
        or t.get("landuse") == "construction"
    ):
        return "construction"
    return "operating"


def tahun(teks: str | None) -> int | None:
    m = re.search(r"(19[89]\d|20[0-3]\d)", teks or "")
    return int(m.group(1)) if m else None


def tinggi_gedung(t: dict) -> tuple[float | None, float | None]:
    def angka(v):
        m = re.search(r"\d+(\.\d+)?", v or "")
        return float(m.group()) if m else None

    return angka(t.get("height")), angka(t.get("building:levels"))


def baca_osm() -> tuple[list[dict], str]:
    isi = json.loads((CACHE / "osm.json").read_text(encoding="utf-8"))
    fitur: list[dict] = []
    for e in isi["elements"]:
        t = e.get("tags", {})
        nama = t.get("name:en") or t.get("name") or ""
        mentah = t.get("operator") or t.get("owner") or t.get("brand") or ""
        op, segmen = samakan(mentah)
        if op is None:
            op, segmen = dari_nama(nama)
        if BUKAN_DC.search(nama) and segmen == "other":
            continue
        cincin = cincin_dari(e)
        if cincin:
            besar = max(cincin, key=luas_m2)
            lon, lat = pusat(besar)
            luas = sum(luas_m2(r) for r in cincin)
        elif e["type"] == "node":
            lon, lat, luas = e["lon"], e["lat"], 0.0
        elif "bounds" in e:
            b = e["bounds"]
            lon, lat, luas = (b["minlon"] + b["maxlon"]) / 2, (b["minlat"] + b["maxlat"]) / 2, 0.0
        else:
            continue
        daya = angka_mw(t.get("it_power"))
        listrik = angka_mw(t.get("input:electricity"))
        if e["type"] == "node" and not (segmen != "other" or daya or listrik or JELAS_DC.search(nama)):
            continue
        # Lahan (landuse / tanpa tag building) dibedakan dari gedung supaya luas lantainya tidak salah hitung.
        lahan = bool(cincin) and (
            "landuse" in t
            or t.get("type") == "site"
            or ("building" not in t and "construction:building" not in t and luas > 60000)
        )
        if cincin and not lahan and luas < 250 and segmen == "other":
            continue  # kabin dan gardu kecil
        tinggi, lantai = tinggi_gedung(t)
        fitur.append(
            {
                "osm": f"{e['type'][0]}{e['id']}",
                "nama": nama.strip(),
                "op": op,
                "seg": segmen,
                "lat": lat,
                "lon": lon,
                "luas": luas,
                "lahan": lahan,
                "cincin": [[(round(x, 6), round(y, 6)) for x, y in r] for r in cincin],
                "tinggi": tinggi,
                "lantai": lantai,
                "mw_it": daya,
                "mw_listrik": listrik,
                "status": status_osm(t),
                "tahun": tahun(t.get("start_date")),
                "kota": t.get("addr:city") or "",
                "jalan": " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x),
                "situs": t.get("website") or t.get("contact:website") or "",
                "ref": t.get("ref") or "",
                "wikidata": t.get("wikidata") or "",
            }
        )
    return fitur, isi["osm3s"]["timestamp_osm_base"]


def dalam(lon: float, lat: float, r: list[tuple[float, float]]) -> bool:
    ada = False
    j = len(r) - 1
    for i in range(len(r)):
        (xi, yi), (xj, yj) = r[i], r[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            ada = not ada
        j = i
    return ada


def petak(lat: float, lon: float, ukuran: float = 0.02) -> tuple[int, int]:
    return math.floor(lat / ukuran), math.floor(lon / ukuran)


def kelompokkan(fitur: list[dict]) -> list[list[dict]]:
    """Satukan gedung satu operator yang jaraknya dekat, dan gedung tanpa operator di dalam lahannya."""
    uf = Gabungan(len(fitur))
    kisi: dict[tuple[int, int], list[int]] = collections.defaultdict(list)
    for i, f in enumerate(fitur):
        kisi[petak(f["lat"], f["lon"])].append(i)

    def tetangga(i: int):
        a, b = petak(fitur[i]["lat"], fitur[i]["lon"])
        for da in (-1, 0, 1):
            for db in (-1, 0, 1):
                yield from (j for j in kisi.get((a + da, b + db), ()) if j != i)

    # 1. Lahan menyerap semua gedung di dalamnya, kecuali milik operator lain yang dikenal.
    for i, f in enumerate(fitur):
        if not f["lahan"]:
            continue
        for j in tetangga(i):
            g = fitur[j]
            if any(dalam(g["lon"], g["lat"], r) for r in f["cincin"]) and (
                f["op"] == g["op"] or f["op"] is None or g["op"] is None
            ):
                uf.satukan(i, j)
    # 2. Gedung satu operator yang berdekatan menjadi satu kampus.
    for i, f in enumerate(fitur):
        for j in tetangga(i):
            if j < i:
                continue
            g = fitur[j]
            d = jarak_km(f["lat"], f["lon"], g["lat"], g["lon"])
            batas = 0.65 + (math.sqrt(f["luas"]) + math.sqrt(g["luas"])) / 2000
            if f["op"] and f["op"] == g["op"] and d < batas:
                uf.satukan(i, j)
            elif f["op"] is None and g["op"] is None and d < 0.12:
                uf.satukan(i, j)
    # 3. Gedung tanpa operator yang menempel pada kampus dikenal ikut kampus itu.
    for i, f in enumerate(fitur):
        if f["op"] is not None or f["nama"]:
            continue
        dekat = [
            (jarak_km(f["lat"], f["lon"], fitur[j]["lat"], fitur[j]["lon"]), j) for j in tetangga(i) if fitur[j]["op"]
        ]
        if dekat and min(dekat)[0] < 0.2:
            uf.satukan(i, min(dekat)[1])
    grup: dict[int, list[dict]] = collections.defaultdict(list)
    for i, f in enumerate(fitur):
        grup[uf.cari(i)].append(f)
    return list(grup.values())


class Kota:
    """Kota terdekat dari GeoNames (CC BY 4.0), kota di atas 5.000 jiwa."""

    def __init__(self):
        z = zipfile.ZipFile(CACHE / "cities5000.zip")
        self.kisi = collections.defaultdict(list)
        for b in csv.reader(io.TextIOWrapper(z.open("cities5000.txt"), encoding="utf-8"), delimiter="\t", quoting=3):
            nama, lat, lon, kode, cc, jiwa = b[1], float(b[4]), float(b[5]), b[7], b[8], int(b[14] or 0)
            self.kisi[(math.floor(lat), math.floor(lon))].append((nama, lat, lon, cc, jiwa, kode))

    def terdekat(self, lat: float, lon: float) -> tuple[str, float, str] | None:
        hasil = None
        for da in (-1, 0, 1):
            for db in (-1, 0, 1):
                for nama, a, b, cc, jiwa, kode in self.kisi.get((math.floor(lat) + da, math.floor(lon) + db), ()):
                    d = jarak_km(lat, lon, a, b)
                    # Kota besar sedikit diutamakan supaya label tidak jatuh ke nama kelurahan.
                    skor = d - min(4.0, math.log10(max(jiwa, 1000)) - 3) * 1.1 + (1.5 if kode == "PPLX" else 0)
                    if hasil is None or skor < hasil[0]:
                        hasil = (skor, nama, d, cc)
        return hasil[1:] if hasil else None


def rapikan_nama(n: str) -> str:
    n = re.sub(r"\s*\((under construction|proposed|planned|approximate location)\)\s*", "", n, flags=re.I)
    return re.sub(r"\s+", " ", n).strip(" -,")


def jadi_kampus(grup: list[dict], kota: Kota) -> dict:
    ops = collections.Counter()
    for f in grup:
        if f["op"]:
            ops[(f["op"], f["seg"])] += 1 + f["luas"] / 20000
    op, seg = ops.most_common(1)[0][0] if ops else (None, "other")
    gedung = [f for f in grup if not f["lahan"] and f["luas"] > 0]
    lahan = [f for f in grup if f["lahan"]]
    bobot = gedung or [f for f in grup if f["luas"] > 0] or grup
    total = sum(max(f["luas"], 1) for f in bobot)
    lat = sum(f["lat"] * max(f["luas"], 1) for f in bobot) / total
    lon = sum(f["lon"] * max(f["luas"], 1) for f in bobot) / total
    dekat = kota.terdekat(lat, lon)
    kota_tag = collections.Counter(f["kota"] for f in grup if f["kota"] and f["kota"].isascii()).most_common(1)
    lokal = kota_tag[0][0] if kota_tag else (dekat[0] if dekat else "")
    nama_ada = [rapikan_nama(f["nama"]) for f in sorted(grup, key=lambda x: (-x["lahan"], -x["luas"])) if f["nama"]]
    if len(grup) == 1 and nama_ada:
        nama = nama_ada[0]
    elif lahan and lahan[0]["nama"]:
        nama = rapikan_nama(max(lahan, key=lambda x: x["luas"])["nama"])
    elif op and len(grup) > 1:
        nama = f"{op} {lokal}".strip()
    elif nama_ada:
        nama = nama_ada[0]
    elif op:
        nama = f"{op} {lokal}".strip()
    else:
        nama = f"Unnamed facility, {lokal}" if lokal else "Unnamed facility"
    st = collections.Counter(f["status"] for f in grup)
    status = "operating" if st["operating"] else "construction" if st["construction"] else "planned"
    return {
        "nama": nama,
        "op": op,
        "seg": seg,
        "lat": round(lat, 5),
        "lon": round(lon, 5),
        "kota": lokal,
        "status": status,
        "gedung": [
            {
                "osm": f["osm"],
                "nama": rapikan_nama(f["nama"]) or f["ref"],
                "luas": round(f["luas"]),
                "tinggi": f["tinggi"],
                "lantai": f["lantai"],
                "status": f["status"],
                "mw": f["mw_it"],
                "mw_listrik": f["mw_listrik"],
                "cincin": f["cincin"],
            }
            for f in sorted(gedung, key=lambda x: -x["luas"])
        ],
        "lahan": [{"osm": f["osm"], "luas": round(f["luas"]), "cincin": f["cincin"]} for f in lahan],
        "osm": sorted({f["osm"] for f in grup}),
        "tahun": min((f["tahun"] for f in grup if f["tahun"]), default=None),
        "jalan": next((f["jalan"] for f in grup if f["jalan"]), ""),
        "situs": next((f["situs"] for f in grup if f["situs"].startswith("http")), ""),
        "wikidata": next((f["wikidata"] for f in grup if f["wikidata"]), ""),
        "mw_tag": [],
        "bukti": [],
        "sumber": ["osm"],
        "kasar": False,
    }


STATUS_ATLAS = {
    "operational": "operating", "partially_operational": "operating", "completed": "operating",
    "commissioning": "construction", "under_construction": "construction", "shell": "construction",
    "mep_electrical": "construction", "foundations": "construction", "civil_works": "construction",
    "expansion": "construction", "site_preparation": "construction", "clearing": "construction",
    "permitted": "planned", "announced": "planned", "proposed": "planned", "cancelled": "cancelled",
}


def tambah_atlas(kampus: list[dict], kota: Kota) -> None:
    """Gabungkan atlas terbuka (kiankyars/datacenter-atlas, CC BY 4.0): status dan tautan dokumen resminya."""
    baris = list(csv.DictReader(open(CACHE / "terbuka" / "projects.csv", encoding="utf-8-sig")))
    situs: dict[str, list[dict]] = collections.defaultdict(list)
    for b in baris:
        situs[b["site_id"]].append(b)
    # Beberapa titik di atlas itu hanya sampai tingkat kota. Posisinya diganti dengan titik yang sudah dicek di citra satelit.
    titik = {b["nama"]: b for b in csv.DictReader(open(KURASI / "epoch_lokasi.csv", encoding="utf-8"))}
    koreksi = {b["site_id"]: titik[b["nama_epoch"]] for b in csv.DictReader(open(KURASI / "koreksi_titik.csv", encoding="utf-8"))}
    cocok = baru = 0
    for daftar in situs.values():
        b = daftar[0]
        status = [STATUS_ATLAS.get(x["last_observed_physical_status"], "planned") for x in daftar]
        if all(s == "cancelled" for s in status):
            continue
        lat, lon = float(b["latitude"]), float(b["longitude"])
        nama = re.split(r"\s+[—–]\s+", b["name"])[0]
        nama = re.sub(r"\s*\([^)]*(REM|OUT|FUL|permit)[^)]*\)", "", nama, flags=re.I)
        nama = re.sub(r"\s+(Current|Existing) .*$", "", nama).strip()
        op, seg = samakan(next((x[k] for x in daftar for k in ("operator", "owner") if x[k]), ""))
        if op is None or seg == "other":
            t_op, t_seg = dari_nama(nama)
            if t_op:
                op, seg = t_op, t_seg
        daya = [o for x in daftar for o in json.loads(x["power_observations_json"] or "[]")]
        bukti = {
            "url": b["status_source_url"],
            "tanggal": b["status_as_of"],
            "jenis": "atlas",
        }
        kasar = b["geometry_scope_class"] in ("locality", "admin2", "approximate_site")
        if b["site_id"] in koreksi:
            k = koreksi[b["site_id"]]
            lat, lon, kasar = float(k["lat"]), float(k["lon"]), k["teliti"] == "kasar"
        calon = []
        for k in kampus:
            if abs(k["lat"] - lat) > 0.03 or abs(k["lon"] - lon) > 0.05:
                continue
            d = jarak_km(k["lat"], k["lon"], lat, lon)
            if op and k["op"] == op and d < (3.0 if kasar else 1.3):
                calon.append((d, k))
            elif (op is None or k["op"] is None) and d < 0.25:
                calon.append((d + 0.5, k))
            elif d < 0.12 and k["seg"] == "other":
                calon.append((d + 0.6, k))
        if calon:
            k = min(calon, key=lambda x: x[0])[1]
            if k["op"] is None and op:
                k["op"], k["seg"] = op, seg
                if k["nama"].startswith("Unnamed facility"):
                    k["nama"] = nama
            cocok += 1
        else:
            dekat = kota.terdekat(lat, lon)
            k = {
                "nama": nama, "op": op, "seg": seg, "lat": round(lat, 5), "lon": round(lon, 5),
                "kota": dekat[0] if dekat else "", "status": "planned", "gedung": [], "lahan": [], "osm": [],
                "tahun": None, "jalan": "", "situs": "", "wikidata": "", "mw_tag": [], "bukti": [], "sumber": [],
                "kasar": kasar,
            }
            k["status"] = "operating" if "operating" in status else "construction" if "construction" in status else "planned"
            kampus.append(k)
            baru += 1
        if "atlas" not in k["sumber"]:
            k["sumber"].append("atlas")
        if b["status_source_url"]:
            k["bukti"].append(bukti)
        for o in daya:
            k["mw_tag"].append(
                {"mw": o["base"], "jenis": o["metric"], "tahap": o["stage"], "tanggal": o["as_of_date"], "sumber": "atlas"}
            )
    print(f"Atlas terbuka: {cocok} lokasi dicocokkan, {baru} lokasi baru")


def serap_sekitar(kampus: list[dict], k: dict, radius: float = 1.5) -> None:
    """Gedung data center tanpa nama dan tanpa operator di dalam kampus AI raksasa adalah bagian dari kampus itu."""
    for x in [x for x in kampus if x is not k and "epoch" not in x and not x["op"] and x["gedung"] and x["nama"].startswith("Unnamed")]:
        if abs(x["lat"] - k["lat"]) < 0.02 and jarak_km(x["lat"], x["lon"], k["lat"], k["lon"]) < radius:
            for kunci in ("gedung", "lahan", "osm", "bukti", "sumber", "mw_tag"):
                k[kunci] = [*k[kunci], *(y for y in x[kunci] if y not in k[kunci])]
            kampus.remove(x)


def tambah_epoch(kampus: list[dict], kota: Kota) -> None:
    """Epoch AI Frontier Data Centers (CC BY 4.0). Koordinat ada di bahan/epoch_lokasi.csv."""
    lokasi = {b["nama"]: b for b in csv.DictReader(open(KURASI / "epoch_lokasi.csv", encoding="utf-8"))}
    pusat_data = list(csv.DictReader(open(CACHE / "epoch" / "data_centers.csv", encoding="utf-8-sig")))
    garis = collections.defaultdict(list)
    for t in csv.DictReader(open(CACHE / "epoch" / "data_center_timelines.csv", encoding="utf-8-sig")):
        garis[t["Data center"]].append(t)

    def angka(v):
        try:
            return round(float(str(v).replace(",", "")), 3)
        except ValueError:
            return None

    hilang = []
    for d in pusat_data:
        nama = d["Name"].strip()
        lok = lokasi.get(nama)
        if not lok:
            hilang.append(nama)
            continue
        lat, lon = float(lok["lat"]), float(lok["lon"])
        pemilik = re.sub(r"\s*#\w+", "", d["Owner"]).strip()
        op, seg = samakan(lok.get("operator") or pemilik or nama)
        titik = [
            {
                "t": t["Date"],
                "mw": angka(t["Power (MW)"]),
                "it": angka(t["IT power (MW)"]),
                "h100": angka(t["H100 equivalents"]),
                "usd": angka(t["Total capital cost (2025 USD billions)"]),
                "air": angka(t["Water use (MGD)"]),
                "catatan": " ".join(t["Construction status"].split())[:420],
            }
            for t in sorted(garis[nama], key=lambda x: x["Date"])
        ]
        calon = [
            (jarak_km(k["lat"], k["lon"], lat, lon), i)
            for i, k in enumerate(kampus)
            if abs(k["lat"] - lat) < 0.04 and abs(k["lon"] - lon) < 0.06 and (k["op"] == op or k["op"] is None or k["seg"] == "other" or lok["teliti"] == "gedung" or jarak_km(k["lat"], k["lon"], lat, lon) < 0.05)
            and "epoch" not in k
        ]
        calon = [c for c in calon if c[0] < (0.45 if lok["teliti"] == "gedung" else 2.2)
                 or (c[0] < 2.2 and kampus[c[1]]["op"] == op)]
        if calon:
            k = kampus[min(calon)[1]]
        else:
            dekat = kota.terdekat(lat, lon)
            k = {
                "nama": nama, "op": op, "seg": seg, "lat": lat, "lon": lon, "kota": dekat[0] if dekat else "",
                "status": "planned", "gedung": [], "lahan": [], "osm": [], "tahun": None, "jalan": "", "situs": "",
                "wikidata": "", "mw_tag": [], "bukti": [], "sumber": [], "kasar": lok.get("teliti") == "kasar",
            }
            kampus.append(k)
        k["nama"], k["op"], k["seg"] = lok.get("tampil") or nama, op or k["op"], ("ai" if seg == "other" else seg)
        k["sumber"].append("epoch")
        k["epoch"] = {
            "mw_kini": angka(d["Current power (MW)"]),
            "h100": angka(d["Current H100 equivalents"]),
            "usd": angka(d["Current total capital cost (2025 USD billions)"]),
            "pemilik": pemilik,
            "pemakai": [re.sub(r"\s*#\w+", "", u).strip() for u in d["Users"].split(",") if u.strip()],
            "chip": d["Current chip types"],
            "garis": titik,
        }
        tautan = re.findall(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", d["Selected Sources"])
        k["epoch"]["tautan"] = [{"judul": a[:140], "url": u} for a, u in tautan[:6]]
        if (k["epoch"]["mw_kini"] or 0) > 0:
            k["status"] = "operating"
        else:
            k["status"] = "construction"
        k["kasar"] = lok["teliti"] == "kasar"
        if lok["teliti"] == "gedung":
            serap_sekitar(kampus, k)
    print(f"Epoch AI: {len(pusat_data) - len(hilang)} kampus, tanpa koordinat: {hilang}")


def tambah_kurasi(kampus: list[dict], kota: Kota) -> None:
    berkas = KURASI / "kurasi_indonesia.csv"
    if not berkas.exists():
        return
    n = 0
    for b in csv.DictReader(open(berkas, encoding="utf-8")):
        lat, lon = float(b["lat"]), float(b["lon"])
        op, seg = samakan(b["operator"])
        calon = [
            (jarak_km(k["lat"], k["lon"], lat, lon), i)
            for i, k in enumerate(kampus)
            if abs(k["lat"] - lat) < 0.05 and abs(k["lon"] - lon) < 0.05 and k["op"] == op
        ]
        batas = float(b.get("radius_km") or 1.5)
        calon = [c for c in calon if c[0] < batas]
        if calon:
            k = kampus[min(calon)[1]]
        else:
            k = {
                "nama": b["nama"], "op": op, "seg": seg, "lat": lat, "lon": lon, "kota": b["kota"], "status": b["status"],
                "gedung": [], "lahan": [], "osm": [], "tahun": None, "jalan": "", "situs": "", "wikidata": "",
                "mw_tag": [], "bukti": [], "sumber": [], "kasar": b.get("teliti") == "kasar",
            }
            kampus.append(k)
        k["nama"], k["kota"], k["status"] = b["nama"], b["kota"], b["status"]
        if b["tahun"]:
            k["tahun"] = int(b["tahun"])
        for kolom, tahap in (("mw", "operating"), ("mw_rencana", "full_build")):
            if b[kolom]:
                k["mw_tag"].append(
                    {"mw": float(b[kolom]), "jenis": "it", "tahap": tahap, "tanggal": b["tanggal"],
                     "sumber": "kurasi", "url": b["url"]}
                )
        if b["url"]:
            k["bukti"].append({"url": b["url"], "tanggal": b["tanggal"], "jenis": "kurasi"})
        if b.get("catatan"):
            k["catatan"] = b["catatan"]
        k["sumber"].append("kurasi")
        n += 1
    print(f"Kurasi Indonesia: {n} lokasi")


def alamat_lama() -> list[tuple[str, float, float]]:
    """Alamat halaman yang sudah pernah tayang, dari daftar kampus versi sebelumnya."""
    berkas = AKAR / "web" / "public" / "data" / "sites.json"
    if not berkas.exists():
        return []
    d = json.loads(berkas.read_text(encoding="utf-8"))
    i, la, lo = (d["columns"].index(k) for k in ("id", "lat", "lon"))
    return [(r[i], r[la], r[lo]) for r in d["rows"]]


UMUM = re.compile(r"(data ?cent(er|re)|dc|server room|(building|gedung) \w+)", re.I)


def nama_jelas(k: dict) -> str:
    """Nama seperti "2", "MT2", atau "Data Centre" tidak berarti apa-apa di luar gerbangnya, jadi diberi operator dan kota."""
    n = (k["nama"] or "").strip()
    op = k["op"] if k["op"] and len(k["op"]) <= 34 else ""
    if len(n) > 3 and not UMUM.fullmatch(n) or not n.isascii() and not op:
        return k["nama"]
    if not n.isascii():
        n = op
    elif op:
        n = n if n and op.lower().startswith(n.lower()) else f"{op} {n}".strip()
    elif not re.search(r"data ?cent(er|re)", n, re.I):
        n = f"Data center {n}".strip()
    return f"{n}, {k['kota']}" if k["kota"] and k["kota"].lower() not in n.lower() else n


def beri_slug(kampus: list[dict], lama: list[tuple[str, float, float]]) -> None:
    """Slug unik. Nama kembar dibedakan dengan kota, lalu nomor urut menurut luas.

    Kampus yang sudah punya alamat di versi sebelumnya memakai alamat itu lagi, supaya
    tautan yang sudah dibagikan tidak pindah ke gedung lain saat datanya disegarkan.
    """
    for k in kampus:
        k["nama"] = nama_jelas(k)
    hitung = collections.Counter(k["nama"].lower() for k in kampus)
    urut = sorted(kampus, key=lambda x: (-(x.get("epoch") is not None), -sum(g["luas"] for g in x["gedung"]), x["lat"]))
    dasar = []
    for k in urut:
        if hitung[k["nama"].lower()] > 1 and k["kota"] and k["kota"].lower() not in k["nama"].lower():
            k["nama"] = f"{k['nama']}, {k['kota']}"
        dasar.append(siput(k["nama"]) or siput(f"dc {k['kota']}") or "data-center")

    petak = collections.defaultdict(list)
    for slug, lat, lon in lama:
        petak[(math.floor(lat * 50), math.floor(lon * 50))].append((slug, lat, lon))
    pasangan = []
    for n, k in enumerate(urut):
        a, c = math.floor(k["lat"] * 50), math.floor(k["lon"] * 50)
        for slug, lat, lon in (x for da in (-1, 0, 1) for db in (-1, 0, 1) for x in petak.get((a + da, c + db), ())):
            d = jarak_km(k["lat"], k["lon"], lat, lon)
            if d < 0.4:
                pasangan.append((re.fullmatch(re.escape(dasar[n]) + r"(-\d+)?", slug) is None, d, n, slug))
    dapat: dict[int, str] = {}
    terpakai: set[str] = set()
    for _, _, n, slug in sorted(pasangan):
        if n not in dapat and slug not in terpakai:
            dapat[n] = slug
            terpakai.add(slug)

    terlarang = {slug for slug, _, _ in lama}
    for n, k in enumerate(urut):
        if n not in dapat:
            calon, ke = dasar[n], 1
            while calon in terpakai or calon in terlarang:
                ke += 1
                calon = f"{dasar[n]}-{ke}"
            dapat[n] = calon
            terpakai.add(calon)
        k["id"] = dapat[n]
        nomor = re.fullmatch(re.escape(dasar[n]) + r"-(\d+)", k["id"])
        if nomor:
            k["nama"] = f"{k['nama']} {nomor[1]}"


def main() -> None:
    kota = Kota()
    fitur, per = baca_osm()
    grup = kelompokkan(fitur)
    kampus = [jadi_kampus(g, kota) for g in grup]
    print(f"OSM: {len(fitur)} objek lolos saringan menjadi {len(kampus)} kampus (per {per})")
    tambah_atlas(kampus, kota)
    tambah_epoch(kampus, kota)
    tambah_kurasi(kampus, kota)
    beri_slug(kampus, alamat_lama())
    (CACHE / "gabungan.json").write_text(json.dumps({"osm_per": per, "kampus": kampus}, ensure_ascii=False), encoding="utf-8")
    print(f"Total: {len(kampus)} kampus, {sum(len(k['gedung']) for k in kampus)} gedung berjejak")


if __name__ == "__main__":
    main()
