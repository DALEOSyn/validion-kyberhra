import type { Case, Help, Track } from '../content/schema.ts';
import { trackRules } from '../engine/progress.ts';
import { StageHeading } from './Heading.tsx';
import { HelpLine } from './Help.tsx';

interface Props {
  track: Track;
  cases: Record<string, Case>;
  help: Help;
  onList: () => void;
}

/**
 * The end of a track (GDD §7): the final card, the badge for finishing every case, the track's rules, a short
 * „Ak sa to už stalo“ pointer and the help line. No totals of mistakes, no ranking. Reached after the arc scene of the
 * last case and reopenable from the track screen.
 */
export function CompletionScreen({ track, cases, help, onList }: Props) {
  const done = track.completion;
  const rules = trackRules(track, cases);
  return (
    <section class="screen completion" data-screen="completion">
      <StageHeading>{done.stamp}</StageHeading>
      <div class="badge-card">
        <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
          <path class="ribbon" d="M20 4 L32 22 L44 4 Z" />
          <circle class="medal" cx="32" cy="38" r="22" />
          <circle class="rim" cx="32" cy="38" r="16" />
          <path d="M32 27 L35 35 L43 35 L37 40 L39 48 L32 43 L25 48 L27 40 L21 35 L29 35 Z" class="star" />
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
                Prípad č. {r.number}: {r.title}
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
        <button type="button" class="btn" onClick={onList}>
          Späť na prípady
        </button>
      </div>
      <HelpLine help={help} />
    </section>
  );
}
