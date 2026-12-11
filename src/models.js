import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const carTemplates = new Map();
const wheelTemplates = new Map();
const personTemplates = new Map();
const materials = new Map();
const stamp = new THREE.Object3D();
const box = new THREE.BoxGeometry(1, 1, 1);
const roundedBox = new RoundedBoxGeometry(1, 1, 1, 1, 0.17);
const roundedBoxFine = new RoundedBoxGeometry(1, 1, 1, 2, 0.17);
const sphere = new THREE.SphereGeometry(1, 12, 8);
const tireShape = new THREE.LatheGeometry([
  new THREE.Vector2(0.19, -0.46), new THREE.Vector2(0.33, -0.46),
  new THREE.Vector2(0.40, -0.33), new THREE.Vector2(0.43, -0.22),
  new THREE.Vector2(0.43, 0.22), new THREE.Vector2(0.40, 0.33),
  new THREE.Vector2(0.33, 0.46), new THREE.Vector2(0.19, 0.46),
], 22).rotateZ(Math.PI / 2);
const axleCylinder = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2);

function surface(color, roughness = 0.62, metalness = 0, glow = 0) {
  const key = `${color}/${roughness}/${metalness}/${glow}`;
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshStandardMaterial({
      color, roughness, metalness, emissive: glow ? color : 0, emissiveIntensity: glow,
    }));
  }
  return materials.get(key);
}

const trim = surface(0x161821, 0.62, 0.26);
const carbon = surface(0x090d15, 0.85);
const rubber = surface(0x101117, 0.9);
const wheelMetal = surface(0x8a9b9f, 0.39, 0.47);
const brakeMetal = surface(0x5b463f, 0.55, 0.34);
const glass = surface(0x213845, 0.25, 0.39, 0.12);
const glassBand = surface(0x456477, 0.33, 0.18, 0.12);
const chrome = surface(0xc2aeb3, 0.39, 0.38);
const whiteLight = surface(0xf3f1ce, 0.35, 0.1, 2);
const tailLight = surface(0xff2849, 0.41, 0.05, 1.35);
const markerLight = surface(0xffa12e, 0.5, 0, 1.1);
const slate = surface(0x23333d, 0.84);
const distanceMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });

function part(parent, geometry, material, position, scale = [1, 1, 1], rotation = [0, 0, 0], shadow = false) {
  stamp.position.set(...position);
  stamp.rotation.set(...rotation);
  stamp.scale.set(...scale);
  stamp.updateMatrix();
  const transformed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  transformed.applyMatrix4(stamp.matrix);
  const bucket = parent.get(material) ?? { geometries: [], castShadow: false };
  bucket.geometries.push(transformed);
  bucket.castShadow ||= shadow;
  parent.set(material, bucket);
}

function finish(parent, parts) {
  for (const [material, { geometries, castShadow }] of parts) {
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
    if (geometries.length > 1) geometries.forEach((entry) => entry.dispose());
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

function finishColored(parent, parts) {
  const entries = [];
  for (const [material, { geometries }] of parts) {
    for (const geometry of geometries) {
      const values = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < values.length; i += 3) material.color.toArray(values, i);
      geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
      entries.push(geometry);
    }
  }
  parent.add(new THREE.Mesh(mergeGeometries(entries), distanceMaterial));
  entries.forEach((entry) => entry.dispose());
}

function addDistanceDetail(parent, near, far, distance) {
  const lod = new THREE.LOD();
  far.visible = false;
  lod.addLevel(near, 0);
  lod.addLevel(far, distance, 0.12);
  parent.add(lod);
}

function geometry(vertices, index) {
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length * 2), 2));
  result.setIndex(index);
  result.computeVertexNormals();
  return result;
}

