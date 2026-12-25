// Small rigid-body world for loose things: barrels, crates, planks and coconuts that float, roll, knock and settle
import * as THREE from 'three';
import { waveY } from './gfx.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), n = V(), im = V(), qd = new THREE.Quaternion(), H = 1 / 90;
export class Phys {
  constructor(G) { this.G = G; this.list = []; this.t = 0; }
  clear() { this.list.length = 0; }
  // half: half extents. round: 'ball' | 'drum' | undefined (box). rho: density against water, below 1 floats
  add(o, half, { round, rho = .45, thing, vel, spin, grip = .55, rest = .28, knock = 'wood' } = {}) {
    const P = [], [x, y, z] = half; if (round === 'ball') P.push(V()); else if (round === 'drum') for (const s of [-1, 1]) for (let i = 0; i < 10; i++) P.push(V(Math.cos(i * .6283) * x, s * y, Math.sin(i * .6283) * z)); else for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) P.push(V(i * x, j * y, k * z));
    const vol = round === 'ball' ? 4.19 * x * x * x : (round ? 3.14 / 4 : 1) * 8 * x * y * z, m = Math.max(.4, vol * rho * 1000), k = m / 3, B = { o, P, r: round === 'ball' ? x : Math.max(x, y, z) * 1.05, pad: round === 'ball' ? x : 0, m, vol, I: V(k * (y * y + z * z), k * (x * x + z * z), k * (x * x + y * y)), p: o.position, q: o.quaternion, v: vel || V(), w: spin || V(), thing, grip, rest, knock, calm: 0, wet: 0, kt: 0 };
    if (round === 'ball') B.I.setScalar(.4 * m * x * x); this.list.push(B); return B;
  }
  wake(p, r) { for (const B of this.list) if (B.p.distanceTo(p) < r) B.calm = 0; }
  hit(B, at, nx, ny, nz, depth, push) { // impulse at a world point against something immovable
    n.set(nx, ny, nz); a.copy(at).sub(B.p); b.copy(B.w).cross(a).add(B.v); const vn = b.dot(n); B.p.addScaledVector(n, Math.max(0, depth - .004) * push); if (vn > 0) return 0;
    const inv = d => { c.copy(a).cross(d).applyQuaternion(qd.copy(B.q).invert()); return 1 / B.m + c.x * c.x / B.I.x + c.y * c.y / B.I.y + c.z * c.z / B.I.z; };
    const j = -(1 + (vn < -.7 ? B.rest : 0)) * vn / inv(n); this.kick(B, a, im.copy(n).multiplyScalar(j)); b.addScaledVector(n, -vn); const vt = b.length(); if (vt > .001) { b.multiplyScalar(1 / vt); const jt = Math.min(vt / inv(b), j * B.grip + B.m * 9.8 * H * B.grip); this.kick(B, a, im.copy(b).multiplyScalar(-jt)); } return -vn;
  }
  kick(B, arm, J) { B.v.addScaledVector(J, 1 / B.m); c.copy(arm).cross(J).applyQuaternion(qd.copy(B.q).invert()); c.set(c.x / B.I.x, c.y / B.I.y, c.z / B.I.z).applyQuaternion(B.q); B.w.add(c); }
  update(dt) { this.t = Math.min(this.t + dt, H * 5); while (this.t >= H) { this.t -= H; this.step(H); } }
  step(dt) {
    const G = this.G, W = G.world, isl = W.isl, P = G.player, pt = V();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const B = this.list[i]; if (B.thing && !B.thing.on) { this.list.splice(i, 1); continue; } const dx = B.p.x - P.pos.x, dz = B.p.z - P.pos.z, d2 = dx * dx + dz * dz; if (d2 > 3600 && !this.all) continue;
      // Jack shoulders into things: light ones go flying, heavy ones slow him down
      const R = B.r * .82 + .3, d = Math.sqrt(d2); if (d < R && d > 1e-3 && B.p.y + B.r > P.pos.y + .06 && B.p.y - B.r < P.pos.y + 1.7) { const nx = dx / d, nz = dz / d, rel = (P.vel.x - B.v.x) * nx + (P.vel.z - B.v.z) * nz, mp = 75, s = mp / (mp + B.m); B.p.x += nx * (R - d) * s; B.p.z += nz * (R - d) * s; P.pos.x -= nx * (R - d) * (1 - s); P.pos.z -= nz * (R - d) * (1 - s); if (rel > 0) { const j = rel * mp * B.m / (mp + B.m) * 1.05; im.set(nx * j, j * .12, nz * j); this.kick(B, a.set(-nx * B.r * .6, B.r * .3, -nz * B.r * .6), im); P.vel.x -= nx * j / mp; P.vel.z -= nz * j / mp; if (rel > 1.4 && B.kt <= 0) this.knock(B, rel); } B.calm = 0; }
      B.kt -= dt; if (B.calm > .8) { if (B.wet < .02) continue; }
      B.v.y -= 9.8 * dt; let wet = 0, hit = 0; const N = B.P.length, gy = isl.height(B.p.x, B.p.z);
      if (B.p.y - B.r < 1.6 && gy < 1.4) { const wy = waveY(B.p.x, B.p.z, -gy), e = .35, wx = waveY(B.p.x + e, B.p.z, -gy) - wy, wz = waveY(B.p.x, B.p.z + e, -gy) - wy; // buoyancy at every probe, so it pitches and rolls with the swell
        for (const q of B.P) { pt.copy(q).multiplyScalar(B.pad ? 1 : .92).applyQuaternion(B.q); const s = wy + (wx * pt.x + wz * pt.z) / e - (B.p.y + pt.y), h = B.pad || Math.min(B.r, .5) * .7, k = Math.min(1, Math.max(0, (s + h) / (2 * h))); if (k <= 0) continue; wet += k / N; this.kick(B, a.copy(pt), im.set(0, B.vol * 1000 * 9.8 * k / N * dt, 0)); }
        if (wet > 0) { const f = Math.exp(-dt * 1.9 * wet), g = Math.exp(-dt * 1.7 * wet); if (B.wet < .02 && B.v.y < -1.6) { G.fx.splash(V(B.p.x, wy, B.p.z), Math.min(1.5, B.r * 1.6)); G.audio.splash(.3); } B.v.multiplyScalar(f); B.v.y *= f; B.w.multiplyScalar(g); const n0 = isl.normal(B.p.x, B.p.z, 2), l = Math.hypot(n0.x, n0.z) || 1, t = Math.sin(G.fx.time ?? performance.now() * .00045); B.v.x += (-n0.x / l * t * .5 + wx * -3) * dt * wet; B.v.z += (-n0.z / l * t * .5 + wz * -3) * dt * wet; } }
      B.wet = wet;
      if (B.p.y - B.r < gy + .7) { const nn = isl.normal(B.p.x, B.p.z, .5); for (const q of B.P) { pt.copy(q).applyQuaternion(B.q).add(B.p); pt.y -= B.pad; const g = isl.height(pt.x, pt.z); if (pt.y < g) hit = Math.max(hit, this.hit(B, pt, nn.x, nn.y, nn.z, (g - pt.y) * nn.y, .35)); } if (B.pad) B.w.multiplyScalar(Math.exp(-dt * 1.6)); }
      if (hit > 1.3 && B.kt <= 0) this.knock(B, hit);
      const block = (x, z, r) => { const ex = B.p.x - x, ez = B.p.z - z, e = Math.hypot(ex, ez), q = r + B.r * .75; if (e < q && e > 1e-3) { pt.set(x + ex / e * r, B.p.y, z + ez / e * r); this.hit(B, pt, ex / e, 0, ez / e, q - e, .5); } }; W.flora.near(B.p.x, B.p.z, it => block(it.x, it.z, it.r)); for (const s of W.solids) if (Math.abs(s.x - B.p.x) < 3 && Math.abs(s.z - B.p.z) < 3) block(s.x, s.z, s.r);
      if (W.wreck) { const l = W.wreck.local(B.p); if (l.x < 34 && l.x > -42 && Math.abs(l.z) < 13) { l.z = Math.abs(l.z) > l.x - 22 ? Math.sign(l.z) * 13 : l.z; if (Math.abs(l.z) < 13) l.x = 34; const w = W.wreck.world(l); B.p.x = w.x; B.p.z = w.z; B.v.x *= -.2; B.v.z *= -.2; } }
      for (let j = 0; j < i; j++) { const C = this.list[j], ex = B.p.x - C.p.x, ey = B.p.y - C.p.y, ez = B.p.z - C.p.z, q = (B.r + C.r) * .8, e = Math.sqrt(ex * ex + ey * ey + ez * ez); if (e < q && e > 1e-3) { const s = C.m / (B.m + C.m); n.set(ex / e, ey / e, ez / e); const v = b.copy(B.v).sub(C.v).dot(n); B.p.addScaledVector(n, (q - e) * s * .4); C.p.addScaledVector(n, -(q - e) * (1 - s) * .4); if (v < 0) { const J = -1.25 * v * B.m * s; B.v.addScaledVector(n, J / B.m); C.v.addScaledVector(n, -J / C.m); if (v < -1.2 && B.kt <= 0) this.knock(B, -v); C.calm = 0; } } }
      const sp = B.v.length(); if (sp > 14) B.v.multiplyScalar(14 / sp); if (B.w.length() > 18) B.w.setLength(18); B.w.multiplyScalar(Math.exp(-dt * .25)); B.p.addScaledVector(B.v, dt); const w = B.w, h = dt * .5, q = B.q; q.set(q.x + (w.x * q.w + w.y * q.z - w.z * q.y) * h, q.y + (w.y * q.w + w.z * q.x - w.x * q.z) * h, q.z + (w.z * q.w + w.x * q.y - w.y * q.x) * h, q.w - (w.x * q.x + w.y * q.y + w.z * q.z) * h).normalize();
      if (B.p.y < gy - 1) { B.p.y = gy + B.r * .5; B.v.set(0, 0, 0); } B.calm = sp < .17 && w.length() < .4 ? B.calm + dt : 0; if (B.calm > .8) { B.v.set(0, 0, 0); B.w.set(0, 0, 0); } if (B.thing) B.thing.p.copy(B.p);
    }
  }
  knock(B, v) { B.kt = .22; const g = this.G; if (B.p.distanceTo(g.player.pos) > 24) return; g.audio.knock?.(B.knock, Math.min(1, v / 6)); if (B.wet < .05 && v > 2) g.fx.dust(V(B.p.x, B.p.y - B.r * .6, B.p.z), 3); }
}
