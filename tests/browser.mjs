import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const base = process.env.MARE_TEST_URL ?? 'http://127.0.0.1:3000/';
const output = process.env.MARE_TEST_OUTPUT ?? 'test-results';
const release = process.env.MARE_RELEASE_URL;
const portable = process.env.MARE_PORTABLE_URL;
const soft = process.env.MARE_CHROMIUM_SOFTWARE !== '0';
await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.MARE_CHROMIUM_BIN ?? '/usr/bin/chromium',
  args: ['--no-sandbox', ...(soft ? [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'
  ] : [])]
});
const checks = [];
const errors = [];
const witness = label => { checks.push(label); console.log('OK', label); };

async function newPage(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.setDefaultTimeout(55000);
  return page;
}

async function enter(page) {
  await page.locator('#startup').waitFor({ state: 'hidden' });
  await page.locator('#start-game').click({ force: true });
  await page.locator('#mn-objective').waitFor({ state: 'visible' });
}

async function waitState(page, expression, threshold) {
  await page.waitForFunction(({ expression, threshold }) => {
    const state = window.__bruma?.snapshot();
    if (!state) return false;
    switch (expression) {
      case 'xBelow': return state.x < threshold;
      case 'xAbove': return state.x > threshold;
      case 'zBelow': return state.z < threshold;
      case 'zAbove': return state.z > threshold;
      case 'air': return state.y > 0.4;
      case 'ground': return state.y === 0;
      case 'speed': return state.speed > threshold;
      case 'reverse': return state.speed < threshold;
      default: return false;
    }
  }, { expression, threshold });
}

async function holdUntil(page, key, expression, threshold, sprint = false) {
  if (sprint) await page.keyboard.down('ShiftLeft');
  await page.keyboard.down(key);
  try { await waitState(page, expression, threshold); }
  finally {
    await page.keyboard.up(key);
    if (sprint) await page.keyboard.up('ShiftLeft');
  }
}

