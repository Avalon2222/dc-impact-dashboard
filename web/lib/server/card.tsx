import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import type { Building } from "../types";

export const CARD = { width: 1200, height: 630 };
const font = (w: number) => readFile(path.join(process.cwd(), "assets", `mona-${w}.ttf`));

/** Garis bangunan dalam kotak W x H, untuk dipajang di kartu. */
export function outline(b: Building[], W: number, H: number): string {
  const pts = b.flatMap((x) => x.r[0] ?? []);
  if (!pts.length) return "";
  const lon = pts.map((p) => p[0]), lat = pts.map((p) => p[1]), cx = (Math.min(...lon) + Math.max(...lon)) / 2, cy = (Math.min(...lat) + Math.max(...lat)) / 2, k = Math.cos((cy * Math.PI) / 180);
  const s = Math.min(W / Math.max(1e-6, (Math.max(...lon) - Math.min(...lon)) * k), H / Math.max(1e-6, Math.max(...lat) - Math.min(...lat)));
  return b.map((x) => x.r.map((r) => `M${r.map((p) => `${(W / 2 + (p[0] - cx) * k * s).toFixed(1)} ${(H / 2 - (p[1] - cy) * s).toFixed(1)}`).join("L")}Z`).join("")).join("");
}

const dot = (x: number, y: number) => `M${x.toFixed(1)} ${y.toFixed(1)}h.01`;

/** Titik lokasi dalam kotak W x H. `all` jadi latar redup, `on` yang disorot. */
export function dots(on: { lat: number; lon: number }[], W: number, H: number, all?: { lat: number; lon: number }[]) {
  const base = all ?? on, lon = base.map((p) => p.lon), lat = base.map((p) => p.lat);
  const x0 = Math.min(...lon), x1 = Math.max(...lon), y0 = Math.min(...lat), y1 = Math.max(...lat), k = all ? 0.82 : Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const s = Math.min((W - 24) / Math.max(0.6, (x1 - x0) * k), (H - 24) / Math.max(0.6, y1 - y0));
  const at = (p: { lat: number; lon: number }) => dot(W / 2 + (p.lon - (x0 + x1) / 2) * k * s, H / 2 - (p.lat - (y0 + y1) / 2) * s);
  return { on: on.map(at).join(""), all: all?.map(at).join("") };
}

/** Gambar yang muncul ketika tautan dibagikan. */
export async function card({ kicker, title, stats, shape, map }: { kicker: string; title: string; stats: [string, string][]; shape?: string; map?: { on: string; all?: string } }) {
  const [a, b] = await Promise.all([font(500), font(700)]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "58px 64px 54px", background: "#0b1213", color: "#e8edea", fontFamily: "Mona" }}>
        {shape && (
          <svg width={430} height={330} viewBox="0 0 430 330" style={{ position: "absolute", right: 64, top: 84 }}>
            <path d={shape} fill="#ffbe55" fillRule="evenodd" />
          </svg>
        )}
        {map && (
          <svg width={620} height={330} viewBox="0 0 620 330" style={{ position: "absolute", right: 56, top: 78 }} fill="none" strokeLinecap="round">
            {map.all && <path d={map.all} stroke="#33413f" strokeWidth={3.4} />}
            <path d={map.on} stroke="#ffbe55" strokeWidth={map.all ? 8 : 9} />
          </svg>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30, fontWeight: 700, letterSpacing: "-0.01em" }}>
          <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="#e8edea">
            <path d="M6.6 11.2V8.4M12 11.2V2.8M17.4 11.2V5.8" strokeWidth={2.7} />
            <path d="M2.2 16.4 5.45 14l3.3 2.4L12 14l3.25 2.4 3.3-2.4 3.25 2.4M2.2 21.2 5.45 18.8l3.3 2.4L12 18.8l3.25 2.4 3.3-2.4 3.25 2.4" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Aquarius
        </div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: shape ? 620 : map ? 700 : 1040 }}>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: "#8c9b97" }}>{kicker}</div>
          <div style={{ display: "flex", marginTop: 10, fontSize: title.length > 34 ? 62 : title.length > 20 ? 76 : 92, fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.035em" }}>{title}</div>
        </div>
        <div style={{ display: "flex", gap: 64 }}>
          {stats.map(([v, l]) => (
            <div key={l} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 46, fontWeight: 700, letterSpacing: "-0.025em" }}>{v}</div>
              <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: "#8c9b97" }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...CARD, fonts: [{ name: "Mona", data: a, weight: 500, style: "normal" }, { name: "Mona", data: b, weight: 700, style: "normal" }] },
  );
}
