import * as THREE from 'three';
import { toon, M, withOutline, smoothNormals, rng, fbm2, noise2, U } from './shader.js';

const ROCK_TOP = '#e6c08e', ROCK_SIDE = '#c27a52', ROCK_SH = [0.62, 0.5, 0.78];
export const SKULL_POS = new THREE.Vector3(30, -6, -300);

// jagged column / mesa: rings from top center outward then down the cliff
function mesaGeo(seed, rTop, height, opt = {}) {
  const segs = opt.segs || 40, topRings = opt.topRings || 6, sideRings = opt.sideRings || 10;
  const r = rng(seed); const ph = r() * 100;
  const rimR = (a) => rTop * (0.68 + 0.6 * fbm2(Math.cos(a) * 1.6 + ph, Math.sin(a) * 1.6 + ph, 4));
  const pos = [];
  pos.push(0, opt.topH ? opt.topH(0, 0) : 0, 0);
  const rows = [];
  for (let k = 1; k <= topRings; k++) {
    const f = k / topRings; const row = [];
    for (let j = 0; j < segs; j++) { const a = (j / segs) * Math.PI * 2; const R = rimR(a) * f; const x = Math.cos(a) * R, z = Math.sin(a) * R; const y = opt.topH ? opt.topH(x, z) : (fbm2(x * 0.3 + ph, z * 0.3) - 0.5) * 0.25 * rTop * 0.1 * f; row.push(pos.length / 3); pos.push(x, y, z); }
    rows.push(row);
  }
  for (let k = 1; k <= sideRings; k++) {
    const f = k / sideRings; const row = []; const taper = opt.taper ?? 0.55;
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2; const jag = 0.8 + 0.45 * fbm2(Math.cos(a) * 4 + k * 0.45 + ph, Math.sin(a) * 4 + ph, 3);
      const R = rimR(a) * (1 - (1 - taper) * Math.pow(f, 1.3)) * (k < sideRings ? jag : 0.6) * (opt.flare ? 1 + 0.12 * Math.sin(f * 3.14) : 1);
      const y = -height * f + (r() - 0.5) * height * 0.03;
      row.push(pos.length / 3); pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
    }
    rows.push(row);
  }
  const idx = [];
  for (let j = 0; j < segs; j++) idx.push(0, rows[0][(j + 1) % segs], rows[0][j]);
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < segs; j++) { const a = rows[k][j], b = rows[k][(j + 1) % segs], c = rows[k + 1][j], d = rows[k + 1][(j + 1) % segs]; idx.push(a, b, c, b, d, c); }
  // bottom point
  const bi = pos.length / 3; pos.push(0, -height * 1.08, 0); const last = rows[rows.length - 1]; for (let j = 0; j < segs; j++) idx.push(last[j], last[(j + 1) % segs], bi);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals(); smoothNormals(g); return g;
}
function fixWinding(g) { return g; }

