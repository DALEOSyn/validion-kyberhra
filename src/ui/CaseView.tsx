import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Case, CastMember, Decision, DialogueLine, Option, Recall, Track } from '../content/schema.ts';
import { clueIds, displayOrder, emptyLockUp, firstStage, inProgress, nextAllowed, nextStage, noPicks, offersDecisionRetry, progressAt, recordPick, shuffledOrder, slotKey, tapLockUp, type Stage } from '../engine/flow.ts';
import { bestOptionId, cluesWaiting, computeStars, decoyNote, emptyRun, maxDecoysFor, maxStars, rankFor, ruleMet, ruleLabel, scanStarHint, type CaseRun } from '../engine/scoring.ts';
import { isTrackComplete, recordCase, timesPlayed, trackStars, type Progress } from '../engine/progress.ts';
import { Portrait, keyArtSrc } from './Avatar.tsx';
import { Evidence, type TapResult } from './Evidence.tsx';
import { StageHeading, Stars } from './Heading.tsx';
import { beep } from './sound.ts';
import { HelpLine } from './Help.tsx';
import type { Help } from '../content/schema.ts';
import { BOARD_TEXTS, BoardVote, evidenceCount, pagerKey, triedMark, useBoard } from './Board.tsx';

const LETTERS = ['A', 'B', 'C', 'D'];
const isBest = (o: Option) => o.outcome === 'best';
/** Teen decision retry (school pilot review 2026-12-17): the button on the result and the practice note. */
export const RETRY_DECISION = 'Skúsiť inú radu';
export const PRACTICE_NOTE = 'Cvičný pokus. Hviezdy ostávajú z prvej voľby.';

