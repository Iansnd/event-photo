// Procedural islands: coastline, hills, carved trails, control map and splat-mapped PBR terrain
import * as THREE from 'three';
import { U, lit } from './gfx.js';

export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t; export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const h2 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y, s = 0) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); return lerp(lerp(h2(a, b, s), h2(a + 1, b, s), u), lerp(h2(a, b + 1, s), h2(a + 1, b + 1, s), u), v) * 2 - 1; };
export const fbm = (x, y, o, s) => { let a = 0, f = 1, g = .5; for (let i = 0; i < o; i++) { a += noise(x * f, y * f, s + i) * g; f *= 2.03; g *= .5; } return a; };
const ridge = (x, y, o, s) => { let a = 0, f = 1, g = .5, p = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x * f, y * f, s + i)); n *= n; a += n * g * p; p = n; f *= 2.07; g *= .5; } return a; };

export const SIZE = 520, N = 521; // 1 m grid

let GR = null;
function grains() { // true-size beach sand: every grain is about a millimetre, with its own tint, facet and height; it averages to nothing with distance
  if (GR) return GR; const N = 512, h = new Float32Array(N * N), t = new Float32Array(N * N), d = new Uint8Array(N * N * 4); let s = 1234567; const rnd = () => { s = s + 0x6D2B79F5 | 0; let q = Math.imul(s ^ s >>> 15, 1 | s); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
  h.fill(-1); for (let i = 0; i < 92000; i++) { const x = rnd() * N, y = rnd() * N, big = rnd() < .012, R = big ? 2 + rnd() * 2.2 : .8 + rnd() * .75, z = rnd() * .8, k = rnd(), c = k < .055 ? .12 + rnd() * .2 : k > .90 ? .9 + rnd() * .1 : .45 + rnd() * .3; for (let b = Math.floor(y - R); b <= y + R; b++) for (let a = Math.floor(x - R); a <= x + R; a++) { const u = (a - x) / R, v = (b - y) / R, q = u * u + v * v; if (q > 1) continue; const j = (b & N - 1) * N + (a & N - 1), e = z + Math.sqrt(1 - q) * R * .55; if (e > h[j]) { h[j] = e; t[j] = c; } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const j = y * N + x, gx = h[y * N + (x + 1 & N - 1)] - h[y * N + (x - 1 & N - 1)], gy = h[(y + 1 & N - 1) * N + x] - h[(y - 1 & N - 1) * N + x], o = j * 4; d[o] = clamp(127.5 - gx * 62, 0, 255); d[o + 1] = clamp(127.5 + gy * 62, 0, 255); d[o + 2] = clamp(t[j] * 255, 0, 255); d[o + 3] = clamp(70 + h[j] * 105, 0, 255); }
  GR = new THREE.DataTexture(d, N, N); GR.wrapS = GR.wrapT = THREE.RepeatWrapping; GR.minFilter = THREE.LinearMipmapLinearFilter; GR.magFilter = THREE.LinearFilter; GR.generateMipmaps = true; GR.anisotropy = 8; GR.needsUpdate = true; return GR;
}
export class Island {
  constructor(spec) {
    this.spec = spec; const L = this.L = { R: 120, H: 26, beach: 20, lobes: .16, cliff: 0, volcano: 0, flat: 0, slope: .062, ...spec.land }; this.seed = spec.seed; const r = rng(spec.seed);
    this.har = Array.from({ length: 6 }, (_, i) => [i + 2, r() * 6.28, L.lobes * (r() * .8 + .3) / (i * .55 + 1)]);
    this.h = new Float32Array(N * N); this.ctl = new Uint8Array(N * N * 4); this.trailMask = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.h[j * N + i] = this.base(i - 260, j - 260);
    this.peak = 0; for (const v of this.h) if (v > this.peak) this.peak = v; if (this.peak > 14) { this.erode(r); this.settle(null, 1.55, 16); }
    this.trails = []; this.pois = {}; this.r = r;
    // the player lands on the south beach (+z); the wreck lies offshore from there
    const a0 = Math.PI / 2 + (spec.spawnA || 0); this.a0 = a0; const sp = this.beachAt(a0, 1.15); this.spawn = sp; this.pois.spawn = sp;
    this.inland = new THREE.Vector2(-Math.cos(a0), -Math.sin(a0));
    this.pois.camp = this.flat(this.along(sp, this.inland, L.beach + 13, 9), 9);
    const sa = a0 + (spec.springA ?? 1.9), sr = L.R * (spec.springR ?? .42); let s = { x: Math.cos(sa) * sr, z: Math.sin(sa) * sr }; if (!spec.noSpring) { s = this.flat(s, 9, -.2); this.pond = { x: s.x, z: s.z, r: 5.6, y: 0 }; this.pois.spring = s; }
    for (const [k, p] of Object.entries(spec.pois || {})) this.pois[k] = this.poi(p);
    // trails keep every objective reachable on foot
    const c = this.pois.camp; this.trail(sp, c); if (!spec.noSpring) this.trail(c, s);
    for (const [k, p] of Object.entries(spec.pois || {})) if (!p.sea && !p.noTrail) this.trail(p.from ? this.pois[p.from] : c, this.pois[k]);
    this.valley(); if (this.pond && this.peak > 14) this.falls(s); { const L = []; for (let i = N + 1; i < N * N - N - 1; i++) if (this.trailMask[i] > .3) L.push(i); this.settle(L, .5, 140); }
    if (this.pond) { const y = this.height(s.x, s.z); this.pond.y = y - .28; this.each(s, 9, (i, d) => { this.h[i] = Math.min(this.h[i], y - 1.25 * ss(6.6, 2.2, d)); }); if (this.fall) { const { a: A } = this.fall, ca = Math.cos(A), sa = Math.sin(A); this.each(s, 10, (i, d) => { const x = i % N - 260 - s.x, z = Math.floor(i / N) - 260 - s.z, f = x * ca + z * sa, l = Math.abs(x * -sa + z * ca); if (f > 0 && f < 7.6) this.h[i] = Math.min(this.h[i], y - .28 - .85 * ss(4.4, 1.6, l) * ss(7.9, 6.2, f) + (l > 4.4 ? 9 : 0)); }); } }
    if (spec.wreck) { // scour a berth in the seabed so the hull rests on the bottom with its broken end facing the beach
      const o = { x: Math.cos(a0), z: Math.sin(a0) }, D = spec.wreck.d || 74, w = this.wreckAt = { x: sp.x + o.x * D, z: sp.z + o.z * D, yaw: Math.atan2(o.z, -o.x) }, c = Math.cos(w.yaw), q = Math.sin(w.yaw);
      this.each(w, 75, i => { const X = i % N - 260 - w.x, Z = Math.floor(i / N) - 260 - w.z, lx = X * c - Z * q, lz = X * q + Z * c, ax = Math.max(0, lx - 26, -lx - 36), az = Math.max(0, Math.abs(lz) - 12), d = Math.hypot(ax * (lx > 0 ? 1.25 : .8), az * .6); const t = -11.6 + fbm(X * .08, Z * .08, 3, 5) * .8 + 11 * ss(0, 24, d) * (lx > 0 ? 1 : .6); this.h[i] = lerp(Math.min(this.h[i], t), this.h[i], ss(12, 26, d));
        if (lx > 40) { const dx = lx - 50, dz = lz + 30, bx = dx * .6822 - dz * .7311, bz = Math.abs(dx * .7311 + dz * .6822), k = Math.min(1, Math.max(0, (bx - 5) / 31)), w = 10.9 * (1 - Math.pow(k, 2.05)), e = Math.hypot(Math.max(0, bz - w), Math.max(0, bx - 35.5), Math.max(0, 6 - bx) * .8), y = this.h[i]; if (e < 7 && y > -1.6) this.h[i] += (1.25 + .5 * fbm(X * .3, Z * .3, 2, 8)) * Math.exp(-Math.pow((e - .4) / 2.3, 2)) * ss(-1.6, .4, y); } }); // sand thrown up where the bow drove ashore
    }
    if (spec.cove) this.cove();
    for (const k in this.pois) this.pois[k].y = this.height(this.pois[k].x, this.pois[k].z);
    this.control(); this.tex();
  }
  // the landing cove is laid out by hand: q runs along the beach, d inland, both in metres from the landing point
  local(q, d) { const s = this.spawn, f = this.inland; return { x: s.x + f.x * d - f.y * q, z: s.z + f.y * d + f.x * q }; }
  cove() {
    const s = this.spawn, f = this.inland, C = this.cliffAt = { q: 25, d: 8.5, len: 30, ang: -.37, s: .72 }, ux = Math.cos(C.ang), uy = Math.sin(C.ang), near = new Float32Array(N * N);
    this.each(s, 62, i => { if (this.trailMask[i] > .15) for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const m = ss(4.5, 2, Math.hypot(a, b)), k = i + b * N + a; if (m > near[k]) near[k] = m; } });
    this.each(s, 60, i => {
      const x = i % N - 260 - s.x, z = Math.floor(i / N) - 260 - s.z, d = x * f.x + z * f.y, q = -x * f.y + z * f.x, w = noise(q * .11, 4.2, this.seed + 6), fr = 1 - near[i];
      // one clean run of sand from the berm down into the water, scalloped by the swash
      const y = 1.42 + d * (d < 0 ? .088 : .03) + w * .16 * ss(2, -10, d) + noise(q * .16, d * .16, this.seed + 7) * .10 * ss(-13, 2, d), k = ss(46, 34, Math.abs(q)) * ss(9, 3, d) * ss(-30, -20, d); this.h[i] = lerp(this.h[i], y, k * (d > -2 ? fr : 1));
      // a shelf behind the cliff face, open sand in front of it
      const t = (q - C.q) * ux + (d - C.d) * uy, m = -((q - C.q) * -uy + (d - C.d) * ux), e = ss(C.len / 2 + 5, C.len / 2 - 3, Math.abs(t)) * fr; if (e <= 0) return;
      if (m > -3.4) this.h[i] = lerp(this.h[i], Math.min(this.h[i], 1.55 + noise(q * .2, d * .2, 3) * .12), e * ss(9, 4, m)); else this.h[i] = lerp(this.h[i], Math.max(this.h[i], 7.6 + noise(q * .13, d * .13, 9) * .5), e * ss(-3.4, -5, m) * ss(-15, -8, m));
    });
  }
  coastR(a) { let k = 1; for (const [n, p, m] of this.har) k += Math.sin(a * n + p) * m; return this.L.R * k; }
  base(x, z) {
    const L = this.L, s = this.seed, a = Math.atan2(z, x), r = Math.hypot(x, z), d = this.coastR(a) - r + fbm(x * .03, z * .03, 3, s) * 9;
    if (d < 0) { const q = -d; let y = -q * L.slope * (1 + .5 * ss(0, 10, q)); y = Math.max(y, -4.2 - (q - 40) * .11); if (L.lagoon) y = Math.max(y, lerp(-2.6, -99, ss(58, 84, q)) + fbm(x * .06, z * .06, 3, s + 9) * 1.4); y += fbm(x * .05, z * .05, 4, s + 3) * 1.1 * ss(6, 40, q); return Math.max(y, -21); }
    const bw = L.beach * (1 + .55 * noise(a * 2.2, 3.3, s + 5)); let y = 2.3 * (1 - Math.exp(-d / 17)) + d * .012 + fbm(x * .07, z * .07, 3, s + 20) * .28 * ss(3, 16, d);
    const inl = ss(bw * .75, bw + 78, d); const wx = x + fbm(x * .013, z * .013, 3, s + 51) * 34, wz = z + fbm(x * .013 + 9, z * .013, 3, s + 52) * 34; const rg = ridge(wx * .0105 + 7, wz * .0105, 5, s + 40); let hill = (.32 + .68 * rg) * L.H * inl; hill += fbm(x * .03, z * .03, 5, s + 60) * L.H * .30 * inl;
    // a spine of steep jungle peaks rises behind the beach forest
    const M = L.peak ?? (L.volcano || L.H < 10 ? 0 : 36 + L.H * 1.5), up = ss(bw + 14, bw + 74, d); if (M) { hill += M * up * Math.pow(clamp(rg * 1.18 + .12, 0, 1.25), 1.5); }
    if (M || L.volcano) { const q = hill / 9 + fbm(x * .02, z * .02, 3, s + 77) * 1.6, f = q - Math.floor(q), t = (Math.floor(q) + ss(.22, .78, f) - q) * 9; hill += t * .55 * up * ss(-.1, .35, noise(x * .024, z * .024, s + 78)); } // broken bands of cliff
    y += Math.max(hill, 0) * (1 - L.flat);
    if (L.cliff) { const m = ss(-.15, .35, Math.sin(a - Math.PI / 2 - Math.PI) + noise(a * 3, 1, s + 8) * .4); y += L.cliff * m * ss(bw * .35, bw * .35 + 9, d) * (.8 + .4 * noise(x * .03, z * .03, s + 70)); }
    if (L.volcano) { const c = r / (L.R * .62), cone = L.volcano * Math.pow(Math.max(0, 1 - c), 1.35); y += cone * (1 + .16 * ridge(x * .03, z * .03, 4, s + 80)) - ss(17, 5, r) * L.volcano * .33; }
    return y;
  }
  erode(r) { // rain cuts gullies and drops sediment fans: the detail that makes hills read as mountains
    const h = this.h, B = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const w = Math.max(0, 2.3 - Math.hypot(i, j)); if (w) B.push([j * N + i, w]); } const bs = B.reduce((a, b) => a + b[1], 0); for (const b of B) b[1] /= bs;
    const RR = this.L.R * 1.15;
    for (let n = 0; n < 52000; n++) { const a = r() * 6.2832, q = Math.sqrt(r()) * RR; let x = 260 + Math.cos(a) * q, z = 260 + Math.sin(a) * q, dx = 0, dz = 0, v = 1, w = 1, sed = 0;
      for (let k = 0; k < 46; k++) { const i = x | 0, j = z | 0; if (i < 3 || j < 3 || i > N - 5 || j > N - 5) break; const u = x - i, t = z - j, c = j * N + i, a0 = h[c], a1 = h[c + 1], a2 = h[c + N], a3 = h[c + N + 1], y = (a0 * (1 - u) + a1 * u) * (1 - t) + (a2 * (1 - u) + a3 * u) * t; if (y < 2.2) break;
        const gx = (a1 - a0) * (1 - t) + (a3 - a2) * t, gz = (a2 - a0) * (1 - u) + (a3 - a1) * u; dx = dx * .18 - gx * .82; dz = dz * .18 - gz * .82; const l = Math.hypot(dx, dz); if (l < 1e-4) break; dx /= l; dz /= l; x += dx; z += dz;
        const y2 = this.height(x - 260, z - 260), dh = y2 - y, cap = Math.max(-dh, .012) * v * w * 5; if (dh > 0 || sed > cap) { const m = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .3; sed -= m; h[c] += m * (1 - u) * (1 - t); h[c + 1] += m * u * (1 - t); h[c + N] += m * (1 - u) * t; h[c + N + 1] += m * u * t; } else { const m = Math.min((cap - sed) * .32, -dh); sed += m; for (const [o, k2] of B) h[c + o] -= m * k2; } v = Math.sqrt(Math.max(0, v * v - dh * 2)); if (v > 4) v = 4; w *= .975; } }
  }
  settle(L, m, n) { // scree: no step steeper than m per metre survives, over the whole island or just the trail cells listed
    const h = this.h, d = [1, N, N + 1, N - 1], lim = [m, m, m * 1.414, m * 1.414], K = L ? L.length : N * N - 2 * N - 2; for (let k = 0; k < n; k++) { let c = 0; for (let q = 0; q < K; q++) { const i = L ? L[q] : q + N + 1; for (let j = 0; j < 4; j++) { const o = i + d[j]; if (L && this.trailMask[o] <= .3) continue; const e = h[i] - h[o]; if (e > lim[j]) { const u = (e - lim[j]) * .3; h[i] -= u; h[o] += u; c = 1; } else if (e < -lim[j]) { const u = (-e - lim[j]) * .3; h[i] += u; h[o] -= u; c = 1; } } } if (!c) break; }
  }
  falls(s) { // a horseshoe of cliff behind the spring, on the side no trail uses, with water coming over its lip
    let best = -1e9, A = 0; const y0 = this.height(s.x, s.z); for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283; let v = 0; for (let d = 6; d < 34; d += 2) for (const o of [-.55, -.25, 0, .25, .55]) { const x = s.x + Math.cos(a + o) * d, z = s.z + Math.sin(a + o) * d, h = this.height(x, z); v += Math.min(14, h - y0) - 60 * this.path(x, z) * (Math.abs(o) < .5 ? 1 : .5) - (h < 2 ? 12 : 0); for (const k in this.pois) if (k !== 'spring' && Math.hypot(this.pois[k].x - x, this.pois[k].z - z) < 12) v -= 60; } { const c = this.pois.camp, l = Math.hypot(c.x - s.x, c.z - s.z) || 1; v -= (Math.cos(a) * (c.x - s.x) + Math.sin(a) * (c.z - s.z)) / l * 260; } if (v > best) { best = v; A = a; } } if (best < -900) return;
    const near = new Float32Array(N * N); this.each(s, 48, i => { if (this.trailMask[i] > .15) for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const q = i + b * N + a, m = ss(6.5, 2.5, Math.hypot(a, b)); if (q >= 0 && q < N * N && m > near[q]) near[q] = m; } }); const H = 11 + this.r() * 3, ca = Math.cos(A), sa = Math.sin(A); this.each(s, 46, (i, d) => { const x = i % N - 260 - s.x, z = Math.floor(i / N) - 260 - s.z, c = (x * ca + z * sa) / Math.max(d, .1), w = noise(x * .21, z * .21, 77) * 1.6, l = x * -sa + z * ca, k = ss(.12, .72, c + w * .07) * (1 - near[i]); if (k <= 0) return; const lip = 7.4 + w - Math.exp(-l * l / 5) * .9; const t = y0 + (ss(lip, lip + 1.7, d) * H * .72 + ss(lip + 2.4, lip + 5, d) * H * .28) * (1 - ss(15, 44, d)) + w * .4 * ss(9, 12, d); if (d > 5.6) this.h[i] = Math.max(this.h[i], this.h[i] + (t - this.h[i]) * k); });
    this.fall = { x: s.x, z: s.z, a: A, y0, H };
  }
  valley() { // hills lean back from the paths, so routes run through ravines instead of trenches
    const D = new Float32Array(N * N).fill(1e9); const put = (x, z, y, rr) => this.each({ x, z }, 42, (i, d) => { const e = Math.max(0, d - rr), v = y + .8 + e * .62 + e * e * .014; if (v < D[i]) D[i] = v; });
    for (const t of this.trails || []) for (let i = 0; i < t.length; i += 2) put(t[i][0], t[i][1], t[i][2], 3); for (const p of Object.values(this.pois)) if (p.flat) put(p.x, p.z, p.y, p.r * 1.3);
    for (let i = 0; i < N * N; i++) { if (D[i] > 1e8 || this.h[i] < D[i]) continue; const x = i % N, z = Math.floor(i / N), k = 1 + .35 * fbm(x * .06, z * .06, 4, this.seed + 95); const lim = D[i] + Math.max(0, D[i] - 2) * (k - 1); if (this.h[i] > lim) this.h[i] = lim + (this.h[i] - lim) * .12; }
  }
  each(p, R, f) { const a = Math.floor(p.x + 260 - R), b = Math.floor(p.z + 260 - R); for (let j = Math.max(0, b); j <= b + 2 * R + 1 && j < N; j++) for (let i = Math.max(0, a); i <= a + 2 * R + 1 && i < N; i++) { const d = Math.hypot(i - 260 - p.x, j - 260 - p.z); if (d <= R) f(j * N + i, d); } }
  flat(p, R, off = 0) { const c0 = this.pois.camp, y = Math.min(Math.max(1.7, this.height(p.x, p.z) + off), c0 ? Math.min(p.top || 24, 2.6 + Math.hypot(p.x - c0.x, p.z - c0.z) * .36) : 5); this.each(p, R * 1.9, (i, d) => { this.h[i] = lerp(this.h[i], y, ss(R * 1.9, R * .85, d)); }); return { x: p.x, z: p.z, y, r: R, flat: 1 }; }
  beachAt(a, y) { const c = Math.cos(a), s = Math.sin(a); for (let r = 255; r > 5; r -= .5) if (this.height(c * r, s * r) > y) return { x: c * r, z: s * r, a }; return { x: 0, z: 0, a }; }
  along(p, d, m, side = 0) { return { x: p.x + d.x * m - d.y * side, z: p.z + d.y * m + d.x * side }; }
  poi(p) { // {a: angle offset from spawn, d: metres inland (negative = offshore)} or {peak:1}
    if (p.peak) { let b = -1, k = 0; const c = this.pois.camp; for (let i = 0; i < N * N; i++) { const h = this.h[i]; if (h > b && h < 6 + Math.hypot(i % N - 260 - c.x, Math.floor(i / N) - 260 - c.z) * .36) { b = h; k = i; } } return this.flat({ x: k % N - 260, z: Math.floor(k / N) - 260, top: 99 }, p.r || 7, -.4); }
    const a = this.a0 + p.a, b = this.beachAt(a, .9), q = { x: b.x - Math.cos(a) * p.d, z: b.z - Math.sin(a) * p.d, a }; if (p.d < 12 || p.sea) return { ...q, y: this.height(q.x, q.z), r: p.r || 5 }; return this.flat(q, p.r || 6);
  }
  trail(a, b) {
    const D = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(2, Math.ceil(D / 1.5)), px = -(b.z - a.z) / D, pz = (b.x - a.x) / D, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * Math.PI) * noise(t * D * .035, a.x * .1, this.seed + 90) * D * .16; const x = lerp(a.x, b.x, t) + px * w, z = lerp(a.z, b.z, t) + pz * w; pts.push([x, z, this.height(x, z)]); }
    pts[0][2] = this.height(a.x, a.z); pts[n][2] = this.height(b.x, b.z); const mx = 1.5 * .5;
    for (let k = 0; k < 40; k++) { for (let i = 1; i < n; i++) pts[i][2] = Math.max(.7, pts[i][2] * .4 + (pts[i - 1][2] + pts[i + 1][2]) * .3); }
    for (let k = 0; k < 400; k++) { let c = 0; for (let i = 1; i <= n; i++) { const e = pts[i][2] - pts[i - 1][2]; if (Math.abs(e) > mx) { const o = (Math.abs(e) - mx) * .5 * Math.sign(e); if (i < n) pts[i][2] -= o; if (i > 1) pts[i - 1][2] += o; c = 1; } } if (!c) break; }
    const W = new Map(); for (const [x, z, y] of pts) this.each({ x, z }, 5.2, (i, d) => { const w = ss(5.2, 1.7, d), o = W.get(i); if (!o) W.set(i, [w * w, w * w * y, w]); else { o[0] += w * w; o[1] += w * w * y; o[2] = Math.max(o[2], w); } });
    for (const [i, [w, y, m]] of W) { if (w < 1e-4) continue; this.h[i] = lerp(this.h[i], y / w, m); this.trailMask[i] = Math.max(this.trailMask[i], ss(.55, 1, m)); }
    (this.trails || (this.trails = [])).push(pts);
  }
  height(x, z) { x += 260; z += 260; if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1) return -22; const i = x | 0, j = z | 0, u = x - i, v = z - j, h = this.h, k = j * N + i; if (this.drawn) return u + v <= 1 ? h[k] + u * (h[k + 1] - h[k]) + v * (h[k + N] - h[k]) : h[k + N + 1] + (1 - u) * (h[k + N] - h[k + N + 1]) + (1 - v) * (h[k + 1] - h[k + N + 1]); return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v; }
  normal(x, z, e = 1) { return new THREE.Vector3(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  forest(x, z) { const i = clamp(Math.round(z + 260), 0, N - 1) * N + clamp(Math.round(x + 260), 0, N - 1); return this.ctl[i * 4] / 255; }
  path(x, z) { const i = clamp(Math.round(z + 260), 0, N - 1) * N + clamp(Math.round(x + 260), 0, N - 1); return this.trailMask[i]; }
  control() {
    const f = this.spec.forest ?? .6, clr = Object.values(this.pois).filter(p => p.flat);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i - 260, z = j - 260, y = this.h[k]; if (y < -1) continue; const sl = Math.hypot(this.h[Math.min(k + 1, N * N - 1)] - y, this.h[Math.min(k + N, N * N - 1)] - y);
      let d = ss(1.9, 4.2, y + noise(x * .09, z * .09, this.seed + 33) * .9) * clamp(f * 1.35 + fbm(x * .022, z * .022, 3, this.seed + 31) * 1.5, 0, 1) * ss(2.3, 1.35, sl); if (this.L.volcano) d *= ss(this.L.volcano * .62, this.L.volcano * .3, y);
      for (const p of clr) d *= ss(p.r * .8, p.r * 1.5, Math.hypot(x - p.x, z - p.z)); d *= 1 - this.trailMask[k]; this.ctl[k * 4] = d * 255; this.ctl[k * 4 + 1] = this.trailMask[k] * 255;
      const pd = this.pond ? Math.hypot(x - this.pond.x, z - this.pond.z) : 99; this.ctl[k * 4 + 2] = 255 * Math.max(ss(9.5, 5, pd), (this.spec.mud || 0) * ss(3.4, 1.2, y) * ss(.35, .9, y)); this.ctl[k * 4 + 3] = 255;
    }
  }
  tex() {
    const hf = new Uint16Array(N * N); for (let i = 0; i < N * N; i++) hf[i] = THREE.DataUtils.toHalfFloat(this.h[i]);
    const t = this.hTex = new THREE.DataTexture(hf, N, N, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const c = this.cTex = new THREE.DataTexture(this.ctl, N, N, THREE.RGBAFormat); c.minFilter = c.magFilter = THREE.LinearFilter; c.needsUpdate = true;
    U.uHeight.value = t; U.uHSize.value = N;
    const h = this.h, nr = new Uint8Array(N * N * 4), at = (i, j) => h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = at(i - 1, j) - at(i + 1, j), z = at(i, j - 1) - at(i, j + 1), l = 1 / Math.hypot(x, 2, z), k = (j * N + i) * 4; let o = 0; for (const [a, b] of [[7, 0], [-7, 0], [0, 7], [0, -7], [16, 0], [-16, 0], [0, 16], [0, -16]]) o += clamp((at(i + a, j + b) - h[j * N + i]) / (Math.abs(a + b)) * .8, 0, 1); nr[k] = 127.5 + x * l * 127; nr[k + 1] = 127.5 + z * l * 127; nr[k + 2] = 255 * (1 - o / 8 * .85); nr[k + 3] = 255; }
    const q = this.nTex = new THREE.DataTexture(nr, N, N, THREE.RGBAFormat); q.minFilter = THREE.LinearMipmapLinearFilter; q.magFilter = THREE.LinearFilter; q.generateMipmaps = true; q.anisotropy = 4; q.needsUpdate = true;
  }
  build(assets) {
    const g = this.group = new THREE.Group(), mat = this.material(assets), T = 40, h = this.h; this.tiles = [];
    const nrm = new Float32Array(N * N * 3); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = h[j * N + Math.max(0, i - 1)], b = h[j * N + Math.min(N - 1, i + 1)], c = h[Math.max(0, j - 1) * N + i], d = h[Math.min(N - 1, j + 1) * N + i], x = a - b, z = c - d, l = 1 / Math.hypot(x, 2, z), k = (j * N + i) * 3; nrm[k] = x * l; nrm[k + 1] = 2 * l; nrm[k + 2] = z * l; }
    const mk = (oi, oj, st) => {
      const n = T / st, w = n + 3, P = new Float32Array(w * w * 3), M = new Float32Array(w * w * 3), I = []; let mxh = -99;
      for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) { const ga = clamp(a - 1, 0, n), gb = clamp(b - 1, 0, n), i = oi + ga * st, j = oj + gb * st, k = j * N + i, q = (b * w + a) * 3, sk = a === 0 || b === 0 || a === w - 1 || b === w - 1; P[q] = i - 260; P[q + 1] = h[k] - (sk ? 1.2 * st : 0); P[q + 2] = j - 260; M[q] = nrm[k * 3]; M[q + 1] = nrm[k * 3 + 1]; M[q + 2] = nrm[k * 3 + 2]; if (!sk) mxh = Math.max(mxh, h[k]); }
      for (let b = 0; b < w - 1; b++) for (let a = 0; a < w - 1; a++) { const k = b * w + a; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(P, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(M, 3)); ge.setIndex(I); ge.computeBoundingSphere(); return [ge, mxh];
    };
    for (let oj = 0; oj < N - 1; oj += T) for (let oi = 0; oi < N - 1; oi += T) { const [a, mx] = mk(oi, oj, 1); if (mx < -20.5) { a.dispose(); continue; } const ms = [a, mk(oi, oj, 2)[0], mk(oi, oj, 4)[0]].map(q => { const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.castShadow = mx > 5; m.visible = false; g.add(m); return m; }); this.tiles.push({ x: oi - 260 + T / 2, z: oj - 260 + T / 2, ms, hi: mx > 4 }); }
    g.add(this.far()); this.drawn = 1; return g; // from here on, the ground he stands on is the very triangles on screen
  }
  far() { // the rest of the chain: hazy peaks on the horizon that you will be sailing to
    const r = rng(this.seed * 3 + 5), g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); m.onBeforeCompile = S => lit(S);
    const n = 5; for (let k = 0; k < n; k++) { const a = this.a0 + Math.PI + (k - (n - 1) / 2) * .82 + (r() - .5) * .4, d = 900 + r() * 1100, R = 170 + r() * 230, H = 90 + r() * 170, W = 72, P = [], C = [], I = [], s = Math.floor(r() * 999), sx = 1 + r() * .9; if (Math.abs(((a - this.a0 + 9.42) % 6.283) - 3.14) > 2.75 && d < 1200) continue;
      for (let j = 0; j <= W; j++) for (let i = 0; i <= W; i++) { const u = i / W * 2 - 1, v = j / W * 2 - 1, q = Math.hypot(u, v), e = 1 - q + fbm(u * 1.8, v * 1.8, 3, s) * .35, rg = ridge(u * 1.7 + 5, v * 1.7, 5, s + 9), y = e < 0 ? -12 : ss(0, .16, e) * 5 + H * Math.pow(ss(.05, .85, e), 1.25) * (.25 + 1.1 * Math.pow(rg, 1.4)); P.push(u * R * sx, y, v * R); const f = fbm(u * 14, v * 14, 3, s + 20), rock = ss(.75, 1.05, rg + f * .35) * .6; const c = y < 4 ? [.42, .36, .25] : [.045 + f * .02 + rock * .14, .085 + f * .035 + rock * .11, .03 + f * .01 + rock * .09]; C.push(...c); }
      for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const q = j * (W + 1) + i; I.push(q, q + W + 1, q + 1, q + 1, q + W + 1, q + W + 2); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); ge.setIndex(I); ge.computeVertexNormals(); const o = new THREE.Mesh(ge, m); o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.add(o); }
    return g;
  }
  lod(p) { for (const t of this.tiles) { const d = Math.hypot(t.x - p.x, t.z - p.z), k = d < 72 ? 0 : d < (t.hi ? 230 : 120) ? 1 : 2; t.ms.forEach((m, i) => m.visible = i === k); } }
  material(A) {
    const s = this.spec.look || {}, col = c => ({ value: new THREE.Vector3(...(c || [1, 1, 1])) });
    const un = this.un = { tA: { value: A.terA }, tN: { value: A.terN }, tCtl: { value: this.cTex }, tNr: { value: this.nTex }, tG: { value: grains() }, uSand: col((s.sand || [1, 1, 1]).map((v, i) => v * [1.08, 1.06, 1.02][i] * (s.sandL === 8 ? .105 : 1))), uGround: col(s.ground), uRock: col(s.rock), uGrassC: col(s.grass), uBed: col(s.bed), uLay: { value: new THREE.Vector4(s.groundL ?? 2, s.grassL ?? 3, s.rockL ?? 5, s.sandL === 8 ? 0 : s.sandL ?? 0) }, uFx: U.uFx, uTime: U.uTime, uWet: U.uWet, uHS: { value: N }, uDry: { value: s.dry || 0 } };
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = S => {
      lit(S); Object.assign(S.uniforms, un); S.uniforms.uLeg = U.uLeg;
      S.vertexShader = S.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position;vWn=normal;');
      S.fragmentShader = S.fragmentShader.replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        #define LEGSH
        // Jack's own legs, traced exactly: sharp where the foot touches, softer further off, whatever the shadow map can afford
        uniform vec3 uLeg[8];float capSh(vec3 o,vec3 d,vec3 a,vec3 b,float r){vec3 ba=b-a,oa=o-a;float od=dot(oa,d),db=dot(d,ba),bb=dot(ba,ba),ob=dot(oa,ba),k=max(bb-db*db,1e-5);float t=max((db*ob-od*bb)/k,0.),s=clamp((ob-od*db)/k,0.,1.);t=max(dot(a+ba*s-o,d),0.);float w=.010+.030*t;return smoothstep(-w,w,length(a+ba*s-o-d*t)-r);}
        float legSh(vec3 p,vec3 d){vec2 q=p.xz-uLeg[1].xz;if(dot(q,q)>12.)return 1.;float s=1.;for(int i=0;i<8;i+=4){s*=capSh(p,d,uLeg[i],uLeg[i+1],.036)*capSh(p,d,uLeg[i+1],uLeg[i+2],.058)*capSh(p,d,uLeg[i+2],uLeg[i+3],.082);}return s;}
        uniform sampler2DArray tA,tN;uniform sampler2D tCtl,tNr,uFx,tG;uniform vec3 uSand,uGround,uRock,uGrassC,uBed;uniform vec4 uLay;uniform float uTime,uWet,uHS,uDry;varying vec3 vWp,vWn;vec3 gN;float gR;
        float gK,gF,gW;
        // one scanned material: two offset samples hide the tiling, scanned height lets materials interlock
        // Every sample keeps a fixed world scale; only the blend between the close and the far one depends on distance, so nothing slides
        void lay(inout vec3 c,inout vec3 n,vec2 uv,float l,float w,vec3 tint){if(w<.012)return;vec2 u1=uv,u2=mat2(.8,.6,-.6,.8)*uv*.77+.37,u3=mat2(.6,-.8,.8,.6)*uv*.19+.61;
          vec4 a=texture(tA,vec3(u1,l));vec4 b=texture(tA,vec3(u2,l));float k=smoothstep(-.12,.12,gK+(b.a-a.a)*.35);vec4 m=mix(a,b,k);
          vec3 q=texture(tN,vec3(k<.5?u1:u2,l)).rgb*2.-1.;if(k>.5)q.xy=mat2(.8,-.6,.6,.8)*q.xy;
          if(gF>.01){vec4 e=texture(tA,vec3(u3,l));vec3 f=texture(tN,vec3(u3,l)).rgb*2.-1.;f.xy=mat2(.6,.8,-.8,.6)*f.xy;m=mix(m,vec4(m.rgb*.35+e.rgb*.65,e.a),gF);q=mix(q,f,gF*.7);}
          w=w*w*exp((m.a-.5)*7.*(1.-w*w));c+=m.rgb*m.rgb*tint*w*(.62+.62*m.a);n+=vec3(q.xy,q.z*.5+.5)*w;gW+=w;}
        // open sand: smooth wind-worked relief a hand to a stride across, and on top of it real millimetre grains that only show up close
        void beach(inout vec3 c,inout vec3 n,vec2 p,float w,float cd,float n1,float n2,float n3){vec2 a=p*.3125,b=mat2(.985,.174,-.174,.985)*p*.247+vec2(.37,.61);float k=smoothstep(-.35,.35,gK);vec4 ca=texture(tA,vec3(a,0.)),cb=texture(tA,vec3(b,0.));vec3 na=texture(tN,vec3(a,0.)).rgb*2.-1.,nb=texture(tN,vec3(b,0.)).rgb*2.-1.;vec4 m=mix(ca,cb,k);vec3 q=mix(na,nb,k);
          float f=smoothstep(55.,14.,cd);q.xy*=(.35+.65*f)*mix(.30,.85,smoothstep(.55,1.5,vWp.y+(n2-.5)*.7));vec3 col=mix(m.rgb*m.rgb,vec3(.62,.505,.36),.45)*vec3(1.02,1.,1.03)*uSand*(.90+.22*m.a);
          float g1=smoothstep(11.,2.,cd);if(g1>.01){vec4 s1=texture2D(tG,p*3.7),s2=texture2D(tG,mat2(.76,.65,-.65,.76)*p*2.3+.41);float cl=mix(s1.b,s2.b,.35)-.575;q.xy+=((s1.rg-.5)*.95+(s2.rg-.5)*.45)*g1;col*=1.+cl*1.05*g1;col*=mix(1.,.80+.36*s1.a,.6*g1);
            float sh=step(.90,s2.b)*smoothstep(.5,.62,n3);col=mix(col,uSand*vec3(.86,.80,.70),sh*.35*g1);}
          // darker heavy grains gather in drifts, dry crests bleach
          col*=mix(vec3(1.05,1.04,1.02),vec3(.90,.87,.83),smoothstep(.40,.68,n2*.6+n1*.4));col*=.95+.10*n3;w=w*w*exp((m.a-.5)*2.*(1.-w*w));c+=col*w;n+=vec3(q.xy*1.1,q.z*.5+.5)*w;gW+=w;}`)
        .replace('#include <map_fragment>', `
        vec4 nt=texture2D(tNr,(vWp.xz+260.5)/uHS);vec2 nq=nt.rg*2.-1.;vec3 wn=normalize(vec3(nq.x,sqrt(max(.02,1.-dot(nq,nq))),nq.y));{vec3 fg=normalize(cross(dFdx(vWp),dFdy(vWp)));float fy=abs(fg.y);wn=normalize(mix(wn,vec3(fg.x*sign(fg.y),fy,fg.z*sign(fg.y)),smoothstep(.72,.52,fy)));}vec4 ct=texture2D(tCtl,(vWp.xz+260.5)/uHS);vec2 p=vWp.xz;vec3 mac=texture2D(uFx,p*.013).rgb;float n1=mac.g,n2=texture2D(uFx,p*.061).g,n3=texture2D(uFx,p*.27).g;float y=vWp.y+(n2-.5)*1.9+(n3-.5)*.8;float cd=length(vWp-cameraPosition);gF=smoothstep(12.,60.,cd);gK=(texture2D(uFx,p*.043+.3).g-.5)*1.6;gW=1e-5;
        float strata=texture2D(uFx,vec2(vWp.y*.09+n2*.5,n1*2.)).g;float rock=smoothstep(.74,.60,wn.y+(n3-.5)*.2+(n2-.5)*.22+(strata-.5)*.16);float sand=1.-smoothstep(1.8,3.3,y);float bed=smoothstep(-1.1,-2.6,y+(n1-.5)*3.)*smoothstep(.42,.58,n1*.5+n2*.5);
        float land=1.-sand;float fo=smoothstep(.10,.5,ct.r+(n2-.5)*.7+(n3-.5)*.3);float mud=ct.b;float path=smoothstep(.72,1.2,ct.g+(n3-.5)*.7+(n2-.5)*.4)*land;
        float wR=rock*smoothstep(-6.,1.2,vWp.y);float rest=1.-wR;float wB=bed*rest;rest-=wB;float wM=mud*rest;rest-=wM;float wS=sand*rest;float wP=land*rest*path*.92;float wF=land*rest*fo*(1.-path*.85);float wG=max(0.,rest-wS-wP-wF);
        vec3 C=vec3(0.),NN=vec3(0.);vec2 uv=p*.31;
        if(uLay.w>.5)lay(C,NN,uv,uLay.w,wS,uSand);else if(wS>.012)beach(C,NN,p,wS,cd,n1,n2,n3);lay(C,NN,uv*.9,uLay.x,wF,uGround);lay(C,NN,uv*1.1,uLay.y,wG,uGrassC);lay(C,NN,uv*.8,9.,wP,uGround*vec3(1.32,1.12,.86));lay(C,NN,uv*.6,6.,wB,uBed);lay(C,NN,uv*.8,7.,wM,vec3(.8));
        if(wR>.012){vec3 b=pow(abs(wn),vec3(5.));b/=b.x+b.y+b.z;float L=uLay.z;vec3 rc=uRock*mix(vec3(.66,.64,.6),vec3(1.18,1.12,1.02),strata);rc=mix(rc,vec3(.42,.6,.26)*uGrassC,smoothstep(.5,.72,n3*.35+n2*.4+wn.y*.42)*.75*(1.-uDry));if(b.x>.03)lay(C,NN,vWp.zy*vec2(1.,-1.)*.13,L,wR*sqrt(b.x),rc);if(b.y>.03)lay(C,NN,p*.13,L,wR*sqrt(b.y),rc);if(b.z>.03)lay(C,NN,vWp.xy*vec2(1.,-1.)*.13,L,wR*sqrt(b.z),rc);}
        C/=gW;NN/=gW;{float ms=smoothstep(.36,.62,n2*.55+n3*.35+n1*.25)*wF;C=mix(C,uGrassC*vec3(.115,.15,.05)*(.55+1.2*dot(C,vec3(.33))*3.),ms*.72);C*=1.+.3*wF;}{float so=1.-wS*(1.-step(.5,uLay.w));C*=mix(1.,.80,wS);C*=mix(.90+.18*n1,.62+.76*n1,so);C*=mix(vec3(1.),mix(vec3(1.06,1.,.92),vec3(.94,1.,1.02),n2),so);}C=mix(C,C*vec3(1.25,1.12,.8),uDry*n2*(1.-rock));
        float bs=wS*(1.-step(.5,uLay.w));if(cd<17.&&bs<.6){float nk=smoothstep(17.,5.,cd)*(1.-bs);float L=wS>.5?uLay.w:wP>.45?9.:wF>.5?uLay.x:wR>.5?uLay.z:uLay.y;vec2 u4=mat2(.28,.96,-.96,.28)*uv*4.3;vec4 mi=texture(tA,vec3(u4,L));vec2 mn=texture(tN,vec3(u4,L)).rg*2.-1.;NN.xy+=mn*.75*nk*(1.-wR*.6);C*=mix(1.,.52+.98*mi.a,.6*nk);}
        {float e=.11,h0=texture2D(uFx,p*.47).g,hx=texture2D(uFx,(p+vec2(e,0.))*.47).g,hz=texture2D(uFx,(p+vec2(0.,e))*.47).g;float a=(1.-gF)*(1.-wR)*(1.-bs);NN.xy-=vec2(hx-h0,hz-h0)*vec2(3.4)*a;C*=mix(1.,.72+.56*h0,a*.8);}
        // wind-blown sand ripples and wave-wet shoreline
        if(cd<8.&&bs<.99){float g=smoothstep(8.,2.,cd)*(1.-bs)*(1.-wR*.5);vec4 s1=texture2D(tG,p*2.9);NN.xy+=(s1.rg-.5)*.55*g;C*=1.+(s1.b-.575)*.55*g;} // soil and leaf litter carry grit too
        float swash=.42+.13*sin(uTime*.55+vWp.x*.03)+(n2-.5)*.45;float wet=max(smoothstep(swash+.85,swash-.35,vWp.y),uWet*.75);wet=max(wet,mud*.7);C*=mix(1.,.46,wet);
        gR=clamp(mix(NN.z,.16+n3*.16,wet*.88),.06,1.);NN.xy*=mix(1.15,.4,wet);
        C*=mix(1.,.8,ct.r*.8)*mix(.6,1.,nt.b);// canopy and valley occlusion
        diffuseColor.rgb=C;vec3 T=normalize(cross(wn,vec3(0.,0.,1.))),B=cross(wn,T);gN=normalize(wn+T*NN.x+B*NN.y);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
    };
    return m;
  }
  dispose() { this.group?.traverse(o => o.geometry?.dispose()); this.hTex.dispose(); this.cTex.dispose(); this.nTex.dispose(); }
}
