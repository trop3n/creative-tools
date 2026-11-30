// SPHT's panels: the stage, its tool bar, and the inspector.
import {useEffect, useRef, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {Button} from '@astryxdesign/core/Button';
import {Center} from '@astryxdesign/core/Center';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {HStack, StackItem} from '@astryxdesign/core/Layout';
import {List, ListItem} from '@astryxdesign/core/List';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Selector} from '@astryxdesign/core/Selector';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {
  ArrowLeftRight, Check, Dices, Download, FileCode, Film, FolderOpen, Image, Link, Minus, Pause, Play, Plus, RotateCcw, Save, Shuffle, Trash2, X,
} from 'lucide-react';
import {pickFiles} from '@studio/core';
import {PRESETS, PALETTES, ASPECTS, SHAPES, EDGES, ROLES, MAX_PATHS, colorList} from '../engine/config.js';
import {
  useStore, attachCanvas, applyPreset, randomize, newSeed, togglePlay, restart, set,
  applyPalette, setRole, setPath, addPath, removePath, swapPalettes, applySuitePalette,
  exportPNG, stillBlob, exportSVG, exportMP4, cancelExportRun, videoSupported, setExportSize, exportDims,
  saveLook, applyLook, deleteLook, saveProject, openProject, copyLink, toast,
} from '../engine/live.js';
import {CUSTOM, fixedSize, fixedSizeLabel, frameIds, frameLabel} from '@studio/core/frames';
import {ICON, InspectorRow, InspectorSection, SliderRow, Swatch, CustomSizeRow} from './parts';
import {SaveRecipeRow, SendToRow, SuitePaletteRow} from './suite';

const styles = stylex.create({
  frame: {position: 'relative', width: '100%', height: '100%'},
  canvas: {display: 'block', borderRadius: 'var(--radius-container)', boxShadow: 'var(--shadow-med)'},
});

const pct = (v: number) => `${Math.round(v * 100)}%`;
const secs = (v: number) => (v <= 0 ? 'Off' : `${v < 10 ? v.toFixed(1) : Math.round(v)} s`);
const cells = (v: number) => (v === 1 ? '1 cell' : `${Math.round(v)} cells`);
const perSec = (v: number) => `${Math.round(v)} / s`;

/* ================= stage ================= */
export function Stage() {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = useStore();
  useEffect(() => { attachCanvas(ref.current); return () => attachCanvas(null); }, []);
  if (!s.supported) {
    return (
      <Center height="100%">
        <Text type="supporting">This browser can't draw with WebGL2, which SPHT needs. Try a recent Chrome, Edge, Firefox or Safari.</Text>
      </Center>
    );
  }
  return (
    <Center xstyle={styles.frame}>
      <canvas ref={ref} role="img" aria-label="Runners on a grid of cells spraying sparks" {...stylex.props(styles.canvas)} />
    </Center>
  );
}

export function StageToolbar() {
  const s = useStore();
  return (
    <Toolbar
      label="Playback"
      size="sm"
      startContent={
        <>
          <IconButton label={s.playing ? 'Pause' : 'Play'} tooltip={s.playing ? 'Pause' : 'Play'} size="sm" variant="ghost" icon={<Icon icon={s.playing ? Pause : Play} size={ICON} />} onClick={togglePlay} />
          <IconButton label="Back to the start" tooltip="Back to the start" size="sm" variant="ghost" icon={<Icon icon={RotateCcw} size={ICON} />} onClick={restart} />
          <Text type="supporting" hasTabularNumbers maxLines={1}>
            {`${s.time.toFixed(1)} / ${secs(s.config.length)}`}
          </Text>
          <IconButton label="New run" tooltip="New run (same settings)" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={newSeed} />
          <IconButton label="Randomize" tooltip="Randomize everything" size="sm" variant="ghost" icon={<Icon icon={Shuffle} size={ICON} />} onClick={randomize} />
        </>
      }
    />
  );
}

