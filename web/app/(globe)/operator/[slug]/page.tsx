import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AreaView } from "@/components/area/AreaView";
import { int, join, power } from "@/lib/format";
import { operatorBySlug } from "@/lib/server/area";
import { share } from "@/lib/site";

export const revalidate = 604800;
export const generateStaticParams = () => [];

type Props = { params: Promise<{ slug: string }> };
const read = async (p: Props["params"]) => operatorBySlug(decodeURIComponent((await p).slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const o = await read(params);
  if (!o) return { title: "Operator not found" };
  const title = `${o.name} data centers`;
  const description = `${int(o.n)} ${o.name} data centers in ${int(o.nCountries)} ${o.nCountries === 1 ? "country" : "countries"}${o.mw ? `, about ${join(power(o.mw))} running today` : ""}. Where they are, what they use and what threatens them.`;
  return { title, description, alternates: { canonical: `/operator/${o.slug}` }, openGraph: share(title, description, `/operator/${o.slug}`, true) };
}

export default async function Page({ params }: Props) {
  const o = await read(params);
  if (!o) notFound();
  return <AreaView key={o.slug} kind="operator" o={o} />;
}
