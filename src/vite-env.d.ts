/// <reference types="vite/client" />

/** Built by the content plugin in vite.config.ts; typed in src/content/content.ts. */
declare module 'virtual:content' {
  const content: unknown;
  export default content;
}

/** package.json "version", injected by `define` in vite.config.ts. */
declare const __APP_VERSION__: string;

/** The comment box's „Odoslať“ endpoint, or null (src/config.ts feedbackEndpoint), injected by `define` in vite.config.ts. */
declare const __FEEDBACK_ENDPOINT__: string | null;

/** VITE_LEGAL_DRAFT_PREVIEW=1 (e2e builds only): show the legal pages even while placeholders remain (src/content/legal.ts). */
declare const __LEGAL_DRAFT_PREVIEW__: boolean;

/** VITE_STORE=1 (`npm run build:store`): the app-store flavour, no „Odoslať“ and a parental gate (src/config.ts storeBuild). */
declare const __STORE__: boolean;

/** Build-time env (see src/config.ts feedbackEmail, feedbackEndpoint and storeBuild). */
interface ImportMetaEnv {
  readonly VITE_STORE?: string;
  readonly VITE_FEEDBACK_EMAIL?: string;
  readonly VITE_FEEDBACK_ENDPOINT?: string;
  readonly VITE_LEGAL_DRAFT_PREVIEW?: string;
}
