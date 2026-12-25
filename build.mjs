// Produce un unico file HTML che si apre con un doppio clic, anche senza internet.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', loader: { '.jpg': 'dataurl' }, write: false, legalComments: 'inline' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = await readFile('src/index.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/simulatore-spaziale.html', html.replace('/*APP*/', () => js));
console.log('dist/simulatore-spaziale.html', Math.round(js.length / 1024), 'KB');
