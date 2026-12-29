import { liveGrids } from "@/lib/server/grids";
import { reply } from "@/lib/server/feed";

export const maxDuration = 30;

export async function GET() {
  const r = await liveGrids();
  return reply(r, 300, r.grids.length ? 200 : 503);
}
