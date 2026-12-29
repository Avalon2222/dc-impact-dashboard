import type { HazardEvent } from "../store";
import { gather, getJson } from "./feed";

type Point = [number, number];
const DAY = 86400e3;

async function quakes(): Promise<HazardEvent[]> {
  type Q = { features: { id: string; properties: { mag: number; place: string; time: number; url: string }; geometry: { coordinates: [number, number, number] } }[] };
  const d = await getJson<Q>("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson", { revalidate: 120 });
  const since = Date.now() - 2 * DAY;
  return d.features
    .filter((f) => f.properties.time > since || f.properties.mag >= 6)
    .map((f) => ({
      id: f.id, kind: "quake" as const, title: `M${f.properties.mag.toFixed(1)} ${f.properties.place}`, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      time: new Date(f.properties.time).toISOString(), level: f.properties.mag >= 7 ? 3 : f.properties.mag >= 6 ? 2 : 1, mag: f.properties.mag, url: f.properties.url, source: "USGS",
    }));
}

const KIND: Record<string, HazardEvent["kind"]> = { TC: "cyclone", FL: "flood", WF: "fire", VO: "volcano", DR: "drought" };

async function gdacs(): Promise<HazardEvent[]> {
  type G = { features: { geometry: { type: string; coordinates: Point }; properties: { eventtype: string; eventid: number; name: string; eventname: string; alertlevel: string; iscurrent: string; todate: string; country: string; url: { report: string } } }[] };
  const pull = (kinds: string) => getJson<G>(`https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=${kinds}&alertlevel=Green;Orange;Red`, { revalidate: 600, timeout: 12000 });
  const [a, b] = await Promise.all([pull("TC;FL;VO"), pull("WF;DR")]);
  const seen = new Set<string>();
  return [...a.features, ...b.features].flatMap((f) => {
    const p = f.properties, kind = KIND[p.eventtype], id = `${p.eventtype}${p.eventid}`;
    const to = Date.parse(`${p.todate}Z`);
    if (!kind || f.geometry.type !== "Point" || seen.has(id) || p.iscurrent !== "true" || to < Date.now() - 3 * DAY) return [];
    seen.add(id);
    const level = p.alertlevel === "Red" ? 3 : p.alertlevel === "Orange" ? 2 : 1;
    return [{ id, kind, title: p.name.replace(/\s+/g, " ").trim(), lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], time: new Date(Math.min(to, Date.now())).toISOString(), level, url: p.url.report, source: "GDACS" } as HazardEvent];
  });
}

async function eonet(): Promise<HazardEvent[]> {
  type E = { events: { id: string; title: string; categories: { id: string }[]; sources: { url: string }[]; geometry: { date: string; type: string; coordinates: Point; magnitudeValue?: number | null; magnitudeUnit?: string | null }[] }[] };
  const d = await getJson<E>("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=4&category=severeStorms,volcanoes", { revalidate: 900, timeout: 12000 });
  return d.events.flatMap((e) => {
    const g = e.geometry[e.geometry.length - 1];
    if (!g || g.type !== "Point" || Date.parse(g.date) < Date.now() - 4 * DAY) return [];
    const storm = e.categories[0].id === "severeStorms";
    const kt = g.magnitudeUnit === "kts" ? (g.magnitudeValue ?? 0) : 0;
    return [{ id: e.id, kind: storm ? "cyclone" : "volcano", title: e.title, lon: g.coordinates[0], lat: g.coordinates[1], time: new Date(g.date).toISOString(), level: kt >= 96 ? 3 : kt >= 64 ? 2 : 1, url: e.sources[0]?.url ?? "https://eonet.gsfc.nasa.gov", source: "NASA EONET" } as HazardEvent];
  });
}

const name = (s: string) => s.toLowerCase().replace(/tropical|cyclone|typhoon|hurricane|storm|severe|super|depression|-\d+/g, "").trim();

export async function hazardsNow() {
  const wrap = (f: () => Promise<HazardEvent[]>) => async () => ({ value: await f(), at: new Date().toISOString() });
  const { values, feeds } = await gather([
    { name: "USGS earthquakes", url: "https://earthquake.usgs.gov/earthquakes/map/", run: wrap(quakes) },
    { name: "GDACS disaster alerts", url: "https://www.gdacs.org", run: wrap(gdacs) },
    { name: "NASA EONET storms", url: "https://eonet.gsfc.nasa.gov", run: wrap(eonet) },
  ]);
  const all = values.flat();
  // Badai yang sama bisa dilaporkan dua lembaga. Yang dipakai peringatan GDACS.
  const known = new Set(all.filter((e) => e.source === "GDACS" && e.kind === "cyclone").map((e) => name(e.title)));
  return { at: new Date().toISOString(), events: all.filter((e) => !(e.source === "NASA EONET" && known.has(name(e.title)))), feeds };
}
