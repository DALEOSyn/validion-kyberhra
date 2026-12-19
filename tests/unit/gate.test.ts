import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GATE_TEXTS, gateAnswer, gateCorrect, gatePrompt, gateTask } from '../../src/engine/gate.ts';
import { buildEndpoint, storeBuild } from '../../src/config.ts';
import { BOARD_MARKERS, endpointHost, GATE_MARKER, helpHosts, storeProblems, TEACHER_MARKERS, urlHosts, type BuiltFile } from '../../scripts/lib/store-check.ts';

const root = resolve(import.meta.dirname, '../..');

describe('parental gate logic (src/engine/gate.ts)', () => {
  it('writes the task in Slovak words, 11–19 times 3–9', () => {
    expect(gateTask(0, 0)).toEqual({ a: 11, b: 3, words: 'jedenásť krát tri' });
    expect(gateTask(0.999, 0.999)).toEqual({ a: 19, b: 9, words: 'devätnásť krát deväť' });
    expect(gateTask(0.4, 0.6).words).toBe('štrnásť krát sedem');
    // out-of-range randoms are clamped, never undefined words
    expect(gateTask(1, -1)).toEqual({ a: 19, b: 3, words: 'devätnásť krát tri' });
    for (let i = 0; i < 200; i++) {
      const t = gateTask(Math.random(), Math.random());
      expect(t.a).toBeGreaterThanOrEqual(11);
      expect(t.a).toBeLessThanOrEqual(19);
      expect(t.b).toBeGreaterThanOrEqual(3);
      expect(t.b).toBeLessThanOrEqual(9);
      expect(t.words).not.toMatch(/\d|undefined/);
    }
  });
  it('accepts only the product written as digits', () => {
    const t = gateTask(0.4, 0.6); // 14 × 7
    expect(gateCorrect(t, '98')).toBe(true);
    expect(gateCorrect(t, ' 98 ')).toBe(true);
    expect(gateCorrect(t, '098')).toBe(true);
    for (const wrong of ['', ' ', '97', '99', '-98', '98.0', '9 8', 'deväťdesiatosem', '14*7', '1e2', '0x62', '９８']) expect(gateCorrect(t, wrong), wrong).toBe(false);
  });
  it('sorts answers: empty, not a number (asks for a number), wrong, right (QA N3)', () => {
    const t = gateTask(0.4, 0.6);
    expect(gateAnswer(t, '  ')).toBe('empty');
    for (const v of ['abc', '９８', '-98', '98.0', '9 8', '12345']) expect(gateAnswer(t, v), v).toBe('notNumber');
    expect(gateAnswer(t, '97')).toBe('wrong');
    expect(gateAnswer(t, '98')).toBe('right');
  });
  it('asks calmly: formal vy to the adult, ty only in the child note, no exclamation marks, no gendered forms (Red Lines 5 and 9)', () => {
    const texts = [gatePrompt(gateTask(0.4, 0.6)), ...Object.values(GATE_TEXTS)];
    expect(gatePrompt(gateTask(0.4, 0.6))).toBe('Napíšte číslom, koľko je štrnásť krát sedem.');
    for (const s of texts) {
      expect(s).not.toContain('!');
      expect(s).not.toMatch(/\(a\)|\b(hráč|hráčka)\b|l si\b|la si\b/);
      for (const sentence of s.split(/(?<=\.)\s+/)) expect(sentence.split(/\s+/).length, sentence).toBeLessThan(18);
    }
    // the adult's lines use vy
    expect(GATE_TEXTS.empty).toMatch(/^Napíšte /);
    expect(GATE_TEXTS.wrong).toContain('Skúste');
    expect(GATE_TEXTS.wrong).toContain('zvoľte');
    // the child note points to the help screen by its real title
    expect(GATE_TEXTS.childNote).toContain('„Kde nájsť pomoc“');
    expect(GATE_TEXTS.label).toBe(GATE_MARKER);
  });
});

describe('store flavour switches (src/config.ts)', () => {
  it('VITE_STORE is "1" or unset; anything else fails the build', () => {
    expect(storeBuild(undefined)).toBe(false);
    expect(storeBuild('')).toBe(false);
    expect(storeBuild('0')).toBe(false);
    expect(storeBuild(' 1 ')).toBe(true);
    for (const bad of ['true', 'yes', '2']) expect(() => storeBuild(bad)).toThrow();
  });
  it('a store build never has an endpoint, even when VITE_FEEDBACK_ENDPOINT is set', () => {
    const url = 'https://feedback.validion.example/api/feedback';
    expect(buildEndpoint(url, true)).toBeNull();
    expect(buildEndpoint(url, false)).toBe(url);
    expect(buildEndpoint(undefined, false)).toBeNull();
    // a store build does not even parse it, so a web-only typo cannot break it
    expect(buildEndpoint('not a url', true)).toBeNull();
  });
});

