import { useRef, useState } from 'preact/hooks';
import type { Help, Track, TrackItem } from '../content/schema.ts';
import { trackRules } from '../engine/progress.ts';
import { StageHeading } from './Heading.tsx';
import { HelpLine } from './Help.tsx';
import { Recap } from './Recap.tsx';

interface Props {
  track: Track;
  cases: Record<string, TrackItem>;
  help: Help;
  onList: () => void;
}

/**
 * The end of a track (GDD §7): the final card, the badge for finishing every case, the track's rules, a short
 * „Ak sa to už stalo“ pointer and the help line. No totals of mistakes, no ranking. Reached after the arc scene of the
 * last case and reopenable from the track screen. With a `recap` in the track, the button „Opakovanie (2 minúty)“
 * swaps the card for the optional recap (src/ui/Recap.tsx) and back; nothing of it is saved.
 */
export function CompletionScreen({ track, cases, help, onList }: Props) {
  const done = track.completion;
  const rules = trackRules(track, cases);
  /** The recap is open; `opens` counts opens on this screen (in memory only) so a second open has another order. */
  const [recapOpen, setRecapOpen] = useState(false);
  const [opens, setOpens] = useState(0);
  const recapBtn = useRef<HTMLButtonElement>(null);
  if (recapOpen && track.recap) {
    return (
      <Recap
        track={track}
        items={cases}
        opens={opens - 1}
        onLeave={() => {
          setRecapOpen(false);
          // Back on the card: focus returns to the button that opened the recap (WCAG 2.4.3).
          requestAnimationFrame(() => recapBtn.current?.focus());
        }}
      />
    );
  }
  return (
    <section class="screen completion" data-screen="completion">
      <StageHeading>{done.stamp}</StageHeading>
      <p class="done-line">{done.done}</p>
      <div class="badge-card">
        <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" data-badge={track.theme === 'teen' ? 'mic' : track.theme === 'telefon' ? 'phone' : 'lens'}>
          <path class="ribbon" d="M20 4 L32 22 L44 4 Z" />
          <circle class="medal" cx="32" cy="38" r="22" />
          {track.theme === 'teen' ? (
            <>
              <rect class="mark" x="27" y="25" width="10" height="16" rx="5" />
              <path class="mark-line" d="M23 36 a9 9 0 0 0 18 0 M32 45 L32 51 M27 51 L37 51" />
            </>
          ) : track.theme === 'telefon' ? (
            <>
              <rect class="mark-line" x="24" y="24" width="16" height="27" rx="3" />
              <path class="mark-line" d="M30 46 L34 46" />
            </>
          ) : (
            <>
              <circle class="mark-line" cx="30" cy="36" r="8" />
              <path class="mark-line thick" d="M36 42 L43 49" />
            </>
          )}
        </svg>
        <div>
          <h3 class="badge-name">{done.badge}</h3>
          {done.badge_note && <p>{done.badge_note}</p>}
        </div>
      </div>
      <p class="note">{done.card}</p>
      <section class="closed" aria-labelledby="done-rules-h">
        <h3 id="done-rules-h">{done.rules_title}</h3>
        <ol class="done-rules">
          {rules.map((r) => (
            <li key={r.id} data-rule={r.id}>
              <span class="muted small">
                {track.item_label} č. {r.number}: {r.title}
                <span class="sr-only">. </span>
              </span>
              <span class="rule">{r.rule}</span>
            </li>
          ))}
        </ol>
      </section>
      <section class="closed" aria-labelledby="done-help-h">
        <h3 id="done-help-h">Ak sa to už stalo</h3>
        <p>{done.if_it_happened}</p>
      </section>
      <div class="row">
        {track.recap && (
          <button
            type="button"
            class="btn alt"
            ref={recapBtn}
            data-recap-open
            onClick={() => {
              setOpens(opens + 1);
              setRecapOpen(true);
            }}
          >
            {track.recap.button}
          </button>
        )}
        <button type="button" class="btn" onClick={onList}>
          {track.kind === 'episodes' ? 'Späť na diely' : 'Späť na prípady'}
        </button>
      </div>
      {track.refrain && <p class="refrain">{track.refrain}</p>}
      <HelpLine help={help} />
    </section>
  );
}
