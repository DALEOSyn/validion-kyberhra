import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import type { Episode } from '../../src/content/schema.ts';
import { axe } from './play.ts';

/** „Môj prvý telefón“: scenes, the quiz, the end card with the refrain, and the track's completion screen. */
const loaded = loadContent(resolve(import.meta.dirname, '../../content'));
const track = loaded.content?.tracks.find((t) => t.id === 'telefon');
const episodes = loaded.content?.episodes ?? {};
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  errors.set(page, errs);
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push(e.message));
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

async function setProgress(page: Page, cases: Record<string, { stars: number; closed: boolean }>) {
  await page.goto('./');
  await page.evaluate((v) => localStorage.setItem('stopa.progress.v1', v), JSON.stringify({ version: 1, cases, lastTrack: null, sound: false }));
  await page.goto('./');
}

/** Clicks through every scene (checking each heading takes focus) to the first quiz question. */
async function playScenes(page: Page, e: Episode, check = false) {
  for (const [i, sc] of e.scenes.entries()) {
    const h = page.getByRole('heading', { level: 2, name: new RegExp(`Scéna ${i + 1}: ${sc.title.replace(/[?.]/g, '\\$&')}`) });
    await expect(h).toBeFocused();
    for (const l of sc.lines.slice(0, 2)) await expect(page.locator('.chat')).toContainText(l.text);
    if (sc.artefact) await expect(page.getByRole('figure', { name: sc.artefact.aria_label })).toBeVisible();
    if (check && i === 0) await axe(page);
    await page.getByRole('button', { name: i === e.scenes.length - 1 ? 'Ďalej: kvíz' : 'Ďalšia scéna', exact: true }).click();
  }
}

/** Answers every question right and opens the end card. */
async function playQuiz(page: Page, e: Episode) {
  for (const [i, q] of e.quiz.questions.entries()) {
    await expect(page.locator('.quiz-count')).toHaveText(`Otázka ${i + 1} z ${e.quiz.questions.length}`);
    await page.locator(`[data-quiz-option="${q.options.find((o) => o.correct)?.id}"]`).click();
    await expect(page.locator('.tip')).toContainText(`Správne. ${q.feedback}`);
    const next = page.getByRole('button', { name: i === e.quiz.questions.length - 1 ? 'Ukázať výsledok' : e.quiz.button, exact: true });
    await expect(next).toBeFocused();
    await next.click();
  }
}

test('the start screen offers the third track with its own theme', async ({ page }) => {
  if (!track) throw new Error('track telefon missing');
  await page.goto('./');
  const card = page.locator('[data-track="telefon"]');
  await expect(card).toHaveAttribute('data-theme', 'telefon');
  await expect(card).toContainText(track.title);
  await expect(card).toContainText(`Uzavreté: 0/${track.cases.length}`);
  await card.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'telefon');
  await expect(page.locator(`[data-case="${track.cases[1]}"]`)).toHaveAttribute('aria-disabled', 'true');
  await axe(page);
});

for (const id of track?.cases ?? []) {
  test(`episode ${id}: scenes, quiz with all right answers, end card with rule and refrain`, async ({ page }) => {
    const e = episodes[id];
    if (!e || !track) throw new Error('fixtures missing');
    await setProgress(page, Object.fromEntries(track.cases.filter((x) => x !== id).map((x) => [x, { stars: 0, closed: true }])));
    await page.locator('[data-track="telefon"]').click();
    await page.locator(`[data-case="${id}"]`).click();
    await playScenes(page, e, true);
    await axe(page);
    await playQuiz(page, e);
    await expect(page.getByText(`Správne odpovede: ${e.quiz.questions.length} z ${e.quiz.questions.length}`)).toBeVisible();
    await expect(page.getByText(e.rule)).toBeVisible();
    await expect(page.locator('.refrain')).toHaveText(track.refrain ?? '');
    await expect(page.getByText('116 111').first()).toBeVisible();
    await axe(page);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stopa.progress.v1') ?? '{}') as { cases: Record<string, { stars: number }> });
    expect(saved.cases[id]?.stars).toBe(e.quiz.questions.length);
  });
}