try {
  const page = await newPage(880, 540);
  await page.goto(base);
  await page.locator('#startup').waitFor({ state: 'hidden' });
  await page.locator('#open-controls').click({ force: true });
  await page.locator('#mn-quality').selectOption('low');
  await page.locator('#mn-volume').fill('0');
  await page.locator('#resume-game').click({ force: true });
  await enter(page);
  const snapshot = () => page.evaluate(() => window.__bruma.snapshot());
  const original = await snapshot();
  assert.ok(original.traffic >= 20 && original.pedestrians > 0);
  await page.waitForFunction(value => window.__bruma.snapshot().movingTraffic.some(
    ([x, z], i) => Math.hypot(x - value[i][0], z - value[i][1]) > 1), original.movingTraffic);
  witness(`Inicialização WebGL, HUD, ${original.traffic} veículos, trânsito em movimento e ${original.pedestrians} pedestres`);

  await page.keyboard.press('Space');
  await waitState(page, 'air');
  await waitState(page, 'ground');
  const cameraBefore = (await snapshot()).camera;
  await page.mouse.move(540, 350);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(428, 350, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  await page.waitForFunction(position => {
    const current = window.__bruma.snapshot().camera;
    return Math.hypot(current[0] - position[0], current[2] - position[2]) > 0.6;
  }, cameraBefore);
  await page.reload();
  await enter(page);
  witness('Salto, retorno ao solo e rotação da câmera com o mouse');

  await page.keyboard.press('KeyM');
  await page.locator('#mn-map').waitFor({ state: 'visible' });
  await page.screenshot({ path: join(output, 'mapa.png') });
  await page.keyboard.press('Escape');
  await page.locator('#mn-map').waitFor({ state: 'hidden' });
  await page.keyboard.press('KeyR');
  assert.equal((await snapshot()).station, 1);
  await page.keyboard.press('KeyC');
  await page.locator('#mn-cinematic').waitFor({ state: 'visible' });
  await page.keyboard.press('KeyC');
  await page.keyboard.press('Escape');
  await page.locator('#resume-game').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#mn-quality').inputValue(), 'low');
  assert.equal(await page.locator('#mn-volume').inputValue(), '0');
  await page.locator('#resume-game').click({ force: true });
  witness('Mapa, rádio, câmera cinematográfica, pausa e persistência dos ajustes');

  await holdUntil(page, 'd', 'xAbove', 4.1);
  await page.keyboard.press('KeyF');
  assert.equal((await snapshot()).car, 'coupe');
  await holdUntil(page, 'w', 'speed', 5.5);
  await page.locator('#mn-driving').waitFor({ state: 'visible' });
  await page.screenshot({ path: join(output, 'direcao.png') });
  await holdUntil(page, 's', 'reverse', -1);
  await page.keyboard.press('KeyF');
  assert.equal((await snapshot()).car, null);
  witness('Entrada no cupê, aceleração, velocímetro, ré e saída');

  await page.reload();
  await enter(page);
  await holdUntil(page, 'w', 'zBelow', -0.2, true);
  await page.keyboard.press('KeyE');
  assert.match((await snapshot()).mission.objective, /Recolha a fita/);
  await holdUntil(page, 'w', 'zBelow', -54.8, true);
  await page.keyboard.press('KeyE');
  assert.match((await snapshot()).mission.objective, /Leve a fita a Maya/);
  await holdUntil(page, 'w', 'zBelow', -59.7);
  await holdUntil(page, 'd', 'xAbove', 53.3, true);
  await page.keyboard.press('KeyE');
  assert.equal((await snapshot()).mission.cash, 450);
  await page.screenshot({ path: join(output, 'missao.png') });
  await page.reload();
  await enter(page);
  assert.equal((await snapshot()).mission.cash, 450);
  assert.match((await snapshot()).mission.title, /Papel salgado/);
  witness('Primeira missão completa via teclado, recompensa e segundo capítulo após recarregar');

  const frames = await page.evaluate(() => new Promise(resolve => {
    let start;
    let count = 0;
    let last;
    const deltas = [];
    function frame(now) {
      start ??= now;
      if (last !== undefined) deltas.push(now - last);
      last = now;
      count++;
      if (now - start >= 2500) resolve({ frames: count, ms: now - start, medianMs: deltas.sort((a, b) => a - b)[Math.floor(deltas.length / 2)] });
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }));
  const render = await snapshot();
  witness(`Amostra do navegador ${frames.frames} quadros em ${frames.ms.toFixed(0)} ms, mediana ${frames.medianMs.toFixed(1)} ms, ${render.drawCalls} chamadas e ${render.triangles} triângulos no quadro amostrado`);
  await page.context().close();

  if (release) {
    const production = await newPage(1440, 900);
    await production.goto(release);
    await production.locator('#startup').waitFor({ state: 'hidden' });
    await production.screenshot({ path: join(output, 'titulo.png') });
    await enter(production);
    assert.equal(await production.evaluate(() => Boolean(window.__bruma)), false);
    const box = await production.locator('#game').boundingBox();
    assert.equal(box.width, 1440);
    await production.screenshot({ path: join(output, 'porto-bruma.png') });
    await production.reload();
    await enter(production);
    await production.context().close();
    witness('Build de produção a 1440 × 900, inicialização e nova sessão após recarregar');
  }

  if (portable) {
    const offline = await newPage(900, 550);
    const network = [];
    offline.on('request', request => {
      if (/^https?:/.test(request.url())) network.push(request.url());
    });
    await offline.context().setOffline(true);
    await offline.setContent(await readFile(portable, 'utf8'), { waitUntil: 'load' });
    await enter(offline);
    await offline.waitForTimeout(350);
    assert.deepEqual(network, []);
    await offline.context().close();
    witness('HTML portátil executado no Chromium com rede desativada e recursos incorporados');
  }

  assert.deepEqual(errors, []);
  await writeFile(join(output, 'browser.json'), JSON.stringify({ checks, errors, frames, soft }, null, 2));
} finally {
  await browser.close();
}
