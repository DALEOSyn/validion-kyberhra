/**
 * Content schema (the contract with the scenario writers; documented in docs/CONTENT_SCHEMA.md).
 *
 * Build-time only: the Vite content plugin and the tests validate content/ with these schemas and ship plain,
 * normalised JSON to the browser. Runtime code imports only the *types* from this file, never Zod.
 */
import { z } from 'zod';
import { TRACK_IDS, WALLPAPER_IDS } from './ids.ts';

export { TRACK_IDS, WALLPAPER_IDS };

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ids are lowercase kebab-case (a-z, 0-9, -)');
const text = z.string().trim().min(1);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colour must be #rrggbb');

// ---------- tracks.yaml ----------

export const AvatarSchema = z.strictObject({
  kind: z.enum(['person', 'dog', 'unknown']).default('person'),
  skin: hex.default('#e2b896'),
  hair: hex.default('#3b2a6b'),
  hair_style: z.enum(['short', 'long', 'bun', 'none']).default('short'),
  band: hex.optional(),
});

export const CastMemberSchema = z.strictObject({
  id,
  name: text,
  role: text.optional(),
  avatar: AvatarSchema.default({ kind: 'person', skin: '#e2b896', hair: '#3b2a6b', hair_style: 'short' }),
});

export const RankSchema = z.strictObject({
  min_stars: z.number().int().min(0),
  name: text,
});

/**
 * The completion screen of a track (GDD §7): shown after the arc scene of the last case and reopenable from the track
 * screen once every case is closed. The rules are not written here: the screen lists each case's `debrief.rule`, so
 * they are never duplicated.
 */
export const CompletionSchema = z.strictObject({
  /** Heading of the completion screen, e.g. „Spis uzavretý. Odvysielané.“ */
  stamp: text,
  /** The badge for finishing every case, any stars (GDD §7), e.g. „Odznak STOPA“. */
  badge: text,
  /** One calm line under the badge, e.g. that any stars are enough. */
  badge_note: text.optional(),
  /** Short line on the track screen once the track is done, e.g. „Všetky štyri prípady sú uzavreté.“ */
  done: text,
  /** The final card. */
  card: text,
  /** Heading above the list of the cases' rules. */
  rules_title: text,
  /** A short „Ak sa to už stalo“ pointer: tell a trusted adult, one fixing step, where help is. */
  if_it_happened: text,
  /** Button on the arc scene and on the track screen that opens the completion screen. */
  button: text.default('Záverečná karta a odznak'),
});


/**
 * „Opakovanie“ (plan package 6, issue #16): an optional 2-minute recap opened from the track's completion screen. Each
 * question is about the rule of one case or episode (`item`); the screen shows that item's rule after the answer, so the
 * rule is written once. Exactly 3 options, one `correct`; an option with `tells_adult: true` is never a wrong answer
 * (Red Line 8). No score, no stars, no timer, nothing saved (src/ui/Recap.tsx). Validator: scripts/lib/content.ts
 * recapIssues.
 */
export const RecapQuestionSchema = z
  .strictObject({
    /** Id of the case or episode of this track whose rule the question is about. */
    item: id,
    question: text,
    options: z.array(z.strictObject({ id, text, correct: z.boolean().default(false), tells_adult: z.boolean().optional() })).length(3),
    /** Shown after any answer: why the right answer is right, in one or two calm sentences. */
    feedback: text,
  })
  .refine((q) => q.options.filter((o) => o.correct).length === 1, 'exactly one recap option has correct: true')
  .refine((q) => new Set(q.options.map((o) => o.id)).size === q.options.length, 'recap option ids must be unique');

export const RecapSchema = z.strictObject({
  /** The button on the completion screen. */
  button: text.default('Opakovanie (2 minúty)'),
  /** Heading of the recap. */
  title: text.default('Opakovanie'),
  /** One or two lines under the heading: how many questions, nothing is saved, leave any time. */
  intro: text,
  questions: z.array(RecapQuestionSchema).min(4).max(5),
  /** Shown after the last answer. */
  done: text,
});

