import { expect, test, type Page } from '@playwright/test';
import { axe } from './play.ts';
import { STORE_PORT } from '../../playwright.config.ts';

/**
 * The store build (VITE_STORE=1, playwright.config.ts dist-store-e2e; store/README.md). It is built with
 * VITE_FEEDBACK_ENDPOINT and VITE_FEEDBACK_EMAIL set, to show that the endpoint is dropped (no „Odoslať“, CSP
 * connect-src 'self') and that the one outside link, the comment box's mailto:, opens only after the parental gate.
 * Every request to another origin fails the test.
 */
test.use({ baseURL: `http://127.0.0.1:${STORE_PORT}/` });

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
  // Record whether each click on the mailto: link was let through (not defaultPrevented), and keep the test page
  // from actually leaving for the mail app. Preact's handler sits on the link, so this document listener runs after it.
  await page.addInitScript(() => {
    const w = window as unknown as { mailClicks: boolean[] };
    w.mailClicks = [];
    document.addEventListener('click', (e) => {
      if (!(e.target instanceof Element) || !e.target.closest('a[href^="mailto:"]')) return;
      w.mailClicks.push(!e.defaultPrevented);
      e.preventDefault();
    });
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page) ?? []).toEqual([]);
});

const WORDS: Record<string, number> = {
  jedenásť: 11, dvanásť: 12, trinásť: 13, štrnásť: 14, pätnásť: 15, šestnásť: 16, sedemnásť: 17, osemnásť: 18, devätnásť: 19,
  tri: 3, štyri: 4, päť: 5, šesť: 6, sedem: 7, osem: 8, deväť: 9,
};
async function answer(page: Page): Promise<number> {
  const task = (await page.locator('#gate-task').textContent()) ?? '';
  const m = /koľko je (\S+) krát (\S+)\./.exec(task);
  const a = WORDS[m?.[1] ?? ''];
  const b = WORDS[m?.[2] ?? ''];
  expect(a && b, task).toBeTruthy();
  return (a ?? 0) * (b ?? 0);
}
const mailClicks = (page: Page) => page.evaluate(() => (window as unknown as { mailClicks: boolean[] }).mailClicks);

async function openBox(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'O hre' }).click();
  const box = page.locator('[data-comment-box]');
  await box.getByText('Formulár pre dospelých').click();
  await box.getByRole('radio', { name: 'Zo školy' }).check();
  await box.getByRole('textbox', { name: 'Pripomienka' }).fill('Deti pochopili pravidlo.');
  return box;
}

test('no „Odoslať“ and no connection beyond the app, even with an endpoint set at build time', async ({ page }) => {
  const box = await openBox(page);
  await expect(page.getByRole('button', { name: 'Odoslať' })).toHaveCount(0);
  await expect(page.locator('[data-screen="about"]')).not.toContainText('Odoslať');
  await expect(page.locator('[data-about="sukromie"]')).toContainText('Hra ju sama nikam neodošle.');
  await expect(box.locator('input[name="stopa_hp"]')).toHaveCount(0);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("connect-src 'self';");
  // copying stays, and it needs no gate (nothing leaves the app)
  await expect(box.getByRole('button', { name: 'Kopírovať text' })).toBeVisible();
});

test('the mailto: link opens only after the parental gate; a wrong answer keeps it, Escape and „Zrušiť“ return focus', async ({ page }) => {
  const box = await openBox(page);
  const mail = box.getByRole('link', { name: 'Poslať e-mailom' });
  const gate = page.getByRole('dialog', { name: 'Pre dospelých' });

  await mail.click();
  await expect(gate).toBeVisible();
  const field = gate.getByRole('textbox', { name: 'Výsledok číslom' });
  await expect(field).toBeFocused();
  await expect(gate).toContainText('Toto otvorí niečo mimo hry.');
  expect(await mailClicks(page)).toEqual([false]);
  await axe(page);

  // empty, then wrong: the gate stays with the same task, calm message, nothing opens
  const task = await page.locator('#gate-task').textContent();
  await gate.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(gate.getByRole('status')).toHaveText('Napíš výsledok číslom.');
  const right = await answer(page);
  await field.fill(String(right + 1));
  await field.press('Enter');
  await expect(gate.getByRole('status')).toHaveText('To nie je správny výsledok. Skús to znova alebo zvoľ „Zrušiť“.');
  await expect(gate).toBeVisible();
  await expect(page.locator('#gate-task')).toHaveText(task ?? '');
  expect(await mailClicks(page)).toEqual([false]);

  // Escape closes only the gate (not „O hre“) and returns focus to the link
  await field.press('Escape');
  await expect(gate).toHaveCount(0);
  await expect(page.locator('[data-screen="about"]')).toBeVisible();
  await expect(mail).toBeFocused();

  // „Zrušiť“ does the same
  await mail.click();
  await expect(gate).toBeVisible();
  await gate.getByRole('button', { name: 'Zrušiť' }).click();
  await expect(gate).toHaveCount(0);
  await expect(mail).toBeFocused();
  expect(await mailClicks(page)).toEqual([false, false]);

  // the right answer lets exactly one click through
  await mail.click();
  await expect(gate).toBeVisible();
  await gate.getByRole('textbox', { name: 'Výsledok číslom' }).fill(String(await answer(page)));
  await gate.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(gate).toHaveCount(0);
  expect(await mailClicks(page)).toEqual([false, false, false, true]);
  await expect(box.getByRole('status')).toHaveText('Ak sa e-mailová aplikácia neotvorila, použite tlačidlo „Kopírovať text“.');
  await expect(mail).toBeFocused();

  // the next click asks again
  await mail.click();
  await expect(gate).toBeVisible();
  expect(await mailClicks(page)).toEqual([false, false, false, true, false]);
});

test('help numbers stay visible as plain text, with no tel: link', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /pomoc/i }).first().click();
  await expect(page.getByText('116 111').first()).toBeVisible();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.locator('a')).toHaveCount(0);
});
