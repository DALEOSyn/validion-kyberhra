import { useEffect, useRef, useState } from 'preact/hooks';
import { content } from './content/content.ts';
import type { LegalPageId, TrackId, TrackItem } from './content/schema.ts';
import { clearProgress, isUnlocked, loadProgress, saveProgress, trackStars, type Progress } from './engine/progress.ts';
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
import { StartScreen } from './ui/StartScreen.tsx';
import { currentWallpaper, TrackScreen } from './ui/TrackScreen.tsx';
import { setSound } from './ui/sound.ts';

/** First-play slot of every step's key option, per track (balanced from content, see `firstPlaySlots`). */
const FIRST_SLOTS = new Map(content.tracks.map((t) => [t.id, firstPlaySlots(t, content.cases, content.episodes)]));

/** Neutral game title on the start screen; each track keeps its own name and look inside it. */
export const START_TITLE = 'Validko · internetové prípady';

type Screen =
  | { name: 'start' }
  | { name: 'track'; track: TrackId }
  | { name: 'case'; track: TrackId; caseId: string; play: number }
  | { name: 'completion'; track: TrackId };

/** The cases or the episodes, by the kind of track. */
function itemsFor(kind: 'cases' | 'episodes'): Record<string, TrackItem> {
  return kind === 'episodes' ? content.episodes : content.cases;
}

/** After a legal page closes, focus goes back to the „O hre“ button that opened it. */
function focusLegalOpener(id: LegalPageId) {
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-legal-open="${id}"]`)?.focus());
}

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [screen, setScreen] = useState<Screen>({ name: 'start' });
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

  const track = screen.name === 'start' ? undefined : content.tracks.find((t) => t.id === screen.track);
  // The start screen is neutral; each track keeps its own branding inside it (PSYCHOLOGY finding 3).
  const theme = track?.theme ?? 'start';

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
  // Read through refs: the listener is registered once, so it never sees a stale screen (effects run after paint).
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    const onPop = () => {
      // The entry just popped is the topmost of ours: the legal one if it is still there, else the base one.
      if (legalPushed.current) legalPushed.current = false;
      else pushed.current = false;
      const cur = screenRef.current;
      const legalWas = legalOpenRef.current;
      if (aboutOpenRef.current && legalWas) {
        setLegalOpen(null);
        focusLegalOpener(legalWas);
      } else if (aboutOpenRef.current) {
        setAboutOpen(false);
        requestAnimationFrame(() => aboutBtn.current?.focus());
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

  const update = (p: Progress) => {
    setProgress(p);
    saveProgress(p);
  };

  const pickTrack = (id: TrackId) => {
    update({ ...progress, lastTrack: id });
    setScreen({ name: 'track', track: id });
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
      if (!helpOpenRef.current) return;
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
    view = <StartScreen title={START_TITLE} tracks={content.tracks} progress={progress} onPick={pickTrack} pilot={pilotLabel(__APP_VERSION__)} />;
  } else if (track && screen.name === 'track') {
    view = (
      <TrackScreen
        track={track}
        cases={itemsFor(track.kind)}
        progress={progress}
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
    const next = nextId && isUnlocked(progress, track, nextId) ? content.episodes[nextId] : undefined;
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
          onProgress={update}
          onNext={() => nextId && setScreen({ name: 'case', track: track.id, caseId: nextId, play: Date.now() })}
          onAgain={() => setScreen({ ...screen, play: Date.now() })}
          onList={() => setScreen({ name: 'track', track: track.id })}
          onComplete={() => setScreen({ name: 'completion', track: track.id })}
          busyRef={busyRef}
        />
      );
    }
  } else if (track && screen.name === 'case') {
    const c = content.cases[screen.caseId];
    const nextId = track.cases[caseIndex + 1];
    const next = nextId && isUnlocked(progress, track, nextId) ? content.cases[nextId] : undefined;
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
          onProgress={update}
          onNextCase={() => nextId && setScreen({ name: 'case', track: track.id, caseId: nextId, play: Date.now() })}
          onAgain={() => setScreen({ ...screen, play: Date.now() })}
          onList={() => setScreen({ name: 'track', track: track.id })}
          onComplete={() => setScreen({ name: 'completion', track: track.id })}
          busyRef={busyRef}
        />
      );
    }
  } else if (track && screen.name === 'completion') {
    view = <CompletionScreen track={track} cases={itemsFor(track.kind)} help={content.help} onList={() => setScreen({ name: 'track', track: track.id })} />;
  }

  // Case, completion and help screens get a page-level h1 for screen-reader navigation (QA F18); the start and track screens
  // show their own visible h1.
  const caseItem = screen.name === 'case' ? (content.cases[screen.caseId] ?? content.episodes[screen.caseId]) : undefined;
  // „Môj prvý telefón: Môj prvý telefón“ reads oddly: when an item shares the track's title, name it by number (QA 2).
  const caseTitle = caseItem && track && caseItem.title === track.title ? `${track.item_label} ${caseItem.number}` : caseItem?.title;
  const legalTitle = aboutOpen && legalOpen ? content.legal.pages.find((p) => p.id === legalOpen)?.title : undefined;
  const pageH1 = helpOpen
    ? 'Pomoc'
    : legalTitle
      ? `O hre: ${legalTitle}`
      : aboutOpen
        ? 'O hre'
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
          {screen.name !== 'start' && (
            <button type="button" ref={homeBtn} onClick={goHome}>
              Úvod
            </button>
          )}
          {track && screen.name === 'case' && (
            <span class="chip">
              {track.item_label} <b>{caseIndex + 1}</b> z {Math.max(track.planned_cases ?? 0, track.cases.length)}
            </span>
          )}
          {track && rank && (
            <span class="chip">
              {track.rank_label}: <b>{rank.name}</b>
            </span>
          )}
        </div>
        <div class="hud-group">
          <button type="button" aria-pressed={progress.sound} onClick={() => update({ ...progress, sound: !progress.sound })}>
            Zvuk: {progress.sound ? 'zap' : 'vyp'}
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
          <div hidden={helpOpen || aboutOpen}>{view}</div>
        </div>
      </main>
      <footer class="foot" inert={modal}>
        {track?.footer ?? 'Všetky aplikácie, hry, mená a adresy v hre sú vymyslené.'} Hra o tebe nič neodosiela.
      </footer>
    </div>
  );
}
