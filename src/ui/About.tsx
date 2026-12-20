import type { About, Legal, LegalPageId } from '../content/schema.ts';
import type { Draft } from '../feedback/comment.ts';
import { StageHeading } from './Heading.tsx';
import { CommentBox, type SendState } from './CommentBox.tsx';
import { aboutLines } from '../content/about.ts';
import { LegalView } from './Legal.tsx';
import { legalVisible } from '../content/legal.ts';

/** Whether this build has „Odoslať“ (build-time constant; picks the `when_send` paragraphs of about.yaml). */
const SEND = __FEEDBACK_ENDPOINT__ !== null;
/** Build-time: show the legal pages even while placeholders remain (e2e builds only; src/content/legal.ts). */
const LEGAL_PREVIEW = __LEGAL_DRAFT_PREVIEW__;

/**
 * „O hre“, rendered from content/about.yaml: what the game is, privacy, feedback for adults, the help line.
 * The section with `comment_box: true` also shows the comment box (CommentBox.tsx; it sends a comment only when an adult presses „Odoslať“ in a build with an endpoint).
 * Addresses are plain text: no links except the comment box's mailto: (same rule as the help screen).
 * At the end, buttons open the adults' pages from content/legal.yaml (`legalOpen`). While one is open, „O hre“ stays
 * mounted but hidden, so the comment box keeps its folded or unfolded state. While legal.yaml still has a
 * `[DOPLNIŤ` placeholder, the block and the pages are not shown at all (legalVisible).
 */
export function AboutScreen({
  about,
  legal,
  legalOpen,
  onLegal,
  onClose,
  draft,
  onDraft,
  send,
}: {
  about: About;
  legal: Legal;
  legalOpen: LegalPageId | null;
  onLegal: (id: LegalPageId | null) => void;
  onClose: () => void;
  draft: Draft;
  onDraft: (d: Draft | ((prev: Draft) => Draft)) => void;
  send: SendState;
}) {
  const showLegal = legalVisible(legal, LEGAL_PREVIEW);
  const page = showLegal && legalOpen ? legal.pages.find((p) => p.id === legalOpen) : undefined;
  return (
    <>
      {page && <LegalView page={page} note={legal.note} onBack={() => onLegal(null)} />}
      <section class="screen" aria-label={about.title} data-screen="about" hidden={!!page}>
        <StageHeading level={1}>{about.title}</StageHeading>
        {about.sections.map((s) => (
          <section key={s.id} class="about-section" data-about={s.id} aria-labelledby={`about-${s.id}`}>
            <h3 id={`about-${s.id}`}>{s.heading}</h3>
            {aboutLines(s.text, SEND).map((t, i) => (
              <p key={i}>{t}</p>
            ))}
            {s.address && (
              <p class="about-address">
                <span class="sr-only">Adresa: </span>
                {s.address}
              </p>
            )}
            {s.address_note && <p class="small">{s.address_note}</p>}
            {s.comment_box && <CommentBox version={__APP_VERSION__} draft={draft} onDraft={onDraft} send={send} />}
          </section>
        ))}
        {showLegal && (
          <section class="about-section" data-about="pravne" aria-labelledby="about-pravne">
            <h3 id="about-pravne">{legal.heading}</h3>
            <ul class="legal-links">
              {legal.pages.map((p) => (
                <li key={p.id}>
                  <button type="button" class="btn alt" data-legal-open={p.id} onClick={() => onLegal(p.id)}>
                    {p.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p class="note">{about.help_line}</p>
        <button type="button" class="btn" onClick={onClose}>
          Späť do hry
        </button>
      </section>
    </>
  );
}
