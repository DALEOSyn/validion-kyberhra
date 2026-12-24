import { describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { aboutLines } from '../../src/content/about.ts';
import { PILOT } from '../../src/config.ts';
import { hasPlaceholder, legalVisible, PLACEHOLDER_RE } from '../../src/content/legal.ts';
import { addressIssue, legalIssues, loadContent, placeholderIssues } from '../../scripts/lib/content.ts';
import { denyMatchers, fileRules, lintValue, parseDenylist } from '../../scripts/lib/redline.ts';
import { LEGAL_PAGE_IDS, LegalFileSchema, type Legal } from '../../src/content/schema.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const CONTENT = resolve(ROOT, 'content');
const res = loadContent(CONTENT);
const legal = res.content?.legal;

function page(id: string) {
  const p = legal?.pages.find((x) => x.id === id);
  if (!p) throw new Error(`page ${id} missing`);
  return p;
}
/** All headings, paragraphs and addresses of a page as one string, for a build with or without „Odoslať“. */
function pageText(id: string, send: boolean): string {
  const p = page(id);
  return [p.intro ?? '', ...p.sections.flatMap((s) => [s.heading, ...aboutLines(s.text, send), s.address ?? ''])].join('\n');
}

describe('content/legal.yaml (adults’ pages from „O hre“)', () => {
  it('validates and has the three pages in order', () => {
    expect(res.errors).toEqual([]);
    if (!legal) throw new Error('legal missing');
    expect(legal.pages.map((p) => p.id)).toEqual([...LEGAL_PAGE_IDS]);
    expect(legalIssues(legal)).toEqual([]);
  });

  it('the privacy notice states the data flow truthfully in both kinds of build', () => {
    const send = pageText('sukromie', true);
    const noSend = pageText('sukromie', false);
    for (const t of [send, noSend]) {
      expect(t).toMatch(/VALIDION/);
      expect(t).toMatch(/localStorage/);
      expect(t).toMatch(/GitHub Pages/);
      expect(t).toMatch(/Úrad na ochranu osobných údajov Slovenskej republiky/);
      expect(t).toMatch(/uzavreté prípady/);
      expect(t).toMatch(/12 mesiacov po skončení pilotu/);
      expect(t).toMatch(/nikdy nezverejníme a vymažeme ju hneď, ako ju vybavíme/);
      expect(t).toMatch(/v súkromnom repozitári s históriou zmien/);
      expect(t).not.toMatch(/verejnom repozitári/);
      expect(t).not.toMatch(/anonymn/);
      expect(t).toMatch(/len podľa textu, prípadu a času odoslania/);
    }
    expect(page('sukromie').intro).toBe('Táto stránka vysvetľuje, aké údaje hra spracúva. O dieťati hra nezbiera nič.');
    expect(send).toMatch(/kým ju nevybavíme, najdlhšie 12 mesiacov od doručenia/);
    expect(send).not.toMatch(/DOPLNI/i);
    expect(send).toMatch(/EU-U\.S\. Data Privacy Framework/);
    expect(send).toMatch(/čl\. 6 ods\. 1 písm\. f\) GDPR/);
    expect(send).toMatch(/Cloudflare ako poskytovateľ siete pri spojení vidí IP adresu/);
    expect(send).toMatch(/„Odoslať“/);
    expect(send).toMatch(/kto píše, prípad, hodnotenie a text pripomienky/);
    expect(send).toMatch(/verzia hry/);
    expect(send).toMatch(/Cloudflare/);
    expect(send).toMatch(/súkromnom repozitári na službe GitHub/);
    expect(send).toMatch(/USA/);
    expect(send).toMatch(/IP adresu ani údaje o prehliadači \(user agent\) nezapisuje/);
    expect(send).toMatch(/\[odstránené\]/);
    expect(noSend).not.toMatch(/Odoslať/);
    expect(noSend).toMatch(/neodosiela nič, ani pripomienky/);
  });

  it('the imprint and the accessibility statement carry what they must', () => {
    const imp = pageText('prevadzkovatel', false);
    // operator until VALIDION is registered (Roman, 2026-11-30)
    for (const t of ['Obchodné meno: DALEO Synergy s. r. o.', 'IČO: 48209040', 'Sídlo: Galvaniho 15/A, 821 04 Bratislava-Ružinov', 'prevádzkuje spoločnosť', 'vložka č. 105006/B']) expect(imp).toContain(t);
    expect(imp).toContain('E-mail: DPO@daleosynergy.eu');
    const acc = pageText('pristupnost', false);
    for (const t of ['WCAG 2.1', 'AA', 'axe-core', 'klávesnic', '320 px', '200 %', 'obmedzenie pohybu', 'Chromium', 'skutočných', 'do 30 dní', 'WebKit', 'Firefox']) expect(acc).toContain(t);
    // the supervisory body waits for the lawyer (Roman, 2026-12-20; the 2026-11-30 "none applies" rested on a free game):
    // say it will be named, never name a body as fact
    const podnet = page('pristupnost').sections.find((s) => s.id === 'podnet');
    expect(podnet?.address).toBeUndefined();
    expect(podnet?.text.join(' ')).toMatch(/Orgán dohľadu nad prístupnosťou uvedieme tu, keď ho potvrdí právna kontrola/);
    expect(podnet?.text.join(' ')).not.toMatch(/nie je určený osobitný orgán dohľadu/);
    expect(JSON.stringify(legal)).not.toMatch(/obchodn\p{L}* inšpekci/u);
    expect(page('pristupnost').sections.find((s) => s.id === 'kontakt')?.text).toEqual([
      'Ak vám v hre niečo prekáža v prístupnosti, napíšte nám. Na e-mail odpovieme do 30 dní a pokúsime sa to opraviť.',
      'E-mail: DPO@daleosynergy.eu',
      'Pripomienku môžete poslať aj cez rámček „Pripomienka pre dospelých“ na obrazovke „O hre“.',
    ]);
    expect(legal?.note).toMatch(/pre rodičov a učiteľov/);
    expect(page('pristupnost').updated).toMatch(/2026/);
  });

  it('addresses are plain text: no scheme, no link markup, no exclamation mark in any value', () => {
    const values = JSON.stringify(parse(readFileSync(resolve(CONTENT, 'legal.yaml'), 'utf8')));
    expect(values).not.toMatch(/https?:|mailto:|<a\b|!/);
  });

  it('is clean under the red-line rules for its file (real names allowed; gender, exclaim, iban kept)', () => {
    const m = denyMatchers(parseDenylist(readFileSync(resolve(ROOT, 'scripts/redline-denylist.txt'), 'utf8')));
    expect(fileRules('legal.yaml')).toEqual({ realNamesAllowed: true, allTeaching: true });
    expect(fileRules('cases/teen/legal.yaml')).toEqual({ realNamesAllowed: false, allTeaching: false });
    const { realNamesAllowed, allTeaching } = fileRules('legal.yaml');
    expect(lintValue(parse(readFileSync(resolve(CONTENT, 'legal.yaml'), 'utf8')), m, realNamesAllowed, allTeaching)).toEqual([]);
    const bad = { pages: [{ title: 'Kontakt!', sections: [{ text: ['Ak si klikol na odkaz.', 'GB82WEST12345698765432'] }] }] };
    expect(lintValue(bad, m, realNamesAllowed, allTeaching).map((h) => h.rule).sort()).toEqual(['exclaim', 'gender', 'iban']);
  });

  it('the schema and validator refuse a broken file', () => {
    if (!legal) throw new Error('legal missing');
    const [a, b, c] = legal.pages;
    if (!a || !b || !c) throw new Error('pages missing');
    expect(LegalFileSchema.safeParse({ ...legal, extra: 1 }).success).toBe(false);
    expect(LegalFileSchema.safeParse({ ...legal, pages: [{ ...a, id: 'cookies' }] }).success).toBe(false);
    expect(legalIssues({ ...legal, pages: [a, b] }).join('\n')).toMatch(/pristupnost must be listed exactly once \(found 0\)/);
    expect(legalIssues({ ...legal, pages: [a, a, b, c] }).join('\n')).toMatch(/sukromie must be listed exactly once \(found 2\)/);
    const s0 = a.sections[0];
    if (!s0) throw new Error('section missing');
    const withSections = (sections: Legal['pages'][number]['sections']): Legal => ({ ...legal, pages: [{ ...a, sections }, b, c] });
    expect(legalIssues(withSections([s0, s0])).join('\n')).toMatch(/section ids must be unique/);
    expect(legalIssues(withSections([{ ...s0, address: 'https://x.example/' }])).join('\n')).toMatch(/without a scheme/);
    expect(legalIssues(withSections([{ ...s0, address: 'Bajkalská 1, Bratislava - Pripomienku môžete poslať' }])).join('\n')).toMatch(/holds " - "/);
    expect(legalIssues(withSections([{ ...s0, address: 'Hraničná 12. Ďalšia veta' }])).join('\n')).toMatch(/sentence-ending/);
    expect(legalIssues(withSections([{ ...s0, text: [{ text: 'a', when_send: true }] }])).join('\n')).toMatch(/no paragraph in a build without/);
  });
});

