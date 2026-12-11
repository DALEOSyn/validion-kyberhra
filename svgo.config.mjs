// SVGO settings for the art in public/art/ (docs/art/STYLE.md §11).
// SVGO loads this file by itself when run from the repo root:
//   npx --no-install svgo --config svgo.config.mjs <file>
// Kept off: colour short names (STYLE needs literal hex), baking transforms into
// paths and merging or collapsing groups (W and H expressions swap the eye, brow
// and mouth groups of the N file, and Ema's head tilt stays one readable rotate).
// cleanupIds keeps id names (minify off): key art ids carry the file stem
// (key-junior-sky, STYLE §11) so several inline SVGs never collide; unused ids
// are still removed.
export default {
  multipass: true,
  js2svg: { pretty: true, indent: 1 },
  plugins: [
    {
      name: 'preset-default',
      params: {
        overrides: {
          convertColors: { shortname: false },
          convertPathData: { applyTransforms: false },
          moveGroupAttrsToElems: false,
          collapseGroups: false,
          mergePaths: false,
          cleanupIds: { minify: false },
        },
      },
    },
  ],
};
