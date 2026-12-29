import { siteDetail } from "@/lib/server/data";
import { bad, ok } from "@/lib/server/v1";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const d = await siteDetail(decodeURIComponent((await params).id));
  return d ? ok(d) : bad("No site has this id.", 404);
}
