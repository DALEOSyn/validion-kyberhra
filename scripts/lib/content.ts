/**
 * Loads and validates everything in content/ (build time and tests). Returns the normalised GameContent the
 * browser receives, plus every schema and cross-reference error found, so a writer sees all problems at once.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { parse } from 'yaml';
import { aboutLines } from '../../src/content/about.ts';
import { PILOT } from '../../src/config.ts';
import { CASE_OPTIONS } from '../../src/feedback/comment.ts';
import { PLACEHOLDER_RE } from '../../src/content/legal.ts';
import { schoolIssues } from '../../src/engine/lesson.ts';
import { strings } from './redline.ts';
import type { z } from 'zod';
import {
  AboutFileSchema,
  CaseSchema,
  EpisodeSchema,
  HelpFileSchema,
  LEGAL_PAGE_IDS,
  LegalFileSchema,
  SourcesFileSchema,
  TracksFileSchema,
  type About,
  type Case,
  type Episode,
  type GameContent,
  type Help,
  type Legal,
  type Source,
  type Track,
  type TrackItem,
} from '../../src/content/schema.ts';
import { itemRule } from '../../src/engine/progress.ts';

export interface LoadResult {
  content: GameContent | null;
  sources: Source[];
  errors: string[];
  /** Problems that do not fail the build (printed by `npm run validate`), e.g. `optionLengthWarnings`. */
  warnings: string[];
  /** Every file read, for the dev server to watch. */
  files: string[];
}

function formatIssues(file: string, error: z.ZodError): string[] {
  return error.issues.map((i) => `${file}: ${i.path.join('.') || '(root)'}: ${i.message}`);
}

