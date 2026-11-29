/**
 * `tsx scripts/store-check.ts [dir]` (default dist-store), run by `npm run build:store`: fails when the store build
 * contains the comment server's host or the „Odoslať“ code, when its CSP allows any other origin, or when it lacks
 * the parental gate. The host in FEEDBACK_ENDPOINT or VITE_FEEDBACK_ENDPOINT, when set, is refused as well.
 */
import { resolve } from 'node:path';
import { endpointHost, readBuiltFiles, storeProblems } from './lib/store-check.ts';

const dir = resolve(process.argv[2] ?? 'dist-store');
const hosts = [process.env['FEEDBACK_ENDPOINT'], process.env['VITE_FEEDBACK_ENDPOINT']].map(endpointHost).filter((h): h is string => !!h);
const files = readBuiltFiles(dir);
const problems = storeProblems(files, hosts);
if (problems.length) {
  console.error(`store-check: ${problems.length} problem(s) in ${dir}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`store-check: ${files.length} files in ${dir}, no feedback endpoint, connect-src 'self', parental gate present.`);
