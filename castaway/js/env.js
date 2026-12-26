// Time of day, sun/moon, weather and light levels
import * as THREE from 'three';
import { U } from './gfx.js';
import { ss, lerp } from './terrain.js';
export class Env {
  constructor(gfx, A) { this.g = gfx; this.A = A; this.t = 9; this.speed = 1; this.storm = 0; this.stormT = 0; this.key = ''; this.az0 = .6; this.fog = 1; this.inside = 0; this.day = 'sky_day'; this.flash = 0; this.nextBolt = 5; this.base = { fog: .0011, wave: 1, abs: [.42, .075, .06] }; }
  set(spec) { const w = spec.water || {}; this.base = { fog: spec.fog ?? .0011, wave: spec.wave ?? 1, mist: spec.mist, mistY: spec.mistY }; this.day = spec.sky || 'sky_day'; this.az0 = Math.PI / 2 + (spec.sunA ?? .9); this.t = spec.time ?? 9; this.storm = this.stormT = spec.storm || 0; U.uWaterAbs.value.set(...(w.abs || [.36, .085, .07])); U.uWaterDeep.value.set(...(w.deep || [.006, .042, .062])); U.uWaterShal.value.set(...(w.shal || [.045, .185, .175])); U.uFogTint.value.set(...(spec.fogTint || [1, 1, 1])); this.g.envGround.value.set(...(spec.bounce || [.30, .27, .2])); this.key = ''; }
  hours(h) { return (this.t % 24 + 24) % 24; }
  get night() { return U.uNight.value > .5; }
  update(dt, play = true) {
    if (play) this.t += dt * this.speed / 60; // one game hour per real minute
    const t = this.hours(), g = this.g; this.storm += Math.sign(this.stormT - this.storm) * Math.min(Math.abs(this.stormT - this.storm), dt * .06); const S = this.storm;
    const f = (t - 6) / 12, el = Math.max(.075, Math.sin(Math.min(1, Math.max(0, f)) * Math.PI) * .98), az = this.az0 + (f - .5) * 1.5; const ny = U.uNight.value = 1 - ss(4.9, 5.9, t) + ss(18.9, 20.1, t);
    U.uSunAz.value = az; const c = Math.cos(el); U.uSunDir.value.set(Math.cos(az) * c, Math.sin(el), Math.sin(az) * c); const gold = Math.max(1 - ss(6.6, 11, t), ss(14.6, 17.6, t));
    U.uSkyA.value = this.A.t[this.day]; U.uSkyB.value = this.A.t[t < 12 ? 'sky_eve' : 'sky_gold']; U.uSkyMix.value = gold; U.uStorm.value = S;
    const dusk = ss(5.4, 6.4, t) * (1 - ss(18.2, 19.2, t)); let I = 6.5 * dusk * (1 - S * .9); const L = U.uSunCol.value; L.set(1, lerp(.86, .66, gold), lerp(.68, .37, gold)).multiplyScalar(I); if (ny > .5) L.set(.16, .22, .34).multiplyScalar(1.5 * (ny * 2 - 1) * (1 - S * .8));
    U.uSkyGain.value = lerp(1, .62, S) * lerp(1, .85, gold);
    if (S > .55 && play) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = 3 + Math.random() * 11; this.flash = 1; this.onBolt?.(); } } this.flash = Math.max(0, this.flash - dt * (this.flash > .6 ? 7 : 2.2)); U.uFlash.value = this.flash > .6 && Math.random() < .3 ? 0 : this.flash * 1.4;
    g.sun.color.setRGB(L.x, L.y, L.z); g.sun.intensity = 1; U.uAmb.value.set(.62, .72, .82).multiplyScalar(lerp(lerp(1, .6, gold), .5, S) * lerp(1, .035, ny) * lerp(lerp(.80, 1, Math.max(S, ny)), 1, this.inside) + U.uFlash.value * .5);
    U.uMist.value.set((this.base.mist ?? .5) * (.55 + 1.2 * (1 - ss(6.4, 11.5, t)) + 1.1 * ss(16.5, 19, t) + S), this.base.mistY ?? 2); U.uCloudK.value = (1 - ny) * (1 - S) * .92; U.uFogDen.value = this.base.fog * .55 * (1 + S * 3.2) * (1 + ny * .4) * this.fog; U.uWind.value = lerp(.75, 3.4, S); U.uWave.value = this.base.wave * lerp(1, 2.6, S); U.uCaust.value = (1 - S * .8) * dusk;
    const key = [Math.round(t * 5), Math.round(S * 14), Math.round(ny * 14), this.day].join(); if (key !== this.key) { this.key = key; g.updateEnv(); }
    const target = lerp(lerp(1.02, 1.06, gold), 1.6, S) * lerp(1, 5.2, ny); const ex = target * (1 + this.inside * (g.under ? .7 : ny > .5 ? -.45 : .1)); U.uInside.value = this.inside; g.exposure += (ex - g.exposure) * Math.min(1, dt * 1.6); g.scene.environmentIntensity = lerp(lerp(.80, 1, Math.max(S, ny)), .38, this.inside) + U.uFlash.value * .6;
    g.sat = 1.08; g.cold = Math.max(S * .4, ny * .45);
  }
}
