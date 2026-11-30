import { defineConfig } from 'vitest/config';

export default defineConfig({
  // src/ui/CommentBox.tsx reads the build-time endpoint; unit tests run without one (the default build).
  define: { __FEEDBACK_ENDPOINT__: 'null', __LEGAL_DRAFT_PREVIEW__: 'false', __STORE__: 'false' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
