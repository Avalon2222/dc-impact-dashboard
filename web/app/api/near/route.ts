import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/** Perkiraan kota pengunjung dari alamat jaringannya. Tidak disimpan dan tidak dicatat. */
export function GET(req: NextRequest) {
  const h = req.headers;
  const lat = Number(h.get("x-vercel-ip-latitude") ?? NaN), lon = Number(h.get("x-vercel-ip-longitude") ?? NaN);
  const city = h.get("x-vercel-ip-city");
  const body = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon, city: city ? decodeURIComponent(city) : null } : null;
  return Response.json(body, { headers: { "cache-control": "private, no-store" } });
}