export const TrackSchema = z.strictObject({
  id: z.enum(TRACK_IDS),
  title: text,
  tagline: text,
  age: text,
  /** Optional pill on the start card, above the title, e.g. „Začni tu“ on the family track. */
  start_here: text.optional(),
  /**
   * Start screen copy (redesign C, 2026-12-20). `cast_line` sits beside the drawn cast portraits („Sára a Matej čakajú
   * v štúdiu“). The main button says `open` when nothing of the track is closed yet, `continue` once some items are
   * closed, and `again` when the whole track is done. `{n}` is the number of the next item („Otvoriť spis č. {n}“).
   */
  start: z.strictObject({
    cast_line: text,
    open: text,
    continue: text,
    again: text,
  }),
  theme: z.enum(TRACK_IDS),
  /**
   * `cases` (default): detective cases in content/cases/<track>/. `episodes`: family episodes in
   * content/episodes/ („Môj prvý telefón“: dialogue scenes and a quiz, docs/CONTENT_SCHEMA.md §14). The ids of either
   * are listed under `cases`.
   */
  kind: z.enum(['cases', 'episodes']).default('cases'),
  /** What one item of the track is called on cards and in the top bar: „Prípad“, „Diel“. */
  item_label: text.default('Prípad'),
  /** Episodes only: the parents' line that closes every episode, the same in each. */
  refrain: text.optional(),
  /**
   * Episodes only: the hero's phone on the track screen. Its checklist lists each episode's `reward.item` (ticked when
   * the episode is watched); the player picks a wallpaper among those the watched episodes unlocked.
   */
  phone: z
    .strictObject({
      title: text,
      checklist_title: text,
      /** Shown when every checklist line is ticked, e.g. „Telefón je pripravený.“ */
      ready: text,
      wallpaper_title: text,
      /** Names of the wallpapers; the first is the one the phone has from the start. */
      wallpapers: z.array(z.strictObject({ id: z.enum(WALLPAPER_IDS), name: text })).min(1),
    })
    .optional(),
  intro: text,
  placeholder: z.boolean().default(false),
  planned_cases: z.number().int().min(1).max(12).optional(),
  rank_label: text.default('Hodnosť'),
  /** The debrief line when the rank changes, e.g. „Máš novú lupu“. Default: „Nový “ + rank_label in lower case. */
  rank_new: text.optional(),
  ranks: z.array(RankSchema).min(1),
  cast: z.array(CastMemberSchema).min(1),
  cases: z.array(id).min(1),
  footer: text.optional(),
  completion: CompletionSchema,
  /** Optional „Opakovanie“ after the completion card (RecapSchema). */
  recap: RecapSchema.optional(),
  /**
   * The teacher screen („Pre učiteľov“) and the lesson links (Roman, 2026-12-19; docs/CONTENT_SCHEMA.md §15). `link` is
   * the track's name in a lesson link (`#hodina=<link>-<n>`), `grades` the school years from docs/ucitel/PLAN-*.md
   * (no curriculum claim), `lessons` the cases or episodes of each 45-minute lesson, in track order.
   */
  school: z
    .strictObject({
      link: z.string().regex(/^[a-z]+$/, 'link is lowercase letters only'),
      grades: text,
      lessons: z.array(z.array(id).min(1)).min(1).max(4),
    })
    .optional(),
});

export const TracksFileSchema = z.strictObject({
  tracks: z.array(TrackSchema).min(1),
});

// ---------- cases/<track>/<id>.yaml ----------

/** A piece of an evidence line: plain text, a clue (counts towards the scan) or a decoy (a near miss with a hint). */
const SegmentObjectSchema = z
  .strictObject({
    /** Not trimmed: spaces at the ends join segments on one line. */
    text: z.string().min(1),
    clue: z.strictObject({ id, hint: text }).optional(),
    decoy: text.optional(),
  })
  .refine((s) => !(s.clue && s.decoy), 'a segment is either a clue or a decoy, not both');

/** Normalised segment as the game receives it (a bare string becomes { text }). */
export interface SegmentData {
  text: string;
  clue?: { id: string; hint: string } | undefined;
  decoy?: string | undefined;
}

export const SegmentSchema = z.union([z.string().min(1).transform((t): SegmentData => ({ text: t })), SegmentObjectSchema]);

export const LINE_STYLES = ['body', 'sender', 'subject', 'meta', 'link', 'address', 'button', 'title'] as const;

const LineObjectSchema = z.strictObject({
  style: z.enum(LINE_STYLES).default('body'),
  /** Who says it (call transcripts, group chats). Free text, shown as a label. */
  speaker: text.optional(),
  segments: z.array(SegmentSchema).min(1),
});

/** Normalised line (a bare string becomes one plain body line). */
export interface LineData {
  style: (typeof LINE_STYLES)[number];
  speaker?: string | undefined;
  segments: SegmentData[];
}

