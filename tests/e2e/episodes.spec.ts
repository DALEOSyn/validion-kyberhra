import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import type { Beat, Episode } from '../../src/content/schema.ts';
import { maxStars } from '../../src/engine/scoring.ts';
import { displayOrder, firstPlaySlots, slotKey } from '../../src/engine/flow.ts';
import { axe, clue, expectNoAnswerLeak } from './play.ts';

/**
 * „Môj prvý telefón“ (rework, package C): Kubo's first week. Every beat type on its best path, the retry paths, the
 * reward and the phone panel, leaving mid-episode, and the completion screen.
 */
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

async function setProgress(page: Page, cases: Record<string, { stars: number; closed: boolean }>, wallpaper: string | null = null) {
  await page.goto('./');
  await page.evaluate((v) => localStorage.setItem('stopa.progress.v1', v), JSON.stringify({ version: 1, cases, lastTrack: null, sound: false, wallpaper }));
  await page.goto('./');
}

async function open(page: Page, id: string) {
  await page.locator('[data-track="telefon"]').click();
  await page.locator(`[data-case="${id}"]`).click();
}

const next = (page: Page) => page.locator('section.episode').getByRole('button', { name: /^Ďalej/ });

/** Plays one beat on its best path (a star for every scored beat). */
async function playBeat(page: Page, b: Beat) {
  switch (b.type) {
    case 'scene':
      for (const l of b.lines.slice(0, 2)) await expect(page.locator('.chat').first()).toContainText(l.text);
      if (b.phone) await expect(page.getByRole('figure', { name: b.phone.aria_label })).toBeVisible();
      break;
    case 'choice': {
      const best = b.options.find((o) => o.outcome === 'best');
      await page.locator(`[data-choice="${best?.id}"]`).click();
      await expect(page.locator('.calm')).toContainText('Na prvý raz');
      await expect(next(page)).toBeFocused();
      break;
    }
    case 'clues':
      await expectNoAnswerLeak(page, b.evidence);
      for (const l of b.evidence.lines) for (const s of l.segments) if (s.clue) await page.locator(clue(b.evidence, s.clue.id)).click();
      break;
    case 'swipe':
      for (const [i, it] of b.items.entries()) {
        await page.locator(it.answer === 'trust' ? '.b-safe' : '.b-trap').click();
        await expect(page.locator('.tip')).toContainText('Správne.');
        if (i < b.items.length - 1) await page.getByRole('button', { name: 'Ďalšie upozornenie' }).click();
      }
      break;
    case 'pin': {
      const strong = b.options.find((o) => !b.guesses.includes(o.code));
      await page.locator(`[data-pin="${strong?.id}"]`).click();
      await expect(page.locator('.pin-title')).toHaveText('Zamknuté');
      await expect(page.locator('.pin-tries li')).toHaveCount(b.guesses.length);
      break;
    }
    case 'password': {
      const ok = b.tiles.filter((t) => !t.personal).slice(0, b.min_words);
      for (const t of ok) await page.locator(`[data-tile="${t.id}"]`).click();
      await expect(page.locator('.pw-meter')).toHaveAttribute('aria-label', 'Sila hesla: Ťažko uhádnuteľné');
      await page.getByRole('button', { name: 'Skontrolovať heslo' }).click();
      await expect(page.locator('.calm')).toHaveText(b.strong);
      break;
    }
    case 'teach':
      for (const [i, q] of b.questions.entries()) {
        await page.locator(`[data-quiz-option="${q.options.find((o) => o.correct)?.id}"]`).click();
        await expect(page.locator('.tip')).toContainText(`Správne. ${q.feedback}`);
        if (i < b.questions.length - 1) {
          await page.getByRole('button', { name: 'Ďalšia otázka' }).click();
          // The button unmounts: focus moves to the new question's counter (QA 2).
          await expect(page.locator('.quiz-count')).toBeFocused();
        }
      }
      break;
  }
  await next(page).click();
}

async function playBest(page: Page, e: Episode, check = false) {
  const seen = new Set<string>();
  for (const [i, b] of e.beats.entries()) {
    await expect(page.locator('section.episode')).toHaveAttribute('data-beat', String(i + 1));
    await expect(page.getByRole('heading', { level: 2, name: `Diel ${e.number} · ${e.day} · ${b.title}` })).toBeFocused();
    if (check && !seen.has(b.type)) {
      seen.add(b.type);
      await axe(page);
    }
    await playBeat(page, b);
  }
}

