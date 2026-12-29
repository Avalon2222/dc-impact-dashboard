import { defineConfig } from "@playwright/test";

const local = !process.env.BASE_URL;

/**
 * Alur utama di peramban sungguhan. Tanpa BASE_URL, hasil build lokal dijalankan dulu:
 *   npm run build && npm run e2e
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 2,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3100",
    trace: "off",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined },
    ignoreHTTPSErrors: Boolean(process.env.HTTPS_PROXY),
  },
  webServer: local ? { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: true } : undefined,
});
