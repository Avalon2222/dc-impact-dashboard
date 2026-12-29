import type { Metadata } from "next";
import { AtlasView } from "@/components/atlas/AtlasView";

export const metadata: Metadata = {
  title: "Atlas",
  description: "Turn the globe, switch between power, water, carbon, heat, hazards and cables, and open any data center on Earth.",
};

export default function Page() {
  return <AtlasView />;
}
