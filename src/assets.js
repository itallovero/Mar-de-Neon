import embeddedModels from 'virtual:embedded-models';

export function modelUrl(name) {
  return embeddedModels[name] ?? `${import.meta.env.BASE_URL}models/${name}`;
}
