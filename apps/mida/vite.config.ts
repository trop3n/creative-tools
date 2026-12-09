import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {studioApp} from '@studio/build';

// The HTML export carries MIDA's runtime (packages/core/src/mida/runtime.js) bundled into one
// small script; `import runtime from 'virtual:mida-runtime'` gives it as a string.
const entry = fileURLToPath(new URL('../../packages/core/src/mida/runtime.js', import.meta.url));
const ID = 'virtual:mida-runtime', RESOLVED = '\0' + ID;
const midaRuntime = {
  name: 'mida-runtime',
  resolveId: (id: string) => (id === ID ? RESOLVED : null),
  async load(id: string) {
    if (id !== RESOLVED) return null;
    const out = await build({entryPoints: [entry], bundle: true, format: 'iife', minify: true, write: false, metafile: true, target: 'es2020', legalComments: 'none'});
    for (const f of Object.keys(out.metafile.inputs)) this.addWatchFile(resolve(f));
    return `export default ${JSON.stringify(out.outputFiles[0].text)};`;
  },
};

export default defineConfig(env => {
  const base = studioApp({port: 5190})(env);
  return {...base, plugins: [...base.plugins, midaRuntime]};
});
