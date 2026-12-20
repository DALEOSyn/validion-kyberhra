import type { FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { content } from './content/content.ts';
import type { LegalPageId, TrackId, TrackItem } from './content/schema.ts';
import { clearProgress, loadProgress, saveProgress, trackStars, type Progress } from './engine/progress.ts';
import { canOpen, completionOpen, lessonHash, parseLessonHash, routeItems, routeStart, type LessonRoute } from './engine/lesson.ts';
import { rankFor } from './engine/scoring.ts';
import { firstPlaySlots } from './engine/flow.ts';
import { pilotLabel } from './config.ts';
import { type Draft, EMPTY_DRAFT } from './feedback/comment.ts';
import { AboutScreen } from './ui/About.tsx';
import type { SendStatus } from './ui/CommentBox.tsx';
import { CaseView } from './ui/CaseView.tsx';
import { CompletionScreen } from './ui/CompletionScreen.tsx';
import { EpisodeView } from './ui/EpisodeView.tsx';
import { HelpScreen } from './ui/Help.tsx';
import { ParentalGate } from './ui/ParentalGate.tsx';
import { GATE_TEXTS } from './engine/gate.ts';
import type { TeacherScreenProps } from './ui/TeacherScreen.tsx';
import { StartScreen } from './ui/StartScreen.tsx';
import { currentWallpaper, TrackScreen } from './ui/TrackScreen.tsx';
import { setSound } from './ui/sound.ts';
import { BOARD_TEXTS, BoardContext, inTextField } from './ui/Board.tsx';

/** First-play slot of every step's key option, per track (balanced from content, see `firstPlaySlots`). */
const FIRST_SLOTS = new Map(content.tracks.map((t) => [t.id, firstPlaySlots(t, content.cases, content.episodes)]));

/** Neutral game title on the start screen; each track keeps its own name and look inside it. */
export const START_TITLE = 'Validko · internetové prípady';

type Screen =
  | { name: 'start' }
  | { name: 'teacher' }
  | { name: 'track'; track: TrackId }
  | { name: 'case'; track: TrackId; caseId: string; play: number }
  | { name: 'completion'; track: TrackId };

/** The cases or the episodes, by the kind of track. */
function itemsFor(kind: 'cases' | 'episodes'): Record<string, TrackItem> {
  return kind === 'episodes' ? content.episodes : content.cases;
}

/** All cases and episodes by id (the teacher screen names both). */
const ALL_ITEMS: Record<string, TrackItem> = { ...content.cases, ...content.episodes };

/**
 * Build-time: the store app has no „Pre učiteľov“ (its address is not the game's public address; store/README.md).
 * The screen and its QR chunk are a dynamic import behind this constant, so the store build neither ships nor caches
 * them (the bundler drops the import when `__STORE__` is true). Lesson links themselves still open in the store app.
 */
const loadTeacher: (() => Promise<FunctionComponent<TeacherScreenProps>>) | null = __STORE__ ? null : () => import('./ui/TeacherScreen.tsx').then((m) => m.TeacherScreen);
const TEACHER = loadTeacher !== null;

/** Whether a history entry is one of the game's own: the page's first entry (marked on load) or one pushed for a screen. */
function ownEntry(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'stopa' in state;
}

/** Reads a link's hash. The store build has no projector mode, so a `#tabula=` link is unknown there. */
function readLink(hash: string): LessonRoute | null {
  const r = parseLessonHash(hash, content.tracks);
  return __STORE__ && r?.board ? null : r;
}

/** The lesson link the page was opened with (src/engine/lesson.ts), read once on load. */
function initialLink(): { route: LessonRoute | null; unknown: boolean } {
  const hash = typeof location === 'undefined' ? '' : location.hash;
  if (!hash) return { route: null, unknown: false };
  const route = readLink(hash);
  return { route, unknown: route === null };
}

/** The screen a lesson route opens: its first case or episode. */
function routeScreen(route: LessonRoute | null): Screen {
  const start = route ? routeStart(route, content.tracks) : undefined;
  return route && start ? { name: 'case', track: route.track, caseId: start, play: Date.now() } : { name: 'start' };
}

/** Takes a link's hash out of the address, so a reload opens the plain start screen. Keeps our history state. */
function dropHash() {
  history.replaceState(history.state, '', location.pathname);
}

/**
 * On load: marks the page's first entry as the game's own (so Back onto it is told apart from a new link typed into the
 * address bar), writes a valid but non-canonical link (`#Hodina=stopa-1`, from a phone keyboard or a board) in its one
 * canonical form, and drops an unknown link's hash.
 */
function settleEntry(route: LessonRoute | null) {
  const state: unknown = ownEntry(history.state) ? history.state : { stopa: 'root' };
  history.replaceState(state, '', location.pathname + (route ? lessonHash(route, content.tracks) : ''));
}

/** After a legal page closes, focus goes back to the „O hre“ button that opened it. */
function focusLegalOpener(id: LegalPageId) {
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-legal-open="${id}"]`)?.focus());
}

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  /** The lesson link (Roman, 2026-12-19): in memory only, for this page session; it never writes progress. */
  const [link] = useState(initialLink);
  /**
   * Projector mode („Spustiť na tabuli“, `#tabula=…`): from „Pre učiteľov“ it opens at once; a projector link opened
   * any other way (load, reload, pasted) first asks the parental gate, so no child's path reaches it without the gate.
   */
  const [boardGate, setBoardGate] = useState<LessonRoute | null>(link.route?.board ? link.route : null);
  const [route, setRoute] = useState<LessonRoute | null>(link.route?.board ? null : link.route);
  const [unknownLink, setUnknownLink] = useState(link.unknown);
  const [screen, setScreen] = useState<Screen>(() => routeScreen(link.route?.board ? null : link.route));
  /** True while the lesson or case is shown in projector mode: nothing is saved, the class votes before each reveal. */
  const board = !__STORE__ && route?.board === true;
  const boardRef = useRef(board);
  boardRef.current = board;
  /**
   * Cases and episodes of the link not yet finished in this session: their first play uses the first-play answer
   * order (plays 0), so the whole class has the same order even on a device where someone has played before.
   */
  const fresh = useRef(new Set(link.route ? routeItems(link.route, content.tracks) : []));
  /** „Pre učiteľov“: the parental gate before it, the lazily loaded screen, and the button focus returns to. */
  const [teacherGate, setTeacherGate] = useState(false);
  const [Teacher, setTeacher] = useState<FunctionComponent<TeacherScreenProps> | null>(null);
  const teacherBtn = useRef<HTMLButtonElement>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  /** „O hre“ (pilot build): opened from the start screen only, closed like help (button, Escape). */
  const [aboutOpen, setAboutOpen] = useState(false);
  /** A page for adults (content/legal.yaml) opened from „O hre“; back or Escape returns to „O hre“ and its button. */
  const [legalOpen, setLegalOpen] = useState<LegalPageId | null>(null);
  /** The comment box draft: in memory only (never stored), kept when „O hre“ closes so no typed text is lost. */
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  /** The comment box send state, next to the draft and also in memory only: closing „O hre“ mid-send keeps the lock and the outcome. */
  const [sendStatus, setSendStatus] = useState<SendStatus>('idle');
  const sendInFlight = useRef(false);
  const helpBtn = useRef<HTMLButtonElement>(null);
  const aboutBtn = useRef<HTMLButtonElement>(null);
  const homeBtn = useRef<HTMLButtonElement>(null);
  const stayBtn = useRef<HTMLButtonElement>(null);
  /** True while a case is mid-play (its stars are saved only at the debrief). CaseView writes it while rendering. */
  const busyRef = useRef(false);
  /** Where the player wants to go when "leave the case?" is open. */
  const [leaveTo, setLeaveTo] = useState<Screen | null>(null);

  const track = 'track' in screen ? content.tracks.find((t) => t.id === screen.track) : undefined;
  // The start screen is neutral; each track keeps its own branding inside it (PSYCHOLOGY finding 3).
  const theme = track?.theme ?? 'start';

  useEffect(() => settleEntry(link.route), [link]);
  // Back on the start screen (QA minor 2): the lesson link leaves the address, so a reload opens the start screen.
  // While the projector gate asks, the start screen keeps the #tabula hash, so a reload asks again.
  // Effects run after paint, so a new link may have arrived in between (typed, pasted or opened again): drop only the hash
  // this render saw, and only on the game's own entry. hashchange opens the new link.
  const renderHash = typeof location === 'undefined' ? '' : location.hash;
  useEffect(() => {
    if (screen.name === 'start' && location.hash && location.hash === renderHash && !boardGate && ownEntry(history.state)) dropHash();
  }, [screen, boardGate]);
  useEffect(() => {
    if (board) document.documentElement.dataset['board'] = '';
    else delete document.documentElement.dataset['board'];
  }, [board]);

  // Presentation only („Spis“, docs/UI_SPEC.md): which surface is showing, so the stylesheet can lay the start screen out
  // as a hero, a case as a desk, and help, „O hre“ or „Pre učiteľov“ as a paper sheet.
  const surface = helpOpen ? 'help' : aboutOpen ? 'about' : screen.name;
  useEffect(() => {
    document.documentElement.dataset['surface'] = surface;
  }, [surface]);

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
    document.title = track ? `${track.title} · ${START_TITLE}` : START_TITLE;
  }, [theme, track]);

  // Browser and Android Back (QA F7): one history entry of our own while away from the start screen or while „O hre“
  // is open, and a second one while a legal page is open on top of „O hre“. Back from a case goes to its track (asking
  // first while the case is mid-play), back from a track goes to the start screen, back from a legal page goes to
  // „O hre“ (focus on the button that opened it; the comment draft lives here, so it is kept), back from „O hre“
  // closes it. Entries are never popped by code (history.back() is async and races fast taps); after an in-app
  // return they are reused by the next screen.
  const away = screen.name !== 'start' || aboutOpen;
  const pushed = useRef(false);
  const legalPushed = useRef(false);
  useEffect(() => {
    if (away && !pushed.current) {
      history.pushState({ stopa: true }, '');
      pushed.current = true;
    }
  }, [away]);
  /** Pushes the base entry and (for a legal page) the second one at once, in the click handler, so a fast Back never pops past them. */
  const pushAway = (legal: boolean) => {
    if (!pushed.current) {
      history.pushState({ stopa: true }, '');
      pushed.current = true;
    }
    if (legal && !legalPushed.current) {
      history.pushState({ stopa: 'legal' }, '');
      legalPushed.current = true;
    }
  };
  const pushAwayRef = useRef(pushAway);
  pushAwayRef.current = pushAway;
  // Read through refs: the listener is registered once, so it never sees a stale screen (effects run after paint).
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    const onPop = () => {
      // A new link typed or pasted into the address bar makes a new entry that is not ours: hashchange opens it.
      if (!ownEntry(history.state)) return;
      const cur = screenRef.current;
      // Forward from the start screen onto a lesson's entry: open the lesson again (that entry stays ours).
      if (cur.name === 'start' && !aboutOpenRef.current && (history.state as { stopa: unknown }).stopa === true) {
        const r = location.hash ? readLink(location.hash) : null;
        if (r?.board) {
          pushed.current = true;
          setBoardGate(r);
          return;
        }
        if (r) {
          pushed.current = true;
          applyRouteRef.current(r);
          return;
        }
      }
      // The entry just popped is the topmost of ours: the legal one if it is still there, else the base one.
      if (legalPushed.current) legalPushed.current = false;
      else pushed.current = false;
      const legalWas = legalOpenRef.current;
      if (aboutOpenRef.current && legalWas) {
        setLegalOpen(null);
        focusLegalOpener(legalWas);
      } else if (aboutOpenRef.current) {
        setAboutOpen(false);
        requestAnimationFrame(() => aboutBtn.current?.focus());
      } else if (cur.name === 'case' && boardRef.current) {
        // Back from the board goes to „Pre učiteľov“, like „Ukončiť tabuľu“.
        exitBoardRef.current();
      } else if (cur.name === 'case') {
        history.pushState({ stopa: true }, '');
        pushed.current = true;
        const back: Screen = { name: 'track', track: cur.track };
        if (busyRef.current) setLeaveTo(back);
        else setScreen(back);
      } else if (cur.name === 'completion') {
        history.pushState({ stopa: true }, '');
        pushed.current = true;
        setScreen({ name: 'track', track: cur.track });
      } else if (cur.name === 'teacher') {
        setHelpOpen(false);
        setScreen({ name: 'start' });
        requestAnimationFrame(() => teacherBtn.current?.focus());
      } else if (cur.name === 'track') {
        setHelpOpen(false);
        setAboutOpen(false);
        setLegalOpen(null);
        setScreen({ name: 'start' });
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  /** Opens a lesson link: its cases open in memory, the first one starts. Nothing is saved. */
  const applyRoute = (r: LessonRoute) => {
    // the board always shows the first-play order, so its items need no fresh mark
    if (!r.board) for (const id of routeItems(r, content.tracks)) fresh.current.add(id);
    busyRef.current = false;
    setRoute(r);
    setUnknownLink(false);
    setHelpOpen(false);
    setAboutOpen(false);
    setLegalOpen(null);
    setLeaveTo(null);
    setScreen(routeScreen(r));
  };
  const applyRouteRef = useRef(applyRoute);
  applyRouteRef.current = applyRoute;
  // A link typed or pasted into the address bar of an open game (no reload): open it the same way.
  useEffect(() => {
    const onHash = () => {
      // Back and Forward between the game's own entries are handled by popstate.
      if (ownEntry(history.state)) return;
      const h = location.hash;
      if (!h) {
        history.replaceState({ stopa: 'root' }, '', location.pathname);
        return;
      }
      const r = readLink(h);
      // The new entry becomes the game's base entry, with the link in its canonical form (or no hash).
      history.replaceState({ stopa: 'root' }, '', location.pathname + (r ? lessonHash(r, content.tracks) : ''));
      pushed.current = false;
      legalPushed.current = false;
      if (r?.board) {
        // A projector link pasted into an open game: the start screen, and the parental gate first.
        busyRef.current = false;
        setRoute(null);
        setHelpOpen(false);
        setAboutOpen(false);
        setLegalOpen(null);
        setLeaveTo(null);
        setUnknownLink(false);
        setScreen({ name: 'start' });
        setBoardGate(r);
        return;
      }
      if (r) {
        applyRouteRef.current(r);
        pushAwayRef.current(false);
        return;
      }
      busyRef.current = false;
      setHelpOpen(false);
      setAboutOpen(false);
      setLegalOpen(null);
      setLeaveTo(null);
      setUnknownLink(true);
      setScreen({ name: 'start' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /** „Spustiť teraz“ on the teacher screen: the link goes into this entry's address (so a reload keeps it), then opens. */
  const launch = (r: LessonRoute) => {
    history.replaceState(history.state, '', location.pathname + lessonHash(r, content.tracks));
    applyRoute(r);
  };
  const fetchTeacher = () => {
    if (loadTeacher && !Teacher)
      loadTeacher().then(
        (c) => setTeacher(() => c),
        () => undefined,
      );
  };
  /** „Spustiť na tabuli“ on the teacher screen: the gate was passed there, so the board opens at once. */
  const launchBoard = (r: LessonRoute) => launch({ ...r, board: true });
  /** The projector gate passed: the board opens, with one history entry of our own (as for „Pre učiteľov“). */
  const boardPass = () => {
    const r = boardGate;
    setBoardGate(null);
    if (!r) return;
    applyRoute(r);
    pushAway(false);
  };
  const boardCancel = () => {
    setBoardGate(null);
    dropHash();
    // focus back on the start screen's „Pre učiteľov“, where projector mode is meant to start (QA 2, WCAG 2.4.3)
    requestAnimationFrame(() => teacherBtn.current?.focus());
  };
  /**
   * „Ukončiť tabuľu“, Escape and Back on the board: back to „Pre učiteľov“. The #tabula hash leaves this entry, so a
   * reload opens the start screen; nothing was saved on the board.
   */
  const exitBoard = () => {
    fetchTeacher();
    // Anything changed on the board (the sound toggle) lived in memory only: back to what is stored, so the next
    // ordinary save cannot write it (sceptic 2).
    setProgress(loadProgress());
    busyRef.current = false;
    setRoute(null);
    setHelpOpen(false);
    setLeaveTo(null);
    history.replaceState(history.state, '', location.pathname);
    pushAway(false);
    setScreen({ name: 'teacher' });
  };
  const exitBoardRef = useRef(exitBoard);
  exitBoardRef.current = exitBoard;
  const openTeacher = () => {
    // start loading the screen while the adult answers the gate
    fetchTeacher();
    setHelpOpen(false);
    setAboutOpen(false);
    setLegalOpen(null);
    setTeacherGate(true);
  };
  const teacherPass = () => {
    setTeacherGate(false);
    setUnknownLink(false);
    setScreen({ name: 'teacher' });
    // the history entry now, in the handler, so a fast Back never leaves the page (as for „O hre“)
    pushAway(false);
  };
  /**
   * „Späť na úvod“ (sceptic 5): the teacher screen's entry is on top of the stack, so it is popped by going Back, and
   * popstate shows the start screen. No dead entry is left, so the next browser Back leaves the game as usual.
   */
  const closeTeacher = () => {
    if (pushed.current && !legalPushed.current && ownEntry(history.state) && (history.state as { stopa: unknown }).stopa === true) {
      history.back();
      return;
    }
    setScreen({ name: 'start' });
    requestAnimationFrame(() => teacherBtn.current?.focus());
  };
  const teacherCancel = () => {
    setTeacherGate(false);
    requestAnimationFrame(() => teacherBtn.current?.focus());
  };

  useEffect(() => {
    if (leaveTo) requestAnimationFrame(() => stayBtn.current?.focus());
  }, [leaveTo]);

  const goHome = () => {
    const home: Screen = { name: 'start' };
    if (screen.name === 'case' && busyRef.current) {
      setLeaveTo(home);
      return;
    }
    setHelpOpen(false);
    setScreen(home);
  };
  const confirmLeave = () => {
    if (!leaveTo) return;
    setHelpOpen(false);
    busyRef.current = false;
    setScreen(leaveTo);
    setLeaveTo(null);
  };
  const stay = () => {
    setLeaveTo(null);
    requestAnimationFrame(() => homeBtn.current?.focus());
  };
  useEffect(() => setSound(progress.sound), [progress.sound]);

  /** Projector mode never writes (like opening a lesson link): not the sound, not a play. */
  const update = (p: Progress) => {
    setProgress(p);
    if (!boardRef.current) saveProgress(p);
  };
  /** Saves a finished play; the item's next play in this session uses its own play count again. */
  const played = (id: string) => (p: Progress) => {
    fresh.current.delete(id);
    update(p);
  };
  /** Projector mode: a finished play is not saved. */
  const noSave = () => undefined;
  /** The next case after a debrief: on the board only within the lesson shown, else as any case. */
  const nextOpen = (t: (typeof content.tracks)[number], id: string) => (board ? !!route && routeItems(route, content.tracks).includes(id) : openable(t, id));
  /** Whether a case can be opened now: by the saved progress or by this session's lesson link. */
  const openable = (t: (typeof content.tracks)[number], id: string) => canOpen(progress, t, id, route, content.tracks);

  const pickTrack = (id: TrackId) => {
    update({ ...progress, lastTrack: id });
    setScreen({ name: 'track', track: id });
  };
  /**
   * The start screen's main button: opens item n directly (the same screen as its card on the track screen, so Back
   * lands on the track screen), or the track's list in the „again“ state or when the item cannot be opened yet.
   */
  const startTrack = (id: TrackId, item: string | null) => {
    const t = content.tracks.find((x) => x.id === id);
    if (!t || item === null || !openable(t, item)) {
      pickTrack(id);
      return;
    }
    update({ ...progress, lastTrack: id });
    setScreen({ name: 'case', track: id, caseId: item, play: Date.now() });
  };

  const closeHelp = () => {
    setHelpOpen(false);
    requestAnimationFrame(() => helpBtn.current?.focus());
  };
  const openHelp = () => {
    setAboutOpen(false);
    setLegalOpen(null);
    setHelpOpen(true);
  };
  const closeAbout = () => {
    setAboutOpen(false);
    setLegalOpen(null);
    requestAnimationFrame(() => aboutBtn.current?.focus());
  };
  const openAbout = () => {
    setHelpOpen(false);
    setLegalOpen(null);
    setAboutOpen(true);
    pushAway(false);
  };
  /** Opens a legal page, or (null) goes back to „O hre“ with focus on the button that opened the page. */
  const showLegal = (id: LegalPageId | null) => {
    const was = legalOpenRef.current;
    setLegalOpen(id);
    if (id) pushAway(true);
    if (id === null && was) focusLegalOpener(was);
  };
  // Escape closes the help screen (QA F9). Registered once and read through a ref, so it works right after opening.
  const helpOpenRef = useRef(helpOpen);
  helpOpenRef.current = helpOpen;
  const aboutOpenRef = useRef(aboutOpen);
  aboutOpenRef.current = aboutOpen;
  const legalOpenRef = useRef(legalOpen);
  legalOpenRef.current = legalOpen;
  // Escape in the leave-case dialog means "Zostať v prípade" (QA F17).
  const leaveOpenRef = useRef(false);
  leaveOpenRef.current = leaveTo !== null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // While the parental gate is open (store build), Escape belongs to it alone, even when focus has left the
      // dialog (e.g. to the page body): it closes the gate, never „O hre“ behind it (QA N1).
      if (document.querySelector('dialog[data-gate][open]')) return;
      if (leaveOpenRef.current) {
        e.preventDefault();
        setLeaveTo(null);
        requestAnimationFrame(() => homeBtn.current?.focus());
        return;
      }
      // On a legal page, Escape goes back one level, to „O hre“.
      const legalWas = legalOpenRef.current;
      if (aboutOpenRef.current && legalWas) {
        setLegalOpen(null);
        focusLegalOpener(legalWas);
        return;
      }
      if (aboutOpenRef.current) {
        setAboutOpen(false);
        requestAnimationFrame(() => aboutBtn.current?.focus());
        return;
      }
      if (!helpOpenRef.current) {
        // On the board, Escape ends projector mode (back to „Pre učiteľov“).
        // Not while typing in a field (the episode password step): there Escape belongs to the field (sceptic 3).
        if (boardRef.current && !inTextField(e.target)) {
          e.preventDefault();
          exitBoardRef.current();
        }
        return;
      }
      setHelpOpen(false);
      requestAnimationFrame(() => helpBtn.current?.focus());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const caseIndex = track && screen.name === 'case' ? track.cases.indexOf(screen.caseId) : -1;
  const rank = track ? rankFor(track.ranks, trackStars(progress, track)) : null;

  let view = null;
  if (screen.name === 'start') {
    view = (
      <StartScreen
        title={START_TITLE}
        tracks={content.tracks}
        progress={progress}
        onPick={pickTrack}
        onStart={startTrack}
        pilot={pilotLabel(__APP_VERSION__)}
        onTeacher={TEACHER ? openTeacher : undefined}
        teacherRef={teacherBtn}
        unknownLink={unknownLink}
      />
    );
  } else if (screen.name === 'teacher') {
    view = Teacher ? (
      <Teacher
        tracks={content.tracks}
        items={ALL_ITEMS}
        onLaunch={launch}
        onBoard={launchBoard}
        onClose={closeTeacher}
      />
    ) : (
      <section class="screen teacher" data-screen="teacher" aria-busy="true" />
    );
  } else if (track && screen.name === 'track') {
    view = (
      <TrackScreen
        track={track}
        cases={itemsFor(track.kind)}
        progress={progress}
        canOpen={(id) => openable(track, id)}
        onOpen={(caseId) => setScreen({ name: 'case', track: track.id, caseId, play: Date.now() })}
        onCompletion={() => setScreen({ name: 'completion', track: track.id })}
        onReset={() => update({ ...clearProgress(), sound: progress.sound, lastTrack: progress.lastTrack })}
        onBack={() => setScreen({ name: 'start' })}
        onWallpaper={(wallpaper) => update({ ...progress, wallpaper })}
      />
    );
  } else if (track && screen.name === 'case' && track.kind === 'episodes') {
    const e = content.episodes[screen.caseId];
    const nextId = track.cases[caseIndex + 1];
    const next = nextId && nextOpen(track, nextId) ? content.episodes[nextId] : undefined;
    if (e) {
      view = (
        <EpisodeView
          key={screen.play}
          e={e}
          track={track}
          firstSlots={FIRST_SLOTS.get(track.id)}
          progress={progress}
          help={content.help}
          wallpaper={currentWallpaper(track, content.episodes, progress) ?? 'oblaky'}
          nextEpisode={next ?? null}
          onProgress={board ? noSave : played(screen.caseId)}
          orderPlays={board || fresh.current.has(screen.caseId) ? 0 : undefined}
          complete={!board && completionOpen(progress, track, route, content.tracks)}
          onNext={() => nextId && setScreen({ name: 'case', track: track.id, caseId: nextId, play: Date.now() })}
          onAgain={() => setScreen({ ...screen, play: Date.now() })}
          onList={() => (board ? exitBoard() : setScreen({ name: 'track', track: track.id }))}
          onComplete={board ? undefined : () => setScreen({ name: 'completion', track: track.id })}
          busyRef={busyRef}
        />
      );
    }
  } else if (track && screen.name === 'case') {
    const c = content.cases[screen.caseId];
    const nextId = track.cases[caseIndex + 1];
    const next = nextId && nextOpen(track, nextId) ? content.cases[nextId] : undefined;
    if (c) {
      view = (
        <CaseView
          key={screen.play}
          c={c}
          track={track}
          firstSlots={FIRST_SLOTS.get(track.id)}
          progress={progress}
          help={content.help}
          nextCase={next ?? null}
          onProgress={board ? noSave : played(screen.caseId)}
          orderPlays={board || fresh.current.has(screen.caseId) ? 0 : undefined}
          complete={!board && completionOpen(progress, track, route, content.tracks)}
          onNextCase={() => nextId && setScreen({ name: 'case', track: track.id, caseId: nextId, play: Date.now() })}
          onAgain={() => setScreen({ ...screen, play: Date.now() })}
          onList={() => (board ? exitBoard() : setScreen({ name: 'track', track: track.id }))}
          onComplete={board ? undefined : () => setScreen({ name: 'completion', track: track.id })}
          busyRef={busyRef}
        />
      );
    }
  } else if (track && screen.name === 'completion') {
    view = <CompletionScreen track={track} cases={itemsFor(track.kind)} help={content.help} onList={() => setScreen({ name: 'track', track: track.id })} />;
  }

  // Case, completion and legal screens get a page-level h1 for screen-reader navigation (QA F18); the start, track, help,
  // „O hre“ and „Pre učiteľov“ screens show their own visible h1.
  const caseItem = screen.name === 'case' ? (content.cases[screen.caseId] ?? content.episodes[screen.caseId]) : undefined;
  // „Môj prvý telefón: Môj prvý telefón“ reads oddly: when an item shares the track's title, name it by number (QA 2).
  const caseTitle = caseItem && track && caseItem.title === track.title ? `${track.item_label} ${caseItem.number}` : caseItem?.title;
  const legalTitle = aboutOpen && legalOpen ? content.legal.pages.find((p) => p.id === legalOpen)?.title : undefined;
  // Help, „O hre“ and „Pre učiteľov“ show their title as a visible h1 themselves (no second, identical sr-only h1).
  const pageH1 = helpOpen
    ? null
    : legalTitle
      ? `O hre: ${legalTitle}`
      : aboutOpen || screen.name === 'teacher'
        ? null
        : track && caseTitle
          ? `${track.title}: ${caseTitle}`
          : track && screen.name === 'completion'
            ? `${track.title}: ${track.completion.badge}`
            : null;
  /** While the leave-case dialog is open, everything else is inert, so the dialog is truly modal (QA F17). */
  const modal = leaveTo !== null;

  return (
    <div class="wrap">
      <header class="hud" inert={modal}>
        <div class="hud-group">
          {screen.name !== 'start' && !board && (
            <button type="button" ref={homeBtn} onClick={goHome}>
              Úvod
            </button>
          )}
          {!__STORE__ && board && (
            <button type="button" class="board-exit" data-board-exit onClick={exitBoard}>
              {BOARD_TEXTS.exit}
            </button>
          )}
          {track && screen.name === 'case' && (
            <span class="chip">
              {track.item_label} <b>{caseIndex + 1}</b> z {Math.max(track.planned_cases ?? 0, track.cases.length)}
            </span>
          )}
          {track && rank && !board && (
            <span class="chip rank">
              {track.rank_label}: <b>{rank.name}</b>
            </span>
          )}
        </div>
        <div class="hud-group">
          <button type="button" class="sound-btn" aria-pressed={progress.sound} onClick={() => update({ ...progress, sound: !progress.sound })}>
            {/* On narrow phones only the speaker shows (the words stay as the button's name), so the bar fits one row. */}
            <svg class="sound-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
              <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
              {progress.sound ? (
                <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              ) : (
                <path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              )}
            </svg>
            <span class="sound-label">Zvuk: {progress.sound ? 'zap' : 'vyp'}</span>
          </button>
          {screen.name === 'start' && (
            <button type="button" class="about-btn" ref={aboutBtn} aria-expanded={aboutOpen} onClick={() => (aboutOpen ? closeAbout() : openAbout())}>
              O hre
            </button>
          )}
          <button type="button" class="help-btn" ref={helpBtn} aria-expanded={helpOpen} onClick={() => (helpOpen ? closeHelp() : openHelp())}>
            Pomoc
          </button>
        </div>
      </header>
      <main class="folder">
        <span class="pin" aria-hidden="true" />
        {leaveTo && (
          <div class="leave" role="alertdialog" aria-modal="true" aria-labelledby="leave-h" aria-describedby="leave-d">
            <p id="leave-h" class="leave-title">
              {track?.kind === 'episodes' ? 'Odísť z dielu?' : 'Odísť z prípadu?'}
            </p>
            <p id="leave-d">{track?.kind === 'episodes' ? 'Rozohraný diel sa neuloží. Hviezdy sa ukladajú až na konci dielu.' : 'Rozohraný prípad sa neuloží. Hviezdy sa ukladajú až v spise.'}</p>
            <div class="row">
              <button type="button" class="btn" ref={stayBtn} onClick={stay}>
                {track?.kind === 'episodes' ? 'Zostať v diele' : 'Zostať v prípade'}
              </button>
              <button type="button" class="btn alt" onClick={confirmLeave}>
                Odísť
              </button>
            </div>
          </div>
        )}
        <div inert={modal}>
          {pageH1 && <h1 class="sr-only">{pageH1}</h1>}
          {helpOpen && <HelpScreen help={content.help} onClose={closeHelp} />}
          {aboutOpen && !helpOpen && <AboutScreen about={content.about} legal={content.legal} legalOpen={legalOpen} onLegal={showLegal} onClose={closeAbout} draft={draft} onDraft={setDraft} send={{ status: sendStatus, setStatus: setSendStatus, inFlight: sendInFlight }} />}
          <div hidden={helpOpen || aboutOpen}>{!__STORE__ ? <BoardContext.Provider value={board}>{view}</BoardContext.Provider> : view}</div>
        </div>
        {teacherGate && <ParentalGate intro={GATE_TEXTS.teacherIntro} onPass={teacherPass} onCancel={teacherCancel} />}
        {!__STORE__ && boardGate && <ParentalGate intro={BOARD_TEXTS.gateIntro} onPass={boardPass} onCancel={boardCancel} />}
      </main>
      <footer class="foot" inert={modal}>
        {track?.footer ?? 'Všetky aplikácie, hry, mená a adresy v hre sú vymyslené.'} Hra o tebe nič neodosiela.
      </footer>
    </div>
  );
}
