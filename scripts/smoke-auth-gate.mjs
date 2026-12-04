const paths = ["/en/my", "/en/cart", "/en/admin"];
for (const path of paths) {
  const res = await fetch("https://www.rustenburgtoday.co.za" + path, {
    redirect: "manual",
    headers: {
      "user-agent": "Mozilla/5.0 rt-smoke",
      accept: "text/html,application/xhtml+xml",
    },
  });
  const text = await res.text();
  console.log(
    JSON.stringify({
      path,
      status: res.status,
      location: res.headers.get("location"),
      nextRedirect: text.includes("NEXT_REDIRECT"),
      welcomeBack: text.includes("Welcome Back"),
      signedInAs: text.includes("Signed in as"),
    }),
  );
}

const signIn = await fetch("https://www.rustenburgtoday.co.za/en/auth/sign-in", {
  headers: { accept: "text/html", "user-agent": "rt-smoke" },
});
const html = await signIn.text();
console.log(
  JSON.stringify({
    path: "/en/auth/sign-in",
    status: signIn.status,
    welcomeBack: html.includes("Welcome Back"),
    animatedLogo: html.includes("rt-logo-stage") || html.includes("rt-logo-mark"),
    passwordToggle: html.includes("rt-password-toggle") || html.includes("Show"),
    providersLeak: /GOOGLE_CLIENT|APPLE_TEAM|FACEBOOK_APP_SECRET|not configured/i.test(html),
  }),
);

const health = await (await fetch("https://www.rustenburgtoday.co.za/api/v1/health")).json();
console.log(JSON.stringify({ health: health.data, deploymentProbe: "3aa6c12b" }));
