// Palette probe: does Ctrl+K open the ⌘K dialog on the dev preview?
import { chromium } from "@playwright/test";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "https://opentrove-web-git-dev-natinium.vercel.app";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => {
  if (m.type() === "error") console.log("console.error:", m.text().slice(0, 160));
});
page.on("pageerror", (e) => console.log("pageerror:", e.message.slice(0, 160)));

await page.goto(`${BASE}/auth/sign-in`);
await page.getByRole("button", { name: "Demo Admin" }).click();
await page.waitForURL((u) => !String(u).includes("/auth/"), { timeout: 30_000 });
await page.goto(`${BASE}/admin/moderation`);
await page.waitForTimeout(1500);

// Try the header trigger button first.
const trigger = page.getByRole("button", { name: /Open ops command palette/i });
console.log("trigger visible:", await trigger.isVisible().catch(() => false));
if (await trigger.isVisible().catch(() => false)) {
  await trigger.click();
  await page.waitForTimeout(800);
  console.log("after click, dialogs:", await page.locator("[role='dialog']").count());
  console.log("cmdk present:", await page.locator("[cmdk-root]").count());
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
}

// Now try the keyboard path.
await page.keyboard.press("Control+k");
await page.waitForTimeout(800);
console.log("after ctrl+k, dialogs:", await page.locator("[role='dialog']").count());
console.log("cmdk present:", await page.locator("[cmdk-root]").count());

// Try meta+k explicitly.
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await page.keyboard.press("Meta+k");
await page.waitForTimeout(800);
console.log("after meta+k, dialogs:", await page.locator("[role='dialog']").count());

await browser.close();
