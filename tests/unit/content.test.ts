import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { aboutLines } from '../../src/content/about.ts';
import { aboutIssues, adultOptionIssues, syncIssues, caseIssues, completionIssues, episodeIssues, helpIssues, loadContent, optionLengthWarnings, trackIssues } from '../../scripts/lib/content.ts';
import { AboutFileSchema, CaseSchema, ChoiceBeatSchema, EpisodeSchema, PinBeatSchema, HelpEntrySchema, QuizQuestionSchema, RecallSchema, TrackSchema } from '../../src/content/schema.ts';

const CONTENT = resolve(import.meta.dirname, '../../content');
const res = loadContent(CONTENT);

describe('content/', () => {
  it('validates against the schema with no cross-reference errors', () => {
    expect(res.errors).toEqual([]);
    expect(res.content).not.toBeNull();
  });

  it('has the three tracks, each with at least one case or episode', () => {
    const ids = res.content?.tracks.map((t) => t.id);
    // Start-screen order: the home track first (design review P0-3), then junior and teen.
    expect(ids).toEqual(['telefon', 'junior', 'teen']);
    for (const t of res.content?.tracks ?? []) expect(t.cases.length).toBeGreaterThan(0);
  });

  it('every case cites sources that exist in sources.yaml', () => {
    const ids = new Set(res.sources.map((s) => s.id));
    for (const c of Object.values(res.content?.cases ?? {})) {
      expect(c.sources.length).toBeGreaterThan(0);
      for (const s of c.sources) expect(ids.has(s), `${c.id} → ${s}`).toBe(true);
    }
  });

  it('every case has a debrief with rule, clues, "ak sa to už stalo" and a story clue (Red Line 4)', () => {
    for (const c of Object.values(res.content?.cases ?? {})) {
      expect(c.debrief.rule.length).toBeGreaterThan(0);
      expect(c.debrief.clues.length).toBeGreaterThan(0);
      expect(c.debrief.if_it_happened.length).toBeGreaterThan(0);
      expect(c.debrief.story_clue.text.length).toBeGreaterThan(0);
    }
  });

  it('J1 is ported from the prototype: 5 clues, 2 decoys, 3 options, 5 trust-or-trap items, 3 stars', () => {
    const j1 = res.content?.cases['j1-drak-zadarmo'];
    expect(j1).toBeDefined();
    if (!j1) return;
    const segs = j1.evidence.flatMap((e) => e.lines.flatMap((l) => l.segments));
    expect(segs.filter((s) => s.clue).length).toBe(5);
    expect(segs.filter((s) => s.decoy).length).toBe(2);
    expect(j1.decision.options).toHaveLength(3);
    expect(j1.trust_or_trap?.items).toHaveLength(5);
    expect(j1.stars).toHaveLength(3);
  });

  it('normalises shorthand strings into segments and lines', () => {
    const j1 = res.content?.cases['j1-drak-zadarmo'];
    const sender = j1?.evidence[0]?.lines[0];
    expect(sender?.style).toBe('sender');
    expect(sender?.segments[1]).toEqual({ text: ' · nový kontakt' });
  });
});

