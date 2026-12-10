// The suite's tool shell (a pilot, first used by MIDA). The settings are split by what they
// change: what you're making on the left (the System panel: starters, layers, saved looks),
// what the selection and the whole scene do on the right (tabs), and every way out of the tool
// behind one Export button in the header. Under 1200 px the left panel folds into the right one
// as its first tab; under 900 px both move into a bottom sheet that leaves the stage in view.
// Tool-agnostic: the other tools adopt it by copying this file unchanged, like ui/suite.tsx.
import {useEffect, useState, useSyncExternalStore, type ReactNode} from 'react';
import * as stylex from '@stylexjs/stylex';
import {BottomSheet} from '@astryxdesign/core/BottomSheet';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {DropdownMenu} from '@astryxdesign/core/DropdownMenu';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {InfoTip} from '@astryxdesign/core/InfoTip';
import {HStack, VStack, Layout, LayoutContent, LayoutFooter, LayoutHeader, LayoutPanel} from '@astryxdesign/core/Layout';
import {ResizeHandle, useResizable} from '@astryxdesign/core/Resizable';
import {Section} from '@astryxdesign/core/Section';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {Text} from '@astryxdesign/core/Text';
import {Check, Download, Monitor, Moon, SlidersHorizontal, Sun} from 'lucide-react';

export type ShellWidth = 'wide' | 'medium' | 'narrow';
export type Appearance = 'light' | 'dark' | 'system';
export interface PanelTab {id: string; label: string; content: ReactNode}

const WIDE = '(min-width: 1200px)';
const MEDIUM = '(min-width: 900px)';
const styles = stylex.create({
  brand: {letterSpacing: '0.3em'},
  wideOnly: {display: {default: null, '@media (max-width: 599.98px)': 'none'}},
  toolBarCard: {maxWidth: '100%'},
  // With the settings sheet up on a phone (a 'capped' sheet, about 62% of the screen), the stage
  // fits into the part above it.
  roomForSheet: {paddingBlockEnd: '60dvh'},
});

function subscribe(onChange: () => void) {
  const queries = [matchMedia(WIDE), matchMedia(MEDIUM)];
  for (const q of queries) q.addEventListener('change', onChange);
  return () => { for (const q of queries) q.removeEventListener('change', onChange); };
}
const readWidth = (): ShellWidth => (matchMedia(WIDE).matches ? 'wide' : matchMedia(MEDIUM).matches ? 'medium' : 'narrow');
/** Which layout the window gets: wide (two panels), medium (one, with System as a tab) or narrow (a sheet). */
export function useShellWidth(): ShellWidth {
  return useSyncExternalStore(subscribe, readWidth, () => 'wide');
}

/**
 * A settings group: a title (with an optional hint behind an info button) and its rows. A
 * collapsible group starts closed unless told otherwise and shows its hint inline, since a
 * button can't sit inside the trigger.
 */
export function PanelSection({title, hint, isCollapsible, defaultIsOpen, children}: {
  title: string; hint?: ReactNode; isCollapsible?: boolean; defaultIsOpen?: boolean; children: ReactNode;
}) {
  if (isCollapsible) {
    return (
      <Section padding={3} dividers={['bottom']}>
        <Collapsible trigger={<Text type="label" weight="semibold">{title}</Text>} defaultIsOpen={defaultIsOpen ?? false}>
          <VStack gap={3}>
            {children}
            {hint ? <Text type="supporting">{hint}</Text> : null}
          </VStack>
        </Collapsible>
      </Section>
    );
  }
  return (
    <Section padding={3} dividers={['bottom']}>
      <VStack gap={3}>
        <HStack gap={1} vAlign="center">
          <Text type="label" weight="semibold">{title}</Text>
          {hint ? <InfoTip content={hint} label={`About ${title}`} size="xsm" /> : null}
        </HStack>
        {children}
      </VStack>
    </Section>
  );
}

/** Tabs over a scrolling panel. In a sheet (isFill false) the sheet does the scrolling. */
export function PanelTabs({label, tabs, value, onChange, isFill = true}: {
  label: string; tabs: PanelTab[]; value: string; onChange: (id: string) => void; isFill?: boolean;
}) {
  const active = tabs.find(t => t.id === value) || tabs[0];
  const strip = (
    <TabList role="tablist" aria-label={label} value={active.id} onChange={onChange} layout="fill" hasDivider size="md">
      {tabs.map(t => (
        <Tab key={t.id} value={t.id} label={t.label} panelId={`panel-${t.id}`} />
      ))}
    </TabList>
  );
  if (!isFill) {
    return (
      <VStack gap={0}>
        {strip}
        <Section padding={0} role="tabpanel" id={`panel-${active.id}`} aria-label={active.label}>
          {active.content}
        </Section>
      </VStack>
    );
  }
  return (
    <Layout
      height="fill"
      padding={0}
      header={<LayoutHeader padding={0}>{strip}</LayoutHeader>}
      content={
        <LayoutContent padding={0} role="tabpanel" id={`panel-${active.id}`} label={active.label}>
          {active.content}
        </LayoutContent>
      }
    />
  );
}

const APPEARANCES: {value: Appearance; label: string; icon: typeof Sun}[] = [
  {value: 'system', label: 'Match the device', icon: Monitor},
  {value: 'light', label: 'Light', icon: Sun},
  {value: 'dark', label: 'Dark', icon: Moon},
];
/** Light, dark or the device's choice, from an icon in the header. */
export function AppearanceMenu({value, onChange}: {value: Appearance; onChange: (mode: Appearance) => void}) {
  const current = APPEARANCES.find(a => a.value === value) || APPEARANCES[0];
  return (
    <DropdownMenu
      renderTrigger={props => <IconButton {...props} label="Appearance" tooltip="Appearance" size="sm" variant="ghost" icon={<Icon icon={current.icon} size="sm" />} />}
      menuWidth={200}
      alignment="end"
      items={APPEARANCES.map(a => ({label: a.label, icon: a.icon, endContent: a.value === value ? <Icon icon={Check} size="sm" /> : undefined, onClick: () => onChange(a.value)}))}
    />
  );
}

