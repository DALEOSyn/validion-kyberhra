import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { preview } from 'vite';

/**
 * A test's own `vite preview` of one build (dist, dist-email or dist-send, already built by the webServer entries in
 * playwright.config.ts), on a free port, that the test can stop. The offline tests stop it after the service worker
 * has taken over, so "offline" means the origin is really gone, in every engine.
 *
 * Why not only context.setOffline(true): in Playwright WebKit (1.63.0) offline emulation also fails navigations that
 * the service worker would answer, so page.reload() ends in "WebKit encountered an internal error" before the worker
 * is asked (CI job 141450233769, desktop-safari and iphone, 1.1 to 1.5 s per try; upstream report
 * https://github.com/microsoft/playwright/issues/42775, which notes that stopping the server instead works).
 */
export interface OwnServer {
  url: string;
  stop: () => Promise<void>;
}

export async function startOwnServer(outDir: string): Promise<OwnServer> {
  const root = resolve(import.meta.dirname, '../..');
  const server = await preview({
    configFile: false,
    root,
    logLevel: 'silent',
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, strictPort: false, open: false },
  });
  const http = server.httpServer as unknown as import('node:http').Server;
  const { port } = http.address() as AddressInfo;
  let stopped = false;
  return {
    url: `http://127.0.0.1:${port}/`,
    stop: async () => {
      if (stopped) return;
      stopped = true;
      // keep-alive sockets would otherwise still answer the browser after close()
      http.closeAllConnections();
      await server.close();
    },
  };
}
