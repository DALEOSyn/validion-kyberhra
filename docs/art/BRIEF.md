# Illustration brief (VALIDION art)

Source: ux-artist whole-game review, 2026-12-11. Owned by `art-director`; change it only through that agent, reviewed by `sceptic-reviewer` and `learning-psychologist`. Placeholders and file names refer to main at 08b94fa.

## 1 General requirements
- **Format:** SVG (flat vectors, optimised with SVGO (pinned devDependency, `npx --no-install svgo --config svgo.config.mjs` with the repo config, STYLE.md §11), no embedded rasters, no text baked in), because the target bundle is
  under 1 MB and the art must stay sharp on projectors. If a piece needs painterly texture, also deliver WebP at 1× and 2×. Deliver layered
  source files (Figma, AI or Affinity) with a written transfer of rights or an exclusive licence to DALEO Synergy s. r. o., so they can be licensed to schools (`LICENSE-CONTENT.md`).
- **Budget:** about 1 MB raw (about 350 KB compressed) for all art (Roman, 2026-12-12; was 400 KB). Portrait ≤ 15 KB SVG, scene ≤ 60 KB SVG or ≤ 80 KB WebP.
- **No text in images**, except in-world signage that has no teaching role. All teaching text stays in YAML for screen readers and
  future translation. Writers supply the alt text.
- **Red Line 1:** every person is invented, with no likeness of real people, influencers or teachers. Every logo is invented and must pass
  the sceptic resemblance check: no palette and shape combination that evokes a real messenger, game, bank, telco or shop.
  No real UI look-alikes in in-world screens.
- **Tone:** warm, light humour, no fear imagery, no gore, no crying children. Worry is OK; panic and shame are not. The scammer
  is never a scary face: Tieň is a small dragon glyph, and Dax is a polished mask.
- **Representation:** children and adults from across Slovakia. Include, naturally and without stereotypes, varied skin tones
  (for example a Roma family or classmate as ordinary characters), glasses, a hearing aid or wheelchair user among the background
  characters, and different body types.
- **Legibility:** portraits must read at 44×44px. Use a strong silhouette, one signature accessory per character, high
  value contrast between face and hair, and a circle-crop safe area at 80%.
- **Three styles, one family:** the same line weight (2-3 px as seen on a 160 px intro, which is 8 units on the 512 master; binding values in `docs/art/STYLE.md` §2), the same rounded geometry, the same town.
  - Junior: warm comic, outlined, cork, teal and mustard palette (`--accent #23716a`, `--note-bg #ffe066`, `--desk #c99a63`).
  - Teen: flat editorial, no outline or thin outline, navy and amber (`#1c2026`, `#f0c060`), more realistic proportions.
  - Telefon: soft rounded, evening blue (`#2b5d8c`, `#9fb8cf`), cosy.

## 2 Characters (portraits)
Master 512×512 SVG, head and shoulders on a round backdrop disc in the track colour, transparent outside the disc (`docs/art/STYLE.md` §5). Displayed at 44px in chats and 96-160px on intros. Expressions:
**N** neutral/talking, **W** worried or puzzled, **H** pleased or relieved. Main characters get all three, minor ones N only.