function hull(sections, ring) {
  const rings = sections.map(ring);
  const sides = rings[0].length;
  const vertices = rings.flat();
  const index = [];
  const rearStart = (rings.length - 1) * sides;
  for (let i = 1; i < sides - 1; i++) {
    index.push(0, i + 1, i, rearStart, rearStart + i, rearStart + i + 1);
  }
  for (let row = 0; row < rings.length - 1; row++) {
    for (let i = 0; i < sides; i++) {
      const start = row * sides;
      const a = start + i;
      const b = start + ((i + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  return geometry(vertices, index);
}

function shellRing([z, w, low, high]) {
  const depth = high - low;
  const bevel = Math.min(0.17, depth * 0.31);
  const shoulder = Math.min(0.15, depth * 0.31);
  const crown = Math.min(0.035, depth * 0.12);
  return [
    [-w * 0.82, low, z], [w * 0.82, low, z], [w, low + bevel, z],
    [w, high - shoulder, z], [w * 0.91, high - crown, z], [w * 0.53, high, z],
    [-w * 0.53, high, z], [-w * 0.91, high - crown, z],
    [-w, high - shoulder, z], [-w, low + bevel, z],
  ];
}

function panel(batch, material, points) {
  const polygon = geometry(points, points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  part(batch, polygon, material, [0, 0, 0]);
  polygon.dispose();
}

function ringTrim(batch, side, x, axleY, z, radius) {
  const vertices = [];
  const index = [];
  for (let step = 0; step <= 12; step++) {
    const angle = -0.12 + 3.38 * step / 12;
    for (const offset of [0, 0.044]) {
      vertices.push([side * x, axleY + Math.sin(angle) * (radius + offset), z + Math.cos(angle) * (radius + offset)]);
    }
    if (step > 0) {
      const a = 2 * (step - 1);
      if (side > 0) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const arch = geometry(vertices, index);
  part(batch, arch, trim, [0, 0, 0]);
  arch.dispose();
}

const carSpecs = {
  coupe: { label: 'Vagalume GT', length: 4.34, width: 1.89, deck: 0.93, roof: 1.51, axle: 1.30, wheel: 0.35, cabin: [-1.03, -0.47, 0.62, 1.27], taper: 0.88 },
  taxi: { label: 'Cometa Táxi', length: 4.55, width: 1.92, deck: 1.05, roof: 1.70, axle: 1.36, wheel: 0.36, cabin: [-1.12, -0.56, 0.82, 1.43], taper: 0.92 },
  van: { label: 'Canavial Furgão', length: 4.88, width: 2.02, deck: 1.24, roof: 2.17, axle: 1.48, wheel: 0.39, cabin: [-1.68, -0.98, 2.05, 2.28], taper: 0.96 },
  pickup: { label: 'Aratu Picape', length: 4.96, width: 2.04, deck: 1.21, roof: 2.05, axle: 1.59, wheel: 0.43, cabin: [-1.43, -0.84, 0.38, 0.62], taper: 0.96 },
  interceptor: { label: 'Farol Interceptor', length: 4.60, width: 1.98, deck: 1.02, roof: 1.63, axle: 1.43, wheel: 0.37, cabin: [-1.11, -0.45, 0.76, 1.34], taper: 0.90 },
};

function makeWheel(radius, side) {
  const key = `${radius}/${side}`;
  if (wheelTemplates.has(key)) return wheelTemplates.get(key).clone(true);
  const wheel = new THREE.Group();
  wheel.name = 'wheel';
  const pieces = new Map();
  part(pieces, tireShape, rubber, [0, 0, 0], [0.29, radius / 0.43, radius / 0.43], [0, 0, 0], true);
  part(pieces, axleCylinder, trim, [0, 0, 0], [0.218, radius * 0.73, radius * 0.73]);
  part(pieces, axleCylinder, brakeMetal, [side * 0.107, 0, 0], [0.016, radius * 0.52, radius * 0.52]);
  part(pieces, axleCylinder, wheelMetal, [side * 0.122, 0, 0], [0.041, radius * 0.27, radius * 0.27]);
  for (let n = 0; n < 8; n++) {
    const angle = n / 8 * Math.PI * 2;
    part(pieces, box, wheelMetal,
      [side * 0.125, Math.cos(angle) * radius * 0.44, Math.sin(angle) * radius * 0.44],
      [0.025, radius * 0.55, radius * 0.12], [angle + 0.09, 0, 0]);
  }
  part(pieces, axleCylinder, chrome, [side * 0.14, 0, 0], [0.013, radius * 0.12, radius * 0.12]);
  finish(wheel, pieces);
  wheelTemplates.set(key, wheel);
  return wheel.clone(true);
}

function carBody(template, type, spec, paint) {
  const body = new Map();
  const half = spec.length / 2;
  const w = spec.width / 2;
  const low = spec.wheel * 0.76;
  const h = spec.deck;
  const blunt = type === 'van' || type === 'pickup';
  const bodyHull = hull([
    [-half, w * 0.84, low + 0.10, h - (blunt ? 0.15 : 0.21)],
    [-half + 0.19, w * 0.96, low + 0.015, h - 0.10],
    [-spec.axle, w, low, h - 0.018], [-0.78, w * 0.99, low, h],
    [0.72, w * 0.985, low, h - 0.014], [spec.axle, w, low, h - 0.045],
    [half - 0.16, w * 0.97, low + 0.04, h - 0.075], [half, w * 0.90, low + 0.10, h - 0.10],
  ], shellRing);
  part(body, bodyHull, paint, [0, 0, 0], [1, 1, 1], [0, 0, 0], true);
  bodyHull.dispose();

  const [frontLow, frontHigh, rearHigh, rearLow] = spec.cabin;
  const cabinBase = h - 0.025;
  const cabinWidth = w * 0.94;
  const roofW = cabinWidth * (blunt ? 0.90 : 0.80);
  const cabin = hull([
    [frontLow, cabinWidth * 0.91, cabinBase - 0.02, cabinBase + 0.024],
    [frontHigh, roofW, cabinBase - 0.015, spec.roof - 0.037],
    [rearHigh, roofW * spec.taper, cabinBase - 0.015, spec.roof - 0.016],
    [rearLow, cabinWidth * 0.91, cabinBase - 0.02, cabinBase + 0.033],
  ], shellRing);
  part(body, cabin, paint, [0, 0, 0], [1, 1, 1], [0, 0, 0], true);
  cabin.dispose();

  const base = cabinBase + 0.075;
  const top = spec.roof - 0.100;
  const frontZ = frontLow + 0.011;
  const frontTopZ = frontHigh - 0.116;
  const rearZ = rearLow - 0.006;
  const rearTopZ = rearHigh + 0.114;
  panel(body, glass, [[-cabinWidth * 0.72, base, frontZ], [-roofW * 0.81, top, frontTopZ], [roofW * 0.81, top, frontTopZ], [cabinWidth * 0.72, base, frontZ]]);
  panel(body, glass, [[cabinWidth * 0.73, base, rearZ], [roofW * 0.78 * spec.taper, top, rearTopZ], [-roofW * 0.78 * spec.taper, top, rearTopZ], [-cabinWidth * 0.73, base, rearZ]]);
  const bandY = top - 0.055;
  const bandZ = THREE.MathUtils.lerp(frontTopZ, frontZ, 0.055 / (top - base)) - 0.006;
  const upperBandZ = THREE.MathUtils.lerp(frontTopZ, frontZ, 0.02 / (top - base)) - 0.006;
  panel(body, glassBand, [[-roofW * 0.70, bandY, bandZ], [-roofW * 0.70, top - 0.02, upperBandZ], [roofW * 0.70, top - 0.02, upperBandZ], [roofW * 0.70, bandY, bandZ]]);

  for (const side of [-1, 1]) {
    const baseX = (cabinWidth * 0.956 + 0.028) * side;
    const topX = (roofW * 0.967 + 0.022) * side;
    const centerZ = type === 'van' ? -0.23 : 0.17;
    const windows = [
      [[baseX, base, frontLow + 0.24], [topX, top, frontHigh + 0.12], [topX, top, centerZ - 0.053], [baseX, base, centerZ - 0.045]],
    ];
    if (type !== 'van') {
      windows.push([[baseX, base, centerZ + 0.052], [topX, top, centerZ + 0.045], [topX * spec.taper, top, rearHigh - 0.10], [baseX * 0.963, base, rearLow - 0.20]]);
    }
    for (const shape of windows) panel(body, glass, side > 0 ? shape : shape.slice().reverse());
    part(body, roundedBox, trim, [side * (w - 0.005), low + 0.09, 0], [0.11, 0.13, spec.axle * 1.66]);
    part(body, box, trim, [side * w * 0.997, h - 0.175, centerZ], [0.012, 0.32, 0.022]);
    part(body, roundedBox, chrome, [side * (w + 0.006), h - 0.158, centerZ - 0.14], [0.025, 0.032, 0.155]);
    part(body, roundedBox, paint, [side * (w + 0.055), base + 0.035, frontLow + 0.23], [0.245, 0.115, 0.19], [0, side * 0.22, 0]);
    part(body, roundedBox, glassBand, [side * (w + 0.073), base + 0.035, frontLow + 0.321], [0.155, 0.076, 0.016], [0, side * 0.15, 0]);
    for (const z of [-spec.axle, spec.axle]) ringTrim(body, side, w * 1.006, spec.wheel, z, spec.wheel + 0.027);
  }

  for (const side of [-1, 1]) {
    part(body, roundedBox, trim, [side * w * 0.63, h - 0.249, -half - 0.003], [w * 0.61, 0.174, 0.088], [0, side * -0.10, 0]);
    part(body, roundedBox, whiteLight, [side * w * 0.65, h - 0.239, -half - 0.052], [w * 0.50, 0.065, 0.024], [0, side * -0.06, side * 0.045]);
    part(body, roundedBox, markerLight, [side * w * 0.876, h - 0.242, -half - 0.028], [w * 0.085, 0.059, 0.071], [0, side * 0.29, 0]);
    part(body, roundedBox, trim, [side * w * 0.64, h - 0.164, half - 0.006], [w * 0.66, 0.151, 0.088]);
    part(body, roundedBox, tailLight, [side * w * 0.65, h - 0.151, half + 0.045], [w * 0.52, 0.053, 0.045], [0, side * 0.08, 0]);
    part(body, roundedBox, chrome, [side * w * 0.72, low + 0.095, half + 0.026], [0.17, 0.096, 0.105]);
    part(body, roundedBox, carbon, [side * w * 0.72, low + 0.095, half + 0.081], [0.124, 0.050, 0.010]);
  }
  part(body, roundedBox, carbon, [0, h - 0.362, -half - 0.014], [w * 0.83, 0.218, 0.061]);
  part(body, roundedBox, trim, [0, low + 0.076, -half + 0.025], [w * 1.82, 0.13, 0.24]);
  part(body, roundedBox, trim, [0, low + 0.077, half - 0.01], [w * 1.75, 0.14, 0.19]);
  for (let row = 0; row < 3; row++) part(body, box, chrome, [0, h - 0.406 + row * 0.048, -half - 0.049], [w * 0.65, 0.009, 0.009]);
  part(body, roundedBox, chrome, [0, h - 0.169, -half - 0.008], [0.12, 0.051, 0.019]);
  part(body, roundedBox, chrome, [0, h - 0.175, half + 0.035], [0.11, 0.050, 0.018]);
  part(body, roundedBox, trim, [0, low + 0.205, half + 0.048], [0.357, 0.135, 0.025]);
  part(body, roundedBox, surface(0xe0d4b7), [0, low + 0.21, half + 0.064], [0.288, 0.088, 0.014]);
  for (let n = 0; n < 5; n++) {
    part(body, box, trim, [-0.092 + n * 0.045, low + 0.212, half + 0.072], [0.015 + n % 2 * 0.006, 0.032, 0.003]);
  }

  if (type === 'coupe') {
    const stripe = surface(0x293444, 0.48, 0.2);
    for (const side of [-1, 1]) {
      part(body, box, stripe, [side * 0.167, spec.roof - 0.007, 0.10], [0.082, 0.014, 0.86], [-0.018, 0, 0]);
      part(body, box, stripe, [side * 0.167, h - 0.016, -1.23], [0.082, 0.012, 0.55], [-0.036, 0, 0]);
    }
    part(body, roundedBox, trim, [0, h + 0.068, half - 0.29], [w * 1.79, 0.061, 0.24], [-0.14, 0, 0]);
    for (const side of [-1, 1]) part(body, box, trim, [side * w * 0.62, h - 0.016, half - 0.30], [0.083, 0.20, 0.13], [-0.24, 0, 0]);
  }
  if (type === 'taxi') {
    part(body, roundedBox, carbon, [0, spec.roof + 0.035, -0.20], [0.57, 0.09, 0.27]);
    part(body, roundedBox, markerLight, [0, spec.roof + 0.112, -0.20], [0.49, 0.14, 0.23]);
    for (const side of [-1, 1]) {
      for (let n = 0; n < 12; n++) {
        part(body, box, trim, [side * (w + 0.004), h - 0.27 + (n % 2) * 0.075, -0.69 + 0.12 * n], [0.016, 0.08, 0.12]);
      }
    }
  }
  if (type === 'pickup') {
    part(body, roundedBox, carbon, [0, h + 0.007, 1.49], [w * 1.57, 0.033, 1.61]);
    for (const side of [-1, 1]) {
      part(body, roundedBox, paint, [side * w * 0.86, h + 0.126, 1.49], [0.19, 0.22, 1.68]);
      part(body, roundedBox, trim, [side * w * 0.86, h + 0.229, 1.49], [0.21, 0.042, 1.70]);
    }
    part(body, roundedBox, paint, [0, h + 0.08, half - 0.10], [w * 1.7, 0.27, 0.18]);
    for (let n = -3; n <= 3; n++) part(body, box, trim, [n * 0.186, h + 0.031, 1.49], [0.042, 0.016, 1.44]);
  }
  if (type === 'van') {
    for (const side of [-1, 1]) {
      const vanStripe = surface(0xdba351, 0.66);
      part(body, roundedBox, vanStripe, [side * w * 0.920, h + 0.31, 0.94], [0.020, 0.12, 2.36]);
      part(body, roundedBox, trim, [side * w * 0.924, h + 0.21, 1.91], [0.027, 0.095, 0.27]);
      part(body, roundedBox, carbon, [side * w * 0.32, h + 0.36, half - 0.147], [0.019, 0.61, 0.026]);
    }
  }
  if (type === 'interceptor') {
    for (const side of [-1, 1]) {
      part(body, roundedBox, surface(0xe4e3d0, 0.52), [side * w * 0.997, h - 0.252, 0.15], [0.032, 0.21, 1.36]);
      part(body, box, surface(0x56d1c7, 0.62, 0, 0.23), [side * (w + 0.019), h - 0.237, 0.15], [0.012, 0.044, 1.07]);
    }
    part(body, roundedBox, trim, [0, spec.roof + 0.032, 0.05], [1.10, 0.079, 0.26]);
    part(body, roundedBox, trim, [0, h - 0.39, -half - 0.114], [w * 1.16, 0.078, 0.13]);
    for (const side of [-1, 1]) part(body, roundedBox, trim, [side * 0.35, h - 0.314, -half - 0.10], [0.084, 0.36, 0.14]);
  }
  finish(template, body);
}

function distantCar(type, spec, paint) {
  const model = new THREE.Group();
  const parts = new Map();
  const w = spec.width / 2;
  const half = spec.length / 2;
  const [frontLow, frontHigh, rearHigh, rearLow] = spec.cabin;
  const body = hull([
    [-half, w * 0.88, 0.31, spec.deck - 0.12], [-spec.axle, w, 0.27, spec.deck - 0.04],
    [spec.axle, w, 0.27, spec.deck - 0.035], [half, w * 0.93, 0.33, spec.deck - 0.10],
  ], shellRing);
  part(parts, body, paint, [0, 0, 0]);
  body.dispose();
  const roof = hull([
    [frontLow, w * 0.86, spec.deck - 0.04, spec.deck - 0.01],
    [frontHigh, w * 0.79, spec.deck, spec.roof - 0.045],
    [rearHigh, w * 0.74, spec.deck, spec.roof - 0.01],
    [rearLow, w * 0.86, spec.deck - 0.06, spec.deck - 0.025],
  ], shellRing);
  part(parts, roof, glass, [0, 0, 0]);
  roof.dispose();
  part(parts, box, paint, [0, spec.roof - 0.025, (frontHigh + rearHigh) / 2], [w * 1.47, 0.04, rearHigh - frontHigh]);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      part(parts, axleCylinder, rubber, [side * w, spec.wheel, end * spec.axle], [0.22, spec.wheel, spec.wheel]);
      part(parts, axleCylinder, wheelMetal, [side * (w + 0.113), spec.wheel, end * spec.axle], [0.02, spec.wheel * 0.59, spec.wheel * 0.59]);
    }
    part(parts, box, whiteLight, [side * w * 0.63, spec.deck - 0.239, -half - 0.03], [w * 0.50, 0.065, 0.031]);
    part(parts, box, tailLight, [side * w * 0.63, spec.deck - 0.151, half + 0.03], [w * 0.52, 0.053, 0.036]);
  }
  if (type === 'taxi' || type === 'interceptor') {
    part(parts, box, type === 'taxi' ? markerLight : tailLight, [0, spec.roof + 0.10, 0.05], [0.54, 0.15, 0.22]);
  }
  finishColored(model, parts);
  return model;
}

function makeCar(type, color) {
  const spec = carSpecs[type];
  const detailed = new THREE.Group();
  detailed.name = 'carDetail';
  const base = new THREE.Color(color);
  const paint = new THREE.MeshPhysicalMaterial({
    color: base, metalness: 0.25, roughness: 0.38, clearcoat: 0.46, clearcoatRoughness: 0.36,
  });
  carBody(detailed, type, spec, paint);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.name = end < 0 ? 'steer' : 'rearAxle';
      pivot.position.set(side * (spec.width / 2 - 0.064), spec.wheel, end * spec.axle);
      pivot.add(makeWheel(spec.wheel, side));
      detailed.add(pivot);
    }
  }
  if (type === 'interceptor') {
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(roundedBox, side < 0 ? tailLight : surface(0x2baefc, 0.45, 0, 1.5));
      bar.name = side < 0 ? 'redBeacon' : 'blueBeacon';
      bar.scale.set(0.469, 0.118, 0.218);
      bar.position.set(side * 0.25, spec.roof + 0.088, 0.05);
      detailed.add(bar);
    }
  }
  const template = new THREE.Group();
  template.name = spec.label;
  template.userData = { type, label: spec.label, width: spec.width, length: spec.length, wheelRadius: spec.wheel };
  addDistanceDetail(template, detailed, distantCar(type, spec, paint), type === 'interceptor' ? 83 : 61);
  return template;
}

export function createCar(type = 'coupe', color = 0xe6b855) {
  const modelType = Object.hasOwn(carSpecs, type) ? type : 'coupe';
  const key = `${modelType}/${new THREE.Color(color).getHexString()}`;
  if (!carTemplates.has(key)) carTemplates.set(key, makeCar(modelType, color));
  return carTemplates.get(key).clone(true);
}

export function animateCar(model, speed, steer, dt) {
  const turn = THREE.MathUtils.clamp(steer || 0, -1, 1) * 0.45;
  const step = Math.max(0, Math.min(dt || 0, 0.1));
  const detailed = model.children[0].levels[0].object;
  for (const pivot of detailed.children) {
    if (pivot.name === 'steer') pivot.rotation.y = THREE.MathUtils.lerp(pivot.rotation.y, turn, 1 - Math.exp(-step * 15));
    if (pivot.name === 'steer' || pivot.name === 'rearAxle') {
      const wheel = pivot.children[0];
      wheel.rotation.x = (wheel.rotation.x - speed * step / model.userData.wheelRadius) % (2 * Math.PI);
    }
  }
  if (model.userData.type === 'interceptor') {
    const phase = ((model.userData.beaconPhase ?? 0) + step) % 0.76;
    model.userData.beaconPhase = phase;
    const blinking = model.userData.siren !== false;
    const pulse = phase % 0.19 < 0.115;
    const red = detailed.getObjectByName('redBeacon');
    const blue = detailed.getObjectByName('blueBeacon');
    red.material = blinking && pulse && phase < 0.38 ? surface(0xff2246, 0.35, 0, 4.3) : surface(0x702534, 0.55, 0, 0.33);
    blue.material = blinking && pulse && phase >= 0.38 ? surface(0x2baefc, 0.35, 0, 4.3) : surface(0x233f74, 0.55, 0, 0.33);
  }
}

function oval(sections, sides = 12) {
  return hull(sections, ([y, radiusX, radiusZ, shiftX = 0, shiftZ = 0]) =>
    Array.from({ length: sides }, (_, i) => {
      const angle = i * Math.PI * 2 / sides;
      return [Math.cos(angle) * radiusX + shiftX, y, -Math.sin(angle) * radiusZ + shiftZ];
    }));
}

function sculpt(batch, mat, sections, shadow = false, sides = 12) {
  const shape = oval(sections, sides);
  part(batch, shape, mat, [0, 0, 0], [1, 1, 1], [0, 0, 0], shadow);
  shape.dispose();
}

function makeLimb(rig, name, position, rotation = [0, 0, 0]) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...position);
  group.rotation.set(...rotation);
  rig.add(group);
  return group;
}