/* ================= inspector ================= */
export function Inspector() {
  const s = useStore();
  const c = s.config;
  return (
    <>
      <InspectorSection title="Start from">
        <Selector
          label="Preset"
          isLabelHidden
          size="sm"
          width="100%"
          placeholder="Choose a preset"
          value={s.preset}
          options={PRESETS.map(p => ({value: p.id, label: p.name}))}
          onChange={v => applyPreset(v)}
        />
        <HStack gap={1} wrap="wrap">
          <Button label="Randomize" size="sm" variant="primary" icon={<Icon icon={Shuffle} size={ICON} />} onClick={randomize} />
          <Button label="New run" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={newSeed} />
        </HStack>
        <Text type="supporting">Circuit melt and Flag dots start from the two looks this tool was made for. New run keeps every setting and rolls new paths.</Text>
      </InspectorSection>

      <InspectorSection title="Grid">
        <InspectorRow label="Frame">
          <Selector
            label="Frame shape"
            isLabelHidden
            size="sm"
            width="100%"
            value={c.aspect}
            options={frameIds(ASPECTS).map(k => ({value: k, label: frameLabel(k)}))}
            onChange={v => set('aspect', v)}
          />
        </InspectorRow>
        {c.aspect === CUSTOM.id ? <CustomSizeRow w={c.customW} h={c.customH} onChange={set} /> : null}
        <SliderRow label="Cells" value={c.cells} min={24} max={240} step={1} format={v => `${v} across`} onChange={v => set('cells', v)} />
        <InspectorRow label="Cell look">
          <Selector
            label="Cell look"
            isLabelHidden
            size="sm"
            width="100%"
            value={c.shape}
            options={Object.entries(SHAPES).map(([value, label]) => ({value, label}))}
            onChange={v => set('shape', v)}
          />
        </InspectorRow>
        <SliderRow label="Gap" value={c.gap} min={0} max={0.6} step={0.01} format={pct} onChange={v => set('gap', v)} />
        <Text type="supporting">Cells counts them across the frame's short side. Tiles fill every cell and show grid lines in the gaps; dots, round dots and pixels grow with the ink in the cell, on the background.</Text>
      </InspectorSection>

      <InspectorSection title="Runners">
        <SliderRow label="Count" value={c.heads} min={1} max={60} step={1} onChange={v => set('heads', v)} />
        <SliderRow label="Size" value={c.headSize} min={1} max={8} step={1} format={cells} onChange={v => set('headSize', v)} />
        <SliderRow label="Speed" value={c.speed} min={0} max={60} step={0.5} format={v => `${v} cells/s`} onChange={v => set('speed', v)} />
        <SliderRow label="Runs" value={c.straight} min={1} max={60} step={1} format={v => `~${Math.round(v)} cells`} onChange={v => set('straight', v)} />
        <InspectorRow label="Edges">
          <Selector
            label="At the edges"
            isLabelHidden
            size="sm"
            width="100%"
            value={c.edges}
            options={Object.entries(EDGES).map(([value, label]) => ({value, label}))}
            onChange={v => set('edges', v)}
          />
        </InspectorRow>
        <SliderRow label="Trail" value={c.trail} min={0} max={8} step={0.05} format={secs} onChange={v => set('trail', v)} />
        <SliderRow label="Lines" value={c.lines} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('lines', v)} />
        {c.lines > 0 ? <SliderRow label="Line fade" value={c.lineFade} min={0.2} max={20} step={0.1} format={secs} onChange={v => set('lineFade', v)} /> : null}
        <Text type="supporting">Runners go straight for about Runs cells, then turn left or right. Trail is how long the cells they cross stay lit; Lines draws the path they took through the cell centers, as wide as a share of a cell.</Text>
      </InspectorSection>

      <InspectorSection title="Sparks">
        <SliderRow label="Amount" value={c.sparks} min={0} max={200} step={1} format={perSec} onChange={v => set('sparks', v)} />
        <SliderRow label="Up" value={c.rise} min={0} max={1} step={0.01} format={pct} onChange={v => set('rise', v)} />
        <SliderRow label="Down" value={c.fall} min={0} max={1} step={0.01} format={pct} onChange={v => set('fall', v)} />
        <SliderRow label="Sideways" value={c.side} min={0} max={1} step={0.01} format={pct} onChange={v => set('side', v)} />
        <SliderRow label="Reach" value={c.reach} min={1} max={40} step={1} format={cells} onChange={v => set('reach', v)} />
        <SliderRow label="Scatter" value={c.spread} min={0} max={12} step={1} format={cells} onChange={v => set('spread', v)} />
        <SliderRow label="Speed" value={c.sparkSpeed} min={2} max={120} step={1} format={v => `${v} cells/s`} onChange={v => set('sparkSpeed', v)} />
        <SliderRow label="Fade" value={c.fade} min={0.05} max={6} step={0.05} format={secs} onChange={v => set('fade', v)} />
        <SliderRow label="From trails" value={c.bleed} min={0} max={2} step={0.01} format={v => (v <= 0 ? 'Off' : v.toFixed(2))} onChange={v => set('bleed', v)} />
        <SliderRow label="Grain" value={c.grain} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('grain', v)} />
        <Text type="supporting">Each runner sprays Amount sparks a second; Up, Down and Sideways share them out, each in its own color. From trails lets the trail cells spark too, from their outer edges. Grain inks cells unevenly, so dots come in mixed sizes.</Text>
      </InspectorSection>

      <InspectorSection title="Background">
        <SliderRow label="Noise" value={c.noise} min={0} max={0.6} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('noise', v)} />
        {c.noise > 0 ? <SliderRow label="Flicker" value={c.flicker} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Still' : `${pct(v)}/s`)} onChange={v => set('flicker', v)} /> : null}
        <SliderRow label="Stars" value={c.stars} min={0} max={100} step={0.5} format={v => (v <= 0 ? 'Off' : `${v}`)} onChange={v => set('stars', v)} />
        <SliderRow label="Glow" value={c.glow} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('glow', v)} />
        <Text type="supporting">Noise shades a share of the cells in the noise color, and Flicker rerolls it. Stars light single cells in the spark colors (a second, per thousand cells).</Text>
      </InspectorSection>

      <MeltSection />
      <ColorsSection />
      <ExportSection />
      <LooksSection />
    </>
  );
}

