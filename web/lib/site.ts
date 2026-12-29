export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://aquarius.adammucoffa.com";
export const REPO_URL = "https://github.com/Avalon2222/dc-impact-dashboard";
export const AUTHOR = { name: "Adam Mucoffa", url: "https://adammucoffa.com" };

/** Isi kartu tautan. Halaman yang punya gambar sendiri cukup memakai `own`. */
export const share = (title: string, description: string, url: string, own = false) => ({
  type: "website" as const, siteName: "Aquarius", locale: "en_US", title, description, url,
  ...(own ? {} : { images: [{ url: "/opengraph-image.jpg", width: 1200, height: 630 }] }),
});
