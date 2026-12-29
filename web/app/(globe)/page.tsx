import { Home } from "@/components/home/Home";
import { storyFacts } from "@/lib/server/story";

export const revalidate = 604800;

export default async function Page() {
  return <Home f={await storyFacts()} />;
}