function makeHead(rig, style, skin, variant) {
  const head = makeLimb(rig, 'head', [0, 1.545, 0]);
  const batch = new Map();
  const skinShadow = surface(new THREE.Color(skin.color).multiplyScalar(0.77).getHex(), 0.79);
  const darkHair = surface(variant % 3 === 0 && style === 'pedestrian' ? 0x51402b : 0x251927, 0.87);
  const player = style === 'player';
  sculpt(batch, skin, [
    [0.012, 0.064, 0.057, 0, 0.007], [0.051, 0.071, 0.076, 0, 0],
    [0.090, 0.089, 0.097, 0, -0.010], [0.147, 0.102, 0.104, 0, -0.002],
    [0.208, 0.091, 0.089, 0, 0.006], [0.246, 0.058, 0.055, 0, 0.014],
  ], true);
  part(batch, sphere, skin, [0, 0.114, -0.107], [0.023, 0.027, 0.027]);
  part(batch, sphere, skinShadow, [0, 0.067, -0.089], [0.027, 0.006, 0.006]);
  for (const side of [-1, 1]) {
    part(batch, sphere, skin, [side * 0.098, 0.122, 0.012], [0.021, 0.035, 0.027]);
    part(batch, sphere, skinShadow, [side * 0.112, 0.121, 0.005], [0.006, 0.019, 0.013]);
    part(batch, sphere, surface(0xf4e3ca, 0.75), [side * 0.04, 0.143, -0.100], [0.021, 0.009, 0.011]);
    part(batch, sphere, darkHair, [side * 0.039, 0.143, -0.110], [0.006, 0.008, 0.006]);
    part(batch, roundedBox, darkHair, [side * 0.041, 0.164, -0.103], [0.040, 0.010, 0.010], [0, -side * 0.15, side * 0.12]);
    if (player) part(batch, roundedBox, surface(0xf4c16f, 0.37, 0.38, 0.08), [side * 0.105, 0.091, 0.014], [0.016, 0.027, 0.017]);
  }
  if (style === 'police') {
    part(batch, sphere, slate, [0, 0.220, 0.012], [0.118, 0.073, 0.110]);
    part(batch, roundedBox, carbon, [0, 0.197, -0.088], [0.205, 0.019, 0.127], [-0.12, 0, 0]);
    part(batch, roundedBox, surface(0xc4ae77, 0.47, 0.28), [0, 0.228, -0.088], [0.052, 0.035, 0.013]);
  } else {
    part(batch, sphere, darkHair, [0, 0.211, 0.017], [0.108, player ? 0.076 : 0.058, 0.108], [0.22, 0, 0], true);
    part(batch, sphere, darkHair, [0, 0.159, 0.057], [0.103, 0.088, 0.064]);
    if (player) {
      part(batch, sphere, darkHair, [0.036, 0.204, -0.069], [0.074, 0.047, 0.049], [0, 0, -0.23]);
      part(batch, sphere, surface(0x483045, 0.72), [0.027, 0.260, 0.038], [0.059, 0.025, 0.071], [0, 0, -0.32]);
      const pony = makeLimb(head, 'pony', [0, 0.13, 0.106], [-0.2, 0, 0]);
      const hair = new Map();
      part(hair, roundedBox, surface(0xeda44e, 0.62), [0, 0.005, 0.01], [0.071, 0.026, 0.067]);
      for (let n = 0; n < 5; n++) {
        part(hair, sphere, darkHair, [n % 2 ? 0.012 : -0.007, -0.029 * (n + 1), 0.019 + n * 0.011], [0.046 - n * 0.005, 0.042, 0.041 - n * 0.004], [-0.23, 0, n % 2 ? 0.29 : -0.26]);
      }
      finish(pony, hair);
    }
  }
  finish(head, batch);
}

