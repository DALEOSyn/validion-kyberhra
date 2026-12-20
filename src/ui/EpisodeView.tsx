import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { WallpaperId } from '../content/ids.ts';
import type { Beat, CastMember, PhoneView as PhoneViewData, ChoiceBeat, CluesBeat, Episode, Help, PasswordBeat, PinBeat, SceneBeat, SwipeBeat, TeachBeat, Track } from '../content/schema.ts';
import { checkPassword, displayOrder, nextEpisodeStage, passwordLevel, pinAttempt, slotKey, type EpisodeStage, type PasswordCheck } from '../engine/flow.ts';
import { isTrackComplete, recordCase, timesPlayed, trackStars, type Progress } from '../engine/progress.ts';
import { beatMaxDecoys, beatStarHint, episodeStars, maxStars, rankFor } from '../engine/scoring.ts';
import { Dialogue } from './CaseView.tsx';
import { Evidence, type TapResult } from './Evidence.tsx';
import { StageHeading, Stars } from './Heading.tsx';
import { HelpLine } from './Help.tsx';
import { PhoneFrame, PhoneView, WallpaperSwatch } from './Phone.tsx';
import { beep } from './sound.ts';
import { BOARD_TEXTS, BoardVote, triedMark, useBoard } from './Board.tsx';

const LETTERS = ['A', 'B', 'C', 'D'];
const NEXT = 'Ďalej';
const DEFAULT_CALM = 'Toto sa môže stať komukoľvek. Skús to inak.';

/** True when the player asked for less motion: the PIN guesses then appear at once. */
function reducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Moves focus to an element after the next paint (a button that just appeared). */
function focusSoon(ref: { current: HTMLElement | null }) {
  requestAnimationFrame(() => ref.current?.focus());
}

interface BeatProps<B extends Beat> {
  b: B;
  cast: CastMember[];
  wallpaper: WallpaperId;
  /** Ends the beat. `scored` is the star result of a scored beat (first try), undefined for a scene. */
  onDone: (scored?: boolean) => void;
  /**
   * Seeds the display order of this beat's answer options: episode id, beat step (`b<index>`), finished plays, and the
   * track's first-play key slots (`firstPlaySlots`, keyed by `slotKey`).
   */
  order: { itemId: string; step: string; plays: number; firstSlots?: ReadonlyMap<string, number> | undefined };
}

/** The options of one beat (or one teach question, `sub`) in display order, stable while the beat is shown. */
function useOrder<T>(options: readonly T[], order: BeatProps<Beat>['order'], isKey: (o: T) => boolean): T[] {
  // Callers pass a stable `isKey` (a module constant or memoised), so the order stays the same while the beat is shown.
  return useMemo(
    () => displayOrder(options, order.itemId, order.step, order.plays, isKey, order.firstSlots?.get(slotKey(order.itemId, order.step))),
    [options, order.itemId, order.step, order.plays, order.firstSlots, isKey],
  );
}

const isBestChoice = (o: ChoiceBeat['options'][number]) => o.outcome === 'best';
const isCorrect = (o: { correct: boolean }) => o.correct;

function Setting({ text }: { text?: string | undefined }) {
  return text ? <p class="scene-setting">{text}</p> : null;
}

function Phone({ b, wallpaper }: { b: { phone?: PhoneViewData | undefined }; wallpaper: WallpaperId }) {
  const v = b.phone;
  if (!v) return null;
  return (
    <PhoneFrame wallpaper={wallpaper} time={v.kind === 'lock' ? undefined : v.meta}>
      <PhoneView v={v} />
    </PhoneFrame>
  );
}

function SceneStep({ b, cast, wallpaper, onDone }: BeatProps<SceneBeat>) {
  return (
    <>
      <Setting text={b.setting} />
      <div class="beat-body">
        <Phone b={b} wallpaper={wallpaper} />
        <Dialogue lines={b.lines} cast={cast} />
      </div>
      <button type="button" class="btn" onClick={() => onDone()}>
        {NEXT}
      </button>
    </>
  );
}

