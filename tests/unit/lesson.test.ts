import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../scripts/lib/content.ts';
import { canOpen, completionOpen, gameBase, isOwnLessonUrl, itemCode, lessonHash, lessonUrl, parseLessonHash, routeItems, routeStart, schoolIssues, type LessonRoute } from '../../src/engine/lesson.ts';
import { emptyProgress, recordCase } from '../../src/engine/progress.ts';
import type { Track } from '../../src/content/schema.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const loaded = loadContent(resolve(ROOT, 'content'));
const tracks = loaded.content?.tracks ?? [];
const byId = (id: string) => {
  const t = tracks.find((x) => x.id === id);
  if (!t) throw new Error(id);
  return t;
};
const junior = byId('junior');
const teen = byId('teen');
const telefon = byId('telefon');

describe('lesson links: parsing', () => {
  it('reads every lesson of every track, and back to the same hash', () => {
    expect(loaded.errors).toEqual([]);
    for (const t of tracks) {
      expect(t.school, t.id).toBeDefined();
      t.school?.lessons.forEach((_, i) => {
        const r: LessonRoute = { kind: 'lesson', track: t.id, lesson: i + 1 };
        const h = lessonHash(r, tracks);
        expect(h).toBe(`#hodina=${t.school?.link}-${i + 1}`);
        expect(parseLessonHash(h, tracks)).toEqual(r);
      });
    }
  });

  it('names the lessons as in docs/ucitel/PLAN-*.md: lesson 1 = items 1–2, lesson 2 = items 3–4', () => {
    for (const t of tracks) {
      expect(routeItems({ kind: 'lesson', track: t.id, lesson: 1 }, tracks)).toEqual(t.cases.slice(0, 2));
      expect(routeItems({ kind: 'lesson', track: t.id, lesson: 2 }, tracks)).toEqual(t.cases.slice(2, 4));
    }
    expect(parseLessonHash('#hodina=stopa-2', tracks)).toEqual({ kind: 'lesson', track: 'junior', lesson: 2 });
    expect(parseLessonHash('#hodina=ozvena-1', tracks)).toEqual({ kind: 'lesson', track: 'teen', lesson: 1 });
    expect(parseLessonHash('#hodina=telefon-2', tracks)).toEqual({ kind: 'lesson', track: 'telefon', lesson: 2 });
    expect(routeStart({ kind: 'lesson', track: 'junior', lesson: 2 }, tracks)).toBe('j3-zamok-na-ucte');
  });

  it('reads one case (#pripad=) and one episode (#diel=) by the short code', () => {
    expect(parseLessonHash('#pripad=j3', tracks)).toEqual({ kind: 'item', track: 'junior', item: 'j3-zamok-na-ucte' });
    expect(parseLessonHash('#pripad=t4', tracks)).toEqual({ kind: 'item', track: 'teen', item: 't4-nove-cislo' });
    expect(parseLessonHash('#diel=d2', tracks)).toEqual({ kind: 'item', track: 'telefon', item: 'd2-krystaly-zadarmo' });
    for (const t of tracks)
      for (const id of t.cases) {
        const r: LessonRoute = { kind: 'item', track: t.id, item: id };
        expect(parseLessonHash(lessonHash(r, tracks), tracks)).toEqual(r);
      }
    expect(itemCode('j3-zamok-na-ucte')).toBe('j3');
  });

  it('is calm about case and spaces, and accepts an encoded hash', () => {
    expect(parseLessonHash('#Hodina=STOPA-2', tracks)).toEqual({ kind: 'lesson', track: 'junior', lesson: 2 });
    expect(parseLessonHash('#pripad%3Dj1', tracks)).toEqual({ kind: 'item', track: 'junior', item: 'j1-drak-zadarmo' });
  });

  it('gives null for anything unknown: the start screen opens', () => {
    for (const h of [
      '',
      '#',
      '#hodina=stopa-3',
      '#hodina=stopa-0',
      '#hodina=stopa',
      '#hodina=junior-1',
      '#hodina=nic-1',
      '#pripad=j9',
      '#pripad=d1', // an episode is a „diel“
      '#diel=j1',
      '#pripad=j1&trieda=5a',
      '#pripad=j1?skola=x',
      '#hodina=stopa-1&ziak=1',
      '#trieda=5a',
      '#/pripad/j1',
      'pripad=j1',
      '#pripad=j1#x',
      '#pripad=%E0%A4%A',
      '#pripad=<script>',
    ])
      expect(parseLessonHash(h, tracks), h).toBeNull();
  });
});

