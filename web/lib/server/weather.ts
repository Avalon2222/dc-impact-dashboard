import type { WeatherReply } from "../liveTypes";
import { wetBulb } from "../model";
import { getJson } from "./feed";

export async function weatherAt(lat: number, lon: number): Promise<WeatherReply> {
  type M = { properties: { meta: { updated_at: string }; timeseries: { time: string; data: { instant: { details: Record<string, number> }; next_1_hours?: { details: { precipitation_amount?: number } } } }[] } };
  // Dua angka di belakang koma sudah cukup dan membuat simpanannya terpakai bersama.
  const d = await getJson<M>(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { revalidate: 900 });
  const s = d.properties.timeseries, now = Date.now();
  let i = 0;
  while (i < s.length - 1 && Date.parse(s[i + 1].time) <= now) i++;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const wb = (x: Record<string, number>) => r1(Math.min(x.air_temperature, x.air_temperature < -20 ? x.air_temperature : wetBulb(x.air_temperature, x.relative_humidity)));
  const n = s[i].data.instant.details;
  return {
    at: s[i].time, temp: n.air_temperature, rh: Math.round(n.relative_humidity), wb: wb(n), wind: n.wind_speed, windDir: n.wind_from_direction, cloud: Math.round(n.cloud_area_fraction),
    rain: s[i].data.next_1_hours?.details.precipitation_amount ?? 0,
    hours: s.slice(i, i + 49).filter((x) => Date.parse(x.time) - Date.parse(s[i].time) <= 48 * 3600e3).map((x) => ({ t: x.time, temp: x.data.instant.details.air_temperature, wb: wb(x.data.instant.details) })),
    source: "MET Norway",
  };
}