/** A choice: a pick that is not best plays its result and lets the player try again; the first pick scores. */
function ChoiceStep({ b, cast, wallpaper, onDone, order }: BeatProps<ChoiceBeat>) {
  // Projector mode: the class votes, the teacher asks „Ktorá stopa rozhodla?“, then reveals (src/ui/Board.tsx).
  const board = !__STORE__ && useBoard();
  const options = useOrder(b.options, order, isBestChoice);
  const [tried, setTried] = useState<string[]>([]);
  const [shown, setShown] = useState<string | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  const opt = b.options.find((o) => o.id === shown);
  const pick = (id: string) => {
    if (shown) return;
    const o = b.options.find((x) => x.id === id);
    setTried((t) => (t.includes(id) ? t : [...t, id]));
    setShown(id);
    beep(o?.outcome === 'best' ? 880 : 300, 0.12);
    focusSoon(nextRef);
  };
  if (opt) {
    const best = opt.outcome === 'best';
    return (
      <>
        <div class="beat-body">
          <Phone b={opt} wallpaper={wallpaper} />
          <div>
            <p class="picked">
              <b>{best ? 'Dobrá voľba:' : board ? 'Voľba triedy:' : 'Tvoja voľba:'}</b> {opt.text}
            </p>
            <Dialogue lines={opt.result} cast={cast} />
          </div>
        </div>
        <p class={`calm${best ? '' : ' retry'}`} role="status">
          {best ? (tried.length === 1 ? (board ? 'Na prvý raz.' : 'Na prvý raz. To je hviezda.') : 'Teraz to sedí.') : (opt.calm ?? DEFAULT_CALM)}
        </p>
        <button
          type="button"
          class="btn"
          ref={nextRef}
          onClick={() => {
            if (best) onDone(tried[0] === opt.id);
            else {
              setShown(null);
              focusSoon(firstRef);
            }
          }}
        >
          {best ? NEXT : 'Skúsiť inak'}
        </button>
      </>
    );
  }
  return (
    <>
      <Setting text={b.setting} />
      <div class="beat-body">
        <Phone b={b} wallpaper={wallpaper} />
        {b.prompt.length > 0 && <Dialogue lines={b.prompt} cast={cast} />}
      </div>
      <p class="question">{b.question}</p>
      {board ? (
        <BoardVote options={options} question={BOARD_TEXTS.clue} attr="data-choice" done={tried} firstRef={firstRef} onReveal={pick} />
      ) : (
      <div class="choices">
        {options.map((o, i) => {
          const done = tried.includes(o.id);
          const tm = done ? triedMark(o.outcome) : null;
          return (
            <button key={o.id} type="button" class={`choice${tm ? ` ${tm.cls}` : ''}`} data-choice={o.id} aria-disabled={done} ref={i === options.findIndex((x) => !tried.includes(x.id)) ? firstRef : undefined} onClick={() => !done && pick(o.id)}>
              <span class="k" aria-hidden="true">
                {LETTERS[i]}
              </span>
              <span class="sr-only">{LETTERS[i]}: </span>
              <span>{o.text}</span>
              {tm && <span class="quiz-mark">{tm.mark}</span>}
            </button>
          );
        })}
      </div>
      )}
    </>
  );
}

