import { useMemo, useRef, useState } from 'preact/hooks';
import type { Track, TrackItem } from '../content/schema.ts';
import { recapOrder } from '../engine/flow.ts';
import { itemRule } from '../engine/progress.ts';
import { StageHeading } from './Heading.tsx';
import { beep } from './sound.ts';

const LETTERS = ['A', 'B', 'C'];
/** The fixed calm line after a wrong pick (PSYCHOLOGY §3). */
export const RECAP_CALM = 'Toto sa môže stať komukoľvek.';
export const RECAP_LEAVE = 'Späť na záverečnú kartu';

interface Props {
  track: Track;
  items: Record<string, TrackItem>;
  /** How often the recap was opened on this screen (seeds the order; 0 = the order of the printed sheet). */
  opens: number;
  onLeave: () => void;
}

/**
 * „Opakovanie“ (plan package 6, issue #16): an optional 2-minute recap after the completion card. One question per
 * rule of the track; after each answer the reason and the item's rule, after a wrong pick also the calm line. No score,
 * no stars, no timer, and nothing is saved: the answers live in this component's state only. „Späť na záverečnú kartu“
 * is always there. Not on the board: projector mode never reaches the completion screen, so the class uses the printed
 * sheet (docs/ucitel/OPAKOVANIE.md) instead.
 */
export function Recap({ track, items, opens, onLeave }: Props) {
  const recap = track.recap;
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const countRef = useRef<HTMLParagraphElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const orders = useMemo(() => recap?.questions.map((q, k) => recapOrder(track.id, q.options, k, opens)) ?? [], [recap, track.id, opens]);
  if (!recap) return null;
  const q = recap.questions[i];
  const options = orders[i];
  if (!q || !options) return null;
  const item = items[q.item];
  const rule = item ? itemRule(item) : '';
  const right = options.findIndex((o) => o.correct);
  const ok = picked !== null && options[right]?.id === picked;
  const last = i === recap.questions.length - 1;
  const focusSoon = (ref: { current: HTMLElement | null }) => requestAnimationFrame(() => ref.current?.focus());

  return (
    <section class="screen recap" data-screen="recap">
      <StageHeading>{recap.title}</StageHeading>
      <p class="note">{recap.intro}</p>
      {finished ? (
        <p class="recap-done" tabIndex={-1} ref={doneRef} data-recap-done>
          {recap.done}
        </p>
      ) : (
        <>
          <p class="quiz-count" tabIndex={-1} ref={countRef}>
            Otázka {i + 1} z {recap.questions.length}
          </p>
          <p class="question" data-recap-question>
            {q.question}
          </p>
          <div class="choices">
            {options.map((o, k) => (
              <button
                key={o.id}
                type="button"
                class={`choice${picked !== null && o.correct ? ' right' : ''}${picked === o.id && !o.correct ? ' wrong' : ''}`}
                data-recap-option={o.id}
                aria-disabled={picked !== null}
                onClick={() => {
                  if (picked !== null) return;
                  setPicked(o.id);
                  beep(o.correct ? 880 : 300, 0.12);
                  // Focus the feedback, not the next button, so a screen reader reads it in full; „Ďalšia otázka“
                  // follows it in tab order.
                  focusSoon(whyRef);
                }}
              >
                <span class="k" aria-hidden="true">
                  {LETTERS[k]}
                </span>
                <span class="sr-only">{LETTERS[k]}: </span>
                <span>{o.text}</span>
                {picked !== null && o.correct && <span class="quiz-mark">✓ Správna odpoveď</span>}
                {picked === o.id && !o.correct && <span class="quiz-mark">✗ Tvoja odpoveď</span>}
              </button>
            ))}
          </div>
          <div class="tip recap-why" aria-live="polite" tabIndex={-1} ref={whyRef} data-recap-why>
            {picked === null ? (
              <p>Vyber jednu odpoveď.</p>
            ) : (
              <>
                {!ok && <p data-recap-calm>{RECAP_CALM}</p>}
                <p>
                  {ok ? 'Správne.' : `Správne je ${LETTERS[right] ?? ''}.`} {q.feedback}
                </p>
                {rule && (
                  <p class="recap-rule" data-recap-rule>
                    <b>Pravidlo:</b> {rule}
                  </p>
                )}
              </>
            )}
          </div>
          {picked !== null && (
            <button
              type="button"
              class="btn"
              onClick={() => {
                setPicked(null);
                if (last) {
                  setFinished(true);
                  focusSoon(doneRef);
                } else {
                  setI(i + 1);
                  // The button unmounts: keep focus on the new question (WCAG 2.4.3).
                  focusSoon(countRef);
                }
              }}
            >
              {last ? 'Hotovo' : 'Ďalšia otázka'}
            </button>
          )}
        </>
      )}
      <div class="row">
        <button type="button" class={finished ? 'btn' : 'btn alt'} onClick={onLeave} data-recap-leave>
          {RECAP_LEAVE}
        </button>
      </div>
    </section>
  );
}
