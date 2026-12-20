# Store kit: Validko · internetové prípady (v1.0 item 6, preparation only)

Everything needed to prepare the store listings for the Microsoft Store (Windows), Google Play (Android) and the Apple
App Store (iOS / iPadOS), **after** the web release (docs/RELEASE.md, "After the web release: app stores").

**Who does what.** Roman / VALIDION create the developer accounts (as VALIDION, the publisher), verify the company,
hold and use every signing key, reserve the name, fill the consoles, upload and submit, each store with Roman's own go
(DECISIONS.md "Store release", not started). **Agents never** create store accounts, generate or hold signing keys,
upload, submit, or call a store service. Agents prepare: the store build, this kit, texts, the screenshot plan and
packaging notes.

> **Everything store-specific here was written from memory, not read off the store pages or consoles.** Sizes,
> character limits, category names, questionnaire wording and kids-programme rules change. At submission time the
> console and the current policy pages win; correct this file then.

Files:

- `README.md` (this file): the store build, kids-category rules, packaging route, what each console needs, open questions.
- `LISTING.md`: the Slovak store texts with character counts, age-rating answers, privacy-label answers, screenshot plan.

## 1. The store build (`npm run build:store`)

`npm run build:store` runs `vite build --mode store --outDir dist-store` (the mode loads `.env.store`, `VITE_STORE=1`)
and then `scripts/store-check.ts dist-store`. Same game, same content, same CSP as the web build, with two differences:

| | Web build (`npm run build`) | Store build (`npm run build:store`) |
|---|---|---|
| „Odoslať“ in the comment box | only when `VITE_FEEDBACK_ENDPOINT` is set | **never**: the endpoint is dropped even when the variable is set (src/config.ts `buildEndpoint`), so the send code, the honeypot and the endpoint URL are not in the bundle, and the CSP stays `connect-src 'self'` |
| „Kopírovať text“ | yes | yes (stays on the device, needs no gate) |
| „Poslať e-mailom“ | when `VITE_FEEDBACK_EMAIL` is set: an `<a href="mailto:…">`, opens at once | when `VITE_FEEDBACK_EMAIL` is set: a **button with no href**, opens the parental gate on every click; only a right answer opens the mail app (`location.assign` of the mailto: URL) |
| Privacy texts („O hre“, Zásady ochrany súkromia) | the `when_send` variant that matches the build | always the „Hra ju sama nikam neodošle.“ variant |

**Without `VITE_FEEDBACK_EMAIL` the store app is copy-only:** no „Poslať e-mailom“, so nothing in the app leads
outside it and the parental gate never appears. Set `VITE_FEEDBACK_EMAIL` for `npm run build:store` only if the store
app should offer the e-mail route (then the gate guards it).

**Choice made for the comment box:** keep it, without „Odoslať“. It is folded under „Formulár pre dospelých“, copying
keeps the text on the device, and the only way out (the adult's own mail app) is behind the parental gate. Hiding the
whole box would also have been kids-safe, but it would remove the only feedback route for teachers using the store
app; if a store reviewer objects to a free-text box in a kids app, hiding it is a one-line change in `About.tsx`.

**Outside links in the game.** There is exactly one way out: the comment box's e-mail. In the web build it is an
`<a href=mailtoUrl(…)>`; in the store build it is a button, so no href exists that a middle-click, context menu,
long-press or drag could open past the gate (sceptic and QA review). eslint allows `<a>` only in CommentBox.tsx and,
there, only one navigation, `location.assign(mailtoUrl(…))`; tests/unit/gate.test.ts fails if any other file under
`src/` gets an `href` or navigates. The help screen, „O hre“ and the legal
pages show web addresses **as plain text**, never links, in every build. Phone numbers (116 111, 112, 158, …) are also
plain text in every build, never `tel:` links (same test), so a child can always read and dial them; nothing about
the help lines is gated. If an outside link is ever added, it must go through `ParentalGate` in the store build.

**The parental gate** (src/engine/gate.ts, src/ui/ParentalGate.tsx): a modal dialog titled „Otázka pre dospelého“,
„Tento krok otvorí e-mail mimo hry. Najprv ho potvrdí dospelý.“, a note for the child („Toto je krok pre dospelého.
Požiadaj o pomoc dospelého, ktorému dôveruješ, alebo zvoľ „Zrušiť“ a hraj ďalej. Pomoc nájdeš vždy v časti „Kde nájsť
pomoc“.“), and a multiplication written in words, e.g. „Napíšte číslom, koľko je štrnásť krát sedem.“ (11–19 × 3–9).
It speaks to the adult with the formal vy, and to the child with ty. Labelled field, focused on open; an empty or
non-number answer asks „Napíšte výsledok číslom.“, a wrong number „Tento výsledok nesedí. Skúste to znova alebo
zvoľte „Zrušiť“.“, and the task stays; „Zrušiť“ and Escape close it (also when focus has left the dialog; the app's
own Escape handler then does nothing) and return focus to the button. No timer, no lock-out, no
exclamation marks. It is a speed bump in the sense the kids programmes ask for, not a security check: a 13-year-old
can solve it, which is why the outside link behind it is only the adult feedback e-mail.

**Checks.** `scripts/store-check.ts` fails the store build when any built file contains `workers.dev`, the Worker's
name `kancelaria-stopa-feedback`, the host of `FEEDBACK_ENDPOINT` / `VITE_FEEDBACK_ENDPOINT` when set, or the
honeypot field `stopa_hp`; when it uses `sendBeacon`, `XMLHttpRequest`, `WebSocket` or `EventSource`; when any
http(s):// host appears other than w3.org (SVG namespaces) and the help screen's plain-text addresses (content/help.yaml
`url`); when the CSP's `connect-src` is not exactly `'self'`; or when the gate is missing.
tests/unit/gate.test.ts covers the gate logic, the switches and the check; tests/e2e/store.spec.ts plays the store
build (built with an endpoint set on purpose): no „Odoslať“, no `a[href^="mailto:"]` before or after the gate, empty /
non-number / wrong answers keep the gate, the right answer opens the mail app once, Escape (also after Tab has left
the dialog) and „Zrušiť“ return focus without closing „O hre“, axe, no request to another origin.