export const LineSchema = z.union([
  z.string().min(1).transform((t): LineData => ({ style: 'body', segments: [{ text: t }] })),
  LineObjectSchema,
]);

export const EVIDENCE_KINDS = ['chat', 'sms', 'email', 'profile', 'webpage', 'popup', 'call'] as const;

export const EvidenceSchema = z.strictObject({
  kind: z.enum(EVIDENCE_KINDS),
  /** Stamp above the artefact, e.g. "Dôkaz A · Leina správa". */
  label: text,
  /** Bar on top of the artefact: app name, inbox, browser tab, caller. */
  header: text,
  /** Small text on the right of the bar: a time, "neznáme číslo" ... */
  meta: text.optional(),
  /** Accessible name of the artefact for screen readers. */
  aria_label: text,
  lines: z.array(LineSchema).min(1),
});

export const DialogueLineSchema = z.strictObject({
  speaker: id,
  text,
});

export const OptionSchema = z.strictObject({
  id,
  text,
  outcome: z.enum(['best', 'ok', 'bad']),
  /** Short headline of the result, e.g. "Prípad vyriešený". */
  label: text,
  /** What happens at once ("Hneď:" in the teen track when `later` is given). */
  consequence: text,
  /** Optional second beat of a chained consequence ("Neskôr:"), teen track. */
  later: text.optional(),
  /** Calm line under the result. For ok/bad: "Toto sa môže stať komukoľvek." plus one "Ďalší krok:" sentence. */
  calm: text,
  /** True when this option includes telling a trusted adult (Red Line 8; checked when the case sets `risk`). */
  tells_adult: z.boolean().optional(),
});

export const DecisionSchema = z
  .strictObject({
    title: text,
    prompt: z.array(DialogueLineSchema).default([]),
    options: z.array(OptionSchema).min(3).max(4),
    /** Label of the button on the result screen. */
    next_button: text.optional(),
  })
  .refine((d) => d.options.filter((o) => o.outcome === 'best').length === 1, 'exactly one option has outcome: best')
  .refine((d) => new Set(d.options.map((o) => o.id)).size === d.options.length, 'option ids must be unique');

export const TrustTrapItemSchema = z.strictObject({
  source: text,
  text,
  answer: z.enum(['trust', 'trap']),
  why: text,
});

export const TrustTrapSchema = z.strictObject({
  title: text.default('Výcvik · Dôvera alebo pasca'),
  start_button: text.default('Rýchly výcvik: Dôvera alebo pasca'),
  trust_label: text.default('Dôvera'),
  trap_label: text.default('Pasca'),
  /** Question under each card before it is answered. */
  prompt: text.default('Je to v poriadku, alebo je to pasca?'),
  items: z.array(TrustTrapItemSchema).min(3).max(8),
});

/**
 * Lock-up (GDD M4a): the player taps cards into slots 1..n. Steps are listed in the right order; steps with the same
 * `rank` are interchangeable. Distractors do not belong in the list. A wrong tap counts one error and shows a hint.
 */
export const LockUpSchema = z
  .strictObject({
    title: text,
    prompt: text,
    steps: z.array(z.strictObject({ id, text, rank: z.number().int().min(1).optional(), hint: text.optional() })).min(3).max(6),
    distractors: z.array(z.strictObject({ id, text, hint: text })).max(2).default([]),
    /** Hint for a step tapped too early (when the step has no own `hint`). */
    wrong_order_hint: text.default('Ešte nie. Tento krok príde neskôr. Čo treba urobiť skôr?'),
    /** Shown when every step is placed. */
    correct: text,
  })
  .transform((l) => ({ ...l, steps: l.steps.map((st, i) => ({ ...st, rank: st.rank ?? i + 1 })) }))
  .refine((l) => l.steps.every((st, i) => i === 0 || st.rank >= (l.steps[i - 1]?.rank ?? 0)), 'list lock_up steps in order: ranks must not go down')
  .refine((l) => new Set([...l.steps, ...l.distractors].map((x) => x.id)).size === l.steps.length + l.distractors.length, 'lock_up step and distractor ids must be unique');

/**
 * Recall ("Pamätáš si?", GDD §4): one unscored retrieval question at the start of a case, about the rule of an
 * earlier case. 2-3 options, exactly one `correct: true`. `feedback` is shown after any answer (say the full rule).
 */