test('the start screen offers the third track with its own theme and the phone panel', async ({ page }) => {
  if (!track) throw new Error('track telefon missing');
  await page.goto('./');
  const card = page.locator('[data-track="telefon"]');
  await expect(card).toHaveAttribute('data-theme', 'telefon');
  await expect(card).toContainText(track.title);
  await expect(card).toContainText(`Prejdené: 0/${track.cases.length}`);
  // The context pill, with a pause before the title for screen readers.
  await expect(card).toContainText(track.start_here ?? 'x');
  await expect(card).toHaveAccessibleName(new RegExp(`^${track.start_here ?? 'x'}\\s*\\.\\s*${track.title}`));
  await card.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'telefon');
  await expect(page.locator(`[data-case="${track.cases[1]}"]`)).toHaveAttribute('aria-disabled', 'true');
  const panel = page.getByTestId('phone-panel');
  await expect(panel).toContainText(track.phone?.checklist_title ?? 'x');
  await expect(panel.locator('.setup-list li.done')).toHaveCount(0);
  await expect(panel.getByRole('radio')).toHaveCount(track.phone?.wallpapers.length ?? 0);
  await expect(panel.getByRole('radio', { checked: true })).toHaveValue(track.phone?.wallpapers[0]?.id ?? 'x');
  await expect(panel.getByRole('radio', { disabled: true })).toHaveCount((track.phone?.wallpapers.length ?? 1) - 1);
  await axe(page);
});

for (const id of track?.cases ?? []) {
  test(`episode ${id}: every beat on its best path, end card with all stars, reward, rule and refrain`, async ({ page }) => {
    const e = episodes[id];
    if (!e || !track) throw new Error('fixtures missing');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setProgress(page, Object.fromEntries(track.cases.filter((x) => x !== id).map((x) => [x, { stars: 0, closed: true }])));
    await open(page, id);
    await playBest(page, e, true);
    const max = maxStars(e);
    await expect(page.getByText(`Hviezdy: ${max} z ${max}`)).toBeVisible();
    await expect(page.locator('.reward')).toContainText(e.reward.item);
    await expect(page.locator('.reward')).toContainText(track.phone?.wallpapers.find((w) => w.id === e.reward.wallpaper)?.name ?? 'x');
    await expect(page.getByText(e.rule)).toBeVisible();
    await expect(page.locator('.refrain')).toHaveText(track.refrain ?? '');
    await expect(page.getByText('116 111').first()).toBeVisible();
    await axe(page);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stopa.progress.v1') ?? '{}') as { cases: Record<string, { stars: number }> });
    expect(saved.cases[id]?.stars).toBe(max);
  });
}

test('day 1: a weak PIN opens the phone and a wrong choice can be retried, but only the first try scores', async ({ page }) => {
  const e = episodes['d1-zamok'];
  if (!e) throw new Error('fixture missing');
  const pin = e.beats.find((b) => b.type === 'pin');
  if (!pin || pin.type !== 'pin') throw new Error('fixture missing');
  await setProgress(page, {});
  await open(page, e.id);
  await playBeat(page, e.beats[0] as Beat);
  // The weak PIN: the guesser tries codes one by one (animated), the phone opens and the silly message shows.
  const weak = pin.options.find((o) => pin.guesses.includes(o.code));
  await page.locator(`[data-pin="${weak?.id}"]`).click();
  await expect(page.locator('.pin-title')).toHaveText('Odomknuté');
  await expect(page.locator('.pin-tries li.hit .code')).toHaveText(weak?.code ?? 'x');
  if (pin.weak_phone) await expect(page.getByRole('figure', { name: pin.weak_phone.aria_label })).toBeVisible();
  await expect(page.locator('.chat')).toContainText(pin.weak_result[0]?.text ?? 'x');
  const retry = page.getByRole('button', { name: 'Skúsiť iný PIN' });
  await expect(retry).toBeFocused();
  await retry.click();
  await expect(page.locator(`[data-pin="${weak?.id}"]`)).toHaveAttribute('aria-disabled', 'true');
  await playBeat(page, pin);
  // The scene, then the choice: a bad pick plays its result and a calm line, then the options come back.
  await playBeat(page, e.beats[2] as Beat);
  const choice = e.beats[3];
  if (!choice || choice.type !== 'choice') throw new Error('fixture missing');
  const bad = choice.options.find((o) => o.outcome === 'bad');
  await page.locator(`[data-choice="${bad?.id}"]`).click();
  await expect(page.locator('.calm.retry')).toHaveText(bad?.calm ?? 'x');
  await page.getByRole('button', { name: 'Skúsiť inak' }).click();
  await expect(page.locator(`[data-choice="${bad?.id}"]`)).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator(`[data-choice="${bad?.id}"]`)).toContainText('Už vyskúšané');
  await page.locator(`[data-choice="${choice.options.find((o) => o.outcome === 'best')?.id}"]`).click();
  await expect(page.locator('.calm')).toHaveText('Teraz to sedí.');
  await next(page).click();
  for (const b of e.beats.slice(4)) await playBeat(page, b);
  await expect(page.getByText(`Hviezdy: ${maxStars(e) - 2} z ${maxStars(e)}`)).toBeVisible();
});

