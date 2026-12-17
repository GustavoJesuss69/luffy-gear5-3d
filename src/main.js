import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { U, COMMON } from './shader.js';
import { buildLuffy } from './luffy.js';
import { buildWorld } from './world.js';

const params = new URLSearchParams(location.search);
const RECORD = params.has('record');
const DUR = 19.5, S = 2.0, FOV = 40;
document.body.classList.toggle('record', RECORD);

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: RECORD, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(RECORD ? 1 : Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 4000);

// sky
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), new THREE.ShaderMaterial({
  uniforms: { ...U }, side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }',
  fragmentShader: COMMON + String.raw`
  varying vec3 vD;
  void main(){
    vec3 d = normalize(vD);
    vec3 an = skyAnime(d);
    float md = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
    float R = 0.085; float aa = fwidth(md) * 1.2 + 1e-5;
    float disc = 1.0 - smoothstep(R - aa, R + aa, md);
    // moon surface: soft craters
    vec3 mcol = vec3(1.0, 0.975, 0.91) - 0.035 * smoothstep(0.35, 0.95, sin(d.x * 70.0 + 0.7) * sin(d.y * 60.0 + 1.3)) - 0.06 * pow(md / R, 2.0);
    an = mix(an, mcol, disc);
    an += vec3(1.0, 0.85, 0.65) * exp(-pow(max(md - R, 0.0) / 0.035, 2.0)) * 0.22 * (1.0 - disc);
    an = mix(an, vec3(0.93, 0.86, 0.78), (1.0 - smoothstep(aa, aa * 3.0, abs(md - R))) * 0.6);
    // manga sky: paper white, moon as an inked ring with a light tone halo
    float ring = 1.0 - smoothstep(aa * 1.6, aa * 2.6, abs(md - R));
    float halo = (1.0 - smoothstep(R, R + 0.05, md)) * step(R, md);
    float dots = ht(0.16 * halo, 0.785, uCell);
    vec3 mg = vec3(1.0 - max(ring, dots));
    vec3 col = mix(mg, an, uSkyMix);
    gl_FragColor = vec4(col, 1.0);
  }` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);


// golden mist veil (screen-space quad)
const mist = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { ...U }, transparent: true, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: String.raw`
  uniform float uMist, uTime; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n(p); p *= 2.02; a *= 0.5; } return s; }
  void main(){
    vec2 p = vUv * vec2(3.2, 1.8);
    float f = fbm(p + vec2(uTime * 0.35, uTime * 0.05)) * 0.6 + fbm(p * 2.1 - vec2(uTime * 0.6, 0.0)) * 0.4;
    float a = uMist * (0.72 + 0.4 * (f - 0.5));
    vec3 c = mix(vec3(1.0, 0.9, 0.68), vec3(1.0, 0.97, 0.88), f);
    gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
  }` }));
mist.frustumCulled = false; mist.renderOrder = 100; scene.add(mist);