export const RecallSchema = z
  .strictObject({
    title: text.default('Pamätáš si?'),
    question: text,
    options: z.array(z.strictObject({ id, text, correct: z.boolean().default(false) })).min(2).max(3),
    feedback: text,
    button: text.default('Ďalej'),
  })
  .refine((r) => r.options.filter((o) => o.correct).length === 1, 'exactly one recall option has correct: true')
  .refine((r) => new Set(r.options.map((o) => o.id)).size === r.options.length, 'recall option ids must be unique');

/** A debrief clue line. With `clue: <id>` it is ticked when found and listed under "Prehliadnuté stopy" when not. */
export const DebriefClueSchema = z.union([
  z.string().min(1).transform((t): { text: string; clue?: string | undefined } => ({ text: t })),
  z.strictObject({ text, clue: id.optional() }),
]);

export const DebriefSchema = z.strictObject({
  rule: text,
  clues: z.array(DebriefClueSchema).min(1).max(6),
  /** One optional extra paragraph after the clues (e.g. a legal consequence sentence). */
  note: text.optional(),
  if_it_happened: z.array(text).min(1).max(6),
  story_clue: z.strictObject({ title: text, text }),
  /** Shown when the decision was not the best one. */
  calm: text.default('Toto sa môže stať komukoľvek. Dôležité je vedieť, čo urobiť ďalej.'),
  next_teaser: text.optional(),
});

export const StarRuleSchema = z.discriminatedUnion('type', [
  /**
   * Found at least `min` clues and tapped at most `max_decoys` decoys. Without `max_decoys` the limit is half the
   * case's decoys, rounded down, at least 1 (see defaultMaxDecoys in src/engine/scoring.ts), so tapping
   * everything does not earn the star.
   */
  z.strictObject({ type: z.literal('clues'), min: z.number().int().min(1), max_decoys: z.number().int().min(0).optional(), label: text.optional() }),
  z.strictObject({ type: z.literal('decision_best'), label: text.optional() }),
  /** The first verify pick was the right channel. */
  z.strictObject({ type: z.literal('verify_best'), label: text.optional() }),
  /** Best decision and right verify channel on the first pick, as one star. */
  z.strictObject({ type: z.literal('decision_and_verify_best'), label: text.optional() }),
  z.strictObject({ type: z.literal('trust_or_trap'), min: z.number().int().min(1), label: text.optional() }),
  /** Lock-up finished with at most `max_errors` wrong taps. */
  z.strictObject({ type: z.literal('lock_up'), max_errors: z.number().int().min(0).default(1), label: text.optional() }),
]);

/** A story scene after the debrief (GDD: arc scene after the last case of a track). */
export const SceneSchema = z.strictObject({
  button: text.default('Pokračovať v príbehu'),
  stamp: text,
  lines: z.array(z.strictObject({ speaker: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), text })).min(1),
  closing: text.optional(),
});

export const CaseSchema = z.strictObject({
  id,
  track: z.enum(['junior', 'teen']),
  number: z.number().int().min(1),
  title: text,
  /** One line on the case card. */
  summary: text,
  placeholder: z.boolean().default(false),
  /**
   * What the case involves (Red Line 8). Required, so every author decides; write `risk: []` when none applies
   * (sceptic re-review minor 1). When any is given, the validator needs an option with `outcome: best` or `ok` and
   * `tells_adult: true` in the decision or verify step.
   */
  risk: z.array(z.enum(['money', 'threat', 'stranger'])),
  /** Optional "Pamätáš si?" question shown before the intro. */
  recall: RecallSchema.optional(),
  /** Ids from content/sources.yaml. At least one (Red Line 6). */
  sources: z.array(id).min(1),
  intro: z.strictObject({
    stamp: text.optional(),
    lines: z.array(DialogueLineSchema).min(1),
    button: text.default('Vziať lupu'),
  }),
  evidence: z.array(EvidenceSchema).min(1).max(3),
  scan: z.strictObject({
    min_clues: z.number().int().min(1),
    prompt: text.default('Ťukni na časť dôkazu, ktorá ti nesedí.'),
    button: text.default('Pokračovať'),
    /** Question added to the "Tip" hint, e.g. "Čo od teba chcú a kto to píše?". Without it the tip only names the artefact. */
    tip: text.optional(),
    /** Worked example: clue ids already marked as found when the scan starts (explained in the intro). */
    pre_found: z.array(id).default([]),
  }),
  decision: DecisionSchema,
  /** Teen verify channel: a wrong pick explains why and lets the player pick again; only the first pick scores. */
  verify: DecisionSchema.optional(),
  /** The drill: trust_or_trap, lock_up or both (at least one). */
  trust_or_trap: TrustTrapSchema.optional(),
  lock_up: LockUpSchema.optional(),
  debrief: DebriefSchema,
  arc_scene: SceneSchema.optional(),
  stars: z.array(StarRuleSchema).min(1).max(3),
}).refine((c) => c.trust_or_trap || c.lock_up, 'a case needs a drill: trust_or_trap, lock_up or both');

