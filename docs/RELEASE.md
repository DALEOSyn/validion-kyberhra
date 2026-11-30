# Release checklist: v1.0.0 (hra.validion.sk)

Do these steps in order. In this repository every push to `main` that passes CI deploys to GitHub Pages
(`.github/workflows/pages.yml`), so **merging the v1.0 switch (step 5) is the release**. Agents never merge it: Roman
does, after he has confirmed gate G-v1.0 in the project thread.

## 1. G-v1.0 conditions (Roman confirms each)

All must hold. Each is confirmed by Roman himself (his own message or a decision-card tap). An agent's or reviewer's
report never counts on its own. Record each one in docs/DECISIONS.md under G-v1.0 when it is confirmed.

1. Pilot: at least 3 lessons per track reported (lesson form or paper record), with minutes per case. Any track that does
   not fit 45 minutes is trimmed, or the teacher pack says it takes two lessons.
2. Every feedback issue labelled „Blokuje vydanie“ is closed (docs/feedback/SUMMARY.md and the private feedback repo).
3. Native Slovak read of all texts is applied (review pack: `jazykova-kontrola-textov.docx`).
4. School psychologist's read of UCITEL.md disclosure steps and the help topic cards is applied (pack:
   `posudenie-psycholog.docx`).
5. The grooming card's warning signs cite a source, or are cut (STATUS, MVP review cycle).
6. Real-device check by a person: Safari on a Mac, an iPhone, an Android phone, Firefox, and a classroom projector.
7. Every `[DOPLNIŤ: …]` value in `content/legal.yaml` is filled in (done 2026-11-30), the imprint shows the business-register entry, DPF status is checked on dataprivacyframework.gov/list, and a lawyer or DPO has read the privacy
   notice. While any placeholder remains, the legal pages stay hidden and a `PILOT = false` build fails on purpose.
8. hra.validion.sk is live over HTTPS (docs/HOSTING.md steps 1 to 5 done).
9. A named owner for upkeep (weekly feedback, quarterly help-contact check, security updates).

## 2. Content freeze

- Announce the freeze in the project thread. From then on only release-blocking fixes are merged, each with its normal
  reviews.
- `main` is green in CI, including the WebKit and Firefox e2e projects on the self-hosted runner.

## 3. Help re-check

The help contacts were last verified on 2026-11-25. If the release is more than 30 days later (any date after
2026-12-25), the fraud-researcher re-checks every number, opening hour and address in `content/help.yaml` and
`docs/SOURCES.md` before step 5, and the result is reviewed.

## 4. Comment server

- `server/feedback/wrangler.toml` `ALLOWED_ORIGINS` already includes `https://hra.validion.sk`; confirm the Worker was
  redeployed since (`npx wrangler deploy`).
- Decide whether `FEEDBACK_REPO_TOKEN` is set, so the weekly export also reads the private repository.

## 5. The v1.0 switch (one reviewed PR, merged by Roman)

**No agent sets `PILOT = false` on any branch that is merged to `main`, and no agent runs the Pages workflow by hand
(`workflow_dispatch`).** Merging that change deploys at once, so the switch PR is opened only after Roman's go on G-v1.0
in the project thread, and only Roman merges it.

The PR contains:

1. `src/config.ts`: `PILOT = false` (removes the start-screen pilot label and the `noindex` meta, and turns on the
   placeholder guard for the legal pages).
2. `package.json`: `"version": "1.0.0"` (and `package-lock.json`).
3. `content/about.yaml`: remove „Toto je pilotná verzia. Hru ešte vylepšujeme.“ and any other wording that says pilot.
4. `docs/pilot/UCITEL.md`, `RODICIA.md`, `POZVANKA.md`: game address `hra.validion.sk`; wording no longer says pilot,
   or the files move to `docs/archive/pilot/` and the teacher pack in `docs/ucitel/` becomes the main guide.
5. A new `CHANGELOG.md` with a 1.0.0 entry (what the game contains, what changed since the pilot).
6. `content/about.yaml` „koordinátorovi pilotu“ and `content/legal.yaml` „po skončení pilotu“ reworded (the legal line
   as the lawyer or DPO approved it in §1.7).
7. Tests that pin the pilot: `tests/unit/config.test.ts` (`PILOT` true), `tests/e2e/smoke.spec.ts` (pilot label and
   `noindex`; turn it into a check that both are absent), `tests/unit/legal.test.ts` (the „po skončení pilotu“ wording).

Before merging, locally: `npm run check` and `npx playwright test --trace off` (a `PILOT = false` build must pass, which
proves no legal placeholder is left). Reviews: sceptic-reviewer, qa-playtester, learning-psychologist.

Merge → CI → Pages deploys automatically. Write down the deployed commit SHA from the Pages run.

## 6. Live smoke check (on https://hra.validion.sk, private window, DevTools Network with "Preserve log")

- No „Pilotná verzia“ label; the page source has no `noindex`.
- Junior J1 and teen T1 play to their debrief; one full track reaches the completion screen (can be seeded).
- Offline: reload once, go offline, open a case not yet played: it works.
- „Pomoc“: numbers match `content/help.yaml`.
- „O hre“ → „Pre dospelých a školy“: all three legal pages open, no `[DOPLNIŤ` anywhere.
- „Odoslať“ sends a test comment that arrives in the private repo (delete it afterwards).
- No request leaves the origin except the comment POST to the Worker.
- `http://hra.validion.sk` redirects to `https://`; the old github.io address redirects to the new one.

If anything fails, roll back (step 9).

## 7. Tag (Roman)

Roman, or an agent on his explicit request: `git tag -a v1.0.0 <deployed SHA> -m "Kancelária STOPA / Ozvena 1.0.0"`, push the tag. Only after step 6 passes.

## 8. Announcement

Roman or VALIDION announces it (VALIDION site, school contacts). Agents post nothing outside the project.

## 9. Rollback

- **Fast:** Roman reverts the switch commit on `main` (a normal PR with `git revert`); CI deploys the pilot build
  again, which brings back the pilot label and `noindex`. Check that the Pages run succeeded.
- **Take the site down:** Settings → Pages → unpublish. Installed copies keep their cache until the browser updates.
- Record the rollback and its reason in docs/STATUS.md, then fix forward with normal reviews.

## After the web release: app stores

The store builds wrap this same release, one store at a time, each with Roman's own go (DECISIONS.md "Store release").
Kids-category rules mean the store builds have no „Odoslať“ and put a parental gate in front of outside links; see
`store/README.md` once the store kit exists. Agents never create store accounts, hold signing keys, upload or submit.
