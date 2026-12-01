# Handoff — creative-tools, Nov. 18–26, 2026

**Current state (Nov. 30):** GLYF Patterns (see below) is committed on `main` but not pushed; `origin/main` and the container are still at the Nov. 29 state. The only other local change is `packages/build/inline.js` (line endings or file mode only; leave it out of commits). The suite runs from `21de07c` (SPHT added) in LXC container 105 on `pve` (see below).

The suite holds ten apps: `launcher`, `glyf`, `durandal`, `leela`, `bloom`, `tycho`, `thoth`, `pfhor`, `jjaro` and `spht` (added Nov. 29, see below). All are registered in `suite.json` and have `dev:` and `build:` scripts in the root `package.json`. Shared code lives in `packages/core` (dither engine, gradient engine, `encodeFramesToMp4`, hand-off store). `npm test` runs the engine checks for core, TYCHO, THOTH, PFHOR, JJARO, GLYF and SPHT; all pass.

```
npm run dev:<app>      # single app (ports 5170–5188; see README)
npm test               # engine checks
npm run build          # whole suite → dist/
```

**History:** Two Claude Code sessions started the work on the evening of Nov. 18. Later sessions (Nov. 19–20) built TYCHO, THOTH, PFHOR and JJARO, polished DURANDAL and deployed the suite.

| Session | Tools | Started from |
|---|---|---|
| A (run in `~/dev/creative-tools`) | DURANDAL, then LEELA | `~/dither-research`, then `~/hazeglow-research/ALGORITHMS.md` |
| B (run in `~`, used a temporary worktree) | BLOOM | `~/creative/specs/1stave-effects/01-procedural-botanical.md` |
| Nov. 19–20 | TYCHO, THOTH, PFHOR, DURANDAL polish, deploy, JJARO | the 1stAve specs, then `holocloth-research` on kaizen |

**Hosted** (last deploy `21de07c`) in LXC container 105 (`creative-tools`) on `pve`, the Proxmox host: **https://creative-tools.tail5e1c3e.ts.net/**, tailnet only. It moved there from the host itself on Nov. 21; the old `pve.tail5e1c3e.ts.net` address no longer serves anything.

- Container: unprivileged Debian 13, 1 core, 256 MB, 2 GB on `local-lvm`, 10.10.5.205 on `vmbr0`, starts at boot, `/dev/net/tun` passed through (same pattern as etch and garage). It runs only Tailscale; nothing else was installed.
- Files live in `/srv/creative-tools` inside the container. `tailscale serve` shares that folder over HTTPS (the webcam and clipboard need HTTPS).
- SSH: `ssh root@creative-tools` (Tailscale SSH is on in the container). Or `ssh pve`, then `pct enter 105`.
- Redeploy from Windows: `deploy/deploy.sh` needs `rsync`, which Git Bash doesn't have. Instead, run `npm run build`, then:
  ```bash
  tar -C dist -cf - . | ssh root@creative-tools 'set -e; mkdir -p /srv/creative-tools.new && tar -C /srv/creative-tools.new -xf - && rm -rf /srv/creative-tools && mv /srv/creative-tools.new /srv/creative-tools && chmod -R a+rX /srv/creative-tools'
  ```
  `tailscale serve` keeps pointing at the folder, so no restart is needed.