function readYaml(path: string, root: string, errors: string[]): unknown {
  try {
    return parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${relative(root, path)}: YAML error: ${(e as Error).message}`);
    return undefined;
  }
}

function parseFile<S extends z.ZodType>(schema: S, path: string, root: string, errors: string[], files: string[]): z.output<S> | null {
  files.push(path);
  if (!existsSync(path)) {
    errors.push(`${relative(root, path)}: file is missing`);
    return null;
  }
  const raw = readYaml(path, root, errors);
  if (raw === undefined) return null;
  const res = schema.safeParse(raw);
  if (!res.success) {
    errors.push(...formatIssues(relative(root, path), res.error));
    return null;
  }
  return res.data;
}

/** Cross-references inside one case and to tracks/sources. Pure, so it is unit-tested directly. */
export function caseIssues(c: Case, track: Track | undefined, sources: Map<string, Source>): string[] {
  const out: string[] = [];
  const where = `case ${c.id}`;
  if (!track) out.push(`${where}: track "${c.track}" is not in tracks.yaml`);
  for (const s of c.sources) if (!sources.has(s)) out.push(`${where}: source "${s}" is not in sources.yaml`);
  // Red Line 6: at least one Slovak or EU source that is not only supporting (tier 4) or from outside the EU.
  const cited = c.sources.map((s) => sources.get(s)).filter((s): s is Source => !!s);
  if (cited.length > 0 && !cited.some(isPrimarySource)) out.push(`${where}: cite at least one Slovak or EU source of tier 1-3 (Red Line 6)`);

  const cast = new Set(track?.cast.map((m) => m.id) ?? []);
  const speakers = [...c.intro.lines, ...c.decision.prompt, ...(c.verify?.prompt ?? []), ...(c.arc_scene?.lines ?? [])].map((l) => l.speaker);
  for (const sp of speakers) if (track && !cast.has(sp)) out.push(`${where}: speaker "${sp}" is not in the cast of track ${c.track}`);

  const clueIds: string[] = [];
  for (const ev of c.evidence) for (const line of ev.lines) for (const seg of line.segments) if ('clue' in seg && seg.clue) clueIds.push(seg.clue.id);
  const dup = clueIds.filter((x, i) => clueIds.indexOf(x) !== i);
  if (dup.length) out.push(`${where}: duplicate clue ids: ${[...new Set(dup)].join(', ')}`);
  if (c.scan.min_clues > clueIds.length) out.push(`${where}: scan.min_clues (${c.scan.min_clues}) is more than the ${clueIds.length} clues in the evidence`);

  for (const r of c.stars) {
    if (r.type === 'clues' && r.min > clueIds.length) out.push(`${where}: star rule clues.min (${r.min}) is more than the ${clueIds.length} clues`);
    if (r.type === 'trust_or_trap' && !c.trust_or_trap) out.push(`${where}: star rule trust_or_trap needs a trust_or_trap step`);
    if (r.type === 'trust_or_trap' && c.trust_or_trap && r.min > c.trust_or_trap.items.length) out.push(`${where}: star rule trust_or_trap.min (${r.min}) is more than the ${c.trust_or_trap.items.length} items`);
    if ((r.type === 'verify_best' || r.type === 'decision_and_verify_best') && !c.verify) out.push(`${where}: star rule ${r.type} needs a verify step`);
    if (r.type === 'lock_up' && !c.lock_up) out.push(`${where}: star rule lock_up needs a lock_up step`);
  }
  for (const pf of c.scan.pre_found) if (!clueIds.includes(pf)) out.push(`${where}: scan.pre_found "${pf}" is not a clue id in the evidence`);
  if (c.risk.length > 0) {
    const opts = [...c.decision.options, ...(c.verify?.options ?? [])];
    if (!opts.some((o) => o.tells_adult && o.outcome !== 'bad')) out.push(`${where}: risk (${c.risk.join(', ')}) needs a best or ok option with tells_adult: true (Red Line 8)`);
  }
  out.push(...adultOptionIssues(c));
  for (const dc of c.debrief.clues) if (dc.clue && !clueIds.includes(dc.clue)) out.push(`${where}: debrief clue "${dc.clue}" is not a clue id in the evidence`);
  if (c.trust_or_trap) {
    const kinds = new Set(c.trust_or_trap.items.map((i) => i.answer));
    if (kinds.size < 2) out.push(`${where}: trust_or_trap needs both trust and trap items (GDD §4.5)`);
  }
  return out;
}

/**
 * Red Line 8 („tell a trusted adult“ is always a valid, rewarded choice): no option with `tells_adult: true` may have
 * outcome `bad` (case decision and verify, episode choice beats) or be a wrong answer of a teach question. Pure.
 */
export function adultOptionIssues(item: Case | Episode): string[] {
  const out: string[] = [];
  const bad = (where: string, ids: string[]) => {
    for (const oid of ids) out.push(`${where}: option "${oid}" has tells_adult: true but is not a valid, rewarded choice (Red Line 8)`);
  };
  if ('decision' in item) {
    const where = `case ${item.id}`;
    bad(`${where} decision`, item.decision.options.filter((o) => o.tells_adult && o.outcome === 'bad').map((o) => o.id));
    if (item.verify) bad(`${where} verify`, item.verify.options.filter((o) => o.tells_adult && o.outcome === 'bad').map((o) => o.id));
    return out;
  }
  item.beats.forEach((b, i) => {
    const where = `episode ${item.id} beat ${i + 1} „${b.title}“`;
    if (b.type === 'choice') bad(where, b.options.filter((o) => o.tells_adult && o.outcome === 'bad').map((o) => o.id));
    if (b.type === 'teach') b.questions.forEach((q, k) => bad(`${where} question ${k + 1}`, q.options.filter((o) => o.tells_adult && !o.correct).map((o) => o.id)));
  });
  return out;
}

/** The best option's text may be at most this many times the average length of the others (plan package 1). */
export const LENGTH_RATIO = 1.5;

/**
 * Warnings, not errors (plan package 1 „Fair answer order“): the best or correct option of a step is much longer than
 * the others (more than LENGTH_RATIO × their average length), which gives the answer away. For the scenario writer.
 */
export function optionLengthWarnings(item: Case | Episode): string[] {
  const out: string[] = [];
  const check = (where: string, opts: { id: string; text: string; key: boolean }[]) => {
    const key = opts.find((o) => o.key);
    const others = opts.filter((o) => !o.key);
    if (!key || others.length === 0) return;
    const avg = others.reduce((n, o) => n + o.text.trim().length, 0) / others.length;
    const len = key.text.trim().length;
    if (len > LENGTH_RATIO * avg) out.push(`${where}: best option "${key.id}" is ${len} characters, ${(len / avg).toFixed(1)}× the average ${Math.round(avg)} of the others`);
  };
  if ('decision' in item) {
    const where = `case ${item.id}`;
    if (item.recall) check(`${where} recall`, item.recall.options.map((o) => ({ id: o.id, text: o.text, key: o.correct })));
    check(`${where} decision`, item.decision.options.map((o) => ({ id: o.id, text: o.text, key: o.outcome === 'best' })));
    if (item.verify) check(`${where} verify`, item.verify.options.map((o) => ({ id: o.id, text: o.text, key: o.outcome === 'best' })));
    return out;
  }
  item.beats.forEach((b, i) => {
    const where = `episode ${item.id} beat ${i + 1} „${b.title}“`;
    if (b.type === 'choice') check(where, b.options.map((o) => ({ id: o.id, text: o.text, key: o.outcome === 'best' })));
    if (b.type === 'pin') check(where, b.options.map((o) => ({ id: o.id, text: o.label, key: !b.guesses.includes(o.code) })));
    if (b.type === 'teach') b.questions.forEach((q, k) => check(`${where} question ${k + 1}`, q.options.map((o) => ({ id: o.id, text: o.text, key: o.correct }))));
  });
  return out;
}

/** A source that can carry a claim on its own: region SK or EU (when given) and tier 1-3 (when given). */
export function isPrimarySource(s: Source): boolean {
  const regionOk = s.region === undefined || ['SK', 'EU'].includes(s.region.toUpperCase());
  const tierOk = s.tier === undefined || s.tier <= 3;
  return regionOk && tierOk;
}

/** Cross-references of one episode („Môj prvý telefón“). Pure, unit-tested. */
export function episodeIssues(e: Episode, track: Track | undefined, sources: Map<string, Source>): string[] {
  const out: string[] = [];
  const where = `episode ${e.id}`;
  if (!track) out.push(`${where}: track "${e.track}" is not in tracks.yaml`);
  else if (track.kind !== 'episodes') out.push(`${where}: track ${track.id} is not an episodes track (kind: episodes)`);
  for (const s of e.sources) if (!sources.has(s)) out.push(`${where}: source "${s}" is not in sources.yaml`);
  const cited = e.sources.map((s) => sources.get(s)).filter((s): s is Source => !!s);
  if (cited.length > 0 && !cited.some(isPrimarySource)) out.push(`${where}: cite at least one Slovak or EU source of tier 1-3 (Red Line 6)`);
  const cast = new Set(track?.cast.map((m) => m.id) ?? []);
  const speakers: string[] = [];
  for (const b of e.beats) {
    if (b.type === 'scene') speakers.push(...b.lines.map((l) => l.speaker));
    if (b.type === 'choice') speakers.push(...b.prompt.map((l) => l.speaker), ...b.options.flatMap((o) => o.result.map((l) => l.speaker)));
    if (b.type === 'pin') speakers.push(b.guesser, ...[...b.prompt, ...b.weak_result, ...b.strong_result].map((l) => l.speaker));
    if (b.type === 'password') speakers.push(...[...b.prompt, ...b.result].map((l) => l.speaker));
    if (b.type === 'teach') speakers.push(b.student);
  }
  if (track) for (const sp of new Set(speakers)) if (!cast.has(sp)) out.push(`${where}: speaker "${sp}" is not in the cast of track ${e.track}`);
  const adultOk = e.beats.some(
    (b) => (b.type === 'choice' && b.options.some((o) => o.outcome === 'best' && o.tells_adult)) || (b.type === 'teach' && b.questions.some((q) => q.options.some((o) => o.correct && o.tells_adult))),
  );
  if (e.risk.length > 0 && !adultOk) {
    out.push(`${where}: risk (${e.risk.join(', ')}) needs a best choice option or a right teach answer with tells_adult: true (Red Line 8)`);
  }
  out.push(...adultOptionIssues(e));
  for (const b of e.beats) {
    if (b.type !== 'clues') continue;
    const clues = b.evidence.lines.flatMap((l) => l.segments.filter((sg) => sg.clue)).length;
    if (b.min_clues > clues) out.push(`${where}: clues beat „${b.title}“ asks for ${b.min_clues} clues but has ${clues}`);
  }
  for (const b of e.beats) if ((b.type === 'swipe' && b.min > b.items.length) || (b.type === 'teach' && b.min > b.questions.length)) out.push(`${where}: beat „${b.title}“ has min above its number of items`);
  if (track?.phone && !track.phone.wallpapers.some((w) => w.id === e.reward.wallpaper)) out.push(`${where}: reward wallpaper "${e.reward.wallpaper}" is not named in the track's phone.wallpapers`);
  return out;
}

const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '');
const CHILD_LINE = '116111';

