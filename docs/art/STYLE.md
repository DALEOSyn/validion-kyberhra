# Style sheet (VALIDION art)

Owner: `art-director`. Status: **v0.2 passed sceptic-reviewer and learning-psychologist (2026-12-11). v0.3 (2026-12-11, after batch 1): §4.2 rim rule (back rim + amber rim) and §11 repo SVGO config; these two changes go to both reviewers with batch 1. v0.4 (2026-12-12): §4.6 VALIDION's mark (placement, clear space, light backgrounds, no tagline for children); goes to sceptic-reviewer and learning-psychologist. v0.5 (2026-12-12): §4.6 and §12 updated for the owner-approved vector rebuild of VALIDION's mark (allowed files, file mapping, backgrounds per file, sizes and media); goes to sceptic-reviewer and learning-psychologist.**
Read with `docs/art/BRIEF.md` (what is needed) and `docs/art/TICKETS.md` (what to draw now). CLAUDE.md and its Red Lines win over this file.

Units: all measurements are in SVG user units on the master canvas named in each section (512×512 for portraits and marks, 1600×900 for key art). "Display" means CSS pixels on screen.

---

## 1 One family, three moods

All three tracks live in the same town, Lipovec, and are drawn by the same hand:

| Shared (never changes) | Per track |
|---|---|
| Rounded geometry: no sharp corners, round caps and joins | Palette (section 4) |
| One line-weight system (section 2) | Outline colour and whether there is an outline |
| One head and face construction (section 5) | Body proportions (teen slightly longer) |
| Flat colour, at most one shade tone per fill (section 3) | Mood of the light (day office, night studio, evening home) |
| Light from the upper left | Portrait backdrop disc colour |
| The town: linden trees, red and grey roofs, a church tower with an onion dome, panel blocks, the bakery | |

Test of the family: put Mira, Sára and Kubo N portraits side by side at 96 px. They must look like one artist drew them for three different books.

## 2 Lines and corners

| Canvas | Outline | Inner detail line | Notes |
|---|---|---|---|
| Portrait 512×512 | **8** | **5** | 8 at 512 displays as 2.5 px at 160 px and still exists (0.7 px) at 44 px |
| Key art / scene 1600×900 | **6** | **4** | displays as 1.5 to 3 px at 400 to 800 px wide |
| Brand mark 512×512 | none (shape and fill only) | none | marks must survive 24 px, so no lines thinner than 32 units |
| UI glyph 24×24 | **2** | 2 | `stroke-linecap="round"`, `stroke-linejoin="round"` |

- Note to BRIEF §1 ("2-3 px at 512 px"): that number is the line as it should look on screen on a 160 px intro. On the 512 master it is 8 units. This sheet is the binding value.
- All strokes use `stroke-linecap="round"` and `stroke-linejoin="round"`.
- **Junior:** full outline in ink `#1f2330`, 8 units, around every figure and prop.
- **Teen:** thin outline, **4 units**, in the darkest tone of the shape it surrounds (hair outline is the hair shade, skin outline is the skin shade), never pure black. Large background shapes have no outline.
- **Telefon:** full outline, 8 units, in evening navy `#1c3f61` instead of ink. It reads softer than junior.
- Corner radius: every rectangle has `rx` at least **8** on a 512 canvas (at least 12 on 1600×900). Brand marks use a rounded square with `rx="112"` on 512 (22 %).
- No hairlines, no hatching, no cross-hatching, no textures.

## 3 Colour and light

- **Flat.** Each fill is one literal hex value. A fill may have **one** shade tone (a darker version of itself, listed in the palettes) for the side away from the light: under the chin, under the hair fringe, the inner fold of a sleeve.
- No highlights except: one small white eye highlight, and Dax's polish (section 8).
- **No gradients, filters, blur, drop shadows, masks or opacity** in portraits and marks. Key art may use **one** linear gradient for the sky or the window light, and `opacity` on that gradient only.
- Light comes from the upper left in every asset.
- Value contrast: Hair and face are separated by the outline (junior, telefon) or by a 4-unit outline in the hair shade (teen). Never change a character's skin or hair colour to meet a contrast number. The figure's outer edge against its backdrop disc at least **3:1** (WCAG 1.4.11; `art-checker` measures it from the fills). In junior and telefon the outline is the edge, so the outline colour against the disc counts; in teen (thin outline) the fill or the rim (back rim or amber rim, §4.2) must reach 3:1 against the slate disc along the whole edge, both sides.

## 4 Palettes (literal values; tied to `src/styles/tokens.css`)

Use only these values in a track's assets, plus the shared skin and hair ramps (4.4). A new value needs an art-director line in the ticket.