## 2. Kids-category rules, summary (from memory; re-check each)

The audience is 9–15 (family track 9–11 with a parent, junior 11–12, teen 13–15), so most players are under 13.
Every store treats that as a children's app.

**Google Play, Families policy** (target audience includes under-13 → the Families rules apply):
- Target audience and content form: tick the age bands honestly (9–12 and 13–15; 13–15 alone would misstate the family and junior tracks).
- No ads (none). No collection of personal data from children; no device identifiers, location or contacts (none).
- Privacy policy URL required, also for apps that collect nothing.
- Any SDK must be on Google's Families self-certified list; the store build has no third-party SDK at all.
- Teacher-approved / "Kids" tab is a separate opt-in review; optional.
- Links out of the app in content for children should sit behind an adult check: the parental gate.

**Apple App Store, Kids category** (guideline 1.3 and the Kids section of 5.1.4, from memory):
- Choose one age band: 9–11 fits the family track, the junior track (11–12) only partly, and **misstates the teen track (13–15)**:
  Apple shows the band on the listing, so parents and teachers of 13–15-year-olds would read it as a children's app
  below their age. The age band cannot be changed easily later.
- No third-party analytics or advertising; no data sent off the device (store build: none).
- **Parental gate** before links out of the app, purchases or requests for permission: done for the one mailto:.
- Privacy policy required; App Privacy label "Data Not Collected".
- Alternative: list outside the Kids category with an age rating of 9+ (no Kids-category review, but no Kids badge).
  Trade-off for Roman: Kids 9–11 (Kids badge and review, teen track misstated) or a normal listing at 9+ with the
  description naming the three age ranges (honest for every track, no Kids badge). Roman decides.

**Microsoft Store:**
- No separate kids programme in the same sense; age rating through the IARC questionnaire in Partner Center.
- Policy 10.13 (from memory: apps for children under 13) asks for a privacy policy and no third-party ads or
  analytics without parental consent: met by the store build.
- The listing must not suggest an affiliation with any government body or school authority.

**All three:** no real brands in screenshots or texts (Red Line 1; fictional brands only, help organisations only as
text on the help screen and never in store images), no "certified", "approved by" or school-ministry claims.

## 3. Packaging route

The store package must contain **the store build**, not load the web site: the web site (hra.validion.sk) is the web
build, which has „Odoslať“ when the endpoint is set. So:

| Store | Route | Why |
|---|---|---|
| Google Play | **Capacitor** Android shell with `dist-store/` bundled (offline, no network) | A TWA (Bubblewrap) would load hra.validion.sk, i.e. the web build with „Odoslať“ and Chrome around it; not right for Families. |
| Apple App Store | **Capacitor** iOS shell with `dist-store/` bundled | Bundled, offline; a plain website wrapper risks the "minimum functionality" rejection anyway. Needs a Mac with Xcode. |
| Microsoft Store | **PWABuilder** (MSIX) from a hosted copy of the store build at its own path, e.g. `https://hra.validion.sk/app/` (scope `/app/`) | PWABuilder packages a live URL; it must be the store build's URL, not the web build's. The service worker then keeps it playable offline. |

Capacitor notes for later (agents prepare a `store/packaging/` folder when Roman says go; nothing there yet):
- The service worker is not needed inside a Capacitor shell (files are local); registering it is harmless but should be checked.
- `mailto:` from the WebView: Capacitor hands unknown schemes to the system on Android; on iOS check that the link opens Mail (it may need `@capacitor/app-launcher` or `@capacitor/browser`, which adds a native plugin, not network code). Re-test the gate → mail app in each wrapped build.
- Icons: `public/manifest.webmanifest` has SVG icons only. Stores need PNGs (Android adaptive icon, iOS 1024 × 1024 without alpha, Microsoft 300 × 300 store logo and tile sizes). Render them from `public/icon.svg` / `icon-maskable.svg` when packaging starts.
- Version: the store build reads `package.json` `version`; bump it for every store upload (Android `versionCode` and iOS build number are separate, increasing integers set in the shells).

