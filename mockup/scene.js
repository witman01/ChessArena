// The Japanese style's living background, made the same way as Yoru: a three.js
// night garden (moon, mountains, a torii, stone lanterns, strings of paper
// lanterns), rain or petals, drifting embers, bloom, and an ink pass that floods
// the screen between pages. The light mode is the same garden at dawn.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const MOBILE = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const PALETTE = {
  dark: {
    top: 0x04050b, horizon: 0x1b1f38, bottom: 0x0a0d18, fog: 0x0b0f1c, fogD: 0.03,
    hills: [0x1a1e33, 0x12152a, 0x0b0d1a], ground: 0x0b0c12, orb: 0xf1ead8, orbGlow: 'rgba(160,180,255,0.55)',
    hemi: [0x3a3550, 0x140d08, 0.7], key: [0x8ea6ff, 0.55], lantern: 2.2, bloom: [0.8, 0.6, 0.78], exposure: 1.25,
    rain: true, petals: false, wood: 0xa8281e, stone: 0x5d5f68,
  },
  light: {
    top: 0xe9d9bd, horizon: 0xf7caa0, bottom: 0xefe0c4, fog: 0xf0dcc0, fogD: 0.026,
    hills: [0xdcc2a2, 0xc5a888, 0xa98a6c], ground: 0xcdb592, orb: 0xd8432f, orbGlow: 'rgba(255,120,80,0.45)',
    hemi: [0xfff1dc, 0x8a6a4a, 1.25], key: [0xffd9b0, 1.1], lantern: 0.9, bloom: [0.32, 0.5, 0.86], exposure: 1.05,
    rain: false, petals: true, wood: 0xc23b22, stone: 0x9a9184,
  },
};

