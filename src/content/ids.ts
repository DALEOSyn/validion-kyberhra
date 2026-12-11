/** Track ids, shared by the schema (build time) and runtime code, without pulling Zod into the bundle. */
export const TRACK_IDS = ['junior', 'teen', 'telefon'] as const;

/** Phone wallpapers the „Môj prvý telefón“ episodes unlock (drawn in src/ui/Phone.tsx). */
export const WALLPAPER_IDS = ['zakladna', 'oblaky', 'krystaly', 'vlny', 'hviezdy'] as const;
export type WallpaperId = (typeof WALLPAPER_IDS)[number];
