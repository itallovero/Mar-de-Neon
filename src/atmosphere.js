import * as THREE from 'three';

const skyVertex = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uHorizon, uZenith, uSunDir;
  uniform float uNight, uTime, uStorm;
  varying vec3 vDirection;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(126.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
               mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
  }
  void main() {
    vec3 d = normalize(vDirection);
    float a = max(0.0, d.y);
    float facing = max(0.0, dot(d, uSunDir));
    vec3 c = mix(uHorizon, uZenith, pow(clamp(a*1.85,0.0,1.0),0.59));
    c += vec3(0.88,0.29,0.13) * pow(facing,6.0) * (1.0-uNight) * (0.72-0.32*uStorm);
    c += vec3(1.0,0.41,0.13)*pow(facing,84.0)*(1.0-uNight)*0.75;
    c += vec3(1.0,0.86,0.51)*smoothstep(0.99922,0.99951,facing)*2.0*(1.0-uNight)*(1.0-uStorm);

    vec2 uv = vec2(atan(d.x,d.z)*4.0, a*26.0);
    vec2 cloudUV = uv + vec2(uTime*0.014,0.0);
    float vapor = noise(cloudUV*vec2(0.7,1.35)) * 0.57;
    vapor += noise(cloudUV*vec2(1.6,2.1)+5.0) * 0.30;
    vapor += noise(cloudUV*vec2(3.2,4.2)+12.0) * 0.13;
    float cloud = smoothstep(0.46-0.18*uStorm,0.75,vapor);
    cloud *= smoothstep(0.022,0.062,a)*(1.0-smoothstep(0.54,0.85,a));
    vec3 halo = vec3(0.44,0.22,0.23) + vec3(0.55,0.33,0.19)*pow(facing,9.0);
    vec3 ink = mix(halo,vec3(0.035,0.060,0.095),max(uStorm*0.75,uNight));
    c = mix(c,ink,cloud*(0.52+0.26*uStorm));

    vec2 starsUV = vec2(atan(d.x,d.z)*320.0,a*150.0);
    float star = max(0.0,1.0-length(fract(starsUV) - 0.5)*8.0);
    float gate = smoothstep(0.986,1.0,hash(floor(starsUV)+54.0));
    c += vec3(0.73,0.85,0.90)*star*gate*uNight*(1.0-cloud)*smoothstep(0.1,0.4,a)*(1.0-uStorm);
    gl_FragColor = vec4(c,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const palettes = [
  { hour: 0, horizon: 0x25334c, zenith: 0x091321, fog: 0x253449, light: 0.15, night: 1 },
  { hour: 5, horizon: 0x383253, zenith: 0x151e3a, fog: 0x363952, light: 0.18, night: 0.95 },
  { hour: 7, horizon: 0xe69371, zenith: 0x4b708c, fog: 0xa98081, light: 1.7, night: 0.16 },
  { hour: 13, horizon: 0xbbccbc, zenith: 0x438eaf, fog: 0x9cb1b4, light: 2, night: 0 },
  { hour: 18, horizon: 0xd77d62, zenith: 0x397486, fog: 0x87616b, light: 1.65, night: 0.18 },
  { hour: 19, horizon: 0xab565c, zenith: 0x2c516c, fog: 0x67546d, light: 0.75, night: 0.58 },
  { hour: 21, horizon: 0x323754, zenith: 0x101e37, fog: 0x333f56, light: 0.26, night: 1 },
  { hour: 24, horizon: 0x25334c, zenith: 0x091321, fog: 0x253449, light: 0.15, night: 1 }
];

function makeDistantHills(scene) {
  const group = new THREE.Group();
  group.name = 'Serra da Bruma';
  const layers = [
    { radius: 470, height: 56, color: 0x536478, offset: 1.8 },
    { radius: 369, height: 39, color: 0x425567, offset: 3.5 },
    { radius: 302, height: 27, color: 0x344958, offset: 5.1 }
  ];
  const segments = 160;
  for (const layer of layers) {
    const geometry = new THREE.BufferGeometry();
    const verts = [], triangles = [];
    for (let i = 0; i <= segments; i++) {
      const a = i / segments * Math.PI * 2;
      const headland = Math.pow(0.5 + 0.5 * Math.cos(a + 2.15), 1.6);
      const ridge = 0.37 + Math.sin(a * 5 + layer.offset) * 0.17
        + Math.sin(a * 11 - 1) * 0.12 + Math.sin(a * 23 + layer.offset) * 0.058 + Math.sin(a * 41) * 0.028;
      const height = (ridge + headland * 0.75) * layer.height;
      const r = layer.radius + Math.sin(a * 7 + layer.offset) * 27;
      verts.push(Math.sin(a) * r, -18, Math.cos(a) * r);
      verts.push(Math.sin(a) * r, height, Math.cos(a) * r);
      if (i < segments) triangles.push(i*2, i*2+1, i*2+2, i*2+1, i*2+3, i*2+2);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geometry.setIndex(triangles);
    const material = new THREE.MeshBasicMaterial({ color: layer.color, side: THREE.DoubleSide, fog: false });
    group.add(new THREE.Mesh(geometry, material));
  }
  scene.add(group);
  return group;
}

function makeRain(scene) {
  const positions = new Float32Array(640 * 6);
  const drops = new Float32Array(640 * 3);
  for (let i = 0; i < drops.length; i += 3) {
    drops[i] = Math.random() * 43 - 21.5;
    drops[i + 1] = Math.random() * 22;
    drops[i + 2] = Math.random() * 43 - 21.5;
  }
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);
  const material = new THREE.LineBasicMaterial({ color: 0x9bd6e2, transparent: true, depthWrite: false, opacity: 0 });
  const mesh = new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return (dt, view, intensity, count) => {
    mesh.visible = intensity > 0.04 && count > 0;
    if (!mesh.visible) return;
    mesh.position.set(view.x, view.y - 8, view.z);
    geometry.setDrawRange(0, count * 2);
    material.opacity = intensity * 0.35;
    for (let i = 0; i < count; i++) {
      const a = i * 3, b = i * 6;
      drops[a + 1] = (drops[a + 1] - dt * (17 + i % 7) + 22) % 22;
      positions[b] = drops[a];
      positions[b + 1] = drops[a + 1];
      positions[b + 2] = drops[a + 2];
      positions[b + 3] = drops[a] + 0.18;
      positions[b + 4] = drops[a + 1] + 0.58 + (i % 9) * 0.02;
      positions[b + 5] = drops[a + 2] + 0.03;
    }
    attribute.needsUpdate = true;
  };
}

export function createAtmosphere(scene) {
  const material = new THREE.ShaderMaterial({
    vertexShader: skyVertex, fragmentShader: skyFragment,
    uniforms: {
      uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(-0.20, 0.10, -1).normalize() },
      uNight: { value: 0 }, uTime: { value: 0 }, uStorm: { value: 0 }
    },
    side: THREE.BackSide, depthWrite: false, fog: false
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(625, 28, 20), material);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  const hills = makeDistantHills(scene);
  const rain = makeRain(scene);
  scene.fog = new THREE.FogExp2(0x786575, 0.006);
  const skyLight = new THREE.HemisphereLight(0xadd9e8, 0x4a3a43, 1.8);
  scene.add(skyLight);
  const sun = new THREE.DirectionalLight(0xffd2a5, 1.65);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -36;
  sun.shadow.camera.right = 36;
  sun.shadow.camera.top = 36;
  sun.shadow.camera.bottom = -36;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 113;
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00016;
  sun.shadow.radius = 1.4;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x5eb3d4, 0.68);
  rim.position.set(40, 27, 65);
  scene.add(rim);

  const from = new THREE.Color(), to = new THREE.Color(), stormColor = new THREE.Color(0x34495e);
  let night = 0;
  let rainLevel = 0;
  let time = 0;
  let quality = 'balanced';
  let lastWeatherUpdate = -1;
  let lastAnchorX = Infinity, lastAnchorZ = Infinity;
  const u = material.uniforms;
  const makeColor = (left, right, amount, into) => into
    .copy(from.setHex(left)).lerp(to.setHex(right), amount);

  return {
    get night() { return night; },
    get rain() { return rainLevel; },
    quality(next) {
      quality = next;
      sun.castShadow = quality !== 'low';
      const size = quality === 'high' ? 2048 : 1024;
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    },
    update(dt, hour, camera, anchor, active, stormMode = false) {
      time += dt;
      dome.position.copy(camera.position);
      u.uTime.value = time;
      if (lastWeatherUpdate < 0 || time - lastWeatherUpdate >= 0.15) {
        const i = palettes.findIndex(key => key.hour > hour);
        const left = palettes[Math.max(0, i - 1)], right = palettes[Math.max(1, i)];
        const f = THREE.MathUtils.smoothstep(hour, left.hour, right.hour);
        const storm = stormMode ? 0.9
          : active ? THREE.MathUtils.smoothstep((hour + 24 - 18) % 24, 1.7, 3.2) *
            (1 - THREE.MathUtils.smoothstep((hour + 24 - 18) % 24, 4.2, 5.5)) * 0.78 : 0;
        rainLevel = storm;
        night = THREE.MathUtils.lerp(left.night, right.night, f);
        u.uStorm.value = storm;
        u.uNight.value = night;
        const arc = Math.sin((hour - 6) / 24 * Math.PI * 2);
        u.uSunDir.value.set(Math.cos((hour - 8) * 0.17), Math.max(0.055, arc * 0.70), -1.2).normalize();
        makeColor(left.horizon, right.horizon, f, u.uHorizon.value).lerp(stormColor, storm * 0.53);
        makeColor(left.zenith, right.zenith, f, u.uZenith.value).lerp(stormColor, storm * 0.28);
        makeColor(left.fog, right.fog, f, scene.fog.color).lerp(stormColor, storm * 0.41);
        scene.fog.density = 0.0052 + night*0.0013 + storm*0.0037;
        const daylight = THREE.MathUtils.lerp(left.light, right.light, f);
        sun.intensity = daylight * (1 - storm * 0.5);
        sun.color.setHex(hour > 16 || hour < 8 ? 0xffb67d : 0xffecc7);
        skyLight.intensity = 1.88 - night * 0.72 + storm * 0.13;
        rim.intensity = 0.4 + night * 0.47;
        for (let n = 0; n < hills.children.length; n++) {
          hills.children[n].material.color.setHex([0x566074, 0x3f5369, 0x314656][n])
            .lerp(scene.fog.color, 0.38 + night * 0.18);
        }
        lastWeatherUpdate = time;
      }
      if (Math.hypot(anchor.x - lastAnchorX, anchor.z - lastAnchorZ) > 6) {
        lastAnchorX = anchor.x;
        lastAnchorZ = anchor.z;
        sun.position.set(anchor.x - 31, 40, anchor.z - 25);
        sun.target.position.set(anchor.x, 0, anchor.z);
        sun.shadow.needsUpdate = true;
      }
      rain(dt, camera.position, rainLevel, quality === 'low' ? 180 : quality === 'high' ? 640 : 340);
    }
  };
}
