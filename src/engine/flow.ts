/** The order of a case's stages. Optional stages (verify, lock_up) are skipped when the case has none. */
import type { Case, Episode, Track } from '../content/schema.ts';

export type Stage = 'recall' | 'intro' | 'scan' | 'decision' | 'decision-result' | 'verify' | 'verify-result' | 'trust-or-trap' | 'lock-up' | 'debrief' | 'arc-scene';

export function stagesFor(c: Case): Stage[] {
  const s: Stage[] = c.recall ? ['recall'] : [];
  s.push('intro', 'scan', 'decision', 'decision-result');
  if (c.verify) s.push('verify', 'verify-result');
  if (c.trust_or_trap) s.push('trust-or-trap');
  if (c.lock_up) s.push('lock-up');
  s.push('debrief');
  if (c.arc_scene) s.push('arc-scene');
  return s;
}

export function nextStage(c: Case, current: Stage): Stage {
  const s = stagesFor(c);
  const i = s.indexOf(current);
  return s[Math.min(i + 1, s.length - 1)] ?? 'debrief';
}

/** A result belongs to its question on the step bar. */
const RESULT_OF: Partial<Record<Stage, Stage>> = { 'decision-result': 'decision', 'verify-result': 'verify' };

/**
 * The steps on a case's step bar, from the intro to the debrief (the debrief is the last step). The recall comes
 * before the case and the arc scene after it, so neither is a step; a result shares its question's step.
 */
export function progressSteps(c: Case): Stage[] {
  return stagesFor(c).filter((s) => s !== 'recall' && s !== 'arc-scene' && !RESULT_OF[s]);
}

/** Where a stage sits on the step bar: `{ at, of }` with `at` counted from 1, or null when the bar is not shown. */
export function progressAt(c: Case, stage: Stage): { at: number; of: number } | null {
  const steps = progressSteps(c);
  const i = steps.indexOf(RESULT_OF[stage] ?? stage);
  return i < 0 ? null : { at: i + 1, of: steps.length };
}

export function firstStage(c: Case): Stage {
  return c.recall ? 'recall' : 'intro';
}

/** True while a case is being played and leaving would lose the run (before the debrief has saved it). */
export function inProgress(stage: Stage): boolean {
  return !['recall', 'intro', 'debrief', 'arc-scene'].includes(stage);
}

/** All clue ids of a case, in reading order. */
export function clueIds(c: Case): string[] {
  const out: string[] = [];
  for (const ev of c.evidence) for (const l of ev.lines) for (const seg of l.segments) if ('clue' in seg && seg.clue) out.push(seg.clue.id);
  return out;
}

