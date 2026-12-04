const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
(async () => {
  const out = path.join("evidence", "visual-transform");
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const urls = [
    ["before-home-desktop", "https://www.rustenburgtoday.co.za/en"],
    ["before-news", "https://www.rustenburgtoday.co.za/en/news"],
    ["before-signin", "https://www.rustenburgtoday.co.za/en/auth/sign-in"],
    ["before-marketplace", "https://www.rustenburgtoday.co.za/en/marketplace"],
    ["before-events", "https://www.rustenburgtoday.co.za/en/events"],
  ];
  for (const [name, url] of urls) {
    await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, name + ".png"), fullPage: false });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("https://www.rustenburgtoday.co.za/en", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, "before-home-mobile.png"), fullPage: false });
  await browser.close();
  console.log("before screenshots ok");
})().catch((e) => { console.error(e); process.exit(1); });
