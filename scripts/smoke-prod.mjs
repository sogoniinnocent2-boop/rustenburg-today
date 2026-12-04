const base = "https://www.rustenburgtoday.co.za";
const paths = ["/en/my", "/en/cart", "/en/admin", "/en/auth/sign-in", "/en", "/en/tickets", "/en/education"];

for (const path of paths) {
  const res = await fetch(base + path, { redirect: "manual", headers: { "user-agent": "rt-smoke" } });
  const text = await res.text();
  const title = (text.match(/<h1[^>]*>([^<]+)</) || [])[1] || null;
  console.log(
    JSON.stringify({
      path,
      status: res.status,
      location: res.headers.get("location"),
      title,
      welcomeBack: text.includes("Welcome Back"),
      signedInAs: text.includes("Signed in as"),
      signInForm: text.includes('name="email"') && text.includes("password"),
      adminDesk: text.includes("City desks") || text.includes("Payments readiness"),
    }),
  );
}

const health = await (await fetch(base + "/api/v1/health")).json();
const pay = await (await fetch(base + "/api/v1/payments/provider-status")).json();
console.log(JSON.stringify({ health, pay: pay?.data || pay }));
