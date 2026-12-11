import * as THREE from 'three';

const markerColors = { contact: 0xffd674, target: 0x64f5dc, race: 0xff84ab, secret: 0x9c9fff };

export function createBeacons(scene) {
  const geometry = new THREE.OctahedronGeometry(0.62);
  const haloGeometry = new THREE.RingGeometry(1.04, 1.12, 40);
  const beamGeometry = new THREE.CylinderGeometry(0.52, 0.95, 4.5, 24, 1, true);
  const core = new THREE.MeshBasicMaterial({ color: '#ffcf6e', toneMapped: false });
  const ring = new THREE.MeshBasicMaterial({ color: '#ffcf6e', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const beam = new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color() }, pulse: { value: 0 } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 tint; uniform float pulse; varying vec2 vUv;
      void main() {
        float strip = smoothstep(0.12,0.82,sin(vUv.x*151.0)*0.5+0.5)*0.12+0.2;
        gl_FragColor=vec4(tint, pow(1.0-vUv.y,2.65) * strip * pulse);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const group = new THREE.Group();
  scene.add(group);
  let lastMarkers;
  let nodes = [];
  let time = 0;
  return {
    update(dt, markers, player) {
      time += dt;
      if (markers !== lastMarkers) {
        for (const node of nodes) {
          node.traverse(object => object.material?.dispose());
          group.remove(node);
        }
        nodes = markers.map((marker, i) => {
          const color = markerColors[marker.kind] ?? markerColors.target;
          const node = new THREE.Group();
          const diamond = new THREE.Mesh(geometry, core.clone());
          diamond.material.color.setHex(color);
          const ground = new THREE.Mesh(haloGeometry, ring.clone());
          ground.material.color.setHex(color);
          ground.rotation.x = -Math.PI / 2;
          ground.position.y = 0.073;
          const column = new THREE.Mesh(beamGeometry, beam.clone());
          column.material.uniforms.tint.value.setHex(color);
          column.position.y = 2.28;
          diamond.position.y = i === 0 ? 2.5 : 1.38;
          node.position.set(marker.x, 0, marker.z);
          node.add(diamond, ground, column);
          group.add(node);
          return node;
        });
        lastMarkers = markers;
      }
      nodes.forEach((node, i) => {
        const distance = Math.hypot(node.position.x - player.x, node.position.z - player.z);
        node.visible = distance < (i === 0 ? 176 : 57);
        if (!node.visible) return;
        const [diamond, ground, column] = node.children;
        const wave = Math.sin(time * 2.8 + i);
        const scale = i === 0 ? 1 : 0.67;
        diamond.scale.set(scale, 1.34 * scale, scale);
        diamond.rotation.y = time * 0.9 + i;
        diamond.position.y = (i === 0 ? 2.45 : 1.43) + wave * 0.19;
        ground.scale.setScalar(1.12 + wave * 0.12);
        column.material.uniforms.pulse.value = scale * (0.84 + wave * 0.16);
      });
    },
    set visible(value) { group.visible = value; }
  };
}
