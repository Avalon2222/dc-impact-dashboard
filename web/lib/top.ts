import type { MouseEvent } from "react";

/** Dikirim tepat setelah halaman dilompatkan ke dekat puncaknya. */
export const TO_TOP = "aquarius:top";

/**
 * Tautan ke halaman yang sedang dibuka berarti "kembali ke atas". Dari bawah sekali, jaraknya dilompati
 * dengan memudar, lalu sisanya digulir halus, jadi tidak ada yang menunggu cerita diputar mundur.
 */
export function toTop(e: MouseEvent, path: string, href: string) {
  if (path !== href || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const near = calm ? 0 : Math.min(window.scrollY, window.innerHeight * 0.45);
  const jump = () => {
    window.scrollTo({ top: near, behavior: "instant" });
    window.dispatchEvent(new Event(TO_TOP));
  };
  const rest = () => near > 0 && window.scrollTo({ top: 0, behavior: "smooth" });
  if (window.scrollY <= window.innerHeight * 1.2 || calm || !document.startViewTransition) {
    jump();
    rest();
  } else void document.startViewTransition(jump).ready.then(rest, rest);
}
