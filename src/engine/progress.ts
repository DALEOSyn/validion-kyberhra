/**
 * Progress: best stars per case and closed cases, per track. Lives in localStorage only (Red Line 7),
 * behind a versioned key. Every storage call is wrapped: private mode or a full disk must never break play.
 */
import { TRACK_IDS, WALLPAPER_IDS, type WallpaperId } from '../content/ids.ts';
import type { Track, TrackId, TrackItem } from '../content/schema.ts';

export const STORAGE_KEY = 'stopa.progress.v1';
const VERSION = 1;

export interface CaseProgress {
  stars: number;
  closed: boolean;
  /**
   * How many times the case or episode was played to the end. Only seeds the answer order of the next play (a replay
   * gets a new order). Optional: saves from before 2026-12-17 lack it and count as one play when closed.
   */
  plays?: number;
}

export interface Progress {
  version: 1;
  cases: Record<string, CaseProgress>;
  lastTrack: TrackId | null;
  sound: boolean;
  /** The wallpaper picked for the hero's phone („Môj prvý telefón“); null = the track's first one. */
  wallpaper: WallpaperId | null;
}

export const emptyProgress = (): Progress => ({ version: VERSION, cases: {}, lastTrack: null, sound: false, wallpaper: null });

/** Minimal storage surface, so tests can pass a fake or a throwing one. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Parses a stored value; anything unknown or malformed falls back to empty progress. */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return emptyProgress();
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return emptyProgress();
    const d = data as Record<string, unknown>;
    if (d['version'] !== VERSION) return emptyProgress();
    const out = emptyProgress();
    const cases = d['cases'];
    if (typeof cases === 'object' && cases !== null) {
      for (const [id, v] of Object.entries(cases as Record<string, unknown>)) {
        if (typeof v !== 'object' || v === null) continue;
        const cp = v as Record<string, unknown>;
        const stars = typeof cp['stars'] === 'number' && Number.isFinite(cp['stars']) ? Math.max(0, Math.min(4, Math.floor(cp['stars']))) : 0;
        const entry: CaseProgress = { stars, closed: cp['closed'] === true };
        const plays = cp['plays'];
        if (typeof plays === 'number' && Number.isFinite(plays) && plays >= 0) entry.plays = Math.min(Math.floor(plays), 1_000_000);
        out.cases[id] = entry;
      }
    }
    const last = d['lastTrack'];
    if (typeof last === 'string' && (TRACK_IDS as readonly string[]).includes(last)) out.lastTrack = last as TrackId;
    out.sound = d['sound'] === true;
    const wp = d['wallpaper'];
    if (typeof wp === 'string' && (WALLPAPER_IDS as readonly string[]).includes(wp)) out.wallpaper = wp as WallpaperId;
    return out;
  } catch {
    return emptyProgress();
  }
}

export function loadProgress(storage: StorageLike | null = defaultStorage()): Progress {
  if (!storage) return emptyProgress();
  try {
    return parseProgress(storage.getItem(STORAGE_KEY));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: Progress, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress(storage: StorageLike | null = defaultStorage()): Progress {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to do: progress simply stays in memory as empty */
  }
  return emptyProgress();
}

/** How many times a case or episode was finished: `plays` when saved, else 1 for a closed one (older saves), else 0. */
export function timesPlayed(p: Progress, caseId: string): number {
  const cp = p.cases[caseId];
  if (!cp) return 0;
  return cp.plays ?? (cp.closed ? 1 : 0);
}

/** Closes a case, keeping the best star count and counting the play. Returns a new object. */
export function recordCase(p: Progress, caseId: string, stars: number): Progress {
  const prev = p.cases[caseId];
  return { ...p, cases: { ...p.cases, [caseId]: { stars: Math.max(prev?.stars ?? 0, stars), closed: true, plays: timesPlayed(p, caseId) + 1 } } };
}

export function trackStars(p: Progress, track: Track): number {
  return track.cases.reduce((sum, id) => sum + (p.cases[id]?.stars ?? 0), 0);
}

/** The first case is always open; each next case opens when the previous one is closed. */
export function isUnlocked(p: Progress, track: Track, caseId: string): boolean {
  const i = track.cases.indexOf(caseId);
  if (i < 0) return false;
  if (i === 0) return true;
  const prevId = track.cases[i - 1];
  return prevId !== undefined && p.cases[prevId]?.closed === true;
}

/**
 * A track is complete when every planned case exists and is closed (any stars; GDD §7 badge). Derived from the saved
 * case progress, so it needs no storage key of its own.
 */
export function isTrackComplete(p: Progress, track: Track): boolean {
  if (track.cases.length === 0 || track.cases.length < (track.planned_cases ?? 0)) return false;
  return track.cases.every((id) => p.cases[id]?.closed === true);
}

/**
 * The label of the start screen's main button for a track (`start` in tracks.yaml): `open` with the first item while
 * nothing is closed, `continue` with the first item not closed yet, `again` once every listed item is closed. The game saves
 * closed items only, so „continue“ names the next item, not a half-played one. `item` is the id of item n, the one the
 * button opens; null for „again“.
 */
export function startLabel(
  p: Progress,
  track: Pick<Track, 'cases' | 'start'>,
): { kind: 'open' | 'continue' | 'again'; text: string; item: string | null } {
  const next = track.cases.findIndex((id) => p.cases[id]?.closed !== true);
  // Every listed item closed (even while more are planned): nothing new to open, so „again“ (the button opens the list).
  if (next < 0) return { kind: 'again', text: track.start.again, item: null };
  const kind = next > 0 ? 'continue' : 'open';
  return { kind, text: track.start[kind].replace('{n}', String(next + 1)), item: track.cases[next] ?? null };
}

/** The rule of a case (`debrief.rule`) or of an episode (`rule`). */
export function itemRule(item: TrackItem): string {
  return 'debrief' in item ? item.debrief.rule : item.rule;
}

/** The cases or episodes of a track in order, with their rules (each written once, in its own file). */
export function trackRules(track: Track, items: Record<string, TrackItem>): { id: string; number: number; title: string; rule: string }[] {
  return track.cases
    .map((id) => items[id])
    .filter((c): c is TrackItem => !!c)
    .map((c) => ({ id: c.id, number: c.number, title: c.title, rule: itemRule(c) }));
}
