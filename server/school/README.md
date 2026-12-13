# School edition gate (`server/school/`)

A Cloudflare Worker that serves the game's static build (`dist/`) only to devices that entered a valid **school access
code**. It is the access control for the school licence (`LICENSE-CONTENT.md`, `docs/legal/LICENCIA-SKOLA.md`). The
free home edition stays public at the game's normal address. **Deploying needs Roman's go-ahead:** creating the
Worker, its domain (for example `skola.validion.sk`) and its secrets is a gated step for Roman.

**Deployed 2026-12-13** (Roman's go-ahead) from 37397f6 by Claude Code (Remote Control) on Roman's laptop, under his Cloudflare sign-in, with wrangler 4.173.1, on the temporary
address `skola.daleosynergydemo.cc` (custom domain via `wrangler deploy --domain`), with one pilot licence
`pilot-2027` until 2028-08-31. Move to `skola.validion.sk` once the validion.sk zone is in Cloudflare: deploy again
with `--domain skola.validion.sk`, then remove the demo domain.

## What it does

1. Runs before every static file (`run_worker_first`). Without a valid cookie, a page load gets the code form
   (`/_skola`, Slovak, formal *vy*, for teachers) and every other file gets 401. No game file leaves without a cookie.
2. `POST /_skola/vstup` with `kod`: the code is normalised (upper case, no spaces or dashes), hashed with SHA-256 and
   compared with the licences in `SCHOOL_LICENCES`. A match whose licence has not ended sets the cookie and redirects to
   the game. Wrong code: 401. Ended licence: 401 with a note. After 10 wrong codes in 10 minutes from one client: 429.
   Right codes are not counted, so a whole class behind one school address can sign in. The limit is kept in memory
   per running Worker instance, best effort. Posts from another site (Origin header) get 403.
3. The cookie `vk_skola` holds only `licence-id.end-date.HMAC` (signed with `SESSION_SECRET`), `HttpOnly; Secure;
   SameSite=Lax`, and expires when the licence ends. Every request to the server re-checks the signature, the end date
   and that the licence is still listed, so removing a licence from `SCHOOL_LICENCES` stops new downloads at once.
   A device that has already cached the game keeps playing from its service-worker cache (cache-first), also after
   revocation or sign-out; the licence contract covers that.
4. `POST /_skola/odhlasit` clears the cookie. Nothing in the game links to it yet; a teacher button is a later step.
5. After the first visit the game's service worker keeps the game playable offline, as in the home edition. A device
   that already cached the game keeps working offline after the licence ends; the licence contract covers that.

## Privacy (Red Line 7)

Roman allowed this as the second exception to Red Line 7 on 2026-12-13, for the school address only (CLAUDE.md, docs/DECISIONS.md).

- Nothing about a child or a teacher is read or stored. The code names a licence, not a person; licence ids are short
  labels such as `zs-lipova-2027`, never names.
- No logs: `[observability] enabled = false`. The client IP is used only for the in-memory attempt limit, as a salted
  hash, and is never written anywhere. Do not turn on Workers Logs or Logpush.
- The cookie is strictly necessary for the licensed service, so no consent banner is needed. The privacy page
  (`content/legal.yaml`, „Čo zostáva v zariadení“) describes it; the lawyer checks that text before launch.

## Making a code

```
npx tsx scripts/school-code.ts zs-lipova-2027 2028-08-31
```

prints a 12-character code (`XXXX-XXXX-XXXX`, Crockford base32, no I, L, O, U) and the JSON entry with its hash. Send
the code to the school with the licence and do not keep it. Add the entry to the `SCHOOL_LICENCES` array:

```json
[{"id":"zs-lipova-2027","until":"2028-08-31","hash":"<64 hex>"}]
```

`until` is the last day of the licence, inclusive (31 August for a school year).

## Secrets

| Name | Meaning |
| --- | --- |
| `SESSION_SECRET` | Random, at least 32 characters (`openssl rand -base64 48`). Changing it signs everyone out. |
| `SCHOOL_LICENCES` | JSON array of licences as above. Set it as a secret, not a plain var, so the hashes stay private. |

Set both with `npx wrangler secret put <NAME>`. For local runs put them in `server/school/.dev.vars` (git-ignored).

## Build, check and run locally

```
npm run build                 # at the repo root: dist/
cd server/school
npm ci
npm run check                 # wrangler deploy --dry-run: bundles the Worker and reads dist/
npx wrangler dev              # http://localhost:8787, needs .dev.vars
```

Checked on 2026-12-13 with `wrangler dev` and Chromium: code form without a cookie, a right code opens the game, the
service worker takes control, and the game reloads offline. Unit tests: `tests/unit/school-gate.test.ts`.

`html_handling = "none"` matters: Cloudflare's default redirects `/index.html` to `/`, and the service worker cannot use
a redirected response for a page load (reloads fail). The Worker serves `/` as `/index.html` itself.

## Not done yet

- School-only material (new cases, teacher pack pages) is not in a separate build yet; today the school edition serves
  the same `dist/` as the home edition. When school-only content exists, build it into its own folder and point
  `[assets] directory` at it, so it never appears in the public build.
- Domain, DNS, Cloudflare project and secrets (Roman).
