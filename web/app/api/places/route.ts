import { reply } from "@/lib/server/feed";
import { findPlaces } from "@/lib/server/ground";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 60) ?? "";
  return reply({ places: await findPlaces(q) }, 86400);
}