describe('addresses are one plain line', () => {
  it('addressIssue accepts names, postal and web addresses, and refuses list items or sentences', () => {
    for (const a of ['Úrad na ochranu osobných údajov Slovenskej republiky, Hraničná 12, 820 07 Bratislava 27', 'github.com/DALEOSyn/validion-kyberhra', 'Sídlo: [DOPLNIŤ: sídlo]', 'Bratislava-Ružinov'])
      expect(addressIssue(a), a).toBeNull();
    for (const a of ['Bajkalská 21/A - Pripomienku', 'Hraničná 12.', 'Hraničná 12. Ďalšia', 'Napíšte nám!', 'Prečo?']) expect(addressIssue(a), a).not.toBeNull();
  });
});

describe('placeholders hide the legal pages in the live game', () => {
  it('PLACEHOLDER_RE catches loose spellings, not ordinary words', () => {
    for (const t of ['[DOPLNIŤ: IČO]', '[doplniť: x]', '[ DOPLNIT: x]', '[Doplnit x]']) expect(PLACEHOLDER_RE.test(t), t).toBe(true);
    for (const t of ['Doplniť neskôr', 'DOPLNIŤ', '(DOPLNIŤ)', 'IČO 12345678']) expect(PLACEHOLDER_RE.test(t), t).toBe(false);
  });
  it('hasPlaceholder looks into every string; legalVisible hides the pages while one remains unless previewed', () => {
    expect(hasPlaceholder({ a: ['ok', { b: 'x [ doplnit: y]' }] })).toBe(true);
    expect(hasPlaceholder({ a: ['ok', { b: 'x' }], n: 1, z: null })).toBe(false);
    expect(legalVisible({ a: '[DOPLNIŤ: IČO]' }, false)).toBe(false);
    expect(legalVisible({ a: '[DOPLNIŤ: IČO]' }, true)).toBe(true);
    expect(legalVisible({ a: 'IČO 12345678' }, false)).toBe(true);
    // every placeholder is filled in (Roman, 2026-11-30), so the default build shows the legal pages (e2e checks it too)
    expect(hasPlaceholder(legal)).toBe(false);
    expect(legalVisible(legal, false)).toBe(true);
  });
  it('the deploy workflows never set the preview flag', () => {
    for (const f of ['pages.yml', 'pages-hosted.yml'])
      expect(readFileSync(resolve(ROOT, '.github/workflows', f), 'utf8')).not.toMatch(/LEGAL_DRAFT_PREVIEW/);
  });
});

