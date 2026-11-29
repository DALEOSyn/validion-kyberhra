import { expect, test, type Page } from '@playwright/test';
import { axe } from './play.ts';
import { FEEDBACK_EMAIL, STORE_PORT } from '../../playwright.config.ts';

/**
 * The store build (VITE_STORE=1, playwright.config.ts dist-store-e2e; store/README.md). It is built with
 * VITE_FEEDBACK_ENDPOINT and VITE_FEEDBACK_EMAIL set, to show that the endpoint is dropped (no „Odoslať“, CSP
 * connect-src 'self') and that the one way out, the comment box's „Poslať e-mailom“ (a button, no href), opens the
 * mail app only after the parental gate.
 * Every request to another origin fails the test.
 */
test.use({ baseURL: `http://127.0.0.1:${STORE_PORT}/` });

const errors = new WeakMap<Page, string[]>();
/** mailto: navigations seen (Chromium reports them as a request; WebKit and Firefox may not). */
const mailtos = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  const mails: string[] = [];
  errors.set(page, errs);
  mailtos.set(page, mails);
  page.on('console', (m) => m.type() === 'error' && !/mailto:/.test(m.text()) && errs.push(m.text()));
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('request', (req) => {
    if (req.url().startsWith('mailto:')) return void mails.push(req.url());
    const url = new URL(req.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !url.protocol.startsWith('data')) errs.push(`external request: ${req.url()}`);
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

test('„Poslať e-mailom“ is a button with no mailto: href; the mail app opens only after the parental gate', async ({ page, browserName }) => {
  const box = await openBox(page);
  const mail = box.getByRole('button', { name: 'Poslať e-mailom' });
  const gate = page.getByRole('dialog', { name: 'Otázka pre dospelého' });
  // no href that a middle-click, context menu, long-press or drag could open past the gate (sceptic, QA B1)
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('a')).toHaveCount(0);

  await mail.click();
  await expect(gate).toBeVisible();
  const field = gate.getByRole('textbox', { name: 'Výsledok číslom' });
  await expect(field).toBeFocused();
  await expect(gate).toContainText('Tento krok otvorí e-mail mimo hry. Najprv ho potvrdí dospelý.');
  await expect(gate).toContainText('Pomoc nájdeš vždy v časti „Kde nájsť pomoc“.');
  await axe(page);

  // empty, not a number, then wrong: the gate stays with the same task, calm message, nothing opens
  const task = await page.locator('#gate-task').textContent();
  expect(task).toMatch(/^Napíšte číslom, koľko je /);
  await gate.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(gate.getByRole('status')).toHaveText('Napíšte výsledok číslom.');
  await field.fill('abc');
  await field.press('Enter');
  await expect(gate.getByRole('status')).toHaveText('Napíšte výsledok číslom.');
  const right = await answer(page);
  await field.fill(String(right + 1));
  await field.press('Enter');
  await expect(gate.getByRole('status')).toHaveText('Tento výsledok nesedí. Skúste to znova alebo zvoľte „Zrušiť“.');
  await expect(gate).toBeVisible();
  await expect(page.locator('#gate-task')).toHaveText(task ?? '');
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);

  // Escape closes only the gate (not „O hre“) and returns focus to the button
  await field.press('Escape');
  await expect(gate).toHaveCount(0);
  await expect(page.locator('[data-screen="about"]')).toBeVisible();
  await expect(mail).toBeFocused();

  // Escape after Tab has left the dialog's last button (focus may go to the page) still closes only the gate (QA N1)
  await mail.click();
  await expect(gate).toBeVisible();
  await gate.getByRole('button', { name: 'Zrušiť' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(gate).toHaveCount(0);
  await expect(page.locator('[data-screen="about"]')).toBeVisible();
  await expect(mail).toBeFocused();

  // „Zrušiť“ does the same
  await mail.click();
  await expect(gate).toBeVisible();
  await gate.getByRole('button', { name: 'Zrušiť' }).click();
  await expect(gate).toHaveCount(0);
  await expect(mail).toBeFocused();
  expect(mailtos.get(page)).toEqual([]);

  // the right answer opens the mail app once, with the comment
  await mail.click();
  await expect(gate).toBeVisible();
  await gate.getByRole('textbox', { name: 'Výsledok číslom' }).fill(String(await answer(page)));
  await gate.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(gate).toHaveCount(0);
  await expect(box.getByRole('status')).toHaveText('Ak sa e-mailová aplikácia neotvorila, použite tlačidlo „Kopírovať text“.');
  await expect(mail).toBeFocused();
  if (browserName === 'chromium') {
    await expect.poll(() => mailtos.get(page)?.length).toBe(1);
    expect(mailtos.get(page)?.[0]?.startsWith(`mailto:${FEEDBACK_EMAIL}?subject=Pripomienka%20k%20hre%20`)).toBe(true);
  }
  // still no mailto: href in the page, and the next click asks again
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await mail.click();
  await expect(gate).toBeVisible();
});

test('help numbers stay visible as plain text, with no tel: link', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /pomoc/i }).first().click();
  await expect(page.getByText('116 111').first()).toBeVisible();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.locator('a')).toHaveCount(0);
});
