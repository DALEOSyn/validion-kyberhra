import { useRef, useState } from 'preact/hooks';
import type { Track, TrackItem } from '../content/schema.ts';
import { isTrackComplete, isUnlocked, trackStars, type Progress } from '../engine/progress.ts';
import { maxStars, rankFor } from '../engine/scoring.ts';
import { StageHeading, Stars } from './Heading.tsx';
import type { WallpaperId } from '../content/ids.ts';
import { PhoneFrame, WallpaperSwatch } from './Phone.tsx';
import { keyArtSrc } from './Avatar.tsx';

interface Props {
  track: Track;
  cases: Record<string, TrackItem>;
  progress: Progress;
  onOpen: (caseId: string) => void;
  /** Whether a case opens: by the saved progress, or by this session's lesson link (src/engine/lesson.ts). Default: progress only. */
  canOpen?: (caseId: string) => boolean;
  /** Opens the completion screen (shown only when every case is closed). */
  onCompletion: () => void;
  onReset: () => void;
  onBack: () => void;
  /** Episodes tracks: picks the wallpaper of the hero's phone. */
  onWallpaper?: (id: WallpaperId) => void;
}

/** The wallpaper the phone shows: the picked one when it is unlocked, else the track's first. */
export function currentWallpaper(track: Track, items: Record<string, TrackItem>, progress: Progress): WallpaperId | null {
  const first = track.phone?.wallpapers[0]?.id;
  if (!first) return null;
  const pickedOk = progress.wallpaper && unlockedWallpapers(track, items, progress).includes(progress.wallpaper);
  return pickedOk ? progress.wallpaper : first;
}

/** The first wallpaper, plus each one a watched episode unlocked. */
export function unlockedWallpapers(track: Track, items: Record<string, TrackItem>, progress: Progress): WallpaperId[] {
  const out: WallpaperId[] = [];
  const first = track.phone?.wallpapers[0]?.id;
  if (first) out.push(first);
  for (const id of track.cases) {
    const it = items[id];
    if (it && 'reward' in it && progress.cases[id]?.closed && !out.includes(it.reward.wallpaper)) out.push(it.reward.wallpaper);
  }
  return out;
}

/** „Kubov telefón“: the setup checklist (one line per episode) and the wallpaper picker. */
function PhonePanel({ track, items, progress, onWallpaper }: { track: Track; items: Record<string, TrackItem>; progress: Progress; onWallpaper?: ((id: WallpaperId) => void) | undefined }) {
  const ph = track.phone;
  const wp = currentWallpaper(track, items, progress);
  if (!ph || !wp) return null;
  const open = unlockedWallpapers(track, items, progress);
  const lines = track.cases.map((id) => items[id]).filter((it): it is Extract<TrackItem, { reward: unknown }> => !!it && 'reward' in it);
  const ready = lines.length > 0 && lines.every((it) => progress.cases[it.id]?.closed);
  return (
    <section class="phone-panel" aria-labelledby="phone-panel-h" data-testid="phone-panel">
      <PhoneFrame wallpaper={wp}>
        <div class="pv pv-lock">
          <p class="pv-time" aria-hidden="true">
            {lines.filter((it) => progress.cases[it.id]?.closed).length}/{lines.length}
          </p>
          <p class="pv-date">{ph.title}</p>
        </div>
      </PhoneFrame>
      <div class="phone-side">
        <h3 id="phone-panel-h">{ph.checklist_title}</h3>
        <ul class="setup-list">
          {lines.map((it) => {
            const done = progress.cases[it.id]?.closed === true;
            return (
              <li key={it.id} class={done ? 'done' : ''} data-setup={it.id}>
                <span aria-hidden="true">{done ? '✓' : '○'}</span> {it.reward.item}
                <span class="sr-only">{done ? ', hotovo' : ', ešte nie'}</span>
              </li>
            );
          })}
        </ul>
        {ready && <p class="ready">{ph.ready}</p>}
        <fieldset class="wp-pick">
          <legend>{ph.wallpaper_title}</legend>
          {ph.wallpapers.map((w) => {
            const can = open.includes(w.id);
            return (
              <label key={w.id} class={can ? '' : 'locked'}>
                <input type="radio" name="wallpaper" value={w.id} checked={wp === w.id} disabled={!can} onChange={() => onWallpaper?.(w.id)} />
                <WallpaperSwatch id={w.id} /> {w.name}
                {!can && <span class="muted small"> (zamknutá)</span>}
              </label>
            );
          })}
        </fieldset>
      </div>
    </section>
  );
}

