// MIDA's panels, laid out by the suite shell (ui/shell.tsx): the stage and its tool bar, the
// System panel (starters, layers, saved looks), the Layer and Scene tabs, and the Export dialog.
import {useEffect, useRef, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {Button} from '@astryxdesign/core/Button';
import {Center} from '@astryxdesign/core/Center';
import {DropdownMenu} from '@astryxdesign/core/DropdownMenu';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {HStack, StackItem} from '@astryxdesign/core/Layout';
import {List, ListItem} from '@astryxdesign/core/List';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Section} from '@astryxdesign/core/Section';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Selector} from '@astryxdesign/core/Selector';
import {Switch} from '@astryxdesign/core/Switch';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {
  ArrowDown, ArrowUp, Check, Code, Copy, CopyPlus, Dices, Download, Eye, EyeOff, FileCode, Film, FolderOpen, Image, ImagePlus, Link, MoreHorizontal, Pause,
  Play, Plus, Redo2, RotateCcw, Save, Shuffle, Trash2, Undo2, X,
} from 'lucide-react';
import {CUSTOM, fixedSize, fixedSizeLabel, frameIds, frameLabel} from '@studio/core/frames';
import {
  SHAPES, MODES, ZONES, MOTIONS, ALONG, PICKS, FRAMES, LONG_SIDES, MAX_LAYERS, MAX_GLYPHS, STARTERS, BRAND, LAYER, isStillMode, takesAspect, sceneMoves,
  MOSAIC_SETS, MOSAIC_DEFAULT, MIN_ASPECT, MAX_ASPECT, mosaicPieces, isMosaicChar,
} from '@studio/core/mida';
import {
  useStore, selected, attachCanvas, pointerMove, pointerLeave, keydown as engineKeydown, undo, redo, canUndo, canRedo, newSystem, shuffleSeed,
  togglePlay, restart, applyStarter, setScene, setLayer, selectLayer, toggleVisible, addLayer, duplicateLayer, removeLayer, moveLayer,
  randomizeLayer, setColorSource, applyPalette, layerColors, glyphChoices, usesStandIns, firstGlyph, openPicture, pickPicture, clearPicture,
  exportDims, videoSupported, setVideoLoops, stillBlob, exportPNG, exportSVG, renderMP4, exportMP4, cancelExportRun, exportHTML, copyHTML,
  copyReact, copyLink, saveProject, openProjectPicker, saveLook, applyLook, deleteLook, toast,
} from '../engine/live.js';
import {ICON, InspectorRow, SliderRow, Swatch, PresetChip, CustomSizeRow} from './parts';
import {PanelSection, useShellWidth} from './shell';
import {SaveRecipeRow, SendToRow, SuitePaletteRow, RecentFromSuite, useSuitePalettes} from './suite';

const styles = stylex.create({
  frame: {position: 'relative', width: '100%', height: '100%'},
  canvas: {display: 'block', borderRadius: 'var(--radius-container)', boxShadow: 'var(--shadow-med)', touchAction: 'none'},
  // A transparent background shows a checkerboard behind the canvas.
  checker: {backgroundImage: 'repeating-conic-gradient(#d0d0d0 0% 25%, #f4f4f4 0% 50%)', backgroundSize: '16px 16px'},
  progress: {minWidth: 340, paddingInline: 'var(--spacing-2)'},
});

