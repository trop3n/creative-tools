// TRAXUS's panels: the stage (Tiles or Kaleidoscope), its tool bar, and the inspector.
import {useEffect, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import * as stylex from '@stylexjs/stylex';
import {Button} from '@astryxdesign/core/Button';
import {Center} from '@astryxdesign/core/Center';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {HStack, StackItem, VStack} from '@astryxdesign/core/Layout';
import {List, ListItem} from '@astryxdesign/core/List';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Selector, type SelectorOptionType} from '@astryxdesign/core/Selector';
import {Switch} from '@astryxdesign/core/Switch';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {ToggleButton} from '@astryxdesign/core/ToggleButton';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {
  Camera, Check, Copy, Dices, Download, FileCode, Film, FolderOpen, Image, ImagePlus, Link, Minus, Pause, Pencil, Play, Plus,
  RotateCcw, Redo2, Save, Shuffle, Sparkles, SquareDashed, Trash2, Undo2, X,
} from 'lucide-react';
import {pickFiles} from '@studio/core';
import {GROUPS, sourcePolygon} from '@studio/core/kaleido';
import {CUSTOM, fixedSize, fixedSizeLabel, frameIds, frameLabel} from '@studio/core/frames';
import {SYMMETRIES, FAMILIES, neighborColorCounts, colorPeriod, effectiveColoring, symmetry} from '@studio/core/tiling';
import {ASPECTS} from '../engine/config.js';
import {
  useStore, attachCanvas, attachKaleidoCanvas, pointerDown, pointerMove, pointerUp, wheel as wheelHandler, keydown as engineKeydown,
  STARTERS, MAX_COLORS, MAX_DETAILS, COLOR_MODES, MOTIONS, ALONG, LONG_SIDES, SAMPLES, setTile, applyStarter, setSymmetry, generate,
  shuffle, makePlain, set, undo, redo, canUndo, canRedo, setEdit, addDetail, setDetail, removeDetail, glyphChoices, usesBuiltinGlyphs,
  setColor, addColor, removeColor, applySuitePalette, togglePlay, restart, setView, exportDims, videoSupported, setVideoLoops, stillBlob,
  exportPNG, exportSVG, exportTileSVG, copySvg, exportMP4, renderMP4, cancelExportRun, foldTiles, copyLink, saveProject, openProjectPicker,
  saveLook, applyLook, deleteLook, toast, captureMorph, newMorphSeed, kalExportDims, kalVideoSeconds, setKalSetting, kalPickSample,
  kalStartWebcam, kalStartLiveLink, kalOpenMedia, kalSetLoops, kalSavePNG, check,
} from '../engine/live.js';
import {takesShape, takesLean} from '../engine/kaleido-motion.js';
import {ICON, InspectorRow, InspectorSection, SliderRow, Swatch, CustomSizeRow} from './parts';
import {SaveRecipeRow, SendToRow, SuitePaletteRow, RecentFromSuite, LiveFromSuite} from './suite';

const styles = stylex.create({
  frame: {position: 'relative', width: '100%', height: '100%'},
  canvas: {display: 'block', borderRadius: 'var(--radius-container)', boxShadow: 'var(--shadow-med)'},
  editCanvas: {cursor: 'crosshair', touchAction: 'none'},
  panCanvas: {cursor: 'grab', touchAction: 'none'},
  preview: {
    position: 'relative',
    height: 150,
    width: '100%',
    borderRadius: 'var(--radius-inner)',
    backgroundColor: 'var(--color-background-muted)',
    cursor: 'crosshair',
    touchAction: 'none',
  },
  notice: {color: '#e5484d'},
});

