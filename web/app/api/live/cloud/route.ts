import { cloudNow } from "@/lib/server/cloud";
import { reply } from "@/lib/server/feed";

export const maxDuration = 20;

export async function GET() {
  return reply(await cloudNow(), 180);
}