/**
 * help.yaml rules (Red Line 8): the first entry is Linka detskej istoty 116 111 (HelpLine shows entries[0] under every
 * debrief), and every topic card points to 116 111. Entry ids are unique; topic contacts exist.
 */
export function helpIssues(help: Help): string[] {
  const out: string[] = [];
  const first = help.entries[0];
  if (!first || digits(first.phone) !== CHILD_LINE || first.topic) out.push('help.yaml: the first entry must be the Linka detskej istoty contact with phone 116 111 (Red Line 8)');
  const ids = help.entries.map((e) => e.id);
  if (new Set(ids).size !== ids.length) out.push('help.yaml: entry ids must be unique');
  for (const e of help.entries) {
    for (const cid of e.contacts) {
      const target = help.entries.find((x) => x.id === cid);
      if (!target) out.push(`help.yaml: entry ${e.id}: contact "${cid}" is not an entry id`);
      else if (target.topic) out.push(`help.yaml: entry ${e.id}: contact "${cid}" is a topic card, not a contact`);
    }
    if (e.contacts.length > 0 && !e.topic) out.push(`help.yaml: entry ${e.id}: contacts are only for topic cards`);
    if (e.topic) {
      const linked = e.contacts.some((cid) => digits(help.entries.find((x) => x.id === cid)?.phone) === CHILD_LINE);
      const named = digits(e.phone) === CHILD_LINE || /116\s?111/.test(e.text);
      if (!linked && !named) out.push(`help.yaml: topic card ${e.id} must point to 116 111 (phone, text or contacts) (Red Line 8)`);
    }
  }
  return out;
}

