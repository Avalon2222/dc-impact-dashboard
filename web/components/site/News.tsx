"use client";
import { ago } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import type { NewsReply } from "@/lib/liveTypes";
import { Loading } from "../ui";
import css from "./site.module.css";

export function News({ q, name }: { q: string; name: string }) {
  const t = useT();
  const lang = useLang();
  const { data, error } = useLive<NewsReply>(`/api/live/news?${q}`, 1_800_000);
  const near = data?.items.filter((i) => i.about === "place" || i.about === "operator") ?? [];
  const list = (near.length >= 2 ? near : (data?.items ?? [])).slice(0, 5);
  return (
    <>
      {!data && !error && <Loading lines={4} />}
      {data && near.length < 2 && <p className={css.fine}>{t("No recent headline names this place, so these are the latest from the industry.", "Belum ada berita terbaru yang menyebut tempat ini, jadi ini kabar terakhir dari industrinya.")}</p>}
      <ul className={css.news}>
        {list.map((i) => (
          <li key={i.url}>
            <a href={i.url} target="_blank" rel="noreferrer">
              {i.title}
            </a>
            <span className="muted">
              {i.source}, {ago(i.time, lang)}
            </span>
          </li>
        ))}
      </ul>
      <p className={css.fine}>
        <a className="link" href={`https://news.google.com/search?q=${encodeURIComponent(`"${name}" data center`)}`} target="_blank" rel="noreferrer">
          {t("Search the web for more", "Cari kabar lain di web")}
        </a>
      </p>
    </>
  );
}
