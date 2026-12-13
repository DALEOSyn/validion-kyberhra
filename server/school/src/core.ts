/**
 * School edition gate (docs: server/school/README.md). Platform-neutral: standard Request in, Response out.
 *
 * A school types the access code VALIDION sent with its licence once per device. If the code matches a licence that
 * has not expired, the gate sets a signed cookie that names only the licence id and its end date, and from then on
 * serves the game's own static files. Nothing about a child or a teacher is read, stored or logged: no accounts, no
 * IP or user-agent logging, no analytics. The cookie is strictly necessary for the licensed service.
 */

export interface Licence {
  /** Short licence id chosen by VALIDION, e.g. "zs-lipova-2027". No personal data. */
  id: string;
  /** Hex SHA-256 of the normalised access code (see normaliseCode). The code itself is never stored. */
  hash: string;
  /** Last day of the licence, ISO date (YYYY-MM-DD), inclusive, Europe/Bratislava calendar day. */
  until: string;
}

export interface AssetFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface SchoolEnv {
  /** JSON array of Licence objects. Set as a secret: `wrangler secret put SCHOOL_LICENCES`. */
  SCHOOL_LICENCES?: string;
  /** Random secret (32+ characters) that signs the cookie. `wrangler secret put SESSION_SECRET`. */
  SESSION_SECRET?: string;
  /** The game's static files (Workers static assets binding). */
  ASSETS: AssetFetcher;
}

export interface SchoolDeps {
  /** Client IP, used only for the in-memory rate limit of code attempts, hashed with a random salt, never logged. */
  ip?: string | null;
  /** Current time, for tests. */
  now?: () => Date;
}

export const COOKIE = 'vk_skola';
export const GATE_PATH = '/_skola';
export const ENTER_PATH = '/_skola/vstup';
export const LEAVE_PATH = '/_skola/odhlasit';
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY = 512;

/** Upper case, without spaces and dashes, so „abcd-efgh-jkmn“ and „ABCDEFGHJKMN“ are the same code. */
export function normaliseCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]+/g, '');
}

const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function hmac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** End of the licence's last day: 22:00 UTC is midnight in Bratislava in summer time (licences end on 31 August); in winter it is an hour early. */
export function endOf(until: string): number {
  return Date.parse(`${until}T22:00:00Z`);
}

export function parseLicences(raw: string | undefined): Licence[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.filter(
    (l): l is Licence =>
      typeof l === 'object' && l !== null &&
      typeof (l as Licence).id === 'string' && /^[a-z0-9-]{3,40}$/.test((l as Licence).id) &&
      typeof (l as Licence).hash === 'string' && /^[0-9a-f]{64}$/.test((l as Licence).hash) &&
      typeof (l as Licence).until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((l as Licence).until) &&
      !Number.isNaN(endOf((l as Licence).until)),
  );
}

export async function makeCookieValue(secret: string, l: Licence): Promise<string> {
  const body = `${l.id}.${l.until}`;
  return `${body}.${await hmac(secret, body)}`;
}

/** Returns the licence the cookie names if the signature is good, the licence still exists and has not ended. */
export async function checkCookie(secret: string, value: string | undefined, licences: Licence[], now: number): Promise<Licence | null> {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [id, until, sig] = parts as [string, string, string];
  if (!sameString(await hmac(secret, `${id}.${until}`), sig)) return null;
  const l = licences.find((x) => x.id === id && x.until === until);
  if (!l || now >= endOf(l.until)) return null;
  return l;
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return undefined;
}

// --- rate limit for code attempts (best effort, per running instance) ---
// Workers forbid random values at global scope, so the salt is made on first use.
let salt: string | null = null;
const attempts = new Map<string, { n: number; since: number }>();

async function clientKey(ip: string | null | undefined): Promise<string> {
  salt ??= crypto.getRandomValues(new Uint8Array(16)).join('.');
  return sha256(`${salt}|${ip ?? 'unknown'}`);
}

/** Too many wrong codes from this client in the window? Only wrong codes count, so a class behind one school address can sign in. */
function blocked(key: string, now: number): boolean {
  for (const [k, a] of attempts) if (now - a.since > WINDOW_MS) attempts.delete(k);
  return (attempts.get(key)?.n ?? 0) >= MAX_ATTEMPTS;
}

function countFailure(key: string, now: number): void {
  const a = attempts.get(key);
  if (!a || now - a.since > WINDOW_MS) attempts.set(key, { n: 1, since: now });
  else a.n += 1;
}

/** For tests: forget all attempts. */
export function resetAttempts(): void {
  attempts.clear();
}

const GATE_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
};

export type GateMessage = 'none' | 'wrong' | 'expired' | 'busy' | 'left';

const MESSAGES: Record<Exclude<GateMessage, 'none'>, string> = {
  wrong: 'Tento kód nepoznáme. Skontrolujte ho a skúste znova.',
  expired: 'Licencia k tomuto kódu sa skončila. Novú licenciu objednáte u VALIDION.',
  busy: 'Veľa pokusov za krátky čas. Skúste to znova o 10 minút.',
  left: 'Školská verzia je na tomto zariadení odhlásená.',
};

