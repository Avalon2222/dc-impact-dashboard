import "server-only";
import { open, readFile } from "node:fs/promises";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { km } from "../geo";
import { fold } from "../interpret";
import { efficiency, footprint, riskOf, type Cooling, type Env } from "../model";
import type { Place, Score } from "../score";
import { atlasData, countriesData } from "./data";

type Index = { layers: string[]; step: number; tile: number; at: Record<string, [number, number]> };
const DIR = path.join(process.cwd(), "data");
let index: Promise<Index> | null = null;
const tiles = new Map<string, Promise<Uint8Array | null>>();

/** Baca satu petak 10 x 10 derajat dari ground.bin. Isinya semua lapisan, berurutan. */
function tile(ix: Index, row: number, col: number): Promise<Uint8Array | null> {
  const key = `${row}-${col}`;
  let job = tiles.get(key);
  if (!job) {
    job = (async () => {
      const at = ix.at[key];
      if (!at) return null;
      const f = await open(path.join(DIR, "ground.bin"));
      try {
        const b = Buffer.alloc(at[1]);
        await f.read(b, 0, at[1], at[0]);
        return new Uint8Array(inflateSync(b));
      } finally {
        await f.close();
      }
    })();
    if (tiles.size > 60) tiles.delete(tiles.keys().next().value!);
    tiles.set(key, job);
    job.catch(() => tiles.delete(key));
  }
  return job;
}

async function cell(lat: number, lon: number): Promise<Record<string, number | null> | null> {
  index ??= readFile(path.join(DIR, "ground.json"), "utf8").then((t) => JSON.parse(t) as Index);
  const ix = await index;
  const r = Math.min(1799, Math.max(0, Math.floor((90 - lat) / ix.step))), c = ((Math.floor((lon + 180) / ix.step) % 3600) + 3600) % 3600;
  const t = await tile(ix, Math.floor(r / ix.tile), Math.floor(c / ix.tile));
  if (!t) return null;
  const at = (r % ix.tile) * ix.tile + (c % ix.tile), n = ix.tile * ix.tile;
  return Object.fromEntries(ix.layers.map((l, i) => [l, t[i * n + at] === 255 ? null : t[i * n + at]]));
}

/** Kondisi alam di satu titik. Titik di tepi pantai memakai daratan terdekat dalam 20 km. Kosong berarti laut. */
export async function envAt(lat: number, lon: number): Promise<(Env & { ci: number | null; cable: number | null; density: number }) | null> {
  let g = await cell(lat, lon);
  if (!g || g.carbon === null || g.stress === null) {
    search: for (const d of [0.1, 0.2])
      for (const [y, x] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const near = await cell(lat + y * d, lon + x * d);
        if (near && near.carbon !== null && near.stress !== null) {
          g = near;
          break search;
        }
      }
  }
  if (!g || g.carbon === null) return null;
  const five = (v: number | null) => (v === null ? null : v / 50), deg = (v: number | null) => (v === null ? null : v / 4 - 30);
  return {
    ws: five(g.stress), ws30: five(g.stress30), ws50: five(g.stress50), rf: five(g.riverine), cf: five(g.coastal), dr: five(g.drought),
    q5: g.quakes ?? 0, q7: g.quakes7 ?? 0, c1: g.cyclones ?? 0, wba: deg(g.wetbulb), wbx: deg(g.wetbulbmax),
    ci: g.carbon * 4, cable: g.cable === null ? null : g.cable * 10, density: 10 ** ((g.people ?? 0) / 50) - 1,
  };
}

type Row = [name: string, ascii: string, iso2: string, admin: string, lat: number, lon: number, pop: number];
let gaz: Promise<(Place & { keys: string[] })[]> | null = null;
const cities = () =>
  (gaz ??= Promise.all([readFile(path.join(DIR, "places.json"), "utf8"), countriesData(), atlasData()]).then(([t, cs, a]) => {
    const names = new Map([...a.countries.map((c) => [c.iso2, c.name] as const), ...cs.map((c) => [c.iso2, c.name] as const)]);
    return (JSON.parse(t) as Row[]).map(([name, ascii, iso2, admin, lat, lon, pop]) => ({ name, iso2, admin, country: names.get(iso2) ?? iso2, lat, lon, pop, keys: [fold(name), fold(ascii)].filter(Boolean) }));
  }));

