// MV Meridian: the intact liner for the prologue and the broken, half-flooded wreck you explore
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, clamp } from './terrain.js';
import { lit, U } from './gfx.js';
import { roomMats, dress } from './shipdetail.js';
import { topside, flatten } from './topside.js';

export class Geo { // batches boxes / quads per material with metre-scaled UVs
  constructor() { this.m = {}; }
  put(k, g) { if (g.index) g = g.toNonIndexed(); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); (this.m[k] || (this.m[k] = [])).push(g); return g; }
  box(k, x0, y0, z0, x1, y1, z1, s = 1) { const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); if (Math.abs(n.getY(i)) > .5) u.setXY(i, X * s, Z * s); else if (Math.abs(n.getX(i)) > .5) u.setXY(i, Z * s, Y * s); else u.setXY(i, X * s, Y * s); } return this.put(k, g); }
  cyl(k, x, y, z, r, h, axis = 'y', r2 = r, seg = 14, open = false) { const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return this.put(k, g); }
  build(mats) { const G = new THREE.Group(); for (const k in this.m) { const m = new THREE.Mesh(mergeGeometries(this.m[k]), mats[k]); m.castShadow = m.receiveShadow = true; m.name = k; G.add(m); } return G; }
}
const clean = (m, k) => { m.onBeforeCompile = s => { lit(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n#ifdef USE_MAP\ndiffuseColor.rgb=mix(vec3(.62,.63,.6)*diffuse,diffuseColor.rgb,${k.toFixed(2)}+.5*smoothstep(.25,.05,sampledDiffuseColor.b));\n#endif`); }; m.customProgramCacheKey = () => 'clean' + k; return m; }; // fresh paint with streaks of corrosion
// a ripped steel plate: jagged at the free end, buckled, with real thickness. uv.x = root to tip, uv.y = 0 edge .. 1 middle
function tornPlate(l, w, curl, r) {
  const nx = 8, ny = 5, sd = r() * 90, P = [], U = [], top = [], T = .022 + r() * .02, tear = [...Array(ny + 1)].map((_, j) => .52 + .48 * r() * (j % 2 ? 1 : .8)), sk = (r() - .5) * .5, th = Math.min(.9, .35 + r() * .8);
  const at = (i, j) => { const e = tear[j], t = i / nx * e, v = j / ny - .5, na = 1 - t * t * th * (.6 + .4 * noise(i * .9, sd, 3)); return new THREE.Vector3(t * l, v * w * na + t * sk * w + (i && i < nx ? noise(i * 1.7, j * 1.3 + sd, 4) * .05 * w : 0), t * t * l * curl + noise(t * l * 1.4 + sd, v * w * 1.6, 5) * .16 * t + noise(i * 2.1, j * 2.3 + sd, 9) * .035); };
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { top.push(at(i, j)); U.push(i / nx, Math.min(j, ny - j, nx - i) / 2.5); }
  const id = (i, j) => i * (ny + 1) + j, tri = (a, b, c, u) => { for (const [k, q] of [[a, 0], [b, 1], [c, 2]]) { P.push(k.x, k.y, k.z); uv.push(u[q][0], u[q][1]); } }, uv = [], dn = top.map(p => p.clone().add(new THREE.Vector3(0, 0, -T))), u = k => [U[k * 2], U[k * 2 + 1]];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1); tri(top[a], top[b], top[c], [u(a), u(b), u(c)]); tri(top[a], top[c], top[d], [u(a), u(c), u(d)]); }
  const rim = []; for (let i = 0; i <= nx; i++) rim.push(id(i, 0)); for (let j = 1; j <= ny; j++) rim.push(id(nx, j)); for (let i = nx - 1; i >= 0; i--) rim.push(id(i, ny));
  for (let k = 0; k + 1 < rim.length; k++) { const a = rim[k], b = rim[k + 1], e = [[1, -1], [1, -1], [1, -1]]; tri(dn[a], dn[b], top[b], e); tri(dn[a], top[b], top[a], e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
function tornMat(A) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8, metalness: .15, side: THREE.DoubleSide });
  m.onBeforeCompile = S => { lit(S); S.uniforms.tRu = { value: A.t.rust }; S.uniforms.tRn = { value: A.t.rust_n };
    S.vertexShader = 'varying vec3 vTp;varying vec2 vTu;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTp=position;vTu=uv;');
    S.fragmentShader = 'varying vec3 vTp;varying vec2 vTu;uniform sampler2D tRu,tRn;float tRo;vec3 tB;\n' + S.fragmentShader.replace('#include <map_fragment>', `
      vec2 w=vec2(vTp.x+vTp.z*.6,vTp.y+vTp.z*.75);vec3 a=texture2D(tRu,w*.33).rgb,b=texture2D(tRu,w*1.35+.4).rgb;float n=a.r*.6+b.g*.6;tB=(texture2D(tRn,w*.8).xyz-.5)*1.1;
      float ed=vTu.y,rim=step(ed,-.5);vec3 paint=mix(vec3(.15,.175,.195),vec3(.50,.485,.43),smoothstep(3.4,4.4,vTp.y+n*.5));vec3 rust=mix(vec3(.20,.085,.035),vec3(.46,.20,.07),b.r)*(.6+.8*a.g);
      float bare=smoothstep(.34,.10,ed+(n-.5)*.5)*(1.-rim),ch=smoothstep(.36,.50,n+vTu.x*.16-ed*.10);vec3 c=mix(paint*(.65+.5*b.g),rust,ch);c=mix(c,vec3(.20,.16,.13)*(.5+.8*b.g),bare*.6);c=mix(c,vec3(.26,.19,.14),rim);
      float lip=smoothstep(.05,.0,abs(n+vTu.x*.16-ed*.10-.43));c*=1.-.35*lip;float wet=smoothstep(1.2,-.2,vTp.y);c*=mix(1.,.5,wet);diffuseColor.rgb=c;tRo=mix(mix(.55,.92,ch),.38,max(bare,rim)*.8);tRo=mix(tRo,.55,wet*.7);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=tRo;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+vec3(tB.xy,0.));'); };
  m.customProgramCacheKey = () => 'torn'; return m;
}
// the deck that folded down into the sea: buckled plate with its carpet and planking torn back, beams beneath, wreckage caught on it
function rampDeck(g, r) {
  const L = 11.9, B = 9.2, an = -Math.atan2(3.6, 11.4), nx = 40, nz = 30, put = (k, q) => { q.rotateZ(an); q.translate(34.3, -1.24, 0); return g.put(k, q); }, edge = (x, z) => .5 + .5 * noise(x * 1.3 + 9, z * 1.3, 8), up = (x, z) => .14 + noise(x * .6, z * .6, 3) * .09 + noise(x * 1.9, z * 1.6, 6) * .035;
  const sheet = (k, x0, x1, z0, z1, lift, jag, s, mx = nx, mz = nz) => { const q = new THREE.PlaneGeometry(1, 1, mx, mz), p = q.attributes.position, u = q.attributes.uv; for (let i = 0; i < p.count; i++) { const a = p.getX(i) + .5, b = p.getY(i) + .5; let x = x0 + (x1 - x0) * a, z = z0 + (z1 - z0) * b; if (a > .9) x -= jag * edge(z * 2.4, 3) * (a - .9) * 10; if (b < .06) z += jag * .6 * edge(x * 2, 1); if (b > .94) z -= jag * .6 * edge(x * 2, 5); const e = Math.min(a < .02 ? 1 : 1, (1 - a) * 8, b * 9, (1 - b) * 9); p.setXYZ(i, x, up(x, z) + lift + (e < 1 ? (1 - e) * noise(x * 2.2, z * 2.2, 11) * jag * .22 : 0), -z); if (s) u.setXY(i, x * s, z * s); else u.setXY(i, a, Math.max(0, Math.min((1 - a) * 9, b * 9, (1 - b) * 9))); } q.computeVertexNormals(); return put(k, q); };
  sheet('torn', -L / 2, L / 2 + .3, -B / 2, B / 2, -.07, 1.5, 0); const un = new THREE.BoxGeometry(L * .5, .2, B - 1.4); un.translate(-L * .24, -.34, 0); put('torn', un.toNonIndexed());
  for (let i = 0; i < 26; i++) { const z = -B / 2 + .5 + i * (B - 1) / 26, x1 = -1.4 + r() * 3.6 + (i % 7 === 3 ? 2 : 0), n = 1 + Math.floor(r() * 2); if (r() < .12) continue; let x = -L / 2; for (let k = 0; k <= n; k++) { const e = k === n ? x1 : x + (x1 - x) * (.3 + r() * .4), q = new THREE.BoxGeometry(e - x - .015, .035, .30, 6, 1, 1), p = q.attributes.position; for (let v = 0; v < p.count; v++) { const X = p.getX(v) + (x + e) / 2 + (p.getX(v) > (e - x) / 2 - .05 && k === n ? (r() - .5) * .3 : 0); p.setX(v, X); p.setY(v, p.getY(v) + up(X, z) + .045 + (k === n ? Math.max(0, X - e + 1) ** 2 * r() * .05 : 0)); } q.translate(0, 0, z); q.computeVertexNormals(); put('plank', q); x = e; } }
  for (let j = 0; j < 7; j++) { const z = -4 + j * 1.33; for (const [y, h, d] of [[-.32, .34, .03], [-.5, .03, .2]]) { const l = L * (.5 + r() * .25), q = new THREE.BoxGeometry(l, h, d); q.translate(-L / 2 + l / 2 + .2, y, z); put('steel', q); } }
  for (let i = 0; i < 20; i++) { const x = -5 + r() * 10.4, z = (r() - .5) * 8.4, q = tornPlate(.3 + r() * .8, .2 + r() * .5, r() * .5, r); if (Math.abs(z) < 1.3) continue; q.rotateX(-Math.PI / 2); q.rotateY(r() * 6); q.translate(x, up(x, z) + .03, z); put('torn', q); }
  for (let i = 0; i < 9; i++) { const x = -4.5 + r() * 9, z = (r() < .5 ? -1 : 1) * (1.8 + r() * 2.5), q = new THREE.BoxGeometry(.7 + r() * 1.5, .035, .12 + r() * .14); q.rotateZ((r() - .5) * .16); q.rotateY(r() * 3); q.translate(x, up(x, z) + .07, z); put('plank', q); }
  for (const s of [-1, 1]) { const post = i => new THREE.Vector3(-5 + i * 1.7, .95 - i * .07 + r() * .12 - (i > 4 ? .4 : 0), s * (4.2 + i * .05 + r() * .12)); const T = [...Array(6)].map((_, i) => post(i)); for (const k of [1, .55]) put('white', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(T.map(v => new THREE.Vector3(v.x, v.y * k + .1, v.z))), 24, k === 1 ? .032 : .016, 6)); T.forEach((v, i) => { if (i === 3) return; put('white', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(v.x - .05, .1, s * 4.25), v.clone().multiply(new THREE.Vector3(1, .55, 1)), v]), 4, .024, 6)); }); }
}
export function shipMats(A, wreck) {
  const f = A.t.facade, fe = A.t.facade_e, M = {};
  M.facade = new THREE.MeshStandardMaterial({ map: f, roughness: wreck ? .7 : .35, metalness: 0, emissiveMap: fe, emissive: wreck ? 0x000000 : 0xffc27a, emissiveIntensity: wreck ? 0 : 5 });
  M.white = clean(A.surf(wreck ? 'rust' : 'plate', .2, { color: 0xffffff, roughness: .6 }), .45); if (!wreck) { M.white.map = null; M.white.normalMap = null; M.white.color.set(0xd8dcde); }
  M.navy = wreck ? A.surf('rust', .16, { color: 0x4d6074, roughness: .75 }) : new THREE.MeshStandardMaterial({ color: 0x0c1b30, roughness: .35 });
  M.red = wreck ? A.surf('rust', .2, { color: 0x8a4234, roughness: .9 }) : new THREE.MeshStandardMaterial({ color: 0x5e1711, roughness: .6 });
  M.deck = A.surf('deck', .4, { roughness: .8 }); M.wall = clean(A.surf('rust', .36, { color: 0xc3c8c0, roughness: .75, side: 2 }), .5); M.ceil = clean(A.surf('rust', .3, { color: 0xb9bab4, roughness: .85 }), .35); M.floor = A.surf('plate', .7, { color: 0xaaa9a2, roughness: .7 }); M.carpet = A.surf('cloth', .9, { color: 0x7d4038, roughness: 1 }); M.dark = new THREE.MeshStandardMaterial({ color: 0x1d2123, roughness: .72 }); M.glass = new THREE.MeshStandardMaterial({ color: 0x10181d, roughness: .08, metalness: .3 });
  M.orange = new THREE.MeshStandardMaterial({ color: 0xc9461a, roughness: .5 }); M.steel = A.surf('rust', .5, { color: 0x8b8f90, roughness: .55, metalness: .3 }); M.lamp = new THREE.MeshStandardMaterial({ color: 0x221a10, emissive: 0xffb36b, emissiveIntensity: wreck ? 3 : 14 }); M.torn = tornMat(A); M.plank = A.surf('deck', .4, { color: 0xf0e2cc, roughness: .85 }); if (M.plank.map) M.plank.onBeforeCompile = S => { lit(S); S.fragmentShader = S.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.38);'); }; M.plank.customProgramCacheKey = () => 'plank'; return M;
}
const hullGeo = (L, B, keel, top, x0, x1, nx, ny, sheer) => { const P = [], U = [], I = []; for (let s = -1; s <= 1; s += 2) { const o = P.length / 3; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = x0 + (x1 - x0) * i / nx, v = j / ny, t = x / L + .5; const bow = clamp((t - .74) / .26, 0, 1), st = clamp((.1 - t) / .1, 0, 1); const T = top + sheer * bow * bow, y = keel + (T - keel) * v; let w = B / 2 * (1 - Math.pow(bow, 1.9 + v * 1.4)) * (1 - st * st * .35 * (1.3 - v)); w *= Math.pow(clamp(v * 3.2 + .1, 0, 1), .38); const xx = x + bow * bow * (v - .35) * 9; P.push(xx, y, s * w); U.push(xx * .16, y * .16); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = o + i * (ny + 1) + j, b = a + ny + 1; if (s > 0) I.push(a, b, a + 1, b, b + 1, a + 1); else I.push(a, a + 1, b, b, a + 1, b + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; };

// Weathered plating for the scanned wreck: the scan supplies form and colour, tiled rust, seams and rivets supply the close-up
const PLATE = `
  vec3 an=abs(vOn);an/=an.x+an.y+an.z;vec2 pu=an.z>an.x?vOp.xy:vOp.zy;if(an.y>.6)pu=vOp.xz;
  float nearK=1.-smoothstep(30.,95.,length(vViewPosition));
  vec3 d1=texture2D(tRu,pu*.31).rgb,d2=texture2D(tRu,pu*.083+.4).rgb;float dl=dot(d1,vec3(.33)),dm=dot(d2,vec3(.33));`;
function hullMat(A, map, keel) {
  const m = new THREE.MeshStandardMaterial({ map: keel ? null : map, roughness: .8, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = S => {
    lit(S); S.uniforms.tRu = { value: A.t.rust }; S.uniforms.tRn = { value: A.t.rust_n }; S.vertexShader = 'varying vec3 vOp,vOn;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=normal;');
    S.fragmentShader = 'varying vec3 vOp,vOn;uniform sampler2D tRu,tRn;float gWet;vec3 gBump;\n' + S.fragmentShader.replace('#include <map_fragment>', `
      ${keel ? '' : '#include <map_fragment>'}
      if(!gl_FrontFacing&&vOp.y>.6&&vOp.y<4.){discard;} // cabins look out through the glass line
      ${PLATE}
      vec3 base=${keel ? 'mix(vec3(.17,.075,.05),vec3(.52,.53,.5),smoothstep(.7,1.1,vOp.y+(dl-.4)*.6))' : '(diffuseColor.rgb*1.12+.035)*mix(vec3(1.),vec3(1.05,1.,.93),.6)'};
      {float hy=vOp.y+(dl-.4)*.25,sd=1.-smoothstep(.45,.75,an.y);float lum=dot(base,vec3(.33));vec3 navy=vec3(.030,.062,.115)*(.55+1.1*lum),anti=vec3(.23,.052,.030)*(.6+.8*lum),cream=vec3(.80,.77,.69)*(.32+.78*lum);
      vec3 pc=hy<1.0?anti:hy<5.9?navy:hy<6.35?vec3(.62,.20,.05):cream;base=mix(mix(base,vec3(.34,.25,.17)*(.4+.9*lum),.8)*.8,pc,.88*sd);}
      float side=1.-smoothstep(.45,.7,an.y);float white=smoothstep(.16,.42,dot(base,vec3(.33)));
      float chip=smoothstep(.55,.8,dm*.9+dl*.5+(.35-.03*vOp.y)*.5);vec3 rust=mix(vec3(.20,.085,.035),vec3(.42,.2,.09),dl*1.4);
      base=mix(base,base*(.6+.85*dl),.75);base=mix(base,rust,smoothstep(.15,.8,chip)*.8*side);
      vec2 cell=vec2(pu.x/5.6+floor(pu.y/2.3)*.37,pu.y/2.3),fc=abs(fract(cell)-.5);float px=fwidth(cell.x)*1.2+.0035,py=fwidth(cell.y)*1.2+.0085;float seam=max(smoothstep(.5-px,.5,fc.x),smoothstep(.5-py,.5,fc.y))*side*nearK;
      vec2 rv=abs(fract(vec2(pu.x,pu.y)*3.6)-.5);float rivet=smoothstep(.17,.09,length(rv))*smoothstep(.455,.47,fc.y)*side*nearK*(1.-smoothstep(12.,30.,length(vViewPosition)));
      float streak=texture2D(tRu,vec2(pu.x*.5,pu.y*.025)).r;base=mix(base,rust*.9,side*smoothstep(.36,.62,streak)*.75*(1.-smoothstep(.0,.42,1.-fc.y*2.)));base*=1.-.5*seam;base*=1.+.35*rivet;
      gWet=smoothstep(1.4,.1,vOp.y+(dm-.4)*2.);float weed=smoothstep(.9,-1.2,vOp.y+(dl-.4)*1.6);base=mix(base,mix(vec3(.05,.085,.03),vec3(.12,.13,.07),dl),weed*.75);base*=mix(1.,.5,gWet);
      if(!gl_FrontFacing)base=mix(vec3(.46,.45,.40)*(.55+.7*dl),rust,smoothstep(.45,.75,dm*.7+dl*.4)*.75);
      diffuseColor.rgb=base;vec3 nt=texture2D(tRn,pu*.31).rgb*2.-1.;gBump=(an.y>.6?vec3(nt.x,0.,nt.y):an.z>an.x?vec3(nt.x,nt.y,0.):vec3(0.,nt.y,nt.x))*nearK*.55-(an.z>an.x?vec3(0.,1.,0.):vec3(0.,1.,0.))*seam*.35;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.82,.3,gWet);').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gBump,0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'hull' + (keel ? 1 : 0); return m;
}

export function buildLiner(A) { // the Meridian Star, afloat: 215 m, lit from end to end
  const G = new THREE.Group(), g = new Geo(), M = shipMats(A, false), nav = u => u; M.win = new THREE.MeshStandardMaterial({ color: 0x0a0f14, roughness: .12, metalness: .4, emissive: 0xffc484, emissiveIntensity: 3.4 }); const lm = { value: 1 };
  const facade = (m, all) => { m.onBeforeCompile = S => { lit(S); S.vertexShader = 'varying vec3 vOp,vOn;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=normal;'); S.fragmentShader = 'varying vec3 vOp,vOn;float gL;vec3 gLc;float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}\n' + S.fragmentShader.replace('#include <map_fragment>', all ? `{vec2 c=floor(vec2(vOp.x/1.9,vOp.y/2.6));float h=h1(c+(vOp.z>0.?7.:0.));vec2 f=fract(vec2(vOp.x/1.9,vOp.y/2.6));float cu=smoothstep(.30,.36,abs(f.x-.5))*(.55+.45*sin(f.x*90.));gL=step(.36,h)*(.35+.9*h1(c+3.1))*(.55+.6*f.y)*mix(1.,.45,cu)*(1.-.8*smoothstep(.47,.49,abs(f.x-.5)));gLc=mix(vec3(1.,.72,.4),vec3(1.,.9,.72),h1(c+9.));}` : `
      gL=0.;gLc=vec3(1.,.74,.44);float sd=step(abs(vOn.y),.3);{float y=vOp.y,nz=sin(vOp.x*.7)*.05;diffuseColor.rgb=y<.55+nz?vec3(.23,.035,.02):y<2.55?vec3(.016,.036,.085):y<2.72?vec3(.75,.52,.2):diffuseColor.rgb;}
      if(sd>.5){ // boot-topping, navy hull, brass line, then rows of cabin windows with lives behind them
        float y=vOp.y;
        float u=abs(vOn.z)>.5?vOp.x:vOp.z;vec2 q=vec2(u/2.35,(y-5.9)/2.62),c=floor(q),f=fract(q);float on=step(5.9,y)*step(y,18.9)*step(abs(vOp.x),101.);vec2 e=fwidth(q)*.7+.012;float w=smoothstep(.13-e.x,.13+e.x,f.x)*smoothstep(.87+e.x,.87-e.x,f.x)*smoothstep(.24-e.y,.24+e.y,f.y)*smoothstep(.82+e.y,.82-e.y,f.y)*on;float mul=step(.02,abs(f.x-.5));
        float h=h1(c+(vOp.z>0.?5.:0.));gL=0.;gLc=mix(vec3(1.,.66,.34),vec3(1.,.88,.7),h1(c+4.));
        gL+=.2*smoothstep(.5,1.,f.y)*on*(1.-w); // light spilling along the balconies
        vec2 pl=abs(fract(vec2(vOp.x/7.,y/2.62))-.5);diffuseColor.rgb*=1.-.16*max(smoothstep(.488,.5,pl.x),smoothstep(.47,.5,pl.y))*step(2.7,y);
      }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=gLc*gL*emissive*mix(vec3(1.),vec3(1.,.8,.6),.5);'); }; m.customProgramCacheKey = () => 'liner' + (all ? 1 : 0); return m; };
  const white = facade(new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: .34, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: .85 }), 0), dark = facade(new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: .12, metalness: .4, emissive: 0xffffff, emissiveIntensity: .6 }), 1);
  const mats = { white, dark, boat: M.orange, deck: A.surf('deck', .4, { roughness: .55 }), pool: new THREE.MeshStandardMaterial({ color: 0x0d5b70, roughness: .08, emissive: 0x2ec4e0, emissiveIntensity: .45 }) };
  A.g.liner.scene.traverse(o => { if (!o.isMesh) return; const n = o.material.name, q = o.geometry.clone(); if (n === 'deck') { const p = q.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * .4; uv[i * 2 + 1] = p.getZ(i) * .4; } q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } const m = new THREE.Mesh(q, mats[n] || white); m.name = n; m.castShadow = m.receiveShadow = true; G.add(m); });
  G.updateMatrixWorld(true); const rc = new THREE.Raycaster(), dn = new THREE.Vector3(0, -1, 0), top = (x, z) => { rc.set(new THREE.Vector3(x, 60, z), dn); const h = rc.intersectObject(G, true)[0]; return h ? h.point.y : 0; }, edge = (x, y, s) => { rc.set(new THREE.Vector3(x, y, s * 40), new THREE.Vector3(0, 0, -s)); const h = rc.intersectObject(G, true)[0]; return h ? Math.abs(h.point.z) : 0; };
  G.userData.top = top; const dy = G.userData.deckY = top(30, 10.4); G.userData.rail = edge(30, dy - .5, 1) - .25;
  // open-deck rails, deck lamps, davits and tenders, swimming in detail the cameras pass close to
  for (const s of [-1, 1]) { const Z = x => edge(x, dy - .5, s) - .25; for (let x = -72; x < 58; x += 2) { const z = Z(x), z1 = Z(x + 2), y = top(x, s * (z - .3)); if (Math.abs(y - dy) > .7) continue; g.box('white', x - .035, y, s * z - .035, x + .035, y + 1.12, s * z + .035); for (const h of [.35, .6, .85]) g.box('steel', x, y + h, s * z - .012, x + 2, y + h + .025, s * z + .012); g.box('white', x, y + 1.08, s * z - .05, x + 2, y + 1.15, s * z + .05); if ((x + 72) % 8 === 0) { g.box('white', x - .05, y + 1.1, s * (z - .1) - .05, x + .05, y + 3.1, s * (z - .1) + .05); g.box('lamp', x - .22, y + 3.1, s * (z - .1) - .1, x + .22, y + 3.22, s * (z - .1) + .1); } }
    for (let i = 0; i < 5; i++) { const x = -52 + i * 13, z = edge(x, 4.6, s) + .2, c = new THREE.CapsuleGeometry(1.25, 5.4, 8, 16); c.scale(1, 1, .95); c.rotateZ(Math.PI / 2); c.translate(x, 4.8, s * (z + .5)); g.put('orange', c); g.box('white', x - 3.3, 3.6, s * (z + .5) - 1.1, x + 3.3, 4.5, s * (z + .5) + 1.1); g.box('glass', x - 2.6, 5.05, s * (z + .5) - 1.24, x + 2.6, 5.5, s * (z + .5) + 1.24); for (const q of [-2.8, 2.8]) { g.box('white', x + q - .12, 3.4, s * z - .12, x + q + .12, 7, s * z + .12); g.box('white', x + q - .1, 6.8, s * (z + .4) - .9, x + q + .1, 7, s * (z + .4) + .9); } } }
  // string lights over the pool deck and the ship's name on the bow
  for (let i = 0; i < 7; i++) { const x = -34 + i * 13; for (let k = 0; k <= 12; k++) { const t = k / 12, z = -11 + 22 * t, y = dy + 6 - Math.sin(t * Math.PI) * 1.8; g.box('lamp', x - .07, y, z - .07, x + .07, y + .14, z + .07); } for (const s of [-1, 1]) g.cyl('white', x, dy + 3, s * 11, .06, 6, 'y'); }
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 96; const cx = cv.getContext('2d'); cx.font = '700 78px Georgia,serif'; cx.fillStyle = '#e9e2cf'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.letterSpacing = '14px'; cx.fillText('MERIDIAN STAR', 512, 52); const nt = new THREE.CanvasTexture(cv); nt.colorSpace = THREE.SRGBColorSpace; nt.anisotropy = 8;
  for (const s of [-1, 1]) { const x0 = 66, x1 = 84, y = 1.55, p = new THREE.PlaneGeometry(18, 1.7, 16, 1), q = p.attributes.position; for (let i = 0; i < q.count; i++) { const x = s > 0 ? 75 + q.getX(i) : 75 - q.getX(i), Y = y + q.getY(i); q.setXYZ(i, x, Y, s * (Math.max(edge(x, Y, s), edge(x, Y + .6, s), edge(x, Y - .6, s)) + .14)); } p.computeVertexNormals(); const m = new THREE.Mesh(p, new THREE.MeshStandardMaterial({ map: nt, transparent: false, alphaTest: .4, roughness: .5, emissive: 0xffffff, emissiveMap: nt, emissiveIntensity: .25 })); G.add(m); }
  G.add(g.build(M)); G.userData.mats = { lamp: M.lamp, white, dark, pool: mats.pool }; G.userData.glow = [white, dark, mats.pool]; return G;
}

export const ROOMS = [[20, 28], [10, 19.5], [0, 9.5], [-10, -.5], [-20, -10.5]];
export class Wreck {
  constructor(A, pos, yaw, shN = 0) {
    this.A = A; this.g = new THREE.Group(); this.g.position.copy(pos); this.g.rotation.set(.055, yaw, .046, 'YXZ'); this.g.updateMatrixWorld(true); this.inv = this.g.matrixWorld.clone().invert(); this.half = new THREE.Vector3(33, 9.4, 9.6); this.center = new THREE.Vector3(-1.5, -2.9, 0);
    this.fg = new THREE.Group(); this.g.add(this.fg); this.C = []; this.ramps = [{ x0: 28.6, x1: 40, z0: -4.6, z1: 4.6, y0: .7, y1: -2.9 }]; this.doors = []; this.lamps = []; this.spots = {}; this.lampMats = []; { const v = () => ({ value: new THREE.Vector3() }); this.light = { n: shN, uShip: { value: this.inv }, uLampT: U.uTime, tH: { value: null }, uCamL: v(), uBA: v(), uBB: v(), uPr: v() }; } const M = this.M = shipMats(A, true); roomMats(A, M); this.build(M); const had = new Set(this.g.children); dress(this, M); this.inner = [this.fg, ...this.g.children.filter(o => !had.has(o))];
  }
  col(x0, y0, z0, x1, y1, z1, o) { const c = { x0, y0, z0, x1, y1, z1, ...o }; this.C.push(c); return c; }
  build(M) {
    const g = new Geo(), r = rng(21), T = .12, X0 = -32, X1 = 29, W = 9.3;
    const solid = (k, x0, y0, z0, x1, y1, z1, s) => { g.box(k, x0, y0, z0, x1, y1, z1, s); this.col(x0, y0, z0, x1, y1, z1); };
    const wallX = (k, z, x0, x1, y0, y1, holes, t = T) => { let x = x0; for (const [a, b, c, d] of [...holes].sort((p, q) => p[0] - q[0])) { if (a > x) solid(k, x, y0, z - t, a, y1, z + t); if (c > y0) solid(k, a, y0, z - t, b, c, z + t); if (d < y1) solid(k, a, d, z - t, b, y1, z + t); x = b; } if (x < x1) solid(k, x, y0, z - t, x1, y1, z + t); };
    // hull below the cabins, plus the plated side walls with window openings
    this.col(X0, -11, -W - .2, X1, -7.1, W + .2);
    for (const s of [-1, 1]) { const win = ROOMS.map(([a, b]) => [(a + b) / 2 - 1.1, (a + b) / 2 + 1.1, 1.65, 2.85]); wallX('navy', s * W, X0, X1, .4, 4.1, win, .14); wallX('navy', s * W, X0, X1, -3.3, .4, ROOMS.slice(0, 4).map(([a, b]) => [(a + b) / 2 - .5, (a + b) / 2 + .5, -1.7, -.7]), .14); solid('red', X0, -7.2, s * W - .14, X1, -3.3, s * W + .14, .2); }
    solid('navy', X0 - .15, -7.2, -W, X0 + .1, 4.1, W, .16); for (const s of [-1, 1]) this.col(-39.6, -8.3, s > 0 ? 11 : -11.9, 29.6, 16, s > 0 ? 11.9 : -11); this.col(-39.8, -8.3, -12, -38.4, 12, 12); this.col(-39, 4.1, -9.6, 27, 16, 9.6);
    const slab = (k, y, holes) => { const [hx0, hx1, hz0, hz1] = holes; const f = (a, b, c, d) => { solid(k, a, y - .3, c, b, y, d, .7); }; f(X0, hx0, -W, W); f(hx1, X1, -W, W); f(hx0, hx1, -W, hz0); f(hx0, hx1, hz1, W); };
    for (const y of [3.76, .36, -3.34]) for (const [a, b] of [[X0, y < 3 ? -30.5 : -30], [y < 3 ? -26.5 : -30, X1 - .5]]) if (b > a) g.box('ceil', a, y - .02, -W, b, y, W); slab('floor', .7, [-30.5, -26.5, -1.5, 1.5]); slab('floor', -3, [-6, -2.5, -1.4, 1.4]); solid('floor', X0, -7.3, -W, X1, -7, W, .7); solid('deck', X0, 3.8, -W, 28.4, 4.1, W, .4);
    // cabins on both sides of the central corridor, two decks
    const door = (s, x, y, id, open, deck) => { const p = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.05, .07), M.white); m.position.set(.55, 1.025, 0); m.castShadow = m.receiveShadow = true; p.add(m); const h = new THREE.Mesh(new THREE.BoxGeometry(.13, .04, .16), M.steel); h.position.set(.95, 1, 0); p.add(h); p.position.set(x - .55, y, s * 1.5); this.g.add(p); const D = { id, p, s, x, y, deck, open: false, c: this.col(x - .55, y, s * 1.5 - .1, x + .55, y + 2.05, s * 1.5 + .1, { door: 1 }), side: s }; this.doors.push(D); if (open) this.openDoor(D, true); };
    for (const [y0, y1, deck] of [[.7, 3.8, 2], [-3, .4, 1]]) { for (const s of [-1, 1]) wallX('wall', s * 1.5, X0 + 6, X1 - .4, y0, y1, ROOMS.map(([a, b]) => { const c = (a + b) / 2; return [c - .55, c + .55, y0, y0 + 2.05]; }), .08); for (const s of [-1, 1]) for (const x of [19.75, 9.75, -.25, -10.25, -20.25]) { const a = s > 0 ? 1.5 : -W, b = s > 0 ? W : -1.5; solid('wall', x - .08, y0, a, x + .08, y1, b, .36); } }
    ROOMS.forEach(([a, b], i) => { for (const s of [1, -1]) { door(s, (a + b) / 2, .7, (s > 0 ? 'P' : 'S') + (i + 1), i === 0 && s > 0, 2); if (i > 0) door(s, (a + b) / 2, -3, (s > 0 ? 'p' : 's') + (i + 1), i === 3, 1); } });
    // stairs from the main deck down into the flooded one
    for (let i = 0; i < 9; i++) { const y = .7 - (i + 1) * .37, x = -26.5 - i * .44; solid('steel', x - .5, y - .12, -1.4, x, y, 1.4); } g.box('steel', -30.5, 1.7, 1.5, -26.5, 1.76, 1.56); g.box('steel', -30.5, 1.7, -1.56, -26.5, 1.76, -1.5);
    // broken end: collapsed deck used as a ramp, torn plating, hanging pipes
    rampDeck(g, r);
    for (let i = 0; i < 40; i++) { const s = r() < .5 ? -1 : 1, up = r(), side = r() < .62, l = .35 + r() * r() * 1.5, p = tornPlate(l, .9 + r() * 1.8, r() * .5 - .2, r); if (side) p.translate(X1 - .15, -6.5 + up * 10.4, s * W); else { p.rotateX(Math.PI / 2); p.translate(X1 - .15, [.55, 3.95, -3.15, -7][Math.floor(r() * 4)], (r() - .5) * 17); } g.put('torn', p); }
    for (let i = 0; i < 14; i++) { const z = (r() - .5) * 16, y = [3.6, .25, -3.5][i % 3], cv = new THREE.CatmullRomCurve3([new THREE.Vector3(24, y, z), new THREE.Vector3(29.5, y, z), new THREE.Vector3(30.4 + r(), y - .6 - r(), z + r() - .5), new THREE.Vector3(30.6 + r() * 1.6, y - 1.6 - r() * 1.4, z + r() * 1.6 - .8)]); g.put(i % 2 ? 'steel' : 'dark', new THREE.TubeGeometry(cv, 12, .035 + r() * .06, 7)); }
    for (let i = 0; i < 6; i++) { const z = -1.1 + (i % 3) * .28, y = i < 3 ? 3.62 : .2; const h = g.cyl('steel', 1.5, y, z, .06, 54, 'x'); }
    // the scanned hull, broken amidships, wraps the playable decks; the bow half lies further in, rolled over on the sand
    const sm = {}; this.A.g.wreck.scene.traverse(o => { if (o.isMesh) { const n = o.name, k = /keel/.test(n) ? 'keel' : o.material.name; sm[k] = sm[k] || hullMat(this.A, o.material.map, k === 'keel'); } });
    const half = (grp, re) => this.A.g.wreck.scene.traverse(o => { if (!o.isMesh || !re.test(o.name + '|' + o.parent.name)) return; const keel = /keel/.test(o.name); for (const s of keel ? [1] : [1, -1]) { const m = new THREE.Mesh(keel ? o.geometry : flatten(o.geometry, grp !== this.g), sm[keel ? 'keel' : o.material.name]); m.scale.z = s; m.castShadow = m.receiveShadow = true; m.name = 'hull'; grp.add(m); } });
    half(this.g, /stern/); const bow = this.bow = new THREE.Group(); bow.position.set(50, .3, -30); bow.rotation.set(-.24, .82, .035, 'YXZ'); half(bow, /bow/); this.g.add(bow); { M.pool = new THREE.MeshStandardMaterial({ color: 0x1d5a58, roughness: .06 }); topside(g, false); const b = new Geo(); topside(b, true); bow.add(b.build(M)); }
    // storey by storey, what the break laid open: decks, cabins, hanging plate
    const lv = [[4.1, 10.5, 29], [7.1, 10.1, 28.4], [10.1, 9.4, 27.6], [13.1, 8.8, 27.2]];
    lv.forEach(([y, zz, x1], k) => { if (k) { g.box('floor', 12, y - .22, -zz, x1 + r() * .8, y, zz, .4); g.box('ceil', 12, y - .26, -zz, x1, y - .22, zz, .3); } g.box('dark', 11.8, y, -zz, 12, y + 3, zz);
      for (let j = -3; j <= 3; j++) { const z = j * zz * .27 + r() * .5, l = 5 + r() * 5; g.box(j % 2 ? 'wall' : 'white', x1 - l, y, z - .06, x1 - .4 - r() * 1.6, y + 2.78, z + .06, .34); if (r() < .75) g.box('carpet', x1 - 4 - r() * 2, y, z + .3, x1 - 2.2, y + .5, z + 1.5); if (r() < .6) g.box('white', x1 - 5.5, y, z + 1.7, x1 - 4.9, y + 1.9, z + 2.4); if (r() < .5) g.box('orange', x1 - 2 - r(), y, z + .4, x1 - 1.4, y + .35, z + .9); }
      for (let i = 0; i < 11; i++) { const p = tornPlate(.35 + r() * r() * 1.5, .9 + r() * 1.7, r() < .8 ? -.35 - r() * .35 : .12, r); p.rotateX(-Math.PI / 2); p.translate(x1 - .15, y - .1 + (k ? 0 : 3), (r() - .5) * 2 * zz); g.put('torn', p); }
      for (let i = 0; i < 11; i++) { const z = (r() - .5) * 1.9 * zz, L = .8 + r() * 2.6, cv = new THREE.CatmullRomCurve3([new THREE.Vector3(x1 - 2.5, y + 2.6, z), new THREE.Vector3(x1 + .1, y + 2.55, z), new THREE.Vector3(x1 + .5 + r() * .6, y + 2.3 - L * .4, z + r() - .5), new THREE.Vector3(x1 + .3 + r(), y + 2.4 - L, z + r() * 1.4 - .7)]); g.put(i % 3 ? 'dark' : 'steel', new THREE.TubeGeometry(cv, 12, i % 3 ? .02 : .05 + r() * .05, 6)); } });
    // ribs and torn shell plates around the rim
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const y = -6 + i * 2.4, w = y < 0 ? 11 : 11.2 - y * .11; g.box('steel', 26.5, y, s * (w - .35) - .12, 29.2 + r() * 1.4, y + .16, s * (w - .35) + .12, .4); }
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) { const y = -7 + r() * 20, w = y < 0 ? 10.6 : 11.1 - y * .13, p = tornPlate(.35 + r() * r() * 1.5, 1.1 + r() * 1.9, -s * (.1 + r() * .35), r); p.translate(28.5, y, s * (w - .1)); g.put('torn', p); }
    // corridor lamps
    for (const [x, y] of [[24, 3.68], [4, 3.68], [-16, 3.68], [14, .28], [-8, .28]]) { g.box('lamp', x - .3, y, -.12, x + .3, y + .1, .12); this.lamps.push(this.g.localToWorld(new THREE.Vector3(x, y - .3, 0))); }
    this.g.add(g.build(M)); this.g.traverse(o => { if (o.isMesh && /wall|floor|carpet|lamp/.test(o.name)) o.castShadow = true; }); this.furnish(r);
  }
  put(n, x, y, z, ry = 0, s = 1, solid = true, rx = 0, rz = 0) { if (n === 'old_bed_frame' || (n === 'painted_wooden_cabinet' && y === .7 && x !== 18) || (n === 'painted_wooden_nightstand' && x !== 5.2) || (n === 'dining_chair_02' && y === .7)) return; const o = this.A.obj(n, null, s); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); this.fg.add(o); if (solid) { o.updateMatrixWorld(true); const b = new THREE.Box3(); o.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox.clone(); q.applyMatrix4(this.inv.clone().multiply(m.matrixWorld)); b.union(q); } }); this.col(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z); } return o; }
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
  update(dt, cam) { if (cam) { const l = this.local(cam, this.tv || (this.tv = new THREE.Vector3())), d = Math.hypot(Math.max(0, Math.abs(l.x) - 32), Math.max(0, Math.abs(l.z) - 9)), on = d < (this.innerOn ? 48 : 42); if (on !== this.innerOn) { this.innerOn = on; for (const o of this.inner) o.visible = on; } } // furnishings are only drawn when close enough to see them
    for (const d of this.doors) if (d.open) d.p.rotation.y += (d.target - d.p.rotation.y) * Math.min(1, dt * 4); }
  within(l, m = 0) { return l.x > -32 - m && l.x < 30 + m && Math.abs(l.z) < 9.3 + m && l.y > -7.4 - m && l.y < 3.8 + m; }
  // capsule vs boxes in ship space. l = feet position. returns floor height
  collide(l, r, h, step, swim) {
    let floor = -1e9, ceil = 1e9; for (const c of this.C) { if (c.off) continue; if (l.x < c.x0 - r || l.x > c.x1 + r || l.z < c.z0 - r || l.z > c.z1 + r) continue;
      const top = c.y1, y0 = l.y, y1 = l.y + h; if (y1 <= c.y0) { if (l.x > c.x0 - r * .5 && l.x < c.x1 + r * .5 && l.z > c.z0 - r * .5 && l.z < c.z1 + r * .5) ceil = Math.min(ceil, c.y0); continue; } if (y0 >= top - step) { if (l.x > c.x0 - r * .7 && l.x < c.x1 + r * .7 && l.z > c.z0 - r * .7 && l.z < c.z1 + r * .7) floor = Math.max(floor, top); continue; }
      const kx = l.x - Math.max(c.x0, Math.min(c.x1, l.x)), kz = l.z - Math.max(c.z0, Math.min(c.z1, l.z)); if (kx && kz) { const q = Math.hypot(kx, kz); if (q < r) { l.x += kx / q * (r - q); l.z += kz / q * (r - q); } continue; } // round corners, so doorways guide you through
      const a = l.x - (c.x0 - r), b = c.x1 + r - l.x, d = l.z - (c.z0 - r), e = c.z1 + r - l.z, m = Math.min(a, b, d, e), up = swim ? y1 - c.y0 : 99; if (up < m && up < .7) { ceil = Math.min(ceil, c.y0); continue; } if (m === a) l.x = c.x0 - r; else if (m === b) l.x = c.x1 + r; else if (m === d) l.z = c.z0 - r; else l.z = c.z1 + r; }
    for (const q of this.ramps) if (l.x > q.x0 && l.x < q.x1 && l.z > q.z0 && l.z < q.z1) { const y = q.y0 + (q.y1 - q.y0) * (l.x - q.x0) / (q.x1 - q.x0); if (l.y > y - 1) floor = Math.max(floor, y); }
    return { floor, ceil };
  }
  ray(a, b) { // camera occlusion in ship space: returns fraction of a->b that is clear
    let t = 1; const d = b.clone().sub(a); for (const c of this.C) { if (c.off) continue; let t0 = 0, t1 = 1, hit = true; for (const [o, v, lo, hi] of [[a.x, d.x, c.x0, c.x1], [a.y, d.y, c.y0, c.y1], [a.z, d.z, c.z0, c.z1]]) { if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) { hit = false; break; } continue; } let p = (lo - o) / v, q = (hi - o) / v; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) { hit = false; break; } } if (hit && t0 > 1e-4) t = Math.min(t, t0); } return t;
  }
}
