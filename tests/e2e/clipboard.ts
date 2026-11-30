import type { BrowserContext, Page } from '@playwright/test';

/**
 * Clipboard access in e2e, per engine. Chromium grants clipboard-read/-write to the context, so the tests read
 * the real clipboard. Firefox has no such permission in Playwright (grantPermissions throws) and WebKit's
 * readText needs a real user paste gesture, so there the page's navigator.clipboard.writeText is replaced
 * before the app loads by a recorder that resolves and keeps the text; readClipboard returns what was written.
 * The app code under test (CommentBox.tsx) is the same on every engine: it calls navigator.clipboard.writeText.
 * A test that stubs navigator.clipboard itself (e.g. to make copying fail) still wins: its init script runs later.
 */
export async function prepareClipboard(context: BrowserContext, page: Page, browserName: string): Promise<void> {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    return;
  }
  await page.addInitScript(() => {
    const w = window as unknown as { __e2eClipboard?: string };
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText = (text: string) => {
      w.__e2eClipboard = text;
      return Promise.resolve();
    };
  });
}

export async function readClipboard(page: Page, browserName: string): Promise<string> {
  if (browserName === 'chromium') return page.evaluate(() => navigator.clipboard.readText());
  return page.evaluate(() => (window as unknown as { __e2eClipboard?: string }).__e2eClipboard ?? '');
}
