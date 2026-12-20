/** Pure scoring rules: stars per case, rank per track. */
import type { Case, Episode, Rank, StarRule, TrackItem } from '../content/schema.ts';

/** What the player did in one play of a case. */
export interface CaseRun {
  found: string[];
  /** Keys of the decoys tapped (each counts once). */
  decoys: string[];
  decision: string | null;
  /** The first verify pick (only the first pick scores). */
  verify: string | null;
  /** One entry per trust-or-trap item answered: true when right. */
  trustTrap: boolean[];
  /** Wrong taps in the lock-up; null until the lock-up is finished. */
  lockUpErrors: number | null;
}

export const emptyRun = (): CaseRun => ({ found: [], decoys: [], decision: null, verify: null, trustTrap: [], lockUpErrors: null });

export function bestOptionId(options: { id: string; outcome: string }[]): string | undefined {
  return options.find((o) => o.outcome === 'best')?.id;
}

function decisionBest(c: Case, run: CaseRun): boolean {
  return run.decision !== null && run.decision === bestOptionId(c.decision.options);
}

function verifyBest(c: Case, run: CaseRun): boolean {
  return !!c.verify && run.verify !== null && run.verify === bestOptionId(c.verify.options);
}

/** Number of decoy segments in a case's evidence. */
export function decoyCount(c: Case): number {
  let n = 0;
  for (const ev of c.evidence) for (const l of ev.lines) for (const seg of l.segments) if (seg.decoy) n++;
  return n;
}

/** Default decoy limit of a clues star without `max_decoys`: half the decoys, rounded down, at least 1. */
export function defaultMaxDecoys(c: Case): number {
  return Math.max(1, Math.floor(decoyCount(c) / 2));
}

/** The decoy limit a clues star applies. */
export function maxDecoysFor(c: Case, rule: Extract<StarRule, { type: 'clues' }>): number {
  return rule.max_decoys ?? defaultMaxDecoys(c);
}

export function ruleMet(c: Case, rule: StarRule, run: CaseRun): boolean {
  switch (rule.type) {
    case 'clues':
      return new Set(run.found).size >= rule.min && new Set(run.decoys).size <= maxDecoysFor(c, rule);
    case 'decision_best':
      return decisionBest(c, run);
    case 'verify_best':
      return verifyBest(c, run);
    case 'decision_and_verify_best':
      return decisionBest(c, run) && verifyBest(c, run);
    case 'trust_or_trap':
      return run.trustTrap.filter(Boolean).length >= rule.min;
    case 'lock_up':
      return !!c.lock_up && run.lockUpErrors !== null && run.lockUpErrors <= rule.max_errors;
  }
  return false;
}

export function computeStars(c: Case, run: CaseRun): number {
  return c.stars.filter((r) => ruleMet(c, r, run)).length;
}

export function maxStars(c: TrackItem): number {
  return 'stars' in c ? c.stars.length : scoredBeats(c).length;
}

/** The beats of an episode that earn a star (all but scenes), in order. */
export function scoredBeats(e: Episode): number[] {
  return e.beats.flatMap((b, i) => (b.type === 'scene' ? [] : [i]));
}

/**
 * Episode stars: one for each scored beat done well at the first try. `results[i]` is true when beat i earned its
 * star, false when not, undefined when not reached.
 */
export function episodeStars(e: Episode, results: (boolean | undefined)[]): number {
  return scoredBeats(e).filter((i) => results[i] === true).length;
}

/** Default decoy limit of a clues beat without `max_decoys`: half its decoys, rounded down, at least 1. */
export function beatMaxDecoys(b: { evidence: { lines: { segments: { decoy?: string | undefined }[] }[] }; max_decoys?: number | undefined }): number {
  if (b.max_decoys !== undefined) return b.max_decoys;
  let n = 0;
  for (const l of b.evidence.lines) for (const s of l.segments) if (s.decoy) n++;
  return Math.max(1, Math.floor(n / 2));
}

/** The highest rank whose min_stars the total reaches. Ranks are listed with rising min_stars. */
export function rankFor(ranks: Rank[], totalStars: number): Rank {
  let best = ranks[0];
  for (const r of ranks) if (totalStars >= r.min_stars) best = r;
  if (!best) throw new Error('a track needs at least one rank');
  return best;
}

/** Slovak count form: 1 (one), 2–4 (few), 0 and 5+ (many). */
export function skPlural(n: number, one: string, few: string, many: string): string {
  return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
}

/** „1 stopa“, „3 stopy“, „5 stôp“; with `accusative` „1 stopu“ (as in „Nájsť aspoň 1 stopu“). */
export function cluesPhrase(n: number, accusative = false): string {
  return `${n} ${skPlural(n, accusative ? 'stopu' : 'stopa', 'stopy', 'stôp')}`;
}

/**
 * The note beside the empty clue slots of the scan: how many clues are still to find, never which ones. „v správe“ for
 * one message (chat, SMS, e-mail), „v dôkaze“ for one other artefact, „v dôkazoch“ for several. The verb agrees as
 * Slovak counts do: „1 stopa čaká“, „3 stopy čakajú“, „5 stôp čaká“. Null when every clue is found.
 */