describe('cross-reference checks', () => {
  const tracks = res.content?.tracks ?? [];
  const junior = tracks.find((t) => t.id === 'junior');
  const j1 = res.content?.cases['j1-drak-zadarmo'];

  it('reports a missing source, an unknown speaker and impossible star rules', () => {
    if (!j1 || !junior) throw new Error('fixtures missing');
    const broken = structuredClone(j1);
    broken.sources = ['nope'];
    broken.intro.lines[0] = { speaker: 'stranger', text: 'Ahoj.' };
    broken.scan.min_clues = 9;
    broken.stars = [{ type: 'verify_best' }, { type: 'lock_up', max_errors: 1 }, { type: 'trust_or_trap', min: 99 }];
    broken.debrief.clues = [{ text: 'x', clue: 'no-such-clue' }];
    const issues = caseIssues(broken, junior, new Map(res.sources.map((s) => [s.id, s])));
    expect(issues.join('\n')).toMatch(/source "nope"/);
    expect(issues.join('\n')).toMatch(/speaker "stranger"/);
    expect(issues.join('\n')).toMatch(/min_clues/);
    expect(issues.join('\n')).toMatch(/verify_best needs a verify step/);
    expect(issues.join('\n')).toMatch(/lock_up needs a lock_up step/);
    expect(issues.join('\n')).toMatch(/trust_or_trap.min/);
    expect(issues.join('\n')).toMatch(/debrief clue "no-such-clue"/);
  });

  it('needs one Slovak or EU source of tier 1-3 (Red Line 6)', () => {
    if (!j1 || !junior) throw new Error('fixtures missing');
    const only = new Map([
      ['ch', { id: 'ch', publisher: 'p', title: 't', region: 'CH', tier: 2 }],
      ['news', { id: 'news', publisher: 'p', title: 't', region: 'SK', tier: 4 }],
    ]);
    expect(caseIssues({ ...j1, sources: ['ch', 'news'] }, junior, only).join('\n')).toMatch(/Red Line 6/);
  });

  it('reports ranks without a 0 entry', () => {
    if (!junior) throw new Error('fixtures missing');
    expect(trackIssues({ ...junior, ranks: [{ min_stars: 1, name: 'x' }] })[0]).toMatch(/min_stars: 0/);
  });

  it('checks the start-screen copy: {n} in open and continue, no placeholder elsewhere', () => {
    if (!junior) throw new Error('fixtures missing');
    expect(trackIssues(junior)).toEqual([]);
    expect(trackIssues({ ...junior, start: { ...junior.start, open: 'Otvoriť prípad' } }).join('\n')).toMatch(/start.open needs \{n\}/);
    expect(trackIssues({ ...junior, start: { ...junior.start, continue: 'Ďalej {n} {m}' } }).join('\n')).toMatch(/start.continue takes one \{n\}/);
    expect(trackIssues({ ...junior, start: { ...junior.start, again: 'Znova {n}' } }).join('\n')).toMatch(/start.again takes no placeholder/);
    expect(trackIssues({ ...junior, start: { ...junior.start, cast_line: '{n} čaká' } }).join('\n')).toMatch(/start.cast_line takes no placeholder/);
  });

  it('the schema rejects a decision without exactly one best option', () => {
    if (!j1) throw new Error('fixtures missing');
    const raw = JSON.parse(JSON.stringify(j1)) as Record<string, unknown> & { decision: { options: { outcome: string }[] } };
    for (const o of raw.decision.options) o.outcome = 'ok';
    expect(CaseSchema.safeParse(raw).success).toBe(false);
  });

  it('the schema needs a drill (trust_or_trap or lock_up) and fills lock-up ranks from the order', () => {
    if (!j1) throw new Error('fixtures missing');
    const raw = JSON.parse(JSON.stringify(j1)) as Record<string, unknown>;
    delete raw['trust_or_trap'];
    raw['stars'] = [{ type: 'decision_best' }];
    expect(CaseSchema.safeParse(raw).success).toBe(false);
    raw['lock_up'] = { title: 'T', prompt: 'P', correct: 'C', steps: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }] };
    const parsed = CaseSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.lock_up?.steps.map((s) => s.rank)).toEqual([1, 2, 3]);
  });

  it('the schema rejects unknown fields (typos)', () => {
    if (!j1) throw new Error('fixtures missing');
    expect(CaseSchema.safeParse({ ...JSON.parse(JSON.stringify(j1)), debreif: {} }).success).toBe(false);
  });
});