const pct = (v: number) => `${Math.round(v * 100)}%`;
const secs = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} s`;
const px = (v: number) => `${Math.round(v)} px`;
const deg = (v: number) => `${Math.round(v)}°`;
const entries = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({value, label}));
const frameOptions = () => frameIds(ASPECTS).map(k => ({value: k, label: frameLabel(k)}));
const longSideOptions = () => LONG_SIDES.map(v => ({value: String(v), label: `${v} px long side`}));
const loopsOptions = [1, 2, 3, 4].map(n => ({value: String(n), label: `${n}`}));
const detailColorOptions = (n: number) => [{value: 'lines', label: 'Lines'}, {value: 'paper', label: 'Paper'}, ...Array.from({length: n}, (_, i) => ({value: String(i), label: `Color ${i + 1}`}))];

/* ================= stage ================= */
export function Stage() {
  const ref = useRef<HTMLCanvasElement>(null);
  const kalRef = useRef<HTMLCanvasElement>(null);
  const s = useStore();
  const tiles = s.view === 'tiles';
  // The Tiles canvas goes to the engine (which draws it); wheel stays non-passive so it can zoom.
  useEffect(() => {
    if (!tiles) return;
    const c = ref.current;
    attachCanvas(c);
    const onWheel = (ev: WheelEvent) => wheelHandler(ev);
    c?.addEventListener('wheel', onWheel, {passive: false});
    return () => { c?.removeEventListener('wheel', onWheel); attachCanvas(null); };
  }, [tiles]);
  useEffect(() => {
    if (tiles) return;
    attachKaleidoCanvas(kalRef.current);
    return () => attachKaleidoCanvas(null);
  }, [tiles]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => engineKeydown(ev);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Center xstyle={styles.frame}>
      {tiles ? (
        // Each view gets its own canvas (keyed): a canvas keeps the first kind of context it gets, 2D or WebGL2.
        <canvas
          key="tiles"
          ref={ref}
          role="img"
          aria-label="Interlocking tiles filling the frame"
          {...stylex.props(styles.canvas, s.edit ? styles.editCanvas : styles.panCanvas)}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
        />
      ) : (
        <canvas key="kaleido" ref={kalRef} role="img" aria-label="The picture folded through the wallpaper group" {...stylex.props(styles.canvas)} />
      )}
    </Center>
  );
}

export function StageToolbar() {
  const s = useStore();
  const tiles = s.view === 'tiles';
  const length = tiles ? s.config.loop : s.kaleido.loop;
  const t = s.time % length;
  return (
    <Toolbar
      label="Views and playback"
      size="sm"
      startContent={
        <>
          <SegmentedControl label="View" size="sm" value={s.view} onChange={v => setView(v as 'tiles' | 'kaleido')}>
            <SegmentedControlItem value="tiles" label="Tiles" />
            <SegmentedControlItem value="kaleido" label="Kaleidoscope" />
          </SegmentedControl>
          {tiles ? (
            <>
              <ToggleButton label="Edit" tooltip="Edit the tile: drag its points" size="sm" icon={<Icon icon={Pencil} size={ICON} />} isPressed={s.edit} onPressedChange={setEdit} />
              <IconButton label="Undo" tooltip="Undo (Ctrl+Z)" size="sm" variant="ghost" icon={<Icon icon={Undo2} size={ICON} />} isDisabled={!canUndo()} onClick={undo} />
              <IconButton label="Redo" tooltip="Redo (Shift+Ctrl+Z)" size="sm" variant="ghost" icon={<Icon icon={Redo2} size={ICON} />} isDisabled={!canRedo()} onClick={redo} />
              <IconButton label="New tile" tooltip="New tile (new seed)" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={() => generate()} />
              <IconButton label="Shuffle" tooltip="Shuffle this tile" size="sm" variant="ghost" icon={<Icon icon={Shuffle} size={ICON} />} onClick={shuffle} />
            </>
          ) : null}
          <Text type="supporting" hasTabularNumbers maxLines={1}>
            {`${t.toFixed(1)} / ${secs(length)}`}
          </Text>
          <IconButton label={s.playing ? 'Pause' : 'Play'} tooltip={s.playing ? 'Pause' : 'Play'} size="sm" variant="ghost" icon={<Icon icon={s.playing ? Pause : Play} size={ICON} />} onClick={togglePlay} />
          <IconButton label="Back to the start" tooltip="Back to the start" size="sm" variant="ghost" icon={<Icon icon={RotateCcw} size={ICON} />} onClick={restart} />
        </>
      }
    />
  );
}

/* ================= inspector ================= */
export function Inspector() {
  const s = useStore();
  return s.view === 'tiles' ? <TilesInspector /> : <KaleidoInspector />;
}

/* ---------- Tiles ---------- */
/** The 16 symmetries as selector options, grouped by family (the name is the label, the Heesch type the hint). */
function symmetryOptions(): SelectorOptionType[] {
  return FAMILIES.map(([id, label]) => ({
    type: 'section' as const,
    title: label,
    options: SYMMETRIES.filter(sy => sy.family === id).map(sy => ({value: sy.id, label: sy.name, description: sy.heesch})),
  }));
}

function TilesInspector() {
  const s = useStore();
  const c = s.config;
  const sym = symmetry(c.tile.sym);
  const bad = !check(c.tile).ok;
  return (
    <>
      <InspectorSection title="Start from">
        <Selector
          label="Starter"
          isLabelHidden
          size="sm"
          width="100%"
          placeholder="Your tile"
          value={s.starter}
          options={STARTERS.map(p => ({value: p.id, label: p.name}))}
          onChange={v => applyStarter(v)}
        />
        <Text type="supporting">Eight starters, one for every family of symmetry, in the brand colors. Pick one, then bend its tile or roll a new one.</Text>
      </InspectorSection>

      <InspectorSection title="Symmetry">
        <Selector label="Symmetry" isLabelHidden size="sm" width="100%" value={c.tile.sym} options={symmetryOptions()} onChange={v => setSymmetry(v)} />
        <Text type="supporting">
          {sym.name} ({sym.heesch}). The partner edges of the tile follow the ones you draw, so it always interlocks.
        </Text>
        {bad ? <Text type="supporting" xstyle={styles.notice}>The tile crosses itself — pull it apart to tile cleanly</Text> : null}
      </InspectorSection>

      <InspectorSection title="Shape">
        <HStack gap={1} wrap="wrap">
          <Button label="New seed" size="sm" variant="primary" icon={<Icon icon={Dices} size={ICON} />} onClick={() => generate()} />
          <Button label="Shuffle" size="sm" variant="ghost" icon={<Icon icon={Shuffle} size={ICON} />} onClick={shuffle} />
          <Button label="Plain" size="sm" variant="ghost" icon={<Icon icon={SquareDashed} size={ICON} />} onClick={makePlain} />
        </HStack>
        <InspectorRow label="Points">
          <SegmentedControl label="Points per edge" size="sm" value={String(c.points)} onChange={v => set('points', Number(v))}>
            {[1, 2, 3, 4].map(n => (
              <SegmentedControlItem key={n} value={String(n)} label={`${n}`} />
            ))}
          </SegmentedControl>
        </InspectorRow>
        <SliderRow label="Bend" value={c.bend} min={0} max={1} step={0.01} format={pct} onChange={v => set('bend', v)} />
        <InspectorRow label="Lines">
          <SegmentedControl
            label="Edge lines"
            size="sm"
            value={c.tile.smooth ? 'smooth' : 'straight'}
            onChange={v => setTile({...c.tile, smooth: v === 'smooth'})}
          >
            <SegmentedControlItem value="smooth" label="Smooth" />
            <SegmentedControlItem value="straight" label="Straight" />
          </SegmentedControl>
        </InspectorRow>
        <Text type="supporting">
          New seed makes a tile from these settings; Shuffle bends the tile on show a little. Drag the points on the stage to draw your own (Alt-click or Delete removes one; Ctrl+Z undoes).
        </Text>
      </InspectorSection>

      <FillSection />

      <DetailSection />

      <InspectorSection title="Layout">
        <SliderRow label="Across" value={c.across} min={2} max={40} step={0.5} format={v => `${v} tiles`} onChange={v => set('across', v)} />
        <SliderRow label="Angle" value={c.angle} min={-180} max={180} step={1} format={deg} onChange={v => set('angle', v)} />
        <InspectorRow label="Frame">
          <Selector label="Frame shape" isLabelHidden size="sm" width="100%" value={c.aspect} options={frameOptions()} onChange={v => set('aspect', v)} />
        </InspectorRow>
        {c.aspect === CUSTOM.id ? <CustomSizeRow w={c.customW} h={c.customH} onChange={set} /> : null}
        {fixedSize(c.aspect, [c.customW, c.customH]) ? (
          <InspectorRow label="Size">
            <Text type="body">{fixedSizeLabel(c.aspect, [c.customW, c.customH])}</Text>
          </InspectorRow>
        ) : (
          <InspectorRow label="Long side">
            <Selector label="Export size" isLabelHidden size="sm" width="100%" value={String(c.long)} options={longSideOptions()} onChange={v => set('long', Number(v))} />
          </InspectorRow>
        )}
        <Text type="supporting">Drag the empty stage to slide the pattern; the wheel (or a pinch) changes how many tiles run across.</Text>
      </InspectorSection>

      <MotionSection />
      <TilesExportSection />
      <LooksSection />
    </>
  );
}

function FillSection() {
  const {config: c} = useStore();
  const counts = c.color === 'neighbors' ? neighborColorCounts(c.tile.sym) : [];
  return (
    <InspectorSection title="Fill">
      <InspectorRow label="Color by">
        <Selector label="Color by" isLabelHidden size="sm" width="100%" value={c.color} options={entries(COLOR_MODES)} onChange={v => set('color', v)} />
      </InspectorRow>
      {counts.length ? (
        <InspectorRow label="Colors">
          <SegmentedControl label="Colors" size="sm" value={String(c.colors)} onChange={v => set('colors', Number(v))}>
            {counts.map(n => (
              <SegmentedControlItem key={n} value={String(n)} label={`${n}`} />
            ))}
          </SegmentedControl>
        </InspectorRow>
      ) : null}
      {c.color === 'random' ? (
        <HStack gap={1} wrap="wrap">
          <Button label="New mix" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={() => set('colorSeed', 1 + Math.floor(Math.random() * 999999))} />
        </HStack>
      ) : null}
      <InspectorRow label="Colors">
        {c.palette.map((col, i) => (
          <Swatch key={i} label={`Color ${i + 1}`} value={col} onChange={v => setColor(i, v)} />
        ))}
        {c.palette.length < MAX_COLORS ? <IconButton label="Add a color" tooltip="Add a color" size="sm" variant="ghost" icon={<Icon icon={Plus} size={ICON} />} onClick={addColor} /> : null}
        {c.palette.length > 2 ? <IconButton label="Remove the last color" tooltip="Remove the last color" size="sm" variant="ghost" icon={<Icon icon={Minus} size={ICON} />} onClick={removeColor} /> : null}
      </InspectorRow>
      <SuitePaletteRow colors={c.palette} onUse={applySuitePalette} onSaved={n => toast(`Saved "${n}" to the suite palettes`)} />
      <InspectorRow label="Paper">
        <Swatch label="Paper color" value={c.paper} onChange={v => set('paper', v)} />
      </InspectorRow>
      <Switch label="Transparent background" size="sm" value={c.transparent} onChange={v => set('transparent', v)} />
      <SliderRow label="Lines" value={c.lineWidth} min={0} max={24} step={0.5} format={v => (v <= 0 ? 'Off' : px(v))} onChange={v => set('lineWidth', v)} />
      {c.lineWidth > 0 ? (
        <InspectorRow label="Line color">
          <Swatch label="Line color" value={c.lineColor} onChange={v => set('lineColor', v)} />
        </InspectorRow>
      ) : null}
      <Text type="supporting">
        {c.color === 'neighbors'
          ? 'Neighbors differ gives touching tiles different colors, with as many colors as the symmetry allows. '
          : c.color === 'orient'
            ? 'By facing colors tiles by how they are turned and flipped, so the pattern shows the symmetry. '
            : c.color === 'random'
              ? 'Random scatters the colors from a seed; New mix rolls it. '
              : 'One color fills every tile the same. '}
        Lines are measured at a 1080 px long side and scale with the picture.
      </Text>
    </InspectorSection>
  );
}

function DetailSection() {
  const {config: c} = useStore();
  const glyphs = glyphChoices();
  return (
    <InspectorSection title="Detail">
      {c.details.map((d, i) => (
        <VStack key={i} gap={2}>
          <InspectorRow label={`Glyph ${i + 1}`}>
            <StackItem size="fill">
              <Selector label={`Glyph ${i + 1}`} isLabelHidden size="sm" width="100%" value={d.gid} options={glyphs} onChange={v => setDetail(i, {gid: v})} />
            </StackItem>
            <IconButton label={`Remove glyph ${i + 1}`} tooltip="Remove" size="sm" variant="ghost" icon={<Icon icon={Trash2} size={ICON} />} onClick={() => removeDetail(i)} />
          </InspectorRow>
          <SliderRow label="Across" value={d.x} min={-1} max={1} step={0.01} format={v => v.toFixed(2)} onChange={v => setDetail(i, {x: v})} />
          <SliderRow label="Down" value={d.y} min={-1} max={1} step={0.01} format={v => v.toFixed(2)} onChange={v => setDetail(i, {y: v})} />
          <SliderRow label="Size" value={d.s} min={0.05} max={1.5} step={0.01} format={v => v.toFixed(2)} onChange={v => setDetail(i, {s: v})} />
          <SliderRow label="Turn" value={d.r} min={-180} max={180} step={1} format={deg} onChange={v => setDetail(i, {r: v})} />
          <InspectorRow label="Color">
            <Selector
              label={`Glyph ${i + 1} color`}
              isLabelHidden
              size="sm"
              width="100%"
              value={String(d.color)}
              options={detailColorOptions(c.palette.length)}
              onChange={v => setDetail(i, {color: v === 'lines' || v === 'paper' ? v : Number(v)})}
            />
          </InspectorRow>
        </VStack>
      ))}
      {c.details.length < MAX_DETAILS ? (
        <HStack gap={1} wrap="wrap">
          <Button label="Add a glyph" size="sm" variant="secondary" icon={<Icon icon={Sparkles} size={ICON} />} onClick={addDetail} />
        </HStack>
      ) : null}
      <Text type="supporting">
        {usesBuiltinGlyphs() ? 'Open GLYF once to share its glyphs. ' : 'Glyphs come from GLYF, one per tile, turned with it; drag one on the stage in Edit mode to place it. '}
        {`Up to ${MAX_DETAILS} glyphs.`}
      </Text>
    </InspectorSection>
  );
}

function MotionSection() {
  const {config: c} = useStore();
  const period = colorPeriod(c.tile.sym, effectiveColoring(c.tile.sym, {mode: c.color, count: c.colors}), c.palette.length);
  return (
    <InspectorSection title="Motion">
      <InspectorRow label="Motion">
        <SegmentedControl label="Motion" size="sm" layout="fill" value={c.motion} onChange={v => set('motion', v)}>
          {entries(MOTIONS).map(o => (
            <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
          ))}
        </SegmentedControl>
      </InspectorRow>
      {c.motion === 'morph' ? (
        <>
          <HStack gap={1} wrap="wrap">
            <Button label="New seed" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={newMorphSeed} />
            <Button label="Morph to current tile" size="sm" variant="ghost" icon={<Icon icon={Sparkles} size={ICON} />} onClick={captureMorph} />
          </HStack>
          <Text type="supporting">The morph goes from the tile on show to a second one and back, eased both ways. New seed rolls the second tile; Morph to current tile keeps the tile on show as the target.</Text>
        </>
      ) : null}
      {c.motion === 'reveal' ? <Text type="supporting">The reveal goes from the plain skeleton to the tile, holds, and goes back.</Text> : null}
      <SliderRow label="Drift" value={c.drift} min={0} max={4} step={1} format={v => (v <= 0 ? 'Off' : `${v} × ${period} repeats`)} onChange={v => set('drift', v)} />
      {c.drift > 0 ? (
        <InspectorRow label="Along">
          <SegmentedControl label="Drift along" size="sm" value={c.along} onChange={v => set('along', v)}>
            {entries(ALONG).map(o => (
              <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
            ))}
          </SegmentedControl>
        </InspectorRow>
      ) : null}
      <Switch label="Spin: one full turn per loop" size="sm" value={c.spin} onChange={v => set('spin', v)} />
      <SliderRow label="Loop" value={c.loop} min={2} max={30} step={0.5} format={secs} onChange={v => set('loop', v)} />
    </InspectorSection>
  );
}

function TilesExportSection() {
  const s = useStore();
  const [w, h] = exportDims();
  const canVideo = videoSupported();
  const moving = s.config.motion !== 'none' || s.config.drift > 0 || s.config.spin;
  const sendStill = async () => {
    const out = await stillBlob();
    if (!out) throw new Error('the render was canceled');
    return out;
  };
  const sendVideo = async () => {
    const out = await renderMP4();
    if (!out) throw new Error('the render was canceled');
    return out;
  };
  return (
    <InspectorSection title="Export">
      <InspectorRow label="Size">
        <Text type="body">{`${w} × ${h} px`}</Text>
      </InspectorRow>
      {s.exporting ? (
        <ExportProgress />
      ) : (
        <>
          <HStack gap={1} wrap="wrap">
            <Button label="Save PNG" size="sm" variant="secondary" icon={<Icon icon={Image} size={ICON} />} onClick={exportPNG} />
            <Button label="Save SVG" size="sm" variant="secondary" icon={<Icon icon={FileCode} size={ICON} />} onClick={() => exportSVG()} />
            <Button label="Copy SVG" size="sm" variant="ghost" icon={<Icon icon={Copy} size={ICON} />} onClick={copySvg} />
            <Button label="Save tile" size="sm" variant="ghost" icon={<Icon icon={SquareDashed} size={ICON} />} onClick={exportTileSVG} />
          </HStack>
          <InspectorRow label="Loops">
            <SegmentedControl label="Loops in the video" size="sm" value={String(s.videoLoops)} onChange={v => setVideoLoops(Number(v))}>
              {loopsOptions.map(o => (
                <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
              ))}
            </SegmentedControl>
          </InspectorRow>
          <HStack gap={1} wrap="wrap">
            <Button label="Render MP4" size="sm" variant="secondary" icon={<Icon icon={Film} size={ICON} />} isDisabled={!canVideo || !moving} onClick={exportMP4} />
            <Button label="Fold in Kaleidoscope" size="sm" variant="ghost" icon={<Icon icon={Sparkles} size={ICON} />} onClick={foldTiles} />
          </HStack>
        </>
      )}
      <SendToRow make={sendStill} isDisabled={!!s.exporting} onError={msg => toast(msg, 'error')} />
      {moving ? <SendToRow kind="video" make={sendVideo} isDisabled={!!s.exporting} onError={msg => toast(msg, 'error')} /> : null}
      <SaveRecipeRow kind="image" onSaved={name => toast(`Saved the recipe "${name}"`)} />
      {moving ? <SaveRecipeRow kind="video" onSaved={name => toast(`Saved the recipe "${name}"`)} /> : null}
      <Text type="supporting">
        {`PNG and SVG save the frame on show at ${w} × ${h}${s.edit ? ', with the tile at rest' : ''}; Copy SVG is flat, for Figma; Save tile is the one tile alone. `}
        {canVideo ? 'The MP4 is whole loops from the start, at 30 fps, and needs a motion.' : 'Video export needs Chrome or Edge.'}
      </Text>
    </InspectorSection>
  );
}

function ExportProgress() {
  const s = useStore();
  return (
    <HStack gap={2} vAlign="center">
      <StackItem size="fill">
        <ProgressBar label={s.exporting.label} value={s.exporting.done} max={s.exporting.total} hasValueLabel formatValueLabel={(v, m) => `${v} / ${m} frames`} />
      </StackItem>
      <IconButton label="Cancel" tooltip="Cancel" size="sm" variant="ghost" icon={<Icon icon={X} size={ICON} />} onClick={cancelExportRun} />
    </HStack>
  );
}

/* ---------- Kaleidoscope ---------- */
function KaleidoInspector() {
  const s = useStore();
  const k = s.kaleido, m = s.media;
  const setK = setKalSetting;
  const [w, h] = kalExportDims();
  const canVideo = videoSupported();
  const isVideo = m?.kind === 'video';
  const seconds = kalVideoSeconds();
  const g = GROUPS.find(x => x.id === k.group) || GROUPS[0];
  const sendStill = async () => {
    const out = await stillBlob();
    if (!out) throw new Error('the render was canceled');
    return out;
  };
  const sendVideo = async () => {
    const out = await renderMP4();
    if (!out) throw new Error('the render was canceled');
    return out;
  };
  const openPicker = async () => {
    const [f] = await pickFiles('image/*,video/*');
    kalOpenMedia(f);
  };
  return (
    <>
      <InspectorSection title="Picture">
        <InspectorRow label="Sample">
          <Selector
            label="Sample picture"
            isLabelHidden
            size="sm"
            width="100%"
            placeholder="Your picture"
            value={!m || m.kind === 'sample' ? k.sample : ''}
            options={entries(SAMPLES)}
            onChange={v => kalPickSample(v)}
          />
        </InspectorRow>
        <HStack gap={1} wrap="wrap">
          <Button label={m && m.kind !== 'sample' ? 'Replace' : 'Open image or video'} size="sm" variant="secondary" icon={<Icon icon={ImagePlus} size={ICON} />} isDisabled={s.busy} onClick={openPicker} />
          <Button label="Webcam" size="sm" variant="ghost" icon={<Icon icon={Camera} size={ICON} />} isDisabled={s.busy} onClick={kalStartWebcam} />
          <Button label="Tiles view" size="sm" variant="ghost" icon={<Icon icon={SquareDashed} size={ICON} />} isDisabled={s.busy} onClick={foldTiles} tooltip="Fold the Tiles view's picture" />
        </HStack>
        <LiveFromSuite onPick={kalStartLiveLink} isDisabled={!!s.exporting || s.busy} />
        <RecentFromSuite onOpen={kalOpenMedia} />
        {m && m.kind !== 'sample' ? <Text type="supporting" maxLines={1}>{m.label}</Text> : null}
        <Text type="supporting">Faces, close-ups and anything with strong shapes work best. You can also drop an image or video on the page.</Text>
      </InspectorSection>

      <InspectorSection title="Group">
        <Selector
          label="Wallpaper group"
          isLabelHidden
          size="sm"
          width="100%"
          value={k.group}
          options={GROUPS.map(x => ({value: x.id, label: x.name, description: x.iuc}))}
          onChange={v => setK('group', v)}
        />
        <Text type="supporting">
          {g.iuc} — {g.hint}
        </Text>
      </InspectorSection>

      <InspectorSection title="Repeat">
        <SliderRow label="Size" value={k.cell} min={0.04} max={1} step={0.005} format={pct} onChange={v => setK('cell', v)} />
        <SliderRow label="Angle" value={k.angle} min={-180} max={180} step={1} format={deg} onChange={v => setK('angle', v)} />
        {takesShape(k.group) ? <SliderRow label="Aspect" value={k.aspect} min={0.4} max={2.5} step={0.01} format={v => `${v.toFixed(2)} : 1`} onChange={v => setK('aspect', v)} /> : null}
        {takesLean(k.group) ? <SliderRow label="Lean" value={k.skew} min={-0.5} max={0.5} step={0.01} format={v => v.toFixed(2)} onChange={v => setK('skew', v)} /> : null}
        <Text type="supporting">Size is the repeat's width as a share of the long side. Aspect and Lean apply to the groups whose cells are not square or hexagonal.</Text>
      </InspectorSection>

      <InspectorSection title="Sampled piece">
        <SourcePreview />
        <SliderRow label="Across" value={k.sx} min={0} max={1} step={0.005} format={pct} onChange={v => setK('sx', v)} />
        <SliderRow label="Down" value={k.sy} min={0} max={1} step={0.005} format={pct} onChange={v => setK('sy', v)} />
        <SliderRow label="Size" value={k.size} min={0.05} max={1.5} step={0.01} format={v => `${Math.round(v * 100)}%`} onChange={v => setK('size', v)} />
        <SliderRow label="Turn" value={k.sangle} min={-180} max={180} step={1} format={deg} onChange={v => setK('sangle', v)} />
        <Text type="supporting">The piece of the picture each repeat is made from: drag it in the preview, drag its white point to size it, or its blue point to turn it.</Text>
      </InspectorSection>

      <InspectorSection title="Motion">
        <SliderRow label="Drift" value={k.drift} min={0} max={4} step={1} format={v => (v <= 0 ? 'Off' : `${v} repeats`)} onChange={v => setK('drift', v)} />
        {k.drift > 0 ? (
          <InspectorRow label="Along">
            <SegmentedControl label="Drift along" size="sm" value={k.along} onChange={v => setK('along', v)}>
              {entries(ALONG).map(o => (
                <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
              ))}
            </SegmentedControl>
          </InspectorRow>
        ) : null}
        <Switch label="Spin: one full turn per loop" size="sm" value={k.spin} onChange={v => setK('spin', v)} />
        <SliderRow label="Wander" value={k.wander} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => setK('wander', v)} />
        <SliderRow label="Loop" value={k.loop} min={2} max={30} step={0.5} format={secs} onChange={v => setK('loop', v)} />
        {isVideo ? <Text type="supporting">A video just plays; the loop settings only matter for its export.</Text> : <Text type="supporting">Every motion comes back to where it started after one loop, so the MP4 loops seamlessly. Wander walks the sampled piece round a small circle.</Text>}
      </InspectorSection>

      <InspectorSection title="Export">
        <InspectorRow label="Frame">
          <Selector label="Frame shape" isLabelHidden size="sm" width="100%" value={k.frame} options={frameOptions()} onChange={v => setK('frame', v)} />
        </InspectorRow>
        {k.frame === CUSTOM.id ? <CustomSizeRow w={k.customW} h={k.customH} onChange={(key, value) => setK(key, value)} /> : null}
        {fixedSize(k.frame, [k.customW, k.customH]) ? (
          <InspectorRow label="Size">
            <Text type="body">{fixedSizeLabel(k.frame, [k.customW, k.customH])}</Text>
          </InspectorRow>
        ) : (
          <InspectorRow label="Long side">
            <Selector label="Export size" isLabelHidden size="sm" width="100%" value={String(k.long)} options={longSideOptions()} onChange={v => setK('long', Number(v))} />
          </InspectorRow>
        )}
        {s.exporting ? (
          <ExportProgress />
        ) : (
          <>
            <InspectorRow label="Loops">
              <SegmentedControl label="Loops in the video" size="sm" value={String(k.loops)} onChange={v => kalSetLoops(Number(v))}>
                {loopsOptions.map(o => (
                  <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
                ))}
              </SegmentedControl>
            </InspectorRow>
            {isVideo ? <Switch label="Match the video's length" size="sm" value={k.matchVideo} onChange={v => setK('matchVideo', v)} /> : null}
            <HStack gap={1} wrap="wrap">
              <Button label="Save PNG" size="sm" variant="secondary" icon={<Icon icon={Image} size={ICON} />} onClick={kalSavePNG} />
              <Button label={`Render MP4 (${secs(seconds)})`} size="sm" variant="secondary" icon={<Icon icon={Film} size={ICON} />} isDisabled={!canVideo} onClick={exportMP4} />
            </HStack>
          </>
        )}
        <SendToRow make={sendStill} isDisabled={!!s.exporting} onError={msg => toast(msg, 'error')} />
        <SendToRow kind="video" make={sendVideo} isDisabled={!!s.exporting} onError={msg => toast(msg, 'error')} />
        <SaveRecipeRow kind="image" onSaved={name => toast(`Saved the recipe "${name}"`)} />
        <SaveRecipeRow kind="video" onSaved={name => toast(`Saved the recipe "${name}"`)} />
        <Text type="supporting">
          {`PNG saves the frame on show at ${w} × ${h}. `}
          {canVideo
            ? isVideo
              ? 'The MP4 follows the whole video, or whole loops as long as it.'
              : 'The MP4 is whole loops from the start, at 30 fps; a webcam or live window records the stage as it plays.'
            : 'Video export needs Chrome or Edge.'}
        </Text>
      </InspectorSection>
      <LooksSection />
    </>
  );
}

/** The parameters the guide polygon is drawn from (the settings at rest, without the motion). */
const guideParams = (k: Record<string, unknown>) => ({
  group: k.group, cell: k.cell, angle: k.angle, ox: 0, oy: 0,
  aspect: takesShape(k.group as string) ? k.aspect : 1, skew: takesLean(k.group as string) ? k.skew : 0,
  sx: k.sx, sy: k.sy, size: k.size, sangle: k.sangle,
});

type Drag = {kind: 'move' | 'size' | 'turn'; x: number; y: number; sx: number; sy: number; size: number; sangle: number};

/** The source picture with the sampled piece drawn over it; drag it to move, a point to size or turn it. */
function SourcePreview() {
  const s = useStore();
  const k = s.kaleido, m = s.media;
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const poly = () => (m ? sourcePolygon(k.group, guideParams(k as unknown as Record<string, unknown>), m.w, m.h) : []);
  useEffect(() => {
    const c = ref.current;
    if (!c || !m) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth || 240, H = c.clientHeight || 150;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.drawImage(m.el, 0, 0, W, H);
    const pts = poly().map(([a, b]) => [(a / m.w) * W, (b / m.h) * H]);
    x.beginPath();
    pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
    x.fillStyle = 'rgba(255,255,255,0.14)';
    x.fill();
    x.strokeStyle = '#ffffff';
    x.lineWidth = 2;
    x.stroke();
    // The first point (blue: turn) and the farthest one (white: size).
    const far = pts.indexOf(pts.reduce((a, p) => (Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(a[0] - pts[0][0], a[1] - pts[0][1]) ? p : a), pts[0]));
    for (const [i, fill] of [[0, '#1f6feb'], [far, '#ffffff']]) {
      x.beginPath();
      x.arc(pts[i][0], pts[i][1], 5, 0, Math.PI * 2);
      x.fillStyle = fill;
      x.fill();
      x.strokeStyle = '#242222';
      x.lineWidth = 1.5;
      x.stroke();
    }
  });
  const toSource = (ev: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = ev.currentTarget.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * (m?.w || 1), ((ev.clientY - r.top) / r.height) * (m?.h || 1)];
  };
  const toPreview = (ev: ReactPointerEvent<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top] as [number, number];
  };
  const onDown = (ev: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!m) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const [sx, sy] = toSource(ev), [px, py] = toPreview(ev), W = ev.currentTarget.clientWidth, H = ev.currentTarget.clientHeight;
    const pts = poly().map(([a, b]) => [(a / m.w) * W, (b / m.h) * H]);
    const far = pts.indexOf(pts.reduce((a, p) => (Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(a[0] - pts[0][0], a[1] - pts[0][1]) ? p : a), pts[0]));
    const near = (p: number[]) => Math.hypot(p[0] - px, p[1] - py) < 10;
    const base = {x: sx, y: sy, sx: k.sx, sy: k.sy, size: k.size, sangle: k.sangle};
    drag.current = near(pts[0]) ? {...base, kind: 'turn'} : near(pts[far]) ? {...base, kind: 'size'} : {...base, kind: 'move'};
  };
  const onMove = (ev: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || !m || !ev.currentTarget.hasPointerCapture(ev.pointerId)) return;
    const [sx, sy] = toSource(ev);
    if (d.kind === 'move') {
      setKalSetting('sx', Math.min(1, Math.max(0, d.sx + (sx - d.x) / m.w)));
      setKalSetting('sy', Math.min(1, Math.max(0, d.sy + (sy - d.y) / m.h)));
    } else if (d.kind === 'size') {
      const r0 = Math.hypot(d.x - d.sx * m.w, d.y - d.sy * m.h), r1 = Math.hypot(sx - d.sx * m.w, sy - d.sy * m.h);
      setKalSetting('size', Math.min(1.5, Math.max(0.05, d.size * (r1 / Math.max(1, r0)))));
    } else {
      const a0 = (Math.atan2(d.y - d.sy * m.h, d.x - d.sx * m.w) * 180) / Math.PI, a1 = (Math.atan2(sy - d.sy * m.h, sx - d.sx * m.w) * 180) / Math.PI;
      setKalSetting('sangle', Math.min(180, Math.max(-180, d.sangle + (a1 - a0))));
    }
  };
  const onUp = () => { drag.current = null; };
  return <canvas ref={ref} aria-label="The source picture with the sampled piece over it" {...stylex.props(styles.preview)} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />;
}

/* ---------- shared ---------- */
function LooksSection() {
  const {looks} = useStore();
  const [name, setName] = useState('');
  const save = () => { if (name.trim()) { saveLook(name); setName(''); } };
  return (
    <InspectorSection title="Saved looks">
      <HStack gap={1}>
        <StackItem size="fill">
          <TextInput
            label="Name for this look"
            isLabelHidden
            size="sm"
            width="100%"
            placeholder="Name this look"
            value={name}
            onChange={v => setName(v)}
            onKeyDown={e => { if (e.key === 'Enter') save(); }}
          />
        </StackItem>
        <Button label="Save" size="sm" variant="secondary" icon={<Icon icon={Save} size={ICON} />} isDisabled={!name.trim()} onClick={save} />
      </HStack>
      {looks.length ? (
        <List density="compact">
          {looks.map(l => (
            <ListItem
              key={l.name}
              label={l.name}
              description={`${l.state?.view === 'kaleido' ? `Kaleidoscope ${l.state.kaleido?.group || ''}` : `Tiles ${l.state?.tiles ? symmetry(l.state.tiles.tile?.sym || 'hex-c3').name : ''}`}`}
              endContent={
                <HStack gap={0}>
                  <IconButton label={`Use ${l.name}`} tooltip="Use this look" size="sm" variant="ghost" icon={<Icon icon={Check} size={ICON} />} onClick={() => applyLook(l.name)} />
                  <IconButton label={`Delete ${l.name}`} tooltip="Delete" size="sm" variant="ghost" icon={<Icon icon={Trash2} size={ICON} />} onClick={() => deleteLook(l.name)} />
                </HStack>
              }
            />
          ))}
        </List>
      ) : (
        <Text type="supporting">Save a look under a name to come back to it. Looks stay in this browser.</Text>
      )}
      <HStack gap={1} wrap="wrap">
        <Button label="Copy link" size="sm" variant="ghost" icon={<Icon icon={Link} size={ICON} />} onClick={copyLink} />
        <Button label="Save project" size="sm" variant="ghost" icon={<Icon icon={Download} size={ICON} />} onClick={saveProject} />
        <Button label="Open project" size="sm" variant="ghost" icon={<Icon icon={FolderOpen} size={ICON} />} onClick={openProjectPicker} />
      </HStack>
      <Text type="supporting">A link or a project file holds both views' settings, to share or keep. Drop a project file or a saved SVG on the page to open it.</Text>
    </InspectorSection>
  );
}
