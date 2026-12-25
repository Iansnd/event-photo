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

export class Island {
  constructor(spec) {
    this.spec = spec; const L = this.L = { R: 120, H: 26, beach: 20, lobes: .16, cliff: 0, volcano: 0, flat: 0, slope: .062, ...spec.land }; this.seed = spec.seed; const r = rng(spec.seed);
    this.har = Array.from({ length: 6 }, (_, i) => [i + 2, r() * 6.28, L.lobes * (r() * .8 + .3) / (i * .55 + 1)]);
    this.h = new Float32Array(N * N); this.ctl = new Uint8Array(N * N * 4); this.trailMask = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.h[j * N + i] = this.base(i - 260, j - 260);
    this.pois = {}; this.r = r;
    // the player lands on the south beach (+z); the wreck lies offshore from there
    const a0 = Math.PI / 2 + (spec.spawnA || 0); this.a0 = a0; const sp = this.beachAt(a0, 1.15); this.spawn = sp; this.pois.spawn = sp;
    this.inland = new THREE.Vector2(-Math.cos(a0), -Math.sin(a0));
    this.pois.camp = this.flat(this.along(sp, this.inland, L.beach + 13, 9), 9);
    const sa = a0 + (spec.springA ?? 1.9), sr = L.R * (spec.springR ?? .42); let s = { x: Math.cos(sa) * sr, z: Math.sin(sa) * sr }; if (!spec.noSpring) { s = this.flat(s, 9, -.2); this.pond = { x: s.x, z: s.z, r: 5.6, y: 0 }; this.pois.spring = s; }
    for (const [k, p] of Object.entries(spec.pois || {})) this.pois[k] = this.poi(p);
    // trails keep every objective reachable on foot
    const c = this.pois.camp; this.trail(sp, c); if (!spec.noSpring) this.trail(c, s);
    for (const [k, p] of Object.entries(spec.pois || {})) if (!p.sea && !p.noTrail) this.trail(p.from ? this.pois[p.from] : c, this.pois[k]);
    if (this.pond) { const y = this.height(s.x, s.z); this.pond.y = y - .28; this.each(s, 9, (i, d) => { this.h[i] = Math.min(this.h[i], y - 1.25 * ss(6.6, 2.2, d)); }); }
    if (spec.wreck) { // scour a berth in the seabed so the hull rests on the bottom with its broken end facing the beach
      const o = { x: Math.cos(a0), z: Math.sin(a0) }, D = spec.wreck.d || 74, w = this.wreckAt = { x: sp.x + o.x * D, z: sp.z + o.z * D, yaw: Math.atan2(o.z, -o.x) }, c = Math.cos(w.yaw), q = Math.sin(w.yaw);
      this.each(w, 75, i => { const X = i % N - 260 - w.x, Z = Math.floor(i / N) - 260 - w.z, lx = X * c - Z * q, lz = X * q + Z * c, ax = Math.max(0, lx - 26, -lx - 36), az = Math.max(0, Math.abs(lz) - 12), d = Math.hypot(ax * (lx > 0 ? 1.25 : .8), az * .6); const t = -11.6 + fbm(X * .08, Z * .08, 3, 5) * .8 + 11 * ss(0, 24, d) * (lx > 0 ? 1 : .6); this.h[i] = lerp(Math.min(this.h[i], t), this.h[i], ss(12, 26, d)); });
    }
    for (const k in this.pois) this.pois[k].y = this.height(this.pois[k].x, this.pois[k].z);
    this.control(); this.tex();
  }
  coastR(a) { let k = 1; for (const [n, p, m] of this.har) k += Math.sin(a * n + p) * m; return this.L.R * k; }
  base(x, z) {
    const L = this.L, s = this.seed, a = Math.atan2(z, x), r = Math.hypot(x, z), d = this.coastR(a) - r + fbm(x * .03, z * .03, 3, s) * 9;
    if (d < 0) { const q = -d; let y = -q * L.slope * (1 + .5 * ss(0, 10, q)); y = Math.max(y, -4.2 - (q - 40) * .11); if (L.lagoon) y = Math.max(y, lerp(-2.6, -99, ss(58, 84, q)) + fbm(x * .06, z * .06, 3, s + 9) * 1.4); y += fbm(x * .05, z * .05, 4, s + 3) * 1.1 * ss(6, 40, q); return Math.max(y, -21); }
    const bw = L.beach * (1 + .55 * noise(a * 2.2, 3.3, s + 5)); let y = 2.3 * (1 - Math.exp(-d / 17)) + d * .012 + fbm(x * .07, z * .07, 3, s + 20) * .28 * ss(3, 16, d);
    const inl = ss(bw * .75, bw + 78, d); let hill = (.32 + .68 * ridge(x * .0105 + 7, z * .0105, 5, s + 40)) * L.H * inl; hill += fbm(x * .03, z * .03, 5, s + 60) * L.H * .30 * inl; y += Math.max(hill, 0) * (1 - L.flat);
    if (L.cliff) { const m = ss(-.15, .35, Math.sin(a - Math.PI / 2 - Math.PI) + noise(a * 3, 1, s + 8) * .4); y += L.cliff * m * ss(bw * .35, bw * .35 + 9, d) * (.8 + .4 * noise(x * .03, z * .03, s + 70)); }
    if (L.volcano) { const c = r / (L.R * .62), cone = L.volcano * Math.pow(Math.max(0, 1 - c), 1.35); y += cone * (1 + .16 * ridge(x * .03, z * .03, 4, s + 80)) - ss(17, 5, r) * L.volcano * .33; }
    return y;
  }
  each(p, R, f) { const a = Math.floor(p.x + 260 - R), b = Math.floor(p.z + 260 - R); for (let j = Math.max(0, b); j <= b + 2 * R + 1 && j < N; j++) for (let i = Math.max(0, a); i <= a + 2 * R + 1 && i < N; i++) { const d = Math.hypot(i - 260 - p.x, j - 260 - p.z); if (d <= R) f(j * N + i, d); } }
  flat(p, R, off = 0) { const y = Math.max(1.7, this.height(p.x, p.z) + off); this.each(p, R * 1.9, (i, d) => { this.h[i] = lerp(this.h[i], y, ss(R * 1.9, R * .85, d)); }); return { x: p.x, z: p.z, y, r: R, flat: 1 }; }
  beachAt(a, y) { const c = Math.cos(a), s = Math.sin(a); for (let r = 255; r > 5; r -= .5) if (this.height(c * r, s * r) > y) return { x: c * r, z: s * r, a }; return { x: 0, z: 0, a }; }
  along(p, d, m, side = 0) { return { x: p.x + d.x * m - d.y * side, z: p.z + d.y * m + d.x * side }; }
  poi(p) { // {a: angle offset from spawn, d: metres inland (negative = offshore)} or {peak:1}
    if (p.peak) { let b = -1, k = 0; for (let i = 0; i < N * N; i++) if (this.h[i] > b) { b = this.h[i]; k = i; } return this.flat({ x: k % N - 260, z: Math.floor(k / N) - 260 }, p.r || 7, -.4); }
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
  height(x, z) { x += 260; z += 260; if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1) return -22; const i = x | 0, j = z | 0, u = x - i, v = z - j, h = this.h, k = j * N + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v; }
  normal(x, z, e = 1) { return new THREE.Vector3(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  forest(x, z) { const i = clamp(Math.round(z + 260), 0, N - 1) * N + clamp(Math.round(x + 260), 0, N - 1); return this.ctl[i * 4] / 255; }
  path(x, z) { const i = clamp(Math.round(z + 260), 0, N - 1) * N + clamp(Math.round(x + 260), 0, N - 1); return this.trailMask[i]; }
  control() {
    const f = this.spec.forest ?? .6, clr = Object.values(this.pois).filter(p => p.flat);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i - 260, z = j - 260, y = this.h[k]; if (y < -1) continue; const sl = Math.hypot(this.h[Math.min(k + 1, N * N - 1)] - y, this.h[Math.min(k + N, N * N - 1)] - y);
      let d = ss(1.9, 4.2, y + noise(x * .09, z * .09, this.seed + 33) * .9) * clamp(f * 1.35 + fbm(x * .022, z * .022, 3, this.seed + 31) * 1.5, 0, 1) * ss(1.1, .6, sl); if (this.L.volcano) d *= ss(this.L.volcano * .62, this.L.volcano * .3, y);
      for (const p of clr) d *= ss(p.r * .8, p.r * 1.5, Math.hypot(x - p.x, z - p.z)); d *= 1 - this.trailMask[k]; this.ctl[k * 4] = d * 255; this.ctl[k * 4 + 1] = this.trailMask[k] * 255;
      const pd = this.pond ? Math.hypot(x - this.pond.x, z - this.pond.z) : 99; this.ctl[k * 4 + 2] = 255 * Math.max(ss(9.5, 5, pd), (this.spec.mud || 0) * ss(3.4, 1.2, y) * ss(.35, .9, y)); this.ctl[k * 4 + 3] = 255;
    }
  }
  tex() {
    const hf = new Uint16Array(N * N); for (let i = 0; i < N * N; i++) hf[i] = THREE.DataUtils.toHalfFloat(this.h[i]);
    const t = this.hTex = new THREE.DataTexture(hf, N, N, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const c = this.cTex = new THREE.DataTexture(this.ctl, N, N, THREE.RGBAFormat); c.minFilter = c.magFilter = THREE.LinearFilter; c.needsUpdate = true;
    U.uHeight.value = t; U.uHSize.value = N;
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
    for (let oj = 0; oj < N - 1; oj += T) for (let oi = 0; oi < N - 1; oi += T) { const [a, mx] = mk(oi, oj, 1); if (mx < -20.5) { a.dispose(); continue; } const [b] = mk(oi, oj, 4); const m1 = new THREE.Mesh(a, mat), m2 = new THREE.Mesh(b, mat); m1.receiveShadow = m2.receiveShadow = true; m1.castShadow = mx > 5; m2.visible = false; g.add(m1, m2); this.tiles.push({ x: oi - 260 + T / 2, z: oj - 260 + T / 2, m1, m2 }); }
    return g;
  }
  lod(p) { for (const t of this.tiles) { const n = Math.hypot(t.x - p.x, t.z - p.z) < 105; t.m1.visible = n; t.m2.visible = !n; } }
  material(A) {
    const s = this.spec.look || {}, col = c => ({ value: new THREE.Vector3(...(c || [1, 1, 1])) });
    const un = this.un = { tA: { value: A.terA }, tN: { value: A.terN }, tCtl: { value: this.cTex }, uSand: col((s.sand || [1, 1, 1]).map((v, i) => v * [1.08, 1.06, 1.02][i])), uGround: col(s.ground), uRock: col(s.rock), uGrassC: col(s.grass), uBed: col(s.bed), uLay: { value: new THREE.Vector4(s.groundL ?? 2, s.grassL ?? 3, s.rockL ?? 5, s.sandL ?? 0) }, uFx: U.uFx, uTime: U.uTime, uWet: U.uWet, uHS: { value: N }, uDry: { value: s.dry || 0 } };
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = S => {
      lit(S); Object.assign(S.uniforms, un);
      S.vertexShader = S.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position;vWn=normal;');
      S.fragmentShader = S.fragmentShader.replace('#include <common>', `#include <common>
        precision highp sampler2DArray;uniform sampler2DArray tA,tN;uniform sampler2D tCtl,uFx;uniform vec3 uSand,uGround,uRock,uGrassC,uBed;uniform vec4 uLay;uniform float uTime,uWet,uHS,uDry;varying vec3 vWp,vWn;vec3 gN;float gR;
        float gK,gF,gW;
        // one scanned material: two offset samples hide the tiling, scanned height lets materials interlock
        void lay(inout vec3 c,inout vec3 n,vec2 uv,float l,float w,vec3 tint){if(w<.012)return;vec4 a=texture(tA,vec3(uv,l));vec2 u2=mat2(.8,.6,-.6,.8)*uv*mix(.77,.19,gF)+.37;vec4 b=texture(tA,vec3(u2,l));float k=smoothstep(-.12,.12,gK+(b.a-a.a)*.35);a=mix(a,b,k);
          w=w*w*exp((a.a-.5)*7.*(1.-w*w));vec3 q=texture(tN,vec3(k<.5?uv:u2,l)).rgb;if(k>.5){vec2 r=q.rg*2.-1.;q.rg=(mat2(.8,-.6,.6,.8)*r)*.5+.5;}
          c+=a.rgb*a.rgb*tint*w*(.72+.42*a.a);n+=vec3(q.rg*2.-1.,q.b)*w;gW+=w;}`)
        .replace('#include <map_fragment>', `
        vec3 wn=normalize(vWn);vec4 ct=texture2D(tCtl,(vWp.xz+260.5)/uHS);vec2 p=vWp.xz;vec3 mac=texture2D(uFx,p*.013).rgb;float n1=mac.g,n2=texture2D(uFx,p*.061).g,n3=texture2D(uFx,p*.27).g;float y=vWp.y+(n2-.5)*1.9+(n3-.5)*.8;float cd=length(vWp-cameraPosition);gF=smoothstep(14.,70.,cd);gK=mix((texture2D(uFx,p*.043+.3).g-.5)*1.6,.5,gF*.7);gW=1e-5;
        float rock=smoothstep(.86,.70,wn.y+(n3-.5)*.22+(n2-.5)*.1);float sand=1.-smoothstep(1.8,3.3,y);float bed=smoothstep(-1.1,-2.6,y+(n1-.5)*3.)*smoothstep(.42,.58,n1*.5+n2*.5);
        float land=1.-sand;float fo=smoothstep(.10,.5,ct.r+(n2-.5)*.7+(n3-.5)*.3);float mud=ct.b;float path=smoothstep(.35,.95,ct.g+(n3-.5)*.7+(n2-.5)*.4)*land;
        float wR=rock*smoothstep(-6.,1.2,vWp.y);float rest=1.-wR;float wB=bed*rest;rest-=wB;float wM=mud*rest;rest-=wM;float wS=sand*rest;float wP=land*rest*path*.92;float wF=land*rest*fo*(1.-path*.85);float wG=max(0.,rest-wS-wP-wF);
        vec3 C=vec3(0.),NN=vec3(0.);vec2 uv=p*.31;
        lay(C,NN,uv,uLay.w,wS,uSand);lay(C,NN,uv*.9,uLay.x,wF,uGround);lay(C,NN,uv*1.1,uLay.y,wG,uGrassC);lay(C,NN,uv*.8,9.,wP,uGround);lay(C,NN,uv*.6,6.,wB,uBed);lay(C,NN,uv*.8,7.,wM,vec3(.8));
        if(wR>.012){vec3 b=pow(abs(wn),vec3(5.));b/=b.x+b.y+b.z;float L=uLay.z;lay(C,NN,vWp.zy*vec2(1.,-1.)*.13,L,wR*sqrt(b.x),uRock);lay(C,NN,p*.13,L,wR*sqrt(b.y),uRock);lay(C,NN,vWp.xy*vec2(1.,-1.)*.13,L,wR*sqrt(b.z),uRock);}
        C/=gW;NN/=gW;C*=.62+.76*n1;C*=mix(vec3(1.06,1.,.92),vec3(.94,1.,1.02),n2);C=mix(C,C*vec3(1.25,1.12,.8),uDry*n2*(1.-rock));
        // wind-blown sand ripples and wave-wet shoreline
        float rx=(p.x*.8+p.y*.6)*2.4+n1*30.+n2*9.;float rip=(sin(rx)+.35*sin(rx*2.13+1.))*wS*smoothstep(.7,.1,abs(vWp.y-1.4)*.5)*smoothstep(.35,.6,n2)*(1.-gF);NN.x+=rip*.17;NN.y+=rip*.11;C*=1.+rip*.05;
        float swash=.42+.13*sin(uTime*.55+vWp.x*.03)+(n2-.5)*.45;float wet=max(smoothstep(swash+.85,swash-.35,vWp.y),uWet*.75);wet=max(wet,mud*.7);C*=mix(1.,.46,wet);
        gR=clamp(mix(NN.z,.16+n3*.16,wet*.88),.06,1.);NN.xy*=mix(1.35,.45,wet)*mix(1.,.55,gF);
        C*=mix(1.,.55,ct.r*.8); // canopy occlusion
        diffuseColor.rgb=C;vec3 T=normalize(cross(wn,vec3(0.,0.,1.))),B=cross(wn,T);gN=normalize(wn+T*NN.x+B*NN.y);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
    };
    return m;
  }
  dispose() { this.group?.traverse(o => o.geometry?.dispose()); this.hTex.dispose(); this.cTex.dispose(); }
}
