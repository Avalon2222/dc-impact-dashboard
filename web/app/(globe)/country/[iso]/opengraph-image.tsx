import { int, join, power } from "@/lib/format";
import { countryByIso } from "@/lib/server/area";
import { CARD, card, dots } from "@/lib/server/card";
import { atlasData } from "@/lib/server/data";

export const size = CARD, contentType = "image/png", alt = "Data centers by country", revalidate = 604800;

export default async function Image({ params }: { params: Promise<{ iso: string }> }) {
  const c = await countryByIso((await params).iso);
  const at = (await atlasData()).sites.filter((s) => s.iso2 === c?.iso2);
  return card(c ? { kicker: "Data centers in", title: c.name, stats: [[int(c.n), "sites"], [join(power(c.mw)), "running today"], ...(c.plan ? [[join(power(c.plan)), "on the way"] as [string, string]] : []), [int(c.stressed), "where water is scarce"]], map: dots(at, 620, 330) } : { kicker: "Country", title: "Aquarius", stats: [] });
}