describe('help.yaml rules (Red Line 8)', () => {
  const help = res.content?.help;
  it('116 111 is the first entry (shown under every debrief)', () => {
    if (!help) throw new Error('help missing');
    expect(help.entries[0]?.phone?.replace(/\D/g, '')).toBe('116111');
    expect(helpIssues(help)).toEqual([]);
    const reordered = { ...help, entries: [...help.entries.slice(1), ...help.entries.slice(0, 1)] };
    expect(helpIssues(reordered).join('\n')).toMatch(/first entry/);
  });
  it('topic cards are optional, must point to 116 111 and may list contacts', () => {
    if (!help) throw new Error('help missing');
    const first = help.entries[0];
    if (!first) throw new Error('help empty');
    const topic = HelpEntrySchema.parse({ id: 'vydieranie', name: 'Vydieranie', topic: 'vydieranie', text: 'Nie je to tvoja chyba.' });
    expect(helpIssues({ ...help, entries: [...help.entries, topic] }).join('\n')).toMatch(/must point to 116 111/);
    expect(helpIssues({ ...help, entries: [...help.entries, { ...topic, contacts: [first.id] }] })).toEqual([]);
    expect(helpIssues({ ...help, entries: [...help.entries, { ...topic, text: 'Zavolaj na 116 111.' }] })).toEqual([]);
    expect(helpIssues({ ...help, entries: [...help.entries, { ...topic, contacts: ['nope'] }] }).join('\n')).toMatch(/"nope" is not an entry id/);
  });
});

describe('optional case fields', () => {
  const tracks = res.content?.tracks ?? [];
  const junior = tracks.find((t) => t.id === 'junior');
  const j1 = res.content?.cases['j1-drak-zadarmo'];
  const sources = new Map(res.sources.map((s) => [s.id, s]));

  it('recall: 2-3 options, exactly one correct', () => {
    const ok = { question: 'Ako pokračuje pravidlo?', options: [{ id: 'a', text: 'A', correct: true }, { id: 'b', text: 'B' }], feedback: 'Keď…, tak…' };
    expect(RecallSchema.safeParse(ok).success).toBe(true);
    expect(RecallSchema.safeParse({ ...ok, options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] }).success).toBe(false);
    expect(RecallSchema.safeParse({ ...ok, options: [{ id: 'a', text: 'A', correct: true }] }).success).toBe(false);
  });

  it('risk needs a best or ok option that tells a trusted adult; pre_found ids must exist', () => {
    if (!j1 || !junior) throw new Error('fixtures missing');
    const risky = { ...j1, risk: ['stranger' as const], decision: { ...j1.decision, options: j1.decision.options.map((o) => ({ ...o, tells_adult: false })) } };
    expect(caseIssues(risky, junior, sources).join('\n')).toMatch(/tells_adult/);
    const fixed = { ...risky, decision: { ...risky.decision, options: risky.decision.options.map((o) => ({ ...o, tells_adult: o.outcome === 'best' })) } };
    expect(caseIssues(fixed, junior, sources)).toEqual([]);
    expect(caseIssues({ ...j1, scan: { ...j1.scan, pre_found: ['nope'] } }, junior, sources).join('\n')).toMatch(/pre_found "nope"/);
  });

  it('risk is required, and an explicit empty list is allowed (sceptic re-review minor 1)', () => {
    if (!j1) throw new Error('fixtures missing');
    const raw = JSON.parse(JSON.stringify(j1)) as Record<string, unknown>;
    delete raw['risk'];
    expect(CaseSchema.safeParse(raw).success).toBe(false);
    expect(CaseSchema.safeParse({ ...raw, risk: [] }).success).toBe(true);
  });
});

