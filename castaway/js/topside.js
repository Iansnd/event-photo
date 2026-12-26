// The wreck's upper works: crisp planked decks, deckhouse, funnel, pool and rails over the scanned hull, bent and rusted by the grounding
import * as THREE from 'three';
import { rng, noise, clamp } from './terrain.js';

// [x0, x1, half width at x0, half width at x1, deck height] in ship space
const STERN = [[-38.4, -27.4, 6.6, 7.4, 11.0], [-27.4, -20, 7.4, 7.6, 12.45], [-20, -1, 8.35, 8.7, 13.0], [-1, 9.4, 8.7, 8.8, 13.75], [9.4, 26.9, 8.85, 8.85, 16.35]];
const BOW = [[1.6, 13.2, 8.5, 7.9, 16.1], [13.2, 27, 8.2, 6.6, 11.35], [27, 41.2, 6.6, 2.3, 11.6]];
// side promenades: [x0, x1, height, outer half width]
const PROM = [[-37.6, -30.4, 10.55, 9.9], [-30.4, -20, 9.15, 10.1], [-20, -1, 9.75, 10.5], [-1, 11, 10.05, 10.6], [11, 27, 11.35, 10.6]], BPROM = [[2, 13.2, 11.3, 9.6]];
const wide = (d, x) => d[2] + (d[3] - d[2]) * clamp((x - d[0]) / (d[1] - d[0]), 0, 1);
const flat = new Map();

export function flatten(geo, bow) { // press the scan's soft lumps down under the new decks
  const id = geo.uuid + (bow ? 'b' : 's'); if (flat.has(id)) return flat.get(id);
  const g = geo.clone(), src = g.attributes.position, p = new THREE.BufferAttribute(new Float32Array(src.count * 3), 3), T = bow ? BOW : STERN, Q = bow ? BPROM : PROM;
  for (let i = 0; i < src.count; i++) { const x = src.getX(i), z = Math.abs(src.getZ(i)); let y = src.getY(i); const j = T.findIndex(d => x >= d[0] - .4 && x < d[1] + .1); if (j >= 0) { const d = T[j], w = wide(d, x); let top = d[4] - .22; for (const n of [T[j - 1], T[j + 1]]) if (n && (Math.abs(x - n[0]) < .8 || Math.abs(x - n[1]) < .8)) top = Math.min(top, n[4] - .22); if (y > top && z < w + .9) y = top - .02 * Math.max(0, z - w); } const q = Q.find(d => x >= d[0] - .2 && x < d[1] + .2); if (q && j >= 0 && z > wide(T[j], x) - .5 && y > q[2] - .2) y = q[2] - .2 - .05 * Math.max(0, z - q[3]); p.setXYZ(i, x, y, src.getZ(i)); }
  g.setAttribute('position', p); g.computeVertexNormals(); g.computeBoundingSphere(); flat.set(id, g); return g;
}