describe('store build check (scripts/lib/store-check.ts)', () => {
  const index = (connect: string): BuiltFile => ({ name: 'index.html', text: `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src ${connect}; manifest-src 'self'" />` });
  const js = (text: string): BuiltFile => ({ name: 'assets/index.js', text });
  it('passes a clean store build', () => {
    expect(storeProblems([index("'self'"), js(`x="${GATE_MARKER}"`)])).toEqual([]);
  });
  it('refuses the worker host, the send UI, an extra origin, or a missing gate', () => {
    expect(storeProblems([index("'self'"), js(`"https://kancelaria-stopa-feedback.validion-kyberhra.workers.dev" "${GATE_MARKER}"`)])).toHaveLength(3); // two markers and a host off the allow-list
    expect(storeProblems([index("'self'"), js(`name:"stopa_hp","${GATE_MARKER}"`)])[0]).toContain('stopa_hp');
    expect(storeProblems([index("'self' https://feedback.validion.example"), js(GATE_MARKER)], ['feedback.validion.example'])).toHaveLength(3); // the refused host, the host off the allow-list, connect-src
    expect(storeProblems([index("'self'"), js('no gate')])[0]).toContain('VITE_STORE=1');
    expect(storeProblems([js(GATE_MARKER)])).toEqual(['index.html: missing']);
    // „Pre učiteľov“ and its QR code are web-only (sceptic 2): neither text may reach the store build
    for (const m of TEACHER_MARKERS) expect(storeProblems([index("'self'"), js(`"${m}","${GATE_MARKER}"`)])[0], m).toContain('Pre učiteľov');
    const teacher = readFileSync(resolve(import.meta.dirname, '../../src/ui/TeacherScreen.tsx'), 'utf8');
    for (const m of TEACHER_MARKERS) expect(teacher, m).toContain(m);
    // projector mode („Spustiť na tabuli“) is web-only as well
    for (const m of BOARD_MARKERS) expect(storeProblems([index("'self'"), js(`"${m}","${GATE_MARKER}"`)])[0], m).toContain('projector mode');
    const board = readFileSync(resolve(import.meta.dirname, '../../src/ui/Board.tsx'), 'utf8');
    for (const m of BOARD_MARKERS) expect(board, m).toContain(m);
  });
  it('refuses network APIs and URL hosts outside the allow-list', () => {
    for (const api of ['navigator.sendBeacon(u)', 'new XMLHttpRequest', 'new WebSocket(u)', 'new EventSource(u)']) expect(storeProblems([index("'self'"), js(`${api};"${GATE_MARKER}"`)]), api).toHaveLength(1);
    const text = `"${GATE_MARKER}" "http://www.w3.org/2000/svg" "https://www.ldi.sk/"`;
    expect(storeProblems([index("'self'"), js(text)], [], ['www.ldi.sk'])).toEqual([]);
    expect(storeProblems([index("'self'"), js(text)])[0]).toContain('www.ldi.sk');
    expect(storeProblems([index("'self'"), js(`${text} "https://elsewhere.example/x"`)], [], ['www.ldi.sk'])[0]).toContain('elsewhere.example');
    expect(urlHosts('a https://A.example/b http://c.test')).toEqual(['a.example', 'c.test']);
    expect(helpHosts({ entries: [{ url: 'https://www.ldi.sk/' }, { phone: '112' }, { url: 7 }] })).toEqual(['www.ldi.sk']);
    expect(helpHosts(null)).toEqual([]);
  });
  it('takes the host of an endpoint URL', () => {
    expect(endpointHost('https://a.example/api')).toBe('a.example');
    expect(endpointHost('')).toBeNull();
    expect(endpointHost('nope')).toBeNull();
  });
});

describe('outside links in the game code', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const files = walk(resolve(root, 'src')).filter((f) => /\.tsx?$/.test(f));
  it('only the comment box has an href; in a store build it renders a button and navigates only after the gate', () => {
    const withHref = files.filter((f) => /\bhref=/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1).split('\\').join('/'));
    expect(withHref).toEqual(['src/ui/CommentBox.tsx']);
    const box = readFileSync(resolve(root, 'src/ui/CommentBox.tsx'), 'utf8');
    expect(box).toContain('const STORE = __STORE__;');
    // store: a <button> (no href to middle-click, long-press or drag past the gate); web: the <a href=mailtoUrl(...)>
    expect(box).toMatch(/\(STORE \? \(\s*<button type="button" ref=\{mailButton\}[^>]*onClick=\{onMailStore\}>/);
    expect(box).toMatch(/const onMailStore = \(\) => \{[\s\S]*?setGate\(true\);\s*\};/);
    // the one navigation sits in gatePass, after the right answer
    expect(box.match(/location\.assign\(/g)).toHaveLength(1);
    expect(box).toMatch(/const gatePass = \(\) => \{[\s\S]*?location\.assign\(mailtoUrl\(/);
    expect(box).toContain('{STORE && gate && <ParentalGate');
    for (const f of files.filter((x) => !x.endsWith('CommentBox.tsx'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/location\.(assign|replace)\(|window\.open\(/);
  });
  it('phone numbers are plain text, never tel: links, in every build', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/tel:/i);
  });
});
