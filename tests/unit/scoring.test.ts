import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { loadContent } from '../../scripts/lib/content.ts';
import { beatMaxDecoys, beatStarHint, cluesPhrase, cluesWaiting, computeStars, decoyCount, decoyNote, decoyPhrase, defaultMaxDecoys, emptyRun, episodeStars, maxStars, rankFor, ruleLabel, scanStarHint, scoredBeats, skPlural } from '../../src/engine/scoring.ts';
import { answerSteps, checkPassword, clueIds, emptyLockUp, noPicks, offersDecisionRetry, recordPick, firstStage, inProgress, nextAllowed, nextEpisodeStage, nextStage, displayOrder, firstPlaySlots, optionSeed, passwordLevel, pinAttempt, replaySlot, seededShuffle, slotKey, shuffledOrder, stagesFor, tapLockUp, type EpisodeStage } from '../../src/engine/flow.ts';

const content = loadContent(resolve(import.meta.dirname, '../../content')).content;
const j1 = content?.cases['j1-drak-zadarmo'];
const t1 = content?.cases['t1-lahka-brigada'];
const t4 = content?.cases['t4-nove-cislo'];
if (!j1 || !t1 || !t4) throw new Error('content missing');

describe('stars', () => {
  it('gives 0 for an empty run and 3 for a perfect J1 run', () => {
    expect(computeStars(j1, emptyRun())).toBe(0);
    const run = { ...emptyRun(), found: clueIds(j1), decision: 'verify', trustTrap: [true, true, true, true, true] };
    expect(computeStars(j1, run)).toBe(3);
  });

  it('applies each J1 rule on its own (clues >= 4, best decision, trust-or-trap >= 4)', () => {
    expect(computeStars(j1, { ...emptyRun(), found: ['sender', 'prize', 'hurry'] })).toBe(0);
    expect(computeStars(j1, { ...emptyRun(), found: ['sender', 'prize', 'hurry', 'link'] })).toBe(1);
    expect(computeStars(j1, { ...emptyRun(), decision: 'ask' })).toBe(0);
    expect(computeStars(j1, { ...emptyRun(), decision: 'verify' })).toBe(1);
    expect(computeStars(j1, { ...emptyRun(), trustTrap: [true, true, true, false, true] })).toBe(1);
    expect(computeStars(j1, { ...emptyRun(), trustTrap: [true, true, true, false, false] })).toBe(0);
  });

  it('counts a clue found twice once', () => {
    expect(computeStars(j1, { ...emptyRun(), found: ['sender', 'sender', 'sender', 'sender'] })).toBe(0);
  });

  it('scores decoys, decision + first verify pick, and lock-up errors (teen T1)', () => {
    const base = { ...emptyRun(), found: clueIds(t1), decision: 'refuse', verify: 'ask-in-person', lockUpErrors: 1 };
    expect(computeStars(t1, base)).toBe(3);
    expect(computeStars(t1, { ...base, decoys: ['a', 'b', 'c'] })).toBe(2);
    expect(computeStars(t1, { ...base, decoys: ['a', 'a', 'b'] })).toBe(3);
    expect(computeStars(t1, { ...base, verify: 'followers' })).toBe(2);
    expect(computeStars(t1, { ...base, decision: 'contract' })).toBe(2);
    expect(computeStars(t1, { ...base, lockUpErrors: 2 })).toBe(2);
    expect(computeStars(t1, { ...base, lockUpErrors: null })).toBe(2);
  });

  it('junior: tapping every decoy costs the clue star (QA L1, default limit half the decoys, at least 1)', () => {
    const decoys = decoyCount(j1);
    expect(decoys).toBeGreaterThanOrEqual(2);
    expect(defaultMaxDecoys(j1)).toBe(Math.max(1, Math.floor(decoys / 2)));
    const all = Array.from({ length: decoys }, (_, i) => `d${i}`);
    const base = { ...emptyRun(), found: clueIds(j1) };
    expect(computeStars(j1, { ...base, decoys: all.slice(0, defaultMaxDecoys(j1)) })).toBe(1);
    expect(computeStars(j1, { ...base, decoys: all })).toBe(0);
    // an explicit max_decoys wins over the default
    const relaxed = { ...j1, stars: [{ type: 'clues' as const, min: 4, max_decoys: 9 }] };
    expect(computeStars(relaxed, { ...base, decoys: all })).toBe(1);
  });

  it('has a readable default label for every rule', () => {
    expect(ruleLabel({ type: 'clues', min: 3 }, j1)).toBe('Nájsť aspoň 3 stopy a najviac 1 ťuknutie vedľa');
    expect(ruleLabel({ type: 'clues', min: 3 }, t4)).toBe(`Nájsť aspoň 3 stopy a označiť najviac ${defaultMaxDecoys(t4)} ${defaultMaxDecoys(t4) === 1 ? 'neutrálny detail' : 'neutrálne detaily'}`);
    expect(ruleLabel({ type: 'clues', min: 3 })).toMatch(/3/);
    expect(ruleLabel({ type: 'lock_up', max_errors: 1, label: 'X' })).toBe('X');
    // QA L4: an authored clues label that does not name the decoy limit gets it appended
    expect(ruleLabel({ type: 'clues', min: 4, label: 'Nájsť aspoň 4 stopy, neťukať na všetko' }, j1)).toBe('Nájsť aspoň 4 stopy, neťukať na všetko (najviac 1 ťuknutie vedľa)');
    expect(ruleLabel({ type: 'clues', min: 4, max_decoys: 2, label: 'Nájsť aspoň 4 stopy' }, t4)).toBe('Nájsť aspoň 4 stopy (najviac 2 neutrálne detaily)');
    expect(ruleLabel({ type: 'clues', min: 4, max_decoys: 2, label: 'Aspoň 4 stopy a najviac 2 neutrálne detaily' }, j1)).toBe('Aspoň 4 stopy a najviac 2 neutrálne detaily');
    expect(ruleLabel({ type: 'lock_up', max_errors: 2 })).toMatch(/2 chyby/);
  });
});

