// The great cliff behind the beach: fluted limestone peaks, grassy ridge tops, forest round the foot, and its own moving sun shadow
import * as THREE from 'three';
import { U, lit } from './gfx.js';
import { rng, ss, lerp, clamp, noise, fbm } from './terrain.js';

const W = 190, SZ = 470, C = SZ / W, rdg = (x, y, s) => { let a = 0, f = 1, g = .55, p = 1; for (let i = 0; i < 4; i++) { let n = 1 - Math.abs(noise(x * f, y * f, s + i) * 2 - 1); n *= n; a += n * g * p; p = n; f *= 2.1; g *= .5; } return a; };

export class Massif {
  constructor(A) {
    this.un = { tA: { value: A.terA }, uFxK: U.uFx, uSunCol: U.uSunCol, uAmb: U.uAmb }; const m = this.m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = s => { lit(s); Object.assign(s.uniforms, this.un); s.vertexShader = 'attribute vec2 shade;varying vec2 vSh;varying vec3 vP,vNn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vNn=normal;vSh=shade;');
      s.fragmentShader = 'precision highp sampler2DArray;uniform sampler2DArray tA;uniform sampler2D uFxK;uniform vec3 uSunCol,uAmb;varying vec2 vSh;varying vec3 vP,vNn;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `{vec3 n=normalize(vNn),w=pow(abs(n),vec3(4.));w/=w.x+w.y+w.z;float a1=texture2D(uFxK,vP.xz*.011).g,a2=texture2D(uFxK,vec2(vP.x+vP.z*.6,vP.y*.35)*.03).g,st=texture2D(uFxK,vec2((vP.x-vP.z)*.055,vP.y*.006)).g,s2=texture2D(uFxK,vec2((vP.x+vP.z)*.021,vP.y*.004)).g;
          vec3 q=vP*.045;vec4 rk=texture(tA,vec3(q.zy,4.))*w.x+texture(tA,vec3(q.xz,4.))*w.y+texture(tA,vec3(q.xy,4.))*w.z;q=vP*.0131+.3;rk=rk*.5+.5*(texture(tA,vec3(q.zy,4.))*w.x+texture(tA,vec3(q.xz,4.))*w.y+texture(tA,vec3(q.xy,4.))*w.z);
          float l=dot(rk.rgb,vec3(.333));vec3 rock=mix(vec3(l),rk.rgb,.55)*vec3(1.18,1.07,.90);rock*=mix(.38,1.15,smoothstep(.28,.68,st*.65+s2*.35));rock=mix(rock,rock*vec3(1.12,.93,.70),smoothstep(.5,.75,a2)*.6);rock*=.75+.5*rk.a;
          vec3 g1=texture(tA,vec3(vP.xz*.07,3.)).rgb,g2=texture(tA,vec3(vP.xz*.019+.4,3.)).rgb;vec3 gr=(g1*.5+g2*.5)*mix(vec3(.75,.95,.55),vec3(1.45,1.35,.7),a1);
          float gk=smoothstep(.38,.56,n.y+(a1-.5)*.35+(a2-.5)*.35);gk=max(gk,smoothstep(.62,.8,a2+n.y*.3)*.7*smoothstep(.16,.34,n.y));vec3 cc=mix(rock,gr,gk);float bs=smoothstep(3.2,.8,vP.y+a2*2.);cc=mix(cc,vec3(.42,.36,.27),bs*step(.45,n.y));cc=mix(cc,vec3(.05,.05,.04),smoothstep(1.,.1,vP.y)*(1.-step(.45,n.y)));diffuseColor.rgb=cc;}`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=vSh.y;reflectedLight.directSpecular*=0.;reflectedLight.indirectDiffuse*=vSh.x;reflectedLight.indirectSpecular*=0.;')
        .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*uSunCol*vec3(.040,.034,.026)*vSh.x;\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'massif';
  }
  build(isl, flora) {
    this.free(); const S = isl.spec, L = isl.L; if (S.karst === 0 || L.H < 12 || L.volcano) return null; const r = rng(S.seed * 71 + 9), sd = S.seed * 13 % 900, k = S.cove ? 1 : .7 + r() * .4, b = isl.a0 + Math.PI + (S.cove ? -.34 : (r() - .5) * 1.5), d = L.R + 225, cx = Math.cos(b) * d, cz = Math.sin(b) * d, n = W + 1;
    // peaks strung along a bent ridge line, the tallest off centre
    const px = -Math.sin(b), pz = Math.cos(b), T = []; for (let i = 0; i < 9; i++) { const u = (i / 8 - .5) * 2 + (r() - .5) * .18, e = 1 - Math.pow(Math.abs(u - .12), 1.6) * .72, o = (r() - .5) * 50; T.push([px * u * 150 + Math.cos(b) * o, pz * u * 150 + Math.sin(b) * o, 330 * k * e * (.66 + .42 * r()), 74 + 46 * e + r() * 24]); }
    const H = this.H = new Float32Array(n * n), rough = (x, z) => { let m = 0, y = 0; const wx = x + (fbm(x * .013, z * .013, 3, sd) - .5) * 42, wz = z + (fbm(x * .013 + 9, z * .013, 3, sd + 5) - .5) * 42;
      for (const [tx, tz, h, R] of T) { const ex = wx - tx, ez = wz - tz, q = Math.hypot(ex, ez), a = Math.atan2(ez, ex), fl = .40 - rdg(a * R / 46, q * .005, sd + 20), f2 = .40 - rdg(a * R / 17, q * .008, sd + 31), s = 1 - q / (R * 1.28) + (fl * .20 + f2 * .055) * ss(6, 50, q), v = clamp((s - .17) / .83, 0, 1); const c = 24 * ss(0, .22, s) + (h - 24) * (.70 * Math.pow(ss(0, .52, v), .8) + .30 * Math.pow(v, 1.15)); if (c > m) { y = m; m = c; } else if (c > y) y = c; } return m + y * .05; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / W - .5) * SZ, z = (j / W - .5) * SZ, y = rough(x, z), e = 1 - Math.max(Math.abs(x), Math.abs(z)) / (SZ / 2); H[j * n + i] = y < .5 ? -7 : (y + (.4 - rdg(x * .014, z * .014, sd + 50)) * 30 * ss(20, 80, y) + (fbm(x * .07, z * .07, 3, sd + 60) - .5) * 6 * ss(4, 30, y)) * ss(0, .08, e) - 2.5; }
    for (let k = 0; k < 2; k++) { const O = H.slice(); for (let j = 1; j < W; j++) for (let i = 1; i < W; i++) { const q = j * n + i, m = (O[q - 1] + O[q + 1] + O[q - n] + O[q + n]) / 4; if (O[q] > 24) H[q] = O[q] + (m - O[q]) * (O[q] > m ? .75 : .25); } } // weather the crests round, leave the gullies sharp
    const P = new Float32Array(n * n * 3), Nn = new Float32Array(n * n * 3), I = [], at = (i, j) => H[clamp(j, 0, W) * n + clamp(i, 0, W)]; this.sh = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, h = H[q]; P[q * 3] = (i / W - .5) * SZ; P[q * 3 + 1] = h; P[q * 3 + 2] = (j / W - .5) * SZ; const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * C), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * C), l = Math.hypot(gx, 1, gz); Nn[q * 3] = -gx / l; Nn[q * 3 + 1] = 1 / l; Nn[q * 3 + 2] = -gz / l;
      let o = 0; for (let a = 0; a < 8; a++) { const ca = Math.cos(a * .785), sa = Math.sin(a * .785); let m = 0; for (const t of [1.5, 3, 6, 11]) m = Math.max(m, (at(Math.round(i + ca * t), Math.round(j + sa * t)) - h) / (t * C)); o += m / Math.sqrt(1 + m * m); } this.sh[q * 2] = clamp(1.12 - o / 8 * 1.15, .16, 1); this.sh[q * 2 + 1] = 1; }
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const q = j * n + i; if (H[q] < -4 && H[q + 1] < -4 && H[q + n] < -4 && H[q + n + 1] < -4) continue; Math.abs(H[q] - H[q + n + 1]) < Math.abs(H[q + 1] - H[q + n]) ? I.push(q, q + n, q + n + 1, q, q + n + 1, q + 1) : I.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('shade', this.att = new THREE.BufferAttribute(this.sh, 2)); g.setIndex(I); g.computeBoundingSphere(); const o = this.mesh = new THREE.Mesh(g, this.m); o.position.set(cx, 0, cz); o.castShadow = o.receiveShadow = false; this.sun = null; this.row = -1;
    let c = 0; for (let t = 0; t < 15000 && c < 1500; t++) { const i = Math.floor(r() * W), j = Math.floor(r() * W), q = j * n + i, h = H[q], ny = Nn[q * 3 + 1], low = h < 34; if (h < 3 || ny < (low ? .55 : .40)) continue; if (!low && r() > .5) continue; if (fbm(i * .09, j * .09, 2, sd + 80) < (low ? .28 : .42)) continue; const jx = (r() - .5) * C, jz = (r() - .5) * C; flora.add('far', cx + P[q * 3] + jx, h - 1.1, cz + P[q * 3 + 2] + jz, (low ? .85 : .5) + r() * .55, r() * 6.28); c++; }
    this.shadow(1e9); return o;
  }
  free() { this.geo?.dispose(); this.geo = this.mesh = null; }
  shadow(rows) { // a few rows a frame: how much of the sun each point can see past the ridges
    if (!this.mesh) return; const L = U.uSunDir.value, H = this.H, n = W + 1; if (this.row < 0) { if (this.sun && this.sun.dot(L) > .9994) return; this.sun = L.clone(); this.row = 0; } const S = this.sun, f = Math.hypot(S.x, S.z) || 1e-3, dx = S.x / f, dz = S.z / f, up = S.y / f * C;
    for (let e = Math.min(n, this.row + rows); this.row < e; this.row++) for (let i = 0; i < n; i++) { const q = this.row * n + i; let v = 1; if (S.y <= 0) v = 0; else for (let t = 1.5, h = H[q] + .8; t < 90; t += t < 12 ? 1 : 2.2) { const x = i + dx * t, z = this.row + dz * t, a = x | 0, b = z | 0; if (x < 0 || z < 0 || a >= W || b >= W) break; const y = h + up * t; if (y > 330) break; const u = x - a, w = z - b, k = b * n + a, g = (H[k] * (1 - u) + H[k + 1] * u) * (1 - w) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * w; v = Math.min(v, clamp((y - g) / (t * C * .07) + .5, 0, 1)); if (v <= 0) break; } this.sh[q * 2 + 1] = v; }
    if (this.row >= n) { this.row = -1; this.att.needsUpdate = true; }
  }
}