test('day 3: a personal word weakens the password; the clue scan can be revealed without the star', async ({ page }) => {
  const e = episodes['d2-krystaly-zadarmo'];
  if (!e) throw new Error('fixture missing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setProgress(page, { 'd1-zamok': { stars: 3, closed: true } });
  await open(page, e.id);
  await playBeat(page, e.beats[0] as Beat);
  // the clues star is stated up front, and goes away once the clues are revealed (no star then)
  await expect(page.getByTestId('star-rule')).toHaveText('Na hviezdu: 3 stopy a najviac 1 neutrálny detail.');
  await page.getByRole('button', { name: 'Ukáž mi stopy' }).click();
  await expect(page.getByTestId('star-rule')).toHaveCount(0);
  await expect(page.locator('.evidence .tap[aria-pressed="true"]')).toHaveCount(4);
  await expect(page.locator('.clue-list li')).toHaveCount(4);
  await next(page).click();
  for (const b of e.beats.slice(2, 4)) await playBeat(page, b);
  const pw = e.beats[4];
  if (!pw || pw.type !== 'password') throw new Error('fixture missing');
  const personal = pw.tiles.find((t) => t.personal);
  const plain = pw.tiles.filter((t) => !t.personal);
  // Keyboard: a picked tile keeps focus (aria-disabled, not disabled; QA 1).
  await page.locator(`[data-tile="${personal?.id}"]`).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(`[data-tile="${personal?.id}"]`)).toBeFocused();
  await expect(page.locator(`[data-tile="${personal?.id}"]`)).toHaveAttribute('aria-disabled', 'true');
  for (const t of plain.slice(0, pw.min_words)) await page.locator(`[data-tile="${t.id}"]`).click();
  await expect(page.locator('.pw-meter')).toHaveAttribute('aria-label', 'Sila hesla: Ľahko uhádnuteľné');
  await page.getByRole('button', { name: 'Skontrolovať heslo' }).click();
  await expect(page.locator('.tip')).toHaveText(personal?.personal ?? 'x');
  await page.getByRole('button', { name: `Vrátiť slovo ${personal?.text}` }).click();
  // The word button unmounts: focus goes to the first free tile.
  await expect(page.locator(`[data-tile="${personal?.id}"]`)).toBeFocused();
  await page.getByRole('button', { name: 'Skontrolovať heslo' }).click();
  await expect(page.locator('.calm')).toHaveText(pw.strong);
  await next(page).click();
  // The closing scene „Nebudete sa hnevať?“ (#19, #20) follows the password beat.
  for (const b of e.beats.slice(5)) await playBeat(page, b);
  await expect(page.getByText(`Hviezdy: 1 z ${maxStars(e)}`)).toBeVisible();
});

