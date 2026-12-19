import { encode } from 'uqr';

/**
 * The teacher's QR code (Roman, 2026-12-19): made here in the browser by `uqr` (MIT, no dependencies, no network), drawn
 * as one SVG path. Loaded on demand from TeacherScreen, so the encoder is not in the start bundle. The caller passes
 * only a link that `isOwnLessonUrl` accepted (the game's own address and a lesson hash, Red Line 3). The encoded text
 * is on `data-qr-text` for the tests and readable in the label.
 */
export function LessonQr({ text, label }: { text: string; label: string }) {
  // Quiet zone of 4 modules (the QR standard), error correction M.
  const qr = encode(text, { ecc: 'M', border: 4 });
  let d = '';
  qr.data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg class="qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={label} data-qr-text={text} shape-rendering="crispEdges">
      <rect width={qr.size} height={qr.size} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}
