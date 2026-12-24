# Hosting: hra.validion.sk

The game moves from `https://daleosyn.github.io/validion-kyberhra/` to **`https://hra.validion.sk`** (Roman,
2026-11-29). It stays on GitHub Pages, deployed by `.github/workflows/pages.yml` (self-hosted runner) and, so the site updates while that runner is offline, by `.github/workflows/pages-hosted.yml` (GitHub-hosted, Roman 2026-12-20; the hosted checks before the build, but not the e2e, axe and offline tests, which need the self-hosted runner; same `pages` concurrency group; each workflow publishes only a commit that is still the head of main). Only the address changes. The build
keeps `base: './'`, so the same build works at both addresses, and there is no `CNAME` file (with an Actions
deploy, the custom domain is a repository setting). Agents never change DNS, Pages settings or the Cloudflare
account: Roman does steps 1 to 5.

Menu paths below were written from memory. Check them on the day: if GitHub's screens differ, GitHub wins.

**The repository is meant to be private (Roman, 2026-12-24).** GitHub Pages from a private repository needs a paid plan (GitHub Pro
for this personal account). If the plan lapses, GitHub takes the site down: renew it, or move the build to another
host first. The published site itself stays open to everyone.

## 1. Verify validion.sk for the GitHub account

This stops anyone else's GitHub repository from claiming a `*.validion.sk` name.

1. Signed in as `DALEOSyn`: profile picture → **Settings** → **Pages** → **Verified domains** → **Add a domain** →
   `validion.sk`.
2. GitHub shows a TXT record. Its name has the form `_github-pages-challenge-daleosyn` and its value is a code only
   GitHub knows. Copy both exactly.
3. Add it in the DNS zone of `validion.sk` (at the registrar or DNS host), then press **Verify**. Leave the record in
   place afterwards.

## 2. DNS record for the game

| Name (in the validion.sk zone) | Type | Value |
| --- | --- | --- |
| `hra` | CNAME | `daleosyn.github.io.` |

- The value is the account's Pages host only: no repository name, no `https://`.
- No A or AAAA records for `hra`. Do not create a wildcard record (`*.validion.sk`) pointing to GitHub; if one exists,
  remove it.
- If `validion.sk` has any CAA record, also add `validion.sk. CAA 0 issue "letsencrypt.org"`, so GitHub can issue the
  certificate. This allows Let's Encrypt for every name under validion.sk; a CAA record cannot sit next to the CNAME on
  `hra`, so the zone apex is the only place for it. With no CAA records at all, nothing is needed.
- Check: `dig +short CNAME hra.validion.sk` should print `daleosyn.github.io.`

## 3. Pages settings in this repository

`DALEOSyn/validion-kyberhra` → **Settings** → **Pages**:

1. Source stays **GitHub Actions**.
2. **Custom domain**: `hra.validion.sk` → **Save** → wait for "DNS check successful".
3. Tick **Enforce HTTPS** once the certificate is issued (usually minutes, at most about a day).

From then on GitHub redirects `daleosyn.github.io/validion-kyberhra/` to `hra.validion.sk` for new visitors, so links
already given to pilot schools keep working on devices that never opened the game. Devices that did open it are
different: see "Devices that already played" below.

## 4. Comment server

`server/feedback/wrangler.toml` already allows both origins (`https://daleosyn.github.io,https://hra.validion.sk`).
Redeploy the Worker once from the laptop, after this change is on `main`:

```
cd server/feedback
npx wrangler deploy
```

The same deploy also ships the case-insensitive IBAN redaction (already on `main`, not yet deployed). Keep the
github.io origin in the list: cached copies of the game on the old address still send comments from there.

## 5. Check the live game

1. Open `https://hra.validion.sk` in a private window: the start screen loads, the padlock shows a valid certificate.
2. In a private window, open `https://daleosyn.github.io/validion-kyberhra/`: it lands on `hra.validion.sk`.
3. Play one case offline after one visit (airplane mode): the game still works.
4. „O hre“ → „Otvoriť formulár pre dospelých“ → send a test comment: it arrives in `validion-kyberhra-feedback`.
   Delete the test issue afterwards.

Then tell the agents, so `docs/pilot/` and the teacher pack switch to the new address.

## Not part of this step

- Removing the pilot label and `noindex` is gate G-v1.0 (docs/DECISIONS.md), not the address change.

## Devices that already played

The game's service worker answers page loads from its own cache. A device that already opened the game at github.io
keeps showing that saved copy and never sees GitHub's redirect; its update check is redirected to another address and
fails, so it stays on the old build. Before a pilot lesson on such a device, clear the site data for
`daleosyn.github.io` in the browser settings, or open `hra.validion.sk` directly (and install it again from there if it
was installed). Pilot invitations give `hra.validion.sk` as the address once it is live.
