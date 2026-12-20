import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { displayOrder, firstPlaySlots, slotKey } from '../../src/engine/flow.ts';
import { axe, clue, openTrack, playBestPath, startItem, startName } from './play.ts';
import { startOwnServer } from './own-server.ts';

const loaded = loadContent(resolve(import.meta.dirname, '../../content'));
/** Evidence of a case, for the clue selectors (the DOM does not tell clues from decoys). */
const ev = (caseId: string) => {
  const c = loaded.content?.cases[caseId];
  if (!c) throw new Error(`${caseId} missing`);
  return c.evidence;
};
/** Content id of the first clue of a case. */
const firstClue = (caseId: string) => ev(caseId).flatMap((e) => e.lines.flatMap((l) => l.segments.flatMap((sg) => (sg.clue ? [sg.clue.id] : []))))[0] ?? '';

const consoleErrors = new WeakMap<Page, string[]>();

test.afterEach(async ({ page }) => {
  // No console errors, which also catches CSP violations (style-src has no 'unsafe-inline').
  expect(consoleErrors.get(page) ?? []).toEqual([]);
});

test.beforeEach(async ({ page }) => {
  const errs: string[] = [];
  consoleErrors.set(page, errs);
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  page.on('pageerror', (e) => errs.push(e.message));
  // Nothing may leave the device: fail on any request to another origin.
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !url.protocol.startsWith('data')) throw new Error(`external request: ${req.url()}`);
  });
});

