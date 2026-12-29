import { countriesData } from "@/lib/server/data";
import { ok } from "@/lib/server/v1";

export async function GET() {
  const all = await countriesData();
  return ok({
    total: all.length,
    countries: all.map((c) => ({
      country_code: c.iso2, name: c.name, population: c.pop, data_centers: c.n, operating: c.operating, under_construction: c.construction, planned: c.planned, running_mw: c.mw, running_mw_low: c.mwLo, running_mw_high: c.mwHi, planned_mw: c.plan, electricity_gwh_per_year: c.gwh,
      national_electricity_twh: c.grid?.twh ?? null, grid_g_co2_per_kwh: c.grid?.ci ?? null, average_risk: c.risk, sites_in_high_water_stress: c.stressed, largest_operators: c.ops.map(([name, sites]) => ({ name, sites })),
    })),
  });
}
