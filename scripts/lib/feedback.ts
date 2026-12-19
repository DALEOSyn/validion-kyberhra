/**
 * Pilot feedback captured as GitHub issues (issue forms in .github/ISSUE_TEMPLATE/), exported into the repository
 * as docs/feedback/feedback.csv and docs/feedback/SUMMARY.md by scripts/feedback-export.ts. See docs/FEEDBACK.md.
 * Pure functions, unit-tested in tests/unit/feedback.test.ts.
 * Kind `hra`: a comment from the game's comment box (src/feedback/comment.ts), which an adult copied or e-mailed and
 * a maintainer pasted into an issue labelled `spatna-vazba` + `hra` in this repository, or which an adult sent with
 * „Odoslať“ and server/feedback/ filed in the private feedback repository (with a `### Verzia hry` field). It has no
 * issue form; its field order is HRA_ORDER. Issues from the private repository carry `source` (see Row.ref).
 */
import { CASE_OPTIONS, HRA_LABELS, WHOLE_GAME } from '../../src/feedback/comment.ts';

export { CASE_OPTIONS, WHOLE_GAME };

/** Every feedback issue carries this label; the form label says which kind it is. */
export const FEEDBACK_LABEL = 'spatna-vazba';
/** A maintainer adds this label after checking an issue for personal data. Only approved issues are exported. */
export const APPROVED_LABEL = 'schvalene';
/** A maintainer adds this label to keep an issue out of the export even if approved (personal data, spam, off-topic). */
export const HIDE_LABEL = 'skryt';

export const KINDS = {
  lekcia: 'Pilotná hodina (učiteľ)',
  recenzia: 'Odborná recenzia',
  pripomienka: 'Pripomienka alebo chyba',
  hra: 'Komentár z hry',
} as const;
export type Kind = keyof typeof KINDS;

/** The question labels used in the issue forms. Tests check the forms use exactly these. */
export const F = {
  track: 'Trasa',
  cases: 'Prípady',
  case: 'Prípad',
  children: 'Počet detí na hodine',
  finished: 'Koľko detí dokončilo aspoň jeden prípad',
  minutes: 'Koľko minút trval jeden prípad (zvyčajne)',
  fun: 'Bavilo vás to? (počet hlasov)',
  clear: 'Bolo to zrozumiteľné? (počet hlasov)',
  stuck: 'Kde sa deti zasekli',
  quotes: 'Čo povedali deti (bez mien)',
  upset: 'Bol niekto rozrušený',
  again: 'Použili by ste hru znova',
  listok: 'Lístky A a B (nepovinné)',
  /** Added 2026-12-19 (sceptic 3); issues filed before it have no such field and parse as before. */
  link: 'Odkaz na hodinu alebo QR kód (nepovinné)',
  role: 'Odbornosť',
  area: 'Oblasť',
  severity: 'Závažnosť',
  where: 'Kde presne (citát alebo obrazovka)',
  comment: 'Pripomienka',
  suggestion: 'Návrh zmeny',
  type: 'Typ',
  device: 'Zariadenie a prehliadač',
  who: HRA_LABELS.who,
  rating: HRA_LABELS.rating,
  version: HRA_LABELS.version,
  privacy: 'Ochrana súkromia',
} as const;

/** Kinds that have an issue form in .github/ISSUE_TEMPLATE/ (`hra` comes from the game's comment box instead). */
export const FORM_KINDS = ['lekcia', 'recenzia', 'pripomienka'] as const satisfies readonly Kind[];

/**
 * Field order of a `hra` comment, fixed by the game (src/feedback/comment.ts commentBody) and the server
 * (server/feedback/src/core.ts issueBody, which adds the version; pasted comments have no version field).
 */
export const HRA_ORDER = [F.who, F.case, F.rating, F.comment, F.version] as const;

/** Case titles as offered in the forms' dropdowns and the game's comment box: CASE_OPTIONS, WHOLE_GAME (imported above). */
export const AREA_OPTIONS = ['Text a jazyk', 'Vek a náročnosť', 'Tón a emočná bezpečnosť', 'Fakty a zdroje', 'Pomoc a kontakty', 'Ovládanie a prístupnosť'] as const;
export const SEVERITY_OPTIONS = ['Blokuje vydanie', 'Dôležité', 'Drobnosť'] as const;
/** How the teacher opened the lesson („Pre učiteľov“, docs/CONTENT_SCHEMA.md §15). No commas: answers are split on them. */
export const LINK_OPTIONS = ['Odkaz', 'QR kód', 'Na tabuli', 'Rovnaké zariadenie ako minule', 'Nepoužité'] as const;

export interface Issue {
  number: number;
  title: string;
  body: string | null;
  state: string;
  created_at: string;
  html_url: string;
  labels: (string | { name?: string })[];
  pull_request?: unknown;
  /** When the body or title was last edited (null: never). */
  last_edited_at?: string | null;
  /** When the APPROVED_LABEL was last added. */
  approved_at?: string | null;
  /** Short name of the repository the issue is in, when it is not this one (e.g. "feedback" for the private repo). */
  source?: string;
}

