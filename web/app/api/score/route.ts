import type { Cooling } from "@/lib/model";
import { reply } from "@/lib/server/feed";
import { scoreAt } from "@/lib/server/ground";

/** /api/score?lat=1.35&lon=103.8&mw=50&cooling=evaporative&load=0.75 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const n = (k: string, d: number) => (p.get(k) === null || p.get(k) === "" ? d : Number(p.get(k)));
  const lat = n("lat", NaN), lon = n("lon", NaN), mw = n("mw", 50), load = n("load", 0.75), cooling = (p.get("cooling") ?? "evaporative") as Cooling;
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return reply({ error: "Give lat (-90 to 90) and lon (-180 to 180)." }, 0, 400);
  if (!(mw >= 1 && mw <= 5000) || !(load >= 0.1 && load <= 1) || !["evaporative", "hybrid", "dry"].includes(cooling)) return reply({ error: "mw must be 1 to 5000, load 0.1 to 1, cooling evaporative, hybrid or dry." }, 0, 400);
  const s = await scoreAt({ lat, lon, mw, load, cooling });
  return s ? reply(s, 86400) : reply({ error: "This point is at sea.", sea: true }, 86400, 404);
}
