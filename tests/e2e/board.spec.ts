import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { axe, clue, passGate } from './play.ts';

/**
 * Projector mode („Spustiť na tabuli“, Roman 2026-12-19; src/ui/Board.tsx, docs/CONTENT_SCHEMA.md §15). Opened from
 * „Pre učiteľov“ or, behind the parental gate, from a `#tabula=` link. One piece of evidence per screen, the class votes
 * before every reveal, and nothing is saved. Run at a classroom projector's 1280×720.
 */
const loaded = loadContent(resolve(import.meta.dirname, '../../content'));
const content = loaded.content;
if (!content) throw new Error(loaded.errors.join('\n'));
const junior = content.tracks.find((t) => t.id === 'junior');
const j1 = content.cases['j1-drak-zadarmo'];
const j3 = content.cases['j3-zamok-na-ucte'];
const d4 = content.episodes['d4-babka'];
const t1 = content.cases['t1-lahka-brigada'];
if (!junior || !j1 || !j3 || !d4 || !t1) throw new Error('content missing');

const KEY = 'stopa.progress.v1';
const HOME = JSON.stringify({ version: 1, cases: { [j1.id]: { stars: 2, closed: true, plays: 3 } }, lastTrack: 'junior', sound: false, wallpaper: null });
const BOARD_GATE = 'Režim na tabuľu je pre učiteľov. Najprv ho potvrdí dospelý.';

test.use({ viewport: { width: 1280, height: 720 } });

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  errors.set(page, errs);
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !url.protocol.startsWith('data')) errs.push(`external request: ${req.url()}`);
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const inBoard = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-board', '');
const opened = (page: Page, title: string) => expect(page.getByRole('heading', { name: `${junior.title}: ${title}`, level: 1 })).toBeAttached();

/** One class vote: tap the option (only marked), then the question, then „Odhaliť odpoveď“. */
async function vote(page: Page, attr: string, id: string, question: string, outcome: string) {
  await expect(page.locator('.board-prompt')).toHaveText(/^Hlasujte: ([A-D], )*([A-D] alebo )?[A-D]\.$/);
  const opt = page.locator(`[${attr}="${id}"]`);
  await opt.click();
  await expect(opt).toHaveAttribute('aria-pressed', 'true');
  await expect(opt).toContainText('Vybrané triedou');
  // a tap reveals nothing
  await expect(page.locator(outcome)).toHaveCount(0);
  await page.getByRole('button', { name: `Ďalej: ${question}` }).click();
  await expect(page.locator('[data-board-question]')).toHaveText(question);
  await expect(page.locator('[data-board-ask] .picked')).toContainText('Vybrané triedou');
  await expect(page.locator(outcome)).toHaveCount(0);
  await page.getByRole('button', { name: 'Odhaliť odpoveď' }).click();
  await expect(page.locator(outcome).first()).toBeVisible();
}

