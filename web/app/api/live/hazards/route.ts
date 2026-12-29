import { reply } from "@/lib/server/feed";
import { hazardsNow } from "@/lib/server/hazards";

export const maxDuration = 30;

export async function GET() {
  const r = await hazardsNow();
  return reply(r, 180, r.feeds.some((f) => f.ok) ? 200 : 503);
}