/**
 * about.yaml rules: the closing help line names 116 111 (Red Line 8); section ids are unique; addresses are plain
 * text, so they carry no scheme (no links except the comment box's mailto:).
 */
/**
 * An address is one plain line (a name and a postal or web address). A " - " (a YAML list item swallowed by a
 * mis-indented line) or sentence-ending punctuation means a paragraph ended up in the address. Pure, unit-tested.
 */
export function addressIssue(address: string): string | null {
  if (/\s-\s/.test(address)) return 'holds " - " (a list item indented into the address?)';
  if (/[.!?…](?:\s|$)/u.test(address)) return 'holds sentence-ending punctuation (a paragraph in the address?)';
  return null;
}

export function aboutIssues(about: About): string[] {
  const out: string[] = [];
  if (!/116\s?111/.test(about.help_line)) out.push('about.yaml: help_line must name Linka detskej istoty 116 111 (Red Line 8)');
  const ids = about.sections.map((s) => s.id);
  if (new Set(ids).size !== ids.length) out.push('about.yaml: section ids must be unique');
  if (about.sections.filter((s) => s.comment_box).length > 1) out.push('about.yaml: comment_box may be on one section only');
  for (const s of about.sections) {
    if (s.address && /^[a-z][a-z0-9+.-]*:/i.test(s.address)) out.push(`about.yaml: section ${s.id}: write the address without a scheme (plain text, never a link)`);
    const aIssue = s.address ? addressIssue(s.address) : null;
    if (aIssue) out.push(`about.yaml: section ${s.id}: address ${aIssue}`);
    if (s.address_note && !s.address) out.push(`about.yaml: section ${s.id}: address_note needs an address`);
    for (const send of [true, false]) {
      if (aboutLines(s.text, send).length === 0) out.push(`about.yaml: section ${s.id}: has no paragraph in a build ${send ? 'with' : 'without'} „Odoslať“`);
    }
  }
  return out;
}

