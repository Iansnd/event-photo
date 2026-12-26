// The Meridian Star's hull, lofted like a real one: flat bottom, turned bilge, straight sides, raked stem and rounded transom, torn in two amidships
import * as THREE from 'three';
import { noise, clamp, ss } from './terrain.js';
import { lit } from './gfx.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t;
const KEEL = -8.3, BILGE = 3.4;
const saw = (y, s) => { const i = Math.floor(y), f = y - i, h = k => { const v = Math.sin((k + s) * 127.1) * 43758.5; return v - Math.floor(v); }, a = h(i), b = h(i + .5); return f < b * .8 + .1 ? a * f / (b * .8 + .1) : a * (1 - f) / (.9 - b * .8); }; // a split runs along a seam, then tears back across the plate
const jag = (y, s) => noise(y * .42, s, 3) * .9 + saw(y * .54, s) * 1.05 + saw(y * 1.3 + .4, s + 9) * .7 + noise(y * 5.3, s, 7) * .5; // strakes part at different places

// plan: stations from the closed end to the tear. Each half is drawn on z < 0 and mirrored
export function hullHalf(bow, tops) {
  const top = x => { const q = tops.find(d => x >= d[0] && x < d[1]) || (x < tops[0][0] ? tops[0] : tops[tops.length - 1]); return q; };
  const xs = []; if (bow) { for (let i = 0; i <= 26; i++) xs.push(46 - 20 * Math.pow(i / 26, 1.25)); for (let x = 25.2; x > 5; x -= .8) xs.push(x); for (let i = 0; i <= 18; i++) xs.push(4.6 - i * .26); } else { for (let i = 0; i <= 16; i++) xs.push(-100 - i); for (let x = -35; x < 24; x += .8) xs.push(x); for (let i = 0; i <= 22; i++) xs.push(24.2 + i * .28); }
  const steps = tops.slice(1).map(d => d[0]).filter(x => bow ? x < 25 : x > -35 && x < 24); for (const x of steps) { const i = xs.findIndex(v => v > -90 && Math.abs(v - x) < .41); if (i >= 0) xs.splice(i, 1, x - .001 * (bow ? -1 : 1), x + .001 * (bow ? -1 : 1)); }
  const nb = 5, na = 9, ny = 58, nt = 10, nr = nb + na + ny + nt, P = [], U = [], T = [], I = [];
  const beam = y => y > 5.9 ? 11.15 : 11.15 - .1 * ss(5.9, 1, y);
  const at = (x, y, w0) => { // half breadth and place along the ship, for a station and a height
    if (bow) { const stem = y < 0 ? lerp(33.5, 40.6, ss(KEEL - 2, 0, y)) : 40.6 + y * .43, B = y > 5.9 ? lerp(11.15, 10, ss(5.9, 11.3, y)) : beam(y), p = y > 0 ? 2.05 + y * .05 : 2.05, X = x > 4.7 ? 4.7 + (x - 4.7) / (46 - 4.7) * (stem - 4.7) : x, t = clamp((X - 5) / (stem - 5), 0, 1); return [X, B * (1 - Math.pow(t, p)) * w0]; }
    const end = -39.6 + 9 * ss(2.4, -7.5, y), B = (y > 5.9 ? lerp(11.15, top(Math.max(x, -37))[3], ss(5.9, 9.4, y)) : beam(y));
    if (x < -90) { const a = (-100 - x) / 16 * Math.PI / 2, k = 2 / 3.1, c = Math.pow(Math.cos(a), k), s = Math.pow(Math.sin(a), k), n = .74; return [lerp(-35.8, end, c), B * lerp(1, .8, ss(1, -7, y)) * Math.min(1, s) * w0]; }
    const f = ss(-14, -35.8, x); return [x < -20 ? lerp(-20, Math.max(end + 3.8, -35.8), (x + 20) / -15.8) : x, B * lerp(1, .8, ss(1, -7, y) * f) * w0]; };
  xs.forEach((x, i) => { const t = top(x < -90 ? -37 : x), hi = t[2]; for (let j = 0; j <= nr; j++) {
    let y, w = 1; if (j <= nb) { y = KEEL; w = j / nb * .68; } else if (j <= nb + na) { const a = (j - nb) / na * Math.PI / 2; y = KEEL + BILGE * (1 - Math.cos(a)); w = .68 + .32 * Math.sin(a); } else if (j <= nb + na + ny) y = lerp(KEEL + BILGE, 9, (j - nb - na) / ny); else y = lerp(9, hi, (j - nb - na - ny) / nt);
    let [X, z] = at(x, y, w), d = 9; // d: distance from the tear
    const e0 = bow ? 1.2 - jag(y + 40, 21) * .8 : 29 + jag(y, 11) - ss(6, 12, y) * 1.5, wx = bow ? 4.6 : 24.2, L = bow ? 4.68 : 6.16;
    if (bow ? x <= wx : x >= wx) { const k = Math.abs(x - wx) / L; X = lerp(wx, e0, k); d = Math.abs(e0 - X); const c = k * k; z += c * (noise(y * .7, X * .4, 13) * .8 + .15 + noise(y * 2.3, X, 15) * .22) * (y > KEEL + .2 ? 1 : 0); X += c * noise(y * 1.1, X * .5, 17) * .3; } else d = Math.abs(X - e0);
    if (y > KEEL + .2 && z > 1) z += noise(X * .21, y * .3, 19) * .10 + noise(X * .75, y * .8, 23) * .025 - Math.max(0, noise(X * .13 + 5, y * .22, 29) - .45) * 1.3 * ss(8, 4, y); // plates sprung and stove in
    P.push(X, y, -Math.max(0, z)); U.push(X, y); T.push(Math.min(d, 9)); } });
  const n = nr + 1; for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < nr; j++) { const a = i * n + j, b = a + n; if (bow) I.push(a, b, a + 1, b, b + 1, a + 1); else I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal, k = Math.floor(xs.length / 2) * n + nb + na + 12; if (N.getZ(k) > 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
  for (let i = 0; i < N.count; i++) if (P[i * 3 + 2] > -.002 && P[i * 3 + 1] > KEEL + .5) { N.setZ(i, 0); const l = Math.hypot(N.getX(i), N.getY(i)) || 1; N.setXYZ(i, N.getX(i) / l, N.getY(i) / l, 0); }
  return g;
}

// paint, plating, weld lines, dishing between the frames, rust that runs from every opening, weed at the waterline
export function hullSkin(A) {
  const m = new THREE.MeshStandardMaterial({ roughness: .6, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = S => {
    lit(S); S.uniforms.tRu = { value: A.t.rust }; S.uniforms.tRn = { value: A.t.rust_n };
    S.vertexShader = 'attribute float aT;varying float vT;varying vec3 vOp,vOn;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=normal;vT=aT;');
    S.fragmentShader = 'varying float vT;varying vec3 vOp,vOn;uniform sampler2D tRu,tRn;float hRo;vec3 hB;float hh(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*9731.7);}\n' + S.fragmentShader.replace('#include <map_fragment>', `
      if(!gl_FrontFacing&&vOp.y>.6&&vOp.y<4.&&vOp.x<28.){discard;} // cabins look out through the glass line
      vec3 an=abs(vOn);bool endw=an.x>an.z*1.4;vec2 p=endw?vec2(vOp.z,vOp.y):vec2(vOp.x,vOp.y);float side=1.-smoothstep(.55,.85,an.y);
      float dist=length(vViewPosition),n1=1.-smoothstep(10.,34.,dist),n2=1.-smoothstep(40.,130.,dist);
      vec3 a=texture2D(tRu,p*.27).rgb,b=texture2D(tRu,p*.071+.37).rgb,f=texture2D(tRu,p*1.13+.1).rgb;float g1=a.r,g2=b.r,g3=mix(.4,f.r,n1);
      float hy=vOp.y+(g1-.4)*.06;
      vec3 navy=vec3(.020,.042,.082),anti=vec3(.20,.040,.024),cream=vec3(.70,.685,.63),gold=vec3(.62,.36,.10);
      vec3 pc=hy<.95?anti:hy<1.12?vec3(.62,.60,.54):hy<5.9?navy:hy<6.12?gold:cream;
      // strakes of plate, each rolled and painted a shade apart
      float row=floor(p.y/1.85),off=hh(vec2(row,3.))*7.4;vec2 c=vec2((p.x+off)/7.4,p.y/1.85),id=floor(c),q=fract(c);float tone=hh(id+.5);
      pc*=.90+.20*tone;pc*=.86+.30*g2;pc=mix(pc,vec3(dot(pc,vec3(.33)))*1.25+.015,.22*smoothstep(.3,.75,g2)); // chalked by salt and sun
      vec2 e=vec2(min(q.x,1.-q.x)*7.4,min(q.y,1.-q.y)*1.85);vec2 w=vec2(fwidth(p.x),fwidth(p.y));float s1=smoothstep(.022+w.x,.0,e.x),s2=smoothstep(.022+w.y,.0,e.y);float seam=max(s1,s2)*side*n2;
      float fr=p.x/.76,fk=sin(fr*6.2832);
      // corrosion: blooms, then runs straight down with the rain
      float run=texture2D(tRu,vec2(p.x*.42,p.y*.018+.2)).r,run2=texture2D(tRu,vec2(p.x*1.7,p.y*.05)).g;
      float drop=1.-fract((p.y+.2)/1.85);float rs=smoothstep(.45,.68,run*.8+run2*.25)*(1.-.75*drop);
      float bloom=smoothstep(.60,.80,g2*.55+g1*.42+.10*smoothstep(4.,0.,vOp.y)+.05*seam);
      float tear=smoothstep(2.6,.0,vT+(g1-.45)*2.2),bare=smoothstep(.34,.04,vT+(g3-.4)*.5);
      vec3 rust=mix(vec3(.115,.045,.020),vec3(.36,.155,.055),g3*.8+g1*.35);float rk=clamp(max(bloom,tear)+rs*.42,0.,1.)*side;
      float edge=smoothstep(.12,.5,rk)*smoothstep(.95,.5,rk);
      vec3 col=mix(pc,pc*vec3(.80,.62,.46),rs*.5*side);col=mix(col,rust,smoothstep(.34,.60,rk));col*=1.-.22*edge;
      col=mix(col,vec3(.30,.29,.28)*(.5+.8*g3),bare*.65);
      // long scrapes from the reef, down to primer
      float sc=texture2D(tRu,vec2(p.x*.05+p.y*.012,p.y*.9+p.x*.03)).b;float scr=smoothstep(.70,.80,sc)*smoothstep(4.6,2.2,vOp.y)*side;col=mix(col,vec3(.30,.13,.085),scr*.6);
      // white streaks of salt and gull below the rail
      float salt=smoothstep(.62,.78,texture2D(tRu,vec2(p.x*.9+.5,p.y*.04)).r)*step(vOp.y,5.9)*side;col=mix(col,vec3(.52,.53,.52),salt*.16);
      col*=1.-.42*seam;
      float wet=smoothstep(1.5,.15,vOp.y+(g2-.4)*1.4);float weed=smoothstep(.75,-.5,vOp.y+(g1-.4)*1.5);
      vec3 wd=mix(vec3(.030,.055,.018),vec3(.13,.15,.065),g3*g1*2.);float bar=smoothstep(.55,.72,g3)*smoothstep(.5,-.6,vOp.y)*n1;wd=mix(wd,vec3(.42,.40,.34),bar*.7);
      col=mix(col,wd,weed*(.62+.3*g2));col*=mix(1.,.62,wet);
      if(!gl_FrontFacing){float rib=smoothstep(.40,.46,abs(fract(p.x/.76)-.5)),st=smoothstep(.42,.47,abs(fract(p.y/.92)-.5));col=mix(vec3(.33,.34,.30)*(.5+.7*g1),rust,smoothstep(.40,.62,g2*.6+g1*.5+tear*.4));col*=1.-.55*max(rib,st*.7);}
      diffuseColor.rgb=col;hRo=mix(mix(.42+.25*g2,.93,smoothstep(.3,.6,rk)),.24,wet*(1.-weed*.4));hRo=mix(hRo,.38,bare*.6);
      vec3 tx=endw?vec3(0.,0.,1.):vec3(1.,0.,0.),nt=texture2D(tRn,p*.6).rgb*2.-1.;
      hB=tx*cos(fr*6.2832)*.045*side*n2*(.4+.9*tone)+vec3(0.,1.,0.)*(q.y-.5)*-.05*side*n2; // thin plate sinks between the ribs
      hB+=(tx*nt.x+vec3(0.,nt.y,0.))*(.10+.75*smoothstep(.3,.65,rk)+.35*weed)*n1;hB+=(tx*s1*sign(q.x-.5)+vec3(0.,s2*sign(q.y-.5),0.))*.28*n1*side;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=hRo;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(mat3(hMod)*hB,0.)).xyz);');
    S.fragmentShader = 'varying mat3 hModv;\n#define hMod hModv\n' + S.fragmentShader; S.vertexShader = 'varying mat3 hModv;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhModv=mat3(modelMatrix);');
  };
  m.customProgramCacheKey = () => 'hullskin'; return m;
}

function sign(draw, w, h) { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); m.onBeforeCompile = lit; const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.receiveShadow = true; return o; }
const wear = (x, w, h, n) => { x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.globalAlpha = .3 + Math.random() * .6; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 1 + Math.random() * 7, 1 + Math.random() * 16, 0, 0, 7); x.fill(); } };

export function hullGear(g, grp, bow, r, plate) { // everything bolted to the outside of the plating
  const put = (k, q, m) => { if (m) q.applyMatrix4(m); return g.put(k, q); }, M4 = () => new THREE.Matrix4();
  if (!bow) {
    // twin screws and a rudder under the counter
    for (const s of [-1, 1]) { const x = -31.6, y = -5.6, z = s * 4.2; g.cyl('steel', x + 3.6, y + .15, z, .26, 7, 'x', .26, 12); g.box('red', x + 2.2, y, z - .12, x + 3.2, -3.4, z + .12, .2); const hub = new THREE.SphereGeometry(.52, 14, 10); hub.scale(1.5, 1, 1); put('brass', hub, M4().makeTranslation(x, y, z));
      for (let i = 0; i < 5; i++) { const b = new THREE.SphereGeometry(1, 12, 8); b.scale(.10, 1.02, .52); b.translate(0, 1.25, 0); b.rotateY(.55 * s); b.rotateX(i / 5 * Math.PI * 2 + .3); put('brass', b, M4().makeTranslation(x, y, z)); } }
    g.box('red', -36.6, -7.4, -.22, -33.8, -2.2, .22, .2); g.cyl('steel', -34.6, -2.2, 0, .3, 2.4, 'y', .3, 12);
    const n = sign((x, w, h) => { x.fillStyle = '#e8dcc0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 ' + h * .46 + 'px Georgia,serif'; x.letterSpacing = '16px'; x.fillText('MERIDIAN STAR', w / 2, h * .34); x.font = '600 ' + h * .22 + 'px Georgia,serif'; x.letterSpacing = '14px'; x.fillText('VALPARAÍSO', w / 2, h * .76); wear(x, w, h, 90); }, 11, 2.5); n.rotation.y = -Math.PI / 2; n.position.set(-39.74, 3.9, 0); grp.add(n);
    for (const s of [-1, 1]) for (const z of [2.2, 4.6]) { g.box('glass', -39.72, 7.2, s * z - .7, -39.62, 8.5, s * z + .7); for (const [y0, y1, z0, z1] of [[7.1, 7.2, -.8, .8], [8.5, 8.6, -.8, .8], [7.2, 8.5, -.8, -.7], [7.2, 8.5, .7, .8]]) g.box('white', -39.78, y0, s * z + z0, -39.6, y1, s * z + z1, .3); }
  } else {
    // stockless anchor home in its hawse, the other run out on its chain
    for (const s of [-1, 1]) { const x = 34.5, y = 7.0, z = s * 6.15, yaw = s * .52; const at = (q, a, b, c) => { q.translate(a, b, c); q.rotateX(s * -.02); q.rotateY(yaw); q.translate(x, y, z); return q; };
      put('steel', at(new THREE.TorusGeometry(.62, .16, 8, 20), 0, 0, s * .05)); put('dark', at(new THREE.CircleGeometry(.6, 18).rotateY(s < 0 ? Math.PI : 0), 0, 0, s * .06));
      if (s < 0) { put('dark', at(new THREE.BoxGeometry(.26, 1.9, .24), 0, -.75, s * .3)); put('dark', at(new THREE.BoxGeometry(1.9, .42, .42), 0, -1.7, s * .32)); for (const k of [-1, 1]) { const f = new THREE.ConeGeometry(.26, 1.35, 5); f.rotateZ(k * -.22); put('dark', at(f, k * .82, -1.05, s * .42)); } }
      else for (let i = 0; i < 26; i++) { const l = new THREE.TorusGeometry(.16, .045, 5, 10); l.scale(.75, 1.25, 1); if (i % 2) l.rotateY(Math.PI / 2); l.translate(x + i * .06, y - .3 - i * .31, z + s * (.35 + i * .05)); g.put('dark', l); } }
    // decks and cabins laid open where she parted, no two torn back to the same line
    const lv = [[-3, 9.6], [.6, 10.4], [4.1, 10.5], [7.1, 10.2], [10.1, 9.7]]; g.box('dark', 12.8, -7.6, -10.2, 13, 11, 10.2);
    lv.forEach(([y, w], k) => { for (let i = 0, z = -w; z < w - .05; i++) { const z1 = Math.min(w, z + 1.4 + r() * 2.2), e = 1.4 + r() * 3.4, sag = r() < .3 ? r() * .5 : 0; const q = new THREE.BoxGeometry(12.9 - e, .22, z1 - z, 4, 1, 1), p = q.attributes.position; for (let v = 0; v < p.count; v++) { const t = clamp(.5 - p.getX(v) / (12.9 - e), 0, 1); p.setY(v, p.getY(v) - sag * t * t * 2); } q.translate((12.9 + e) / 2, y - .11, (z + z1) / 2); q.computeVertexNormals(); g.put('floor', q); z = z1; }
      for (let z = -w + .4; z < w - 1; ) { const z1 = z + 2.4 + r() * 1.5, e = 3.2 + r() * 4.5, u = r(); if (r() < .85) g.box(r() < .5 ? 'wall' : 'white', e, y, z - .05, 12.8, y + (r() < .25 ? 1.6 + r() : 2.8), z + .05, .34); if (k < 4) { const b = 6 + r() * 4; if (u < .45) { g.box('steel', b, y + .3, z + .3, b + 1.9, y + .36, z + 1.2); g.box('carpet', b + .05, y + .36, z + .33, b + 1.85, y + .52, z + 1.17); } else if (u < .7) g.box('wood', b, y, z + .15, b + .6, y + 1.9, z + 1.1, .5); if (r() < .3) { const c = new THREE.BoxGeometry(1.2, .06, .7); c.rotateY(r() * 3); c.rotateZ(.5); c.translate(b - 2, y + .35, z + 1.6); g.put('wood', c); } } z = z1; }
      for (let i = 0; i < 9; i++) { const p = plate(.4 + r() * r() * 1.6, .9 + r() * 1.7, -.3 - r() * .4, r); p.rotateX(-Math.PI / 2); p.rotateY(Math.PI); p.translate(2.6 + r(), y - .1, (r() - .5) * 2 * w); g.put('torn', p); }
      for (let i = 0; i < 9; i++) { const z = (r() - .5) * 1.9 * w, L = .8 + r() * 2.6, cv = new THREE.CatmullRomCurve3([V(5, y + 2.6, z), V(2.4, y + 2.5, z), V(1.8 - r() * .6, y + 2.2 - L * .4, z + r() - .5), V(1.9 - r(), y + 2.3 - L, z + r() * 1.4 - .7)]); g.put(i % 3 ? 'dark' : 'steel', new THREE.TubeGeometry(cv, 12, i % 3 ? .02 : .05 + r() * .04, 6)); } });
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const y = -7 + r() * 17, p = plate(.4 + r() * r() * 1.5, 1.1 + r() * 1.7, s * (.1 + r() * .35), r); p.rotateY(Math.PI); p.translate(2.6, y, s * 10.6); g.put('torn', p); }
  }
}
