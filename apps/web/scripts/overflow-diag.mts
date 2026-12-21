/**
 * One-off diagnostic: find elements wider than the viewport at 375px on /.
 */
import { chromium } from "@playwright/test";

const BASE =
  process.env.PLAYWRIGHT_BASE_URL ?? "https://opentrove-mcxgfevn9-natiniums-projects.vercel.app";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);

const widest = await page.evaluate(() => {
  const out: string[] = [];
  const vw = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll("*")) {
    const rect = el.getBoundingClientRect();
    if (rect.right > vw + 2 || rect.left < -2) {
      out.push(
        `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} right=${Math.round(rect.right)} left=${Math.round(rect.left)} w=${Math.round(rect.width)}`,
      );
      if (out.length > 15) break;
    }
  }
  return { vw, scrollW: document.documentElement.scrollWidth, out };
});
console.log("viewport:", widest.vw, "scrollWidth:", widest.scrollW);
for (const line of widest.out) console.log(line);
await browser.close();
