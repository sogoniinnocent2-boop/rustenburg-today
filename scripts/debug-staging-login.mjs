import fs from "node:fs";

const secrets = Object.fromEntries(
  fs
    .readFileSync(".staging-secrets", "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1)];
    }),
);
const BASE = "https://rustenburg-today-staging-staging.up.railway.app";

async function attempt(label, mutate) {
  const form = new FormData();
  form.set("locale", "en");
  form.set("email", secrets.STAGING_ADMIN_EMAIL);
  form.set("password", secrets.STAGING_ADMIN_PASSWORD);
  form.set("next", "/account");
  mutate?.(form);
  const res = await fetch(`${BASE}/en/auth/sign-in`, {
    method: "POST",
    redirect: "manual",
    body: form,
    headers: { Accept: "text/html,application/xhtml+xml", "Content-Type": undefined },
  });
  // Remove mistaken content-type override — FormData sets multipart boundary.
  const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return {
    label,
    status: res.status,
    location: res.headers.get("location"),
    setCookieNames: cookies.map((c) => c.split(";")[0].split("=")[0]),
    hasRtSession: cookies.some((c) => c.startsWith("rt_session=")),
  };
}

const page = await fetch(`${BASE}/en/auth/sign-in`);
const html = await page.text();
const named = html.match(/name="(\$ACTION_[^"]+)"/);
const results = [];
results.push(await attempt("plain", null));
if (named?.[1]) {
  results.push(
    await attempt("with-action-input", (form) => {
      form.set(named[1], "");
    }),
  );
}
console.log(JSON.stringify({ emailLen: secrets.STAGING_ADMIN_EMAIL.length, passLen: secrets.STAGING_ADMIN_PASSWORD.length, results }, null, 2));