describe('about.yaml („O hre“)', () => {
  const about = res.content?.about;
  it('is loaded, names 116 111 and shows the issues address as plain text', () => {
    if (!about) throw new Error('about missing');
    expect(aboutIssues(about)).toEqual([]);
    expect(about.help_line).toMatch(/116 111/);
    const fb = about.sections.find((s) => s.address);
    expect(fb?.address).toBe('github.com/DALEOSyn/validion-kyberhra/issues');
    expect(fb?.address_note).toMatch(/verejné/);
  });
  it('stays in step with the tracks and the feedback case list (Roman, 2026-12-15)', () => {
    const c = res.content;
    if (!c) throw new Error('content missing');
    const items = { ...c.cases, ...c.episodes };
    expect(syncIssues(c.tracks, items, c.about)).toEqual([]);
    const noTelefon = { ...c.about, sections: c.about.sections.map((s) => ({ ...s, text: s.text.filter((t) => !(typeof t === 'string' ? t : t.text).includes('Môj prvý telefón')) })) };
    expect(syncIssues(c.tracks, items, noTelefon).join('\n')).toMatch(/does not name the track „Môj prvý telefón“/);
    const d1 = c.episodes['d1-zamok'];
    if (!d1) throw new Error('d1 missing');
    const renamed = { ...items, 'd1-zamok': { ...d1, title: 'Nový zámok' } };
    const msg = syncIssues(c.tracks, renamed, c.about).join('\n');
    expect(msg).toMatch(/„D1 Nový zámok“ is missing from CASE_OPTIONS/);
    expect(msg).toMatch(/lists „D1 Zámok“, which is no case or episode/);
  });
  it('rejects unknown keys, a help line without 116 111, duplicate ids and linked addresses', () => {
    if (!about) throw new Error('about missing');
    expect(AboutFileSchema.safeParse({ ...about, extra: 1 }).success).toBe(false);
    expect(AboutFileSchema.safeParse({ ...about, sections: [] }).success).toBe(false);
    expect(aboutIssues({ ...about, help_line: 'Povedz to dospelému.' }).join('\n')).toMatch(/116 111/);
    const first = about.sections[0];
    if (!first) throw new Error('about empty');
    expect(aboutIssues({ ...about, sections: [first, first] }).join('\n')).toMatch(/unique/);
    expect(aboutIssues({ ...about, sections: [{ ...first, address: 'https://x.example/' }] }).join('\n')).toMatch(/without a scheme/);
    expect(aboutIssues({ ...about, sections: [{ ...first, address: undefined, address_note: 'Verejné.' }] }).join('\n')).toMatch(/needs an address/);
  });
  it('the privacy text fits the build: „Odoslať“ is named only in builds that have it (when_send)', () => {
    if (!about) throw new Error('about missing');
    const all = (send: boolean) => about.sections.flatMap((s) => aboutLines(s.text, send)).join('\n');
    expect(all(true)).toContain('„Odoslať“');
    expect(all(false)).not.toContain('Odoslať');
    expect(all(false)).toContain('Hra ju sama nikam neodošle.');
    const priv = about.sections.find((s) => s.id === 'sukromie');
    expect(aboutLines(priv?.text ?? [], false)[0]).toBe('Hra o tebe nič nikam neodosiela. Neodosiela ani postup, ani nič o tvojom zariadení.');
    // the adult-only detail sits in the adults' section
    expect(aboutLines(priv?.text ?? [], false).join(' ')).not.toMatch(/skopírovať/);
    expect(aboutLines(about.sections.find((s) => s.id === 'pripomienky')?.text ?? [], false).join(' ')).toMatch(/skopírovať/);
  });
  it('aboutLines keeps plain lines and picks when_send lines by build; a section empty in one build is an issue', () => {
    const lines = ['a', { text: 'send', when_send: true }, { text: 'nosend', when_send: false }];
    expect(aboutLines(lines, true)).toEqual(['a', 'send']);
    expect(aboutLines(lines, false)).toEqual(['a', 'nosend']);
    expect(AboutFileSchema.safeParse({ title: 'O', help_line: '116 111', sections: [{ id: 'x', heading: 'X', text: [{ text: 'a', when_send: 'yes' }] }] }).success).toBe(false);
    expect(AboutFileSchema.safeParse({ title: 'O', help_line: '116 111', sections: [{ id: 'x', heading: 'X', text: [{ text: 'a', when_send: true, extra: 1 }] }] }).success).toBe(false);
    if (!about) throw new Error('about missing');
    const first = about.sections[0];
    if (!first) throw new Error('about empty');
    expect(aboutIssues({ ...about, sections: [{ ...first, text: [{ text: 'a', when_send: true }] }] }).join('\n')).toMatch(/no paragraph in a build without/);
  });
});