/**
 * legal.yaml rules: each of the three pages (LEGAL_PAGE_IDS) exactly once; section ids unique within a page;
 * addresses plain text without a scheme; every section keeps a paragraph in builds with and without „Odoslať“.
 */
export function legalIssues(legal: Legal): string[] {
  const out: string[] = [];
  for (const pid of LEGAL_PAGE_IDS) {
    const n = legal.pages.filter((p) => p.id === pid).length;
    if (n !== 1) out.push(`legal.yaml: page ${pid} must be listed exactly once (found ${n})`);
  }
  for (const p of legal.pages) {
    const ids = p.sections.map((s) => s.id);
    if (new Set(ids).size !== ids.length) out.push(`legal.yaml: page ${p.id}: section ids must be unique`);
    for (const s of p.sections) {
      if (s.address && /^[a-z][a-z0-9+.-]*:/i.test(s.address)) out.push(`legal.yaml: ${p.id}.${s.id}: write the address without a scheme (plain text, never a link)`);
      const aIssue = s.address ? addressIssue(s.address) : null;
      if (aIssue) out.push(`legal.yaml: ${p.id}.${s.id}: address ${aIssue}`);
      for (const send of [true, false]) {
        if (aboutLines(s.text, send).length === 0) out.push(`legal.yaml: ${p.id}.${s.id}: has no paragraph in a build ${send ? 'with' : 'without'} „Odoslať“`);
      }
    }
  }
  return out;
}

/** The marker of a value VALIDION still has to supply, e.g. `[DOPLNIŤ: IČO]` (matched by PLACEHOLDER_RE). */
export const PLACEHOLDER = '[DOPLNIŤ';

/**
 * Release guard: once PILOT is false (v1.0), no content value may still hold a `[DOPLNIŤ: …]` placeholder, so the
 * build fails instead of shipping an imprint or privacy notice with blanks. In the pilot they are allowed (and
 * visible). `file` names the file in the message. Pure, unit-tested.
 */
export function placeholderIssues(file: string, value: unknown, pilot: boolean): string[] {
  if (pilot) return [];
  const out: string[] = [];
  for (const [path, t] of strings(value)) {
    const m = PLACEHOLDER_RE.exec(t);
    if (m) out.push(`${file}: ${path.join('.')}: placeholder "${t.slice(m.index).split(']')[0]}]" must be filled in before a release with PILOT = false`);
  }
  return out;
}

export function trackIssues(t: Track): string[] {
  const out: string[] = [];
  if (!t.ranks.some((r) => r.min_stars === 0)) out.push(`track ${t.id}: one rank needs min_stars: 0`);
  const mins = t.ranks.map((r) => r.min_stars);
  if (mins.some((m, i) => i > 0 && m <= (mins[i - 1] ?? -1))) out.push(`track ${t.id}: ranks must be listed with rising min_stars`);
  if (new Set(t.cast.map((m) => m.id)).size !== t.cast.length) out.push(`track ${t.id}: cast ids must be unique`);
  if (new Set(t.cases).size !== t.cases.length) out.push(`track ${t.id}: case ids must be unique`);
  if (t.planned_cases !== undefined && t.planned_cases < t.cases.length) out.push(`track ${t.id}: planned_cases is less than the listed cases`);
  if (t.kind === 'episodes' && !t.refrain) out.push(`track ${t.id}: an episodes track needs its refrain (the parents' closing line)`);
  if (t.kind === 'episodes' && !t.phone) out.push(`track ${t.id}: an episodes track needs its phone panel (phone:)`);
  if (t.kind === 'cases' && t.phone) out.push(`track ${t.id}: phone is for episodes tracks only`);
  if (t.kind === 'cases' && t.refrain) out.push(`track ${t.id}: refrain is for episodes tracks only`);
  for (const k of ['open', 'continue'] as const) {
    if (!t.start[k].includes('{n}')) out.push(`track ${t.id}: start.${k} needs {n}, the number of the next item`);
    else if (/[{}]/.test(t.start[k].replace('{n}', ''))) out.push(`track ${t.id}: start.${k} takes one {n} and no other placeholder`);
  }
  if (/[{}]/.test(t.start.again)) out.push(`track ${t.id}: start.again takes no placeholder`);
  if (/[{}]/.test(t.start.cast_line)) out.push(`track ${t.id}: start.cast_line takes no placeholder`);
  return out;
}

