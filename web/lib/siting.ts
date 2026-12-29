import { km } from "./geo";
import type { Text } from "./i18n";

export type Key = "water" | "carbon" | "heat" | "hazard" | "cable" | "people";
export type Six = [number, number, number, number, number, number];
export type City = { name: string; iso2: string; admin: string; lat: number; lon: number; pop: number; bad: Six };
export type Spot = City & { fit: number };

/** Urutannya sama dengan bobot di pewarna peta (lib/globe/surface.ts). */
export const CRITERIA: { key: Key; name: Text; note: Text }[] = [
  { key: "water", name: { en: "Plenty of water", id: "Air berlimpah" }, note: { en: "Low water stress and few droughts", id: "Air belum diperebutkan dan jarang kekeringan" } },
  { key: "carbon", name: { en: "Clean grid", id: "Listrik bersih" }, note: { en: "Little CO₂ for every kilowatt hour", id: "Sedikit CO₂ untuk setiap kilowatt jam" } },
  { key: "heat", name: { en: "Cool climate", id: "Iklim sejuk" }, note: { en: "Low wet-bulb temperature in the hottest month", id: "Suhu bola basah rendah di bulan terpanas" } },
  { key: "hazard", name: { en: "Safe ground", id: "Tanah yang aman" }, note: { en: "Far from floods, earthquakes and cyclones", id: "Jauh dari banjir, gempa, dan siklon" } },
  { key: "cable", name: { en: "Near a cable landing", id: "Dekat kabel laut" }, note: { en: "Short distance to the internet's backbone", id: "Jarak pendek ke tulang punggung internet" } },
  { key: "people", name: { en: "Near many people", id: "Dekat banyak orang" }, note: { en: "People living within about 250 km", id: "Jumlah penduduk dalam radius sekitar 250 km" } },
];

export const PRESETS: { id: string; name: Text; w: Six }[] = [
  { id: "balanced", name: { en: "Balanced", id: "Seimbang" }, w: [70, 70, 45, 70, 35, 50] },
  { id: "water", name: { en: "Water first", id: "Utamakan air" }, w: [100, 30, 25, 35, 10, 30] },
  { id: "carbon", name: { en: "Lowest carbon", id: "Karbon terendah" }, w: [30, 100, 25, 35, 10, 30] },
  { id: "safe", name: { en: "Safest ground", id: "Paling aman" }, w: [30, 20, 25, 100, 10, 30] },
  { id: "close", name: { en: "Close to users", id: "Dekat pengguna" }, w: [25, 20, 10, 35, 50, 100] },
];

export const SUIT_RAMP = ["#10262b", "#174d53", "#23868a", "#58c9a8", "#e2ffd9"];

/** Kecocokan 0..100 menurut bobot pengguna. */
export function fitOf(bad: readonly number[], w: readonly number[]): number {
  let s = 0, k = 0;
  bad.forEach((b, i) => {
    s += b * w[i];
    k += w[i];
  });
  return k ? 100 - s / k : 0;
}

export type Cities = { list: City[]; /** Pemakaian listrik nasional, TWh setahun. */ twh: Record<string, number> };
let cities: Promise<Cities> | null = null;
type Row = [string, string, string, number, number, number, ...Six];
export const loadCities = () =>
  (cities ??= fetch("/data/cities.json")
    .then((r) => (r.ok ? (r.json() as Promise<{ twh: Record<string, number>; rows: Row[] }>) : Promise.reject(new Error(String(r.status)))))
    .then(({ twh, rows }) => ({ twh, list: rows.map(([name, iso2, admin, lat, lon, pop, ...bad]) => ({ name, iso2, admin, lat, lon, pop: pop * 1000, bad: bad as Six })) }))
    .catch((e) => {
      cities = null;
      throw e;
    }));

/** Negara yang jaringannya cukup besar: satu data center ini memakan paling banyak 1% listriknya. */
export const roomFor = (twh: Record<string, number>, mw: number) => (iso2: string) => mw * 0.75 * 1.25 * 0.00876 <= (twh[iso2] ?? 0) * 0.01;

/** Kota terbaik, berjauhan minimal sekian kilometer supaya tidak menumpuk di satu kawasan. */
export function best(all: City[], w: readonly number[], iso2: string[] | null, n = 8): Spot[] {
  const pool = (iso2 ? all.filter((c) => iso2.includes(c.iso2)) : all).map((c) => ({ ...c, fit: fitOf(c.bad, w) })).sort((a, b) => b.fit - a.fit || b.pop - a.pop);
  const gap = iso2 ? (iso2.length > 3 ? 180 : 60) : 320, out: Spot[] = [];
  for (const c of pool) {
    if (out.every((x) => km(x.lat, x.lon, c.lat, c.lon) > gap)) out.push(c);
    if (out.length === n) break;
  }
  return out;
}

type Pixels = { d: Uint8ClampedArray; w: number; h: number };
let maps: Promise<Pixels[]> | null = null;
const read = async (n: string): Promise<Pixels> => {
  const b = await createImageBitmap(await (await fetch(`/data/grid/siting-${n}.png`)).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas");
  c.width = b.width;
  c.height = b.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  return { d: g.getImageData(0, 0, b.width, b.height).data, w: b.width, h: b.height };
};

/** Enam nilai di satu titik, dari gambar yang juga mewarnai peta. */
export async function sample(lat: number, lon: number): Promise<Six> {
  maps ??= Promise.all(["a", "b", "c"].map(read)).catch((e) => {
    maps = null;
    throw e;
  });
  const m = await maps;
  const at = (p: Pixels, k: number) => p.d[(Math.min(p.h - 1, Math.floor(((90 - lat) / 180) * p.h)) * p.w + (Math.floor(((lon + 180) / 360) * p.w) % p.w)) * 4 + k] / 2.54;
  const [a, b, c] = m;
  return [at(a, 0), at(b, 2), at(b, 1), Math.max(at(a, 1), at(a, 2), at(b, 0)), at(c, 0), at(c, 1)];
}

/** Daya dalam langkah yang masuk akal, dari ruang server kampus sampai kampus AI terbesar. */
export const SIZES = [1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000];