// ---------- episodes/<id>.yaml („Môj prvý telefón“) ----------

/**
 * What the hero's phone shows during a beat, drawn inside the phone frame (src/ui/Phone.tsx): the lock screen, a
 * notification, a chat, an SMS, an incoming call or a pop-up. Shown, not scanned (the `clues` beat scans).
 */
export const PhoneViewSchema = z.strictObject({
  kind: z.enum(['lock', 'notification', 'chat', 'sms', 'call', 'popup']),
  /** App name, sender or caller, e.g. „Kryštálovo“, „Neznáme číslo“. */
  header: text,
  /** Small text on the right, e.g. a time. */
  meta: text.optional(),
  aria_label: text,
  lines: z.array(text).max(4).default([]),
});

const BeatBase = {
  /** Heading of the beat, e.g. „Narodeniny“. */
  title: text,
  /** One stage direction in italics, e.g. „Kubo sedí v kuchyni.“ */
  setting: text.optional(),
  phone: PhoneViewSchema.optional(),
};

/** A short dialogue moment, at most 6 lines (pacing rule). */
export const SceneBeatSchema = z.strictObject({
  type: z.literal('scene'),
  ...BeatBase,
  lines: z.array(DialogueLineSchema).min(1).max(6),
});

/**
 * The player decides what the hero does. A pick that is not `best` plays its short result and lets the player try
 * again („Skúsiť inak“); only the first pick scores. Scored: one star when the first pick is `best`.
 */
export const ChoiceBeatSchema = z
  .strictObject({
    type: z.literal('choice'),
    ...BeatBase,
    prompt: z.array(DialogueLineSchema).max(4).default([]),
    /** The question above the options, e.g. „Čo Kubo urobí?“ */
    question: text,
    options: z
      .array(
        z.strictObject({
          id,
          text,
          outcome: z.enum(['best', 'ok', 'bad']),
          /** What happens next: dialogue, at most 4 lines. */
          result: z.array(DialogueLineSchema).min(1).max(4),
          phone: PhoneViewSchema.optional(),
          /** Calm line under a result that is not best (default: „Toto sa môže stať komukoľvek. Skús to inak.“). */
          calm: text.optional(),
          /** True when the option includes telling a trusted adult (Red Line 8). */
          tells_adult: z.boolean().optional(),
        }),
      )
      .min(2)
      .max(4),
  })
  .refine((c) => c.options.filter((o) => o.outcome === 'best').length === 1, 'exactly one choice option has outcome: best')
  .refine((c) => new Set(c.options.map((o) => o.id)).size === c.options.length, 'choice option ids must be unique');

/** Tap what does not fit in one message (the case scan, smaller). Scored: enough clues and few decoys. */
export const CluesBeatSchema = z.strictObject({
  type: z.literal('clues'),
  title: text,
  setting: text.optional(),
  prompt: text.default('Ťukni na časti správy, ktoré ti nesedia.'),
  evidence: EvidenceSchema,
  min_clues: z.number().int().min(1),
  /** At most this many decoys for the star (default: half the decoys, rounded down, at least 1). */
  max_decoys: z.number().int().min(0).optional(),
});

/** Notifications pop up on the phone; the player marks each „V poriadku“ or „Pasca“. Scored: at least `min` right. */
export const SwipeBeatSchema = z.strictObject({
  type: z.literal('swipe'),
  title: text,
  setting: text.optional(),
  prompt: text.default('Je to v poriadku, alebo je to pasca?'),
  trust_label: text.default('V poriadku'),
  trap_label: text.default('Pasca'),
  items: z.array(TrustTrapItemSchema).min(3).max(6),
  min: z.number().int().min(1),
});

const pinCode = z.string().regex(/^\d{4,6}$/, 'a PIN is 4 to 6 digits');

/**
 * PIN mini-game: the player picks one of the PINs, then `guesser` tries the codes in `guesses` on the lock screen. A
 * PIN in `guesses` is weak: it opens the phone and plays `weak_result`; the player picks again. Scored: one star
 * when the first pick holds.
 */
