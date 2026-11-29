import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { aboutLines } from '../../src/content/about.ts';
import { PILOT } from '../../src/config.ts';
import { legalIssues, loadContent, PLACEHOLDER, placeholderIssues } from '../../scripts/lib/content.ts';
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
      expect(t).toMatch(/12 mesiacov/);
      expect(t).toContain(`${PLACEHOLDER}: potvrdiť dobu uchovávania`);
    }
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
    for (const p of ['obchodné meno', 'sídlo', 'IČO', 'kontaktný e-mail']) expect(imp).toContain(`${PLACEHOLDER}: ${p}]`);
    const acc = pageText('pristupnost', false);
    for (const t of ['WCAG 2.1', 'AA', 'axe-core', 'klávesnic', '320 px', '200 %', 'obmedzenie pohybu', 'Chromium', 'skutočných']) expect(acc).toContain(t);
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
    expect(legalIssues(withSections([{ ...s0, text: [{ text: 'a', when_send: true }] }])).join('\n')).toMatch(/no paragraph in a build without/);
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
  });

  it('loadContent refuses the content (and so the build) with PILOT false while placeholders remain', () => {
    const strict = loadContent(CONTENT, false);
    expect(strict.content).toBeNull();
    expect(strict.errors.length).toBeGreaterThan(0);
    expect(strict.errors.every((e) => e.includes('[DOPLNIŤ'))).toBe(true);
    expect(strict.errors.some((e) => e.startsWith('legal.yaml: pages.1.sections.0.text.2: placeholder "[DOPLNIŤ: IČO]"'))).toBe(true);
  });

  it('the default follows src/config.ts PILOT', () => {
    // In the pilot the real content loads; once PILOT is false it loads only when every placeholder is filled in.
    const strict = loadContent(CONTENT, false);
    expect(loadContent(CONTENT).errors).toEqual(PILOT ? [] : strict.errors);
  });
});
