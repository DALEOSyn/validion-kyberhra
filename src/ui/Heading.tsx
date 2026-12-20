import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

/**
 * The stamp heading of a screen. It takes focus when the screen appears, so keyboard and screen-reader users
 * start reading at the top of the new screen.
 *
 * useLayoutEffect, not useEffect: Preact runs useEffect after the next paint (rAF + setTimeout), so a fast keyboard
 * user (or a test) could Tab to, or focus, a button on the new screen and then have focus pulled back to the heading,
 * and the following Enter did nothing. That was the phone-360 flake of smoke.spec.ts („O hre“ … like help). A layout
 * effect focuses the heading in the same commit that shows the screen, before any later input is handled.
 */
export function StageHeading({
  children,
  focus = true,
  level = 2,
  cls = 'stamp',
}: {
  children: ComponentChildren;
  focus?: boolean;
  /** 1 where the visible title is the page's only h1 (help, „O hre“, „Pre učiteľov“, the track screen; QA 2026-12-19). */
  level?: 1 | 2;
  cls?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (!focus) return;
    ref.current?.focus({ preventScroll: true });
    if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }, [focus]);
  const H = level === 1 ? 'h1' : 'h2';
  return (
    <H class={cls} tabIndex={-1} ref={ref}>
      {children}
    </H>
  );
}

export function Stars({ count, max, big = false }: { count: number; max: number; big?: boolean }) {
  return (
    <span class={big ? 'stars' : 'mini-stars'} role="img" aria-label={`Hviezdy: ${count} z ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} class={i < count ? 'on' : ''} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}