export function cluesWaiting(left: number, kinds: readonly string[]): string | null {
  if (left <= 0) return null;
  // The place word stays case-level (every evidence kind of the case), never per item: naming the artefact or the
  // evidence that still holds a clue would leak where the clues are.
  const where = kinds.length > 1 ? 'v dôkazoch' : kinds[0] === 'chat' || kinds[0] === 'sms' || kinds[0] === 'email' ? 'v správe' : 'v dôkaze';
  return `Ešte ${cluesPhrase(left)} ${skPlural(left, 'čaká', 'čakajú', 'čaká')} ${where}.`;
}

/**
 * The decoy limit in words. Teen: „najviac 1 neutrálny detail“, „najviac 2 neutrálne detaily“, „žiadny neutrálny detail“.
 * Junior and family (`plain`, learning-psychologist PR2 must-fix 2): „najviac 1 ťuknutie vedľa“, „najviac 2 ťuknutia vedľa“,
 * „najviac 5 ťuknutí vedľa“, „ani jedno ťuknutie vedľa“.
 */
export function decoyPhrase(max: number, plain = false): string {
  if (plain) {
    if (max === 0) return 'ani jedno ťuknutie vedľa';
    return `najviac ${max} ${skPlural(max, 'ťuknutie', 'ťuknutia', 'ťuknutí')} vedľa`;
  }
  if (max === 0) return 'žiadny neutrálny detail';
  return `najviac ${max} ${skPlural(max, 'neutrálny detail', 'neutrálne detaily', 'neutrálnych detailov')}`;
}

/** Junior cases use the plain decoy words; teen cases keep „neutrálny detail“, which the teen track introduces (T1). */
export function plainDecoyWords(c?: Pick<Case, 'track'>): boolean {
  return c?.track === 'junior';
}

/** The debrief note under a missed clues star: „Ťuknutia vedľa: 3, najviac 1.“ or „Označené neutrálne detaily: 3, najviac 1.“ */
export function decoyNote(c: Pick<Case, 'track'>, decoys: number, max: number): string {
  return `${plainDecoyWords(c) ? 'Ťuknutia vedľa' : 'Označené neutrálne detaily'}: ${decoys}, najviac ${max}.`;
}

/** The first clues star of a case, if any. */
export function cluesStar(c: Case): Extract<StarRule, { type: 'clues' }> | undefined {
  return c.stars.find((r): r is Extract<StarRule, { type: 'clues' }> => r.type === 'clues');
}

/**
 * The line under the scan counter that states the clues star up front (Roman, 2026-12-18; QA2 item 2), built from
 * the case's own rule. Pre-found clues count towards both numbers, like the counter, so the line says „spolu“.
 * The line never changes during the scan (PR2 review: the bar already says when going on is possible), so it is read
 * in order and needs no live region. Null when the case has no clues star.
 */
export function scanStarHint(c: Case): string | null {
  const rule = cluesStar(c);
  if (!rule) return null;
  const total = c.scan.pre_found.length > 0 ? 'spolu ' : '';
  return `Na hviezdu: ${total}${cluesPhrase(rule.min)} a ${decoyPhrase(maxDecoysFor(c, rule), plainDecoyWords(c))}.`;
}

/** The star line of an episode clues beat (family track, plain words). Going on needs the same `min_clues`. */
export function beatStarHint(b: Parameters<typeof beatMaxDecoys>[0] & { min_clues: number }): string {
  return `Na hviezdu: ${cluesPhrase(b.min_clues)} a ${decoyPhrase(beatMaxDecoys(b), true)}.`;
}

/** Default label of a star rule, shown in the debrief checklist. */
export function ruleLabel(rule: StarRule, c?: Case): string {
  if (rule.label) {
    // A clues star always names its decoy limit, so "neťukať na všetko" is not read as "I tapped everything" (QA L4).
    if (rule.type !== 'clues' || /najviac/.test(rule.label)) return rule.label;
    const max = rule.max_decoys ?? (c ? defaultMaxDecoys(c) : undefined);
    return max === undefined ? rule.label : `${rule.label} (${decoyPhrase(max, plainDecoyWords(c))})`;
  }
  switch (rule.type) {
    case 'clues': {
      const max = rule.max_decoys ?? (c ? defaultMaxDecoys(c) : undefined);
      if (max === undefined) return `Nájsť aspoň ${cluesPhrase(rule.min, true)}`;
      // plain: „Nájsť aspoň 4 stopy a najviac 1 ťuknutie vedľa“, like the star line at the scan
      return plainDecoyWords(c) ? `Nájsť aspoň ${cluesPhrase(rule.min, true)} a ${decoyPhrase(max, true)}` : `Nájsť aspoň ${cluesPhrase(rule.min, true)} a označiť ${decoyPhrase(max)}`;
    }
    case 'decision_best':
      return 'Vybrať najbezpečnejšie riešenie';
    case 'verify_best':
      return 'Overiť to správnou cestou na prvý raz';
    case 'decision_and_verify_best':
      return 'Najbezpečnejšie riešenie a správne overenie na prvý raz';
    case 'trust_or_trap':
      return `Aspoň ${rule.min} správne vo výcviku`;
    case 'lock_up':
      return rule.max_errors === 0 ? 'Zoradiť kroky bez chyby' : `Zoradiť kroky, najviac ${rule.max_errors} ${rule.max_errors === 1 ? 'chyba' : rule.max_errors < 5 ? 'chyby' : 'chýb'}`;
  }
  return '';
}