/** Tap the clues in one message. The star needs `min_clues` found and few decoys, before any reveal. */
function CluesStep({ b, onDone }: BeatProps<CluesBeat>) {
  const board = !__STORE__ && useBoard();
  const [found, setFound] = useState<string[]>([]);
  const [decoys, setDecoys] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [tip, setTip] = useState<{ text: string; flag: boolean }>({ text: b.prompt, flag: false });
  const total = b.evidence.lines.reduce((n, l) => n + l.segments.filter((s) => s.clue).length, 0);
  const allIds = b.evidence.lines.flatMap((l) => l.segments.flatMap((s) => (s.clue ? [s.clue.id] : [])));
  const hints = b.evidence.lines.flatMap((l) => l.segments.flatMap((s) => (s.clue ? [s.clue.hint] : [])));
  const onTap = (key: string, r: TapResult) => {
    if (revealed) {
      if (r.kind === 'clue') setTip({ text: r.hint, flag: true });
      return;
    }
    if (r.kind === 'clue') {
      if (!found.includes(r.id)) {
        setFound([...found, r.id]);
        beep(880, 0.09);
      }
      setTip({ text: r.hint, flag: true });
    } else {
      if (!decoys.includes(key)) setDecoys([...decoys, key]);
      setTip({ text: r.hint, flag: false });
      beep(300, 0.08, 'sine');
    }
  };
  const enough = found.length >= b.min_clues;
  const shownFound = new Set(revealed ? allIds : found);
  return (
    <>
      <Setting text={b.setting} />
      <Evidence evidence={b.evidence} found={shownFound} missed={new Set(decoys)} onTap={onTap} index={0} />
      <p class="meter-line" aria-live="polite">
        Nájdené stopy: <b>{found.length}</b> z {total}
        {!enough && !revealed && ` · potrebuješ aspoň ${b.min_clues}`}
      </p>
      {!revealed && !board && (
        <p class="star-rule" data-testid="star-rule">
          {beatStarHint(b)}
        </p>
      )}
      <p class={`tip${tip.flag ? ' flag' : ''}`} aria-live="polite">
        {tip.text}
      </p>
      {revealed && (
        <ul class="clue-list" aria-label="Všetky stopy">
          {hints.map((h, k) => (
            <li key={k}>{h}</li>
          ))}
        </ul>
      )}
      <div class="row">
        {enough || revealed ? (
          <button type="button" class="btn" onClick={() => onDone(!revealed && enough && decoys.length <= beatMaxDecoys(b))}>
            {NEXT}
          </button>
        ) : (
          <button
            type="button"
            class="btn alt"
            onClick={() => {
              setRevealed(true);
              setTip({ text: 'Všetky stopy sú označené a vypísané pod správou.', flag: false });
            }}
          >
            Ukáž mi stopy
          </button>
        )}
      </div>
    </>
  );
}

/** Notifications pop up one by one on the phone: „V poriadku“ or „Pasca“. */
function SwipeStep({ b, wallpaper, onDone }: BeatProps<SwipeBeat>) {
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [answered, setAnswered] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const current = answered ? answers.length - 1 : answers.length;
  const item = b.items[current];
  if (!item) return null;
  const last = answers[current];
  const answer = (a: 'trust' | 'trap') => {
    const ok = a === item.answer;
    setAnswers([...answers, ok]);
    setAnswered(true);
    beep(ok ? 880 : 200, 0.12);
    focusSoon(nextRef);
  };
  const isLast = current >= b.items.length - 1;
  return (
    <>
      <Setting text={b.setting} />
      <div class="dots" role="img" aria-label={`Upozornenie ${current + 1} z ${b.items.length}`}>
        {b.items.map((_, i) => {
          const r = answers[i];
          return <span key={i} class={r === true ? 'y' : r === false ? 'n' : i === current ? 'c' : ''} />;
        })}
      </div>
      <div class="swipe-phone" tabIndex={-1} ref={cardRef} role="group" aria-label={`Upozornenie ${current + 1} z ${b.items.length}`}>
        <PhoneFrame wallpaper={wallpaper}>
          <div class="pv pv-notification" key={current}>
            <div class="pv-head">
              <span>{item.source}</span>
            </div>
            <p>{item.text}</p>
          </div>
        </PhoneFrame>
      </div>
      {!answered && (
        <div class="tt-btns">
          <button type="button" class="b-safe" onClick={() => answer('trust')}>
            {b.trust_label}
          </button>
          <button type="button" class="b-trap" onClick={() => answer('trap')}>
            {b.trap_label}
          </button>
        </div>
      )}
      <p class={`tip${answered && !last ? ' flag' : ''}`} aria-live="polite">
        {answered ? `${last ? 'Správne.' : 'Tentoraz nie.'} ${item.answer === 'trust' ? b.trust_label : b.trap_label}. ${item.why}` : b.prompt}
      </p>
      {answered && (
        <button
          type="button"
          class="btn"
          ref={nextRef}
          onClick={() => {
            if (isLast) onDone(answers.filter(Boolean).length >= b.min);
            else {
              setAnswered(false);
              focusSoon(cardRef);
            }
          }}
        >
          {isLast ? `${NEXT} (správne ${answers.filter(Boolean).length} z ${b.items.length})` : 'Ďalšie upozornenie'}
        </button>
      )}
    </>
  );
}

