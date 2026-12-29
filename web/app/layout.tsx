import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell/Shell";
import { SITE_URL } from "@/lib/site";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Aquarius: where the cloud touches the ground", template: "%s | Aquarius" },
  description: "A living atlas of 3,700 data centers in 120 countries: how much power and water each one uses, what threatens it, and what is happening around it right now.",
  authors: [{ name: "Adam Mucoffa", url: "https://adammucoffa.com" }],
  creator: "Adam Mucoffa",
  openGraph: { type: "website", siteName: "Aquarius", locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e6eae6" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1213" },
  ],
};

// Tentukan siang atau malam sebelum halaman digambar, supaya tidak berkedip.
const boot = `(function(){try{var t=JSON.parse(localStorage.getItem("aquarius.theme")||'"auto"'),h=new Date().getHours();document.documentElement.dataset.light=t==="day"||t==="night"?t:(h>=6&&h<18?"day":"night");var l=JSON.parse(localStorage.getItem("aquarius.lang")||'"en"');if(l==="id")document.documentElement.lang="id"}catch(e){document.documentElement.dataset.light="night"}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-light="night" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/mona-sans-latin-standard-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
