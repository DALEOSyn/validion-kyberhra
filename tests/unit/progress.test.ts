import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  clearProgress,
  emptyProgress,
  isUnlocked,
  loadProgress,
  parseProgress,
  recordCase,
  saveProgress,
  timesPlayed,
  isTrackComplete,
  startLabel,
  trackRules,
  trackStars,
  type StorageLike,
} from '../../src/engine/progress.ts';
import type { Case, Track } from '../../src/content/schema.ts';

function memory(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
const throwing: StorageLike = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('denied');
  },
};

const track = { id: 'junior', cases: ['c1', 'c2', 'c3'], ranks: [{ min_stars: 0, name: 'n' }] } as unknown as Track;

describe('progress', () => {
  it('round-trips through storage under a versioned key', () => {
    const s = memory();
    const p = recordCase(emptyProgress(), 'c1', 2);
    expect(saveProgress(p, s)).toBe(true);
    expect(s.data.has(STORAGE_KEY)).toBe(true);
    expect(loadProgress(s)).toEqual(p);
  });

  it('survives storage that throws (private mode, full disk)', () => {
    expect(loadProgress(throwing)).toEqual(emptyProgress());
    expect(saveProgress(emptyProgress(), throwing)).toBe(false);
    expect(clearProgress(throwing)).toEqual(emptyProgress());
    expect(loadProgress(null)).toEqual(emptyProgress());
  });

  it('ignores malformed or foreign data', () => {
    expect(parseProgress('not json')).toEqual(emptyProgress());
    expect(parseProgress('{"version":99,"cases":{"c1":{"stars":3,"closed":true}}}')).toEqual(emptyProgress());
    const p = parseProgress('{"version":1,"cases":{"c1":{"stars":"3","closed":"yes"},"c2":{"stars":99,"closed":true},"c3":null},"lastTrack":"evil"}');
    expect(p.cases['c1']).toEqual({ stars: 0, closed: false });
    expect(p.cases['c2']).toEqual({ stars: 4, closed: true });
    expect(p.cases['c3']).toBeUndefined();
    expect(p.lastTrack).toBeNull();
  });

  it('keeps the best stars when a case is replayed', () => {
    let p = recordCase(emptyProgress(), 'c1', 3);
    p = recordCase(p, 'c1', 1);
    expect(p.cases['c1']).toEqual({ stars: 3, closed: true, plays: 2 });
  });

  it('counts finished plays for the answer order; older saves without plays count a closed case as one play', () => {
    expect(timesPlayed(emptyProgress(), 'c1')).toBe(0);
    const old = parseProgress('{"version":1,"cases":{"c1":{"stars":2,"closed":true},"c2":{"stars":0,"closed":false}}}');
    expect(old.cases['c1']).toEqual({ stars: 2, closed: true });
    expect(timesPlayed(old, 'c1')).toBe(1);
    expect(timesPlayed(old, 'c2')).toBe(0);
    expect(timesPlayed(recordCase(old, 'c1', 1), 'c1')).toBe(2);
    expect(timesPlayed(recordCase(old, 'c3', 1), 'c3')).toBe(1);
    const p = parseProgress('{"version":1,"cases":{"a":{"stars":1,"closed":true,"plays":5},"b":{"stars":1,"closed":true,"plays":-1},"c":{"stars":1,"closed":true,"plays":"9"},"d":{"stars":1,"closed":true,"plays":2.7}}}');
    expect(p.cases['a']?.plays).toBe(5);
    expect(p.cases['b']?.plays).toBeUndefined();
    expect(p.cases['c']?.plays).toBeUndefined();
    expect(p.cases['d']?.plays).toBe(2);
  });

  it('unlocks the next case only when the previous one is closed', () => {
    let p = emptyProgress();
    expect(isUnlocked(p, track, 'c1')).toBe(true);
    expect(isUnlocked(p, track, 'c2')).toBe(false);
    p = recordCase(p, 'c1', 0);
    expect(isUnlocked(p, track, 'c2')).toBe(true);
    expect(isUnlocked(p, track, 'c3')).toBe(false);
    expect(isUnlocked(p, track, 'unknown')).toBe(false);
  });

  it('sums stars per track and clears everything', () => {
    const s = memory();
    let p = recordCase(recordCase(emptyProgress(), 'c1', 2), 'c2', 3);
    p = recordCase(p, 'other-track-case', 3);
    expect(trackStars(p, track)).toBe(5);
    saveProgress(p, s);
    expect(clearProgress(s)).toEqual(emptyProgress());
    expect(s.data.has(STORAGE_KEY)).toBe(false);
  });

  it('a track is complete when every case is closed, with any stars, and needs no storage key of its own', () => {
    let p = emptyProgress();
    expect(isTrackComplete(p, track)).toBe(false);
    p = recordCase(recordCase(p, 'c1', 0), 'c2', 3);
    expect(isTrackComplete(p, track)).toBe(false);
    p = recordCase(p, 'c3', 0);
    expect(isTrackComplete(p, track)).toBe(true);
    // derived from the saved cases only
    const s = memory();
    saveProgress(p, s);
    expect([...s.data.keys()]).toEqual([STORAGE_KEY]);
    expect(isTrackComplete(loadProgress(s), track)).toBe(true);
    // an open case, or a planned case that does not exist yet, keeps the track open
    expect(isTrackComplete({ ...p, cases: { ...p.cases, c2: { stars: 3, closed: false } } }, track)).toBe(false);
    expect(isTrackComplete(p, { ...track, planned_cases: 4 })).toBe(false);
    expect(isTrackComplete(clearProgress(s), track)).toBe(false);
  });

  it("lists the rules from the cases' debriefs in track order", () => {
    const mk = (id: string, number: number) => ({ id, number, title: `T${number}`, debrief: { rule: `Keď ${id}, tak ${number}.` } }) as unknown as Case;
    const cases = { c3: mk('c3', 3), c1: mk('c1', 1), c2: mk('c2', 2) };
    expect(trackRules(track, cases).map((r) => r.rule)).toEqual(['Keď c1, tak 1.', 'Keď c2, tak 2.', 'Keď c3, tak 3.']);
    expect(trackRules(track, { c1: mk('c1', 1) })).toHaveLength(1);
  });

  it('names the start button by what is closed and the item it opens: item 1, the next item, the list (again) when all are closed', () => {
    const start = { cast_line: 'x', open: 'Otvoriť spis č. {n}', continue: 'Pokračovať spisom č. {n}', again: 'Prejsť spisy znova' };
    const t = { cases: ['c1', 'c2', 'c3'], start };
    let p = emptyProgress();
    expect(startLabel(p, t)).toEqual({ kind: 'open', text: 'Otvoriť spis č. 1', item: 'c1' });
    // stars without a close (an unfinished save) do not count as progress
    expect(startLabel({ ...p, cases: { c1: { stars: 2, closed: false } } }, t)).toEqual({ kind: 'open', text: 'Otvoriť spis č. 1', item: 'c1' });
    p = recordCase(p, 'c1', 1);
    expect(startLabel(p, t)).toEqual({ kind: 'continue', text: 'Pokračovať spisom č. 2', item: 'c2' });
    p = recordCase(p, 'c2', 0);
    expect(startLabel(p, t)).toEqual({ kind: 'continue', text: 'Pokračovať spisom č. 3', item: 'c3' });
    p = recordCase(p, 'c3', 3);
    expect(startLabel(p, t)).toEqual({ kind: 'again', text: 'Prejsť spisy znova', item: null });
  });
});
