# UI spec (owner: ux-designer)

Status: §Refresh v0.1, 2026-12-19, branch `ui-refresh`. Awaiting sceptic-reviewer, qa-playtester, learning-psychologist.
CLAUDE.md and its Red Lines win over this file. Art palettes: docs/art/STYLE.md §4 (unchanged by this refresh).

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