/** Dialogue lines with the speaker's face: the drawn portrait where there is one (`track` names its folder). */
export function Dialogue({ lines, cast, track }: { lines: DialogueLine[]; cast: CastMember[]; track?: string }) {
  return (
    <ul class="chat">
      {lines.map((l, i) => {
        const who = cast.find((c) => c.id === l.speaker);
        return (
          <li class="msg" key={i} data-speaker={who?.id}>
            <div class="ava">{who && <Portrait track={track ?? ''} member={who} />}</div>
            <div class="bubble">
              <div class="who">{who ? (who.role ? `${who.name}, ${who.role}` : who.name) : l.speaker}</div>
              {l.text}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The text of each found clue, in the order of the evidence; segments of one clue on one line are joined. */
export function foundClueTexts(c: Pick<Case, 'evidence'>, found: readonly string[]): string[] {
  const want = new Set(found);
  const texts = new Map<string, string>();
  const lastLine = new Map<string, unknown>();
  for (const ev of c.evidence)
    for (const l of ev.lines)
      for (const sg of l.segments) {
        const id = sg.clue?.id;
        if (!id || !want.has(id)) continue;
        const sep = texts.has(id) && lastLine.get(id) !== l ? ' ' : '';
        texts.set(id, `${texts.get(id) ?? ''}${sep}${sg.text}`);
        lastLine.set(id, l);
      }
  return [...texts.values()].map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t.length > 0);
}

/**
 * `options` are the decision's options in display order (seeded shuffle, see `displayOrder`). In projector mode the
 * class votes first and the teacher reveals the outcome (src/ui/Board.tsx).
 */
function DecisionStep({
  decision,
  options,
  cast,
  track,
  done = [],
  recap,
  retry = false,
  onChoose,
}: {
  decision: Decision;
  options: Option[];
  cast: CastMember[];
  /** The track id, for the speakers' portraits. */
  track: string;
  /**
   * Options already tried, disabled and marked as in episodes (QA 3): a verify step on the board, and a teen decision
   * after „Skúsiť inú radu“ (solo and board). `bad` gets „✗ Už vyskúšané“, `ok` a neutral „Už vyskúšané“ (`triedMark`).
   */
  done?: readonly string[];
  /** After „Skúsiť inú radu“: focus goes to the first option not tried yet, and solo play shows the practice note. */
  retry?: boolean;
  /** Board only: the clues found, shown with „Ktorá stopa rozhodla?“. */
  recap?: readonly string[];
  onChoose: (o: Option) => void;
}) {
  const board = !__STORE__ && useBoard();
  const firstRef = useRef<HTMLButtonElement>(null);
  const firstOpen = options.findIndex((o) => !done.includes(o.id));
  // Runs after the heading has taken focus (a child's layout effect runs first), so the retry lands on an open option.
  useLayoutEffect(() => {
    if (retry) firstRef.current?.focus();
  }, [retry]);
  return (
    <section class={`screen decide${decision.prompt.length > 0 ? ' has-prompt' : ''}`} aria-labelledby="stage-h">
      <StageHeading>{decision.title}</StageHeading>
      {decision.prompt.length > 0 && <Dialogue lines={decision.prompt} cast={cast} track={track} />}
      {board ? (
        <BoardVote
          options={options}
          question={BOARD_TEXTS.clue}
          attr="data-option"
          done={done}
          recap={recap}
          firstRef={firstRef}
          onReveal={(id) => {
            const o = options.find((x) => x.id === id);
            if (o) onChoose(o);
          }}
        />
      ) : (
        <>
          {retry && (
            <p class="small muted" id="practice-note" data-testid="practice-note">
              {PRACTICE_NOTE}
            </p>
          )}
          {/* A named group, so a screen reader reads the practice note when focus lands on an option after the retry. */}
          <div class="choices" role="group" aria-label={decision.title} aria-describedby={retry ? 'practice-note' : undefined}>
            {options.map((o, i) => {
              const tried = done.includes(o.id);
              const tm = tried ? triedMark(o.outcome) : null;
              return (
                <button key={o.id} ref={i === firstOpen ? firstRef : undefined} type="button" class={`choice${tm ? ` ${tm.cls}` : ''}`} data-option={o.id} aria-disabled={tried || undefined} onClick={() => !tried && onChoose(o)}>
                  <span class="k" aria-hidden="true">
                    {LETTERS[i]}
                  </span>
                  <span class="sr-only">{LETTERS[i]}: </span>
                  <span class="t">{o.text}</span>
                  {tm && <span class="quiz-mark">{tm.mark}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * The result of a pick. `retry` adds a second button after the continue button (a teen decision that was not `best`);
 * `note` is a small line under the calm line (the practice note on a retried decision).
 */
function ResultStep({ option, button, onNext, retry, note }: { option: Option; button: string; onNext: () => void; retry?: { label: string; onRetry: () => void } | undefined; note?: string | undefined }) {
  return (
    <section class="screen result-step">
      <StageHeading>Čo sa stalo ďalej</StageHeading>
      <div class={`result ${option.outcome}`} role="status">
        <p class="label">{option.label}</p>
        {option.later ? (
          <>
            <p>
              <b>Hneď:</b> {option.consequence}
            </p>
            <p>
              <b>Neskôr:</b> {option.later}
            </p>
          </>
        ) : (
          <p>{option.consequence}</p>
        )}
      </div>
      <p class="calm">{option.calm}</p>
      {note && <p class="small muted" data-testid="practice-note">{note}</p>}
      {retry ? (
        <div class="row">
          <button type="button" class="btn" onClick={onNext}>
            {button}
          </button>
          <button type="button" class="btn alt" data-retry onClick={retry.onRetry}>
            {retry.label}
          </button>
        </div>
      ) : (
        <button type="button" class="btn" onClick={onNext}>
          {button}
        </button>
      )}
    </section>
  );
}

/** Each clue's hint by clue id (the found-clue cards show it, without the leading „Stopa:“ the tip already says). */
function clueHints(c: Case): Map<string, string> {
  const m = new Map<string, string>();
  for (const ev of c.evidence) for (const l of ev.lines) for (const sg of l.segments) if (sg.clue && !m.has(sg.clue.id)) m.set(sg.clue.id, sg.clue.hint.replace(/^Stopa:\s*/u, ''));
  return m;
}

/** Whether the clue tray sits at the bottom of the viewport (phones, board) rather than beside the evidence. */
const trayAtBottom = (bar: HTMLElement) => getComputedStyle(bar).bottom === '0px';

function ScanStep({ c, run, setRun, onNext, guide, track }: { c: Case; run: CaseRun; setRun: (r: CaseRun) => void; onNext: () => void; guide?: CastMember | undefined; track: string }) {
  // Projector mode: one piece of evidence per screen, with previous and next (the teacher taps the clues the class names).
  const board = !__STORE__ && useBoard();
  const [page, setPage] = useState(0);
  const total = useMemo(() => clueIds(c).length, [c]);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [tip, setTip] = useState<{ text: string; flag: boolean }>({ text: c.scan.prompt, flag: false });
  const found = new Set(run.found);
  const hints = useMemo(() => clueHints(c), [c]);
  const onTap = (key: string, r: TapResult) => {
    if (r.kind === 'clue') {
      if (!found.has(r.id)) {
        setRun({ ...run, found: [...run.found, r.id] });
        beep(880, 0.09);
      }
      setTip({ text: r.hint, flag: true });
    } else {
      setMissed(new Set([...missed, key]));
      if (!run.decoys.includes(key)) setRun({ ...run, decoys: [...run.decoys, key] });
      setTip({ text: r.hint, flag: false });
      beep(300, 0.08, 'sine');
    }
  };
  /** Points to the artefact with the nearest unfound clue, without giving the clue away. */
  const showTip = () => {
    const at = c.evidence.findIndex((e) => e.lines.some((l) => l.segments.some((sg) => sg.clue && !found.has(sg.clue.id))));
    const ev = c.evidence[at];
    if (board && at >= 0) setPage(at);
    setTip({ text: ev ? `Tip: pozri sa ešte raz na „${ev.label}“.${c.scan.tip ? ` ${c.scan.tip}` : ''}` : 'Všetky stopy sú nájdené. Môžeš pokračovať.', flag: false });
  };
  const n = found.size;
  // Only once enough clues are found to go on, so it reads as optional extra clues and never disagrees with
  // „Nájdi ešte n stopy.“ below (sceptic 2026-12-20); before that the slots stay empty.
  const waiting = n >= c.scan.min_clues ? cluesWaiting(total - n, c.evidence.map((e) => e.kind)) : null;
  // A presentation clicker turns the evidence pages on the board (QA 9). At either end the key keeps its default.
  const pageRef = useRef(page);
  pageRef.current = page;
  const scanRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!board || c.evidence.length < 2) return;
    const onKey = (e: KeyboardEvent) => {
      // Not behind the help or „O hre“ screen or an open dialog (leave, gate): the key belongs there.
      if (e.defaultPrevented || !scanRef.current?.offsetParent || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const d = pagerKey(e);
      const to = pageRef.current + d;
      if (d === 0 || to < 0 || to >= c.evidence.length) return;
      e.preventDefault();
      setPage(to);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [board, c.evidence.length]);
  // On the board the next step sits in the sticky pager row, so it shows without scrolling at 1280×720 (QA 8).
  const boardBar = board && c.evidence.length > 1;
  const nextBtn = (
    <button type="button" class="btn" onClick={onNext}>
      {c.scan.button}
    </button>
  );
  // The star rule is for solo play; on the board the class discusses, and nothing is saved.
  const starHint = board ? null : scanStarHint(c);
  const barRef = useRef<HTMLDivElement>(null);
  // Keyboard focus must never sit under the sticky bar (WCAG 2.4.11, QA F16): publish the bar height for
  // `scroll-padding-bottom`, and bring a focused part of the evidence back into view if the bar still covers it.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    // On wide desks the bar is a side panel (stage.css), not a tray at the bottom: then nothing is covered.
    const publish = () => root.style.setProperty('--scan-bar-h', `${trayAtBottom(bar) ? Math.ceil(bar.getBoundingClientRect().height) : 0}px`);
    publish();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null;
    ro?.observe(bar);
    window.addEventListener('resize', publish);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', publish);
      root.style.removeProperty('--scan-bar-h');
    };
  }, []);
  const onFocusIn = (e: FocusEvent) => {
    const el = e.target;
    const bar = barRef.current;
    if (!(el instanceof HTMLElement) || !bar || bar.contains(el) || !trayAtBottom(bar)) return;
    const r = el.getBoundingClientRect();
    if (r.bottom > bar.getBoundingClientRect().top || r.top < 0) el.scrollIntoView({ block: 'center' });
  };
  return (
    <section class={`screen scan${c.evidence.length > 1 ? ' multi' : ''}`} ref={scanRef} onFocusIn={onFocusIn}>
      {c.evidence.map((ev, i) =>
        board && i !== page ? null : (
          <div key={i} class="screen" data-evidence-page={board ? i + 1 : undefined}>
            {i === 0 || board ? <StageHeading key={i}>{ev.label}</StageHeading> : <h2 class="stamp">{ev.label}</h2>}
            <Evidence evidence={ev} found={found} missed={missed} onTap={onTap} index={i} />
          </div>
        ),
      )}
      {board && c.evidence.length > 1 && (
        <div class="row board-pager" data-board-pager>
          <button type="button" class="btn alt" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {BOARD_TEXTS.prev}
          </button>
          <span class="chip">{evidenceCount(page, c.evidence.length)}</span>
          <button type="button" class="btn alt" disabled={page >= c.evidence.length - 1} onClick={() => setPage(page + 1)}>
            {BOARD_TEXTS.more}
          </button>
          {n >= c.scan.min_clues && nextBtn}
        </div>
      )}
      {/* Sticky at the bottom of the viewport, so the hint and the count are visible right after a tap (QA F1). */}
      <div class="scan-bar" ref={barRef}>
      <div class="meter">
        <span>Stopy</span>
        <span class="mag" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} class={i < n ? 'on' : ''} />
          ))}
        </span>
        <span data-testid="clue-count">
          {n}/{total}
        </span>
      </div>
      {starHint && (
        // Shown from the start, so the decoy limit is known before any tap (Roman, 2026-12-18; QA2 item 2). The text
        // never changes during the scan, so it is no live region: it is read in order, and only the tip speaks (PR2 review).
        <p class="star-rule" data-testid="star-rule">
          {starHint}
        </p>
      )}
      {/* The guide (the track's lead) says the tip, as a note beside the clues. The face is decorative. */}
      <div class="say">
        {guide && (
          <span class="guide" aria-hidden="true">
            <Portrait track={track} member={guide} />
            <span class="guide-name">{guide.name}</span>
          </span>
        )}
        <p class={`tip${tip.flag ? ' flag' : ''}`} aria-live="polite">
          {tip.text}
        </p>
      </div>
      {/* Found-clue cards in the order found (the side panel on wide screens; hidden in the phone tray). */}
      <ol class="found-cards" aria-label="Nájdené stopy">
        {run.found.map((id, i) => (
          <li key={id} class={i === run.found.length - 1 ? 'found-card new' : 'found-card'}>
            <span class="k">Stopa {i + 1}</span>
            <span class="t">{hints.get(id)}</span>
          </li>
        ))}
        {/* The first empty slot says how many clues are left, never which (no answer leak); the rest are decorative. */}
        {Array.from({ length: Math.max(0, total - n) }, (_, i) =>
          i === 0 && waiting ? (
            <li key="g0" class="found-card ghost found-left" data-testid="clues-waiting">
              {waiting}
            </li>
          ) : (
            <li key={`g${i}`} class="found-card ghost" aria-hidden="true" />
          ),
        )}
      </ol>
      <div class="row">
        {n >= c.scan.min_clues ? (
          !boardBar && nextBtn
        ) : (
          <p class="muted small">
            Nájdi ešte {c.scan.min_clues - n} {c.scan.min_clues - n === 1 ? 'stopu' : c.scan.min_clues - n < 5 ? 'stopy' : 'stôp'}.
          </p>
        )}
        <button type="button" class="btn alt" onClick={showTip}>
          Tip
        </button>
      </div>
      </div>
    </section>
  );
}

function TrustTrapStep({ c, run, setRun, onDone }: { c: Case; run: CaseRun; setRun: (r: CaseRun) => void; onDone: () => void }) {
  const tt = c.trust_or_trap;
  const items = tt?.items ?? [];
  const idx = run.trustTrap.length;
  const [answered, setAnswered] = useState(false);
  const current = answered ? idx - 1 : idx;
  const item = items[current];
  const nextRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  if (!item || !tt) return null;
  const last = run.trustTrap[current];
  const answer = (a: 'trust' | 'trap') => {
    const ok = a === item.answer;
    setRun({ ...run, trustTrap: [...run.trustTrap, ok] });
    setAnswered(true);
    beep(ok ? 880 : 200, 0.12);
    requestAnimationFrame(() => nextRef.current?.focus());
  };
  const next = () => {
    if (current >= items.length - 1) onDone();
    else {
      setAnswered(false);
      // Keep keyboard and screen-reader focus on the new card (WCAG 2.4.3, QA F2).
      requestAnimationFrame(() => cardRef.current?.focus());
    }
  };
  return (
    <section class="screen tt-step">
      <StageHeading>{tt.title}</StageHeading>
      <div class="dots" role="img" aria-label={`Karta ${current + 1} z ${items.length}`}>
        {items.map((_, i) => {
          const r = run.trustTrap[i];
          return <span key={i} class={r === true ? 'y' : r === false ? 'n' : i === current ? 'c' : ''} />;
        })}
      </div>
      <div class="card" tabIndex={-1} ref={cardRef} role="group" aria-label={`Karta ${current + 1} z ${items.length}`}>
        <p class="src">{item.source}</p>
        <p>{item.text}</p>
      </div>
      {!answered && (
        <div class="tt-btns">
          <button type="button" class="b-safe" onClick={() => answer('trust')}>
            {tt.trust_label}
          </button>
          <button type="button" class="b-trap" onClick={() => answer('trap')}>
            {tt.trap_label}
          </button>
        </div>
      )}
      <p class={`tip${answered && !last ? ' flag' : ''}`} aria-live="polite">
        {answered ? `${last ? 'Správne.' : 'Tentoraz nie.'} ${item.answer === 'trust' ? tt.trust_label : tt.trap_label}. ${item.why}` : tt.prompt}
      </p>
      {answered && (
        <button type="button" class="btn" ref={nextRef} onClick={next}>
          {current >= items.length - 1 ? (c.lock_up ? 'Ďalej' : 'Uzavrieť prípad') : 'Ďalej'}
        </button>
      )}
    </section>
  );
}

function LockUpStep({ c, run, setRun, onDone }: { c: Case; run: CaseRun; setRun: (r: CaseRun) => void; onDone: () => void }) {
  const lock = c.lock_up;
  const pool = useMemo(() => (lock ? shuffledOrder([...lock.steps, ...lock.distractors].map((x) => x.id), c.id) : []), [lock, c.id]);
  const [st, setSt] = useState(emptyLockUp);
  const [msg, setMsg] = useState<{ text: string; flag: boolean }>({ text: '', flag: false });
  const [shake, setShake] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  if (!lock) return null;
  const done = st.placed.length === lock.steps.length;
  const text = (id: string) => [...lock.steps, ...lock.distractors].find((x) => x.id === id)?.text ?? id;
  const helpIds = st.slotErrors >= 3 && !done ? nextAllowed(lock, st) : [];
  const tap = (id: string) => {
    const [next, r] = tapLockUp(lock, st, id);
    setSt(next);
    if (r.kind === 'placed') {
      beep(660, 0.08);
      setShake(null);
      // The placed card leaves the DOM: move focus to the next card, or to "Uzavrieť prípad" (WCAG 2.4.3, QA F2).
      requestAnimationFrame(() => {
        if (r.done) doneRef.current?.focus();
        else rootRef.current?.querySelector<HTMLButtonElement>('.lock-card:not([aria-disabled="true"])')?.focus();
      });
      if (r.done) {
        setRun({ ...run, lockUpErrors: next.errors });
        setMsg({ text: lock.correct, flag: false });
        beep(990, 0.2);
      } else setMsg({ text: `Krok ${next.placed.length} je na mieste.`, flag: false });
    } else if (r.kind === 'early' || r.kind === 'distractor') {
      setShake(id);
      setMsg({ text: r.hint, flag: true });
      beep(300, 0.12);
    }
  };
  return (
    <section class="screen lock-step" ref={rootRef}>
      <StageHeading>{lock.title}</StageHeading>
      <p>{lock.prompt}</p>
      <ol class="steps" aria-label="Poradie krokov">
        {lock.steps.map((_, i) => {
          const id = st.placed[i];
          return (
            <li key={i} class={`step${id ? ' right' : ''}`} data-slot={i + 1}>
              <span class="num" aria-hidden="true">
                {i + 1}.
              </span>
              <span class="txt">{id ? text(id) : <span class="muted">…</span>}</span>
            </li>
          );
        })}
      </ol>
      {!done && (
        <>
          <p class="small muted">Ťukni na krok, ktorý patrí na miesto {st.placed.length + 1}.</p>
          <div class="choices">
            {pool
              .filter((id) => !st.placed.includes(id))
              .map((id) => {
                const rejected = st.rejected.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    class={`choice lock-card${rejected ? ' rejected' : ''}${shake === id ? ' shake' : ''}${helpIds.includes(id) ? ' suggest' : ''}`}
                    data-card={id}
                    aria-disabled={rejected}
                    onClick={() => tap(id)}
                  >
                    <span>{text(id)}</span>
                  </button>
                );
              })}
          </div>
        </>
      )}
      <p class={`tip sticky-tip${msg.flag ? ' flag' : ''}`} aria-live="polite">
        {msg.text || 'Začni krokom, ktorý treba urobiť ako prvý.'}
      </p>
      {done && (
        <button type="button" class="btn" ref={doneRef} onClick={onDone}>
          Uzavrieť prípad
        </button>
      )}
    </section>
  );
}

/** "Pamätáš si?" (GDD §4): one unscored retrieval question before the brief. */
function RecallStep({ recall, options, onNext }: { recall: Recall; options: Recall['options']; onNext: () => void }) {
  const board = !__STORE__ && useBoard();
  const [picked, setPicked] = useState<string | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const right = recall.options.find((o) => o.correct);
  const ok = picked !== null && picked === right?.id;
  const pick = (id: string) => {
    if (picked !== null) return;
    setPicked(id);
    beep(id === right?.id ? 880 : 300, 0.12);
    requestAnimationFrame(() => nextRef.current?.focus());
  };
  return (
    <section class="screen recall-step">
      <StageHeading>{recall.title}</StageHeading>
      <p>{recall.question}</p>
      {board && picked === null ? (
        <BoardVote options={options} question={BOARD_TEXTS.why} attr="data-recall" onReveal={pick} />
      ) : (
      <div class="choices">
        {options.map((o, i) => (
          <button
            key={o.id}
            type="button"
            class={`choice${picked !== null && o.correct ? ' right' : ''}${picked === o.id && !o.correct ? ' wrong' : ''}`}
            data-recall={o.id}
            aria-disabled={picked !== null}
            onClick={() => pick(o.id)}
          >
            <span class="k" aria-hidden="true">
              {LETTERS[i]}
            </span>
            <span class="sr-only">{LETTERS[i]}: </span>
            <span>{o.text}</span>
          </button>
        ))}
      </div>
      )}
      <p class="tip" aria-live="polite">
        {picked === null ? (board ? '' : 'Vyber jednu možnosť. Za túto otázku sa nedávajú hviezdy.') : `${ok ? 'Správne.' : 'Tentoraz nie.'} ${recall.feedback}`}
      </p>
      {picked !== null && (
        <button type="button" class="btn" ref={nextRef} onClick={onNext}>
          {recall.button}
        </button>
      )}
    </section>
  );
}

interface DebriefInfo {
  stars: number;
  rankBefore: string;
  rankAfter: string;
}

const DEBRIEF_PAGES = ['Pravidlo', 'Stopy', 'Ak sa to už stalo', 'Stopa v príbehu'] as const;

/**
 * The closed case file, in four short pages (PSYCHOLOGY C3, GDD §4.7): the rule, the clues, "Ak sa to už stalo"
 * and the story clue with the star checklist. Stars are already saved when the first page appears.
 */
function DebriefStep(props: { c: Case; track: Track; run: CaseRun; info: DebriefInfo; help: Help; nextCase: Case | null; startPage?: number; onScene: () => void; onNext: () => void; onAgain: () => void; onList: () => void; onComplete?: (() => void) | undefined }) {
  const { c, track, run, info, help, nextCase } = props;
  // Projector mode saves nothing: no stars, rank or checklist for the class; „Ukončiť tabuľu“ replaces the case list.
  const board = !__STORE__ && useBoard();
  const [page, setPage] = useState(props.startPage ?? 0);
  const d = c.debrief;
  const found = new Set(run.found);
  const seen = d.clues.filter((x) => !x.clue || found.has(x.clue));
  const missed = d.clues.filter((x) => x.clue && !found.has(x.clue));
  const best = run.decision === bestOptionId(c.decision.options);
  const decoys = new Set(run.decoys).size;
  const last = page === DEBRIEF_PAGES.length - 1;
  return (
    <section class="screen debrief" data-page={page}>
      <StageHeading key={page}>
        Spis prípadu č. {c.number} · {DEBRIEF_PAGES[page]}
      </StageHeading>
      <div class="dots" role="img" aria-label={`Časť ${page + 1} z ${DEBRIEF_PAGES.length}`}>
        {DEBRIEF_PAGES.map((_, i) => (
          <span key={i} class={i === page ? 'c' : i < page ? 'y' : ''} />
        ))}
      </div>
      {page === 0 && (
        <>
          <div class="closed">
            <div class="closed-top">
              {!board && <Stars count={info.stars} max={maxStars(c)} big />}
              <span class="rubber" aria-hidden="true">
                UZAVRETÉ
              </span>
            </div>
            <p class="sr-only">Prípad je uzavretý.</p>
            <h3 class="rule">{d.rule}</h3>
            {d.note && <p>{d.note}</p>}
          </div>
          {!board && info.rankAfter !== info.rankBefore && (
            <p class="rank" role="status">
              {track.rank_new ?? `Nový ${track.rank_label.toLowerCase()}`}: {info.rankAfter}.
            </p>
          )}
          {!best && <p class="calm">{d.calm}</p>}
        </>
      )}
      {page === 1 && (
        <div class="closed">
          <div>
            <b>Stopy v tomto prípade</b>
            <ul>
              {seen.map((x, i) => (
                <li key={i}>
                  {x.text}
                  {x.clue && <span class="sr-only"> (nájdená)</span>}
                </li>
              ))}
            </ul>
          </div>
          {missed.length > 0 && (
            <div>
              <b>Prehliadnuté stopy</b>
              <ul>
                {missed.map((x, i) => (
                  <li key={i}>{x.text}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {page === 2 && (
        <div class="closed">
          <ol>
            {d.if_it_happened.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </div>
      )}
      {page === 3 && (
        <>
          <div class="story-clue">
            <svg viewBox="0 0 54 54" width="54" height="54" aria-hidden="true">
              <rect x="4" y="8" width="46" height="38" rx="4" fill="#fffaf0" />
              <rect x="4" y="8" width="46" height="8" fill="#ffe066" />
              <circle cx="24" cy="30" r="8" fill="none" stroke="#1f2330" stroke-width="3" />
              <path d="M30 36 L38 44" stroke="#1f2330" stroke-width="4" stroke-linecap="round" />
            </svg>
            <div>
              <b>{d.story_clue.title}</b>
              {d.story_clue.text}
            </div>
          </div>
          {!board && (
          <div>
            <b>Hviezdy</b>
            <ul class="checklist">
              {c.stars.map((r, i) => {
                const met = ruleMet(c, r, run);
                const max = r.type === 'clues' ? maxDecoysFor(c, r) : 0;
                return (
                  <li key={i} class={met ? 'met' : ''}>
                    {ruleLabel(r, c)}
                    <span class="sr-only">{met ? ' (splnené)' : ' (zatiaľ nie)'}</span>
                    {r.type === 'clues' && !met && decoys > max && (
                      <span class="muted small decoy-note" data-testid="decoy-note">
                        {decoyNote(c, decoys, max)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          )}
          {d.next_teaser && <p class="muted small">{d.next_teaser}</p>}
        </>
      )}
      <div class="row">
        {page > 0 && (
          <button type="button" class="btn alt" onClick={() => setPage(page - 1)}>
            Späť
          </button>
        )}
        {!last && (
          <button type="button" class="btn" onClick={() => setPage(page + 1)}>
            Ďalej: {DEBRIEF_PAGES[page + 1]}
          </button>
        )}
      </div>
      {last && (
        <div class="row">
          {c.arc_scene && (
            <button type="button" class="btn" onClick={props.onScene}>
              {c.arc_scene.button}
            </button>
          )}
          {!c.arc_scene && props.onComplete && (
            <button type="button" class="btn" onClick={props.onComplete}>
              {track.completion.button}
            </button>
          )}
          {nextCase && (
            <button type="button" class={c.arc_scene || props.onComplete ? 'btn alt' : 'btn'} onClick={props.onNext}>
              Ďalší prípad: {nextCase.title}
            </button>
          )}
          <button type="button" class={nextCase || c.arc_scene || props.onComplete ? 'btn alt' : 'btn'} onClick={props.onAgain}>
            Hrať znova
          </button>
          {!board && (
            <button type="button" class="btn alt" onClick={props.onList}>
              Späť na prípady
            </button>
          )}
        </div>
      )}
      {(page === 2 || last) && <HelpLine help={help} />}
    </section>
  );
}

export interface CaseViewProps {
  c: Case;
  track: Track;
  /** First-play slot of each step's key option (`firstPlaySlots` of the track, keyed by `slotKey`). */
  firstSlots?: ReadonlyMap<string, number> | undefined;
  progress: Progress;
  help: Help;
  nextCase: Case | null;
  onProgress: (p: Progress) => void;
  onNextCase: () => void;
  onAgain: () => void;
  onList: () => void;
  /** Opens the track's completion screen; offered after the arc scene once every case of the track is closed. */
  onComplete?: () => void;
  /**
   * Whether the completion screen is offered after the last case or episode. Default: every one is closed here. A
   * lesson link (src/engine/lesson.ts `completionOpen`) also offers it after the second lesson in a clean browser.
   */
  complete?: boolean;
  /** Overrides the finished-play count that seeds the answer order: 0 on a lesson link's first play (same order for the class). */
  orderPlays?: number | undefined;
  /** Set while rendering: true when leaving now would lose an unfinished run (QA F7). */
  busyRef?: { current: boolean };
}

/** Plays one case: intro, scan, decision, (verify), trust-or-trap, (lock-up), debrief. */
export function CaseView(props: CaseViewProps) {
  const { c, track } = props;
  const board = !__STORE__ && useBoard();
  const [stage, setStage] = useState<Stage>(() => firstStage(c));
  // Worked example: clues explained in the brief start as found.
  const [run, setRun] = useState<CaseRun>(() => ({ ...emptyRun(), found: [...c.scan.pre_found] }));
  const [info, setInfo] = useState<DebriefInfo | null>(null);
  const [debriefPage, setDebriefPage] = useState(0);
  // Answer order (plan package 1): seeded by the case id, the step and the finished plays counted when the case opened,
  // so it stays the same for this whole play (the debrief raises the count only for the next one).
  const [plays] = useState(() => props.orderPlays ?? timesPlayed(props.progress, c.id));
  const { firstSlots } = props;
  const order = useMemo(() => {
    const first = (step: string) => firstSlots?.get(slotKey(c.id, step));
    return {
      recall: c.recall ? displayOrder(c.recall.options, c.id, 'recall', plays, (o) => o.correct, first('recall')) : [],
      decision: displayOrder(c.decision.options, c.id, 'decision', plays, isBest, first('decision')),
      verify: c.verify ? displayOrder(c.verify.options, c.id, 'verify', plays, isBest, first('verify')) : [],
    };
  }, [c, plays, firstSlots]);
  const { busyRef } = props;
  // Offered only on the track's last case, once every case is closed (GDD §7): replaying an earlier case of a
  // completed track ends as usual.
  const isLast = track.cases[track.cases.length - 1] === c.id;
  const onComplete = props.onComplete && isLast && (props.complete ?? isTrackComplete(props.progress, track)) ? props.onComplete : undefined;
  if (busyRef) busyRef.current = inProgress(stage);
  useEffect(
    () => () => {
      if (busyRef) busyRef.current = false;
    },
    [busyRef],
  );

  const advance = (r: CaseRun = run) => {
    const next = nextStage(c, stage);
    if (next === 'debrief') {
      const stars = computeStars(c, r);
      const before = rankFor(track.ranks, trackStars(props.progress, track)).name;
      const p = recordCase(props.progress, c.id, stars);
      const after = rankFor(track.ranks, trackStars(p, track)).name;
      setInfo({ stars, rankBefore: before, rankAfter: after });
      props.onProgress(p);
      beep(1046, 0.3);
    } else {
      beep(520, 0.1);
    }
    setStage(next);
  };

  // The verify step, and a teen case's decision (school pilot review 2026-12-17), may be tried again: the run keeps the
  // first pick (stars, debrief), and the picks state holds what is shown and what was tried (`recordPick`).
  const [verifyPicks, setVerifyPicks] = useState(noPicks);
  const [decisionPicks, setDecisionPicks] = useState(noPicks);
  // Board: the clues the class found, by clue id in the order of the evidence (the text as it stands in the evidence).
  const recap = useMemo(() => (board ? foundClueTexts(c, run.found) : []), [board, c, run.found]);
  const choose = (field: 'decision' | 'verify') => (o: Option) => {
    const picks = recordPick(field === 'decision' ? decisionPicks : verifyPicks, o.id);
    if (field === 'decision') setDecisionPicks(picks);
    else setVerifyPicks(picks);
    if (run[field] === null) setRun({ ...run, [field]: picks.first });
    beep(o.outcome === 'bad' ? 160 : o.outcome === 'ok' ? 440 : 990, 0.25);
    setStage(field === 'decision' ? 'decision-result' : 'verify-result');
  };
  const chosen = (d: Decision | undefined, id: string | null) => d?.options.find((o) => o.id === id);
  // Presentation only („Spis“): the step names the scene (a room with the key art, or the desk), see stage.css.
  useEffect(() => {
    document.documentElement.dataset['stage'] = stage;
  }, [stage]);
  useEffect(
    () => () => {
      delete document.documentElement.dataset['stage'];
    },
    [],
  );
  const body = renderStage();
  const bar = <CaseProgress c={c} stage={stage} />;
  return (
    <>
      {SCENE_STAGES.has(stage) && <SceneArt theme={track.theme} />}
      {bar}
      {body}
    </>
  );

  function renderStage() {
  switch (stage) {
    case 'recall':
      return c.recall ? <RecallStep recall={c.recall} options={order.recall} onNext={() => advance()} /> : null;
    case 'intro':
      return (
        <section class="screen intro">
          <StageHeading>{c.intro.stamp ?? `Prípad č. ${c.number} · ${c.title}`}</StageHeading>
          {c.placeholder && <p class="placeholder-banner">PLACEHOLDER: tento prípad nahradí scenárista.</p>}
          {c.intro.lines.length > 2 && (
            <button type="button" class="skip-link" onClick={() => advance()}>
              Preskočiť úvod
            </button>
          )}
          <Dialogue lines={c.intro.lines} cast={track.cast} track={track.id} />
          <button type="button" class="btn" onClick={() => advance()}>
            {c.intro.button}
          </button>
        </section>
      );
    case 'scan':
      return <ScanStep c={c} run={run} setRun={setRun} onNext={() => advance()} guide={track.cast[0]} track={track.id} />;
    case 'decision':
      return <DecisionStep decision={c.decision} options={order.decision} cast={track.cast} track={track.id} done={decisionPicks.tried} retry={decisionPicks.tried.length > 0} recap={recap} onChoose={choose('decision')} />;
    case 'decision-result': {
      const o = chosen(c.decision, decisionPicks.shown);
      const button = c.decision.next_button ?? (c.verify ? 'Ďalej: ako to overiť' : (c.trust_or_trap?.start_button ?? 'Ďalej'));
      const retry = offersDecisionRetry(c, decisionPicks) ? { label: RETRY_DECISION, onRetry: () => setStage('decision') } : undefined;
      // Nothing is scored on the board, so the practice note is for solo play only.
      const note = !board && decisionPicks.tried.length > 1 ? PRACTICE_NOTE : undefined;
      return o ? <ResultStep key={o.id} option={o} button={button} onNext={() => advance()} retry={retry} note={note} /> : null;
    }
    case 'verify':
      return c.verify ? <DecisionStep decision={c.verify} options={order.verify} cast={track.cast} track={track.id} done={board ? verifyPicks.tried : undefined} recap={recap} onChoose={choose('verify')} /> : null;
    case 'verify-result': {
      const o = chosen(c.verify, verifyPicks.shown);
      if (!o) return null;
      if (o.outcome !== 'best') return <ResultStep key={o.id} option={o} button="Vybrať iný spôsob overenia" onNext={() => setStage('verify')} />;
      return <ResultStep key={o.id} option={o} button={c.verify?.next_button ?? c.trust_or_trap?.start_button ?? 'Ďalej'} onNext={() => advance()} />;
    }
    case 'trust-or-trap':
      return <TrustTrapStep c={c} run={run} setRun={setRun} onDone={() => advance()} />;
    case 'lock-up':
      return <LockUpStep c={c} run={run} setRun={setRun} onDone={() => advance()} />;
    case 'debrief':
      return info ? (
        <DebriefStep c={c} track={track} run={run} info={info} help={props.help} nextCase={props.nextCase} startPage={debriefPage} onScene={() => { setDebriefPage(3); setStage('arc-scene'); }} onNext={props.onNextCase} onAgain={props.onAgain} onList={props.onList} onComplete={onComplete} />
      ) : null;
    case 'arc-scene':
      return c.arc_scene ? (
        <section class="screen arc-step">
          <StageHeading>{c.arc_scene.stamp}</StageHeading>
          <Dialogue lines={c.arc_scene.lines} cast={track.cast} track={track.id} />
          {c.arc_scene.closing && <p class="note">{c.arc_scene.closing}</p>}
          <div class="row">
            {onComplete && (
              <button type="button" class="btn" onClick={onComplete}>
                {track.completion.button}
              </button>
            )}
            {!board && (
              <button type="button" class={onComplete ? 'btn alt' : 'btn'} onClick={props.onList}>
                Späť na prípady
              </button>
            )}
            <button type="button" class="btn alt" onClick={() => setStage('debrief')}>
              Späť na spis
            </button>
          </div>
          <HelpLine help={props.help} />
        </section>
      ) : null;
  }
  }
}

/** Steps shown in the track's room (its key art, dimmed behind the cards); the others are at the desk. */
const SCENE_STAGES: ReadonlySet<Stage> = new Set<Stage>(['recall', 'intro', 'decision', 'decision-result', 'verify', 'verify-result', 'arc-scene']);

/** The track's key art behind a scene, fixed and decorative. Loaded only when a scene step shows. */
export function SceneArt({ theme }: { theme: string }) {
  return (
    <div class="scene-art" aria-hidden="true">
      <img src={keyArtSrc(theme)} alt="" decoding="async" />
    </div>
  );
}

/**
 * The step bar above a case (UI refresh 2026-12-19): one segment per step from the intro to the debrief, which is the
 * last, lit segment; the current one is ringed, with a small „Krok n z m“ beside it. Presentation only; the steps come
 * from `progressAt`. Not shown on the recall and the arc scene, which come before and after the case.
 */
function CaseProgress({ c, stage }: { c: Case; stage: Stage }) {
  const p = progressAt(c, stage);
  if (!p) return null;
  return (
    <div class="case-progress" data-testid="case-progress">
      <span class="bar" aria-hidden="true">
        {Array.from({ length: p.of }, (_, i) => (
          <span key={i} class={i + 1 < p.at ? 'done' : i + 1 === p.at ? 'now' : ''} />
        ))}
      </span>
      <span class="step-label">
        Krok {p.at} z {p.of}
      </span>
    </div>
  );
}
