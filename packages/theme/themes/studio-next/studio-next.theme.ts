// The suite's next look (a pilot, first used by MIDA with the suite shell): quiet, monochrome
// chrome so the artwork carries the color; Inter at 13 px with tabular numbers; filled fields
// instead of outlined ones; thin slider tracks with a small light thumb; tighter corners.
// It extends the studio theme. Change it here, then rebuild (in packages/theme):
//   npx astryx theme build themes/studio-next/studio-next.theme.ts
import {defineTheme} from '@astryxdesign/core/theme';
import {studioTheme} from '../studio/studio.theme';

const field = {
  backgroundColor: 'var(--color-background-muted)',
  borderColor: 'transparent',
  boxShadow: 'none',
};

export const studioNextTheme = defineTheme({
  extends: studioTheme,
  name: 'studio-next',
  typography: {
    scale: {base: 13, ratio: 1.2},
    body: {family: 'Inter', fallbacks: 'system-ui, sans-serif'},
    heading: {family: 'Inter', fallbacks: 'system-ui, sans-serif'},
    code: {family: 'JetBrains Mono', fallbacks: 'ui-monospace, monospace'},
  },
  tokens: {
    // Near-black in light mode, light gray in dark: the controls stay out of the artwork's way.
    '--color-accent': ['#242222', '#dfdfdf'],
    '--color-on-accent': ['#f7f7f7', '#1a1a1a'],
    '--color-accent-muted': ['#e6e6e6', '#3a3a3a'],
    '--color-track': ['#e3e3e3', '#3d3d3d'],
    '--color-background-muted': ['#f2f2f2', '#1f1f1f'],
    '--color-background-body': ['#ededed', '#141414'],
    '--color-background-surface': ['#fbfbfb', '#1c1c1c'],
    '--color-background-card': ['#fbfbfb', '#1c1c1c'],
    '--color-background-popover': ['#fbfbfb', '#242424'],
    '--color-border': ['#0000000f', '#ffffff14'],
    '--color-border-emphasized': ['#d6d6d6', '#454545'],
    '--radius-inner': '4px',
    '--radius-element': '6px',
    '--radius-container': '10px',
    '--size-element-sm': '26px',
    '--size-element-md': '32px',
  },
  components: {
    'slider': {base: {fontVariantNumeric: 'tabular-nums'}},
    'slider-track': {base: {height: '3px', backgroundColor: 'var(--color-track)'}},
    'slider-thumb': {
      base: {
        width: '14px',
        height: '14px',
        backgroundColor: 'light-dark(#fbfbfb, #dfdfdf)',
        boxShadow: '0 0 0 1px light-dark(#00000033, #00000066), 0 1px 3px light-dark(#00000033, #00000080)',
      },
    },
    'selector': {'variant:input': field},
    'text-input': {base: field},
    'segmented-control': {base: {backgroundColor: 'var(--color-background-muted)'}},
    'button': {'variant:secondary': {backgroundColor: 'var(--color-background-muted)', borderColor: 'transparent'}},
  },
});