describe('track completion (GDD §7)', () => {
  const tracks = res.content?.tracks ?? [];
  const cases = res.content?.cases ?? {};

  it('every track has a completion block with its badge', () => {
    const badges = Object.fromEntries(tracks.map((t) => [t.id, t.completion.badge]));
    expect(badges).toEqual({ junior: 'Odznak STOPA', teen: 'Odznak „Odvysielané“', telefon: 'Odznak Bezpečný telefón' });
    for (const t of tracks) {
      expect(completionIssues(t, t.kind === 'episodes' ? (res.content?.episodes ?? {}) : cases)).toEqual([]);
      expect(t.completion.if_it_happened).toMatch(/dospelému, ktorému dôveruješ/);
    }
  });

  it('the schema needs a completion block and rejects unknown keys in it', () => {
    const junior = tracks.find((t) => t.id === 'junior');
    if (!junior) throw new Error('fixtures missing');
    const raw = JSON.parse(JSON.stringify(junior)) as Record<string, unknown>;
    expect(TrackSchema.safeParse(raw).success).toBe(true);
    expect(TrackSchema.safeParse({ ...raw, completion: { ...junior.completion, extra: 1 } }).success).toBe(false);
    expect(TrackSchema.safeParse({ ...raw, completion: { ...junior.completion, badge: '' } }).success).toBe(false);
    delete raw['completion'];
    expect(TrackSchema.safeParse(raw).success).toBe(false);
  });

  it('the rules live only in the debriefs: arc scenes and completion blocks do not repeat them', () => {
    const junior = tracks.find((t) => t.id === 'junior');
    const j4 = cases['j4-kriciaca-obrazovka'];
    const j1 = cases['j1-drak-zadarmo'];
    if (!junior || !j4?.arc_scene || !j1) throw new Error('fixtures missing');
    const dupScene = { ...cases, [j4.id]: { ...j4, arc_scene: { ...j4.arc_scene, closing: `Pravidlo: ${j1.debrief.rule}` } } };
    expect(completionIssues(junior, dupScene).join('\n')).toMatch(/arc_scene repeats the rule of j1-drak-zadarmo/);
    const dupCard = { ...junior, completion: { ...junior.completion, card: j1.debrief.rule } };
    expect(completionIssues(dupCard, cases).join('\n')).toMatch(/completion repeats the rule/);
    const noAdult = { ...junior, completion: { ...junior.completion, if_it_happened: 'Zmeň heslo.' } };
    expect(completionIssues(noAdult, cases).join('\n')).toMatch(/trusted adult/);
    // „dospelý“ alone is not enough: the pointer names the trusted adult in full
    const vague = { ...junior, completion: { ...junior.completion, if_it_happened: 'Povedz to dospelým.' } };
    expect(completionIssues(vague, cases).join('\n')).toMatch(/trusted adult/);
  });
});

