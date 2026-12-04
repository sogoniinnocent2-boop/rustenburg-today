import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("evidence/final-public-transformation");
const mode = process.argv[2] === "after" ? "after" : "before";
const out = path.join(root, mode);
const mobile = path.join(root, "mobile");
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(mobile, { recursive: true });

const shots = [
  ["home-1440", "https://www.rustenburgtoday.co.za/en", 1440, 1100],
  ["news-1440", "https://www.rustenburgtoday.co.za/en/news", 1440, 1100],
  ["business-1440", "https://www.rustenburgtoday.co.za/en/business", 1440, 1100],
  ["events-1440", "https://www.rustenburgtoday.co.za/en/events", 1440, 1100],
  ["opportunities-1440", "https://www.rustenburgtoday.co.za/en/opportunities", 1440, 1100],
  ["calendar-1440", "https://www.rustenburgtoday.co.za/en/calendar", 1440, 1100],
  ["weekend-1440", "https://www.rustenburgtoday.co.za/en/weekend", 1440, 1100],
  ["submit-1440", "https://www.rustenburgtoday.co.za/en/submit", 1440, 1200],
  ["marketplace-1440", "https://www.rustenburgtoday.co.za/en/marketplace", 1440, 1100],
  ["property-1440", "https://www.rustenburgtoday.co.za/en/property", 1440, 1100],
  ["community-1440", "https://www.rustenburgtoday.co.za/en/community", 1440, 1100],
];

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const page = await browser.newPage();
for (const [name, url, w, h] of shots) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(700);
  const file = path.join(out, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log(mode, name, fs.statSync(file).size);
}
await page.setViewportSize({ width: 390, height: 844 });
await page.goto("https://www.rustenburgtoday.co.za/en", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(700);
const mobileHome = path.join(mobile, `${mode}-home-390.png`);
await page.screenshot({ path: mobileHome, fullPage: false });
console.log(mode, "mobile-home", fs.statSync(mobileHome).size);
await page.goto("https://www.rustenburgtoday.co.za/en/submit", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(700);
const mobileSubmit = path.join(mobile, `${mode}-submit-390.png`);
await page.screenshot({ path: mobileSubmit, fullPage: false });
console.log(mode, "mobile-submit", fs.statSync(mobileSubmit).size);
await browser.close();
console.log("done", mode);
