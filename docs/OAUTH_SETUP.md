# Google, Apple, and Facebook sign-in setup

Rustenburg Today uses server-side OAuth. Provider buttons are hidden until credentials exist (`googleConfigured` / `appleConfigured` / `facebookConfigured`). Never put client secrets in frontend code or Git.

## Exact environment variable names

Set these in the hosting environment (Railway) and locally in `.env`. Names must match exactly:

| Variable | Required for | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | all providers | Public site origin, e.g. `https://rustenburg.today` (no trailing slash) |
| `SESSION_SECRET` | sessions | Long random string for signed cookies |
| `GOOGLE_CLIENT_ID` | Google | OAuth client id |
| `GOOGLE_CLIENT_SECRET` | Google | OAuth client secret |
| `APPLE_CLIENT_ID` | Apple | Services ID / client id |
| `APPLE_TEAM_ID` | Apple | Apple Developer Team ID |
| `APPLE_KEY_ID` | Apple | Key id for the Sign in with Apple private key |
| `APPLE_PRIVATE_KEY` | Apple | `.p8` private key contents; write newlines as `\n` in env |
| `FACEBOOK_APP_ID` | Facebook | Meta app id |
| `FACEBOOK_APP_SECRET` | Facebook | Meta app secret |

Optional overrides (defaults derive from `NEXT_PUBLIC_SITE_URL`):

| Variable | Default |
| --- | --- |
| `GOOGLE_CALLBACK_URL` | `{SITE}/api/auth/google/callback` (optional override read by code) |
| `APPLE_CALLBACK_URL` | `{SITE}/api/auth/apple/callback` (optional override) |
| `FACEBOOK_CALLBACK_URL` | `{SITE}/api/auth/facebook/callback` (optional override) |

Callback URLs (register these in each provider console):

- Google: `{SITE}/api/auth/google/callback`
- Apple: `{SITE}/api/auth/apple/callback`
- Facebook: `{SITE}/api/auth/facebook/callback`

Local development defaults to `http://localhost:3000` when `NEXT_PUBLIC_SITE_URL` is unset.

## Google Cloud Console

1. Create an OAuth client (Web application) in Google Cloud Console.
2. Add authorised JavaScript origins: the production origin and `http://localhost:3000` for local work.
3. Add authorised redirect URIs for both environments using the Google callback path above.
4. Enable the OpenID Connect scopes used by the app: `openid`, `email`, `profile`.
5. Copy the client id and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. Do not commit them.
6. Publish the OAuth consent screen when moving beyond test users. Google may require verification for production use of sensitive scopes.

## Apple Developer (Sign in with Apple)

1. Create an App ID with Sign in with Apple enabled, plus a Services ID used as `APPLE_CLIENT_ID`.
2. Register the Apple callback URL as the return URL for that Services ID.
3. Create a Sign in with Apple key; note `APPLE_KEY_ID` and download the `.p8` file.
4. Set `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY` (paste `.p8` with `\n` for newlines).
5. Apple buttons stay hidden until all four Apple variables are present.
6. Apple uses `response_mode=form_post`; the app sets the state cookie with `SameSite=None; Secure` so the callback can validate CSRF.
7. Returning Apple sign-ins may omit email; the app matches the existing account on Apple `sub`. First-time users still need email (or finish-profile if placeholder).

## Meta Developer Console (Facebook Login)

1. Create a Meta app and add the Facebook Login product.
2. Set Valid OAuth Redirect URIs to the Facebook callback paths for production and local.
3. Request `email` and `public_profile`. Facebook may omit email; the app then asks the person to enter an email during account finish.
4. Copy App ID and App Secret into `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET`.
5. Complete Meta app review / business verification before public production login if Meta requires it for your use case.
6. Publish a privacy policy and terms URL that Meta can reach.

## Callback / state hardening

- Start routes set an httpOnly cookie (`rt_google_state` / `rt_apple_state` / `rt_facebook_state`) with a random nonce.
- Provider `state` is `locale.nonce`. Callbacks reject blank, multi-dot, or cookie-mismatched state.
- Linking uses a short-lived signed `rt_oauth_link` ticket after password confirmation.

## Account behaviour

- New Google, Apple, or Facebook sign-in creates one Rustenburg Today account, then sends the person to finish date of birth and terms (`/auth/google-profile`).
- Existing provider subject logs the person back into the same account.
- Matching email alone never merges accounts. The person must sign in with a password and link the provider from **Account → Security**.
- Linking requires password confirmation, then the real provider consent screen.
- Unlinking is blocked when it would remove the only remaining sign-in method and no password exists.

## Honest status without credentials

Without Google / Apple / Facebook credentials, auth and account UIs omit those provider buttons (email/password only). API start routes still redirect with a clear “not configured” notice if hit directly. Automated tests cover that closed state. Live end-to-end provider login remains **BLOCKED** until real credentials and provider approval exist.
