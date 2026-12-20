import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';

/**
 * Projector mode („Spustiť na tabuli“, Roman 2026-12-19; docs/CONTENT_SCHEMA.md §15). The teacher opens a lesson or
 * one case on the classroom board from „Pre učiteľov“ (`#tabula=stopa-1`). Larger type, one piece of evidence per
 * screen, and at every answer step the class votes first: a tap only marks the class's choice, then the teacher asks
 * the clue question aloud (no input, never a gate in solo play: psych review 2) and only „Odhaliť odpoveď“ shows the
 * outcome. Nothing is saved. Not in the store build: every use is behind `!__STORE__`, so the bundler drops this module
 * there (scripts/store-check.ts refuses its texts).
 *
 * Texts: the class prompts speak to the class with the plural vy („Hlasujte“), the notes speak to the teacher with the
 * formal vy, as on „Pre učiteľov“. No gendered forms, no exclamation marks (Red Lines 5 and 9).
 */
export const BOARD_TEXTS = {
  exit: 'Ukončiť tabuľu',
  gateIntro: 'Režim na tabuľu je pre učiteľov. Najprv ho potvrdí dospelý.',
  picked: 'Vybrané triedou',
  note: 'Ťuknite na možnosť, za ktorú hlasovala väčšina triedy. Odpoveď sa ukáže až po odhalení.',
  next: 'Ďalej',
  change: 'Zmeniť voľbu',
  reveal: 'Odhaliť odpoveď',
  /** The question before the reveal at a main decision (a case's decision and verify, an episode's choice). */
  clue: 'Ktorá stopa rozhodla?',
  /** The question before the reveal at a recall or teach question, where there is no evidence to point at. */
  why: 'Prečo práve táto odpoveď?',
  clueNote: 'Nechajte dvojice chvíľu hovoriť o stope. Ak chce trieda, zmeňte voľbu. Potom odhaľte odpoveď.',
  /** Over the clue question in a case: the clues the class has found, so the question has something to point at (QA). */
  found: 'Nájdené stopy',
  prev: 'Predošlý dôkaz',
  more: 'Ďalší dôkaz',
} as const;

/**
 * „Hlasujte: A, B alebo C.“ for the options shown. `open` (by position) leaves out letters already tried, so after a
 * retry the prompt names only the letters the class can still vote for („Hlasujte: B alebo D.“).
 */
export function votePrompt(n: number, open?: readonly boolean[]): string {
  const letters = LETTERS.slice(0, Math.max(1, Math.min(n, LETTERS.length))).filter((_, i) => open?.[i] ?? true);
  const last = letters.pop() ?? 'A';
  return `Hlasujte: ${letters.length ? `${letters.join(', ')} alebo ${last}` : last}.`;
}

/**
 * The mark on an option already tried (case decisions and verify steps, episode choices; solo and board). Only a `bad`
 * pick (or one without an outcome) gets „✗ Už vyskúšané“ and the `wrong` look. An `ok` pick is often „tell a trusted
 * adult“, which is always a valid choice (Red Line 8), so it gets a neutral „Už vyskúšané“ and the `tried` look.
 */
export function triedMark(outcome?: string): { cls: 'wrong' | 'tried'; mark: string } {
  return outcome === 'bad' || outcome === undefined ? { cls: 'wrong', mark: '✗ Už vyskúšané' } : { cls: 'tried', mark: 'Už vyskúšané' };
}

/** „Dôkaz 1 z 3“ */
export function evidenceCount(i: number, n: number): string {
  return `Dôkaz ${i + 1} z ${n}`;
}

export const LETTERS = ['A', 'B', 'C', 'D'];

/** True when a key event comes from a text field, where Escape and the arrow keys belong to the field. */
export function inTextField(t: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(t instanceof HTMLElement)) return false;
  if (t.isContentEditable || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return true;
  return t instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'submit', 'reset', 'image'].includes(t.type);
}

/**
 * A presentation clicker on the board (QA 9): PageDown and PageUp turn the evidence pages, and so do ArrowRight and
 * ArrowLeft unless focus is in a field or a control that uses the arrows itself. Returns +1, -1 or 0 (not ours).
 */
export function pagerKey(e: Pick<KeyboardEvent, 'key' | 'target' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>): number {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return 0;
  if (inTextField(e.target)) return 0;
  if (e.key === 'PageDown') return 1;
  if (e.key === 'PageUp') return -1;
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return 0;
  if (typeof HTMLElement !== 'undefined' && e.target instanceof HTMLElement && e.target.closest('[role="radiogroup"],[role="tablist"],[role="listbox"],[role="slider"],[role="menu"]')) return 0;
  return e.key === 'ArrowRight' ? 1 : -1;
}

/** True inside a projector-mode case or episode (src/app.tsx provides it). */
export const BoardContext = createContext(false);

/** Whether the case or episode is shown in projector mode. Callers write `!__STORE__ && useBoard()`. */
export function useBoard(): boolean {
  return useContext(BoardContext);
}

