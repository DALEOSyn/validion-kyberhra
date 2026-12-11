# DECISIONS — Kancelária STOPA / Ozvena (VALIDION)

Gates and producer decisions. A task that depends on an open gate is not started.

| Date | Gate / decision | Decided by | Outcome |
| --- | --- | --- | --- |
| 2026-11-26 | Repository name | Roman | `DALEOSyn/validion-kyberhra` (private until G-Pilot is carried out) |
| 2026-11-26 | **G-Pilot: public pilot release** | Roman | **Approved.** Repository goes public; the game is deployed to GitHub Pages by `.github/workflows/pages.yml` after CI passes on `main`; pilot label and `noindex` stay on until G-v1.0. |
| 2026-11-26 | Feedback channel | Roman | GitHub issue forms in this repository, exported to `docs/feedback/` (docs/FEEDBACK.md). Children never file issues. |
| 2026-11-26 | Web address | Roman | GitHub Pages address for now; a VALIDION domain "will be provided" later (then add it under Settings > Pages and keep `base: './'`). |
| 2026-11-26 | Pilot timing | Roman | As soon as possible. |
| 2026-11-26 | Pilot classes and coordinator | Roman | Open, unstructured: Roman arranges schools and gives teachers the coordinator contact directly. |
| 2026-11-26 | Feedback data | Roman | VALIDION is the controller; feedback data is deleted 12 months after the pilot ends. |
| 2026-11-26 | Comments from within the game | Roman | Adults' comments are sent directly from the game („Odoslať“) to a small feedback endpoint on Cloudflare Workers (Roman, 2026-11-26) that does not store them itself but files them as private GitHub issues in `DALEOSyn/validion-kyberhra-feedback`. Cloudflare (passes them through) and GitHub (stores them) are US services; the box says so to the adult. Copy and e-mail stay as fallbacks. Red Line 7 in CLAUDE.md narrowed accordingly (only the typed comment, never anything about the child). Hosting: Cloudflare Worker (Roman chose it 2026-11-26). |
| 2026-11-26 | Formal *vy* in adult-facing texts | Producer note (interpretation, not an exception) | Red Line 9 governs how the game speaks to the player. Texts addressed to adults (the comment box, the „Pre dospelých“ section of „O hre“, the adults' address note) are not addressed to the player, so they use formal *vy*. Everything the child reads keeps informal *ty*. |
| 2026-11-26 | Who reads comments sent from the game | Roman | Roman reads them. A comment that looks like a child wrote it, or holds anything personal about a child, is never published or approved: `skryt`, then deleted once handled (steps in `docs/FEEDBACK.md`). This met the precondition for switching on „Odoslať“ (learning-psychologist). |
| 2026-11-29 | Web address | Roman | **`hra.validion.sk`** (subdomain; the VALIDION site at validion.sk is untouched). Still GitHub Pages; steps for DNS, Pages and the comment server in docs/HOSTING.md. Replaces the 2026-11-26 "domain will be provided" row. |
| 2026-11-29 | v1.0 launch date | Roman | **As soon as possible**: as soon as the G-v1.0 conditions are met, not tied to a calendar date. |
| 2026-11-29 | Human reviewers | Roman | A native Slovak reader and a school psychologist are ready. Review packs prepared by the producer; their findings go in as „Odborná recenzia“ issues. |
| 2026-11-30 | Operator of the game | Roman | VALIDION is not yet registered; the brand is operated by DALEO Synergy s. r. o. (IČO 48209040, Galvaniho 15/A, 821 04 Bratislava-Ružinov) until VALIDION registers. content/legal.yaml names DALEO Synergy as operator and publisher; when VALIDION registers, replace the name, IČO, DIČ and address there and in tests/unit/legal.test.ts. Roman also set (2026-11-30): contact e-mail DPO@daleosynergy.eu; legal basis for comments legitimate interest (GDPR art. 6(1)(f)); US transfers under the EU-U.S. Data Privacy Framework; comments kept at most 12 months; accessibility replies within 30 days; no accessibility supervisory body applies. No `[DOPLNIŤ` is left, so the legal pages show in the game. A lawyer or DPO read is still a G-v1.0 condition (RELEASE.md §1.7). |
| 2026-12-08 | Third track „Môj prvý telefón“ | Roman | VALIDION's family scripts (1. diel „Môj prvý telefón“, 2. diel „Heslo je ako tajný kľúč“: Tomáš, 11, with Mom and Dad) become a **third track** on the start screen, next to STOPA and Ozvena: dialogue scenes, a „Bezpečnostný detektív“ quiz per episode and the parents' closing line. Adapted to the Red Lines (fictional game instead of the real one, no gendered player forms, no exclamation marks, fixes); every change is listed in docs/epizody/PRVY-TELEFON.md. Art: the scripts' style option 2 fits; no illustrations until VALIDION supplies them (avatars meanwhile). |
| 2026-12-11 | Audience of „Môj prvý telefón“ | Roman | A home track for about **9–11, played with a parent**, after the whole-game review (2026-12-11). Card age line „odporúčame 9 – 11 rokov, doma spolu s rodičom“; the game is for 9 to 15. Start-screen position („Začni tu“) follows in the next PR. |
| 2026-12-11 | Lesson length | Roman | **One track = two 45-minute lessons** is the official design (cases take about 7–9 minutes). CLAUDE.md, GDD, store texts and the teacher pack follow. |
| 2026-12-11 | „Môj prvý telefón“ in the pilot | Roman | **Yes.** The track needs a lesson plan, discussion questions, a certificate and slip items, and counts for RELEASE.md §1.1 like the other two. |
| 2026-12-11 | Slovak first pass before the native read | Roman | **Yes.** The localizer's first-pass fixes (review 2026-12-11) are applied before the native Slovak reader starts. |

## Open gates
- **G-v1.0** (Roman): remove the pilot label and `noindex`. Conditions and steps: docs/RELEASE.md §1 and §5.
- **Store release** (Roman): Microsoft Store, Google Play, App Store; not started.
