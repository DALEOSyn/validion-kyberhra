import { useEffect, useRef, useState } from 'preact/hooks';
import type { FunctionComponent } from 'preact';
import type { Track, TrackId, TrackItem } from '../content/schema.ts';
import { gameBase, isOwnLessonUrl, itemCode, lessonUrl, type LessonRoute } from '../engine/lesson.ts';
import { StageHeading } from './Heading.tsx';

/**
 * „Pre učiteľov“ (Roman, 2026-12-19): opened from the start screen behind the parental gate. The teacher picks a track,
 * a lesson (from `school.lessons` in tracks.yaml) or one case, and then opens it here, copies the class link or shows a
 * QR code made in this browser. The link holds only the game's own address and the lesson hash (src/engine/lesson.ts):
 * no class, school, teacher or pupil. Nothing is sent and nothing is stored. The texts speak to the adult with the
 * formal vy, like the other adults' screens (DECISIONS.md), with no gendered forms and no exclamation marks.
 */
export const TEACHER_TEXTS = {
  title: 'Pre učiteľov',
  intro:
    'Odkaz otvorí vybranú hodinu alebo jeden prípad na ktoromkoľvek zariadení, aj v prehliadači, kde sa ešte nehralo. Dohraté prípady sa uložia ako zvyčajne. Postup, ktorý už v prehliadači je, zostane.',
  track: 'Trasa',
  what: 'Čo otvoriť',
  link: 'Odkaz pre triedu',
  launch: 'Spustiť teraz',
  /** Projector mode (src/ui/Board.tsx): the same choice on the classroom board. */
  board: 'Spustiť na tabuli',
  copy: 'Kopírovať odkaz pre triedu',
  qr: 'Zobraziť QR kód',
  qrHide: 'Skryť QR kód',
  copied: 'Odkaz je skopírovaný.',
  copyFailed: 'Kopírovanie sa nepodarilo. Odkaz vyššie označte a skopírujte ručne.',
  qrFailed: 'QR kód sa nepodarilo pripraviť. Použite odkaz vyššie.',
  /** For the class on the projector, in the informal ty of the game (psych review 2): the scan practises J1's habit. */
  qrPupil: 'Tento kód je z tejto triedy. Po otvorení skontroluj, že je to táto hra a nič od teba nepýta.',
  qrNote: 'Žiakom povedzte, že kód je od vás, a nech po otvorení skontrolujú, že sa otvorila táto hra a nič nepýta, ani prihlásenie, ani kód.',
  goodToKnow: 'Dobré vedieť',
  notes: [
    'Odkaz môžete poslať do školského systému alebo ho napísať na tabuľu.',
    'V odkaze je len trasa a hodina alebo prípad. Nie je v ňom trieda, škola ani meno.',
    'Pri prvom hraní z odkazu má celá trieda možnosti v rovnakom poradí, aj na zariadení, na ktorom sa už hralo.',
    'Po 2. hodine sa ukáže záverečná scéna aj záverečná karta. Na stránke trasy sa odznak ukáže len tam, kde sú uzavreté všetky štyri časti.',
    'Odkaz platí, kým je karta prehliadača otvorená. Žiaci môžu adresu zmeniť a otvoriť aj iný prípad. Poradie prípadov slúži príbehu, nie je to zámok.',
    '„Spustiť na tabuli“ ukáže výber na projektore: väčšie písmo, jeden dôkaz na obrazovke. Trieda hlasuje písmenom, vy ťuknete na jej voľbu, opýtate sa „Ktorá stopa rozhodla?“ a až potom odhalíte odpoveď. Na tabuli sa nič neukladá. „Ukončiť tabuľu“ alebo kláves Escape vás vráti sem.',
    'Hra o žiakoch nič neodosiela.',
  ],
} as const;

type Pick = { kind: 'lesson'; lesson: number } | { kind: 'item'; item: string };

/** „J3 Zámok na účte“: the short code and title of a case or episode. */
function itemName(id: string, items: Record<string, TrackItem>): string {
  return `${itemCode(id).toUpperCase()} ${items[id]?.title ?? id}`;
}

export interface TeacherScreenProps {
  tracks: Track[];
  items: Record<string, TrackItem>;
  onLaunch: (r: LessonRoute) => void;
  /** „Spustiť na tabuli“: the same route in projector mode. */
  onBoard: (r: LessonRoute) => void;
  onClose: () => void;
}

/** Brings the shown QR code into view (QA minor 3: below the fold at 1440×900), without motion when it is reduced. */
function reveal(el: HTMLElement | null) {
  if (!el || typeof el.scrollIntoView !== 'function') return;
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
}

