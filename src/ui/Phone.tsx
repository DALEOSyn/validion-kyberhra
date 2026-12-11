import type { ComponentChildren } from 'preact';
import type { WallpaperId } from '../content/ids.ts';
import type { PhoneView as PhoneViewData } from '../content/schema.ts';

/**
 * Wallpapers of the hero's phone („Môj prvý telefón“), drawn with CSS only (no image files). The names live in
 * tracks.yaml (`phone.wallpapers`). The phone is a plain rounded frame that looks like no real phone (Red Line 1).
 */
export const WALLPAPERS: Record<WallpaperId, string> = {
  zakladna: 'linear-gradient(160deg, #3a4a63, #55687f)',
  oblaky: 'radial-gradient(ellipse 30% 9% at 22% 78%, rgba(255, 255, 255, 0.7) 0 60%, transparent 62%), radial-gradient(ellipse 36% 10% at 74% 88%, rgba(255, 255, 255, 0.6) 0 60%, transparent 62%), linear-gradient(180deg, #2f6ea6, #6fa9d6)',
  krystaly: 'conic-gradient(from 45deg at 50% 40%, #4b2f8f, #23706c, #4b2f8f, #8a4a9e, #4b2f8f)',
  vlny: 'repeating-radial-gradient(circle at 50% 120%, #1f5f91 0 14px, #2f78b0 14px 28px)',
  hviezdy: 'radial-gradient(circle at 20% 25%, #fff6a8 0 2%, transparent 3%), radial-gradient(circle at 75% 15%, #fff6a8 0 1.5%, transparent 2.5%), radial-gradient(circle at 60% 60%, #fff6a8 0 2%, transparent 3%), radial-gradient(circle at 30% 75%, #fff6a8 0 1.5%, transparent 2.5%), linear-gradient(180deg, #1d2457, #3b2f6b)',
};

/** A small, round swatch of a wallpaper (reward lines, the wallpaper picker). */
export function WallpaperSwatch({ id }: { id: WallpaperId }) {
  return <span class="wp-swatch" aria-hidden="true" style={{ background: WALLPAPERS[id] }} />;
}

/** The phone frame: a status bar and a screen with the wallpaper behind whatever the beat shows. */
export function PhoneFrame({ wallpaper, time, children }: { wallpaper: WallpaperId; time?: string | undefined; children: ComponentChildren }) {
  return (
    <div class="phone-frame" data-wallpaper={wallpaper}>
      <div class="phone-screen" style={{ background: WALLPAPERS[wallpaper] }}>
        <div class="phone-status" aria-hidden="true">
          <span>{time ?? ''}</span>
          <span class="phone-icons">
            <span class="sig" />
            <span class="bat" />
          </span>
        </div>
        <div class="phone-content">{children}</div>
      </div>
    </div>
  );
}

/** Splits „Meno: text“ chat lines, so the sender is shown in bold. */
function splitSender(line: string): [string | null, string] {
  const m = /^([^:]{1,24}):\s(.+)$/u.exec(line);
  return m ? [m[1] ?? null, m[2] ?? line] : [null, line];
}

/** What the phone shows in a beat: lock screen, notification, chat, SMS, call or pop-up. Shown, not scanned. */
export function PhoneView({ v }: { v: PhoneViewData }) {
  if (v.kind === 'lock') {
    return (
      <figure class="pv pv-lock" aria-label={v.aria_label} data-phone={v.kind}>
        <p class="pv-time">{v.meta}</p>
        <p class="pv-date">{v.header}</p>
        {v.lines.map((l, i) => (
          <p key={i} class="pv-chip">
            {l}
          </p>
        ))}
      </figure>
    );
  }
  if (v.kind === 'call') {
    return (
      <figure class="pv pv-call" aria-label={v.aria_label} data-phone={v.kind}>
        <p class="pv-caller">{v.header}</p>
        {v.meta && <p class="pv-number">{v.meta}</p>}
        {v.lines.map((l, i) => (
          <p key={i} class="pv-sub">
            {l}
          </p>
        ))}
        <div class="pv-call-btns" aria-hidden="true">
          <span class="no" />
          <span class="yes" />
        </div>
      </figure>
    );
  }
  if (v.kind === 'chat' || v.kind === 'sms') {
    return (
      <figure class={`pv pv-${v.kind}`} aria-label={v.aria_label} data-phone={v.kind}>
        <div class="pv-head">
          <span>{v.header}</span>
          {v.meta && <span class="meta">{v.meta}</span>}
        </div>
        <div class="pv-thread">
          {v.lines.map((l, i) => {
            const [who, text] = splitSender(l);
            return (
              <p key={i} class="pv-bubble">
                {who && <b>{who}: </b>}
                {text}
              </p>
            );
          })}
        </div>
      </figure>
    );
  }
  // notification, popup
  return (
    <figure class={`pv pv-${v.kind}`} aria-label={v.aria_label} data-phone={v.kind}>
      <div class="pv-head">
        <span>{v.header}</span>
        {v.meta && <span class="meta">{v.meta}</span>}
      </div>
      {v.lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </figure>
  );
}
