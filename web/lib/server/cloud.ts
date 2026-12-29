import type { CloudIncident, CloudProvider } from "../liveTypes";
import { get, getJson, getText, tag } from "./feed";
import { REGIONS } from "./regions";

type Job = { id: string; name: string; url: string; run: () => Promise<CloudIncident[]> };

const at = (id: string) => {
  const r = REGIONS[id];
  return r ? { lat: r[0], lon: r[1], region: r[2] } : { region: id === "global" ? "Global" : id };
};

const JOBS: Job[] = [
  {
    id: "aws", name: "Amazon Web Services", url: "https://health.aws.amazon.com/health/status",
    run: async () => {
      const b = await (await get("https://health.aws.amazon.com/public/currentevents", { revalidate: 180 })).arrayBuffer();
      const u = new Uint8Array(b);
      const text = new TextDecoder(u[0] === 0xfe ? "utf-16be" : u[0] === 0xff ? "utf-16le" : "utf-8").decode(b);
      const list = JSON.parse(text) as { date: string; arn: string; region_name: string; service_name: string; summary: string }[];
      return list.map((e) => ({ title: `${e.service_name}: ${e.summary}`, since: new Date(Number(e.date) * 1000).toISOString(), url: "https://health.aws.amazon.com/health/status", ...at(e.arn.split(":")[3] || "global") }));
    },
  },
  {
    id: "gcp", name: "Google Cloud", url: "https://status.cloud.google.com",
    run: async () => {
      const list = await getJson<{ begin: string; end?: string | null; external_desc: string; uri: string; currently_affected_locations?: { id: string }[] }[]>("https://status.cloud.google.com/incidents.json", { revalidate: 180 });
      return list.filter((e) => !e.end).map((e) => ({ title: e.external_desc, since: new Date(e.begin).toISOString(), url: `https://status.cloud.google.com/${e.uri}`, ...at(e.currently_affected_locations?.[0]?.id ?? "global") }));
    },
  },
  {
    id: "azure", name: "Microsoft Azure", url: "https://azure.status.microsoft/en-us/status",
    run: async () => {
      const x = await getText("https://azure.status.microsoft/en-us/status/feed/", { revalidate: 180 });
      if (!x.includes("<channel")) throw new Error("bukan RSS");
      return x.split("<item>").slice(1).map((i) => ({ title: tag(i, "title"), region: "", since: new Date(tag(i, "pubDate") || Date.now()).toISOString(), url: "https://azure.status.microsoft/en-us/status" }));
    },
  },
  {
    id: "oracle", name: "Oracle Cloud", url: "https://ocistatus.oraclecloud.com",
    run: async () => {
      const s = await getJson<{ page: { updated_at: string }; status: { indicator: string; description: string } }>("https://ocistatus.oraclecloud.com/api/v2/status.json", { revalidate: 180 });
      return s.status.indicator === "none" ? [] : [{ title: s.status.description, region: "", since: s.page.updated_at, url: "https://ocistatus.oraclecloud.com" }];
    },
  },
  {
    id: "cloudflare", name: "Cloudflare", url: "https://www.cloudflarestatus.com",
    run: async () => {
      const s = await getJson<{ incidents: { name: string; started_at: string; shortlink: string; impact: string }[] }>("https://www.cloudflarestatus.com/api/v2/incidents/unresolved.json", { revalidate: 180 });
      return s.incidents.map((i) => ({ title: i.name, region: "", since: i.started_at, url: i.shortlink }));
    },
  },
];

export async function cloudNow(): Promise<{ at: string; providers: CloudProvider[] }> {
  const done = await Promise.allSettled(JOBS.map((j) => j.run()));
  const now = new Date().toISOString();
  return {
    at: now,
    providers: JOBS.map((j, i) => {
      const d = done[i];
      if (d.status === "rejected") {
        console.warn(`umpan ${j.name}:`, d.reason instanceof Error ? d.reason.message : d.reason);
        return { id: j.id, name: j.name, url: j.url, state: "unknown", incidents: [], at: null };
      }
      return { id: j.id, name: j.name, url: j.url, state: d.value.length ? "issue" : "ok", incidents: d.value, at: now };
    }),
  };
}
