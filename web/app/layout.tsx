import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/mona-sans";

export const metadata: Metadata = {
  title: "Landfall",
  description: "Where the cloud touches the ground: a living atlas of the world's data centers.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#0B1213", color: "#E6ECE9", fontFamily: "'Mona Sans Variable', sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
