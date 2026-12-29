import type { Metadata } from "next";
import { Suspense } from "react";
import { Studio } from "@/components/siting/Studio";
import { share } from "@/lib/site";

const title = "Siting studio";
const description = "Choose what matters, from clean power to safe ground, and watch the whole planet get scored. Then tap any place to see what a data center there would use and risk.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/siting" }, openGraph: share(title, description, "/siting") };

export default function Page() {
  return (
    <Suspense>
      <Studio />
    </Suspense>
  );
}
