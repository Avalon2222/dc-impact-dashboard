import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AreaView } from "@/components/area/AreaView";
import { int, join, power } from "@/lib/format";
import { inText } from "@/lib/labels";
import { countryByIso } from "@/lib/server/area";
import { share } from "@/lib/site";

export const revalidate = 604800;
export const generateStaticParams = () => [];

type Props = { params: Promise<{ iso: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await countryByIso((await params).iso);
  if (!c) return { title: "Country not found" };
  const title = `Data centers in ${inText(c.iso2, c.name)}`;
  const description = `${int(c.n)} data centers, about ${join(power(c.mw))} running today${c.plan ? ` and ${join(power(c.plan))} planned` : ""}. Power, water, carbon and risk for every one of them.`;
  return { title, description, alternates: { canonical: `/country/${c.iso2.toLowerCase()}` }, openGraph: share(title, description, `/country/${c.iso2.toLowerCase()}`, true) };
}

export default async function Page({ params }: Props) {
  const c = await countryByIso((await params).iso);
  if (!c) notFound();
  return <AreaView key={c.iso2} kind="country" c={c} />;
}
