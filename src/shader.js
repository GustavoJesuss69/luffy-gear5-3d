import * as THREE from 'three';
THREE.ColorManagement.enabled = false;

export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// value noise
const perm = new Uint8Array(512); { const r = rng(1337); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const fade = (t) => t * t * (3 - 2 * t);
export function noise2(x, y) { const X = Math.floor(x), Y = Math.floor(y); const fx = x - X, fy = y - Y; const h = (i, j) => perm[(perm[(X + i) & 255] + Y + j) & 255] / 255; const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1); const u = fade(fx), v = fade(fy); return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; }
export function fbm2(x, y, o = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }

export const U = {
  uWave: { value: 0 }, uSkyMix: { value: 0 }, uTime: { value: 0 }, uMist: { value: 0 },
  uLight: { value: new THREE.Vector3(-0.5, 0.72, 0.55).normalize() },
  uRimDir: { value: new THREE.Vector3(0.25, 0.3, -1).normalize() },
  uCam: { value: new THREE.Vector3() }, uCell: { value: 5.0 }, uPxW: { value: 0.001 },
  uFogNear: { value: 45 }, uFogFar: { value: 560 },
  uMoonDir: { value: new THREE.Vector3(-0.78, 0.32, -0.8).normalize() },
};

export const COMMON = /* glsl */ `
uniform float uWave, uSkyMix, uTime, uMist, uCell, uFogNear, uFogFar;
uniform vec3 uLight, uRimDir, uCam, uMoonDir;
float luma(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
float colorAt(vec3 w){ return clamp((uWave - length(w.xz)) / 6.0, 0.0, 1.0); }
float waveBand(vec3 w){ float d = uWave - length(w.xz); float on = step(0.02, uWave) * (1.0 - smoothstep(380.0, 440.0, uWave)); return on * exp(-d*d/10.0); }
vec3 skyAnime(vec3 dir){
  float y = dir.y;
  vec3 top = vec3(0.10,0.08,0.30), mid = vec3(0.40,0.25,0.60), low = vec3(0.93,0.52,0.52), hor = vec3(1.0,0.74,0.40);
  vec3 c = mix(hor, low, smoothstep(0.0, 0.10, y));
  c = mix(c, mid, smoothstep(0.08, 0.32, y));
  c = mix(c, top, smoothstep(0.30, 0.85, y));
  c = mix(c, vec3(0.80,0.50,0.62), smoothstep(0.0, -0.35, y));
  float m = max(dot(normalize(dir), uMoonDir), 0.0);
  c += vec3(1.0,0.86,0.62) * (pow(m, 40.0) * 0.55 + pow(m, 6.0) * 0.12);
  return c;
}
vec3 fogColor(vec3 dir, float cm){ vec3 a = skyAnime(normalize(vec3(dir.x, clamp(dir.y, -0.02, 0.06), dir.z))); return mix(vec3(1.0), a, cm); }
#ifndef VERT_STAGE
float ht(float d, float ang, float cell){
  if (d <= 0.03) return 0.0;
  vec2 fc = gl_FragCoord.xy; float c = cos(ang), s = sin(ang);
  vec2 q = mat2(c, -s, s, c) * fc / cell; vec2 f = fract(q) - 0.5;
  float r = sqrt(clamp(d, 0.0, 1.0)) * 0.74; float aa = 0.85 / cell;
  return 1.0 - smoothstep(r - aa, r + aa, length(f));
}
float hatch(float ang, float cell, float w){ vec2 fc = gl_FragCoord.xy; float v = (cos(ang)*fc.x + sin(ang)*fc.y) / cell; float f = abs(fract(v) - 0.5) * cell; return 1.0 - smoothstep(w - 0.6, w + 0.6, f); }
#endif
`;

