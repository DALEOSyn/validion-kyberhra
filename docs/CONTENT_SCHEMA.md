# CONTENT_SCHEMA — how to write a case

**Owner:** frontend-engineer · **For:** scenario-writer, fraud-researcher, game-designer · **Contract:** `src/content/schema.ts` (Zod).

Content is data. The engine knows nothing about specific cases: it plays whatever the YAML in `content/` describes.
`npm run validate`, `npm test` and `npm run build` all reject a file that does not match this schema, and
`npm run redline` rejects real brands, real domains, gendered player forms and exclamation marks in teaching text.

Design source: `docs/GDD.md` (mechanics §4) and `docs/CASE_SPECS.md` (the 8 cases). This file says how to type them.

## 1. File layout

```
content/
  tracks.yaml                  both tracks: theme, ranks (badges), cast, case order
  cases/junior/<id>.yaml       one file per case; file name = id
  cases/teen/<id>.yaml
  sources.yaml                 owned by fraud-researcher; every case cites ids from here
  help.yaml                    "Kde nájsť pomoc" (real organisations may be named only here, in sources.yaml, about.yaml and legal.yaml)
  about.yaml                   "O hre": what the game is, privacy, feedback for adults, help line (pilot build)
  legal.yaml                   pages for adults from "O hre": privacy notice, imprint, accessibility statement (§11c)
```

To add a case: write `content/cases/<track>/<id>.yaml`, then add the id to `cases:` of that track in `tracks.yaml`
(the position in that list is the case number, and `number:` in the file must match it). Nothing else.

## 2. General rules

- **ids** are lowercase kebab-case: `j2-kod-pre-kamarata`, `pass`, `call-old`.
- **Unknown keys are errors** (a typo such as `debreif:` fails), except in `sources.yaml`.
- Text is plain text. No HTML, no Markdown. Emojis are fine.
- Quote a value that contains `: ` (colon + space), a value with a comma inside `{ … }` flow style, or one that starts with `"`, `[`, `{`, `@`, `*` or `#`:
  `hint: "Stopa: časový tlak."`.
- Slovak, informal *ty*, no gendered forms about the player (Red Line 9), no exclamation marks in teaching text
  (Red Line 5). In-world text written *by* a named character may use that character's gender ("vraj som vyhrala").
- Domains end in `.example`, `.test` or `.invalid`. Handles with a dot (`@kvapka.desk`) look like domains to the
  linter: write `@kvapka_desk`. Phone numbers are masked (`+421 9XX XXX 123`). IBANs start `SK00`.

## 3. tracks.yaml

```yaml
tracks:
  - id: junior                 # junior | teen | telefon; listed in start-screen order
    title: Kancelária STOPA
    tagline: Detektívny klub · Lipovec
    age: 11 – 12 rokov
    start_here: Začni tu   # optional pill above the title on the start card (the family track uses it)
    start:                     # start-screen copy (redesign C, 2026-12-20)
      cast_line: Mira, Lea a Fúzik čakajú v kancelárii   # beside the drawn cast portraits; present tense, no pressure
      open: Otvoriť prípad č. {n}        # main button while nothing is closed; {n} = number of the next item
      continue: Pokračovať prípadom č. {n}   # once some items are closed (closed items are saved, not half-played ones)
      again: Prejsť prípady znova        # when every item is closed
    theme: junior              # junior (warm comic) | teen (dark investigation desk)
    intro: >-                  # sticky note on the case list
      V meste niekto rozposiela falošné výhry ...
    placeholder: false         # true shows a PLACEHOLDER banner
    planned_cases: 4           # empty "pribudne" slots up to this number
    rank_label: Lupa           # HUD chip, and the debrief line „Nový <rank_label>: …“
    rank_new: Nová lupa        # optional: that debrief line when „Nový …“ does not fit the gender of the label
    ranks:                     # badges, rising min_stars, one must be 0 (GDD §7)
      - { min_stars: 0, name: Papierová lupa }
      - { min_stars: 3, name: Bronzová lupa }
    footer: Hra Kryštálovo, aplikácia Bzuk ... sú vymyslené.
    cast:                      # every `speaker:` in this track's cases must be a cast id
      - id: mira
        name: Mira
        role: vedúca kancelárie          # optional, shown as "Mira, vedúca kancelárie"
        avatar: { kind: person, skin: "#e2b896", hair: "#3b2a6b", hair_style: short, band: "#2a7d74" }
        # kind: person | dog | unknown ; hair_style: short | long | bun | none ; band: optional headband colour
    cases:                     # order = case numbers; next case unlocks when the previous one is closed
      - j1-drak-zadarmo
    school:                    # optional: the teacher screen and lesson links (§15)
      link: stopa              # the track's name in `#hodina=stopa-2`, lowercase letters only, unique
      grades: 5. a 6. ročník   # from docs/ucitel/PLAN-*.md; no curriculum claim
      lessons:                 # each 45-minute lesson; together every case once, in track order
        - [j1-drak-zadarmo, j2-kod-pre-kamarata]
        - [j3-zamok-na-ucte, j4-kriciaca-obrazovka]
    completion:                # required: the end of the track (§3a)
      stamp: Kancelária STOPA · Všetky prípady uzavreté
      badge: Odznak STOPA
      badge_note: Na odznak stačí uzavrieť všetky štyri prípady. Na počte hviezd nezáleží.   # optional
      done: Všetky štyri prípady sú uzavreté.
      card: Kancelária STOPA zostáva otvorená. Ukáž svoje stopy doma alebo kamarátovi.
      rules_title: Štyri pravidlá STOPY
      if_it_happened: Toto sa môže stať komukoľvek. Ak sa ti niečo z toho už stalo, povedz to dospelému, ...
      button: Záverečná karta a odznak   # default
