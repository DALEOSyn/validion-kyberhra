# UI spec (owner: ux-designer)

Status: §Spis v0.2, 2026-12-19 (review fixes), branch `ui-refresh` (built by frontend-engineer on Roman's choice of direction C with B's interaction rules). Awaiting sceptic-reviewer, qa-playtester, learning-psychologist. §Refresh below is the earlier soft refresh; where the two differ, §Spis wins.
CLAUDE.md and its Red Lines win over this file. Art palettes: docs/art/STYLE.md §4 (unchanged).

## Spis: cinematic detective frame, bold game rules inside (Roman, 2026-12-19)

Roman picked direction C („Spis“) as the frame and B („Hrací automat“) for the interaction rules: "The design must be done thinking about the children's game"; on the C start screen "This is the way forward". Mockups and pitch: `validion-redesign/bold/` (C-*.png, B-*.png, DIRECTIONS.md). Code: `src/styles/stage.css` (loaded after app.css), tokens at the end of `src/styles/tokens.css`. No game logic, content text or flow changed, apart from the start screen's select-then-open (below).

### Places, per track
| Track | Stage (page) | Room behind intro / decision / results | Start hero base | Mood |
|---|---|---|---|---|
| telefon | evening-blue room, lamp glow bottom right | key art under a navy wash | `#1d3a5c` | dusk, cosy |
| junior | honey-wood desk under a warm lamp | key art under a cream wash (daylight office) | `#fbf2e3` | warm, daylight |
| teen | night studio, faint grid, amber glow | key art under a dark wash | `#0b0d10` | darkest, calm |
| start (help, „O hre“, „Pre učiteľov“ from the start screen) | neutral night with one glow per track colour | none | per selected track | neutral |

Text never sits on the stage itself: on paper (`--sheet`), glass (`--glass`, solid `--glass-solid` fallback) or the hero base. `html[data-surface]` names the screen (start, track, case, completion, teacher, help, about); `html[data-stage]` the case step. (`data-screen` stays a test hook on sections.)

