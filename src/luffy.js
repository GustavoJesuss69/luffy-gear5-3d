import * as THREE from 'three';
import { toon, M, withOutline, capsuleGeo, taperTube, smoothNormals, rng, U } from './shader.js';

const SKIN = '#f4c496', WHITE = '#fbf8f4', SASH = '#7a3ac8', HAT = '#f4c531', RIBBON = '#d8232e', SOLE = '#9a6440';
const SKIN_SH = [0.86, 0.66, 0.7], WHITE_SH = [0.74, 0.72, 0.92];
const Y = new THREE.Vector3(0, 1, 0);

// --- canvas textures ---------------------------------------------------------
function faceTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = SKIN; g.fillRect(0, 0, 1024, 1024);
  const X = (deg) => 512 + (deg / 90) * 512; // longitude -> x
  const Yv = (s) => (1 - s) * 1024;          // polar fraction (0 chin .. 1 crown) -> y
  g.lineCap = 'round'; g.lineJoin = 'round';
  // soft cheek blush
  for (const sd of [-1, 1]) { const gr = g.createRadialGradient(X(sd * 30), Yv(0.41), 4, X(sd * 30), Yv(0.41), 70); gr.addColorStop(0, 'rgba(240,120,110,0.45)'); gr.addColorStop(1, 'rgba(240,120,110,0)'); g.fillStyle = gr; g.fillRect(X(sd * 30) - 80, Yv(0.41) - 80, 160, 160); }
  // eyes
  for (const sd of [-1, 1]) {
    const cx = X(sd * 21), cy = Yv(0.535);
    g.save(); g.translate(cx, cy); g.scale(sd, 1);
    // eye white (almond, tilted up outward)
    g.beginPath(); g.moveTo(-70, 8); g.bezierCurveTo(-55, -58, 40, -70, 78, -26); g.bezierCurveTo(60, 30, -30, 50, -70, 8); g.closePath();
    g.fillStyle = '#ffffff'; g.fill(); g.save(); g.clip();
    // iris: red ring gear 5
    const ix = 6, iy = -6;
    g.fillStyle = '#121014'; g.beginPath(); g.arc(ix, iy, 46, 0, 7); g.fill();
    const gr = g.createRadialGradient(ix, iy, 6, ix, iy, 42); gr.addColorStop(0, '#5a0014'); gr.addColorStop(0.45, '#c3092e'); gr.addColorStop(0.8, '#ff2f5e'); gr.addColorStop(1, '#ff6b8f');
    g.fillStyle = gr; g.beginPath(); g.arc(ix, iy, 41, 0, 7); g.fill();
    g.strokeStyle = '#ffd1dc'; g.lineWidth = 3; g.beginPath(); g.arc(ix, iy, 30, 0, 7); g.stroke();
    g.fillStyle = '#0d0a0e'; g.beginPath(); g.arc(ix, iy, 17, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ix - 15, iy - 16, 10, 0, 7); g.fill(); g.beginPath(); g.arc(ix + 14, iy + 13, 5, 0, 7); g.fill();
    g.restore();
    // lids: bold upper lash, thin lower
    g.strokeStyle = '#111'; g.lineWidth = 15; g.beginPath(); g.moveTo(-74, 10); g.bezierCurveTo(-55, -60, 42, -74, 86, -28); g.stroke();
    g.lineWidth = 9; g.beginPath(); g.moveTo(86, -28); g.lineTo(100, -40); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(-62, 16); g.bezierCurveTo(-30, 46, 40, 34, 66, 4); g.stroke();
    // gear 5 swirl brow (white with ink outline)
    const brow = () => { g.beginPath(); g.moveTo(-64, -92); g.bezierCurveTo(-30, -128, 40, -132, 82, -104); g.bezierCurveTo(104, -90, 106, -66, 88, -60); g.bezierCurveTo(72, -56, 66, -76, 80, -82); };
    g.strokeStyle = '#111'; g.lineWidth = 30; brow(); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 17; brow(); g.stroke();
    g.restore();
  }
  // scar under his left eye (viewer right)
  g.strokeStyle = '#2a1410'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(13), Yv(0.452)); g.quadraticCurveTo(X(21), Yv(0.440), X(29), Yv(0.452)); g.stroke();
  g.lineWidth = 4; for (const d of [16, 21, 26]) { g.beginPath(); g.moveTo(X(d), Yv(0.462)); g.lineTo(X(d + 0.6), Yv(0.434)); g.stroke(); }
  // nose
  g.strokeStyle = '#3a2016'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(-1), Yv(0.47)); g.quadraticCurveTo(X(2.5), Yv(0.445), X(0.5), Yv(0.43)); g.stroke();
  // huge laughing grin
  const mx = 512, my = Yv(0.33);
  const mouth = () => { g.beginPath(); g.moveTo(mx - 205, my - 58); g.bezierCurveTo(mx - 120, my - 30, mx + 120, my - 30, mx + 205, my - 58); g.bezierCurveTo(mx + 190, my + 70, mx + 100, my + 150, mx, my + 152); g.bezierCurveTo(mx - 100, my + 150, mx - 190, my + 70, mx - 205, my - 58); g.closePath(); };
  mouth(); g.fillStyle = '#5c0b16'; g.fill();
  g.save(); mouth(); g.clip();
  g.fillStyle = '#e8506a'; g.beginPath(); g.ellipse(mx, my + 150, 120, 80, 0, 0, 7); g.fill();
  g.strokeStyle = '#7d1424'; g.lineWidth = 5; g.beginPath(); g.moveTo(mx, my + 85); g.lineTo(mx, my + 130); g.stroke();
  // upper teeth
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(mx - 205, my - 60); g.bezierCurveTo(mx - 120, my - 32, mx + 120, my - 32, mx + 205, my - 60); g.lineTo(mx + 190, my - 8); g.bezierCurveTo(mx + 100, my + 14, mx - 100, my + 14, mx - 190, my - 8); g.closePath(); g.fill();
  g.strokeStyle = '#9a8f92'; g.lineWidth = 3; for (let i = -3; i <= 3; i++) { const x = mx + i * 46; g.beginPath(); g.moveTo(x, my - 28); g.lineTo(x + i * 2, my + 6); g.stroke(); }
  g.restore();
  g.strokeStyle = '#111'; g.lineWidth = 12; mouth(); g.stroke();
  g.lineWidth = 8; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(mx + sd * 205, my - 58); g.quadraticCurveTo(mx + sd * 232, my - 84, mx + sd * 226, my - 108); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function torsoTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = SKIN; g.fillRect(0, 0, 1024, 512);
  const X = (deg) => 512 + (deg / 180) * 512; const Yv = (v) => (1 - v) * 512;
  g.lineCap = 'round';
  // pecs + abs (subtle)
  g.strokeStyle = 'rgba(150,80,60,0.85)'; g.lineWidth = 4;
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(X(sd * 6), Yv(0.66)); g.bezierCurveTo(X(sd * 20), Yv(0.58), X(sd * 40), Yv(0.6), X(sd * 52), Yv(0.68)); g.stroke(); }
  g.lineWidth = 3; g.beginPath(); g.moveTo(X(0), Yv(0.62)); g.lineTo(X(0), Yv(0.24)); g.stroke();
  for (const v of [0.5, 0.4, 0.31]) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(X(sd * 3), Yv(v)); g.quadraticCurveTo(X(sd * 12), Yv(v + 0.015), X(sd * 18), Yv(v - 0.005)); g.stroke(); }
  // X scar
  const scar = (x0, y0, x1, y1) => { g.strokeStyle = '#7a2e22'; g.lineWidth = 15; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = '#c8705c'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  scar(X(-42), Yv(0.86), X(30), Yv(0.5)); scar(X(42), Yv(0.86), X(-30), Yv(0.5));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

// --- geometry helpers ---------------------------------------------------------
function profileGeo(knots, depth, phiFrom = -Math.PI, phiTo = Math.PI, rows = 40, segs = 64, uvFront = 'full') {
  const curve = new THREE.SplineCurve(knots.map(([y, r]) => new THREE.Vector2(y, r)));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rows; i++) {
    const p = curve.getPoint(i / rows); const y = p.x, r = Math.max(p.y, 0.0005);
    for (let j = 0; j <= segs; j++) { const ph = phiFrom + (phiTo - phiFrom) * (j / segs); pos.push(r * Math.sin(ph), y, r * Math.cos(ph) * depth); uv.push(0.5 + ph / (2 * Math.PI), i / rows); }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + 1, c = a + segs + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function headGeo() {
  const rows = 72, segs = 96, pos = [], uv = [], idx = [];
  const Wx = 0.152, Hy = 0.182, Dz = 0.158;
  for (let i = 0; i <= rows; i++) {
    const s = i / rows, a = s * Math.PI; // 0 chin .. PI crown
    const jaw = 0.74 + 0.26 * THREE.MathUtils.smoothstep(a, 0.12 * Math.PI, 0.58 * Math.PI);
    for (let j = 0; j <= segs; j++) {
      const ph = -Math.PI + (2 * Math.PI * j) / segs;
      const front = Math.max(Math.cos(ph), 0);
      const chinPush = (1 - THREE.MathUtils.smoothstep(a, 0.05 * Math.PI, 0.45 * Math.PI)) * front * 0.018;
      pos.push(Wx * jaw * Math.sin(a) * Math.sin(ph), -Hy * Math.cos(a), Dz * Math.sin(a) * Math.cos(ph) * (0.92 + 0.08 * jaw) + chinPush);
      uv.push(THREE.MathUtils.clamp(0.5 + ph / Math.PI, 0, 1), s);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + 1, c = a + segs + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function ik(a, c, l1, l2, pole) {
  const d = c.clone().sub(a); let L = d.length(); const dir = d.clone().divideScalar(L); L = Math.min(L, (l1 + l2) * 0.999);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); const h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  const pp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const b = a.clone().add(dir.clone().multiplyScalar(x)).add(pp.multiplyScalar(h));
  const cc = b.clone().add(c.clone().sub(b).normalize().multiplyScalar(l2));
  return [b, cc];
}
function place(mesh, a, b) { mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize()); }

export function buildLuffy() {
  const root = new THREE.Group(); root.name = 'luffy';
  const skin = toon({ color: SKIN, tone: 1.0, shade: SKIN_SH });
  const white = toon({ color: WHITE, tone: 1.0, shade: WHITE_SH, side: THREE.DoubleSide });
  const hairM = toon({ color: '#ffffff', tone: 1.0, shade: [0.76, 0.74, 0.95] });
  const sashM = toon({ color: SASH, tone: 0.42, shade: [0.62, 0.55, 0.8] });
  const hatM = toon({ color: HAT, tone: 0.86, shade: [0.82, 0.62, 0.62], side: THREE.DoubleSide });
  const ribM = toon({ color: RIBBON, tone: 0.3, shade: [0.65, 0.5, 0.7] });
  const soleM = toon({ color: SOLE, tone: 0.45, shade: [0.7, 0.6, 0.75] });
  const cloudM = toon({ color: '#ffffff', tone: 1.0, shade: [0.8, 0.78, 0.97] });
  const faceM = toon({ map: faceTexture(), shade: SKIN_SH });
  const torsoM = toon({ map: torsoTexture(), shade: SKIN_SH });
  const PX = 2.6;

  // torso group (pivot at hip center)
  const torso = new THREE.Group(); root.add(torso);
  const tk = [[0.0, 0.158], [0.12, 0.146], [0.26, 0.172], [0.38, 0.2], [0.47, 0.212], [0.54, 0.18], [0.6, 0.1], [0.62, 0.05]];
  const torsoMesh = M(profileGeo(tk, 0.72), torsoM, PX); torso.add(torsoMesh);
  // vest (open front)
  const vk = [[0.14, 0.166], [0.26, 0.19], [0.38, 0.218], [0.47, 0.23], [0.54, 0.196], [0.59, 0.13]];
  const vest = M(profileGeo(vk, 0.74, 0.62, 2 * Math.PI - 0.62, 30, 56), white, PX); torso.add(vest);
  // shoulders / deltoids
  for (const sd of [-1, 1]) { const d = M(new THREE.SphereGeometry(0.084, 24, 16), skin, PX); d.position.set(sd * 0.225, 0.49, -0.005); d.scale.set(1, 0.95, 1); torso.add(d); }
  // pelvis / shorts top
  const pel = M(profileGeo([[-0.13, 0.12], [-0.08, 0.165], [0.0, 0.172], [0.06, 0.16]], 0.78), white, PX); torso.add(pel);
  // sash band + knot + tails
  const sash = M(profileGeo([[-0.005, 0.176], [0.04, 0.17], [0.09, 0.158]], 0.8), sashM, PX); torso.add(sash);
  const knot = M(new THREE.SphereGeometry(0.05, 20, 14), sashM, PX); knot.position.set(0.13, 0.03, 0.07); knot.scale.set(1, 0.8, 0.8); torso.add(knot);
  const tails = []; for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.BufferGeometry(), sashM); torso.add(m); tails.push(m); }
  // neck + head
  const neck = M(capsuleGeo(0.12, 0.058, 0.055, 20, 6), skin, PX); neck.position.set(0, 0.55, -0.005); torso.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.835, 0.005); torso.add(head);
  const face = M(headGeo(), faceM, PX); head.add(face);
  for (const sd of [-1, 1]) { const e = M(new THREE.SphereGeometry(0.04, 16, 12), skin, PX); e.position.set(sd * 0.148, -0.0, -0.012); e.scale.set(0.45, 1, 0.75); head.add(e); }
  // hair cap
  const capG = new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const cap = M(capG, hairM, PX); cap.scale.set(0.162, 0.19, 0.172); cap.rotation.x = -0.78; cap.position.set(0, 0.01, -0.006); head.add(cap);
  // flame hair tufts
  const hair = new THREE.Group(); head.add(hair);
  const R = rng(55); const tufts = [];
  const addTuft = (dir, L, r0, curl, side) => {
    const d = dir.clone().normalize();
    const p0 = new THREE.Vector3(d.x * 0.13, d.y * 0.16, d.z * 0.14);
    const up = new THREE.Vector3(side * 0.18, 1.0, -0.55).normalize();
    const p1 = p0.clone().add(d.clone().multiplyScalar(L * 0.3));
    const p2 = p1.clone().add(d.clone().lerp(up, 0.6).normalize().multiplyScalar(L * 0.32)).add(new THREE.Vector3(side * curl * 0.05, 0, 0));
    const p3 = p2.clone().add(up.clone().multiplyScalar(L * 0.26)).add(new THREE.Vector3(-side * curl * 0.07, 0.02, -0.03));
    const p4 = p3.clone().add(new THREE.Vector3(side * curl * 0.09, -L * 0.02, -L * 0.14));
    const g = taperTube([p0, p1, p2, p3, p4], r0, { tub: 30, rad: 12, prof: (u) => Math.pow(1 - u, 0.8) * (1 + 0.35 * Math.sin(u * Math.PI)) });
    const m = M(g, hairM, 2.4); const pivot = new THREE.Group(); pivot.position.copy(p0); m.position.copy(p0).negate(); pivot.add(m); hair.add(pivot); tufts.push({ pivot, ph: R() * 6.28, amp: 0.03 + R() * 0.04 });
  };
  for (let i = 0; i < 30; i++) {
    const lon = -Math.PI + ((i + 0.5) / 30) * Math.PI * 2 + (R() - 0.5) * 0.15;
    const backness = -Math.cos(lon);
    const lat = 0.25 + R() * 0.55 + Math.max(backness, 0) * 0.15;
    const dir = new THREE.Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat));
    if (dir.z > 0.12) continue;
    const L = 0.24 + R() * 0.14 + Math.max(backness, 0) * 0.12;
    addTuft(dir, L, 0.085 + R() * 0.03, (R() - 0.5) * 2, Math.sign(Math.sin(lon)) || 1);
  }
  for (let i = 0; i < 9; i++) { const lon = -0.9 + (i / 8) * 1.8 + (R() - 0.5) * 0.1; const lat = 1.05 + R() * 0.35; addTuft(new THREE.Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat) * 0.4 - 0.1), 0.3 + R() * 0.14, 0.095, (R() - 0.5) * 2.4, Math.sign(lon) || 1); }
  for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) addTuft(new THREE.Vector3(sd * 1, 0.35 + k * 0.35, -0.1 - k * 0.15), 0.28 + k * 0.08, 0.065, sd * 0.8, sd);
  const hp = new THREE.IcosahedronGeometry(1, 3); smoothNormals(hp);
  for (let i = 0; i < 26; i++) {
    const lon = -Math.PI + ((i * 0.618034) % 1) * Math.PI * 2; const lat = 0.15 + ((i * 0.381966) % 1) * 1.25;
    const d = new THREE.Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat));
    if (d.z > -0.05 && d.y < 0.93) continue;
    const r = 0.055 + R() * 0.04; const m = M(hp, hairM, 2.3); m.scale.setScalar(r);
    m.position.set(d.x * 0.155, d.y * 0.185 + 0.012, d.z * 0.165 - 0.01); hair.add(m);
  }
  // bangs over forehead
  for (let i = 0; i < 6; i++) {
    const lon = -0.8 + i * 0.32; const p0 = new THREE.Vector3(Math.sin(lon) * 0.125, 0.135, Math.cos(lon) * 0.118);
    const fw = new THREE.Vector3(Math.sin(lon) * 0.5, 0, Math.cos(lon)).normalize();
    const p1 = p0.clone().add(fw.clone().multiplyScalar(0.045)).add(new THREE.Vector3(0, 0.0, 0));
    const p2 = p1.clone().add(fw.clone().multiplyScalar(0.02)).add(new THREE.Vector3(Math.sin(lon) * 0.03, 0.05, 0));
    const p3 = p2.clone().add(new THREE.Vector3(Math.sin(lon) * 0.02, 0.06, -0.03));
    const m = M(taperTube([p0, p1, p2, p3], 0.042, { tub: 20, rad: 10, prof: (u) => Math.pow(1 - u, 0.8) * (1 + 0.3 * Math.sin(u * Math.PI)) }), hairM, 2.2); hair.add(m);
  }
  // cloud hagoromo scarf (puffs along two curves)
  const scarf = new THREE.Group(); torso.add(scarf);
  const puffy = (pts, r0, nb, closed, tail) => taperTube(pts.map((p) => new THREE.Vector3(...p)), r0, { tub: Math.max(80, nb * 14), rad: 16, closed, prof: (u) => (0.56 + 0.44 * Math.pow(Math.abs(Math.sin(u * Math.PI * nb)), 0.45)) * (tail ? (1 - 0.75 * Math.pow(u, 3)) * Math.min(1, u * 6 + 0.55) : 1) });
  const collarG0 = 0; const collarG = puffy([[-0.16, 0.5, 0.16], [-0.25, 0.57, 0.04], [-0.2, 0.63, -0.12], [0, 0.66, -0.17], [0.2, 0.63, -0.12], [0.25, 0.57, 0.04], [0.16, 0.5, 0.16], [0.0, 0.47, 0.2]], 0.075, 10, true, false);
  const loopG = puffy([[0.12, 0.62, -0.18], [0.42, 0.8, -0.34], [0.6, 1.12, -0.42], [0.45, 1.45, -0.48], [0.05, 1.58, -0.5], [-0.38, 1.44, -0.48], [-0.58, 1.1, -0.42], [-0.42, 0.78, -0.33], [-0.12, 0.62, -0.18]], 0.105, 12, false, false);
  const tailG1 = puffy([[-0.2, 0.6, 0.0], [-0.3, 0.5, 0.1], [-0.33, 0.36, 0.12], [-0.3, 0.24, 0.08]], 0.075, 3, false, true);
  const tailG2 = puffy([[0.2, 0.6, 0.0], [0.3, 0.52, 0.1], [0.34, 0.4, 0.13], [0.31, 0.28, 0.1]], 0.075, 3, false, true);
  const scarfParts = [collarG, loopG, tailG1, tailG2].map((g, i) => { const m = M(g, cloudM, 2.3); scarf.add(m); return m; });
  const puffs = [];
  // straw hat on back
  const hat = new THREE.Group(); hat.position.set(0.02, 0.36, -0.215); hat.rotation.set(-Math.PI / 2 + 0.22, 0, 0.12); hat.scale.setScalar(1.22); torso.add(hat);
  const brim = M(profileGeo([[0.0, 0.335], [0.004, 0.3], [0.006, 0.14]], 1, -Math.PI, Math.PI, 6, 64), hatM, 2.2); hat.add(brim);
  const crown = M(profileGeo([[0.0, 0.142], [0.06, 0.14], [0.11, 0.122], [0.135, 0.07], [0.142, 0.001]], 1, -Math.PI, Math.PI, 16, 48), hatM, 2.2); hat.add(crown);
  const band = M(profileGeo([[0.008, 0.146], [0.045, 0.143]], 1, -Math.PI, Math.PI, 2, 48), ribM, 2.0); hat.add(band);
  hat.traverse((o) => { if (o.isMesh) o.renderOrder = 0; });
  // limbs
  const L = { thigh: 0.47, shin: 0.45, upper: 0.33, fore: 0.31 };
  const mk = (len, r0, r1, mat, bulge = 0, bpos = 0.5) => { const m = M(capsuleGeo(len, r0, r1, 28, 8, bulge, bpos), mat, PX); root.add(m); return m; };
  const limbs = {};
  for (const sd of ['L', 'R']) {
    limbs['thigh' + sd] = mk(L.thigh, 0.09, 0.07, skin, 0.08, 0.35);
    limbs['shorts' + sd] = mk(L.thigh * 0.84, 0.098, 0.122, white);
    limbs['cuff' + sd] = M(new THREE.TorusGeometry(0.098, 0.022, 10, 28), white, 2.2); root.add(limbs['cuff' + sd]);
    limbs['shin' + sd] = mk(L.shin, 0.048, 0.064, skin, 0.14, 0.72);
    limbs['upper' + sd] = mk(L.upper, 0.074, 0.056, skin, 0.16, 0.45);
    limbs['fore' + sd] = mk(L.fore, 0.062, 0.046, skin, 0.13, 0.25);
    const fist = new THREE.Group(); const f = M(new THREE.SphereGeometry(0.07, 24, 18), skin, PX); f.scale.set(1.0, 1.05, 0.9); fist.add(f);
    const th = M(capsuleGeo(0.05, 0.022, 0.024, 12, 5), skin, 2.0); th.position.set(0.04, -0.01, 0.03); th.rotation.set(0.4, 0, -0.9); fist.add(th);
    root.add(fist); limbs['fist' + sd] = fist;
    const foot = new THREE.Group(); const fm = M(capsuleGeo(0.17, 0.045, 0.05, 20, 6), skin, PX); fm.rotation.x = Math.PI / 2; fm.position.set(0, 0.0, -0.03); foot.add(fm);
    const sole = M(new THREE.CylinderGeometry(1, 1, 1, 28), soleM, 2.2); sole.scale.set(0.075, 0.025, 0.15); sole.position.set(0, -0.045, 0.06); foot.add(sole);
    const strap = M(new THREE.TorusGeometry(0.05, 0.012, 8, 20, Math.PI), soleM, 1.8); strap.position.set(0, -0.03, 0.07); strap.rotation.set(0, Math.PI / 2, 0); foot.add(strap);
    root.add(foot); limbs['foot' + sd] = foot;
  }
  // haki lightning
  const boltMats = [
    new THREE.ShaderMaterial({ uniforms: { ...U }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uWave; varying vec3 vW; void main(){ float cm = clamp((uWave-length(vW.xz))/6.,0.,1.); gl_FragColor = vec4(vec3(1.0,0.25,0.85)*cm*0.8, 1.0); }' }),
    new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uWave; varying vec3 vW; void main(){ float cm = clamp((uWave-length(vW.xz))/6.,0.,1.); gl_FragColor = vec4(mix(vec3(0.0), vec3(1.0,0.93,1.0), cm), 1.0); }' }),
  ];
  const bolts = new THREE.Group(); root.add(bolts); let boltSeed = -1;
  const rebuildBolts = (seed) => {
    bolts.children.forEach((c) => c.geometry.dispose()); bolts.clear();
    const r = rng(seed * 7919 + 3);
    for (let b = 0; b < 4; b++) {
      const ang = r() * Math.PI * 2, rad = 0.45 + r() * 0.55, y0 = 0.4 + r() * 1.9;
      const pts = []; let p = new THREE.Vector3(Math.cos(ang) * rad, y0, Math.sin(ang) * rad);
      const dir = new THREE.Vector3(Math.cos(ang + 1.6) * 0.18, (r() - 0.5) * 0.25, Math.sin(ang + 1.6) * 0.18);
      for (let k = 0; k < 10; k++) { pts.push(p.clone()); p = p.clone().add(dir.clone().multiplyScalar(0.7)).add(new THREE.Vector3((r() - 0.5) * 0.2, (r() - 0.5) * 0.24, (r() - 0.5) * 0.2)); }
      const path = new THREE.CurvePath(); for (let k = 0; k < pts.length - 1; k++) path.add(new THREE.LineCurve3(pts[k], pts[k + 1]));
      bolts.add(new THREE.Mesh(new THREE.TubeGeometry(path, 36, 0.032, 6, false), boltMats[0]));
      bolts.add(new THREE.Mesh(new THREE.TubeGeometry(path, 36, 0.009, 5, false), boltMats[1]));
    }
  };
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48), new THREE.ShaderMaterial({ uniforms: { ...U }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform float uWave; varying vec2 vP; varying vec3 vW; void main(){ float r = length(vP*vec2(1.0,1.35))/0.75; float a = (1.0 - smoothstep(0.35, 1.0, r)) * 0.5; float cm = clamp((uWave-length(vW.xz))/6.,0.,1.); gl_FragColor = vec4(mix(vec3(0.05), vec3(0.32,0.2,0.42), cm), a); }' }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; shadow.renderOrder = 1; root.add(shadow);
  const tmp = new THREE.Vector3();
  const anchor = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(torso.matrix);
  function update(t) {
    const bob = 0.016 * Math.sin(t * Math.PI * 2 * 1.5) + 0.006 * Math.sin(t * 2.1);
    torso.position.set(0, 0.97 + bob, 0);
    torso.rotation.set(-0.07 + 0.015 * Math.sin(t * Math.PI * 3), 0.05 * Math.sin(t * 0.8), 0.02 * Math.sin(t * 1.3));
    torso.scale.set(1, 1, 1 + 0.01 * Math.sin(t * 4));
    torso.updateMatrix();
    head.rotation.set(-0.16 + 0.04 * Math.sin(t * Math.PI * 3 + 0.4), 0.06 * Math.sin(t * 0.9), 0.04 * Math.sin(t * 1.1));
    tufts.forEach((h) => { h.pivot.rotation.set(h.amp * Math.sin(t * 3.1 + h.ph), 0, h.amp * Math.cos(t * 2.7 + h.ph)); });
    scarfParts[1].rotation.set(0.04 * Math.sin(t * 1.4), 0.05 * Math.sin(t * 1.1), 0); scarfParts[2].rotation.set(0.06 * Math.sin(t * 1.9), 0.08 * Math.sin(t * 1.3), 0.05 * Math.sin(t * 1.7)); scarfParts[3].rotation.set(0.06 * Math.sin(t * 1.6 + 1), -0.08 * Math.sin(t * 1.2), -0.05 * Math.sin(t * 1.5));
    puffs.forEach((p) => { p.m.position.set(p.base.x + 0.02 * Math.sin(t * 1.7 + p.ph), p.base.y + 0.03 * Math.sin(t * 1.3 + p.ph * 1.3) * p.u, p.base.z + 0.02 * Math.cos(t * 1.5 + p.ph)); p.m.scale.setScalar(p.rr * (1 + 0.06 * Math.sin(t * 2.3 + p.ph))); });
    // sash tails
    tails.forEach((m, i) => {
      const k0 = new THREE.Vector3(0.14, 0.01, 0.08); const pts = [k0];
      for (let s = 1; s <= 4; s++) pts.push(new THREE.Vector3(0.15 + s * 0.035 + i * 0.03, 0.01 - s * 0.075, 0.08 + 0.03 * s * Math.sin(t * 3 + s * 0.8 + i) - i * 0.03));
      m.geometry.dispose(); m.geometry = taperTube(pts, 0.032, { tub: 16, rad: 8, prof: (u) => 1 - 0.55 * u });
      if (m.userData.hull) m.remove(m.userData.hull); withOutline(m, 2.0);
    });
    // legs
    for (const [sd, s] of [['R', -1], ['L', 1]]) {
      const hip = anchor(s * 0.105, -0.05, 0.0);
      const ankle = new THREE.Vector3(s * 0.3, 0.1, s > 0 ? -0.05 : 0.08);
      const [knee, ank] = ik(hip, ankle, L.thigh, L.shin, new THREE.Vector3(s * 0.35, 0, 1));
      place(limbs['thigh' + sd], hip, knee); place(limbs['shorts' + sd], hip, knee);
      const cuffP = hip.clone().lerp(knee, 0.84); limbs['cuff' + sd].position.copy(cuffP); limbs['cuff' + sd].quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), knee.clone().sub(hip).normalize());
      place(limbs['shin' + sd], ank, knee);
      limbs['foot' + sd].position.copy(ank); limbs['foot' + sd].rotation.set(0, s * 0.35, 0);
    }
    // arms
    {
      const sh = anchor(-0.235, 0.485, -0.01);
      const hand = new THREE.Vector3(-0.43, 2.1 + 0.035 * Math.sin(t * Math.PI * 3 + 0.6), 0.12);
      const [el, wr] = ik(sh, hand, L.upper, L.fore, new THREE.Vector3(-1, -0.1, -0.5));
      place(limbs.upperR, sh, el); place(limbs.foreR, el, wr);
      const d = wr.clone().sub(el).normalize(); limbs.fistR.position.copy(wr).add(d.clone().multiplyScalar(0.05)); limbs.fistR.quaternion.setFromUnitVectors(Y, d);
    }
    {
      const sh = anchor(0.235, 0.485, -0.01);
      const hand = anchor(0.235, 0.07, 0.0);
      const [el, wr] = ik(sh, hand, L.upper, L.fore, new THREE.Vector3(1, 0.05, -0.75));
      place(limbs.upperL, sh, el); place(limbs.foreL, el, wr);
      const d = wr.clone().sub(el).normalize(); limbs.fistL.position.copy(wr).add(d.clone().multiplyScalar(0.045)); limbs.fistL.quaternion.setFromUnitVectors(Y, d);
    }
    const seed = Math.floor(t * 11); if (seed !== boltSeed) { boltSeed = seed; rebuildBolts(seed); }
    bolts.visible = true;
  }
  update(0);
  return { root, update };
}