describe('star rule at the scan counter (Roman, 2026-12-18; QA2 item 2)', () => {
  it('Slovak count forms: 1 stopa, 2–4 stopy, 0 and 5+ stôp', () => {
    expect([0, 1, 2, 4, 5, 11].map((n) => cluesPhrase(n))).toEqual(['0 stôp', '1 stopa', '2 stopy', '4 stopy', '5 stôp', '11 stôp']);
    expect(cluesPhrase(1, true)).toBe('1 stopu');
  });

  it('says how many clues still wait, with the Slovak count and verb, and where (one message, one artefact, several)', () => {
    expect(cluesWaiting(1, ['chat'])).toBe('Ešte 1 stopa čaká v správe.');
    expect(cluesWaiting(2, ['sms'])).toBe('Ešte 2 stopy čakajú v správe.');
    expect(cluesWaiting(4, ['email'])).toBe('Ešte 4 stopy čakajú v správe.');
    expect(cluesWaiting(5, ['chat'])).toBe('Ešte 5 stôp čaká v správe.');
    expect(cluesWaiting(3, ['webpage'])).toBe('Ešte 3 stopy čakajú v dôkaze.');
    expect(cluesWaiting(3, ['chat', 'profile'])).toBe('Ešte 3 stopy čakajú v dôkazoch.');
    expect(cluesWaiting(0, ['chat'])).toBeNull();
    expect(skPlural(3, 'a', 'b', 'c')).toBe('b');
  });

  it('decoy limit: plain words (junior, family) with Slovak count forms; teen keeps „neutrálny detail“', () => {
    expect([0, 1, 2, 4, 5].map((n) => decoyPhrase(n, true))).toEqual(['ani jedno ťuknutie vedľa', 'najviac 1 ťuknutie vedľa', 'najviac 2 ťuknutia vedľa', 'najviac 4 ťuknutia vedľa', 'najviac 5 ťuknutí vedľa']);
    expect([0, 1, 2, 5].map((n) => decoyPhrase(n))).toEqual(['žiadny neutrálny detail', 'najviac 1 neutrálny detail', 'najviac 2 neutrálne detaily', 'najviac 5 neutrálnych detailov']);
    expect(decoyNote(j1, 3, 1)).toBe('Ťuknutia vedľa: 3, najviac 1.');
    expect(decoyNote(t4, 3, 2)).toBe('Označené neutrálne detaily: 3, najviac 2.');
  });

  it('J1: only the star clause, in plain words; the pre-found clue counts („spolu“)', () => {
    expect(scanStarHint(j1)).toBe('Na hviezdu: spolu 4 stopy a najviac 1 ťuknutie vedľa.');
  });

  it('follows each case rule: max_decoys, default limit, no pre-found clue, 5+ forms, no clues star', () => {
    expect(scanStarHint(t4)).toBe('Na hviezdu: 3 stopy a najviac 2 neutrálne detaily.');
    const custom = { ...t4, scan: { ...t4.scan, min_clues: 5, pre_found: [] }, stars: [{ type: 'clues' as const, min: 6, max_decoys: 5 }] };
    expect(scanStarHint(custom)).toBe('Na hviezdu: 6 stôp a najviac 5 neutrálnych detailov.');
    expect(scanStarHint({ ...custom, stars: [{ type: 'clues' as const, min: 1, max_decoys: 0 }] })).toBe('Na hviezdu: 1 stopa a žiadny neutrálny detail.');
    expect(scanStarHint({ ...custom, track: 'junior' as const, stars: [{ type: 'clues' as const, min: 1, max_decoys: 0 }] })).toBe('Na hviezdu: 1 stopa a ani jedno ťuknutie vedľa.');
    expect(scanStarHint({ ...custom, stars: [{ type: 'decision_best' as const }] })).toBeNull();
  });

  it('every case with a clues star gets a line that matches its scoring, with no exclamation mark', () => {
    for (const c of Object.values(content?.cases ?? {})) {
      const line = scanStarHint(c);
      const rule = c.stars.find((r) => r.type === 'clues');
      if (!rule || rule.type !== 'clues') continue;
      const max = rule.max_decoys ?? defaultMaxDecoys(c);
      const limit = c.track === 'junior' ? (max === 0 ? 'ani jedno ťuknutie vedľa' : `najviac ${max} ${max === 1 ? 'ťuknutie' : max < 5 ? 'ťuknutia' : 'ťuknutí'} vedľa`) : decoyPhrase(max);
      expect(line, c.id).toBe(`Na hviezdu: ${c.scan.pre_found.length > 0 ? 'spolu ' : ''}${cluesPhrase(rule.min)} a ${limit}.`);
      if (c.track === 'junior') expect(line, c.id).not.toMatch(/neutráln/);
      expect(line).not.toContain('!');
    }
  });

  it('episode clues beats: one line from min_clues and the beat decoy limit', () => {
    const seg = (decoy?: string) => ({ text: 'x', ...(decoy ? { decoy } : {}) });
    const b = { min_clues: 3, evidence: { lines: [{ segments: [seg('a'), seg('b'), seg('c'), seg('d'), seg()] }] } };
    expect(beatStarHint(b)).toBe('Na hviezdu: 3 stopy a najviac 2 ťuknutia vedľa.');
    expect(beatStarHint({ ...b, min_clues: 1, max_decoys: 1 })).toBe('Na hviezdu: 1 stopa a najviac 1 ťuknutie vedľa.');
    expect(beatStarHint({ ...b, min_clues: 5, max_decoys: 0 })).toBe('Na hviezdu: 5 stôp a ani jedno ťuknutie vedľa.');
  });
});

