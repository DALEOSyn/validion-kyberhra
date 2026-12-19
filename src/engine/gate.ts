/**
 * The parental gate of the store builds (VITE_STORE=1; store/README.md). Before anything opens outside the game
 * (today: the comment box's mailto: link), an adult answers one multiplication written in words, as a number.
 * It is a calm speed bump for the kids-category rules (Apple Kids, Google Play Families), not a security check:
 * no timer, no lock-out, a wrong answer only says so and the same task stays. Pure, unit-tested in tests/unit/gate.test.ts.
 */

/** 11 to 19 in Slovak words (the first factor), so the product is not a times-table fact a young child knows by heart. */
const TEENS: Record<number, string> = {
  11: 'jedenásť',
  12: 'dvanásť',
  13: 'trinásť',
  14: 'štrnásť',
  15: 'pätnásť',
  16: 'šestnásť',
  17: 'sedemnásť',
  18: 'osemnásť',
  19: 'devätnásť',
};
/** 3 to 9 in Slovak words (the second factor). */
const DIGITS: Record<number, string> = { 3: 'tri', 4: 'štyri', 5: 'päť', 6: 'šesť', 7: 'sedem', 8: 'osem', 9: 'deväť' };

export interface GateTask {
  a: number;
  b: number;
  /** The task as words, e.g. „štrnásť krát sedem“. */
  words: string;
}

/** A task from two numbers in [0, 1): `a` picks 11–19, `b` picks 3–9. Pass Math.random twice in the UI. */
export function gateTask(r1: number, r2: number): GateTask {
  const pick = (r: number, lo: number, hi: number) => lo + Math.min(hi - lo, Math.max(0, Math.floor(r * (hi - lo + 1))));
  const a = pick(r1, 11, 19);
  const b = pick(r2, 3, 9);
  return { a, b, words: `${TEENS[a]} krát ${DIGITS[b]}` };
}

/**
 * The prompt shown above the field. The gate speaks to the adult, so it uses the formal vy (DECISIONS.md, adults'
 * texts); only the child note speaks to the child with ty. No gendered forms, no exclamation mark (Red Lines 5 and 9).
 */
export function gatePrompt(t: GateTask): string {
  return `Napíšte číslom, koľko je ${t.words}.`;
}

/** What an answer is: nothing typed, not a plain number (words, signs, decimals, full-width digits), wrong or right. */
export type GateAnswer = 'empty' | 'notNumber' | 'wrong' | 'right';

/** Sorts an answer; spaces around it are fine. Only ASCII digits count as a number. */
export function gateAnswer(t: GateTask, input: string): GateAnswer {
  const v = input.trim();
  if (!v) return 'empty';
  if (!/^[0-9]{1,4}$/.test(v)) return 'notNumber';
  return Number(v) === t.a * t.b ? 'right' : 'wrong';
}

/** Whether `input` is the right answer (see gateAnswer). */
export function gateCorrect(t: GateTask, input: string): boolean {
  return gateAnswer(t, input) === 'right';
}

/** The texts of the gate (the e-mail in store builds; „Pre učiteľov“ in every build). Formal vy to the adult, ty in the child note; calm, no exclamation marks. */
export const GATE_TEXTS = {
  title: 'Otázka pre dospelého',
  intro: 'Tento krok otvorí e-mail mimo hry. Najprv ho potvrdí dospelý.',
  /** The intro before „Pre učiteľov“ (every build, Roman 2026-12-19). */
  teacherIntro: 'Táto časť je pre učiteľov. Najprv ju potvrdí dospelý.',
  childNote: 'Toto je krok pre dospelého. Požiadaj o pomoc dospelého, ktorému dôveruješ, alebo zvoľ „Zrušiť“ a hraj ďalej. Pomoc nájdeš vždy v časti „Kde nájsť pomoc“.',
  label: 'Výsledok číslom',
  confirm: 'Pokračovať',
  cancel: 'Zrušiť',
  /** For an empty field and for anything that is not a plain number. */
  empty: 'Napíšte výsledok číslom.',
  wrong: 'Tento výsledok nesedí. Skúste to znova alebo zvoľte „Zrušiť“.',
} as const;
