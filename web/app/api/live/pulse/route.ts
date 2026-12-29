import { reply } from "@/lib/server/feed";
import { pulseNow } from "@/lib/server/pulse";

export const maxDuration = 30;

export async function GET() {
  try {
    return reply(await pulseNow(), 600);
  } catch (e) {
    console.warn("denyut:", e instanceof Error ? e.message : e);
    return reply({ error: "The live feeds are not answering." }, 0, 503);
  }
}
