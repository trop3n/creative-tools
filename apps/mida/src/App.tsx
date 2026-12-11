// MIDA: layered dot-grid systems. Each layer stamps marks on a lattice where its noise field
// passes a threshold, inside a region, from a seed; motions loop exactly. The page is the suite
// shell (ui/shell.tsx): System on the left, Layer and Scene tabs on the right, Export in the header.
import {useEffect, useState} from 'react';
import * as stylex from '@stylexjs/stylex';
import {LayerProvider} from '@astryxdesign/core/Layer';
import {Theme} from '@astryxdesign/core/theme';
import {useToast} from '@astryxdesign/core/Toast';
import {studioNextTheme} from '@studio/theme/next';
import {S, saved} from './engine/core.js';
import {openFile, init} from './engine/live.js';
import {Stage, StageToolbar, SystemPanel, LayerTab, SceneTab, ExportBody, ExportSubtitle} from './ui/views';
import {ToolShell, ExportDialog, type Appearance} from './ui/shell';

const styles = stylex.create({
  mark: {width: 'var(--spacing-5)', height: 'var(--spacing-5)', color: 'var(--color-accent)', flexShrink: 0},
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
  const [appearance, setAppearance] = useState<Appearance>(() => (saved.get('mode') as Appearance) || 'system');
  const [tab, setTab] = useState<string>(() => saved.get('tab', 'layer') || 'layer');
  const [exportOpen, setExportOpen] = useState(false);
  useDrop();
  useEffect(() => { init(); }, []);
  const openTab = (id: string) => { setTab(id); saved.set('tab', id); };

  return (
    <Theme theme={studioNextTheme} mode={appearance}>
      <LayerProvider>
        <ToastBridge />
        <ToolShell
          name="MIDA"
          subtitle="Dot-grid systems"
          mark={<Mark />}
          appearance={appearance}
          onAppearance={mode => { setAppearance(mode); saved.set('mode', mode); }}
          stage={<Stage />}
          stageLabel="Dot-grid systems"
          toolbar={<StageToolbar />}
          system={{label: 'System', content: <SystemPanel onEdit={() => openTab('layer')} />}}
          tabs={[
            {id: 'layer', label: 'Layer', content: <LayerTab />},
            {id: 'scene', label: 'Scene', content: <SceneTab />},
          ]}
          tab={tab}
          onTab={openTab}
          onExport={() => setExportOpen(true)}>
          <ExportDialog isOpen={exportOpen} onOpenChange={setExportOpen} subtitle={<ExportSubtitle />}>
            <ExportBody />
          </ExportDialog>
        </ToolShell>
      </LayerProvider>
    </Theme>
  );
}