function slab(g, k, d, y0, y1, out, s) { // deck plate with tapering sides
  const [x0, x1, w0, w1] = d, a = [x0 - out * .5, w0 + out], b = [x1 + out * .5, w1 + out], q = new THREE.BufferGeometry(), P = [], U = [];
  const quad = (A, B, C, D, uv) => { for (const v of [A, B, C, A, C, D]) { P.push(...v); U.push(...uv(v)); } }, t = v => [v[0] * s, v[2] * s], sd = v => [v[0] * s, v[1] * s], fr = v => [v[2] * s, v[1] * s];
  quad([a[0], y1, -a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y1, -b[1]], t); quad([a[0], y0, a[1]], [a[0], y0, -a[1]], [b[0], y0, -b[1]], [b[0], y0, b[1]], t);
  quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], sd); quad([b[0], y0, -b[1]], [a[0], y0, -a[1]], [a[0], y1, -a[1]], [b[0], y1, -b[1]], sd);
  quad([a[0], y0, -a[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [a[0], y1, -a[1]], fr); quad([b[0], y0, b[1]], [b[0], y0, -b[1]], [b[0], y1, -b[1]], [b[0], y1, b[1]], fr);
  q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.computeVertexNormals(); g.put(k, q);
}
const bar = (g, k, a, b, r, n = 5) => { const v = new THREE.Vector3().subVectors(b, a), L = v.length(); if (L < .02) return; const c = new THREE.CylinderGeometry(r, r, L, n, 1, true); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); g.put(k, c); };
function rail(g, A, B, r, gap = .1) { // posts and three rails; some lean, some are gone
  const L = A.distanceTo(B), n = Math.max(1, Math.round(L / 1.5)), pts = [...Array(n + 1)].map((_, i) => { const p = A.clone().lerp(B, i / n), k = noise(p.x * .35, p.z * .35 + p.y, 77), bend = k > .68 ? (k - .68) * 3 : 0; return { p, t: new THREE.Vector3(p.x + (r() - .5) * .05 + bend * .4, p.y + 1.08 - bend * .3, p.z + (r() - .5) * .05 + Math.sign(p.z || 1) * bend), gone: r() < gap * .4 }; });
  pts.forEach((q, i) => { if (!q.gone) bar(g, 'white', q.p, q.t, .028); const m = pts[i + 1]; if (!m || r() < gap) return; for (const h of [1, .68, .36]) bar(g, h === 1 ? 'white' : 'steel', q.p.clone().lerp(q.t, h), m.p.clone().lerp(m.t, h), h === 1 ? .034 : .014, h === 1 ? 6 : 4); });
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function tier(g, d, y0, r, { win = true, front = 0 } = {}) { // walls of a storey with a run of windows between frames
  const [x0, x1] = d, y1 = d[4] - .16, H = y1 - y0; for (const s of [-1, 1]) { const w = x => s * (wide(d, x) - .25); g.box('white', x0 + .2, y0, Math.min(w(x0) - s * .16, w(x0)), x1 - .2, y1, Math.max(w(x0) - s * .16, w(x0)), .2);
    if (win && H > 1.6) for (let x = x0 + 1; x < x1 - 2.4; x += 2.3) { const z = w(x), a = y0 + H * .30, b = y1 - H * .16, k = r(); g.box(k < .22 ? 'dark' : 'glass', x, a, Math.min(z, z + s * .03), x + 1.75, b, Math.max(z, z + s * .03)); for (const [u0, v0, u1, v1] of [[-.07, -.07, 1.82, 0], [-.07, b - a, 1.82, b - a + .07], [-.07, 0, 0, b - a], [1.75, 0, 1.82, b - a], [.85, 0, .9, b - a]]) g.box('white', x + u0, a + v0, Math.min(z, z + s * .08), x + u1, a + v1, Math.max(z, z + s * .08), .4); } }
  for (const [x, s] of [[x0 + .2, -1], [x1 - .2, 1]]) { if (front && s !== front) continue; const w = wide(d, x) - .25; g.box('white', Math.min(x, x + s * .1), y0, -w, Math.max(x, x + s * .1), y1, w, .2); if (win && H > 1.6) for (let z = -w + .8; z < w - 2; z += 2.2) g.box('glass', Math.min(x, x + s * .13), y0 + H * .32, z, Math.max(x, x + s * .13), y1 - H * .16, z + 1.7); }
}
function lounger(g, x, y, z, ry, r) { const parts = []; const b = (k, a, b, c, d, e, f, rz = 0) => { const q = new THREE.BoxGeometry(d, e, f); q.rotateZ(rz); q.translate(a, b, c); parts.push([k, q]); }; for (const s of [-.27, .27]) { b('steel', 0, .3, s, 1.9, .05, .05); for (const q of [-.8, .75]) b('steel', q, .15, s, .05, .3, .05); } b('orange', .22, .37, 0, 1.3, .09, .56); b('orange', -.68, .56, 0, .74, .09, .56, -.72); const tip = r() < .3 ? 1.35 : 0; for (const [k, q] of parts) { q.rotateX(tip); q.rotateY(ry); q.translate(x, y + (tip ? .28 : 0), z); g.put(k, q); } }
function vent(g, x, y, z, s, ry) { g.cyl('white', x, y + .5 * s, z, .2 * s, 1 * s, 'y', .2 * s, 12); const t = new THREE.SphereGeometry(.34 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * .62); t.rotateZ(-1.25); t.rotateY(ry); t.translate(x, y + 1.12 * s, z); g.put('white', t); }
function winch(g, x, y, z) { g.box('steel', x - .7, y, z - 1.1, x + .7, y + .14, z + 1.1, .4); g.cyl('steel', x, y + .6, z, .34, 1.5, 'z', .34, 16); for (const s of [-.78, .78]) g.cyl('red', x, y + .6, z + s, .55, .09, 'z', .55, 18); g.box('navy', x - .3, y + .1, z + .85, x + .5, y + 1, z + 1.25, .4); }

export function topside(g, bow) {
  const r = rng(bow ? 611 : 407), T = bow ? BOW : STERN;
  T.forEach((d, i) => { const [x0, x1, , , y] = d, lo = Math.min(T[i - 1]?.[4] ?? 99, T[i + 1]?.[4] ?? 99), below = lo < y - .4 ? lo - .1 : y - 1.5;
    slab(g, 'white', d, y - .30, y - .03, .18, .2); slab(g, 'plank', d, y - .03, y, .02, .4); tier(g, d, Math.min(below, y - 1.2), r, { win: y - below > 2, front: bow && i === 0 ? 1 : !bow && i === T.length - 1 ? -1 : 0 });
    const side = s => { const e = .02; rail(g, V(x0 + .3, y, s * (wide(d, x0) + e)), V(x1 - .3, y, s * (wide(d, x1) + e)), r, bow ? .16 : .1); }; side(1); side(-1);
    for (const [x, n] of [[x0, T[i - 1]], [x1, T[i + 1]]]) { if (n && n[4] > y || !n && (bow ? x < 5 : x > 20)) continue; const w = wide(d, x), open = n ? 1.1 : 0; if (open) { rail(g, V(x, y, -w), V(x, y, -open), r); rail(g, V(x, y, open), V(x, y, w), r); const dy = y - n[4], m = Math.max(2, Math.round(dy / .22)), s = x === x0 ? -1 : 1; for (let k = 0; k < m; k++) g.box('steel', Math.min(x + s * k * .28, x + s * (k + 1) * .28), y - (k + 1) * dy / m, -.9, Math.max(x + s * k * .28, x + s * (k + 1) * .28), y - (k + 1) * dy / m + .06, .9, .5); } else rail(g, V(x + .1, y, -w), V(x + .1, y, w), r); }
    for (let k = 0; k < 14; k++) { const x = x0 + 1 + r() * (x1 - x0 - 2), z = (r() - .5) * 1.8 * (wide(d, x) - .8), l = .5 + r() * 1.6, q = new THREE.BoxGeometry(l, .04, .1 + r() * .3); q.rotateY(r() * 6); q.translate(x, y + .03 + r() * .04, z); g.put(r() < .6 ? 'plank' : 'white', q); } });
  for (const [x0, x1, y, zo] of bow ? BPROM : PROM) { const d = T.find(t => x0 + .5 >= t[0] && x0 + .5 < t[1]) || T[0]; for (const s of [-1, 1]) { const zi = Math.min(d[2], d[3]) - .5, a = s > 0 ? zi : -zo, b = s > 0 ? zo : -zi; g.box('white', x0, y - .34, a, x1, y - .03, b, .2); g.box('plank', x0, y - .03, a, x1, y, b, .4); rail(g, V(x0 + .1, y, s * (zo - .08)), V(x1 - .1, y, s * (zo - .08)), r, .12); for (let x = x0 + .3; x < x1; x += 3.1) bar(g, 'white', V(x, y, s * (zo - .35)), V(x, d[4] - .2, s * (Math.max(d[2], d[3]) + .05)), .05, 6); } tier(g, [x0 - .1, x1 + .1, d[2], d[3], d[4] - .25], y, r); }
  if (!bow) {
    // pool deck
    const y = 13.0; for (const [a, b, c, d] of [[-14.6, -14.2, -3.4, 3.4], [-6.4, -6, -3.4, 3.4], [-14.6, -6, -3.4, -3], [-14.6, -6, 3, 3.4]]) g.box('white', a, y, c, b, y + .34, d, .3); g.box('pool', -14.2, y, -3, -6.4, y + .2, 3); for (const s of [-.22, .22]) { bar(g, 'steel', V(-6.1, y + .2, 1.8 + s), V(-6.1, y + 1.2, 1.8 + s), .025); bar(g, 'steel', V(-6.1, y + 1.2, 1.8 + s), V(-6.8, y + .9, 1.8 + s), .025); }
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) if (r() < .82) lounger(g, -18.6 + i * 2.05 + r() * .4, y, s * (5.6 + r() * .9), s * 1.57 + (r() - .5) * .8, r);
    for (const [x, z] of [[-17, 4.4], [-4, -4.6], [-3.4, 4.8]]) { bar(g, 'white', V(x, y, z), V(x + .15, y + 2.3, z), .035); const c = new THREE.ConeGeometry(1.35, .55, 10, 1, true); c.rotateX((r() - .5) * .5); c.translate(x + .15, y + 2.3, z); g.put('orange', c); }
    // poolside bar, forward stage
    g.box('white', -26.4, 12.45, -3.2, -22.6, 14.6, 3.2, .2); g.box('glass', -22.6, 13.4, -2.6, -22.55, 14.3, 2.6); g.box('plank', -22.6, 13.2, -2.9, -22, 13.28, 2.9, .4); slab(g, 'white', [-27, -21.6, 3.8, 3.8], 14.6, 14.78, 0, .2); for (let i = 0; i < 5; i++) { g.cyl('steel', -21.4, 12.8, -2.4 + i * 1.2, .04, .7); g.cyl('orange', -21.4, 13.18, -2.4 + i * 1.2, .19, .08); }
    winch(g, -34, 11, -3); winch(g, -34, 11, 3); for (const s of [-1, 1]) for (const x of [-37, -30]) for (const q of [-.35, .35]) { g.cyl('steel', x + q, 11.3, s * 5.6, .17, .6); g.cyl('steel', x + q, 11.62, s * 5.6, .23, .08); }
    // raked funnel with its stripes
    const F = (k, a, b, q) => { const sh = (y0, y1, k0) => { const c = new THREE.CylinderGeometry(1, 1, 1, 36, 1, k0), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0 ? y1 : y0, w = 1 - .20 * t; p.setXYZ(i, 3.6 + p.getX(i) * 3.4 * w * q - t * 1.5, 13.75 + t * 7.4, p.getZ(i) * 2.15 * w * q); } c.computeVertexNormals(); const u = c.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 3, (t => t)(u.getY(i) * (y1 - y0) * 1.5)); return c; }; g.put(k, sh(a, b, k !== 'dark')); };
    F('navy', 0, .56, 1); F('white', .56, .60, 1.012); F('red', .60, .76, 1.004); F('white', .76, .80, 1.012); F('navy', .80, 1, 1); F('dark', .985, .99, .97); for (const [a, b] of [[-.6, .4], [.5, .5], [-.1, -.6]]) g.cyl('steel', 2.1 + a, 21.4, b, .3, 1.4, 'y', .3, 14, true);
    for (const [x, z, a] of [[0, 5.4, 1], [0, -5.4, 2], [7.6, 5.8, 4], [7.8, -5.8, 5]]) vent(g, x, 13.75, z, 1.3, a);
    // sun deck: glass shelter, radar mast, dome
    const t = 16.35; g.box('white', 11.2, t, -3.4, 16.2, t + 2.3, 3.4, .2); for (const s of [-1, 1]) g.box('glass', 11.8, t + .9, s * 3.4 - .03, 15.6, t + 1.9, s * 3.4 + .03); g.box('glass', 16.18, t + .9, -2.8, 16.24, t + 1.9, 2.8); slab(g, 'white', [10.8, 16.8, 3.8, 3.8], t + 2.3, t + 2.48, 0, .2);
    for (const s of [-1, 1]) bar(g, 'white', V(13.5, t + 2.4, s * .9), V(13.2, t + 6.6, s * .15), .09, 8); bar(g, 'white', V(12, t + 2.4, 0), V(13.1, t + 7.4, 0), .09, 8); for (const h of [3.6, 4.8, 5.9]) bar(g, 'steel', V(13.3, t + h, -1.7 + h * .15), V(13.3, t + h, 1.7 - h * .15), .05); g.box('white', 13.1, t + 6.7, -1.3, 13.4, t + 6.9, 1.3); { const s = new THREE.SphereGeometry(.85, 18, 12); s.translate(12.4, t + 3.3, 2.2); g.put('white', s); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) if (r() < .8) lounger(g, 18.4 + i * 1.9, t, s * (4.6 + r()), s * 1.57 + (r() - .5), r);
    for (const [x, z] of [[21, 0], [23.6, 1.6]]) { g.box('steel', x - .7, t, z - .6, x + .7, t + .8, z + .6, .4); g.cyl('dark', x, t + .82, z, .4, .06, 'y', .4, 16); } vent(g, 18.6, t, -1.8, 1.1, .5);
  } else {
    const y = 11.35; winch(g, 30, 11.6, -2.2); winch(g, 30, 11.6, 2.2); g.box('white', 16, y, -2, 20, y + .8, 2, .2); g.box('steel', 15.9, y + .8, -2.1, 20.1, y + .9, 2.1, .3); for (const s of [-1, 1]) { vent(g, 22.6, y, s * 3.2, 1.3, s); for (const x of [25, 33.5]) for (const q of [-.35, .35]) { g.cyl('steel', x + q, y + .5, s * 3.7, .17, .7); g.cyl('steel', x + q, y + .88, s * 3.7, .23, .08); } }
    bar(g, 'white', V(24.5, y, 0), V(24.2, y + 6.5, 0), .13, 10); bar(g, 'steel', V(24.4, y + 1.6, 0), V(17.6, y + 4.6, 1.4), .08, 8); bar(g, 'steel', V(24.2, y + 6.4, 0), V(17.6, y + 4.6, 1.4), .02, 4); g.cyl('steel', 37.5, 12, 0, .2, 1.2, 'y', .2, 12);
    g.box('white', 3.4, 16.1, -3, 8.6, 18.3, 3, .2); g.box('glass', 8.6, 17, -2.6, 8.65, 17.9, 2.6); for (const s of [-1, 1]) g.box('glass', 4, 17, s * 3 - .03, 8, 17.9, s * 3 + .03); slab(g, 'white', [2.9, 9.4, 3.5, 3.5], 18.3, 18.48, 0, .2); for (let i = 0; i < 4; i++) lounger(g, 10.8, 16.1, -5 + i * 3.1, r(), r);
  }
}
