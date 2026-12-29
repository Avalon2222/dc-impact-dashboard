import type { Metadata } from "next";
import { Lost } from "@/components/shell/Lost";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return <Lost kind="missing" />;
}
