import type { ComponentChild } from 'preact';
import type { Evidence as EvidenceData, Segment } from '../content/schema.ts';

/**
 * Text with a line-break opportunity (<wbr>) after every underscore, so a long user name such as „Name_Of_Team“ wraps
 * between its parts on a narrow phone or the board, not in the middle of a word (QA 2026-12-19). The text is unchanged:
 * <wbr> adds no character and nothing for a screen reader.
 */
export function breakable(text: string): ComponentChild {
  if (!text.includes('_')) return text;
  const parts = text.split('_');
  return parts.map((p, i) => (i < parts.length - 1 ? [p, '_', <wbr key={i} />] : p));
}

/** Neutral DOM id of a tappable segment: evidence index, line, segment (the same shape for clues and decoys). */
export const segPos = (index: number, line: number, seg: number) => `${index}-${line}-${seg}`;

export type TapResult = { kind: 'clue'; id: string; hint: string } | { kind: 'decoy'; hint: string };

interface Props {
  evidence: EvidenceData;
  found: Set<string>;
  missed: Set<string>;
  onTap: (key: string, r: TapResult) => void;
  /** Unique prefix for decoy keys. */
  index: number;
}

/**
 * Clue and decoy buttons are the same element with the same attributes before a tap (no answer leak to screen readers
 * or the DOM): `aria-pressed` says "already tapped" for both, `data-seg` is a neutral position id. The result of a tap is
 * announced by the live tip.
 */
function SegmentView({ seg, segKey, pos, found, missed, onTap }: { seg: Segment; segKey: string; pos: string; found: Set<string>; missed: Set<string>; onTap: Props['onTap'] }) {
  if ('clue' in seg && seg.clue) {
    const clue = seg.clue;
    const hit = found.has(clue.id);
    return (
      <button type="button" class={`tap${hit ? ' hit' : ''}`} aria-pressed={hit} data-seg={pos} onClick={() => onTap(clue.id, { kind: 'clue', id: clue.id, hint: clue.hint })}>
        {breakable(seg.text)}
      </button>
    );
  }
  if ('decoy' in seg && seg.decoy) {
    const hint = seg.decoy;
    const miss = missed.has(segKey);
    return (
      <button type="button" class={`tap${miss ? ' miss' : ''}`} aria-pressed={miss} data-seg={pos} onClick={() => onTap(segKey, { kind: 'decoy', hint })}>
        {breakable(seg.text)}
      </button>
    );
  }
  return <span>{breakable(seg.text)}</span>;
}

/**
 * A neutral app glyph for the evidence's title bar, by kind only: a speech bubble, an envelope, a globe, a handset, a
 * person or a warning window. Deliberately generic, so it imitates no real app or brand (Red Line 1); decorative.
 */
function KindIcon({ kind }: { kind: EvidenceData['kind'] }) {
  const path =
    kind === 'email'
      ? 'M4 7h16v10H4z M4 7l8 6 8-6'
      : kind === 'webpage'
        ? 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z M4 12h16 M12 4c3 3 3 13 0 16 M12 4c-3 3-3 13 0 16'
        : kind === 'call'
          ? 'M7 4l3 4-2 2c1 2 3 4 5 5l2-2 4 3-2 3C11 19 5 13 4 7z'
          : kind === 'profile'
            ? 'M12 5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z M5 19c1-4 4-5 7-5s6 1 7 5'
            : kind === 'popup'
              ? 'M4 6h16v12H4z M4 9h16 M12 11v3 M12 16v0.5'
              : 'M5 6h14v9H10l-4 3v-3H5z';
  return (
    <span class="ev-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
        <path d={path} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  );
}

/** One artefact (chat, SMS, e-mail, profile, web page, pop-up, call transcript). Each tappable part is a button. */
export function Evidence({ evidence, found, missed, onTap, index }: Props) {
  return (
    <div class={`evidence ev-${evidence.kind}`} role="group" aria-label={evidence.aria_label}>
      <div class="evbar">
        <KindIcon kind={evidence.kind} />
        <span class="ev-name">{breakable(evidence.header)}</span>
        {/* The time and the tag move together, so on a narrow phone they wrap as one right-aligned group. */}
        <span class="ev-tail">
          {evidence.meta && <span class="ev-meta">{evidence.meta}</span>}
          {/* Plainly part of the game, never a real app (Red Line 2; redesign C). */}
          <span class="ev-sim">Simulácia</span>
        </span>
      </div>
      <div class="ev-body">
        {evidence.lines.map((line, li) => (
          <div key={li} class={`line-${line.style}`}>
            {line.speaker && <span class="speaker">{line.speaker}:</span>}
            {line.segments.map((seg, si) => (
              <SegmentView key={si} seg={seg} segKey={`d${index}-${li}-${si}`} pos={segPos(index, li, si)} found={found} missed={missed} onTap={onTap} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
