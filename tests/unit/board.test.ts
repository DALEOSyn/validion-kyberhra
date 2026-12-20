import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../scripts/lib/content.ts';
import { BOARD_TEXTS, inTextField, pagerKey, triedMark, votePrompt } from '../../src/ui/Board.tsx';
import { foundClueTexts } from '../../src/ui/CaseView.tsx';

const ROOT = resolve(import.meta.dirname, '../..');
const loaded = loadContent(resolve(ROOT, 'content'));
const content = loaded.content;
if (!content) throw new Error(loaded.errors.join('\n'));

const key = (k: string, mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>> = {}) => ({ key: k, target: null, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

describe('projector mode helpers (src/ui/Board.tsx)', () => {
  it('a presentation clicker turns evidence pages: PageDown and PageUp, ArrowRight and ArrowLeft', () => {
    expect(pagerKey(key('PageDown'))).toBe(1);
    expect(pagerKey(key('PageUp'))).toBe(-1);
    expect(pagerKey(key('ArrowRight'))).toBe(1);
    expect(pagerKey(key('ArrowLeft'))).toBe(-1);
    expect(pagerKey(key('Enter'))).toBe(0);
    expect(pagerKey(key('ArrowDown'))).toBe(0);
    expect(pagerKey(key('PageDown', { ctrlKey: true }))).toBe(0);
    expect(pagerKey(key('ArrowRight', { altKey: true }))).toBe(0);
  });

  it('the vote prompt names only the letters still open after a retry', () => {
    expect(votePrompt(4)).toBe('Hlasujte: A, B, C alebo D.');
    expect(votePrompt(3)).toBe('Hlasujte: A, B alebo C.');
    expect(votePrompt(4, [false, true, true, true])).toBe('Hlasujte: B, C alebo D.');
    expect(votePrompt(4, [true, false, true, false])).toBe('Hlasujte: A alebo C.');
    expect(votePrompt(4, [false, false, false, true])).toBe('Hlasujte: D.');
  });

  it('a tried `ok` option (often telling a trusted adult, Red Line 8) is marked neutrally; only `bad` gets ✗', () => {
    expect(triedMark('ok')).toEqual({ cls: 'tried', mark: 'Už vyskúšané' });
    expect(triedMark('best')).toEqual({ cls: 'tried', mark: 'Už vyskúšané' });
    expect(triedMark('bad')).toEqual({ cls: 'wrong', mark: '✗ Už vyskúšané' });
    expect(triedMark(undefined)).toEqual({ cls: 'wrong', mark: '✗ Už vyskúšané' });
    // every teen decision and verify option that tells an adult is never `bad`, so it is never marked with ✗ once tried
    for (const c of Object.values(content.cases)) {
      for (const o of [...c.decision.options, ...(c.verify?.options ?? [])]) {
        if (o.tells_adult) expect(triedMark(o.outcome).mark, `${c.id}/${o.id}`).not.toContain('✗');
      }
    }
  });

  it('a key event without a DOM target is not from a text field', () => {
    expect(inTextField(null)).toBe(false);
  });

  it('the teacher note before the reveal invites a pair talk and a re-vote (psych review 3)', () => {
    expect(BOARD_TEXTS.clueNote).toBe('Nechajte dvojice chvíľu hovoriť o stope. Ak chce trieda, zmeňte voľbu. Potom odhaľte odpoveď.');
    for (const t of Object.values(BOARD_TEXTS)) expect(t).not.toMatch(/!/);
  });

  it('the recap of found clues lists each found clue once, in evidence order, and nothing not found', () => {
    for (const c of Object.values(content.cases)) {
      const ids = [...new Set(c.evidence.flatMap((e) => e.lines.flatMap((l) => l.segments.flatMap((s) => (s.clue ? [s.clue.id] : [])))))];
      expect(foundClueTexts(c, []), c.id).toEqual([]);
      const all = foundClueTexts(c, ids);
      expect(all, c.id).toHaveLength(ids.length);
      for (const t of all) expect(t, c.id).toBe(t.trim());
      expect(foundClueTexts(c, ids.slice(0, 1)), c.id).toEqual(all.slice(0, 1));
    }
  });

  it('Escape on the board is ignored inside a text field (sceptic 3) and the board reloads stored progress on exit (sceptic 2)', () => {
    const app = readFileSync(resolve(ROOT, 'src/app.tsx'), 'utf8');
    expect(app).toMatch(/if \(boardRef\.current && !inTextField\(e\.target\)\)/);
    expect(app).toMatch(/const exitBoard = \(\) => \{[^}]*setProgress\(loadProgress\(\)\);/);
  });
});