| Track | Character | Notes / signature | Expr. |
|---|---|---|---|
| Junior | Mira (club leader) | short purple-black hair, teal headband, magnifier pendant | N W H |
| Junior | Lea (client, J1) | long mustard hair, gamer headset around neck | N W H |
| Junior | Fúzik (detective dog) | brown floppy ears, navy detective cap. Also one **full-body** pose 512×512 for "explains a word" | N W H + pose |
| Junior | Tomáš (J2) | sports jersey, ball (also used for his profile photo, 5.4) | N W H |
| Junior | pani učiteľka Šimková | bun, cardigan, lanyard | N |
| Junior | Babi Zora (bakery) | grey bun, red headscarf band, apron with flour | N W H |
| Junior | Tieň mark | small friendly-mischievous dragon **glyph**, mono-colour, 24px and 96px versions; never a person | — |
| Teen | Sára Lacková (15, host) | dark bun, big headphones, mic | N W H |
| Teen | Matej Kováč (14, sound) | hoodie, cable over shoulder, slightly cocky grin | N W H |
| Teen | pani Bieliková (librarian) | grey bob, amber glasses, press-badge pin | N H |
| Teen | Kristián (15, 9.B) | short dark hair, backpack strap | N W |
| Teen | pani Lacková (Sára's mother) | long hair, work lanyard, phone in hand | N W H |
| Teen | Nela (14) | Matej's friend, receives his link | N W |
| Teen | Dax "lifestyle" persona | glossy, generic, clearly drawn (not photo-real). Also the **4-faces "mask" reveal** for the T4 arc | N + reveal |
| Telefon | Kubo (11) | short brown hair, blue band, new phone | N W H |
| Telefon | Ema (7, sister) | chestnut long hair, cheeky | N H |
| Telefon | Mama, Otec | clearly different silhouettes (Otec: beard or glasses) | N W H |
| Telefon | Babka Viera | grey bun, reading glasses on a chain | N W H |
| Telefon | Nina (classmate) | long dark hair, a distinctive accessory | N H |

About 21 characters and about 50 portrait files.

## 3 Scenes and key art
| Item | Size (master) | Use |
|---|---|---|
| Game logo / wordmark „Validko · internetové prípady“ (Roman, 2026-12-12) ; VALIDION's own mark is placed next to it outside the artwork, from the owner-approved files in `docs/art/supplied/`, never altered (STYLE §4.6) | SVG, about 910×300 (horizontal), plus a square 512 | start screen, PWA, store |
| Track key art ×3: STOPA office above the bakery with cork board; Ozvena studio with the red NAHRÁVAME light; Kubo's living room in the evening | 1600×900 (16:9) with a safe 4:3 centre crop; one file, which must also read when shown at 640×360 (thumbnail) | start cards, track header |
| Lipovec town panorama (optional, ties tracks together) | 2400×800 | start screen background band |
| Case intro hero ×8 (J1-J4, T1-T4): one moment per case, no scam UI shown | 1200×675 | case intro above the dialogue |
| Episode scene ×4 (D1-D4): one per day | 1200×675 | episode first beat |
| Arc ending ×3: cork board with red string and 4 clues (junior); spis with pins + "ODVYSIELANÉ" (teen); Kubo teaching babka (telefon) | 1600×900 | completion screen |
| Help card illustration: calm child talking to an adult, phone face-down | 800×600 | Help screen, 116 111 card |
| Empty, locked and placeholder states (padlocked case folder) | 400×300 | locked case cards |

## 4 In-world images that replace the bracketed placeholders (per case)
All are SVG, drawn and generic, with no real UI. Size is the max display width × 2.
| Case | Placeholder now | Deliver | Size | Note |
|---|---|---|---|---|
| J2 | `[fotka: Tomáš s loptou]` | Tomáš profile photo (round) | 256×256 | same Tomáš as the portrait |
| J3 | `[lístok nalepený na spoločnom počítači v klubovni]` | sticky note on a monitor bezel (password written out as text in YAML, not in art) | 600×400 | clue stays text |
| J3 | `[malý smajlík nakreslený perom]` | pen-drawn smiley doodle | 96×96 | decoy |
| J4 | `[štít]` | fake "Bezpečnostné centrum" shield icon (generic, no real AV vendor look) | 96×96 | in pop-up title |
| J4 | `[za oknom: recept Lipovecké šišky]` | blurred recipe page behind pop-up | 640×400 | background |
| T1 | `[profilová fotka: mladý muž v slnečných okuliaroch…]` | Dax profile photo, drawn | 256×256 | same Dax art, used again in the arc reveal |
| T2 | `[náhľad videa: záber z Kovoboja…]` | video thumbnail of the fictional game Kovoboj, with a play button | 640×360 | no real game look-alike |
| T3 | `[profilový obrázok: logo Záberu]` | Záber brand mark (fictional) | 256×256 | needs brands.yaml entry |
| T4 | `[profilová fotka: Sárina skutočná fotka]` | Sára profile photo | 256×256 | |
| T4 | `[hlasová správa 0:14]` | voice-note bubble: play icon + waveform | 480×96 | CSS/SVG component, reusable |

## 5 Brand marks (fictional) and UI icons
- **App and brand icons** (in `public/art/brands/`) 1:1 SVG, rounded square, readable at 24px and 48px: Bzuk (messenger), Kryštálovo (game), Pixelbrána
  (launcher), Záber (social), Klipko (video), Kovoboj (game), Telko Lúč (telco), Kvapka Partners (fake firm), Kotol (forum).
  Each needs a row in `content/brands.yaml` with its colour and shape rationale. The sceptic reviews them before use.
- **Rewards:** junior lupa ×4 (paper, bronze, silver, gold), teen preukaz ×4 (stáž, overovanie, reportáž, hlavný spis), telefon
  štít ×4, completion badges ×3 (Odznak STOPA, Odvysielané, Bezpečný telefón). 256×256 SVG.
- **Telefon wallpapers ×5** (Základná, Oblaky, Kryštály, Vlny, Hviezdy): 390×844 SVG (9:19.5), plus a 64×64 swatch. They
  currently use CSS gradients.
- **Setup checklist icons ×4** (zámok obrazovky, silné heslá, blokovanie neznámych čísel, kód z SMS nikomu): 48×48 SVG.
- **UI glyphs:** magnifier, pin, clue tick, decoy "?", UZAVRETÉ stamp, waveform divider, NAHRÁVAME light. 24×24 grid, 2px stroke.
- **PWA and store:** maskable icon 512×512 (current `public/icon-maskable.svg` is a placeholder), 192×192, Google Play feature
  graphic 1024×500, store screenshots taken after the art lands.

## 6 Delivery order (so the pilot improves fastest)
1. Logo + three track key arts + the main-cast N portraits (Mira, Fúzik, Lea, Sára, Matej, Kubo, Ema).
2. The in-world placeholder images (5.4) and the brand icons (after `brands.yaml`).
3. W and H expressions, reward badges, wallpapers.
4. Case heroes, arc endings, help card, store graphics.


## 7 How the art team works (Roman, 2026-12-11)
- `art-director` (Opus) owns this brief, the style sheet `docs/art/STYLE.md` and `content/brands.yaml` (both reviewed by `sceptic-reviewer` and `learning-psychologist`), writes one ticket per
  asset batch, and approves every drawing against the style sheet before it is wired in.
- `svg-illustrator` (Opus) draws the assets as hand-written, optimised SVG in `public/art/` and keeps a source note per file (original, no reference used, ticket id).
- `art-integrator` (Sonnet) wires approved assets into the game (schema, components, alt text from the writers), keeps the
  bundle budget and the tests green.
- `art-checker` (Haiku) runs the mechanical checks on every batch: file size budget, SVGO, no text or external references in
  SVG, file names, 44 px legibility screenshots, contrast numbers. It reports; it never edits art.
- Every batch also passes `sceptic-reviewer` (real-brand and real-person resemblance, Red Line 1) and
  `learning-psychologist` (tone: no fear, no shame). UI changes also pass `qa-playtester`.
- Order of gates per asset, recorded in `docs/art/TICKETS.md`: art-checker PASS → art-director APPROVED → sceptic-reviewer PASS → learning-psychologist PASS → only then `art-integrator` wires it in.
- Art that VALIDION supplies goes through the same path: `art-checker`, then `art-director`, then the reviewers.
