// Castaway: game loop, survival rules, quests, saving
import * as THREE from 'three';
import { Gfx, QUALITY, U } from './gfx.js';
import { Assets } from './assets.js';
import { Flora } from './flora.js';
import { Env } from './env.js';
import { Karst } from './karst.js';
import { Coach } from './coach.js';
import { wake, mirror, feel, pack, unpack } from './native.js';
import { Litter } from './litter.js';
import { Player } from './player.js';
import { Stuff } from './structures.js';
import { Fx } from './fx.js';
import { World } from './world.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Cine } from './cine.js';
import { ss, clamp } from './terrain.js';
import { ISLANDS, ITEMS, TOOLS } from './data.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), KEY = 'castaway.save.1', OPT = 'castaway.opt';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { const s = JSON.stringify(v); localStorage.setItem(k, s); mirror(k, s); } catch { } }, del(k) { try { localStorage.removeItem(k); mirror(k, null); } catch { } } };

class Quest {
  constructor(G) { this.G = G; this.ph = 0; this.st = []; this.total = 0; }
  get phase() { return ISLANDS[this.G.isl]?.phases[this.ph]; }
  start(ph, restored) {
    const G = this.G; this.ph = ph; const P = this.phase; if (!P) return; this.st = P[1].map(o => ({ v: o.start?.wash || o.cond ? 0 : G.cnt[o.tag] || 0, done: false, left: o.limit })); for (const o of P[1]) if (o.start) this.effects(o.start, restored); P[1].forEach((o, i) => { if (this.st[i].v >= o.n) this.st[i].done = true; }); this.wait = 0; G.ui.quest(); if (!restored) G.save();
  }
  effects(s, r) { const G = this.G, E = G.env, W = G.world; if (s.storm !== undefined) E.stormT = s.storm; if (s.time !== undefined && !r) G.advance(s.time); if (s.fever && !G.cnt['use:medicine']) { G.fever = 1; G.ui.toast('You are running a fever', 'warn'); } if (s.wash) for (let i = 0; i < s.wash; i++) W.shore(1); if (s.erupt) { W.erupt = .01; G.audio.boom(1); G.player.shake = 1.2; } if (s.feed) for (const t of W.things) if (t.big && t.built) t.fuel = 100; if (s.emit) G.flags[s.emit] = 1; if (s.heli) W.callHeli(); }
  each(f) { const P = this.phase; if (P) P[1].forEach((o, i) => { if (!this.st[i].done) f(o, this.st[i], i); }); }
  wants(t) { let r = false; this.each(o => { if (o.tag === t) r = true; }); return r; }
  sleepObj() { let r = null; this.each(o => { if (o.tag === 'sleep') r = o; }); return r; }
  sleepTo() { const o = this.sleepObj(), h = this.G.env.hours(); return o?.to ? o.to % 24 : h > 16 || h < 5 ? 6.6 : 20; }
  sleepLabel() { return this.sleepTo() < 12 ? 'Sleep until morning' : 'Rest until evening'; }
  emit(tag, n = 1) { let hit = 0; this.each((o, s, i) => { if (o.tag === tag) { s.v += n; hit = 1; if (s.v >= o.n) this.finish(i); } }); if (hit) this.G.ui.quest(); }
  finish(i) { const s = this.st[i], o = this.phase[1][i]; if (s.done) return; s.done = true; this.total++; this.G.audio.done(); this.G.ui.quest(); this.G.save(); }
  update(dt) {
    const G = this.G, P = this.phase, p = G.player.pos; if (!P) return; let dirty = 0;
    this.each((o, s, i) => {
      if (o.alt && G.has(o.alt.slice(4))) return this.finish(i);
      if (o.tag.startsWith('go:')) { const q = Array.isArray(o.at) ? G.world.at(o.at) : G.world.isl.pois[o.at]; if (q && Math.hypot(q.x - p.x, q.z - p.z) < (o.r || 6)) { if (o.night && !(G.env.hours() > 19.2 || G.env.hours() < 5.3)) { if (!s.told) { s.told = 1; G.ui.toast('Come back up here after dark'); } } else this.finish(i); } }
      if (o.cond) { const ok = o.cond === 'shelter' ? G.world.roof(p) : (() => { const L = G.world.things.filter(t => t.big); return L.length && L.every(t => t.built && t.fuel > 0); })(); if (ok) { const a = Math.ceil(o.n - s.v); s.v += dt; if (Math.ceil(o.n - s.v) !== a) dirty = 1; if (s.v >= o.n) this.finish(i); } }
      if (s.left !== undefined) { const a = Math.floor(s.left); s.left -= dt; if (Math.floor(s.left) !== a) dirty = 1; if (s.left <= 0) { s.left = o.limit; G.ui.toast(o.fail, 'warn'); } }
    }); if (dirty) G.ui.quest();
    if (this.st.length && this.st.every(s => s.done)) { this.wait += dt; if (this.wait > 1.8) { const n = this.ph + 1; if (ISLANDS[G.isl].phases[n]) { G.audio.phase(); this.start(n); } else if (!this.over) { this.over = 1; G.islandDone(); } } }
  }
  markers() { const r = []; let others = 0; this.each(o => { if (o.tag !== 'launch') others++; }); this.each(o => { if (o.tag === 'launch' && others) return; const m = this.G.world.marker(o.at); if (m && !r.some(q => q.distanceTo(m) < 1.5) && r.length < 3) r.push(m); }); return r; }
}

