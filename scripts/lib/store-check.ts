import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Checks a store build (VITE_STORE=1, store/README.md) after it is written: no network request may leave the app, so
 * the comment server's host and the „Odoslať“ code must not be in any built file, and the CSP must allow only the
 * app's own origin. Pure over a list of files, unit-tested in tests/unit/store-check.test.ts; scripts/store-check.ts
 * runs it on dist-store/.
 */

/** Always refused in a store build: the Cloudflare Workers domain and the Worker's name (server/feedback/wrangler.toml). */
export const FEEDBACK_MARKERS = ['workers.dev', 'kancelaria-stopa-feedback'] as const;
/** The honeypot field exists only next to „Odoslať“ (src/ui/CommentBox.tsx), so it shows the send UI was built in. */
export const SEND_MARKERS = ['stopa_hp'] as const;
/**
 * „Pre učiteľov“ and its QR code are web-only (sceptic 2, 2026-12-19): a dynamic import behind `!__STORE__` in
 * src/app.tsx, so neither the screen nor the QR encoder is built, shipped or cached in the store app.
 */
export const TEACHER_MARKERS = ['Kopírovať odkaz pre triedu', 'Tento kód je z tejto triedy'] as const;
/**
 * Projector mode („Spustiť na tabuli“, src/ui/Board.tsx) is web-only too: every use is behind `!__STORE__`, so the
 * bundler drops the module from the store build.
 */
export const BOARD_MARKERS = ['Odhaliť odpoveď', 'Ukončiť tabuľu', 'Režim na tabuľu je pre učiteľov'] as const;
/**
 * Browser APIs that send data and have no use in the store build. (`fetch` is not listed: Vite's module-preload
 * helper uses it for the game's own chunks; the CSP `connect-src 'self'` covers it.)
 */
export const NETWORK_APIS = ['sendBeacon', 'XMLHttpRequest', 'WebSocket', 'EventSource'] as const;
/** Hosts that may appear in a URL in the built files: the SVG/XML namespaces. Help-screen hosts are added by the caller. */
export const BASE_ALLOWED_HOSTS = ['www.w3.org', 'w3.org'] as const;
/** The parental gate's field label (src/engine/gate.ts): its absence means the build is not the store flavour. */
export const GATE_MARKER = 'Výsledok číslom';

export interface BuiltFile {
  name: string;
  text: string;
}

/** The host of an endpoint URL, or null when it is empty or not a URL. */
export function endpointHost(raw: string | undefined): string | null {
  const v = (raw ?? '').trim();
  if (!v) return null;
  try {
    return new URL(v).host || null;
  } catch {
    return null;
  }
}

/** Every host of an http(s):// URL in `text`, lower case. */
export function urlHosts(text: string): string[] {
  return [...text.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)].map((m) => (m[1] ?? '').toLowerCase());
}

/** The hosts of the help screen's `url` fields (content/help.yaml), shown there as plain text, never as links. */
export function helpHosts(help: unknown): string[] {
  const entries = (help as { entries?: { url?: unknown }[] } | null)?.entries ?? [];
  return entries.flatMap((e) => (typeof e.url === 'string' ? [endpointHost(e.url) ?? ''] : [])).filter(Boolean).map((h) => h.toLowerCase());
}

/**
 * The problems in a built store site; empty when it is fine. `extraHosts`: refused hosts, e.g. the host of
 * FEEDBACK_ENDPOINT. `allowedHosts`: hosts that may appear as plain text (help screen), on top of BASE_ALLOWED_HOSTS;
 * any other http(s):// host in a built file is refused.
 */
export function storeProblems(files: readonly BuiltFile[], extraHosts: readonly string[] = [], allowedHosts: readonly string[] = []): string[] {
  const problems: string[] = [];
  const needles = [...FEEDBACK_MARKERS, ...SEND_MARKERS, ...extraHosts.filter(Boolean)];
  const allowed = new Set([...BASE_ALLOWED_HOSTS, ...allowedHosts.map((h) => h.toLowerCase())]);
  for (const f of files) {
    const lower = f.text.toLowerCase();
    for (const n of needles) if (lower.includes(n.toLowerCase())) problems.push(`${f.name}: contains "${n}" (no feedback endpoint or „Odoslať“ in a store build)`);
    for (const m of TEACHER_MARKERS) if (f.text.includes(m)) problems.push(`${f.name}: contains "${m}" (no „Pre učiteľov“ screen or QR code in a store build)`);
    for (const m of BOARD_MARKERS) if (f.text.includes(m)) problems.push(`${f.name}: contains "${m}" (no projector mode in a store build)`);
    for (const api of NETWORK_APIS) if (f.text.includes(api)) problems.push(`${f.name}: uses ${api} (no network API in a store build)`);
    for (const h of new Set(urlHosts(f.text))) if (!allowed.has(h)) problems.push(`${f.name}: URL host "${h}" is not on the allow-list (help-screen hosts and w3.org)`);
  }
  const index = files.find((f) => f.name === 'index.html');
  if (!index) problems.push('index.html: missing');
  else if (!/connect-src 'self';/.test(index.text)) problems.push("index.html: the CSP connect-src must be exactly 'self' in a store build");
  if (!files.some((f) => f.text.includes(GATE_MARKER))) problems.push(`no file contains the parental gate ("${GATE_MARKER}"): was this built with VITE_STORE=1?`);
  return problems;
}

/** Every text file under `dir` (fonts and images are skipped), with names relative to `dir`. */
export function readBuiltFiles(dir: string): BuiltFile[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  return walk(dir)
    .filter((p) => /\.(html|js|mjs|css|json|webmanifest|txt|svg)$/i.test(p))
    .map((p) => ({ name: relative(dir, p).split('\\').join('/'), text: readFileSync(p, 'utf8') }));
}
