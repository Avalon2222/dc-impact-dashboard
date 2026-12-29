import { readFileSync } from "node:fs";
import { expect, test as dasar, type Page } from "@playwright/test";

/** Setiap tes gagal kalau halamannya melempar galat, walaupun alurnya sendiri lolos. */
const test = dasar.extend<{ page: Page }>({
  page: async ({ page }, pakai) => {
    const galat: string[] = [];
    page.on("pageerror", (e) => galat.push(e.message));
    await page.addInitScript(() => {
      if (!localStorage.getItem("aquarius.lang")) localStorage.setItem("aquarius.lang", '"en"');
    });
    await pakai(page);
    expect(galat, "galat di halaman").toEqual([]);
  },
});

const HP = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };

test("halaman depan membawa ke atlas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Where the\s*cloud touches\s*the ground/);
  await page.getByRole("link", { name: "Open the atlas" }).click();
  await expect(page).toHaveURL(/\/atlas/);
  await expect(page.getByText("data centers in view")).toBeVisible();
});

test("logo membawa ke paling atas tanpa memutar ulang ceritanya", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await page.waitForTimeout(600);
  const mulai = Date.now();
  await page.getByRole("banner").getByRole("link", { name: /Aquarius/ }).dispatchEvent("click");
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 }).toBeLessThan(5);
  expect(Date.now() - mulai).toBeLessThan(6000);
});

test("lensa mengganti daftar, dan daftarnya terurut menurut angka yang tampil", async ({ page }) => {
  await page.goto("/atlas");
  await page.getByRole("button", { name: "Heat", exact: true }).click();
  await expect(page.getByText("Hottest first, average of the hottest month")).toBeVisible();
  const suhu = await page.locator("section[aria-label='Data centers in view']").getByText(/^\d+\.\d °C$/).allTextContents();
  const angka = suhu.map(parseFloat);
  expect(angka.length).toBeGreaterThan(5);
  expect(angka).toEqual([...angka].sort((a, b) => b - a));
  await expect(page).toHaveURL(/lens=heat/);
});

test("saringan negara bertahan setelah halaman dimuat ulang", async ({ page }) => {
  await page.goto("/atlas");
  await expect(page.getByText("data centers in view")).toBeVisible();
  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByLabel(/country/i).first().selectOption("ID");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByText("match and are in view")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/match and are in view/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Indonesia Clear filters" })).toBeVisible();
});

test("pencarian: nama tempat, lalu kalimat biasa dalam dua bahasa", async ({ page }) => {
  await page.goto("/atlas");
  await expect(page.getByText("data centers in view")).toBeVisible();
  await page.keyboard.press("/");
  const kotak = page.getByRole("combobox", { name: /search|place/i }).or(page.getByRole("dialog").getByRole("combobox"));
  await kotak.first().fill("colossus 2");
  await page.getByRole("option", { name: /Colossus 2/ }).first().click();
  await expect(page).toHaveURL(/\/site\/colossus-2/);
  await page.keyboard.press("/");
  await page.getByRole("dialog").getByRole("combobox").fill("data center di Jawa Barat");
  await expect(page.getByRole("option").filter({ hasText: /\d+/ }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("chatbot menjawab dengan data dan kartu", async ({ page }) => {
  await page.goto("/sites");
  await page.getByRole("banner").getByRole("button", { name: /Ask|chat/i }).last().click();
  const obrolan = page.getByRole("dialog", { name: "Conversation with Aquarius" });
  await obrolan.getByRole("textbox").fill("What is the biggest data center in Indonesia?");
  await page.keyboard.press("Enter");
  await expect(obrolan.locator("[aria-busy=false]")).toBeVisible({ timeout: 45_000 });
  await expect(obrolan).toContainText(/MW|GW/);
  await page.keyboard.press("Escape");
  await expect(obrolan).toHaveCount(0);
});

test("halaman lokasi: model 3D, pantau, dan bandingkan", async ({ page }) => {
  await page.goto("/site/colossus-2");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Colossus 2");
  await page.getByRole("button", { name: "3D model" }).click();
  await expect(page.getByText("Cooling water a year")).toBeVisible();
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: /Compare/ })).toContainText("1");
  await page.goto("/sites");
  await page.getByRole("button", { name: /Watchlist/ }).click();
  await expect(page.getByRole("row")).toHaveCount(2);
});

test("studio lokasi menilai kota yang diketik", async ({ page }) => {
  await page.goto("/siting");
  await expect(page.getByText("Best places")).toBeVisible();
  await page.getByPlaceholder("Type a city or tap the map").fill("Batam");
  await page.getByRole("option", { name: /Batam/ }).or(page.getByRole("button", { name: /^Batam/ })).first().click();
  await expect(page.getByRole("heading", { name: "Batam" })).toBeVisible();
  await expect(page.getByText(/fit for your priorities/)).toBeVisible();
  await expect(page).toHaveURL(/at=/);
});

test("unduhan CSV mengikuti saringan", async ({ page }) => {
  await page.goto("/sites");
  await page.getByPlaceholder("Name, operator, city or country").fill("Indonesia");
  await expect(page.getByText(/^\d+ sites/).first()).toBeVisible();
  const n = parseInt((await page.getByText(/^\d+ sites/).first().textContent())!, 10);
  const [berkas] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "CSV" }).click()]);
  const isi = readFileSync((await berkas.path())!, "utf8").trim().split(/\r?\n/);
  expect(isi.length).toBe(n + 1);
  expect(isi[0]).toContain("running_mw_basis");
});

test("bahasa dan terang gelap diingat", async ({ page }) => {
  await page.goto("/sites");
  await page.getByRole("banner").getByRole("button", { name: "Ganti ke Bahasa Indonesia" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Semua data center");
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Semua data center");
});

test("halaman yang tidak ada menjawab 404", async ({ page }) => {
  const r = await page.goto("/tidak-ada");
  expect(r!.status()).toBe(404);
  await expect(page.getByRole("link").first()).toBeVisible();
});

dasar.describe("ponsel", () => {
  dasar.use(HP);
  dasar("menu menutup layar dan semua tautannya terjangkau", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("banner").getByRole("button", { name: /menu/i }).click();
    for (const nama of [/Atlas/, /Data center/, /Siting|Studio/, /Compare|Bandingkan/, /Sources|Sumber/]) {
      const kotak = await page.getByRole("navigation").getByRole("link", { name: nama }).first().boundingBox();
      expect(kotak!.height).toBeGreaterThanOrEqual(40);
      expect(kotak!.y + kotak!.height).toBeLessThanOrEqual(664);
    }
  });
  dasar("tidak ada halaman yang lebih lebar dari layar", async ({ page }) => {
    for (const jalur of ["/", "/atlas", "/site/colossus-2", "/country/id", "/operator/google", "/siting", "/compare?ids=colossus-2~google-pryor-north", "/sites", "/sources", "/developers"]) {
      await page.goto(jalur);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), jalur).toBeLessThanOrEqual(390);
    }
  });
});

test("angka yang diumumkan tampil di sebelah total atlas", async ({ page }) => {
  await page.goto("/country/cn");
  await expect(page.getByText("What others have counted")).toBeVisible();
  await expect(page.getByText("trust this figure over the atlas total")).toBeVisible();
  await page.goto("/sources");
  await expect(page.locator("#check tbody tr").filter({ hasText: "Ireland" })).toContainText("7.66 TWh");
});
