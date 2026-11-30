import type { LegalPage } from '../content/schema.ts';
import { aboutLines } from '../content/about.ts';
import { StageHeading } from './Heading.tsx';

/** Whether this build has „Odoslať“ (build-time constant; picks the `when_send` paragraphs, as on „O hre“). */
const SEND = __FEEDBACK_ENDPOINT__ !== null;

/** The label of the button that goes back from a legal page to „O hre“ (Escape does the same). */
export const LEGAL_BACK = 'Späť na „O hre“';

/**
 * One page for adults from content/legal.yaml (privacy notice, imprint, accessibility statement), opened from „O hre“.
 * Plain text only: addresses are never links (no links except the comment box's mailto:). A back button sits at the
 * top and at the bottom; browser Back and Escape do the same (src/app.tsx).
 */
export function LegalView({ page, note, onBack }: { page: LegalPage; note: string; onBack: () => void }) {
  return (
    <section class="screen legal" aria-label={page.title} data-screen="legal" data-legal={page.id}>
      <StageHeading>{page.title}</StageHeading>
      <button type="button" class="btn alt legal-back-top" data-legal-back="top" onClick={onBack}>
        {LEGAL_BACK}
      </button>
      <p class="small muted legal-updated">{page.updated}</p>
      <p class="small legal-note">{note}</p>
      {page.intro && <p>{page.intro}</p>}
      {page.sections.map((s) => (
        <section key={s.id} class="about-section" data-legal-section={s.id} aria-labelledby={`legal-${page.id}-${s.id}`}>
          <h3 id={`legal-${page.id}-${s.id}`}>{s.heading}</h3>
          {aboutLines(s.text, SEND).map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          {s.address && (
            <p class="about-address">
              <span class="sr-only">Adresa: </span>
              {s.address}
            </p>
          )}
        </section>
      ))}
      <button type="button" class="btn" data-legal-back="bottom" onClick={onBack}>
        {LEGAL_BACK}
      </button>
    </section>
  );
}
