import { encode } from 'uqr';

/**
 * The QR code as one SVG path: `size` modules square (quiet zone of 4 modules, the QR standard, included), one
 * `M{x} {y}h1v1h-1z` square per dark module, error correction M. Pure; tests/unit/lesson-qr.test.ts decodes this
 * path with a QR reader and checks that it reads back as exactly the link.
 */
export function qrPath(text: string): { size: number; d: string } {
  const qr = encode(text, { ecc: 'M', border: 4 });
  let d = '';
  qr.data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return { size: qr.size, d };
}

/**
 * The teacher's QR code (Roman, 2026-12-19): made here in the browser by `uqr` (MIT, no dependencies, no network), drawn
 * as one SVG path. Loaded on demand from TeacherScreen, so the encoder is not in the start bundle. The caller passes
 * only a link that `isOwnLessonUrl` accepted (the game's own address and a lesson hash, Red Line 3). `data-qr-text` is
 * the text given to the encoder (for the e2e test); what the drawn modules decode to is checked in the unit test.
 */
export function LessonQr({ text, label }: { text: string; label: string }) {
  const { size, d } = qrPath(text);
  return (
    <svg class="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-qr-text={text} shape-rendering="crispEdges">
      <rect width={size} height={size} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}