export function TrackScreen({ track, cases, progress, onOpen, canOpen, onCompletion, onReset, onBack, onWallpaper }: Props) {
  const [confirm, setConfirm] = useState(false);
  const [resetMsg, setResetMsg] = useState('');
  const resetBtn = useRef<HTMLButtonElement>(null);
  const total = trackStars(progress, track);
  const rank = rankFor(track.ranks, total);
  const planned = Math.max(track.planned_cases ?? 0, track.cases.length);
  const complete = isTrackComplete(progress, track);
  return (
    <section class="screen track-screen">
      {/* The track's room as a banner (its key art, decorative), with the title and intro on the hero base colour. */}
      <header class="track-hero">
        <span class="track-hero-art" aria-hidden="true">
          <img src={keyArtSrc(track.theme)} alt="" decoding="async" />
        </span>
        <div class="track-hero-copy">
          {/* The tagline is an eyebrow, the title the page's h1 and the focus target (h1 before any h2; QA 2026-12-19). */}
          <p class="stamp">{track.tagline}</p>
          <StageHeading level={1} cls="logo">
            {track.title}
          </StageHeading>
          {track.placeholder && <p class="placeholder-banner">PLACEHOLDER: príbeh tejto trasy ešte len vzniká.</p>}
          <p class="note">{track.intro}</p>
          <p class="rank">
            {track.rank_label}: {rank.name} · hviezdy spolu: {total}
          </p>
        </div>
      </header>
      {complete && (
        <div class="track-done" data-testid="track-done">
          <p>
            <b>{track.completion.badge}</b> · {track.completion.done}
          </p>
          <button type="button" class="btn" onClick={onCompletion}>
            {track.completion.button}
          </button>
        </div>
      )}
      {track.phone && <PhonePanel track={track} items={cases} progress={progress} onWallpaper={onWallpaper} />}
      <ul class="cases">
        {Array.from({ length: planned }, (_, i) => {
          const id = track.cases[i];
          const c = id ? cases[id] : undefined;
          if (!c || !id) {
            return (
              <li key={`planned-${i}`}>
                <button type="button" class="case-card locked" aria-disabled="true">
                  <span class="num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span class="name">
                    {track.item_label} č. {i + 1}
                  </span>
                  <span class="status">Pribudne v ďalšej verzii.</span>
                </button>
              </li>
            );
          }
          const open = canOpen ? canOpen(id) : isUnlocked(progress, track, id);
          const cp = progress.cases[id];
          return (
            <li key={id}>
              {/* Locked cases stay focusable (aria-disabled), so keyboard users hear why they are locked (QA F12). */}
              <button type="button" class={`case-card${open ? '' : ' locked'}`} aria-disabled={!open} data-case={id} onClick={() => open && onOpen(id)}>
                <span class="num" aria-hidden="true">
                  {c.number}
                </span>
                <span class="name">
                  {track.item_label} č. {c.number}: {c.title}
                  {'day' in c && <span class="day"> · {c.day}</span>}
                </span>
                <span>{c.summary}</span>
                {cp?.closed ? (
                  <span class="status">
                    {track.kind === 'episodes' ? 'Prejdený' : 'Uzavretý'} · <Stars count={cp.stars} max={maxStars(c)} />
                  </span>
                ) : (
                  <span class="status">{open ? (track.kind === 'episodes' ? 'Pripravený' : 'Otvorený spis') : track.kind === 'episodes' ? 'Zamknutý. Najprv pozri predchádzajúci diel.' : 'Zamknutý. Najprv uzavri predchádzajúci prípad.'}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div class="row track-tools">
        <button type="button" class="btn alt" onClick={onBack}>
          Zmeniť trasu
        </button>
        {!confirm ? (
          <button type="button" class="btn alt" ref={resetBtn} onClick={() => setConfirm(true)}>
            Vymazať postup
          </button>
        ) : (
          <>
            <span>Naozaj vymazať všetky hviezdy na všetkých trasách?</span>
            <button
              type="button"
              class="btn danger"
              onClick={() => {
                onReset();
                setConfirm(false);
                setResetMsg('Postup je vymazaný.');
                // The confirm buttons unmount: keep focus in place (QA F10).
                requestAnimationFrame(() => resetBtn.current?.focus());
              }}
            >
              Áno, vymazať
            </button>
            <button
              type="button"
              class="btn alt"
              onClick={() => {
                setConfirm(false);
                requestAnimationFrame(() => resetBtn.current?.focus());
              }}
            >
              Nie
            </button>
          </>
        )}
      </div>
      <p class="muted small reset-msg" aria-live="polite">
        {resetMsg}
      </p>
    </section>
  );
}