export function TeacherScreen({ tracks, items, onLaunch, onBoard, onClose }: TeacherScreenProps) {
  const school = tracks.filter((t) => t.school);
  const [trackId, setTrackId] = useState<TrackId | undefined>(school[0]?.id);
  const [pick, setPick] = useState<Pick>({ kind: 'lesson', lesson: 1 });
  const [status, setStatus] = useState<'' | 'copied' | 'copyFailed' | 'qrFailed'>('');
  const [qrOpen, setQrOpen] = useState(false);
  const [Qr, setQr] = useState<FunctionComponent<{ text: string; label: string }> | null>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const qrBox = useRef<HTMLDivElement>(null);
  const shown = qrOpen && Qr !== null;
  useEffect(() => {
    if (shown) reveal(qrBox.current);
  }, [shown]);
  const track = school.find((t) => t.id === trackId);
  if (!track?.school) return null;
  const firstItem = track.cases[0] ?? '';
  const route: LessonRoute = pick.kind === 'lesson' ? { kind: 'lesson', track: track.id, lesson: pick.lesson } : { kind: 'item', track: track.id, item: track.cases.includes(pick.item) ? pick.item : firstItem };
  const base = gameBase(location);
  const url = lessonUrl(base, route, tracks);
  // Red Line 3: the QR code is drawn only for the game's own address with a known lesson hash.
  const own = isOwnLessonUrl(url, base, location.origin, tracks);
  const one = `Jeden ${track.item_label.toLowerCase()}`;
  const label = pick.kind === 'lesson' ? `${track.title}, ${pick.lesson}. hodina` : `${track.title}, ${itemName(route.kind === 'item' ? route.item : firstItem, items)}`;

  const pickTrack = (id: TrackId) => {
    setTrackId(id);
    setPick({ kind: 'lesson', lesson: 1 });
    setStatus('');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('copyFailed');
      linkField.current?.select();
    }
  };
  const toggleQr = () => {
    if (qrOpen) {
      setQrOpen(false);
      return;
    }
    setQrOpen(true);
    if (!Qr)
      import('./LessonQr.tsx').then(
        (m) => setQr(() => m.LessonQr),
        () => setStatus('qrFailed'),
      );
  };

  return (
    <section class="screen teacher" data-screen="teacher">
      <StageHeading level={1}>{TEACHER_TEXTS.title}</StageHeading>
      <p class="note">{TEACHER_TEXTS.intro}</p>
      <fieldset class="teacher-pick" data-teacher-tracks>
        <legend>{TEACHER_TEXTS.track}</legend>
        {school.map((t) => (
          <label key={t.id}>
            <input type="radio" name="teacher-track" value={t.id} checked={t.id === track.id} onChange={() => pickTrack(t.id)} />
            <span>
              <b>{t.title}</b> · {t.school?.grades}
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset class="teacher-pick" data-teacher-what>
        <legend>{TEACHER_TEXTS.what}</legend>
        {track.school.lessons.map((ids, i) => (
          <label key={`l${i}`}>
            <input type="radio" name="teacher-what" value={`hodina-${i + 1}`} checked={pick.kind === 'lesson' && pick.lesson === i + 1} onChange={() => setPick({ kind: 'lesson', lesson: i + 1 })} />
            <span>
              <b>{i + 1}. hodina</b> · {ids.map((id) => itemName(id, items)).join(', ')}
            </span>
          </label>
        ))}
        <label>
          <input type="radio" name="teacher-what" value="jeden" checked={pick.kind === 'item'} onChange={() => setPick({ kind: 'item', item: route.kind === 'item' ? route.item : firstItem })} />
          <span>
            <b>{one}</b>
          </span>
        </label>
        {pick.kind === 'item' && (
          <label class="comment-field teacher-item">
            <span>{track.item_label}</span>
            <select value={route.kind === 'item' ? route.item : firstItem} onChange={(e) => setPick({ kind: 'item', item: e.currentTarget.value })}>
              {track.cases.map((id) => (
                <option key={id} value={id}>
                  {itemName(id, items)}
                </option>
              ))}
            </select>
          </label>
        )}
      </fieldset>
      <label class="comment-field">
        <span>{TEACHER_TEXTS.link}</span>
        <input ref={linkField} type="text" readOnly value={url} data-lesson-link onFocus={(e) => e.currentTarget.select()} />
      </label>
      <div class="row">
        <button type="button" class="btn" data-teacher-launch onClick={() => onLaunch(route)}>
          {TEACHER_TEXTS.launch}
        </button>
        <button type="button" class="btn alt" data-teacher-board onClick={() => onBoard(route)}>
          {TEACHER_TEXTS.board}
        </button>
        <button type="button" class="btn alt" data-teacher-copy onClick={() => void copy()}>
          {TEACHER_TEXTS.copy}
        </button>
        {own && (
          <button type="button" class="btn alt" data-teacher-qr aria-expanded={qrOpen} onClick={toggleQr}>
            {qrOpen ? TEACHER_TEXTS.qrHide : TEACHER_TEXTS.qr}
          </button>
        )}
      </div>
      <p class="comment-status" role="status">
        {status ? TEACHER_TEXTS[status] : ''}
      </p>
      {own && qrOpen && Qr && (
        <div class="qr-box" data-qr ref={qrBox}>
          <Qr text={url} label={`QR kód: ${label}. Odkaz: ${url}`} />
          <p class="qr-pupil" data-qr-pupil>
            {TEACHER_TEXTS.qrPupil}
          </p>
          <p class="small">{TEACHER_TEXTS.qrNote}</p>
        </div>
      )}
      <section class="about-section" aria-labelledby="teacher-notes-h">
        <h3 id="teacher-notes-h">{TEACHER_TEXTS.goodToKnow}</h3>
        <ul>
          {TEACHER_TEXTS.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>
      <div class="row">
        <button type="button" class="btn alt" onClick={onClose}>
          Späť na úvod
        </button>
      </div>
    </section>
  );
}
