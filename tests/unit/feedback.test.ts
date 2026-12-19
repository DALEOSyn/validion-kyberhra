import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { commentBody } from '../../src/feedback/comment.ts';
import { APPROVED_LABEL, CASE_OPTIONS, F, FEEDBACK_LABEL, FORM_KINDS, formOrders, HIDE_LABEL, HRA_ORDER, type Issue, KINDS, LINK_OPTIONS, parseFormBody, staleApprovals, toCsv, toRows, toSummary, WHOLE_GAME } from '../../scripts/lib/feedback.ts';

const root = resolve(import.meta.dirname, '../..');
const formDir = resolve(root, '.github/ISSUE_TEMPLATE');

interface FormItem { type: string; id?: string; attributes: { label?: string; options?: (string | { label: string; required?: boolean })[] } }
interface Form { name: string; labels: string[]; body: FormItem[] }
const forms: Form[] = readdirSync(formDir).filter((f) => f !== 'config.yml' && f.endsWith('.yml')).map((f) => parse(readFileSync(resolve(formDir, f), 'utf8')) as Form);

const orders = formOrders(forms);
const body = (pairs: [string, string][]) => pairs.map(([k, v]) => `### ${k}\n\n${v}`).join('\n\n');
const issue = (n: number, labels: string[], b: string, state = 'open'): Issue => ({ number: n, title: `#${n}`, body: b, state, created_at: '2026-12-11T09:00:00Z', approved_at: '2026-12-12T09:00:00Z', last_edited_at: null, html_url: `https://example.test/${n}`, labels: [...labels, ...(labels.includes('neschvalene') ? [] : [APPROVED_LABEL])].map((name) => ({ name })) });

describe('issue forms', () => {
  it('there is one form per feedback kind except `hra` (from the game), each labelled spatna-vazba + its kind', () => {
    expect(forms.map((f) => f.name).sort()).toEqual(FORM_KINDS.map((k) => KINDS[k]).sort());
    expect(Object.keys(KINDS).sort()).toEqual([...FORM_KINDS, 'hra'].sort());
    for (const f of forms) {
      expect(f.labels).toContain(FEEDBACK_LABEL);
      expect(f.labels.filter((l) => l in KINDS)).toHaveLength(1);
    }
  });
  it('use only the question labels the exporter knows, and end with a required privacy check', () => {
    const known = new Set<string>(Object.values(F));
    for (const f of forms) {
      for (const item of f.body.filter((i) => i.type !== 'markdown')) expect(known.has(item.attributes.label ?? '')).toBe(true);
      const last = f.body.at(-1);
      expect(last?.attributes.label).toBe(F.privacy);
      expect(last?.attributes.options?.every((o) => typeof o === 'object' && o.required)).toBe(true);
    }
  });
  it('offer exactly the game cases (and "Celá hra" where one case is picked)', () => {
    for (const f of forms) {
      for (const item of f.body.filter((i) => i.attributes.label === F.cases || i.attributes.label === F.case)) {
        const opts = (item.attributes.options ?? []).filter((o) => o !== WHOLE_GAME);
        expect(opts).toEqual([...CASE_OPTIONS]);
      }
    }
  });
  it('the case list matches content/cases and content/episodes titles', () => {
    for (const opt of CASE_OPTIONS) {
      const [code, ...title] = opt.split(' ');
      const dir = code?.startsWith('D') ? resolve(root, 'content/episodes') : resolve(root, 'content/cases', code?.startsWith('J') ? 'junior' : 'teen');
      const file = readdirSync(dir).find((f) => f.startsWith(`${code?.toLowerCase()}-`));
      expect(file, opt).toBeDefined();
      const c = parse(readFileSync(resolve(dir, file ?? ''), 'utf8')) as { title: string };
      expect(c.title).toBe(title.join(' '));
    }
  });
  it('the case list covers every case and episode of every track', () => {
    const tracks = parse(readFileSync(resolve(root, 'content/tracks.yaml'), 'utf8')) as { tracks: { cases: string[] }[] };
    const codes = CASE_OPTIONS.map((o) => o.split(' ')[0]?.toLowerCase());
    const ids = tracks.tracks.flatMap((t) => t.cases);
    expect(codes).toEqual(expect.arrayContaining(ids.map((id) => id.split('-')[0])));
    expect(codes).toHaveLength(ids.length);
  });
});