test('opened from „Pre učiteľov“: large type, one piece of evidence per screen, vote before the reveal, nothing saved, Escape exits', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k as string, v as string), [KEY, HOME]);
  await page.reload();
  const normal = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

  await page.getByRole('button', { name: 'Pre učiteľov' }).click();
  await passGate(page);
  await page.getByRole('radio', { name: /Kancelária STOPA/ }).check();
  await page.getByRole('radio', { name: 'Jeden prípad' }).check();
  await page.getByRole('combobox', { name: 'Prípad' }).selectOption(j3.id);
  await page.getByRole('button', { name: 'Spustiť na tabuli' }).click();

  await opened(page, j3.title);
  await inBoard(page);
  expect(new URL(page.url()).hash).toBe('#tabula=j3');
  const big = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(big / normal).toBeGreaterThanOrEqual(1.4);
  await expect(page.getByRole('button', { name: 'Ukončiť tabuľu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Úvod', exact: true })).toHaveCount(0);

  // recall: the class votes, then „Prečo práve táto odpoveď?“, then the answer
  const recallRight = j3.recall?.options.find((o) => o.correct);
  if (!j3.recall || !recallRight) throw new Error('j3 recall');
  await vote(page, 'data-recall', recallRight.id, 'Prečo práve táto odpoveď?', '.choice.right');
  await page.getByRole('button', { name: j3.recall.button, exact: true }).click();
  await page.getByRole('button', { name: j3.intro.button, exact: true }).click();

  // scan: one piece of evidence per screen, no star rule, the bar does not cover the evidence
  await expect(page.locator('[data-evidence-page]')).toHaveCount(1);
  await expect(page.locator('[data-board-pager] .chip')).toHaveText(`Dôkaz 1 z ${j3.evidence.length}`);
  await expect(page.getByTestId('star-rule')).toHaveCount(0);
  expect(await page.locator('.scan-bar').evaluate((el) => getComputedStyle(el).position)).toBe('static');
  await axe(page);
  for (const [i, ev] of j3.evidence.entries()) {
    await expect(page.locator(`[data-evidence-page="${i + 1}"]`)).toBeVisible();
    for (const l of ev.lines) for (const sg of l.segments) if (sg.clue) await page.locator(clue(j3.evidence, sg.clue.id)).click();
    if (i < j3.evidence.length - 1) await page.getByRole('button', { name: 'Ďalší dôkaz' }).click();
  }
  await page.getByRole('button', { name: 'Predošlý dôkaz' }).click();
  await expect(page.locator('[data-evidence-page="1"]')).toBeVisible();
  await expect(page.locator('[data-evidence-page]')).toHaveCount(1);
  await page.getByRole('button', { name: j3.scan.button, exact: true }).click();

  // decision: the class's choice is only marked; „Ktorá stopa rozhodla?“; then the outcome
  const best = j3.decision.options.find((o) => o.outcome === 'best');
  if (!best) throw new Error('j3 best');
  await vote(page, 'data-option', best.id, 'Ktorá stopa rozhodla?', '.result');
  await expect(page.locator('.result.best')).toBeVisible();
  await axe(page);
  expect(await stored(page)).toBe(HOME);

  // Escape ends the board: back to „Pre učiteľov“, the hash leaves the address, normal type again
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-screen="teacher"]')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-board', '');
  expect(new URL(page.url()).hash).toBe('');
  expect(await stored(page)).toBe(HOME);
});

