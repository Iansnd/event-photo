// Limestone towers and cliffs around each island: sculpted and lit offline, drawn as light meshes with baked colour, shade and relief
import * as THREE from 'three';
import { U, lit } from './gfx.js';
import { rng } from './terrain.js';
import { Massif } from './massif.js';

// [bearing from the landing beach's sea view (+ is right), distance, model 0-3 tower / 4 cliff, scale, height scale]
const FIRST = [[-.74, 345, 4, 1.05, 1.1], [-.46, 440, 1, 1, 1], [-.33, 520, 0, 1.25, 1.02], [-.17, 640, 3, .95, .72], [.10, 720, 2, .8, .85], [.21, 560, 0, 1.3, .86], [.36, 790, 2, 1.1, 1.05], [.50, 380, 3, 1.15, 1], [.60, 420, 1, .95, .82], [.70, 470, 2, .75, 1], [-.95, 700, 2, 1.5, 1.4], [.95, 640, 1, 1.4, 1.2], [-.05, 980, 1, 1.7, 1.1], [1.35, 420, 3, 1.1, .9], [-1.6, 420, 1, 1.2, 1], [2.1, 480, 2, 1, 1], [3, 520, 3, 1.3, 1.1], [-2.4, 450, 0, 1.6, 1]];

export class Karst {
  constructor(A, q) {
    this.mas = new Massif(A); this.A = A; this.g = new THREE.Group(); this.items = []; this.q = q; const P = A.g.karst.scene.userData.plants || A.g.karst.parser.json.scenes[0].extras.plants; this.plants = P;
    this.m = [0, 1, 2, 3, 4].map(k => { const m = new THREE.MeshStandardMaterial({ map: A.t['karst' + k], normalMap: A.t['karst' + k + '_n'], normalMapType: THREE.ObjectSpaceNormalMap, roughness: .96, metalness: 0 });
      m.onBeforeCompile = s => { lit(s); s.uniforms.uSunCol = U.uSunCol; s.uniforms.uAmb = U.uAmb; s.uniforms.uFxK = U.uFx; s.vertexShader = 'varying vec3 vKw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKw=(modelMatrix*vec4(position,1.)).xyz;');
        s.fragmentShader = 'varying vec3 vKw;uniform vec3 uSunCol,uAmb;uniform sampler2D uFxK;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{float n=texture2D(uFxK,vec2(vKw.x+vKw.z,vKw.y)*.05).g;{float l=dot(diffuseColor.rgb,vec3(.333)),gn=smoothstep(.0,.05,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));vec3 pale=mix(vec3(l),diffuseColor.rgb,.42)*vec3(1.30,1.27,1.16);diffuseColor.rgb=mix(pale,diffuseColor.rgb,gn);}float s2=texture2D(uFxK,vec2((vKw.x-vKw.z)*.05,vKw.y*.007)).g;diffuseColor.rgb*=(.72+.5*n)*mix(.55,1.15,smoothstep(.3,.65,s2));float w=smoothstep(2.6,.2,vKw.y+n*1.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.04,.028),w*.85);}')
          .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*(uSunCol*vec3(.022,.019,.015)+uAmb*.03);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'karst'; return m; });
  }
  build(isl, flora) {
    this.g.clear(); this.items = []; const S = isl.spec, L = [], r = rng(S.seed * 31 + 3); { const m = this.mas.build(isl, flora); if (m) this.g.add(m); } if (S.karst === 0) return;
    if (S.cove) L.push(...FIRST); else { const n = S.karst ?? 13, a = r() * 6.28; for (let i = 0; i < n; i++) { const k = r() < .16 ? 4 : Math.floor(r() * 4); L.push([a + (i + r() * .8) / n * 6.28, 330 + r() * r() * 620, k, .8 + r() * .8, .6 + r() * .6]); } }
    for (const [b, d, k, s, h] of L) {
      const a = isl.a0 + b, x = Math.cos(a) * d, z = Math.sin(a) * d, o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = k === 4 ? Math.atan2(-x, -z) : (b * 7.3 + d) % 6.28; o.scale.set(s, s * h, s); o.updateMatrixWorld(true);
      const ms = [0, 1, 2].map(l => { const m = new THREE.Mesh(this.A.mesh('karst', `k${k}_${l}`).geometry, this.m[k]); m.castShadow = false; m.receiveShadow = false; m.visible = false; o.add(m); return m; }); this.g.add(o); this.items.push({ o, ms, x, z, R: 60 * s });
      const P = this.plants[k], v = new THREE.Vector3(), step = d > 600 ? 2 : 1; for (let i = 0; i < P.length; i += 4 * step) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(o.matrixWorld); const hi = P[i + 1] > 62 || k === 4; if (!hi && r() < .35) continue; const y0 = hi ? .5 : 1.4, w = hi ? 1 : .4 + r() * .55, dx = hi ? 0 : (x - v.x) * .09, dz = hi ? 0 : (z - v.z) * .09; flora.add('far', v.x + dx, v.y - y0, v.z + dz, w * P[i + 3] * (step > 1 ? 1.35 : 1) * Math.sqrt(s), r() * 6.28); }
    }
  }
  update(c) { this.mas.shadow(10); for (const t of this.items) { const d = Math.hypot(t.x - c.x, t.z - c.z) - t.R, l = d < 260 ? 0 : d < 620 ? 1 : 2; t.ms.forEach((m, i) => { m.visible = i === l; }); } }
}