describe('ranks', () => {
  const ranks = [
    { min_stars: 0, name: 'nováčik' },
    { min_stars: 2, name: 'detektív' },
    { min_stars: 6, name: 'hlavný detektív' },
  ];
  it('picks the highest rank reached', () => {
    expect(rankFor(ranks, 0).name).toBe('nováčik');
    expect(rankFor(ranks, 1).name).toBe('nováčik');
    expect(rankFor(ranks, 2).name).toBe('detektív');
    expect(rankFor(ranks, 99).name).toBe('hlavný detektív');
  });
});

describe('flow', () => {
  it('skips optional stages', () => {
    expect(stagesFor(j1)).toEqual(['intro', 'scan', 'decision', 'decision-result', 'trust-or-trap', 'debrief']);
    expect(stagesFor(t1)).not.toContain('trust-or-trap');
    expect(stagesFor(t1).at(-1)).toBe('debrief');
    expect(stagesFor(t4).at(-1)).toBe('arc-scene');
    expect(stagesFor(t4)).toContain('trust-or-trap');
    expect(stagesFor(t1)).toContain('verify');
    expect(stagesFor(t1)).toContain('lock-up');
    expect(nextStage(j1, 'decision-result')).toBe('trust-or-trap');
    expect(nextStage(j1, 'debrief')).toBe('debrief');
  });

  it('shuffles deterministically and never into the solved order', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const s = shuffledOrder(ids, 't1-lahka-brigada');
    expect(s).toEqual(shuffledOrder(ids, 't1-lahka-brigada'));
    expect(s).not.toEqual(ids);
    expect([...s].sort()).toEqual(ids);
    for (const seed of ['a', 'b', 'c', 'x', 'yy', 'zzz']) expect(shuffledOrder(['p', 'q', 'r'], seed)).not.toEqual(['p', 'q', 'r']);
  });

  it('seeded shuffle: deterministic per seed, keeps every item, and different seeds give different orders', () => {
    const items = ['a', 'b', 'c', 'd'];
    const s = seededShuffle(items, 'x|decision|0');
    expect(s).toEqual(seededShuffle(items, 'x|decision|0'));
    expect([...s].sort()).toEqual(items);
    expect(items).toEqual(['a', 'b', 'c', 'd']);
    const orders = new Set(Array.from({ length: 20 }, (_, k) => seededShuffle(items, `x|decision|${k}`).join('')));
    expect(orders.size).toBeGreaterThan(5);
    expect(seededShuffle([], 's')).toEqual([]);
    expect(seededShuffle(['only'], 's')).toEqual(['only']);
  });

  it('answer order: same on the first play for everyone, new on every replay, the best option moves each time', () => {
    const opts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'best' }];
    const isKey = (o: { id: string }) => o.id === 'best';
    expect(optionSeed('t1', 'decision', 0)).toBe('t1|decision|0');
    const first = displayOrder(opts, 't1', 'decision', 0, isKey);
    expect(first).toEqual(displayOrder(opts, 't1', 'decision', 0, isKey));
    const slots: number[] = [];
    for (let plays = 0; plays < 9; plays++) {
      const o = displayOrder(opts, 't1', 'decision', plays, isKey);
      expect(o.map((x) => x.id).sort()).toEqual(['a', 'b', 'best', 'c']);
      slots.push(o.findIndex(isKey));
    }
    // consecutive plays never show the best option in the same slot, and every 4 replays visit all 4 slots
    for (let k = 1; k < slots.length; k++) expect(slots[k]).not.toBe(slots[k - 1]);
    expect(new Set(slots.slice(1, 5)).size).toBe(4);
    expect(new Set(slots.slice(5, 9)).size).toBe(4);
    expect(displayOrder(opts, 't1', 'decision', 1, isKey)).not.toEqual(first);
    // the step is part of the seed; without a key it is a seeded shuffle
    const plain = seededShuffle(opts, 't1|verify|0');
    expect(displayOrder(opts, 't1', 'verify', 0)).toEqual(plain.every((x, i) => x === opts[i]) ? [...plain.slice(1), plain[0]] : plain);
  });

  it('answer order on replays: the key never stays put and does not just step one slot on', () => {
    for (const n of [3, 4]) {
      const steps = new Set<number>();
      for (const item of ['a1', 'b2', 'c3', 'd4']) {
        for (let first = 0; first < n; first++) {
          let prev = first;
          for (let plays = 1; plays <= 4 * n + 1; plays++) {
            const s = replaySlot(n, first, item, 'decision', plays);
            expect(s).toBeGreaterThanOrEqual(0);
            expect(s).toBeLessThan(n);
            expect(s, `${item} n=${n} first=${first} plays=${plays}`).not.toBe(prev);
            steps.add((s - prev + n) % n);
            prev = s;
          }
        }
      }
      // the move from one play to the next is not a fixed +1
      expect(steps.size).toBeGreaterThan(1);
    }
    expect(replaySlot(2, 1, 'x', 'decision', 3)).toBe(0);
    expect(replaySlot(4, 2, 'x', 'decision', 0)).toBe(2);
    expect(replaySlot(4, 2, 'x', 'decision', 1_000_000)).toBeLessThan(4);
  });

  it('answer order: with 3+ options the display order is never the YAML order', () => {
    const opts = ['a', 'b', 'c', 'd'];
    for (let k = 0; k < 200; k++) {
      for (const n of [3, 4]) {
        const o = opts.slice(0, n);
        for (let slot = 0; slot < n; slot++) {
          expect(displayOrder(o, `x${k}`, 'decision', k % 5, (x) => x === o[slot], slot)).not.toEqual(o);
        }
        expect(displayOrder(o, `x${k}`, 'verify', k % 5)).not.toEqual(o);
      }
    }
  });

  // First-play key slots of every track, as the app computes them (`FIRST_SLOTS` in src/app.tsx).
  const firstSlot = (itemId: string, step: string): number | undefined => {
    if (!content) throw new Error('content missing');
    for (const t of content.tracks) {
      const s = firstPlaySlots(t, content.cases, content.episodes).get(slotKey(itemId, step));
      if (s !== undefined) return s;
    }
    return undefined;
  };
  const first = <T,>(options: readonly T[], itemId: string, step: string, isKey: (x: T) => boolean) => displayOrder(options, itemId, step, 0, isKey, firstSlot(itemId, step));

  it('answer order on the first play: the best option is no longer always last across the game', () => {
    if (!content) throw new Error('content missing');
    const main: { id: string; last: boolean; slot: number }[] = [];
    for (const c of Object.values(content.cases)) {
      const o = first(c.decision.options, c.id, 'decision', (x) => x.outcome === 'best');
      main.push({ id: c.id, slot: o.findIndex((x) => x.outcome === 'best'), last: o.at(-1)?.outcome === 'best' });
    }
    for (const e of Object.values(content.episodes)) {
      e.beats.forEach((b, i) => {
        if (b.type !== 'choice') return;
        const o = first(b.options, e.id, `b${i}`, (x) => x.outcome === 'best');
        main.push({ id: `${e.id}:b${i}`, slot: o.findIndex((x) => x.outcome === 'best'), last: o.at(-1)?.outcome === 'best' });
      });
    }
    expect(main.length).toBe(13);
    // Writers tend to list the best option last in the YAML (not checked here, the content may change), so the
    // screen must not keep that pattern: whatever the YAML order, at most a third of the main decisions show it last.
    expect(main.filter((m) => m.last).length).toBeLessThanOrEqual(Math.floor(main.length / 3));
    expect(new Set(main.map((m) => m.slot)).size).toBeGreaterThanOrEqual(3);
  });

  it('answer order on the first play: within each track the key option never sits in one slot 3 times in a row, nor last in over half the steps', () => {
    if (!content) throw new Error('content missing');
    // Every answered step in play order: recall, decision, verify per case; choice, PIN and teach questions per episode.
    const report: string[] = [];
    for (const t of content.tracks) {
      const steps: { id: string; slot: number; last: boolean; yaml: boolean }[] = [];
      const push = <T,>(itemId: string, step: string, options: readonly T[], isKey: (x: T) => boolean) => {
        const o = first(options, itemId, step, isKey);
        steps.push({ id: `${itemId}:${step}`, slot: o.findIndex(isKey), last: isKey(o.at(-1) as T), yaml: options.length >= 3 && o.every((x, i) => x === options[i]) });
      };
      for (const itemId of t.cases) {
        const c = content.cases[itemId];
        if (c) {
          if (c.recall) push(c.id, 'recall', c.recall.options, (x) => x.correct);
          push(c.id, 'decision', c.decision.options, (x) => x.outcome === 'best');
          if (c.verify) push(c.id, 'verify', c.verify.options, (x) => x.outcome === 'best');
          continue;
        }
        const e = content.episodes[itemId];
        if (!e) throw new Error(`${t.id}: ${itemId} missing`);
        e.beats.forEach((b, i) => {
          if (b.type === 'choice') push(e.id, `b${i}`, b.options, (x) => x.outcome === 'best');
          if (b.type === 'pin') push(e.id, `b${i}`, b.options, (x) => !b.guesses.includes(x.code));
          if (b.type === 'teach') b.questions.forEach((q, k) => push(e.id, `b${i}-q${k}`, q.options, (x) => x.correct));
        });
      }
      expect(steps.length, t.id).toBeGreaterThan(3);
      // every step got a balanced first-play slot from content (none falls back to the hash)
      for (const s of steps) expect(firstSlot(...(s.id.split(':') as [string, string])), s.id).not.toBeUndefined();
      for (let k = 2; k < steps.length; k++) {
        const [a, b, c] = [steps[k - 2], steps[k - 1], steps[k]];
        if (a && b && c && a.slot === b.slot && b.slot === c.slot) report.push(`${t.id}: slot ${c.slot + 1} three times in a row (${a.id}, ${b.id}, ${c.id})`);
      }
      const last = steps.filter((s) => s.last).length;
      if (last > steps.length / 2) report.push(`${t.id}: key option last in ${last} of ${steps.length} steps`);
      // no visible cycle: the slots are not (k + c) mod n for every step k, for any start c
      for (let c = 0; c < 4; c++) {
        const counts = answerSteps(t, content.cases, content.episodes).map((s) => s.count);
        if (steps.every((s, k) => s.slot === (k + c) % (counts[k] ?? 1))) report.push(`${t.id}: slots cycle (k + ${c}) mod n`);
      }
      // the YAML order is never the display order on the first play (steps with 3+ options)
      for (const s of steps) if (s.yaml) report.push(`${t.id}: ${s.id} shows the YAML order`);
    }
    expect(report).toEqual([]);
  });

  it('lock-up: places by rank, treats equal ranks as interchangeable, counts errors and distractors', () => {
    const l = {
      steps: [
        { id: 'a', rank: 1 },
        { id: 'b', rank: 2, hint: 'b later' },
        { id: 'c', rank: 2 },
      ],
      distractors: [{ id: 'x', hint: 'not this' }],
      wrong_order_hint: 'later',
    };
    let st = emptyLockUp();
    let r;
    [st, r] = tapLockUp(l, st, 'b');
    expect(r).toEqual({ kind: 'early', hint: 'b later' });
    [st, r] = tapLockUp(l, st, 'x');
    expect(r).toEqual({ kind: 'distractor', hint: 'not this' });
    [st, r] = tapLockUp(l, st, 'x');
    expect(r.kind).toBe('ignored');
    expect(st.errors).toBe(2);
    [st, r] = tapLockUp(l, st, 'a');
    expect(r).toEqual({ kind: 'placed', done: false });
    expect(st.slotErrors).toBe(0);
    expect(nextAllowed(l, st).sort()).toEqual(['b', 'c']);
    [st] = tapLockUp(l, st, 'c');
    [st, r] = tapLockUp(l, st, 'b');
    expect(r).toEqual({ kind: 'placed', done: true });
    expect(st.placed).toEqual(['a', 'c', 'b']);
    expect(st.errors).toBe(2);
  });
});