describe('lesson links: the address (Red Lines 3 and 7)', () => {
  const origin = 'https://hra.validion.example';
  const base = gameBase({ origin, pathname: '/validko/' });

  it('is the game address plus the hash, nothing else', () => {
    expect(base).toBe('https://hra.validion.example/validko/');
    const url = lessonUrl(base, { kind: 'lesson', track: 'junior', lesson: 2 }, tracks);
    expect(url).toBe('https://hra.validion.example/validko/#hodina=stopa-2');
    expect(isOwnLessonUrl(url, base, origin, tracks)).toBe(true);
    for (const t of tracks)
      for (const id of t.cases) expect(isOwnLessonUrl(lessonUrl(base, { kind: 'item', track: t.id, item: id }, tracks), base, origin, tracks)).toBe(true);
  });

  it('rejects any other address, extra parameters or unknown hashes', () => {
    const bad = [
      'https://inde.example/validko/#hodina=stopa-2',
      'https://hra.validion.example.evil.example/validko/#hodina=stopa-2',
      'https://hra.validion.example/validko/?trieda=5a#hodina=stopa-2',
      'https://hra.validion.example/validko/#hodina=stopa-2&trieda=5a',
      'https://hra.validion.example/validko/#hodina=stopa-9',
      'https://hra.validion.example/validko/#pripad=j3-zamok-na-ucte', // only the short form
      'https://hra.validion.example/validko/',
      'https://hra.validion.example/validko/inde#hodina=stopa-2',
    ];
    for (const u of bad) expect(isOwnLessonUrl(u, base, origin, tracks), u).toBe(false);
    // the base itself must be on the origin and carry no query or hash
    expect(isOwnLessonUrl('https://inde.example/#hodina=stopa-2', 'https://inde.example/', origin, tracks)).toBe(false);
    expect(isOwnLessonUrl(`${base}?x=1#hodina=stopa-2`, `${base}?x=1`, origin, tracks)).toBe(false);
    expect(isOwnLessonUrl(`${base}#hodina=stopa-2`, base, '', tracks)).toBe(false);
  });
});

describe('lesson links: unlocking and completion in memory only', () => {
  const lesson2: LessonRoute = { kind: 'lesson', track: 'junior', lesson: 2 };

  it('opens the lesson cases on a clean device, and nothing else', () => {
    const p = emptyProgress();
    expect(canOpen(p, junior, 'j3-zamok-na-ucte', null, tracks)).toBe(false);
    expect(canOpen(p, junior, 'j3-zamok-na-ucte', lesson2, tracks)).toBe(true);
    expect(canOpen(p, junior, 'j4-kriciaca-obrazovka', lesson2, tracks)).toBe(true);
    expect(canOpen(p, junior, 'j2-kod-pre-kamarata', lesson2, tracks)).toBe(false);
    expect(canOpen(p, junior, 'j1-drak-zadarmo', lesson2, tracks)).toBe(true); // the first case is always open
    // a link for one track opens nothing on another
    expect(canOpen(p, teen, 't3-bez-signalu', lesson2, tracks)).toBe(false);
    // the saved progress still unlocks as usual
    const p2 = recordCase(p, 'j1-drak-zadarmo', 2);
    expect(canOpen(p2, junior, 'j2-kod-pre-kamarata', null, tracks)).toBe(true);
  });

  it('offers the completion screen after lesson 2 once its cases are closed here, without touching earlier ones', () => {
    let p = emptyProgress();
    expect(completionOpen(p, junior, lesson2, tracks)).toBe(false);
    p = recordCase(p, 'j3-zamok-na-ucte', 3);
    expect(completionOpen(p, junior, lesson2, tracks)).toBe(false);
    p = recordCase(p, 'j4-kriciaca-obrazovka', 1);
    expect(completionOpen(p, junior, lesson2, tracks)).toBe(true);
    expect(Object.keys(p.cases).sort()).toEqual(['j3-zamok-na-ucte', 'j4-kriciaca-obrazovka']);
    // without the link, or with lesson 1 or a single case, only a really complete track counts
    expect(completionOpen(p, junior, null, tracks)).toBe(false);
    expect(completionOpen(p, junior, { kind: 'lesson', track: 'junior', lesson: 1 }, tracks)).toBe(false);
    expect(completionOpen(p, junior, { kind: 'item', track: 'junior', item: 'j4-kriciaca-obrazovka' }, tracks)).toBe(false);
    expect(completionOpen(p, teen, lesson2, tracks)).toBe(false);
    for (const id of junior.cases) p = recordCase(p, id, 1);
    expect(completionOpen(p, junior, null, tracks)).toBe(true);
  });

  it('works for the episodes track too', () => {
    let p = emptyProgress();
    const r: LessonRoute = { kind: 'lesson', track: 'telefon', lesson: 2 };
    expect(canOpen(p, telefon, 'd3-nezname-cislo', r, tracks)).toBe(true);
    p = recordCase(recordCase(p, 'd3-nezname-cislo', 2), 'd4-babka', 2);
    expect(completionOpen(p, telefon, r, tracks)).toBe(true);
  });
});