// ---------------------------------------------------------------- timeline
// keys: t, theta(deg, 0 = in front of Luffy, +z), radius, camera height, target height
const K = [
  [0.0, 16, 4.4, 1.25, 1.2], [1.3, 30, 4.6, 1.4, 1.22], [3.0, 95, 4.5, 1.65, 1.25], [4.8, 172, 5.2, 2.1, 1.2],
  [6.2, 226, 9.5, 3.8, 1.0], [7.5, 252, 18, 7.6, 0.7], [8.8, 266, 23, 8.8, 0.6], [9.8, 290, 12.5, 3.6, 1.0],
  [10.6, 306, 19, 5.8, 1.0], [12.4, 333, 40, 15, 2.0], [13.6, 350, 34, 10.5, 1.6], [15.8, 363, 17, 4.2, 1.25],
  [17.5, 372, 7.0, 1.9, 1.52], [19.5, 380, 3.05, 1.5, 1.76],
];
function monotone(keys, col) {
  const n = keys.length, x = keys.map((k) => k[0]), y = keys.map((k) => k[col]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (x[i + 1] - x[i - 1])) / ((2 * x[i + 1] - x[i] - x[i - 1]) / d[i - 1] + (x[i + 1] - 2 * x[i] + x[i - 1]) / d[i]);
  m[0] = 0; m[n - 1] = 0;
  return (t) => { if (t <= x[0]) return y[0]; if (t >= x[n - 1]) return y[n - 1]; let i = 0; while (t > x[i + 1]) i++; const h = x[i + 1] - x[i], s = (t - x[i]) / h; const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * y[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * y[i + 1] + (s3 - s2) * h * m[i + 1]; };
}
const fTh = monotone(K, 1), fR = monotone(K, 2), fH = monotone(K, 3), fTy = monotone(K, 4);
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
function tourState(t) {
  const th = THREE.MathUtils.degToRad(fTh(t)), r = fR(t);
  const pos = new THREE.Vector3(Math.sin(th) * r, fH(t), Math.cos(th) * r);
  const tgt = new THREE.Vector3(0, fTy(t), 0);
  const zi = t < 0.12 ? 0 : easeInOutSine(Math.min((t - 0.12) / (1.3 - 0.12), 1));
  const s = 1 + (S - 1) * zi;
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * S / s));
  const wp = Math.min(Math.max((t - 8.8) / 1.8, 0), 1);
  const wave = wp <= 0 ? 0 : 470 * Math.pow(wp, 2.2);
  const skyMix = ss(9.3, 10.6, t);
  const mistV = Math.exp(-Math.pow((t - 12.45) / 0.6, 2)) * 0.8;
  return { pos, tgt, fov, s, wave, skyMix, mist: mistV, page: t < 1.3 };
}

const camPts = []; for (let t = 0; t <= DUR; t += 0.04) camPts.push(tourState(t).pos);
const L = buildLuffy(); scene.add(L.root);
const W = buildWorld(camPts); scene.add(W.world);

// ---------------------------------------------------------------- overlay page
const page = document.getElementById('page');
function setPage(scale, visible) {
  page.style.display = visible ? 'block' : 'none';
  page.style.transform = 'scale(' + scale + ')';
}
const pill = document.getElementById('pill');
function setPill(mix) { pill.style.setProperty('--mix', mix.toFixed(3)); pill.classList.toggle('color', mix > 0.5); }

// ---------------------------------------------------------------- render core
function resize(w, h) { renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; camera.aspect = w / h; camera.updateProjectionMatrix(); U.uCell.value = Math.max(4, 5 * (h * renderer.getPixelRatio()) / 1080); }
function applyCommon(t) {
  U.uTime.value = t; L.update(t); W.update(t);
  U.uCam.value.copy(camera.position);
  const hpx = renderer.domElement.height; U.uPxW.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / hpx * renderer.getPixelRatio();
  sky.position.copy(camera.position);
}
function renderTour(t) {
  const st = tourState(t);
  camera.position.copy(st.pos); camera.fov = st.fov; camera.updateProjectionMatrix(); camera.lookAt(st.tgt);
  U.uWave.value = st.wave; U.uSkyMix.value = st.skyMix; U.uMist.value = st.mist;
  applyCommon(t); renderer.render(scene, camera);
  setPage(st.s, st.page); setPill(st.skyMix);
  return st;
}

