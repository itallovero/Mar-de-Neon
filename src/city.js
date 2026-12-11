import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelUrl } from './assets.js';

const roads = [-180, -120, -60, 0, 60, 120, 180];
const extent = 215;
const districts = [
  { name: 'Centro', x: 0, z: -15, color: '#f79b70' },
  { name: 'Vila das Ondas', x: -128, z: -78, color: '#e594a5' },
  { name: 'Jardim do Farol', x: 90, z: -90, color: '#9dbb8b' },
  { name: 'Mercado da Maré', x: -77, z: 69, color: '#efbf76' },
  { name: 'Enseada Industrial', x: 142, z: 94, color: '#87a8c2' },
  { name: 'Cais das Lanternas', x: 0, z: 188, color: '#72dacf' },
];
const walls = {
  central: [0x867572, 0x676979, 0xa58778, 0x535f65, 0x455752, 0x826b63],
  vila: [0xb3776d, 0x81978c, 0xc1a581, 0x716e89, 0x7995a5, 0xa17f92],
  mercado: [0x936d60, 0xaa8971, 0xa17573, 0x728a88, 0x9f8c79],
  industrial: [0x726c70, 0x727575, 0x747269, 0x827776],
};
const glowColors = { coral: '#ff917e', ice: '#80f3e1', rose: '#ff83b9', cream: '#ffdc9c' };
const trim = 0x434758;
const s = Math.PI / 2;
function cityRandom() {
  let state = 28345147;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

function drawTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function planarTexture(material, size) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      #ifdef USE_MAP
        vec4 asphaltPosition = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          asphaltPosition = instanceMatrix * asphaltPosition;
        #endif
        vMapUv = (modelMatrix * asphaltPosition).xz / ${size.toFixed(2)};
      #endif
    `);
  };
  material.customProgramCacheKey = () => 'city-asphalt-' + size;
}

function gritTexture(random) {
  return drawTexture(256, (ctx, size) => {
    const image = ctx.createImageData(size, size);
    for (let i = 0; i < image.data.length; i += 4) {
      const x = (i / 4) % size;
      const z = Math.floor(i / 4 / size);
      const wear = Math.sin(x * 0.12) * Math.sin(z * 0.19) * 5;
      const grain = Math.round(159 + wear + random() * 25 - 13);
      image.data.set([grain, grain, grain, 255], i);
    }
    ctx.putImageData(image, 0, 0);
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff36' : '#07081030';
      ctx.fillRect(random() * size, random() * size, random() * 2 + 0.5, 1);
    }
  });
}

function beveledFootprint() {
  const outline = new THREE.Shape();
  for (const [i, [x, y]] of [[-.43, -.5], [.43, -.5], [.5, -.43], [.5, .43], [.43, .5], [-.43, .5], [-.5, .43], [-.5, -.43]].entries()) {
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false });
  geometry.translate(0, 0, -.5);
  geometry.rotateX(-s);
  return geometry;
}

function signageTexture(label, sub, color, style) {
  const texture = drawTexture(512, (ctx, size) => {
    ctx.fillStyle = style === 'municipal' ? '#273d42' : '#111825';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = color + '9c';
    ctx.lineWidth = 6;
    ctx.strokeRect(13, 24, size - 26, size - 48);
    ctx.fillStyle = color + '16';
    for (let y = 40; y < size - 30; y += 9) ctx.fillRect(22, y, size - 44, 2);
    ctx.fillStyle = color;
    ctx.fillRect(44, 105, 62, 13);
    ctx.fillRect(size - 106, 105, 62, 13);
    ctx.textAlign = 'center';
    ctx.shadowColor = color;
    ctx.shadowBlur = style === 'municipal' ? 0 : 8;
    ctx.font = '900 70px system-ui';
    ctx.fillText(label, size / 2, 258, 435);
    ctx.shadowBlur = 0;
    ctx.font = '600 28px monospace';
    ctx.fillText(sub, size / 2, 352, 424);
    ctx.globalAlpha = 0.45;
    ctx.fillRect(170, 411, 172, 3);
  });
  return texture;
}

export function createCity(scene) {
  const random = cityRandom();
  const city = new THREE.Group();
  city.name = 'Porto Bruma';
  scene.add(city);
  const blocks = [];
  const binnedColliders = new Map();
  const batches = new Map();
  const signMats = new Map();
  const signs = new THREE.PlaneGeometry(1, 1);
  const scratch = new THREE.Object3D();
  const tint = new THREE.Color();
  const sectorSize = 60;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const octagon = beveledFootprint();
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 9);
  const trunkGeo = new THREE.CylinderGeometry(.34, .5, 1, 8);
  const hemisphere = new THREE.IcosahedronGeometry(.5, 1);
  const leafGeo = new THREE.SphereGeometry(.5, 9, 4);
  const plane = new THREE.PlaneGeometry(1, 1);
  const concrete = new THREE.MeshStandardMaterial({ roughness: .89 });
  const structure = concrete.clone();
  const stone = new THREE.MeshStandardMaterial({ roughness: .87 });
  const metal = new THREE.MeshStandardMaterial({ roughness: .45, metalness: .32 });
  const glass = new THREE.MeshStandardMaterial({ roughness: .26, metalness: .36 });
  const flora = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  const diffusePaint = new THREE.MeshStandardMaterial({ roughness: .61 });
  const emissive = new THREE.MeshBasicMaterial();
  const softLight = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const streetGlow = new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: .15, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const luminous = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const neon = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const wetGlowMap = drawTexture(64, (ctx, size) => {
    const mid = size * .5;
    const fade = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid);
    fade.addColorStop(0, '#ffffffce');
    fade.addColorStop(.42, '#ffffff57');
    fade.addColorStop(1, '#ffffff00');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, size, size);
  });
  const wetGlow = new THREE.MeshBasicMaterial({ map: wetGlowMap, color: 0xffffff, opacity: .22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });
  const dryTex = gritTexture(random);
  const groundMat = new THREE.MeshStandardMaterial({ map: dryTex, roughness: .94 });
  const asphaltMat = new THREE.MeshStandardMaterial({ map: dryTex, roughness: .34, metalness: .18 });
  const palettes = [0x34475a, 0x304657, 0x3c5264, 0x415264];
  planarTexture(asphaltMat, 8.0);

  function put(geometry, material, x, y, z, w, h, d, color, yaw = 0, tilt = 0, roll = 0) {
    const batchKey = `${geometry.uuid}/${material.uuid}`;
    let batch = batches.get(batchKey);
    if (!batch) {
      batch = { geometry, material, instances: [] };
      batches.set(batchKey, batch);
    }
    batch.instances.push([x, y, z, w, h, d, color, yaw, tilt, roll]);
  }

  function cube(x, y, z, w, h, d, color, material = concrete, yaw = 0) {
    put(box, material, x, y, z, w, h, d, color, yaw);
  }

  function slab(x, y, z, w, d, color, material = stone) {
    put(plane, material, x, y, z, w, d, 1, color, 0, -s);
  }

  function column(x, y, z, diameter, height, color, material = metal) {
    put(cylinder, material, x, y, z, diameter, height, diameter, color);
  }

  function solid(x, z, w, d, map = false) {
    const rect = { x, z, w, d };
    if (map) blocks.push(rect);
    const minX = Math.floor((x - w / 2) / sectorSize);
    const maxX = Math.floor((x + w / 2) / sectorSize);
    const minZ = Math.floor((z - d / 2) / sectorSize);
    const maxZ = Math.floor((z + d / 2) / sectorSize);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const key = `${ix},${iz}`;
        if (!binnedColliders.has(key)) binnedColliders.set(key, []);
        binnedColliders.get(key).push(rect);
      }
    }
  }

  function collides(x, z, r = .5) {
    if (Math.abs(x) > extent - r || z < -extent + r || z > 197.5 - r) return true;
    const minX = Math.floor((x - r) / sectorSize);
    const maxX = Math.floor((x + r) / sectorSize);
    const minZ = Math.floor((z - r) / sectorSize);
    const maxZ = Math.floor((z + r) / sectorSize);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const nearby = binnedColliders.get(`${ix},${iz}`);
        if (!nearby) continue;
        for (const b of nearby) {
          const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2);
          const dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
          if (dx * dx + dz * dz < r * r) return true;
        }
      }
    }
    return false;
  }

  function terrain() {
    const h = 423;
    const wide = new THREE.PlaneGeometry(h, h + 7, 48, 48);
    const uv = wide.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 55, uv.getY(i) * 55);
    dryTex.wrapS = dryTex.wrapT = THREE.RepeatWrapping;
    const ground = new THREE.Mesh(wide, groundMat);
    ground.position.set(0, -.03, .75);
    ground.rotation.x = -s;
    ground.material.color.setHex(0x5e626a);
    ground.receiveShadow = true;
    city.add(ground);
    const to = extent * 2 - 8;
    for (const coordinate of roads) {
      cube(coordinate, .001, 0, 17.8, .05, to, 0x697484, asphaltMat);
      cube(0, .001, coordinate, to, .052, 17.8, 0x697484, asphaltMat);
      for (const minor of [-1, 1]) {
        const stripeColor = minor === 1 ? 0xc7a76d : 0xd3ad78;
        for (let interval = 0; interval < roads.length - 1; interval++) {
          const p = roads[interval] + 30;
          slab(coordinate + minor * .18, .035, p, .11, 36, stripeColor, diffusePaint);
          slab(p, .035, coordinate + minor * .18, 36, .11, stripeColor, diffusePaint);
          slab(coordinate + minor * 6.35, .034, p, .075, 41, 0x9daeb4, diffusePaint);
          slab(p, .034, coordinate + minor * 6.35, 41, .075, 0x9daeb4, diffusePaint);
          for (let d = -15; d <= 15; d += 6) {
            slab(coordinate + minor * 3.75, .036, p + d, .095, 2.5, 0x9daab4, diffusePaint);
            slab(p + d, .036, coordinate + minor * 3.75, 2.5, .095, 0x9daab4, diffusePaint);
          }
        }
      }
    }
    for (const x of roads) {
      for (const z of roads) {
        for (const side of [-1, 1]) {
          for (let d = -6.2; d < 7; d += 1.15) {
            slab(x + d, .041, z + side * 8.05, .57, 1.3, 0xc3c3bd, diffusePaint);
            slab(x + side * 8.05, .04, z + d, 1.3, .57, 0xc3c3bd, diffusePaint);
          }
          slab(x, .041, z + side * 10.65, 12.2, .16, 0xa0a5a1, diffusePaint);
          slab(x + side * 10.65, .04, z, .16, 12.2, 0xa0a5a1, diffusePaint);
        }
      }
    }
  }

  function sidewalk(x, z, palette) {
    cube(x, .08, z, 41.9, .21, 41.9, 0x777b7e, stone);
    cube(x, .18, z, 39.8, .05, 39.8, palette, stone);
    for (const side of [-1, 1]) {
      cube(x, .155, z + side * 20.65, 41.8, .17, .32, 0xadb5b3, stone);
      cube(x + side * 20.65, .155, z, .32, .17, 41.8, 0xadb5b3, stone);
      for (let d = -19; d < 20; d += 2.4) {
        slab(x + d, .214, z + side * 18.65, .034, 3.65, 0x5e6670);
        slab(x + side * 18.65, .214, z + d, 3.65, .034, 0x5e6670);
      }
    }
  }

  function sign(label, sub, colorName, x, y, z, w, h, angle, style = 'business') {
    const color = glowColors[colorName] || colorName;
    let material = signMats.get(label);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ map: signageTexture(label, sub, color, style), toneMapped: false });
      signMats.set(label, material);
    }
    put(signs, material, x, y, z, w, h, 1, 0xffffff, angle);
  }

  function storefront(x, z, width, angle, y, color, choice) {
    const face = (u, v, d, w, h, thickness, hue, material = concrete) => {
      const xx = x + Math.cos(angle) * u + Math.sin(angle) * d;
      const zz = z - Math.sin(angle) * u + Math.cos(angle) * d;
      cube(xx, y + v, zz, w, h, thickness, hue, material, angle);
    };
    if (width < 3) return;
    const glassColor = choice ? 0x527078 : 0x3d5668;
    face(0, 1.12, .021, width - .55, 2.12, .17, glassColor, glass);
    const panes = Math.max(2, Math.floor(width / 2.35));
    for (let i = 0; i <= panes; i++) face((i / panes - .5) * (width - .55), 1.09, .15, .12, 2.14, .10, trim, metal);
    face(0, .14, .13, width - .3, .22, .14, trim, metal);
    face(0, 2.29, .19, width -.10, .26, .42, color, metal);
    if (choice) {
      face(0, 2.4, .49, width + .24, .15, .91, color, diffusePaint);
      face(0, 2.33, .95, width + .24, .25, .09, color, diffusePaint);
      for (let d = -width / 2 + .6; d <= width / 2; d += 1.5) {
        face(d, 2.43, .57, .54, .17, .8, 0xdabda3, diffusePaint);
        face(d, 2.33, 1, .54, .25, .025, 0xdabda3, diffusePaint);
      }
    }
  }

  function facade(x, z, y, width, floors, angle, mode, primary) {
    const rows = Math.max(2, Math.round(width / (mode === 'tower' ? 2.25 : 2.65)));
    const step = width / rows;
    const stride = mode === 'tower' ? 3.05 : 2.85;
    const panesColor = [0x1d2739, 0x23323c, 0x24384a, 0x374559, 0x2a4655, 0x3a4959];
    const depthX = Math.sin(angle);
    const depthZ = Math.cos(angle);
    const detail = Math.abs(x) + Math.abs(z) < 135;
    const flat = (xx, yy, zz, w, h, hue, material) => put(plane, material, xx, yy, zz, w, h, 1, hue, angle);
    const pickWindow = () => panesColor[(random() * panesColor.length) | 0];
    for (let j = 0; j < floors; j++) {
      const level = y + j * stride;
      const windowHeight = mode === 'tower' ? 2.25 : 1.43;
      if (mode === 'tower' || j % 2 === 0) cube(x + depthX * .06, level - 1.06, z + depthZ * .06, width + .12, .12, .19, primary, metal, angle);
      for (let i = 0; i < rows; i++) {
        const u = (i + .5) * step - width / 2;
        const xx = x + depthZ * u;
        const zz = z - depthX * u;
        const windowW = step * (mode === 'tower' ? .83 : .61);
        flat(xx + depthX * .015, level, zz + depthZ * .015, windowW + .13, windowHeight + .14, 0x2c353e, metal);
        const lit = random();
        const color = lit < .15 ? 0xf4b16e : lit < .19 ? 0x9cdadf : pickWindow();
        const windowMaterial = lit < .19 ? luminous : glass;
        flat(xx + depthX * .033, level, zz + depthZ * .033, windowW, windowHeight, color, windowMaterial);
        if (detail && mode !== 'tower') {
          flat(xx + depthX * .055, level - .06, zz + depthZ * .055, .062, windowHeight, 0x464653, metal);
          cube(xx + depthX * .1, level - windowHeight / 2, zz + depthZ * .1, windowW + .2, .085, .17, primary, metal, angle);
        }
        if (detail && mode === 'residential' && (i + j) % 3 === 0) {
          cube(xx + depthX * .5, level - .87, zz + depthZ * .5, windowW + .27, .18, 1.0, primary, concrete, angle);
          cube(xx + depthX * 1.0, level - .57, zz + depthZ * 1.0, windowW + .25, .53, .07, 0x58676c, metal, angle);
          if (j % 2 === 0) cube(xx + depthX * .74, level - .61, zz + depthZ * .74, .52, .44, .4, 0x576142, flora, angle);
        }
      }
    }
  }

  function building(x, z, w, d, floors, color, style, heading = 0, name = null) {
    const floorHeight = style === 'tower' ? 3.05 : 2.85;
    const h = 3.55 + floors * floorHeight;
    const coping = new THREE.Color(color).multiplyScalar(.72).getHex();
    const columns = style === 'tower' ? trim : new THREE.Color(color).multiplyScalar(1.32).getHex();

    solid(x, z, w, d, true);
    put(style === 'tower' ? octagon : box, structure, x, .22 + h / 2, z, w, h, d, color);
    cube(x, 1.84, z, w + .22, 3.24, d + .22, coping);
    cube(x, 3.49, z, w + .37, .29, d + .37, columns);
    cube(x, h + .35, z, w + .38, .3, d + .38, coping);
    if (style === 'tower' || floors > 4) {
      cube(x, h + .92, z, w * .73, 1.03, d * .76, color);
      cube(x, h + 1.54, z, w * .59, .35, d * .67, coping);
    }
    for (const [a, wid, xx, zz] of [
      [0, w, x, z + d / 2], [Math.PI, w, x, z - d / 2], [s, d, x + w / 2, z], [-s, d, x - w / 2, z],
    ]) {
      const padding = style === 'tower' ? 2.5 : 1.15;
      facade(xx + Math.sin(a) * .021, zz + Math.cos(a) * .021, 5.07, wid - padding, floors, a, style, columns);
      if (a === heading || (name && wid > 14 && (a === heading + s || a === heading - s))) {
        storefront(xx + Math.sin(a) * .14, zz + Math.cos(a) * .14, wid - 1.0, a, .22, columns, style !== 'tower');
        if (name) {
          const [label, sub, gl] = name;
          sign(label, sub, gl, xx + Math.sin(a) * .33, 3.06, zz + Math.cos(a) * .33, Math.min(wid - 1.6, 9.3), 1.25, a);
        }
      } else if (wid > 10) storefront(xx + Math.sin(a) * .14, zz + Math.cos(a) * .14, wid - 1.0, a, .22, columns, false);
    }
    if (style === 'tower') {
      for (const dx of [-.42, .42]) {
        for (const dz of [-.42, .42]) cube(x + dx * w, h / 2 + 1.45, z + dz * d, .29, h - 2, .29, columns, metal);
      }
      if (floors >= 9) {
        column(x + w * .16, h + 3.25, z, .15, 4.0, 0x8e8791);
        column(x + w * .16, h + 5.17, z, .20, .19, 0xff516c, emissive);
      }
    }
    for (const side of [-1, 1]) {
      cube(x + side * w * .25, h + .58, z + d * .1, 1.4, .63, .9, 0x424d5b, metal);
      cube(x + side * w * .25, h + .93, z + d * .1, 1.44, .06, .92, 0x79818b, metal);
    }
  }

  function palm(x, z, height, collider = true) {
    const bend = .45;
    put(trunkGeo, concrete, x + bend * .5, .21 + height * .5, z, .36, height, .36, 0x80706a, 0, 0, -bend / height);
    for (let j = 0; j < 11; j++) {
      const a = j * Math.PI * 2 / 11 + random() * .32;
      const len = (1.5 + random() * .8) * (.7 + height / 15);
      const hue = [0x347263, 0x468369, 0x4e8b73, 0x6d9165][j % 4];
      put(leafGeo, flora, x + bend + Math.sin(a) * len * .42, height + .26, z + Math.cos(a) * len * .42,
        len * .52, .22, len * 1.1, hue, a, -.16 - random() * .32);
      put(leafGeo, flora, x + bend + Math.sin(a) * len * .81, height - .01, z + Math.cos(a) * len * .81,
        len * .30, .14, len * .59, hue, a, .45);
    }
    if (collider) solid(x, z, .55, .55);
  }

  function tree(x, z, height) {
    put(trunkGeo, concrete, x, .21 + height * .42, z, .3, height * .83, .34, 0x674e4e);
    const greens = [0x46644a, 0x496d5e, 0x536d51, 0x6c7c51];
    for (let i = 0; i < 7; i++) {
      const a = i * 1.25;
      const size = 1.9 + random() * 2.1;
      put(hemisphere, flora, x + Math.sin(a) * height * .28, height + Math.sin(i) * .65,
        z + Math.cos(a) * height * .22, size, size * .7, size, greens[i % greens.length], a, i * .13);
    }
    put(hemisphere, flora, x, height + .7, z, height * .83, height * .44, height * .78, 0x566f4d, 1);
    solid(x, z, .55, .55);
  }

  function bench(x, z, yaw) {
    cube(x, .73, z, 2.22, .12, .56, 0x90766a, concrete, yaw);
    const xx = x - Math.sin(yaw) * .26;
    const zz = z - Math.cos(yaw) * .26;
    cube(xx, 1.01, zz, 2.22, .36, .11, 0x98766a, concrete, yaw);
    for (const side of [-1, 1]) {
      cube(x + Math.cos(yaw) * side * .76, .44, z - Math.sin(yaw) * side * .76, .1, .51, .45, 0x343e45, metal, yaw);
    }
    solid(x, z, yaw ? .62 : 2.24, yaw ? 2.24 : .62);
  }

  function lamps(x, z, yaw, tall = 5.2) {
    const color = 0x536775;
    const direction = Math.sin(yaw);
    const depth = Math.cos(yaw);
    column(x, .42, z, .37, .46, color);
    column(x, .18 + tall / 2, z, .12, tall, color);
    const xx = x + direction * .76;
    const zz = z + depth * .76;
    cube(xx, tall + .14, zz, .13, .12, 1.5, color, metal, yaw);
    cube(x + direction * 1.46, tall + .11, z + depth * 1.46, .63, .22, .77, 0x535f6b, metal, yaw);
    cube(x + direction * 1.46, tall - .026, z + depth * 1.46, .47, .07, .65, 0xffc68b, softLight, yaw);
    if (Math.abs(x) + Math.abs(z) < 295) {
      const wx = x + direction * 3.7;
      const wz = z + depth * 3.7;
      for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * .35;
        slab(wx + depth * offset, .056 + .001 * i, wz - direction * offset,
          Math.abs(depth) * .32 + Math.abs(direction) * 1.5, Math.abs(direction) * .32 + Math.abs(depth) * 1.5,
          [0x89524c, 0xb67d53, 0x6c4150][i], streetGlow);
      }
    }
  }

  function trafficLights(x, z) {
    for (const side of [-1, 1]) {
      const xx = x + side * 9.67;
      const zz = z - side * 10.2;
      column(xx, 2.67, zz, .13, 5, 0x5d6977);
      cube(xx - side * 1.3, 4.92, zz, 2.68, .1, .1, 0x6a707a, metal);
      cube(xx - side * 2.64, 4.47, zz, .38, .94, .33, 0x2c3442, metal);
      for (let i = 0; i < 3; i++) {
        put(cylinder, emissive, xx - side * 2.64, 4.77 - i * .29, zz + side * .18,
          .21, .071, .21, [0xec5962, 0x665234, 0x335c49][i], 0, s);
      }
    }
  }

  function kiosk(x, z, label, sub, color, angle, w = 4, d = 3.1) {
    const paint = 0x42665e;
    solid(x, z, w, d, true);
    cube(x, 1.45, z, w, 2.52, d, paint);
    cube(x, 2.79, z, w + .42, .22, d + .5, 0x889488, metal);
    storefront(x + Math.sin(angle) * d / 2, z + Math.cos(angle) * d / 2, w - .12, angle, .30, 0x816468, true);
    sign(label, sub, color, x + Math.sin(angle) * (d / 2 + .21), 2.4, z + Math.cos(angle) * (d / 2 + .21), w + .53, .68, angle);
  }

  function bollards(x, z, count, yaw) {
    for (let i = 0; i < count; i++) {
      const xx = x + Math.cos(yaw) * i * 1.46;
      const zz = z + Math.sin(yaw) * i * 1.46;
      column(xx, .55, zz, .18, .79, 0x495867);
      column(xx, .81, zz, .189, .095, 0xcbb08f, diffusePaint);
      solid(xx, zz, .18, .18);
    }
  }

  function yard(x, z) {
    sidewalk(x, z, 0x686f77);
    cube(x + 2.9, 2.49, z - 9, 26, 4.64, 12, 0x66666b);
    put(box, metal, x + 2.9, 4.91, z - 9, 27, .35, 12.92, 0x707172, 0);
    solid(x + 2.9, z - 9, 26, 12, true);
    for (let i = 0; i < 4; i++) {
      const xx = x - 7.2 + i * 6.74;
      cube(xx, 2.05, z - 2.92, 4.86, 3.7, .18, 0x424954, metal);
      for (let j = 0; j < 12; j++) cube(xx, .41 + j * .27, z - 2.8, 4.79, .024, .038, 0x697581, metal);
      cube(xx, 4.27, z - 2.9, 4.7, .18, .82, 0xc7925f, metal);
    }
    sign('TERMINAL 08', 'ENSEADA INDUSTRIAL', 'coral', x + 2.9, 4.2, z - 2.7, 8.2, .90, 0);
    for (let i = 0; i < 4; i++) {
      container(x + 14.8 - i * 8.45, .21, z + 9.9, [0x83554d, 0x455e70, 0x91815c, 0x4d7469][i], s);
      if (i < 2) container(x + 14.8 - i * 8.45, 2.67, z + 9.9, [0x525c68, 0xa36c60][i], s, false);
    }
    for (let i = 0; i < 8; i++) {
      slab(x - 13.8 + i * 3.45, .225, z + 1, .085, 5, 0xbfad72, diffusePaint);
    }
  }

  function container(x, y, z, color, angle, collider = true) {
    cube(x, y + 1.22, z, 7.84, 2.44, 2.55, color, metal, angle);
    const dark = new THREE.Color(color).multiplyScalar(.66).getHex();
    const light = new THREE.Color(color).multiplyScalar(1.19).getHex();
    const face = (u, py, v, w, h, d, c) => cube(x + Math.cos(angle) * u + Math.sin(angle) * v, y + py, z - Math.sin(angle) * u + Math.cos(angle) * v, w, h, d, c, metal, angle);
    for (const side of [-1, 1]) {
      face(0, 2.42, side * 1.28, 7.91, .11, .12, dark);
      face(0, .13, side * 1.28, 7.91, .12, .12, dark);
      for (let i = -18; i <= 18; i++) face(i * .20, 1.20, side * 1.286, .055, 2.34, .076, light);
      face(side * 3.97, 1.22, 0, .14, 2.43, .087, dark);
      for (const right of [-1, 1]) face(side * 3.97, 1.2, right * .88, .15, 2.14, .066, light);
    }
    if (collider) solid(x, z, angle ? 2.62 : 7.92, angle ? 7.92 : 2.62, true);
  }

  function park(x, z) {
    sidewalk(x, z, 0x79817a);
    cube(x, .23, z, 35.5, .07, 35.5, 0x536e58, flora);
    cube(x, .279, z, 34.5, .04, 3.1, 0x9f9b87);
    cube(x, .28, z, 3.1, .041, 34.5, 0xa69e81);
    for (const dx of [-12, 12]) {
      for (const dz of [-12, 12]) {
        tree(x + dx, z + dz, 4.6 + random() * 1.7);
        tree(x + dx * .53, z + dz + 3, 3.9 + random());
        bench(x + dx * .82, z + dz * .59, dz > 0 ? s : 0);
      }
    }
    const foundation = [0x7b8583, 0x9c9e8d, 0x889695];
    for (let i = 0; i < 3; i++) column(x, .28 + i * .18, z, 10.5 - i * .6, .23, foundation[i], concrete);
    solid(x, z, 4.4, 4.4, true);
    const fallback = new THREE.Group();
    fallback.position.set(x, .6, z);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.6, 10.5, 12), new THREE.MeshStandardMaterial({ color: 0xc1a38b }));
    pillar.position.y = 5.25;
    fallback.add(pillar);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(2.02, 1.7, .25, 12), new THREE.MeshStandardMaterial({ color: 0x465364 }));
    lip.position.y = 10.5;
    fallback.add(lip);
    const cabin = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.5, 8), new THREE.MeshBasicMaterial({ color: 0xffcf84 }));
    cabin.position.y = 11.35;
    fallback.add(cabin);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.82, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0x78524d }));
    roof.position.y = 12.64;
    fallback.add(roof);
    city.add(fallback);
    new GLTFLoader().load(modelUrl('farol-do-porto.glb'), (asset) => {
      const landmark = asset.scene;
      landmark.position.set(x, .6, z);
      city.add(landmark);
      city.remove(fallback);
      for (const mesh of fallback.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }, undefined, () => {});
    sign('JARDIM DO FAROL', 'PORTO BRUMA  /  1928', 'ice', x + 10.95, 1.57, z + 14.3, 4.5, 1.12, 0, 'municipal');
    cube(x + 10.95, 1.55, z + 14.27, 4.52, 1.18, .14, 0x4a5558, metal);
    cube(x + 10.95, .68, z + 14.27, .15, 1.01, .16, 0x4a5558, metal);
  }

  function cityBlock(x, z) {
    if (x === 90 && z === -90) {
      park(x, z);
      return;
    }
    if (x >= 90 && z >= 30) {
      yard(x, z);
      return;
    }
    if (x === -30 && z === 30) {
      sidewalk(x, z, 0x757d82);
      cube(x, .219, z + 1.8, 29, .018, 26, 0x879093);
      for (const dx of [-13, 13]) {
        for (const dz of [-14.5, 13]) {
          palm(x + dx, z + dz, 5.2);
          bench(x + dx * .84, z + dz * .72, s);
        }
      }
      kiosk(x + 5, z - 14, 'BOTECO 47', 'CAFÉ  /  PETISCOS', 'rose', Math.PI, 5.1, 3.5);
      building(x - 10.1, z + 9.1, 13.9, 15.2, 3, 0x9b6f67, 'residential', Math.PI, ['OFICINA 47', 'ACESSÓRIOS E CORRIDAS', 'coral']);
      building(x + 11, z + 10.4, 14, 14, 3, 0x6b8490, 'residential', s, ['ARMAZÉM', 'DISTRIBUIÇÃO LOCAL', 'ice']);
      return;
    }

    const kind = x < -50 && z < 0 ? 'vila' : x < 10 && z > 55 ? 'mercado' : 'central';
    const palette = walls[kind];
    const pick = (i) => palette[(i + Math.floor(random() * palette.length)) % palette.length];
    sidewalk(x, z, kind === 'vila' ? 0x8c867f : palettes[(random() * palettes.length) | 0]);
    const isCore = Math.abs(x) < 65 && Math.abs(z) < 65;
    const heightLimit = kind === 'central' ? (isCore ? 8 : 9) : (kind === 'vila' ? 3 : 5);
    const angle = z > 0 ? Math.PI : 0;
    const face = x < 0 ? s : -s;
    const palace = x === -30 && z === -30;
    const esmeralda = x === 30 && z === -30;
    const hotel = x === 30 && z === 30;
    const businesses = [
      ['AZULEJO', 'ATELIÊ E CAFÉ', 'ice'],
      ['SOLAR', 'TÁXI 24 HORAS', 'cream'],
      ['MARÉ ALTA', 'FRUTOS DO MAR', 'coral'],
      ['ONDA DISCO', 'OUÇA O LADO B', 'rose'],
      ['MERCÚRIO', 'FARMÁCIA POPULAR', 'ice'],
      ['KITANDA', 'ABERTO ATÉ TARDE', 'cream'],
    ];
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const bx = x + dx * (9.75 + random() * .78);
        const bz = z + dz * (9.75 + random() * .78);
        let w = 14 + random() * 3.22;
        let d = 13 + random() * 4;
        let floors = 1 + (random() * heightLimit | 0);
        let hue = pick(dx + dz + 2);
        let label = random() < (isCore ? .72 : .32) ? businesses[(random() * businesses.length) | 0] : null;
        const nearAxis = x < 0 ? dx > 0 : dx < 0;
        const nearIntersection = dz > 0;
        if (palace && nearAxis && nearIntersection) {
          floors = 8;
          d = 16.75;
          hue = 0x616a7d;
          label = ['RÁDIO BRUMA', '88,3 FM  /  NO AR', 'rose'];
        } else if (esmeralda && nearAxis && nearIntersection) {
          floors = 5;
          hue = 0x57716e;
          label = ['ESMERALDA', 'MERCADO MUNICIPAL', 'ice'];
        } else if (hotel && nearAxis && !nearIntersection) {
          floors = 6;
          hue = 0x806473;
          label = ['HOTEL BRASA', 'PRAÇA DA ESTAÇÃO', 'coral'];
        } else if (palace && !nearIntersection && !nearAxis) {
          floors = 12;
          hue = 0x767583;
          d = 15.8;
        }
        building(bx, bz, w, d, floors, hue, floors > 5 ? 'tower' : 'residential',
          isCore && nearAxis ? face : angle, label);
        if (isCore && nearAxis && label && (palace || hotel || esmeralda)) {
          const xx = bx + (x < 0 ? w * .5 + .43 : -w * .5 - .43);
          const zz = bz + 2;
          if (label[0] === 'RÁDIO BRUMA') {
            sign('BRUMA FM', '88,3', 'rose', xx, 11.8, zz, 4.8, 2.65, face);
            const fx = bx + w / 2 + .096;
            const fz = bz + d / 2 + .096;
            cube(fx, 7.85, fz, .17, 8.5, .17, 0xeb6fa6, neon);
            cube(bx, 4.4, fz, w, .083, .12, 0xf78ab3, neon);
            cube(fx, 4.4, bz, .12, .083, d, 0xf78ab3, neon);
            slab(fx + 3.2, .061, bz + 1.2, 10.3, 9.5, 0xb02a63, wetGlow);
            slab(bx + .3, .061, fz + 3.2, 10.5, 7.7, 0xab3975, wetGlow);
            sign('PORTO BRUMA', 'ONDAS INDEPENDENTES', 'cream', bx, 15, bz + d / 2 + .10, 9.2, 2.21, 0);
            cube(bx + .5, 27.6, bz, .72, 1.2, .71, 0x834958, metal);
            column(bx + .5, 31.7, bz, .13, 7.3, 0x87808a);
            column(bx + .5, 35.3, bz, .28, .29, 0xf85b81, emissive);
          }
          if (label[0] === 'ESMERALDA') {
            sign('ESMERALDA', 'FRESCO TODO DIA', 'ice', xx, 9.8, zz + 2, 8.2, 1.82, face);
            sign('FEIRA DA MARÉ', 'PORTO BRUMA', 'ice', bx, 8.4, bz + d / 2 + .10, 8.15, 1.45, 0);
            const fx = bx - w / 2 - .096;
            const fz = bz + d / 2 + .096;
            cube(fx, 7.1, fz, .13, 6.7, .13, 0x6ad7cc, neon);
            cube(bx, 4.08, fz, w, .10, .13, 0x7ce5d7, neon);
            cube(fx, 4.08, bz, .12, .10, d, 0x63dbd3, neon);
            slab(fx - 3.2, .062, bz + .5, 9.6, 9.3, 0x288777, wetGlow);
            slab(bx, .062, fz + 2.9, 9.7, 7.4, 0x328a8c, wetGlow);
          }
        }
      }
    }
    for (const side of [-1, 1]) {
      const xx = x + 2.05 * side;
      const zz = z + 18 * side;
      const height = 3.87 + random() * 2;
      if (kind === 'vila' && random() > .43) tree(xx, zz, height);
      else palm(xx, zz, height);
    }
    if (isCore) {
      for (const side of [-1, 1]) {
        bench(x + side * 17.8, z - side * 2.2, s);
        cube(x + side * 17.8, .54, z + side * 2.4, .56, .59, .58, 0x4d6767, metal);
      }
    }
  }

  function dockCrane(x, z) {
    const steel = 0xaf714c;
    const shadow = 0x6c626d;
    for (const e of [-1, 1]) {
      cube(x + e * 3.3, 5.9, z, .69, 11.7, .98, steel, metal);
      cube(x + e * 3.3, 7.8, z - .28, .33, 10.7, .48, shadow, metal);
      cube(x + e * 3.3, .57, z, 1.4, .96, 1.7, shadow, metal);
      put(box, metal, x + e * 1.64, 11.04, z, .31, 4.6, .38, steel, 0, 0, e * .78);
    }
    cube(x, 12.5, z, 8.3, .82, 1.48, steel, metal);
    put(box, metal, x, 15.30, z + 4.1, .74, .84, 11.6, steel, 0, -.37);
    cube(x, 13.07, z + 4.7, .19, .22, 9.47, shadow, metal);
    cube(x, 14.64, z + .49, 1.65, 1.79, 1.61, shadow, metal);
    cube(x, 14.7, z + 1.34, 1.41, 1.13, .12, 0x6eaaad, glass);
    cube(x, 13.51, z + 8.65, .04, 3.91, .043, 0x4a5664, metal);
    cube(x, 11.53, z + 8.65, .63, .36, .21, steel, metal);
    cube(x, 16.7, z + 8.62, .35, .18, .31, 0xff7680, emissive);
  }

  function vessel(x, z) {
    put(octagon, metal, x, .42, z, 38, 2.17, 8, 0x485366);
    put(octagon, diffusePaint, x, 1.67, z, 37, .49, 7.4, 0x825f65);
    put(octagon, metal, x, 1.3, z, 38.2, .18, 8.3, 0xa8a18e);
    cube(x - 14, 4.1, z, 6.1, 4.6, 5.5, 0xaaa497);
    cube(x - 14, 6.52, z, 6.46, .23, 5.8, 0x535e6e);
    column(x - 16.1, 7.8, z, 1.38, 2.6, 0x68616d);
    column(x - 16.1, 9.18, z, 1.44, .25, 0xb16654);
    column(x - 10.9, 7.95, z, .15, 3.5, 0x8a8690);
    for (let i = 0; i < 4; i++) {
      cube(x - 16.4 + i * 1.6, 5.51, z + 2.76, 1.03, .63, .06, 0x9bc1b4, emissive);
    }
    for (let i = 0; i < 3; i++) container(x - 7.3 + i * 8.26, 1.83, z, [0x776874, 0x906052, 0x6d786a][i], 0, false);
  }

  function shore() {
    const deck = 0x7d8387;
    cube(0, .035, 189.5, 410, .32, 16, deck);
    cube(0, .18, 197.25, 412, .44, .6, 0x5a626e);
    cube(0, -.18, 198, 411, 1.25, 1.05, 0x424e5b);
    for (let x = -196; x <= 196; x += 5) {
      cube(x, .28, 195.07, .12, .035, 3.92, 0x5d6575);
      if (x % 2 === 0) {
        column(x, .76, 196.95, .16, 1.01, 0x565f68);
        cube(x + 2.5, 1.24, 196.97, 5, .10, .10, 0x9a9090, metal);
        cube(x + 2.5, .88, 196.97, 5, .065, .09, 0x6b7180, metal);
      }
      if (x % 20 === 4) {
        lamps(x, 194, Math.PI, 4.65);
        bench(x + 3.1, 193.6, 0);
      }
    }
    solid(0, 197.3, 412, .56);
    sign('CAIS DAS LANTERNAS', 'AVENIDA DOS ESTIVADORES', 'ice', -10, 2.8, 192, 7.7, 1.34, Math.PI, 'municipal');
    for (const x of [-13.84, -6.16]) cube(x, 1.6, 192.04, .14, 2.8, .19, 0x465765, metal);
    for (const x of [53, 76, -145]) {
      cube(x, -.01, 208, 12, .55, 26, 0x666978, stone);
      dockCrane(x, 205.5);
    }
    vessel(67, 222);
    vessel(-140, 224);
    vessel(129, 242);
  }

  function ocean() {
    const salt = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        night: { value: .5 },
        fogRange: { value: new THREE.Vector2(105, 360) },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec3 vWorld;
        uniform float time, night;
        uniform vec2 fogRange;
        void main() {
          vec2 p = vWorld.xz;
          float waves = sin(p.y * 1.8 + .38 * sin(p.x * .25 + time * .9) + time * 2.);
          float swell = sin(p.y * .51 - p.x * .17 - time * 1.2) + .35 * cos(p.x * 1.42 + p.y * .14);
          float thread = pow(max(0., waves), 13.);
          float stripe = max(0., cos((p.x - 62.) * .025) * .8);
          vec3 dark = mix(vec3(.17,.30,.36), vec3(.027,.091,.14), night);
          vec3 foam = mix(vec3(.38,.55,.54), vec3(.19,.31,.38), night);
          vec3 color = mix(dark, foam, thread * (.18 + .10 * swell) + swell * .062);
          color += vec3(.2,.104,.077) * stripe * max(0.,swell) * .34;
          float fog = smoothstep(fogRange.x, fogRange.y, distance(cameraPosition, vWorld));
          color = mix(color, mix(vec3(.37,.46,.47),vec3(.099,.153,.22), night), fog * .87);
          gl_FragColor = vec4(color,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1900, 1300), salt);
    water.rotation.x = -s;
    water.position.set(0, .038, 848);
    water.onBeforeRender = () => { salt.uniforms.time.value = performance.now() * .001; };
    city.add(water);
    for (let i = 0; i < 31; i++) {
      const x = -750 + i * 46;
      const z = 675 + Math.sin(i * .8) * 91;
      put(hemisphere, concrete, x, -11, z, 155 + random() * 55, 83 + random() * 59, 112 + random() * 175, 0x556b7e, 0, .55);
    }
    return salt.uniforms.night;
  }

  terrain();
  for (const x of roads.slice(0, -1)) {
    for (const z of roads.slice(0, -1)) cityBlock(x + 30, z + 30);
  }
  for (const x of roads) {
    for (const z of roads) {
      if ((x + z) % 120 === 0 || Math.abs(x) + Math.abs(z) < 150) trafficLights(x, z);
      if (x < 180) {
        lamps(x + 19, z + (z < 180 ? 9.3 : -9.3), z < 180 ? Math.PI : 0);
      }
      if (z < 180) {
        lamps(x + (x < 180 ? 9.3 : -9.3), z + 43, x < 180 ? -s : s);
      }
    }
  }
  palm(-11.47, -11.77, 7, false);
  palm(11.38, -12.05, 6.2, false);
  palm(-11.71, 11.94, 7.85, false);
  palm(11.7, 11.7, 6.2, false);
  bollards(11.9, -11.8, 5, 0);
  bollards(-18, 12.2, 5, 0);
  shore();
  const seaNight = ocean();

  function installBatch(geometry, material, instances) {
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    mesh.castShadow = material === structure;
    if ([groundMat, asphaltMat, stone].includes(material)) mesh.receiveShadow = true;
    for (const [i, entry] of instances.entries()) {
      const [x, y, z, w, h, d, color, yaw, tilt, roll] = entry;
      scratch.position.set(x, y, z);
      scratch.rotation.set(tilt, yaw, roll, 'YXZ');
      scratch.scale.set(w, h, d);
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
      mesh.setColorAt(i, tint.setHex(color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    city.add(mesh);
  }

  for (const { geometry, material, instances } of batches.values()) {
    if (instances.length < 260 || [asphaltMat, wetGlow, streetGlow].includes(material)) {
      installBatch(geometry, material, instances);
    } else {
      const regions = new Map();
      for (const entry of instances) {
        const [x, , z] = entry;
        const kx = Math.floor(x / 120);
        const kz = Math.floor(z / 120);
        const sector = kx * 100 + kz;
        if (!regions.has(sector)) regions.set(sector, []);
        regions.get(sector).push(entry);
      }
      for (const chunk of regions.values()) installBatch(geometry, material, chunk);
    }
  }

  function setNight(amount) {
    const night = THREE.MathUtils.clamp(amount, 0, 1);
    seaNight.value = night;
    luminous.color.setScalar(.48 + night * .68);
    softLight.color.setScalar(.58 + night * .66);
    streetGlow.opacity = .02 + night * .17;
    wetGlow.opacity = .09 + night * .38;
    neon.color.setScalar(.65 + night * .53);
  }

  return { roads, extent, districts, blocks, collides, setNight };
}
