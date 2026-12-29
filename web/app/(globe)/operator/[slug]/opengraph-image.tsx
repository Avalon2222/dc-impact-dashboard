import { int, join, power } from "@/lib/format";
import { operatorBySlug } from "@/lib/server/area";
import { CARD, card, dots } from "@/lib/server/card";
import { atlasData } from "@/lib/server/data";

export const size = CARD, contentType = "image/png", alt = "Data centers by operator", revalidate = 604800;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const o = await operatorBySlug(decodeURIComponent((await params).slug));
  const all = (await atlasData()).sites;
  return card(o ? { kicker: "Data centers of", title: o.name, stats: [[int(o.n), o.n === 1 ? "site" : "sites"], [int(o.nCountries), o.nCountries === 1 ? "country" : "countries"], ...(o.mw ? [[join(power(o.mw)), "running today"] as [string, string]] : []), [int(o.stressed), "where water is scarce"]], map: dots(all.filter((s) => s.op === o.name), 620, 330, all) } : { kicker: "Operator", title: "Aquarius", stats: [] });
}