if (RECORD) {
  const w = +(params.get('w') || 1920), h = +(params.get('h') || 1080); resize(w, h);
  window.__recordFrame = (t) => { renderTour(t); return true; };
  window.__renderView = (v) => { camera.position.set(...v.pos); camera.fov = v.fov || 40; camera.updateProjectionMatrix(); camera.lookAt(new THREE.Vector3(...v.tgt)); U.uWave.value = v.color ? 600 : 0; U.uSkyMix.value = v.color ? 1 : 0; U.uMist.value = 0; applyCommon(v.t || 0); renderer.render(scene, camera); setPage(1, false); setPill(v.color ? 1 : 0); return true; };
  renderTour(0); renderTour(0);
  window.__ready = true;
} else {
  // ------------------------------------------------------------ interactive
  resize(window.innerWidth, window.innerHeight);
  window.addEventListener('resize', () => resize(window.innerWidth, window.innerHeight));
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.target.set(0, 1.2, 0); controls.maxDistance = 260; controls.minDistance = 0.8; controls.maxPolarAngle = Math.PI * 0.62; controls.enabled = false;
  let mode = 'tour', tourT = 0, colorTarget = 0, colorMix = 0, lastNow = -1;
  const keys = new Set();
  window.addEventListener('keydown', (e) => { if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return; keys.add(e.key.toLowerCase()); if (/^(w|a|s|d|q|e|arrow)/.test(e.key.toLowerCase())) takeOver(); });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  const btnManga = document.getElementById('bManga'), btnColor = document.getElementById('bColor'), btnTour = document.getElementById('bTour'), btnFree = document.getElementById('bFree');
  const hint = document.getElementById('hint');
  function takeOver() {
    if (mode === 'free') return; const st = tourState(Math.min(tourT, DUR));
    colorMix = colorTarget = st.skyMix > 0.5 ? 1 : 0; mode = 'free'; setPage(1, false);
    controls.target.copy(st.tgt); camera.fov = FOV; camera.updateProjectionMatrix(); controls.enabled = true; controls.update(); syncButtons(); hint.classList.add('show');
    setTimeout(() => hint.classList.remove('show'), 5200);
  }
  canvas.addEventListener('pointerdown', takeOver); canvas.addEventListener('wheel', takeOver, { passive: true }); page.addEventListener('pointerdown', takeOver); canvas.addEventListener('touchstart', takeOver, { passive: true });
  function syncButtons() { btnManga.classList.toggle('on', colorTarget < 0.5); btnColor.classList.toggle('on', colorTarget >= 0.5); btnTour.classList.toggle('on', mode === 'tour'); btnFree.classList.toggle('on', mode === 'free'); }
  btnManga.onclick = () => { takeOver(); colorTarget = 0; syncButtons(); };
  btnColor.onclick = () => { takeOver(); colorTarget = 1; syncButtons(); };
  btnTour.onclick = () => { mode = 'tour'; tourT = 0; controls.enabled = false; syncButtons(); };
  btnFree.onclick = () => { if (mode === 'tour') takeOver(); camera.position.set(4.6, 2.2, 6.4); controls.target.set(0, 1.25, 0); controls.update(); syncButtons(); };
  syncButtons();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), mv = new THREE.Vector3();
  function loop(now) {
    requestAnimationFrame(loop); const dt = lastNow < 0 ? 0 : Math.min((now - lastNow) / 1000, 0.05); lastNow = now;
    tourT += dt; const tt = tourT;
    if (mode === 'tour') {
      if (tt >= DUR) { renderTour(DUR); takeOver(); }
      else { renderTour(tt); colorMix = colorTarget = U.uSkyMix.value; return; }
    }
    // free explore
    colorMix += (colorTarget - colorMix) * Math.min(dt * 2.2, 1);
    U.uWave.value = colorMix < 0.002 ? 0 : 470 * Math.pow(colorMix, 2.2); U.uSkyMix.value = ss(0.3, 1.0, colorMix); U.uMist.value = 0;
    if (keys.size) {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); right.crossVectors(fwd, camera.up).normalize(); mv.set(0, 0, 0);
      if (keys.has('w') || keys.has('arrowup')) mv.add(fwd); if (keys.has('s') || keys.has('arrowdown')) mv.sub(fwd);
      if (keys.has('d') || keys.has('arrowright')) mv.add(right); if (keys.has('a') || keys.has('arrowleft')) mv.sub(right);
      if (keys.has('e')) mv.y += 1; if (keys.has('q')) mv.y -= 1;
      if (mv.lengthSq() > 0) { const sp = Math.max(2.5, camera.position.distanceTo(controls.target) * 0.9) * dt; mv.normalize().multiplyScalar(sp); camera.position.add(mv); controls.target.add(mv); }
    }
    controls.update(); applyCommon(tt); renderer.render(scene, camera); setPill(colorMix);
  }
  renderTour(0); requestAnimationFrame(loop);
  window.__ready = true;
}
