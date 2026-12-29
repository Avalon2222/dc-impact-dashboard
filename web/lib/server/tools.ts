import "server-only";
import type { Card, Metric } from "../ask";
import { runFilter, totals, type Filter, type SortKey } from "../filter";
import { energy, int, join, power, water } from "../format";
import { km, slugify } from "../geo";
import { describe, fold, interpret } from "../interpret";
import { pick, type Lang, type Text } from "../text";
import { RISK, SEG, WATER_BLIND, countryName, inText } from "../labels";
import { RISK_KEYS, riskWord, type Cooling } from "../model";
import { officialLine, thin } from "../official";
import { reading, riskDetail } from "../reading";
import type { Atlas } from "../atlas";
import type { Country, RiskKey, Segment, Site, Status } from "../types";
import { atlasData, boundsData, countriesData, siteDetail, type Bounds } from "./data";
import { placeLines, siteLines } from "./dossier";
import { cloudNow } from "./cloud";
import { liveGrids } from "./grids";
import { findPlaces, scoreAt } from "./ground";
import { hazardsNow } from "./hazards";
import { pulseNow } from "./pulse";

export type Out = { facts: unknown; cards?: Card[] };
type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : undefined);
const n1 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);
const one = <T extends string>(v: unknown, list: readonly T[]) => list.find((x) => x === v);
const r0 = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.round(v));

