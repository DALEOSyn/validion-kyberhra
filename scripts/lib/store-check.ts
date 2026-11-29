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

/** The problems in a built store site; empty when it is fine. `extraHosts`: e.g. the host of FEEDBACK_ENDPOINT. */
export function storeProblems(files: readonly BuiltFile[], extraHosts: readonly string[] = []): string[] {
  const problems: string[] = [];
  const needles = [...FEEDBACK_MARKERS, ...SEND_MARKERS, ...extraHosts.filter(Boolean)];
  for (const f of files) {
    const lower = f.text.toLowerCase();
    for (const n of needles) if (lower.includes(n.toLowerCase())) problems.push(`${f.name}: contains "${n}" (no feedback endpoint or „Odoslať“ in a store build)`);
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