- Redeploy from WSL (the desktop, Nov. 29): the same `tar | ssh` works from Linux, with two catches. Tailscale SSH in the container asks for a browser check the first time from a machine (it prints a login.tailscale.com link and waits). And full-size TCP packets from WSL's `tailscale0` to the container are dropped (a path-MTU black hole), so the SSH handshake and the copy stall, and so do HTTPS page loads from WSL; small packets get through. `~/.ssh/config` there sends `creative-tools` through `~/bin/ssh-small-mss.py` (a ProxyCommand that connects with a 1000-byte MSS); with it the 18 MB copy takes about 25 s. To check the live site from WSL, tunnel it: `ssh -N -L 18443:100.64.143.106:443 creative-tools`, then `curl --resolve creative-tools.tail5e1c3e.ts.net:18443:127.0.0.1 https://creative-tools.tail5e1c3e.ts.net:18443/`. Whether a Windows browser on the desktop (its own Tailscale node) has the same problem wasn't checked.
- Moving to the new address left saved looks and recent projects behind (they're kept per address in the browser). Project files on disk still open.
- Undo: on `pve`, `pct stop 105 && pct destroy 105`, and remove the `creative-tools` machine from the Tailscale admin console.

---

## DURANDAL — dithering (session A)

**Status:** Done. Every item from the research notes is built, plus a polish round. Last DURANDAL commit is `38fd79d`.

**What it has:** 17 styles (error diffusion, ordered and pattern), Ostromukhov variable-coefficient diffusion, two-tone, palette and CMYK print modes. It also has GPU pattern styles, cell shapes (dot-matrix, LED, CRT), crosshatch, stipple, diamonds and spiral. Sources are image, video and webcam. Exports are PNG, SVG and MP4. It has keyframed settings over video with a timeline, saved looks and project files.

**Known deviations from the research (on purpose):**
- Sierra uses the published kernel. The research's version sums to 33/32 and brightens images.
- The Cluster (BitTone) matrix is renumbered to 0–15.

**Options the session offered next (none started):**
- Rename keyframes, drag keyframe marks on the timeline, and keep a short list of recent projects.
- ~~Do a review and cleanup pass over the DURANDAL code.~~ **Done Nov. 19.** An independent review found 11 issues (4 medium, 7 low, none severe); all 11 were verified against the code and fixed:
  1. Scrubbing a paused video could show the frame from before the seek. The loop now waits for the seek to land.
  2. Edits during an MP4 render changed the rest of the file. Settings are now locked while rendering (a toast says so; keyframes still apply).
  3. A video whose picture can't be decoded (sound only, ProRes, unsupported HEVC) played blank and could switch the GPU path off. Core's `openVideoFile` now refuses it with a message, for every tool.
  4. The GPU and CPU cut different grids for videos over 1280 px. Both engines now get the same capped frame.
  5. Opening a project with no keyframes over a keyframed video was overwritten by the video's keyframes on the next frame.
  6. Switching sources while recording the webcam discarded the recording. It's now saved.
  7. "Rendering…" could stick, and an MP4 render could stall at "Starting…".
  8. PNG export could save a blank image after a GPU loss. It now says the frame is gone, like SVG.
  9. A slow load (a big video, a webcam prompt) could take over from a newer choice.
  10. Values from project files, keyframes and looks are now clamped to the sliders' ranges.
  11. Shaped-cell SVG export over 1 million cells now explains instead of running out of memory.
  - Checked in headless Edge: same grid on GPU and CPU (320 × 180 for a 1920 px video), paused seeks show the right frame, settings stay locked through an MP4 render, a sound-only file is refused, no console errors. A comparison run against the pre-fix build hung on a seek and was stopped, so the seek check isn't confirmed to catch the old bug.
  - ~~Pattern styles in two-tone mode read Threshold 50% as about twice the brightness.~~ **Fixed Nov. 20** in core (`applyField` and `fieldCutoffs` scale by `threshold / 127.5`): 50% now keeps a flat gray's tone, as CMYK already did, so Bayer, Dots and the rest match the diffusion styles. Saved looks, projects and LEELA's Dither effect that use a pattern style come out darker than before. The Bayer, wave and rings test baselines no longer follow the Python reference.

## LEELA — gradients (session A)

**Status:** Done through step 4, plus hover and a code-review pass. Last commit is `efce17a` ("LEELA: fixes from code review").

**Build steps, all committed:**
1. Gradient engine (`packages/core/src/gradient/`) and a bare live app. Shapes are blob, pill, band, ring and mesh (up to 16 points). Colors blend in Oklab, there are four motion modes, seamless loops up to 30 seconds, and grain.
2. Full inspector: draggable handles and mesh points, saved looks, share links and project files. This step also fixed a narrow-screen settings-button bug in GLYF, DURANDAL and LEELA.
3. Export: PNG (tiled, up to 8192 px), offline MP4 and "Send to DURANDAL" (frame or animation, built suite only).
4. Effects: pixelate, ASCII, ribbed glass, and Dither through DURANDAL's engine.
5. Hover push and pull. It's live only and left out of exports.
6. Review fixes: 10 findings, nine fixed. Fixes cover WebGL context loss, the hand-off hang, tiled MP4, frozen config during renders, Speed 0 and more.

**Tests at handoff:** 44 core tests pass, and the Astryx doctor has 0 failures.

**Left open:**
- During video playback the whole inspector re-renders on every dithered frame, not just four times a second: `paint()` calls `emit()` each frame, and every panel subscribes to the one store. It isn't causing visible slowdowns. A fix means selective subscriptions (a per-frame signal for the readout, position slider and stats line), which risks stale panels; left alone Nov. 23.

## BLOOM — procedural flowers (session B)

**Status:** Built, merged into `main` and pushed. The build commit is `b1a9f52`, and the merge is `d25349b`. The temporary worktree (`~/dev/creative-tools-bloom`) and the local `bloom` branch were removed.

**What it has:** Seeded growing stems, buds and leaves, and six flower kinds: carnation, lily, tulip, daisy, cosmos and dahlia. It has seven gradient palettes, wind, camera drift, depth of field and a regrow loop mode. It also has presets, Randomize, saved looks, share links and project files. Exports are PNG and MP4 (five aspect ratios, 1080, 1440 or 2160 px). It uses core's shared `encodeFramesToMp4`, and its own encoder copy and `mp4-muxer` dependency were removed.

**Where it falls short of the reference:**
- No SVG export, because the scene is 3D.
- ~~Tulips, daisies and dahlias are simpler.~~ Tuned Nov. 19: tulips are closed, rounded cups (petals curve across their width); daisies have strap rays with round tips and a domed yellow centre; dahlias are about 80 rolled petals on a golden-angle spiral. Carnation, lily and cosmos are unchanged.
- ~~Flower heads turn partly toward the camera instead of strictly following the stem.~~ **Changed Nov. 20:** heads follow their stem's direction, as the spec's `HeadSlot` asks, and no longer swivel as the camera drifts. Upright heads now show more of their sides.

**Loose ends:**
- ~~`origin/bloom` still exists on GitHub.~~ Deleted Nov. 20.
- "BLOOM" is a working name. Renaming it means a find-and-replace across `apps/bloom`, `suite.json`, `package.json` and the README.

## JJARO — holographic-foil cloth (Nov. 20)

**Status:** Built from `holocloth-research` on kaizen, as an original take rather than a copy of that app. In the suite at `apps/jjaro` (port 5187), with a `suite.json` entry, a launcher preview, root `dev:jjaro`/`build:jjaro` scripts and its checks in the root `npm test`. Commits: `45f7f9e` (cloth, foil, printing), `d5b0fd3` (presets, looks, links, projects), `a29719a` (effects and export), `a9d1168` (suite wiring). Deployed Nov. 20; now at https://creative-tools.tail5e1c3e.ts.net/jjaro/

**What it has:**
- **Cloth:** Verlet with structural, shear and bend constraints, a fixed 120 Hz step, long-range tethers to the pins (so hung sheets don't sag to twice their length), grip friction and self-repulsion. Five setups: hung by two corners, hung along one edge, draped over a hidden ball, dropped in a heap, floating. Drag with a mouse or touch (a soft patch follows; a pinned corner moves its pin); dragging the backdrop orbits; scroll or pinch zooms; wind with gusts.
- **Foil:** a diffraction grating (Stam 1999) with Wyman's CIE fit, orders 1–3, four groove patterns (lines, rings, mosaic, swirl), metal tints, and 1–3 soft boxes sweeping on a loop. The drawn surface is a Catmull–Rom refinement three times finer than the simulation, which removed the triangle jaggies.
- **Printing:** kinegram (grooves turned a quarter turn inside the artwork), foil stamp on matte paper, and ink on foil, from a dropped or pasted image or a sample star. The image is kept in localStorage (capped at 1024 px).
- **Droplets (Nov. 23):** a Droplets section (count up to 48, size), off by default, so presets, links and saved looks made before it are unchanged. Beads are placed by sheet position from the seed (New fall scatters them again) and drawn in the foil shader (`dropLayout` and `droplet()` in `foil.js`): under each, the foil is magnified and tilted as through a lens; the bead mirrors the studio (Schlick Fresnel) with a darker meniscus. They don't run, so MP4 loops stay seamless. This is an original take: the research's pour-liquid feature couldn't be read (kaizen was offline), so it may differ from what that described.
- **Suite features:** eight presets, Randomize (both keep Detail and Frame), saved looks, `#c=` share links with `hashchange`, `.jjaro.json` project files (these carry the image; links and looks don't).
- **Export:** glow, depth of field (BLOOM's gather) and grain. PNG up to 8192 px in padded tiles, optionally transparent. MP4 at 1080/1440/2160 freezes the folds and loops whole rounds of the lights, with an optional 6° camera sway.

**Left open:**
- Touch dragging hasn't been tried on a real phone or tablet.
- The heap can show small spots where folds pass through each other. **Measured Nov. 23** with `scripts/pierce.mjs` (sheet edges that cross a triangle): after 8 s the heap has about 800, 4,100 and 8,800 crossing edges at low, medium and high; corners, edge, drape and float have none, and `npm test` now fails if they ever do. The heap's start shape is already folded through itself (its angle wobble, `0.35 * sin(3a)`, runs backwards; under 1/3 it wouldn't), but fixing that alone doesn't change the settled count. Stronger particle repulsion (one full spacing, near pairs included, three passes a step) cut the count by 98% but un-crumpled the heap into a flat sheet, because the heap's folds come from the sheet being squeezed in its own plane, and repulsion can't tell that from layers overlapping. Pushing only along the surface normal made it jitter and didn't help. A real fix is edge–triangle collision, a bigger job; all of this was reverted. In the picture the crossings are thin slivers; the red patches are the rainbow, not the back face (both faces are foil).
- ~~The research's pour-liquid feature was left out of v1 on purpose.~~ Droplets added Nov. 23 (see above), without the research to hand. Droplets that run down the sheet would be the next step, but moving beads break the seamless MP4 loop unless they're frozen for export.
- Spectrum order was checked by eye, not numerically.

## LED wall sizing (Nov. 21)

Every tool exports at exactly 3072 × 1408, the LED wall's default size. Shared code: `packages/core/src/frames.js` (`@studio/core/frames`: frame shapes, centered crop, fixed size), tested in core.

- **BLOOM, TYCHO, THOTH, PFHOR, JJARO:** "LED wall" in the Frame menu frames the view at 24:11 and fixes PNG and MP4 at 3072 × 1408 (the size menus give way to "3072 × 1408 px"). BLOOM and JJARO also gained 4:3, so all five offer 16:9, 9:16, 1:1, 4:5, 4:3, 3:4.
- **LEELA:** a "3072 × 1408 (LED wall)" export size.
- **DURANDAL and GLYF:** a new Frame menu in Export (Same as the source, the six shapes, LED wall) that cuts the middle of the source. DURANDAL's LED wall dithers stills at the wall's size (videos at half), so pixel sizes 1, 2, 4, 8, 16 and 32 (up to 16 for video) put every cell on whole wall pixels; other sizes stretch with hard edges. DURANDAL's webcam recordings keep their usual size; GLYF's follow the frame.
- **Checked:** headless Edge saved 3072 × 1408 PNGs in all eight tools and 3072 × 1408 H.264 MP4s in LEELA, TYCHO and JJARO; normal crops and DURANDAL's unchanged default checked too. Real video files in DURANDAL and GLYF were tried Nov. 23 (see Large videos below).

## Custom size (Nov. 22)

"Custom size" joins the Frame menu in BLOOM, TYCHO, THOTH, PFHOR, JJARO, DURANDAL and GLYF. Width and height boxes (`CustomSizeRow` in each tool's `ui/parts.tsx`) set the exact export size; the view takes that shape, and DURANDAL and GLYF crop to it. Sizes are 16–8192 px, rounded to even numbers (`cleanSide` in `frames.js`). The size is stored as `customW`/`customH` beside the frame, so it travels in share links, project files and saved settings; JJARO and PFHOR keep it across presets and Randomize, like the frame. LEELA already had its own Custom export size; it now rounds to even the same way (before, an odd size gave an MP4 1 px smaller than the PNG).

- **Checked:** headless Edge saved PNGs at the typed size in all seven tools (BLOOM's 1001 came out 1002); TYCHO and JJARO saved 2000 × 500 and 1280 × 400 H.264 MP4s; typing in the width box changed the export in PFHOR, DURANDAL, GLYF and JJARO; the LED wall still saves 3072 × 1408.

**Large videos (Nov. 23):** H.264 in the browser stops at about 9.4 million pixels a frame (level 5.1: 4096 × 2304, or 5120 × 1440). Bigger MP4s were already falling back to VP9 without a word; the save message now says so, since much playout and media-server software can't play VP9. 8192 × 8192 has no codec at all and fails at once with "This browser cannot encode 8192 × 8192 video. Try a smaller size." Also fixed: DURANDAL and GLYF video MP4s with the LED wall or Custom size were scaled down to 1920 px on the long side; they now come out at the exact size (checked with a real video file: 3072 × 1408, 1280 × 720, 1000 × 1000; Same as the source is unchanged).

## GLYF ribbons and tiles (Nov. 23)

Added so GLYF can make moving grids of colored tiles (the reference was a caddis.app ad: flat-colored rounded tiles, each with a mark cut out, along thick ribbons that twist and cross).

- **Ribbons source** (`engine/ribbons.js`, framework-free): Source → Ribbons. Thick bands wander, curl and cross, painted in patches of the palette's colors on black. Settings: count, width, wander, patches, loop (4–20 s), seed. Every motion turns a whole number of times per loop (checked: the strokes at t = 0 and t = one loop are identical), so Render video .mp4 renders whole loops (1–4) that repeat with no seam. The canvas takes the frame's shape (16:9 for Same as the source), so the LED wall and Custom size come out exact.
- **Palette color mode:** each mark takes a flat palette color, the one nearest the source under it (weighted RGB) or the one at its tone. Presets: Signal, St. Andrew, Spectrum, Grays; up to eight editable colors. The palette also colors the Ribbons.
- **Mixed glyphs** (Mapping → Glyphs → Mixed): tone only decides whether a cell is marked; the glyph is fixed per cell by a hash (Seed reshuffles).
- **Tile glyphs:** Tile ring, Tile dot, Tile plus, Tile bars (a rounded square with a mark cut out). New libraries get them; existing ones get them added once at the end, out of the set (`lib.tiles` marks it done).
- **Tile look** button (Ribbons section): only the tiles in the set, Mixed, no dither, invert, gamma 3 (so dark colors like navy still mark), palette nearest, near-black paper (#242222), gap 14%, up to 48 columns.
- **Checked** in headless Edge: tile look on Ribbons, PNG 1920 × 1080 and 3072 × 1408 (LED wall), MP4s at both sizes (H.264, 120 frames for a 4 s loop); spheres, a real video file at LED wall and custom sizes, and the LED wall PNG unchanged; doctor 0 failures. The jump from an MP4's last frame back to its first is a little larger than other steps because frame 0 is a fresh keyframe, not because the motion jumps.

## GLYF shapes, matching and webcam (Nov. 26)

- **Webcam** (core `openWebcam`, every tool with a camera): the user's camera failed in Helium (Chromium) with an error other than "blocked". A fake camera works in Edge and Helium, locally and deployed, so the code path is fine; Windows allows desktop apps the camera. Now: each failure has its own message with what to do and the browser's error name in brackets (busy or blocked by Windows, refused, none found, no picture); a camera that refuses 1280 × 720 or reports busy is asked again with no size; no first frame within 8 s is an error instead of a silent hang (`packages/core/test/camera.test.js`). **Open:** the real camera wasn't retested; the bracketed name in the new message will say what happened.
- **Matching** (`engine/match.js`, checks in `scripts/match-check.mjs`): Detail (default 50%) reads each cell as 4 × 4 and compares it with each glyph's 4 × 4 shape, but only in cells with contrast, so flat areas keep plain dithering's texture and edges get shaped glyphs; error diffusion carries the tone left over. Rotation → Fit tries each glyph's four turns, so marks follow forms. Tone → Linear (match ink to light) is an option; Classic stays the default because Linear made coarse grids heavy (tried and compared). Detail 0 with Classic gives exactly the old output (checked pixel for pixel).
- **Catalog** (Shapes → Catalog; `engine/families.js`, `ui/CatalogView.tsx`): 19 shape families of our own (Cut tile, Quarter rings, Truchet arcs, Stripes, Polygon, Star, Dot grid, Rings, Petals, Steps, Chevrons, Wave, Sector, Blocks, Lens, Cross, Spiral, Corner marks, Quarter circle), tag filters, a few settings each, Shuffle and Reset; Add to the set / library / Add and edit make ordinary editable glyphs. Inspired by Book of Shapes' browse-and-tune flow; none of its patterns copied (its license forbids building a generator from them). `scripts/families-check.mjs` builds every family at every setting's ends.
- **Editor:** a Keep paint mode (only what's inside the part stays; an inverted mask), a Line tool (L) with weights, Shift for 45°, turn a part 15° either way and grow or shrink it (any part becomes a polygon when turned off 90°; `toPoly` in `shapes.js`), mirrored copies, repeat a part 2–12 times around the centre, and X / Y / Width / Height fields.
- **Patterns** (Source → Built-in → Pattern; `engine/patterns.js`): Noise, Waves, Rings, Spiral, Cells and Gradient fields with Scale, Detail, Angle and Seed, drawn at the frame's shape; GLYF reads them like a picture, so with Fit, a palette or quarter-circle glyphs they make whole-image patterns, saved as SVG or PNG.
- **Checked:** `npm test` (GLYF now included), doctor 0 failures, headless Edge: before/after comparisons on Spheres and Rings, patterns with Fit and palettes, the catalog (add to set, add and edit), a Keep line in the editor, Ribbons, a real video file, the fake webcam in four tools.

## DURANDAL effect stack (Nov. 27)

- **Why:** DURANDAL is modeled on Dither Boy. Compared against Dither Boy's product page and reviews (not the app itself), the biggest gaps were its glitch and special effects, its stack of effects, and animating a still. This is the first step: the effect stack.
- **Engine** (`packages/core/src/dither/effects.js`, checks in `packages/core/test/effects.test.js`): 10 effects run on the painted RGBA after dithering, top to bottom. Glitch: Block glitch, Slice shift, Pixel sort, Wave warp, Chromatic aberration. Light: Glow, Scan lines, Vignette. Texture: Grain, Tint. Sizes are in cells (`k` = output pixels per cell), so the preview and a full-size export match; the glitches land on whole cells (tested at 1 and 3 pixels per cell). Seeded effects with Moving on change about 12 times a second of video (or webcam time); stills use frame 0.
- **App:** Effects section in the inspector (add from a list, turn on or off, move up or down, remove; at most 12). Stored in `look.effects`, so saved looks, project files (`cleanEffects` checks them on the way in) and the MP4 render lock carry it. With effects on, the preview paints at screen size (capped at 2048 on the long side) instead of one pixel per cell, so soft effects don't look blocky. SVG export has the dither only and says so.
- **Checked:** core tests, doctor 0 failures, headless Edge: three stacks previewed and exported as PNG (1200 × 800 in about 0.6 s, glow included). **Not checked:** an MP4 render or webcam with effects (same `scaledOutput` path as the PNG), speed on long 1080p videos.
- **Animated stills (step 2):** a sample or image gets Animate → "Animate this still": a timeline of 1–30 s (`look.animSeconds`) with play and pause, the same keyframe tools as video, and Render loop .mp4 (`renderAnimation` in `media.js`, frames at i / fps so the last leads into the first). Keyframes now also hold the effect stack (`makeKey(..., effects)`), and effect sliders blend when two keyframes list the same effects in the same order, otherwise they step (`keyframes.js`, tested); this applies to video keyframes too, and keyframes saved before this leave effects alone. `clockTime()` in `render.js` is the one time source (video position or the still's timeline); Moving effects follow it. Project files keep the animation as `anim: {keys, ease}`; opening one while a video shows says to open a still first. Checked headless: two keyframes (pixel size 3 → 32, block glitch 0 → 100%) ease while playing, and 4 s at 30 fps and 2 s at 24 fps loops render to MP4 (ffprobe: 120 and 48 frames).
- **More styles (step 3):** error diffusion Fan, Shiau–Fan, Shiau–Fan 2, False Floyd–Steinberg and Row only (15 kernels now, as Dither Boy lists); Cluster gets an 8 × 8 matrix; new Interleaved gradient, Square dots, Crosses and Hex dots fields (on the GPU like the other patterns). 31 styles in all; LEELA's Dither effect lists them too. The existing per-style tests (tone kept, CPU and GPU agree) cover them.
- **Smaller items (step 4):** Tone gains Sharpen (an unsharp mask about half a cell wide), Noise (the same grain every redraw) and, in Palette and CMYK modes, Saturation: `prepareRGBA` in `pipeline.js` runs them on the source before anything else (the worker and `ditherRGBA` call it; the GPU path hands off to the CPU when any is on). All three keyframe and reset with Reset tone (`packages/core/test/prep.test.js`). Palette → Import palette… reads Lospec .hex, GIMP .gpl or any text with color codes into the custom palette; Export .hex saves the palette on show (`parsePalette`, `paletteHexFile` in `palette.js`, `test/palette-file.test.js`). Save JPG beside PNG and SVG. Export → Batch: many images… dithers each chosen image with the current settings and saves a PNG of each (plain downloads, so the browser may ask once to allow several), then puts the stage's still back; it works from a still, not a video or webcam. Checked headless: three images batched at their own sizes, a .gpl imported and written back as .hex, JPG saved, the stage restored, no console errors.
- **Still open toward Dither Boy:** its 63 count includes glitch and special effects that aren't all named publicly, so exact parity can't be checked from outside the app.

## Connected tools (Nov. 27)

- **Core** (`packages/core/src/suite.js`, tests in `test/suite.test.js`): the shelf (IndexedDB `studio.shelf`, last 12 PNG/JPG/WebP/GIF/MP4/WebM, under 300 MB each; `shelfPut`, `shelfList`, `shelfFile`, `watchShelf` with a BroadcastChannel so other tabs update), `sendTo(tool, make)` (opens a tab on the click, renders, shelves, points the tab at `../<tool>/?shelf=id`), `takeSent()` for the receiving side, and suite palettes (localStorage `studio.shared.palettes.v1`, Brand built in, saved by name, at most 40). `saveFile` puts every picture or video saved inside the suite on the shelf too. `currentTool()` reads the tool from the path, so all of this is off on dev servers and the single-file build.
- **UI:** `ui/suite.tsx` in each app is the same file (RecentFromSuite, SendToRow, SuitePaletteRow); keep the copies in step.
- **Per tool:** receivers DURANDAL, GLYF, THOTH, PFHOR (image and video) and JJARO (image as artwork) take `?shelf=` on load and list Recent under Source. Every tool has Send to for its PNG (same rendering as Save PNG); LEELA and BLOOM also send video. LEELA's old DURANDAL-only send is gone. Suite palettes: DURANDAL (palette), GLYF (palette mode), LEELA (ramp stops, up to 10 picked evenly; not mesh points), TYCHO (colors), THOTH (the three backdrop colors), PFHOR (colors). Skipped: BLOOM (petal ramps don't map onto one list) and JJARO (separate tint, paper and backdrop pickers).
- **Checked** over HTTP (`npm run serve`; `file://` can't open `../tool/` folders): LEELA → DURANDAL → PFHOR with Send to in new tabs (each said "Opened … from …" and cleaned its address), GLYF's Recent loaded a DURANDAL save, a palette saved in TYCHO landed in storage, and Brand applied in PFHOR; no console errors. All builds and doctor pass. **Open:** JJARO's `npm test` fails its physics speed limit (8.2–9.1 ms a frame against 8 ms for heap and drape) with or without these changes; the physics weren't touched.

## Live link and shared glyphs (Nov. 27)

- **Live link** (`packages/core/src/live.js`): `createLiveSender({label, onWatch})` in every tool, `frame(canvas)` right after each stage draw (copied at once as WebP, at most 960 px and 20 a second, only while a window watches; `onWatch` redraws so a still is sent). `openLiveSource(id, name)` returns a playing `<video>` from a canvas stream, shaped like `openWebcam()`, so receivers (DURANDAL, GLYF, THOTH, PFHOR) reuse their webcam path: never mirrored, no camera picker, label "Live: TOOL", Record works. Picker: `LiveFromSuite` in `ui/suite.tsx`. Hidden tabs stop drawing, so the sender must be a visible window.
- **Shared glyphs** (`packages/core/src/glyphs.js`): GLYF publishes the glyphs in its set (`publishSet` in `store.js`, on every library save and on load) to `studio.shared.glyphs.v1` as SVG markup; `rasterGlyphs`, `byInk`, `tintGlyph`, `glyphSymbol` draw them elsewhere. DURANDAL: cell shape Glyphs (CPU drawing, GPU results read back, SVG symbols; choosing it switches Gap color to Lightest so glyphs read as ink on paper). PFHOR: shape Glyphs, picked by each cell's tone against the background (test added to its sanity script). TYCHO: a Glyphs from GLYF shape, one seeded glyph per layer, off by default. With no set published, each falls back to squares and says to open GLYF.
- **Checked** headless over HTTP: LEELA in one window streamed into DURANDAL's Live source ("Live: LEELA", stage changing as LEELA moved); GLYF published its 10 glyphs and DURANDAL, PFHOR and TYCHO drew them; no console errors. All tests (JJARO's speed limit passed this run), builds and doctor pass. Not checked: THOTH, GLYF and PFHOR as live receivers (same core path as DURANDAL), MP4 with glyphs.

## Recipes (Nov. 28)

- **Core** (`packages/core/src/recipes.js`, tests in `test/recipes.test.js`): every shelf item carries `recipe`, the steps that made it (`shelfPut` asks a hook `recipes.js` sets, so `saveFile` and `sendTo` record it with no tool code). A step is `{tool, settings, kind, video}`; a chain that began with a file or camera starts with `{tool: 'input'}`. Saved recipes: localStorage `studio.shared.recipes.v1` (by name, at most 40), `.recipe.json` download and import. Runs: `runRecipe` stores `{steps, step, size, kind, input}` in a second IndexedDB store (`studio.shelf` is now version 2 with `runs`) and opens each tool in turn in the same tab with `?run=id`; `registerRecipeTool` applies settings, size, input, waits for `ready()`, renders, hands over; the last step saves `recipe-<name>.png/.mp4`, whose own recipe is the whole chain.
- **Tools:** all eight register hooks (getSettings = their project or config data, applySettings through their own cleaning, setSize through Custom size, renderVideo where they can make MP4 headless: LEELA, BLOOM, TYCHO, JJARO always; DURANDAL from a video or animated still; GLYF from a video or Ribbons; THOTH and PFHOR from a loaded video or still, not a camera). Each Export section has Save recipe (`SaveRecipeRow` in `ui/suite.tsx`). GLYF applies a recipe's own glyphs for the run only (`S.recipeSet`), leaving the library alone. Running a step leaves that tool with the step's settings (like opening a project) and paused on the saved moment. **Known gap:** DURANDAL's Glyph cells use GLYF's current shared set, not one stored in the recipe.
- **Home page:** a Recipes section (`apps/launcher/src/Recipes.tsx`): size (as saved, 1080p, tall, square, 4K, LED wall), Picture or Video when every step can make video, a picture to start from when needed, Run, Download, Delete, Import.
- **Checked** headless over HTTP: LEELA → DURANDAL recorded by opening LEELA's save from Recent, saved as a recipe, run from the home page at the LED wall (a 3072 × 1408 PNG); a GLYF recipe that began with a photo, run on a new picture at 1080 × 1080 (1080 × 1080 PNG); LEELA alone run as a 1920 × 1080 video (an MP4). No console errors; all tests, builds and doctor pass.

## SPHT — spark grid (Nov. 29)

- **Why:** two reference videos by one artist (9:16, 24 s, `Video-39797.mp4` and `Video-38833.mp4` in Downloads on the Windows side). Both are the same machine: blocky runners on a grid of cells that walk straight and turn at right angles, spraying sparks up (red), down (yellow or blue) and sideways (white). 39797 draws them as blue tiles with grid lines and colored path lines, melts into a datamosh within about 3 s and cuts to a red palette at about 16 s; 38833 draws them as dots on black (circles that square off as they grow) with long fading trails, glow and stars. Read from the frames only, not from any code of the artist's.
- **App:** `apps/spht` (port 5188), a generator. `engine/sim.js` is the run (framework-free, seeded, a fixed 30 steps a second; separate random streams for runners, sparks, noise, stars and grain, so changing the sparks doesn't move the runners). `engine/renderer.js` (WebGL2) draws the cells straight from two cols × rows textures (color and size; path-line sides and strength) as tiles, dots, round dots or pixels, solid runners in tile mode, then the melt: blocks (some big, some split) hold the last frame instead of the new one, sampled nearest so the grid shears into moiré, slid, zoomed (mostly out), swirled, darkened or dropped to black, with fresh marks always on top; then glow at a quarter size. `engine/svg.js` is the SVG export and the launcher card (`npm run preview-card -w @studio/spht`).
- **Presets:** Circuit melt (39797) and Flag dots (38833), plus Ember melt, Phosphor terminal, Paper circuit, Acid melt; seven palettes, each with roles (base, grid lines, noise, runners, up, down, sideways) and 1–6 path-line colors; a second palette the colors cut to every N seconds (Swap the palettes).
- **Time:** a piece is `length` seconds (2–120, default 24); the stage plays it and starts over. Settings that change the grid or the draw (seed, cells, frame) start over; the rest apply live. MP4 renders the whole run from the start. Because the melt reads the frame before, Save PNG with the melt on replays the run to the frame on screen at the export size (with a progress bar); without it, it draws the stage's moment bigger. A replay uses the current settings, so after live edits it can differ from what the stage showed. SVG has the cells and lines, not the melt or glow (it says so).
- **Suite:** in `suite.json`, `TOOL_NAMES`, root `dev:spht`/`build:spht`/`npm test`, Send to (PNG), suite palettes (roles then line colors, in order), live link, recipes (a step keeps the config, the frame and the export size; a video step is the whole run). Not a receiver.
- **Checked:** `npm test` (380 SPHT checks: configs, bounds, determinism, independent streams, live runner changes, palette switch, SVG), suite build, doctor 0 failures (1 warning, the same raw `<svg>`/StyleX/globals.css patterns as the other apps). In headless Chrome on WSL (SwiftShader WebGL2): the stage plays near real time with no console errors, in the built page and the dev server (StrictMode mounts the stage twice; the stage keeps its context for that); PNG with the melt (replay), SVG, and a 4 s MP4 at 608 × 1080 (H.264, 120 frames; the first frame is clean, the melt builds, the palette cuts at 2 s with the old colors lingering in held blocks); the launcher card; Send to DURANDAL from the built suite (DURANDAL opened "spht-circuit-1.png from SPHT"). **Not checked:** a recipe run, a real GPU, a real browser download.
- **Open:** the match is by eye. The reference melt is denser in white and lavender texture than Circuit melt, and its spark masses are bigger; more Amount, Reach, From trails and Stretch get closer. No audio: the references are cut to music, and the palette switch is on a timer, not on the beat.

## GLYF Patterns (Nov. 30)

- **Why:** the user wanted GLYF closer to how Book of Shapes (bookofshapes.com) makes SVG. There, the pattern itself is the SVG: a whole composition, tuned live with sliders, number boxes and a seed, then Download SVG, Copy for Figma, a share link. GLYF's catalog (Nov. 26) only made single glyphs for the image pipeline. Book of Shapes' licence forbids building a generator from its patterns, so none are copied: the layouts are our own generic ones, and the marks are GLYF's glyphs.
- **App:** a third view, **Patterns** (`#patterns`), between Shapes and Generate. Rail: a gallery of live thumbnails with tag filters. Stage: the pattern as SVG (a blob URL in an `<img>`), marks, glyphs and size under it. Toolbar: previous and next (also ← →), new seed, SVG, Copy SVG, PNG. Inspector: the layout's settings (slider plus number box, or a choice), New seed, Shuffle (a variation within about a third of each range around the default), Reset. Glyphs: any of the library's glyphs, ordered by measured ink, picked By field, Random or In turn. Color: one ink or a palette (with its own order and the suite palettes), paper, transparent background. Frame: the usual shapes, the LED wall and Custom size; the long side 1080, 2048 or 4096; a margin. Patterns lay out again for a new shape rather than cropping. Export: Save SVG, Copy SVG, Save PNG, Copy link, Send to, Save recipe.
- **Engine** (`engine/layouts.js`, framework-free; checks in `scripts/layouts-check.mjs`, now part of `npm test`): 15 layouts. Field grid, Turn tiles, Split (quadtree), Wave rows, Lens (each mark gets the warp's local Jacobian, so glyphs stretch with the glass; a wide lens shrinks the grid back into the frame), Magnets, Ripples (square or hex), Rings, Sunflower, Burst (the last three can Fit or Fill a wide frame), Flow field, Streams (evenly spaced streamlines, optional lines), Iso blocks (each cube face is a glyph skewed onto a rhombus, shaded by opacity), Scatter and Packing. A layout returns marks `{x, y, s, r, v, i}` (plus `k`, a local linear map, or `m`, a full matrix) on a canvas 1000 units on the long side; `patternSVG` draws one `<g>` per glyph in `<defs>` and a `<use>` per mark. With `inline` (Copy SVG, for Figma) every mark is a plain group with its color written out, no `<use>` or `currentColor`. Everything is seeded; at most 30,000 marks; the slowest layout at any setting's end is Packing at about 0.2 s in Node.
- **App layer** (`engine/pattern-app.js`): per-layout settings and glyph picks in `S.pat` (`glyf.pat.v1`). A saved SVG carries its settings and glyphs in `<metadata id="glyf-pattern">`, so dropping or pasting it on Patterns reopens it. Links are `#pattern=` + deflate-raw + base64url (about 550 characters with glyphs) and open on load or when pasted into an open tab. Glyphs from a link or SVG that the library lacks are added, out of the set. They're cleaned first (`cleanEls`): known part kinds with numbers only; raw SVG loses scripts, handlers, foreign content and outside references.
- **Suite:** recipes record a Patterns step as `{view: 'patterns', pattern}` and run it with the recipe's own glyphs for that run only (`S.patTemp`); Generate's recipe state comes back when you switch back (`setView` in `media.js`). New optional recipe hook in core, `canVideo`: GLYF says no for Patterns, a still or a camera, so the home page stops offering Video for those steps. Not a live-link sender while on Patterns (the generator's sender only streams Generate).
- **Checked:** `npm test`, suite build. In headless Chrome over CDP against the built suite (25 checks): all 15 layouts render; LED wall 3072 × 1408, Custom 1000 × 500, and 16:9 at 4096 × 2304 sizes; the PNG at 4096 × 2304; the SVG keeps its settings; the flat copy has no `<use>`/`currentColor`; the PNG and the flat copy match by eye. A pasted hostile SVG had its parts cleaned, ran no code and requested nothing. The link reopened the same pattern after a fresh load. Generate still works after switching. Send to DURANDAL showed "Opened glyf-rings-3.png from GLYF". A Patterns recipe run from the home page at 1920 × 1080 saved a 1920 × 1080 PNG. No console errors.
- **Not checked:** pasting the flat SVG into Figma itself (glyphs with Cut or Keep parts use SVG masks, which Figma may flatten differently), a real browser download, a real GPU, phones.
- **Open:** looks were tuned by eye on GLYF's starter glyphs. Book of Shapes has about 70 patterns and a node-graph editor behind them; GLYF has 15 fixed layouts and no editor. There's no poster sheet like Book of Shapes' Make a poster.

## What's next

1. ~~Geomator~~ **Done Nov. 19 as TYCHO** (`apps/tycho`, port 5184). It draws flat Canvas2D, exports PNG, SVG and MP4, and runs its engine checks with `npm test -w @studio/tycho`.
2. ~~Chromaniac~~ **Built Nov. 19 as THOTH** (`apps/thoth`, port 5185; Thoth was another Marathon AI). Canvas2D source layers (backdrop, image/video/webcam, shape, type) go through a WebGL2 halftone pass (RGB, CMYK, Mono). It exports PNG and MP4, and its engine checks run with `npm test -w @studio/thoth`.
3. ~~Robotron~~ **Built Nov. 19 as PFHOR** (`apps/pfhor`, port 5186; named after Marathon's alien race). A quadtree over summed-area tables of an image, video, webcam or built-in sample, drawn as circles or squares in a flat palette. Splits ease in only while Resolve animates the threshold. Exports PNG, SVG and MP4; engine checks run with `npm test -w @studio/pfhor`. All four 1stAve specs are now built.
4. ~~Pasted share links needed a reload~~ **Fixed Nov. 19:** LEELA, BLOOM, TYCHO, THOTH and PFHOR apply a `#c=` link pasted into an open tab (`hashchange`). DURANDAL has no share links; GLYF's Patterns have them (`#pattern=`, Nov. 30), Generate doesn't.
5. ~~Tune BLOOM's weaker flower kinds~~ and ~~review DURANDAL~~ done Nov. 19. ~~DURANDAL polish~~ **Done Nov. 20:** keyframes take an optional name (kept when a keyframe is updated, saved in project files); a strip of diamonds under the Video position slider moves keyframes by drag or arrow keys (Shift: 10 frames) and refuses a drop onto another keyframe; "Recent projects" keeps a copy of the last five projects saved or opened, in this browser. ~~Deleting `origin/bloom`~~ done Nov. 20.
6. ~~Holographic foil (`holocloth-research`)~~ **Built Nov. 20 as JJARO** (see above) and deployed to `pve`.

Nothing from this list is open. Remaining ideas: try JJARO's touch dragging on a real phone or tablet, and the open items under each tool above.

## Gotchas from these sessions

- **Two agents in one repo:** Session B used a separate worktree on a branch and held off merging until session A was idle. Reuse that pattern if you run parallel sessions again.
- **Line endings:** `packages/build/inline.js` sometimes shows as modified with no content change (CRLF). Both sessions left it out of commits on purpose.
- **Shell heredocs and `sed` anchors** broke several edits on Windows (CRLF, quoting). The sessions fell back to the Edit tool.
- **Checking the apps:** Sessions used headless Edge screenshots and scripted clicks. "Send to DURANDAL" works only in the built suite (`npm run build`, served together), not between separate dev servers.
- **Checking exports headlessly:** The JJARO session drove Edge over CDP (port 9335) and caught exports with a stand-in `window.claude.use('downloads')`, then checked MP4 loops with ffmpeg. A real browser download wasn't tested.
