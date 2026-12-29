import "server-only";
import { slugify } from "../geo";
import type { Operator, Site } from "../types";
import { atlasData, countriesData, operatorsData } from "./data";

export async function countryByIso(iso: string) {
  const all = await countriesData();
  return all.find((c) => c.iso2.toLowerCase() === iso.toLowerCase()) ?? null;
}

/** Operator dengan beberapa lokasi sudah dihitung sebelumnya. Yang hanya punya satu dirangkum langsung dari atlas. */
export async function operatorBySlug(slug: string): Promise<Operator | null> {
  const known = (await operatorsData()).find((o) => o.slug === slug);
  if (known) return known;
  const atlas = await atlasData(), mine = atlas.sites.filter((s) => s.op && slugify(s.op) === slug);
  if (!mine.length) return null;
  const sum = (f: (s: Site) => number | null) => mine.reduce((a, s) => a + (f(s) ?? 0), 0), n = new Map<string, number>();
  for (const s of mine) n.set(s.iso2, (n.get(s.iso2) ?? 0) + 1);
  const risk = mine.flatMap((s) => (s.risk === null ? [] : [s.risk]));
  return {
    name: mine[0].op, slug, seg: mine[0].seg, n: mine.length, countries: [...n].sort((a, b) => b[1] - a[1]), nCountries: n.size, mw: Math.round(sum((s) => s.mw)), mwKnown: Math.round(sum((s) => (s.mwBasis === "model" ? 0 : s.mw))), plan: Math.round(sum((s) => s.plan)),
    construction: mine.filter((s) => s.status === "construction").length, planned: mine.filter((s) => s.status === "planned").length, risk: risk.length ? Math.round(risk.reduce((a, b) => a + b, 0) / risk.length) : null, stressed: mine.filter((s) => (s.water ?? 0) >= 60).length, reports: [],
  };
}