/**
 * A track's completion block (GDD §7) against its cases: the completion screen lists each case's `debrief.rule`, so a
 * rule must not be written again in the block or in an arc scene (one source of truth). The duplication check is an
 * exact match only (case and whitespace ignored): a reworded rule is not caught, so reviewers still read for it. The
 * „Ak sa to už stalo“ pointer names a trusted adult with the exact phrase „dospelému, ktorému dôveruješ“ (Red Line 8).
 */
export function completionIssues(t: Track, cases: Record<string, TrackItem>): string[] {
  const out: string[] = [];
  const done = t.completion;
  const norm = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
  const blockText = norm([done.stamp, done.badge, done.badge_note ?? '', done.done, done.card, done.rules_title, done.if_it_happened].join(' '));
  const trackCases = t.cases.map((x) => cases[x]).filter((x): x is TrackItem => !!x);
  for (const c of trackCases) {
    const rule = norm(itemRule(c));
    if (blockText.includes(rule)) out.push(`track ${t.id}: completion repeats the rule of ${c.id}; the completion screen lists it already`);
    for (const other of trackCases) {
      const scene = 'arc_scene' in other ? other.arc_scene : undefined;
      if (!scene) continue;
      const sceneText = norm([scene.stamp, scene.closing ?? '', ...scene.lines.map((l) => l.text)].join(' '));
      if (sceneText.includes(rule)) out.push(`case ${other.id}: arc_scene repeats the rule of ${c.id}; the completion screen lists it`);
    }
  }
  if (!/dospelému, ktorému dôveruješ/.test(done.if_it_happened)) out.push(`track ${t.id}: completion.if_it_happened must name a trusted adult („dospelému, ktorému dôveruješ“) (Red Line 8)`);
  return out;
}

/** „All of the above“ style options (and „none“, „both“): never in a recap (plan package 6). */
export const ALL_OF_ABOVE_RE = /všetk[oy]\s+(?:vyššie|uveden|možnost|odpoved)|žiadn[aáey]\s+z\s+(?:nich|vyššie|možností|odpovedí)|obe\s+(?:možnosti|odpovede)|aj\s+[A-C]\s+aj\s+[A-C]/iu;
/** A negated or trick question („Čo nie je správne?“, „Ktorá NIE…“): never in a recap. */
export const NEGATED_QUESTION_RE = /nesprávn|nie\s+je\s+(?:správn|bezpečn|dobr|pravd)|\bNIE\b|ktor\S*\s+(?:z\s+\S+\s+)?nie\b|čo\s+by\s+sa\s+nemalo/u;

/**
 * „Opakovanie“ rules (plan package 6): every question is about a case or episode of the track and every one of them is
 * asked at least once; an option with `tells_adult: true` is the right answer (Red Line 8: telling a trusted adult is
 * never wrong); no „all of the above“ options, no negated questions, no exclamation marks (Red Line 5). Three options
 * and one right answer are schema rules (RecapQuestionSchema). Pure, unit-tested.
 */
export function recapIssues(t: Track): string[] {
  const r = t.recap;
  if (!r) return [];
  const out: string[] = [];
  const where = `track ${t.id} recap`;
  const asked = new Set(r.questions.map((q) => q.item));
  r.questions.forEach((q, k) => {
    const at = `${where} question ${k + 1}`;
    if (!t.cases.includes(q.item)) out.push(`${at}: item "${q.item}" is not a case or episode of this track`);
    for (const o of q.options) {
      if (o.tells_adult && !o.correct) out.push(`${at}: option "${o.id}" has tells_adult: true but is a wrong answer (Red Line 8)`);
      if (ALL_OF_ABOVE_RE.test(o.text)) out.push(`${at}: option "${o.id}" is an „all of the above“ style option`);
    }
    if (NEGATED_QUESTION_RE.test(q.question)) out.push(`${at}: the question is negated; ask for the safe action instead`);
  });
  for (const id of t.cases) if (!asked.has(id)) out.push(`${where}: no question about ${id}; ask about every rule of the track`);
  for (const [path, s] of strings(r)) if (s.includes('!')) out.push(`${where}: ${path.join('.')}: no exclamation marks in teaching text (Red Line 5)`);
  return out;
}

