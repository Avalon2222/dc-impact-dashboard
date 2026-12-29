import core from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "public/vendor/**", "next-env.d.ts", "test-results/**"] },
  ...core,
  ...ts,
  {
    rules: {
      // Gambar tetap memakai <img>: ukurannya sudah dipotong sendiri.
      "@next/next/no-img-element": "off",
      // Ref yang diisi lewat fungsi `ref={tag("x")}` ikut terbaca sebagai akses saat render.
      "react-hooks/refs": "off",
      // Dipakai untuk membaca alamat halaman sekali sesudah terpasang.
      "react-hooks/set-state-in-effect": "off",
    },
  },
];

export default config;