test('a wrong answer shows the right one and the feedback, and costs only that star', async ({ page }) => {
  const e = episodes['d1-prvy-telefon'];
  if (!e) throw new Error('fixture missing');
  await setProgress(page, {});
  await page.locator('[data-track="telefon"]').click();
  await page.locator('[data-case="d1-prvy-telefon"]').click();
  await playScenes(page, e);
  const q = e.quiz.questions[0];
  const wrong = q?.options.find((o) => !o.correct);
  await page.locator(`[data-quiz-option="${wrong?.id}"]`).click();
  await expect(page.locator('.tip')).toContainText('Tentoraz nie. Správne je');
  await expect(page.locator('.choice.right')).toHaveCount(1);
  // a second tap changes nothing
  await page.locator(`[data-quiz-option="${q?.options.find((o) => o.correct)?.id}"]`).click({ force: true });
  await expect(page.locator('.tip')).toContainText('Tentoraz nie.');
  await page.getByRole('button', { name: e.quiz.button, exact: true }).click();
  for (const [i, qq] of e.quiz.questions.slice(1).entries()) {
    await page.locator(`[data-quiz-option="${qq.options.find((o) => o.correct)?.id}"]`).click();
    await page.getByRole('button', { name: i === e.quiz.questions.length - 2 ? 'Ukázať výsledok' : e.quiz.button, exact: true }).click();
  }
  await expect(page.getByText(`Správne odpovede: ${e.quiz.questions.length - 1} z ${e.quiz.questions.length}`)).toBeVisible();
});

test('leaving during the quiz asks first; leaving during the scenes does not', async ({ page }) => {
  const e = episodes['d1-prvy-telefon'];
  if (!e) throw new Error('fixture missing');
  await setProgress(page, {});
  await page.locator('[data-track="telefon"]').click();
  await page.locator('[data-case="d1-prvy-telefon"]').click();
  await page.getByRole('button', { name: 'Úvod', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();
  await page.locator('[data-track="telefon"]').click();
  await page.locator('[data-case="d1-prvy-telefon"]').click();
  await playScenes(page, e);
  await page.getByRole('button', { name: 'Úvod', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Odísť z kvízu?');
  await expect(page.getByRole('button', { name: 'Zostať v kvíze' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.quiz-count')).toBeVisible();
});

test('after the last episode the completion screen lists both rules and the refrain', async ({ page }) => {
  if (!track) throw new Error('track missing');
  const last = episodes[track.cases[track.cases.length - 1] ?? ''];
  if (!last) throw new Error('fixture missing');
  await setProgress(page, Object.fromEntries(track.cases.slice(0, -1).map((x) => [x, { stars: 1, closed: true }])));
  await page.locator('[data-track="telefon"]').click();
  await expect(page.getByTestId('track-done')).toHaveCount(0);
  await page.locator(`[data-case="${last.id}"]`).click();
  await playScenes(page, last);
  await playQuiz(page, last);
  await page.getByRole('button', { name: track.completion.button, exact: true }).click();
  await expect(page.getByRole('heading', { name: track.completion.stamp, level: 2 })).toBeFocused();
  for (const id of track.cases) await expect(page.locator(`[data-rule="${id}"]`)).toContainText(episodes[id]?.rule ?? 'x');
  await expect(page.locator('[data-rule]').first()).toContainText('Diel č. 1');
  await expect(page.locator('svg[data-badge="phone"]')).toBeVisible();
  await expect(page.locator('.refrain')).toHaveText(track.refrain ?? '');
  await axe(page);
  await page.getByRole('button', { name: 'Späť na diely' }).click();
  await expect(page.getByTestId('track-done')).toBeVisible();
});