describe('recall stage', () => {
  it('comes first only when a case has a recall question, and is not "in progress"', () => {
    expect(firstStage(j1)).toBe(j1.recall ? 'recall' : 'intro');
    const withRecall = { ...j1, recall: { title: 'Pamätáš si?', question: 'Q', options: [{ id: 'a', text: 'A', correct: true }, { id: 'b', text: 'B', correct: false }], feedback: 'F', button: 'Ďalej' } };
    expect(stagesFor(withRecall).slice(0, 2)).toEqual(['recall', 'intro']);
    expect(nextStage(withRecall, 'recall')).toBe('intro');
    expect(inProgress('recall')).toBe(false);
    expect(inProgress('scan')).toBe(true);
    expect(inProgress('debrief')).toBe(false);
  });
});

describe('episodes („Môj prvý telefón“)', () => {
  const e = loadContent(resolve(import.meta.dirname, '../../content')).content?.episodes['d1-zamok'];
  if (!e) throw new Error('fixture missing');

  it('one star per scored beat done well at the first try; scenes never score', () => {
    const scored = scoredBeats(e);
    expect(scored.length).toBe(e.beats.filter((b) => b.type !== 'scene').length);
    const all = e.beats.map(() => true);
    expect(episodeStars(e, all)).toBe(scored.length);
    expect(episodeStars(e, e.beats.map(() => undefined))).toBe(0);
    const one = e.beats.map((_, i) => (i === scored[0] ? true : i === scored[1] ? false : undefined));
    expect(episodeStars(e, one)).toBe(1);
    expect(maxStars(e)).toBe(scored.length);
  });

  it('stages go through every beat, then the end', () => {
    let st: EpisodeStage = { kind: 'beat', i: 0 };
    const seen: number[] = [];
    for (let n = 0; n < 30 && st.kind !== 'end'; n++) {
      seen.push(st.i);
      st = nextEpisodeStage(e, st);
    }
    expect(seen).toEqual(e.beats.map((_, i) => i));
    expect(nextEpisodeStage(e, { kind: 'end' })).toEqual({ kind: 'end' });
  });

  it('PIN game: a guessed PIN opens at its guess; a strong one holds after every guess', () => {
    expect(pinAttempt(['1234', '0000', '1205'], '0000')).toEqual({ tries: ['1234', '0000'], opened: true });
    expect(pinAttempt(['1234', '0000', '1205'], '385172')).toEqual({ tries: ['1234', '0000', '1205'], opened: false });
  });

  it('password builder: a personal word first, then length, else strong; the meter follows', () => {
    const tiles = [{ id: 'kubo', personal: 'meno' }, { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    expect(checkPassword(tiles, ['a', 'kubo', 'b', 'c'], 4)).toEqual({ kind: 'personal', hint: 'meno' });
    expect(checkPassword(tiles, ['a', 'b'], 4)).toEqual({ kind: 'short' });
    expect(checkPassword(tiles, ['a', 'b', 'c', 'd'], 4)).toEqual({ kind: 'strong' });
    expect(passwordLevel(tiles, [], 4)).toBe(0);
    expect(passwordLevel(tiles, ['a'], 4)).toBe(1);
    expect(passwordLevel(tiles, ['a', 'kubo', 'b', 'c'], 4)).toBe(1);
    expect(passwordLevel(tiles, ['a', 'b', 'c'], 4)).toBe(2);
    expect(passwordLevel(tiles, ['a', 'b', 'c', 'd'], 4)).toBe(3);
  });

  it('clues beat decoy limit: half the decoys, at least 1, unless max_decoys is set', () => {
    const ev = (n: number) => ({ evidence: { lines: [{ segments: Array.from({ length: n }, () => ({ decoy: 'x' })) }] } });
    expect(beatMaxDecoys(ev(1))).toBe(1);
    expect(beatMaxDecoys(ev(4))).toBe(2);
    expect(beatMaxDecoys({ ...ev(4), max_decoys: 0 })).toBe(0);
  });
});

describe('teen decision retry („Skúsiť inú radu“, school pilot review 2026-12-17)', () => {
  const picks = (...ids: string[]) => ids.reduce(recordPick, noPicks());

  it('keeps the first pick as the scored one; later picks only change what is shown and what is tried', () => {
    const st = picks('pay-now', 'quiz', 'wait-old');
    expect(st).toEqual({ first: 'pay-now', shown: 'wait-old', tried: ['pay-now', 'quiz', 'wait-old'] });
    expect(picks('quiz', 'quiz').tried).toEqual(['quiz']);
  });

  it('scores the first pick: a slip then the best advice gives the stars of the slip, not of the best advice', () => {
    const base = { ...emptyRun(), found: clueIds(t4), verify: 'known-numbers', trustTrap: [true, true, true, true, true] };
    const retried = picks('pay-now', 'wait-old');
    expect(computeStars(t4, { ...base, decision: retried.first })).toBe(2);
    expect(computeStars(t4, { ...base, decision: picks('wait-old').first })).toBe(3);
  });

  it('is offered only in the teen track, only after a pick that is not best', () => {
    expect(offersDecisionRetry(t4, picks('pay-now'))).toBe(true);
    expect(offersDecisionRetry(t4, picks('quiz'))).toBe(true);
    expect(offersDecisionRetry(t4, picks('pay-now', 'wait-old'))).toBe(false);
    expect(offersDecisionRetry(t4, picks('wait-old'))).toBe(false);
    expect(offersDecisionRetry(t4, noPicks())).toBe(false);
    const slip = j1.decision.options.find((o) => o.outcome !== 'best');
    if (!slip) throw new Error('j1 slip');
    expect(offersDecisionRetry(j1, picks(slip.id))).toBe(false);
  });

  it('every teen slip result keeps the calm line and a fixing step', () => {
    for (const c of Object.values(content?.cases ?? {}))
      if (c.track === 'teen')
        for (const o of c.decision.options) if (o.outcome !== 'best') expect(o.calm, `${c.id} ${o.id}`).toMatch(/^Toto sa môže stať komukoľvek\..* Ďalší krok: /u);
  });
});
