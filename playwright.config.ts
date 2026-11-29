import { chromium, defineConfig, devices, firefox, webkit, type BrowserType, type Project } from '@playwright/test';
import { existsSync } from 'node:fs';

/**
 * Smoke play-through against the production build (vite preview), so the CSP and service worker are exercised.
 * Run with `npm run e2e` (always --trace off). Browsers come from PLAYWRIGHT_BROWSERS_PATH; CI downloads Chromium,
 * WebKit and Firefox only when one is not found (.github/workflows/ci.yml).
 * Engines: Chromium (desktop, phone-360), WebKit (desktop-safari, iphone) and Firefox (desktop-firefox). In CI, or
 * with PW_ALL_BROWSERS=1, every project runs, so a missing browser fails loudly. Locally, a project whose browser is
 * not installed is left out with a note, so `npm run e2e` stays usable on a machine that has only Chromium. In CI a failed test is retried once (QA F14: one cold-start run
 * timed out on serviceWorker.ready); a test that needs the retry is reported as flaky.
 */
const port = Number(process.env['PW_PORT'] ?? 4173);
const baseURL = `http://127.0.0.1:${port}/`;
/**
 * A second build with VITE_FEEDBACK_EMAIL set, for tests/e2e/comment.spec.ts (its own outDir and port). It and the third
 * build also set VITE_LEGAL_DRAFT_PREVIEW, so tests/e2e/legal.spec.ts can open the legal pages that the default build
 * hides while content/legal.yaml has placeholders.
 */
export const EMAIL_PORT = Number(process.env['PW_EMAIL_PORT'] ?? port + 1);
export const FEEDBACK_EMAIL = 'pripomienky@validion.example';
/** A third build with VITE_FEEDBACK_ENDPOINT (and the address) set, for tests/e2e/comment-send.spec.ts; page.route mocks it. */
export const SEND_PORT = Number(process.env['PW_SEND_PORT'] ?? port + 2);
export const FEEDBACK_ENDPOINT = 'https://feedback.validion.example/api/feedback';
/**
 * A fourth build, the store flavour (`vite build --mode store`, VITE_STORE=1), for tests/e2e/store.spec.ts. It sets the
 * endpoint and the address too, to show that a store build drops the endpoint; scripts/store-check.ts checks it first.
 */
export const STORE_PORT = Number(process.env['PW_STORE_PORT'] ?? port + 3);

const engines: Record<'chromium' | 'webkit' | 'firefox', BrowserType> = { chromium, webkit, firefox };
const allProjects: (Project & { name: string; engine: keyof typeof engines })[] = [
  { name: 'desktop', engine: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
  { name: 'phone-360', engine: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, hasTouch: true } },
  // WebKit runs the same steps about three times slower than Chromium on the CI runner (CI job 141450233769: a best
  // path 7 to 9 s against 2.4 s, the completion test 16 to 18 s on iphone against 5 s), so it gets twice the time.
  { name: 'desktop-safari', engine: 'webkit', timeout: 60_000, use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
  { name: 'iphone', engine: 'webkit', timeout: 60_000, use: { ...devices['iPhone 15'] } },
  { name: 'desktop-firefox', engine: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
];
const installed = (e: keyof typeof engines): boolean => {
  try {
    return existsSync(engines[e].executablePath());
  } catch {
    return false;
  }
};
const requireAll = !!process.env['CI'] || process.env['PW_ALL_BROWSERS'] === '1';
const missing = requireAll ? [] : [...new Set(allProjects.map((p) => p.engine))].filter((e) => !installed(e));
if (missing.length) console.warn(`playwright.config.ts: no ${missing.join(', ')} installed here, so those projects are left out (CI runs them).`);
const projects = allProjects.filter((p) => !missing.includes(p.engine)).map(({ engine: _engine, ...p }) => p);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  /**
   * Two workers in CI (PW_WORKERS overrides). The self-hosted runner is a 4-core Surface Pro 7; with the default four
   * workers and three engines, whole groups of pages stopped answering at the same moment (CI job 141450233769: four
   * desktop-safari tests hung together twice, then iphone and desktop-firefox tests together, each 30 s on a click
   * "waiting for element to be visible, enabled and stable", a focus moved in requestAnimationFrame, or a locator that
   * never resolved), while the same tests passed in 2 to 9 s in other projects and on retries.
   */
  workers: process.env['PW_WORKERS'] ? Number(process.env['PW_WORKERS']) : process.env['CI'] ? 2 : undefined,
  reporter: 'list',
  use: { baseURL, trace: 'off' },
  projects,
  webServer: [
    {
      command: `npm run build && npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
      url: baseURL,
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
    {
      command: `npx vite build --outDir dist-email && npx vite preview --outDir dist-email --port ${EMAIL_PORT} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${EMAIL_PORT}/`,
      env: { VITE_FEEDBACK_EMAIL: FEEDBACK_EMAIL, VITE_LEGAL_DRAFT_PREVIEW: '1' },
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
    {
      command: `npx vite build --outDir dist-send && npx vite preview --outDir dist-send --port ${SEND_PORT} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${SEND_PORT}/`,
      env: { VITE_FEEDBACK_EMAIL: FEEDBACK_EMAIL, VITE_FEEDBACK_ENDPOINT: FEEDBACK_ENDPOINT, VITE_LEGAL_DRAFT_PREVIEW: '1' },
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
    {
      command: `npx vite build --mode store --outDir dist-store-e2e && npx tsx scripts/store-check.ts dist-store-e2e && npx vite preview --outDir dist-store-e2e --port ${STORE_PORT} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${STORE_PORT}/`,
      env: { VITE_FEEDBACK_EMAIL: FEEDBACK_EMAIL, VITE_FEEDBACK_ENDPOINT: FEEDBACK_ENDPOINT, VITE_LEGAL_DRAFT_PREVIEW: '1' },
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
  ],
});
