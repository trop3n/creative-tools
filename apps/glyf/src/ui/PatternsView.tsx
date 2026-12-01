// Patterns: a gallery of layouts (rail), the pattern itself as live SVG (stage), and its
// settings, glyphs, colors, frame and exports (inspector), after Book of Shapes' pattern pages.
import {useEffect} from 'react';
import * as stylex from '@stylexjs/stylex';
import {Button} from '@astryxdesign/core/Button';
import {Center} from '@astryxdesign/core/Center';
import {ClickableCard} from '@astryxdesign/core/ClickableCard';
import {Grid} from '@astryxdesign/core/Grid';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {HStack, StackItem, VStack} from '@astryxdesign/core/Layout';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {SelectableCard} from '@astryxdesign/core/SelectableCard';
import {Selector} from '@astryxdesign/core/Selector';
import {Slider} from '@astryxdesign/core/Slider';
import {Switch} from '@astryxdesign/core/Switch';
import {Text} from '@astryxdesign/core/Text';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {ChevronLeft, ChevronRight, ClipboardCopy, Dices, Download, Link, Minus, Plus, RotateCcw, Shuffle} from 'lucide-react';
import {CUSTOM, FRAME_RATIOS, frameIds, frameLabel} from '@studio/core/frames';
import {S, useStore, toast, PALETTES, MAX_PALETTE} from '../engine/store.js';
import {LAYOUTS, PICKS, TAGS} from '../engine/layouts.js';
import {
  PA, LONG_SIDES, layoutOf, paramsOf, glyphsOf, pickedIds, shownLayouts, stageNow, thumbOf, outSize, fixedNow,
  savePatternSVG, copyPatternSVG, savePatternPNG, copyPatternLink, patternPngBlob,
} from '../engine/pattern-app.js';
import {CustomSizeRow, GlyphArt, ICON, InspectorRow, InspectorSection, PresetChip, SliderRow, Swatch} from './parts';
import {SaveRecipeRow, SendToRow, SuitePaletteRow} from './suite';

const INKS = ['#00304e', '#242222', '#4c3046', '#c99530', '#90a344', '#ffffff'];
const PAPERS = ['#dfdfdf', '#ffffff', '#242222', '#00304e', '#4c3046', '#c99530'];
const FRAMES = frameIds(FRAME_RATIOS).map(k => ({value: k, label: frameLabel(k)}));
const PICK_HINT: Record<string, string> = {
  field: 'By field: the lightest glyph where the pattern runs low, the heaviest where it runs high.',
  random: 'Random: any of the glyphs, fixed by the seed.',
  turn: 'In turn: the glyphs take turns by row, ring, spoke or cube face, depending on the pattern.',
};
const decimals = (step: number) => (step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)));

const styles = stylex.create({
  // The SVG keeps its pixel size and scales down to fit the stage on both axes.
  stage: {
    display: 'block', maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', minWidth: 0, minHeight: 0,
    borderRadius: 'var(--radius-container)', boxShadow: 'var(--shadow-med)',
  },
  frame: {position: 'relative', overflow: 'hidden', minHeight: 0},
  thumb: {display: 'block', width: '100%', height: 'auto', aspectRatio: '1', borderRadius: 'var(--radius-inner)'},
  activeTile: {outlineWidth: '2px', outlineStyle: 'solid', outlineColor: 'var(--color-accent)', outlineOffset: '-1px'},
  numberBox: {flexShrink: 0},
});