/** Cari kota menurut awalan namanya, yang terbesar dulu. "Paris, US" menyempitkan ke negaranya. */
export async function findPlaces(q: string, limit = 6): Promise<Place[]> {
  const [head, ...tail] = fold(q).split(",").map((s) => s.trim());
  if (head.length < 2) return [];
  const all = await cities(), where = tail.join(" ").trim();
  const ok = (p: Place) => !where || fold(p.country).startsWith(where) || p.iso2.toLowerCase() === where || fold(p.admin).startsWith(where);
  const exact = all.filter((p) => p.keys.includes(head) && ok(p));
  const starts = all.filter((p) => !p.keys.includes(head) && p.keys.some((k) => k.startsWith(head)) && ok(p));
  return [...exact, ...starts].slice(0, limit).map(({ name, iso2, admin, country, lat, lon, pop }) => ({ name, iso2, admin, country, lat, lon, pop }));
}

export async function nearestPlace(lat: number, lon: number): Promise<(Place & { km: number }) | null> {
  let best: Place | null = null, d = Infinity;
  for (const p of await cities()) {
    if (Math.abs(p.lat - lat) > 6) continue;
    const x = km(lat, lon, p.lat, p.lon);
    if (x < d) [best, d] = [p, x];
  }
  return best && d < 700 ? { name: best.name, iso2: best.iso2, admin: best.admin, country: best.country, lat: best.lat, lon: best.lon, pop: best.pop, km: Math.round(d) } : null;
}

export type Ask = { lat: number; lon: number; mw: number; load: number; cooling: Cooling };

/** Nilai satu lokasi calon data center dengan rumus yang sama seperti lokasi yang sudah ada. */
export async function scoreAt({ lat, lon, mw, load, cooling }: Ask): Promise<Score | null> {
  const env = await envAt(lat, lon);
  if (!env) return null;
  const [place, atlas] = await Promise.all([nearestPlace(lat, lon), atlasData()]);
  const risk = riskOf(env);
  const { pue, wue } = efficiency(env.wba, cooling, "ai");
  const around = atlas.sites.map((s) => ({ s, d: km(lat, lon, s.lat, s.lon) })).filter((x) => x.d < 100);
  const rated = atlas.sites.filter((s) => s.risk !== null);
  const c01 = (v: number) => Math.max(0, Math.min(1, v));
  return {
    lat, lon, mw, load, cooling, place, risk,
    env: { ws: env.ws, ws30: env.ws30 ?? null, ws50: env.ws50 ?? null, rf: env.rf, cf: env.cf, dr: env.dr, q5: env.q5, q7: env.q7, c1: env.c1, wba: env.wba, wbx: env.wbx },
    ci: env.ci,
    cable: env.cable,
    foot: footprint(mw, load, pue, wue, env.ci),
    near: { n: around.length, mw: Math.round(around.reduce((a, x) => a + (x.s.mw ?? 0), 0)), ids: around.sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.s.id) },
    /** Bagian lokasi yang sudah ada dengan risiko lebih tinggi daripada titik ini. */
    saferThan: Math.round((rated.filter((s) => s.risk! > (risk.total ?? 0)).length / rated.length) * 100),
    parts: { water: (risk.water ?? 50) / 100, carbon: c01((env.ci ?? 400) / 800), heat: (risk.heat ?? 50) / 100, hazard: Math.max(risk.flood ?? 0, risk.quake ?? 0, risk.storm ?? 0) / 100, cable: env.cable === null ? 0.5 : c01(env.cable / 1500) ** 0.7 },
  };
}
