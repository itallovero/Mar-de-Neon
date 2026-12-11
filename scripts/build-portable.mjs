import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { build } from 'vite';

const directory = await mkdtemp(join(tmpdir(), 'mare-de-neon-'));
const output = resolve(process.argv[2] ?? 'Maré de Neon.html');

try {
  await build({
    mode: 'portable',
    build: { outDir: directory, emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  });
  let html = await readFile(join(directory, 'index.html'), 'utf8');
  for (const [tag, file] of html.matchAll(/<script type="module"[^>]+src="\.\/([^"]+)"[^>]*><\/script>/g)) {
    const js = await readFile(join(directory, file), 'utf8');
    html = html.replace(tag, () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`);
  }
  for (const [tag, file] of html.matchAll(/<link rel="stylesheet"[^>]+href="\.\/([^"]+)"[^>]*>/g)) {
    const css = await readFile(join(directory, file), 'utf8');
    html = html.replace(tag, () => `<style>${css}</style>`);
  }
  const license = await readFile(join(directory, 'licenses/three.txt'), 'utf8');
  html = html.replace('</head>', () => `<!--\n${license}\n-->\n</head>`);
  const icon = await readFile(join(directory, 'icon.svg'));
  html = html.replace('./icon.svg', `data:image/svg+xml;base64,${icon.toString('base64')}`);
  if (html.includes('./assets/') || !html.includes('data:model/gltf-binary;base64,')) {
    throw new Error('Recursos essenciais não foram incorporados ao HTML.');
  }
  await writeFile(output, html);
  console.log(output);
} finally {
  await rm(directory, { force: true, recursive: true });
}
