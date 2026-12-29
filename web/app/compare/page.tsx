import type { Metadata } from "next";
import { Suspense } from "react";
import { Compare } from "@/components/compare/Compare";

const title = "Compare data centers";
const description = "Put up to four data centers side by side: power, water, carbon, exposure and the shape of the campus, drawn to the same scale.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/compare" }, openGraph: { title, description, url: "/compare" } };

export default function Page() {
  return (
    <Suspense>
      <Compare />
    </Suspense>
  );
}