describe('lesson links: content checks', () => {
  it('passes for the shipped tracks', () => {
    expect(schoolIssues(tracks)).toEqual([]);
  });

  it('flags lessons that skip, repeat or reorder cases, a shared link name and a shared short code', () => {
    const t = (over: Partial<Track>): Track => ({ ...junior, ...over });
    const school = junior.school;
    if (!school) throw new Error('junior has no school block');
    expect(schoolIssues([t({ school: { ...school, lessons: [['j1-drak-zadarmo'], ['j3-zamok-na-ucte', 'j4-kriciaca-obrazovka']] } })])).toHaveLength(1);
    expect(schoolIssues([t({ school: { ...school, lessons: [['j2-kod-pre-kamarata', 'j1-drak-zadarmo'], ['j3-zamok-na-ucte', 'j4-kriciaca-obrazovka']] } })])).toHaveLength(1);
    expect(schoolIssues([junior, t({ id: 'teen', cases: ['x1-a'], school: { ...school, lessons: [['x1-a']] } })])).toEqual([expect.stringContaining('school.link „stopa“')]);
    expect(schoolIssues([t({ cases: ['j1-a', 'j1-b'], school: undefined })])).toEqual([expect.stringContaining('share the link code „j1“')]);
  });
});

describe('lesson links: no class, school, teacher or pupil anywhere (Red Line 7)', () => {
  it('the link code reads only location.hash, and only through parseLessonHash', () => {
    const app = readFileSync(resolve(ROOT, 'src/app.tsx'), 'utf8');
    const lesson = readFileSync(resolve(ROOT, 'src/engine/lesson.ts'), 'utf8');
    const teacher = readFileSync(resolve(ROOT, 'src/ui/TeacherScreen.tsx'), 'utf8');
    for (const src of [app, lesson, teacher]) {
      expect(src).not.toMatch(/location\.search/);
      expect(src).not.toMatch(/URLSearchParams|localStorage|sessionStorage|fetch\(|sendBeacon|XMLHttpRequest/);
    }
    // the teacher screen builds the link only from the game's own address and the route
    expect(teacher).toMatch(/const url = lessonUrl\(base, route, tracks\);/);
    expect(teacher).toMatch(/const own = isOwnLessonUrl\(url, base, location\.origin, tracks\);/);
  });

  it('the QR code is drawn only after isOwnLessonUrl and only with that url', () => {
    const teacher = readFileSync(resolve(ROOT, 'src/ui/TeacherScreen.tsx'), 'utf8');
    expect(teacher).toMatch(/\{own && qrOpen && Qr && \(/);
    expect(teacher.match(/<Qr /g)).toHaveLength(1);
    expect(teacher).toMatch(/<Qr text=\{url\} /);
    // made here in the browser: the encoder module, no QR web service
    const qr = readFileSync(resolve(ROOT, 'src/ui/LessonQr.tsx'), 'utf8');
    expect(qr).toMatch(/from 'uqr'/);
    expect(qr).not.toMatch(/https?:\/\//);
  });
});

describe('projector mode links (#tabula=, „Spustiť na tabuli“)', () => {
  it('reads a lesson, a case or an episode under the one key, and writes the same hash back', () => {
    expect(parseLessonHash('#tabula=stopa-1', tracks)).toEqual({ kind: 'lesson', track: 'junior', lesson: 1, board: true });
    expect(parseLessonHash('#tabula=ozvena-2', tracks)).toEqual({ kind: 'lesson', track: 'teen', lesson: 2, board: true });
    expect(parseLessonHash('#tabula=j3', tracks)).toEqual({ kind: 'item', track: 'junior', item: 'j3-zamok-na-ucte', board: true });
    expect(parseLessonHash('#tabula=t4', tracks)).toEqual({ kind: 'item', track: 'teen', item: 't4-nove-cislo', board: true });
    expect(parseLessonHash('#tabula=d2', tracks)).toEqual({ kind: 'item', track: 'telefon', item: 'd2-krystaly-zadarmo', board: true });
    for (const t of tracks) {
      t.school?.lessons.forEach((_, i) => {
        const r: LessonRoute = { kind: 'lesson', track: t.id, lesson: i + 1, board: true };
        expect(lessonHash(r, tracks)).toBe(`#tabula=${t.school?.link}-${i + 1}`);
        expect(parseLessonHash(lessonHash(r, tracks), tracks)).toEqual(r);
      });
      for (const id of t.cases) {
        const r: LessonRoute = { kind: 'item', track: t.id, item: id, board: true };
        expect(lessonHash(r, tracks)).toBe(`#tabula=${itemCode(id)}`);
        expect(parseLessonHash(lessonHash(r, tracks), tracks)).toEqual(r);
      }
    }
  });

  it('a plain lesson link is never a projector link, and the other way round', () => {
    expect(parseLessonHash('#hodina=stopa-1', tracks)?.board).toBeUndefined();
    expect(parseLessonHash('#pripad=j1', tracks)?.board).toBeUndefined();
    expect(routeItems({ kind: 'lesson', track: 'junior', lesson: 2, board: true }, tracks)).toEqual(['j3-zamok-na-ucte', 'j4-kriciaca-obrazovka']);
  });

  it('is calm about case and the full id, which canonicalise to the short form', () => {
    const r = parseLessonHash('#Tabula=J1-Drak-Zadarmo', tracks);
    expect(r).toEqual({ kind: 'item', track: 'junior', item: 'j1-drak-zadarmo', board: true });
    if (r) expect(lessonHash(r, tracks)).toBe('#tabula=j1');
    expect(parseLessonHash('#tabula%3Dstopa-2', tracks)).toEqual({ kind: 'lesson', track: 'junior', lesson: 2, board: true });
  });

  it('reads nothing else: no second key, flag, class or session (Red Line 7)', () => {
    for (const h of [
      '#tabula',
      '#tabula=',
      '#tabula=stopa',
      '#tabula=stopa-3',
      '#tabula=stopa-0',
      '#tabula=junior-1',
      '#tabula=j9',
      '#tabula=1',
      '#hodina=stopa-1&tabula',
      '#tabula=stopa-1&trieda=5a',
      '#tabula=stopa-1&tabula=stopa-2',
      '#tabula=j1?x=1',
      '#tabula=j1#x',
      '#tabula=1&hodina=stopa-1',
      '#tabula=<script>',
    ])
      expect(parseLessonHash(h, tracks), h).toBeNull();
  });

  it('is never put into the class QR code: the board is the teacher’s own screen', () => {
    const origin = 'https://hra.validion.example';
    const base = gameBase({ origin, pathname: '/validko/' });
    expect(isOwnLessonUrl(`${base}#tabula=stopa-1`, base, origin, tracks)).toBe(false);
    expect(isOwnLessonUrl(`${base}#hodina=stopa-1`, base, origin, tracks)).toBe(true);
  });

  it('short codes stay unique across cases and episodes, as #tabula= reads both', () => {
    const t = (over: Partial<Track>): Track => ({ ...junior, school: undefined, ...over });
    expect(schoolIssues([t({ cases: ['j1-a'] }), t({ id: 'telefon', kind: 'episodes', cases: ['j1-b'] })])).toEqual([expect.stringContaining('share the link code „j1“')]);
  });

  it('projector mode never saves: app.tsx guards saveProgress and passes a no-op for finished plays', () => {
    const app = readFileSync(resolve(ROOT, 'src/app.tsx'), 'utf8');
    expect(app).toMatch(/if \(!boardRef\.current\) saveProgress\(p\);/);
    expect(app).toMatch(/onProgress=\{board \? noSave : played\(screen\.caseId\)\}/);
    expect(app.match(/saveProgress\(/g)).toHaveLength(1);
  });
});