function makeArms(rig, side, appearance) {
  const { style, jacket, yoke, skin, highlight } = appearance;
  const letter = side < 0 ? 'L' : 'R';
  const arm = makeLimb(rig, `arm${letter}`, [side * 0.207, 1.404, 0.004], [0, 0, side * 0.10]);
  const upper = new Map();
  sculpt(upper, jacket, [[-0.255, 0.052, 0.054], [-0.169, 0.067, 0.065], [-0.041, 0.079, 0.072], [0.043, 0.057, 0.056]], true, 9);
  part(upper, sphere, yoke, [side * 0.010, -0.030, 0.002], [0.081, 0.099, 0.073]);
  if (style === 'player') {
    part(upper, roundedBox, highlight, [side * 0.07, -0.105, 0.005], [0.020, 0.064, 0.076], [0, 0, -side * 0.10]);
    part(upper, roundedBox, slate, [side * 0.064, -0.161, 0.008], [0.020, 0.019, 0.067], [0, 0, -side * 0.10]);
  }
  finish(arm, upper);
  const elbow = makeLimb(arm, `elbow${letter}`, [0, -0.238, 0.002], [0.28, 0, 0]);
  const fore = new Map();
  sculpt(fore, style === 'pedestrian' ? skin : jacket, [[-0.213, 0.035, 0.037], [-0.151, 0.042, 0.047], [-0.039, 0.057, 0.056], [0.008, 0.048, 0.047]], true, 9);
  part(fore, roundedBox, style === 'pedestrian' ? yoke : slate, [0, -0.201, 0.001], [0.075, 0.047, 0.082]);
  part(fore, sphere, skin, [0, -0.242, -0.007], [0.035, 0.055, 0.034]);
  part(fore, sphere, skin, [-side * 0.024, -0.228, -0.023], [0.019, 0.029, 0.019], [0, 0, -side * 0.24]);
  finish(elbow, fore);
}

