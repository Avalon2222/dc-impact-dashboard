import type { Basis, Grade, Segment, Site, Status } from "./types";

type Raw = {
  asOf: string;
  osm: string;
  columns: string[];
  rows: unknown[][];
  ops: string[];
  countries: [string, string, string][];
  seg: Segment[];
  status: Status[];
  basis: Basis[];
};

export type Atlas = {
  asOf: string;
  osm: string;
  sites: Site[];
  byId: Map<string, Site>;
  ops: string[];
  countries: { iso2: string; iso3: string; name: string }[];
};

/** Ubah berkas kolom yang ringkas menjadi daftar objek yang enak dipakai. */
export function decodeAtlas(raw: Raw): Atlas {
  const at = Object.fromEntries(raw.columns.map((c, i) => [c, i])) as Record<string, number>;
  const num = (r: unknown[], k: string) => (r[at[k]] as number | null) ?? null;
  const sites = raw.rows.map((r, i): Site => {
    const c = raw.countries[r[at.c] as number];
    const basis = r[at.mwBasis] as number | null;
    return {
      i,
      id: r[at.id] as string,
      name: r[at.name] as string,
      op: raw.ops[r[at.op] as number] ?? "",
      seg: raw.seg[r[at.seg] as number],
      status: raw.status[r[at.status] as number],
      lat: r[at.lat] as number,
      lon: r[at.lon] as number,
      iso2: c?.[0] ?? "",
      country: c?.[2] ?? "",
      admin: (r[at.admin] as string) ?? "",
      city: (r[at.city] as string) ?? "",
      mw: num(r, "mw"),
      mwBasis: basis === null || basis === undefined ? null : raw.basis[basis],
      plan: num(r, "plan"),
      water: num(r, "water"),
      flood: num(r, "flood"),
      heat: num(r, "heat"),
      quake: num(r, "quake"),
      storm: num(r, "storm"),
      drought: num(r, "drought"),
      risk: num(r, "risk"),
      ci: num(r, "ci"),
      grade: r[at.grade] as Grade,
      year: num(r, "year"),
      area: num(r, "area"),
      p25: num(r, "p25"),
      ws50: num(r, "ws50"),
      gwh: num(r, "gwh"),
      m3: num(r, "m3"),
      wbx: num(r, "wbx"),
      approx: Boolean(r[at.approx]),
    };
  });
  return {
    asOf: raw.asOf,
    osm: raw.osm,
    sites,
    byId: new Map(sites.map((s) => [s.id, s])),
    ops: raw.ops,
    countries: raw.countries.map(([iso2, iso3, name]) => ({ iso2, iso3, name })),
  };
}