describe('„Môj prvý telefón“ episodes', () => {
  const episodes = res.content?.episodes ?? {};
  const telefon = res.content?.tracks.find((t) => t.id === 'telefon');
  const sourceMap = new Map(res.sources.map((s) => [s.id, s]));

  const IDS = ['d1-zamok', 'd2-krystaly-zadarmo', 'd3-nezname-cislo', 'd4-babka'];

  it('the track lists the four days in order, with the refrain and the phone panel', () => {
    expect(telefon?.kind).toBe('episodes');
    expect(telefon?.cases).toEqual(IDS);
    expect(telefon?.refrain).toMatch(/^Keď váhaš, zastav sa a poraď sa s nami alebo s iným dospelým, ktorému dôveruješ\./);
    expect(Object.keys(episodes).sort()).toEqual(IDS);
    expect(telefon?.phone?.wallpapers.map((w) => w.id).sort()).toEqual(['hviezdy', 'krystaly', 'oblaky', 'vlny', 'zakladna']);
  });

  it('every episode has 1 to 4 scored beats, a rule, „Ak sa to už stalo“ and its own wallpaper', () => {
    const wps = new Set<string>();
    for (const e of Object.values(episodes)) {
      const scored = e.beats.filter((b) => b.type !== 'scene').length;
      expect(scored).toBeGreaterThanOrEqual(1);
      expect(scored).toBeLessThanOrEqual(4);
      for (const b of e.beats) if (b.type === 'scene') expect(b.lines.length).toBeLessThanOrEqual(6);
      expect(e.rule.length).toBeGreaterThan(0);
      expect(e.if_it_happened.length).toBeGreaterThan(0);
      expect(episodeIssues(e, telefon, sourceMap)).toEqual([]);
      wps.add(e.reward.wallpaper);
    }
    expect(wps.size).toBe(Object.keys(episodes).length);
  });

  it('the track uses every interactive beat type at least once', () => {
    const types = new Set(Object.values(episodes).flatMap((e) => e.beats.map((b) => b.type)));
    expect([...types].sort()).toEqual(['choice', 'clues', 'password', 'pin', 'scene', 'swipe', 'teach']);
  });

  it('no real game names and no old hero name in the episodes (Red Line 1; clash with junior case 2)', () => {
    const text = JSON.stringify(episodes).toLowerCase();
    expect(text).not.toMatch(/roblox|robux/);
    expect(text).not.toMatch(/tomáš|tomas/);
  });

  it('the validator wants a best option that tells an adult when risk is set (Red Line 8)', () => {
    const d2 = episodes['d2-krystaly-zadarmo'];
    if (!d2 || !telefon) throw new Error('fixtures missing');
    const noAdult = { ...d2, beats: d2.beats.map((b) => (b.type === 'choice' ? { ...b, options: b.options.map((o) => ({ ...o, tells_adult: false })) } : b)) };
    expect(episodeIssues(noAdult, telefon, sourceMap).join('\n')).toMatch(/tells_adult/);
    expect(episodeIssues({ ...d2, sources: ['nope'] }, telefon, sourceMap).join('\n')).toMatch(/not in sources.yaml/);
    expect(episodeIssues({ ...d2, beats: [{ type: 'scene', title: 'x', lines: [{ speaker: 'mira', text: 'y' }] }, ...d2.beats] }, telefon, sourceMap).join('\n')).toMatch(/speaker "mira"/);
  });

  it('the schema refuses bad beats and an episode on another track', () => {
    expect(QuizQuestionSchema.safeParse({ question: 'q', feedback: 'f', options: [{ id: 'a', text: 'a', correct: true }, { id: 'b', text: 'b', correct: true }] }).success).toBe(false);
    const d1 = episodes['d1-zamok'];
    expect(EpisodeSchema.safeParse({ ...d1, track: 'junior' }).success).toBe(false);
    const pin = d1?.beats.find((b) => b.type === 'pin');
    if (!pin || pin.type !== 'pin') throw new Error('fixture missing');
    // Every PIN guessable: no strong PIN left to pick.
    expect(PinBeatSchema.safeParse({ ...pin, guesses: [...pin.guesses, ...pin.options.filter((o) => !pin.guesses.includes(o.code)).map((o) => o.code)] }).success).toBe(false);
    // A choice without exactly one best option.
    const ch = d1?.beats.find((b) => b.type === 'choice');
    if (!ch || ch.type !== 'choice') throw new Error('fixture missing');
    expect(ChoiceBeatSchema.safeParse({ ...ch, options: ch.options.map((o) => ({ ...o, outcome: 'bad' })) }).success).toBe(false);
    // Five scored beats: more stars than progress keeps.
    expect(EpisodeSchema.safeParse({ ...d1, beats: [...(d1?.beats ?? []), ch, ch, ch] }).success).toBe(false);
  });

  it('an episodes track needs a refrain; a cases track may not have one', () => {
    if (!telefon) throw new Error('fixtures missing');
    expect(trackIssues({ ...telefon, refrain: undefined }).join('\n')).toMatch(/refrain/);
    expect(trackIssues({ ...telefon, phone: undefined }).join('\n')).toMatch(/phone panel/);
    const junior = res.content?.tracks.find((t) => t.id === 'junior');
    if (!junior) throw new Error('fixtures missing');
    expect(trackIssues({ ...junior, refrain: 'x' }).join('\n')).toMatch(/refrain is for episodes tracks only/);
  });
});

