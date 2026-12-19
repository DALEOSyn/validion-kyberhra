import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { prepareClipboard, readClipboard } from './clipboard.ts';
import { startOwnServer } from './own-server.ts';
import { axe, playBestPath } from './play.ts';

/**
 * Lesson links and „Pre učiteľov“ (Roman, 2026-12-19; src/engine/lesson.ts, src/ui/TeacherScreen.tsx). A link opens a
 * lesson or one case for this session only: earlier cases are never marked closed, real plays are saved as usual.
 */
const loaded = loadContent(resolve(import.meta.dirname, '../../content'));
const content = loaded.content;
if (!content) throw new Error(loaded.errors.join('\n'));
const junior = content.tracks.find((t) => t.id === 'junior');
if (!junior) throw new Error('junior track missing');
const [j1, j2, j3, j4] = junior.cases.map((id) => content.cases[id]);
if (!j1 || !j2 || !j3 || !j4) throw new Error('junior cases missing');
const d3 = content.episodes['d3-nezname-cislo'];
if (!d3) throw new Error('d3 missing');

const KEY = 'stopa.progress.v1';
const HOME = JSON.stringify({ version: 1, cases: { [j1.id]: { stars: 2, closed: true, plays: 3 } }, lastTrack: 'telefon', sound: false, wallpaper: null });

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  errors.set(page, errs);
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push(e.message));
  // nothing leaves the device (Red Line 7): every request goes to the game's own address
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !url.protocol.startsWith('data')) errs.push(`external request: ${req.url()}`);
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);
/** The case or episode now open, by the page's h1 („Kancelária STOPA: Zámok na účte“); a case may open on its recall step. */
const opened = (page: Page, track: string, title: string) => expect(page.getByRole('heading', { name: `${track}: ${title}`, level: 1 })).toBeAttached();

test('#hodina=stopa-2 in a clean browser opens J3, writes nothing, and Back goes to the track, then the start screen', async ({ page }) => {
  await page.goto('./#hodina=stopa-2');
  await opened(page, junior.title, j3.title);
  await expect(page.locator('.chip').first()).toContainText('Prípad 3 z 4');
  expect(await stored(page)).toBeNull();
  await axe(page);

  // Back: the track screen, where the lesson's cases are open for this session and J2 is still locked
  await page.goBack();
  await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
  await expect(page.locator(`[data-case="${j3.id}"]`)).toHaveAttribute('aria-disabled', 'false');
  await expect(page.locator(`[data-case="${j4.id}"]`)).toHaveAttribute('aria-disabled', 'false');
  await expect(page.locator(`[data-case="${j2.id}"]`)).toHaveAttribute('aria-disabled', 'true');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  expect(await stored(page)).toBeNull();
});

test('a link in another letter case opens in its canonical form; Back goes to the track, then the start screen, and the link leaves the address', async ({ page }) => {
  for (const variant of ['#Hodina=stopa-1', '#HODINA=STOPA-1', '#pripad=j1-drak-zadarmo']) {
    await page.goto('about:blank');
    await page.goto(`./${variant}`);
    await opened(page, junior.title, j1.title);
    const canonical = variant.startsWith('#pripad') ? '#pripad=j1' : '#hodina=stopa-1';
    expect(new URL(page.url()).hash).toBe(canonical);
    await page.goBack();
    await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
    // QA minor 2: a reload now opens the start screen, not the case again
    await expect.poll(() => new URL(page.url()).hash).toBe('');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  }
  // Forward from the start screen opens the lesson again
  await page.goForward();
  await opened(page, junior.title, j1.title);
  await page.goBack();
  await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
  expect(await stored(page)).toBeNull();
});

test('a lesson link keeps the home progress: earlier cases stay as they were, real plays are saved as usual', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(([k, v]) => localStorage.setItem(k ?? '', v ?? ''), [KEY, HOME]);
  // a fresh load (goto to a hash of the open page would only change the hash)
  await page.goto('./#hodina=stopa-2');
  await page.reload();
  await opened(page, junior.title, j3.title);
  expect(await stored(page)).toBe(HOME);

  // lesson 2 to the end: J3, then J4 from the debrief, the arc scene and the completion screen
  await playBestPath(page, j3);
  const after3 = JSON.parse((await stored(page)) ?? '{}');
  expect(after3.cases[j1.id]).toEqual({ stars: 2, closed: true, plays: 3 });
  expect(after3.cases[j2.id]).toBeUndefined();
  expect(after3.cases[j3.id]).toMatchObject({ closed: true, plays: 1 });
  expect(after3.lastTrack).toBe('telefon');
  for (const next of ['Stopy', 'Ak sa to už stalo', 'Stopa v príbehu']) await page.getByRole('button', { name: `Ďalej: ${next}` }).click();
  await page.getByRole('button', { name: `Ďalší prípad: ${j4.title}` }).click();
  await playBestPath(page, j4);
  for (const next of ['Stopy', 'Ak sa to už stalo', 'Stopa v príbehu']) await page.getByRole('button', { name: `Ďalej: ${next}` }).click();
  await page.getByRole('button', { name: j4.arc_scene?.button ?? '', exact: true }).click();
  await page.getByRole('button', { name: junior.completion.button, exact: true }).click();
  await expect(page.getByRole('heading', { name: junior.completion.stamp, level: 2 })).toBeFocused();
  await axe(page);

  // the stored progress counts only real closes: J2 is still open, so the badge line on the track screen stays hidden
  const end = JSON.parse((await stored(page)) ?? '{}');
  expect(Object.keys(end.cases).sort()).toEqual([j1.id, j3.id, j4.id].sort());
  await page.getByRole('button', { name: 'Späť na prípady' }).click();
  await expect(page.getByTestId('track-done')).toHaveCount(0);
});