```

## 3a. Track completion

A track is **complete** when every case in `cases:` is closed (any stars) and `planned_cases` is not larger than the
list (GDD §7). It is worked out from the saved case progress (`isTrackComplete` in `src/engine/progress.ts`); there is
no storage key of its own, and „Vymazať postup“ clears it with the stars.

Once complete, the track screen shows `badge` · `done` and the `button`, and the last case's arc scene (§10) shows the
`button` too (on its debrief when it has no arc scene). Only the last case offers it: replaying an earlier case of a
completed track ends as usual. The button opens the **completion screen**
(`src/ui/CompletionScreen.tsx`), in this order: `stamp` (heading, takes focus), `done`, the badge (a magnifier on
the junior theme, a microphone on the teen theme) with `badge_note`, the final
`card`, `rules_title` with **each case's `debrief.rule` in track order**, „Ak sa to už stalo“ with `if_it_happened`, a
„Späť na prípady“ button and the help line (116 111).

- Do not write the rules here or in an arc scene: the screen takes them from the debriefs, so a rule is written once.
  The validator fails when a case rule appears in the completion block or in any arc scene of the track. It
  compares exact text only (case and spaces ignored), so a reworded rule slips through: reviewers still read for it.
- `if_it_happened` is one short pointer, not a list: „Toto sa môže stať komukoľvek.“, tell a trusted adult (the
  validator needs the exact phrase „dospelému, ktorému dôveruješ“), one fixing step, and where help is („pod tlačidlom Pomoc“).
- The whole block is teaching text: no exclamation marks.

## 4. A case file, field by field

| Field | Required | Meaning |
|---|---|---|
| `id`, `track`, `number` | yes | id = file name; `number` = position in `tracks.yaml` |
| `title`, `summary` | yes | case card on the list |
| `placeholder` | no | `true` shows a PLACEHOLDER banner |
| `risk` | no | list of `money`, `threat`, `stranger`. When set, the decision or verify step needs a `best` or `ok` option with `tells_adult: true` (Red Line 8); the validator checks it |
| `recall` | no | „Pamätáš si?“ question before the brief (§4a) |
| `sources` | yes, ≥ 1 | ids from `sources.yaml`; at least one must be SK or EU and tier 1–3 (Red Line 6) |
| `intro` | yes | `stamp` (optional heading), `lines` (dialogue), `button` (default „Vziať lupu“) |
| `evidence` | yes, 1–3 | the artefacts to scan (§5) |
| `scan` | yes | `min_clues` (button appears), `prompt` (first tip text), `button`; optional `tip` (question added to the Tip hint, e.g. „Čo od teba chcú a kto to píše?“) and `pre_found` (clue ids already marked as found: the worked example explained in the brief) |
| `decision` | yes | 3–4 options, exactly one `best` (§6) |
| `verify` | no | teen "how to verify" step; same shape as `decision`; wrong picks may be retried, the first pick scores |
| `trust_or_trap` | one of these two | quick round (§7) |
| `lock_up` | one of these two | ordered-steps drill (§8) |
| `debrief` | yes | the closed case file (§9) |
| `arc_scene` | no | story scene after the debrief, for the last case of a track (§10) |
| `stars` | yes, 1–3 | one star per rule (§11) |

Stage order: [recall] → intro → scan → decision → its consequence → [verify → feedback] → [trust_or_trap] → [lock_up] → debrief → [arc_scene] → [completion screen, after the last case once the track is complete (§3a)].

**Dialogue line:** `{ speaker: <cast id>, text: ... }`.

## 4a. recall (optional, „Pamätáš si?“)

One unscored retrieval question about the rule of an earlier case (GDD §4, PSYCHOLOGY C13), shown before the brief.
The player picks one option, sees „Správne.“ or „Tentoraz nie.“ plus `feedback`, then goes on. No stars depend on it.
Once a case has a recall, cut the restated rule from its `intro.lines`.

```yaml
recall:
  title: Pamätáš si?                      # default
  question: Pamätáš si pravidlo z minulého prípadu? Vyber koniec vety. „Keď ti niekto sľúbi výhru za prihlásenie, …“
  options:                                # 2–3, exactly one correct: true
    - { id: open-direct, text: "tak neklikaj a otvor hru priamo.", correct: true }
    - { id: ask-sender, text: "tak sa toho účtu opýtaj, či je to pravda." }
    - { id: hurry, text: "tak sa prihlás rýchlo, kým výhra platí." }
  feedback: Keď ti niekto sľúbi výhru za prihlásenie, tak neklikaj a otvor hru priamo.   # say the full rule
  button: Ďalej                           # default
```

Teen prompt suggestion (PSYCHOLOGY finding 7): „Z minulého spisu. Ako pokračuje pravidlo?“

## 5. Evidence

```yaml
evidence:
  - kind: chat          # chat | sms | email | profile | webpage | popup | call
    label: Dôkaz A · Leina správa    # stamp above the artefact
    header: BZUK · súkromná správa   # bar on top (app, inbox, browser, caller)
    meta: "19:41"                    # optional, right side of the bar
    aria_label: Správa v aplikácii Bzuk   # screen-reader name
    lines:
      - "A plain line can be just a string."
      - style: sender       # body (default) | sender | subject | meta | link | address | button | title
        speaker: Dax        # optional label before the line (calls, group chats)
        segments:
          - text: Krystalovo_Oficial_Team          # a CLUE: counts, highlights, shows its hint
            clue:
              id: sender
              hint: "Stopa: neznámy účet. ..."
          - " · nový kontakt"                       # PLAIN text (a bare string)
          - text: GRATULUJEME 🎉                   # a DECOY: shows its hint, never counts as a clue
            decoy: Toto samo osebe stopa nie je. ...