/** ← and → step through the gallery (not while typing or on a slider). */
export function usePatternKeys() {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (S.view !== 'patterns' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const t = ev.target as HTMLElement;
      if (t && t.matches && t.matches('input,textarea,select,[role="slider"],[role="radio"],[role="tab"],[role="option"],[role="combobox"]')) return;
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); PA.step(-1); }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); PA.step(1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/* ================= rail: the gallery ================= */
export function PatternsRail() {
  const {pat} = useStore();
  return (
    <VStack gap={3}>
      <Text type="supporting">
        {LAYOUTS.length} patterns made of your glyphs. Pick one, tune it, and save it as SVG.
      </Text>
      <HStack gap={1} wrap="wrap">
        {['', ...TAGS].map(t => (
          <Button key={t || 'all'} label={t || 'All'} size="sm" variant={pat.tag === t ? 'primary' : 'ghost'} onClick={() => PA.tag(t)} />
        ))}
      </HStack>
      <Grid columns={{minWidth: 96}} gap={2}>
        {shownLayouts().map(l => (
          <ClickableCard key={l.id} label={`Open ${l.name}`} padding={1} onClick={() => PA.pick(l.id)} xstyle={pat.id === l.id ? styles.activeTile : undefined}>
            <VStack gap={1}>
              <img src={thumbOf(l.id)} alt="" {...stylex.props(styles.thumb)} />
              <Text type="label" maxLines={1}>
                {l.name}
              </Text>
            </VStack>
          </ClickableCard>
        ))}
      </Grid>
    </VStack>
  );
}

/* ================= stage ================= */
export function PatternsStage() {
  useStore();
  const st = stageNow(), [w, h] = outSize(), l = layoutOf(), n = glyphsOf().length;
  return (
    <VStack gap={2} height="100%">
      <StackItem size="fill">
        <Center width="100%" height="100%" xstyle={styles.frame}>
          <img src={st.url} alt={`The ${l.name} pattern`} {...stylex.props(styles.stage)} />
        </Center>
      </StackItem>
      <HStack gap={3} hAlign="between">
        <Text type="supporting" hasTabularNumbers>
          {st.marks.toLocaleString()} marks · {n} glyph{n === 1 ? '' : 's'} · {w} × {h} px
        </Text>
        <Text type="supporting" maxLines={1}>
          ← → for the next pattern
        </Text>
      </HStack>
    </VStack>
  );
}

export function PatternsToolbar() {
  const {pat} = useStore();
  const list = shownLayouts().length ? shownLayouts() : LAYOUTS, i = list.findIndex(l => l.id === pat.id);
  return (
    <Toolbar
      label="Pattern"
      size="sm"
      startContent={
        <>
          <IconButton label="Previous pattern" tooltip="Previous (←)" size="sm" variant="ghost" icon={<Icon icon={ChevronLeft} size={ICON} />} onClick={() => PA.step(-1)} />
          <Text type="label" hasTabularNumbers maxLines={1}>
            {layoutOf().name}
          </Text>
          <Text type="supporting" hasTabularNumbers>
            {i >= 0 ? `${i + 1} / ${list.length}` : ''}
          </Text>
          <IconButton label="Next pattern" tooltip="Next (→)" size="sm" variant="ghost" icon={<Icon icon={ChevronRight} size={ICON} />} onClick={() => PA.step(1)} />
          <IconButton label="New seed" tooltip="New seed" size="sm" variant="ghost" icon={<Icon icon={Dices} size={ICON} />} onClick={PA.reseed} />
          <Button label="SVG" size="sm" variant="ghost" icon={<Icon icon={Download} size={ICON} />} onClick={savePatternSVG} />
          <Button label="Copy SVG" size="sm" variant="ghost" icon={<Icon icon={ClipboardCopy} size={ICON} />} onClick={copyPatternSVG} />
          <Button label="PNG" size="sm" variant="ghost" icon={<Icon icon={Download} size={ICON} />} onClick={savePatternPNG} />
        </>
      }
    />
  );
}

/* ================= inspector ================= */
type Param = {key: string; label: string; min?: number; max?: number; step?: number; options?: {v: string; l: string}[]};

/** A setting: a slider with a number box beside it, or a choice. */
function ParamRow({q, value}: {q: Param; value: any}) {
  if (q.options) {
    return (
      <InspectorRow label={q.label}>
        {q.options.length <= 3 ? (
          <SegmentedControl label={q.label} size="sm" layout="fill" value={value} onChange={v => PA.set(q.key, v)}>
            {q.options.map(o => (
              <SegmentedControlItem key={o.v} value={o.v} label={o.l} />
            ))}
          </SegmentedControl>
        ) : (
          <Selector label={q.label} isLabelHidden size="sm" width="100%" value={value} options={q.options.map(o => ({value: o.v, label: o.l}))} onChange={v => PA.set(q.key, v)} />
        )}
      </InspectorRow>
    );
  }
  const step = q.step ?? 1, dec = decimals(step);
  return (
    <InspectorRow label={q.label}>
      <StackItem size="fill">
        <Slider label={q.label} isLabelHidden min={q.min} max={q.max} step={step} value={value} onChange={(v: number) => PA.set(q.key, v)} valueDisplay="none" />
      </StackItem>
      <StackItem xstyle={styles.numberBox}>
        <NumberInput
          label={q.label}
          isLabelHidden
          size="sm"
          width={76}
          min={q.min}
          max={q.max}
          step={step}
          isIntegerOnly={step >= 1}
          isWheelEnabled={false}
          value={value}
          formatValue={v => v.toFixed(dec)}
          onChange={v => PA.set(q.key, v)}
        />
      </StackItem>
    </InspectorRow>
  );
}

function PatternPalette() {
  const {pat} = useStore();
  const pal: string[] = pat.palette, preset = PALETTES.find(p => p.colors.join() === pal.join()), p = paramsOf();
  const setPal = (next: string[]) => PA.setOpt('palette', next);
  return (
    <>
      <InspectorRow label="Palette">
        <Selector
          label="Palette preset"
          isLabelHidden
          size="sm"
          width="100%"
          value={preset ? preset.id : 'custom'}
          options={[...PALETTES.map(x => ({value: x.id, label: x.name})), ...(preset ? [] : [{value: 'custom', label: 'Custom'}])]}
          onChange={v => { const x = PALETTES.find(q => q.id === v); if (x) setPal(x.colors.slice()); }}
        />
      </InspectorRow>
      <InspectorRow label="Colors">
        {pal.map((c, i) => (
          <Swatch key={i} label={`Palette color ${i + 1}`} value={c} onChange={v => setPal(pal.map((x, j) => (j === i ? v : x)))} />
        ))}
        <IconButton label="Add a color" tooltip="Add a color" size="sm" variant="ghost" isDisabled={pal.length >= MAX_PALETTE} icon={<Icon icon={Plus} size={ICON} />} onClick={() => setPal([...pal, pal[pal.length - 1]])} />
        <IconButton label="Remove the last color" tooltip="Remove the last color" size="sm" variant="ghost" isDisabled={pal.length <= 1} icon={<Icon icon={Minus} size={ICON} />} onClick={() => setPal(pal.slice(0, -1))} />
      </InspectorRow>
      <SuitePaletteRow colors={pal} onUse={c => setPal(c.slice(0, MAX_PALETTE))} onSaved={n => toast(`Saved "${n}" to the suite palettes`)} />
      <InspectorRow label="Order">
        <SegmentedControl label="Which color each mark takes" size="sm" layout="fill" value={p.cpick} onChange={v => PA.set('cpick', v)}>
          {PICKS.map(o => (
            <SegmentedControlItem key={o.v} value={o.v} label={o.l} />
          ))}
        </SegmentedControl>
      </InspectorRow>
    </>
  );
}

export function PatternsInspector() {
  const s = useStore();
  const l = layoutOf(), p = paramsOf(), P = s.pat, picked = pickedIds(), fixed = fixedNow(), [w, h] = outSize();
  const recipeGlyphs = !!(s.patTemp && s.patTemp.id === l.id);
  return (
    <>
      <InspectorSection title={l.name}>
        <Text type="supporting">{l.about}</Text>
        {l.params.map(q => (
          <ParamRow key={q.key} q={q} value={p[q.key]} />
        ))}
        <HStack gap={1} wrap="wrap">
          <Button label="New seed" size="sm" variant="secondary" icon={<Icon icon={Dices} size={ICON} />} onClick={PA.reseed} />
          <Button label="Shuffle" size="sm" variant="ghost" icon={<Icon icon={Shuffle} size={ICON} />} onClick={PA.shuffle} />
          <Button label="Reset" size="sm" variant="ghost" icon={<Icon icon={RotateCcw} size={ICON} />} onClick={PA.reset} />
        </HStack>
        <Text type="supporting">Shuffle tries a variation near this look. Reset brings back the pattern’s own settings and glyphs.</Text>
      </InspectorSection>

      <InspectorSection title="Glyphs">
        {recipeGlyphs ? <Text type="supporting">Showing a recipe’s own glyphs. Pick glyphs here to use yours again.</Text> : null}
        <Grid columns={{minWidth: 44}} gap={1}>
          {s.lib.shapes.filter(g => g.els.length).map(g => (
            <SelectableCard key={g.id} label={g.name} padding={0.5} isSelected={picked.includes(g.id)} onChange={() => PA.toggleGlyph(g.id)}>
              <GlyphArt shape={g} place={'pat-' + g.id} />
            </SelectableCard>
          ))}
        </Grid>
        <InspectorRow label="Order">
          <SegmentedControl label="Which glyph each mark takes" size="sm" layout="fill" value={p.pick} onChange={v => PA.set('pick', v)}>
            {PICKS.map(o => (
              <SegmentedControlItem key={o.v} value={o.v} label={o.l} />
            ))}
          </SegmentedControl>
        </InspectorRow>
        <Text type="supporting">{PICK_HINT[p.pick]} Draw new glyphs, or change these, in Shapes.</Text>
      </InspectorSection>

      <InspectorSection title="Color">
        <SegmentedControl label="Color mode" size="sm" layout="fill" value={P.color} onChange={v => PA.setOpt('color', v)}>
          <SegmentedControlItem value="ink" label="One ink" />
          <SegmentedControlItem value="palette" label="Palette" />
        </SegmentedControl>
        {P.color === 'ink' || l.id === 'streams' ? (
          <InspectorRow label={P.color === 'ink' ? 'Ink' : 'Lines'}>
            {INKS.map(c => (
              <PresetChip key={c} label="Ink" color={c} isOn={P.ink === c} onPick={() => PA.setOpt('ink', c)} />
            ))}
            <Swatch label="Custom ink" value={P.ink} onChange={v => PA.setOpt('ink', v)} />
          </InspectorRow>
        ) : null}
        {P.color === 'palette' ? <PatternPalette /> : null}
        <InspectorRow label="Paper">
          {PAPERS.map(c => (
            <PresetChip key={c} label="Paper" color={c} isOn={P.paper === c} onPick={() => PA.setOpt('paper', c)} />
          ))}
          <Swatch label="Custom paper" value={P.paper} onChange={v => PA.setOpt('paper', v)} />
        </InspectorRow>
        <Switch label="Transparent background" size="sm" value={!!P.transparent} onChange={v => PA.setOpt('transparent', v)} />
      </InspectorSection>

      <InspectorSection title="Frame">
        <InspectorRow label="Frame">
          <Selector label="Frame shape" isLabelHidden size="sm" width="100%" value={P.frame} options={FRAMES} onChange={v => PA.setOpt('frame', v)} />
        </InspectorRow>
        {P.frame === CUSTOM.id ? <CustomSizeRow w={P.customW} h={P.customH} onChange={(k, v) => PA.setOpt(k, v)} /> : null}
        {fixed ? null : (
          <InspectorRow label="Size">
            <SegmentedControl label="Size of the long side" size="sm" layout="fill" value={String(P.long)} onChange={v => PA.setOpt('long', +v)}>
              {LONG_SIDES.map(n => (
                <SegmentedControlItem key={n} value={String(n)} label={String(n)} />
              ))}
            </SegmentedControl>
          </InspectorRow>
        )}
        <SliderRow label="Margin" value={P.margin} min={0} max={0.3} step={0.01} format={v => Math.round(v * 100) + '%'} onChange={v => PA.setOpt('margin', v)} />
        <Text type="supporting" hasTabularNumbers>
          SVG and PNG come out at {w} × {h} px. Patterns fill the frame, so a new shape lays them out again rather than cropping.
        </Text>
      </InspectorSection>

      <InspectorSection title="Export">
        <HStack gap={1} wrap="wrap">
          <Button label="Save SVG" size="sm" variant="primary" icon={<Icon icon={Download} size={ICON} />} onClick={savePatternSVG} />
          <Button label="Copy SVG" size="sm" icon={<Icon icon={ClipboardCopy} size={ICON} />} onClick={copyPatternSVG} />
          <Button label="Save PNG" size="sm" icon={<Icon icon={Download} size={ICON} />} onClick={savePatternPNG} />
          <Button label="Copy link" size="sm" variant="ghost" icon={<Icon icon={Link} size={ICON} />} onClick={copyPatternLink} />
        </HStack>
        <Text type="supporting">
          Copy SVG writes every mark out as plain shapes in its own color, ready to paste into Figma. Save SVG reuses one copy of each glyph, so the file stays small, and keeps its settings: drop it back on Patterns to carry on. The link carries the settings and the glyphs.
        </Text>
        <SendToRow make={patternPngBlob} onError={msg => toast(msg, 'error')} />
        <SaveRecipeRow kind="image" onSaved={name => toast(`Saved the recipe "${name}"`)} />
      </InspectorSection>
    </>
  );
}