describe('export', () => {
  it('parses an issue-form body, empty answers become ""', () => {
    expect(parseFormBody(body([[F.track, 'Ozvena (13–15 rokov)'], [F.fun, 'Áno, veľmi: 12\nTrochu: 8'], [F.stuck, '_No response_']]), orders.lekcia ?? [])).toEqual({
      [F.track]: 'Ozvena (13–15 rokov)',
      [F.fun]: 'Áno, veľmi: 12\nTrochu: 8',
      [F.stuck]: '',
    });
  });
  it('an issue filed with the old slip label still parses into the current field', () => {
    const f = parseFormBody(body([['Vstupný lístok (nepovinné)', 'Úloha 1: 3 / 5 / 12'], [F.again, 'Áno'], [F.privacy, '- [X] ok']]), orders.lekcia ?? []);
    expect(f[F.again]).toBe('Áno');
    expect(f[F.listok]).toBe('Úloha 1: 3 / 5 / 12');
  });
  it('reads the optional lesson-link question; an issue filed before it existed parses as before', () => {
    const lekcia = orders.lekcia ?? [];
    expect(lekcia).toContain(F.link);
    const form = forms.find((f) => f.labels.includes('lekcia'));
    expect(form?.body.find((i) => i.attributes.label === F.link)?.attributes.options).toEqual([...LINK_OPTIONS]);
    const now = parseFormBody(body([[F.minutes, '8'], [F.link, 'QR kód'], [F.fun, 'Áno, veľmi: 3']]), lekcia);
    expect(now[F.link]).toBe('QR kód');
    expect(now[F.fun]).toBe('Áno, veľmi: 3');
    const old = parseFormBody(body([[F.minutes, '8'], [F.fun, 'Áno, veľmi: 3'], [F.again, 'Áno']]), lekcia);
    expect(old[F.link]).toBeUndefined();
    expect(old[F.minutes]).toBe('8');
    expect(old[F.fun]).toBe('Áno, veľmi: 3');
    const rows = toRows([issue(11, [FEEDBACK_LABEL, 'lekcia'], body([[F.link, 'Odkaz']])), issue(12, [FEEDBACK_LABEL, 'lekcia'], body([[F.link, 'QR kód']])), issue(13, [FEEDBACK_LABEL, 'lekcia'], body([[F.minutes, '9']]))], orders);
    expect(toCsv(rows).split('\n')[0]).toContain(F.link);
    expect(toSummary(rows, '2026-12-19')).toContain('Otvorenie hodiny: Odkaz 1, QR kód 1, Na tabuli 0, Rovnaké zariadenie ako minule 0, Nepoužité 0 (z 2 hodín, ktoré to uviedli).');
  });
  it('keeps approved feedback issues, drops unapproved and hidden ones, pull requests and the privacy box', () => {
    const rows = toRows([
      issue(3, [FEEDBACK_LABEL, 'lekcia'], body([[F.cases, 'J1 Drak zadarmo, J2 Kód pre kamaráta'], [F.minutes, '8'], [F.privacy, '- [X] ok']])),
      issue(4, [FEEDBACK_LABEL, 'recenzia', HIDE_LABEL], body([[F.case, 'Celá hra']])),
      issue(5, ['bug'], ''),
      issue(7, [FEEDBACK_LABEL, 'lekcia', 'neschvalene'], body([[F.cases, 'J3 Zámok na účte']])),
      { ...issue(6, [FEEDBACK_LABEL], ''), pull_request: {} },
      issue(2, [FEEDBACK_LABEL, 'recenzia'], body([[F.case, 'Celá hra'], [F.severity, 'Dôležité']]), 'closed'),
    ], orders);
    expect(rows.map((r) => [r.number, r.kind, r.cases])).toEqual([[2, 'recenzia', [WHOLE_GAME]], [3, 'lekcia', ['J1', 'J2']]]);
    expect(rows[1]?.fields[F.privacy]).toBeUndefined();
  });
  it('an issue edited after approval is not exported until approved again', () => {
    const edited = { ...issue(8, [FEEDBACK_LABEL, 'lekcia'], body([[F.minutes, '8']])), last_edited_at: '2026-12-13T10:00:00Z' };
    const unknown = { ...issue(10, [FEEDBACK_LABEL, 'lekcia'], body([[F.minutes, '8']])), approved_at: null };
    const editedBefore = { ...issue(11, [FEEDBACK_LABEL, 'lekcia'], body([[F.minutes, '8']])), last_edited_at: '2026-12-11T10:00:00Z' };
    expect(toRows([edited, unknown, editedBefore], orders).map((r) => r.number)).toEqual([11]);
    expect(staleApprovals([edited, unknown, editedBefore])).toEqual([8, 10]);
  });
  it('a "### " line typed inside an answer cannot fake another field', () => {
    const fake = 'Citát:\n### Závažnosť\n\nBlokuje vydanie\n### Návrh zmeny\n\nfalošný';
    const f = parseFormBody(body([[F.role, 'Psychológia'], [F.severity, 'Drobnosť'], [F.comment, fake], [F.suggestion, 'skutočný']]), orders.recenzia ?? []);
    expect(f[F.severity]).toBe('Drobnosť');
    expect(f[F.suggestion]).toBe('skutočný');
    expect(f[F.comment]).toBe(fake);
  });
  it('the summary shows only dropdown options, never free text', () => {
    const rows = toRows([issue(9, [FEEDBACK_LABEL, 'recenzia'], body([[F.case, 'Celá hra'], [F.area, 'Fakty a zdroje, @someone [x](y) | z'], [F.severity, 'Dôležité']]))], orders);
    const md = toSummary(rows, '2026-12-20');
    expect(md).toContain('- #9 · Dôležité · Celá hra · Fakty a zdroje\n');
    expect(md).not.toContain('@someone');
  });
  it('writes CSV that a spreadsheet will not run as a formula', () => {
    const rows = toRows([issue(1, [FEEDBACK_LABEL, 'pripomienka'], body([[F.device, 'Android, Chrome'], [F.comment, '=HYPERLINK("x")']]))], orders);
    const csv = toCsv(rows);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"Android, Chrome"');
    expect(csv.split('\n')[0]).toMatch(/^issue,druh,stav,datum,pripady,/);
  });
  it('summarises counts, median case length and open expert items', () => {
    const rows = toRows([
      issue(1, [FEEDBACK_LABEL, 'lekcia'], body([[F.cases, 'J1 Drak zadarmo'], [F.minutes, '7']])),
      issue(2, [FEEDBACK_LABEL, 'lekcia'], body([[F.cases, 'J1 Drak zadarmo'], [F.minutes, '9,5']])),
      issue(3, [FEEDBACK_LABEL, 'recenzia'], body([[F.case, 'T3 Bez signálu'], [F.area, 'Fakty a zdroje'], [F.severity, 'Blokuje vydanie']])),
    ], orders);
    const md = toSummary(rows, '2026-12-20');
    expect(md).toContain('| J1 | 2 | 0 | 0 |');
    expect(md).toContain('medián 8.25 min z 2 hodín');
    expect(md).toContain('- #3 · Blokuje vydanie · T3 · Fakty a zdroje');
  });
  it('parses a comment from the game (kind hra) pasted into an issue', () => {
    const text = commentBody({ role: 'Zo školy', case: 'T3 Bez signálu', rating: 4, text: 'Deti to bavilo.\n### Prípad\n\nJ1 Drak zadarmo' });
    expect(orders.hra).toEqual([...HRA_ORDER]);
    const rows = toRows([issue(12, [FEEDBACK_LABEL, 'hra'], text), issue(13, [FEEDBACK_LABEL, 'hra'], commentBody({ role: 'Z rodiny', case: 'Celá hra', rating: null, text: 'Ok' }))], orders);
    expect(rows.map((r) => [r.number, r.kind, r.cases])).toEqual([[12, 'hra', ['T3']], [13, 'hra', [WHOLE_GAME]]]);
    expect(rows[0]?.fields).toEqual({ [F.who]: 'Zo školy', [F.case]: 'T3 Bez signálu', [F.rating]: '4', [F.comment]: 'Deti to bavilo.\n ### Prípad\n\nJ1 Drak zadarmo' });
    expect(rows[1]?.fields[F.rating]).toBe('');
    const md = toSummary(rows, '2026-12-20');
    expect(md).toContain('| Komentár z hry | 2 | 2 |');
    expect(md).toContain('| T3 | 0 | 0 | 0 | 1 |');
    expect(md).toContain('| Celá hra | 0 | 0 | 0 | 1 |');
    expect(md).toContain('Hodnotenie z hry: priemer 4 z 5, počet hodnotení 1.');
    expect(toCsv(rows).split('\n')[0]).toContain('Kto píše');
  });
});