```

- Clue ids are unique within a case. `scan.min_clues` ≤ number of clues.
- Segments on one line join directly: put the spaces inside the text (`" "` is a valid plain segment).
- `kind` changes only the frame (bubble, mail, browser, pop-up, transcript font). Use `style: address` for a URL bar,
  `style: button` for a fake button (it is never clickable as a button, only tappable as a clue/decoy if you make it one).
- Images are not supported yet. Describe them as text, e.g. a decoy `"[fotka: mladý muž pri aute]"`.
- The scan has a **Tip** button: it names the artefact that still holds an unfound clue. No content needed.
- Decoy taps are counted (each decoy once) for the `clues` star rule in both tracks (§11).
- On a phone the meter, the hint and the buttons stay in a bar at the bottom of the screen; keep hints to one or two
  short sentences so the bar stays small.

## 6. Decision and verify

```yaml
decision:
  title: Čo poradíš klientke?        # stage heading
  prompt:                            # optional dialogue above the options
    - { speaker: lea, text: tak čo mám spraviť? }
  next_button: "Rýchly výcvik: Dôvera alebo pasca"   # optional; button on the consequence screen
  options:                           # 3–4, exactly one best; the YAML order is not the display order
    - id: click
      text: Kliknúť na odkaz a rýchlo sa prihlásiť.  # infinitive or imperative
      outcome: bad                   # best | ok | bad
      label: Účet je preč            # headline of the consequence
      consequence: Stránka vyzerá ako Kryštálovo ...   # teen: shown as "Hneď:" when `later` is set
      later: O dva dni banka účet zablokuje.          # optional second beat, "Neskôr:" (teen chained consequence)
      calm: "Toto sa môže stať komukoľvek. Ďalší krok: otvoriť hru priamo a zmeniť heslo."
```

**Option order (Roman, 2026-12-17, plan package 1).** The order of options in YAML is **not** the order on screen.
The game shuffles the options of every decision, verify, recall, choice beat, PIN beat and teach question with a seed
made of the case or episode id, the step and how many times the case was finished: on the first play a whole class sees
the same order (the projector vote), and every replay shows a new one. Where the best or correct option first appears
is worked out from the track's content, not chance: taking every answered step of the track in play order, it cycles
through the slots, never sits in the same slot three steps in a row and is last in at most half the steps (a unit test
checks every track). On each replay it moves one slot on. Letters A–D follow the displayed order. So the
best option must not stand out by length or wording: `npm run validate` prints a **warning** when the best or correct
option is more than 1.5× the average length of the others. An option with `tells_adult: true` must be a valid,
rewarded choice: never `outcome: bad`, never a wrong teach answer (Red Line 8; the validator fails on it).

`verify` has the same shape. In verify, a non-`best` pick shows its consequence and a „Vybrať iný spôsob overenia“
button; the player picks again until `best`. Write wrong-channel `calm` lines as a short nudge („Overuje sa inou cestou.“).

## 7. trust_or_trap

```yaml
trust_or_trap:
  title: Výcvik · Dôvera alebo pasca        # default
  start_button: "Rýchly výcvik: Dôvera alebo pasca"   # default; used by the button before the round
  trust_label: Dôvera                        # default; teen may use "Bezpečné"
  trap_label: Pasca                          # default
  prompt: Je to v poriadku, alebo je to pasca?   # default; the question under each unanswered card (J3: „Dobrý zámok, alebo slabé miesto?“)
  items:                                     # 3–8; must include both answers (GDD: 2–3 of each in 5)
    - source: Bzuk · kamarát Tomáš
      text: čau, prišiel ti teraz SMS kód? ...
      answer: trap                           # trust | trap
      why: Kód zo SMS je kľúč k tvojmu účtu. ...
```

## 8. lock_up (GDD M4a)

The player taps cards into slots 1..n. List `steps` **in the right order**. Steps with the same `rank` are
interchangeable. A step tapped too early, or a distractor, counts one error and shows a hint; the player cannot fail.
After 3 errors on one slot the game highlights a right card.

```yaml
lock_up:
  title: Oto už povedal áno
  prompt: V akom poradí to má riešiť?
  steps:                               # 3–6, in order
    - { id: stop, text: "Prestať: Daxovi už nič neposielať.", rank: 1 }
    - { id: tell-adult, text: Ešte dnes to povedať dospelému., rank: 2, hint: Najprv treba prestať. }
    - { id: police, text: S dospelým to oznámiť polícii., rank: 3 }
    - { id: report, text: Nahlásiť profil a varovať kamarátov., rank: 3 }   # same rank: either order
  distractors:                         # 0–2
    - { id: delete-chat, text: Zmazať chat., hint: Chat nemaž. Je to dôkaz. }
  wrong_order_hint: Ešte nie. Tento krok príde neskôr.   # default for steps without their own hint
  correct: Presne tak. Najprv zastaviť, potom dospelý.   # shown when every step is placed
```

`rank` is optional; without it a step gets its list position (all different, so a strict order).
The passphrase builder (GDD M4b, J3) is **not built yet**; ask the frontend-engineer before writing J3's part 1.

## 9. debrief

```yaml
debrief:
  rule: Ak ti správa sľúbi výhru za prihlásenie, neklikaj. ...   # the one rule (≤ 25 words)
  clues:                         # 1–6. With `clue:` the line is listed under "Prehliadnuté stopy" if not found
    - text: Výhra zadarmo od účtu, ktorý nepoznáš.
      clue: prize
    - Plain lines are always listed.
  note: Optional extra paragraph (e.g. the legal sentence in T1).
  if_it_happened:                # 1–6 numbered steps, "Ak sa to už stalo"; include telling a trusted adult
    - Otvor hru vlastnou cestou a hneď zmeň heslo.
  story_clue:
    title: Stopa k Tieňovi č. 1  # teen: "Do spisu: 1"
    text: Správu podpísal malý drak 🐉. Kto za ním stojí?
  calm: ...                      # default „Toto sa môže stať komukoľvek. Dôležité je vedieť, čo urobiť ďalej.“
                                 # shown only when the decision was not best
  next_teaser: Prípad č. 2 ... pribudne v ďalšej verzii.   # optional
```

The debrief is shown as four short pages, each scannable on a phone (PSYCHOLOGY C3):
1. **Pravidlo:** the stars, the „UZAVRETÉ“ stamp, `rule`, `note`, the „Nová lupa: …“ line (`rank_new`) and, when the decision was
   not best, `calm`;
2. **Stopy:** found clues and „Prehliadnuté stopy“;
3. **Ak sa to už stalo:** `if_it_happened` and the help line (first entry of `help.yaml`);
4. **Stopa v príbehu:** `story_clue`, the star checklist (labels from §11), `next_teaser`, the help line and the buttons.

`note` therefore sits next to the rule: keep it to one or two sentences.

## 10. arc_scene (optional)

```yaml
arc_scene:
  button: Záver príbehu            # default „Pokračovať v príbehu“; shown on the debrief
  stamp: Záver príbehu · Kto je Dax?
  lines:
    - { speaker: sara, text: Spomaľ. Over si to inou cestou. Povedz to niekomu. }
  closing: Optional sticky note under the dialogue.