/** The Export dialog: a title with the output size, then groups (Image, Video, Web, Share). */
export function ExportDialog({isOpen, onOpenChange, subtitle, children}: {
  isOpen: boolean; onOpenChange: (open: boolean) => void; subtitle?: ReactNode; children: ReactNode;
}) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={560} maxHeight="88dvh" padding={0}>
      <Section padding={3} dividers={['bottom']}>
        <DialogHeader title="Export" subtitle={subtitle} onOpenChange={onOpenChange} />
      </Section>
      <VStack gap={0}>{children}</VStack>
    </Dialog>
  );
}

/**
 * The page: header (mark, name, appearance, Settings on phones, Export), the System panel,
 * the stage with its floating tool bar, and the tabbed settings panel. `tab` names the open
 * tab; the System tab only exists while the left panel is folded away.
 */
export function ToolShell({name, subtitle, mark, appearance, onAppearance, stage, stageLabel, toolbar, system, tabs, tab, onTab, onExport, isExportDisabled, children}: {
  name: string; subtitle: string; mark: ReactNode;
  appearance: Appearance; onAppearance: (mode: Appearance) => void;
  stage: ReactNode; stageLabel: string; toolbar: ReactNode;
  system: {label: string; content: ReactNode}; tabs: PanelTab[]; tab: string; onTab: (id: string) => void;
  onExport: () => void; isExportDisabled?: boolean; children?: ReactNode;
}) {
  const width = useShellWidth();
  const left = useResizable({defaultSize: 288, minSize: 248, maxSize: 380});
  const right = useResizable({defaultSize: 340, minSize: 300, maxSize: 460});
  const [sheet, setSheet] = useState(false);
  useEffect(() => { if (width !== 'narrow') setSheet(false); }, [width]);
  const allTabs = width === 'wide' ? tabs : [{id: 'system', label: system.label, content: system.content}, ...tabs];
  const current = allTabs.some(t => t.id === tab) ? tab : allTabs[width === 'wide' ? 0 : 1]?.id || allTabs[0].id;
  const settingsLabel = `${name} settings`;

  return (
    <Section variant="section" padding={0} height="100%">
      <Layout
        height="fill"
        padding={0}
        header={
          <LayoutHeader hasDivider padding={2}>
            <HStack gap={3} vAlign="center" hAlign="between">
              <HStack gap={2} vAlign="center">
                {mark}
                <Text type="label" weight="bold" xstyle={styles.brand}>{name}</Text>
                <Text type="supporting" xstyle={styles.wideOnly}>{subtitle}</Text>
              </HStack>
              <HStack gap={1} vAlign="center">
                <AppearanceMenu value={appearance} onChange={onAppearance} />
                {width === 'narrow' ? (
                  <IconButton label={sheet ? 'Close settings' : 'Open settings'} tooltip="Settings" size="sm" variant={sheet ? 'secondary' : 'ghost'} icon={<Icon icon={SlidersHorizontal} size="sm" />} onClick={() => setSheet(!sheet)} />
                ) : null}
                <Button label="Export" size="sm" variant="primary" icon={<Icon icon={Download} size="sm" />} isDisabled={isExportDisabled} onClick={onExport} />
              </HStack>
            </HStack>
          </LayoutHeader>
        }
        content={
          <LayoutContent padding={0}>
            <Layout
              height="fill"
              start={
                width === 'wide' ? (
                  <>
                    <LayoutPanel resizable={left.props} hasDivider padding={0} isScrollable label={system.label}>
                      {system.content}
                    </LayoutPanel>
                    <ResizeHandle resizable={left.props} isAlwaysVisible={false} pillPlacement="center" label={`Resize the ${system.label} panel`} />
                  </>
                ) : undefined
              }
              content={
                <LayoutContent padding={0}>
                  <Section variant="muted" padding={0} height="100%">
                    <Layout
                      height="fill"
                      padding={4}
                      content={
                        <LayoutContent padding={4} isScrollable={false} label={stageLabel} xstyle={sheet ? styles.roomForSheet : undefined}>
                          {stage}
                        </LayoutContent>
                      }
                      footer={
                        sheet ? undefined : <LayoutFooter>
                          <Center>
                            <Card padding={1} elevation="high" xstyle={styles.toolBarCard}>
                              {toolbar}
                            </Card>
                          </Center>
                        </LayoutFooter>
                      }
                    />
                  </Section>
                </LayoutContent>
              }
              end={
                width !== 'narrow' ? (
                  <>
                    <ResizeHandle resizable={right.props} isReversed isAlwaysVisible={false} pillPlacement="center" label="Resize the settings panel" />
                    <LayoutPanel resizable={right.props} hasDivider padding={0} isScrollable={false} label={settingsLabel}>
                      <PanelTabs label={settingsLabel} tabs={allTabs} value={current} onChange={onTab} />
                    </LayoutPanel>
                  </>
                ) : undefined
              }
            />
          </LayoutContent>
        }
      />
      {width === 'narrow' ? (
        <BottomSheet isOpen={sheet} onOpenChange={setSheet} label={settingsLabel} hasScrim={false} height="capped" padding={0}>
          <PanelTabs label={settingsLabel} tabs={allTabs} value={current} onChange={onTab} isFill={false} />
        </BottomSheet>
      ) : null}
      {children}
    </Section>
  );
}
