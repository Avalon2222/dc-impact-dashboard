import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "Aquarius", short_name: "Aquarius", description: "A living atlas of the world's data centers.", start_url: "/atlas", display: "standalone", background_color: "#0b1213", theme_color: "#0b1213", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
