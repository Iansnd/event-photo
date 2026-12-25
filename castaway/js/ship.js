// MV Meridian: the intact liner for the prologue and the broken, half-flooded wreck you explore
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, clamp } from './terrain.js';
import { lit } from './gfx.js';

export class Geo { // batches boxes / quads per material with metre-scaled UVs
  constructor() { this.m = {}; }
  put(k, g) { if (g.index) g = g.toNonIndexed(); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); (this.m[k] || (this.m[k] = [])).push(g); return g; }
  box(k, x0, y0, z0, x1, y1, z1, s = 1) { const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); if (Math.abs(n.getY(i)) > .5) u.setXY(i, X * s, Z * s); else if (Math.abs(n.getX(i)) > .5) u.setXY(i, Z * s, Y * s); else u.setXY(i, X * s, Y * s); } return this.put(k, g); }
  cyl(k, x, y, z, r, h, axis = 'y', r2 = r, seg = 14, open = false) { const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return this.put(k, g); }
  build(mats) { const G = new THREE.Group(); for (const k in this.m) { const m = new THREE.Mesh(mergeGeometries(this.m[k]), mats[k]); m.castShadow = m.receiveShadow = true; m.name = k; G.add(m); } return G; }
}
const clean = (m, k) => { m.onBeforeCompile = s => { lit(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n#ifdef USE_MAP\ndiffuseColor.rgb=mix(vec3(.62,.63,.6)*diffuse,diffuseColor.rgb,${k.toFixed(2)}+.5*smoothstep(.25,.05,sampledDiffuseColor.b));\n#endif`); }; m.customProgramCacheKey = () => 'clean' + k; return m; }; // fresh paint with streaks of corrosion
export function shipMats(A, wreck) {
  const f = A.t.facade, fe = A.t.facade_e, M = {};
  M.facade = new THREE.MeshStandardMaterial({ map: f, roughness: wreck ? .7 : .35, metalness: 0, emissiveMap: fe, emissive: wreck ? 0x000000 : 0xffc27a, emissiveIntensity: wreck ? 0 : 5 });
  M.white = clean(A.surf(wreck ? 'rust' : 'plate', .2, { color: 0xffffff, roughness: .6 }), .45); if (!wreck) { M.white.map = null; M.white.normalMap = null; M.white.color.set(0xd8dcde); }
  M.navy = wreck ? A.surf('rust', .16, { color: 0x4d6074, roughness: .75 }) : new THREE.MeshStandardMaterial({ color: 0x0c1b30, roughness: .35 });
  M.red = wreck ? A.surf('rust', .2, { color: 0x8a4234, roughness: .9 }) : new THREE.MeshStandardMaterial({ color: 0x5e1711, roughness: .6 });
  M.deck = A.surf('deck', .4, { roughness: .8 }); M.wall = clean(A.surf('rust', .36, { color: 0xc3c8c0, roughness: .75, side: 2 }), .5); M.ceil = clean(A.surf('rust', .3, { color: 0xb9bab4, roughness: .85 }), .35); M.floor = A.surf('plate', .7, { color: 0xaaa9a2, roughness: .7 }); M.carpet = A.surf('cloth', .9, { color: 0x7d4038, roughness: 1 }); M.dark = new THREE.MeshStandardMaterial({ color: 0x0b0e10, roughness: .3 }); M.glass = new THREE.MeshStandardMaterial({ color: 0x10181d, roughness: .08, metalness: .3 });
  M.orange = new THREE.MeshStandardMaterial({ color: 0xc9461a, roughness: .5 }); M.steel = A.surf('rust', .5, { color: 0x8b8f90, roughness: .55, metalness: .3 }); M.lamp = new THREE.MeshStandardMaterial({ color: 0x221a10, emissive: 0xffb36b, emissiveIntensity: wreck ? 3 : 14 }); M.torn = A.surf('rust', .4, { color: 0x7d6553, roughness: .95, side: 2 }); return M;
}
const hullGeo = (L, B, keel, top, x0, x1, nx, ny, sheer) => { const P = [], U = [], I = []; for (let s = -1; s <= 1; s += 2) { const o = P.length / 3; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = x0 + (x1 - x0) * i / nx, v = j / ny, t = x / L + .5; const bow = clamp((t - .74) / .26, 0, 1), st = clamp((.1 - t) / .1, 0, 1); const T = top + sheer * bow * bow, y = keel + (T - keel) * v; let w = B / 2 * (1 - Math.pow(bow, 1.9 + v * 1.4)) * (1 - st * st * .35 * (1.3 - v)); w *= Math.pow(clamp(v * 3.2 + .1, 0, 1), .38); const xx = x + bow * bow * (v - .35) * 9; P.push(xx, y, s * w); U.push(xx * .16, y * .16); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = o + i * (ny + 1) + j, b = a + ny + 1; if (s > 0) I.push(a, b, a + 1, b, b + 1, a + 1); else I.push(a, a + 1, b, b, a + 1, b + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };

export function buildLiner(A) {
  const g = new Geo(), L = 190, B = 27, M = shipMats(A, false); g.put('navy', hullGeo(L, B, -7, 9, -95, 95, 80, 10, 4)); g.put('red', hullGeo(L, B * 1.004, -7.2, .6, -95, 95, 80, 5, 0));
  const F = (x0, y0, z, x1, n) => { for (const s of [-1, 1]) g.box('facade', x0, y0, s > 0 ? z - .3 : -z, x1, y0 + n * 3, s > 0 ? z : -z + .3, 1 / 12); };
  g.box('deck', -92, 8.7, -13, 70, 9, 13, .4); F(-84, 9, 13, 58, 3); g.box('white', -84, 9, -12.7, 58, 18, 12.7, .2); F(-78, 18, 12, 50, 4); g.box('white', -78, 18, -11.7, 50, 30, 11.7, .2); g.box('deck', -84, 18, -13, 58, 18.15, 13, .4);
  g.box('white', 50, 18, -14.5, 58, 27, 14.5); g.box('glass', 58, 23.2, -14, 58.3, 25.8, 14); g.box('lamp', 58.05, 24, -13, 58.32, 24.25, 13); g.box('white', 56, 9, -12.7, 60, 18, 12.7);
  g.box('white', -60, 30, -9, 38, 33, 9); g.box('deck', -78, 30, -12, 50, 30.15, 12, .4); g.box('glass', -30, 31, -9.1, 36, 32.4, 9.1);
  const fu = new THREE.CylinderGeometry(3.4, 5, 12, 24); fu.scale(1.5, 1, .8); fu.rotateZ(-.14); fu.translate(-46, 39, 0); g.put('navy', fu); const f2 = new THREE.CylinderGeometry(3.85, 4.1, 2.4, 24); f2.scale(1.5, 1, .8); f2.rotateZ(-.14); f2.translate(-45.7, 41, 0); g.put('white', f2);
  g.cyl('white', 30, 38, 0, .5, 11, 'y', .25); g.box('white', 26, 39.5, -3.5, 31, 39.9, 3.5); g.cyl('white', 12, 35, 6, 1.8, 3, 'y', 1.8); g.cyl('white', 12, 35, -6, 1.8, 3, 'y', 1.8);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const x = -66 + i * 12.5, c = new THREE.CapsuleGeometry(1.35, 5.6, 6, 12); c.rotateZ(Math.PI / 2); c.translate(x, 19.8, s * 14); g.put('orange', c); g.box('white', x - 3.2, 18.4, s * 14 - 1.2, x + 3.2, 19.4, s * 14 + 1.2); for (const q of [-3.4, 3.4]) g.box('white', x + q - .1, 18, s * 13 - .1, x + q + .1, 22.3, s * 13 + .1 + (s > 0 ? 1.4 : 0)); }
  for (let y of [18.15, 30.15]) for (const s of [-1, 1]) { const z = s * (y > 20 ? 12 : 13); g.box('white', -80, y + 1.05, z - .04, 50, y + 1.12, z + .04); g.box('white', -80, y + .55, z - .02, 50, y + .59, z + .02); for (let x = -80; x < 50; x += 2) g.box('white', x - .03, y, z - .03, x + .03, y + 1.1, z + .03); }
  for (let x = -76; x < 50; x += 6) for (const s of [-1, 1]) { g.box('lamp', x, 33, s * 9.02 - .05, x + .5, 33.3, s * 9.02 + .05); g.box('lamp', x, 17.6, s * 13.1 - .05, x + .4, 17.8, s * 13.1 + .05); }
  for (let x = -80; x < 72; x += 3) for (const s of [-1, 1]) for (const y of [3.6, 6.4]) { const t = x / L + .5, w = B / 2 * (1 - Math.pow(clamp((t - .74) / .26, 0, 1), 2.7)); const c = new THREE.CircleGeometry(.38, 12); if (s < 0) c.rotateY(Math.PI); c.translate(x, y, s * (w + .06)); g.put(noise(x, y, 4) > -.25 ? 'lamp' : 'glass', c); }
  const G = g.build(M); G.userData.mats = M; return G;
}

export const ROOMS = [[20, 28], [10, 19.5], [0, 9.5], [-10, -.5], [-20, -10.5]];
export class Wreck {
  constructor(A, pos, yaw) {
    this.A = A; this.g = new THREE.Group(); this.g.position.copy(pos); this.g.rotation.set(.055, yaw, .028, 'YXZ'); this.g.updateMatrixWorld(true); this.inv = this.g.matrixWorld.clone().invert(); this.half = new THREE.Vector3(33, 9.4, 9.6); this.center = new THREE.Vector3(-1.5, -2.9, 0);
    this.fg = new THREE.Group(); this.g.add(this.fg); this.C = []; this.ramps = [{ x0: 28.6, x1: 40, z0: -4.6, z1: 4.6, y0: .7, y1: -2.9 }]; this.doors = []; this.lamps = []; this.spots = {}; const M = this.M = shipMats(A, true); this.build(M);
  }
  col(x0, y0, z0, x1, y1, z1, o) { const c = { x0, y0, z0, x1, y1, z1, ...o }; this.C.push(c); return c; }
  build(M) {
    const g = new Geo(), r = rng(21), T = .12, X0 = -32, X1 = 29, W = 9.3;
    const solid = (k, x0, y0, z0, x1, y1, z1, s) => { g.box(k, x0, y0, z0, x1, y1, z1, s); this.col(x0, y0, z0, x1, y1, z1); };
    const wallX = (k, z, x0, x1, y0, y1, holes, t = T) => { let x = x0; for (const [a, b, c, d] of [...holes].sort((p, q) => p[0] - q[0])) { if (a > x) solid(k, x, y0, z - t, a, y1, z + t); if (c > y0) solid(k, a, y0, z - t, b, c, z + t); if (d < y1) solid(k, a, d, z - t, b, y1, z + t); x = b; } if (x < x1) solid(k, x, y0, z - t, x1, y1, z + t); };
    // hull below the cabins, plus the plated side walls with window openings
    g.put('red', hullGeo(400, W * 2 + .4, -11, -3.2, X0, X1, 30, 6, 0)); this.col(X0, -11, -W - .2, X1, -7.1, W + .2);
    for (const s of [-1, 1]) { const win = ROOMS.map(([a, b]) => [(a + b) / 2 - 1.1, (a + b) / 2 + 1.1, 1.65, 2.85]); wallX('navy', s * W, X0, X1, .4, 4.1, win, .14); wallX('navy', s * W, X0, X1, -3.3, .4, ROOMS.slice(0, 4).map(([a, b]) => [(a + b) / 2 - .5, (a + b) / 2 + .5, -1.7, -.7]), .14); solid('red', X0, -7.2, s * W - .14, X1, -3.3, s * W + .14, .2); g.box('white', X0, 3.55, s * (W + .16) - .03, X1, 3.95, s * (W + .16) + .03, .2); }
    solid('navy', X0 - .15, -7.2, -W, X0 + .1, 4.1, W, .16); g.box('dark', X0 - .16, 1.2, -5, X0 - .14, 2.2, 5);
    const slab = (k, y, holes) => { const [hx0, hx1, hz0, hz1] = holes; const f = (a, b, c, d) => { solid(k, a, y - .3, c, b, y, d, .7); }; f(X0, hx0, -W, W); f(hx1, X1, -W, W); f(hx0, hx1, -W, hz0); f(hx0, hx1, hz1, W); };
    for (const y of [3.76, .36, -3.34]) for (const [a, b] of [[X0, y < 3 ? -30.5 : -30], [y < 3 ? -26.5 : -30, X1 - .5]]) if (b > a) g.box('ceil', a, y - .02, -W, b, y, W); slab('floor', .7, [-30.5, -26.5, -1.5, 1.5]); slab('floor', -3, [-6, -2.5, -1.4, 1.4]); solid('floor', X0, -7.3, -W, X1, -7, W, .7); solid('deck', X0, 3.8, -W, 24, 4.1, W, .4);
    // cabins on both sides of the central corridor, two decks
    const door = (s, x, y, id, open, deck) => { const p = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.05, .07), M.white); m.position.set(.55, 1.025, 0); m.castShadow = m.receiveShadow = true; p.add(m); const h = new THREE.Mesh(new THREE.BoxGeometry(.13, .04, .16), M.steel); h.position.set(.95, 1, 0); p.add(h); p.position.set(x - .55, y, s * 1.5); this.g.add(p); const D = { id, p, s, x, y, deck, open: false, c: this.col(x - .55, y, s * 1.5 - .1, x + .55, y + 2.05, s * 1.5 + .1, { door: 1 }), side: s }; this.doors.push(D); if (open) this.openDoor(D, true); };
    for (const [y0, y1, deck] of [[.7, 3.8, 2], [-3, .4, 1]]) { for (const s of [-1, 1]) wallX('wall', s * 1.5, X0 + 6, X1 - .4, y0, y1, ROOMS.map(([a, b]) => { const c = (a + b) / 2; return [c - .55, c + .55, y0, y0 + 2.05]; }), .08); for (const s of [-1, 1]) for (const x of [19.75, 9.75, -.25, -10.25, -20.25]) { const a = s > 0 ? 1.5 : -W, b = s > 0 ? W : -1.5; solid('wall', x - .08, y0, a, x + .08, y1, b, .36); } }
    ROOMS.forEach(([a, b], i) => { for (const s of [1, -1]) { door(s, (a + b) / 2, .7, (s > 0 ? 'P' : 'S') + (i + 1), i === 0 && s > 0, 2); if (i > 0) door(s, (a + b) / 2, -3, (s > 0 ? 'p' : 's') + (i + 1), i === 3, 1); } });
    // stairs from the main deck down into the flooded one
    for (let i = 0; i < 9; i++) { const y = .7 - (i + 1) * .37, x = -26.5 - i * .44; solid('steel', x - .5, y - .12, -1.4, x, y, 1.4); } g.box('steel', -30.5, 1.7, 1.5, -26.5, 1.76, 1.56); g.box('steel', -30.5, 1.7, -1.56, -26.5, 1.76, -1.5);
    // broken end: collapsed deck used as a ramp, torn plating, hanging pipes
    const rp = new THREE.BoxGeometry(11.9, .28, 9.2, 12, 1, 8), rp_ = rp.attributes.position; for (let i = 0; i < rp_.count; i++) rp_.setY(i, rp_.getY(i) + noise(rp_.getX(i) * .6, rp_.getZ(i) * .6, 3) * .1); rp.rotateZ(-Math.atan2(3.6, 11.4)); rp.translate(34.3, -1.24, 0); rp.computeVertexNormals(); g.put('torn', rp);
    for (let i = 0; i < 70; i++) { const s = r() < .5 ? -1 : 1, up = r(), w = .5 + r() * 1.8, l = .7 + r() * 2.6, p = new THREE.PlaneGeometry(l, w, 4, 2), q = p.attributes.position; const c = r() * 1.2 - .5; for (let k = 0; k < q.count; k++) { const t = q.getX(k) / l + .5; q.setZ(k, t * t * l * c + noise(k, i, 5) * .07); q.setY(k, q.getY(k) * (1 - t * .85 * r())); } if (r() < .62) { p.translate(l / 2 + X1 - .1, -6.5 + up * 10.4, s * W); } else { p.rotateX(Math.PI / 2); p.translate(l / 2 + X1 - .1, [.55, 3.95, -3.15, -7][Math.floor(r() * 4)], (r() - .5) * 17); } p.computeVertexNormals(); g.put('torn', p); }
    for (let i = 0; i < 14; i++) { const z = (r() - .5) * 16, y = [3.6, .25, -3.5][i % 3], cv = new THREE.CatmullRomCurve3([new THREE.Vector3(24, y, z), new THREE.Vector3(29.5, y, z), new THREE.Vector3(30.4 + r(), y - .6 - r(), z + r() - .5), new THREE.Vector3(30.6 + r() * 1.6, y - 1.6 - r() * 1.4, z + r() * 1.6 - .8)]); g.put(i % 2 ? 'steel' : 'dark', new THREE.TubeGeometry(cv, 12, .035 + r() * .06, 7)); }
    for (let i = 0; i < 6; i++) { const z = -1.1 + (i % 3) * .28, y = i < 3 ? 3.62 : .2; const h = g.cyl('steel', 1.5, y, z, .06, 54, 'x'); }
    // superstructure: cabins with balconies, buckled and streaked
    const fac = (x0, y, zz, x1, n) => { for (const s of [-1, 1]) g.box('facade', x0, y, s > 0 ? zz - .2 : -zz, x1, y + 3 * n, s > 0 ? zz : -zz + .2, 1 / 12); g.box('white', x0 + .05, y, -zz + .15, x1 - 6, y + 3 * n, zz - .15, .22); for (let k = 0; k <= n; k++) g.box('white', x0 - .3, y + 3 * k - .1, -zz - .9, x1 + .3, y + 3 * k + .06, zz + .9, .22); for (let k = 0; k < n; k++) for (const s of [-1, 1]) for (let x = x0; x <= x1; x += 3) g.box('white', x - .04, y + 3 * k, s * (zz + .45) - .45, x + .04, y + 3 * k + 2.9, s * (zz + .45) + .45, .22); this.col(x0, y, -zz, x1, y + 3 * n, zz);
      // the forward end is torn open: partitions, hanging plating and exposed cabins
      for (let k = 0; k < n; k++) { const Y = y + 3 * k; for (let j = -2; j <= 2; j++) { const z = j * zz * .4, l = 6 - r() * 3.4; g.box(j % 2 ? 'wall' : 'white', x1 - 6, Y, z - .07, x1 - 6 + l, Y + 2.9, z + .07, .3); if (r() < .7) g.box('carpet', x1 - 5.6, Y + .06, z + .4, x1 - 3.6 + r(), Y + .5, z + 1.8); if (r() < .5) g.box('white', x1 - 5.9, Y + .06, z + 2, x1 - 5.3, Y + 1.9, z + 2.8); }
        for (let i = 0; i < 9; i++) { const l = .8 + r() * 2.2, w = .6 + r() * 1.5, p = new THREE.PlaneGeometry(l, w, 4, 3), q = p.attributes.position; for (let v = 0; v < q.count; v++) { const t = q.getX(v) / l + .5; q.setZ(v, t * t * l * (r() < .5 ? .3 : -.5) + noise(v, i, 6) * .15); } p.rotateX(Math.PI / 2); p.translate(x1 - .2 + l / 2 - r() * .8, Y + 2.95, (r() - .5) * 2 * zz); p.computeVertexNormals(); g.put('torn', p); } for (let i = 0; i < 5; i++) { const z = (r() - .5) * 2 * zz, cv = new THREE.CatmullRomCurve3([new THREE.Vector3(x1 - 2, Y + 2.8, z), new THREE.Vector3(x1 + .2, Y + 2.7, z), new THREE.Vector3(x1 + .5 + r(), Y + 1.8, z + r() - .5), new THREE.Vector3(x1 + .3 + r(), Y + .6 + r(), z + r() - .5)]); g.put('dark', new THREE.TubeGeometry(cv, 8, .03, 5)); } } };
    fac(-28, 4.1, 7.6, 14, 3); fac(-24, 13.2, 6.2, 2, 1); g.box('white', 2, 13.2, -8, 8, 16.6, 8); g.box('glass', 8, 14.6, -7.6, 8.08, 16, 7.6);
    const fu = new THREE.CylinderGeometry(2.3, 3.1, 8.5, 22); fu.scale(1.4, 1, .85); fu.rotateZ(-.5); fu.translate(-14, 19.5, 0); g.put('navy', fu); const fb = new THREE.CylinderGeometry(2.58, 2.7, 1.6, 22); fb.scale(1.4, 1, .85); fb.rotateZ(-.5); fb.translate(-13.2, 20.9, 0); g.put('white', fb); g.cyl('white', 5, 20, 0, .22, 7, 'y', .1); g.box('white', 3.6, 21, -1.6, 6, 21.15, 1.6);
    for (const s of [-1, 1]) { g.box('white', X0, 5.15, s * 9.1 - .03, 24, 5.2, s * 9.1 + .03); for (let x = X0; x <= 24; x += 2) g.box('white', x - .03, 4.1, s * 9.1 - .03, x + .03, 5.2, s * 9.1 + .03); }
    { const c = new THREE.CapsuleGeometry(1.25, 5, 6, 14); c.rotateZ(Math.PI / 2); c.rotateX(.5); c.translate(18.5, 5.35, 5); g.put('orange', c); this.col(14.6, 4.1, 3.4, 22.4, 6.4, 6.6); }
    // corridor lamps
    for (const [x, y] of [[24, 3.68], [4, 3.68], [-16, 3.68], [14, .28], [-8, .28]]) { g.box('lamp', x - .3, y, -.12, x + .3, y + .1, .12); this.lamps.push(this.g.localToWorld(new THREE.Vector3(x, y - .3, 0))); }
    this.g.add(g.build(M)); this.g.traverse(o => { if (o.isMesh && /wall|floor|carpet|lamp/.test(o.name)) o.castShadow = true; }); this.furnish(r);
  }
  put(n, x, y, z, ry = 0, s = 1, solid = true, rx = 0, rz = 0) { const o = this.A.obj(n, null, s); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); this.fg.add(o); if (solid) { o.updateMatrixWorld(true); const b = new THREE.Box3(); o.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox.clone(); q.applyMatrix4(this.inv.clone().multiply(m.matrixWorld)); b.union(q); } }); this.col(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z); } return o; }
  furnish(r) {
    const S = this.spots, F = .7, P = (n, ...a) => this.put(n, ...a);
    // P1 cabin 214 (the one open door): crowbar on the floor by the bed
    P('old_bed_frame', 26.6, F, 6.6, 0); P('painted_wooden_cabinet', 21.2, F, 8.6, 3.14); P('painted_wooden_nightstand', 25.2, F, 8.7, 3.14); P('vintage_suitcase', 22.2, F + .0, 5.4, .8, 1.3, false); S.crowbar = [23.2, F + .06, 7.1]; 
    P('old_bed_frame', 26.6, F, -6.6, 0); P('Sofa_01', 21.6, F, -8.3, 0); S.S1 = [24, F, -7.4]; P('dining_chair_02', 21.2, F, -4.6, 2.2, 1, false, 0, 1.5);
    P('round_wooden_table_01', 13, F, 6.4); P('worn_metal_rack', 17.8, F, 8.7, 3.14); P('worn_metal_rack', 16.4, F, 8.7, 3.14); P('metal_jerrycan_green', 18.8, F, 4, 1); P('dining_chair_02', 12, F, 7.8, 2); P('dining_chair_02', 14.4, F, 6, -1.3); S.knife = [13, F + 1.03, 6.4]; S.cans = [17.1, F + .98, 8.6];
    P('old_bed_frame', 11.4, F, -7.6, 0); P('old_bed_frame', 13.6, F, -7.6, 0); P('painted_wooden_cabinet', 18, F, -8.7, 0); S.med = [18, F + 1.2, -8.7];
    P('worn_metal_rack', 8.8, F, 6, -1.57); P('worn_metal_rack', 8.8, F, 7.6, -1.57); P('Barrel_01', 1, F, 8.3); P('barrel_03', 1.8, F, 8.5, 1); P('metal_toolbox', 2, F, 4, .5, 1, false); S.axe = [6.2, F, 8.5]; S.rope = [4, F, 6.8];
    P('old_bed_frame', 6.8, F, -7, 0); P('painted_wooden_nightstand', 5.2, F, -8.6, 0); S.lighter = [5.2, F + .63, -8.6];
    P('round_wooden_table_01', -5, F, 6); P('Sofa_01', -8.6, F, 7.6, .6); P('painted_wooden_cabinet', -2, F, 8.7, 3.14); S.bino = [-5, F + 1.03, 6]; S.S4 = [-5, F, -6.8]; P('old_bed_frame', -8.6, F, -7.2, 0); S.P5 = [-15.5, F, 6.6]; P('Sofa_01', -18, F, 8.4, 3.14); P('Sofa_01', -13, F, 8.4, 3.14); S.S5 = [-15.5, F, -6.6]; P('round_wooden_table_01', -18, F, -7, 0, 1, false, 1.4);
    P('korean_fire_extinguisher_01', 19.2, F, 1.15, 0, 1, false); P('lifebuoy', 9.4, F + 1.1, 1.36, 3.14, 1, false); P('life_jacket', -11, F, -1.0, 1, .8, false, -1.4); P('dining_chair_02', 15, F, .9, 2, 1, false, 0, 1.4);
    const D = -3; P('metal_toolbox', 15, D, 6.5, 0, 1.4, false); S.tools = [14.2, D, 7.4]; P('portable_generator', 17.6, D, 7.6, 1); P('Barrel_01', 11, D, 8.2); P('worn_metal_rack', 18.9, D, 4.4, -1.57); S.cloth = [14.6, D, -7]; P('worn_metal_rack', 11, D, -8.7, 0); S.mask = [4.6, D, 7]; P('worn_metal_rack', 8.8, D, 7, -1.57); S.boiler = [4.6, D, -7]; P('Barrel_01', 1.2, D, -8); P('Barrel_01', 2, D, -8.4);
    const H = -7; for (let i = 0; i < 15; i++) { const x = -24 + r() * 48, z = (r() < .5 ? -1 : 1) * (3 + r() * 5); P(['wooden_crate_01', 'wooden_crate_02', 'Barrel_01', 'plastic_crate_02'][i % 4], x, H, z, r() * 6, 1.3 + r() * .5); } S.hold = [18, H, 0]; S.hold2 = [-20, H, 3]; S.stairs = [-28, F, 0]; S.hatch = [-4.2, D, 0]; S.entry = [33, -.6, 0]; S.hall = [24, F, 0];
  }
  world(s) { return this.g.localToWorld(Array.isArray(s) ? new THREE.Vector3(...s) : s.clone()); }
  local(p, out) { return (out || new THREE.Vector3()).copy(p).applyMatrix4(this.inv); }
  openDoor(d, quick) { d.open = true; d.c.off = true; d.target = d.s * -1.75 * (d.s > 0 ? 1 : 1); if (quick) d.p.rotation.y = d.target; }
  update(dt) { for (const d of this.doors) if (d.open) d.p.rotation.y += (d.target - d.p.rotation.y) * Math.min(1, dt * 4); }
  within(l, m = 0) { return l.x > -32 - m && l.x < 30 + m && Math.abs(l.z) < 9.3 + m && l.y > -7.4 - m && l.y < 3.8 + m; }
  // capsule vs boxes in ship space. l = feet position. returns floor height
  collide(l, r, h, step, swim) {
    let floor = -1e9, ceil = 1e9; for (const c of this.C) { if (c.off) continue; if (l.x < c.x0 - r || l.x > c.x1 + r || l.z < c.z0 - r || l.z > c.z1 + r) continue;
      const top = c.y1, y0 = l.y, y1 = l.y + h; if (y1 <= c.y0) { if (l.x > c.x0 - r * .5 && l.x < c.x1 + r * .5 && l.z > c.z0 - r * .5 && l.z < c.z1 + r * .5) ceil = Math.min(ceil, c.y0); continue; } if (y0 >= top - step) { if (l.x > c.x0 - r * .7 && l.x < c.x1 + r * .7 && l.z > c.z0 - r * .7 && l.z < c.z1 + r * .7) floor = Math.max(floor, top); continue; }
      const a = l.x - (c.x0 - r), b = c.x1 + r - l.x, d = l.z - (c.z0 - r), e = c.z1 + r - l.z, m = Math.min(a, b, d, e), up = swim ? y1 - c.y0 : 99; if (up < m && up < .7) { ceil = Math.min(ceil, c.y0); continue; } if (m === a) l.x = c.x0 - r; else if (m === b) l.x = c.x1 + r; else if (m === d) l.z = c.z0 - r; else l.z = c.z1 + r; }
    for (const q of this.ramps) if (l.x > q.x0 && l.x < q.x1 && l.z > q.z0 && l.z < q.z1) { const y = q.y0 + (q.y1 - q.y0) * (l.x - q.x0) / (q.x1 - q.x0); if (l.y > y - 1) floor = Math.max(floor, y); }
    return { floor, ceil };
  }
  ray(a, b) { // camera occlusion in ship space: returns fraction of a->b that is clear
    let t = 1; const d = b.clone().sub(a); for (const c of this.C) { if (c.off) continue; let t0 = 0, t1 = 1, hit = true; for (const [o, v, lo, hi] of [[a.x, d.x, c.x0, c.x1], [a.y, d.y, c.y0, c.y1], [a.z, d.z, c.z0, c.z1]]) { if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) { hit = false; break; } continue; } let p = (lo - o) / v, q = (hi - o) / v; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) { hit = false; break; } } if (hit && t0 > 1e-4) t = Math.min(t, t0); } return t;
  }
}