/** Cari kampus dari id, tautan, atau nama yang ditulis orang. */
export function findSites(atlas: Atlas, q: string, limit = 5): Site[] {
  const exact = atlas.byId.get(q.replace(/^.*\/site\//, ""));
  if (exact) return [exact];
  const words = fold(q).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !["the", "data", "center", "centre", "campus", "in", "at", "of"].includes(w));
  if (!words.length) return [];
  const scored: [number, Site][] = [];
  for (const s of atlas.sites) {
    const name = fold(s.name), hay = ` ${name} ${fold(`${s.op} ${s.city} ${s.admin} ${s.country}`)} `;
    let score = 0, hits = 0;
    for (const w of words) {
      if (new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[^\p{L}\p{N}]/gu, "")}`, "u").test(name)) {
        score += 3;
        hits++;
      } else if (hay.includes(w)) {
        score += 1;
        hits++;
      }
    }
    if (hits < words.length) continue;
    scored.push([score + (name.startsWith(words[0]) ? 1 : 0) + Math.log10(1 + (s.mw ?? s.plan ?? 0)) * 0.3, s]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}

async function placeFilter(atlas: Atlas, place: string): Promise<{ filter: Filter; label: string } | null> {
  const u = interpret(place, atlas);
  if (u.filter.near || u.filter.admin || u.filter.iso2) return { filter: { near: u.filter.near, admin: u.filter.admin, iso2: u.filter.iso2 }, label: u.places.map((p) => p.label).join(", ") };
  const [p] = await findPlaces(place, 1);
  return p ? { filter: { near: { lat: p.lat, lon: p.lon, km: 60, label: p.name } }, label: `${p.name}, ${p.country}` } : null;
}

const SORTS = ["mw", "plan", "gwh", "m3", "ci", "risk", "water", "flood", "heat", "quake", "storm", "drought"] as const;

/** Angka sampai ke model sudah lengkap dengan satuannya, dalam bahasa jawabannya, supaya tidak ada yang salah baca juta jadi miliar. */
const say = (k: "mw" | "plan" | "gwh" | "m3", v: number, lang: Lang) => join(k === "gwh" ? energy(v, lang) : k === "m3" ? water(v, lang) : power(v, lang));
const between = (k: "mw" | "gwh" | "m3", [lo, hi]: [number, number], lang: Lang) => `${say(k, lo, lang)} ${lang === "id" ? "sampai" : "to"} ${say(k, hi, lang)}`;

const SPOT = { mw: 0, gwh: 2, m3: 4 } as const;
/** Batas bawah dan atas untuk sekelompok lokasi: jumlah batas tiap lokasinya, sama dengan cara menghitung total dunia. */
export function bounds(list: Site[], b: Bounds, k: keyof typeof SPOT): [number, number] {
  let lo = 0, hi = 0;
  for (const s of list) {
    const r = b[s.id];
    lo += r?.[SPOT[k]] ?? 0;
    hi += r?.[SPOT[k] + 1] ?? 0;
  }
  return [lo, hi];
}

/** Angka listrik nasional dari luar atlas. Kalau atlas jelas kurang lengkap di sana, itu ikut dikatakan. */
const published = (c: Country | undefined) => (c?.ref ? `${officialLine(c.ref, "en")}${thin(c) ? " Open maps miss many sites in this country, so the atlas total is far too low: lead with the published figure." : ""}` : undefined);
const names = (l: Country[], lang: Lang) => new Intl.ListFormat(lang === "id" ? "id" : "en", { type: "conjunction" }).format(l.map((c) => (lang === "id" ? countryName(c.iso2, c.name, lang) : c.name)));
const holes = (lands: Country[]) => lands.filter(thin).sort((x, y) => y.ref!.twh - x.ref!.twh);
const PUBLISHED_NOTE: Text = { en: "Published national figures where they exist, atlas estimates for the rest.", id: "Memakai angka nasional yang diumumkan kalau ada, sisanya perkiraan atlas." };
const holesNote = (lands: Country[]): Text => ({ en: `These are atlas totals. Open maps miss many sites in ${names(holes(lands), "en")}, so those are too low.`, id: `Ini total di atlas. Banyak lokasi di ${names(holes(lands), "id")} belum terpetakan, jadi totalnya terlalu rendah.` });

/** Seberapa kuat dasar angka totalnya, ditulis sebagai kalimat supaya model tidak menebak sendiri. */
function footing(list: Site[]): string {
  const run = list.filter((s) => s.status === "operating"), sized = run.filter((s) => s.mw), sum = (l: Site[]) => l.reduce((a, s) => a + (s.mw ?? 0), 0);
  if (!sized.length) return "No power figure is known for any of these sites, so there is no total.";
  const known = Math.round((sum(sized.filter((s) => s.mwBasis === "reported")) / sum(sized)) * 100), seen = Math.round((sum(sized.filter((s) => s.mwBasis === "analyst" || s.mwBasis === "mapped")) / sum(sized)) * 100);
  return `${known >= 60 ? "Fair" : known + seen >= 60 ? "Moderate" : "Low"}. Electricity and water totals are always estimates. Of the running MW, ${known}% was published by operators, ${seen}% comes from analysts or mappers and ${100 - known - seen}% is modeled from building size. ${run.length - sized.length} of ${run.length} running sites have no figure and are not in the totals.`;
}

/** Peringatan kalau pertanyaannya menyentuh negara yang nilai airnya tidak bisa dipakai apa adanya. */
const waterCaution = (iso: (string | undefined)[]) => { const k = iso.find((x) => x && WATER_BLIND[x]); return k ? { water_score_caution: `${WATER_BLIND[k].en} So the water risk there is unknown to this atlas: say exactly that, and never call it low, zero or safe.` } : {}; };

/** Nilai satu lokasi menurut urutan yang diminta, untuk kalimat pembuka jawaban tanpa AI. */
const worth = (x: Site, k: SortKey, lang: Lang): string | null => {
  if (k === "mw" || k === "plan" || k === "gwh" || k === "m3") return x[k] ? say(k, x[k]!, lang) : null;
  if (k === "ci") return x.ci === null ? null : `${int(x.ci, lang)} g CO₂/kWh`;
  if (k === "risk" || (RISK_KEYS as string[]).includes(k)) { const v = x[k as "risk"]; return v === null ? null : pick(riskWord(v), lang).toLowerCase(); }
  return null;
};

/** Rata-rata tiap ancaman untuk sekelompok lokasi. Hanya enam ini yang dinilai atlas. */
/** Negara yang nilai airnya menyesatkan: angkanya tidak diberikan ke model sama sekali. */
const blindOnly = (list: Site[]) => list.length > 0 && list.every((s) => WATER_BLIND[s.iso2]);
const hazards = (list: Site[], lang: Lang) =>
  RISK_KEYS.filter((k) => k !== "water" || !blindOnly(list)).map((k) => ({ k, v: list.flatMap((s) => (s[k] === null ? [] : [s[k]!])) }))
    .filter((x) => x.v.length)
    .map((x) => ({ k: x.k, m: x.v.reduce((a, b) => a + b, 0) / x.v.length }))
    .sort((a, b) => b.m - a.m)
    .map((x) => `${pick(RISK[x.k].name, lang)}: ${pick(riskWord(x.m), lang).toLowerCase()} (${r0(x.m)})`);

/** Ubah saringan jadi fakta ringkas dan satu kartu daftar. */
export function listing(atlas: Atlas, f: Filter, b: Bounds, lang: Lang): { all: Site[]; out: Out } {
  const { limit, ...rest } = f;
  const all = runFilter(atlas.sites, rest.sort ? rest : { ...rest, sort: { key: rest.status?.length && !rest.status.includes("operating") ? "plan" : "mw", dir: "desc" } });
  const s = totals(all), top = all.slice(0, Math.min(limit ?? 6, 10));
  const by = (k: Status) => all.filter((x) => x.status === k).length;
  return {
    all,
    out: {
      facts: {
        ...waterCaution([...(f.iso2 ?? []), ...(all.length <= 10 ? top.map((x) => x.iso2) : [])]),
        matching_sites: all.length, operating: by("operating"), under_construction: by("construction"), planned: by("planned"),
        average_risk_0_100: s.risk === null ? null : r0(s.risk), ...(blindOnly(all) ? {} : { sites_in_high_water_stress: `${s.stressed} of ${all.length}` }), hazards_strongest_first: hazards(all, lang),
        // Total semua lokasi dipisah dari angka tiap lokasi, supaya total negara tidak ditempelkan ke satu gedung.
        totals_of_all_matching_sites_together: {
          ...(s.mw ? { power_running_now: say("mw", s.mw, lang), power_range: between("mw", bounds(all, b, "mw"), lang) } : {}),
          ...(all.some((x) => x.plan) ? { power_planned: say("plan", all.reduce((a, x) => a + (x.plan ?? 0), 0), lang) } : {}),
          ...(s.gwh ? { electricity_used_a_year: say("gwh", s.gwh, lang), electricity_range: between("gwh", bounds(all, b, "gwh"), lang) } : {}),
          ...(s.m3 ? { water_used_a_year: say("m3", s.m3, lang), water_range: between("m3", bounds(all, b, "m3"), lang) } : {}),
          certainty_of_totals: footing(all),
        },
        sites_listed_by: `${rest.sort?.key ?? "size"}, ${rest.sort?.dir === "asc" ? "lowest" : "highest"} first`,
        sites: top.map((x) => ({
          id: x.id, name: x.name, operator: x.op || undefined, place: [x.city || x.admin, x.country].filter(Boolean).join(", "), status: x.status,
          power_running_now: x.mw ? say("mw", x.mw, lang) : "unknown", power_basis: x.mwBasis ?? undefined, power_planned: x.plan ? say("plan", x.plan, lang) : undefined,
          electricity_used_a_year: x.gwh ? say("gwh", x.gwh, lang) : "unknown", water_used_a_year: x.m3 ? say("m3", x.m3, lang) : "unknown", risk: x.risk, water_stress: WATER_BLIND[x.iso2] ? "unknown" : x.water,
          ...(rest.sort && ["ci", "flood", "heat", "quake", "storm", "drought"].includes(rest.sort.key) ? { [rest.sort.key]: x[rest.sort.key as "ci"] } : {}),
        })),
      },
      cards: all.length ? [all.length === 1 ? { kind: "site", id: all[0].id } : { kind: "sites", filter: f, n: all.length, ids: top.map((x) => x.id) }] : [],
    },
  };
}

const METRIC: Record<Metric, Text> = {
  n: { en: "Data centers", id: "Jumlah data center" }, mw: { en: "Running power", id: "Daya berjalan" }, plan: { en: "Planned power", id: "Daya yang direncanakan" }, gwh: { en: "Electricity a year", id: "Listrik setahun" },
  m3: { en: "Water a year", id: "Air setahun" }, stressed: { en: "Sites in high water stress", id: "Lokasi di daerah rawan air" }, risk: { en: "Average risk", id: "Risiko rata-rata" }, ci: { en: "Grid carbon, g per kWh", id: "Karbon jaringan, g per kWh" },
};

function measure(list: Site[], m: Metric): number {
  const add = (k: "mw" | "plan" | "gwh" | "m3") => list.reduce((a, s) => a + (s[k] ?? 0), 0);
  const mean = (k: "risk" | "ci") => {
    const v = list.flatMap((s) => (s[k] === null ? [] : [s[k]!]));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };
  return m === "n" ? list.length : m === "stressed" ? list.filter((s) => (s.water ?? 0) >= 60).length : m === "risk" || m === "ci" ? mean(m) : add(m);
}

export function rank(atlas: Atlas, by: "country" | "operator" | "type", metric: Metric, sites: Site[], b: Bounds, limit = 8, asc = false, lands: Country[] = [], lang: Lang = "en"): Out {
  const groups = new Map<string, Site[]>();
  for (const s of sites) {
    const k = by === "country" ? s.iso2 : by === "operator" ? s.op : s.seg;
    if (k) groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  // Listrik nasional memakai angka yang diumumkan kalau ada, karena peta di sebagian negara masih bolong.
  const land = (k: string, l: Site[]) => (by === "country" && metric === "gwh" ? lands.find((c) => c.iso2 === k && c.ref && c.n === l.length)?.ref : undefined);
  const rows = [...groups]
    .filter(([, l]) => (metric === "risk" || metric === "ci" ? l.length >= 3 : true))
    .map(([k, l]) => ({ k, n: l.length, coming: l.filter((s) => s.plan).length, v: (land(k, l)?.twh ?? 0) * 1000 || measure(l, metric), ref: land(k, l), span: metric === "mw" || metric === "gwh" || metric === "m3" ? bounds(l, b, metric) : undefined }))
    .sort((a, b) => (asc ? a.v - b.v : b.v - a.v))
    .slice(0, limit);
  const name = (k: string) => (by === "country" ? countryName(k, atlas.countries.find((c) => c.iso2 === k)?.name ?? k, lang) : by === "type" ? pick(SEG[k as Segment], lang) : k);
  const unit = metric === "mw" || metric === "plan" || metric === "gwh" || metric === "m3" ? metric : null;
  return {
    facts: {
      metric, by,
      what: { n: "number of sites", mw: "computing power running now", plan: "power planned or being built", gwh: "electricity used a year", m3: "water used a year", stressed: "sites where water stress is high", risk: "average risk, 0 to 100", ci: "grid carbon, gCO2 per kWh" }[metric],
      rows: rows.map((r) => ({ name: name(r.k), ...(by === "country" ? { link: `/country/${r.k.toLowerCase()}` } : by === "operator" ? { link: `/operator/${slugify(r.k)}` } : {}), value: unit ? say(unit, r.v, lang) : Math.round(r.v * 10) / 10, ...(r.ref ? { basis: `national figure published by ${r.ref.by} for ${r.ref.y}` } : r.span ? { basis: "atlas estimate", range: between(metric as "mw", r.span, lang) } : {}), ...(metric === "plan" ? { sites_planned_or_being_built: r.coming } : { sites_in_atlas: r.n }) })),
      ...(rows.some((r) => r.ref) ? { certainty: "Rows with a published national figure are not atlas estimates: name the source of the leading one. Only rows marked as atlas estimate are uncertain." } : metric === "mw" || metric === "gwh" || metric === "m3" ? { certainty_of_totals: footing(sites) } : {}),
      ...(by === "country" && (metric === "mw" || metric === "m3") && lands.length ? { gaps: pick(holesNote(lands), "en") } : {}),
    },
    cards: rows.length > 1 ? [{ kind: "rank", title: METRIC[metric], unit: metric, rows: rows.map((r) => ({ label: name(r.k), v: r.v, href: by === "country" ? `/country/${r.k.toLowerCase()}` : by === "operator" ? `/operator/${slugify(r.k)}` : undefined, sub: by === "country" ? r.k : undefined })), ...(by === "country" && ["mw", "gwh", "m3"].includes(metric) && sites.length > 2500 && lands.length ? { note: metric === "gwh" ? PUBLISHED_NOTE : holesNote(lands) } : {}) }] : [],
  };
}

export async function eventsNear() {
  const [{ events }, atlas] = await Promise.all([hazardsNow(), atlasData()]);
  const reach = { quake: 150, cyclone: 300, flood: 60, fire: 40, volcano: 80, drought: 0, storm: 200 };
  return events
    .map((e) => {
      const hit = reach[e.kind] ? atlas.sites.filter((s) => s.status === "operating" && Math.abs(s.lat - e.lat) < 4 && km(s.lat, s.lon, e.lat, e.lon) < reach[e.kind]) : [];
      return { id: e.id, kind: e.kind, title: e.title, level: e.level, time: e.time, url: e.url, lat: e.lat, lon: e.lon, within: reach[e.kind], sites: hit.length, mw: Math.round(hit.reduce((a, s) => a + (s.mw ?? 0), 0)) };
    })
    .sort((a, b) => b.level * 5 + b.sites - (a.level * 5 + a.sites));
}

const place = { type: "string", description: "Country, region, state, province or city" };
const type = { type: "string", enum: ["cloud", "ai", "colo", "telecom", "other"] };
const status = { type: "string", enum: ["operating", "construction", "planned"] };
const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []) => ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });

export const TOOLS = [
  fn("search_sites", "Find data centers and totals (count, MW, electricity, water, risk). Use for any question about a group of sites.", {
    place, operator: { type: "string" }, type, status, min_mw: { type: "number" }, high_risk: { type: "string", enum: ["water", "flood", "heat", "quake", "storm", "drought", "risk"], description: "Only sites scoring 60+ on this risk" },
    sort: { type: "string", enum: SORTS, description: "risk = overall risk, use it for riskiest or safest. mw power, plan planned power, gwh electricity, m3 water used, ci grid carbon. water, flood, heat, quake, storm, drought = one hazard only, when the question names it. Set it whenever the question asks for the most, least, biggest or riskiest" }, order: { type: "string", enum: ["desc", "asc"] }, limit: { type: "integer" },
  }),
  fn("get_site", "Everything known about one data center.", { name: { type: "string", description: "Site id or name, with city or operator if known" } }, ["name"]),
  fn("rank", "Rank countries, operators or types by a metric.", { by: { type: "string", enum: ["country", "operator", "type"] }, metric: { type: "string", enum: ["n", "mw", "plan", "gwh", "m3", "stressed", "risk", "ci"] }, place, type, order: { type: "string", enum: ["desc", "asc"] }, limit: { type: "integer" } }, ["by", "metric"]),
  fn("compare", "Compare 2 to 4 sites, or 2 to 4 places, on power, electricity, water, risk and carbon. Always use this for a comparison question, never rank.", { items: { type: "array", items: { type: "string" } } }, ["items"]),
  fn("score_location", "Score a place for building a new data center: risks, grid carbon, cooling water, cable distance.", { place, mw: { type: "number" }, cooling: { type: "string", enum: ["evaporative", "hybrid", "dry"] } }, ["place"]),
  fn("live", "What is happening right now.", { topic: { type: "string", enum: ["grids", "hazards", "cloud", "total_use"] } }, ["topic"]),
];

export async function runTool(name: string, a: Args, lang: Lang = "en"): Promise<Out> {
  const atlas = await atlasData();
  switch (name) {
    case "search_sites": {
      const f: Filter = {};
      const p = str(a.place), o = str(a.operator);
      if (p && !/^(world|global|worldwide|dunia|earth)$/i.test(p)) {
        const r = await placeFilter(atlas, p);
        if (!r) return { facts: { error: `Place not found: ${p}` } };
        Object.assign(f, Object.fromEntries(Object.entries(r.filter).filter(([, v]) => v)));
      }
      if (o) {
        const ops = interpret(o, atlas).ops;
        const near = ops.length ? ops : atlas.ops.filter((x) => x && fold(x).includes(fold(o))).slice(0, 3);
        if (near.length) f.ops = near;
        else f.text = o;
      }
      const seg = one(a.type, ["cloud", "ai", "colo", "telecom", "other"] as const), st = one(a.status, ["operating", "construction", "planned"] as const), risk = one(a.high_risk, [...RISK_KEYS, "risk"] as const);
      if (seg) f.seg = [seg];
      if (st) f.status = [st];
      const mw = n1(a.min_mw);
      if (mw) f.min = { mw };
      if (risk) f.min = { ...f.min, [risk]: risk === "risk" ? 50 : 60 };
      const sort = one(a.sort, SORTS) ?? risk;
      if (sort) f.sort = { key: sort as SortKey, dir: a.order === "asc" ? "asc" : "desc" };
      const lim = n1(a.limit);
      if (lim) f.limit = Math.max(1, Math.min(10, Math.round(lim)));
      // Menyaring dengan nilai air yang tidak berlaku di negara itu selalu berakhir nol lokasi, jadi saringannya dilepas.
      if (f.min?.water && f.iso2?.length && f.iso2.every((c) => WATER_BLIND[c])) delete f.min.water;
      const { out } = listing(atlas, f, await boundsData(), lang);
      const own = f.iso2?.length === 1 && !f.ops && !f.seg && !f.min && !f.text ? published((await countriesData()).find((c) => c.iso2 === f.iso2![0])) : undefined;
      return own ? { ...out, facts: { published_national_electricity: `${own} For any question about electricity in this country, give this figure and its source first, then the atlas estimate.`, ...(out.facts as object) } } : out;
    }
    case "get_site": {
      const [s, ...more] = findSites(atlas, str(a.name) ?? "");
      if (!s) return { facts: { error: "No site matches that name." } };
      const d = await siteDetail(s.id);
      return { facts: { id: d!.id, about: siteLines(d!, lang), other_matches: more.slice(0, 3).map((x) => ({ id: x.id, name: x.name })) }, cards: [{ kind: "site", id: s.id }] };
    }
    case "rank": {
      const p = str(a.place), r = p ? await placeFilter(atlas, p) : null;
      const seg = one(a.type, ["cloud", "ai", "colo", "telecom", "other"] as const);
      const sites = runFilter(atlas.sites, { ...(r?.filter ?? {}), ...(seg ? { seg: [seg] } : {}) });
      return rank(atlas, one(a.by, ["country", "operator", "type"] as const) ?? "country", one(a.metric, ["n", "mw", "plan", "gwh", "m3", "stressed", "risk", "ci"] as const) ?? "n", sites, await boundsData(), Math.max(2, Math.min(10, n1(a.limit) ?? 8)), a.order === "asc", await countriesData(), lang);
    }
    case "compare": {
      const items = (Array.isArray(a.items) ? a.items : []).map(str).filter((x): x is string => Boolean(x)).slice(0, 4);
      const areas = await Promise.all(items.map(async (i) => ({ i, u: interpret(i, atlas) })));
      if (areas.length > 1 && areas.every((x) => x.u.places.length === 1 && !x.u.rest.length)) return comparePlaces(atlas, await boundsData(), areas.map((x) => ({ label: x.u.places[0].label, filter: { near: x.u.filter.near, admin: x.u.filter.admin, iso2: x.u.filter.iso2 } })), await countriesData(), lang);
      const found = items.map((i) => findSites(atlas, i, 1)[0]).filter(Boolean);
      const ds = await Promise.all(found.map((s) => siteDetail(s.id)));
      return { facts: ds.map((d) => ({ id: d!.id, about: siteLines(d!, lang) })), cards: found.length > 1 ? [{ kind: "compare", ids: found.map((s) => s.id) }] : [] };
    }
    case "score_location": {
      const p = str(a.place) ?? "", u = interpret(p, atlas), [g] = await findPlaces(p, 1);
      const at = g ?? (u.filter.near ? { lat: u.filter.near.lat, lon: u.filter.near.lon } : null);
      if (!at) return { facts: { error: `Place not found: ${p}. Ask for a city.` } };
      const s = await scoreAt({ lat: at.lat, lon: at.lon, mw: Math.max(1, Math.min(5000, n1(a.mw) ?? 50)), load: 0.75, cooling: one(a.cooling, ["evaporative", "hybrid", "dry"] as const) ?? ("evaporative" as Cooling) });
      if (!s) return { facts: { error: "That point is at sea." } };
      const others = await Promise.all((["evaporative", "hybrid", "dry"] as Cooling[]).filter((c) => c !== s.cooling).map((c) => scoreAt({ lat: at.lat, lon: at.lon, mw: s.mw, load: s.load, cooling: c })));
      return { facts: { about: placeLines(s, s.mw, s.cooling, lang, others.filter((x) => x !== null)) }, cards: [{ kind: "score", score: s }] };
    }
    case "live": {
      if (a.topic === "grids") {
        const g = [...(await liveGrids()).grids].sort((x, y) => x.ci - y.ci);
        return { facts: g.map((x) => ({ grid: x.name, g_co2_per_kwh: x.ci, nuclear_percent: r0(x.mix[2]), hydro_wind_solar_percent: r0(x.mix[3] + x.mix[4]), fossil_percent: r0(x.mix[0] + x.mix[1]), at: x.at })), cards: [{ kind: "grids", rows: g.map((x) => ({ place: x.place, ci: x.ci, at: x.at, iso2: x.iso2 })) }] };
      }
      if (a.topic === "hazards") {
        const e = await eventsNear();
        return { facts: { active_events: e.length, most_relevant: e.slice(0, 6).map((x) => ({ title: x.title, kind: x.kind, level_1_3: x.level, data_centers_nearby: x.sites, within_km: x.within, power_nearby: say("mw", x.mw, lang) })) }, cards: e.length ? [{ kind: "events", rows: e.slice(0, 5) }] : [] };
      }
      if (a.topic === "cloud") return { facts: (await cloudNow()).providers.map((p) => ({ provider: p.name, state: p.state, incidents: p.incidents.slice(0, 3).map((i) => `${i.title} (${i.region})`) })) };
      const p = await pulseNow();
      return { facts: { at: p.at, sites_counted: p.sites, electricity: say("mw", p.mw, lang), water_litres_per_second: p.lps, co2_tonnes_per_hour: p.tph, share_of_power_on_live_grids_percent: p.liveShare } };
    }
  }
  return { facts: { error: "Unknown tool" } };
}

/** Nama tempat dalam bahasa jawabannya. Daerah dan kota tetap memakai nama aslinya. */
const local = (atlas: Atlas, label: string, lang: Lang) => { const c = atlas.countries.find((x) => x.name === label); return c ? countryName(c.iso2, c.name, lang) : label; };

function comparePlaces(atlas: Atlas, b: Bounds, places: { label: string; filter: Filter }[], lands: Country[], lang: Lang): Out {
  const rows = places.map((p) => ({ label: local(atlas, p.label, lang), sites: runFilter(atlas.sites, p.filter) }));
  const cautions = rows.flatMap((r) => Object.values(waterCaution([r.sites[0]?.iso2])));
  // Perbandingan "berapa kali lipat" dihitung di sini, karena model sering salah membagi.
  const times = (m: "mw" | "gwh" | "m3") => {
    const v = rows.map((r) => ({ label: r.label, v: measure(r.sites, m) })).sort((x, y) => y.v - x.v), top = v[0], low = v[v.length - 1];
    return low?.v ? `${top.label}: ${Math.round((top.v / low.v) * 10) / 10} x ${low.label}` : undefined;
  };
  return {
    facts: {
      ...(cautions.length ? { water_score_caution: cautions[0] } : {}),
      largest_against_smallest: { power: times("mw"), electricity: times("gwh"), water: times("m3") },
      places: rows.map((r) => ({
        place: r.label, sites: r.sites.length, power_running_now: say("mw", measure(r.sites, "mw"), lang), power_planned: say("plan", measure(r.sites, "plan"), lang),
        electricity_used_a_year: say("gwh", measure(r.sites, "gwh"), lang), electricity_range: between("gwh", bounds(r.sites, b, "gwh"), lang),
        water_used_a_year: say("m3", measure(r.sites, "m3"), lang), water_range: between("m3", bounds(r.sites, b, "m3"), lang),
        certainty_of_totals: footing(r.sites), published_national_electricity: published(lands.find((c) => c.name === r.label || countryName(c.iso2, c.name, "id") === r.label)),
        average_risk_0_100: r0(measure(r.sites, "risk")), hazards_strongest_first: hazards(r.sites, lang), grid_g_co2_per_kwh: r0(measure(r.sites, "ci")), ...(blindOnly(r.sites) ? { sites_in_high_water_stress: "unknown" } : { sites_in_high_water_stress: `${measure(r.sites, "stressed")} of ${r.sites.length}` }),
      })),
    },
    cards: (["mw", "m3", "risk", "ci"] as Metric[]).map((m) => ({ kind: "rank", title: METRIC[m], unit: m, rows: rows.map((r) => ({ label: r.label, v: measure(r.sites, m), sub: undefined })) })),
  };
}

const ASKED: [RiskKey, RegExp][] = [["water", /water|\bair\b/], ["flood", /flood|banjir|rob/], ["quake", /quake|gempa/], ["storm", /cyclone|hurricane|typhoon|storm|badai|siklon/], ["drought", /drought|kekeringan/], ["heat", /heat|\bhot\b|panas/]];

/** Jawaban yang disusun langsung dari data, dipakai ketika model bahasa tidak tersedia. */
export async function plain(q: string, lang: Lang, about?: string): Promise<{ text: string; cards: Card[]; sure: boolean }> {
  const atlas = await atlasData(), u = interpret(q, atlas), id = lang === "id", low = fold(q);
  const some = Object.keys(u.filter).length > 0;
  if (/\b(where|di ?mana|best place|tempat terbaik|lokasi terbaik)\b.*\b(build|bangun|put|taruh)\b/.test(low))
    return { sure: true, cards: [], text: id ? "Itu persis yang dikerjakan [studio lokasi](/siting): atur mana yang paling penting, lalu peta menunjukkan tempat yang paling cocok." : "That is exactly what the [siting studio](/siting) does: set what matters to you and the map shows where a new data center fits best." };
  if (/\b(right now|live|saat ini|sekarang|hari ini|today)\b/.test(low) && (u.risk || /threat|happening|event|kejadian|ancam|terjadi/.test(low)) && !u.places.length) {
    const r = await runTool("live", { topic: "hazards" }), c = r.cards?.[0];
    if (c?.kind === "events") {
      const hit = c.rows.filter((e) => e.sites > 0);
      return { sure: true, cards: [c], text: id ? (hit.length ? `Kejadian yang paling dekat dengan data center saat ini adalah ${hit[0].title}, dengan ${int(hit[0].sites, lang)} lokasi dalam ${hit[0].within} km.` : "Saat ini tidak ada kejadian besar yang berada dekat dengan data center yang beroperasi.") : hit.length ? `The event closest to working data centers right now is ${hit[0].title}, with ${int(hit[0].sites, lang)} sites inside ${hit[0].within} km.` : "No major event is close to a working data center right now." };
    }
  }
  if (u.compare && u.places.length > 1) {
    const r = comparePlaces(atlas, await boundsData(), u.places.slice(0, 4).map((p) => ({ label: p.label, filter: p.near ? { near: p.near } : { admin: p.admin, iso2: p.iso2 } })), await countriesData(), lang);
    return { sure: true, cards: r.cards ?? [], text: id ? `Ini perbandingan ${u.places.map((p) => local(atlas, p.label, lang)).join(" dan ")} menurut daya, air, risiko, dan karbon.` : `Here is how ${u.places.map((p) => p.label).join(" and ")} compare on power, water, risk and carbon.` };
  }
  const named = u.sure ? [] : findSites(atlas, q.replace(/^(what|tell me|show me|apa|ceritakan|jelaskan)\b.*?\b(about|is|tentang|itu)\b/i, "").replace(/[?.!]+$/, ""), 3);
  if (named.length) {
    const d = (await siteDetail(named[0].id))!;
    return { sure: true, cards: [{ kind: "site", id: d.id }], text: reading(d, lang).join(" ") };
  }
  if (about && !(some && u.sure)) {
    const d = await siteDetail(about);
    if (d) {
      const k = ASKED.find(([, x]) => x.test(low))?.[0], lines = reading(d, lang);
      return { sure: false, cards: [{ kind: "site", id: d.id }], text: k ? `${pick(RISK[k].name, lang)}: **${pick(riskWord(d.risk[k]), lang).toLowerCase()}**. ${riskDetail(k, d, lang)} ${lines[0]}` : lines.join(" ") };
    }
  }
  if (some) {
    const b = await boundsData(), f = u.filter, { all, out } = listing(atlas, f, b, lang), s = totals(all), name = describe({ ...f, sort: undefined }, lang, atlas).join(", ");
    const blind = f.min?.water ? f.iso2?.map((c) => WATER_BLIND[c]).find(Boolean) : undefined;
    if (!all.length) return { sure: u.sure, cards: [], text: `${id ? `Tidak ada data center yang cocok dengan ${name || "pencarian itu"}.` : `No data center matches ${name || "that search"}.`}${blind ? ` ${blind[lang]}` : ""}` };
    const parts = [id ? `Ada **${int(all.length, lang)}** data center yang cocok${name ? `: ${name}` : ""}.` : `**${int(all.length, lang)}** data centers match${name ? `: ${name}` : ""}.`];
    const lead = f.sort && all.length > 1 ? all.slice(0, 3).flatMap((x) => { const v = worth(x, f.sort!.key, lang); return v ? [`[${x.name}](/site/${x.id}) (${v})`] : []; }) : [];
    if (lead.length) parts.splice(0, 1, `${id ? (f.sort!.dir === "asc" ? "Yang terendah" : "Yang teratas") : f.sort!.dir === "asc" ? "Lowest first" : "Highest first"}: ${lead.join(", ")}.`, id ? `Itu dari **${int(all.length, lang)}** data center yang cocok${name ? `: ${name}` : ""}.` : `That is out of **${int(all.length, lang)}** matching data centers${name ? `: ${name}` : ""}.`);
    if (s.mw) parts.push(id ? `Yang beroperasi menjalankan sekitar ${join(power(s.mw, lang))}, dan dalam setahun memakai sekitar ${join(energy(s.gwh, lang))} listrik serta ${join(water(s.m3, lang))} air.` : `Those running today pull about ${join(power(s.mw, lang))}, and in a year they use around ${join(energy(s.gwh, lang))} of electricity and ${join(water(s.m3, lang))} of water.`);
    if (s.m3) {
      const [lo, hi] = bounds(all, b, "m3");
      parts.push(id ? `Listrik dan airnya perkiraan: untuk air, rentangnya ${join(water(lo, lang))} sampai ${join(water(hi, lang))}.` : `Both are estimates: for water the range runs from ${join(water(lo, lang))} to ${join(water(hi, lang))}.`);
    }
    const planned = all.reduce((a, x) => a + (x.status === "operating" ? 0 : (x.plan ?? 0)), 0);
    if (planned) parts.push(id ? `Masih ada ${join(power(planned, lang))} yang direncanakan atau sedang dibangun.` : `Another ${join(power(planned, lang))} is planned or being built.`);
    if (s.stressed && !f.min?.water) parts.push(id ? `${int(s.stressed, lang)} di antaranya berada di daerah dengan tekanan air tinggi.` : `${int(s.stressed, lang)} of them stand where water stress is high.`);
    return { sure: u.sure, cards: out.cards ?? [], text: parts.join(" ") };
  }
  return { sure: false, cards: [], text: id ? "Pertanyaan itu belum bisa dijawab dari data atlas. Coba tanya tentang satu tempat, satu operator, atau satu risiko, misalnya “data center di Indonesia dengan tekanan air tinggi”." : "The atlas has no data to answer that. Try asking about a place, an operator or a risk, for example “data centers in Indonesia with high water stress”." };
}

/** Tiga pertanyaan lanjutan yang pasti bisa dijawab. */
export function nextUp(q: string, cards: Card[], lang: Lang, atlas: Atlas, about?: string): string[] {
  const named = (n: string) => { const k = atlas.countries.find((x) => x.name === n); return k ? inText(k.iso2, n) : n; };
  const id = lang === "id", out: string[] = [], c: Card | undefined = cards[cards.length - 1] ?? (about ? { kind: "site", id: about } : undefined);
  if (c?.kind === "site") {
    const s = atlas.byId.get(c.id);
    if (s) {
      out.push(id ? `Seberapa berat pemakaian air ${s.name}?` : `How heavy is the water use of ${s.name}?`);
      if (s.op) out.push(id ? `Data center ${s.op} lain yang terbesar` : `Largest ${s.op} data centers`);
      out.push(id ? `Data center lain di ${countryName(s.iso2, s.country, lang)} dengan risiko tertinggi` : `Riskiest data centers in ${inText(s.iso2, s.country)}`);
    }
  } else if (c?.kind === "sites") {
    const w = c.filter.near?.label ?? c.filter.admin ?? (c.filter.iso2?.length === 1 ? countryName(c.filter.iso2[0], atlas.countries.find((x) => x.iso2 === c.filter.iso2![0])?.name ?? "", lang) : undefined);
    const o = c.filter.ops?.[0], at = w && !id ? named(w) : w;
    if (!w && o) out.push(id ? `Lokasi ${o} yang paling banyak memakai air` : `Which ${o} sites use the most water?`, id ? `${o} yang sedang dibangun` : `What is ${o} building now?`, id ? `Lokasi ${o} dengan risiko tertinggi` : `Riskiest ${o} sites`);
    if (w) out.push(id ? `Mana yang paling banyak memakai air di ${w}?` : `Which use the most water in ${at}?`, id ? `Yang sedang dibangun di ${w}` : `What is under construction in ${at}?`, id ? `Risiko banjir di ${w}` : `Flood risk in ${at}`);
  } else if (c?.kind === "rank") {
    const r = c.rows[0], op = r?.href?.startsWith("/operator/"), l = !r ? undefined : id || op ? r.label : named(r.label);
    if (l && op) out.push(id ? `Data center ${l} yang terbesar` : `Largest ${l} data centers`, id ? `Lokasi ${l} yang paling banyak memakai air` : `Which ${l} sites use the most water?`, id ? `Lokasi ${l} dengan risiko tertinggi` : `Riskiest ${l} sites`);
    else if (l && !Object.values(SEG).some((g) => pick(g, lang) === r.label)) out.push(id ? `Data center terbesar di ${l}` : `Largest data centers in ${l}`, id ? `Seberapa rawan air data center di ${l}?` : `How water-stressed are data centers in ${l}?`, id ? `Yang sedang dibangun di ${l}` : `What is under construction in ${l}?`);
  } else if (c?.kind === "compare") {
    const n = c.ids.map((x) => atlas.byId.get(x)?.name).filter(Boolean);
    out.push(id ? "Mana yang paling aman sampai 2050?" : "Which one is safest by 2050?", id ? `Lebih jauh soal ${n[0]}` : `Tell me more about ${n[0]}`, ...(n[1] ? [id ? `Lebih jauh soal ${n[1]}` : `Tell me more about ${n[1]}`] : []));
  } else if (c?.kind === "grids") out.push(id ? "Jaringan mana yang paling kotor sekarang?" : "Which live grid is the dirtiest?", id ? "Negara dengan listrik terbersih untuk data center" : "Countries with the cleanest power for data centers");
  else if (c?.kind === "score") out.push(id ? "Bagaimana kalau pakai pendingin kering?" : "What if it used dry cooling?", id ? `Data center yang sudah ada di ${c.score.place?.country ?? ""}` : `Existing data centers in ${c.score.place?.country ?? ""}`);
  if (!out.length) out.push(id ? "Negara mana yang paling banyak membangun?" : "Which countries are building the most?", id ? "Kampus AI terbesar di dunia" : "Biggest AI campuses in the world", id ? "Apa yang sedang mengancam data center saat ini?" : "What is threatening data centers right now?");
  return out.filter((x) => fold(x) !== fold(q)).slice(0, 3);
}