```

The arc scene tells the story ending only. When the track is complete it ends with the `completion.button` (§3a),
which leads to the completion screen with the badge, the four rules and the final card; do not put the rules or the
final card in `closing`.

## 11. stars (1–3 rules, one star each)

| Rule | Fields | Star when |
|---|---|---|
| `clues` | `min`, optional `max_decoys` | at least `min` clues found and at most `max_decoys` different decoys tapped. Without `max_decoys` the limit is half the case's decoys, rounded down, at least 1, so tapping everything never earns the star (QA L1). Write the label to match, e.g. „Nájsť aspoň 4 stopy, nie všetko naraz“ |
| `decision_best` | | the decision was `best` |
| `verify_best` | | the first verify pick was `best` |
| `decision_and_verify_best` | | both of the above, as one star |
| `trust_or_trap` | `min` | at least `min` quick-round answers right |
| `lock_up` | `max_errors` (default 1) | lock-up finished with at most that many errors |

Every rule may have a `label` (shown in the debrief checklist); otherwise a default label is used. When the clue star
is missed because of decoys, the checklist adds „Označené neutrálne detaily: n, najviac m.“

## 11a. help.yaml: contacts and topic cards

`help.yaml` has `title`, `intro`, `trusted_adult`, optional `topics_title` (default „Keď ide o niečo ťažké“) and
`entries`. An entry is a **contact** (`id`, `name`, `text`, optional `phone`, `url`, `url_label`) or, with `topic`,
a **topic card** for things that are never played as cases (Red Line 8: sextortion, grooming, cyberbullying,
self-harm).

- The **first entry must be the Linka detskej istoty contact, phone 116 111**: the debrief help line shows it. The
  validator fails otherwise.
- `topic` is a free kebab-case id (e.g. `vydieranie`, `kybersikana`, `grooming`). Topic cards are listed after the
  contacts under `topics_title`, in the same calm colours; `trusted_adult` is repeated under each.
- Every topic card must point to 116 111: in its `phone`, in its `text`, or through `contacts`.
- `contacts` (topic cards only) lists contact ids shown as „Kam sa obrátiť: …“.

```yaml
  - id: vydieranie
    topic: vydieranie
    name: Niekto ťa vydiera fotkou alebo videom
    text: Nie je to tvoja chyba. Neplať a nič ďalšie neposielaj.
    contacts: [linka-detskej-istoty, policia]
```

## 11b. about.yaml: the „O hre“ screen

Opened from the start screen (the quiet „O hre“ button next to „Pomoc“); it closes with „Späť do hry“ or Escape,
like the help screen. Fields:

- `title` (shown as the screen heading) and `help_line` (closing note). The validator requires `help_line` to name
  **116 111** (Red Line 8).
- `sections`: one or more `{ id, heading, text, address?, address_note? }`. `text` is a list of short paragraphs.
  `id`s are unique. A paragraph may be written as `{ text, when_send: true|false }`: it shows only in builds with
  „Odoslať“ (`VITE_FEEDBACK_ENDPOINT` set, `true`) or only in builds without it (`false`), so the privacy text is
  true in every build. The validator requires every section to keep at least one paragraph in both kinds of build.
- `address` is shown as **plain text, never a link** (same rule as help addresses). Write it without a scheme
  (`github.com/owner/repo/issues`, not `https://…`); the validator rejects a scheme. `address_note` (e.g. „the forms
  there are public, so no names“) needs an `address`.
- `comment_box: true` (at most one section) shows the comment box for adults at the end of the section
  (`src/ui/CommentBox.tsx`, words in `src/feedback/comment.ts`): a warning (no names or personal details about
  children), a note for a child who lands there (116 111, tell a trusted adult), who is writing („Zo školy“, „Z rodiny“,
  „Odborná verejnosť“, „Iné“), case, optional rating 1–5, a comment of at most 500 characters. The draft stays in
  memory while the page is open (closing „O hre“ keeps it) and is never stored. The child note and the warning stay
  visible; the form itself is folded behind „Otvoriť formulár pre dospelých“ (`<details>`). „Kopírovať text“ copies the comment in issue-form shape
  (`### Kto píše` / `### Prípad` / `### Hodnotenie` / `### Pripomienka`), and, only when the build sets
  `VITE_FEEDBACK_EMAIL`, „Poslať e-mailom“ is a `mailto:` link (subject „Pripomienka k hre <version>“) that opens the
  adult's own mail app. A maintainer pastes the text into an issue labelled `spatna-vazba` + `hra`; the exporter
  parses it as kind `hra`. That link is the only `mailto:` and the only `<a>` in the game (eslint exception for that
  one file, which allows only an `<a>` whose href is `mailtoUrl(...)`). The CSP is the same with or without the address.
  Only when the build sets `VITE_FEEDBACK_ENDPOINT`, „Odoslať“ posts the comment (`src/feedback/send.ts`, the only file
  allowed to use `fetch`; JSON `{v, app_version, role, case, rating, text, hp}`, no cookies, no referrer, 10 s
  timeout) to `server/feedback/`, and the CSP `connect-src` adds only that origin. A hidden honeypot field goes with
  it. Without the endpoint there is no „Odoslať“ and the send code is not in the bundle. Nothing about the child is
  sent (Red Line 7 as narrowed on 2026-11-26). See docs/FEEDBACK.md.

Like `help.yaml` and `sources.yaml`, `about.yaml` may name real organisations (VALIDION, GitHub, Linka detskej
istoty) and real addresses: the domains, denylist and phone rules skip it. The gender and IBAN rules still apply, and
the exclamation-mark rule applies to **every** value in the file (it is all explanation to the player).