export const PinBeatSchema = z
  .strictObject({
    type: z.literal('pin'),
    title: text,
    setting: text.optional(),
    prompt: z.array(DialogueLineSchema).max(4).default([]),
    question: text,
    /** Cast id of who tries to unlock the phone. */
    guesser: id,
    /** The codes the guesser tries, in order (3 or 4). */
    guesses: z.array(pinCode).min(3).max(4),
    options: z.array(z.strictObject({ id, code: pinCode, label: text, why: text })).min(3).max(4),
    weak_result: z.array(DialogueLineSchema).min(1).max(4),
    /** What the phone shows when a weak PIN opened it, e.g. the silly message the guesser sent. */
    weak_phone: PhoneViewSchema.optional(),
    strong_result: z.array(DialogueLineSchema).min(1).max(4),
  })
  .refine((p) => p.options.some((o) => p.guesses.includes(o.code)), 'a pin beat needs at least one weak PIN (in guesses)')
  .refine((p) => p.options.some((o) => !p.guesses.includes(o.code)), 'a pin beat needs at least one strong PIN (not in guesses)')
  .refine((p) => new Set(p.options.map((o) => o.id)).size === p.options.length, 'pin option ids must be unique');

/**
 * Password builder: the player taps word tiles into a password. A tile with `personal` is easy to guess (a name, a
 * year, a pet) and shows that hint; fewer than `min_words` tiles are too short. Scored: the first check is strong.
 */
export const PasswordBeatSchema = z
  .strictObject({
    type: z.literal('password'),
    title: text,
    setting: text.optional(),
    prompt: z.array(DialogueLineSchema).max(4).default([]),
    tiles: z.array(z.strictObject({ id, text: z.string().regex(/^\S+$/, 'one word per tile'), personal: text.optional() })).min(6).max(10),
    min_words: z.number().int().min(3).max(5),
    /** Shown when the password is too short. */
    weak_short: text,
    /** Shown when it is strong. */
    strong: text,
    result: z.array(DialogueLineSchema).min(1).max(4),
  })
  .refine((p) => p.tiles.filter((t) => !t.personal).length >= p.min_words, 'a password beat needs at least min_words tiles without personal')
  .refine((p) => new Set(p.tiles.map((t) => t.id)).size === p.tiles.length, 'password tile ids must be unique');

export const QuizQuestionSchema = z
  .strictObject({
    question: text,
    options: z.array(z.strictObject({ id, text, correct: z.boolean().default(false), tells_adult: z.boolean().optional() })).min(2).max(4),
    /** Shown after any answer: why the right answer is right, in one or two calm sentences. */
    feedback: text,
  })
  .refine((q) => q.options.filter((o) => o.correct).length === 1, 'exactly one quiz option has correct: true')
  .refine((q) => new Set(q.options.map((o) => o.id)).size === q.options.length, 'quiz option ids must be unique');

/**
 * Teach someone: `student` (a cast member, e.g. babka) asks, the player picks the answer the hero gives. Retrieval
 * practice of earlier episodes. Scored: at least `min` right at the first try.
 */
export const TeachBeatSchema = z.strictObject({
  type: z.literal('teach'),
  title: text,
  setting: text.optional(),
  student: id,
  /** The line above the answers. */
  question: text.default('Čo Kubo odpovie?'),
  questions: z.array(QuizQuestionSchema).min(2).max(4),
  min: z.number().int().min(1),
});

export const BeatSchema = z.union([SceneBeatSchema, ChoiceBeatSchema, CluesBeatSchema, SwipeBeatSchema, PinBeatSchema, PasswordBeatSchema, TeachBeatSchema]);

/** Beat types that earn a star (everything except `scene`). */
export const SCORED_BEATS = ['choice', 'clues', 'swipe', 'pin', 'password', 'teach'] as const;

export const EpisodeSchema = z
  .strictObject({
    id,
    track: z.literal('telefon'),
    number: z.number().int().min(1),
    title: text,
    /** The day of the hero's first week, e.g. „Deň 1“. */
    day: text,
    /** One line on the episode card. */
    summary: text,
    /** Ids from content/sources.yaml. At least one (Red Line 6). */
    sources: z.array(id).min(1),
    /** As for cases (Red Line 8): when any is given, a best choice option or a right teach answer needs `tells_adult`. */
    risk: z.array(z.enum(['money', 'threat', 'stranger'])),
    beats: z.array(BeatSchema).min(2).max(12),
    /** The episode's rule in one sentence, listed on the track's completion screen. */
    rule: text,
    /** „Ak sa to už stalo“: calm steps, with a trusted adult (Red Line 4). */
    if_it_happened: z.array(text).min(1).max(4),
    /** What finishing the episode adds to the hero's phone: a checklist line and a wallpaper. */
    reward: z.strictObject({ item: text, wallpaper: z.enum(WALLPAPER_IDS) }),
  })
  .refine((e) => {
    const n = e.beats.filter((b) => b.type !== 'scene').length;
    return n >= 1 && n <= 4;
  }, 'an episode has 1 to 4 scored beats (one star each; progress keeps at most 4 stars)');

