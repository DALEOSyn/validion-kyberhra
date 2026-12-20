import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { itemRule } from '../../src/engine/progress.ts';
import { axe, openTrack } from './play.ts';

/** „Opakovanie“ (plan package 6, issue #16): opened from the completion card, answered, left; nothing is stored. */
const loaded = loadContent(resolve(import.meta.dirname, '../../content'));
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
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !url.protocol.startsWith('data')) throw new Error(`external request: ${req.url()}`);
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

/** Everything the game keeps in localStorage, as one comparable value. */
const storage = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));

for (const t of loaded.content?.tracks ?? []) {
  const items = t.kind === 'episodes' ? (loaded.content?.episodes ?? {}) : (loaded.content?.cases ?? {});
  const recap = t.recap;

  test(`${t.id}: the recap opens from the completion card, explains each answer, can be left, and stores nothing`, async ({ page }) => {
    if (!recap) throw new Error(`${t.id} has no recap`);
    await page.goto('./');
    const all = Object.fromEntries(t.cases.map((x) => [x, { stars: 1, closed: true }]));
    await page.evaluate((v) => localStorage.setItem('stopa.progress.v1', v), JSON.stringify({ version: 1, cases: all, lastTrack: t.id, sound: false }));
    await page.goto('./');
    await openTrack(page, t.id);
    await page.getByTestId('track-done').getByRole('button', { name: t.completion.button }).click();
    await expect(page.getByRole('heading', { name: t.completion.stamp, level: 2 })).toBeFocused();
    const before = await storage(page);

    // the entry on the completion card
    const open = page.getByRole('button', { name: recap.button, exact: true });
    await open.click();
    await expect(page.getByRole('heading', { name: recap.title, level: 2 })).toBeFocused();
    await expect(page.getByText(recap.intro)).toBeVisible();
    await expect(page.locator('.quiz-count')).toHaveText(`Otázka 1 z ${recap.questions.length}`);
    // no score, stars or timer
    await expect(page.locator('[data-screen="recap"] .stars, [data-screen="recap"] .mini-stars, [data-screen="recap"] [role="timer"]')).toHaveCount(0);
    await axe(page);

    // question 1, a wrong answer: the calm line, the reason and the item's rule
    const q1 = recap.questions[0];
    const wrong = q1?.options.find((o) => !o.correct);
    if (!q1 || !wrong) throw new Error('no wrong option');
    await expect(page.locator('[data-recap-question]')).toHaveText(q1.question);
    await page.locator(`[data-recap-option="${wrong.id}"]`).click();
    await expect(page.locator('[data-recap-calm]')).toHaveText('Toto sa môže stať komukoľvek.');
    // focus goes to the feedback (read in full by a screen reader), and the next button follows it in tab order
    await expect(page.locator('[data-recap-why]')).toBeFocused();
    await expect(page.locator('[data-recap-why]')).toContainText(q1.feedback);
    const item1 = items[q1.item];
    if (!item1) throw new Error(`no item ${q1.item}`);
    await expect(page.locator('[data-recap-rule]')).toContainText(itemRule(item1));
    await expect(page.locator(`[data-recap-option="${wrong.id}"]`)).toContainText('Tvoja odpoveď');
    await expect(page.locator('.choice.right')).toContainText(q1.options.find((o) => o.correct)?.text ?? '');
    // a second tap changes nothing
    await page.locator('.choice.right').click({ force: true });
    await expect(page.locator('[data-recap-calm]')).toBeVisible();
    await axe(page);

    await expect(page.locator('[data-recap-why] + button')).toHaveText('Ďalšia otázka');
    // the marks wrap inside their card, also at 360 px (WCAG 1.4.10)
    for (const c of await page.locator('[data-screen="recap"] .choice').all()) {
      const mark = c.locator('.quiz-mark');
      if (!(await mark.count())) continue;
      const [cb, mb] = [await c.boundingBox(), await mark.boundingBox()];
      expect(mb && cb && mb.x + mb.width <= cb.x + cb.width + 0.5, 'mark inside its card').toBe(true);
    }

    // question 2, the right answer: no calm line, the reason and the rule
    await page.getByRole('button', { name: 'Ďalšia otázka' }).click();
    await expect(page.locator('.quiz-count')).toBeFocused();
    const q2 = recap.questions[1];
    const right = q2?.options.find((o) => o.correct);
    if (!q2 || !right) throw new Error('no right option');
    await page.locator(`[data-recap-option="${right.id}"]`).click();
    await expect(page.locator('[data-recap-calm]')).toHaveCount(0);
    await expect(page.locator('[data-recap-why]')).toContainText(`Správne. ${q2.feedback}`);
    await expect(page.locator('[data-recap-why]')).toBeFocused();

    // leave mid-way: back on the card, focus on the recap button
    await page.getByRole('button', { name: 'Späť na záverečnú kartu' }).click();
    await expect(open).toBeFocused();
    await expect(page.getByText(t.completion.card)).toBeVisible();

    // open again and answer to the end
    await open.click();
    await expect(page.locator('.quiz-count')).toHaveText(`Otázka 1 z ${recap.questions.length}`);
    for (const [k, q] of recap.questions.entries()) {
      const r = q.options.find((o) => o.correct);
      await page.locator(`[data-recap-option="${r?.id}"]`).click();
      await page.getByRole('button', { name: k === recap.questions.length - 1 ? 'Hotovo' : 'Ďalšia otázka' }).click();
    }
    await expect(page.locator('[data-recap-done]')).toHaveText(recap.done);
    await expect(page.locator('[data-recap-done]')).toBeFocused();
    await expect(page.locator('[data-screen="recap"]')).not.toContainText(/\d+ z \d+/);
    await axe(page);
    await page.getByRole('button', { name: 'Späť na záverečnú kartu' }).click();
    await expect(open).toBeFocused();

    // nothing was written
    expect(await storage(page)).toBe(before);
  });
}