function makeLegs(rig, side, appearance) {
  const { style, pants, pantsDark, highlight } = appearance;
  const letter = side < 0 ? 'L' : 'R';
  const thigh = makeLimb(rig, `leg${letter}`, [side * 0.090, 0.86, 0]);
  const upper = new Map();
  sculpt(upper, pants, [[-0.357, 0.059, 0.067], [-0.246, 0.071, 0.078], [-0.100, 0.081, 0.088], [0.050, 0.087, 0.088]], true, 10);
  if (style === 'player') {
    part(upper, roundedBox, pantsDark, [side * 0.066, -0.132, 0.014], [0.035, 0.168, 0.135], [0, 0, side * 0.09]);
    part(upper, box, highlight, [side * 0.087, -0.102, 0.008], [0.008, 0.022, 0.085]);
  }
  finish(thigh, upper);
  const calf = makeLimb(thigh, `knee${letter}`, [0, -0.339, 0], [-0.11, 0, 0]);
  const lower = new Map();
  sculpt(lower, pants, [[-0.386, 0.043, 0.048], [-0.251, 0.052, 0.062], [-0.122, 0.062, 0.075], [0.015, 0.062, 0.069]], true, 10);
  part(lower, roundedBox, pantsDark, [0, -0.059, -0.059], [0.100, 0.115, 0.050], [-0.07, 0, 0]);
  finish(calf, lower);
  const shoe = makeLimb(calf, `shoe${letter}`, [0, -0.393, 0.007], [0.11, 0, 0]);
  const sole = new Map();
  const soleMat = style === 'player' ? surface(0xb6aaa0, 0.86) : carbon;
  part(sole, roundedBox, carbon, [0, -0.057, -0.050], [0.115, 0.095, 0.226], [0.06, 0, 0], true);
  part(sole, roundedBox, soleMat, [0, -0.108, -0.063], [0.122, 0.033, 0.232]);
  if (style === 'player') {
    part(sole, roundedBox, highlight, [0, -0.047, 0.056], [0.096, 0.036, 0.035]);
    for (let n = 0; n < 3; n++) part(sole, box, soleMat, [0, -0.014 - n * 0.004, -0.073 - n * 0.024], [0.076, 0.007, 0.006]);
  }
  finish(shoe, sole);
}