const InkShader = {
  uniforms: { tDiffuse: { value: null }, uCover: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uInk: { value: new THREE.Color(0x05060b) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uCover, uTime, uAspect; uniform vec3 uInk;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 p = vec2(vUv.x * uAspect, vUv.y);
      float field = fbm(p * 2.4 + vec2(0.0, uTime * 0.02)) * 0.8 + fbm(p * 9.0 - uTime * 0.03) * 0.2;
      float thr = uCover * 1.3 - 0.12;
      float cover = 1.0 - smoothstep(thr - 0.035, thr, field);
      vec3 col = mix(c.rgb, uInk, cover);
      float live = step(0.001, uCover) * step(uCover, 0.995);
      float rim = (1.0 - smoothstep(0.0, 0.03, abs(field - thr))) * live;
      col += vec3(1.0, 0.42, 0.12) * rim * 1.6 * (1.0 - cover * 0.6);
      vec2 q = vUv - 0.5;
      col *= 1.0 - dot(q, q) * 0.5;
      col += (hash(vUv * 900.0 + uTime) - 0.5) * 0.012;
      gl_FragColor = vec4(col, c.a);
    }`,
};

function glowTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, color);
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b0f1c, 0.03);
  const camera = new THREE.PerspectiveCamera(MOBILE ? 58 : 44, 1, 0.1, 400);
  const CAM = new THREE.Vector3(0, 2.1, 9);
  camera.position.copy(CAM);

  const hemi = new THREE.HemisphereLight(0x3a3550, 0x140d08, 0.7);
  const key = new THREE.DirectionalLight(0x8ea6ff, 0.55);
  key.position.set(-6, 10, 12);
  scene.add(hemi, key);

  // Sky dome with a three-stop gradient.
  const skyU = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, horizon, bottom; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.6, h), 0.7)) : mix(horizon, bottom, smoothstep(0.0, -0.2, h)); gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(sky);

  // Moon (night) or rising sun (dawn).
  const orb = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false }));
  orb.position.set(13, 17, -110);
  const orbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)'), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  orbGlow.scale.setScalar(34);
  orbGlow.position.copy(orb.position).add(new THREE.Vector3(0, 0, -1));
  scene.add(orbGlow, orb);

  // Layered mountain silhouettes.
  const hills = [];
  [[-95, 15, 0.9], [-70, 9, 1.4], [-48, 5, 2.1]].forEach(([z, amp, freq], i) => {
    const sh = new THREE.Shape();
    sh.moveTo(-160, -10);
    const ph = Math.random() * 10;
    for (let x = -160; x <= 160; x += 2) {
      const y = amp * (0.55 + 0.35 * Math.sin(x * 0.018 * freq + ph) + 0.18 * Math.sin(x * 0.061 * freq + ph * 2) + 0.07 * Math.sin(x * 0.17 + ph));
      sh.lineTo(x, y);
    }
    sh.lineTo(160, -10);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    m.position.set(0, -1, z);
    hills.push(m);
    scene.add(m);
  });

  const groundMat = new THREE.MeshStandardMaterial({ color: 0x0b0c12, roughness: 0.35, metalness: 0.15 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Torii gate on the path.
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa8281e, roughness: 0.55 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x141012, roughness: 0.6 });
  const torii = new THREE.Group();
  const box = (w, h, d, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); torii.add(b); return b; };
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 7, 20), woodMat);
    p.position.set(s * 3.3, 3.5, 0);
    torii.add(p);
    box(0.85, 0.5, 0.85, blackMat, s * 3.3, 0.25, 0);
  }
  box(9.6, 0.42, 0.75, woodMat, 0, 6.45, 0);
  const top = box(10.8, 0.36, 0.95, blackMat, 0, 6.9, 0);
  top.scale.set(1, 1, 1);
  box(8.2, 0.34, 0.45, woodMat, 0, 5.3, 0);
  box(0.4, 1.05, 0.4, woodMat, 0, 5.85, 0);
  torii.position.set(0, 0, -26);
  scene.add(torii);

  // Stone lanterns (toro) on both sides of the path.
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5d5f68, roughness: 0.92 });
  const flameMat = new THREE.MeshStandardMaterial({ color: 0x1a0c06, emissive: 0xff8a3a, emissiveIntensity: 2.2 });
  const toros = [];
  for (const [x, z] of [[-8.6, -4], [8.6, -4], [-10, -13], [10, -13]]) {
    const g = new THREE.Group();
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
    add(new THREE.CylinderGeometry(0.55, 0.7, 0.35, 6), stoneMat, 0.18);
    add(new THREE.CylinderGeometry(0.16, 0.2, 1.1, 10), stoneMat, 0.9);
    add(new THREE.CylinderGeometry(0.5, 0.42, 0.18, 6), stoneMat, 1.52);
    add(new THREE.BoxGeometry(0.55, 0.48, 0.55), flameMat, 1.85);
    add(new THREE.ConeGeometry(0.85, 0.5, 6), stoneMat, 2.35);
    add(new THREE.SphereGeometry(0.1, 10, 8), stoneMat, 2.65);
    g.position.set(x, 0, z);
    scene.add(g);
    toros.push(g);
  }
  const toroLights = [new THREE.PointLight(0xff8a3a, 3, 9, 2), new THREE.PointLight(0xff8a3a, 3, 9, 2)];
  toroLights[0].position.set(-8.6, 1.9, -4);
  toroLights[1].position.set(8.6, 1.9, -4);
  scene.add(...toroLights);

  // Strings of chochin paper lanterns across the top.
  const lanterns = [];
  const shellPts = [];
  for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 20; shellPts.push(new THREE.Vector2(Math.cos(a) * 0.3 + 0.01, Math.sin(a) * 0.42)); }
  const shellGeo = new THREE.LatheGeometry(shellPts, 28);
  const capGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.07, 16);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,120,60,0.9)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const ropeMat = new THREE.LineBasicMaterial({ color: 0x22160f });
  [[-3.2, 6.1, 7], [-10, 6.6, 9]].forEach(([z, y, n]) => {
    const span = 9 + Math.abs(z) * 0.5;
    const pts = [];
    for (let i = 0; i <= 40; i++) { const x = -span + (2 * span * i) / 40; pts.push(new THREE.Vector3(x, y - 0.9 * (1 - (x / span) ** 2), z)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ropeMat));
    for (let i = 0; i < n; i++) {
      const x = -span + ((i + 0.5) * 2 * span) / n;
      const g = new THREE.Group();
      g.position.set(x, y - 0.9 * (1 - (x / span) ** 2), z);
      const mat = new THREE.MeshStandardMaterial({ color: i % 3 === 1 ? 0xf3e6cc : 0xd8432f, emissive: i % 3 === 1 ? 0xffd9a0 : 0xff5a2a, emissiveIntensity: 2, roughness: 0.9 });
      const shell = new THREE.Mesh(shellGeo, mat);
      shell.position.y = -0.62;
      const capT = new THREE.Mesh(capGeo, blackMat); capT.position.y = -0.18;
      const capB = new THREE.Mesh(capGeo, blackMat); capB.position.y = -1.06;
      const glow = new THREE.Sprite(glowMat); glow.scale.setScalar(2.2); glow.position.y = -0.62;
      g.add(shell, capT, capB, glow);
      g.userData = { mat, glow, ph: Math.random() * 10 };
      scene.add(g);
      lanterns.push(g);
    }
  });
  const lanternLight = new THREE.PointLight(0xff7a40, 4, 16, 2);
  lanternLight.position.set(0, 4.8, -3.2);
  scene.add(lanternLight);

  // Rain (night): line segments animated on the GPU.
  const RAIN = MOBILE ? 800 : 2000;
  const rp = new Float32Array(RAIN * 6), rs = new Float32Array(RAIN * 8);
  for (let i = 0; i < RAIN; i++) {
    const x = (Math.random() - 0.5) * 26, z = 4 - Math.random() * 22, ph = Math.random(), sp = 0.8 + Math.random() * 0.5;
    for (let e = 0; e < 2; e++) { rp.set([x, 0, z], i * 6 + e * 3); rs.set([ph, sp, e, 0], i * 8 + e * 4); }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setAttribute('aSeed', new THREE.BufferAttribute(rs, 4));
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; varying float vA;
      void main(){ float H = 11.0; vec3 p = position; p.y = mod(aSeed.x * H - uTime * 9.0 * aSeed.y, H) + aSeed.z * 0.34; p.x += aSeed.z * 0.05;
        vA = (1.0 - aSeed.z) * 0.9 + 0.1; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.62, 0.7, 0.9, 0.26 * vA); }',
  });
  const rain = new THREE.LineSegments(rg, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  // Points that drift: warm embers at night, falling petals at dawn.
  function drifters(count, petal) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 24, Math.random() * 9, 3 - Math.random() * 20], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: petal ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 400 } },
      vertexShader: `uniform float uTime, uScale; varying float vA; varying float vR;
        void main(){ vec3 p = position; float s = p.x * 1.7 + p.z * 0.9;
          ${petal
            ? 'p.y = 9.0 - mod(9.0 - p.y + uTime * 0.55, 9.0); p.x += sin(uTime * 0.7 + s) * 0.9 + uTime * 0.25; p.x = mod(p.x + 12.0, 24.0) - 12.0;'
            : 'p.x += sin(uTime * 0.13 + s) * 0.4; p.y = mod(p.y + uTime * 0.12 + sin(s) * 0.2, 9.0); p.z += cos(uTime * 0.11 + s * 1.3) * 0.4;'}
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uScale * ${petal ? '0.05' : '0.022'} / -mv.z;
          vA = 0.5 + 0.5 * sin(uTime * 0.9 + s * 3.0); vR = uTime * 1.3 + s; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: petal
        ? `varying float vA; varying float vR;
           void main(){ vec2 q = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); q = mat2(c, -s, s, c) * q;
             float d = length(vec2(q.x * 2.2, q.y)); if (d > 0.5) discard;
             gl_FragColor = vec4(mix(vec3(0.98, 0.72, 0.78), vec3(0.95, 0.55, 0.62), d * 1.6), 0.85); }`
        : `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5);
             gl_FragColor = vec4(1.0, 0.72, 0.42, smoothstep(0.5, 0.0, d) * 0.6 * vA); }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const embers = drifters(MOBILE ? 120 : 260, false);
  const petals = drifters(MOBILE ? 70 : 150, true);

  // Post: bloom, then Yoru's ink pass.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.6, 0.78);
  composer.addPass(bloom);
  const ink = new ShaderPass(InkShader);
  composer.addPass(ink);
  composer.addPass(new OutputPass());

  let mode = 'dark';
  function setMode(m) {
    mode = m;
    const P = PALETTE[m];
    skyU.top.value.set(P.top); skyU.horizon.value.set(P.horizon); skyU.bottom.value.set(P.bottom);
    scene.fog.color.set(P.fog); scene.fog.density = P.fogD;
    hills.forEach((h, i) => h.material.color.set(P.hills[i]));
    groundMat.color.set(P.ground);
    orb.material.color.set(P.orb);
    orbGlow.material.map = glowTexture(P.orbGlow);
    orbGlow.material.needsUpdate = true;
    if (m === 'light') orb.position.set(-16, 9, -110); else orb.position.set(13, 17, -110);
    orbGlow.position.copy(orb.position).add(new THREE.Vector3(0, 0, -1));
    hemi.color.set(P.hemi[0]); hemi.groundColor.set(P.hemi[1]); hemi.intensity = P.hemi[2];
    key.color.set(P.key[0]); key.intensity = P.key[1];
    woodMat.color.set(P.wood); stoneMat.color.set(P.stone);
    bloom.strength = P.bloom[0]; bloom.radius = P.bloom[1]; bloom.threshold = P.bloom[2];
    renderer.toneMappingExposure = P.exposure;
    rain.visible = P.rain; petals.visible = P.petals;
    embers.visible = m === 'dark';
    ink.uniforms.uInk.value.set(m === 'dark' ? 0x05060b : 0x17110c);
    lanterns.forEach((l) => (l.userData.base = P.lantern));
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    ink.uniforms.uAspect.value = w / h;
    embers.material.uniforms.uScale.value = h / 2;
    petals.material.uniforms.uScale.value = h / 2;
  }
  addEventListener('resize', resize);
  resize();

  const look = new THREE.Vector2(), lookT = new THREE.Vector2();
  addEventListener('pointermove', (e) => lookT.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5));

  let active = false, raf = 0, last = performance.now(), t = 0;
  const inkAnim = { from: 0, to: 0, start: 0, dur: 1, done: null };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    t += REDUCED ? dt * 0.15 : dt;
    look.lerp(lookT, 0.04);
    camera.position.set(CAM.x + look.x * 1.4 + Math.sin(t * 0.07) * 0.5, CAM.y - look.y * 0.6 + Math.sin(t * 0.11) * 0.12, CAM.z);
    camera.lookAt(look.x * 2, 3.4 - look.y, -20);
    rainMat.uniforms.uTime.value = t;
    embers.material.uniforms.uTime.value = t;
    petals.material.uniforms.uTime.value = t;
    lanterns.forEach((l) => {
      const u = l.userData;
      l.rotation.z = Math.sin(t * 0.9 + u.ph) * 0.06;
      const f = 0.86 + 0.14 * Math.sin(t * 7 + u.ph * 3) * Math.sin(t * 2.3 + u.ph);
      u.mat.emissiveIntensity = u.base * f;
      u.glow.material.opacity = 0.65 * f;
    });
    const fl = 0.85 + 0.15 * Math.sin(t * 9.1) * Math.sin(t * 3.7);
    flameMat.emissiveIntensity = (mode === 'dark' ? 2.2 : 1.1) * fl;
    toroLights.forEach((l) => (l.intensity = (mode === 'dark' ? 3 : 0.8) * fl));
    lanternLight.intensity = (mode === 'dark' ? 4 : 1.2) * fl;
    if (inkAnim.done || inkAnim.from !== inkAnim.to) {
      const k = Math.min(1, (now - inkAnim.start) / inkAnim.dur);
      const e = k * k * (3 - 2 * k);
      ink.uniforms.uCover.value = inkAnim.from + (inkAnim.to - inkAnim.from) * e;
      if (k >= 1) { inkAnim.from = inkAnim.to; const d = inkAnim.done; inkAnim.done = null; d && d(); }
    }
    ink.uniforms.uTime.value = t;
    composer.render(dt);
  }

  return {
    setMode,
    setActive(on) {
      if (on === active) return;
      active = on;
      canvas.classList.toggle('on', on);
      if (on) { last = performance.now(); raf = requestAnimationFrame(frame); } else cancelAnimationFrame(raf);
    },
    /** Animate the ink cover to `to` (0 clear, 1 full) over `ms`. */
    ink(to, ms) {
      return new Promise((res) => {
        if (!active || REDUCED) { ink.uniforms.uCover.value = to; inkAnim.from = inkAnim.to = to; return res(); }
        inkAnim.from = ink.uniforms.uCover.value; inkAnim.to = to; inkAnim.start = performance.now(); inkAnim.dur = ms; inkAnim.done = res;
      });
    },
  };
}