export function buildWorld(camPts = []) {
  const clear = (x, y, z, rad) => { for (const p of camPts) { const dx = p.x - x, dy = p.y - y, dz = p.z - z; if (dx * dx + dy * dy + dz * dz < rad * rad) return false; } return true; };
  const heroCam = new THREE.Vector3(1.1, 1.5, 3.0);
  const moonFree = (x, y, z, rad) => { const d = new THREE.Vector3(x, y, z).sub(heroCam); const dist = d.length(); d.normalize(); const ang = Math.atan(rad / dist); const head = new THREE.Vector3(-1.1, 1.0, -3.0).normalize(); return Math.acos(Math.min(1, d.dot(U.uMoonDir.value))) > 0.13 + ang && Math.acos(Math.min(1, d.dot(head))) > 0.32 + ang; };
  const ringClear = (r, y, rad) => { for (const p of camPts) { if (Math.abs(Math.hypot(p.x, p.z) - r) < rad && Math.abs(p.y - y) < rad) return false; } return true; };
  const world = new THREE.Group();
  const anim = [];
  const rockTop = toon({ color: ROCK_TOP, tone: 1.0, shade: ROCK_SH, flat: true, strata: true, crack: true });
  const rockSide = toon({ color: ROCK_SIDE, tone: 0.92, shade: ROCK_SH, flat: true, strata: true });
  const rockDark = toon({ color: '#9a7392', tone: 0.9, shade: [0.6, 0.55, 0.8], flat: true, strata: true });
  const tileM = toon({ color: '#4c5878', tone: 0.62, shade: [0.6, 0.6, 0.85], flat: true });
  const stoneM = toon({ color: '#d8cbb8', tone: 0.95, shade: [0.68, 0.62, 0.82], flat: true });
  const toriiM = toon({ color: '#e0442c', tone: 0.62, shade: [0.65, 0.48, 0.7], flat: true });
  const blackM = toon({ color: '#2a2230', tone: 0.0, shade: [0.8, 0.8, 0.9], flat: true });
  const cloudM = toon({ color: '#ffffff', tone: 1.0, shade: [0.78, 0.72, 0.95] });
  const grassM = toon({ color: '#79b86a', tone: 0.9, shade: [0.55, 0.6, 0.85], flat: true });
  // central plateau (rooftop of Onigashima)
  const topH = (x, z) => { const r = Math.hypot(x, z); const k = THREE.MathUtils.smoothstep(r, 1.6, 4.5); return k * ((fbm2(x * 0.22 + 3, z * 0.22, 4) - 0.5) * 0.9 + (noise2(x * 0.9, z * 0.9) - 0.5) * 0.12) - 0.04 * r * k; };
  const plateau = new THREE.Mesh(fixWinding(mesaGeo(7, 16.5, 70, { segs: 96, topRings: 26, sideRings: 18, topH, taper: 0.45 })), rockTop);
  withOutline(plateau, 2.2, 0.35); world.add(plateau);
  // rock chunks + roof tiles + floating rubble (instanced)
  const R = rng(99); const dummy = new THREE.Object3D();
  const chunkG = new THREE.IcosahedronGeometry(1, 0); smoothNormals(chunkG);
  const chunks = new THREE.InstancedMesh(chunkG, rockSide, 90); let ci = 0;
  for (let i = 0; i < 140 && ci < 90; i++) {
    const a = R() * Math.PI * 2, rr = 2.4 + Math.pow(R(), 0.8) * 12; const s = 0.12 + Math.pow(R(), 2.2) * 1.3;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (rr < 3.2 || !clear(x, s * 0.4, z, 2.2 + s * 1.5)) continue;
    dummy.position.set(x, topH(x, z) + s * 0.25, z); dummy.rotation.set(R() * 3, R() * 3, R() * 3); dummy.scale.set(s * (0.8 + R() * 0.6), s * (0.5 + R() * 0.5), s * (0.8 + R() * 0.6)); dummy.updateMatrix(); chunks.setMatrixAt(ci++, dummy.matrix);
  }
  chunks.count = ci; world.add(chunks); withOutline(chunks, 2.0, 0.3);
  const tileG = new THREE.BoxGeometry(1, 0.12, 1.6, 1, 1, 1); smoothNormals(tileG);
  const tiles = new THREE.InstancedMesh(tileG, tileM, 10); let tc = 0;
  for (let i = 0; i < 40 && tc < 10; i++) { const a = R() * 6.283, rr = 5 + R() * 9; const x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (!clear(x, 0.3, z, 3.2)) continue; const ti = tc++; dummy.position.set(x, topH(x, z) + 0.1, z); dummy.rotation.set((R() - 0.5) * 0.7, R() * 3, (R() - 0.5) * 0.7); const s = 0.9 + R() * 1.4; dummy.scale.set(s, 1.4, s * 0.8); dummy.updateMatrix(); tiles.setMatrixAt(ti, dummy.matrix); }
  tiles.count = tc;
  world.add(tiles); withOutline(tiles, 1.8, 0.25);
  // broken stone pillars
  for (let i = 0, made = 0; i < 30 && made < 4; i++) {
    const a = R() * 6.283, rr = 7 + R() * 7; const h = 1.2 + R() * 1.8; if (!clear(Math.cos(a) * rr, h * 0.5, Math.sin(a) * rr, 4.2)) continue; made++;
    const g = new THREE.CylinderGeometry(0.42, 0.5, h, 8, 1); const p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) > 0) p.setY(k, p.getY(k) + (R() - 0.5) * 0.32); g.computeVertexNormals();
    const m = M(g, stoneM, 2.0, 0.3); const x = Math.cos(a) * rr, z = Math.sin(a) * rr; m.position.set(x, topH(x, z) + h / 2 - 0.15, z); m.rotation.set((R() - 0.5) * 0.25, R(), (R() - 0.5) * 0.25); world.add(m);
  }
  // torii fragment
  { const tg = new THREE.Group(); const tx = 5.2, tz = -10.5; tg.position.set(tx, topH(tx, tz), tz); tg.rotation.y = -0.35;
    const p1 = M(new THREE.CylinderGeometry(0.28, 0.32, 4.2, 14), toriiM, 2.2, 0.3); p1.position.set(-2, 2.05, 0); tg.add(p1);
    const g2 = new THREE.CylinderGeometry(0.28, 0.32, 1.6, 14); const pp = g2.attributes.position; for (let k = 0; k < pp.count; k++) if (pp.getY(k) > 0) pp.setY(k, pp.getY(k) + (Math.sin(k * 2.3)) * 0.18); g2.computeVertexNormals();
    const p2 = M(g2, toriiM, 2.2, 0.3); p2.position.set(2, 0.75, 0); tg.add(p2);
    const nuki = M(new THREE.BoxGeometry(2.8, 0.3, 0.26), toriiM, 2.0, 0.3); nuki.position.set(-1.2, 3.3, 0); nuki.rotation.z = -0.06; tg.add(nuki);
    const kasa = M(new THREE.BoxGeometry(5.6, 0.36, 0.5), blackM, 2.0, 0.3); kasa.position.set(1.4, 0.45, 1.3); kasa.rotation.set(0.15, 0.5, 0.32); tg.add(kasa);
    world.add(tg); }
  // ring of mesas
  const mesaCount = 26;
  for (let i = 0; i < mesaCount; i++) {
    const a = (i / mesaCount) * Math.PI * 2 + (R() - 0.5) * 0.2; const rr = 32 + R() * 95; const rt = 4 + R() * 11; const top = -8 + R() * 13;
    const g = fixWinding(mesaGeo(200 + i, rt, 90, { segs: 30, topRings: 4, sideRings: 12, taper: 0.5, flare: R() > 0.5 }));
    const m = new THREE.Mesh(g, i % 3 === 0 ? rockDark : rockSide); withOutline(m, 2.0, 0.6); m.position.set(Math.cos(a) * rr, top, Math.sin(a) * rr); m.rotation.y = R() * 6; world.add(m);
    if (R() > 0.45) { const gm = new THREE.Mesh(fixWinding(mesaGeo(400 + i, rt * 0.95, 0.6, { segs: 30, topRings: 3, sideRings: 2, taper: 0.97 })), grassM); gm.position.set(m.position.x, top + 0.25, m.position.z); gm.rotation.y = m.rotation.y; world.add(gm); }
  }
  // floating islands (inverted spikes)
  for (let i = 0, tries = 0; i < 16 && tries < 200; tries++) {
    const a = R() * Math.PI * 2, rr = 26 + R() * 110; const rt = 1.6 + R() * 5; const y = 6 + R() * 34; if (!moonFree(Math.cos(a) * rr, y, Math.sin(a) * rr, rt * 2.5)) continue; i++;
    const g = fixWinding(mesaGeo(600 + i, rt, rt * (1.8 + R()), { segs: 22, topRings: 3, sideRings: 8, taper: 0.08 }));
    const m = new THREE.Mesh(g, i % 2 ? rockSide : rockDark); withOutline(m, 2.0, 0.6); m.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); world.add(m);
    const gm = new THREE.Mesh(fixWinding(mesaGeo(700 + i, rt * 0.97, 0.35, { segs: 22, topRings: 2, sideRings: 2, taper: 0.97 })), grassM); gm.position.copy(m.position); gm.position.y += 0.15; world.add(gm);
    const ph = R() * 6; anim.push((t) => { const dy = Math.sin(t * 0.6 + ph) * 0.5; m.position.y = y + dy; gm.position.y = y + 0.15 + dy; });
  }
  // floating rubble near the hero (gear 5 aura)
  const rub = new THREE.InstancedMesh(chunkG, rockSide, 46); const rubData = [];
  for (let i = 0; i < 400 && rubData.length < 30; i++) { const d = { a: R() * Math.PI * 2, r: 2.0 + R() * 9, y: 0.6 + R() * 7, s: 0.05 + Math.pow(R(), 2) * 0.3, sp: 0.15 + R() * 0.3, ph: R() * 6, rx: R() * 6 }; if (d.r < 4.5) continue; if (!moonFree(d.r, d.y, 0, 1) && false) continue; if (!ringClear(d.r, d.y, 1.3 + d.s * 2)) continue; rubData.push(d); }
  rub.count = rubData.length;
  world.add(rub); withOutline(rub, 1.8, 0.25);
  anim.push((t) => { rubData.forEach((d, i) => { const a = d.a + t * d.sp * 0.25; dummy.position.set(Math.cos(a) * d.r, d.y + Math.sin(t * d.sp * 2 + d.ph) * 0.35, Math.sin(a) * d.r); dummy.rotation.set(d.rx + t * d.sp, d.rx * 2 + t * d.sp * 0.7, 0); dummy.scale.setScalar(d.s); dummy.updateMatrix(); rub.setMatrixAt(i, dummy.matrix); }); rub.instanceMatrix.needsUpdate = true; });
  // clouds: sea of clouds below + floating cloud banks
  const puffG = new THREE.IcosahedronGeometry(1, 3); smoothNormals(puffG);
  const seaN = 260; const sea = new THREE.InstancedMesh(puffG, cloudM, seaN);
  for (let i = 0; i < seaN; i++) { const a = R() * Math.PI * 2, rr = 22 + Math.sqrt(R()) * 380; const s = 7 + R() * 14; dummy.position.set(Math.cos(a) * rr, -26 - R() * 8, Math.sin(a) * rr); dummy.rotation.set(0, R() * 3, 0); dummy.scale.set(s * 1.4, s * 0.55, s * 1.2); dummy.updateMatrix(); sea.setMatrixAt(i, dummy.matrix); }
  world.add(sea); withOutline(sea, 1.8, 1.2);
  const bankN = 22; const bankPuffs = [];
  const skA = Math.atan2(SKULL_POS.z, SKULL_POS.x);
  for (let b = 0; b < bankN; b++) { let a = R() * Math.PI * 2; const rr = 40 + R() * 200; let dA = Math.atan2(Math.sin(a - skA), Math.cos(a - skA)); if (Math.abs(dA) < 0.3) a += 0.6 * Math.sign(dA || 1); const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, cy = 14 + R() * 50; const n = 4 + Math.floor(R() * 5); const sc = 2.5 + R() * 5; for (let k = 0; k < n + 3; k++) { const ang = R() * 6.283, rr = Math.sqrt(R()) * sc * 1.6; const top = k >= n; bankPuffs.push([cx + Math.cos(ang) * rr * 1.4, cy + (top ? sc * 0.45 : (R() - 0.5) * sc * 0.2), cz + Math.sin(ang) * rr, sc * (top ? 0.55 + R() * 0.3 : 0.6 + R() * 0.6)]); } }
  const banks = new THREE.InstancedMesh(puffG, cloudM, bankPuffs.length);
  bankPuffs.forEach(([x, y, z, s], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(s * 1.3, s * 0.62, s); dummy.updateMatrix(); banks.setMatrixAt(i, dummy.matrix); });
  world.add(banks); withOutline(banks, 1.8, 0.9);
  anim.push((t) => { banks.position.x = t * 0.8; });
  // Onigashima skull island
  const skull = new THREE.Group(); skull.position.copy(SKULL_POS); skull.lookAt(0, SKULL_POS.y, 0);
  const boneM = toon({ color: '#8b7aa0', tone: 0.72, shade: [0.6, 0.55, 0.8], flat: false });
  const island = new THREE.Mesh(fixWinding(mesaGeo(900, 46, 70, { segs: 48, topRings: 5, sideRings: 12, taper: 0.4 })), rockDark); withOutline(island, 2.0, 1.5); skull.add(island);
  const cran = M(new THREE.SphereGeometry(30, 48, 32), boneM, 2.0, 1.5); cran.scale.set(1, 0.9, 0.95); cran.position.set(0, 36, 0); skull.add(cran);
  const jaw = M(new THREE.CylinderGeometry(19, 15, 20, 32), boneM, 2.0, 1.5); jaw.position.set(0, 10, 9); skull.add(jaw);
  for (const sd of [-1, 1]) {
    const eye = M(new THREE.SphereGeometry(8.5, 24, 16), blackM, 0); eye.scale.set(1, 0.85, 0.45); eye.position.set(sd * 11, 32, 26); skull.add(eye);
    const pts = []; for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(new THREE.Vector3(sd * (22 + u * 34 - u * u * 8), 50 + u * 18 + u * u * 30, -4 - u * 6)); }
    const horn = M(hornGeo(pts, 7.5), boneM, 2.0, 1.5); skull.add(horn);
  }
  const nose = M(new THREE.ConeGeometry(3.5, 7, 3), blackM, 0); nose.position.set(0, 22, 28.5); nose.rotation.x = Math.PI; skull.add(nose);
  for (let k = -3; k <= 3; k++) { const tooth = M(new THREE.BoxGeometry(3.4, 5.5, 2.5), boneM, 1.6, 1.0); tooth.position.set(k * 4.2, 13, 26.5 - Math.abs(k) * 0.6); skull.add(tooth); }
  world.add(skull);
  function update(t) { anim.forEach((f) => f(t)); }
  // attach pending instanced hulls
  return { world, update };
}
function hornGeo(pts, r0) {
  const curve = new THREE.CatmullRomCurve3(pts); const g = new THREE.TubeGeometry(curve, 30, 1, 14, false); const p = g.attributes.position; const n = g.attributes.normal;
  // taper radius along length
  const tub = 30, rad = 14;
  for (let i = 0; i <= tub; i++) { const u = i / tub; const c = curve.getPointAt(u); const r = r0 * Math.pow(1 - u, 0.9) + 0.05; for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, c.x + n.getX(k) * r, c.y + n.getY(k) * r, c.z + n.getZ(k) * r); } }
  g.computeVertexNormals(); return g;
}