function distantPerson({ skin, jacket, yoke, pants, style }) {
  const simple = new THREE.Group();
  simple.name = 'distancePerson';
  const upper = new Map();
  sculpt(upper, jacket, [[0.907, 0.154, 0.101], [1.096, 0.15, 0.11], [1.375, 0.219, 0.121], [1.476, 0.086, 0.071]], false, 8);
  part(upper, sphere, skin, [0, 1.642, 0], [0.098, 0.157, 0.105]);
  part(upper, sphere, style === 'police' ? slate : carbon, [0, 1.724, 0.016], [0.107, 0.113, 0.103]);
  for (const side of [-1, 1]) {
    part(upper, sphere, yoke, [side * 0.215, 1.218, 0.002], [0.068, 0.247, 0.071], [0, 0, side * 0.07]);
    part(upper, sphere, skin, [side * 0.240, 0.992, -0.013], [0.039, 0.056, 0.038]);
    const leg = makeLimb(simple, side < 0 ? 'distanceLegL' : 'distanceLegR', [side * 0.090, 0.93, 0]);
    const lower = new Map();
    sculpt(lower, pants, [[-0.84, 0.057, 0.065], [-0.39, 0.075, 0.081], [0.014, 0.087, 0.093]], false, 7);
    part(lower, box, carbon, [0, -0.862, -0.044], [0.119, 0.113, 0.21]);
    finishColored(leg, lower);
  }
  finishColored(simple, upper);
  return simple;
}