export interface Row {
  number: number;
  /** "12" for an issue in this repository, "feedback#12" for one from another repository (Issue.source). */
  ref: string;
  kind: Kind | 'ina';
  state: string;
  created: string;
  cases: string[];
  severity: string;
  fields: Record<string, string>;
  url: string;
}

const NO_RESPONSE = '_No response_';

/** Earlier question labels → current label, so issues filed with an older form still parse (renamed 2026-12-19). */
export const LEGACY_LABELS: Readonly<Record<string, string>> = { 'Vstupný lístok (nepovinné)': F.listok };

/**
 * Splits a rendered issue-form body ("### Label\n\nvalue", fields in form order) into label → value. `order` is the
 * form's question labels in order. Each header is taken as the LAST "### Label" line before the next field's header,
 * so a fake header typed into an answer cannot replace a later field's value. Limit: a fake copy of a field's own
 * header typed inside that same answer moves the text before it into the previous field (free text only; the
 * summary uses dropdown answers only). Empty answers become "".
 */
export function parseFormBody(body: string, order: readonly string[]): Record<string, string> {
  const lines = body.replace(/\r\n/g, '\n').split('\n').map((l) => {
    const old = l.trimEnd().startsWith('### ') ? LEGACY_LABELS[l.trimEnd().slice(4)] : undefined;
    return old ? `### ${old}` : l;
  });
  const found: [string, number][] = [];
  let limit = lines.length;
  for (const label of [...order].reverse()) {
    let at = -1;
    for (let i = limit - 1; i >= 0; i--) if (lines.at(i)?.trimEnd() === `### ${label}`) { at = i; break; }
    if (at >= 0) { found.unshift([label, at]); limit = at; }
  }
  const out: Record<string, string> = {};
  found.forEach(([label, at], k) => {
    const value = lines.slice(at + 1, found.at(k + 1)?.[1] ?? lines.length).join('\n').trim();
    out[label] = value === NO_RESPONSE ? '' : value;
  });
  return out;
}

/** Question labels in form order, per feedback kind, read from the issue forms (form `labels` name the kind). */
export function formOrders(forms: { labels?: string[]; body: { type: string; attributes?: { label?: string } }[] }[]): Partial<Record<Kind, string[]>> {
  const out: Partial<Record<Kind, string[]>> = { hra: [...HRA_ORDER] };
  for (const f of forms) {
    const kind = kindOf(f.labels ?? []);
    if (kind !== 'ina') out[kind] = f.body.filter((b) => b.type !== 'markdown').map((b) => b.attributes?.label ?? '');
  }
  return out;
}

/** Keeps only answers that are options of a dropdown (comma-separated for multi-select); free text is dropped. */
export function onlyOptions(value: string, options: readonly string[]): string {
  return value.split(/,\s*/).map((v) => v.trim()).filter((v) => options.includes(v)).join(', ');
}

function labelNames(issue: Issue): string[] {
  return issue.labels.map((l) => (typeof l === 'string' ? l : (l.name ?? '')));
}

export function kindOf(labels: string[]): Kind | 'ina' {
  for (const k of Object.keys(KINDS) as Kind[]) if (labels.includes(k)) return k;
  return 'ina';
}

/** Case codes (J1…T4, or "Celá hra") named in a dropdown answer. */
export function casesIn(value: string): string[] {
  if (!value) return [];
  return value
    .split(/,\s*/)
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => (v === WHOLE_GAME ? WHOLE_GAME : (v.split(' ')[0] ?? v)));
}

/** True when an approved issue was edited after its approval, or the approval time is unknown: it needs a new check. */
export function needsReapproval(i: Issue): boolean {
  if (!i.approved_at) return true;
  return !!i.last_edited_at && i.last_edited_at >= i.approved_at;
}

/** Issue numbers that carry the approval label but must not be exported until a maintainer checks them again. */
export function staleApprovals(issues: Issue[]): number[] {
  return issues.filter((i) => labelNames(i).includes(APPROVED_LABEL) && needsReapproval(i)).map((i) => i.number);
}

/** Feedback issues to export: labelled, approved after their last edit, not hidden, not pull requests. */
export function toRows(issues: Issue[], orders: Partial<Record<Kind, string[]>>): Row[] {
  return issues
    .filter((i) => !i.pull_request)
    .filter((i) => {
      const l = labelNames(i);
      return l.includes(FEEDBACK_LABEL) && l.includes(APPROVED_LABEL) && !l.includes(HIDE_LABEL) && !needsReapproval(i);
    })
    .map((i) => {
      const kind = kindOf(labelNames(i));
      const fields = parseFormBody(i.body ?? '', (kind === 'ina' ? undefined : orders[kind]) ?? []);
      delete fields[F.privacy];
      return {
        number: i.number,
        ref: i.source ? `${i.source}#${i.number}` : String(i.number),
        kind,
        state: i.state,
        created: i.created_at.slice(0, 10),
        cases: casesIn(onlyOptions(fields[F.cases] ?? fields[F.case] ?? '', [...CASE_OPTIONS, WHOLE_GAME])),
        severity: onlyOptions(fields[F.severity] ?? '', SEVERITY_OPTIONS),
        fields,
        url: i.html_url,
      };
    })
    .sort((a, b) => refSource(a).localeCompare(refSource(b)) || a.number - b.number);
}

