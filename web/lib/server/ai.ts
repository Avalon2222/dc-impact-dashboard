import "server-only";

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type Msg = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string };
export type Piece = { text: string } | { calls: ToolCall[] };

const URL_ = "https://api.groq.com/openai/v1/chat/completions";
/** Dicoba berurutan: yang terbaik dulu, lalu pengganti kalau batas pemakaiannya habis. */
const MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const rest = new Map<string, number>();

export const hasAi = () => Boolean(process.env.GROQ_API_KEY);

async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let kept = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    kept += value;
    let i;
    while ((i = kept.indexOf("\n")) >= 0) {
      yield kept.slice(0, i).trim();
      kept = kept.slice(i + 1);
    }
  }
}

/** Satu putaran percakapan. Potongan teks dialirkan begitu datang, panggilan alat dikumpulkan sampai lengkap. */
export async function* chat(messages: Msg[], opt: { tools?: unknown[]; max?: number; temperature?: number; signal?: AbortSignal; think?: "low" | "medium" }): AsyncGenerator<Piece> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("tanpa kunci");
  let last: unknown = new Error("semua model sibuk");
  for (const model of MODELS) {
    if ((rest.get(model) ?? 0) > Date.now()) continue;
    let r: Response;
    try {
      r = await fetch(URL_, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model, messages, stream: true, temperature: opt.temperature ?? 0.3, max_completion_tokens: opt.max ?? 900,
          ...(model.startsWith("openai/") ? { reasoning_effort: opt.think ?? "low", include_reasoning: false } : { reasoning_effort: "none" }),
          ...(opt.tools ? { tools: opt.tools, tool_choice: "auto" } : {}),
        }),
        signal: opt.signal ? AbortSignal.any([opt.signal, AbortSignal.timeout(28_000)]) : AbortSignal.timeout(28_000),
        cache: "no-store",
      });
    } catch (e) {
      if (opt.signal?.aborted) throw e;
      last = e;
      continue;
    }
    if (!r.ok || !r.body) {
      const why = (await r.text().catch(() => "")).slice(0, 300);
      console.warn(`groq ${model} ${r.status}: ${why}`);
      if (r.status === 429) rest.set(model, Date.now() + Math.min(120, Number(r.headers.get("retry-after")) || 20) * 1000);
      last = new Error(`groq ${r.status}`);
      if (r.status === 401 || r.status === 403) break;
      continue;
    }
    const calls: ToolCall[] = [];
    let some = false;
    try {
      for await (const l of lines(r.body)) {
        if (!l.startsWith("data:")) continue;
        const d = l.slice(5).trim();
        if (d === "[DONE]") break;
        const j = JSON.parse(d) as { error?: { message: string }; choices?: { delta?: { content?: string | null; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[] };
        if (j.error) throw new Error(j.error.message);
        const delta = j.choices?.[0]?.delta;
        if (delta?.content) {
          some = true;
          yield { text: delta.content };
        }
        for (const c of delta?.tool_calls ?? []) {
          const at = (calls[c.index] ??= { id: c.id ?? `c${c.index}`, type: "function", function: { name: "", arguments: "" } });
          if (c.id) at.id = c.id;
          at.function.name += c.function?.name ?? "";
          at.function.arguments += c.function?.arguments ?? "";
        }
      }
    } catch (e) {
      // Kalau belum ada yang terkirim, model berikutnya masih boleh mencoba.
      if (some || opt.signal?.aborted) throw e;
      last = e;
      continue;
    }
    const full = calls.filter((c) => c?.function.name);
    if (full.length) yield { calls: full };
    if (some || full.length) return;
    last = new Error("jawaban kosong");
  }
  throw last;
}

/** Pembatas sederhana per alamat. Cukup untuk menahan pemakaian berlebihan di satu server. */
const seen = new Map<string, number[]>();
export function allow(req: Request, max = 12, per = 60_000): boolean {
  const who = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const now = Date.now(), hits = (seen.get(who) ?? []).filter((t) => now - t < per);
  if (hits.length >= max) return false;
  hits.push(now);
  if (seen.size > 5000) seen.clear();
  seen.set(who, hits);
  return true;
}

/** Tanda kutip sumber khas beberapa model tidak berarti apa-apa di sini. */
export const tidy = (s: string) => s.replace(/【[^】]*】/g, "").replace(/ ?— ?/g, ", ").replace(/\u202f|\u00a0/g, " ").replace(/\u2011/g, "-");