interface VoteOption {
  id: string;
  text: string;
  /** The option's outcome, for the mark once tried (`triedMark`). */
  outcome?: string;
}

/**
 * The class vote at one answer step, in projector mode: the options with their letters (first-play order, so the
 * whole class sees what the board shows), a tap marks the class's choice („Vybrané triedou“), „Ďalej“ shows the
 * question big, and „Odhaliť odpoveď“ hands the choice to the step, which then plays as usual. `done` are options
 * already tried (an episode's choice after a retry). `attr` is the step's own data attribute (`data-option` …).
 */
export function BoardVote({
  options,
  question,
  attr,
  done = [],
  recap = [],
  firstRef,
  onReveal,
}: {
  options: readonly VoteOption[];
  question: string;
  attr: string;
  done?: readonly string[];
  /** The clues found so far, shown with the clue question (a case's decision and verify). */
  recap?: readonly string[];
  /** Attached to the first option not tried yet, so focus can return there after „Skúsiť inak“ (WCAG 2.4.3, QA 1). */
  firstRef?: { current: HTMLButtonElement | null };
  onReveal: (id: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  // After a retry the vote returns under a still mouse pointer: no hover ring until the pointer really moves, so the
  // option under it does not look chosen on the projector (QA). `start` is the first pointer position seen.
  const [hoverOff, setHoverOff] = useState(done.length > 0);
  const start = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!hoverOff) return undefined;
    // A browser may send a pointer move at the same spot when the page changes under the pointer, so only a real move
    // (a few pixels from the first position seen) turns the hover look back on.
    const onMove = (e: PointerEvent) => {
      const s = start.current;
      if (!s) start.current = { x: e.clientX, y: e.clientY };
      else if (Math.abs(e.clientX - s.x) + Math.abs(e.clientY - s.y) > 4) setHoverOff(false);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [hoverOff]);
  const askRef = useRef<HTMLParagraphElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const open = options.filter((o) => !done.includes(o.id));
  const chosen = options.find((o) => o.id === picked);
  const letter = (id: string) => LETTERS[options.findIndex((o) => o.id === id)] ?? '';
  if (asking && chosen) {
    return (
      <div class="board-ask" data-board-ask>
        <p class="picked">
          <b>{BOARD_TEXTS.picked}:</b> {letter(chosen.id)}. {chosen.text}
        </p>
        <p class="board-question" tabIndex={-1} ref={askRef} data-board-question>
          {question}
        </p>
        {recap.length > 0 && (
          <div class="board-recap" data-board-recap>
            <p>
              <b>{BOARD_TEXTS.found}:</b>
            </p>
            <ul>
              {recap.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        <p class="small">{BOARD_TEXTS.clueNote}</p>
        <div class="row">
          <button type="button" class="btn" data-board-reveal onClick={() => onReveal(chosen.id)}>
            {BOARD_TEXTS.reveal}
          </button>
          <button
            type="button"
            class="btn alt"
            onClick={() => {
              setAsking(false);
              requestAnimationFrame(() => listRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus());
            }}
          >
            {BOARD_TEXTS.change}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div class="board-vote" data-board-vote>
      <p class="board-prompt">{votePrompt(options.length, options.map((o) => !done.includes(o.id)))}</p>
      <div class="choices" ref={listRef}>
        {options.map((o, i) => {
          const tried = done.includes(o.id);
          const tm = tried ? triedMark(o.outcome) : null;
          const on = picked === o.id;
          return (
            <button
              key={o.id}
              ref={firstRef && o.id === open[0]?.id ? firstRef : undefined}
              type="button"
              class={`choice${on ? ' voted' : ''}${tm ? ` ${tm.cls}` : ''}`}
              {...{ [attr]: o.id }}
              data-hover-off={hoverOff || undefined}
              aria-pressed={on}
              aria-disabled={tried || undefined}
              onClick={() => !tried && setPicked(o.id)}
            >
              <span class="k" aria-hidden="true">
                {LETTERS[i]}
              </span>
              <span class="sr-only">{LETTERS[i]}: </span>
              <span class="t">{o.text}</span>
              {on && <span class="quiz-mark">{BOARD_TEXTS.picked}</span>}
              {tm && <span class="quiz-mark">{tm.mark}</span>}
            </button>
          );
        })}
      </div>
      <p class="small">{BOARD_TEXTS.note}</p>
      {picked !== null && open.some((o) => o.id === picked) && (
        // A sticky row with its own band, like the other board action rows, so it never sits over the note's text.
        <div class="row board-next-row">
          <button
            type="button"
            class="btn"
            data-board-next
            onClick={() => {
              setAsking(true);
              requestAnimationFrame(() => askRef.current?.focus());
            }}
          >
            {BOARD_TEXTS.next}: {question}
          </button>
        </div>
      )}
    </div>
  );
}
