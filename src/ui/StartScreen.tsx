import type { Ref } from 'preact';
import type { Track, TrackId } from '../content/schema.ts';
import type { Progress } from '../engine/progress.ts';

/**
 * Neutral start screen that frames the tracks equally (PSYCHOLOGY finding 3). Each track card carries its own
 * theme tokens (data-theme), so the teen card looks like Ozvena and not like part of the junior club. The home
 * track comes first in content/tracks.yaml and carries a `start_here` pill (design review P0-3).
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
  return (
    <section class="screen">
      {/* An eyebrow line, not a heading: the h1 comes first in the outline (QA F18). */}
      <p class="stamp">{title}</p>
      <h1 class="logo">Vyber si trasu</h1>
      <p class="note">Na internete sa skrývajú falošné ponuky, ukradnuté účty a nastražené odkazy. Vyber si trasu.</p>
      {unknownLink && (
        <p class="muted" data-testid="unknown-link">
          Tento odkaz hra nepozná. Vyber si trasu tu.
        </p>
      )}
      <div class="tracks">
        {tracks.map((t) => {
          const closed = t.cases.filter((id) => progress.cases[id]?.closed).length;
          const total = Math.max(t.planned_cases ?? 0, t.cases.length);
          return (
            <button key={t.id} type="button" class={`track-card track-${t.theme}`} data-theme={t.theme} data-track={t.id} onClick={() => onPick(t.id)}>
              {/* The hidden full stop makes a screen reader pause between the pill and the title (QA 2026-12-12). */}
              {t.start_here && (
                <span class="small track-start">
                  {t.start_here}
                  <span class="sr-only">.</span>
                </span>
              )}
              <span class="name">{t.title}</span>
              <span class="small track-age">{t.age}</span>
              <span>{t.tagline}</span>
              <span class="small track-progress">
                {t.kind === 'episodes' ? 'Prejdené' : 'Uzavreté'}: {closed}/{total}
              </span>
            </button>
          );
        })}
        {/* The free fourth place next to the tracks: a quieter button, not a track card (design review 2026-12-17). */}
        {onTeacher && (
          <div class="teacher-slot">
            <button type="button" class="btn alt" ref={teacherRef} data-teacher-open onClick={onTeacher}>
              Pre učiteľov
            </button>
            <span class="small muted">Odkaz alebo QR kód na hodinu</span>
          </div>
        )}
      </div>
      <p class="muted small">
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
    </section>
  );
}
