# Creative Tools

A self-hosted suite of browser creative tools. Each tool is its own small app; they
share a core library, one Astryx theme and one origin (so they can share saved data).

| Path | What it is |
| --- | --- |
| `apps/launcher` | Home page: one card per tool, read from `suite.json` |
| `apps/glyf` | GLYF: draw glyphs (rectangles, ellipses, quarters, triangles, polygons, lines; add, cut and keep; any-angle turns, mirror and radial copies) or pick them from a catalog of 19 tunable shape families; lay them out in Patterns, 15 generative layouts (grids, tiles, lenses, rings, phyllotaxis, flow fields, streamlines, isometric cubes, packing and more) tuned with sliders and a seed and saved as SVG, a flat SVG for Figma, PNG or a share link; or use them as the characters of an image, video, webcam feed, the moving Ribbons or a procedural pattern; glyphs matched by tone and by shape at edges, optionally turned to fit; one ink, the source's colors or a flat palette; exports PNG, SVG and MP4 (Ribbons loop seamlessly) |
| `apps/durandal` | DURANDAL: dither images, video or a webcam feed into 1-bit or palette pixel art (31 styles: 15 error diffusion kernels, Bayer, cluster and other ordered and pattern styles; up to 16 colors from presets, the image, a custom set or an imported .hex or .gpl palette; saturation, sharpen and noise before dithering; CMYK print with four angled ink screens; pattern styles run on the GPU via WebGL2 at full resolution; cells as squares, round dots, diamonds or lines with gaps for dot-matrix and LED looks; a reorderable stack of glitch, light and texture effects over the result); exports PNG, SVG, JPG and MP4 (and PNGs of many images at once in a batch), with keyframed settings and effects over a video, or over a still's own timeline rendered as a looping MP4; saved looks and .durandal.json project files |
| `apps/leela` | LEELA: animated grainy gradients and mesh gradients on the GPU (WebGL2), blended in Oklab, with noise-warped shapes, drift, breathe and flow motion, seamless loops and film grain; pixelate, ASCII, ribbed glass and DURANDAL dithering effects; presets, a seeded randomizer, saved looks, share links and project files; PNG up to 8192 px and MP4 export |
| `apps/bloom` | BLOOM: procedural flowers (carnation, lily, tulip, daisy, cosmos, dahlia) that grow along wandering stems and bloom on a three-stop backdrop, in flat Oklab color ramps, on the GPU (WebGL2) with wind, camera drift and depth of field; presets, a seeded randomizer, regrow loops; exports PNG and frame-accurate MP4 |
| `apps/tycho` | TYCHO: a recursive grid of rectangular cells, each a looping pattern module of 1–3 stacked layers (seven shapes as grids, checkers, stripes, sunbursts, concentric rings, single shapes or glows) with 10 motions, drawn flat with Canvas2D; cuts to a new layout or new modules on the beat, with BPM and tap tempo, so every sequence loops seamlessly; presets, palettes up to 24 colors, saved looks, share links and project files; exports PNG, SVG and MP4 |
| `apps/thoth` | THOTH: a live halftone sandbox. Animated type, shapes, gradient fields (linear, radial, conic, bands), images, video or a webcam are drawn with Canvas2D, then screened on the GPU (WebGL2) as additive RGB, four-ink CMYK or one-ink dots in circle, square, diamond or line shapes, with merging oversized dots; hue cycling, seamless loops, presets, saved looks, share links and project files; exports PNG and MP4 |
| `apps/pfhor` | PFHOR: a quadtree shape mosaic. An image, video or webcam (or a built-in portrait) splits into cells by tone and edge detail, using summed-area tables, and each cell becomes a circle, square or rounded square in a flat palette (lightness ramp or nearest Oklab color) with thin outlines; splits ease in as the threshold moves, for seamless resolve and scatter loops; presets, saved looks, share links and project files; exports PNG, SVG and MP4 |
| `apps/jjaro` | JJARO: a sheet of holographic foil. Physically based cloth (XPBD in small steps, air drag, friction, folds kept apart; hung by two corners or one edge, draped over a ball, dropped in a heap, or floating) that you can drag with a mouse or touch; the foil is shaded as a diffraction grating (lines, rings, mosaic or swirl grooves) under soft-box lights that sweep on a loop, on the GPU (WebGL2); kinegram, foil-stamp and ink-on-foil printing from a dropped image; water droplets beaded on the foil; glow, depth of field and grain; presets, a seeded randomizer, saved looks, share links and project files; PNG up to 8192 px (optionally transparent) and looping MP4 |
| `apps/spht` | SPHT: a spark grid. Runners (solid blocks of cells) walk a grid in straight runs and right-angle turns, leaving fading trails and colored path lines, and spray sparks up, down and sideways in their own colors (trails can spark too); flickering noise and stars; cells drawn as tiles with grid lines, dots that square off as they grow, round dots or pixels; a datamosh-like melt on the GPU (WebGL2) where blocks of the frame hold the last frame, slide, zoom, swirl, darken or drop to black under fresh marks; glow; a second palette it cuts to every few seconds; deterministic seeded runs at 30 fps; presets, a seeded randomizer, saved looks, share links and project files; exports PNG, SVG (cells and lines) and MP4 of the whole run |
| `apps/traxus` | TRAXUS: Escher-style interlocking tiles and a kaleidoscope. Tiles: pick one of 16 symmetries in seven families (slides, half-turns, flips, three-, four- and six-way turns), then drag the tile's edge points on the stage (its partner edges follow, so it always interlocks), add or remove points, or generate a tile from a seed, points per edge and a bend; undo and redo; a warning when the outline crosses itself; color by facing, with neighbors differing, at random or in one color, up to eight colors with the suite palettes, paper, transparent background and lines; up to six GLYF glyphs inside every tile; Morph, Reveal, Drift and Spin loops that join up seamlessly; eight starters in the brand colors, saved looks, share links, project files and SVGs that reopen when dropped back; exports PNG, SVG, a flat SVG for Figma, the single tile and MP4. Kaleidoscope: a picture, video, webcam, live window, Recent item, built-in sample or the Tiles picture folded through any of the 17 wallpaper groups on the GPU (WebGL2, with a CPU fallback), with the sampled piece dragged on a preview and drift, spin and wander loops; exports PNG and MP4 |
| `apps/mida` | MIDA: layered dot-grid systems. Up to 12 layers, each a grid of marks (dots, triangles, rectangles from slivers to lines wider than the frame, rounded stars, binary digits, characters, Mosaic pieces, or glyphs from GLYF) shown where a noise field (random, smooth, fractal, snakes, blobs, waves, gradient, or a picture's tones) passes a threshold, inside a region (full frame, diagonal, upper or lower island, crosscurrent, or orbit), all from one seed; size, gap, aspect, rounding, outline, merged outlines, and outline only; characters and glyphs picked at random or by the field; a pointer that reveals marks around it; Slide, Swirl, and Evolve motions that loop seamlessly; New system (random layers in a brand color set), random settings per layer, and undo and redo; Mosaic draws teletext and box-drawing characters (blocks, quarters, triangles, heavy and light lines, diagonals, arrows, and marks) as shapes that fill their cells and join across them, the same in every export; 16 starters in the brand colors, saved looks, share links, project files, and SVGs that reopen when dropped back; a picture (opened, dropped, sent, or from Recent) drawn by a Picture layer; exports PNG, SVG, MP4, a standalone HTML page that plays and follows the pointer, and a React component |
| `packages/core` (`@studio/core`) | Image/video/webcam sources, MP4 render with audio, canvas recording, saving and opening files, storage, the dither engine (`@studio/core/dither`, CPU plus a WebGL2 path for pattern styles), the gradient engine (`@studio/core/gradient`), the tiling engine (`@studio/core/tiling`), the wallpaper-group kaleidoscope (`@studio/core/kaleido`) and the shared frame shapes (`@studio/core/frames`, including the 3072 × 1408 LED wall and Custom size); all tested with `npm test` |
| `packages/theme` (`@studio/theme`) | The suite's Astryx theme and self-hosted fonts (Montserrat, JetBrains Mono) |
| `packages/build` (`@studio/build`) | Shared Vite config and the `studio-inline` single-file step |
| `suite.json` | The tool registry: name, folder, URL path, category, description, preview |

## Connected tools

Inside the built suite the tools share the browser's storage (`packages/core/src/suite.js`):

- **Send to:** every tool can send its current picture (LEELA and BLOOM also their animation) to a tool that takes one: DURANDAL, GLYF, THOTH, PFHOR, TRAXUS (images and video; TRAXUS folds them in its Kaleidoscope), JJARO (an image as the foil's artwork), or MIDA (an image, drawn by a Picture layer). The other tool opens in a new tab with it loaded.
- **Recent from the suite:** each of those tools lists the last 12 pictures and videos saved or sent from any tool, under Source.
- **Suite palettes:** Brand plus any palette you save in DURANDAL, GLYF, LEELA (gradient stops), TYCHO, THOTH (backdrop), PFHOR, TRAXUS (tile colors), or MIDA (layer colors), usable in any of them.
- **Live from another window:** every tool streams its stage; DURANDAL, GLYF, THOTH, PFHOR and TRAXUS (Kaleidoscope) can take another window's picture as a live source, like a webcam. Keep both windows open and visible side by side (a hidden tab stops drawing).
- **Recipes:** every picture a tool saves or sends remembers the chain of tools and settings that made it. Save recipe (in each tool's Export section) names it; the home page lists recipes and runs them again: at their own size or another (1080p, 4K, the LED wall), as a picture or a video, and on a new picture when the recipe started from one. Recipes download and import as .recipe.json.
- **GLYF glyphs elsewhere:** GLYF shares the glyphs in its set; DURANDAL and PFHOR can draw cells as glyphs (picked by tone), TYCHO has a Glyphs from GLYF shape and TRAXUS places up to six glyphs inside its tiles, and MIDA has a glyph mark shape (up to six glyphs a layer), in PNG, MP4 and SVG. GLYF's Patterns send their PNG like any other tool and can start a recipe.

## Commands

Needs Node 22 or newer.

```bash
npm install
npm run dev            # GLYF dev server, http://localhost:5180
npm run dev:launcher   # launcher dev server, http://localhost:5170
npm run dev:durandal   # DURANDAL dev server, http://localhost:5181
npm run dev:leela      # LEELA dev server, http://localhost:5182
npm run dev:bloom      # BLOOM dev server, http://localhost:5183
npm run dev:tycho      # TYCHO dev server, http://localhost:5184
npm run dev:thoth      # THOTH dev server, http://localhost:5185
npm run dev:pfhor      # PFHOR dev server, http://localhost:5186
npm run dev:jjaro      # JJARO dev server, http://localhost:5187
npm run dev:spht       # SPHT dev server, http://localhost:5188
npm run dev:traxus     # TRAXUS dev server, http://localhost:5189
npm run dev:mida       # MIDA dev server, http://localhost:5190
npm test               # engine tests (core, TYCHO, THOTH, PFHOR, JJARO, GLYF, SPHT, TRAXUS, MIDA)
npm run build          # builds every app into dist/ (launcher at /, tools at /<path>/)
npm run serve          # serves dist/ at http://localhost:5100
```

Every app builds to a single self-contained `index.html` (JS, CSS and fonts inlined),
so a tool also works opened straight from disk.

Every tool can export for the LED wall at exactly 3072 × 1408: choose **LED wall** in
the Frame menu (LEELA: the export size list). DURANDAL and GLYF cut the middle of the
source to the chosen frame.

**Custom size** in the same menu exports at any width × height you type (16–8192 px,
rounded to even numbers so MP4 can encode it; LEELA has its own Custom export size).

## Adding a tool

1. Create `apps/<tool>` with a `package.json` named `@studio/<tool>` that depends on
   `@studio/core` and `@studio/theme`, devDepends on `@studio/build`, and builds with
   `vite build && studio-inline`.
2. `vite.config.ts`: `export default defineConfig(studioApp({port: 51xx}))`.
3. Wrap the app in `<Theme theme={studioTheme}>` and import Astryx's `reset.css` and `astryx.css`.
4. Add an entry to `suite.json` and a preview SVG in `apps/launcher/src/previews/`.
5. Start UI from an Astryx template (`npx astryx build "<idea>"`); see `.claude/CLAUDE.md`.

Layout (pilot): MIDA lays its page out with `apps/mida/src/ui/shell.tsx`: what you're making in a left
panel, the selection and the scene in tabs on the right, every export behind one Export button,
and a bottom sheet on phones. The other tools are to adopt it by copying the file unchanged.
MIDA also uses the pilot look, `@studio/theme/next` (Inter, filled fields, thin sliders, monochrome
chrome); the other tools still use `@studio/theme`.

Shared data: keys under `studio.shared.*` (`shared` in `@studio/core/storage`) are
visible to every tool, because the whole suite is served from one origin.

## Hosting

`deploy/Caddyfile.example` serves `dist/` as static files. Serve it over HTTPS
(for example `tailscale serve`) so the webcam and clipboard work.
`DEPLOY_TARGET=user@host:/srv/creative-tools ./deploy/deploy.sh` builds and copies it.

## Theme

The theme source is `packages/theme/themes/studio/studio.theme.ts`. The pilot theme, studio-next, extends it from
`themes/studio-next/studio-next.theme.ts`; rebuild it with `npx astryx theme build themes/studio-next/studio-next.theme.ts`. Change it from
`packages/theme` with `npx astryx experimental theme editor set studio <thing> <value>`.