Ideas reused from the Scam Atlas: Europe store kit (`../scam-atlas-europe/store/`): field-by-field console tables, the
"console wins" caveat, counted text blocks, the hosting caveat for privacy answers; adapted here to a bundled store
build, the kids categories and Slovak texts.

## 4. What each console needs (paste from LISTING.md)

### Microsoft Store (Partner Center)

| Field | Source |
|---|---|
| Product name (reserve) | LISTING §1 |
| Description | LISTING §4 |
| Short description | LISTING §3 |
| Product features | LISTING §5 |
| Search terms | LISTING §6 |
| Screenshots (desktop, 1920 × 1080) | LISTING §10 |
| Store logo 300 × 300, box art 1080 × 1080, poster 720 × 1080 | to render from `public/icon.svg` (not made yet) |
| Category | Education (LISTING §7) |
| Age rating (IARC) | LISTING §8 |
| Privacy | LISTING §9; privacy policy URL LISTING §11 |
| Price | Not free: price to be set by Roman (open question 8); no add-ons |

### Google Play (Play Console)

| Field | Source |
|---|---|
| App name (30) | LISTING §1 |
| Short description (80) | LISTING §2 |
| Full description (4000) | LISTING §4 |
| Icon 512 × 512, feature graphic 1024 × 500 | to render (not made yet) |
| Phone screenshots, 7" and 10" tablet screenshots | LISTING §10 |
| Category | Education; tags LISTING §6 |
| Target audience and content | LISTING §8 (Families) |
| Data safety | LISTING §9 |
| Content rating (IARC) | LISTING §8 |
| Ads | No ads |
| Contact e-mail, website, privacy policy | LISTING §11 |

### Apple App Store (App Store Connect)

| Field | Source |
|---|---|
| Name (30), Subtitle (30) | LISTING §1 |
| Promotional text (170) | LISTING §3 |
| Description (4000) | LISTING §4 |
| Keywords (100) | LISTING §6 |
| Screenshots iPhone 6.9", iPad 13" (if iPad is supported) | LISTING §10 |
| Category, Kids age band | LISTING §7, §8 |
| Age rating | LISTING §8 |
| App Privacy | LISTING §9 |
| Support URL, privacy policy URL, copyright | LISTING §11 |
| Price | Not free: price to be set by Roman (open question 8); no in-app purchases |

## 5. Open questions for Roman

1. **Store name.** Decided (Roman, 2026-12-12): „Validko · internetové prípady“; the manifest says the same (short name „Validko“). A trademark check of the name and the picture mark is still open.
2. **Apple: Kids category (9–11) or a normal listing with age rating 9+?** Kids is the better fit for 11–12, but the
   age band is hard to change later.
3. **Comment box in the store app:** keep it without „Odoslať“ (current choice) or hide it?
4. **Microsoft Store route:** host the store build at its own path for PWABuilder, or wait for a bundled route.
5. **Privacy policy URL** for the consoles: the legal pages live inside the game; the stores need a public URL. A
   static page on hra.validion.sk with the store variant of „Zásady ochrany súkromia“ (no „Odoslať“ paragraphs) is
   the simplest; the `[DOPLNIŤ` values are filled in (2026-11-30).
6. **Pilot texts.** Store uploads only after v1.0 (`PILOT = false`), so the store app never shows „Pilotná verzia“.
   content/about.yaml still has the line „Toto je pilotná verzia. Hru ešte vylepšujeme.“ as plain content; it has to
   go in the v1.0 switch (docs/RELEASE.md) before any store build is packaged.
7. **Store variants of other „O hre“ lines** (content/about.yaml, section `pripomienky` and `sukromie`). These are
   right for the web pilot but not for a store app, and need a store variant (like `when_send`, e.g. `when_store`)
   before packaging:
   - „Učiteľ alebo rodič môže pripomienku alebo chybu zapísať na tejto adrese.“ with the public
     `github.com/DALEOSyn/validion-kyberhra/issues` address and the note that the forms there are public: a public
     issue tracker reached from a kids app (even as plain text) is questionable for the Kids / Families reviews.
   - „Bez účtu GitHub môže učiteľ poslať pripomienku koordinátorovi pilotu od VALIDION.“: names a GitHub account and
     the pilot coordinator, neither of which fits a released store app.
   - „Pripomienku z rámčeka nižšie môžete aj skopírovať alebo poslať zo svojho vlastného e-mailu.“: in a copy-only store
     build (no `VITE_FEEDBACK_EMAIL`) there is no e-mail button.
   - „Postup sa ukladá len v tomto prehliadači na tomto zariadení.“: in an app shell there is no browser from the
     player's point of view; „len v tejto aplikácii na tomto zariadení“ (and the „Vymazať postup“ line) for stores.
8. **Store price (Roman, 2026-12-20: the store forms must no longer say „free“).** The price per store, or whether the store app is only for licensed schools, is still to be set. Until then, every price field says „not free“.