// ---------- sources.yaml, help.yaml ----------

/**
 * One source (owned by the fraud-researcher; field meanings in the header of content/sources.yaml).
 * Unknown extra fields are allowed so the researcher can add bookkeeping without an engine change.
 */
export const SourceSchema = z.looseObject({
  id,
  publisher: text,
  title: text,
  url: z.string().url().optional(),
  published: z.union([z.string(), z.number()]).optional(),
  accessed: z.union([z.string(), z.number()]).optional(),
  /** SK, EU or another country code. Only SK and EU sources satisfy Red Line 6. */
  region: z.string().optional(),
  /** 1 EU body · 2 national CERT · 3 other national authority · 4 NGO, operator, news (supporting only). */
  tier: z.number().int().min(1).max(4).optional(),
  used_for: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

export const SourcesFileSchema = z.strictObject({ sources: z.array(SourceSchema) });

export const HelpEntrySchema = z.strictObject({
  id,
  name: text,
  phone: text.optional(),
  url: z.string().url().optional(),
  /** Shown as text only, never as a live link (Red Line 7: nothing leaves the device unless the player types it). */
  url_label: text.optional(),
  text,
  placeholder: z.boolean().default(false),
  /**
   * A topic card instead of a contact (Red Line 8: sextortion, grooming, cyberbullying, self-harm appear only here).
   * Free kebab-case id, e.g. vydieranie, kybersikana, grooming. Topic cards are listed in their own calm section and
   * must point to 116 111: in `phone`/`text`, or by listing the Linka detskej istoty entry in `contacts`.
   */
  topic: id.optional(),
  /** Ids of contact entries shown under a topic card ("Kam sa obrátiť"). */
  contacts: z.array(id).default([]),
});

export const HelpFileSchema = z.strictObject({
  title: text,
  intro: text,
  entries: z.array(HelpEntrySchema).min(1),
  trusted_adult: text,
  /** Heading of the topic-card section. */
  topics_title: text.default('Keď ide o niečo ťažké'),
});

// ---------- about.yaml ----------

/** A paragraph of „O hre“ shown in only one kind of build (with or without „Odoslať“). */
export const AboutLineSchema = z.strictObject({
  text,
  when_send: z.boolean(),
});

export const AboutSectionSchema = z.strictObject({
  id,
  heading: text,
  /**
   * Short paragraphs, plain text. A paragraph written as `{ text, when_send }` is shown only in builds with
   * „Odoslať“ (`when_send: true`, VITE_FEEDBACK_ENDPOINT set) or only in builds without it (`when_send: false`), so
   * the privacy text is true in every build (src/ui/About.tsx aboutLines).
   */
  text: z.array(z.union([text, AboutLineSchema])).min(1),
  /**
   * An address shown as plain text only, never as a live link (same rule as help.yaml `url_label`): no links except
   * the comment box's mailto:. Written without a scheme, e.g. `github.com/owner/repo/issues`.
   */
  address: text.optional(),
  /** A calm note under the address, e.g. that the forms there are public. */
  address_note: text.optional(),
  /**
   * Show the comment box for adults (src/ui/CommentBox.tsx) at the end of this section: it copies the comment, or
   * opens the adult's own mail app, or (only in a build with VITE_FEEDBACK_ENDPOINT) sends it when the adult presses
   * „Odoslať“. Nothing about the child is sent. At most one section (validator).
   */
  comment_box: z.boolean().optional(),
});

/** „O hre“: what the game is, privacy, feedback for adults, help line. Real names allowed here (Red Line 1 exemption). */
export const AboutFileSchema = z.strictObject({
  title: text,
  sections: z.array(AboutSectionSchema).min(1),
  /** The closing line, e.g. the Linka detskej istoty 116 111 (validator: must name 116 111, Red Line 8). */
  help_line: text,
});

// ---------- legal.yaml ----------

/** The three adult-facing pages opened from „O hre“ (each must be present exactly once; validator). */
export const LEGAL_PAGE_IDS = ['sukromie', 'prevadzkovatel', 'pristupnost'] as const;

export const LegalSectionSchema = z.strictObject({
  id,
  heading: text,
  /** Short paragraphs, plain text; `{ text, when_send }` as in about.yaml, so the privacy text is true in every build. */
  text: z.array(z.union([text, AboutLineSchema])).min(1),
  /** A postal or web address shown as plain text only (never a link), written without a scheme. */
  address: text.optional(),
});

export const LegalPageSchema = z.strictObject({
  id: z.enum(LEGAL_PAGE_IDS),
  /** Page heading, also the label of its button on „O hre“. */
  title: text,
  /** Shown under the heading, e.g. „Posledná úprava: 29. novembra 2026“. */
  updated: text,
  intro: text.optional(),
  sections: z.array(LegalSectionSchema).min(1),
});

/**
 * Adult-facing legal pages (privacy notice, imprint, accessibility statement), in formal *vy*. Real names allowed
 * here (Red Line 1 exemption, like about.yaml). `[DOPLNIŤ: …]` marks a value VALIDION still has to supply; the
 * validator refuses any of them once PILOT is false (scripts/lib/content.ts placeholderIssues).
 */
export const LegalFileSchema = z.strictObject({
  /** Heading of the block of page buttons at the end of „O hre“. */
  heading: text,
  /** Shown on every page under `updated`: a line for a child who lands there (informal ty), e.g. how to get back. */
  note: text,
  pages: z.array(LegalPageSchema).min(1),
});

export type Avatar = z.output<typeof AvatarSchema>;
export type CastMember = z.output<typeof CastMemberSchema>;
export type Rank = z.output<typeof RankSchema>;
export type Completion = z.output<typeof CompletionSchema>;
export type Recap = z.output<typeof RecapSchema>;
export type RecapQuestion = z.output<typeof RecapQuestionSchema>;
export type Track = z.output<typeof TrackSchema>;
export type TrackId = Track['id'];
export type Segment = SegmentData;
export type Line = LineData;
export type LineStyle = (typeof LINE_STYLES)[number];
export type Evidence = z.output<typeof EvidenceSchema>;
export type DialogueLine = z.output<typeof DialogueLineSchema>;
export type Option = z.output<typeof OptionSchema>;
export type Outcome = Option['outcome'];
export type Decision = z.output<typeof DecisionSchema>;
export type TrustTrapItem = z.output<typeof TrustTrapItemSchema>;
export type TrustTrap = z.output<typeof TrustTrapSchema>;
export type LockUp = z.output<typeof LockUpSchema>;
export type Debrief = z.output<typeof DebriefSchema>;
export type Recall = z.output<typeof RecallSchema>;
export type Scene = z.output<typeof SceneSchema>;
export type StarRule = z.output<typeof StarRuleSchema>;
export type Case = z.output<typeof CaseSchema>;
export type PhoneView = z.output<typeof PhoneViewSchema>;
export type SceneBeat = z.output<typeof SceneBeatSchema>;
export type ChoiceBeat = z.output<typeof ChoiceBeatSchema>;
export type CluesBeat = z.output<typeof CluesBeatSchema>;
export type SwipeBeat = z.output<typeof SwipeBeatSchema>;
export type PinBeat = z.output<typeof PinBeatSchema>;
export type PasswordBeat = z.output<typeof PasswordBeatSchema>;
export type TeachBeat = z.output<typeof TeachBeatSchema>;
export type Beat = z.output<typeof BeatSchema>;
export type QuizQuestion = z.output<typeof QuizQuestionSchema>;
export type Episode = z.output<typeof EpisodeSchema>;
/** One item of a track: a detective case or a family episode. */
export type TrackItem = Case | Episode;
export type Source = z.output<typeof SourceSchema>;
export type HelpEntry = z.output<typeof HelpEntrySchema>;
export type Help = z.output<typeof HelpFileSchema>;
export type AboutSection = z.output<typeof AboutSectionSchema>;
export type AboutLine = AboutSection['text'][number];
export type About = z.output<typeof AboutFileSchema>;
export type LegalPageId = (typeof LEGAL_PAGE_IDS)[number];
export type LegalSection = z.output<typeof LegalSectionSchema>;
export type LegalPage = z.output<typeof LegalPageSchema>;
export type Legal = z.output<typeof LegalFileSchema>;

/** What the build ships to the browser (virtual:content). */
export interface GameContent {
  tracks: Track[];
  cases: Record<string, Case>;
  episodes: Record<string, Episode>;
  help: Help;
  about: About;
  legal: Legal;
}
