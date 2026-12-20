import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadContent, recapIssues, recapLengthWarnings } from '../../scripts/lib/content.ts';
import { genderIssues } from '../../scripts/lib/redline.ts';
import { RecapQuestionSchema, RecapSchema, type Track } from '../../src/content/schema.ts';
import { recapOrder } from '../../src/engine/flow.ts';
import { itemRule } from '../../src/engine/progress.ts';

/** „Opakovanie“ (plan package 6, issue #16): content, validator rules, order and the printed sheet. */
const ROOT = resolve(import.meta.dirname, '../..');
const res = loadContent(resolve(ROOT, 'content'));
const tracks = res.content?.tracks ?? [];
const itemsOf = (t: Track) => (t.kind === 'episodes' ? (res.content?.episodes ?? {}) : (res.content?.cases ?? {}));
const LETTERS = ['A', 'B', 'C'];

/** A deep copy of a track whose recap the test may change. */
function withRecap(t: Track, change: (r: NonNullable<Track['recap']>) => void): Track {
  const copy = structuredClone(t);
  if (!copy.recap) throw new Error(`${t.id} has no recap`);
  change(copy.recap);
  return copy;
}

const q = (over: Record<string, unknown> = {}) => ({
  item: 'j1-drak-zadarmo',
  question: 'Čo urobíš?',
  options: [
    { id: 'a', text: 'Prvá', correct: true },
    { id: 'b', text: 'Druhá' },
    { id: 'c', text: 'Tretia' },
  ],
  feedback: 'Preto.',
  ...over,
});

describe('recap content', () => {
  it('every track has a recap of 4–5 questions, one about each of its cases or episodes, and validates clean', () => {
    expect(res.errors).toEqual([]);
    expect(tracks.map((t) => t.id)).toEqual(['telefon', 'junior', 'teen']);
    for (const t of tracks) {
      const r = t.recap;
      if (!r) throw new Error(`${t.id} has no recap`);
      expect(r.questions.length).toBeGreaterThanOrEqual(4);
      expect(r.questions.length).toBeLessThanOrEqual(5);
      expect(new Set(r.questions.map((x) => x.item))).toEqual(new Set(t.cases));
      expect(r.button).toBe('Opakovanie (2 minúty)');
      expect(recapIssues(t)).toEqual([]);
      expect(recapLengthWarnings(t)).toEqual([]);
    }
  });

  it('teaching text is calm and short: no exclamation marks, no gendered forms, sentences under 18 words', () => {
    for (const t of tracks) {
      const r = t.recap;
      if (!r) continue;
      const texts = [r.intro, r.done, ...r.questions.flatMap((x) => [x.question, x.feedback, ...x.options.map((o) => o.text)])];
      for (const s of texts) {
        expect(s, s).not.toContain('!');
        expect(genderIssues(s), s).toEqual([]);
        for (const sentence of s.split(/(?<=[.?…])\s+/u)) expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(18);
      }
    }
  });

  it('every option that tells a trusted adult is the right answer, and every question has exactly one right answer', () => {
    for (const t of tracks)
      for (const x of t.recap?.questions ?? []) {
        expect(x.options.filter((o) => o.correct)).toHaveLength(1);
        for (const o of x.options) if (o.tells_adult) expect(o.correct, `${t.id} ${o.id}`).toBe(true);
      }
  });
});

describe('recap schema', () => {
  it('takes exactly 3 options with exactly one right answer', () => {
    expect(RecapQuestionSchema.safeParse(q()).success).toBe(true);
    expect(RecapQuestionSchema.safeParse(q({ options: q().options.slice(0, 2) })).success).toBe(false);
    expect(RecapQuestionSchema.safeParse(q({ options: [...q().options, { id: 'd', text: 'Štvrtá' }] })).success).toBe(false);
    expect(RecapQuestionSchema.safeParse(q({ options: q().options.map((o) => ({ ...o, correct: true })) })).success).toBe(false);
    expect(RecapQuestionSchema.safeParse(q({ options: q().options.map((o) => ({ ...o, correct: false })) })).success).toBe(false);
    expect(RecapQuestionSchema.safeParse(q({ options: q().options.map((o) => ({ ...o, id: 'a' })) })).success).toBe(false);
  });

  it('takes 4 or 5 questions and fills in the button and title', () => {
    const base = { intro: 'Úvod.', done: 'Hotovo.' };
    expect(RecapSchema.safeParse({ ...base, questions: [q(), q(), q()] }).success).toBe(false);
    expect(RecapSchema.safeParse({ ...base, questions: [q(), q(), q(), q(), q(), q()] }).success).toBe(false);
    const ok = RecapSchema.parse({ ...base, questions: [q(), q(), q(), q()] });
    expect(ok.button).toBe('Opakovanie (2 minúty)');
    expect(ok.title).toBe('Opakovanie');
  });
});

