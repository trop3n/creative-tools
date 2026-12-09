// MIDA: layered dot-grid systems. Each layer stamps marks on a lattice where its noise field
// passes a threshold, inside a region, from a seed; motions loop exactly.
import {useEffect, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Drawer} from '@astryxdesign/core/Drawer';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {LayerProvider} from '@astryxdesign/core/Layer';
import {HStack, StackItem, Layout, LayoutContent, LayoutFooter, LayoutHeader, LayoutPanel} from '@astryxdesign/core/Layout';
import {ResizeHandle, useResizable} from '@astryxdesign/core/Resizable';
import {Section} from '@astryxdesign/core/Section';
import {Selector} from '@astryxdesign/core/Selector';
import {Text} from '@astryxdesign/core/Text';
import {Theme} from '@astryxdesign/core/theme';
import {useToast} from '@astryxdesign/core/Toast';
import {Settings2} from 'lucide-react';
import {studioTheme} from '@studio/theme';
import {S, saved} from './engine/core.js';
import {openFile, init} from './engine/live.js';
import {Stage, StageToolbar, Inspector} from './ui/views';
import {ICON} from './ui/parts';

type Mode = 'light' | 'dark' | 'system';
const HIDE_INSPECTOR = '@media (max-width: 899.98px)';
const styles = stylex.create({
  mark: {width: 'var(--spacing-5)', height: 'var(--spacing-5)', color: 'var(--color-accent)', flexShrink: 0},
  brand: {letterSpacing: '0.3em'},
  wideOnly: {display: {default: null, '@media (max-width: 599.98px)': 'none'}},
  foldsAtInspector: {display: {default: null, [HIDE_INSPECTOR]: 'none'}},
  narrowOnly: {display: {default: 'none', [HIDE_INSPECTOR]: 'flex'}}, // null in a media query sets nothing, so it would stay hidden
  toolBarCard: {maxWidth: '100%'},
});

/** A three-by-three grid of dots that grow toward one corner: the tool's mark. */
function Mark() {
  const dots = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) dots.push(<circle key={`${i}${j}`} cx={5 + i * 7} cy={5 + j * 7} r={1.2 + (i + j) * 0.55} fill="currentColor" />);
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...stylex.props(styles.mark)}>
      {dots}
    </svg>
  );
}

function ToastBridge() {
  const showToast = useToast();
  useEffect(() => {
    S.toast = (message: string, type: string) => showToast({body: message, type, isAutoHide: true, autoHideDuration: 3200} as any);
    return () => { S.toast = null; };
  }, [showToast]);
  return null;
}

/** Drop a project (.mida.json), a saved SVG or a picture anywhere. */
function useDrop() {
  useEffect(() => {
    const over = (ev: DragEvent) => ev.preventDefault();
    const drop = (ev: DragEvent) => {
      ev.preventDefault();
      const f = ev.dataTransfer?.files?.[0];
      if (f) openFile(f);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);
}

export default function App() {
  const [appearance, setAppearance] = useState<Mode>(() => (saved.get('mode') as Mode) || 'system');
  const inspector = useResizable({defaultSize: 330, minSize: 290, maxSize: 460});
  const [drawer, setDrawer] = useState(false);
  useDrop();
  useEffect(() => { init(); }, []);
  const label = 'Dot-grid systems';

  return (
    <Theme theme={studioTheme} mode={appearance}>
      <LayerProvider>
        <ToastBridge />
        <Section variant="section" padding={0} height="100%">
          <Layout
            height="fill"
            padding={0}
            header={
              <LayoutHeader hasDivider padding={2}>
                <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
                  <HStack gap={2} vAlign="center">
                    <Mark />
                    <Text type="label" weight="bold" xstyle={styles.brand}>MIDA</Text>
                    <Text type="supporting" xstyle={styles.wideOnly}>{label}</Text>
                  </HStack>
                  <HStack gap={1} vAlign="center">
                    <StackItem xstyle={styles.narrowOnly}>
                      <IconButton label="Open settings" tooltip="Settings" size="sm" variant="ghost" icon={<Icon icon={Settings2} size={ICON} />} onClick={() => setDrawer(true)} />
                    </StackItem>
                    <StackItem xstyle={styles.wideOnly}>
                      <Selector
                        label="Appearance"
                        isLabelHidden
                        size="sm"
                        variant="ghost"
                        width={120}
                        value={appearance}
                        options={[{value: 'system', label: 'System'}, {value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}]}
                        onChange={v => { setAppearance(v as Mode); saved.set('mode', v); }}
                      />
                    </StackItem>
                  </HStack>
                </HStack>
              </LayoutHeader>
            }
            content={
              <LayoutContent padding={0}>
                <Layout
                  height="fill"
                  content={
                    <LayoutContent padding={0}>
                      <Section variant="muted" padding={0} height="100%">
                        <Layout
                          height="fill"
                          padding={4}
                          content={
                            <LayoutContent padding={4} isScrollable={false} label={label}>
                              <Stage />
                            </LayoutContent>
                          }
                          footer={
                            <LayoutFooter>
                              <Center>
                                <Card padding={1} elevation="high" xstyle={styles.toolBarCard}>
                                  <StageToolbar />
                                </Card>
                              </Center>
                            </LayoutFooter>
                          }
                        />
                      </Section>
                    </LayoutContent>
                  }
                  end={
                    <>
                      <ResizeHandle resizable={inspector.props} isReversed isAlwaysVisible={false} pillPlacement="center" label="Resize settings panel" xstyle={styles.foldsAtInspector} />
                      <LayoutPanel resizable={inspector.props} hasDivider padding={0} isScrollable label={`${label} settings`} xstyle={styles.foldsAtInspector}>
                        <Inspector />
                      </LayoutPanel>
                    </>
                  }
                />
              </LayoutContent>
            }
          />
        </Section>
        <Drawer isOpen={drawer} onOpenChange={setDrawer} width={340} padding={0} label={`${label} settings`}>
          <Inspector />
        </Drawer>
      </LayerProvider>
    </Theme>
  );
}
