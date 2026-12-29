import { PNG } from "pngjs";
import { reply } from "@/lib/server/feed";
import { GFS_SOURCE, heatNow } from "@/lib/server/gfs";

export const maxDuration = 30;

/** Peta bola basah langsung sebagai PNG abu-abu: nilai = (°C + 30) x 4. Dengan ?meta=1 hanya keterangannya. */
export async function GET(req: Request) {
  try {
    const h = await heatNow();
    if (new URL(req.url).searchParams.has("meta")) return reply({ run: h.run, valid: h.valid, source: GFS_SOURCE }, 900);
    const png = new PNG({ width: h.ni, height: h.nj, colorType: 0, inputColorType: 0, bitDepth: 8, inputHasAlpha: false });
    const px = Buffer.alloc(h.ni * h.nj);
    for (let y = 0; y < h.nj; y++)
      for (let x = 0; x < h.ni; x++) px[y * h.ni + x] = Math.max(0, Math.min(254, Math.round((h.wb[y * h.ni + ((x + h.ni / 2) % h.ni)] + 30) * 4)));
    png.data = px;
    const body = PNG.sync.write(png, { colorType: 0, inputColorType: 0, inputHasAlpha: false });
    return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=600, s-maxage=900, stale-while-revalidate=10800" } });
  } catch (e) {
    console.warn("umpan panas:", e instanceof Error ? e.message : e);
    return reply({ error: "The forecast model is not answering." }, 0, 503);
  }
}
