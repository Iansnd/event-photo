// Swimming as a body in water: the recorded stroke makes the thrust, water resists it, lungs float him, and the spine and legs follow the turn
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), angD = (a, b) => { let d = (b - a) % 6.28318; if (d > 3.14159) d -= 6.28318; if (d < -3.14159) d += 6.28318; return d; };
const N = 40, q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), a0 = V(), a1 = V(), a2 = V();
export class Swimmer {
  constructor(P) { this.P = P; this.yr = 0; this.pr = 0; this.ax = V(0, 0, 1); this.bend = 0; this.bendP = 0; this.roll = 0; this.thr = 0; this.tab = {}; this.px = {}; this.bub = 0; for (const n of ['swim', 'dive']) this.study(n); }
  // read the recording: at each moment, how fast do hands and feet sweep backwards through the water?
  study(n) {
    const P = this.P, clip = P.acts[n]?.getClip(); if (!clip) return; const R = P.model, mx = new THREE.AnimationMixer(R), ac = mx.clipAction(clip); ac.play(); const inv = new THREE.Matrix4(), B = P.bones, K = ['hand_l', 'hand_r', 'foot_l', 'foot_r'].filter(k => B[k]), Z = []; const rest = new Map(); R.traverse(o => { if (o.isBone) rest.set(o, [o.position.clone(), o.quaternion.clone()]); });
    for (let i = 0; i < N; i++) { mx.setTime(clip.duration * i / N); R.updateMatrixWorld(true); inv.copy(R.matrixWorld).invert(); Z.push(K.map(k => a0.setFromMatrixPosition(B[k].matrixWorld).applyMatrix4(inv).z)); }
    ac.stop(); mx.uncacheRoot(R); for (const [o, [p, q]] of rest) { o.position.copy(p); o.quaternion.copy(q); } let t = []; const dt = clip.duration / N; for (let i = 0; i < N; i++) t.push(K.reduce((s, k, j) => s + Math.pow(Math.max(0, -(Z[(i + 1) % N][j] - Z[(i + N - 1) % N][j]) / (2 * dt)), 1.5) * (k[0] === 'h' ? 1 : .8), 0));
    for (let s = 0; s < 3; s++) t = t.map((v, i) => (t[(i + N - 1) % N] + 2 * v + t[(i + 1) % N]) / 4); const m = t.reduce((a, b) => a + b) / N || 1; t = t.map(v => .3 + .7 * v / m); let gi = 0, best = -1e9; for (let i = 0; i < N; i++) { const reach = Z[i][0] + Z[i][1] - .4 * Math.abs(Z[i][0] - Z[i][1]) - t[i] * .15; if (reach > best) { best = reach; gi = i; } } this.tab[n] = { t, glide: gi / N, dur: clip.duration };
  }
  phase(n) { const a = this.P.acts[n], T = this.tab[n]; return T ? (a.time / T.dur % 1 + 1) % 1 : 0; }
  step(dt, dir, mag, inp, spr, wy, fins, breath) { // dir: wanted heading on the flat, from the camera
    const P = this.P, v = P.vel, p = P.pos, surf = wy - 1.12, below = surf - p.y, at = below < .35; let want = 0, T = mag; const top = (spr ? 3.5 : 2.15) * fins;
    if (inp.dive) { want = mag > .1 ? -.85 : -1.25; T = 1; } else if (inp.jump && below > .1) { want = mag > .1 ? .85 : 1.25; T = 1; } else if (mag > .1 && (P.under || (at && P.cp < -.55))) want = clamp(P.cp, -1.2, at ? .1 : 1.2) * (dir.x * Math.sin(P.cy) + dir.z * Math.cos(P.cy) > .2 ? 1 : 0);
    if (at && want > 0) want = 0; const sp0 = v.length(), n = P.curN, stroke = this.tab[n], ph = this.phase(n);
    // turning: water has to be pushed aside, so the heading swings in and settles instead of snapping
    const err = mag > .05 ? angD(P.yaw, Math.atan2(dir.x, dir.z)) : 0, yt = clamp(err * 3.4, -2.5, 2.5) * (mag > .05 ? 1 : 0); this.yr += (yt - this.yr) * (1 - Math.exp(-dt * 5)); P.yaw += this.yr * dt; const pt = clamp((want - P.pitch) * 3, -2.1, 2.1); this.pr += (pt - this.pr) * (1 - Math.exp(-dt * 6)); P.pitch = clamp(P.pitch + this.pr * dt, -1.4, 1.4);
    const cp = Math.cos(P.pitch), ax = this.ax.set(Math.sin(P.yaw) * cp, Math.sin(P.pitch), Math.cos(P.yaw) * cp); this.thr += (T - this.thr) * (1 - Math.exp(-dt * (T > this.thr ? 5 : 3)));
    // thrust balances drag at the wanted speed, delivered in the pulses of the stroke; turned away from the goal he pulls less
    const k1 = .55, k2 = .62, f = stroke ? stroke.t[Math.floor(ph * N) % N] : 1, F = (k1 * top + k2 * top * top) * this.thr * (.45 + .55 * f) * clamp(Math.cos(err) * .8 + .35, .15, 1); a0.copy(ax).multiplyScalar(F * dt);
    v.add(a0); const along = v.dot(ax); a1.copy(ax).multiplyScalar(along); a2.copy(v).sub(a1); const da = Math.exp(-dt * (k1 + k2 * Math.abs(along))), dl = Math.exp(-dt * (2.1 + 1.7 * a2.length())); const kick = this.thr > .3 && Math.abs(along) < .4 ? .6 : 0; if (kick) { v.x += dir.x * kick * dt * 3; v.z += dir.z * kick * dt * 3; a1.copy(ax).multiplyScalar(v.dot(ax)); a2.copy(v).sub(a1); } v.copy(a1.multiplyScalar(da)).add(a2.multiplyScalar(dl));
    // full lungs lift him, empty ones let him sink; at the surface he rides the swell a beat late
    if (at && want >= -.1) v.y += ((surf - p.y) * 15 - v.y * 4.5) * dt; else if (this.thr < .5 || want > 0) v.y += (breath > .45 ? .34 : breath > .2 ? .08 : -.16) * dt; if (p.y > surf + .02 && v.y > 0) v.y = Math.min(v.y, (surf - p.y) * 5 + .15);
    this.bend += (clamp(this.yr * .2, -.42, .42) - this.bend) * Math.min(1, dt * 4.5); this.bendP += (clamp(this.pr * .2, -.36, .36) - this.bendP) * Math.min(1, dt * 4.5); this.roll += (clamp(-this.yr * .26 * clamp(sp0 / 1.4, 0, 1), -.6, .6) - this.roll) * Math.min(1, dt * 3.2); this.sp = sp0;
  }
  cadence(n, hv) { // strokes answer effort, not speed; letting go, he finishes the stroke and glides out long
    const S = this.tab[n]; if (!S) return .85 + this.thr * .4; const T = this.thr, e = .62 + T * .42 + (hv > 2.4 ? .22 : 0); if (T > .22) return e; const d = ((S.glide - this.phase(n)) % 1 + 1) % 1; return d < .06 || d > .97 ? .04 : .55 + d * .4;
  }
  turnBone(b, axis, an) { if (!b || Math.abs(an) < .002) return; b.parent.getWorldQuaternion(q0).invert(); a2.copy(axis).applyQuaternion(q0); b.quaternion.premultiply(q1.setFromAxisAngle(a2, an)); b.updateMatrixWorld(true); }
  pose(dt, wy) { // laid over the recording: head and chest lead into the turn, hips and legs trail; then hands and feet touch the water for real
    const P = this.P, B = P.bones, G = P.G, k = this.k = (this.k || 0) + ((P.swim ? 1 : 0) - (this.k || 0)) * Math.min(1, dt * 5); if (k < .02) return; P.root.updateMatrixWorld(true); a0.set(0, 1, 0); const up = a0.clone().applyQuaternion(P.pivot.getWorldQuaternion(q0)), rt = V(1, 0, 0).applyQuaternion(P.pivot.getWorldQuaternion(q0)), y = this.bend * k, x = -this.bendP * k, t = this.tt = (this.tt || 0) + dt, idle = 1 - this.thr;
    for (const [b, w] of [['spine_01', .28], ['spine_02', .4], ['spine_03', .4], ['neck_01', .45], ['head', .4]]) { this.turnBone(B[b], up, y * w); this.turnBone(B[b], rt, x * w); } for (const s of ['l', 'r']) { const o = s === 'l' ? 0 : 2.4, sw = Math.sin(t * 1.5 + o) * .05 * idle * k; this.turnBone(B['thigh_' + s], up, -y * .75); this.turnBone(B['thigh_' + s], rt, -x * .7 + sw); this.turnBone(B['calf_' + s], up, -y * .35); this.turnBone(B['upperarm_' + s], rt, sw * .9); }
    if (!P.swim || dt <= 0) return; for (const b of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) { if (!B[b]) continue; const c = a1.setFromMatrixPosition(B[b].matrixWorld), o = this.px[b] || (this.px[b] = c.clone()), vy = (c.y - o.y) / dt, sp = c.distanceTo(o) / dt, hand = b[0] === 'h'; if (o.y > wy && c.y <= wy && vy < -.35 && sp < 20) { const e = clamp(-vy * .16, .12, hand ? .5 : .32); G.fx.splash(V(c.x, wy, c.z), e); if (hand) G.audio.splash(.1 + e * .3); } else if (c.y < wy - .03 && sp > 2.1 && sp < 20 && c.y > wy - .7 && Math.random() < dt * 16) G.fx.bubbles(c, 1); o.copy(c); }
    if (P.under && (this.bub -= dt) < 0) { const h = B.head.getWorldPosition(V()), f = this.ax; this.bub = this.run > 0 ? .06 + Math.random() * .05 : 2.1 + Math.random() * 1.6; this.run = this.run > 0 ? this.run - 1 : 5 + Math.random() * 8 | 0; h.addScaledVector(f, .13); G.fx.bubbles(h, 1 + (Math.random() * 2 | 0)); }
  }
}
