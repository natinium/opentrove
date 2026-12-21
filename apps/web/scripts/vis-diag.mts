import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(process.env.BASE ?? "http://127.0.0.1:3111/", { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
const info = await page.evaluate(() => {
  return Array.from(document.querySelectorAll('[data-testid="hero-preview"]')).map((node) => {
    const el = node as HTMLElement;
    const style = getComputedStyle(el);
    const parent = el.parentElement as HTMLElement;
    return {
      visible: !!(el.offsetWidth || el.offsetHeight),
      display: style.display,
      parentHidden: parent ? getComputedStyle(parent).display : "?",
      parentAttrs: parent
        ? Array.from(parent.attributes).map((a) => `${a.name}=${a.value.slice(0, 40)}`)
        : [],
      inViewport: el.getBoundingClientRect().width > 0,
    };
  });
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
