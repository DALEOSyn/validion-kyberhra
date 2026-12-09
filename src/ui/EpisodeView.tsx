import { useEffect, useRef, useState } from 'preact/hooks';
import type { Episode, EpisodeArtefact, Help, Track } from '../content/schema.ts';
import { isTrackComplete, recordCase, trackStars, type Progress } from '../engine/progress.ts';
import { episodeStars, rankFor } from '../engine/scoring.ts';
import { nextEpisodeStage, type EpisodeStage } from '../engine/flow.ts';
import { Dialogue } from './CaseView.tsx';
import { StageHeading, Stars } from './Heading.tsx';
import { HelpLine } from './Help.tsx';
import { beep } from './sound.ts';

const LETTERS = ['A', 'B', 'C', 'D'];

function Artefact({ a }: { a: EpisodeArtefact }) {
  return (
    <figure class="episode-artefact" aria-label={a.aria_label} data-artefact={a.kind}>
      <div class="artefact-head">
        <span>{a.header}</span>
        {a.meta && <span class="meta">{a.meta}</span>}
      </div>
      {a.lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </figure>
  );
}

interface Props {
  e: Episode;
  track: Track;
  progress: Progress;
  help: Help;
  /** The next episode, when it exists and is unlocked after this one. */
  nextEpisode: Episode | null;
  onProgress: (p: Progress) => void;
  onNext: () => void;
  onAgain: () => void;
  onList: () => void;
  onComplete?: () => void;
  /** Set while rendering: true during the quiz, when leaving would lose the answers (stars are saved at the end). */
  busyRef?: { current: boolean };
}

/** Plays one „Môj prvý telefón“ episode: the scenes, the „Bezpečnostný detektív“ quiz, then the end card. */
export function EpisodeView(props: Props) {
  const { e, track } = props;
  const [stage, setStage] = useState<EpisodeStage>({ kind: 'scene', i: 0 });
  const [answers, setAnswers] = useState<(string | null)[]>(() => e.quiz.questions.map(() => null));
  const [info, setInfo] = useState<{ stars: number; rankBefore: string; rankAfter: string } | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const { busyRef } = props;
  if (busyRef) busyRef.current = stage.kind === 'quiz';
  useEffect(
    () => () => {
      if (busyRef) busyRef.current = false;
    },
    [busyRef],
  );
  const isLast = track.cases[track.cases.length - 1] === e.id;
  const onComplete = props.onComplete && isLast && isTrackComplete(props.progress, track) ? props.onComplete : undefined;

  const advance = () => {
    const next = nextEpisodeStage(e, stage);
    if (next.kind === 'end' && stage.kind !== 'end') {
      const stars = episodeStars(e, answers);
      const before = rankFor(track.ranks, trackStars(props.progress, track)).name;
      const p = recordCase(props.progress, e.id, stars);
      const after = rankFor(track.ranks, trackStars(p, track)).name;
      setInfo({ stars, rankBefore: before, rankAfter: after });
      props.onProgress(p);
      beep(1046, 0.3);
    } else {
      beep(520, 0.1);
    }
    setStage(next);
  };

  if (stage.kind === 'scene') {
    const sc = e.scenes[stage.i];
    if (!sc) return null;
    const lastScene = stage.i === e.scenes.length - 1;
    return (
      <section class="screen" data-episode-scene={stage.i + 1}>
        <StageHeading key={`scene-${stage.i}`}>
          {track.item_label} {e.number} · Scéna {stage.i + 1}: {sc.title}
        </StageHeading>
        {sc.setting && <p class="scene-setting">{sc.setting}</p>}
        {sc.artefact && <Artefact a={sc.artefact} />}
        <Dialogue lines={sc.lines} cast={track.cast} />
        <div class="row">
          <button type="button" class="btn" onClick={advance}>
            {lastScene ? 'Ďalej: kvíz' : 'Ďalšia scéna'}
          </button>
          {stage.i > 0 && (
            <button type="button" class="btn alt" onClick={() => setStage({ kind: 'scene', i: stage.i - 1 })}>
              Predchádzajúca scéna
            </button>
          )}
        </div>
      </section>
    );
  }

  if (stage.kind === 'quiz') {
    const q = e.quiz.questions[stage.i];
    if (!q) return null;
    const picked = answers[stage.i] ?? null;
    const right = q.options.find((o) => o.correct);
    const ok = picked !== null && picked === right?.id;
    const pick = (id: string) => {
      if (picked !== null) return;
      const at = stage.i;
      // Functional update: two taps in one frame can never replace the first answer (sceptic 8).
      setAnswers((prev) => (prev[at] != null ? prev : prev.map((a, i) => (i === at ? id : a))));
      beep(id === right?.id ? 880 : 300, 0.12);
      requestAnimationFrame(() => nextRef.current?.focus());
    };
    const lastQ = stage.i === e.quiz.questions.length - 1;
    return (
      <section class="screen" data-quiz={stage.i + 1}>
        <StageHeading key={`quiz-${stage.i}`}>{e.quiz.title}</StageHeading>
        <p class="quiz-count">
          Otázka {stage.i + 1} z {e.quiz.questions.length}
        </p>
        <p>{q.question}</p>
        <div class="choices">
          {q.options.map((o, i) => (
            <button
              key={o.id}
              type="button"
              class={`choice${picked !== null && o.correct ? ' right' : ''}${picked === o.id && !o.correct ? ' wrong' : ''}`}
              data-quiz-option={o.id}
              aria-disabled={picked !== null}
              onClick={() => pick(o.id)}
            >
              <span class="k" aria-hidden="true">
                {LETTERS[i]}
              </span>
              <span>{o.text}</span>
              {/* Not by colour alone (WCAG 1.4.1, QA 3): a visible mark on the right answer and on a wrong pick. */}
              {picked !== null && o.correct && <span class="quiz-mark">✓ Správna odpoveď</span>}
              {picked === o.id && !o.correct && <span class="quiz-mark">✗ Tvoja odpoveď</span>}
            </button>
          ))}
        </div>
        <p class="tip" aria-live="polite">
          {picked === null ? 'Vyber jednu možnosť.' : `${ok ? 'Správne.' : `Tentoraz nie. Správne je ${LETTERS[q.options.findIndex((o) => o.correct)] ?? ''}.`} ${q.feedback}`}
        </p>
        {picked !== null && (
          <button type="button" class="btn" ref={nextRef} onClick={advance}>
            {lastQ ? 'Ukázať výsledok' : e.quiz.button}
          </button>
        )}
      </section>
    );
  }

  return (
    <section class="screen" data-screen="episode-end">
      <StageHeading>
        {track.item_label} {e.number} · {e.title}
      </StageHeading>
      {info && (
        <p class="done-line">
          Správne odpovede: {info.stars} z {e.quiz.questions.length} <Stars count={info.stars} max={e.quiz.questions.length} big />
          {info.rankAfter !== info.rankBefore && (
            <>
              <br />
              {track.rank_new ?? `Nový ${track.rank_label.toLowerCase()}`}: <b>{info.rankAfter}</b>
            </>
          )}
        </p>
      )}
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
        <button type="button" class={onComplete || props.nextEpisode ? 'btn alt' : 'btn'} onClick={props.onList}>
          Späť na diely
        </button>
        <button type="button" class="btn alt" onClick={props.onAgain}>
          Pozrieť znova
        </button>
      </div>
      <HelpLine help={props.help} />
    </section>
  );
}