export function gatePage(message: GateMessage): string {
  const note = message === 'none' ? '' : `<p role="alert" id="chyba" class="note">${MESSAGES[message]}</p>`;
  const invalid = message === 'wrong' || message === 'expired' || message === 'busy' ? ' aria-invalid="true" aria-describedby="chyba" autofocus' : '';
  return `<!DOCTYPE html>
<html lang="sk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Validko pre školy: prístupový kód</title>
<style>
body{font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.5;color:#14213d;background:#fff}
h1{font-size:1.5rem}label{display:block;font-weight:600;margin-top:1rem}
input{font:inherit;font-size:1.25rem;letter-spacing:.1em;padding:.5rem;width:100%;box-sizing:border-box;border:2px solid #14213d;border-radius:.4rem}
button{font:inherit;margin-top:1rem;padding:.6rem 1.2rem;border:0;border-radius:.4rem;background:#14213d;color:#fff;min-height:44px}
input:focus,button:focus{outline:3px solid #14213d;outline-offset:2px}.note{border-left:4px solid #b00020;padding-left:.75rem}
@media (prefers-color-scheme:dark){body{background:#10141f;color:#eef}input{background:#10141f;color:#eef;border-color:#eef}button{background:#eef;color:#10141f}input:focus,button:focus{outline-color:#f2a900}.note{border-left-color:#ff6b81}}
</style>
</head>
<body>
<main>
<h1>Validko pre školy</h1>
<p>Toto je školská verzia hry. Zadajte prístupový kód, ktorý vaša škola dostala od VALIDION spolu s licenciou. Na každom zariadení to stačí urobiť raz.</p>
${note}
<form method="post" action="${ENTER_PATH}">
<label for="kod">Prístupový kód školy</label>
<input id="kod" name="kod" autocomplete="off" autocapitalize="characters" spellcheck="false" required maxlength="40"${invalid}>
<button type="submit">Pokračovať</button>
</form>
<p>Kód neobsahuje údaje o žiakoch ani učiteľoch. Zariadenie si zapamätá len označenie licencie a dátum jej konca.</p>
<p>Doma sa hrá zadarmo na adrese hra.validion.sk.</p>
</main>
</body>
</html>`;
}

/** Form posts must come from this site (a browser sends Origin on POST); blocks sign-in and sign-out from other sites. */
function sameOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get('origin');
  return origin === null || origin === url.origin;
}

function gate(message: GateMessage, status: number): Response {
  return new Response(gatePage(message), { status, headers: GATE_HEADERS });
}

function cookieHeader(value: string, maxAgeSeconds: number): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}; HttpOnly; Secure; SameSite=Lax`;
}

export async function handleSchool(request: Request, env: SchoolEnv, deps: SchoolDeps = {}): Promise<Response> {
  const now = (deps.now ?? (() => new Date()))().getTime();
  const url = new URL(request.url);
  const secret = env.SESSION_SECRET ?? '';
  if (secret.length < 32) return new Response('Školská verzia nie je nastavená.', { status: 503, headers: { 'cache-control': 'no-store' } });
  const licences = parseLicences(env.SCHOOL_LICENCES);

  if (url.pathname === ENTER_PATH) {
    if (request.method !== 'POST') return new Response(null, { status: 303, headers: { location: GATE_PATH } });
    if (!sameOrigin(request, url)) return new Response('Neplatná požiadavka.', { status: 403, headers: { 'cache-control': 'no-store' } });
    const key = await clientKey(deps.ip);
    if (blocked(key, now)) return gate('busy', 429);
    if (Number(request.headers.get('content-length') ?? '0') > MAX_BODY) return gate('wrong', 413);
    const text = (await request.text()).slice(0, MAX_BODY);
    const code = normaliseCode(new URLSearchParams(text).get('kod') ?? '');
    const hash = code ? await sha256(code) : '';
    const l = code ? licences.find((x) => sameString(x.hash, hash)) : undefined;
    if (!l) {
      countFailure(key, now);
      return gate('wrong', 401);
    }
    if (now >= endOf(l.until)) return gate('expired', 401);
    return new Response(null, {
      status: 303,
      headers: { location: '/', 'set-cookie': cookieHeader(await makeCookieValue(secret, l), (endOf(l.until) - now) / 1000), 'cache-control': 'no-store' },
    });
  }

  if (url.pathname === LEAVE_PATH) {
    if (request.method !== 'POST') return new Response(null, { status: 303, headers: { location: GATE_PATH } });
    if (!sameOrigin(request, url)) return new Response('Neplatná požiadavka.', { status: 403, headers: { 'cache-control': 'no-store' } });
    return new Response(gatePage('left'), { status: 200, headers: { ...GATE_HEADERS, 'set-cookie': cookieHeader('', 0) } });
  }

  const licence = await checkCookie(secret, readCookie(request, COOKIE), licences, now);
  if (url.pathname === GATE_PATH) return licence ? new Response(null, { status: 303, headers: { location: '/' } }) : gate('none', 200);
  if (!licence) {
    const wantsPage = request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html');
    return wantsPage ? gate('none', 401) : new Response('Chýba prístupový kód školy.', { status: 401, headers: { 'cache-control': 'no-store' } });
  }
  // wrangler.toml sets html_handling = "none" (no redirects the service worker could trip on), so a folder path is
  // served as its index.html here.
  if (url.pathname.endsWith('/')) {
    url.pathname += 'index.html';
    return env.ASSETS.fetch(new Request(url.toString(), request));
  }
  return env.ASSETS.fetch(request);
}
