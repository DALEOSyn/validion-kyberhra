/**
 * Lesson links (Roman, 2026-12-19; docs/CONTENT_SCHEMA.md §15). A teacher opens a lesson or one case on any device
 * with a hash route, so the second lesson works in a clean browser:
 *
 *   #hodina=stopa-2   a lesson of a track (`school.link` and the lesson number, tracks.yaml)
 *   #pripad=j3        one case (the id's first part, as in the feedback form's case list)
 *   #diel=d2          one episode of „Môj prvý telefón“
 *   #tabula=stopa-1   projector mode („Spustiť na tabuli“, Roman 2026-12-19) for a lesson (`stopa-1`), one case (`j3`)
 *                     or one episode (`d2`); the same value as above, under one key, so the strict one-key form stays
 *
 * Nothing else is ever read from the address: no class, school, teacher or pupil (Red Line 7). A link unlocks its
 * cases in memory for this page session only; it never writes progress, so the home progress stays as it was and the
 * badge and the certificate count only cases really closed on this device. Pure, unit-tested in tests/unit/lesson.test.ts.
 */
import type { Track, TrackId } from '../content/schema.ts';
import { isTrackComplete, isUnlocked, type Progress } from './progress.ts';

/** `board: true` is projector mode („Spustiť na tabuli“): the same lesson or item, shown for the class on the board. */
export type LessonRoute = ({ kind: 'lesson'; track: TrackId; lesson: number } | { kind: 'item'; track: TrackId; item: string }) & { board?: true };

/** The short code of a case or episode in a link: the part of its id before the first dash (`j3-zamok-na-ucte` → `j3`). */
export function itemCode(id: string): string {
  return id.split('-')[0] ?? id;
}

/** A whole hash a link may have: one key, `=`, lowercase letters, digits and dashes. Nothing else. */
const HASH = /^#(hodina|pripad|diel|tabula)=([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** Reads a hash (`location.hash`). Unknown keys, ids or extra parameters give null: the game opens its start screen. */
export function parseLessonHash(hash: string, tracks: readonly Track[]): LessonRoute | null {
  let h: string;
  try {
    h = decodeURIComponent(hash).trim().toLowerCase();
  } catch {
    return null;
  }
  const m = HASH.exec(h);
  if (!m) return null;
  const key = m[1];
  const value = m[2] ?? '';
  const board = key === 'tabula';
  const lm = /^([a-z]+)-([1-9])$/.exec(value);
  if (key === 'hodina' || (board && lm)) {
    if (!lm) return null;
    const t = tracks.find((x) => x.school?.link === lm[1]);
    const n = Number(lm[2]);
    if (!t?.school || n > t.school.lessons.length) return null;
    return board ? { kind: 'lesson', track: t.id, lesson: n, board } : { kind: 'lesson', track: t.id, lesson: n };
  }
  for (const t of tracks) {
    // #pripad= reads only cases, #diel= only episodes; #tabula= reads both (short codes are unique across kinds, schoolIssues)
    if (!board && (t.kind === 'episodes') !== (key === 'diel')) continue;
    const id = t.cases.find((c) => itemCode(c) === value || c === value);
    if (id) return board ? { kind: 'item', track: t.id, item: id, board } : { kind: 'item', track: t.id, item: id };
  }
  return null;
}

/** The hash of a route, the one form `parseLessonHash` reads back. */
export function lessonHash(route: LessonRoute, tracks: readonly Track[]): string {
  const t = tracks.find((x) => x.id === route.track);
  if (!t) throw new Error(`lessonHash: no track ${route.track}`);
  if (route.kind === 'lesson') {
    if (!t.school) throw new Error(`lessonHash: track ${t.id} has no school block`);
    return `#${route.board ? 'tabula' : 'hodina'}=${t.school.link}-${route.lesson}`;
  }
  return `#${route.board ? 'tabula' : t.kind === 'episodes' ? 'diel' : 'pripad'}=${itemCode(route.item)}`;
}

/** The game's own address without query or hash (`location.origin + location.pathname`). */
export function gameBase(loc: { origin: string; pathname: string }): string {
  return loc.origin + loc.pathname;
}

/** The full link for the class: the game's own address plus the route's hash. Nothing else is added. */
export function lessonUrl(base: string, route: LessonRoute, tracks: readonly Track[]): string {
  return base + lessonHash(route, tracks);
}

/**
 * Red Line 3 for the teacher's QR code: the encoded text must be the game's own address (`base`, starting with the
 * page's origin) followed by a hash that names a real lesson, case or episode, and nothing else. A projector link
 * (`#tabula=`) is for the teacher's own screen, never for the class's QR code.
 */
export function isOwnLessonUrl(url: string, base: string, origin: string, tracks: readonly Track[]): boolean {
  if (!origin || !base.startsWith(origin + '/') || base.includes('?') || base.includes('#')) return false;
  if (!url.startsWith(base)) return false;
  const rest = url.slice(base.length);
  const route = parseLessonHash(rest, tracks);
  return route !== null && !route.board && lessonHash(route, tracks) === rest;
}

/** The cases or episodes a route opens, in track order. */
export function routeItems(route: LessonRoute, tracks: readonly Track[]): string[] {
  if (route.kind === 'item') return [route.item];
  const t = tracks.find((x) => x.id === route.track);
  return [...(t?.school?.lessons[route.lesson - 1] ?? [])];
}

/** The case or episode a route starts with. */
export function routeStart(route: LessonRoute, tracks: readonly Track[]): string | undefined {
  return routeItems(route, tracks)[0];
}

/** Whether a case can be opened: unlocked by the saved progress, or opened by this session's link. */
export function canOpen(p: Progress, track: Track, id: string, route: LessonRoute | null, tracks: readonly Track[]): boolean {
  if (isUnlocked(p, track, id)) return true;
  return route !== null && route.track === track.id && routeItems(route, tracks).includes(id);
}

/**
 * Whether the completion screen is offered. Always when every case is closed on this device. With a lesson link, also
 * when the lesson holds the track's last case and every case of the lesson is closed here, so the second lesson ends
 * with its finale in a clean browser. That is for this session only: the track screen's badge line, the start card
 * counts and the stored progress still count only real closes.
 */
export function completionOpen(p: Progress, track: Track, route: LessonRoute | null, tracks: readonly Track[]): boolean {
  if (isTrackComplete(p, track)) return true;
  if (!route || route.kind !== 'lesson' || route.track !== track.id) return false;
  const items = routeItems(route, tracks);
  const last = track.cases[track.cases.length - 1];
  return !!last && items.includes(last) && items.every((id) => p.cases[id]?.closed === true);
}

/**
 * Problems with the tracks' school blocks (content validation): every lesson link unique, lessons cover the track in
 * order, and every short code unique across all tracks (cases and episodes alike, as `#tabula=` reads both).
 */
export function schoolIssues(tracks: readonly Track[]): string[] {
  const out: string[] = [];
  const links = new Set<string>();
  const codes = new Map<string, string>();
  for (const t of tracks) {
    for (const id of t.cases) {
      const key = itemCode(id);
      const other = codes.get(key);
      if (other) out.push(`track ${t.id}: ${id} and ${other} share the link code „${itemCode(id)}“`);
      codes.set(key, id);
    }
    if (!t.school) continue;
    if (links.has(t.school.link)) out.push(`track ${t.id}: school.link „${t.school.link}“ is used by another track`);
    links.add(t.school.link);
    const flat = t.school.lessons.flat();
    if (flat.join(' ') !== t.cases.join(' ')) out.push(`track ${t.id}: school.lessons must list every case of the track once, in track order`);
  }
  return out;
}
