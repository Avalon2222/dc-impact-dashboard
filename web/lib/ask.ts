import type { Filter } from "./filter";
import type { Text } from "./i18n";
import type { Score } from "./score";
import type { HazardEvent } from "./store";

/** Kartu yang menemani jawaban, digambar peramban dari data aslinya dan bukan dari tulisan model bahasa. */
export type Card =
  | { kind: "sites"; filter: Filter; n: number; ids: string[] }
  | { kind: "site"; id: string }
  | { kind: "compare"; ids: string[] }
  | { kind: "rank"; title: Text; unit: Metric; rows: { label: string; sub?: string; v: number; href?: string }[]; note?: Text }
  | { kind: "score"; score: Score }
  | { kind: "grids"; rows: { place: Text; ci: number; at: string; iso2: string }[] }
  | { kind: "events"; rows: (Pick<HazardEvent, "id" | "kind" | "title" | "level" | "time" | "url" | "lat" | "lon"> & { within: number; sites: number; mw: number })[] };

export type Metric = "n" | "mw" | "plan" | "gwh" | "m3" | "stressed" | "risk" | "ci";

export type Turn = { role: "user" | "assistant"; content: string };
export type AskBody = { messages: Turn[]; lang: "en" | "id"; about?: string };
/** Baris NDJSON yang dikirim /api/ask. */
export type AskEvent = { t: "step"; text: string } | { t: "card"; card: Card } | { t: "text"; d: string } | { t: "end"; by: "ai" | "data"; next: string[] };
