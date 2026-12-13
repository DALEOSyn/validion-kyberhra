/**
 * Makes one school access code for the school edition (server/school/README.md).
 *
 *   npx tsx scripts/school-code.ts <licence-id> <until YYYY-MM-DD>
 *   npx tsx scripts/school-code.ts zs-lipova-2027 2028-08-31
 *
 * Prints the code (send it to the school with the licence, then do not keep it) and the JSON entry for the
 * SCHOOL_LICENCES secret, which holds only the code's SHA-256 hash. The licence id names the licence, never a person.
 */
import { randomInt } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { normaliseCode, parseLicences, sha256, type Licence } from '../server/school/src/core.ts';

/** Crockford base32 without I, L, O, U: easy to read aloud and to type on a classroom device. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newCode(): string {
  const chars = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

export async function licenceFor(id: string, until: string, code: string): Promise<Licence> {
  const entry = { id, until, hash: await sha256(normaliseCode(code)) };
  if (parseLicences(JSON.stringify([entry])).length !== 1) throw new Error('Licence id must be 3–40 of a–z, 0–9 and -, and until a date YYYY-MM-DD.');
  return entry;
}

// pathToFileURL encodes spaces and other characters the same way import.meta.url does (a plain `file://` + path
// never matched in a folder such as "claude workspace", so the script printed nothing).
function runDirectly(): boolean {
  try {
    return !!process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (runDirectly()) {
  const [id, until] = process.argv.slice(2);
  if (!id || !until) {
    console.error('Usage: npx tsx scripts/school-code.ts <licence-id> <until YYYY-MM-DD>');
    process.exit(1);
  }
  const code = newCode();
  const entry = await licenceFor(id, until, code);
  console.log(`Access code for ${id}: ${code}`);
  console.log('Add this entry to the SCHOOL_LICENCES JSON array:');
  console.log(JSON.stringify(entry));
}
