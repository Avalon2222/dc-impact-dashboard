import { join, power, water } from "@/lib/format";
import { riskWord } from "@/lib/model";
import { CARD, card, outline } from "@/lib/server/card";
import { siteDetail } from "@/lib/server/data";

export const size = CARD, contentType = "image/png", alt = "Data center summary", revalidate = 604800;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const d = await siteDetail(decodeURIComponent((await params).slug));
  if (!d) return card({ kicker: "Data center", title: "Aquarius", stats: [] });
  const stats: [string, string][] = [];
  const mw = d.mw ?? d.plan;
  if (mw) stats.push([join(power(mw.v)), d.mw ? "running today" : "planned"]);
  if (d.foot?.m3) stats.push([join(water(d.foot.m3[1])), "of water a year"]);
  if (d.risk.water !== null) stats.push([riskWord(d.risk.water).en, "water stress"]);
  return card({ kicker: [d.city || d.admin, d.country].filter(Boolean).join(", "), title: d.name, stats, shape: outline(d.buildings, 430, 330) || undefined });
}
