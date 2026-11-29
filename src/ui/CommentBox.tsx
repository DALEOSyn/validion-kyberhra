import { useEffect, useRef, useState } from 'preact/hooks';
import { feedbackEmail } from '../config.ts';
import { CASE_OPTIONS, type Comment, commentActions, commentBody, commentSubject, type Draft, EMPTY_DRAFT, MAX_TEXT, ROLE_OPTIONS, sameDraft, TEXTS, WHOLE_GAME } from '../feedback/comment.ts';
import { payload, sendComment } from '../feedback/send.ts';
import { ParentalGate } from './ParentalGate.tsx';

/**
 * The comment box on the „O hre“ screen (section with `comment_box: true` in content/about.yaml). „Kopírovať text“
 * copies the comment to the clipboard, and „Poslať e-mailom“ is a plain mailto: link that opens the adult's own mail
 * app. That link is the only mailto: and the only <a> in the game; the eslint exception is for this file alone and
 * allows only an <a> whose href is `mailtoUrl(...)`. Only when the build sets VITE_FEEDBACK_ENDPOINT, „Odoslať“ posts
 * what the adult typed (src/feedback/send.ts; Red Line 7 as narrowed 2026-11-26). The draft and the send state live
 * in App's memory (props), never in storage; the honeypot and the copy/mail messages live in this component's state.
 *
 * While a comment is being sent, the fields are disabled (one <fieldset disabled>) and App's in-flight ref guards
 * against a second POST from a fast double-click. Both live in App, so closing and reopening „O hre“ while a send is
 * running keeps the box locked and still shows the outcome when it arrives. After it is sent, the draft is cleared
 * only if it still equals what was sent.
 *
 * Store build (VITE_STORE=1, store/README.md): never „Odoslať“ (vite.config.ts drops the endpoint), and „Poslať
 * e-mailom“ is a button, not a link: it opens the parental gate (src/ui/ParentalGate.tsx) on every click, and only a
 * right answer opens the mail app with location.assign with a mailtoUrl. No mailto: href is ever in the page.
 */

/** Build-time address; null hides „Poslať e-mailom“. */
const EMAIL = feedbackEmail(import.meta.env.VITE_FEEDBACK_EMAIL);
/** Store build (VITE_STORE=1): no mailto: href at all; the mail app opens only after the parental gate (src/ui/ParentalGate.tsx). */
const STORE = __STORE__;
/** Build-time endpoint (vite.config.ts `define`); null hides „Odoslať“ and drops the send code from the bundle. Always null in a store build. */
const ENDPOINT: string | null = __FEEDBACK_ENDPOINT__;

/** The mailto: URL for a comment (RFC 6068: line breaks as CRLF, everything percent-encoded). Pure, unit-tested. */
export function mailtoUrl(email: string, subject: string, body: string): string {
  const enc = (s: string) => encodeURIComponent(s.replace(/\r?\n/g, '\r\n'));
  return `mailto:${encodeURI(email)}?subject=${enc(subject)}&body=${enc(body)}`;
}

/** The state of „Odoslať“; kept in App (memory only) so it survives closing „O hre“. */
export type SendStatus = 'idle' | 'sending' | 'sent' | 'sendFailed' | 'offline' | 'rate' | 'tooLong';
/** What App keeps for the box: the shown send outcome and the in-flight flag (a ref, set synchronously). */
export interface SendState {
  status: SendStatus;
  setStatus: (s: SendStatus) => void;
  inFlight: { current: boolean };
}
type Status = 'idle' | 'needRole' | 'needText' | 'copied' | 'copyFailed' | 'mailOpened' | SendStatus;

/** After these, „Kopírovať text“ is the way on: it gets focus and is described by the status line. */
const SEND_PROBLEMS: readonly Status[] = ['sendFailed', 'offline', 'rate', 'tooLong'];
const STATUS_ID = 'comment-status';