test('start screen („Spis“): a shelf card selects its track and changes the hero, the main button opens item 1, a second tap opens the list', async ({ page }) => {
  await page.goto('./');
  const tracks = loaded.content?.tracks ?? [];
  const first = tracks[0];
  if (!first) throw new Error('no tracks');
  // a fresh browser starts on the first track (the home track with „Začni tu“)
  await expect(page.locator(`[data-track="${first.id}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.start-title')).toHaveText(first.title);
  // the others first: a tap on the card that is already selected opens its track (checked below)
  for (const t of [...tracks.slice(1), first]) {
    await page.locator(`[data-track="${t.id}"]`).click();
    // selecting changes the hero only: still the start screen, one card pressed, nothing stored
    await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
    await expect(page.locator('[data-track][aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator(`[data-track="${t.id}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.start-title')).toHaveText(t.title);
    await expect(page.locator('.start-intro')).toHaveText(t.intro);
    // nothing closed yet: the button opens item 1, and its name says which track
    await expect(page.locator(`[data-track-start="${t.id}"]`)).toHaveAccessibleName(startName(t.start.open.replace('{n}', '1'), t.title));
    await expect(page.locator(`[data-track-start="${t.id}"]`)).toHaveAttribute('data-start-kind', 'open');
    // the track's own line beside the cast portraits (hidden on phones with the portraits), the shelf heading, and
    // „Vybraná“ on the selected card only (on a 360 px phone the word is hidden and the tick stays)
    await expect(page.locator('.start-cast .cast-line')).toHaveText(t.start.cast_line);
    await expect(page.getByRole('heading', { name: 'Tri trasy', level: 2 })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Tri trasy' })).toBeVisible();
    await expect(page.locator(`[data-track="${t.id}"] .picked`)).toBeVisible();
    await expect(page.locator(`[data-track="${t.id}"] .picked`)).toHaveText('Vybraná');
    await expect(page.locator(`[data-track="${t.id}"] .picked-word`)).toBeVisible({ visible: (page.viewportSize()?.width ?? 0) > 480 });
    await expect(page.locator('.track-card .picked:visible')).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('stopa.progress.v1'))).toBeNull();
    await axe(page);
  }
  // the main button opens case 1 of the selected track itself; Back from it lands on the track screen
  const junior = tracks.find((t) => t.id === 'junior');
  if (!junior) throw new Error('junior track missing');
  const j1 = loaded.content?.cases[junior.cases[0] ?? ''];
  await startItem(page, 'junior');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'junior');
  await expect(page.getByRole('heading', { name: `${junior.title}: ${j1?.title ?? 'x'}`, level: 1 })).toBeAttached();
  await expect(page.locator('.chip').first()).toContainText(`${junior.item_label} 1 z`);
  await page.goBack();
  await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
  await expect(page.locator('[data-case]').first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  // the selected card, tapped again, opens the track's list
  await openTrack(page, 'junior');
  await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
  // back on the start screen, the hero shows the track played last
  await page.getByRole('button', { name: 'Úvod' }).click();
  await expect(page.locator('[data-track="junior"]')).toHaveAttribute('aria-pressed', 'true');
  // keyboard: Enter on a card selects it, Enter again on the selected card opens it
  await page.locator('[data-track="teen"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-track="teen"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-track="teen"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'teen');
});

test('start screen: every card shows its age range on every size; „Začni tu“ only on a first visit, on the selected home card', async ({ page }) => {
  const tracks = loaded.content?.tracks ?? [];
  const home = tracks.find((t) => t.start_here);
  if (!home) throw new Error('no track with start_here');
  await page.goto('./');
  // the age chip: the numbers of the track's own age line (no new copy), visible on the card on phones too
  for (const t of tracks) {
    const m = /(\d+)\s*[–-]\s*(\d+)/.exec(t.age);
    if (!m) throw new Error(`no age range in ${t.id}`);
    const chip = page.locator(`[data-track="${t.id}"] .age-chip`);
    await expect(chip).toBeVisible();
    await expect(chip).toHaveText(`${m[1]} – ${m[2]}`);
    // the full line is still what a screen reader hears
    await expect(page.locator(`[data-track="${t.id}"]`)).toHaveAccessibleName(new RegExp(t.age.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  // first visit: the pill on the selected home card only
  const pill = page.locator('.track-start');
  await expect(pill).toHaveCount(1);
  await expect(page.locator(`[data-track="${home.id}"] .track-start`)).toContainText(home.start_here ?? 'x');
  // another track selected: no pill pointing back to the home track
  const other = tracks.find((t) => t.id !== home.id);
  if (!other) throw new Error('one track only');
  await page.locator(`[data-track="${other.id}"]`).click();
  await expect(pill).toHaveCount(0);
  await page.locator(`[data-track="${home.id}"]`).click();
  await expect(pill).toHaveCount(1);
  // once any track has been opened, never again
  await startItem(page, home.id);
  await page.getByRole('button', { name: 'Úvod' }).click();
  await expect(page.locator(`[data-track="${home.id}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(pill).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu', level: 1 })).toBeVisible();
  await expect(pill).toHaveCount(0);
});

/**
 * The focus ring is two-tone (WCAG technique C40): an inner band (box-shadow) and the outline, at least 2px each, no gap,
 * and at least 9:1 apart. Then on any surface at least one band reaches 3:1, so it is never lost on cream, wood or dark
 * glass (QA and sceptic review 2026-12-19). Checked with keyboard focus on light and dark surfaces of each track.
 */
async function expectTwoToneRing(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await expect(target).toBeVisible();
  let ok = false;
  for (let i = 0; i < 60 && !ok; i++) {
    await page.keyboard.press('Tab');
    ok = await target.evaluate((el) => el === document.activeElement);
  }
  expect(ok, `${selector} reached with Tab`).toBe(true);
  // the ring is read once the element's own short box-shadow transition has finished
  await page.waitForTimeout(400);
  const ring = await target.evaluate((el) => {
    const cs = getComputedStyle(el);
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => {
        const x = v / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r ?? 0) + 0.7152 * f(g ?? 0) + 0.0722 * f(b ?? 0);
    };
    const shadow = /^(rgba?\([^)]*\))\s+0px\s+0px\s+0px\s+([\d.]+)px/.exec(cs.boxShadow);
    const a = lum(rgb(cs.outlineColor));
    const b = shadow ? lum(rgb(shadow[1] ?? '')) : a;
    return {
      visible: el.matches(':focus-visible'),
      style: cs.outlineStyle,
      width: parseFloat(cs.outlineWidth),
      offset: parseFloat(cs.outlineOffset),
      band: shadow ? parseFloat(shadow[2] ?? '0') : 0,
      ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    };
  });
  expect(ring.visible, selector).toBe(true);
  expect(ring.style, selector).toBe('solid');
  expect(ring.width, selector).toBeGreaterThanOrEqual(2);
  expect(ring.band, selector).toBeGreaterThanOrEqual(2);
  // the inner band fills the offset, so the outline never floats over the surface with a gap of it showing
  expect(ring.band, selector).toBeGreaterThanOrEqual(ring.offset);
  expect(ring.ratio, selector).toBeGreaterThanOrEqual(9);
}

test('the focus ring is two-tone on cream, wood, paper and dark surfaces', async ({ page }) => {
  // start screen, junior hero (cream base) and the shelf
  await page.goto('./');
  await page.locator('[data-track="junior"]').click();
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  await expectTwoToneRing(page, '[data-track-start="junior"]');
  await expectTwoToneRing(page, '[data-track="teen"]');
  // junior case intro (the cream room) and the scan on the wooden desk
  for (const [hash, track] of [
    ['#pripad=j1', 'junior'],
    ['#pripad=t1', 'teen'],
  ] as const) {
    await page.goto(`./${hash}`);
    await expect(page.locator('html')).toHaveAttribute('data-theme', track);
    await expectTwoToneRing(page, 'section.screen > .btn');
  }
  // a case card on the track screen (paper) and the help sheet
  await page.goto('./');
  await openTrack(page, 'junior');
  await expectTwoToneRing(page, '.case-card');
  await page.getByRole('button', { name: 'Pomoc' }).click();
  await expectTwoToneRing(page, 'section.screen .btn');
});

test('J1 "Drak zadarmo" plays from the start screen to the closed case file', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();
  await expect(page.locator('[data-track="teen"]')).toHaveAttribute('data-theme', 'teen');
  await expect(page.locator('[data-track="junior"]')).toContainText('Uzavreté: 0/');
  await axe(page);

  await openTrack(page, 'junior');
  await page.locator('[data-case="j1-drak-zadarmo"]').click();
  await expect(page.getByText('Vitaj v STOPE. Práve prišla klientka.')).toBeVisible();
  await page.getByRole('button', { name: 'Vziať lupu' }).click();

  // a decoy gives a hint but no clue
  await page.getByRole('button', { name: /GRATULUJEME/ }).click();
  await expect(page.locator('.tip')).toContainText('Toto samo osebe stopa nie je');
  // the sender is the worked example from the brief (pre_found), so the count starts at 1
  await expect(page.getByTestId('clue-count')).toHaveText('1/5');
  // the evidence says it is part of the game (Red Line 2), and the note beside the empty slots counts what is left
  await expect(page.locator('.evidence .ev-sim')).toBeVisible();
  await expect(page.locator('.evidence .ev-sim')).toHaveText('Simulácia');
  // the tag sits at the right end of the bar on every size, wrapped or not (360 px QA)
  for (const bar of await page.locator('.evidence .evbar').all()) {
    const [barBox, simBox] = [await bar.boundingBox(), await bar.locator('.ev-sim').boundingBox()];
    const pad = await bar.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
    expect(Math.abs((barBox?.x ?? 0) + (barBox?.width ?? 0) - pad - ((simBox?.x ?? 0) + (simBox?.width ?? 0)))).toBeLessThan(2);
  }
  // fewer than min_clues found: only „Nájdi ešte n stopy.“ counts, the empty slots stay empty
  await expect(page.getByTestId('clues-waiting')).toHaveCount(0);
  await expect(page.getByText('Nájdi ešte 2 stopy.')).toBeVisible();
  for (const id of ['prize', 'hurry', 'link']) await page.locator(clue(ev('j1-drak-zadarmo'), id)).click();
  await expect(page.getByTestId('clue-count')).toHaveText('4/5');
  await expect(page.getByTestId('clues-waiting')).toHaveText('Ešte 1 stopa čaká v správe.');
  await axe(page);

  // keyboard: the continue button is reachable and works with Enter
  const go = page.getByRole('button', { name: 'Poradiť Lei' });
  await go.focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-option="verify"]').click();
  await expect(page.getByText('Prípad vyriešený')).toBeVisible();
  await page.getByRole('button', { name: /Dôvera alebo pasca/ }).click();

  const answers = ['Dôvera', 'Pasca', 'Pasca', 'Dôvera', 'Pasca'];
  for (const [i, a] of answers.entries()) {
    await page.getByRole('button', { name: a, exact: true }).click();
    await expect(page.locator('.tip')).toContainText('Správne.');
    const last = i === answers.length - 1;
    // keyboard: "Ďalej" has focus after an answer, and the next card gets focus after Enter (QA F2)
    await expect(page.getByRole('button', { name: last ? 'Uzavrieť prípad' : 'Ďalej' })).toBeFocused();
    await page.keyboard.press('Enter');
    if (!last) await expect(page.locator('.card')).toBeFocused();
  }

  // the debrief comes in four short pages
  await expect(page.getByText('UZAVRETÉ')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Hviezdy: 3 z 3' })).toBeVisible();
  await expect(page.getByText('Máš novú lupu: Bronzová lupa.')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Ďalej: Stopy' }).click();
  await expect(page.getByText('Stopy v tomto prípade')).toBeVisible();
  await page.getByRole('button', { name: 'Ďalej: Ak sa to už stalo' }).click();
  await expect(page.getByRole('heading', { name: /Ak sa to už stalo/ })).toBeFocused();
  await expect(page.getByText('116 111').first()).toBeVisible();
  await page.getByRole('button', { name: 'Ďalej: Stopa v príbehu' }).click();
  await expect(page.getByText('Stopa k Tieňovi č. 1')).toBeVisible();
  await axe(page);

  // progress survives a reload, and the start button now continues with case 2
  await page.reload();
  const junior = loaded.content?.tracks.find((t) => t.id === 'junior');
  if (!junior) throw new Error('junior track missing');
  await expect(page.locator('[data-track-start="junior"]')).toHaveAttribute('data-start-kind', 'continue');
  await expect(page.locator('[data-track-start="junior"]')).toHaveAccessibleName(startName(junior.start.continue.replace('{n}', '2'), junior.title));
  // „Pokračovať … č. 2“ opens case 2 itself; Back lands on the track screen with case 1 closed
  await startItem(page, 'junior');
  const j2 = loaded.content?.cases[junior.cases[1] ?? ''];
  await expect(page.getByRole('heading', { name: `${junior.title}: ${j2?.title ?? 'x'}`, level: 1 })).toBeAttached();
  await expect(page.locator('.chip').first()).toContainText(`${junior.item_label} 2 z`);
  await page.goBack();
  await expect(page.getByRole('heading', { name: junior.title, level: 1 })).toBeVisible();
  await expect(page.locator('[data-case="j1-drak-zadarmo"]')).toContainText('Uzavretý');
});

test('the start button of every track opens its first case or episode, named by the item noun of the track; Back goes to the track', async ({ page }) => {
  const content = loaded.content;
  if (!content) throw new Error('content missing');
  for (const t of content.tracks) {
    await page.goto('./');
    await startItem(page, t.id);
    const first = t.cases[0] ?? '';
    const item = content.cases[first] ?? content.episodes[first];
    if (!item) throw new Error(`no first item in ${t.id}`);
    await expect(page.locator('html')).toHaveAttribute('data-theme', t.theme);
    // the case or episode screen, the same one its card on the track screen opens
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`^${t.title}: `));
    await expect(page.locator('.chip').first()).toContainText(`${t.item_label} 1 z ${Math.max(t.planned_cases ?? 0, t.cases.length)}`);
    if (t.kind === 'episodes') await expect(page.locator('section.screen')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: t.title, level: 1 })).toBeVisible();
    await expect(page.locator(`[data-case="${first}"]`)).toBeVisible();
  }
  // the teen track calls its items „spis“ in the top bar too
  const teen = content.tracks.find((t) => t.id === 'teen');
  expect(teen?.item_label).toBe('Spis');
});

test('help is reachable from every screen and returns to the same place', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Pomoc' }).click();
  await expect(page.getByRole('heading', { name: 'Kde nájsť pomoc' })).toBeVisible();
  await expect(page.getByText('116 111').first()).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Späť do hry' }).click();

  await openTrack(page, 'junior');
  await page.locator('[data-case="j1-drak-zadarmo"]').click();
  await page.getByRole('button', { name: 'Vziať lupu' }).click();
  await page.locator(clue(ev('j1-drak-zadarmo'), 'sender')).click();
  await page.getByRole('button', { name: 'Pomoc' }).click();
  await expect(page.getByText('116 111').first()).toBeVisible();
  await page.getByRole('button', { name: 'Späť do hry' }).click();
  await expect(page.getByTestId('clue-count')).toHaveText('1/5');
  // Escape closes help too (QA F9)
  await page.getByRole('button', { name: 'Pomoc' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Pomoc' })).toBeFocused();
  await expect(page.getByTestId('clue-count')).toHaveText('1/5');
});

test('pilot build: the start screen shows the pilot label and the page is noindex', async ({ page, request }) => {
  await page.goto('./');
  await expect(page.getByTestId('pilot-label')).toHaveText('Pilotná verzia 0.2.0');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  // the built index.html itself carries the tag (search engines read the HTML, not the running app)
  const html = await (await request.get('./index.html')).text();
  expect(html).toContain('<meta name="robots" content="noindex" />');
  // the label stays on the start screen only
  await openTrack(page, 'junior');
  await expect(page.getByTestId('pilot-label')).toHaveCount(0);
});

test('„O hre“ opens from the start screen and closes by keyboard like help', async ({ page }) => {
  await page.goto('./');
  const aboutBtn = page.getByRole('button', { name: 'O hre' });
  await aboutBtn.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'O hre', level: 1 })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Pre dospelých: pripomienky a chyby' })).toBeVisible();
  await expect(page.getByText('github.com/DALEOSyn/validion-kyberhra/issues')).toBeVisible();
  await expect(page.getByText('Ak ťa niečo trápi, povedz to dospelému, ktorému dôveruješ, alebo zavolaj na Linku detskej istoty 116 111.')).toBeVisible();
  // addresses are plain text: the screen has no links at all
  await expect(page.locator('main a')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeHidden();
  await axe(page);

  // Escape closes it and returns focus to the button
  await page.keyboard.press('Escape');
  await expect(aboutBtn).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();

  // "Späť do hry" by keyboard does the same
  await page.keyboard.press('Enter');
  // the heading has focus at once, so focusing the back button next is not undone by a late heading focus
  // (read once, no waiting: a retrying assertion would hide the old late-focus race)
  expect(await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.textContent}`)).toBe('H1 O hre');
  // and still has it after a frame and a task, when a late (post-paint) focus call would have run
  expect(
    await page.evaluate(
      () =>
        new Promise<string>((done) =>
          requestAnimationFrame(() => setTimeout(() => done(`${document.activeElement?.tagName} ${document.activeElement?.textContent}`), 0)),
        ),
    ),
  ).toBe('H1 O hre');
  const back = page.getByRole('button', { name: 'Späť do hry' });
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(aboutBtn).toBeFocused();

  // help and about never show together
  await aboutBtn.click();
  await page.getByRole('button', { name: 'Pomoc' }).click();
  await expect(page.getByRole('heading', { name: 'Kde nájsť pomoc' })).toBeVisible();
  await expect(page.locator('[data-screen="about"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // the entry is on the start screen only
  await openTrack(page, 'junior');
  await expect(page.getByRole('button', { name: 'O hre' })).toHaveCount(0);
});

test('after a clue tap the hint and the count are on screen without scrolling (QA F1)', async ({ page }) => {
  await page.goto('./');
  for (const [track, caseId] of [['junior', 'j1-drak-zadarmo'], ['teen', 't2-cheat-zadarmo']] as const) {
    await page.evaluate(() => localStorage.setItem('stopa.progress.v1', JSON.stringify({ version: 1, cases: { 't1-lahka-brigada': { stars: 1, closed: true } }, lastTrack: null, sound: false })));
    await page.goto('./');
    await openTrack(page, track);
    await page.locator(`[data-case="${caseId}"]`).click();
    // cases 2+ open with a recall question: answer it with any option, then continue
    const recall = page.locator('[data-recall]');
    if (await recall.count()) {
      await recall.first().click();
      await page.locator('section.screen .btn').last().click();
    }
    await page.locator('section.screen .btn').first().click();
    await page.locator(clue(ev(caseId), firstClue(caseId))).click();
    await expect(page.locator('.scan-bar .tip')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('clue-count')).toBeInViewport();
    await expect(page.getByTestId('clue-count')).toHaveText(/^1\//);
    await page.getByRole('button', { name: 'Úvod' }).click();
    await page.getByRole('button', { name: 'Odísť' }).click();
  }
});

test('J1: the clues star is stated at the counter from the start in plain words, and does not change on reaching the minimum (QA2 item 2, PR2 review)', async ({ page }) => {
  const j1 = loaded.content?.cases['j1-drak-zadarmo'];
  if (!j1) throw new Error('j1 missing');
  for (const size of [{ width: 360, height: 740 }, { width: 640, height: 400 }]) {
    await page.setViewportSize(size);
    await page.goto('./');
    await openTrack(page, 'junior');
    await page.locator('[data-case="j1-drak-zadarmo"]').click();
    await page.getByRole('button', { name: j1.intro.button, exact: true }).click();
    const line = page.getByTestId('star-rule');
    const text = 'Na hviezdu: spolu 4 stopy a najviac 1 ťuknutie vedľa.';
    await expect(line).toHaveText(text);
    // static text, read in order; only the tip is a live region
    await expect(line).not.toHaveAttribute('aria-live');
    await expect(line).toBeInViewport({ ratio: 1 });
    // Mira's pre-found clue counts: two more taps reach the minimum of 3
    const rest = j1.evidence.flatMap((e) => e.lines.flatMap((l) => l.segments.flatMap((sg) => (sg.clue && !j1.scan.pre_found.includes(sg.clue.id) ? [sg.clue.id] : []))));
    for (const id of rest.slice(0, j1.scan.min_clues - j1.scan.pre_found.length)) await page.locator(clue(j1.evidence, id)).click();
    await expect(page.getByTestId('clue-count')).toHaveText(/^3\//);
    await expect(line).toHaveText(text);
    await expect(page.getByRole('button', { name: j1.scan.button, exact: true })).toBeInViewport();
    // the sticky bar stays compact
    const barH = await page.locator('.scan-bar').evaluate((el) => el.getBoundingClientRect().height);
    expect(barH, `${size.width}×${size.height}`).toBeLessThanOrEqual(size.height * (size.height <= 500 ? 0.3 : 0.35));
    await axe(page);
  }
});

test('keyboard focus on evidence is never hidden under the scan bar (QA F16, WCAG 2.4.11)', async ({ page }) => {
  for (const size of [{ width: 640, height: 400 }, { width: 320, height: 568 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(size);
    await page.goto('./');
    await openTrack(page, 'teen');
    await page.locator('[data-case="t1-lahka-brigada"]').click();
    await page.locator('section.screen .btn').first().click();
    await expect(page.locator('.scan-bar')).toBeVisible();
    // 200 % zoom (640×400): the bar stays a compact band
    const barH = await page.locator('.scan-bar').evaluate((el) => el.getBoundingClientRect().height);
    if (size.height <= 500) expect(barH).toBeLessThanOrEqual(size.height * 0.3);
    const stops = await page.locator('.evidence .tap').count();
    expect(stops).toBeGreaterThan(5);
    await page.locator('.evidence .tap').first().focus();
    for (let i = 0; i < stops; i++) {
      if (i > 0) await page.keyboard.press('Tab');
      const box = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const r = el.getBoundingClientRect();
        const bar = document.querySelector('.scan-bar')!.getBoundingClientRect();
        return { tap: el.classList.contains('tap'), top: r.top, bottom: r.bottom, barTop: bar.top };
      });
      expect(box.tap, `stop ${i} at ${size.width}×${size.height}`).toBe(true);
      expect(box.top, `stop ${i} at ${size.width}×${size.height}`).toBeGreaterThanOrEqual(0);
      expect(box.bottom, `stop ${i} at ${size.width}×${size.height}`).toBeLessThanOrEqual(box.barTop);
    }
  }
});

test('scrolled to the end, the whole evidence of every case shows above the sticky clue tray (psych review 2026-12-19)', async ({ page }) => {
  const cases = Object.values(loaded.content?.cases ?? {});
  expect(cases.length).toBeGreaterThan(0);
  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 740 }, { width: 640, height: 400 }]) {
    await page.setViewportSize(size);
    for (const c of cases) {
      await page.goto(`./#pripad=${c.id.split('-')[0]}`);
      if (c.recall) {
        await page.locator('[data-recall]').first().click();
        await page.getByRole('button', { name: c.recall.button, exact: true }).click();
      }
      await page.getByRole('button', { name: c.intro.button, exact: true }).click();
      await expect(page.locator('.scan-bar')).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const box = await page.evaluate(() => {
        const evs = [...document.querySelectorAll('.evidence')];
        const bar = document.querySelector('.scan-bar')!.getBoundingClientRect();
        return { bottom: evs[evs.length - 1]!.getBoundingClientRect().bottom, barTop: bar.top };
      });
      expect(box.bottom, `${c.id} at ${size.width}×${size.height}`).toBeLessThanOrEqual(box.barTop);
    }
  }
});

test('leaving a case mid-play asks first, with the Úvod button and with browser Back (QA F7)', async ({ page }) => {
  await page.goto('./');
  await openTrack(page, 'junior');
  await page.locator('[data-case="j1-drak-zadarmo"]').click();
  await page.getByRole('button', { name: 'Vziať lupu' }).click();
  await page.locator(clue(ev('j1-drak-zadarmo'), 'sender')).click();

  await page.goBack();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zostať v prípade' })).toBeFocused();
  await page.getByRole('button', { name: 'Zostať v prípade' }).click();
  await expect(page.getByTestId('clue-count')).toHaveText('1/5');

  // QA F17: the dialog is modal (the case behind it is inert) and Escape means "Zostať"
  await page.getByRole('button', { name: 'Úvod' }).click();
  await expect(page.getByRole('alertdialog')).toHaveAttribute('aria-modal', 'true');
  expect(await page.locator('.evidence .tap').first().evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Úvod' })).toBeFocused();
  await expect(page.getByTestId('clue-count')).toHaveText('1/5');

  await page.getByRole('button', { name: 'Úvod' }).click();
  await page.getByRole('button', { name: 'Odísť' }).click();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();

  // Back from a track goes to the start screen; Back from an unstarted case goes to its track without asking
  await openTrack(page, 'junior');
  await page.locator('[data-case="j1-drak-zadarmo"]').click();
  await page.goBack();
  await expect(page.locator('[data-case="j1-drak-zadarmo"]')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();
});

test('teen track renders in its own theme and plays T1 to the debrief', async ({ page }) => {
  await page.goto('./');
  await openTrack(page, 'teen');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'teen');
  await axe(page);
  await page.locator('[data-case="t1-lahka-brigada"]').click();
  await page.getByRole('button', { name: 'Otvoriť spis' }).click();
  await page.getByRole('button', { name: 'Tip' }).click();
  await expect(page.locator('.tip')).toContainText('Dôkaz A');
  for (const id of ['pay', 'noexp', 'account', 'forward', 'login']) await page.locator(clue(ev('t1-lahka-brigada'), id)).click();
  await axe(page);
  await page.getByRole('button', { name: 'Rozhodnúť' }).click();
  await page.locator('[data-option="refuse"]').click();
  await page.getByRole('button', { name: /ako to overiť/ }).click();

  // verify: a wrong channel explains why and lets the player pick again
  await page.locator('[data-option="followers"]').click();
  await expect(page.getByText('Čísla nič neoveria')).toBeVisible();
  await page.getByRole('button', { name: 'Vybrať iný spôsob overenia' }).click();
  await page.locator('[data-option="ask-in-person"]').click();
  await page.getByRole('button', { name: /Oto už povedal áno/ }).click();

  // lock-up: one distractor tap (1 error), then the steps in order; focus stays on a card, then on the close button
  await page.locator('[data-card="send-on"]').click();
  await expect(page.locator('.tip')).toContainText('Peniaze už nikam neposielať');
  for (const id of ['stop', 'tell-adult', 'call-bank']) {
    await page.locator(`[data-card="${id}"]`).click();
    await expect(page.locator('.lock-card:focus')).toHaveCount(1);
  }
  await page.locator('[data-card="police"]').click();
  await expect(page.getByRole('button', { name: 'Uzavrieť prípad' })).toBeFocused();
  await expect(page.locator('.tip')).toContainText('Presne tak.');
  await axe(page);
  await page.getByRole('button', { name: 'Uzavrieť prípad' }).click();
  await expect(page.getByText('UZAVRETÉ')).toBeVisible();
  // the first verify pick was wrong, so 2 of 3 stars
  await expect(page.getByRole('img', { name: 'Hviezdy: 2 z 3' })).toBeVisible();
  await axe(page);
});

test('teen: after a slip the result offers „Skúsiť inú radu“; the retry is practice and the stars keep the first pick (school pilot review 2026-12-17)', async ({ page }) => {
  const t1 = loaded.content?.cases['t1-lahka-brigada'];
  if (!t1?.verify || !t1.lock_up) throw new Error('t1 missing');
  await page.goto('./');
  await openTrack(page, 'teen');
  await page.locator('[data-case="t1-lahka-brigada"]').click();
  await page.getByRole('button', { name: t1.intro.button, exact: true }).click();
  for (const e of t1.evidence) for (const l of e.lines) for (const sg of l.segments) if (sg.clue && !t1.scan.pre_found.includes(sg.clue.id)) await page.locator(clue(t1.evidence, sg.clue.id)).click();
  await page.getByRole('button', { name: t1.scan.button, exact: true }).click();

  // first pick: a slip. The slip card keeps the calm line and its fixing step; moving on stays the main button.
  await page.locator('[data-option="try-once"]').click();
  await expect(page.locator('.calm')).toHaveText(/^Toto sa môže stať komukoľvek\. Ďalší krok: /);
  await expect(page.locator('section.screen .row > .btn').first()).toHaveText(/ako to overiť/);
  await axe(page);
  await page.getByRole('button', { name: 'Skúsiť inú radu' }).click();

  // the same decision in the same order: the tried option is marked and disabled, focus is on the first open option
  const tried = page.locator('[data-option="try-once"]');
  await expect(tried).toContainText('✗ Už vyskúšané');
  await expect(tried).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-option]:not([aria-disabled])').first()).toBeFocused();
  await expect(page.getByTestId('practice-note')).toHaveText('Cvičný pokus. Hviezdy ostávajú z prvej voľby.');
  // the note sits above the options; the option group points to it, so a screen reader reads it with the focused option
  await expect(page.getByRole('group', { name: t1.decision.title })).toHaveAttribute('aria-describedby', 'practice-note');
  await tried.click({ force: true });
  await expect(page.locator('.result')).toHaveCount(0);
  await axe(page);

  // a second slip offers the retry again; then the best advice, which offers only moving on
  await page.locator('[data-option="contract"]').click();
  await expect(page.getByTestId('practice-note')).toBeVisible();
  await page.getByRole('button', { name: 'Skúsiť inú radu' }).click();
  await expect(page.locator('[data-option][aria-disabled="true"]')).toHaveCount(2);
  // Red Line 8: an `ok` pick (here telling an adult) is marked neutrally, never with ✗; only the `bad` one keeps ✗
  const triedOk = page.locator('[data-option="contract"]');
  await expect(triedOk.locator('.quiz-mark')).toHaveText('Už vyskúšané');
  await expect(triedOk).toHaveClass(/\btried\b/);
  await expect(triedOk).not.toHaveClass(/\bwrong\b/);
  await expect(tried.locator('.quiz-mark')).toHaveText('✗ Už vyskúšané');
  await expect(tried).toHaveClass(/\bwrong\b/);
  await axe(page);
  await page.locator('[data-option="refuse"]').click();
  await expect(page.locator('.result.best')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skúsiť inú radu' })).toHaveCount(0);
  await page.getByRole('button', { name: /ako to overiť/ }).click();

  // the rest on the best path
  const vb = t1.verify.options.find((o) => o.outcome === 'best');
  await page.locator(`[data-option="${vb?.id}"]`).click();
  await page.locator('section.screen > .btn').first().click();
  for (const st of t1.lock_up.steps) await page.locator(`[data-card="${st.id}"]`).click();
  await page.getByRole('button', { name: 'Uzavrieť prípad' }).click();

  // stars, debrief and the stored progress reflect the first pick (the slip)
  await expect(page.getByRole('img', { name: 'Hviezdy: 2 z 3' })).toBeVisible();
  await expect(page.locator('.debrief .calm')).toHaveText(t1.debrief.calm);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('stopa.progress.v1') ?? '{}') as { cases?: Record<string, { stars: number }> });
  expect(stored.cases?.['t1-lahka-brigada']?.stars).toBe(2);
});

test('junior: a slip in the decision has no retry; the consequence is the lesson (GDD §4.3)', async ({ page }) => {
  const j1 = loaded.content?.cases['j1-drak-zadarmo'];
  const slip = j1?.decision.options.find((o) => o.outcome !== 'best');
  if (!j1 || !slip) throw new Error('j1 missing');
  await page.goto('./');
  await openTrack(page, 'junior');
  await page.locator('[data-case="j1-drak-zadarmo"]').click();
  await page.getByRole('button', { name: j1.intro.button, exact: true }).click();
  for (const e of j1.evidence) for (const l of e.lines) for (const sg of l.segments) if (sg.clue && !j1.scan.pre_found.includes(sg.clue.id)) await page.locator(clue(j1.evidence, sg.clue.id)).click();
  await page.getByRole('button', { name: j1.scan.button, exact: true }).click();
  await page.locator(`[data-option="${slip.id}"]`).click();
  await expect(page.locator('.result')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skúsiť inú radu' })).toHaveCount(0);
});

test('reset progress asks first, then clears stars', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('stopa.progress.v1', JSON.stringify({ version: 1, cases: { 'j1-drak-zadarmo': { stars: 2, closed: true } }, lastTrack: 'junior', sound: false })));
  await page.reload();
  await openTrack(page, 'junior');
  await expect(page.locator('[data-case="j1-drak-zadarmo"]')).toContainText('Uzavretý');
  await page.getByRole('button', { name: 'Vymazať postup' }).click();
  await page.getByRole('button', { name: 'Áno, vymazať' }).click();
  await expect(page.locator('[data-case="j1-drak-zadarmo"]')).toContainText('Otvorený spis');
  await expect(page.getByRole('button', { name: 'Vymazať postup' })).toBeFocused();
  // settings survive the reset, stars do not (sceptic 13c)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('stopa.progress.v1') ?? 'null') as { cases: object; lastTrack: string } | null);
  expect(stored?.cases).toEqual({});
  expect(stored?.lastTrack).toBe('junior');
});

test('works offline after the first load', async ({ page, context, browserName }) => {
  // The game is served by this test's own server, which is stopped once the service worker is in control: the network
  // is really gone, in every engine (see own-server.ts for why WebKit cannot use setOffline here).
  const own = await startOwnServer('dist');
  try {
    await page.goto(own.url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await own.stop();
    // Chromium and Firefox also report the device as offline, as a phone in airplane mode does.
    if (browserName !== 'webkit') await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Vyber si trasu' })).toBeVisible();
    await openTrack(page, 'junior');
    await expect(page.locator('[data-case="j1-drak-zadarmo"]')).toBeVisible();
    await context.setOffline(false);
  } finally {
    await own.stop();
  }
});

// Every case's best path, data-driven from content/ (sceptic 13e).
for (const t of loaded.content?.tracks ?? []) {
  for (const id of t.cases) {
    const c = loaded.content?.cases[id];
    if (!c) continue;
    test(`best path: ${t.id} ${c.id}`, async ({ page }) => {
      await page.goto('./');
      // every case unlocked
      const cases = Object.fromEntries(t.cases.map((x) => [x, { stars: 0, closed: true }]));
      await page.evaluate((v) => localStorage.setItem('stopa.progress.v1', v), JSON.stringify({ version: 1, cases, lastTrack: null, sound: false }));
      await page.goto('./');
      await openTrack(page, t.id);
      await page.locator(`[data-case="${c.id}"]`).click();
      await playBestPath(page, c);
      await expect(page.getByText(c.debrief.rule)).toBeVisible();
      for (const next of ['Stopy', 'Ak sa to už stalo', 'Stopa v príbehu']) await page.getByRole('button', { name: `Ďalej: ${next}` }).click();
      await expect(page.getByText(c.debrief.story_clue.title)).toBeVisible();
      await axe(page);
      // replay of a completed track: only the last case offers the completion screen (after its arc scene)
      const toCompletion = page.getByRole('button', { name: t.completion.button, exact: true });
      const isLast = t.cases[t.cases.length - 1] === c.id;
      if (c.arc_scene) {
        await expect(toCompletion).toHaveCount(0);
        await page.getByRole('button', { name: c.arc_scene.button, exact: true }).click();
        await expect(page.getByRole('heading', { name: c.arc_scene.stamp })).toBeFocused();
      }
      await expect(toCompletion).toHaveCount(isLast ? 1 : 0);
      if (isLast) {
        await toCompletion.click();
        await expect(page.getByRole('heading', { name: t.completion.stamp, level: 2 })).toBeFocused();
      }
    });
  }
}

// Plan package 1 „Fair answer order“ (Roman, 2026-12-17): options appear in a seeded order, letters follow it, and a
// replay („Hrať znova“) shows a new order.
test('decision options: seeded order on the first play, letters A–D follow it, a replay shows a new order', async ({ page }) => {
  const c = loaded.content?.cases['j1-drak-zadarmo'];
  if (!c) throw new Error('j1 missing');
  const isBest = (o: { outcome: string }) => o.outcome === 'best';
  const toDecision = async () => {
    await page.getByRole('button', { name: c.intro.button, exact: true }).click();
    for (const ev of c.evidence) for (const l of ev.lines) for (const sg of l.segments) if (sg.clue && !c.scan.pre_found.includes(sg.clue.id)) await page.locator(clue(c.evidence, sg.clue.id)).click();
    await page.getByRole('button', { name: c.scan.button, exact: true }).click();
  };
  const shown = () => page.locator('[data-option]').evaluateAll((els) => els.map((e) => `${e.querySelector('.k')?.textContent ?? ''}:${e.getAttribute('data-option') ?? ''}`));
  const junior = loaded.content?.tracks.find((t) => t.id === 'junior');
  if (!junior || !loaded.content) throw new Error('junior missing');
  const slot = firstPlaySlots(junior, loaded.content.cases, loaded.content.episodes).get(slotKey(c.id, 'decision'));
  expect(slot).toBeDefined();
  const expected = (plays: number) => displayOrder(c.decision.options, c.id, 'decision', plays, isBest, slot).map((o, i) => `${'ABCD'[i]}:${o.id}`);

  await page.goto('./');
  await openTrack(page, 'junior');
  await page.locator(`[data-case="${c.id}"]`).click();
  await toDecision();
  const first = expected(0);
  expect(await shown()).toEqual(first);
  // a screen reader hears the letter that „Správne je B“ refers to, once (the visible letter is aria-hidden)
  for (const [i, shownId] of first.map((x) => x.slice(2)).entries()) {
    const text = c.decision.options.find((x) => x.id === shownId)?.text ?? '';
    await expect(page.locator(`[data-option="${shownId}"]`)).toHaveAccessibleName(`${'ABCD'[i]}: ${text}`);
  }
  // the YAML order is not the display order, and the best option sits in its balanced first-play slot
  expect(first.map((x) => x.slice(2))).not.toEqual(c.decision.options.map((o) => o.id));
  expect(first[slot ?? -1]?.slice(2)).toBe(c.decision.options.find(isBest)?.id);

  await page.goto('./');
  await openTrack(page, 'junior');
  await page.locator(`[data-case="${c.id}"]`).click();
  await playBestPath(page, c);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('stopa.progress.v1') ?? '{}') as { cases: Record<string, { plays?: number }> });
  expect(saved.cases[c.id]?.plays).toBe(1);
  for (const next of ['Stopy', 'Ak sa to už stalo', 'Stopa v príbehu']) await page.getByRole('button', { name: `Ďalej: ${next}` }).click();
  await page.getByRole('button', { name: 'Hrať znova', exact: true }).click();
  await toDecision();
  const replay = expected(1);
  expect(replay).not.toEqual(first);
  expect(await shown()).toEqual(replay);
});
