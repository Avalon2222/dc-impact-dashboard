import type { MetadataRoute } from "next";
import { atlasData, countriesData, metaData, operatorsData } from "@/lib/server/data";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [a, c, o, m] = await Promise.all([atlasData(), countriesData(), operatorsData(), metaData()]), lastModified = m.asOf;
  return [
    ...["", "/atlas", "/sites", "/siting", "/compare", "/sources", "/developers"].map((p) => ({ url: SITE_URL + p, lastModified, priority: p ? 0.8 : 1 })),
    ...c.map((x) => ({ url: `${SITE_URL}/country/${x.iso2.toLowerCase()}`, lastModified, priority: 0.7 })),
    ...o.map((x) => ({ url: `${SITE_URL}/operator/${x.slug}`, lastModified, priority: 0.6 })),
    ...a.sites.map((s) => ({ url: `${SITE_URL}/site/${encodeURIComponent(s.id)}`, lastModified, priority: 0.5 })),
  ];
}
