import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { progressAt, progressSteps, stagesFor, type Stage } from '../../src/engine/flow.ts';

const content = loadContent(resolve(import.meta.dirname, '../../content')).content!;
const cases = Object.values(content.cases);

describe('case step bar', () => {
  it('runs from the intro to the debrief, one step per question, recall and arc scene left out', () => {
    for (const c of cases) {
      const want = 3 + (c.verify ? 1 : 0) + (c.trust_or_trap ? 1 : 0) + (c.lock_up ? 1 : 0) + 1;
      const steps = progressSteps(c);
      expect(steps.length, c.id).toBe(want);
      expect(steps[0], c.id).toBe('intro');
      expect(steps.at(-1), c.id).toBe('debrief');
      expect(steps, c.id).not.toContain('recall');
      expect(steps, c.id).not.toContain('arc-scene');
    }
  });

  it('lights the last segment on the debrief and never resets the count', () => {
    for (const c of cases) {
      const of = progressSteps(c).length;
      expect(progressAt(c, 'debrief'), c.id).toEqual({ at: of, of });
      let prev = 0;
      for (const s of stagesFor(c)) {
        const p = progressAt(c, s);
        if (s === 'recall' || s === 'arc-scene') {
          expect(p, `${c.id} ${s}`).toBeNull();
          continue;
        }
        expect(p?.of, `${c.id} ${s}`).toBe(of);
        expect(p!.at, `${c.id} ${s}`).toBeGreaterThanOrEqual(prev);
        prev = p!.at;
      }
    }
  });

  it('puts a result on its question step', () => {
    const c = cases.find((x) => x.verify)!;
    const at = (s: Stage) => progressAt(c, s)?.at;
    expect(at('decision-result')).toBe(at('decision'));
    expect(at('verify-result')).toBe(at('verify'));
    expect(at('intro')).toBe(1);
  });
});
