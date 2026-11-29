import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { SEND_PORT } from '../../playwright.config.ts';

/**
 * The adults' pages from content/legal.yaml (src/ui/Legal.tsx), opened from „O hre“: each page opens with its heading
 * focused, has no links, passes axe, and goes back to „O hre“ with focus on the button that opened it, by button or
 * by Escape. They are part of the bundle, so they work offline too.
 */

const legal = loadContent(resolve(import.meta.dirname, '../../content')).content?.legal;
if (!legal) throw new Error('content/legal.yaml did not load');
const PAGES = legal.pages;

async function axe(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  errors.set(page, errs);
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !url.protocol.startsWith('data')) errs.push(`external request: ${req.url()}`);
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

async function openAbout(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'O hre' }).click();
  await expect(page.getByRole('heading', { name: 'O hre', level: 2 })).toBeFocused();
  await expect(page.getByRole('heading', { name: legal?.heading ?? '' })).toBeVisible();
}

for (const p of PAGES) {
  test(`„${p.title}“ opens from „O hre“, passes axe and goes back by button and by Escape`, async ({ page }) => {
    await openAbout(page);
    const opener = page.locator(`[data-legal-open="${p.id}"]`);
    await expect(opener).toHaveText(p.title);

    // by keyboard: Enter opens the page with its heading focused
    await opener.focus();
    await page.keyboard.press('Enter');
    const view = page.locator(`[data-screen="legal"][data-legal="${p.id}"]`);
    await expect(view.getByRole('heading', { name: p.title, level: 2 })).toBeFocused();
    await expect(page.locator('main h1.sr-only')).toHaveText(`O hre: ${p.title}`);
    await expect(view.getByText(p.updated)).toBeVisible();
    for (const s of p.sections) await expect(view.getByRole('heading', { name: s.heading, level: 3 })).toBeVisible();
    // „O hre“ itself is hidden meanwhile; the page is plain text with no links
    await expect(page.locator('[data-screen="about"]')).toBeHidden();
    await expect(page.locator('main a')).toHaveCount(0);
    await axe(page);

    // the back button returns to „O hre“ with focus on the opener
    await view.getByRole('button', { name: 'Späť na „O hre“' }).click();
    await expect(view).toHaveCount(0);
    await expect(page.locator('[data-screen="about"]')).toBeVisible();
    await expect(opener).toBeFocused();
    await expect(page.locator('main h1.sr-only')).toHaveText('O hre');

    // Escape goes back one level only: from the page to „O hre“, then from „O hre“ to the start screen
    await opener.click();
    await expect(view.getByRole('heading', { name: p.title, level: 2 })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await expect(page.locator('[data-screen="about"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'O hre' })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();
  });
}

test('the privacy page in a build without „Odoslať“ says nothing is sent, and a placeholder shows in the pilot', async ({ page }) => {
  await openAbout(page);
  await page.locator('[data-legal-open="sukromie"]').click();
  const view = page.locator('[data-legal="sukromie"]');
  await expect(view).toContainText('Táto verzia hry neodosiela nič, ani pripomienky.');
  await expect(view).not.toContainText('Odoslať');
  await expect(view).toContainText('Úrad na ochranu osobných údajov Slovenskej republiky, Hraničná 12, 820 07 Bratislava 27');
  await expect(view).toContainText('[DOPLNIŤ: potvrdiť dobu uchovávania 12 mesiacov]');
});

test('opening „Pomoc“ from a legal page closes it; „O hre“ opens again on its own screen', async ({ page }) => {
  await openAbout(page);
  await page.locator('[data-legal-open="pristupnost"]').click();
  await page.getByRole('button', { name: 'Pomoc' }).click();
  await expect(page.locator('[data-screen="legal"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Späť do hry' }).click();
  await page.getByRole('button', { name: 'O hre' }).click();
  await expect(page.locator('[data-screen="about"]')).toBeVisible();
  await expect(page.locator('[data-screen="legal"]')).toHaveCount(0);
});

test('the pages work offline after the first load', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'O hre' }).click();
  await page.locator('[data-legal-open="prevadzkovatel"]').click();
  await expect(page.getByRole('heading', { name: 'Prevádzkovateľ hry', level: 2 })).toBeFocused();
  await context.setOffline(false);
});

test.describe('build with „Odoslať“', () => {
  test.use({ baseURL: `http://127.0.0.1:${SEND_PORT}/`, serviceWorkers: 'block' });
  test('the privacy page names exactly what „Odoslať“ sends and where it goes', async ({ page }) => {
    await openAbout(page);
    await page.locator('[data-legal-open="sukromie"]').click();
    const view = page.locator('[data-legal="sukromie"]');
    await expect(view).toContainText('tlačidlom „Odoslať“');
    await expect(view).toContainText('kto píše, prípad, hodnotenie a text pripomienky');
    await expect(view).toContainText('Cloudflare');
    await expect(view).toContainText('súkromnom repozitári na službe GitHub');
    await expect(view).not.toContainText('Táto verzia hry neodosiela nič');
    await axe(page);
  });
});