/** A small deterministic PRNG (FNV-1a hash of the seed, then a 32-bit mixer), values in [0, 1). */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Deterministic Fisher-Yates shuffle: the same seed always gives the same order; every item is kept. Pure. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  if (out.length < 2) return out;
  const rand = seededRandom(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Seed for the display order of answer options (plan package 1 „Fair answer order“): the case or episode id and the
 * step (e.g. `decision`, `verify`, `recall`, `b3`, `b5-q1`), plus how many times the player has finished the case.
 */
export function optionSeed(itemId: string, step: string, plays: number): string {
  return `${itemId}|${step}|${plays}`;
}

/**
 * Slot of the key option on play `plays` (0 = first play). Pure and O(1) in `plays`.
 *
 * Play 0 uses `first`. Later plays go in blocks of `n`: each block is a seeded permutation of the slots, so a replay
 * never shows the key where the previous play did (with 2+ options), every `n` replays visit every slot, and the step
 * from one play to the next is not a fixed +1. If a block would start in the slot where the previous play ended, its
 * first two entries swap (with 3+ options that leaves the block's last entry, which the next block checks, unchanged).
 */
export function replaySlot(n: number, first: number, itemId: string, step: string, plays: number): number {
  const p = Math.max(0, Math.floor(plays));
  if (n < 2) return 0;
  if (p === 0) return first;
  if (n === 2) return (first + p) % 2;
  const block = (b: number): number[] => seededShuffle(
    Array.from({ length: n }, (_, i) => i),
    `${itemId}|${step}|replay|${b}`,
  );
  const fixed = (b: number): number[] => {
    const perm = block(b);
    const prev = b === 0 ? first : (block(b - 1)[n - 1] as number);
    if (perm[0] === prev) [perm[0], perm[1]] = [perm[1] as number, perm[0] as number];
    return perm;
  };
  const b = Math.floor((p - 1) / n);
  return fixed(b)[(p - 1) % n] as number;
}

/** True when `order` is `options` in their original (YAML) order. */
const sameOrder = <T>(order: readonly T[], options: readonly T[]): boolean => order.every((x, i) => x === options[i]);

/**
 * Answer options in display order for one step. Pure; the UI memoises it so the order is stable within a play.
 *
 * On the first play (`plays` 0) the order depends only on the content, so a whole class sees the same order (the
 * projector vote). The `key` option (the best or correct one) goes to `firstSlot` (from `firstPlaySlots`, balanced per
 * track) on the first play and to `replaySlot` on later plays, so a replay never shows it where the previous play did;
 * the other options are shuffled with a seed that includes `plays`. Without `firstSlot` the first-play slot is seeded
 * by the item id and step. Without a key item (no match) it is a plain seeded shuffle.
 *
 * With 3 or more options the display order is never the YAML order: if it would be, the non-key options rotate by one
 * place (the key keeps its slot). With 2 options the key slot decides the order, so it may match the YAML.
 */
export function displayOrder<T>(options: readonly T[], itemId: string, step: string, plays: number, isKey?: (o: T) => boolean, firstSlot?: number): T[] {
  const n = options.length;
  const k = isKey ? options.findIndex(isKey) : -1;
  if (n < 2 || k < 0) {
    const out = seededShuffle(options, optionSeed(itemId, step, plays));
    if (n >= 3 && sameOrder(out, options)) out.push(out.shift() as T);
    return out;
  }
  const rest = seededShuffle(
    options.filter((_, i) => i !== k),
    optionSeed(itemId, step, plays),
  );
  const base = firstSlot ?? Math.floor(seededRandom(`${itemId}|${step}|slot`)() * n);
  const slot = replaySlot(n, ((base % n) + n) % n, itemId, step, plays);
  const out = [...rest];
  out.splice(slot, 0, options[k] as T);
  if (n >= 3 && sameOrder(out, options)) {
    rest.push(rest.shift() as T);
    rest.splice(slot, 0, options[k] as T);
    return rest;
  }
  return out;
}

/** One answered step with a key option: the item, its step name (as in `optionSeed`) and how many options it shows. */
export interface AnswerStep {
  itemId: string;
  step: string;
  count: number;
  /** True for a main decision (a case's `decision`, an episode's `choice` beat), where the YAML puts the best option last. */
  main: boolean;
}

/** The key of a step in the `firstPlaySlots` map. */
export const slotKey = (itemId: string, step: string): string => `${itemId}|${step}`;

/**
 * Every answered step of a track in play order: per case recall, decision, verify; per episode its choice, PIN and
 * teach-question beats (step `b<index>`, `b<index>-q<question>`). Only steps with a key option count.
 */
export function answerSteps(track: Pick<Track, 'cases'>, cases: Readonly<Record<string, Case>>, episodes: Readonly<Record<string, Episode>>): AnswerStep[] {
  const out: AnswerStep[] = [];
  for (const itemId of track.cases) {
    const c = cases[itemId];
    if (c) {
      if (c.recall) out.push({ itemId, step: 'recall', count: c.recall.options.length, main: false });
      out.push({ itemId, step: 'decision', count: c.decision.options.length, main: true });
      if (c.verify) out.push({ itemId, step: 'verify', count: c.verify.options.length, main: false });
      continue;
    }
    const e = episodes[itemId];
    if (!e) continue;
    e.beats.forEach((b, i) => {
      if (b.type === 'choice' || b.type === 'pin') out.push({ itemId, step: `b${i}`, count: b.options.length, main: b.type === 'choice' });
      if (b.type === 'teach') b.questions.forEach((q, k) => out.push({ itemId, step: `b${i}-q${k}`, count: q.options.length, main: false }));
    });
  }
  return out;
}

/**
 * First-play slot of the key option for every answered step of a track (key `slotKey(itemId, step)`), from content
 * only, so a whole class sees the same. Each step starts at a slot hashed from the track id, item id and step (no
 * visible cycle); it moves on to the next slot when that one would put the key in the same slot three steps in a row,
 * last in more than half of the track's steps, or last in more than a third of the track's main decisions (where the
 * YAML puts the best option last).
 */
export function firstPlaySlots(track: Pick<Track, 'id' | 'cases'>, cases: Readonly<Record<string, Case>>, episodes: Readonly<Record<string, Episode>>): Map<string, number> {
  const steps = answerSteps(track, cases, episodes);
  const maxLast = Math.floor(steps.length / 2);
  const maxMainLast = Math.floor(steps.filter((s) => s.main).length / 3);
  const slots = new Map<string, number>();
  const placed: number[] = [];
  let last = 0;
  let mainLast = 0;
  for (const s of steps) {
    const n = s.count;
    const tripled = (slot: number) => placed.length >= 2 && placed.at(-1) === slot && placed.at(-2) === slot;
    const lastOk = last < maxLast && (!s.main || mainLast < maxMainLast);
    const base = Math.floor(seededRandom(`${track.id}|${s.itemId}|${s.step}|first`)() * n);
    const candidates = Array.from({ length: n }, (_, j) => (base + j) % n);
    const pick = candidates.find((c) => !tripled(c) && (c !== n - 1 || lastOk)) ?? candidates.find((c) => !tripled(c)) ?? (candidates[0] as number);
    if (pick === n - 1) {
      last++;
      if (s.main) mainLast++;
    }
    placed.push(pick);
    slots.set(slotKey(s.itemId, s.step), pick);
  }
  return slots;
}

/**
 * Deterministic shuffle (seeded by the case id) that never returns the original order, so the lock-up puzzle
 * is the same for a whole class and is never solved before it starts.
 */
export function shuffledOrder<T>(items: T[], seed: string): T[] {
  if (items.length < 2) return [...items];
  const out = seededShuffle(items, seed);
  if (out.every((x, i) => x === items[i])) out.push(out.shift() as T);
  return out;
}

/** Lock-up (GDD M4a) state: placed step ids in slot order, distractors already rejected, wrong taps. */
export interface LockUpState {
  placed: string[];
  rejected: string[];
  errors: number;
  /** Wrong taps since the last correct placement (after 3, the game highlights a right card). */
  slotErrors: number;
}

export const emptyLockUp = (): LockUpState => ({ placed: [], rejected: [], errors: 0, slotErrors: 0 });

export interface LockUpData {
  steps: { id: string; rank: number; hint?: string | undefined }[];
  distractors: { id: string; hint: string }[];
  wrong_order_hint: string;
}

export type LockUpTap = { kind: 'placed'; done: boolean } | { kind: 'early'; hint: string } | { kind: 'distractor'; hint: string } | { kind: 'ignored' };

/** The steps that may go into the next slot: unplaced steps with the lowest remaining rank. */
export function nextAllowed(l: LockUpData, st: LockUpState): string[] {
  const left = l.steps.filter((s) => !st.placed.includes(s.id));
  const low = Math.min(...left.map((s) => s.rank));
  return left.filter((s) => s.rank === low).map((s) => s.id);
}

/** Applies one tap on a card. Pure: returns the new state and what to tell the player. */
export function tapLockUp(l: LockUpData, st: LockUpState, id: string): [LockUpState, LockUpTap] {
  if (st.placed.includes(id) || st.rejected.includes(id)) return [st, { kind: 'ignored' }];
  const distractor = l.distractors.find((d) => d.id === id);
  if (distractor) return [{ ...st, rejected: [...st.rejected, id], errors: st.errors + 1, slotErrors: st.slotErrors + 1 }, { kind: 'distractor', hint: distractor.hint }];
  const step = l.steps.find((s) => s.id === id);
  if (!step) return [st, { kind: 'ignored' }];
  if (nextAllowed(l, st).includes(id)) {
    const placed = [...st.placed, id];
    return [{ ...st, placed, slotErrors: 0 }, { kind: 'placed', done: placed.length === l.steps.length }];
  }
  return [{ ...st, errors: st.errors + 1, slotErrors: st.slotErrors + 1 }, { kind: 'early', hint: step.hint ?? l.wrong_order_hint }];
}

/** Where the player is in an episode: a beat, or the end. */
export type EpisodeStage = { kind: 'beat'; i: number } | { kind: 'end' };

/** The stage after `st`: beats in order, then the end. Pure, unit-tested. */
export function nextEpisodeStage(e: Episode, st: EpisodeStage): EpisodeStage {
  if (st.kind === 'beat') return st.i + 1 < e.beats.length ? { kind: 'beat', i: st.i + 1 } : { kind: 'end' };
  return st;
}

/** Where the player stands in a PIN beat after picking `code`: how many guesses run, and whether one opens it. */
export function pinAttempt(guesses: string[], code: string): { tries: string[]; opened: boolean } {
  const at = guesses.indexOf(code);
  return at < 0 ? { tries: [...guesses], opened: false } : { tries: guesses.slice(0, at + 1), opened: true };
}

export type PasswordCheck = { kind: 'personal'; hint: string } | { kind: 'short' } | { kind: 'strong' };

/** Judges a built password: a personal tile first (its hint), then length, else strong. Pure, unit-tested. */
export function checkPassword(tiles: { id: string; personal?: string | undefined }[], picked: string[], minWords: number): PasswordCheck {
  for (const pid of picked) {
    const t = tiles.find((x) => x.id === pid);
    if (t?.personal) return { kind: 'personal', hint: t.personal };
  }
  return picked.length < minWords ? { kind: 'short' } : { kind: 'strong' };
}

/** Meter level 0..3 while building: 0 empty, 1 weak (personal or one word), 2 short, 3 strong. */
export function passwordLevel(tiles: { id: string; personal?: string | undefined }[], picked: string[], minWords: number): number {
  if (picked.length === 0) return 0;
  const c = checkPassword(tiles, picked, minWords);
  if (c.kind === 'personal' || picked.length < 2) return 1;
  return c.kind === 'short' ? 2 : 3;
}

/**
 * Picks on a step that may be tried again (a case's verify step; a teen case's main decision): `first` scores, `shown`
 * is the result on screen, `tried` marks the options already picked („✗ Už vyskúšané“).
 */
export interface Picks {
  first: string | null;
  shown: string | null;
  tried: string[];
}

export const noPicks = (): Picks => ({ first: null, shown: null, tried: [] });

/** Records one pick. The first pick stays the scored one; later picks are practice and only change what is shown. Pure. */
export function recordPick(st: Picks, id: string): Picks {
  return { first: st.first ?? id, shown: id, tried: st.tried.includes(id) ? st.tried : [...st.tried, id] };
}

/**
 * Whether the result of a main decision offers „Skúsiť inú radu“ (school pilot review 2026-12-17): only in the teen
 * track, only after a pick that is not `best`, and only while an option is left to try. The junior track keeps the
 * consequence as the lesson (GDD §4.3).
 */
export function offersDecisionRetry(c: Pick<Case, 'track' | 'decision'>, st: Picks): boolean {
  const shown = c.decision.options.find((o) => o.id === st.shown);
  return c.track === 'teen' && !!shown && shown.outcome !== 'best' && c.decision.options.some((o) => !st.tried.includes(o.id));
}

/**
 * Display order of a recap question's options („Opakovanie“, plan package 6): the shared seeded `displayOrder`, keyed
 * by the track (`recap-<track>`) and the question (`q<index>`). `opens` is how often the recap was opened on this
 * screen (in memory only, never saved): 0 gives the first-play order, the same on every device, which the printed
 * sheet docs/ucitel/OPAKOVANIE.md uses; a second open shows the right answer in another place.
 */
export function recapOrder<T extends { correct: boolean }>(trackId: string, options: readonly T[], k: number, opens: number): T[] {
  return displayOrder(options, `recap-${trackId}`, `q${k}`, opens, (o) => o.correct);
}
