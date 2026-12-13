import { beforeEach, describe, expect, it } from 'vitest';
import {
  COOKIE, ENTER_PATH, GATE_PATH, LEAVE_PATH, checkCookie, endOf, gatePage, handleSchool, makeCookieValue,
  normaliseCode, parseLicences, resetAttempts, sha256, type Licence, type SchoolEnv,
} from '../../server/school/src/core.ts';
import { licenceFor, newCode } from '../../scripts/school-code.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SECRET = 'x'.repeat(40);
const CODE = 'ABCD-EFGH-JKMN';
const NOW = new Date('2027-10-01T08:00:00Z');
let lic: Licence;
let served: Request[];

async function env(licences?: Licence[]): Promise<SchoolEnv> {
  return {
    SESSION_SECRET: SECRET,
    SCHOOL_LICENCES: JSON.stringify(licences ?? [lic]),
    ASSETS: { fetch: async (r: Request) => { served.push(r); return new Response('game'); } },
  };
}
const req = (path: string, init: RequestInit = {}) => new Request(`https://skola.example${path}`, init);
const html = { headers: { accept: 'text/html' } };
const enter = (kod: string) =>
  req(ENTER_PATH, { method: 'POST', body: new URLSearchParams({ kod }).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
const deps = (ip = '203.0.113.5', now = NOW) => ({ ip, now: () => now });

beforeEach(async () => {
  resetAttempts();
  served = [];
  lic = await licenceFor('zs-lipova-2027', '2028-08-31', CODE);
});

describe('school gate (server/school)', () => {
  it('serves no game file without a school cookie; pages get the code form', async () => {
    const page = await handleSchool(req('/', html), await env(), deps());
    expect(page.status).toBe(401);
    expect(await page.text()).toContain('Prístupový kód školy');
    const asset = await handleSchool(req('/assets/app.js'), await env(), deps());
    expect(asset.status).toBe(401);
    expect(served).toHaveLength(0);
  });

  it('a right code (any case, spaces or dashes) sets a signed cookie until the licence ends, then the game is served', async () => {
    const res = await handleSchool(enter(' abcd efgh-jkmn '), await env(), deps());
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/');
    const set = res.headers.get('set-cookie') ?? '';
    expect(set).toMatch(new RegExp(`^${COOKIE}=zs-lipova-2027\\.2028-08-31\\.[0-9a-f]{64}; Path=/; Max-Age=\\d+; HttpOnly; Secure; SameSite=Lax$`));
    const maxAge = Number(/Max-Age=(\d+)/.exec(set)?.[1]);
    expect(maxAge).toBe(Math.floor((endOf('2028-08-31') - NOW.getTime()) / 1000));
    const cookie = set.split(';')[0]!;
    const game = await handleSchool(req('/', { headers: { cookie } }), await env(), deps());
    expect(await game.text()).toBe('game');
    expect(served).toHaveLength(1);
    expect(new URL(served[0]!.url).pathname).toBe('/index.html');
  });

  it('a wrong code, an expired licence and a tampered or revoked cookie are refused', async () => {
    expect((await handleSchool(enter('ZZZZ-ZZZZ-ZZZZ'), await env(), deps())).status).toBe(401);
    const late = new Date('2028-09-01T08:00:00Z');
    const exp = await handleSchool(enter(CODE), await env(), deps('203.0.113.6', late));
    expect(exp.status).toBe(401);
    expect(await exp.text()).toContain('Licencia k tomuto kódu sa skončila');
    const value = await makeCookieValue(SECRET, lic);
    const forged = value.replace('2028-08-31', '2030-08-31');
    expect(await checkCookie(SECRET, forged, [lic], NOW.getTime())).toBeNull();
    expect(await checkCookie(SECRET, value, [], NOW.getTime())).toBeNull();
    expect(await checkCookie(SECRET, value, [lic], late.getTime())).toBeNull();
    expect(await checkCookie(SECRET, value, [lic], NOW.getTime())).toEqual(lic);
    expect(served).toHaveLength(0);
  });

  it('limits wrong codes per client (busy after 10 in 10 minutes) but never right ones, so a class can sign in', async () => {
    const e = await env();
    for (let i = 0; i < 30; i++) expect((await handleSchool(enter(CODE), e, deps())).status).toBe(303);
    for (let i = 0; i < 10; i++) expect((await handleSchool(enter('WRONG'), e, deps())).status).toBe(401);
    expect((await handleSchool(enter(CODE), e, deps())).status).toBe(429);
    expect((await handleSchool(enter(CODE), e, deps('198.51.100.7'))).status).toBe(303);
    const later = new Date(NOW.getTime() + 11 * 60 * 1000);
    expect((await handleSchool(enter(CODE), e, deps('203.0.113.5', later))).status).toBe(303);
  });

  it('refuses sign-in and sign-out posted from another site', async () => {
    const cross = { origin: 'https://evil.example' };
    const r = req(ENTER_PATH, { method: 'POST', body: `kod=${CODE}`, headers: { ...cross, 'content-type': 'application/x-www-form-urlencoded' } });
    expect((await handleSchool(r, await env(), deps())).status).toBe(403);
    expect((await handleSchool(req(LEAVE_PATH, { method: 'POST', headers: cross }), await env(), deps())).status).toBe(403);
    const same = req(ENTER_PATH, { method: 'POST', body: `kod=${CODE}`, headers: { origin: 'https://skola.example', 'content-type': 'application/x-www-form-urlencoded' } });
    expect((await handleSchool(same, await env(), deps())).status).toBe(303);
  });

  it('logging out clears the cookie; the gate path redirects when already signed in', async () => {
    const out = await handleSchool(req(LEAVE_PATH, { method: 'POST' }), await env(), deps());
    expect(out.headers.get('set-cookie')).toContain(`${COOKIE}=; Path=/; Max-Age=0`);
    const cookie = `${COOKIE}=${await makeCookieValue(SECRET, lic)}`;
    const g = await handleSchool(req(GATE_PATH, { headers: { cookie } }), await env(), deps());
    expect(g.status).toBe(303);
  });

  it('refuses to run without a long session secret', async () => {
    const e = { ...(await env()), SESSION_SECRET: 'short' };
    expect((await handleSchool(req('/'), e, deps())).status).toBe(503);
  });

  it('the gate page is self-contained, calm and strict', async () => {
    const res = await handleSchool(req(GATE_PATH), await env(), deps());
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('cache-control')).toBe('no-store');
    const page = gatePage('wrong');
    expect(page).not.toMatch(/<script|https?:\/\//);
    expect(page.replace('<!DOCTYPE html>', '')).not.toContain('!');
    expect(page).toContain('lang="sk"');
    expect(page).toContain('aria-describedby="chyba"');
    expect(gatePage('none')).not.toContain('aria-invalid');
  });

  it('licence entries are validated and codes are 12 readable characters', async () => {
    expect(parseLicences('not json')).toEqual([]);
    expect(parseLicences(JSON.stringify([{ id: 'Ján Novák', hash: 'x', until: '2028-08-31' }, lic]))).toEqual([lic]);
    const c = newCode();
    expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(lic.hash).toBe(await sha256(normaliseCode(CODE)));
    await expect(licenceFor('BAD ID', '2028-08-31', c)).rejects.toThrow();
  });

  it('wrangler keeps logs off and runs the gate before every static file', () => {
    const toml = readFileSync(resolve(import.meta.dirname, '../../server/school/wrangler.toml'), 'utf8');
    expect(toml).toMatch(/run_worker_first = true/);
    expect(toml).toMatch(/html_handling = "none"/);
    expect(toml).toMatch(/\[observability\]\nenabled = false/);
  });
});
