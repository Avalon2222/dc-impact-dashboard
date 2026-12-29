import { toCsv, toGeoJson } from "@/lib/export";
import { runFilter, type Filter, type SortKey } from "@/lib/filter";
import { slugify } from "@/lib/geo";
import { atlasData, metaData } from "@/lib/server/data";
import { bad, file, flat, ok } from "@/lib/server/v1";
import type { Segment, Status } from "@/lib/types";

const SORT: Record<string, SortKey> = { running_mw: "mw", planned_mw: "plan", electricity: "gwh", water: "m3", risk: "risk", risk_water: "water", risk_flood: "flood", risk_heat: "heat", risk_quake: "quake", risk_cyclone: "storm", risk_drought: "drought", carbon: "ci", people: "p25", name: "name" };
const KNOWN = ["q", "country", "operator", "type", "status", "min_mw", "max_mw", "min_risk", "near", "sort", "order", "limit", "offset", "format"];

/** GET /api/v1/sites?country=ID&status=operating&sort=running_mw&limit=50&format=csv */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, list = (k: string) => p.get(k)?.split(",").map((x) => x.trim()).filter(Boolean);
  const odd = [...p.keys()].find((k) => !KNOWN.includes(k));
  if (odd) return bad(`Unknown parameter "${odd}". Known: ${KNOWN.join(", ")}.`);
  const atlas = await atlasData(), f: Filter = { text: p.get("q")?.slice(0, 80) ?? undefined, iso2: list("country")?.map((c) => c.toUpperCase()), seg: list("type") as Segment[] | undefined, status: list("status") as Status[] | undefined };
  const op = list("operator");
  if (op) {
    f.ops = [...new Set(atlas.sites.map((s) => s.op))].filter((o) => o && op.some((x) => slugify(x) === slugify(o)));
    if (!f.ops.length) return bad(`No operator matches "${op.join(", ")}".`, 404);
  }
  for (const [k, dir, key] of [["min_mw", "min", "mw"], ["max_mw", "max", "mw"], ["min_risk", "min", "risk"]] as const) {
    if (p.get(k) === null) continue;
    const v = Number(p.get(k));
    if (!Number.isFinite(v)) return bad(`${k} must be a number.`);
    f[dir] = { ...f[dir], [key]: v };
  }
  const near = p.get("near")?.split(",").map(Number);
  if (near) {
    if (near.length !== 3 || near.some((x) => !Number.isFinite(x))) return bad("near must look like near=lat,lon,km.");
    f.near = { lat: near[0], lon: near[1], km: near[2], label: "" };
  }
  const by = p.get("sort") ?? "running_mw";
  if (!SORT[by]) return bad(`sort must be one of ${Object.keys(SORT).join(", ")}.`);
  f.sort = { key: SORT[by], dir: p.get("order") === "asc" || (by === "name" && p.get("order") !== "desc") ? "asc" : "desc" };
  const format = p.get("format") ?? "json";
  if (!["json", "csv", "geojson"].includes(format)) return bad("format must be json, csv or geojson.");
  const limit = Math.min(5000, Math.max(1, Math.floor(Number(p.get("limit") ?? (format === "json" ? 100 : 5000))) || 100)), offset = Math.max(0, Math.floor(Number(p.get("offset") ?? 0)) || 0);
  const all = runFilter(atlas.sites, f), rows = all.slice(offset, offset + limit).map(flat);
  if (format === "csv") return file(toCsv(rows), "text/csv; charset=utf-8", "aquarius-data-centers.csv");
  if (format === "geojson") return file(toGeoJson(rows), "application/geo+json", "aquarius-data-centers.geojson");
  return ok({ total: all.length, limit, offset, updated: (await metaData()).asOf, license: "ODbL 1.0", sites: rows });
}
