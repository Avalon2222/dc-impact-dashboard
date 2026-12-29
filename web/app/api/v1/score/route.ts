import type { Cooling } from "@/lib/model";
import { scoreAt } from "@/lib/server/ground";
import { bad, ok } from "@/lib/server/v1";

/** GET /api/v1/score?lat=1.35&lon=103.8&mw=50&cooling=evaporative&load=0.75 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, n = (k: string, d: number) => (p.get(k) ? Number(p.get(k)) : d);
  const lat = n("lat", NaN), lon = n("lon", NaN), mw = n("mw", 50), load = n("load", 0.75), cooling = p.get("cooling") ?? "evaporative";
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return bad("Give lat (-90 to 90) and lon (-180 to 180).");
  if (!(mw >= 1 && mw <= 5000) || !(load >= 0.1 && load <= 1) || !["evaporative", "hybrid", "dry"].includes(cooling)) return bad("mw must be 1 to 5000, load 0.1 to 1, cooling evaporative, hybrid or dry.");
  const s = await scoreAt({ lat, lon, mw, load, cooling: cooling as Cooling });
  return s
    ? ok({
        latitude: lat, longitude: lon, nearest_city: s.place && { name: s.place.name, country_code: s.place.iso2, km: s.place.km }, design: { it_mw: mw, load, cooling },
        risk: { total: s.risk.total, water: s.risk.water, flood: s.risk.flood, heat: s.risk.heat, quake: s.risk.quake, cyclone: s.risk.storm, drought: s.risk.drought, safer_than_percent_of_existing: s.saferThan },
        grid_g_co2_per_kwh: s.ci, cable_landing_km: s.cable, yearly: { pue: +s.foot.pue.toFixed(3), water_l_per_kwh: +s.foot.wue.toFixed(3), electricity_gwh: +s.foot.gwh.toFixed(1), water_m3: Math.round(s.foot.m3), co2_kt: s.foot.kt === null ? null : +s.foot.kt.toFixed(1) }, data_centers_within_100_km: s.near.n,
      })
    : bad("This point is at sea.", 404);
}