const pct = (v: number) => `${Math.round(v)}%`;
const secs = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)} s`;
const plain = (v: number) => `${Math.round(v * 10) / 10}`;
const entries = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({value, label}));
const frameOptions = () => frameIds(FRAMES).map(k => ({value: k, label: frameLabel(k)}));
const longSideOptions = () => LONG_SIDES.map(v => ({value: String(v), label: `${v} px long side`}));
const loopsOptions = [1, 2, 3, 4].map(n => ({value: String(n), label: `${n}`}));
const BRAND_CHIPS = [BRAND.navy, BRAND.ink, BRAND.plum, BRAND.slate, BRAND.green, BRAND.gold, BRAND.mist];
// Aspect runs on a log scale (0.1–5,000) so narrow slivers, squares and lines across the frame are all easy to reach.
const ASPECT_SPAN = Math.log(MAX_ASPECT / MIN_ASPECT);
const aspectToPos = (a: number) => (1000 * Math.log(a / MIN_ASPECT)) / ASPECT_SPAN;
const posToAspect = (p: number) => {
  const a = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, MIN_ASPECT * Math.exp((p / 1000) * ASPECT_SPAN)));
  return a < 10 ? Math.round(a * 100) / 100 : a < 100 ? Math.round(a * 10) / 10 : Math.round(a);
};
const aspectLabel = (a: number) => (a < 10 ? a.toFixed(2) : a < 100 ? a.toFixed(1) : String(Math.round(a)));
const isAsciiOnly = (s: string) => /^[\x20-\x7e]*$/.test(s);

/* ================= stage ================= */
export function Stage() {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = useStore();
  useEffect(() => {
    attachCanvas(ref.current);
    return () => attachCanvas(null);
  }, []);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => engineKeydown(ev);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Center xstyle={styles.frame}>
      <canvas
        ref={ref}
        role="img"
        aria-label="The dot-grid system"
        {...stylex.props(styles.canvas, s.scene.transparent && styles.checker)}
        onPointerMove={pointerMove}
        onPointerDown={pointerMove}
        onPointerLeave={pointerLeave}
        onPointerCancel={pointerLeave}
      />
    </Center>
  );
}

/** The floating bar under the stage: undo, redo, new system and seed, playback; a render's progress while one runs. */
export function StageToolbar() {
  const s = useStore();
  const moves = sceneMoves(s.scene), length = s.scene.loop;
  if (s.exporting) {
    return (
      <Toolbar label="Export progress" size="sm" startContent={<ExportProgress />} />
    );
  }
  return (
    <Toolbar
      label="Edits and playback"
      size="sm"
      startContent={
        <>
          <IconButton label="Undo" tooltip="Undo (Ctrl+Z)" size="sm" variant="ghost" icon={<Icon icon={Undo2} size={ICON} />} isDisabled={!canUndo()} onClick={undo} />
          <IconButton label="Redo" tooltip="Redo (Shift+Ctrl+Z)" size="sm" variant="ghost" icon={<Icon icon={Redo2} size={ICON} />} isDisabled={!canRedo()} onClick={redo} />
          <IconButton label="New system" tooltip="New system" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={newSystem} />
          <IconButton label="New seed" tooltip="New seed" size="sm" variant="ghost" icon={<Icon icon={Shuffle} size={ICON} />} onClick={shuffleSeed} />
          {moves ? (
            <>
              <Text type="supporting" hasTabularNumbers maxLines={1}>
                {`${(s.time % length).toFixed(1)} / ${secs(length)}`}
              </Text>
              <IconButton label={s.playing ? 'Pause' : 'Play'} tooltip={s.playing ? 'Pause' : 'Play'} size="sm" variant="ghost" icon={<Icon icon={s.playing ? Pause : Play} size={ICON} />} onClick={togglePlay} />
              <IconButton label="Back to the start" tooltip="Back to the start" size="sm" variant="ghost" icon={<Icon icon={RotateCcw} size={ICON} />} onClick={restart} />
            </>
          ) : (
            <Text type="supporting" maxLines={1}>Still</Text>
          )}
        </>
      }
    />
  );
}

function ExportProgress() {
  const s = useStore();
  if (!s.exporting) return null;
  return (
    <HStack gap={2} vAlign="center" xstyle={styles.progress}>
      <StackItem size="fill">
        <ProgressBar label={s.exporting.label} value={s.exporting.done} max={s.exporting.total} hasValueLabel formatValueLabel={(v, m) => `${v} / ${m} frames`} />
      </StackItem>
      <IconButton label="Cancel" tooltip="Cancel" size="sm" variant="ghost" icon={<Icon icon={X} size={ICON} />} onClick={cancelExportRun} />
    </HStack>
  );
}

/* ================= System panel: what you're making ================= */
/** Starters, new systems, the layer list and saved looks. onEdit: a row was picked while the Layer tab is out of sight. */
export function SystemPanel({onEdit}: {onEdit?: () => void}) {
  return (
    <>
      <StartSection />
      <LayersSection onEdit={onEdit} />
      <LooksSection />
    </>
  );
}

function StartSection() {
  const s = useStore();
  const pals = useSuitePalettes();
  const colorOptions = [{value: 'brand', label: 'Brand colors'}, ...pals.filter(p => p.id !== 'brand').map(p => ({value: p.id, label: p.name}))];
  return (
    <PanelSection title="Start from" hint="Sixteen starters in the brand colors. New system rolls one to six layers in the chosen colors. The seed changes every pattern but keeps the settings.">
      <Selector label="Starter" isLabelHidden size="sm" width="100%" placeholder="Your system" value={s.starter} options={STARTERS.map(p => ({value: p.id, label: p.name}))} onChange={v => applyStarter(v)} />
      <Button label="New system" size="sm" variant="primary" width="100%" icon={<Icon icon={Dices} size={ICON} />} onClick={newSystem} />
      <InspectorRow label="Colors">
        <Selector label="Colors for a new system" isLabelHidden size="sm" width="100%" value={colorOptions.some(o => o.value === s.colors) ? s.colors : 'brand'} options={colorOptions} onChange={v => setColorSource(v)} />
      </InspectorRow>
      <InspectorRow label="Seed">
        <NumberInput label="Seed" isLabelHidden size="sm" width={132} isIntegerOnly min={0} max={999999} value={s.scene.seed} onChange={v => setScene({seed: Math.round(Number(v)) || 0}, 'seed')} />
        <IconButton label="New seed" tooltip="New seed" size="sm" variant="ghost" icon={<Icon icon={Shuffle} size={ICON} />} onClick={shuffleSeed} />
      </InspectorRow>
    </PanelSection>
  );
}

/** The selected layer's actions, by name; isCompact puts them behind an icon. */
function LayerActions({isCompact}: {isCompact?: boolean}) {
  const s = useStore();
  const n = s.scene.layers.length;
  return (
    <DropdownMenu
      {...(isCompact
        ? {renderTrigger: (props: any) => <IconButton {...props} label="Layer actions" tooltip="Layer actions" size="sm" variant="ghost" icon={<Icon icon={MoreHorizontal} size={ICON} />} />}
        : {button: {label: 'Layer actions', size: 'sm', variant: 'secondary'}})}
      menuWidth={220}
      alignment={isCompact ? 'end' : 'start'}
      items={[
        {label: 'Duplicate', icon: CopyPlus, isDisabled: n >= MAX_LAYERS, onClick: duplicateLayer},
        {label: 'Move up', description: 'Draws over the layer above it', icon: ArrowUp, isDisabled: s.sel >= n - 1, onClick: () => moveLayer(1)},
        {label: 'Move down', icon: ArrowDown, isDisabled: s.sel <= 0, onClick: () => moveLayer(-1)},
        {label: 'Random settings', icon: Dices, onClick: randomizeLayer},
        {type: 'divider'},
        {label: 'Remove', icon: Trash2, variant: 'destructive', isDisabled: n <= 1, onClick: removeLayer},
      ]}
    />
  );
}

function LayersSection({onEdit}: {onEdit?: () => void}) {
  const s = useStore();
  const width = useShellWidth();
  const layers = s.scene.layers, order = layers.map((_, i) => i).reverse();
  const pick = (i: number) => { selectLayer(i); if (width !== 'wide') onEdit?.(); };
  return (
    <PanelSection title={`Layers (${layers.length})`} hint="The top of the list draws last, over the others. Pick a layer to change it on the Layer tab.">
      <List density="compact">
        {order.map(i => {
          const l = layers[i];
          return (
            <ListItem
              key={i}
              label={l.name}
              description={`${SHAPES[l.shape]} · ${MODES[l.mode]}${l.mouse ? ' · pointer' : ''}`}
              isSelected={i === s.sel}
              onClick={() => pick(i)}
              startContent={<PresetChip color={l.hollow ? l.stroke : l.fill} isOn={false} label={l.name} />}
              endContent={
                <IconButton
                  label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
                  tooltip={l.visible ? 'Hide' : 'Show'}
                  size="sm"
                  variant="ghost"
                  icon={<Icon icon={l.visible ? Eye : EyeOff} size={ICON} />}
                  onClick={() => toggleVisible(i)}
                />
              }
            />
          );
        })}
      </List>
      <HStack gap={1} wrap="wrap">
        <Button label="Add layer" size="sm" variant="secondary" icon={<Icon icon={Plus} size={ICON} />} isDisabled={layers.length >= MAX_LAYERS} onClick={addLayer} />
        <LayerActions />
      </HStack>
    </PanelSection>
  );
}

function LooksSection() {
  const {looks} = useStore();
  const [name, setName] = useState('');
  const save = () => { if (name.trim()) { saveLook(name); setName(''); } };
  return (
    <PanelSection title="Saved looks" hint="Looks stay in this browser. To share or keep a system elsewhere, use Export, then Copy link or Save project. Drop a project file, a saved SVG or a picture on the page to open it.">
      <HStack gap={1}>
        <StackItem size="fill">
          <TextInput label="Name for this look" isLabelHidden size="sm" width="100%" placeholder="Name this look" value={name} onChange={v => setName(v)} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
        </StackItem>
        <IconButton label="Save this look" tooltip="Save this look" size="sm" variant="secondary" icon={<Icon icon={Save} size={ICON} />} isDisabled={!name.trim()} onClick={save} />
      </HStack>
      {looks.length ? (
        <List density="compact">
          {looks.map(l => (
            <ListItem
              key={l.name}
              label={l.name}
              description={`${l.state?.scene?.layers?.length || 0} layers`}
              endContent={
                <HStack gap={0}>
                  <IconButton label={`Use ${l.name}`} tooltip="Use this look" size="sm" variant="ghost" icon={<Icon icon={Check} size={ICON} />} onClick={() => applyLook(l.name)} />
                  <IconButton label={`Delete ${l.name}`} tooltip="Delete" size="sm" variant="ghost" icon={<Icon icon={Trash2} size={ICON} />} onClick={() => deleteLook(l.name)} />
                </HStack>
              }
            />
          ))}
        </List>
      ) : null}
      <HStack gap={1}>
        <Button label="Open project" size="sm" variant="ghost" icon={<Icon icon={FolderOpen} size={ICON} />} onClick={openProjectPicker} />
      </HStack>
    </PanelSection>
  );
}

/* ================= Layer tab: what the selected layer does ================= */
export function LayerTab() {
  return (
    <>
      <LayerHeader />
      <MarkSection />
      <FieldSection />
      <ColorSection />
      <PointerSection />
      <PositionSection />
    </>
  );
}

/** Which layer is being changed: a picker while the list is out of sight, its name, its actions. */
function LayerHeader() {
  const s = useStore();
  const width = useShellWidth();
  const l = selected();
  const [name, setName] = useState(l.name);
  useEffect(() => setName(l.name), [l.name, s.sel]);
  const commitName = () => { if (name.trim() && name.trim() !== l.name) setLayer({name: name.trim()}); else setName(l.name); };
  const options = s.scene.layers.map((x, i) => ({value: String(i), label: x.name})).reverse();
  return (
    <Section padding={3} dividers={['bottom']}>
      <HStack gap={2} vAlign="center">
        <PresetChip color={l.hollow ? l.stroke : l.fill} isOn={false} label={l.name} />
        <StackItem size="fill">
          {width === 'wide' ? (
            <TextInput
              label="Layer name"
              isLabelHidden
              size="sm"
              width="100%"
              value={name}
              onChange={v => setName(v)}
              onBlur={commitName}
              onEnter={commitName}
              onKeyDown={e => { if (e.key === 'Escape') setName(l.name); }}
            />
          ) : (
            <Selector label="Layer to change" isLabelHidden size="sm" width="100%" value={String(s.sel)} options={options} onChange={v => selectLayer(Number(v))} />
          )}
        </StackItem>
        <LayerActions isCompact />
      </HStack>
    </Section>
  );
}

function MarkSection() {
  useStore();
  const l = selected();
  const glyphs = l.shape === 'glyph', mosaic = l.shape === 'mosaic';
  const hint = l.shape === 'ascii'
    ? 'Characters draw in the suite mono, bold. By field puts the first character where the field is strongest. Sizes are in pattern units.'
    : mosaic
      ? 'Mosaic draws block, line, arrow and mark characters as shapes that fill their cells, the same in every export; with no gap they join up. Sizes are in pattern units.'
      : 'Sizes are in pattern units. Aspect stretches marks across, up to 5,000, for lines that span any frame.';
  return (
    <PanelSection title="Marks" hint={hint}>
      <InspectorRow label="Shape">
        <Selector label="Shape" isLabelHidden size="sm" width="100%" value={l.shape} options={entries(SHAPES)} onChange={v => setLayer(shapeChange(l, v))} />
      </InspectorRow>
      {l.shape === 'ascii' ? (
        <InspectorRow label="Characters">
          <StackItem size="fill">
            <TextInput label="Characters" isLabelHidden size="sm" width="100%" value={l.chars} onChange={v => { if (v) setLayer({chars: v}, 'chars'); }} />
          </StackItem>
        </InspectorRow>
      ) : null}
      {glyphs ? <GlyphPickers /> : null}
      {mosaic ? <MosaicRows /> : null}
      {mosaic && !mosaicPieces(l.chars).length ? <Text type="supporting">None of these characters are Mosaic pieces. Pick a set.</Text> : null}
      {glyphs && usesStandIns() ? <Text type="supporting">Open GLYF once to share its glyphs. Until then, a built-in set stands in.</Text> : null}
      {l.shape === 'ascii' || mosaic || glyphs ? (
        <InspectorRow label="Pick">
          <SegmentedControl label="Pick a glyph" size="sm" layout="fill" value={l.pick} onChange={v => setLayer({pick: v})}>
            {entries(PICKS).map(o => (
              <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
            ))}
          </SegmentedControl>
        </InspectorRow>
      ) : null}
      <SliderRow label="Size" value={l.size} min={1} max={Math.max(120, l.size)} step={1} format={plain} onChange={v => setLayer({size: v}, 'size')} />
      <SliderRow label="Gap" value={l.gap} min={-40} max={Math.max(100, l.gap)} step={1} format={plain} onChange={v => setLayer({gap: v}, 'gap')} />
      {takesAspect(l.shape) ? <SliderRow label="Aspect" value={aspectToPos(l.aspect)} min={0} max={1000} step={1} format={p => aspectLabel(posToAspect(p))} onChange={p => setLayer({aspect: posToAspect(p)}, 'aspect')} /> : null}
      {l.shape === 'rect' ? <SliderRow label="Rounding" value={l.rounding} min={0} max={100} step={1} format={pct} onChange={v => setLayer({rounding: v}, 'rounding')} /> : null}
    </PanelSection>
  );
}

/** The settings a shape change brings: a first glyph, narrow type, a Mosaic set, characters back from Mosaic. */
function shapeChange(l: ReturnType<typeof selected>, v: string) {
  if (v === 'glyph' && !l.glyphs.length) return {shape: v, glyphs: [firstGlyph()]};
  if (v === 'ascii') return {shape: v, ...(l.aspect === 1 ? {aspect: 0.62} : {}), ...(isAsciiOnly(l.chars) ? {} : {chars: LAYER.chars})};
  if (v === 'mosaic') return {shape: v, ...(l.shape === 'ascii' && l.aspect === 0.62 ? {aspect: 1} : {}), ...(Array.from(l.chars).every(isMosaicChar) ? {} : {chars: MOSAIC_DEFAULT})};
  return {shape: v};
}

function MosaicRows() {
  const l = selected();
  const set = MOSAIC_SETS.find(s => s.chars === l.chars);
  const options = [...MOSAIC_SETS.map(s => ({value: s.id, label: `${s.name}  ${s.chars}`})), ...(set ? [] : [{value: 'own', label: 'Your own'}])];
  return (
    <>
      <InspectorRow label="Pieces">
        <Selector label="Mosaic pieces" isLabelHidden size="sm" width="100%" value={set ? set.id : 'own'} options={options} onChange={v => { const s = MOSAIC_SETS.find(x => x.id === v); if (s) setLayer({chars: s.chars}); }} />
      </InspectorRow>
      <InspectorRow label="Characters">
        <StackItem size="fill">
          <TextInput label="Mosaic characters" isLabelHidden size="sm" width="100%" value={l.chars} onChange={v => { if (v) setLayer({chars: v}, 'chars'); }} />
        </StackItem>
      </InspectorRow>
    </>
  );
}

function GlyphPickers() {
  const l = selected();
  const setGlyph = (i: number, gid: string) => { const g = l.glyphs.slice(); g[i] = gid; setLayer({glyphs: g}); };
  return (
    <>
      {l.glyphs.map((gid, i) => (
        <InspectorRow key={i} label={`Glyph ${i + 1}`}>
          <StackItem size="fill">
            <Selector label={`Glyph ${i + 1}`} isLabelHidden size="sm" width="100%" value={gid} options={glyphChoices(gid)} onChange={v => setGlyph(i, v)} />
          </StackItem>
          <IconButton label={`Remove glyph ${i + 1}`} tooltip="Remove" size="sm" variant="ghost" icon={<Icon icon={X} size={ICON} />} isDisabled={l.glyphs.length <= 1} onClick={() => setLayer({glyphs: l.glyphs.filter((_, k) => k !== i)})} />
        </InspectorRow>
      ))}
      {l.glyphs.length < MAX_GLYPHS ? (
        <HStack gap={1}>
          <Button label="Add a glyph" size="sm" variant="ghost" icon={<Icon icon={Plus} size={ICON} />} onClick={() => setLayer({glyphs: [...l.glyphs, firstGlyph()]})} />
        </HStack>
      ) : null}
    </>
  );
}

function FieldSection() {
  const s = useStore();
  const l = selected();
  const still = isStillMode(l.mode);
  return (
    <PanelSection title="Field" hint="Marks show where the field passes the threshold. Variation shrinks them as the field weakens; density thins them at random. Speed counts how often the layer's motion repeats per loop.">
      <InspectorRow label="Noise">
        <Selector label="Noise" isLabelHidden size="sm" width="100%" value={l.mode} options={entries(MODES)} onChange={v => setLayer(v === 'image' && !l.range ? {mode: v, range: 100} : {mode: v})} />
      </InspectorRow>
      {l.mode === 'image' ? <Text type="supporting">{s.scene.picture ? 'Draws from the picture on the Scene tab: marks where it is dark (or light, inverted).' : 'No picture yet. Open one on the Scene tab.'}</Text> : null}
      {!still ? <SliderRow label="Scale" value={l.scale} min={12} max={400} step={1} format={plain} onChange={v => setLayer({scale: v}, 'scale')} /> : null}
      <SliderRow label="Threshold" value={l.cut} min={0} max={100} step={1} format={pct} onChange={v => setLayer({cut: v}, 'cut')} />
      <SliderRow label="Variation" value={l.range} min={0} max={100} step={1} format={pct} onChange={v => setLayer({range: v}, 'range')} />
      <SliderRow label="Density" value={l.density} min={0} max={100} step={1} format={pct} onChange={v => setLayer({density: v}, 'density')} />
      {!still ? <SliderRow label="Speed" value={l.speed} min={0} max={4} step={1} format={v => (v ? `${v}×` : 'Still')} onChange={v => setLayer({speed: v}, 'speed')} /> : null}
      <InspectorRow label="Region">
        <Selector label="Region" isLabelHidden size="sm" width="100%" value={l.zone} options={entries(ZONES)} onChange={v => setLayer({zone: v})} />
      </InspectorRow>
      <Switch label={l.mode === 'image' ? 'Draw the light parts' : 'Invert the field'} size="sm" value={l.invert} onChange={v => setLayer({invert: v})} />
    </PanelSection>
  );
}

function ColorSection() {
  useStore();
  const l = selected();
  const glyphs = l.shape === 'glyph', weight = l.width > 0 || l.hollow;
  return (
    <PanelSection title="Color" hint={glyphs ? 'GLYF glyphs fill with the layer color.' : 'Merge strokes overlapping marks as one outline; with Outline only, their insides cut away.'}>
      <InspectorRow label="Fill">
        <Swatch label="Fill color" value={l.fill} onChange={v => setLayer(l.stroke === l.fill ? {fill: v, stroke: v} : {fill: v}, 'fill')} />
        {layerColors().slice(0, 7).map(c => (
          <PresetChip key={c} color={c} label="Fill" isOn={c === l.fill} onPick={() => setLayer(l.stroke === l.fill ? {fill: c, stroke: c} : {fill: c})} />
        ))}
      </InspectorRow>
      {!glyphs ? (
        <>
          <SliderRow label="Outline" value={l.width} min={0} max={16} step={0.1} format={v => (v <= 0 ? (l.hollow ? '1' : 'Off') : plain(v))} onChange={v => setLayer({width: v}, 'width')} />
          {weight ? (
            <InspectorRow label="Line color">
              <Swatch label="Outline color" value={l.stroke} onChange={v => setLayer({stroke: v}, 'stroke')} />
            </InspectorRow>
          ) : null}
          <Switch label="Outline only" size="sm" value={l.hollow} onChange={v => setLayer({hollow: v})} />
          <Switch label="Merge overlapping marks" size="sm" value={l.union} onChange={v => setLayer({union: v})} />
        </>
      ) : null}
    </PanelSection>
  );
}

function PointerSection() {
  useStore();
  const l = selected();
  return (
    <PanelSection title="Pointer" hint="Marks gather around the pointer on the stage and in the HTML export.">
      <Switch label="Follow the pointer" size="sm" value={l.mouse} onChange={v => setLayer({mouse: v})} />
      {l.mouse ? <SliderRow label="Strength" value={l.mouseStrength} min={0} max={100} step={1} format={pct} onChange={v => setLayer({mouseStrength: v}, 'strength')} /> : null}
    </PanelSection>
  );
}

function PositionSection() {
  useStore();
  const l = selected();
  return (
    <PanelSection title="Position" isCollapsible defaultIsOpen={l.x !== 0 || l.y !== 0} hint="Across and Down slide the layer's lattice, in pattern units.">
      <SliderRow label="Across" value={l.x} min={Math.min(-150, l.x)} max={Math.max(150, l.x)} step={1} format={plain} onChange={v => setLayer({x: v}, 'x')} />
      <SliderRow label="Down" value={l.y} min={Math.min(-150, l.y)} max={Math.max(150, l.y)} step={1} format={plain} onChange={v => setLayer({y: v}, 'y')} />
    </PanelSection>
  );
}

/* ================= Scene tab: what the whole picture does ================= */
export function SceneTab() {
  return (
    <>
      <FrameSection />
      <BackgroundSection />
      <MotionSection />
      <PictureSection />
    </>
  );
}

/** Frame shape, then the export size it gives (a fixed size, Custom size boxes, or a long side). */
function FrameRows({frameLabelText, sizeLabelText}: {frameLabelText: string; sizeLabelText: string}) {
  const s = useStore();
  const sc = s.scene;
  return (
    <>
      <InspectorRow label="Frame">
        <Selector label={frameLabelText} isLabelHidden size="sm" width="100%" value={sc.frame} options={frameOptions()} onChange={v => setScene({frame: v})} />
      </InspectorRow>
      {sc.frame === CUSTOM.id ? <CustomSizeRow w={sc.customW} h={sc.customH} onChange={(k, v) => setScene({[k]: v})} /> : null}
      {fixedSize(sc.frame, [sc.customW, sc.customH]) ? (
        <InspectorRow label="Size">
          <Text type="body">{fixedSizeLabel(sc.frame, [sc.customW, sc.customH])}</Text>
        </InspectorRow>
      ) : (
        <InspectorRow label="Long side">
          <Selector label={sizeLabelText} isLabelHidden size="sm" width="100%" value={String(sc.long)} options={longSideOptions()} onChange={v => setScene({long: Number(v)})} />
        </InspectorRow>
      )}
    </>
  );
}

function FrameSection() {
  const s = useStore();
  return (
    <PanelSection title="Frame" hint="The frame sets the picture's shape and its export size. Units is how many pattern units run along the long side: fewer makes every mark bigger.">
      <FrameRows frameLabelText="Frame shape" sizeLabelText="Export size" />
      <SliderRow label="Units" value={s.scene.units} min={256} max={4096} step={16} format={v => `${v}`} onChange={v => setScene({units: v}, 'units')} />
    </PanelSection>
  );
}

function BackgroundSection() {
  const s = useStore();
  const sc = s.scene;
  const colors = [sc.background, ...sc.layers.map(l => l.fill)].filter((c, i, a) => a.indexOf(c) === i);
  return (
    <PanelSection title="Background" hint="A suite palette recolors the background and the layers in turn.">
      <InspectorRow label="Color">
        <Swatch label="Background color" value={sc.background} onChange={v => setScene({background: v}, 'background')} />
        {BRAND_CHIPS.map(c => (
          <PresetChip key={c} color={c} label="Background" isOn={c === sc.background} onPick={() => setScene({background: c})} />
        ))}
      </InspectorRow>
      <Switch label="Transparent background" size="sm" value={sc.transparent} onChange={v => setScene({transparent: v})} />
      <SuitePaletteRow colors={colors} onUse={applyPalette} onSaved={n => toast(`Saved "${n}" to the suite palettes`)} />
    </PanelSection>
  );
}

function MotionSection() {
  const s = useStore();
  const sc = s.scene;
  const hint = sc.motion === 'slide' ? 'Slide moves each field across the frame and back to where it started.' : sc.motion === 'swirl' ? 'Swirl circles each field on a small orbit.' : sc.motion === 'evolve' ? 'Evolve reshapes each field in place.' : 'Pick a motion to animate the layers.';
  return (
    <PanelSection title="Motion" hint={`${hint} Every loop joins up seamlessly; Random and Picture fields hold still, and each layer's speed sets how often it repeats.`}>
      <SegmentedControl label="Motion" size="sm" layout="fill" value={sc.motion} onChange={v => setScene({motion: v})}>
        {entries(MOTIONS).map(o => (
          <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
        ))}
      </SegmentedControl>
      {sc.motion === 'slide' ? (
        <InspectorRow label="Along">
          <SegmentedControl label="Slide along" size="sm" layout="fill" value={sc.along} onChange={v => setScene({along: v})}>
            {entries(ALONG).map(o => (
              <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
            ))}
          </SegmentedControl>
        </InspectorRow>
      ) : null}
      {sc.motion !== 'none' ? <SliderRow label="Loop" value={sc.loop} min={2} max={60} step={0.5} format={secs} onChange={v => setScene({loop: v}, 'loop')} /> : null}
      {sc.motion !== 'none' && !sceneMoves(sc) ? <Text type="supporting">No layer moves yet: give one a speed and a threshold above 0.</Text> : null}
    </PanelSection>
  );
}

