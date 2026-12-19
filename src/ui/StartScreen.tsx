import type { Ref } from 'preact';
import { useState } from 'preact/hooks';
import type { Track, TrackId } from '../content/schema.ts';
import type { Progress } from '../engine/progress.ts';
import { ART_BASE, keyArtSrc, portraitSrc } from './Avatar.tsx';

/** The age range of a track's age line („odporúčame 9 – 11 rokov, …“ gives „9 – 11“); null when it has none. */
export function ageRange(age: string): string | null {
  const m = /(\d+)\s*[–-]\s*(\d+)/.exec(age);
  return m ? `${m[1]} – ${m[2]}` : null;
}
const range = (t: Track) => ageRange(t.age);

/**
 * Start screen („Spis“, direction C): a hero of the selected track (its key art, tagline, title, intro, age and the
 * drawn cast) over a shelf of the three tracks. Tapping a shelf card selects it and changes the hero; the main button
 * opens the selected track, and tapping the selected card again opens it too. Nothing is saved by selecting: the
 * hero starts on the last track played (`lastTrack`), else on the first track (the home track with „Začni tu“).
 * Each card still carries its own theme tokens (data-theme), so the tracks stay framed equally (PSYCHOLOGY finding 3).
 */
export function StartScreen({
  title,
  tracks,
  progress,
  onPick,
  pilot = null,
  onTeacher,
  teacherRef,
  unknownLink = false,
}: {
  title: string;
  tracks: Track[];
  progress: Progress;
  onPick: (id: TrackId) => void;
  pilot?: string | null;
  /** Opens „Pre učiteľov“ (behind the parental gate); left out in the store build. */
  onTeacher?: (() => void) | undefined;
  teacherRef?: Ref<HTMLButtonElement>;
  /** The page was opened with a lesson link the game does not know: one calm line, then the usual start screen. */
  unknownLink?: boolean;
}) {
  const first = tracks.find((t) => t.id === progress.lastTrack) ?? tracks[0];
  const [selId, setSelId] = useState<TrackId | undefined>(first?.id);
  const sel = tracks.find((t) => t.id === selId) ?? first;
  if (!sel) return null;
  const closedIn = (t: Track) => t.cases.filter((id) => progress.cases[id]?.closed).length;
  // „Začni tu“ only on a first visit (no track opened yet) and only while the home track is the one selected, so it
  // never points a teen who picked another card back to the 9–11 track (psych review 2026-12-19).
  const fresh = progress.lastTrack === null && Object.keys(progress.cases).length === 0;
  const cast = sel.cast.filter((m) => portraitSrc(sel.id, m.id));
  return (
    <section class="screen start" data-hero={sel.theme}>
      {/* The hero art: the selected track's key art over its base colour, decorative (the copy says what it is). */}
      <div class="start-art" data-theme={sel.theme} aria-hidden="true">
        <img key={sel.id} src={keyArtSrc(sel.theme)} alt="" decoding="async" />
      </div>
      <img class="start-logo" src={`${ART_BASE}logo/validko-horizontal.svg`} alt={title} width={300} height={84} />
      <div class="start-copy" data-theme={sel.theme}>
        <h1 class="start-eyebrow" id="start-h">
          Vyber si trasu
        </h1>
        <p class="start-lede">Na internete sa skrývajú falošné ponuky, ukradnuté účty a nastražené odkazy.</p>
        <p class="start-kick">
          <i aria-hidden="true" />
          {sel.tagline}
        </p>
        <h2 class="start-title">{sel.title}</h2>
        <p class="start-intro">{sel.intro}</p>
        <div class="start-row">
          <button type="button" class="btn start-go" data-track-start={sel.id} onClick={() => onPick(sel.id)}>
            {closedIn(sel) > 0 ? 'Pokračovať' : 'Začať'}
            <span class="sr-only">: {sel.title}</span>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
              <path d="M4 2l10 6-10 6z" fill="currentColor" />
            </svg>
          </button>
          <span class="start-age">{sel.age}</span>
        </div>
        {unknownLink && (
          <p class="start-unknown" data-testid="unknown-link">
            Tento odkaz hra nepozná. Vyber si trasu tu.
          </p>
        )}
      </div>
      {cast.length > 0 && (
        <p class="start-cast" data-theme={sel.theme}>
          <span class="faces" aria-hidden="true">
            {cast.map((m) => (
              <img key={m.id} src={portraitSrc(sel.id, m.id) ?? ''} alt="" loading="lazy" decoding="async" width={52} height={52} />
            ))}
          </span>
          <span>{cast.map((m) => m.name).join(', ')}</span>
        </p>
      )}
      <div class="start-shelf">
        <div class="tracks" role="group" aria-labelledby="start-h">
          {tracks.map((t) => {
            const closed = closedIn(t);
            const total = Math.max(t.planned_cases ?? 0, t.cases.length);
            const on = t.id === sel.id;
            return (
              <button
                key={t.id}
                type="button"
                class={`track-card track-${t.theme}`}
                data-theme={t.theme}
                data-track={t.id}
                aria-pressed={on}
                onClick={() => (on ? onPick(t.id) : setSelId(t.id))}
              >
                {/* The hidden full stop makes a screen reader pause between the pill and the title (QA 2026-12-12). */}
                {t.start_here && fresh && t.id === sel.id && (
                  <span class="small track-start">
                    {t.start_here}
                    <span class="sr-only">.</span>
                  </span>
                )}
                <span class="thumb" aria-hidden="true">
                  <img src={keyArtSrc(t.theme)} alt="" loading="lazy" decoding="async" width={320} height={180} />
                  {/* The age as a short chip on every size; the full line below is what a screen reader hears. */}
                  {range(t) && <span class="age-chip">{range(t)}</span>}
                </span>
                <span class="label">
                  <span class="name">{t.title}</span>
                  <span class="small track-age">{t.age}</span>
                  <span class="small track-progress">
                    {t.kind === 'episodes' ? 'Prejdené' : 'Uzavreté'}: {closed}/{total}
                  </span>
                </span>
                <span class="tick" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      <div class="start-more">
        {/* The free place next to the tracks: a quieter button, not a track card (design review 2026-12-17). */}
        {onTeacher && (
          <div class="teacher-slot">
            <button type="button" class="btn alt" ref={teacherRef} data-teacher-open onClick={onTeacher}>
              Pre učiteľov
            </button>
            <span class="small">Odkaz alebo QR kód na hodinu</span>
          </div>
        )}
        <p class="small">
          Hra o tebe nič neodosiela. Postup sa ukladá len v tomto prehliadači.
          {/* Only in a build with „Odoslať“ (VITE_FEEDBACK_ENDPOINT). */}
          {__FEEDBACK_ENDPOINT__ !== null && ' Pripomienku môže odoslať len dospelý v časti „O hre“.'}
        </p>
        {/* A calm pilot label, driven by PILOT in src/config.ts. */}
        {pilot && (
          <p class="pilot-label small" data-testid="pilot-label">
            {pilot}
          </p>
        )}
      </div>
    </section>
  );
}