```yaml
title: O hre
sections:
  - id: sukromie
    heading: Tvoje súkromie
    text:
      - Hra o tebe nič nikam neodosiela.
  - id: pripomienky
    heading: "Pre dospelých: pripomienky a chyby"
    text:
      - Pripomienky zbierame cez učiteľov a rodičov, nie priamo od detí.
    address: github.com/DALEOSyn/validion-kyberhra/issues
    address_note: Formuláre tam sú verejné. Nepíšte do nich mená detí ani iné osobné údaje.
help_line: Ak ťa niečo trápi, zavolaj na Linku detskej istoty 116 111.
```

## 11c. legal.yaml: pages for adults from „O hre“

Three pages for adults, in formal *vy* (DECISIONS 2026-11-26): `sukromie` (Zásady ochrany súkromia), `prevadzkovatel`
(Prevádzkovateľ hry, the imprint) and `pristupnost` (Vyhlásenie o prístupnosti). „O hre“ ends with a block headed
`heading` with one button per page; a page replaces „O hre“ on screen (`src/ui/Legal.tsx`), and „Späť na „O hre““
(at the top and the bottom), Escape or browser/Android Back goes back to „O hre“ with focus on the button that
opened it and the comment draft kept (a second Escape or Back closes „O hre“ and stays in the game). The pages are
in the bundle like all content, so the service worker caches them and they work offline. Fields:

- `heading`; `note` (shown on every page under `updated`, for a child who lands there, informal *ty*); `pages`: `{ id, title, updated, intro?, sections }`. `id` is one of the three above; the validator
  (`legalIssues`) requires each exactly once. `title` is the page heading and the button label. `updated` is the
  date line under the heading (the accessibility statement's date).
- `sections`: `{ id, heading, text, address? }`, ids unique within a page. `text` works as in about.yaml, including
  `{ text, when_send }`, so the privacy notice is true in builds with and without „Odoslať“; every section keeps a
  paragraph in both. `address` is plain text without a scheme, never a link.
- **Placeholders.** A value VALIDION still has to supply is written `[DOPLNIŤ: what]`, e.g. `[DOPLNIŤ: IČO]`
  (matched loosely by `PLACEHOLDER_RE` in `src/content/legal.ts`: `/\[\s*DOPLNI[TŤ]/iu`). While any placeholder
  remains in legal.yaml, „O hre“ shows neither the block nor the pages (`legalVisible`), so the live pilot never
  shows a half-filled notice. Only a build with `VITE_LEGAL_DRAFT_PREVIEW=1` shows them anyway; the e-mail and send
  e2e builds set it, `pages.yml` never does (a unit test checks). With `PILOT = false` in `src/config.ts`,
  `placeholderIssues` makes any placeholder left in **any** content file a validation error, so `npm run validate`,
  `npm test` and the build fail until each one is filled in.

Like about.yaml, legal.yaml may name real organisations (VALIDION, GitHub, Cloudflare, Úrad na ochranu osobných údajov
SR) and real addresses: the domains, denylist and phone rules skip it. The gender and IBAN rules still apply, and the
exclamation-mark rule applies to every value. Drafted without a lawyer: VALIDION has the texts checked before v1.0.
A one-page summary for school data protection officers is `docs/legal/DATA_SHEET.md`; keep it in step with the
privacy page.

## 12. Complete example: J1

`content/cases/junior/j1-drak-zadarmo.yaml` is the complete, valid reference for a junior case (one artefact,
decision, quick round). `content/cases/teen/t1-placeholder.yaml` exercises every teen feature (two artefacts,
`later`, `verify`, `lock_up` with ranks and distractors, decoy limit, `arc_scene`); it is a placeholder to be replaced.

```yaml
id: j1-drak-zadarmo
track: junior
number: 1
title: Drak zadarmo
summary: Lea vraj vyhrala draka do hry. Stačí sa prihlásiť cez odkaz.
sources: [sk-skcert-online-games-2020, eu-bik-gaming-teachers, eu-bik-ie-scams-young-2026, sk-skcert-hacked-accounts-2018]
risk: [stranger]
recall:
  question: Čo urobíš, keď ti príde správa s odkazom na prihlásenie?
  options:
    - { id: direct, text: "Otvoriť aplikáciu priamo, nie cez odkaz.", correct: true }
    - { id: link, text: "Kliknúť, ak správa vyzerá úradne." }
  feedback: Prihlasuj sa len v aplikácii alebo v hre, nikdy cez odkaz zo správy.
intro:
  stamp: Prípad č. 1 · Drak zadarmo
  lines:
    - { speaker: mira, text: Vitaj v STOPE. Práve prišla klientka. }
    - { speaker: lea, text: prišla mi táto správa v Bzuku. vraj som vyhrala draka do Kryštálova. mám kliknúť? }
  button: Vziať lupu
evidence:
  - kind: chat
    label: Dôkaz A · Leina správa
    header: BZUK · súkromná správa
    meta: "19:41"
    aria_label: Správa v aplikácii Bzuk
    lines:
      - style: sender
        segments:
          - text: Krystalovo_Oficial_Team
            clue: { id: sender, hint: "Stopa: neznámy účet. Slovo „Oficial“ si do mena môže dať ktokoľvek." }
          - " · nový kontakt"
      - segments:
          - text: GRATULUJEME 🎉
            decoy: Toto samo osebe stopa nie je. Sleduj, čo od teba chcú.
          - " "
          - text: "Si medzi 50 výhercami: skin Ohnivý drak zadarmo."
            clue: { id: prize, hint: "Stopa: veľká výhra zadarmo." }
      - segments:
          - text: Výhru si vyzdvihni do 15 minút, inak prepadne.
            clue: { id: hurry, hint: "Stopa: časový tlak." }
      - style: link
        segments:
          - text: krystalovo-odmeny.example/login
            clue: { id: link, hint: "Stopa: cudzí odkaz." }
scan: { min_clues: 3, prompt: "Ťukni na časť správy, ktorá ti nesedí.", button: Poradiť Lei }
decision:
  title: Čo poradíš klientke?
  prompt: [{ speaker: lea, text: tak čo mám spraviť? }]
  options:
    - { id: click, text: Kliknúť na odkaz a rýchlo sa prihlásiť., outcome: bad, label: Účet je preč,
        consequence: Po zadaní hesla sa do Leinho účtu prihlási niekto iný.,
        calm: "Toto sa môže stať komukoľvek. Ďalší krok: otvoriť hru priamo a zmeniť heslo." }
    - { id: ask, text: Odpísať tomu účtu a opýtať sa., outcome: ok, label: Skoro,
        consequence: Podvodník sa neprizná., calm: "Ďalší krok: overovať inou cestou." }
    - { id: verify, text: Neklikať. Otvoriť hru priamo. Účet nahlásiť a ukázať to dospelému., outcome: best,
        label: Prípad vyriešený, tells_adult: true,
        consequence: V hre žiadna výhra nie je., calm: Presne tak. }
trust_or_trap:
  items:
    - { source: Kryštálovo · obchod v hre, text: "Víkendová akcia: skin za 200 kryštálov.", answer: trust, why: Je to priamo v hre. }
    - { source: Bzuk · kamarát Tomáš, text: pošli mi SMS kód, answer: trap, why: Kód zo SMS nikomu. }
    - { source: Video · komentár, text: Generátor kryštálov na kryst-gen.example, answer: trap, why: Generátory nefungujú. }
debrief:
  rule: Ak ti správa sľúbi výhru za prihlásenie, neklikaj. Prihlasuj sa len v hre.
  clues:
    - { text: "Výhra zadarmo od účtu, ktorý nepoznáš.", clue: prize }
    - { text: Časový tlak., clue: hurry }
  if_it_happened:
    - Otvor hru vlastnou cestou a hneď zmeň heslo.
    - Povedz to dospelému, ktorému dôveruješ.
  story_clue: { title: Stopa k Tieňovi č. 1, text: Správu podpísal malý drak 🐉. Kto za ním stojí? }
stars:
  - { type: clues, min: 3 }
  - { type: decision_best }
  - { type: trust_or_trap, min: 2 }
```

## 13. Red-line linter (`npm run redline`)

Reads every YAML value in `content/` (comments and keys are ignored). Rules live in `scripts/lib/redline.ts`.

| Rule | Where | Catches | Fix |
|---|---|---|---|
| domains | all files except top-level `sources.yaml`, `help.yaml`, `about.yaml`, `legal.yaml` | any domain, e-mail host or URL whose TLD is not `.example`/`.test`/`.invalid` (also `GDD.md`, `@name.desk`) | use a reserved TLD, or write handles with `_` |
| denylist | same | real brands in `scripts/redline-denylist.txt`; case-insensitive, diacritics ignored; names of 5+ letters also in Slovak forms (`Robloxe`, `Slovenskej sporiteľne`) | use a fictional brand from the cast/world; add new real names to the denylist |
| gender | everywhere (not source titles) | `(a)`, `/a` endings; `hráč`; `ak si klikol`, `ak si to už poslal`, `keď si už heslo zadal`, `dobre si to zvládla`, `a klikol si`, `klikla si`, `si pripravený`, `buď opatrný`, `zostaň pokojná` | present tense, imperative, infinitive, noun phrase |
| exclaim | teaching text: `hint`, `decoy`, `why`, `consequence`, `later`, `calm`, `correct`, `wrong_order_hint`, `feedback`, the whole `debrief`, a track's `completion` block, all of `about.yaml` and `legal.yaml` | `!` | a full stop |
| phone | all files except top-level `sources.yaml`, `help.yaml`, `about.yaml`, `legal.yaml` | an unmasked phone-like number: 9+ digits in one run of digits, spaces, `-`, `/`, optional `+` | mask digits: `0900 xxx xxx`, `+421 9•• ••• •12` |
| iban | everywhere | an IBAN that passes the mod-97 check | use check digits that fail it, e.g. `SK00 …` |

The gender rule is a heuristic: it misses unusual shapes and may, rarely, flag a third-person sentence. Rephrase rather
than argue with it; reviewers still read for tone. Known false positive: a third-person „… a zmenila si heslo“ after
„a“; rewrite as „… a zmení si heslo“ or name the person again. In-world artefacts are linted too: a scammer's message must not
gender the player either.


## 14. Episodes („Môj prvý telefón“, `content/episodes/<id>.yaml`)

Reworked 2026-12-10 (Roman, package C): an episode is one day of Kubo's first week with a phone, played as a list of
**beats**. A track with `kind: episodes` lists episode ids under `cases` and plays them with `src/ui/EpisodeView.tsx`:
every beat in order, then the end card (stars, the reward, the rule, „Ak sa to už stalo“, the track's `refrain`, the
help line). The track also sets `item_label` („Diel“), `refrain` and `phone` (all three required for an episodes
track; `refrain` and `phone` are refused on a cases track).

| Episode field | Meaning |
|---|---|
| `id`, `number`, `title`, `summary` | As for a case. `number` matches the position in tracks.yaml; the file is `<id>.yaml`. |
| `day` | The day of the week, e.g. „Deň 1“. Shown in the heading and on the card. |
| `track` | `telefon` (the only episodes track). |
| `sources` | Ids from sources.yaml; at least one Slovak or EU source of tier 1–3 (Red Line 6). |
| `risk` | As for a case. When set, a `best` choice option or a correct teach answer needs `tells_adult: true` (Red Line 8). |
| `beats[]` | 2–12 beats (below). 1–4 of them are scored (one star each; progress keeps at most 4 per item). |
| `rule` | One sentence, „Keď…, tak…“. Listed on the completion screen. |
| `if_it_happened` | 1–4 calm steps with a trusted adult (Red Line 4). |
| `reward` | `item` (a line of the phone's setup checklist, e.g. „Zámok obrazovky“) and `wallpaper` (one of `WALLPAPER_IDS` in src/content/ids.ts, named in the track's `phone.wallpapers`). |

Beats (`type`), each with `title` and optional `setting` (one stage direction in italics):

| Type | What the player does | Star (first try only) |
|---|---|---|
| `scene` | Reads up to 6 dialogue `lines`; optional `phone` view. | none |
| `choice` | Picks what Kubo does from 2–4 `options` (`outcome` best/ok/bad, `result` dialogue ≤ 4 lines, optional `phone`, `calm`, `tells_adult`). A pick that is not best plays its result and a calm line, then „Skúsiť inak“. Optional `prompt` dialogue, required `question`. | the first pick is best |
| `clues` | Taps clues in one `evidence` (same shape as a case's evidence, with clues and decoys); „Ukáž mi stopy“ reveals them. | `min_clues` found, decoys ≤ `max_decoys` (default half, at least 1), no reveal |
| `swipe` | Marks 3–6 notifications (`items`: `source`, `text`, `answer` trust/trap, `why`) „V poriadku“ or „Pasca“ on the phone. | at least `min` right |
| `pin` | Picks one of 3–4 PINs (`options`: `id`, `code`, `label`, `why`); the `guesser` (cast id) tries `guesses` on the lock screen. A PIN in `guesses` opens the phone (`weak_result`, optional `weak_phone`) and the player picks again; another holds (`strong_result`). The schema needs at least one weak and one strong PIN. | the first PIN holds |
| `password` | Taps 6–10 word `tiles` into a password; a tile with `personal` (a name, a year) is weak and shows that hint; fewer than `min_words` is `weak_short`; else `strong`, then `result` dialogue. | the first check is strong |
| `teach` | The `student` (cast id, e.g. babka) asks 2–4 quiz `questions` (as in the old quiz: one `correct`, `feedback`). | at least `min` right |

`phone` views (`kind` lock, notification, chat, sms, call, popup; `header`, optional `meta`, `aria_label`, up to 4
`lines`) are drawn in the phone frame of src/ui/Phone.tsx with the player's wallpaper. Chat and SMS lines written as
„Meno: text“ show the sender in bold. The frame is a plain rounded shape that imitates no real phone (Red Line 1).

The track's `phone` block: `title`, `checklist_title`, `ready` (shown when every episode is watched),
`wallpaper_title`, `wallpapers` (`id`, `name`; the first is unlocked from the start). The track screen shows the phone,
the checklist (one `reward.item` per episode, ticked when watched) and the wallpaper picker; the pick is saved as
`wallpaper` in progress (localStorage only).

Leaving an episode asks first („Odísť z dielu?“) once a scored beat is done; before that it does not.

Red-line linter: every value of an episode file is teaching text, so the exclamation-mark rule applies to all of it
(`fileRules`). The gender rule applies too: Kubo and his family speak about themselves in their own gender, but option
texts (the player's moves, in the first person) and lines *to* Kubo are written without gendered forms.

## 15. Lesson links and „Pre učiteľov“ (Roman, 2026-12-19)

A teacher can open a lesson or one case on any device, also in a clean browser. Routes are hash routes, so they work
offline (the service worker serves the same page for every hash) and on any static host:

| Link | Opens |
| --- | --- |
| `#hodina=<school.link>-<n>` | lesson *n* of a track, e.g. `#hodina=stopa-2` (J3 and J4), `#hodina=ozvena-1`, `#hodina=telefon-2` |
| `#pripad=<code>` | one case, by the part of its id before the first dash, e.g. `#pripad=j3` |
| `#diel=<code>` | one episode of „Môj prvý telefón“, e.g. `#diel=d2` |
| `#tabula=<link>-<n>` or `#tabula=<code>` | the same lesson, case or episode in projector mode, e.g. `#tabula=stopa-1`, `#tabula=j3`, `#tabula=d2` |

Code: `src/engine/lesson.ts` (pure, tests in `tests/unit/lesson.test.ts`), e2e in `tests/e2e/lesson.spec.ts`.

- **Nothing else is read from the address** (Red Line 7): no class, school, teacher, pupil or session parameter, no
  query string. Anything else (an unknown id, an extra `&…`) opens the start screen with one calm line, „Tento odkaz hra
  nepozná. Vyber si trasu tu.“, and the hash is taken out of the address.
- **For this page session only.** The link opens its first case at once and unlocks the lesson's cases in memory. It
  never writes progress: earlier cases are not marked closed, and the stored progress from home stays as it was. Cases
  played from the link are saved as usual (best stars, closed, plays). Opening a link writes nothing at all.
- **Finale of lesson 2.** When the link's lesson holds the track's last case and every case of the lesson is closed on
  this device, the completion screen is offered after the arc scene for that session, so the second lesson ends with the
  finale in a clean browser. The persistent badge state (the badge line on the track screen, the start card counts)
  still counts only real closes: it shows only where all four are closed. Nothing is stored for the lesson.
- **Same answer order for the class.** A case of the link uses the first-play answer order (plays 0) on its first play
  in the session, even on a school computer where earlier classes played it. „Hrať znova“ then changes the order as usual.
- **One canonical form.** A valid link in another letter case or with the full id (`#Hodina=stopa-1`,
  `#pripad=j1-drak-zadarmo`) is rewritten in the address to its canonical form (`replaceState`) on load and when pasted.
- **Back:** from the linked case to its track, then to the start screen, then out of the game. On the start screen the
  hash leaves the address, so a reload opens the start screen; Forward from there opens the lesson again. A new link
  pasted into an open game opens like a fresh one. The game tells its own history entries (state `stopa`, the first one
  marked on load) from a new entry typed into the address bar. „Späť na úvod“ on the teacher screen goes Back, so no
  dead entry is left.
- **„Pre učiteľov“** on the start screen (the free place next to the track cards, a quieter dashed button, not a track
  card; not in the store build, whose address is not the game's public one) opens the parental gate, then the teacher
  screen: track with its grades, „1. hodina“ / „2. hodina“ / „Jeden prípad“ (or „Jeden diel“), the link as text,
  „Spustiť teraz“, „Kopírovať odkaz pre triedu“ and „Zobraziť QR kód“. The gate is a speed bump, not a lock: a pupil
  can also edit the address and open any case. Unlocking paces the story; it is not a lock. The screen and its QR
  chunk are a dynamic import behind `!__STORE__`, so the store build does not ship or cache them
  (`scripts/store-check.ts` refuses their texts). Lesson links still open in the store app (the engine is tiny and a
  pasted link does no harm there).
- **QR code** (Red Line 3): made in the browser by `uqr` (MIT, no dependencies, loaded on demand as its own chunk of
  about 4 kB gzip), drawn as SVG. It encodes only `location.origin + location.pathname` and the route's hash, and is
  drawn only after `isOwnLessonUrl` accepts that text. No QR web service, no network. `tests/unit/lesson-qr.test.ts`
  decodes the drawn path with jsQR (dev dependency only) for every lesson, case and episode. Under the code, one ty-line
  for the class („Tento kód je z tejto triedy. Po otvorení skontroluj, že je to táto hra a nič od teba nepýta.“)
  practises J1's habit, and a note asks the teacher to say the code is theirs and that the opened page must be this game
  and ask for nothing. The box scrolls into view when shown (no motion when reduced motion is set).
- In-game texts never name a school system product; they say „do školského systému“.
- **Projector mode („Spustiť na tabuli“, Roman 2026-12-19).** Code: `src/ui/Board.tsx` (texts in `BOARD_TEXTS`), the
  `board` flag of `LessonRoute`, e2e in `tests/e2e/board.spec.ts` (1280×720 and 1920×1080).
  - **Entry.** „Spustiť na tabuli“ next to „Spustiť teraz“ on the teacher screen opens the chosen lesson, case or episode
    at once and writes `#tabula=…` into the address, so a reload keeps the mode. Still one key: `#hodina=stopa-1&tabula`
    is refused like any extra parameter. A `#tabula=` link opened any other way (load, reload, pasted, Forward) shows the
    parental gate first („Režim na tabuľu je pre učiteľov. Najprv ho potvrdí dospelý.“); „Zrušiť“ opens the start
    screen and takes the hash out. No child's path reaches the board without the gate. Short codes are unique across
    cases and episodes (`schoolIssues`), as `#tabula=` reads both. The class QR code never carries a `#tabula=` link.
  - **Layout.** `html[data-board]`: type about 1.5× the normal size at 1280 px and 1.75× at 1920 px, in rem, so browser
    zoom still works; full-contrast secondary text; the scan bar is not sticky. The scan shows one piece of evidence per
    screen with „Predošlý dôkaz“ / „Ďalší dôkaz“ and „Dôkaz 1 z 2“; „Tip“ turns to the page it points to.
  - **Class flow.** Scan: the teacher taps the clues the class names (same tap logic). At every answer step with
    options (a case's recall, decision and verify; an episode's choice and each teach question) the options show in the
    first-play order with letters and „Hlasujte: A, B alebo C.“. A tap only marks the option („Vybrané triedou“, can be
    changed). „Ďalej: Ktorá stopa rozhodla?“ shows the question big, with no input (recall and teach ask „Prečo práve
    táto odpoveď?“, as they have no evidence). Only „Odhaliť odpoveď“ plays the step as usual (result, consequence,
    retry). Trust-or-trap, swipe, lock-up, PIN and password beats play as in normal play. The clue question is a step
    for the teacher on the board only; solo play never waits for it.
  - **Stars.** The star rule under the counter, the stars and rank on the debrief and episode end, and the star
    checklist are hidden: nothing is saved, and the class discusses rather than scores.
  - **Nothing is written.** No progress, no `plays`, not even the sound switch; the badge and the certificate are
    unaffected. „Hrať znova“ keeps the first-play order. The next case is offered only within the lesson shown; there
    is no track list and no completion screen on the board.
  - **Exit.** „Ukončiť tabuľu“ (in place of „Úvod“), Escape and Back all return to „Pre učiteľov“ and take the hash out
    of the address.
  - **Texts.** The class prompts use the plural vy („Hlasujte“), the notes for the teacher the formal vy, no gendered
    forms, no exclamation marks. Not in the store build: every use is behind `!__STORE__`, and `scripts/store-check.ts`
    refuses `BOARD_MARKERS`; a `#tabula=` link in the store app opens the start screen like an unknown link.


## 16. recap: „Opakovanie“ after the completion card (plan package 6, issue #16)

An optional 2-minute recap per track, in `tracks.yaml` under the track (`recap:`). The completion screen shows the
button `button` (default „Opakovanie (2 minúty)“) next to „Späť na prípady / diely“; it swaps the card for the recap and
„Späť na záverečnú kartu“ swaps it back (src/ui/Recap.tsx). It blocks nothing and can be left at any time.

| Field | Meaning |
|---|---|
| `button` | Button on the completion screen. Default „Opakovanie (2 minúty)“. |
| `title` | Heading. Default „Opakovanie“. |
| `intro` | One or two lines: how many questions, nothing is saved, leave any time. |
| `questions` | 4–5 questions. Each: `item` (a case or episode id of this track), `question`, exactly 3 `options` (`id`, `text`, `correct`, `tells_adult`), `feedback` (why the right answer is right). |
| `done` | Shown after the last answer. |

- **The rule is not written here.** After each answer the screen shows `feedback` and the rule of `item` (its
  `debrief.rule` or `rule`). After a wrong pick it also shows „Toto sa môže stať komukoľvek.“.
- **Validator** (`recapIssues`): exactly one `correct` option (schema); every case or episode of the track is asked at
  least once; an option with `tells_adult: true` must be the right answer (Red Line 8); no „all of the above“, „none“
  or „both“ options and no negated questions; no exclamation marks. Option-length warnings as for cases.
- **Order.** Options are shuffled with the shared seeded order (`recapOrder` in src/engine/flow.ts). The first open
  uses the content-only order, the same on every device and on the printed sheet `docs/ucitel/OPAKOVANIE.md`; a second
  open on the same screen moves the right answer.
- **Nothing is saved and nothing is scored.** No score, stars, timer or count of right answers. The board (projector
  mode) never shows the completion screen, so it has no recap; teachers use the printed sheet.
- **Feedback.** The recap has no entry of its own in `CASE_OPTIONS`; a comment about it goes under „Celá hra“.
- Keep `docs/ucitel/OPAKOVANIE.md` in step: `tests/unit/recap.test.ts` checks that it lists every question and option
  and that its answer key matches the first-open order.
