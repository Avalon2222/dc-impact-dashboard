import type { Metadata } from "next";
import { Developers } from "@/components/docs/Developers";
import { share } from "@/lib/site";

const title = "Open data and API";
const description = "The whole atlas as JSON, CSV and GeoJSON, free and without a key. Filter 3,700 data centers or score any point on Earth.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/developers" }, openGraph: share(title, description, "/developers") };

export default function Page() {
  return <Developers />;
}
