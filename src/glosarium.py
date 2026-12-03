"""Glosarium istilah data center, listrik, dan air.

APA: daftar istilah yang sering muncul di aplikasi beserta penjelasan singkatnya, plus pencarian yang
tidak peka huruf besar dan aksen. MENGAPA: banyak singkatan teknis di grafik dan tabel; pembaca baru
bisa langsung mencari artinya tanpa meninggalkan aplikasi.
"""
from __future__ import annotations

import unicodedata
from collections.abc import Mapping

GLOSARIUM: dict[str, str] = {
    'Data center': (
        'Gedung berisi server, jaringan, dan sistem pendingin yang menyala 24 jam.'
    ),
    'Kapasitas IT (MW)': (
        'Daya listrik maksimum yang bisa dipakai perangkat IT (server, storage, jaringan), belum termasuk pendingin.'
    ),
    'Utilisasi server': (
        'Seberapa penuh server dipakai rata-rata. Konsumsi listrik nyata = kapasitas IT x utilisasi.'
    ),
    'PUE': (
        'Power Usage Effectiveness: total listrik fasilitas dibagi listrik perangkat IT. 1,0 berarti sempurna; makin tinggi makin boros.'
    ),
    'WUE': (
        'Water Usage Effectiveness: liter air yang dipakai untuk setiap kWh listrik perangkat IT.'
    ),
    'kWh': (
        'Kilowatt-jam, satuan energi listrik yang tertera di tagihan PLN.'
    ),
    'MWh': (
        'Megawatt-jam, sama dengan 1.000 kWh.'
    ),
    'Faktor emisi': (
        'Kilogram CO2 yang dilepas untuk setiap kWh listrik dari jaringan; tergantung bauran pembangkit.'
    ),
    'Setara rumah tangga': (
        'Konsumsi data center dibagi rata-rata konsumsi listrik atau air satu rumah tangga, supaya angkanya mudah dibayangkan.'
    ),
    'Pendinginan evaporatif': (
        'Pendingin yang menguapkan air; hemat listrik tetapi boros air, sehingga WUE tinggi.'
    ),
    'Tingkat keyakinan': (
        'Seberapa pasti data sebuah fasilitas: dari pengumuman resmi sampai perkiraan.'
    ),
    'DuckDB': (
        'Basis data analitik dalam proses yang menjalankan kueri SQL langsung di aplikasi.'
    ),
}


def normalkan(teks: str) -> str:
    """Huruf kecil, tanpa aksen, spasi dirapikan: "  Café " -> "cafe"."""
    teks = unicodedata.normalize("NFKD", str(teks or ""))
    teks = "".join(c for c in teks if not unicodedata.combining(c))
    return " ".join(teks.casefold().split())


def cari_istilah(kueri: str, glosarium: Mapping[str, str] | None = None) -> list[tuple[str, str]]:
    """Istilah yang cocok dengan kueri, sebagai daftar (istilah, penjelasan).

    Cocok di nama istilah didahulukan, lalu cocok di penjelasan; masing-masing urut abjad.
    Kueri kosong mengembalikan seluruh glosarium dalam urutan abjad.
    """
    glosarium = GLOSARIUM if glosarium is None else glosarium
    urut = sorted(glosarium.items(), key=lambda kv: normalkan(kv[0]))
    k = normalkan(kueri)
    if not k:
        return urut
    di_nama = [kv for kv in urut if k in normalkan(kv[0])]
    di_arti = [kv for kv in urut if k not in normalkan(kv[0]) and k in normalkan(kv[1])]
    return di_nama + di_arti


def glosarium_markdown(glosarium: Mapping[str, str] | None = None, judul: str = "Glosarium istilah") -> str:
    """Seluruh glosarium sebagai Markdown (urut abjad), siap diunduh atau ditempel ke catatan."""
    baris = [f"# {judul}", ""]
    for istilah, arti in cari_istilah("", glosarium):
        baris.append(f"- **{istilah}**: {arti}")
    return "\n".join(baris) + "\n"