function PictureSection() {
  const s = useStore();
  const p = s.scene.picture, used = s.scene.layers.some(l => l.mode === 'image');
  return (
    <PanelSection title="Picture" hint="Layers with the Picture noise draw from it. A new picture adds a Picture layer when none has it. Links leave the picture out; project files keep it.">
      <InspectorRow label="Picture">
        <Text type="body" maxLines={1}>{p ? `${p.name} (${p.w} × ${p.h})` : 'None'}</Text>
      </InspectorRow>
      <HStack gap={1} wrap="wrap">
        <Button label="Open a picture" size="sm" variant="secondary" icon={<Icon icon={ImagePlus} size={ICON} />} onClick={pickPicture} />
        {p ? <Button label="Remove" size="sm" variant="ghost" icon={<Icon icon={Trash2} size={ICON} />} onClick={clearPicture} /> : null}
      </HStack>
      {p && !used ? <Text type="supporting">No layer reads the picture yet: set a layer's noise to Picture.</Text> : null}
      <RecentFromSuite kinds={['image']} onOpen={f => openPicture(f)} />
    </PanelSection>
  );
}

/* ================= Export dialog ================= */
/** "3072 × 1408 px · LED wall": the size every export lands at. */
export function ExportSubtitle() {
  const s = useStore();
  const [w, h] = exportDims();
  return <>{`${w} × ${h} px · ${frameLabel(s.scene.frame)}`}</>;
}

export function ExportBody() {
  const s = useStore();
  const [w, h] = exportDims();
  const canVideo = videoSupported(), moves = sceneMoves(s.scene), busy = !!s.exporting;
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
    <>
      <PanelSection title="Size" hint="Every export lands at this size. The same setting is on the Scene tab.">
        <FrameRows frameLabelText="Export frame" sizeLabelText="Export long side" />
      </PanelSection>
      {busy ? (
        <Section padding={3} dividers={['bottom']}>
          <ExportProgress />
        </Section>
      ) : null}
      <PanelSection title="Image" hint={`PNG and SVG save the moment on show at ${w} × ${h}. The SVG keeps the settings: drop it back on MIDA to reopen the system.`}>
        <HStack gap={1} wrap="wrap">
          <Button label="Save PNG" size="sm" variant="secondary" icon={<Icon icon={Image} size={ICON} />} isDisabled={busy} onClick={exportPNG} />
          <Button label="Save SVG" size="sm" variant="secondary" icon={<Icon icon={FileCode} size={ICON} />} isDisabled={busy} onClick={exportSVG} />
        </HStack>
      </PanelSection>
      <PanelSection title="Video" hint="The MP4 is whole loops from the start, at 30 fps.">
        {moves ? (
          <>
            <InspectorRow label="Loops">
              <SegmentedControl label="Loops in the video" size="sm" value={String(s.videoLoops)} onChange={v => setVideoLoops(Number(v))}>
                {loopsOptions.map(o => (
                  <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
                ))}
              </SegmentedControl>
            </InspectorRow>
            <HStack gap={1} wrap="wrap">
              <Button label="Render MP4" size="sm" variant="secondary" icon={<Icon icon={Film} size={ICON} />} isDisabled={!canVideo || busy} onClick={exportMP4} />
            </HStack>
            {!canVideo ? <Text type="supporting">Video export needs Chrome or Edge.</Text> : null}
          </>
        ) : (
          <Text type="supporting">Nothing moves yet. Pick a motion on the Scene tab to make a loop.</Text>
        )}
      </PanelSection>
      <PanelSection title="Web" hint="The HTML page draws the system live in any browser: it follows the pointer and loops the motion. The React component shows that page in an iframe.">
        <HStack gap={1} wrap="wrap">
          <Button label="Save HTML" size="sm" variant="secondary" icon={<Icon icon={Download} size={ICON} />} isDisabled={busy} onClick={exportHTML} />
          <Button label="Copy HTML" size="sm" variant="ghost" icon={<Icon icon={Copy} size={ICON} />} onClick={copyHTML} />
          <Button label="Copy React" size="sm" variant="ghost" icon={<Icon icon={Code} size={ICON} />} onClick={copyReact} />
        </HStack>
      </PanelSection>
      <PanelSection title="Share" hint="A link or a project file holds the whole system; links leave a picture out, project files keep it. Send to opens another tool in a new tab with this picture loaded. A recipe saves the chain of tools behind it to run again from the home page.">
        <HStack gap={1} wrap="wrap">
          <Button label="Copy link" size="sm" variant="secondary" icon={<Icon icon={Link} size={ICON} />} onClick={copyLink} />
          <Button label="Save project" size="sm" variant="ghost" icon={<Icon icon={Download} size={ICON} />} onClick={saveProject} />
        </HStack>
        <SendToRow make={sendStill} isDisabled={busy} onError={msg => toast(msg, 'error')} />
        {moves ? <SendToRow kind="video" make={sendVideo} isDisabled={busy} onError={msg => toast(msg, 'error')} /> : null}
        <SaveRecipeRow kind="image" onSaved={name => toast(`Saved the recipe "${name}"`)} />
        {moves ? <SaveRecipeRow kind="video" onSaved={name => toast(`Saved the recipe "${name}"`)} /> : null}
      </PanelSection>
    </>
  );
}
