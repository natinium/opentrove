/**
 * One-off diagnostic: click the Elena demo button on the preview and log
 * the auth request/response + any toast. Run: pnpm exec tsx /tmp/auth-diag.mts
 */
import { chromium } from "@playwright/test";

const BASE =
  process.env.PLAYWRIGHT_BASE_URL ?? "https://opentrove-mcxgfevn9-natiniums-projects.vercel.app";

const browser = await chromium.launch();
const page = await browser.newPage();
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log("[console]", m.type(), m.text().slice(0, 200));
});
page.on("response", async (res) => {
  if (res.url().includes("/api/auth")) {
    console.log("[auth]", res.status(), res.request().method(), res.url().replace(BASE, ""));
    try {
      const body = await res.text();
      console.log("[auth body]", body.slice(0, 220));
    } catch {}
  }
});
await page.goto(`${BASE}/auth/sign-in`);
await page.waitForTimeout(1500);
console.log("[click] Elena (SF)");
await page.getByRole("button", { name: "Elena (SF)" }).click();
await page.waitForTimeout(6000);
console.log("[url]", page.url());
const toast = await page.locator("[data-sonner-toast]").allTextContents();
console.log("[toasts]", JSON.stringify(toast));
await browser.close();
