import { km } from "./geo";
import type { Grade, Segment, Site, Status } from "./types";

export type SortKey = "mw" | "plan" | "water" | "flood" | "heat" | "quake" | "storm" | "drought" | "risk" | "ci" | "gwh" | "m3" | "p25" | "ws50" | "wbx" | "area" | "name" | "country";

export type Filter = {
  text?: string;
  ops?: string[];
  iso2?: string[];
  admin?: string;
  city?: string;
  seg?: Segment[];
  status?: Status[];
  grade?: Grade[];
  min?: Partial<Record<SortKey, number>>;
  max?: Partial<Record<SortKey, number>>;
  near?: { lat: number; lon: number; km: number; label: string };
  ids?: string[];
  sort?: { key: SortKey; dir: "asc" | "desc" };
  limit?: number;
};

const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function matches(s: Site, f: Filter, words?: string[]): boolean {
  if (f.ids && !f.ids.includes(s.id)) return false;
  if (f.iso2?.length && !f.iso2.includes(s.iso2)) return false;
  if (f.ops?.length && !f.ops.includes(s.op)) return false;
  if (f.seg?.length && !f.seg.includes(s.seg)) return false;
  if (f.status?.length && !f.status.includes(s.status)) return false;
  if (f.grade?.length && !f.grade.includes(s.grade)) return false;
  if (f.admin && norm(s.admin) !== norm(f.admin)) return false;
  if (f.city && norm(s.city) !== norm(f.city)) return false;
  for (const [k, v] of Object.entries(f.min ?? {})) {
    const x = s[k as keyof Site];
    if (typeof x !== "number" || x < v!) return false;
  }
  for (const [k, v] of Object.entries(f.max ?? {})) {
    const x = s[k as keyof Site];
    if (typeof x !== "number" || x > v!) return false;
  }
  if (f.near && km(s.lat, s.lon, f.near.lat, f.near.lon) > f.near.km) return false;
  if (words?.length) {
    const hay = norm(`${s.name} ${s.op} ${s.city} ${s.admin} ${s.country}`);
    if (!words.every((w) => hay.includes(w))) return false;
  }
  return true;
}

export function runFilter(sites: Site[], f: Filter): Site[] {
  const words = f.text ? norm(f.text).split(/\s+/).filter(Boolean) : undefined;
  let out = sites.filter((s) => matches(s, f, words));
  if (f.sort) out = sortSites(out, f.sort.key, f.sort.dir);
  return f.limit ? out.slice(0, f.limit) : out;
}

export function sortSites(sites: Site[], key: SortKey, dir: "asc" | "desc"): Site[] {
  const k = dir === "asc" ? 1 : -1;
  // Indeks panas mentok di 100 untuk kota terpanas, jadi urutannya memakai suhu aslinya.
  if (key === "heat") key = "wbx";
  return [...sites].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    // Yang tidak punya nilai selalu di bawah, apa pun arah urutannya.
    if (x === null || x === undefined) return y === null || y === undefined ? 0 : 1;
    if (y === null || y === undefined) return -1;
    return typeof x === "string" ? k * x.localeCompare(y as string) : k * ((x as number) - (y as number));
  });
}

export function isEmpty(f: Filter): boolean {
  return Object.entries(f).every(([k, v]) => k === "sort" || k === "limit" || v === undefined || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && v !== null && !Object.keys(v).length) || v === "");
}

export type Totals = { n: number; mw: number; gwh: number; m3: number; risk: number | null; stressed: number };

export function totals(sites: Site[]): Totals {
  let mw = 0, gwh = 0, m3 = 0, risk = 0, nr = 0, stressed = 0;
  for (const s of sites) {
    mw += s.mw ?? 0;
    gwh += s.gwh ?? 0;
    m3 += s.m3 ?? 0;
    if (s.risk !== null) {
      risk += s.risk;
      nr++;
    }
    if ((s.water ?? 0) >= 60) stressed++;
  }
  return { n: sites.length, mw, gwh, m3, risk: nr ? risk / nr : null, stressed };
}
