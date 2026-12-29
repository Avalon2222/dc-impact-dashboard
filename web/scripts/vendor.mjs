// Pekerja peta harus berdiri sebagai berkas sendiri, jadi disalin dari paketnya sebelum dev dan build.
import { copyFileSync, mkdirSync } from "node:fs";
const out = new URL("../public/vendor/", import.meta.url);
mkdirSync(out, { recursive: true });
copyFileSync(new URL("../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url), new URL("maplibre-worker.mjs", out));
