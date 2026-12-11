import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

function assetEmbedding(embedded) {
  const name = 'virtual:embedded-models';
  const id = '\0' + name;
  return {
    name: 'mare-embedded-models',
    resolveId(source) {
      if (source === name) return id;
    },
    load(source) {
      if (source !== id) return;
      const files = {};
      if (embedded) {
        const models = new URL('./public/models/', import.meta.url);
        for (const file of readdirSync(models).filter(file => file.endsWith('.glb'))) {
          files[file] = `data:model/gltf-binary;base64,${readFileSync(new URL(file, models)).toString('base64')}`;
        }
      }
      return `export default ${JSON.stringify(files)};`;
    }
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [assetEmbedding(mode === 'portable')],
  server: { host: '0.0.0.0', strictPort: true },
  preview: { host: '0.0.0.0', strictPort: true },
  build: { target: 'es2022' }
}));