test('a single case and a single episode open directly; an unknown link opens the start screen calmly', async ({ page }) => {
  await page.goto('./#pripad=j4');
  await opened(page, junior.title, j4.title);
  await page.goto('./#diel=d3');
  await expect(page.locator('.episode')).toBeVisible();
  await expect(page.locator('.chip').first()).toContainText('Diel 3 z 4');
  for (const bad of ['#hodina=stopa-7', '#pripad=j1&trieda=5a', '#nieco']) {
    await page.goto(`./${bad}`);
    await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
    await expect(page.getByTestId('unknown-link')).toHaveText('Tento odkaz hra nepozná. Vyber si trasu tu.');
    // the unknown hash leaves the address, so a reload is a plain start
    expect(new URL(page.url()).hash).toBe('');
  }
  expect(await stored(page)).toBeNull();
  await axe(page);
});

test('a link pasted into an open game opens it too', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    location.hash = '#pripad=j2';
  });
  await opened(page, junior.title, j2.title);
  // Back returns to where the link came from: the track screen of the open case first
  await page.goBack();
  await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
});

test('a lesson link reloads offline (the service worker serves the same page for every hash)', async ({ page, context, browserName }) => {
  const own = await startOwnServer('dist');
  try {
    await page.goto(own.url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await own.stop();
    if (browserName !== 'webkit') await context.setOffline(true);
    await page.goto(`${own.url}#hodina=ozvena-2`);
    await page.reload();
    const t3 = content.cases['t3-bez-signalu'];
    await opened(page, 'Ozvena', t3?.title ?? '');
    await context.setOffline(false);
  } finally {
    await own.stop();
  }
});

/** Solves the parental gate („Napíšte číslom, koľko je … krát ….“). */
const WORDS: Record<string, number> = {
  jedenásť: 11, dvanásť: 12, trinásť: 13, štrnásť: 14, pätnásť: 15, šestnásť: 16, sedemnásť: 17, osemnásť: 18, devätnásť: 19,
  tri: 3, štyri: 4, päť: 5, šesť: 6, sedem: 7, osem: 8, deväť: 9,
};
async function passGate(page: Page) {
  const gate = page.getByRole('dialog', { name: 'Otázka pre dospelého' });
  await expect(gate).toContainText('Táto časť je pre učiteľov. Najprv ju potvrdí dospelý.');
  const task = (await page.locator('#gate-task').textContent()) ?? '';
  const m = /koľko je (\S+) krát (\S+)\./.exec(task);
  const n = (WORDS[m?.[1] ?? ''] ?? 0) * (WORDS[m?.[2] ?? ''] ?? 0);
  await gate.getByRole('textbox', { name: 'Výsledok číslom' }).fill(String(n));
  await gate.getByRole('button', { name: 'Pokračovať' }).click();
}

test('„Pre učiteľov“ is behind the parental gate; it copies the class link, shows a local QR code and starts the lesson', async ({ page, context, browserName }) => {
  await prepareClipboard(context, page, browserName);
  await page.goto('./');
  const open = page.getByRole('button', { name: 'Pre učiteľov' });

  // Zrušiť closes the gate and nothing opens; focus returns to the button
  await open.click();
  await page.getByRole('dialog', { name: 'Otázka pre dospelého' }).getByRole('button', { name: 'Zrušiť' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(page.locator('[data-screen="teacher"]')).toHaveCount(0);

  await open.click();
  await passGate(page);
  await expect(page.getByRole('heading', { name: 'Pre učiteľov', level: 2 })).toBeFocused();
  await axe(page);

  // pick Kancelária STOPA, 2. hodina: the link is the game's own address and the hash, nothing else
  await page.getByRole('radio', { name: /Kancelária STOPA · 5\. a 6\. ročník/ }).check();
  await page.getByRole('radio', { name: /2\. hodina/ }).check();
  const origin = new URL(page.url()).origin;
  const base = origin + new URL(page.url()).pathname;
  const link = page.locator('[data-lesson-link]');
  await expect(link).toHaveValue(`${base}#hodina=stopa-2`);
  await page.getByRole('button', { name: 'Kopírovať odkaz pre triedu' }).click();
  await expect(page.locator('[data-screen="teacher"] [role="status"]')).toHaveText('Odkaz je skopírovaný.');
  expect(await readClipboard(page, browserName)).toBe(`${base}#hodina=stopa-2`);

  // one case: the select lists the track's cases
  await page.getByRole('radio', { name: 'Jeden prípad' }).check();
  await page.getByRole('combobox', { name: 'Prípad' }).selectOption(j3.id);
  await expect(link).toHaveValue(`${base}#pripad=j3`);

  // QR code: drawn here as SVG from the link (tests/unit/lesson-qr.test.ts decodes the drawn modules), and scrolled into view
  await page.getByRole('radio', { name: /2\. hodina/ }).check();
  await page.getByRole('button', { name: 'Zobraziť QR kód' }).click();
  const qr = page.locator('svg.qr');
  await expect(qr).toBeVisible();
  const text = await qr.getAttribute('data-qr-text');
  expect(text).toBe(`${base}#hodina=stopa-2`);
  expect(text?.startsWith(origin + '/')).toBe(true);
  await expect(qr).toHaveAttribute('aria-label', new RegExp(`Odkaz: ${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}#hodina=stopa-2`));
  await expect(qr).toBeInViewport();
  await expect(page.locator('[data-qr-pupil]')).toHaveText('Tento kód je z tejto triedy. Po otvorení skontroluj, že je to táto hra a nič od teba nepýta.');
  await expect(page.locator('[data-qr]')).toContainText('Žiakom povedzte, že kód je od vás, a nech po otvorení skontrolujú, že sa otvorila táto hra a nič nepýta, ani prihlásenie, ani kód.');
  await axe(page);

  // the other track's episode picker says „Jeden diel“
  await page.getByRole('radio', { name: /Môj prvý telefón/ }).check();
  await page.getByRole('radio', { name: 'Jeden diel' }).check();
  await expect(link).toHaveValue(`${base}#diel=d1`);

  // Spustiť teraz: the lesson opens here, and the address carries the link (a reload keeps it)
  await page.getByRole('radio', { name: /Kancelária STOPA/ }).check();
  await page.getByRole('radio', { name: /2\. hodina/ }).check();
  await page.getByRole('button', { name: 'Spustiť teraz' }).click();
  await opened(page, junior.title, j3.title);
  expect(new URL(page.url()).hash).toBe('#hodina=stopa-2');
  await page.reload();
  await opened(page, junior.title, j3.title);
  expect(await stored(page)).toBeNull();
});

test('the teacher screen: Back returns to the start screen and its button', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Pre učiteľov' }).click();
  await passGate(page);
  await expect(page.locator('[data-screen="teacher"]')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pre učiteľov' })).toBeFocused();
});

test('„Späť na úvod“ on the teacher screen leaves no dead history entry: the next Back leaves the game', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('./');
  const open = page.getByRole('button', { name: 'Pre učiteľov' });
  await open.click();
  await passGate(page);
  await expect(page.locator('[data-screen="teacher"]')).toBeVisible();
  await page.getByRole('button', { name: 'Späť na úvod' }).click();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  await expect(open).toBeFocused();
  // the game's base entry, not the teacher screen's
  expect(await page.evaluate(() => history.state)).toEqual({ stopa: 'root' });
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});

test('a lesson link gives the first-play answer order even where the case was played before (one order for the class)', async ({ page }) => {
  const order = () => page.locator('[data-recall]').evaluateAll((els) => els.map((e) => e.getAttribute('data-recall')));
  await page.goto('./#pripad=j3');
  await page.reload();
  await expect(page.locator('[data-recall]').first()).toBeVisible();
  const fresh = await order();
  // a school computer where earlier classes finished J3 five times
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ version: 1, cases: { 'j2-kod-pre-kamarata': { stars: 1, closed: true }, 'j3-zamok-na-ucte': { stars: 1, closed: true, plays: 5 } }, lastTrack: null, sound: false })), KEY);
  await page.reload();
  await expect(page.locator('[data-recall]').first()).toBeVisible();
  expect(await order()).toEqual(fresh);
});

test('at 1440×900 the QR code scrolls into view when shown (QA minor 3)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Pre učiteľov' }).click();
  await passGate(page);
  await page.getByRole('button', { name: 'Zobraziť QR kód' }).click();
  await expect(page.locator('svg.qr')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-qr-pupil]')).toBeInViewport();
});
