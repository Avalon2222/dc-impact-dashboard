import tzlookup from "@photostructure/tz-lookup";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteView } from "@/components/site/SiteView";
import { join, power } from "@/lib/format";
import { reading } from "@/lib/reading";
import { siteDetail } from "@/lib/server/data";
import { SITE_URL } from "@/lib/site";

export const revalidate = 604800;
export const generateStaticParams = () => [];

type Props = { params: Promise<{ slug: string }> };

const read = async (p: Props["params"]) => siteDetail(decodeURIComponent((await p).slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await read(params);
  if (!d) return { title: "Data center not found" };
  const where = [d.city || d.admin, d.country].filter(Boolean).join(", ");
  const description = reading(d, "en").join(" ").slice(0, 300);
  return {
    title: `${d.name}, ${where}`,
    description,
    alternates: { canonical: `/site/${d.id}` },
    openGraph: { title: d.name, description: `${where}${d.mw ? `. ${join(power(d.mw.v))}` : ""}`, url: `/site/${d.id}` },
  };
}

export default async function Page({ params }: Props) {
  const d = await read(params);
  if (!d) notFound();
  const ld = {
    "@context": "https://schema.org",
    "@type": "Place",
    name: d.name,
    url: `${SITE_URL}/site/${d.id}`,
    geo: { "@type": "GeoCoordinates", latitude: d.lat, longitude: d.lon },
    address: { "@type": "PostalAddress", addressLocality: d.city, addressRegion: d.admin, addressCountry: d.iso2 },
  };
  let tz = "UTC";
  try {
    tz = tzlookup(d.lat, d.lon);
  } catch {
    /* di laut lepas zona waktunya bisa kosong */
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <SiteView key={d.id} d={d} tz={tz} />
    </>
  );
}