function makePerson(style, tint) {
  const template = new THREE.Group();
  const rig = makeLimb(template, 'rig', [0, 0, 0]);
  const player = style === 'player';
  const police = style === 'police';
  const skinColors = [0x96614b, 0xc4886b, 0x734736, 0xbb835f, 0x9a674b];
  const variant = (new THREE.Color(tint).getHex() % 101) % skinColors.length;
  const skin = surface(player ? 0xab7053 : skinColors[variant], 0.82);
  const suit = player ? 0x127d7f : police ? 0x465565 : tint;
  const jacket = surface(suit, 0.76);
  const pants = surface(player ? 0x31323f : police ? 0x293440 : [0x353b48, 0x4e4145, 0x45474d, 0x334957, 0x544b45][variant], 0.86);
  const pantsDark = surface(new THREE.Color(pants.color).multiplyScalar(0.65).getHex(), 0.88);
  const yoke = surface(player ? 0xc45f32 : police ? 0x283541 : new THREE.Color(suit).multiplyScalar(0.82).getHex(), 0.69);
  const highlight = surface(player ? 0xffb666 : 0xdcc488, 0.56, 0, 0.26);
  const appearance = { style, skin, jacket, yoke, pants, pantsDark, highlight };
  template.name = player ? 'Iara Vale' : police ? 'Agente do Farol' : 'Morador de Porto Bruma';
  const batch = new Map();
  sculpt(batch, pants, [[0.806, 0.136, 0.088], [0.862, 0.181, 0.116], [0.950, 0.178, 0.113], [0.979, 0.161, 0.108]], true);
  sculpt(batch, jacket, [
    [0.935, 0.162, 0.107], [1.010, 0.179, 0.113], [1.090, 0.147, 0.103],
    [1.211, 0.173, 0.121, 0, -0.009], [1.331, 0.208, 0.128, 0, -0.008],
    [1.405, 0.230, 0.101], [1.466, 0.157, 0.079], [1.484, 0.073, 0.067],
  ], true);
  sculpt(batch, yoke, [[1.366, 0.228, 0.127], [1.410, 0.239, 0.107], [1.467, 0.163, 0.087], [1.486, 0.08, 0.073]]);
  sculpt(batch, skin, [[1.455, 0.058, 0.056], [1.553, 0.057, 0.055], [1.587, 0.055, 0.053]]);
  sculpt(batch, player ? slate : yoke, [[1.458, 0.085, 0.076], [1.509, 0.076, 0.069]]);
  const zipper = player ? highlight : yoke;
  part(batch, roundedBox, zipper, [0.003, 1.123, -0.116], [0.014, 0.176, 0.014], [-0.17, 0, 0]);
  part(batch, roundedBox, zipper, [0.003, 1.274, -0.140], [0.014, 0.142, 0.014], [-0.075, 0, 0]);
  part(batch, roundedBox, zipper, [0.003, 1.394, -0.126], [0.017, 0.110, 0.014], [0.31, 0, 0]);
  part(batch, roundedBox, slate, [0, 0.973, 0.001], [0.336, 0.055, 0.220]);
  if (player) {
    const bag = surface(0xa45330, 0.67);
    const flap = surface(0xda803e, 0.64);
    part(batch, roundedBox, slate, [0, 1.181, 0.155], [0.296, 0.357, 0.152], [-0.10, 0, 0], true);
    part(batch, roundedBoxFine, bag, [0, 1.186, 0.230], [0.281, 0.329, 0.176], [-0.08, 0, 0]);
    part(batch, roundedBox, flap, [0, 1.285, 0.312], [0.265, 0.159, 0.041], [-0.05, 0, 0]);
    part(batch, roundedBox, surface(0xefd79d, 0.64, 0, 0.18), [0, 1.253, 0.335], [0.151, 0.052, 0.013]);
    for (const side of [-1, 1]) {
      part(batch, roundedBox, slate, [side * 0.105, 1.278, -0.116], [0.044, 0.307, 0.032], [0.21, 0, -side * 0.19]);
      part(batch, roundedBox, slate, [side * 0.079, 1.193, 0.328], [0.041, 0.214, 0.026], [-0.04, 0, 0]);
      part(batch, box, highlight, [side * 0.079, 1.163, 0.345], [0.029, 0.030, 0.012]);
    }
    part(batch, roundedBox, surface(0x1e535c, 0.65), [0.147, 1.078, 0.211], [0.073, 0.152, 0.084], [0, 0, -0.17]);
    part(batch, roundedBox, slate, [-0.142, 1.260, 0.210], [0.034, 0.204, 0.040], [-0.20, 0, 0.16]);
    part(batch, box, highlight, [0, 1.233, 0.344], [0.037, 0.037, 0.003], [0, 0, Math.PI / 4]);
  }
  if (police) {
    part(batch, roundedBox, slate, [0, 1.239, -0.103], [0.331, 0.29, 0.083]);
    part(batch, roundedBox, slate, [0, 1.241, 0.104], [0.344, 0.29, 0.081]);
    part(batch, box, highlight, [0, 1.276, 0.148], [0.221, 0.029, 0.012]);
    part(batch, roundedBox, highlight, [-0.077, 1.322, -0.151], [0.044, 0.052, 0.018]);
    part(batch, roundedBox, carbon, [0.12, 1.335, -0.157], [0.063, 0.124, 0.035]);
    part(batch, box, carbon, [0.126, 1.422, -0.163], [0.015, 0.086, 0.018]);
  }
  if (!player && !police && variant % 2 === 0) {
    part(batch, roundedBox, pantsDark, [0.118, 1.209, -0.119], [0.075, 0.101, 0.030], [0, 0, 0.05]);
    part(batch, box, yoke, [0.12, 1.259, -0.139], [0.081, 0.019, 0.014]);
  }
  finish(rig, batch);
  makeHead(rig, style, skin, variant);
  for (const side of [-1, 1]) {
    makeArms(rig, side, appearance);
    makeLegs(rig, side, appearance);
  }
  if (!player) {
    template.scale.setScalar(police ? 1.04 : 0.91 + variant * 0.032);
    template.traverse((child) => {
      if (child.isMesh && child.parent.name !== 'rig') child.castShadow = false;
    });
    addDistanceDetail(template, rig, distantPerson(appearance), 32);
  }
  template.userData = { style, variant };
  return template;
}

