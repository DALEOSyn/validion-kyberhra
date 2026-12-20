import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { axe, openTrack, playBestPath, startName } from './play.ts';

/** Track completion (GDD §7): the last case's arc scene leads to the completion screen, which reopens from the track. */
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

async function noHorizontalScroll(page: Page) {
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(w.scroll).toBeLessThanOrEqual(w.client);
}

// Detective tracks only; the episodes track has its own spec (episodes.spec.ts).
for (const t of (loaded.content?.tracks ?? []).filter((x) => x.kind === 'cases')) {
  const cases = loaded.content?.cases ?? {};
  const lastId = t.cases[t.cases.length - 1];
  const last = lastId ? cases[lastId] : undefined;

  test(`${t.id}: the last case leads through the arc scene to the completion screen, which reopens from the track`, async ({ page }) => {
    if (!last?.arc_scene) throw new Error('the last case needs an arc scene');
    const rules = t.cases.map((id) => cases[id]?.debrief.rule ?? '');
    const heading = page.getByRole('heading', { name: t.completion.stamp, level: 2 });

    // every case but the last is closed: the track is not complete yet
    await page.goto('./');
    const before = Object.fromEntries(t.cases.slice(0, -1).map((x) => [x, { stars: 1, closed: true }]));
    await page.evaluate((v) => localStorage.setItem('stopa.progress.v1', v), JSON.stringify({ version: 1, cases: before, lastTrack: null, sound: false }));
    await page.goto('./');
    await openTrack(page, t.id);
    await expect(page.getByTestId('track-done')).toHaveCount(0);

    await page.locator(`[data-case="${last.id}"]`).click();
    await playBestPath(page, last);
    for (const next of ['Stopy', 'Ak sa to už stalo', 'Stopa v príbehu']) await page.getByRole('button', { name: `Ďalej: ${next}` }).click();
    await page.getByRole('button', { name: last.arc_scene.button, exact: true }).click();

    // the arc scene: the GDD beats, no rules (they are on the completion screen)
    await expect(page.getByRole('heading', { name: last.arc_scene.stamp })).toBeFocused();
    for (const l of last.arc_scene.lines) await expect(page.locator('.chat')).toContainText(l.text);
    for (const r of rules) await expect(page.getByText(r)).toHaveCount(0);
    await axe(page);

    // keyboard: the completion button opens the screen and focus moves to its heading
    const open = page.getByRole('button', { name: t.completion.button, exact: true });
    await open.focus();
    await page.keyboard.press('Enter');
    await expect(heading).toBeFocused();
    await expect(page.getByRole('heading', { name: `${t.title}: ${t.completion.badge}`, level: 1 })).toBeAttached();
    await expect(page.getByRole('heading', { name: t.completion.badge, level: 3 })).toBeVisible();
    await expect(page.getByText(t.completion.card)).toBeVisible();
    await expect(page.locator('.done-line')).toHaveText(t.completion.done);
    await expect(page.locator('.badge-card svg')).toHaveAttribute('data-badge', t.theme === 'teen' ? 'mic' : 'lens');
    await expect(page.getByRole('heading', { name: t.completion.rules_title, level: 3 })).toBeVisible();
    // the four rules are the cases' debrief rules, in order
    await expect(page.locator('.done-rules .rule')).toHaveText(rules);
    await expect(page.getByRole('heading', { name: 'Ak sa to už stalo', level: 3 })).toBeVisible();
    await expect(page.getByText(t.completion.if_it_happened)).toBeVisible();
    await expect(page.locator('.help-line')).toContainText('116 111');
    await axe(page);

    // back to the track: a completed state with the badge and a button that reopens the screen
    await page.getByRole('button', { name: 'Späť na prípady' }).click();
    await expect(page.getByTestId('track-done')).toContainText(t.completion.badge);
    await expect(page.getByTestId('track-done')).toContainText(t.completion.done);
    await axe(page);

    // it is derived from saved progress, so it survives a reload
    await page.reload();
    await openTrack(page, t.id);
    await page.getByTestId('track-done').getByRole('button', { name: t.completion.button }).click();
    await expect(heading).toBeFocused();
    await expect(page.locator('.done-rules .rule')).toHaveText(rules);

    // browser Back returns to the track screen
    await page.goBack();
    await expect(page.getByTestId('track-done')).toBeVisible();

    // 320 px reflow (WCAG 1.4.10): no sideways scrolling on the completion screen or the track screen
    await page.setViewportSize({ width: 320, height: 640 });
    await noHorizontalScroll(page);
    await page.getByTestId('track-done').getByRole('button').click();
    await expect(heading).toBeFocused();
    await noHorizontalScroll(page);
    await axe(page);
  });
}

test('the completed state and the completion button stay hidden until every case is closed, and reset clears them', async ({ page }) => {
  const junior = loaded.content?.tracks.find((t) => t.id === 'junior');
  if (!junior) throw new Error('junior track missing');
  await page.goto('./');
  const all = Object.fromEntries(junior.cases.map((x) => [x, { stars: 0, closed: true }]));
  await page.evaluate((v) => localStorage.setItem('stopa.progress.v1', v), JSON.stringify({ version: 1, cases: all, lastTrack: null, sound: false }));
  await page.goto('./');
  // the start button offers a calm replay once every case is closed
  await page.locator('[data-track="junior"]').click();
  await expect(page.locator('[data-track-start="junior"]')).toHaveAttribute('data-start-kind', 'again');
  await expect(page.locator('[data-track-start="junior"]')).toHaveAccessibleName(startName(junior.start.again, junior.title));
  await openTrack(page, 'junior');
  // any stars are enough (0 here)
  await expect(page.getByTestId('track-done')).toBeVisible();
  await page.getByRole('button', { name: 'Vymazať postup' }).click();
  await page.getByRole('button', { name: 'Áno, vymazať' }).click();
  await expect(page.getByTestId('track-done')).toHaveCount(0);
  // no new storage key: only the versioned progress record
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('stopa.')));
  expect(keys).toEqual(['stopa.progress.v1']);
});
