import type { Metadata } from "next";
import { Suspense } from "react";
import { Directory } from "@/components/sites/Directory";
import { int } from "@/lib/format";
import { metaData } from "@/lib/server/data";
import { share } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const m = await metaData(), title = "Every data center";
  const description = `All ${int(m.sites)} data centers in the atlas, from ${int(m.operators)} operators in ${m.countries} countries. Sort, filter and take the table with you.`;
  return { title, description, alternates: { canonical: "/sites" }, openGraph: share(title, description, "/sites") };
}

export default async function Page() {
  const m = await metaData();
  return (
    <Suspense>
      <Directory total={m.sites} countries={m.countries} operators={m.operators} />
    </Suspense>
  );
}
