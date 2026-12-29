import type { Metadata } from "next";
import { Sources, type Checked } from "@/components/docs/Sources";
import { countriesData, metaData } from "@/lib/server/data";
import { share } from "@/lib/site";

const title = "Sources and method";
const description = "Where every number in Aquarius comes from, which feeds are answering right now, how the estimates are made and what is still missing.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/sources" }, openGraph: share(title, description, "/sources") };

export default async function Page() {
  const checked = (await countriesData()).flatMap((c): Checked[] => (c.ref ? [{ iso2: c.iso2, name: c.name, gwh: c.gwh, gwhLo: c.gwhLo, gwhHi: c.gwhHi, ref: c.ref }] : [])).sort((a, b) => b.ref.twh - a.ref.twh);
  return <Sources meta={await metaData()} checked={checked} />;
}
