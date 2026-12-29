import { SITE_URL } from "@/lib/site";
import { ok } from "@/lib/server/v1";

export const GET = () => ok({ name: "Aquarius", docs: `${SITE_URL}/developers`, endpoints: ["sites", "sites/{id}", "countries", "operators", "score"].map((x) => `${SITE_URL}/api/v1/${x}`) });
