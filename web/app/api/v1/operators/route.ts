import { operatorsData } from "@/lib/server/data";
import { ok } from "@/lib/server/v1";

export async function GET() {
  const all = await operatorsData();
  return ok({
    total: all.length,
    operators: all.map((o) => ({ slug: o.slug, name: o.name, type: o.seg, data_centers: o.n, countries: o.countries.map(([country_code, sites]) => ({ country_code, sites })), running_mw: o.mw, planned_mw: o.plan, under_construction: o.construction, planned: o.planned, average_risk: o.risk, sites_in_high_water_stress: o.stressed, published_reports: o.reports.map((r) => ({ scope: r.label, year: r.y, pue: r.pue, water_l_per_kwh: r.wue, withdrawn_m3: r.draw, source: r.url })) })),
  });
}