export function CommentBox({
  version,
  draft,
  onDraft,
  send: sendState,
  email = EMAIL,
}: {
  version: string;
  draft: Draft;
  onDraft: (d: Draft | ((prev: Draft) => Draft)) => void;
  send: SendState;
  email?: string | null;
}) {
  /** Copy/mail/validation messages; a send outcome (from App) wins while it is set. */
  const [local, setLocal] = useState<Status>('idle');
  const status: Status = sendState.status !== 'idle' ? sendState.status : local;
  const setStatus = (s: Status) => {
    // A running send keeps its status (and the lock) until its answer arrives. Read the live flag, not the
    // status captured at render: a slow clipboard call may finish after „Odoslať“ (sceptic review).
    if (!sendState.inFlight.current) sendState.setStatus('idle');
    setLocal(s);
  };
  const [hp, setHp] = useState('');
  const fallback = useRef<HTMLTextAreaElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const statusLine = useRef<HTMLParagraphElement>(null);
  const mailButton = useRef<HTMLButtonElement>(null);
  /** Store build: whether the parental gate is open. */
  const [gate, setGate] = useState(false);
  /** App's flag, set synchronously on the first click, so a second click before the re-render cannot post again. */
  const inFlight = sendState.inFlight;
  // Open when a draft is kept from before, or a send is running or has an outcome to show.
  const [startOpen] = useState(() => !sameDraft(draft, EMPTY_DRAFT) || sendState.status !== 'idle');
  /** The status at mount: a reopened box shows the last outcome without moving focus or scrolling. */
  const shown = useRef<Status>(status);
  // A live region that already holds text at mount is not read out: fill it one tick later, so an outcome that
  // arrived while „O hre“ was closed is announced (QA review). Focus stays where it is.
  const [announced, setAnnounced] = useState(() => shown.current === 'idle');
  useEffect(() => {
    if (announced) return;
    const t = setTimeout(() => setAnnounced(true), 100);
    return () => clearTimeout(t);
  }, [announced]);
  const { role, rating, text } = draft;

  const comment: Comment | null = role ? { role, case: draft.case, rating, text } : null;
  const body = comment ? commentBody(comment) : '';
  const problem: Status | null = !role ? 'needRole' : !text.trim() ? 'needText' : null;

  // QA 4: when copying fails, the text is ready in the fallback field, focused and selected.
  useEffect(() => {
    if (status !== 'copyFailed') return;
    fallback.current?.focus();
    fallback.current?.select();
  }, [status]);
  useEffect(() => {
    if (shown.current === status) return;
    shown.current = status;
    if (SEND_PROBLEMS.includes(status)) copyButton.current?.focus();
    // On a small screen the status line can sit below the fold: bring it into view after sending.
    if (status === 'sent' || SEND_PROBLEMS.includes(status)) statusLine.current?.scrollIntoView?.({ block: 'nearest' });
  }, [status]);

  const sending = status === 'sending' || inFlight.current;
  const set = (patch: Partial<Draft>) => {
    // The fields are disabled while sending; this guard keeps the status (and the button) as they are anyway.
    if (sending || inFlight.current) return;
    onDraft({ ...draft, ...patch });
    // Editing clears the shown outcome (also a send outcome kept from before „O hre“ was closed).
    if (status !== 'idle') setStatus('idle');
  };
  /** After „Odoslať“ the box is empty: a further click keeps the thank-you instead of asking for a role. */
  const keepSent = () => status === 'sent' && sameDraft(draft, EMPTY_DRAFT);
  const copy = async () => {
    if (problem && keepSent()) return;
    if (problem) return setStatus(problem);
    try {
      // writeText must stay the first await in this handler: Safari and Firefox allow it only while the click's user
      // activation lasts, and an await before it would lose that. The e2e stub for WebKit/Firefox
      // (tests/e2e/clipboard.ts) ignores activation and would hide such a bug, so tests/unit/comment.test.ts checks it.
      await navigator.clipboard.writeText(body);
      setStatus('copied');
    } catch {
      setStatus('copyFailed');
    }
  };
  const onMail = (e: MouseEvent) => {
    if (problem) {
      e.preventDefault();
      if (!keepSent()) setStatus(problem);
    } else setStatus('mailOpened');
  };
  /**
   * Store build: „Poslať e-mailom“ is a <button>, so there is no mailto: href that a middle-click, context menu,
   * long-press or drag could open past the gate. Every click opens the gate; only a right answer opens the mail app.
   */
  const onMailStore = () => {
    if (problem) {
      if (!keepSent()) setStatus(problem);
      return;
    }
    setGate(true);
  };
  const gatePass = () => {
    setGate(false);
    if (!mailTo) return;
    setStatus('mailOpened');
    // Still inside the adult's click on „Pokračovať“, so the mail app may open. The one navigation in the game
    // (eslint allows only location.assign with a mailtoUrl argument, in this file).
    location.assign(mailtoUrl(mailTo, commentSubject(version), body));
    requestAnimationFrame(() => mailButton.current?.focus());
  };
  const gateCancel = () => {
    setGate(false);
    requestAnimationFrame(() => mailButton.current?.focus());
  };
  const send = async () => {
    if (inFlight.current || sending) return;
    if (problem && keepSent()) return;
    if (problem || !comment || !ENDPOINT) return setStatus(problem ?? 'needRole');
    inFlight.current = true;
    const sent = draft;
    // Read from props now: if „O hre“ closes meanwhile, these App setters still apply when the answer arrives.
    const { setStatus: setSend } = sendState;
    setLocal('idle');
    setSend('sending');
    try {
      const result = await sendComment(ENDPOINT, payload(comment, version, hp));
      if (result === 'sent') {
        // Clear only what was sent: if the draft changed meanwhile, keep it.
        onDraft((cur) => (sameDraft(cur, sent) ? EMPTY_DRAFT : cur));
        setHp('');
        setSend('sent');
      } else setSend(result === 'failed' ? 'sendFailed' : result);
    } finally {
      inFlight.current = false;
    }
  };
  const mailTo = commentActions(email ?? null).includes('mail') ? email : null;
  // Read straight from the build-time constant (not a prop), so that without an endpoint every `sendTo &&` branch,
  // send() and src/feedback/send.ts are dead code and the bundler drops them.
  const sendTo = ENDPOINT;

  return (
    <div
      class="comment-box"
      data-comment-box
      role="group"
      aria-labelledby="comment-box-h"
      // Escape inside the box does not close „O hre“ while a comment is typed (the draft is kept anyway).
      onKeyDown={(e) => e.key === 'Escape' && text.trim() && e.stopPropagation()}
    >
      <h4 id="comment-box-h">{TEXTS.heading}</h4>
      <p>{sendTo ? TEXTS.introSend : mailTo ? TEXTS.introEmail : TEXTS.intro}</p>
      {sendTo && <p class="small">{TEXTS.sendNote}</p>}
      <p class="comment-warning">{TEXTS.warning}</p>
      <p class="comment-child">{TEXTS.childNote}</p>

      {/* The form itself stays folded until an adult opens it; it starts open when a draft is kept from before. */}
      <details class="comment-form" open={startOpen}>
      {/* The span carries the flex layout: older Safari ignores display:flex on <summary> (src/styles/app.css). */}
      <summary>
        <span class="comment-summary">{TEXTS.openForm}</span>
      </summary>
      {/* One wrapper, so every field is disabled while the comment is being sent. */}
      <fieldset class="comment-fields" disabled={sending}>
      <fieldset>
        <legend>{TEXTS.role}</legend>
        <div class="comment-choices">
          {ROLE_OPTIONS.map((r) => (
            <label key={r}>
              <input type="radio" name="comment-role" value={r} checked={role === r} onChange={() => set({ role: r })} /> {r}
            </label>
          ))}
        </div>
      </fieldset>

      <label class="comment-field">
        <span>{TEXTS.case}</span>
        <select value={draft.case} onChange={(e) => set({ case: e.currentTarget.value })}>
          {[WHOLE_GAME, ...CASE_OPTIONS].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend>{TEXTS.rating}</legend>
        <p class="small">{TEXTS.ratingHint}</p>
        <div class="comment-choices">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n}>
              <input type="radio" name="comment-rating" value={n} checked={rating === n} onChange={() => set({ rating: n })} /> {n}
            </label>
          ))}
          <label>
            <input type="radio" name="comment-rating" value="" checked={rating === null} onChange={() => set({ rating: null })} /> {TEXTS.noRating}
          </label>
        </div>
      </fieldset>

      <label class="comment-field">
        <span>{TEXTS.text}</span>
        <textarea rows={5} maxLength={MAX_TEXT} value={text} aria-describedby="comment-counter" onInput={(e) => set({ text: e.currentTarget.value.slice(0, MAX_TEXT) })} />
      </label>
      <p id="comment-counter" class="small">{TEXTS.counter(text.length)}</p>
      </fieldset>

      {sendTo && (
        // Honeypot: off-screen and hidden from assistive tech, never focused by Tab. People leave it empty.
        <div class="comment-hp" aria-hidden="true">
          <label>
            {TEXTS.honeypot}
            {/* autocomplete off plus the ignore markers of common password managers (LastPass, 1Password, Bitwarden,
                Dashlane), so no manager fills it and a person's comment is not dropped as a bot. */}
            <input
              type="text"
              name="stopa_hp"
              tabIndex={-1}
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore=""
              data-bwignore="true"
              data-form-type="other"
              value={hp}
              onInput={(e) => setHp(e.currentTarget.value)}
            />
          </label>
        </div>
      )}

      {mailTo && <p class="small">{sendTo ? TEXTS.mailNoteSend : TEXTS.mailNote}</p>}
      <div class="row">
        {sendTo && (
          <button type="button" class="btn" data-comment-send aria-disabled={sending ? 'true' : undefined} onClick={() => void send()}>
            {TEXTS.send}
          </button>
        )}
        {mailTo &&
          (STORE ? (
            <button type="button" ref={mailButton} class="btn" data-comment-mail onClick={onMailStore}>
              {TEXTS.mail}
            </button>
          ) : (
            <a class={sendTo ? 'btn alt' : 'btn'} data-comment-mail href={mailtoUrl(mailTo, commentSubject(version), body)} onClick={onMail}>
              {TEXTS.mail}
            </a>
          ))}
        <button
          type="button"
          ref={copyButton}
          class={mailTo || sendTo ? 'btn alt' : 'btn'}
          aria-describedby={SEND_PROBLEMS.includes(status) ? STATUS_ID : undefined}
          onClick={() => void copy()}
        >
          {TEXTS.copy}
        </button>
      </div>
      <p class="comment-status" id={STATUS_ID} ref={statusLine} role="status">
        {status === 'idle' || !announced ? '' : TEXTS[status]}
      </p>
      {status === 'copyFailed' && (
        <label class="comment-field">
          <span>{TEXTS.copyField}</span>
          <textarea ref={fallback} rows={8} readOnly value={body} />
        </label>
      )}
      </details>
      {STORE && gate && <ParentalGate onPass={gatePass} onCancel={gateCancel} />}
    </div>
  );
}
