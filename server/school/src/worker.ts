/**
 * Cloudflare Worker adapter for the school edition (server/school/README.md). Runs before the static assets
 * (`run_worker_first`), so no game file is served without a valid school cookie. The client IP from cf-connecting-ip
 * is used only for the in-memory limit on code attempts and is never logged.
 */
import { type SchoolEnv, handleSchool } from './core.ts';

export default {
  async fetch(request: Request, env: SchoolEnv): Promise<Response> {
    return handleSchool(request, env, { ip: request.headers.get('cf-connecting-ip') });
  },
};