function MeltSection() {
  const {config: c} = useStore();
  const on = c.melt > 0;
  return (
    <InspectorSection title="Melt">
      <SliderRow label="Amount" value={c.melt} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('melt', v)} />
      {on ? (
        <>
          <SliderRow label="Comes in" value={c.build} min={0} max={20} step={0.1} format={v => (v <= 0 ? 'At once' : `over ${secs(v)}`)} onChange={v => set('build', v)} />
          <SliderRow label="Blocks" value={c.block} min={1} max={16} step={1} format={cells} onChange={v => set('block', v)} />
          <SliderRow label="Hold" value={c.hold} min={0.1} max={4} step={0.05} format={secs} onChange={v => set('hold', v)} />
          <SliderRow label="Drift" value={c.drift} min={0} max={1} step={0.01} format={pct} onChange={v => set('drift', v)} />
          <SliderRow label="Swirl" value={c.swirl} min={0} max={1} step={0.01} format={pct} onChange={v => set('swirl', v)} />
          <SliderRow label="Stretch" value={c.stretch} min={0} max={1} step={0.01} format={pct} onChange={v => set('stretch', v)} />
          <SliderRow label="Holes" value={c.holes} min={0} max={0.6} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('holes', v)} />
          <SliderRow label="Darken" value={c.dim} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Off' : pct(v))} onChange={v => set('dim', v)} />
          <SliderRow label="Blur" value={c.soft} min={0} max={1} step={0.01} format={v => (v <= 0 ? 'Crisp' : pct(v))} onChange={v => set('soft', v)} />
        </>
      ) : null}
      <Text type="supporting">
        {on
          ? 'Like a datamosh: blocks of the frame hold on to the last frame instead of the new one, and slide, zoom and swirl it, so the picture smears and breaks up. Blocks change every Hold seconds; Holes turns some black; Darken dims what is held; Blur softens what slides instead of keeping it crisp. Sparks and runners stay sharp on top.'
          : 'Turn the melt up to let blocks of the frame hold and smear the last frame, like a datamosh.'}
      </Text>
    </InspectorSection>
  );
}

function PaletteEditor({second = false}: {second?: boolean}) {
  const {config: c} = useStore();
  const colors = second ? c.colors2 : c.colors, paths = second ? c.paths2 : c.paths;
  const roles = ROLES.filter(r => (r.key !== 'lines' || c.shape === 'tile') && (r.key !== 'shade' || c.noise > 0));
  return (
    <>
      <InspectorRow label={second ? 'Then' : 'Palette'}>
        <Selector
          label={second ? 'Second palette' : 'Palette'}
          isLabelHidden
          size="sm"
          width="100%"
          placeholder="Custom"
          value={second ? c.palette2 : c.palette}
          options={PALETTES.map(p => ({value: p.id, label: p.name}))}
          onChange={v => applyPalette(v, second)}
        />
      </InspectorRow>
      {roles.map(r => (
        <InspectorRow key={r.key} label={r.short}>
          <Swatch label={`${r.label}${second ? ' (second palette)' : ''}`} value={colors[r.key]} onChange={v => setRole(r.key, v, second)} />
        </InspectorRow>
      ))}
      {c.lines > 0 ? (
        <InspectorRow label="Path lines">
          {paths.map((col, i) => (
            <Swatch key={i} label={`Path line ${i + 1}${second ? ' (second palette)' : ''}`} value={col} onChange={v => setPath(i, v, second)} />
          ))}
          {paths.length < MAX_PATHS ? <IconButton label="Add a line color" tooltip="Add a line color" size="sm" variant="ghost" icon={<Icon icon={Plus} size={ICON} />} onClick={() => addPath(second)} /> : null}
          {paths.length > 1 ? <IconButton label="Remove the last line color" tooltip="Remove the last line color" size="sm" variant="ghost" icon={<Icon icon={Minus} size={ICON} />} onClick={() => removePath(second)} /> : null}
        </InspectorRow>
      ) : null}
    </>
  );
}

