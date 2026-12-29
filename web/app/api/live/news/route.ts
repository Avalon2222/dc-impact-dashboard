import { siteDetail } from "@/lib/server/data";
import { reply } from "@/lib/server/feed";
import { newsFor } from "@/lib/server/news";

export const maxDuration = 20;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, id = q.get("site");
  const s = id ? await siteDetail(id) : null;
  const cut = (k: string) => q.get(k)?.slice(0, 80) || undefined;
  const r = await newsFor(s ? { op: s.op || undefined, city: s.city, admin: s.admin, country: s.country } : { op: cut("operator"), country: cut("country") });
  return reply(r, 1800, r.items.length ? 200 : 503);
}