class Game {
  constructor() {
    this.opt = { sens: 1, q: 'auto', ...store.get(OPT) }; this.inp = { x: 0, y: 0, kx: 0, ky: 0, look: { x: 0, y: 0 } }; this.mode = 'load'; this.isl = 0; this.inv = {}; this.cnt = {}; this.flags = {}; this.taken = {}; this.built = []; this.doors = []; this.stats = this.fresh(); this.perk = {}; this.day = 1; this.day0 = 0; this.locked = false; this.paused = false; this.fadeV = 1; this.fever = 0; this.hp = 0; this.dmg = 0; this.acc = []; this.quest = new Quest(this);
  }
  fresh() { return { hp: 100, food: 72, water: 58, stam: 100, maxStam: 100, breath: 32, maxBreath: 32, warm: 100 }; }
  tier() { const q = this.opt.q; if (QUALITY[q]) return q; const a = store.get('castaway.tier'); if (QUALITY[a]) return a; const co = matchMedia('(pointer:coarse)').matches, s = Math.min(screen.width, screen.height), mem = navigator.deviceMemory || 8; if (co) return s < 600 ? (mem < 4 ? 'low' : 'medium') : 'high'; return innerWidth > 1500 ? 'ultra' : 'high'; }
  // A page the phone closes for memory never gets to say goodbye: if the last run ended that way, come back lighter.
  watch(at) { this.at = at; if (!document.hidden) store.set('castaway.run', { at, tier: this.tierN, lite: this.lite }); }
  recover() {
    const r = store.get('castaway.run'), T = ['ultra', 'high', 'medium', 'low']; this.lite = store.get('castaway.lite') || 0;
    if (r) { this.lite++; store.set('castaway.lite', this.lite); this.fell = `${r.at}, ${r.tier}, ${this.lite}`; store.set('castaway.tier', T[Math.min(3, T.indexOf(r.tier) + 1)]); }
    const off = () => store.del('castaway.run'); addEventListener('pagehide', off); addEventListener('beforeunload', off); document.addEventListener('visibilitychange', () => document.hidden ? off() : this.watch(this.at));
  }
  async boot() {
    const cv = document.getElementById('c'), bar = document.querySelector('#load i'), say = document.querySelector('#load span'); this.audio = new Sound(); this.recover(); this.tierN = this.tier(); this.watch('loading'); this.gfx = new Gfx(cv, { ...QUALITY[this.tierN], ...(this.lite > 1 ? { mp: .5, grass: 24, rays: 6, tex: 256 } : {}), ...(window.TESTQ || {}) }); const g = this.gfx; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.save(); this.mode = 'lost'; document.getElementById('load').hidden = false; say.textContent = 'The graphics were interrupted. Tap to reload.'; document.getElementById('load').onclick = () => location.reload(); });
    this.A = new Assets(g.q, g.r); await this.A.load(p => { bar.style.transform = `scaleX(${p * .8})`; }); say.textContent = 'Growing the island'; await new Promise(r => setTimeout(r, 30)); this.env = new Env(g, this.A); this.env.onBolt = () => this.audio.thunder(.9); this.fx = new Fx(g); this.stuff = new Stuff(this.A); this.flora = new Flora(g, this.A); this.karst = new Karst(this.A, g.q); g.scene.add(this.karst.g); this.litter = new Litter(g.q); g.scene.add(this.litter.g); this.world = { solids: [] }; this.player = new Player(this); g.scene.add(this.player.root); this.world = new World(this); bar.style.transform = 'scaleX(.9)'; await new Promise(r => setTimeout(r, 30));
    const sv = store.get(KEY); this.sv = sv && ISLANDS[sv.isl] ? sv : null; this.isl = this.sv ? this.sv.isl : 0; this.world.build(this.isl); this.cine = new Cine(this); this.ui = new UI(this); this.coach = new Coach(this); feel(this); this.ready = true; this.mode = 'title'; this.env.t = 17.2; this.env.update(0, false); g.exposure = 1.35; this.place(this.world.isl.spawn); this.player.root.visible = false; this.frame(0); bar.style.transform = 'scaleX(1)'; document.getElementById('load').hidden = true; this.ui.title(this.sv); this.watch('title'); this.last = performance.now(); const loop = n => { requestAnimationFrame(loop); const raw = (n - this.last) / 1000; this.last = n; if (this.mode === 'lost' || document.hidden) return; this.adapt(raw); try { this.frame(Math.min(raw, .06)); } catch (e) { console.error(e.stack || e); } }; if (!window.MANUAL) requestAnimationFrame(loop);
  }
  adapt(dt) { // keep it smooth on whatever device this is
    if (dt > .5 || this.mode === 'load') return; const a = this.acc; a.push(dt); if (a.length < 50) return; const m = a.slice().sort((x, y) => x - y)[25]; a.length = 0; const g = this.gfx; if (this.cool > 0) { this.cool--; return; } if (m > .0295 && g.scale > .58) { g.scale = Math.max(.58, g.scale * (m > .045 ? .78 : .89)); g.alloc(); this.cool = 2; this.slow = 0; } else if (m > .036 && g.scale <= .58) { if (++this.slow > 5 && this.opt.q === 'auto') { const o = ['ultra', 'high', 'medium', 'low'], n = o[o.indexOf(this.tierN) + 1]; if (n) store.set('castaway.tier', n); this.slow = -99; } } else if (m < .0178 && g.scale < 1 && (this.ups = this.ups || 0) < 3) { this.ups++; g.scale = Math.min(1, g.scale * 1.1); g.alloc(); this.cool = 3; }
  }
  place(p) { const P = this.player; P.pos.set(p.x, this.world.isl.height(p.x, p.z), p.z); P.vel.set(0, 0, 0); P.floorY = -99; P.swim = false; P.root.position.copy(P.pos); const i = this.world.isl; P.cy = Math.atan2(Math.cos(i.a0), Math.sin(i.a0)); if (i.wreckAt === undefined) P.cy += Math.PI; P.yaw = P.cy; P.cp = -.1; }
  begin(sv) {
    this.audio.start(); if (sv) { Object.assign(this, { inv: sv.inv, cnt: sv.cnt, flags: sv.flags, taken: sv.taken, built: sv.built, doors: sv.doors, fever: sv.fever || 0, day0: sv.day0 }); Object.assign(this.stats, sv.stats); this.quest.total = sv.total; this.world.restore(sv); this.env.set(ISLANDS[sv.isl].env); this.env.t = sv.t; this.place(this.world.isl.pois.camp); if (sv.pos && sv.isl === this.isl) { const h = this.world.isl.height(sv.pos[0], sv.pos[1]); if (h > .5) this.place({ x: sv.pos[0], z: sv.pos[1] }); } if (this.player.trapped()) this.player.stepOut(); this.gear(); this.playMode(); this.coach.reset(); if (sv.isl || sv.ph > 1) this.coach.know('move', 'look', 'use', 'run', 'swim', 'climb'); if (sv.isl || sv.ph > 2) this.coach.know('door'); if (sv.isl || sv.ph > 4) this.coach.know('dive', 'air', 'pack'); this.quest.start(sv.ph, true); if (sv.cnts) sv.cnts.forEach((v, i) => { const s = this.quest.st[i]; if (s) { s.v = v[0]; s.done = !!v[1]; } }); this.ui.quest(); return; }
    this.watch('film'); store.del(KEY); this.coach.reset(); if (this.isl !== 0) { this.isl = 0; this.world.build(0); } this.cine.intro(() => { this.place(this.world.isl.spawn); this.playMode(); this.quest.start(0); });
  }
  playMode() { this.watch('play'); this.mode = 'play'; this.paused = false; this.locked = false; this.player.root.visible = true; this.player.pose = null; this.player.busy = null; this.player.cur = null; this.player.play('idle', 0); this.ui.show('play'); this.gfx.fade = this.fadeV = 1; this.gfx.camera.fov = 57; }
  // ---- inventory ----
  has(k) { return (this.inv[k] || 0) > 0; }
  give(k, n = 1) { const nw = !this.has(k); this.inv[k] = (this.inv[k] || 0) + n; this.ui.toast(ITEMS[k][0] + (n > 1 ? ' ×' + n : ''), nw && ITEMS[k][3] === undefined && ['mask', 'fins', 'hat', 'bino'].includes(k) ? 'new' : '', k); this.audio.pick(); this.gear(); this.emit('get:' + k, n); }
  take(c) { for (const k in c) this.inv[k] = Math.max(0, (this.inv[k] || 0) - c[k]); }
  gear() { this.stats.maxBreath = this.has('mask') ? 52 : 32; this.perk.fins = this.has('fins') ? 1.35 : 1; }
  emit(t, n = 1) { this.cnt[t] = (this.cnt[t] || 0) + n; this.quest.emit(t, n); if (t === 'launch') this.launch(); if (t === 'rescue') { store.del(KEY); this.cine.rescue(() => { this.mode = 'end'; this.ui.show('end'); this.gfx.fade = 1; this.env.t = 7.2; this.world.heli.g.visible = false; this.audio.heli(0); this.ui.end({ day: this.day, total: this.quest.total }); }); } }
  use(k) { const e = ITEMS[k][3], S = this.stats; if (!e || !this.has(k)) return; this.take({ [k]: 1 }); S.food = clamp(S.food + (e.food || 0), 0, 100); S.water = clamp(S.water + (e.water || 0), 0, 100); S.hp = clamp(S.hp + (e.hp || 0), 1, 100); if (e.cure) { this.fever = 0; this.ui.toast('The fever breaks'); } if (e.hp < 0) this.ui.toast('That did not sit well', 'warn'); (e.food || 0) > (e.water || 0) ? this.audio.eat() : this.audio.drink(); if (k === 'coconut') this.audio.chop(); this.emit('use:' + k); this.save(); }
  craft(k, n, c) { this.take(c); this.audio.build(); this.give(k, n); this.emit('craft:' + k, n); if (k === 'cooked') this.emit('cook'); if (k === 'water') this.emit('boil'); this.ui.hk = ''; }
  equip(k) { this.player.equip(k); this.audio.tick(); }
  hold(k, a) { const P = this.player; if (k && P.tool !== k) P.equip(k); else if (!k && P.tool && P.tool !== 'torch' && P.tool !== 'brand' && !P.swim && P.moves[a]?.stow) P.equip(P.tool); }
  nearFire() { const p = this.player.pos; return this.world.things.some(t => t.f && t.built && t.b !== 'smoke' && t.fuel > 0 && t.p.distanceTo(p) < 4.5); }
  // ---- time ----
  advance(h) { let t = Math.floor(this.env.t / 24) * 24 + h; if (t < this.env.t - .01) t += 24; this.env.t = t; this.env.key = ''; }
  black(f, d = 900) { if (this.busyFade) return; this.busyFade = 1; this.locked = true; this.fadeT = 0; setTimeout(() => { f(); this.fadeT = 1; setTimeout(() => { this.locked = false; this.busyFade = 0; }, 500); }, d); }
  sleep() { const h = this.quest.sleepTo(); this.black(() => { const S = this.stats, w = this.world; this.advance(h); S.hp = Math.min(100, S.hp + 45); S.stam = 100; S.food = Math.max(8, S.food - 16); S.water = Math.max(8, S.water - 18); for (const t of w.things) { if (t.ready > 1) t.ready = .5; if (t.fuel > 0 && !t.big) t.fuel = Math.max(12, t.fuel - 40); } this.env.storm = this.env.stormT; for (let i = 0; i < 30; i++) this.env.update(.1, false); this.emit('sleep'); this.save(); }, 1200); }
  home() { this.black(() => { this.place(this.world.isl.pois.camp); }); }
  hurt(n, why) { if (this.mode !== 'play' || this.locked) return; const S = this.stats; S.hp -= n; this.dmg = 1; this.why = why; this.audio.hurt(); }
  die() { if (this.dead) return; this.dead = 1; this.mode = 'dead'; this.locked = true; this.player.pose = 'death'; this.player.play('death', .15, 1, true); this.ui.show('dead'); this.audio.groan(); const y = { 'a fall': 'It was a long way down.', 'a boar': 'The boar was faster.', 'a shark': 'Something moved beneath you.', gulls: 'The gulls drove you off the cliff.', 'a lava bomb': 'Fire fell from the sky.', drowning: 'You ran out of air.', gas: 'The air here is poison.', thirst: 'You needed water.', hunger: 'You needed food.', fever: 'The fever took hold.', cold: 'The cold crept in.', lightning: 'Lightning found you.' }[this.why] || 'You pushed too hard.'; setTimeout(() => this.ui.died(y, () => { this.dead = 0; const S = this.stats; S.hp = 70; S.food = Math.max(45, S.food); S.water = Math.max(45, S.water); S.breath = S.maxBreath; S.warm = 100; this.place(this.world.isl.pois.camp); this.dmg = 0; this.playMode(); this.player.acts.death.stop(); this.save(); }), 1900); }
  // ---- islands ----
  launch() { this.locked = true; setTimeout(() => { if (this.isl < 9) this.travel(this.isl + 1); }, 700); }
  islandDone() { }
  travel(n) {
    this.day0 = this.day + 1; this.cine.crossing(n, () => { this.isl = n; this.cnt = {}; this.flags = {}; this.taken = {}; this.built = []; this.doors = []; this.fever = 0; this.warned = 0; this.quest.over = 0; this.smoked = 0; this.audio.engine(0); const keep = this.inv; for (const k of ['wood', 'stick', 'stone', 'fibre', 'herb', 'obsidian', 'sulphur', 'resin', 'tarp', 'barrel']) if (keep[k]) keep[k] = Math.min(keep[k], k === 'tarp' || k === 'barrel' ? 0 : 4); this.stats.food = Math.max(55, this.stats.food - 10); this.stats.water = Math.max(48, this.stats.water - 15); this.stats.hp = 100; this.world.build(n); }, () => { this.place(this.world.isl.spawn); this.env.set(ISLANDS[n].env); this.playMode(); this.quest.start(0); });
  }
  save() { if (this.mode !== 'play' && this.mode !== 'dead') return; const p = this.player.pos; store.set(KEY, { isl: this.isl, ph: this.quest.ph, cnts: this.quest.st.map(s => [s.v, s.done ? 1 : 0]), total: this.quest.total, inv: this.inv, cnt: this.cnt, flags: this.flags, taken: this.taken, built: this.built, doors: this.doors, stats: this.stats, fever: this.fever, t: this.env.t, day: this.day, day0: this.day0, pos: [p.x, p.z] }); }
  code() { const s = store.get(KEY); return s ? pack(s) : ''; }
  load(text) { const s = unpack(text, ISLANDS, ITEMS); if (!s) return false; store.set(KEY, s); return true; }
  saveOpt() { store.set(OPT, this.opt); if (this.opt.q === 'auto') store.del('castaway.tier'); }
  // ---- use button ----
  interact(dt) {
    const P = this.player, u = this.inp.use; if (!u) { this.latch = 0; } let b = P.busy || this.locked && !this.working ? null : this.world.scan(); if (this.working && (!b || b.t.k !== this.workT.k || (b.t !== this.workT && b.t.k !== 'spring') || !u || P.under !== this.workU)) { this.stopWork(); }
    if (b && u && !this.latch) { if (!b.ok) { this.latch = 1; this.audio.tick(); } else if (b.hold) { if (!this.working) { this.working = 1; this.workT = b.t; this.workU = P.under; this.hp = 0; this.workS = 0; this.locked = !P.swim; this.hold(b.tool, b.anim); P.pose = P.swim ? null : b.anim; P.mark = null; if (b.p && !P.swim) P.moves[b.anim] ? P.ready(b) : P.face(b.p); } if (!P.mark || P.mark.t >= P.mark.T) this.hp += dt / b.hold; if (P.pose) { const a = P.acts[P.pose]; const mv = P.moves[P.pose], go = P.mark && P.mark.t < P.mark.T - .12; if (mv ? !go && P.curN !== P.pose : P.curN !== P.pose || a.time >= a.getClip().duration - .03) P.play(P.pose, mv ? .22 : .15, mv ? 1 : 1.2, true); else if (go && P.curN !== 'idle' && P.curN !== P.pose) P.play('idle', .2); } if (this.hp > 0 && (this.workS -= dt) < 0) { this.workS = .55; b.tool === 'crowbar' ? this.audio.crate() : b.cost ? this.audio.build() : this.audio.rustle(); } if (this.hp >= 1) { this.stopWork(); this.latch = 1; b.do(); this.world.mk = {}; b = null; } } else { this.latch = b.repeat ? 0 : 1; this.hold(b.tool); P.mark = null; if (b.p && !P.swim) P.moves[b.anim] ? P.ready(b) : P.face(b.p); const f = b.do; P.act(b.anim, b.dur || .6, f, b.at ?? .3, P.moves[b.anim] ? 1 : 1.4); } }
    this.best = b; this.ui.prompt(P.busy && !b ? this.keep : (this.keep = b), this.working ? this.hp : 0);
  }
  stopWork() { this.working = 0; this.hp = 0; this.locked = false; this.player.pose = null; }
  // ---- survival rules ----
  survive(dt) {
    const S = this.stats, D = this.world.D, P = this.player, W = this.world, E = this.env, h = E.hours(), day = h > 8 && h < 17.5; const heat = (D.thirst || 1) * (D.env.heat && day && !this.has('hat') ? 1.5 : 1) * (P.speed > 4.4 ? 1.35 : 1); S.food = Math.max(0, S.food - dt * .06 * (P.speed > 4.4 ? 1.3 : 1)); S.water = Math.max(0, S.water - dt * .085 * heat); const say = (k, t) => { if (!this['s_' + k]) { this['s_' + k] = 1; this.ui.toast(t, 'warn'); } }; if (S.water > 30) this.s_w = 0; if (S.food > 30) this.s_f = 0;
    if (S.water < 20) say('w', 'You need water'); if (S.food < 20) say('f', 'You need to eat'); if (S.water <= 0) { S.hp -= dt * 1.1; this.why = 'thirst'; } if (S.food <= 0) { S.hp -= dt * .7; this.why = 'hunger'; } if (S.water > 35 && S.food > 35 && !this.fever) S.hp = Math.min(100, S.hp + dt * .45); if (this.fever) { if (S.hp > 24) S.hp -= dt * .22; this.why = 'fever'; }
    const gas = W.gases.some(g => Math.hypot(g.x - P.pos.x, g.z - P.pos.z) < 3.6 && Math.abs(g.y - P.pos.y) < 3); this.gas = gas; if (gas) say('g', 'Poison gas. Hold your breath'); else this.s_g = 0; if (P.under || gas) { S.breath = Math.max(0, S.breath - dt * (gas ? 1.7 : P.speed > 2.9 ? 1.3 : 1)); if (S.breath <= 0) { S.hp -= dt * 15; this.dmg = Math.max(this.dmg, .7); this.why = gas ? 'gas' : 'drowning'; } if (P.under && Math.random() < dt * 1.1) this.fx.bubbles(V(P.pos.x + Math.sin(P.yaw) * .3, P.pos.y + 1.5, P.pos.z + Math.cos(P.yaw) * .3), 3); } else S.breath = Math.min(S.maxBreath, S.breath + dt * 14);
    this.smoked = (W.smoke && Math.hypot(W.smoke.p.x - P.pos.x, W.smoke.p.z - P.pos.z) < 16) || this.nearFire() || P.swim ? 1 : 0; if (D.bugs && !this.smoked && S.hp > 30) S.hp -= dt * .3; const roof = W.roof(P.pos); this.roofed = roof; if (D.cold) { const warm = this.nearFire() || (P.tool === 'brand'); S.warm = clamp(S.warm + dt * (warm ? 9 : roof ? 4 : P.swim ? -2.6 : -.7 * (1 + E.storm)), 0, 100); if (S.warm < 30) say('c', 'You are freezing. Find a fire or shelter'); else if (S.warm > 60) this.s_c = 0; if (S.warm <= 0) { S.hp -= dt * .8; this.why = 'cold'; } }
    if (E.storm > .85 && !roof && !P.under && !P.inShip && this.quest.wants('hold') && !this.world.site('signalfire') && Math.random() < dt * .09) { E.flash = 1; this.audio.thunder(1.4); this.fx.sparks(V(P.pos.x + 1.5, P.pos.y + .3, P.pos.z), 40, 7); this.hurt(14, 'lightning'); P.shake = .8; } if (S.hp <= 0) this.die();
  }
  // ---- frame ----
  frame(dt) {
    const g = this.gfx, P = this.player, W = this.world, E = this.env, I = this.inp; if (this.mode === 'play' && !this.paused) {
      const a = { x: clamp(I.x + I.kx, -1, 1), y: clamp(I.y + I.ky, -1, 1), look: I.look, sprint: I.run || I.kr || I.auto, jump: I.jump, dive: I.dive }; const l = Math.hypot(a.x, a.y); if (l > 1) { a.x /= l; a.y /= l; }
      this.interact(dt); P.update(dt, a); P.camera(dt, g.camera); this.survive(dt); if (this.mode === 'play') { this.quest.update(dt); this.coach.update(dt); } this.day = 1 + this.day0 + Math.floor(E.t / 24); if ((this.svT = (this.svT || 0) + dt) > 25) { this.svT = 0; this.save(); }
    } else if (this.mode === 'dead') { P.update(dt, { x: 0, y: 0, look: { x: 0, y: 0 } }); P.camera(dt, g.camera); } else if (this.mode === 'cine') this.cine.update(dt); else if (this.mode === 'title' || this.mode === 'end') { const s = W.isl.spawn, t = (this.tt = (this.tt || 0) + dt) * .035, a = W.isl.a0 + .62 + Math.sin(t) * .16, o = V(s.x + Math.cos(a) * 17, 2.7 + Math.sin(t * 1.7) * .3, s.z + Math.sin(a) * 17); o.y = Math.max(o.y, W.isl.height(o.x, o.z) + 1.4); g.camera.position.copy(o); g.camera.lookAt(s.x - 26, 5.5, s.z - 14); g.camera.fov = 50; g.camera.updateProjectionMatrix(); g.under = 0; }
    if (this.paused && this.mode === 'play') dt = 0; const zoom = g.camera.aspect < 1 ? .74 : 1; if (g.camera.zoom !== zoom) { g.camera.zoom = zoom; g.camera.updateProjectionMatrix(); }
    U.uTime.value += dt; const play = this.mode === 'play' || this.mode === 'cine'; const inS = P.inShip && this.mode !== 'cine' && this.mode !== 'title'; const inT = inS ? 1 : this.roofed && this.mode === 'play' && W.D.things.some(t => t.m === 'bunker') ? .5 : 0; E.inside += (inT - E.inside) * Math.min(1, dt * 2.5); E.update(dt, play); if (this.mode === 'cine') E.nextBolt = Math.min(E.nextBolt, 5);
    const rain = ss(.32, .8, E.storm); this.fx.rain = rain; U.uWet.value += (rain - U.uWet.value) * Math.min(1, dt * .4); this.fx.noRain = inS || (this.roofed && this.mode === 'play'); g.heat = W.D.env.heat && E.hours() > 8 && E.hours() < 17.5 && this.mode === 'play' ? .8 : this.gas ? 1.2 : 0; if (W.D.cold && this.mode === 'play') g.cold = Math.max(g.cold, 1 - this.stats.warm / 100);
    if (dt) W.update(dt, g.camera); this.lamps(dt); if (dt) this.fx.update(dt, g.camera); this.dmg = Math.max(0, this.dmg - dt * 1.3); g.dmg = this.mode === 'play' ? Math.max(this.dmg, clamp(.55 - this.stats.hp / 45, 0, .55)) : 0; if (this.mode !== 'cine') { const t = this.fadeT ?? 1; this.fadeV += clamp(t - this.fadeV, -dt * 1.6, dt * 1.6); g.fade = this.fadeV; } g.lens = this.mode === 'play' && !g.under ? (this.lensV = Math.max(0, P.under ? 1 : (this.lensV || 0) - dt * .55)) : 0; if (P.under) this.lensV = 1;
    U.uPlayer.value.copy(this.mode === 'play' || this.mode === 'dead' ? P.pos : g.camera.position); g.camera.updateMatrixWorld(); W.isl.lod(g.camera.position); this.flora.update(g.camera); this.karst.update(g.camera.position); this.litter.update(this.mode === 'cine' ? g.camera.position : this.player.pos); const f = g.camera.getWorldDirection(V()); g.aimShadow(this.mode === 'cine' ? g.camera.position.clone().addScaledVector(f, 14) : V(P.pos.x + f.x * g.shR * .55, P.pos.y, P.pos.z + f.z * g.shR * .55)); if (this.mode === 'title' || this.mode === 'end') g.aimShadow(g.camera.position.clone().addScaledVector(f, 20)); g.render(); if (this.mode === 'play') this.ui.frame(dt); this.sounds(dt);
  }
  lamps(dt) { // wreck lamps, flashlight, burning torch
    const P = this.player, F = this.fx, W = this.world; F.extra = F.extra.filter(e => !e.tmp); if (W.wreck && P.inShip) for (const p of W.wreck.lamps) F.extra.push({ p, i: 5, fl: 1, tmp: 1 }); const S = F.spot, on = P.tool === 'torch' && this.mode === 'play'; S.intensity += ((on ? 95 : 0) - S.intensity) * Math.min(1, dt * 9); if (on) { const h = V(P.pos.x, P.pos.y + (P.swim ? 1.1 : 1.35), P.pos.z), d = this.gfx.camera.getWorldDirection(V()); S.position.copy(h).addScaledVector(d, .45); S.target.position.copy(h).addScaledVector(d, 9); S.target.updateMatrixWorld(); }
    const b = P.tool === 'brand' && !P.under && this.mode === 'play'; if (b) { this.bp = P.bones.hand_l.getWorldPosition(this.bp || V()); const p = V(this.bp.x, this.bp.y + .58, this.bp.z); F.extra.push({ p, i: 22, c: 0xff9440, tmp: 1 }); if (Math.random() < dt * 34) F.add('flame', p.x, p.y, p.z, 0, .9, 0, .2, .04, .4, 7, 2.6, .5, .5); }
  }
  sounds(dt) { const c = this.gfx.camera.position, W = this.world, y = W.isl.height(c.x, c.z), E = this.env, f = W.things.reduce((m, t) => t.f && t.fuel > 0 && t.b !== 'smoke' ? Math.max(m, 1 - t.p.distanceTo(c) / 14) : m, 0), mp = W.isl.pois.mast; this.audio.update(dt, { fall: W.fallAt ? Math.pow(clamp(1 - W.fallAt.distanceTo(c) / 55, 0, 1), 2.2) : 0, beach: this.mode === 'cine' ? .8 : clamp(1 - Math.max(0, y - .8) / 9, .06, 1), storm: E.storm, night: U.uNight.value, forest: clamp(ss(1.8, 5, y) + .1, 0, 1), fire: Math.max(0, f), under: !!this.gfx.under, inside: E.inside, rain: this.fx.rain, high: ss(18, 50, c.y), bugs: W.D.bugs && !this.smoked ? 1 : 0, gas: this.gas ? 1 : 0, eng: mp ? clamp(1 - Math.hypot(mp.x - c.x, mp.z - c.z) / 26, 0, 1) : 0, breath: this.stats.breath / this.stats.maxBreath, play: this.mode === 'play' }); }
}
wake().then(() => { const G = window.G = new Game(); return G.boot(); }).catch(e => { console.error(e.stack || e); const l = document.querySelector('#load span'); if (l) { l.textContent = /webgl/i.test(e.message) ? 'This device or browser cannot start 3D graphics (WebGL 2).' : 'Something failed to load. Tap to try again.'; const d = document.createElement('small'); d.textContent = String(e.message || e).slice(0, 160); l.append(document.createElement('br'), d); document.getElementById('load').onclick = () => location.reload(); } });