describe('recapIssues', () => {
  const junior = tracks.find((t) => t.id === 'junior');
  if (!junior) throw new Error('no junior track');

  it('refuses a wrong answer that tells a trusted adult (Red Line 8)', () => {
    const t = withRecap(junior, (r) => {
      const wrong = r.questions[0]?.options.find((o) => !o.correct);
      if (wrong) wrong.tells_adult = true;
    });
    expect(recapIssues(t).join('\n')).toMatch(/tells_adult: true but is a wrong answer \(Red Line 8\)/);
  });

  it('refuses „all of the above“ style options', () => {
    for (const text of ['Všetky možnosti sú správne.', 'Žiadna z nich.', 'Obe možnosti.', 'Všetko vyššie.']) {
      const t = withRecap(junior, (r) => {
        const o = r.questions[1]?.options[0];
        if (o) o.text = text;
      });
      expect(recapIssues(t).join('\n'), text).toMatch(/all of the above/);
    }
  });

  it('refuses negated questions', () => {
    for (const question of ['Čo nie je správne?', 'Ktorá odpoveď je nesprávna?', 'Čo NIE je bezpečné?', 'Ktorá z nich nie je dobrá?']) {
      const t = withRecap(junior, (r) => {
        const x = r.questions[2];
        if (x) x.question = question;
      });
      expect(recapIssues(t).join('\n'), question).toMatch(/negated/);
    }
  });

  it('keeps ordinary negative words in a situation („ktorú nerobíš“)', () => {
    const t = withRecap(junior, (r) => {
      const x = r.questions[2];
      if (x) x.question = 'Príde obnova hesla, ktorú nerobíš. Čo urobíš?';
    });
    expect(recapIssues(t)).toEqual([]);
  });

  it('needs every case of the track and only cases of the track', () => {
    const missing = withRecap(junior, (r) => {
      const x = r.questions[3];
      if (x) x.item = 'j1-drak-zadarmo';
    });
    expect(recapIssues(missing).join('\n')).toMatch(/no question about j4-kriciaca-obrazovka/);
    const foreign = withRecap(junior, (r) => {
      const x = r.questions[0];
      if (x) x.item = 't1-lahka-brigada';
    });
    expect(recapIssues(foreign).join('\n')).toMatch(/item "t1-lahka-brigada" is not a case or episode of this track/);
  });

  it('refuses exclamation marks', () => {
    const t = withRecap(junior, (r) => {
      r.done = 'Hotovo!';
    });
    expect(recapIssues(t).join('\n')).toMatch(/no exclamation marks/);
  });

  it('warns when the right option is much longer than the others', () => {
    const t = withRecap(junior, (r) => {
      const o = r.questions[0]?.options.find((x) => x.correct);
      if (o) o.text = 'Hru otvorím cez jej vlastnú ikonu, pozriem sa do správ a potom sa ešte poradím doma.';
    });
    expect(recapLengthWarnings(t)).toHaveLength(1);
  });
});

describe('recapOrder', () => {
  it('is the shared seeded order: stable, keeps every option, never the YAML order, and moves the key on a second open', () => {
    for (const t of tracks)
      t.recap?.questions.forEach((x, k) => {
        const first = recapOrder(t.id, x.options, k, 0);
        expect(recapOrder(t.id, x.options, k, 0)).toEqual(first);
        expect([...first].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...x.options].sort((a, b) => a.id.localeCompare(b.id)));
        expect(first.map((o) => o.id)).not.toEqual(x.options.map((o) => o.id));
        const second = recapOrder(t.id, x.options, k, 1);
        expect(second.findIndex((o) => o.correct)).not.toBe(first.findIndex((o) => o.correct));
      });
  });

  it('does not put every right answer of a track in the same place', () => {
    for (const t of tracks) {
      const slots = (t.recap?.questions ?? []).map((x, k) => recapOrder(t.id, x.options, k, 0).findIndex((o) => o.correct));
      expect(new Set(slots).size, t.id).toBeGreaterThan(1);
    }
  });
});

describe('docs/ucitel/OPAKOVANIE.md', () => {
  const md = readFileSync(resolve(ROOT, 'docs/ucitel/OPAKOVANIE.md'), 'utf8');

  it('lists every question with its options in the first-open order, and the key matches the game', () => {
    for (const t of tracks) {
      const r = t.recap;
      if (!r) continue;
      const sheet = md.split(`## ${t.title}\n`)[1]?.split('\n## ')[0] ?? '';
      const key: string[] = [];
      r.questions.forEach((x, k) => {
        const order = recapOrder(t.id, x.options, k, 0);
        const block = [`${k + 1}. ${x.question}`, ...order.map((o, j) => `   - ${LETTERS[j]}) ${o.text}`)].join('\n');
        expect(sheet, `${t.id} question ${k + 1}`).toContain(block);
        key.push(`${k + 1} ${LETTERS[order.findIndex((o) => o.correct)]}`);
      });
      const keyPart = md.split(`### ${t.title}\n`)[1] ?? '';
      expect(keyPart).toContain(`**Kľúč:** ${key.join(' · ')}`);
      const items = itemsOf(t);
      for (const x of r.questions) {
        const item = items[x.item];
        if (!item) throw new Error(`no item ${x.item}`);
        expect(keyPart).toContain(`${x.feedback} Pravidlo: *${itemRule(item)}*`);
      }
    }
  });

  it('is linked from the three lesson plans and the pilot guide', () => {
    for (const f of ['PLAN-TELEFON.md', 'PLAN-STOPA.md', 'PLAN-OZVENA.md']) expect(readFileSync(resolve(ROOT, 'docs/ucitel', f), 'utf8'), f).toContain('`OPAKOVANIE.md`');
    expect(readFileSync(resolve(ROOT, 'docs/pilot/UCITEL.md'), 'utf8')).toContain('`../ucitel/OPAKOVANIE.md`');
  });
});
