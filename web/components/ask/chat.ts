"use client";
import { create } from "zustand";
import type { AskEvent, Card, Turn } from "@/lib/ask";
import { useApp } from "@/lib/store";

export type Message = { role: "user"; text: string } | { role: "assistant"; text: string; cards: Card[]; step: string | null; by?: "ai" | "data"; next: string[]; failed?: boolean };
type State = { list: Message[]; busy: boolean; about?: string; ask: (q: string) => Promise<void>; stop: () => void; clear: () => void };

let abort: AbortController | null = null;
const KEEP = "aquarius.chat";

/** Percakapan yang sedang berjalan. Disimpan di tab ini saja, jadi tetap ada saat berpindah halaman. */
export const useChat = create<State>((set, get) => {
  const last = (f: (m: Extract<Message, { role: "assistant" }>) => Partial<Extract<Message, { role: "assistant" }>>) =>
    set((s) => ({ list: s.list.map((m, i) => (i === s.list.length - 1 && m.role === "assistant" ? { ...m, ...f(m) } : m)) }));
  return {
    list: [],
    busy: false,
    ask: async (q) => {
      const text = q.trim().slice(0, 800);
      if (!text || get().busy) return;
      const turns: Turn[] = [...get().list.map((m) => ({ role: m.role, content: m.text })).filter((m) => m.content), { role: "user", content: text }];
      set((s) => ({ busy: true, list: [...s.list, { role: "user", text }, { role: "assistant", text: "", cards: [], step: "", next: [] }] }));
      abort = new AbortController();
      const { lang, ask } = useApp.getState();
      try {
        const r = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: turns.slice(-7), lang, about: ask.about }), signal: abort.signal });
        if (!r.ok || !r.body) throw new Error(String(r.status));
        const reader = r.body.getReader(), dec = new TextDecoder();
        let kept = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          kept += dec.decode(value, { stream: true });
          const rows = kept.split("\n");
          kept = rows.pop() ?? "";
          for (const row of rows) {
            if (!row) continue;
            const e = JSON.parse(row) as AskEvent;
            if (e.t === "text") last((m) => ({ text: m.text + e.d, step: null }));
            else if (e.t === "step") last(() => ({ step: e.text }));
            else if (e.t === "card") last((m) => ({ cards: [...m.cards, e.card] }));
            else last(() => ({ step: null, by: e.by, next: e.next }));
          }
        }
        last((m) => ({ step: null, failed: !m.text && !m.cards.length }));
      } catch (e) {
        const stopped = e instanceof DOMException && e.name === "AbortError";
        last((m) => ({ step: null, failed: !stopped && !m.text }));
      }
      abort = null;
      set({ busy: false });
      try {
        sessionStorage.setItem(KEEP, JSON.stringify(get().list.slice(-20)));
      } catch {
        /* penyimpanan tab bisa dimatikan */
      }
    },
    stop: () => abort?.abort(),
    clear: () => {
      abort?.abort();
      set({ list: [], busy: false });
      try {
        sessionStorage.removeItem(KEEP);
      } catch {
        /* abaikan */
      }
    },
  };
});

export function restoreChat() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEEP) ?? "null") as Message[] | null;
    if (Array.isArray(v) && !useChat.getState().list.length) useChat.setState({ list: v });
  } catch {
    /* abaikan */
  }
}