/** Option-length warnings for a recap, as `optionLengthWarnings` does for cases and episodes. */
export function recapLengthWarnings(t: Track): string[] {
  const out: string[] = [];
  t.recap?.questions.forEach((q, k) => {
    const key = q.options.find((o) => o.correct);
    const others = q.options.filter((o) => !o.correct);
    if (!key || others.length === 0) return;
    const avg = others.reduce((n, o) => n + o.text.trim().length, 0) / others.length;
    const len = key.text.trim().length;
    if (len > LENGTH_RATIO * avg) out.push(`track ${t.id} recap question ${k + 1}: right option "${key.id}" is ${len} characters, ${(len / avg).toFixed(1)}× the average ${Math.round(avg)} of the others`);
  });
  return out;
}

/**
 * Keeps „O hre“ and the adults' feedback lists in step with the content (Roman, 2026-12-15: they must be updated with
 * every change prepared for deployment). Every track title is named in about.yaml, and every case and episode has
 * its option „<ID prefix> <title>“ (e.g. „D1 Zámok“) in CASE_OPTIONS of src/feedback/comment.ts, which the issue
 * forms and the feedback server must match (tests/unit/feedback.test.ts, feedback-server.test.ts).
 */
export function syncIssues(tracks: Track[], items: Record<string, TrackItem>, about: About): string[] {
  const out: string[] = [];
  const optionFor = (id: string, item: TrackItem) => `${(id.split('-')[0] ?? id).toUpperCase()} ${item.title}`;
  const aboutText = about.sections.flatMap((s) => [...aboutLines(s.text, true), ...aboutLines(s.text, false)]).join(' ');
  const known = new Set<string>();
  for (const t of tracks) {
    if (!aboutText.includes(t.title)) out.push(`about.yaml: does not name the track „${t.title}“; describe every track on „O hre“`);
    for (const id of t.cases) {
      const item = items[id];
      if (!item) continue;
      const option = optionFor(id, item);
      known.add(option);
      if (!(CASE_OPTIONS as readonly string[]).includes(option)) out.push(`${t.kind === 'episodes' ? 'episode' : 'case'} ${id}: „${option}“ is missing from CASE_OPTIONS in src/feedback/comment.ts (also add it to server/feedback/src/core.ts and the issue forms)`);
    }
  }
  for (const o of CASE_OPTIONS) if (!known.has(o)) out.push(`src/feedback/comment.ts: CASE_OPTIONS lists „${o}“, which is no case or episode in tracks.yaml`);
  return out;
}

