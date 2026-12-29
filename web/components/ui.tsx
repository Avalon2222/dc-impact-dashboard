"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Qty } from "@/lib/format";
import { useLang, useT, type Text } from "@/lib/i18n";
import type { LensId } from "@/lib/lenses";
import type { Site } from "@/lib/types";
import { lensValue, place } from "@/lib/value";
import css from "./ui.module.css";

/** Titik hijau = langsung, kotak = dilaporkan, belah ketupat = perkiraan. */
export function Src({ kind, title }: { kind: "live" | "reported" | "estimated"; title?: string }) {
  const t = useT();
  const name = kind === "live" ? t("Live", "Langsung") : kind === "reported" ? t("Reported", "Dilaporkan") : t("Estimated", "Perkiraan");
  return <span className="src" data-kind={kind} role="img" aria-label={title ?? name} title={title ?? name} />;
}

export function Figure({ label, q, src, sub, big }: { label: Text; q: Qty | null; src?: "live" | "reported" | "estimated"; sub?: ReactNode; big?: boolean }) {
  const t = useT();
  return (
    <div className={css.figure} data-big={big || undefined}>
      <span className={css.figLabel}>
        {src && <Src kind={src} />}
        {t(label)}
      </span>
      <strong className={css.figValue}>
        {q ? (
          <>
            {q.value}
            <small>{q.unit}</small>
          </>
        ) : (
          <span className="muted">{t("Not known", "Belum diketahui")}</span>
        )}
      </strong>
      {sub && <span className={css.figSub}>{sub}</span>}
    </div>
  );
}

export function SiteRow({ site, lens, onHover, right, n, bar }: { site: Site; lens: LensId; onHover?: (id: string | null) => void; right?: ReactNode; n?: number; bar?: number }) {
  const lang = useLang();
  const v = lensValue(site, lens, lang);
  return (
    <Link href={`/site/${site.id}`} prefetch={false} className={css.row} onMouseEnter={() => onHover?.(site.id)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(site.id)} onBlur={() => onHover?.(null)}>
      {n !== undefined && <span className={css.rowN}>{n}</span>}
      <span className={css.rowMain}>
        <span className={css.rowName}>{site.name}</span>
        <span className={css.rowSub}>{place(site, lang)}</span>
      </span>
      {right ?? (
        <span className={css.rowValue}>
          {v.text}
          <span className={css.rowBar}>
            <span style={{ width: `${Math.round((bar ?? v.t ?? 0) * 100)}%`, background: v.color ?? undefined }} />
          </span>
        </span>
      )}
    </Link>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={css.empty}>{children}</p>;
}

export function Loading({ lines = 4 }: { lines?: number }) {
  const t = useT();
  return (
    <div className={css.loading} role="status" aria-label={t("Loading", "Memuat")}>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} style={{ width: `${88 - ((i * 23) % 40)}%` }} />
      ))}
    </div>
  );
}
