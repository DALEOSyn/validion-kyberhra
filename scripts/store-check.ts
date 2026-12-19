/**
 * `tsx scripts/store-check.ts [dir]` (default dist-store), run by `npm run build:store`: fails when the store build
 * contains the comment server's host or the „Odoslať“ code, when its CSP allows any other origin, or when it lacks
 * the parental gate; when it uses sendBeacon, XMLHttpRequest, WebSocket or EventSource; or when any http(s):// host
 * other than w3.org and the help screen's plain-text hosts (content/help.yaml `url`) appears. The host in
 * FEEDBACK_ENDPOINT or VITE_FEEDBACK_ENDPOINT, when set, is refused as well.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { endpointHost, helpHosts, readBuiltFiles, storeProblems } from './lib/store-check.ts';

const dir = resolve(process.argv[2] ?? 'dist-store');
const hosts = [process.env['FEEDBACK_ENDPOINT'], process.env['VITE_FEEDBACK_ENDPOINT']].map(endpointHost).filter((h): h is string => !!h);
const files = readBuiltFiles(dir);
const allowed = helpHosts(parse(readFileSync(resolve(import.meta.dirname, '../content/help.yaml'), 'utf8')));
const problems = storeProblems(files, hosts, allowed);
if (problems.length) {
  console.error(`store-check: ${problems.length} problem(s) in ${dir}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`store-check: ${files.length} files in ${dir}, no feedback endpoint or network API, only allowed hosts, connect-src 'self', parental gate present, no teacher screen or projector mode.`);
