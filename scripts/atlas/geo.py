"""geo.py - Fungsi geometri kecil yang dipakai bersama oleh skrip atlas."""

from __future__ import annotations

import math
import re
import unicodedata

R_BUMI = 6371.0088  # km


def jarak_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Jarak lingkaran besar (haversine)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 2 * R_BUMI * math.asin(min(1.0, math.sqrt(a)))


def kunci(lat: float, lon: float) -> str:
    """Kunci lingkungan.json: titik yang dibulatkan ke sekitar 100 meter."""
    return f"{lat:.3f},{lon:.3f}"


def luas_m2(cincin: list[tuple[float, float]]) -> float:
    """Luas poligon (lon, lat) dalam m2 memakai proyeksi lokal; cukup teliti untuk ukuran gedung."""
    if len(cincin) < 4:
        return 0.0
    lat0 = sum(p[1] for p in cincin) / len(cincin)
    kx, ky = 111320 * math.cos(math.radians(lat0)), 110574
    s = 0.0
    for (x1, y1), (x2, y2) in zip(cincin, cincin[1:]):
        s += (x1 * kx) * (y2 * ky) - (x2 * kx) * (y1 * ky)
    return abs(s) / 2


def pusat(cincin: list[tuple[float, float]]) -> tuple[float, float]:
    """Titik tengah (lon, lat) kotak pembatas poligon."""
    xs, ys = [p[0] for p in cincin], [p[1] for p in cincin]
    return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2


def siput(teks: str) -> str:
    """Ubah nama menjadi slug ASCII untuk URL."""
    t = unicodedata.normalize("NFKD", teks).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t[:70].strip("-")


def angka_mw(teks: str | None) -> float | None:
    """Baca nilai daya dari tag OSM ('96 MW', '9.6MW', '24000 kW') menjadi MW."""
    if not teks:
        return None
    m = re.search(r"([\d.,]+)\s*(gw|mw|kw|gva|mva|kva)?", teks.strip(), re.I)
    if not m:
        return None
    try:
        v = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    satuan = (m.group(2) or "mw").lower()
    v *= {"g": 1000, "m": 1, "k": 0.001}[satuan[0]]
    return v if 0.05 <= v <= 5000 else None


class Gabungan:
    """Union-find sederhana untuk mengelompokkan gedung menjadi kampus."""

    def __init__(self, n: int):
        self.induk = list(range(n))

    def cari(self, i: int) -> int:
        while self.induk[i] != i:
            self.induk[i] = self.induk[self.induk[i]]
            i = self.induk[i]
        return i

    def satukan(self, a: int, b: int) -> None:
        ra, rb = self.cari(a), self.cari(b)
        if ra != rb:
            self.induk[max(ra, rb)] = min(ra, rb)
