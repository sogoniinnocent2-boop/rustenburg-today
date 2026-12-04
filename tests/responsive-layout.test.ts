import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const globalsCss = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const authCss = fs.readFileSync(path.join(root, "src/app/auth-surface.css"), "utf8");
const primaryNavSrc = fs.readFileSync(path.join(root, "src/components/primary-nav.tsx"), "utf8");
const probeSrc = fs.readFileSync(path.join(root, "scripts/responsive-route-probe.mjs"), "utf8");

test("globals clips horizontal overflow on html and body", () => {
  assert.match(globalsCss, /html\s*\{[\s\S]*?overflow-x:\s*clip/m);
  assert.match(globalsCss, /body\s*\{[\s\S]*?overflow-x:\s*clip/m);
});

test("public app frame and site bar guard width on small viewports", () => {
  assert.match(globalsCss, /\.app-frame\s*\{[\s\S]*?overflow-x:\s*clip/m);
  assert.match(globalsCss, /\.app-frame\s*\{[\s\S]*?max-width:\s*100%/m);
  assert.match(globalsCss, /\.site-bar\s*\{[\s\S]*?max-width:\s*100%/m);
});

test("auth surface and primary nav shell hooks exist", () => {
  assert.match(authCss, /\.rt-auth-page\b/);
  assert.match(authCss, /\.rt-auth-card\b/);
  assert.match(authCss, /\.rt-auth-card\s*\{[\s\S]*?max-width:\s*100%/m);
  assert.match(globalsCss, /\.site-bar\b/);
  assert.match(globalsCss, /\.bar-nav\b/);
  assert.match(primaryNavSrc, /export function PrimaryNav/);
  assert.match(primaryNavSrc, /className="bar-nav"/);
});

test("Wave 3 CSS hardens mega-menu, tables, dashboards, and forms", () => {
  assert.match(globalsCss, /\.table-scroll\b/);
  assert.match(globalsCss, /\.dashboard-scroll\b/);
  assert.match(globalsCss, /\.nav-mega-panel\b/);
  assert.match(globalsCss, /@media \(max-width:\s*899px\)[\s\S]*\.nav-mega-panel/m);
  assert.match(globalsCss, /@media \(max-width:\s*767px\)[\s\S]*\.nav-mega-panel/m);
  assert.match(globalsCss, /\.surface-dashboard[\s\S]*overflow-x:\s*clip/m);
  assert.match(globalsCss, /main form :where\(input, select, textarea, button\)[\s\S]*max-width:\s*100%/m);
  assert.match(authCss, /@media \(max-width:\s*767px\)[\s\S]*\.rt-auth-page[\s\S]*overflow-x:\s*clip/m);
});

test("responsive route probe covers public shells at 360/768/1280", () => {
  assert.match(probeSrc, /WIDTHS\s*=\s*\[360,\s*768,\s*1280\]/);
  assert.match(probeSrc, /"\/en\/auth\/sign-in"/);
  assert.match(probeSrc, /"\/en\/marketplace"/);
  assert.match(probeSrc, /unwrapped_table_risk|inline_fixed_width_/);
});