/** "" for this repository (sorted first), else the source name. */
function refSource(r: Row): string {
  return r.ref.includes('#') ? (r.ref.split('#')[0] ?? '') : '';
}

function csvCell(s: string): string {
  // Leading = + - @ would run as a formula in a spreadsheet; prefix them so the cell stays text.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One CSV row per issue: fixed columns first, then every form question in the order of F. */
export function toCsv(rows: Row[]): string {
  const questions = Object.values(F).filter((q) => q !== F.privacy);
  const head = ['issue', 'druh', 'stav', 'datum', 'pripady', ...questions];
  const lines = [head.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push([r.ref, r.kind, r.state, r.created, r.cases.join(' '), ...questions.map((q) => r.fields[q] ?? '')].map(csvCell).join(','));
  }
  return lines.join('\n') + '\n';
}

/** A short Markdown overview for triage: counts per kind and case, and open expert items by severity. */
export function toSummary(rows: Row[], generatedAt: string): string {
  const count = (pred: (r: Row) => boolean) => rows.filter(pred).length;
  const out: string[] = [];
  out.push('# Spätná väzba z pilotu', '');
  out.push(`Vygenerované ${generatedAt} skriptom \`scripts/feedback-export.ts\` zo schválených issues (\`${FEEDBACK_LABEL}\` + \`${APPROVED_LABEL}\`). Needitujte ručne. Voľný text je iba v \`feedback.csv\`.`, '');
  out.push('| Druh | Spolu | Otvorené |', '| --- | --- | --- |');
  for (const k of Object.keys(KINDS) as Kind[]) out.push(`| ${KINDS[k]} | ${count((r) => r.kind === k)} | ${count((r) => r.kind === k && r.state === 'open')} |`);
  out.push('', '| Prípad | Hodiny | Recenzie | Pripomienky | Z hry |', '| --- | --- | --- | --- | --- |');
  for (const c of [...CASE_OPTIONS.map((o) => o.split(' ')[0] ?? o), WHOLE_GAME]) {
    const n = (k: Kind) => count((r) => r.kind === k && r.cases.includes(c));
    out.push(`| ${c} | ${n('lekcia')} | ${n('recenzia')} | ${n('pripomienka')} | ${n('hra')} |`);
  }
  const ratings = rows.filter((r) => r.kind === 'hra').map((r) => Number(onlyOptions(r.fields[F.rating] ?? '', ['1', '2', '3', '4', '5']))).filter((n) => n >= 1);
  if (ratings.length) {
    const avg = Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
    out.push('', `Hodnotenie z hry: priemer ${avg} z 5, počet hodnotení ${ratings.length}.`);
  }
  const lessons = rows.filter((r) => r.kind === 'lekcia');
  const mins = lessons.map((r) => Number.parseFloat((r.fields[F.minutes] ?? '').replace(',', '.'))).filter((m) => Number.isFinite(m));
  if (mins.length) {
    const sorted = [...mins].sort((a, b) => a - b);
    const median = sorted.length % 2 ? (sorted.at(sorted.length >> 1) ?? 0) : ((sorted.at((sorted.length >> 1) - 1) ?? 0) + (sorted.at(sorted.length >> 1) ?? 0)) / 2;
    out.push('', `Dĺžka prípadu podľa učiteľov: medián ${median} min z ${mins.length} hodín (cieľ 7–9 min).`);
  }
  const links = lessons.map((r) => onlyOptions(r.fields[F.link] ?? '', LINK_OPTIONS)).filter(Boolean);
  if (links.length) out.push('', `Otvorenie hodiny: ${LINK_OPTIONS.map((o) => `${o} ${links.filter((l) => l === o).length}`).join(', ')} (z ${links.length} hodín, ktoré to uviedli).`);
  const open = rows.filter((r) => r.state === 'open' && r.kind === 'recenzia');
  if (open.length) {
    out.push('', '## Otvorené odborné pripomienky', '');
    for (const sev of ['Blokuje vydanie', 'Dôležité', 'Drobnosť', '']) {
      for (const r of open.filter((x) => x.severity === sev)) {
        out.push(`- ${r.ref.includes('#') ? r.ref : `#${r.ref}`} · ${sev || 'bez závažnosti'} · ${r.cases.join(', ') || '—'} · ${onlyOptions(r.fields[F.area] ?? '', AREA_OPTIONS)}`);
      }
    }
  }
  return out.join('\n') + '\n';
}
