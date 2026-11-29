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

/** The prompt shown above the field. Informal ty, no gendered forms, no exclamation mark (Red Lines 5 and 9). */
export function gatePrompt(t: GateTask): string {
  return `Napíš číslom, koľko je ${t.words}.`;
}

/**
 * Whether `input` is the right answer: digits only (spaces around are fine), no words, no signs, no decimals.
 * An empty field is not an answer (the UI asks for one calmly).
 */
export function gateCorrect(t: GateTask, input: string): boolean {
  const v = input.trim();
  return /^\d{1,4}$/.test(v) && Number(v) === t.a * t.b;
}

/** The texts of the gate (store builds only). Calm, informal ty, no exclamation marks. */
export const GATE_TEXTS = {
  title: 'Pre dospelých',
  intro: 'Toto otvorí niečo mimo hry. Najprv to musí potvrdiť dospelý.',
  childNote: 'Si dieťa? Zavolaj k tomu dospelého, ktorému dôveruješ.',
  label: 'Výsledok číslom',
  confirm: 'Pokračovať',
  cancel: 'Zrušiť',
  empty: 'Napíš výsledok číslom.',
  wrong: 'To nie je správny výsledok. Skús to znova alebo zvoľ „Zrušiť“.',
} as const;