/** `pilot` defaults to src/config.ts PILOT; with false, `[DOPLNIŤ` placeholders are errors (placeholderIssues). */
export function loadContent(root: string, pilot: boolean = PILOT): LoadResult {
  const errors: string[] = [];
  const files: string[] = [];
  const tracksFile = parseFile(TracksFileSchema, join(root, 'tracks.yaml'), root, errors, files);
  const sourcesFile = parseFile(SourcesFileSchema, join(root, 'sources.yaml'), root, errors, files);
  const help: Help | null = parseFile(HelpFileSchema, join(root, 'help.yaml'), root, errors, files);

  if (help) errors.push(...helpIssues(help));
  const about: About | null = parseFile(AboutFileSchema, join(root, 'about.yaml'), root, errors, files);
  if (about) errors.push(...aboutIssues(about));
  const legal: Legal | null = parseFile(LegalFileSchema, join(root, 'legal.yaml'), root, errors, files);
  if (legal) errors.push(...legalIssues(legal));
  const sources = sourcesFile?.sources ?? [];
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  if (sourceMap.size !== sources.length) errors.push('sources.yaml: source ids must be unique');

  const tracks = tracksFile?.tracks ?? [];
  if (new Set(tracks.map((t) => t.id)).size !== tracks.length) errors.push('tracks.yaml: track ids must be unique');
  for (const t of tracks) errors.push(...trackIssues(t), ...recapIssues(t));
  errors.push(...schoolIssues(tracks));

  const cases: Record<string, Case> = {};
  const casesDir = join(root, 'cases');
  const trackDirs = existsSync(casesDir) ? readdirSync(casesDir, { withFileTypes: true }).filter((d) => d.isDirectory()) : [];
  for (const dir of trackDirs) {
    for (const f of readdirSync(join(casesDir, dir.name)).filter((n) => n.endsWith('.yaml')).sort()) {
      const path = join(casesDir, dir.name, f);
      const c = parseFile(CaseSchema, path, root, errors, files);
      if (!c) continue;
      const rel = relative(root, path);
      if (basename(f, '.yaml') !== c.id) errors.push(`${rel}: file name must be <id>.yaml (id is "${c.id}")`);
      if (dir.name !== c.track) errors.push(`${rel}: lives in cases/${dir.name}/ but says track: ${c.track}`);
      if (cases[c.id]) errors.push(`${rel}: case id "${c.id}" is used twice`);
      cases[c.id] = c;
      errors.push(...caseIssues(c, tracks.find((t) => t.id === c.track), sourceMap));
    }
  }

  const episodes: Record<string, Episode> = {};
  const episodesDir = join(root, 'episodes');
  const episodeFiles = existsSync(episodesDir) ? readdirSync(episodesDir).filter((n) => n.endsWith('.yaml')).sort() : [];
  for (const f of episodeFiles) {
    const path = join(episodesDir, f);
    const e = parseFile(EpisodeSchema, path, root, errors, files);
    if (!e) continue;
    const rel = relative(root, path);
    if (basename(f, '.yaml') !== e.id) errors.push(`${rel}: file name must be <id>.yaml (id is "${e.id}")`);
    if (episodes[e.id] || cases[e.id]) errors.push(`${rel}: id "${e.id}" is used twice`);
    episodes[e.id] = e;
    errors.push(...episodeIssues(e, tracks.find((t) => t.id === e.track), sourceMap));
  }

  for (const t of tracks) {
    t.cases.forEach((cid, i) => {
      const c = t.kind === 'episodes' ? episodes[cid] : cases[cid];
      const file = t.kind === 'episodes' ? `episodes/${cid}.yaml` : `cases/${t.id}/${cid}.yaml`;
      if (!c) errors.push(`track ${t.id}: "${cid}" has no file ${file}`);
      else if (c.number !== i + 1) errors.push(`${t.kind === 'episodes' ? 'episode' : 'case'} ${cid}: number is ${c.number} but it is number ${i + 1} in tracks.yaml`);
    });
  }
  for (const t of tracks) errors.push(...completionIssues(t, t.kind === 'episodes' ? episodes : cases));
  for (const c of Object.values(cases)) {
    if (!tracks.some((t) => t.kind === 'cases' && t.cases.includes(c.id))) errors.push(`case ${c.id}: not listed in tracks.yaml under track ${c.track}`);
  }
  for (const e of Object.values(episodes)) {
    if (!tracks.some((t) => t.kind === 'episodes' && t.cases.includes(e.id))) errors.push(`episode ${e.id}: not listed in tracks.yaml under track ${e.track}`);
  }

  if (about) errors.push(...syncIssues(tracks, { ...cases, ...episodes }, about));

  const checked: [string, unknown][] = [['tracks.yaml', tracksFile], ['sources.yaml', sourcesFile], ['help.yaml', help], ['about.yaml', about], ['legal.yaml', legal]];
  for (const c of Object.values(cases)) checked.push([`cases/${c.track}/${c.id}.yaml`, c]);
  for (const e of Object.values(episodes)) checked.push([`episodes/${e.id}.yaml`, e]);
  for (const [file, value] of checked) errors.push(...placeholderIssues(file, value, pilot));

  const warnings = [...[...Object.values(cases), ...Object.values(episodes)].flatMap(optionLengthWarnings), ...tracks.flatMap(recapLengthWarnings)];

  const ok = errors.length === 0 && tracksFile && help && about && legal;
  return { content: ok ? { tracks, cases, episodes, help, about, legal } : null, sources, errors, warnings, files };
}