describe('release guard: no [DOPLNIŤ placeholders once PILOT is false', () => {
  it('placeholderIssues allows them in the pilot and names each one otherwise', () => {
    const v = { a: 'IČO [DOPLNIŤ: IČO], sídlo [DOPLNIŤ: sídlo]', b: ['ok', { c: '[DOPLNIŤ: e-mail]' }] };
    expect(placeholderIssues('legal.yaml', v, true)).toEqual([]);
    const out = placeholderIssues('legal.yaml', v, false);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(/^legal\.yaml: a: placeholder "\[DOPLNIŤ: IČO\]"/);
    expect(out[1]).toMatch(/^legal\.yaml: b\.1\.c: placeholder "\[DOPLNIŤ: e-mail\]"/);
    expect(placeholderIssues('legal.yaml', { a: 'Doplniť neskôr', b: 'IČO 12345678' }, false)).toEqual([]);
    expect(placeholderIssues('about.yaml', { a: 'x [ doplnit: kontakt]' }, false)).toEqual(['about.yaml: a: placeholder "[ doplnit: kontakt]" must be filled in before a release with PILOT = false']);
  });

  it('loadContent refuses a copy of the content with one placeholder put back, only when PILOT is false', () => {
    const dir = mkdtempSync(join(tmpdir(), 'legal-guard-'));
    try {
      cpSync(CONTENT, dir, { recursive: true });
      const f = join(dir, 'legal.yaml');
      writeFileSync(f, readFileSync(f, 'utf8').replace('IČO: 48209040', 'IČO: [DOPLNIŤ: IČO]'));
      expect(loadContent(dir, true).errors).toEqual([]);
      const strict = loadContent(dir, false);
      expect(strict.content).toBeNull();
      expect(strict.errors.some((e) => e.includes('placeholder "[DOPLNIŤ: IČO]"'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loadContent accepts the content with PILOT false now that every placeholder is filled in', () => {
    const strict = loadContent(CONTENT, false);
    expect(strict.errors).toEqual([]);
    expect(strict.content).not.toBeNull();
  });

  it('the default follows src/config.ts PILOT', () => {
    // In the pilot the real content loads; once PILOT is false it loads only when every placeholder is filled in.
    const strict = loadContent(CONTENT, false);
    expect(loadContent(CONTENT).errors).toEqual(PILOT ? [] : strict.errors);
  });
});