export function createPerson(style = 'player', color = 0xa3826e) {
  const modelStyle = ['player', 'pedestrian', 'police'].includes(style) ? style : 'pedestrian';
  const key = `${modelStyle}/${new THREE.Color(color).getHexString()}`;
  if (!personTemplates.has(key)) personTemplates.set(key, makePerson(modelStyle, color));
  return personTemplates.get(key).clone(true);
}

const poseCache = new WeakMap();

function getJoints(model) {
  if (poseCache.has(model)) return poseCache.get(model);
  const names = ['rig', 'head', 'pony', 'armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR', 'shoeL', 'shoeR', 'distanceLegL', 'distanceLegR'];
  const joints = Object.fromEntries(names.map((name) => [name, model.getObjectByName(name)]));
  poseCache.set(model, joints);
  return joints;
}

export function animatePerson(model, speed, time, airborne = false) {
  const pose = getJoints(model);
  const pace = Math.abs(speed);
  const stride = THREE.MathUtils.clamp(pace / 4.3, 0, 1);
  const run = THREE.MathUtils.smoothstep(pace, 3.6, 7);
  const sway = Math.sin(time * 1.93 + model.userData.variant * 0.4);
  const previous = model.userData.walkTime ?? time;
  const elapsed = THREE.MathUtils.clamp(time - previous, 0, 0.1);
  const phase = ((model.userData.walkPhase ?? 0) + elapsed * (3 + pace * 1.33)) % (Math.PI * 2);
  model.userData.walkTime = time;
  model.userData.walkPhase = phase;
  const swing = Math.sin(phase) * stride;
  const plant = Math.cos(phase);
  if (pose.distanceLegL) {
    pose.distanceLegL.rotation.x = -swing * 0.39;
    pose.distanceLegR.rotation.x = swing * 0.39;
  }
  pose.rig.position.y = airborne ? -0.024 : Math.abs(swing) * 0.051 + sway * 0.007 - 0.013;
  pose.rig.rotation.x = airborne ? -0.16 : run * -0.18;
  pose.rig.rotation.z = airborne ? 0.04 : swing * 0.041 + sway * 0.021 * (1 - stride);
  pose.head.rotation.y = sway * 0.16 * (1 - stride);
  pose.head.rotation.x = -pose.rig.rotation.x * 0.66 + plant * 0.022 * stride;
  if (pose.pony) pose.pony.rotation.x = -0.20 + plant * 0.16 * stride + sway * 0.046;
  for (const letter of ['L', 'R']) {
    const side = letter === 'L' ? -1 : 1;
    const kick = swing * side;
    const through = plant * side;
    pose[`arm${letter}`].rotation.x = airborne ? 0.63 + side * 0.12 : -kick * (0.60 + run * 0.39);
    pose[`arm${letter}`].rotation.z = side * (0.10 + (airborne ? 0.17 : stride * 0.066));
    pose[`elbow${letter}`].rotation.x = airborne ? 0.91 : 0.26 + run * 0.71 + Math.max(0, kick) * 0.28;
    pose[`leg${letter}`].rotation.x = airborne ? 0.49 + side * 0.52 : kick * (0.58 + run * 0.38) - stride * 0.09;
    pose[`knee${letter}`].rotation.x = airborne ? -0.69 - side * 0.24 : -0.11 - Math.max(0, through) * stride * (0.52 + run * 0.41);
    pose[`shoe${letter}`].rotation.x = airborne ? 0.16 : 0.11 + Math.max(0, through) * stride * 0.22;
  }
}
