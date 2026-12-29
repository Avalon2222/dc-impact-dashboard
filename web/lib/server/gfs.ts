import { wetBulb } from "../model";
import { UA } from "./feed";
import { decodeGrib } from "./grib";

const ROOT = "https://noaa-gfs-bdp-pds.s3.amazonaws.com";
const H = 3600e3;
export const GFS_SOURCE = "NOAA Global Forecast System";

/** Bola basah sedunia, 720 x 361 titik, baris pertama Kutub Utara, kolom pertama 0° BT. */
export type Heat = { run: string; valid: string; ni: number; nj: number; wb: Float32Array; temp: Float32Array };

const two = (n: number) => String(n).padStart(2, "0");
const file = (run: number, f: number) => {
  const d = new Date(run);
  const day = `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}`, h = two(d.getUTCHours());
  return `${ROOT}/gfs.${day}/${h}/atmos/gfs.t${h}z.pgrb2.0p50.f${String(f).padStart(3, "0")}`;
};

async function index(url: string): Promise<string[] | null> {
  const r = await fetch(`${url}.idx`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000), cache: "no-store" });
  return r.ok ? (await r.text()).trim().split("\n") : null;
}

async function message(url: string, idx: string[], key: string) {
  const i = idx.findIndex((l) => l.includes(`:${key}:2 m above ground:`));
  if (i < 0) throw new Error(`${key} tidak ada`);
  const from = idx[i].split(":")[1], to = idx[i + 1] ? Number(idx[i + 1].split(":")[1]) - 1 : "";
  const r = await fetch(url, { headers: { "User-Agent": UA, Range: `bytes=${from}-${to}` }, signal: AbortSignal.timeout(12000), cache: "no-store" });
  if (r.status !== 206) throw new Error(`GFS ${r.status}`);
  return decodeGrib(new Uint8Array(await r.arrayBuffer()));
}

const step = async (url: string, idx: string[]) => Promise.all([message(url, idx, "TMP"), message(url, idx, "RH")]);

async function build(now: number): Promise<Heat> {
  // Model dijalankan tiap enam jam dan baru lengkap beberapa jam kemudian.
  let run = Math.floor((now - 3.5 * H) / (6 * H)) * 6 * H;
  for (let tries = 0; tries < 4; tries++, run -= 6 * H) {
    const lead = (now - run) / H, a = Math.floor(lead / 3) * 3;
    const [ua, ub] = [file(run, a), file(run, a + 3)];
    const [ia, ib] = await Promise.all([index(ua), index(ub)]);
    if (!ia || !ib) continue;
    const [[ta, ra], [tb, rb]] = await Promise.all([step(ua, ia), step(ub, ib)]);
    const f = (lead - a) / 3, n = ta.values.length;
    const wb = new Float32Array(n), temp = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const c = ta.values[i] * (1 - f) + tb.values[i] * f - 273.15;
      temp[i] = c;
      // Rumus Stull tidak berlaku di udara yang sangat dingin, di sana keduanya hampir sama.
      wb[i] = c < -20 ? c : Math.min(c, wetBulb(c, ra.values[i] * (1 - f) + rb.values[i] * f));
    }
    return { run: new Date(run).toISOString(), valid: new Date(now).toISOString(), ni: ta.ni, nj: ta.nj, wb, temp };
  }
  throw new Error("GFS belum tersedia");
}

let kept: { at: number; job: Promise<Heat> } | null = null;
/** Satu peta dipakai bersama selama lima belas menit. */
export function heatNow(): Promise<Heat> {
  const now = Math.floor(Date.now() / (15 * 60e3)) * 15 * 60e3;
  if (kept?.at === now) return kept.job;
  const job = build(now);
  const mine = { at: now, job };
  kept = mine;
  job.catch(() => {
    if (kept === mine) kept = null;
  });
  return job;
}

export function sampleHeat(h: Heat, field: "wb" | "temp", lat: number, lon: number): number {
  const x = (((lon % 360) + 360) % 360) * (h.ni / 360), y = (90 - lat) * ((h.nj - 1) / 180);
  const x0 = Math.floor(x), y0 = Math.min(Math.floor(y), h.nj - 2), fx = x - x0, fy = y - y0, a = h[field];
  const v = (i: number, j: number) => a[j * h.ni + (i % h.ni)];
  return (v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx) * (1 - fy) + (v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx) * fy;
}
