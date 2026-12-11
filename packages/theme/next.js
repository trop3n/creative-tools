// @studio/theme/next: the suite's next look (a pilot, first used by MIDA): Inter, filled fields,
// thin sliders, monochrome chrome. Import it instead of '@studio/theme' in an app entry:
//   import {studioNextTheme} from '@studio/theme/next';
//   <Theme theme={studioNextTheme}>…</Theme>
// The source is themes/studio-next/studio-next.theme.ts; rebuild it after a change with
//   npx astryx theme build themes/studio-next/studio-next.theme.ts   (run in this folder)
import './themes/studio-next/studio-next.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';

export {studioNextTheme} from './themes/studio-next/studio-next.js';
