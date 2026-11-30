import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Case } from '../../src/content/schema.ts';

/** axe-core WCAG 2.1 AA check, after the stamp and clue animations have finished. */
export async function axe(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** Plays an open case on its best path, from the case card click to the first debrief page (all stars). */
export async function playBestPath(page: Page, c: Case) {
  const btn = page.locator('section.screen > .btn, section.screen > .row > .btn, .scan-bar .row > .btn').first();
  if (c.recall) {
    const right = c.recall.options.find((o) => o.correct);
    await page.locator(`[data-recall="${right?.id}"]`).click();
    await page.getByRole('button', { name: c.recall.button, exact: true }).click();
  }
  await page.getByRole('button', { name: c.intro.button, exact: true }).click();
  for (const ev of c.evidence) for (const l of ev.lines) for (const sg of l.segments) if (sg.clue && !c.scan.pre_found.includes(sg.clue.id)) await page.locator(`[data-clue="${sg.clue.id}"]`).click();
  await page.getByRole('button', { name: c.scan.button, exact: true }).click();

  const best = c.decision.options.find((o) => o.outcome === 'best');
  await page.locator(`[data-option="${best?.id}"]`).click();
  await expect(page.locator('.result.best')).toBeVisible();
  await btn.click();
  if (c.verify) {
    const vb = c.verify.options.find((o) => o.outcome === 'best');
    await page.locator(`[data-option="${vb?.id}"]`).click();
    await expect(page.locator('.result.best')).toBeVisible();
    await btn.click();
  }
  if (c.trust_or_trap) {
    const tt = c.trust_or_trap;
    for (const item of tt.items) {
      await page.getByRole('button', { name: item.answer === 'trust' ? tt.trust_label : tt.trap_label, exact: true }).click();
      await expect(page.locator('.tip')).toContainText('Správne.');
      await btn.click();
    }
  }
  if (c.lock_up) {
    for (const st of c.lock_up.steps) await page.locator(`[data-card="${st.id}"]`).click();
    await page.getByRole('button', { name: 'Uzavrieť prípad' }).click();
  }
  await expect(page.getByRole('img', { name: `Hviezdy: ${c.stars.length} z ${c.stars.length}` })).toBeVisible();
}