test('a #tabula link asks the parental gate first, a reload keeps the board, „Ukončiť tabuľu“ and Back go to „Pre učiteľov“', async ({ page }) => {
  // Zrušiť: the start screen, the link leaves the address
  await page.goto('./#tabula=stopa-1');
  await expect(page.getByRole('dialog', { name: 'Otázka pre dospelého' })).toContainText(BOARD_GATE);
  await page.getByRole('dialog').getByRole('button', { name: 'Zrušiť' }).click();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');

  await page.goto('./#tabula=stopa-1');
  await passGate(page, BOARD_GATE);
  await opened(page, j1.title);
  await inBoard(page);
  expect(await stored(page)).toBeNull();

  // reload keeps the mode (after the gate again)
  await page.reload();
  await passGate(page, BOARD_GATE);
  await opened(page, j1.title);
  await inBoard(page);
  expect(new URL(page.url()).hash).toBe('#tabula=stopa-1');

  // „Ukončiť tabuľu“
  await page.getByRole('button', { name: 'Ukončiť tabuľu' }).click();
  await expect(page.locator('[data-screen="teacher"]')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-board', '');
  // Back from the teacher screen: the start screen
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();

  // Back from the board case: „Pre učiteľov“
  await page.goto('./#tabula=j1');
  await passGate(page, BOARD_GATE);
  await opened(page, j1.title);
  await page.goBack();
  await expect(page.locator('[data-screen="teacher"]')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  expect(await stored(page)).toBeNull();
});

test('at 1920×1080 the board fits the width and the type grows; episodes vote at teach questions too', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('./#tabula=d4');
  await passGate(page, BOARD_GATE);
  await inBoard(page);
  const size = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(size).toBeGreaterThanOrEqual(36);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // play to the teach beat: scenes have „Ďalej“
  const teachAt = d4.beats.findIndex((b) => b.type === 'teach');
  for (let i = 0; i < teachAt; i++) await page.locator('section.episode > .btn').click();
  const teach = d4.beats[teachAt];
  if (teach?.type !== 'teach') throw new Error('d4 teach');
  const right = teach.questions[0]?.options.find((o) => o.correct);
  if (!right) throw new Error('d4 teach answer');
  await vote(page, 'data-quiz-option', right.id, 'Prečo práve táto odpoveď?', '.choice.right');
  await expect(page.locator('.choice.right .quiz-mark')).toHaveText('✓ Správna odpoveď');
  await axe(page);
  expect(await stored(page)).toBeNull();
});

/** In the viewport without scrolling (the sticky action row, QA 8). */
async function onScreen(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} not rendered`);
  const h = page.viewportSize()?.height ?? 0;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(h + 1);
}

test('a whole board case to its debrief, with the sound toggled, saves nothing, also after „Ukončiť tabuľu“', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k as string, v as string), [KEY, HOME]);
  await page.goto('./#tabula=j1');
  await passGate(page, BOARD_GATE);
  await opened(page, j1.title);
  await inBoard(page);

  // the sound changes on the board, in memory only
  const sound = page.getByRole('button', { name: /^Zvuk:/ });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: j1.intro.button, exact: true }).click();
  // a presentation clicker turns the evidence pages; the pager row stays on screen
  if (j1.evidence.length > 1) {
    await page.keyboard.press('PageDown');
    await expect(page.locator('[data-evidence-page="2"]')).toBeVisible();
    await page.keyboard.press('PageUp');
    await expect(page.locator('[data-evidence-page="1"]')).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-evidence-page="2"]')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-evidence-page="1"]')).toBeVisible();
    await onScreen(page, '[data-board-pager]');
  }
  for (const [i, ev] of j1.evidence.entries()) {
    for (const l of ev.lines) for (const sg of l.segments) if (sg.clue && !j1.scan.pre_found.includes(sg.clue.id)) await page.locator(clue(j1.evidence, sg.clue.id)).click();
    if (i < j1.evidence.length - 1) await page.keyboard.press('PageDown');
  }
  if (j1.evidence.length > 1) await onScreen(page, '[data-board-pager]');
  await page.getByRole('button', { name: j1.scan.button, exact: true }).click();

  const best = j1.decision.options.find((o) => o.outcome === 'best');
  if (!best) throw new Error('j1 best');
  await page.locator(`[data-option="${best.id}"]`).click();
  await onScreen(page, '[data-board-next]');
  await page.locator('[data-board-next]').click();
  // the clue question shows the clues found so far, and the action row stays on screen
  await expect(page.locator('[data-board-recap] li')).not.toHaveCount(0);
  await onScreen(page, '[data-board-reveal]');
  await page.getByRole('button', { name: 'Odhaliť odpoveď' }).click();
  await expect(page.locator('.result.best')).toBeVisible();
  await page.locator('section.screen > .btn').first().click();
  const tt = j1.trust_or_trap;
  if (tt) {
    for (const item of tt.items) {
      await page.getByRole('button', { name: item.answer === 'trust' ? tt.trust_label : tt.trap_label, exact: true }).click();
      await page.locator('section.screen > .btn, section.screen > .row > .btn').first().click();
    }
  }
  await expect(page.locator('section.debrief')).toBeVisible();
  expect(await stored(page)).toBe(HOME);

  await page.getByRole('button', { name: 'Ukončiť tabuľu' }).click();
  await expect(page.locator('[data-screen="teacher"]')).toBeVisible();
  // the stored sound is back, so the next ordinary save cannot write the board's toggle
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  expect(await stored(page)).toBe(HOME);
});

test('board retries: a tried verify way is marked, „Skúsiť inak“ focuses the first open option, Zrušiť on the gate focuses „Pre učiteľov“', async ({ page }) => {
  // Zrušiť (and Escape) on the projector gate: focus on the start screen's „Pre učiteľov“
  await page.goto('./#tabula=t1');
  await expect(page.getByRole('dialog', { name: 'Otázka pre dospelého' })).toContainText(BOARD_GATE);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Pre učiteľov' })).toBeFocused();

  await page.goto('./#tabula=t1');
  await passGate(page, BOARD_GATE);
  await page.getByRole('button', { name: t1.intro.button, exact: true }).click();
  for (const [i, ev] of t1.evidence.entries()) {
    for (const l of ev.lines) for (const sg of l.segments) if (sg.clue && !t1.scan.pre_found.includes(sg.clue.id)) await page.locator(clue(t1.evidence, sg.clue.id)).click();
    if (i < t1.evidence.length - 1) await page.getByRole('button', { name: 'Ďalší dôkaz' }).click();
  }
  await page.getByRole('button', { name: t1.scan.button, exact: true }).click();
  const best = t1.decision.options.find((o) => o.outcome === 'best');
  const wrongWay = t1.verify?.options.find((o) => o.outcome !== 'best');
  if (!best || !t1.verify || !wrongWay) throw new Error('t1 verify');
  // a teen decision: a slip, „Skúsiť inú radu“, the class votes again with the tried option marked (school pilot review)
  const slip = t1.decision.options.find((o) => o.outcome === 'bad');
  const okPick = t1.decision.options.find((o) => o.outcome === 'ok');
  if (!slip || !okPick) throw new Error('t1 slip');
  const letterOf = async (id: string) => (await page.locator(`[data-option="${id}"] .k`).textContent()) ?? '?';
  await vote(page, 'data-option', slip.id, 'Ktorá stopa rozhodla?', '.result');
  await page.getByRole('button', { name: 'Skúsiť inú radu' }).click();
  const triedSlip = page.locator(`[data-option="${slip.id}"]`);
  await expect(triedSlip.locator('.quiz-mark')).toHaveText('✗ Už vyskúšané');
  await expect(triedSlip).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-option]:not([aria-disabled])').first()).toBeFocused();
  // open options carry no aria-disabled at all; the prompt names only the open letters
  await expect(page.locator('[data-option][aria-disabled="false"]')).toHaveCount(0);
  await expect(page.locator('.board-prompt')).not.toContainText(await letterOf(slip.id));
  // the retry was a mouse click: no hover ring under the still pointer until it moves
  await expect(page.locator('[data-option][data-hover-off]')).toHaveCount(t1.decision.options.length);
  // nothing is scored on the board, so no practice note
  await expect(page.getByTestId('practice-note')).toHaveCount(0);
  // an `ok` pick (telling an adult, Red Line 8) is marked neutrally on the board too, never with ✗
  await vote(page, 'data-option', okPick.id, 'Ktorá stopa rozhodla?', '.result');
  await page.getByRole('button', { name: 'Skúsiť inú radu' }).click();
  const triedOk = page.locator(`[data-option="${okPick.id}"]`);
  await expect(triedOk.locator('.quiz-mark')).toHaveText('Už vyskúšané');
  await expect(triedOk).toHaveClass(/\btried\b/);
  await expect(triedOk).not.toHaveClass(/\bwrong\b/);
  await expect(page.locator('.board-prompt')).not.toContainText(await letterOf(okPick.id));
  await page.mouse.move(5, 5);
  await page.mouse.move(60, 60);
  await expect(page.locator('[data-option][data-hover-off]')).toHaveCount(0);
  await vote(page, 'data-option', best.id, 'Ktorá stopa rozhodla?', '.result');
  await expect(page.getByRole('button', { name: 'Skúsiť inú radu' })).toHaveCount(0);
  await page.locator('section.screen > .btn').first().click();
  await vote(page, 'data-option', wrongWay.id, 'Ktorá stopa rozhodla?', '.result');
  await page.getByRole('button', { name: 'Vybrať iný spôsob overenia' }).click();
  const tried = page.locator(`[data-option="${wrongWay.id}"]`);
  await expect(tried).toContainText('✗ Už vyskúšané');
  await expect(tried).toHaveAttribute('aria-disabled', 'true');
  await tried.click({ force: true });
  await expect(page.locator('[data-board-next]')).toHaveCount(0);

  // an episode choice: wrong, reveal, „Skúsiť inak“, focus on the first option not tried
  await page.goto('./#tabula=d4');
  await passGate(page, BOARD_GATE);
  const choiceAt = d4.beats.findIndex((b) => b.type === 'choice');
  const choice = d4.beats[choiceAt];
  if (choice?.type !== 'choice') throw new Error('d4 choice');
  for (let i = 0; i < choiceAt; i++) {
    const b = d4.beats[i];
    if (b?.type === 'teach') {
      for (const q of b.questions) {
        const right = q.options.find((o) => o.correct);
        await page.locator(`[data-quiz-option="${right?.id}"]`).click();
        await page.locator('[data-board-next]').click();
        await page.locator('[data-board-reveal]').click();
        await page.locator('section.episode > .btn').click();
      }
    } else await page.locator('section.episode > .btn').click();
  }
  const wrong = choice.options.find((o) => o.outcome !== 'best');
  if (!wrong) throw new Error('d4 wrong');
  await vote(page, 'data-choice', wrong.id, 'Ktorá stopa rozhodla?', '.calm.retry');
  await page.getByRole('button', { name: 'Skúsiť inak' }).click();
  const first = page.locator('[data-board-vote] .choice:not([aria-disabled="true"])').first();
  await expect(first).toBeFocused();
  expect(await stored(page)).toBeNull();
});