test('leaving after a scored beat asks first; leaving before it does not', async ({ page }) => {
  const e = episodes['d1-zamok'];
  if (!e) throw new Error('fixture missing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setProgress(page, {});
  await open(page, e.id);
  await page.getByRole('button', { name: 'Úvod', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();
  await open(page, e.id);
  await playBeat(page, e.beats[0] as Beat);
  await playBeat(page, e.beats[1] as Beat);
  await page.getByRole('button', { name: 'Úvod', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Odísť z dielu?');
  await expect(page.getByRole('button', { name: 'Zostať v diele' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('section.episode')).toHaveAttribute('data-beat', '3');
});

test('the phone panel ticks watched days and keeps the picked wallpaper', async ({ page }) => {
  if (!track?.phone) throw new Error('track missing');
  await setProgress(page, { 'd1-zamok': { stars: 2, closed: true }, 'd2-krystaly-zadarmo': { stars: 1, closed: true } });
  await page.locator('[data-track="telefon"]').click();
  const panel = page.getByTestId('phone-panel');
  await expect(panel.locator('.setup-list li.done')).toHaveCount(2);
  await expect(panel.locator('[data-setup="d1-zamok"]')).toContainText('hotovo');
  await expect(panel.getByRole('radio', { disabled: true })).toHaveCount(track.phone.wallpapers.length - 3);
  await panel.getByRole('radio', { name: /Kryštály/ }).check();
  await expect(panel.locator('.phone-frame')).toHaveAttribute('data-wallpaper', 'krystaly');
  await page.reload();
  await page.locator('[data-track="telefon"]').click();
  await expect(page.getByTestId('phone-panel').locator('.phone-frame')).toHaveAttribute('data-wallpaper', 'krystaly');
  // The episode's phone frame uses the picked wallpaper too.
  await page.locator('[data-case="d1-zamok"]').click();
  await expect(page.locator('section.episode .phone-frame').first()).toHaveAttribute('data-wallpaper', 'krystaly');
});

test('after the last episode the completion screen lists every rule and the refrain', async ({ page }) => {
  if (!track) throw new Error('track missing');
  const last = episodes[track.cases[track.cases.length - 1] ?? ''];
  if (!last) throw new Error('fixture missing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setProgress(page, Object.fromEntries(track.cases.slice(0, -1).map((x) => [x, { stars: 1, closed: true }])));
  await page.locator('[data-track="telefon"]').click();
  await expect(page.getByTestId('track-done')).toHaveCount(0);
  await page.locator(`[data-case="${last.id}"]`).click();
  await playBest(page, last);
  await page.getByRole('button', { name: track.completion.button, exact: true }).click();
  await expect(page.getByRole('heading', { name: track.completion.stamp, level: 2 })).toBeFocused();
  for (const id of track.cases) await expect(page.locator(`[data-rule="${id}"]`)).toContainText(episodes[id]?.rule ?? 'x');
  await expect(page.locator('[data-rule]').first()).toContainText('Diel č. 1');
  await expect(page.locator('svg[data-badge="phone"]')).toBeVisible();
  await expect(page.locator('.refrain')).toHaveText(track.refrain ?? '');
  await axe(page);
  await page.getByRole('button', { name: 'Späť na diely' }).click();
  await expect(page.getByTestId('track-done')).toBeVisible();
  await expect(page.getByTestId('phone-panel')).toContainText(track.phone?.ready ?? 'x');
});

// Plan package 1 „Fair answer order“: teach answers appear in a seeded order, and „Správne je …“ names the letter shown.
test('teach: answers in the seeded order, and the feedback letter follows the displayed order', async ({ page }) => {
  const e = episodes['d4-babka'];
  if (!e || !track) throw new Error('fixtures missing');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setProgress(page, Object.fromEntries(track.cases.filter((x) => x !== e.id).map((x) => [x, { stars: 0, closed: true }])));
  await open(page, e.id);
  const ti = e.beats.findIndex((b) => b.type === 'teach');
  for (const b of e.beats.slice(0, ti)) await playBeat(page, b);
  const teach = e.beats[ti];
  if (!teach || teach.type !== 'teach') throw new Error('d4 has no teach beat');
  const q = teach.questions[0];
  if (!q) throw new Error('no question');
  const slot = firstPlaySlots(track, loaded.content?.cases ?? {}, episodes).get(slotKey(e.id, `b${ti}-q0`));
  expect(slot).toBeDefined();
  const order = displayOrder(q.options, e.id, `b${ti}-q0`, 0, (o) => o.correct, slot);
  const shown = await page.locator('[data-quiz-option]').evaluateAll((els) => els.map((el) => el.getAttribute('data-quiz-option')));
  expect(shown).toEqual(order.map((o) => o.id));
  const wrong = order.find((o) => !o.correct);
  await page.locator(`[data-quiz-option="${wrong?.id}"]`).click();
  const letter = 'ABCD'[order.findIndex((o) => o.correct)];
  await expect(page.locator('.tip')).toContainText(`Tentoraz nie. Správne je ${letter}.`);
  await expect(page.locator('[data-quiz-option].right .k')).toHaveText(letter ?? 'x');
});
