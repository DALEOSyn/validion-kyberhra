import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Case, Evidence } from '../../src/content/schema.ts';

/** axe-core WCAG 2.1 AA check, after the stamp and clue animations have finished. */
export async function axe(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/**
 * Selector of a clue button by its content id. The DOM keeps clues and decoys indistinguishable (neutral `data-seg`
 * position ids), so the tests look the position up in the content YAML.
 */
export function clue(evidence: Evidence | readonly Evidence[], id: string): string {
  const list: readonly Evidence[] = 'lines' in evidence ? [evidence] : evidence;
  for (const [i, ev] of list.entries())
    for (const [li, l] of ev.lines.entries())
      for (const [si, sg] of l.segments.entries()) if (sg.clue?.id === id) return `.evidence [data-seg="${i}-${li}-${si}"]`;
  throw new Error(`clue ${id} not in the evidence`);
}

/**
 * Answer-leak check (before any tap): every clue and decoy button has the same attribute names and values, apart
 * from the neutral `data-seg` position id. `pre` are clues already marked found by the brief (they show as tapped).
 */
export async function expectNoAnswerLeak(page: Page, evidence: Evidence | readonly Evidence[], pre: readonly string[] = []) {
  const list: readonly Evidence[] = 'lines' in evidence ? [evidence] : evidence;
  const skip = new Set(pre.map((id) => clue(list, id)));
  const decoys = list.flatMap((ev) => ev.lines.flatMap((l) => l.segments.filter((sg) => sg.decoy))).length;
  const taps = page.locator('.evidence .tap');
  const n = await taps.count();
  const seen = new Map<string, string>();
  for (let k = 0; k < n; k++) {
    const t = taps.nth(k);
    const seg = await t.getAttribute('data-seg');
    if (skip.has(`.evidence [data-seg="${seg}"]`)) continue;
    const attrs = await t.evaluate((el) => [...el.attributes].filter((a) => a.name !== 'data-seg').map((a) => `${a.name}=${a.value}`).sort().join(' '));
    seen.set(attrs, seg ?? '');
    expect(seg).toMatch(/^\d+-\d+-\d+$/);
  }
  expect([...seen.keys()]).toEqual(['aria-pressed=false class=tap type=button']);
  expect(n).toBeGreaterThanOrEqual(decoys + 1);
}

/** The accessible name of the start screen's main button: its label, then the track title after a colon. */
export function startName(label: string, title: string): RegExp {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${esc(label)}\\s*:\\s*${esc(title)}$`);
}

/**
 * Opens a track's list of cases or episodes from the start screen („Spis“): a shelf card selects the track (the hero
 * changes, nothing opens); tapping the selected card again opens its list. (The main button opens case or episode n
 * itself, see `startItem`.)
 */
export async function openTrack(page: Page, id: string) {
  const card = page.locator(`[data-track="${id}"]`);
  const selected = (await card.getAttribute('aria-pressed')) === 'true';
  await card.click();
  if (!selected) {
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await card.click();
  }
  await expect(page.locator('section.screen.start')).toHaveCount(0);
}

/** Selects a track on the start screen and presses its main button, which opens the item it names. */
export async function startItem(page: Page, id: string) {
  const card = page.locator(`[data-track="${id}"]`);
  if ((await card.getAttribute('aria-pressed')) !== 'true') await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.locator(`[data-track-start="${id}"]`).click();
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
  await expectNoAnswerLeak(page, c.evidence, c.scan.pre_found);
  for (const ev of c.evidence) for (const l of ev.lines) for (const sg of l.segments) if (sg.clue && !c.scan.pre_found.includes(sg.clue.id)) await page.locator(clue(c.evidence, sg.clue.id)).click();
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

/** The parental gate's numbers in words („Napíšte číslom, koľko je … krát ….“, src/engine/gate.ts). */
const WORDS: Record<string, number> = {
  jedenásť: 11, dvanásť: 12, trinásť: 13, štrnásť: 14, pätnásť: 15, šestnásť: 16, sedemnásť: 17, osemnásť: 18, devätnásť: 19,
  tri: 3, štyri: 4, päť: 5, šesť: 6, sedem: 7, osem: 8, deväť: 9,
};
/** Solves the parental gate; `intro` is the line the gate must show (default: the one before „Pre učiteľov“). */
export async function passGate(page: Page, intro = 'Táto časť je pre učiteľov. Najprv ju potvrdí dospelý.') {
  const gate = page.getByRole('dialog', { name: 'Otázka pre dospelého' });
  await expect(gate).toContainText(intro);
  const task = (await page.locator('#gate-task').textContent()) ?? '';
  const m = /koľko je (\S+) krát (\S+)\./.exec(task);
  const n = (WORDS[m?.[1] ?? ''] ?? 0) * (WORDS[m?.[2] ?? ''] ?? 0);
  await gate.getByRole('textbox', { name: 'Výsledok číslom' }).fill(String(n));
  await gate.getByRole('button', { name: 'Pokračovať' }).click();
}