const VERT = '#define VERT_STAGE\n' + COMMON + /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz; vUv = uv;
  vN = normalize(transpose(inverse(mat3(m))) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = COMMON + /* glsl */ `
uniform vec3 uColor, uShade; uniform float uTone, uFlat, uUseMap, uEmit, uStrata, uCrack, uRim, uNoFog;
uniform sampler2D uMap;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
float crackLines(vec2 p){
  float r = length(p); if (r < 1.1 || r > 15.5) return 0.0;
  float a = atan(p.y, p.x); float NN = 15.0; float k = a / 6.2831853 * NN; float id = floor(k + 0.5);
  float wob = sin(r * 1.3 + id * 3.1) * 0.10 + sin(r * 3.7 + id * 1.7) * 0.04;
  float d = abs((k - id) / NN * 6.2831853 * r - wob);
  float w = mix(0.03, 0.012, smoothstep(1.0, 13.0, r)) * (0.7 + 0.3 * sin(id * 7.3));
  float aa = fwidth(d) * 0.8 + 1e-4;
  float line = 1.0 - smoothstep(w - aa, w + aa, d);
  float len = 8.0 + 5.0 * fract(sin(id * 91.7) * 43758.5);
  return line * smoothstep(1.1, 1.8, r) * (1.0 - smoothstep(len - 1.5, len, r));
}
void main(){
  vec3 V = normalize(uCam - vW);
  vec3 N = normalize(vN);
  if (uFlat > 0.5) { N = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(N, V) < 0.0) N = -N; }
  else if (!gl_FrontFacing) N = -N;
  vec3 base = uColor; float tone = uTone;
  if (uUseMap > 0.5) { vec4 tx = texture2D(uMap, vUv); base = tx.rgb; tone = smoothstep(0.10, 0.72, luma(tx.rgb)); }
  float ndl = dot(N, uLight);
  float lit = smoothstep(-0.03, 0.03, ndl);
  float hi = smoothstep(0.62, 0.68, ndl);
  vec3 an = mix(base * uShade, base, lit) + base * hi * 0.10;
  float fres = 1.0 - max(dot(N, V), 0.0);
  float rim = smoothstep(0.58, 0.66, fres) * smoothstep(-0.1, 0.3, dot(N, uRimDir));
  an += rim * vec3(1.0, 0.82, 0.58) * 0.5 * uRim;
  float crack = uCrack > 0.5 ? crackLines(vW.xz) : 0.0;
  float strata = 0.0;
  if (uStrata > 0.5) {
    float steep = 1.0 - smoothstep(0.35, 0.65, abs(N.y));
    float y = vW.y * 0.55 + 0.5 * sin(vW.x * 0.21 + vW.z * 0.17) + 0.25 * sin(vW.z * 0.63);
    float f = abs(fract(y) - 0.5) / max(fwidth(y), 1e-4);
    strata = steep * (1.0 - smoothstep(0.6, 1.5, f)) * 0.85;
  }
  an = mix(an, an * 0.66, strata * 0.8);
  an = mix(an, vec3(0.16, 0.09, 0.18), crack);
  // manga ink
  float dark = 1.0 - tone;
  float sh = (1.0 - lit);
  float ink = ht(dark * 0.9 + sh * (0.30 + 0.25 * (1.0 - tone)), 0.785, uCell);
  float deep = smoothstep(-0.25, -0.6, ndl) * sh;
  ink = max(ink, hatch(-0.62, uCell * 1.15, 0.5) * deep);
  if (dark > 0.86) ink = 1.0;
  ink = max(ink, strata); ink = max(ink, crack);
  vec3 mg = vec3(1.0 - ink);
  float cm = colorAt(vW);
  vec3 col = mix(mg, an, cm) + uEmit * base * cm;
  float dist = length(uCam - vW);
  float fog = smoothstep(uFogNear, uFogFar, dist) * (1.0 - uNoFog);
  col = mix(col, fogColor(normalize(vW - uCam), max(cm, uSkyMix)), fog);
  col += waveBand(vW) * vec3(1.0, 0.9, 0.7) * 0.85;
  gl_FragColor = vec4(col, 1.0);
}`;

const OVERT = '#define VERT_STAGE\n' + COMMON + /* glsl */ `
attribute vec3 sNormal; uniform float uPx, uMaxW, uPxW; varying vec3 vW;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vec3 n = normalize(transpose(inverse(mat3(m))) * sNormal);
  vec4 vp = viewMatrix * w;
  float th = min(uMaxW, uPx * uPxW * max(-vp.z, 0.05));
  w.xyz += n * th; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const OFRAG = COMMON + /* glsl */ `
uniform vec3 uInk; varying vec3 vW;
void main(){
  float cm = colorAt(vW);
  vec3 c = mix(vec3(0.0), uInk, cm);
  float fog = smoothstep(uFogNear, uFogFar, length(uCam - vW));
  c = mix(c, fogColor(normalize(vW - uCam), max(cm, uSkyMix)), fog);
  c += waveBand(vW) * vec3(1.0, 0.9, 0.7) * 0.85;
  gl_FragColor = vec4(c, 1.0);
}`;

const col = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));
export function toon(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uColor: { value: col(o.color || '#ffffff') },
      uShade: { value: new THREE.Vector3(...(o.shade || [0.7, 0.66, 0.86])) },
      uTone: { value: o.tone ?? 1.0 }, uFlat: { value: o.flat ? 1 : 0 },
      uUseMap: { value: o.map ? 1 : 0 }, uMap: { value: o.map || null },
      uEmit: { value: o.emit || 0 }, uStrata: { value: o.strata ? 1 : 0 }, uCrack: { value: o.crack ? 1 : 0 },
      uRim: { value: o.rim ?? 1 }, uNoFog: { value: o.noFog ? 1 : 0 },
    },
    vertexShader: VERT, fragmentShader: FRAG, side: o.side || THREE.FrontSide,
  });
}
const olCache = new Map();
export function outlineMat(px = 2.4, maxW = 0.5, ink = '#1c1024') {
  const k = px + '|' + maxW + '|' + ink; if (olCache.has(k)) return olCache.get(k);
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: px }, uMaxW: { value: maxW }, uInk: { value: col(ink) } }, vertexShader: OVERT, fragmentShader: OFRAG, side: THREE.BackSide });
  olCache.set(k, m); return m;
}

export function smoothNormals(geo) {
  const pos = geo.attributes.position; const idx = geo.index; const map = new Map(); const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) { const k = Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4); keys[i] = k; if (!map.has(k)) map.set(k, new THREE.Vector3()); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const tri = idx ? idx.count / 3 : pos.count / 3;
  for (let t = 0; t < tri; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    n.subVectors(c, b).cross(a.clone().sub(b));
    if (!isFinite(n.x)) continue;
    map.get(keys[i0]).add(n); map.get(keys[i1]).add(n); map.get(keys[i2]).add(n);
  }
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const v = map.get(keys[i]); const l = v.length() || 1; arr[i * 3] = v.x / l; arr[i * 3 + 1] = v.y / l; arr[i * 3 + 2] = v.z / l; }
  geo.setAttribute('sNormal', new THREE.BufferAttribute(arr, 3));
  return geo;
}
export function withOutline(mesh, px = 2.4, maxW = 0.5, ink) {
  const g = mesh.geometry; if (!g.attributes.sNormal) smoothNormals(g);
  let h;
  if (mesh.isInstancedMesh) { h = new THREE.InstancedMesh(g, outlineMat(px, maxW, ink), mesh.count); h.instanceMatrix = mesh.instanceMatrix; h.frustumCulled = false; mesh.frustumCulled = false; mesh.add(h); mesh.userData.hull = h; }
  else { h = new THREE.Mesh(g, outlineMat(px, maxW, ink)); mesh.add(h); mesh.userData.hull = h; }
  return mesh;
}
export function M(geo, mat, px = 2.4, maxW = 0.5, ink) { const m = new THREE.Mesh(geo, mat); if (px > 0) withOutline(m, px, maxW, ink); return m; }

export function capsuleGeo(L, r0, r1, seg = 24, cap = 8, bulge = 0, bpos = 0.5) {
  const pts = [];
  for (let k = 0; k <= cap; k++) { const a = -Math.PI / 2 + (k / cap) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(r0 * Math.cos(a), 1e-4), r0 * Math.sin(a))); }
  const mid = 14; for (let k = 1; k < mid; k++) { const u = k / mid; const b = bulge * Math.exp(-Math.pow((u - bpos) / 0.26, 2)); pts.push(new THREE.Vector2((r0 + (r1 - r0) * u) * (1 + b), L * u)); }
  for (let k = 0; k <= cap; k++) { const a = (k / cap) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(r1 * Math.cos(a), 1e-4), L + r1 * Math.sin(a))); }
  return new THREE.LatheGeometry(pts, seg);
}
export function taperTube(points, r0, o = {}) {
  const curve = new THREE.CatmullRomCurve3(points, !!o.closed, 'centripetal');
  const tub = o.tub || 28, rad = o.rad || 10; const prof = o.prof || ((u) => Math.pow(1 - u, 0.85));
  const frames = curve.computeFrenetFrames(tub, !!o.closed);
  const pos = [], uvs = [], idx = []; const p = new THREE.Vector3();
  for (let i = 0; i <= tub; i++) {
    const u = i / tub; curve.getPointAt(Math.min(u, 0.99999), p); const N = frames.normals[i], B = frames.binormals[i]; const r = Math.max(r0 * prof(u), 0.0004);
    for (let j = 0; j < rad; j++) { const a = (j / rad) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(p.x + r * (c * N.x + s * B.x), p.y + r * (c * N.y + s * B.y), p.z + r * (c * N.z + s * B.z)); uvs.push(j / rad, u); }
  }
  for (let i = 0; i < tub; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + ((j + 1) % rad), c = (i + 1) * rad + j, d = (i + 1) * rad + ((j + 1) % rad); idx.push(a, b, c, b, d, c); }
  // base cap
  curve.getPointAt(0, p); const ci = pos.length / 3; pos.push(p.x, p.y, p.z); uvs.push(0.5, 0); for (let j = 0; j < rad; j++) idx.push(ci, (j + 1) % rad, j);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