### Screens
- **Start.** Key art of the selected track on its base colour, right-aligned (64% wide, 84% of the window high, the ceiling cropped a little) so every face and hand sits above the shelf; the left fade ends by about 40% of the window on telefon (Ema whole) and never exceeds 0.55 on teen (the image's own edges fade out with a mask instead). Text column on the left: logo, eyebrow h1 „Vyber si trasu“, the one general line „Na internete sa skrývajú falošné ponuky, ukradnuté účty a nastražené odkazy.“ (no repeated „Vyber si trasu.“), tagline as kicker, track title (Baloo 2), track intro, the main button („Začať“, or „Pokračovať“ once a case is closed; accessible name adds the track title), the age as plain text (not a pill), the drawn cast. Shelf at the bottom of the right column: three key-art thumbnails with title, an age chip („9 – 11“, from the track's age line) on every size (the full age line is visually hidden, read by screen readers), progress; the selected card is lifted with a sun ring and a tick, `aria-pressed="true"`. „Začni tu“ shows only on a first visit (no `lastTrack`, no case played) and only while its card is selected. **A card tap selects (hero changes, nothing saved); the main button opens the track; a tap on the selected card opens it too.** The hero starts on `lastTrack`, else the first track. Phones: art on top (telefon 12% further right and 44px lower, clear of the logo), copy, shelf. „Pre učiteľov“, privacy line and pilot label below.
- **Kickers and eyebrows** are sentence case with 0.02em spacing (spaced capitals are hard for 9-year-olds).
- **Top bar on phones** (≤600px) is one row: the rank chip waits for the track screen and the debrief; up to 380px the sound button shows a speaker glyph (its name „Zvuk: vyp/zap“ unchanged).
- **Track.** The room as a banner card (key art right, title, intro, rank pill on the hero base), cases as numbered paper files (sun number tile, B's hard edge); locked ones dashed on paper-2. Tools row on glass.
- **Case.** Step bar as a glass pill with dots (current = sun bar). Intro: each line a polaroid of the speaker (drawn N portrait where one exists, else the avatar) and a paper note, alternating sides. Scan: the evidence is a plain dark-bezel phone on the desk (tilted ±1.3° on wide desks only), its title bar shows a neutral kind glyph (bubble, envelope, globe, handset, person, window; no brand mark). Decision: asker as a big round portrait with the line on paper, the question big, answers as a 2×2 grid of cards with A–D keys. Results, trust-or-trap, lock-up, recall, debrief, arc scene: one paper card (tape strip on junior and telefon). After a slip the outcome card is neutral paper with an amber edge and an ink label (no red box or red heading); the calm line („Toto sa môže stať komukoľvek. …“) below is the large callout with a small heart glyph, ink on `--callout-bg`. Password beat: the built password, meter, tip and buttons form one dock, sticky at the bottom on phones.
- **Episodes.** A wider paper card (58rem) so Kubo's phone lies tilted beside the talk; faces as small polaroids; scene lines and names in the typewriter face.
- **Sheets.** Help, „O hre“, „Pre učiteľov“, completion, legal: one paper sheet (50rem) with a big display title.

### Clue tapping (B rules, existing rule kept)
Every tappable part is the same chunky tile before a tap (44px min height, 2px edge and 3px hard bottom edge; teen: thinner edge, no hard shadow, dark tile). Clues and decoys have identical markup and styles until tapped (`expectNoAnswerLeak` still checks it). Found: sun fill `--found-bg`, bold, a magnifier in a dark disc (shape and colour); never a tick, which next to a user name reads as a "verified account" badge. Long names break after an underscore (`<wbr>`, text unchanged). Tapped decoy: dashed, quiet. The clue tray is glass with the count as dots, the star rule, the lead's face beside the tip (paper note, aria-live unchanged) and the buttons. On wide desks (≥1000×600, not on the board) it is a sticky side panel with found-clue index cards („Stopa n“ + the hint without the leading „Stopa:“; list labelled „Nájdené stopy“) and dashed slots for the rest; it then publishes no `--scan-bar-h` (nothing is covered). On phones (≤600px) the tray is compact: no face, count and buttons on one line (dots hidden up to 380px), the star rule one small line, the tip below; about a quarter of a 320×640 screen.

### Buttons and states (B)
| Component | Rest | Pressed | Selected / open |
|---|---|---|---|
| `.btn` | `--cta-bg` fill, 2.5px `--edge`, 5px hard bottom edge, 54px min | moves down 4px onto the edge | n/a |
| `.btn.alt` | paper, 2.5px `--alt-edge`, 4px edge | down 4px | n/a |
| `.choice` | paper card, 2.5px edge, A–D key square | down 3px | `.right`: green edge and key; `.wrong`: dashed |
| hud pill | glass, 46px | n/a | `aria-pressed`/`aria-expanded`: 2px ring in the stage focus colour, sound on adds a dot; „Pomoc“ is the one white pill |
| shelf card | dark label, key art | n/a | `aria-pressed`: lifted 10px, sun ring, tick |

### Fallbacks and motion
- Glass (`backdrop-filter`) only inside `@supports` **and** `prefers-reduced-transparency: no-preference`; otherwise (Safari and Firefox today, or reduced transparency) the solid `--glass-solid`. No blur on the art itself (STYLE.md §3), only CSS around it; the room behind a step is dimmed, not blurred.
- `color-mix()` fades have a plain-gradient fallback. Forced colours: borders on tiles, buttons and cards, no background art.
- Motion only under `prefers-reduced-motion: no-preference`: hero and room art fade in (0.4s, opacity), a new found-clue card drops in (0.3s), the existing screen fade. Nothing loops.
- Board (projector) mode: one column, no tilt, no side panel, type unchanged (≥1.4×, e2e). The asker's face sits beside the line, answer cards are tighter, and „Ďalej: …“ is a sticky row with its own paper band (like the other board action rows).

### Contrast (WCAG 2.2 AA), new pairs
| Pair | Ratio |
|---|---|
| white on glass solid: junior `#47301a` / teen `#1f242b` / telefon `#183252` / start `#22272f` | 12.3 / 15.6 / 13.0 / 15.0 |
| white on glass over pure white (worst case): junior α .76 / telefon α .74; chip values `#ffe9a8` / `#fde9c8` there | 7.3 / 6.7; 6.1 / 5.7 |
| tray text `#e3e7ec` on glass solid (junior / telefon) | 9.9 / 10.5 |
| CTA label: ink on sun `#ffd84a` / ink on lamp `#f2b65c` / `#111` on amber `#f0c060` | 11.3 / 8.7 / 11.2 |
| start hero junior: ink / muted `#3f4452` / kick `#1b5d57` on `#fbf2e3` | 14.1 / 8.8 / 6.9 |
| start hero telefon: white / kick `#fde9c8` on `#1d3a5c` | 11.6 / 9.8 |
| start hero teen: kick `#f0c060` / muted `#d5dae1` on `#0b0d10` | 11.5 / 13.9 |
| shelf label `#d5dae1` on `#171a20`; „Začni tu“ ink on `#ffe066` | 12.4; 12.0 |
| found tile: ink on sun; link `#12417a` on sun; teen `#111` on amber | 11.3; 7.4; 11.2 |
| teen tile text `#eceef1` on `#2a3038`; tile edge `#8a94a2` on tile / screen | 11.5; 4.3 / 4.0 |
| found card label `#b0331f` on `#fffaf0` | 6.0 |
| kind glyph: white on junior teal / telefon blue; teen `#10201d` on mint | 5.8 / 6.9 / 9.5 |
| decision title: white on telefon wash over white art (worst); ink on junior wash over ink (worst) | 5.2; 8.7 |
| focus ring, two-tone (WCAG C40): 3px outline in `--focus` outside a 3px inner band in `--focus-in` (box-shadow, fills the offset). Pairs: white / `#14171c`; sun `#ffd84a` / `#14171c`; amber `#f0c060` / `#14171c`; `#2d3f55` / white; ink `#1f2330` / white. Since the bands are ≥ 9:1 apart, one of them reaches ≥ 3:1 on any surface (e2e checks the pair on cream, wood, paper and dark) | 18.0; 13.0; 10.6; 10.7; 15.7 |
| examples: junior wood `#a87644` / `#84562f`: white 3.9 / 6.3, dark band 4.6 / 2.9; cream `#fbf2e3`: dark band 16.2; teen sheet `#23282f`: amber 8.8 | |
| age chip white on `#171a20`; pilot label inherits the start line colour (`#e3e7ec` on telefon/teen, `#3f4452` on junior) | 17.4; 9.3 / 15.7 / 8.8 |

### Writers: copy the mockups had that content does not (not added)
Hero sub-line per track („Sára a Matej čakajú v štúdiu“), „Otvoriť spis č. 1“ (used neutral „Začať“/„Pokračovať“), shelf heading „Tri trasy“, „Vybrané“ pill (a tick instead), „Ešte n stopy čakajú v správe“ (dashed slots instead), decision kicker „Rozhodnutie · n / m“ and the A–D key hint, „Niektoré následky prídu až o dva dni“, „Simulácia“ badge in the evidence, client card „Klientka Lea · mám kliknúť?“.

## Refresh: „soft studio“ (Roman, 2026-12-19: the UI looked old-school)

### Direction
- One clean, elevated sheet per screen (`main.folder`): radius `--radius-lg`, 1px `--line` hairline, layered shadow `--shadow-3`, a 5px brand band (`--band`) as the top of its background. No paper-folder tab, no pin (`.pin` stays in the markup, hidden).
- Page background `--page-bg`: soft gradients per track instead of the dotted cork (junior) or grid (teen). Fixed, so it never moves with the text.
- Top bar (`.hud`): one frosted strip (`--chrome-bg`, blur), buttons at least 44px, status chips flat on `--tip-bg`. Pressed or open buttons (`aria-pressed`, `aria-expanded`) get a 2px accent ring.
- Type: local fonts only (Baloo 2 800, Nunito 400/700/800, Special Elite). The screen heading (`StageHeading`, `.stamp`) is now a 1.32rem display title in ink, sentence case. An eyebrow (start screen `p.stamp`, and a `.stamp` directly before `.logo`) is 0.8rem, 800, uppercase, letter-spaced, in the accent. Special Elite stays only for call transcripts, the „UZAVRETÉ“ stamp and codes.
- Per track, same components: junior warm (apricot and teal), teen dark and calm (night slate, amber and mint, never neon), telefon soft dusk blue with lamp cream, start neutral with one faint glow per track colour at equal weight.

### Components and states
| Component | Rest | Hover (hover devices only) | Pressed / selected | Notes |
|---|---|---|---|---|
| `.btn` | `--btn-bg`, 52px min, radius `--radius`, 3px bottom edge `--btn-shadow` + soft drop | lifts 1px | moves down 2px, edge 1px | darker bottom gradient only raises label contrast |
| `.btn.alt` | `--sheet`, 1.5px inset `--line-strong` (≥3:1) | lifts 1px | edge removed | |
| `.choice` | `--surface`, 2px `--line`, `--shadow-1`, 56px min, letter in a 32px `--btn-bg` square | accent border, `--shadow-2`, lift 1px | scale 0.99 | `.right`: 3px `--good` border + `--best-bg`; `.wrong`: dashed |
| `.track-card` | `--sheet`, radius `--radius-lg`, 6px `--band` on top, own `data-theme` | accent border, `--shadow-2` | | progress line pinned to the bottom |
| `.case-card` | 4px accent bar on the left | accent border | | `.locked`: transparent, dashed `--dashed` border, bar in `--paper-line` |
| `.evidence` | device window: title bar (`.evbar`, `--tip-bg`, accent dot) + inset body | | | SMS/chat bodies have a speech-bubble corner |
| `.tap` | 2px dotted `--muted` underline | `--hit-bg` | found: `--hit-bg` + 3px solid `--bad` underline (shape, not colour alone) | |
| `.scan-bar` | sticky tray across the sheet's full width (negative `--pad` margin), rounded top, upward shadow | | | same 8px padding as before, so taps above it do not move |
| `.case-progress` | new: one 6px segment per step from intro to debrief (results count with their question) | | current: 10px tall + `--accent-soft` halo; done: accent; next: `--paper-line` | `role="img"`, `aria-label="Krok n z m"`; hidden on recall, debrief and arc scene, which have their own progress |
| `.result` | tinted card (`--best-bg`, `--ok-bg`, `--bad-bg`) with a 6px left stripe in the outcome colour | | | the label text says the outcome; colour is not the only cue |
| `.dots` | segmented bar, segments up to 64px | | | |
| `.note`, `.refrain`, `.calm.retry` | soft callout: `--callout-bg`, 4px `--callout-edge` left edge, no tilt | | | |

### Motion
Only under `prefers-reduced-motion: no-preference`: 160ms transitions on transform, shadow, border and background (`--dur`, `--ease`); a new screen fades in over 180ms (opacity only, so nothing moves under a tap or a test click); hover lifts of 1px. Nothing loops or flashes. Existing `pop`, `stampin`, `shake`, `pv-in` unchanged.

### Board (projector) mode
Untouched: `html[data-board]` font size and its 36rem column, static scan bar, full-contrast secondary text, sticky action rows. The board column stays 36rem while the normal column grew to 40rem.

### Contrast (WCAG 2.2 AA; text 4.5:1, UI 3:1)
| Theme | Pair | Ratio |
|---|---|---|
| junior | ink `#1f2330` on sheet `#fffcf5` | 15.28 |
| junior | muted `#5d6273` on sheet | 5.92 |
| junior | accent `#23716a` on sheet | 5.63 |
| junior | muted on tip-bg `#f6efe0` (title bar, chips, tips) | 5.30 |
| junior | accent on tip-bg (chip value) | 5.04 |
| junior | ink on callout `#fff3c9` | 14.10 |
| junior | good `#23824a` on best-bg `#f3faf5` | 4.54 |
| junior | warn `#9a5b00` on ok-bg `#fcf1dd` | 4.85 |
| junior | bad `#c0392b` on bad-bg `#fcebe7` | 4.71 |
| junior | UI: line-strong `#8f8676` (alt button edge) on sheet | 3.51 |
| junior | UI: accent step on paper-line `#e5d9bd` step | 4.12 |
| teen | ink `#eceef1` on sheet `#23282f` | 12.76 |
| teen | muted `#b3bac4` on sheet / on tip-bg `#2d333c` | 7.58 / 6.51 |
| teen | accent `#7fd1c4` on tip-bg | 7.16 |
| teen | ink on callout `#332e22` | 11.62 |
| teen | good `#7ed69c` on `#1f3529`; warn `#f0c060` on `#352f22`; bad `#ff9b8c` on `#3a2725` | 7.49; 7.85; 6.89 |
| teen | UI: line-strong `#8a94a2` on sheet; focus `#f0c060` on sheet | 4.83; 8.77 |
| start | muted `#4f5666` on `#ffffff`; accent eyebrow `#2c5f8a` on `#ffffff` | 7.35; 6.75 |
| telefon | muted on sheet `#fffdf8`; accent `#2b5d8c` on sheet; accent on tip-bg `#eef3f8` | 5.97; 6.78; 6.17 |
| telefon | ink on callout `#fdf0da`; white on btn `#2b5d8c` | 13.91; 6.89 |
