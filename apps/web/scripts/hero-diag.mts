/**
 * One-off diagnostic: inspect the hero-preview duplication pattern in a
 * hydrated browser: count nodes, locate them, and check for skeletons.
 */
import { chromium } from "@playwright/test";

const BASE =
  process.env.PLAYWRIGHT_BASE_URL ?? "https://opentrove-nu0vtyaua-natiniums-projects.vercel.app";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(3000);

const info = await page.evaluate(() => {
  const nodes = document.querySelectorAll('[data-testid="hero-preview"]');
  const paths: string[] = [];
  for (const node of nodes) {
    const chain: string[] = [];
    let cur: Element | null = node;
    while (cur && cur !== document.body) {
      chain.unshift(
        `${cur.tagName.toLowerCase()}${cur.className ? "." + String(cur.className).split(" ")[0] : ""}`,
      );
      cur = cur.parentElement;
    }
    paths.push(chain.join(" > "));
  }
  return {
    count: nodes.length,
    paths,
    skeletons: document.querySelectorAll("main [aria-hidden='true']").length,
    mainChildren: Array.from(document.querySelector("main")?.children ?? []).map(
      (c) => `${c.tagName.toLowerCase()}.${String(c.className).slice(0, 40)}`,
    ),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