function ColorsSection() {
  const {config: c} = useStore();
  const flips = c.flipEvery > 0;
  return (
    <InspectorSection title="Colors">
      <PaletteEditor />
      <SuitePaletteRow colors={colorList(c.colors, c.paths)} onUse={applySuitePalette} onSaved={n => toast(`Saved "${n}" to the suite palettes`)} />
      <SliderRow label="Switch" value={c.flipEvery} min={0} max={60} step={0.5} format={v => (v <= 0 ? 'Never' : `every ${secs(v)}`)} onChange={v => set('flipEvery', v)} />
      {flips ? (
        <>
          <PaletteEditor second />
          <HStack gap={1}>
            <Button label="Swap the palettes" size="sm" variant="ghost" icon={<Icon icon={ArrowLeftRight} size={ICON} />} onClick={swapPalettes} />
          </HStack>
        </>
      ) : null}
      <Text type="supporting">
        {flips
          ? `The colors cut to the second palette after ${secs(c.flipEvery)}, and back again after as long. With the melt on, the old colors linger in the held blocks.`
          : 'Base fills the cells (and the background behind dots); Up, Down and Sideways color the sparks. Each runner draws its path in one of the line colors. Switch cuts to a second palette now and then.'}
      </Text>
    </InspectorSection>
  );
}

function ExportSection() {
  const s = useStore();
  const canVideo = videoSupported();
  const [w, h] = exportDims();
  const sendStill = async () => {
    const out = await stillBlob();
    if (!out) throw new Error('the render was canceled');
    return out;
  };
  return (
    <InspectorSection title="Export">
      <InspectorRow label="Size">
        {fixedSize(s.config.aspect, [s.config.customW, s.config.customH]) ? (
          <Text type="body">{fixedSizeLabel(s.config.aspect, [s.config.customW, s.config.customH])}</Text>
        ) : (
          <Selector
            label="Export size"
            isLabelHidden
            size="sm"
            width="100%"
            value={String(s.exportSize)}
            options={[1080, 1920, 2560, 3840].map(v => ({value: String(v), label: `${v} px long side`}))}
            onChange={v => setExportSize(Number(v))}
          />
        )}
      </InspectorRow>
      <SliderRow label="Length" value={s.config.length} min={2} max={120} step={1} format={v => `${v} s`} onChange={v => set('length', v)} />
      {s.exporting ? (
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <ProgressBar label={s.exporting.label} value={s.exporting.done} max={s.exporting.total} hasValueLabel formatValueLabel={(v, m) => `${v} / ${m} frames`} />
          </StackItem>
          <IconButton label="Cancel" tooltip="Cancel" size="sm" variant="ghost" icon={<Icon icon={X} size={ICON} />} onClick={cancelExportRun} />
        </HStack>
      ) : (
        <HStack gap={1} wrap="wrap">
          <Button label="Save PNG" size="sm" variant="secondary" icon={<Icon icon={Image} size={ICON} />} onClick={exportPNG} />
          <Button label="Save SVG" size="sm" variant="secondary" icon={<Icon icon={FileCode} size={ICON} />} onClick={exportSVG} />
          <Button label="Render MP4" size="sm" variant="secondary" icon={<Icon icon={Film} size={ICON} />} isDisabled={!canVideo} onClick={exportMP4} />
        </HStack>
      )}
      <SendToRow make={sendStill} isDisabled={!!s.exporting} onError={msg => toast(msg, 'error')} />
      <SaveRecipeRow kind="video" onSaved={name => toast(`Saved the recipe "${name}"`)} />
      <Text type="supporting">
        {`PNG and SVG save the frame on screen at ${w} × ${h}${s.config.melt > 0 ? ' (with the melt on, the PNG replays the run up to it)' : ''}; SVG leaves out the melt and glow. `}
        {canVideo ? `The MP4 is the whole ${s.config.length} s run from the start, at 30 fps.` : 'Video export needs Chrome or Edge.'}
      </Text>
    </InspectorSection>
  );
}

const openProjectFile = async () => { const [f] = await pickFiles('.json,application/json'); openProject(f); };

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
              description={`${PALETTES.find(p => p.id === l.config.palette)?.name ?? 'Custom colors'}, ${SHAPES[l.config.shape] ?? ''}${l.config.melt > 0 ? ', melt' : ''}`}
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
        <Button label="Open project" size="sm" variant="ghost" icon={<Icon icon={FolderOpen} size={ICON} />} onClick={openProjectFile} />
      </HStack>
      <Text type="supporting">A link or a project file holds the whole look, to share or keep. You can also drop a project file on the page.</Text>
    </InspectorSection>
  );
}