### 4.1 Junior „Kancelária STOPA“: warm comic, cork, teal, mustard

| Role | Hex | Token |
|---|---|---|
| Ink (outline, pupils) | `#1f2330` | `--ink` |
| Paper | `#fffaf0` | `--paper` |
| Paper shade / portrait disc | `#f3ead6` | `--paper-2` |
| Paper line | `#e5d9bd` | `--paper-line` |
| Cork | `#c99a63` | `--desk` |
| Cork shade, wood | `#7a5430` | `--desk-edge` |
| Teal (Mira's band, club colour) | `#23716a` | `--accent` |
| Teal light | `#2a7d74` | `--btn-bg` |
| Teal shade | `#1b544e` | `--btn-shadow` |
| Mustard (sticky notes, Lea's hair family) | `#ffe066` | `--note-bg` |
| Gold (lupa, stars) | `#c98a00` | `--star-on` |
| Red pin, red string | `#c0392b` | `--bad` |
| Navy (Fúzik's cap, clue tags) | `#2d3f55` | `--clue-bg` |
| Sky blue (windows) | `#bcd6e8` | new, key art only |
| Linden green | `#5f9a4a` / shade `#3f7236` | new, town and logo |

### 4.2 Teen „Ozvena“: flat editorial, night navy, signal amber

| Role | Hex | Token |
|---|---|---|
| Night (studio walls) | `#1c2026` | `--desk` |
| Deep night (outline of dark shapes) | `#0f1215` | `--desk-edge` |
| Panel | `#272c34` | `--paper` |
| Panel 2 | `#343a44` | `--paper-2` |
| Panel line | `#414955` | `--paper-line` |
| Slate (portrait disc) | `#4a5466` | new |
| Light ink (paper, headphones band) | `#eceef1` | `--ink` |
| Muted | `#b3bac4` | `--muted` |
| **Signal amber** (the one accent) | `#f0c060` | `--warn`, `--focus` |
| Amber shade | `#b8862f` | new |
| Mint (screens, rare second accent) | `#7fd1c4` | `--accent` |
| NAHRÁVAME light, lamp | `#e0533f` / glow `#ff9b8c` | `--bad` (glow) |

Amber is the only accent. Mint appears at most on one small object per image. The red NAHRÁVAME light is a story prop, not an accent.
**Rim rule (v0.3, 2026-12-11, after batch 1):** the teen clothes and most hair colours are darker than the slate disc and no dark colour can reach 3:1 against it, so every teen figure gets a light rim along its **whole** outer edge, in two parts:
1. **Back rim** in muted `#b3bac4` (3.9:1 on slate): straight after the disc, one under-layer that strokes each outer silhouette path (back hair, bun, front hair, hood, the shoulder top line as an open path, never the disc arc) at **16** units. Everything else is drawn on top, so only about 6 units show outside the figure, and none on the face.
2. **Amber rim** `#f0c060` (4.5:1): a 6-unit stroke along the lit (upper-left) edge of the hair and the left shoulder, drawn on top of the back rim. This is the track's editorial signature (the key light); the muted rim is the cool back light.
Skin that touches the disc (neck sides) uses the skin base, which is at least 3:1 on slate for every base in 4.4 from `#c99a74` up; the shade tone goes only under the chin. Bases from `#c98f6b` down get the back rim along the neck sides too.

### 4.3 Telefon „Môj prvý telefón“: soft rounded, evening blue, cosy

| Role | Hex | Token |
|---|---|---|
| Evening blue | `#2b5d8c` | `--accent` |
| Evening navy (outline) | `#1c3f61` | `--btn-shadow` |
| Dusk (sky, walls) | `#9fb8cf` | `--desk` |
| Dusk shade | `#5f7d99` | `--desk-edge` |
| Cream | `#fffdf7` | `--paper` |
| Mist / portrait disc | `#d6e0ea` | `--paper-line` |
| Mist light | `#eef3f8` | `--paper-2` |
| Lamp cream | `#fde9c8` | `--note-bg` |
| Lamp warm | `#f2b65c` | new |
| Sofa terracotta | `#c46f52` / shade `#9a5340` | new |
| Plant green | `#5f9a4a` | shared linden green |
| Kubo's band | `#2b5d8c` | cast avatar |

Mood: dusk outside, warm lamp inside. Blue cools the edges; the lamp warms the faces.

### 4.4 Shared skin and hair ramps (all tracks)

Portraits use the cast's avatar colours from `content/tracks.yaml`, so the drawn person and the current placeholder avatar match. Shade tones are fixed per base:

| Skin base | Shade | Used by (tracks.yaml) |
|---|---|---|
| `#f0c7a8` | `#d9a585` | Lea, Matej, Kubo, Ema, Babi Zora |
| `#ecc9a8` | `#d4ab88` | Babka Viera |
| `#ecc29e` | `#d2a37f` | Mama |
| `#e8c3a0` | `#cfa47f` | Šimková, Bieliková |
| `#e2b896` | `#c79875` | Mira, Otec |
| `#d9a27e` | `#bb8462` | Sára, pani Lacková |
| `#c99a74` | `#a97b57` | Nina |
| `#c98f6b` | `#a8714f` | Kristián |
| `#a8704a` | `#875536` | any character (not yet used by the named cast) |
| `#7a4b2e` | `#5e3820` | any character (not yet used by the named cast) |
| `#5a3624` | `#432719` | any character (not yet used by the named cast) |

The cast's own skin values today run from light to medium only. The three deeper bases are for any character, named or not, in any role; every crowd, street and classroom in key art and scenes shows the full range (BRIEF §1), and a deeper base never means "background only" (section 9). Named cast keep the skin values set in `content/tracks.yaml`: Roman decided (2026-12-12) not to give one named character a deeper tone. The deeper bases stay in use for other figures in key art and scenes.

Hair shade = the hair colour darkened by about 25 %; the illustrator lists the pair in the ticket's source note. Mouth interior `#7a2e2e`, tongue `#d9706a`, eye white `#ffffff`, cheek blush = skin shade.

### 4.5 Neutral start / logo

Logo and start screen are neutral (PSYCHOLOGY finding 3: the start screen frames all tracks without one track's branding): ink `#1f2330`, start blue `#2c5f8a`, linden green `#5f9a4a` / `#3f7236`, white `#ffffff`, and one chip each of teal `#23716a`, amber `#f0c060`, evening blue `#2b5d8c` where the three tracks are shown together (in the logo mark these three are the dots in the speech-bubble lens, and linden green is the handle). Game name (Roman, 2026-12-12): „Validko · internetové prípady“; Lipovec is the town, not the title.

### 4.6 VALIDION's mark (publisher, supplied file; art-director, 2026-12-12)

VALIDION is the publisher, so its real mark may appear where the game names who made it (Red Line 1 names real organisations only on the help screen; publisher credit follows the ruling that the legal pages name VALIDION as publisher, DECISIONS 2026-11-30, and each in-game place still needs Roman's confirmation in DECISIONS). It is **their mark, not our drawing**. The only vector files allowed are the owner-approved rebuild in `docs/art/supplied/` (`validion-logo.svg`, `validion-logo-bez-hesla.svg`, `validion-logo-navy.svg`, `validion-logo-white.svg`; Roman for the brand operator, DECISIONS 2026-12-12 „Vector rebuild of VALIDION's logo“). Those files and the supplied PNG are used as they are: never redrawn again, traced, recoloured, recropped, stretched, outlined, shadowed, animated, rebuilt from parts or altered in any other way (the only allowed change is SVGO with the repo config, which leaves them byte-identical today), and never placed inside our artwork (logo, key art, scenes, in-world screens, badges). It never appears in a case or episode, never next to Tieň or Dax, and never as an in-game reward, badge or unlock; on certificates it is only a small publisher credit at the bottom edge (see table). It never appears on the help screen „Kde nájsť pomoc“ (a child could take VALIDION for a place to get help) or next to the „Pripomienka pre dospelých“ box. It is a credit only: never paired with words or icons such as „overené“, „bezpečné“, „oficiálne“, a check mark or a shield, and no game text or artwork says that a logo makes something trustworthy (learning-psychologist 2026-12-12).

**Supplied so far:** `docs/art/supplied/validion-logo-supplied-2026-12-12.png`, 640 × 166 RGBA, 81 KB, no colour profile. Measured: picture mark „V“ with a gradient from royal blue about `#0040f8` to cyan about `#00d2f8`; wordmark „Validion“ navy `#02003b`; tagline „VZDELANIE PRE MODERNÉ FIRMY“ teal about `#34c1cd`, 21 px tall in the file (13 % of the height). Ink box 634 × 158, about 4.0 : 1. About 40 % of its visible pixels are semi-transparent, and half of those are light (a white matte), so it shows a pale fringe on anything but white.

**Vector rebuild (2026-12-12, svg-illustrator, checked by art-director against the PNG):** four SVGs in `docs/art/supplied/`, at the PNG's scale with 40 units of clear space on every side (ink 634 × 157, so the margin is a quarter of the logo's height). `validion-logo.svg` (viewBox `0 0 714 238`, with tagline, four gradients in the „V“), `validion-logo-bez-hesla.svg` (`0 0 712 238`, no tagline), `validion-logo-navy.svg` and `validion-logo-white.svg` (`0 0 712 238`, no tagline, one colour `#02003b` or `#ffffff`). In the one-colour files the „V“ is a solid silhouette. VALIDION has not sent its own one-colour version, so this stands until it confirms or replaces it (DECISIONS 2026-12-12). All lettering is paths, with no `<text>`.

**Where it may appear**

| Place | Version | Size | Status |
|---|---|---|---|
| Start screen footer | `validion-logo-bez-hesla.svg` (start desk `#d9dee5`: navy one-colour, or the colour file on a white plate) | 96–160 CSS px wide, at most a third of the width of the Validko logo above it | vector exists; ships after the reviewers pass and a DECISIONS row confirms this place; until then the footer names VALIDION in text |
| „O hre“ / „Prevádzkovateľ hry“ | `validion-logo-bez-hesla.svg`; teen theme `validion-logo-white.svg` | 120–240 CSS px wide | as above: needs its DECISIONS row; until then text only |
| Certificates (`docs/ucitel/certifikat-*.svg`) | `validion-logo-bez-hesla.svg`, or `validion-logo-navy.svg` for one-colour print | 25–45 mm wide, bottom edge, smaller than the game logo | vector exists (DECISIONS 2026-12-12); may be used once the four reviewers pass the files |
| Store listing graphics (feature graphic, screenshot frames) | `validion-logo-bez-hesla.svg`; `validion-logo-white.svg` on dark frames | small, in a bottom corner, never larger than the Validko logo | vector exists; may be used once the reviewers pass the files and store submission is gated; app icons carry only the Validko mark, never VALIDION's |
| Teacher docs, pilot letters, invitations (for adults) | `validion-logo.svg` (with tagline), or the PNG | screen 240–320 CSS px; print at least 60 mm wide with the tagline, no upper limit with the SVG (the PNG stays at most 54 mm) | allowed now (DECISIONS 2026-12-12) |

**Rules**
- **Backgrounds, by file.** Full colour (`validion-logo.svg`, `validion-logo-bez-hesla.svg`): white or near white only (`#ffffff`, `#fffdf7`, `#fffaf0`), because the cyan half of the „V“ is 1.79 : 1 on white and 1.34 : 1 on the start desk `#d9dee5`. Navy one-colour (`validion-logo-navy.svg`, `#02003b`): any light background where navy is at least 7 : 1, e.g. white 19.7 : 1, start desk `#d9dee5` 14.6 : 1, telefon desk `#9fb8cf` 9.6 : 1, junior desk `#c99a63` 7.8 : 1. White one-colour (`validion-logo-white.svg`): dark backgrounds only, e.g. teen desk `#1c2026` 16.4 : 1, teen paper `#272c34` 14.0 : 1, navy `#02003b` 19.7 : 1; never on the light desks (white is 2.05 : 1 on `#9fb8cf`). The navy wordmark is 1.20 : 1 on `#1c2026`, so on the teen theme use the white file or a white plate that includes the clear space. Never on photos, gradients or busy art.
- **Clear space:** at least a quarter of the logo's height on every side (for example 21 px at 320 px wide). The SVGs carry about this margin inside their viewBox (about 40 units, 39.3 at the right of the 712-wide files), so they can be placed edge to edge with other elements without extra padding. No text, frame, edge or other logo inside it.
- **Minimum size:** with the tagline, 240 CSS px wide on screen and 60 mm in print (below that the tagline is under 8 px or 1.5 mm and becomes a smudge). Without the tagline, 96 CSS px on screen and 25 mm in print. Sizes are the ink width; with the SVG's built-in clear space the file is about 12 % wider.
- **Medium:** the SVGs serve screens, print and store graphics at any size above the minimum (export to PNG or PDF from the SVG for stores and print, never upscale the PNG). The PNG is only for adult materials at up to 54 mm or 320 CSS px.
- **Embedding:** use the files through `<img>` or an SVG `<image>`, never pasted inline (the two colour files share gradient ids). The one-colour silhouettes wait for VALIDION's confirmation before print or store use.
- **Lock-up with Validko:** placed outside our artwork by `art-integrator`, never merged into one file. VALIDION's mark is always the smaller of the two, sits below or after the game logo, and the Validko logo keeps its own clear space. The V picture mark is never used alone in the game: next to our rounded „V“ it would read as a second game logo or a check mark.
- **Tagline:** not shown on anything children see (game screens, „O hre“ included, certificates, store graphics). „Vzdelanie pre moderné firmy“ speaks to companies, which would make a free children's game look like corporate training to children and parents. At game sizes it is 3–8 px tall and teal `#34c1cd` on white at 2.17 : 1, so it cannot be read anyway. It is allowed only on teacher and adult materials, so `validion-logo.svg` never ships in the game.
- **Alt text:** „VALIDION“ (owner `scenario-writer`); `alt=""` when visible text right next to it already names VALIDION.
- **Licence:** the mark is VALIDION's mark (brand operated by DALEO Synergy s. r. o.) and is **not** covered by the repo's content licences (CC BY-SA 4.0 for versions up to 0.2.0, `LICENSE-CONTENT.md` after). Its shipped files live apart in `public/art/partner/` with a short notice (the reference files sit in `docs/art/supplied/` with `NOTICE.md`); a certificate that embeds it carries the same notice; any words that introduce it („Hru pripravil…“) are UI text in YAML (owner `scenario-writer`).
- **Files:** the masters are the four SVGs and the PNG in `docs/art/supplied/`. The PNG and `validion-logo.svg` (with tagline) never ship in the game. Shipped files in `public/art/partner/`, each a byte-identical copy of its master: `validion-logo-bez-hesla.svg` (the game's version, full colour, light backgrounds), `validion-logo-white.svg` (dark backgrounds, teen theme) and `validion-logo-navy.svg` (one colour on light or tinted backgrounds). Do not rename them on copy. If VALIDION later sends its own vector files, they replace the rebuild under the same names after the same checks. Every file passes `art-checker`, `art-director`, `sceptic-reviewer` and `learning-psychologist` (BRIEF §7).

**Checked against our logo (2026-12-12):** no clash. Their mark is an angular, two-tone gradient „V“ picture mark with a pointed bottom. Ours is a magnifier and speech bubble with no letter in it, and our wordmark's „V“ has a rounded bottom. Their lettering is a thin geometric sans; ours is heavy, rounded monoline. They use saturated electric blue, cyan and navy (saturation 100 %). We use muted, greyed blues (`#2c5f8a`, saturation 52 %), ink `#1f2330` (22 %), linden green and the three track dots, with no gradient. The shared „Vali-“ and the capital „V“ come from the name Roman chose („derived from VALIDION“), and they read as a family link, not a copy.

## 5 Head and face construction (portraits, 512×512)

Every person is built from the same skeleton so that expressions and characters stay consistent. Coordinates are for a child; adjustments for teens and adults follow.

- **Backdrop disc:** circle `cx=256 cy=256 r=256` in the track's disc colour (junior `#f3ead6`, teen `#4a5466`, telefon `#d6e0ea`). Corners outside the disc stay transparent. The disc makes the portrait read on any surface, light or dark.
- **Circle-crop safe area:** everything that identifies the character (face, hair silhouette, signature accessory) lies inside `r=205` around the centre (80 %). Shoulders may run to the bottom edge.
- **Head:** a rounded shape (superellipse-like path, not a perfect circle) centred at `x=256`, **200 wide × 220 tall**, top at `y=108`, chin at `y=328`. Big forehead, small chin: young.
- **Neck and shoulders:** neck 70 wide from the chin to `y=370`; shoulders a soft trapezoid from `y=380` to the bottom edge, 380 wide.
- **Eye line:** `y=236` (just below the head's middle). Eye centres at `x=214` and `x=298` (84 apart).
- **Ears:** centred on the eye line, just outside the head; hidden by long hair where it makes sense.
- **Nose:** one short curve, inner line, centred at `x=256 y=272`, 24 wide.
- **Mouth:** centred at `x=256 y=300`.
- **Brows:** 5-unit inner lines, 38 long, 30 above the eye centre.
- **Cheeks:** two blush circles `r=16` in the skin shade at `(196, 286)` and `(316, 286)`, junior and telefon only.

**Teens (13–15):** head 184 wide × 232 tall, top `y=96`; eye line `y=228`, eyes at `x=218` / `x=294`; neck 64 wide and visible to `y=372`; no blush; jaw slightly more defined. Teen eyes are smaller (see below).
**Adults:** head 188 wide × 240 tall, top `y=92`; eye line `y=218`; shoulders 420 wide. Older adults (Babka Viera, Babi Zora) get two soft smile lines at the eye corners, nothing more.
**Seven-year-old (Ema):** head 210 wide × 214 tall, top `y=118`; eye line `y=244`; shoulders 330 wide (smaller body, same head scale, so she reads younger at 44 px).

Build varies per character: face width ±20 and shoulders ±60 around these values; at least one main character per track is visibly sturdier or slighter. Body type is never a joke (no food jokes, no clumsy-big-kid gags).

### 5.1 Eyes, brows, mouth per expression

Only three groups change between expressions: **eyes, brows, mouth**. Head, hair, ears, accessory, clothes and disc are the same paths in N, W and H; the illustrator copies the N file and swaps the three groups.

| Part | **N** neutral / talking | **W** worried / puzzled | **H** pleased / relieved |
|---|---|---|---|
| Eyes (junior, telefon) | ink ellipse `rx=12 ry=16`, white highlight `r=4` at `(+4, −6)` | same ellipses, pupils shifted 4 units toward the brow's raised side | closed happy arcs ∩, 5-unit line, 30 wide, 10 tall |
| Eyes (teen, adults) | ink ellipse `rx=9 ry=12`, highlight `r=3` | same, shifted 3 units | closed arcs, 26 wide, 8 tall |
| Brows | gentle arc, level | inner ends raised 10 units (tilt about 15°), outer ends level | whole brow raised 6 units, slightly more arched |
| Mouth | closed smile: one 5-unit arc, 44 wide, 8 deep | small wavy line, 34 wide, 2 waves (always for children; adults may instead use a small closed "o" `rx=8 ry=6` in mouth colour) | open smile: D shape 58 wide × 26 deep, fill `#7a2e2e`, tongue `#d9706a` in the lower third, no teeth drawn |

- W is **worry, not fear**: no wide-open eyes with white all round, no tears, no sweat drops, no hands on the face, no open screaming mouth. Gaze stays level, toward the viewer or the problem; never downcast, head never lowered, no hunched shoulders.
- The W rules, with one sample W face, go into the school psychologist's review pack before batch 3 (W and H expressions) is drawn, together with the Dax mask panel spec (section 8).
- H is **relief and warmth**, never gloating.
- Talking is shown by N; there is no separate talking mouth.

### 5.2 Silhouette and signature accessory

- Each character has **one signature accessory** that is visible in the silhouette at 44 px. Fill it at 44 px in a single colour and it must still say who it is.
- The accessory is in the same place in every expression and every scene.
- Hair silhouettes differ between characters of the same track (short vs bun vs long; side parting vs fringe).
- Signatures (BRIEF §2): Mira teal headband + magnifier pendant; Lea long mustard hair + gamer headset round the neck; Fúzik floppy brown ears + navy detective cap; Sára dark bun + big headphones; Matej hoodie + cable over the shoulder; Kubo blue band + new phone held at chest; Ema long chestnut hair + one hair clip (the "cheeky" note lives in the clip and a slight head tilt, not in the face).

### 5.3 Fúzik (the dog)

- Head: wide rounded oval 230 × 200 centred `(256, 236)`; muzzle a cream (`#f3ead6`) bean shape across the lower third; nose an ink rounded triangle `r≈14` at `(256, 262)`.
- Fur `#a06a3c`, shade and ears `#6e4526`. The ears hang to `y=340` on both sides and are the main silhouette signature.
- Eyes use the junior child eye; brows are small fur tufts in the shade colour (they still carry W and H).
- Navy cap `#2d3f55` with a short rounded brim and a tiny teal button; it sits tilted 8° to the right.
- No tongue out in N; tongue allowed in H. No teeth.

## 6 Bodies and scenes

- Junior and telefon figures: head about 1/4 of body height (child), about 1/5 for adults. Teen figures: head about 1/6, adults 1/7 (more realistic, BRIEF §1).
- Hands: four fingers allowed, rounded mitten shapes; no detailed nails or knuckles.
- Phones, tablets and screens in key art and scenes show **abstract** content only: rounded bars and blocks in palette colours, no readable text, no icon grid that copies a real home screen, no notch or camera layout of a real phone. Phones are plain rounded rectangles with a single round button or none.
- The town of Lipovec: linden trees (heart-shaped leaves), pitched red `#c0392b`-family and grey roofs, a small church tower with an onion dome, panel blocks with balconies, the bakery with a striped awning in mustard and cream. No real Slovak landmark that identifies a real place.

## 7 Tieň's dragon glyph (junior)

- A **glyph**, not a character: one closed path, mono-colour, reads at **24 px** and **96 px**. Two files: a 24×24 grid version and a 96×96 version with slightly more detail (one wing fold).
- Shape: a small round dragon curled into a "C" facing right, two tiny rounded horn bumps, one dot eye (a hole in the path), one stubby rounded wing, a curled tail ending in a soft leaf/spade tip. Fits a circle; at 24 px the gaps are at least 2 px.
- Mood: friendly-mischievous, like a doodle in the corner of a page. **Never:** teeth, claws, fire, smoke, slit pupils, spikes, blood red, glowing eyes, a skull motif.
- Colour: `fill="currentColor"` (one of two exceptions to the literal-fill rule, so it takes the colour of the evidence it sits in). Default display colour is ink `#1f2330` or clue navy `#2d3f55`.
- Must not resemble an emoji vendor's dragon or any game's dragon logo; it is a round, coiled doodle, not a side-profile western dragon or a long eastern one.
- It is a story clue, never a real-world warning sign (GDD §5.1), so it never appears on badges, rewards or the help card, and never on the start screen or in the logo.
- It must be clearly different from the Kryštálovo dragon skin (the in-game item in J1 and D2): different body (the glyph is a coiled round doodle; the skin ticket must give the skin another body plan, for example an upright standing dragon with a longer neck), different colour logic (the glyph is mono `currentColor`, the skin is drawn in Kryštálovo's palette) and never placed next to it, so no child reads Tieň as "the Kryštálovo dragon".

## 8 Dax and the mask (teen)

- **Dax persona:** a drawn (clearly illustrated, not photo-real) young man in teen-track construction with "too perfect" polish: sunglasses with two flat white reflection bars, a symmetrical closed smile, smooth hair with one white gloss stripe, a plain muted jacket in panel line `#414955` with a light ink `#eceef1` collar (amber stays for good signals in the teen track, so Dax does not wear it). This is the only place where white highlights on hair and clothes are allowed. He looks friendly and generic, never sinister.
- **Not** modelled on any influencer, actor or real person. No brand logos on clothes or glasses.
- **The mask reveal (T4 arc):** the same Dax face drawn four times with four different hair colours and backgrounds, then a fifth panel where the face is a smooth light half-mask (`#eceef1`, muted `#b3bac4` edge) held up on a stick, with nothing behind it but the navy wall and three small amber dots far away (the group "far away"). The mask's eyes are painted calm closed arcs (no holes); the mask is shown as a flat prop on a stick with its plain edge visible, so it reads as a costume prop, not as 'nobody inside'.
- The Dax mask panel spec goes into the school psychologist's review pack before batch 3, with the W rules (section 5.1).
- **Never:** wealth cues: cash, cards, watches, cars, drinks, travel or rooftop backdrops, designer-like clothes. A hooded hacker, a dark figure, a skull, a face with no face, empty eye holes, a scary or angry face, a mask resembling a protest or film mask, a theatre comedy/tragedy pair.

## 9 Representation

- Lipovec is an ordinary Slovak town. Children and adults vary in skin tone (4.4), body type, height, hair texture (straight, wavy, curly, braids, buns) and age.
- Include naturally, without comment: glasses, a hearing aid, a wheelchair user, a Roma family or classmate as ordinary characters with ordinary roles (shopkeeper, classmate, parent, librarian, player on the playground).
- A Roma character is identified by the story (name, family, role), never by appearance shorthand: no clothing, jewellery, hairstyle, setting or skin tone used as a marker. Roma Slovaks span the whole skin ramp; do not map Roma to the deepest base. Do not stack several diversity traits on one figure.
- No stereotypes: no costume-like "ethnic" clothing as shorthand, no poverty cues tied to skin tone, no character of colour only in the background or only in a victim or villain role. Background people are drawn with the same care as the cast.
- Gender: the player ("Ty") is never shown with a face or a gender. Where the player's place is shown, it is an empty chair (pulled out and turned slightly toward the viewer, in the warm light, not in shadow), a free cushion, a hand-free desk spot or a club badge waiting on the desk.
- Adults are helpers, not obstacles. Parents and grandparents look competent and warm.

## 10 Tone: do and don't

| Do | Don't |
|---|---|
| Warm light, light humour (Fúzik's cap slipping, a crumb on Mira's folder) | Panic, screaming, shame, crying children, sweat drops, red alarm-filled frames |
| Worry shown by brows and a small mouth | Horror tropes: dark hooded figures, skulls, glowing eyes, broken glass, lightning |
| The scammer as a small dragon glyph or a polished mask | A scary scammer face, a criminal in a balaclava, handcuffs |
| Screens as abstract shapes | Real or real-looking app screens, logos, notifications, game art |
| Kids and adults together, a trusted adult nearby | A child alone in the dark with a glowing phone |
| Cosy, tidy, lived-in rooms | Messy "hacker den" clichés, green code rain, binary digits |
| Correct Slovak signage only where the ticket asks for it | Teaching text, rules or clues inside an image |

## 11 SVG technical rules

- One `<svg>` root with `xmlns`, a `viewBox` equal to the master size (`0 0 512 512`, `0 0 1600 900`, …) and **no** fixed `width`/`height` (the integrator sizes it).
- Fills and strokes as **literal hex** (`fill="#23716a"`), never CSS classes, `<style>` blocks or variables. Exceptions: the Tieň glyph and the 24 px UI glyphs use `currentColor`.
- **No `<text>`.** Lettering is allowed in exactly two cases, and only when the ticket names it: (a) the game logo wordmark, (b) named in-world place signage („NAHRÁVAME“, „PEKÁREŇ“). Never brand names, UI copy or scam text, and never in brand marks. Allowed lettering is drawn as **paths**, in correct Slovak with diacritics, and is listed in the ticket for `sceptic-reviewer` to read by eye.
- No `<image>`, rasters, fonts, `<script>`, `on*=` attributes, `<a>`, `<foreignObject>`, `data:` or `javascript:` URIs, `<metadata>`, comments, editor attributes or author names. `href`/`xlink:href` and `url()` may only reference a same-file `#id`. No `@import`. No `<animate>`, `<animateMotion>`, `<animateTransform>` or `<set>` (same list as `art-checker`).
- Accessibility lives in the game, not in the file: no `<title>`/`<desc>` (alt text comes from YAML via `art-integrator`).
- **ids:** only when something references them (a gradient in key art), and prefixed with the file stem (`key-junior-sky`) so inline SVGs never collide. Group names are not needed.
- Coordinates rounded to whole units (key art) or one decimal (marks, glyphs). Optimise with the pinned SVGO and the repo's **`svgo.config.mjs`** (from the repo root: `npx --no-install svgo --config svgo.config.mjs <file>`), keep the result readable. The config is SVGO's preset-default with six plugins changed: colour short names off (literal hex stays), no transforms baked into paths, no moving group attributes, no collapsing groups, no merging paths, so the eye, brow and mouth groups that W and H swap stay separate, and `cleanupIds` without minifying, so prefixed ids (`key-junior-sky`) keep their names and never collide when several SVGs are inline (unused ids are still removed). Never run SVGO with its defaults on art; `art-checker` fails a file that the repo config would still change.
- Group order: disc, back hair, shoulders, neck, head, ears, face (eyes, brows, nose, mouth, cheeks), front hair, accessory.

### 11.1 Size budgets

BRIEF §1 caps all art at about 1 MB raw, about 350 KB compressed (Roman, 2026-12-12). Per asset:

| Asset | Target | Hard max |
|---|---|---|
| Portrait (one expression) | 6 KB | 15 KB |
| Logo horizontal / square | 12 KB | 20 KB |
| Logo mark only | 4 KB | 6 KB |
| Key art | 40 KB | 60 KB |
| Brand mark, badge | 3 KB | 6 KB |
| UI glyph, Tieň glyph | 1 KB | 2 KB |

Key art is **one file per track**; the 640×360 thumbnail of BRIEF §3 is the same file shown smaller (it must read at that size), not a second file.

## 12 File names under `public/art/`

Lowercase ASCII, hyphens, no diacritics. Character and brand ids are the ids in `content/tracks.yaml` and `content/brands.yaml`.

| What | Path |
|---|---|
| Portraits | `public/art/cast/<track>/<id>-<n\|w\|h>.svg` (e.g. `cast/junior/mira-n.svg`) |
| Full-body poses | `public/art/cast/<track>/<id>-pose-<name>.svg` |
| Track key art | `public/art/key/<track>.svg` (`junior`, `teen`, `telefon`) |
| Logo | `public/art/logo/validko-horizontal.svg`, `validko-square.svg`, `validko-mark.svg` |
| VALIDION's mark (owner-approved rebuild, never altered; §4.6) | `public/art/partner/validion-logo-bez-hesla.svg` (game), `validion-logo-white.svg`, `validion-logo-navy.svg`; masters in `docs/art/supplied/`; `validion-logo.svg` with tagline never ships |
| Tieň glyph | `public/art/marks/tien-24.svg`, `tien-96.svg` |
| Brand marks | `public/art/brands/<brand-id>.svg` |
| Case heroes, episode scenes, arc endings | `public/art/scenes/<case-or-episode-id>.svg`, `public/art/scenes/arc-<track>.svg` |
| In-world images | `public/art/inworld/<case-id>/<name>.svg` |
| Rewards and badges | `public/art/badges/<track>-<rank-or-badge>.svg` |
| Wallpapers | `public/art/wallpapers/<id>.svg`, swatch `<id>-swatch.svg` |
| UI glyphs, checklist icons | `public/art/ui/<name>.svg`, `public/art/icons/<name>.svg` |
| Help, empty states | `public/art/help/<name>.svg`, `public/art/states/<name>.svg` |

## 13 How a drawing is judged

The art-director's checklist, in this order: (1) Red Line 1: nothing real; (2) tone (section 10); (3) reads at its smallest display size; (4) construction and expression rules (section 5); (5) palette and line rules; (6) budget. Verdict per asset: APPROVED, or REDO with numbered, concrete changes.
