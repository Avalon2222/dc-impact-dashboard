"use client";
import { useEffect, useRef, useState } from "react";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { Say } from "../ask/Say";
import { Chat } from "../icons";
import css from "./brief.module.css";

const kept = new Map<string, string>();

/** Analisis tertulis yang dibuat model AI dari data halaman ini. Baru ditulis ketika diminta. */
export function Brief({ q, title, what }: { q: string; title?: { en: string; id: string }; what?: { en: string; id: string } }) {
  const lang = useLang();
  return <Writer key={`${q}|${lang}`} q={q} lang={lang} title={title} what={what} />;
}

function Writer({ q, lang, title, what }: { q: string; lang: Lang; title?: { en: string; id: string }; what?: { en: string; id: string } }) {
  const t = useT();
  const url = `/api/brief?${q}&lang=${lang}`;
  const [text, setText] = useState(() => kept.get(url) ?? "");
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">(() => (kept.has(url) ? "done" : "idle"));
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const write = async () => {
    abort.current = new AbortController();
    setState("busy");
    setText("");
    try {
      const r = await fetch(url, { signal: abort.current.signal });
      if (!r.ok || !r.body) throw new Error(String(r.status));
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let all = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        all += value;
        setText(all);
      }
      if (!all.trim()) throw new Error("kosong");
      kept.set(url, all);
      setState("done");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setState("failed");
    }
  };

  return (
    <section className={css.brief} data-state={state} aria-live="polite" aria-busy={state === "busy"}>
      {state === "idle" || state === "failed" ? (
        <button type="button" onClick={write}>
          <Chat size={24} />
          <span>
            <strong>{t(title ?? { en: "Write me an analysis", id: "Tuliskan analisisnya" })}</strong>
            <small>{state === "failed" ? t("That did not work. Press to try again.", "Belum berhasil. Tekan untuk mencoba lagi.") : t(what ?? { en: "An AI reads the figures on this page and says what stands out.", id: "AI membaca angka di halaman ini lalu menulis apa yang penting." })}</small>
          </span>
        </button>
      ) : (
        <>
          <div className={css.text}>{text ? <Say text={text} /> : <p className="muted">{t("Reading the figures", "Membaca angkanya")}</p>}</div>
          {state === "done" && <p className={css.by}>{t("Written by an AI model from the figures on this page.", "Ditulis model AI dari angka di halaman ini.")}</p>}
        </>
      )}
    </section>
  );
}
