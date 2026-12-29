import type { Metadata } from "next";
import { Sources } from "@/components/docs/Sources";
import { metaData } from "@/lib/server/data";
import { share } from "@/lib/site";

const title = "Sources and method";
const description = "Where every number in Aquarius comes from, which feeds are answering right now, how the estimates are made and what is still missing.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/sources" }, openGraph: share(title, description, "/sources") };

export default async function Page() {
  return <Sources meta={await metaData()} />;
}
