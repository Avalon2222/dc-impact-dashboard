import { reply } from "@/lib/server/feed";
import { weatherAt } from "@/lib/server/weather";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get("lat") ?? NaN), lon = Number(q.get("lon") ?? NaN);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return reply({ error: "Send lat and lon in degrees." }, 0, 400);
  try {
    return reply(await weatherAt(lat, lon), 900);
  } catch (e) {
    console.warn("umpan cuaca:", e instanceof Error ? e.message : e);
    return reply({ error: "The weather feed is not answering." }, 0, 503);
  }
}
