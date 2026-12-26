// Light inside the wreck: soft lamp shadows and contact shading from a height map of the furniture, and a reflection probe that follows Jack from room to room
import * as THREE from 'three';
import { U } from './gfx.js';
import { ROOMS } from './ship.js';

export class ShipLight {
  constructor(W, gfx) {
    this.W = W; this.gfx = gfx; const r = gfx.r, L = W.light; this.L = L;
    // furniture heights over each deck: the main deck in the lower half of the map, the crew deck in the upper
    const w = 1024, h = 640, rt = this.hrt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
    const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; s.children = [W.rooms, W.fg]; const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uShip: { value: W.inv }, uF: { value: 0 } }, vertexShader: 'uniform mat4 uShip;uniform float uF;varying float vH;void main(){vec4 q=uShip*modelMatrix*vec4(position,1.);vH=q.y-uF;gl_Position=vec4((q.x+1.)/31.,q.z/9.4,1.-clamp(vH/2.6,0.,1.)*1.9,1.);}', fragmentShader: 'varying float vH;void main(){if(vH<0.||vH>2.58)discard;gl_FragColor=vec4(vH);}' }); s.overrideMaterial = mat;
    const keep = this.save(); r.setClearColor(0, 0); const c = new THREE.Camera(); const fr = []; W.g.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; fr.push(o); } });
    [.7, -3].forEach((f, i) => { mat.uniforms.uF.value = f; rt.viewport.set(0, i * h / 2, w, h / 2); rt.scissor.copy(rt.viewport); rt.scissorTest = true; r.setRenderTarget(rt); r.clear(); r.render(s, c); mat.uniformsNeedUpdate = true; });
    for (const o of fr) o.frustumCulled = true; this.restore(keep); mat.dispose(); L.tH.value = rt.texture;
    this.crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cc = new THREE.CubeCamera(.12, 260, this.crt); this.cc.coordinateSystem = r.coordinateSystem; this.cc.updateCoordinateSystem();
    this.ps = new THREE.Scene(); this.ps.matrixWorldAutoUpdate = false; this.room = null; this.face = 6; this.t = 0; this.capture(this.pick(V3(24, 2.2, 5)), true);
  }
  save() { const r = this.gfx.r; return { t: r.getRenderTarget(), c: r.getClearColor(new THREE.Color()), a: r.getClearAlpha(), au: r.autoClear, tm: r.toneMapping, sh: r.shadowMap.autoUpdate, nu: r.shadowMap.needsUpdate, i: r.info.autoReset }; }
  restore(k) { const r = this.gfx.r; r.setRenderTarget(k.t); r.setClearColor(k.c, k.a); r.autoClear = k.au; r.toneMapping = k.tm; r.shadowMap.autoUpdate = k.sh; r.shadowMap.needsUpdate = k.nu; r.info.autoReset = k.i; }
  pick(l) { // the room (or stretch of corridor) nearest to a point in ship space
    const y0 = l.y > .5 ? .7 : -3, y1 = y0 + 3.06; if (Math.abs(l.z) < 1.55 && l.x < 28) { const k = Math.max(-28, Math.min(24, Math.round(l.x / 8) * 8)); return { id: 'c' + y0 + k, a: V3(-32, y0, -1.55), b: V3(28, y1, 1.55), p: V3(k + .6, y0 + 1.7, 0) }; }
    let bi = 0, bd = 1e9; ROOMS.forEach(([a, b], i) => { const d = Math.max(a - l.x, 0, l.x - b); if (d < bd) { bd = d; bi = i; } }); const [a, b] = ROOMS[bi], s = l.z > 0 ? 1 : -1; return { id: 'r' + y0 + bi + s, a: V3(a, y0, s > 0 ? 1.6 : -9.2), b: V3(b, y1, s > 0 ? 9.2 : -1.6), p: V3((a + b) / 2, y0 + 1.65, s * 4.9) };
  }
  shoot(f) { const r = this.gfx.r, k = this.save(), S = this.ps, W = this.W; S.children = [W.g, ...this.gfx.scene.children.filter(o => o.isLight)]; S.environment = this.gfx.scene.environment; S.environmentIntensity = .6; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.toneMapping = THREE.NoToneMapping; const a = U.uAmb.value; r.setClearColor(new THREE.Color(a.x ?? a.r, a.y ?? a.g, a.z ?? a.b).multiplyScalar(1.5), 1); r.autoClear = true; r.setRenderTarget(this.crt, f); r.render(S, this.cc.children[f]); this.restore(k); }
  capture(room, now) { this.next = room; W3.copy(room.p).applyMatrix4(this.W.g.matrixWorld); this.cc.position.copy(W3); this.cc.updateMatrixWorld(true); this.face = 0; if (now) { while (this.face < 6) this.shoot(this.face++); this.finish(); } }
  finish() { const pm = this.gfx.pm, k = this.save(), old = this.ert; this.ert = pm.fromCubemap(this.crt.texture); this.restore(k); const R = this.room = this.next; this.L.uBA.value.copy(R.a); this.L.uBB.value.copy(R.b); this.L.uPr.value.copy(R.p); for (const m of this.W.lampMats) { const had = m.envMap; m.envMap = this.ert.texture; m.envMapIntensity = this.ei ?? 1.7; if (!had) m.needsUpdate = true; } old?.dispose(); this.t = 0; }
  cull(l) {
    const W = this.W, inside = Math.abs(l.z) < 10.6 && l.x < 31 && l.x > -33 && l.y < 4.3, up = l.y > .45, near = Math.abs(l.z) < 24, see = (x, u, i) => inside ? (u === up ? Math.abs(x - l.x) < 17.5 : Math.abs(x - l.x) < 8) : (i === 0 && l.x > 14) || (u && near && Math.abs(x - l.x) < 11); for (const c of W.chunks) c.g.visible = see(c.x, c.up, c.i);
    for (const o of W.fg.children) o.visible = see(o.position.x, o.position.y > .5, o.position.x > 19.6 ? 0 : 1); for (const k in W.flood.meshes) for (const m of W.flood.meshes[k]) m.visible = inside || (l.x > 0 && l.x < 60);
  }
  update(dt, cam) { // one face a frame, so walking through a door never hitches
    this.t += dt; const l = L3.copy(cam).applyMatrix4(this.W.inv); this.L.uCamL.value.copy(l); this.cull(l); { const out = l.x > 32 || l.x < -33 || Math.abs(l.z) > 10 || l.y > 4.4, nt = U.uNight.value, e = 1.7 * (1 - (out ? .93 : .65) * nt); { const k = 1 - (out ? .9 : .68) * nt; this.L.uLampK.value += (k - this.L.uLampK.value) * Math.min(1, dt * 1.5); } this.ei = this.ei === undefined ? e : this.ei + (e - this.ei) * Math.min(1, dt * 1.5); if (Math.abs(this.ei - this.eo || 9) > .01) { this.eo = this.ei; for (const m of this.W.lampMats) if (m.envMap) m.envMapIntensity = this.ei; } } if (l.lengthSq() > 70 * 70) return;
    if (this.face < 6) { this.shoot(this.face++); if (this.face === 6) this.finish(); return; } const p = this.pick(l); if (p.id !== this.room.id || this.t > 45) this.capture(p);
  }
  dispose() { this.hrt.dispose(); this.crt.dispose(); this.ert?.dispose(); }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), W3 = V3(), L3 = V3();
