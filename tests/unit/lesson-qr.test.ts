import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../scripts/lib/content.ts';
import { lessonUrl, type LessonRoute } from '../../src/engine/lesson.ts';
import { qrPath } from '../../src/ui/LessonQr.tsx';

/**
 * Sceptic review 1 (2026-12-19): the teacher's QR code is decoded here from the SVG path the game draws, with an
 * independent reader (jsQR, a dev dependency only), so the test shows what a phone camera reads, not a copy of the prop.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const tracks = loadContent(resolve(ROOT, 'content')).content?.tracks ?? [];
const BASE = 'https://kyberhra.example/hra/';
const SCALE = 4;

/** Rasterises the drawn path (one `M{x} {y}h1v1h-1z` square per dark module) to RGBA, black on white, and decodes it. */
function decode(size: number, d: string): string | null {
  const squares = [...d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)];
  // the path is only those squares, nothing else
  expect(squares.map((m) => m[0]).join('')).toBe(d);
  const w = size * SCALE;
  const px = new Uint8ClampedArray(w * w * 4).fill(255);
  for (const m of squares) {
    const x0 = Number(m[1]) * SCALE;
    const y0 = Number(m[2]) * SCALE;
    for (let y = y0; y < y0 + SCALE; y++)
      for (let x = x0; x < x0 + SCALE; x++) {
        const i = (y * w + x) * 4;
        px[i] = px[i + 1] = px[i + 2] = 0;
      }
  }
  return jsQR(px, w, w, { inversionAttempts: 'dontInvert' })?.data ?? null;
}

describe('the teacher QR code decodes to exactly the class link', () => {
  const routes: LessonRoute[] = tracks.flatMap((t) => [
    ...(t.school?.lessons ?? []).map((_, i): LessonRoute => ({ kind: 'lesson', track: t.id, lesson: i + 1 })),
    ...t.cases.map((item): LessonRoute => ({ kind: 'item', track: t.id, item })),
  ]);

  it('covers every lesson, case and episode', () => {
    expect(routes.length).toBeGreaterThanOrEqual(18);
  });

  it.each(routes.map((r) => [lessonUrl(BASE, r, tracks)]))('%s', (url) => {
    const { size, d } = qrPath(url);
    // a 4-module quiet zone: nothing is drawn in the outer 4 modules
    for (const m of d.matchAll(/M(\d+) (\d+)/g)) {
      for (const v of [Number(m[1]), Number(m[2])]) {
        expect(v).toBeGreaterThanOrEqual(4);
        expect(v).toBeLessThan(size - 4);
      }
    }
    expect(decode(size, d)).toBe(url);
  });

  it('the component draws exactly that path', () => {
    const src = readFileSync(resolve(ROOT, 'src/ui/LessonQr.tsx'), 'utf8');
    expect(src).toMatch(/const \{ size, d \} = qrPath\(text\);/);
    expect(src).toMatch(/<path d=\{d\} fill="#000000" \/>/);
  });
});
