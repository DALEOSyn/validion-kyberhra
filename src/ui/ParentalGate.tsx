import { useEffect, useRef, useState } from 'preact/hooks';
import { GATE_TEXTS, gateAnswer, gatePrompt, gateTask, type GateTask } from '../engine/gate.ts';

/**
 * The parental gate (src/engine/gate.ts): before the store build's e-mail and before „Pre učiteľov“ in every build. A modal <dialog> (showModal: the rest of the page is
 * inert and focus stays inside), the field is labelled and focused on open. „Pokračovať“ with the right number calls
 * `onPass`; a wrong or empty answer shows a calm status line and keeps the same task. „Zrušiť“ and Escape call
 * `onCancel`. Escape never reaches the app's own Escape handler (it would close „O hre“). The caller returns focus
 * to the element that opened the gate. No timer, no lock-out.
 */
export function ParentalGate({ onPass, onCancel, task: fixed, intro = GATE_TEXTS.intro }: { onPass: () => void; onCancel: () => void; task?: GateTask; intro?: string }) {
  const [task] = useState<GateTask>(() => fixed ?? gateTask(Math.random(), Math.random()));
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState<'' | 'empty' | 'wrong'>('');
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    input.current?.focus();
    return () => {
      if (d?.open) d.close();
    };
  }, []);

  const confirm = () => {
    const kind = gateAnswer(task, value);
    if (kind !== 'right') {
      // An empty field or a non-number asks for a number; only a real number can be „wrong“.
      setMsg(kind === 'wrong' ? 'wrong' : 'empty');
      input.current?.select();
      return;
    }
    // Leave the modal state first, so the opener is no longer inert when the caller follows the link.
    dialog.current?.close();
    onPass();
  };

  return (
    <dialog
      ref={dialog}
      class="gate"
      data-gate
      aria-labelledby="gate-h"
      aria-describedby="gate-d gate-child"
      // The native cancel (Escape, or a platform back gesture): close our way, so focus returns to the opener.
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        } else if (e.key === 'Enter' && e.target === input.current) {
          e.preventDefault();
          confirm();
        }
      }}
    >
      <h2 id="gate-h" class="gate-title">
        {GATE_TEXTS.title}
      </h2>
      <p id="gate-d">{intro}</p>
      <p class="small" id="gate-child">
        {GATE_TEXTS.childNote}
      </p>
      <p class="gate-task" id="gate-task">
        {gatePrompt(task)}
      </p>
      <label class="comment-field">
        <span>{GATE_TEXTS.label}</span>
        <input
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-describedby="gate-task gate-status"
          aria-invalid={msg ? 'true' : undefined}
          value={value}
          onInput={(e) => {
            setValue(e.currentTarget.value);
            if (msg) setMsg('');
          }}
        />
      </label>
      <p class="comment-status" id="gate-status" role="status">
        {msg ? GATE_TEXTS[msg] : ''}
      </p>
      <div class="row">
        <button type="button" class="btn" data-gate-confirm onClick={confirm}>
          {GATE_TEXTS.confirm}
        </button>
        <button type="button" class="btn alt" data-gate-cancel onClick={onCancel}>
          {GATE_TEXTS.cancel}
        </button>
      </div>
    </dialog>
  );
}
