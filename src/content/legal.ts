/**
 * A value VALIDION still has to supply is written `[DOPLNIŤ: what]` in content. Matched loosely (case, missing
 * diacritic, space after the bracket), so a slightly mistyped placeholder is still caught.
 */
export const PLACEHOLDER_RE = /\[\s*DOPLNI[TŤ]/iu;

/** True when any string anywhere in `value` holds a placeholder. Pure, unit-tested. */
export function hasPlaceholder(value: unknown): boolean {
  if (typeof value === 'string') return PLACEHOLDER_RE.test(value);
  if (Array.isArray(value)) return value.some(hasPlaceholder);
  if (value && typeof value === 'object') return Object.values(value).some(hasPlaceholder);
  return false;
}

/**
 * Whether „O hre“ shows the legal pages (content/legal.yaml). While any placeholder remains they are hidden
 * entirely, so the live pilot never shows a half-filled imprint or privacy notice. `preview` (build-time
 * VITE_LEGAL_DRAFT_PREVIEW, used only by the e2e builds) shows them anyway. Pure, unit-tested.
 */
export function legalVisible(legal: unknown, preview: boolean): boolean {
  return preview || !hasPlaceholder(legal);
}