describe('fair answer options (plan package 1, Roman 2026-12-17)', () => {
  const c = res.content;
  if (!c) throw new Error('content missing');
  const items = [...Object.values(c.cases), ...Object.values(c.episodes)];
  const tracks = c.tracks;
  const sourceMap = new Map(res.sources.map((s) => [s.id, s]));

  it('current content: no tells_adult option is bad or a wrong teach answer (Red Line 8)', () => {
    for (const it of items) expect(adultOptionIssues(it), it.id).toEqual([]);
  });

  it('a tells_adult option with outcome bad is an error in a case decision, a verify step and a choice beat', () => {
    const t1 = c.cases['t1-lahka-brigada'];
    const d2 = c.episodes['d2-krystaly-zadarmo'];
    if (!t1?.verify || !d2) throw new Error('fixtures missing');
    const teen = tracks.find((t) => t.id === 'teen');
    const telefon = tracks.find((t) => t.id === 'telefon');
    const badDecision = { ...t1, decision: { ...t1.decision, options: t1.decision.options.map((o) => (o.outcome === 'bad' ? { ...o, tells_adult: true } : o)) } };
    expect(caseIssues(badDecision, teen, sourceMap).join('\n')).toMatch(/case t1-lahka-brigada decision: option ".+" has tells_adult: true but is not a valid, rewarded choice \(Red Line 8\)/);
    const badVerify = { ...t1, verify: { ...t1.verify, options: t1.verify.options.map((o) => (o.outcome === 'bad' ? { ...o, tells_adult: true } : o)) } };
    expect(adultOptionIssues(badVerify).join('\n')).toMatch(/case t1-lahka-brigada verify: option/);
    // an ok option may tell an adult (it is a valid choice)
    const okAdult = { ...t1, decision: { ...t1.decision, options: t1.decision.options.map((o) => (o.outcome === 'ok' ? { ...o, tells_adult: true } : o)) } };
    expect(adultOptionIssues(okAdult)).toEqual([]);
    const badChoice = { ...d2, beats: d2.beats.map((b) => (b.type === 'choice' ? { ...b, options: b.options.map((o) => (o.outcome === 'bad' ? { ...o, tells_adult: true } : o)) } : b)) };
    expect(episodeIssues(badChoice, telefon, sourceMap).join('\n')).toMatch(/episode d2-krystaly-zadarmo beat \d+ „.+“: option ".+" has tells_adult: true/);
  });

  it('a tells_adult answer that is not correct in a teach question is an error', () => {
    const d4 = c.episodes['d4-babka'];
    if (!d4) throw new Error('fixture missing');
    const broken = { ...d4, beats: d4.beats.map((b) => (b.type === 'teach' ? { ...b, questions: b.questions.map((q) => ({ ...q, options: q.options.map((o) => (o.correct ? o : { ...o, tells_adult: true })) })) } : b)) };
    expect(adultOptionIssues(broken).join('\n')).toMatch(/question 1: option ".+" has tells_adult: true/);
  });

  it('warns (without failing) when the best option is much longer than the others', () => {
    const j1 = c.cases['j1-drak-zadarmo'];
    if (!j1) throw new Error('fixture missing');
    const long = { ...j1, decision: { ...j1.decision, options: j1.decision.options.map((o) => ({ ...o, text: o.outcome === 'best' ? 'x'.repeat(80) : 'y'.repeat(40) })) } };
    expect(optionLengthWarnings(long)).toEqual(['case j1-drak-zadarmo decision: best option "verify" is 80 characters, 2.0× the average 40 of the others']);
    const even = { ...long, decision: { ...long.decision, options: long.decision.options.map((o) => ({ ...o, text: 'z'.repeat(o.outcome === 'best' ? 60 : 40) })) } };
    expect(optionLengthWarnings(even)).toEqual([]);
    // the loader collects warnings for every case and episode, and they never become errors
    expect(res.warnings).toEqual(items.flatMap(optionLengthWarnings));
    expect(res.errors).toEqual([]);
  });
});
