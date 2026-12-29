import type { Lang, Text } from "./i18n";
import type { Basis, Grade, RiskKey, Segment, Status } from "./types";

export const SEG: Record<Segment, Text> = {
  cloud: { en: "Cloud", id: "Cloud" },
  ai: { en: "AI compute", id: "Komputasi AI" },
  colo: { en: "Colocation", id: "Kolokasi" },
  telecom: { en: "Telecom", id: "Telekomunikasi" },
  other: { en: "Enterprise and public", id: "Perusahaan dan publik" },
};

export const STATUS: Record<Status, Text> = {
  operating: { en: "Operating", id: "Beroperasi" },
  construction: { en: "Under construction", id: "Sedang dibangun" },
  planned: { en: "Planned", id: "Direncanakan" },
};

export const BASIS: Record<Basis, { name: Text; note: Text; kind: "reported" | "estimated" }> = {
  reported: { name: { en: "Reported", id: "Dilaporkan" }, note: { en: "Published by the operator, a regulator or the trade press.", id: "Diumumkan operator, regulator, atau media industri." }, kind: "reported" },
  analyst: { name: { en: "Analyst estimate", id: "Estimasi analis" }, note: { en: "Epoch AI, from satellite images, permits and filings.", id: "Epoch AI, dari citra satelit, izin, dan dokumen resmi." }, kind: "estimated" },
  mapped: { name: { en: "Mapped", id: "Terpetakan" }, note: { en: "Tagged on OpenStreetMap by local mappers.", id: "Ditandai di OpenStreetMap oleh pemeta setempat." }, kind: "reported" },
  model: { name: { en: "Modeled", id: "Hasil model" }, note: { en: "Our own estimate from building size and segment, calibrated on 138 campuses with known capacity.", id: "Perkiraan dari luas bangunan dan jenisnya, dikalibrasi pada 138 kampus yang kapasitasnya diketahui." }, kind: "estimated" },
};

export const GRADE: Record<Grade, { name: Text; note: Text }> = {
  A: { name: { en: "Documented", id: "Terdokumentasi" }, note: { en: "Official documents and a published capacity.", id: "Ada dokumen resmi dan kapasitas yang diumumkan." } },
  B: { name: { en: "Confirmed", id: "Terkonfirmasi" }, note: { en: "Official documents or two independent sources.", id: "Ada dokumen resmi atau dua sumber yang berdiri sendiri." } },
  C: { name: { en: "Mapped", id: "Terpetakan" }, note: { en: "Outlined on the map with a named operator.", id: "Tergambar di peta dengan nama operatornya." } },
  D: { name: { en: "Tentative", id: "Sementara" }, note: { en: "A single source, or a location known only to the district.", id: "Hanya satu sumber, atau lokasinya baru diketahui sampai tingkat kawasan." } },
};

export const RISK: Record<RiskKey, { name: Text; note: Text }> = {
  water: { name: { en: "Water stress", id: "Tekanan air" }, note: { en: "Share of renewable water already withdrawn", id: "Bagian air terbarukan yang sudah diambil" } },
  flood: { name: { en: "Flood", id: "Banjir" }, note: { en: "People expected to be hit by river or coastal floods each year", id: "Warga yang diperkirakan kena banjir sungai atau rob tiap tahun" } },
  heat: { name: { en: "Heat", id: "Panas" }, note: { en: "Wet-bulb temperature of the hottest month", id: "Suhu bola basah pada bulan terpanas" } },
  quake: { name: { en: "Earthquake", id: "Gempa" }, note: { en: "Magnitude 5 and up within 100 km since 1976", id: "Magnitudo 5 ke atas dalam 100 km sejak 1976" } },
  storm: { name: { en: "Cyclone", id: "Siklon" }, note: { en: "Hurricane-strength storms within 100 km since 1980", id: "Badai sekuat topan dalam 100 km sejak 1980" } },
  drought: { name: { en: "Drought", id: "Kekeringan" }, note: { en: "How often and how hard the soil dries out", id: "Seberapa sering dan parah tanahnya mengering" } },
};

/** Lima kelompok sumber listrik, urutannya tetap di seluruh situs. */
export const FUELS: { id: string; name: Text; parts: number[] }[] = [
  { id: "coal", name: { en: "Coal and oil", id: "Batu bara dan minyak" }, parts: [0, 2] },
  { id: "gas", name: { en: "Gas", id: "Gas" }, parts: [1] },
  { id: "nuclear", name: { en: "Nuclear", id: "Nuklir" }, parts: [3] },
  { id: "hydro", name: { en: "Hydro", id: "Air" }, parts: [4] },
  { id: "renew", name: { en: "Wind, solar and other renewables", id: "Angin, surya, dan terbarukan lain" }, parts: [5, 6, 7, 8] },
];

export const foldMix = (mix: number[]) => FUELS.map((f) => Math.max(0, f.parts.reduce((a, i) => a + (mix[i] ?? 0), 0)));

const THE = new Set(["US", "GB", "NL", "PH", "AE", "CZ", "BS", "DO", "MV", "CD", "CF", "GM", "KM", "SC", "SB", "MH", "VI", "VG", "KY", "FO"]);
/** Nama negara di tengah kalimat Inggris: "in the United States". */
export const inText = (iso2: string, name: string) => (THE.has(iso2) ? `the ${name}` : name);

let idNames: Intl.DisplayNames | null = null;
/** Peta tekanan air menilai Singapura nol karena impor airnya tidak dihitung. Nilai itu tidak boleh dibaca sebagai "aman". */
export const WATER_BLIND: Record<string, { en: string; id: string }> = {
  SG: { en: "The water map rates Singapore as free of water stress, but it does not count that the country depends on imported, recycled and desalinated water. That score does not mean water is plentiful.", id: "Peta air menilai Singapura bebas tekanan air, padahal peta itu tidak menghitung ketergantungannya pada air impor, daur ulang, dan desalinasi. Nilai itu bukan berarti airnya melimpah." },
};

export function countryName(iso2: string, name: string, lang: Lang): string {
  if (lang !== "id") return name;
  try {
    idNames ??= new Intl.DisplayNames(["id"], { type: "region" });
    return idNames.of(iso2) ?? name;
  } catch {
    return name;
  }
}