/** PIN game: pick a PIN, then the guesser tries codes on the lock screen. A weak PIN opens; pick again. */
function PinStep({ b, cast, wallpaper, onDone, order }: BeatProps<PinBeat>) {
  // The PINs are independent picks, not a sequence: they are shuffled like any answer options, the first strong PIN
  // (not in `guesses`) taking the key slot.
  const opensLock = useCallback((o: PinBeat['options'][number]) => !b.guesses.includes(o.code), [b.guesses]);
  const options = useOrder(b.options, order, opensLock);
  const [first, setFirst] = useState<string | null>(null);
  const [tried, setTried] = useState<string[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const [shownTries, setShownTries] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const firstOptRef = useRef<HTMLButtonElement>(null);
  const opt = b.options.find((o) => o.id === pick);
  const attempt = opt ? pinAttempt(b.guesses, opt.code) : null;
  const guesser = cast.find((c) => c.id === b.guesser)?.name ?? b.guesser;
  const finished = !!attempt && shownTries >= attempt.tries.length;
  // Reveals the guesses one by one. Depends only on the pick and the count: the attempt is derived from the pick here.
  useEffect(() => {
    const o = b.options.find((x) => x.id === pick);
    if (!o) return;
    const n = pinAttempt(b.guesses, o.code).tries.length;
    if (shownTries >= n) return;
    if (reducedMotion()) {
      setShownTries(n);
      return;
    }
    const t = setTimeout(() => setShownTries((k) => k + 1), 550);
    return () => clearTimeout(t);
  }, [b, pick, shownTries]);
  useEffect(() => {
    if (finished) {
      beep(attempt?.opened ? 300 : 880, 0.15);
      focusSoon(nextRef);
    }
  }, [finished]);

  if (opt && attempt) {
    const tries = attempt.tries.slice(0, shownTries);
    return (
      <>
        <div class="beat-body">
          <PhoneFrame wallpaper={wallpaper}>
            <div class={`pin-lock${finished ? (attempt.opened ? ' opened' : ' held') : ''}`} role="group" aria-label={`Zamknutá obrazovka. ${guesser} skúša PIN.`}>
              <p class="pin-title">{finished ? (attempt.opened ? 'Odomknuté' : 'Zamknuté') : `${guesser} skúša…`}</p>
              <ul class="pin-tries">
                {tries.map((code, i) => {
                  const hit = attempt.opened && i === attempt.tries.length - 1;
                  return (
                    <li key={i} class={hit ? 'hit' : 'miss'}>
                      <span class="code">{code}</span> <span>{hit ? '✓ sedí' : '✗ nesedí'}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            {finished && attempt.opened && b.weak_phone && <PhoneView v={b.weak_phone} />}
          </PhoneFrame>
          {finished && <Dialogue lines={attempt.opened ? b.weak_result : b.strong_result} cast={cast} />}
        </div>
        <p class="sr-only" aria-live="polite">
          {finished ? (attempt.opened ? 'Telefón je odomknutý.' : 'Telefón zostal zamknutý.') : ''}
        </p>
        {finished && (
          <>
            <p class={`calm${attempt.opened ? ' retry' : ''}`}>
              {attempt.opened && 'Toto sa môže stať komukoľvek. '}
              <b>{opt.code}:</b> {opt.why}
            </p>
            <button
              type="button"
              class="btn"
              ref={nextRef}
              onClick={() => {
                if (attempt.opened) {
                  setPick(null);
                  setShownTries(0);
                  focusSoon(firstOptRef);
                } else onDone(first === opt.id);
              }}
            >
              {attempt.opened ? 'Skúsiť iný PIN' : NEXT}
            </button>
          </>
        )}
      </>
    );
  }
  return (
    <>
      <Setting text={b.setting} />
      {b.prompt.length > 0 && <Dialogue lines={b.prompt} cast={cast} />}
      <p class="question">{b.question}</p>
      <div class="choices pin-options">
        {options.map((o, i) => {
          const done = tried.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              class={`choice${done ? ' wrong' : ''}`}
              data-pin={o.id}
              aria-disabled={done}
              ref={i === options.findIndex((x) => !tried.includes(x.id)) ? firstOptRef : undefined}
              onClick={() => {
                if (done) return;
                if (first === null) setFirst(o.id);
                setTried((t) => [...t, o.id]);
                setPick(o.id);
                setShownTries(0);
              }}
            >
              <span class="k" aria-hidden="true">
                {LETTERS[i]}
              </span>
              <span class="sr-only">{LETTERS[i]}: </span>
              <span>{o.label}</span>
              {done && <span class="quiz-mark">✗ Už vyskúšané</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

const METER = ['Prázdne', 'Ľahko uhádnuteľné', 'Ešte krátke', 'Ťažko uhádnuteľné'];

/** Password builder: tap words into a sentence; personal words and short sentences are weak. */
function PasswordStep({ b, cast, onDone }: BeatProps<PasswordBeat>) {
  const [picked, setPicked] = useState<string[]>([]);
  const [checks, setChecks] = useState<PasswordCheck[]>([]);
  const [msg, setMsg] = useState('');
  const doneRef = useRef<HTMLButtonElement>(null);
  const tilesRef = useRef<HTMLDivElement>(null);
  /** After a word goes back or the password is cleared, focus the first free tile (WCAG 2.4.3). */
  const focusTiles = () => requestAnimationFrame(() => tilesRef.current?.querySelector<HTMLButtonElement>('button[aria-disabled="false"]')?.focus());
  const strongCheck = checks.find((c) => c.kind === 'strong');
  const level = passwordLevel(b.tiles, picked, b.min_words);
  const word = (id: string) => b.tiles.find((t) => t.id === id)?.text ?? '';
  const check = () => {
    const c = checkPassword(b.tiles, picked, b.min_words);
    setChecks([...checks, c]);
    setMsg(c.kind === 'personal' ? c.hint : c.kind === 'short' ? b.weak_short : b.strong);
    beep(c.kind === 'strong' ? 880 : 300, 0.12);
    if (c.kind === 'strong') focusSoon(doneRef);
  };
  if (strongCheck) {
    return (
      <>
        <p class="pw-built done">
          {picked.map((id, k) => (
            <span key={id}>
              {k > 0 && <wbr />}
              {word(id)}
            </span>
          ))}
        </p>
        <p class="calm" role="status">
          {msg}
        </p>
        <Dialogue lines={b.result} cast={cast} />
        <button type="button" class="btn" ref={doneRef} onClick={() => onDone(checks[0]?.kind === 'strong')}>
          {NEXT}
        </button>
      </>
    );
  }
  return (
    <>
      <Setting text={b.setting} />
      {b.prompt.length > 0 && <Dialogue lines={b.prompt} cast={cast} />}
      <p class="question">Ťukaj na slová v poradí, v akom ich chceš mať v hesle. Ťuknutím na slovo v hesle ho vrátiš.</p>
      <div class="pw-tiles" role="group" aria-label="Slová na výber" ref={tilesRef}>
        {b.tiles.map((t) => {
          const on = picked.includes(t.id);
          return (
            <button key={t.id} type="button" class="pw-tile" data-tile={t.id} aria-pressed={on} aria-disabled={on} onClick={() => {
                if (on) return;
                setPicked([...picked, t.id]);
                setMsg('');
              }}>
              {t.text}
            </button>
          );
        })}
      </div>
      {/* On phones this part stays at the bottom of the screen while words are tapped (QA 2026-12-19); same order. */}
      <div class="pw-dock">
        <div class="pw-built" role="group" aria-label="Tvoje heslo">
          {picked.length === 0 ? (
            <span class="muted">Zatiaľ prázdne</span>
          ) : (
            picked.map((id) => (
              <button key={id} type="button" class="pw-word" aria-label={`Vrátiť slovo ${word(id)}`} onClick={() => {
                  setPicked(picked.filter((x) => x !== id));
                  setMsg('');
                  focusTiles();
                }}>
                {word(id)}
              </button>
            ))
          )}
        </div>
        <div class={`pw-meter l${level}`} role="img" aria-label={`Sila hesla: ${METER[level]}`}>
          <span />
          <span />
          <span />
          <b aria-hidden="true">{METER[level]}</b>
        </div>
        <p class={`tip${msg ? ' flag' : ''}`} aria-live="polite">
          {msg || `Sila hesla: ${METER[level]}. Aspoň ${b.min_words} slová, ktoré o tebe nikto nevie.`}
        </p>
        <div class="row">
          <button type="button" class="btn" disabled={picked.length === 0} onClick={check}>
            Skontrolovať heslo
          </button>
          {picked.length > 0 && (
            <button
              type="button"
              class="btn alt"
              onClick={() => {
                setPicked([]);
                setMsg('');
                focusTiles();
              }}
            >
              Vymazať
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** The hero teaches someone: the student asks, the player picks the hero's answer. */
function TeachStep({ b, cast, onDone, order }: BeatProps<TeachBeat>) {
  const board = !__STORE__ && useBoard();
  const [i, setI] = useState(0);
  // Each question has its own order (step `b<index>-q<question>`); "Správne je B" uses the displayed letters.
  const orders = useMemo(() => b.questions.map((qq, k) => displayOrder(qq.options, order.itemId, `${order.step}-q${k}`, order.plays, isCorrect, order.firstSlots?.get(slotKey(order.itemId, `${order.step}-q${k}`)))),
    [b, order.itemId, order.step, order.plays, order.firstSlots],
  );
  const [answers, setAnswers] = useState<(string | null)[]>(() => b.questions.map(() => null));
  const nextRef = useRef<HTMLButtonElement>(null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const q = b.questions[i];
  const options = orders[i];
  if (!q || !options) return null;
  const picked = answers[i] ?? null;
  const right = q.options.find((o) => o.correct);
  const ok = picked !== null && picked === right?.id;
  const nRight = b.questions.filter((qq, k) => qq.options.find((o) => o.correct)?.id === answers[k]).length;
  const lastQ = i === b.questions.length - 1;
  return (
    <>
      <Setting text={b.setting} />
      <p class="quiz-count" tabIndex={-1} ref={countRef}>
        Otázka {i + 1} z {b.questions.length}
      </p>
      <Dialogue key={i} lines={[{ speaker: b.student, text: q.question }]} cast={cast} />
      <p class="question">{b.question}</p>
      {board && picked === null ? (
        <BoardVote
          key={i}
          options={options}
          question={BOARD_TEXTS.why}
          attr="data-quiz-option"
          onReveal={(id) => {
            const o = options.find((x) => x.id === id);
            setAnswers((prev) => (prev[i] != null ? prev : prev.map((a, j) => (j === i ? id : a))));
            beep(o?.correct ? 880 : 300, 0.12);
            focusSoon(nextRef);
          }}
        />
      ) : (
      <div class="choices">
        {options.map((o, k) => (
          <button
            key={o.id}
            type="button"
            class={`choice${picked !== null && o.correct ? ' right' : ''}${picked === o.id && !o.correct ? ' wrong' : ''}`}
            data-quiz-option={o.id}
            aria-disabled={picked !== null}
            onClick={() => {
              if (picked !== null) return;
              setAnswers((prev) => (prev[i] != null ? prev : prev.map((a, j) => (j === i ? o.id : a))));
              beep(o.correct ? 880 : 300, 0.12);
              focusSoon(nextRef);
            }}
          >
            <span class="k" aria-hidden="true">
              {LETTERS[k]}
            </span>
            <span class="sr-only">{LETTERS[k]}: </span>
            <span>{o.text}</span>
            {picked !== null && o.correct && <span class="quiz-mark">✓ Správna odpoveď</span>}
            {picked === o.id && !o.correct && <span class="quiz-mark">{board ? '✗ Odpoveď triedy' : '✗ Tvoja odpoveď'}</span>}
          </button>
        ))}
      </div>
      )}
      <p class="tip" aria-live="polite">
        {picked === null ? (board ? '' : 'Vyber jednu odpoveď.') : `${ok ? 'Správne.' : `Tentoraz nie. Správne je ${LETTERS[options.findIndex((o) => o.correct)] ?? ''}.`} ${q.feedback}`}
      </p>
      {picked !== null && (
        <button type="button" class="btn" ref={nextRef} onClick={() => {
            if (lastQ) onDone(nRight >= b.min);
            else {
              setI(i + 1);
              // The button unmounts: keep focus on the new question (WCAG 2.4.3).
              focusSoon(countRef);
            }
          }}>
          {lastQ ? `${NEXT} (správne ${nRight} z ${b.questions.length})` : 'Ďalšia otázka'}
        </button>
      )}
    </>
  );
}

function BeatStep(props: BeatProps<Beat>) {
  const { b } = props;
  switch (b.type) {
    case 'scene':
      return <SceneStep {...props} b={b} />;
    case 'choice':
      return <ChoiceStep {...props} b={b} />;
    case 'clues':
      return <CluesStep {...props} b={b} />;
    case 'swipe':
      return <SwipeStep {...props} b={b} />;
    case 'pin':
      return <PinStep {...props} b={b} />;
    case 'password':
      return <PasswordStep {...props} b={b} />;
    case 'teach':
      return <TeachStep {...props} b={b} />;
  }
  return null;
}

interface Props {
  e: Episode;
  track: Track;
  /** First-play slot of each step's key option (`firstPlaySlots` of the track, keyed by `slotKey`). */
  firstSlots?: ReadonlyMap<string, number> | undefined;
  progress: Progress;
  help: Help;
  /** The wallpaper of the hero's phone. */
  wallpaper: WallpaperId;
  /** The next episode, when it exists and is unlocked after this one. */
  nextEpisode: Episode | null;
  onProgress: (p: Progress) => void;
  onNext: () => void;
  onAgain: () => void;
  onList: () => void;
  onComplete?: () => void;
  /**
   * Whether the completion screen is offered after the last case or episode. Default: every one is closed here. A
   * lesson link (src/engine/lesson.ts `completionOpen`) also offers it after the second lesson in a clean browser.
   */
  complete?: boolean;
  /** Overrides the finished-play count that seeds the answer order: 0 on a lesson link's first play (same order for the class). */
  orderPlays?: number | undefined;
  /** Set while rendering: true once a scored beat is done, when leaving would lose the stars (saved at the end). */
  busyRef?: { current: boolean };
}

/** Plays one „Môj prvý telefón“ episode: its beats in order, then the end card with the reward. */
export function EpisodeView(props: Props) {
  const { e, track } = props;
  const board = !__STORE__ && useBoard();
  const [stage, setStage] = useState<EpisodeStage>({ kind: 'beat', i: 0 });
  const [results, setResults] = useState<(boolean | undefined)[]>(() => e.beats.map(() => undefined));
  const [info, setInfo] = useState<{ stars: number; rankBefore: string; rankAfter: string } | null>(null);
  // Finished plays when the episode opened: seeds the answer order for this whole play (plan package 1).
  const [plays] = useState(() => props.orderPlays ?? timesPlayed(props.progress, e.id));
  const { busyRef } = props;
  if (busyRef) busyRef.current = stage.kind === 'beat' && results.some((r) => r !== undefined);
  useEffect(
    () => () => {
      if (busyRef) busyRef.current = false;
    },
    [busyRef],
  );
  const isLast = track.cases[track.cases.length - 1] === e.id;
  const onComplete = props.onComplete && isLast && (props.complete ?? isTrackComplete(props.progress, track)) ? props.onComplete : undefined;

  const finishBeat = (scored?: boolean) => {
    if (stage.kind !== 'beat') return;
    const r = results.map((x, k) => (k === stage.i && scored !== undefined ? scored : x));
    setResults(r);
    const next = nextEpisodeStage(e, stage);
    if (next.kind === 'end') {
      const stars = episodeStars(e, r);
      const before = rankFor(track.ranks, trackStars(props.progress, track)).name;
      const p = recordCase(props.progress, e.id, stars);
      const after = rankFor(track.ranks, trackStars(p, track)).name;
      setInfo({ stars, rankBefore: before, rankAfter: after });
      props.onProgress(p);
      beep(1046, 0.3);
    } else beep(520, 0.1);
    setStage(next);
  };

  if (stage.kind === 'beat') {
    const b = e.beats[stage.i];
    if (!b) return null;
    return (
      <section class="screen episode" data-beat={stage.i + 1} data-beat-type={b.type}>
        <StageHeading key={`beat-${stage.i}`}>
          {track.item_label} {e.number} · {e.day} · {b.title}
        </StageHeading>
        <div class="beat-dots" role="img" aria-label={`Krok ${stage.i + 1} z ${e.beats.length}`}>
          {e.beats.map((x, k) => (
            <span key={k} class={`${k < stage.i ? 'done' : k === stage.i ? 'now' : ''}${x.type === 'scene' ? '' : ' star'}`} />
          ))}
        </div>
        <BeatStep key={stage.i} b={b} cast={track.cast} wallpaper={props.wallpaper} onDone={finishBeat} order={{ itemId: e.id, step: `b${stage.i}`, plays, firstSlots: props.firstSlots }} />
      </section>
    );
  }

  const wpName = track.phone?.wallpapers.find((w) => w.id === e.reward.wallpaper)?.name ?? e.reward.wallpaper;
  return (
    <section class="screen" data-screen="episode-end">
      <StageHeading>
        {track.item_label} {e.number} · {e.day} · {e.title}
      </StageHeading>
      {info && !board && (
        <p class="done-line">
          Hviezdy: {info.stars} z {maxStars(e)} <Stars count={info.stars} max={maxStars(e)} big />
          {info.rankAfter !== info.rankBefore && (
            <>
              <br />
              {track.rank_new ?? `Nový ${track.rank_label.toLowerCase()}`}: <b>{info.rankAfter}</b>
            </>
          )}
        </p>
      )}
      <section class="closed reward" aria-labelledby="ep-reward-h">
        <h3 id="ep-reward-h">{track.phone?.title ?? 'Telefón'}</h3>
        <p>
          <span aria-hidden="true">✓</span> Nastavené: <b>{e.reward.item}</b>
        </p>
        <p>
          <WallpaperSwatch id={e.reward.wallpaper} /> Nová tapeta: <b>{wpName}</b>.{!board && ' Vybrať ju môžeš pri zozname dielov.'}
        </p>
      </section>
      <section class="closed" aria-labelledby="ep-rule-h">
        <h3 id="ep-rule-h">Pravidlo</h3>
        <p class="rule">{e.rule}</p>
      </section>
      <section class="closed" aria-labelledby="ep-help-h">
        <h3 id="ep-help-h">Ak sa to už stalo</h3>
        <ul>
          {e.if_it_happened.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      </section>
      {track.refrain && <p class="refrain">{track.refrain}</p>}
      <div class="row">
        {onComplete && (
          <button type="button" class="btn" onClick={onComplete}>
            {track.completion.button}
          </button>
        )}
        {props.nextEpisode && (
          <button type="button" class={onComplete ? 'btn alt' : 'btn'} onClick={props.onNext}>
            Ďalší diel: {props.nextEpisode.title}
          </button>
        )}
        {!board && (
          <button type="button" class={onComplete || props.nextEpisode ? 'btn alt' : 'btn'} onClick={props.onList}>
            Späť na diely
          </button>
        )}
        <button type="button" class="btn alt" onClick={props.onAgain}>
          Hrať znova
        </button>
      </div>
      <HelpLine help={props.help} />
    </section>
  );
}
