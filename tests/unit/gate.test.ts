import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GATE_TEXTS, gateCorrect, gatePrompt, gateTask } from '../../src/engine/gate.ts';
import { buildEndpoint, storeBuild } from '../../src/config.ts';
import { endpointHost, GATE_MARKER, storeProblems, type BuiltFile } from '../../scripts/lib/store-check.ts';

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
    for (const wrong of ['', ' ', '97', '99', '-98', '98.0', '9 8', 'deväťdesiatosem', '14*7', '1e2', '0x62']) expect(gateCorrect(t, wrong), wrong).toBe(false);
  });
  it('asks calmly: informal ty, no exclamation marks, no gendered forms (Red Lines 5 and 9)', () => {
    const texts = [gatePrompt(gateTask(0.4, 0.6)), ...Object.values(GATE_TEXTS)];
    expect(gatePrompt(gateTask(0.4, 0.6))).toBe('Napíš číslom, koľko je štrnásť krát sedem.');
    for (const s of texts) {
      expect(s).not.toContain('!');
      expect(s).not.toMatch(/\(a\)|\b(hráč|hráčka)\b|l si\b|la si\b/);
      expect(s.split(/\s+/).length).toBeLessThan(18);
    }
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
    expect(storeProblems([index("'self'"), js(`"https://kancelaria-stopa-feedback.validion-kyberhra.workers.dev" "${GATE_MARKER}"`)])).toHaveLength(2);
    expect(storeProblems([index("'self'"), js(`name:"stopa_hp","${GATE_MARKER}"`)])[0]).toContain('stopa_hp');
    expect(storeProblems([index("'self' https://feedback.validion.example"), js(GATE_MARKER)], ['feedback.validion.example'])).toHaveLength(2);
    expect(storeProblems([index("'self'"), js('no gate')])[0]).toContain('VITE_STORE=1');
    expect(storeProblems([js(GATE_MARKER)])).toEqual(['index.html: missing']);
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
  it('only the comment box has an href, and it goes through the gate in a store build', () => {
    const withHref = files.filter((f) => /\bhref=/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1).split('\\').join('/'));
    expect(withHref).toEqual(['src/ui/CommentBox.tsx']);
    const box = readFileSync(resolve(root, 'src/ui/CommentBox.tsx'), 'utf8');
    expect(box).toContain('const STORE = __STORE__;');
    expect(box).toMatch(/if \(STORE && !gatePassed\.current\) \{\s*e\.preventDefault\(\);\s*setGate\(true\);/);
    expect(box).toContain('{STORE && gate && <ParentalGate');
  });
  it('phone numbers are plain text, never tel: links, in every build', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/tel:/i);
  });
});
