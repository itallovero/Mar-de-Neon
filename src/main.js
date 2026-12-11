import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelUrl } from './assets.js';
import { createAtmosphere } from './atmosphere.js';
import { createBeacons } from './beacons.js';
import { createCity } from './city.js';
import { createPerson, animatePerson } from './models.js';
import { createTraffic } from './traffic.js';
import { createMissions } from './missions.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { createControls } from './controls.js';

const canvas = document.querySelector('#game');
const startup = document.querySelector('#startup');
const SETTINGS_KEY = 'mare-de-neon.settings.v1';
const qualityScale = { low: 0.77, balanced: 1, high: 1.45 };
const spawn = { x: 0, z: 12 };
const fov = { foot: 61, car: 65, menu: 63 };

function readSettings() {
  let data;
  try { data = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch { data = null; }
  return {
    quality: Object.hasOwn(qualityScale, data?.quality) ? data.quality : 'balanced',
    volume: Number.isFinite(data?.volume) ? THREE.MathUtils.clamp(data.volume, 0, 1) : 0.65,
    station: Number.isInteger(data?.station) ? data.station : 0,
  };
}

function showError(message) {
  startup.hidden = false;
  startup.replaceChildren();
  const box = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = 'MARÉ DE NEON';
  const detail = document.createElement('p');
  detail.textContent = message;
  const button = document.createElement('button');
  button.textContent = 'Recarregar';
  button.addEventListener('click', () => location.reload());
  box.append(title, detail, button);
  startup.append(box);
}

function bootstrap() {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, powerPreference: 'high-performance'
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.23;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov.menu, 1, 0.115, 675);
  const atmosphere = createAtmosphere(scene);
  const city = createCity(scene);
  const beacons = createBeacons(scene);
  const relaySites = [[-126, -81, Math.PI], [68, -88, Math.PI], [52, 161, 0]];
  new GLTFLoader().load(modelUrl('relay.glb'), ({ scene: relay }) => {
    for (const [x, z, yaw] of relaySites) {
      if (city.collides(x, z, 0.3)) continue;
      const prop = relay.clone();
      prop.position.set(x, 0.12, z);
      prop.rotation.y = yaw;
      scene.add(prop);
    }
  }, undefined, error => console.warn('Falha ao carregar a repetidora de Porto Bruma.', error));
  const avatar = createPerson('player');
  scene.add(avatar);
  avatar.traverse(obj => { if (obj.isMesh) obj.castShadow = true; });

  const settings = readSettings();
  const audio = createAudio();
  settings.station = THREE.MathUtils.clamp(settings.station, 0, audio.stations.length - 1);
  audio.setVolume(settings.volume);
  audio.setStation(settings.station);

  const player = {
    x: spawn.x, z: spawn.z, y: 0, vy: 0, vx: 0, vz: 0,
    yaw: 0, health: 100, car: null
  };
  const desired = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const blendVector = new THREE.Vector3();
  const cam = { yaw: 0, orbit: 0, pitch: 0, zoom: 0, lastLook: -8, snap: true };
  const runtime = {
    mode: 'menu', time: 0, hour: 18.2, mapOpen: false, cinematic: false,
    contextLost: false, frame: 0, lastHud: -1, lastStep: 0,
    dead: 0, invulnerability: 0, lastShadow: -Infinity
  };

  const sound = (name, strength) => audio.effect(name, strength);
  const notify = text => ui.notify(text);
  const traffic = createTraffic(scene, city, { notify, sound, hurt });
  const missions = createMissions({ notify, sound, addHeat: level => traffic.addHeat(level) });

  const ui = createUI({
    start: () => setMode('play'), resume: () => setMode('play'),
    quality: setQuality, volume: setVolume, radio: changeStation,
    camera: toggleCamera, map: toggleMap, reset: respawn,
    pause: () => setMode('pause'),
  });
  const controls = createControls(canvas, {
    key: keyAction,
    canLook: () => runtime.mode === 'play' && !runtime.mapOpen,
    look(dx, dy) {
      cam.orbit -= dx * 0.005;
      cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.024, -1.45, 5.5);
      cam.lastLook = runtime.time;
    },
    zoom(dy) { cam.zoom = THREE.MathUtils.clamp(cam.zoom + dy * 0.006, -2, 6); }
  });

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* optional persistence */ }
  }

  function resize() {
    const width = canvas.clientWidth || innerWidth;
    const height = canvas.clientHeight || innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(qualityScale[settings.quality] * Math.min(1.3, Math.max(1, devicePixelRatio)));
    renderer.setSize(width, height, false);
  }

  function setQuality(next) {
    if (!Object.hasOwn(qualityScale, next)) return;
    settings.quality = next;
    renderer.shadowMap.enabled = next !== 'low';
    renderer.shadowMap.needsUpdate = true;
    atmosphere.quality(next);
    resize();
    saveSettings();
  }

  function setVolume(value) {
    const level = Number(value);
    if (!Number.isFinite(level)) return;
    settings.volume = THREE.MathUtils.clamp(level, 0, 1);
    audio.setVolume(settings.volume);
    saveSettings();
  }

  function setMode(next) {
    if (runtime.contextLost) return;
    const previous = runtime.mode;
    runtime.mode = next;
    runtime.mapOpen = false;
    controls.clear();
    ui.show(next);
    if (next === 'play') {
      audio.start();
      canvas.focus({ preventScroll: true });
      if (previous === 'menu') {
        cam.snap = true;
        if (!missions.state.chapters) notify('Porto Bruma · Encontre Joca na Rádio Bruma.');
      }
    }
    sound('ui', 0.5);
    refreshHud();
  }

  function currentPrompt() {
    if (runtime.dead > 0) return '';
    const missionPrompt = missions.prompt(player);
    if (missionPrompt) return missionPrompt;
    if (player.car) return 'Sair do veículo';
    if (traffic.nearest(player, 4.5)) return 'Entrar no veículo';
    const nearby = traffic.nearbyPerson(player);
    return nearby ? `Falar com ${nearby.name}` : '';
  }

  function interact(vehicleOnly = false) {
    if (runtime.dead > 0 || (!vehicleOnly && missions.interact(player))) return;
    if (player.car) {
      if (Math.abs(player.car.speed) > 6) {
        notify('Reduza a velocidade para sair do veículo.');
        return;
      }
      const car = player.car;
      const exitPoint = traffic.exit(car);
      if (!exitPoint) {
        notify('Sem espaço livre para sair do veículo.');
        return;
      }
      player.car = null;
      player.x = exitPoint.x;
      player.z = exitPoint.z;
      player.vx = 0;
      player.vz = 0;
      avatar.visible = true;
      sound('exit', 0.7);
      return;
    }
    const car = traffic.nearest(player, 4.5);
    if (!car) {
      const nearby = !vehicleOnly && traffic.nearbyPerson(player);
      if (nearby) {
        traffic.talk(nearby);
        sound('interact', 0.4);
      }
      return;
    }
    if (traffic.enter(car) === false) return;
    player.car = car;
    player.y = 0;
    player.vy = 0;
    avatar.visible = false;
    sound('enter', 0.7);
  }

  function toggleMap() {
    if (runtime.mode !== 'play') return;
    runtime.mapOpen = !runtime.mapOpen;
    controls.clear();
    if (!runtime.mapOpen) canvas.focus({ preventScroll: true });
    sound('ui', 0.4);
    refreshHud();
  }

  function toggleCamera() {
    if (runtime.mode !== 'play') return;
    runtime.cinematic = !runtime.cinematic;
    sound('ui', 0.45);
    refreshHud();
  }

  function changeStation() {
    settings.station = (settings.station + 1) % audio.stations.length;
    audio.setStation(settings.station);
    audio.start();
    if (runtime.mode === 'play') notify(audio.stations[settings.station]);
    saveSettings();
    refreshHud();
  }

  function keyAction(code) {
    if (code === 'Escape') {
      if (runtime.mapOpen) toggleMap();
      else if (runtime.mode !== 'menu') setMode(runtime.mode === 'pause' ? 'play' : 'pause');
      return;
    }
    if (runtime.mode !== 'play') return;
    if (code === 'KeyM') toggleMap();
    else if (!runtime.mapOpen) {
      if (code === 'KeyE') interact();
      if (code === 'KeyF') interact(true);
      if (code === 'KeyR') changeStation();
      if (code === 'KeyC') toggleCamera();
      if (code === 'Space' && !player.car && player.y <= 0 && runtime.dead <= 0) {
        player.vy = 6.7;
        player.y = 0.025;
        sound('jump', 0.6);
      }
    }
  }

  function hurt(amount) {
    if (runtime.invulnerability > 0 || runtime.dead > 0 || !Number.isFinite(amount) || amount <= 0) return;
    player.health = Math.max(0, player.health - amount);
    runtime.invulnerability = 0.37;
    if (player.health > 0) {
      canvas.animate([{ filter: 'sepia(.35) saturate(1.7)' }, { filter: 'none' }], 320);
      return;
    }
    runtime.dead = 2.35;
    missions.update(0, player);
    notify('Iara precisa de ajuda. Voltando à Rádio Bruma…');
    sound('respawn', 0.68);
  }

  function respawn() {
    if (player.car) {
      traffic.exit(player.car);
      player.car = null;
    }
    traffic.reset();
    missions.reset();
    Object.assign(player, { ...spawn, y: 0, vy: 0, vx: 0, vz: 0, yaw: 0, health: 100 });
    runtime.dead = 0;
    runtime.invulnerability = 1.2;
    cam.snap = true;
    cam.orbit = 0;
    cam.pitch = 0;
    avatar.visible = true;
    syncAvatar();
    if (runtime.mode !== 'play') setMode('play');
  }

  function solidOnFoot(x, z) {
    return city.collides(x, z, 0.37) || traffic.blocksPlayer(x, z);
  }

  function lerpAngle(from, to, factor) {
    let diff = (to - from + Math.PI) % (Math.PI * 2);
    if (diff < 0) diff += Math.PI * 2;
    return from + (diff - Math.PI) * factor;
  }

  function updateWalking(dt) {
    const keys = controls.keys;
    const forward = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const sideways = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const run = keys.ShiftLeft || keys.ShiftRight;
    const direction = cam.orbit;
    const rawX = sideways * Math.cos(direction) - forward * Math.sin(direction);
    const rawZ = -sideways * Math.sin(direction) - forward * Math.cos(direction);
    const maxSpeed = (run ? 10.5 : 6.2) / Math.max(1, Math.hypot(rawX, rawZ));
    const smoothing = 1 - Math.exp(-dt * (player.y > 0 ? 8 : 16));
    player.vx = THREE.MathUtils.lerp(player.vx, rawX * maxSpeed, smoothing);
    player.vz = THREE.MathUtils.lerp(player.vz, rawZ * maxSpeed, smoothing);
    if (forward || sideways) {
      player.yaw = lerpAngle(player.yaw, Math.atan2(-rawX, -rawZ), 1 - Math.exp(-dt * 17));
    }
    const nextX = player.x + player.vx * dt;
    const nextZ = player.z + player.vz * dt;
    if (!solidOnFoot(nextX, player.z)) player.x = nextX;
    if (!solidOnFoot(player.x, nextZ)) player.z = nextZ;
    if (player.y > 0 || player.vy > 0) {
      player.y += player.vy * dt;
      player.vy -= 19 * dt;
      if (player.y <= 0) {
        player.y = 0;
        player.vy = 0;
        sound('land', 0.65);
      }
    }
    const speed = Math.hypot(player.vx, player.vz);
    if (speed > 1.3 && player.y === 0 && runtime.time - runtime.lastStep > (run ? 0.29 : 0.43)) {
      runtime.lastStep = runtime.time;
      sound('step', run ? 0.63 : 0.38);
    }
    animatePerson(avatar, speed, runtime.time, player.y > 0);
    syncAvatar();
  }

  function syncAvatar() {
    avatar.position.set(player.x, player.y, player.z);
    avatar.rotation.y = player.yaw;
  }

  function syncCar() {
    if (!player.car) return;
    player.x = player.car.x;
    player.z = player.car.z;
    player.yaw = player.car.yaw;
  }

  function updateCamera(dt) {
    if (runtime.mode === 'menu') {
      const drift = Math.sin(runtime.time * 0.11) * 1.5;
      camera.position.set(-3.6 + drift, 4.7 + Math.sin(runtime.time * 0.09) * 0.45, 32.5);
      camera.lookAt(-13, 5.7, -39);
      return;
    }
    const car = player.car;
    const move = car ? Math.min(1, Math.abs(car.speed) / 27) : 0;
    const previousLook = runtime.time - cam.lastLook;
    if (car && previousLook > 1.7) {
      cam.orbit = lerpAngle(cam.orbit, car.yaw, 1 - Math.exp(-dt * (1.2 + move * 1.9)));
      cam.pitch *= Math.exp(-dt * 0.66);
    }
    cam.yaw = cam.snap ? cam.orbit : lerpAngle(cam.yaw, cam.orbit, 1 - Math.exp(-dt * 16));
    const yaw = cam.yaw + (runtime.cinematic ? (car ? 0.54 : 0.73) : 0);
    const forwardX = -Math.sin(yaw), forwardZ = -Math.cos(yaw);
    const sideX = -forwardZ, sideZ = forwardX;
    const distance = Math.max(2.35, (car ? 8.6 + move * 3 : 5.2) + cam.zoom + (runtime.cinematic ? 1.8 : 0));
    const shoulder = runtime.cinematic ? 0 : car ? 0.36 : 0.86;
    const height = (runtime.cinematic ? 2.55 : car ? 4.5 : 3.03) + cam.pitch + (car ? 0 : player.y * 0.22);
    focus.set(player.x, (car ? 1.16 : 1.42) + player.y, player.z);
    desired.set(player.x - forwardX * distance + sideX * shoulder,
      Math.max(1.05, height), player.z - forwardZ * distance + sideZ * shoulder);
    for (let i = 1; i <= 11; i++) {
      blendVector.lerpVectors(focus, desired, i / 11);
      if (!city.collides(blendVector.x, blendVector.z, 0.32)) continue;
      desired.lerp(focus, 1 - Math.max(0.17, (i - 1.15) / 11));
      break;
    }
    aim.set(player.x + forwardX * (car ? 2.4 : 2.5) + sideX * shoulder,
      (car ? 1.19 : 1.53) + player.y * 0.65, player.z + forwardZ * (car ? 2.4 : 2.5) + sideZ * shoulder);
    const cameraFactor = cam.snap ? 1 : 1 - Math.exp(-dt * (car ? 8.5 : 12));
    camera.position.lerp(desired, cameraFactor);
    eye.lerp(aim, cameraFactor);
    camera.lookAt(eye);
    const nextFov = runtime.cinematic ? 52 : car ? fov.car + 6 * move : fov.foot;
    camera.fov = THREE.MathUtils.lerp(camera.fov, nextFov, cameraFactor);
    camera.updateProjectionMatrix();
    cam.snap = false;
  }

  function refreshHud() {
    ui.update({
      x: player.x, z: player.z, yaw: player.yaw, speed: player.car?.speed ?? 0,
      health: player.health, wanted: traffic.wanted, car: player.car,
      city, mission: missions.state, markers: missions.markers, time: runtime.hour,
      station: audio.stations[settings.station], paused: runtime.mode === 'pause',
      cinematic: runtime.cinematic, mapOpen: runtime.mapOpen,
      prompt: runtime.mode === 'play' && !runtime.mapOpen ? currentPrompt() : '',
      quality: settings.quality, volume: settings.volume
    });
  }

  function simulate(dt, playing) {
    runtime.time += dt;
    traffic.update(dt, player, controls.keys);
    if (!playing) return;
    runtime.hour = (runtime.hour + dt * 0.026) % 24;
    runtime.invulnerability = Math.max(0, runtime.invulnerability - dt);
    if (runtime.dead > 0) {
      runtime.dead -= dt;
      if (runtime.dead <= 0) respawn();
    } else if (player.car) {
      syncCar();
    } else {
      updateWalking(dt);
    }
    missions.update(dt, player);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (runtime.contextLost) return;
    const elapsed = runtime.frame ? (now - runtime.frame) / 1000 : 0.016;
    const dt = THREE.MathUtils.clamp(elapsed, 0.001, 0.22);
    runtime.frame = now;
    const playing = runtime.mode === 'play' && !runtime.mapOpen;
    const menu = runtime.mode === 'menu';
    if (playing || menu) {
      // Preserve game time through slow frames without allowing collision tunneling.
      const steps = Math.ceil(dt / 0.035);
      for (let step = 0; step < steps; step++) simulate(dt / steps, playing);
    }
    avatar.visible = !player.car && !menu && (runtime.dead <= 0 || Math.sin(runtime.time * 21) > 0);
    beacons.visible = !menu;
    beacons.update(dt, missions.markers, player);
    if (runtime.mode !== 'pause') updateCamera(dt);
    atmosphere.update(runtime.mode === 'pause' ? 0 : dt, runtime.hour, camera, player, !menu);
    if (runtime.lastHud < 0 || now - runtime.lastHud >= 65) {
      city.setNight(atmosphere.night);
      refreshHud();
      runtime.lastHud = now;
    }

    audio.update(dt, {
      speed: player.car?.speed ?? 0, type: player.car?.type,
      driving: Boolean(player.car), siren: traffic.siren,
      rain: atmosphere.rain, paused: !playing
    });
    if ((playing || menu) && renderer.shadowMap.enabled && now - runtime.lastShadow >= 34) {
      renderer.shadowMap.needsUpdate = true;
      runtime.lastShadow = now;
    }
    renderer.render(scene, camera);
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    runtime.contextLost = true;
    controls.clear();
    audio.update(0.25, { paused: true });
    showError('A renderização 3D foi interrompida. Recarregue para voltar a Porto Bruma.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    runtime.contextLost = false;
    startup.hidden = true;
    if (runtime.mode !== 'menu') setMode('pause');
    resize();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && runtime.mode === 'play') setMode('pause');
  });
  window.addEventListener('resize', resize);

  if (import.meta.env.DEV) {
    Object.defineProperty(window, '__bruma', {
      value: {
        snapshot: () => ({
          x: player.x, z: player.z, y: player.y, yaw: player.yaw, health: player.health,
          mode: runtime.mode, camera: camera.position.toArray(), map: runtime.mapOpen,
          car: player.car?.type ?? null, speed: player.car?.speed ?? 0, station: settings.station,
          traffic: traffic.cars.length, pedestrians: traffic.pedestrians.length,
          movingTraffic: traffic.cars.filter(car => car.mode === 'traffic').map(car => [car.x, car.z]),
          wanted: traffic.wanted, drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles, mission: missions.state, markers: missions.markers
        })
      }
    });
  }

  setQuality(settings.quality);
  ui.show('menu');
  refreshHud();
  updateCamera(0.01);
  atmosphere.update(0.01, runtime.hour, camera, player, false);
  renderer.render(scene, camera);
  startup.hidden = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(() => {
  try { bootstrap(); }
  catch (error) {
    console.error(error);
    showError('Porto Bruma precisa de WebGL 2. Confira a aceleração gráfica do navegador e tente novamente.');
  }
});
