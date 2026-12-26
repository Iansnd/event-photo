// Teaches by doing: one short line at the moment it is useful, gone as soon as he has done it, never shown twice
const NEAR = (G, t) => G.quest.wants(t);
const L = [
  ['move', G => 1, (G, m) => m.walk > 4, 'Slide your left thumb to walk', 'W A S D to walk'],
  ['look', (G, m) => m.done('move'), (G, m) => m.turn > .7, 'Drag the right side to look around', 'Move the mouse to look around'],
  ['use', (G, m) => G.best?.ok && !G.player.swim, (G, m) => m.took, 'Press the orange button', 'Press E'],
  ['run', (G, m) => m.done('look') && m.walk > 12 && !G.player.swim && !G.best, (G, m) => m.fast > 1, 'Push the stick all the way out to run', 'Hold Shift to run'],
  ['swim', G => G.player.swim, (G, m) => m.swum > 14, 'Push all the way out to swim faster', 'Hold Shift to swim faster'],
  ['climb', G => G.ui.last.up === 'Climb', G => G.player.climb || G.player.busy, 'Press Climb to pull yourself up', 'Press Space to climb up'],
  ['door', G => G.best?.t?.k === 'door' && G.best.ok, G => G.doors.length > 0, 'Hold the orange button to force the door', 'Hold E to force the door'],
  ['dive', G => G.player.swim && !G.player.under && (NEAR(G, 'get:flint') || NEAR(G, 'get:tarp')), (G, m) => m.under > 1.5, 'Hold Dive to go under', 'Hold C to dive'],
  ['air', G => G.player.under && G.stats.breath < G.stats.maxBreath * .55, G => !G.player.under, 'Hold Up and head for air', 'Hold Space and head for air'],
  ['pack', G => G.has('coconut') && G.has('knife') && NEAR(G, 'use:coconut'), G => (G.cnt['use:coconut'] || 0) > 0, 'Open your Pack and choose the coconut', 'Press Tab and choose the coconut'],
];
export class Coach {
  constructor(G) { this.G = G; this.e = document.createElement('div'); this.e.id = 'coach'; this.e.setAttribute('role', 'status'); G.ui.$hud.append(this.e); this.reset(); }
  reset() { this.walk = this.turn = this.fast = this.swum = this.under = this.age = 0; this.took = false; this.px = undefined; this.cur = null; this.e.classList.remove('on'); }
  get seen() { return this.G.opt.seen || (this.G.opt.seen = {}); }
  done(k) { return !!this.seen[k]; }
  know(...k) { for (const q of k) this.seen[q] = 1; }
  update(dt) {
    const G = this.G, P = G.player, p = P.pos; if (this.px !== undefined) { const d = Math.hypot(p.x - this.px, p.z - this.pz); if (d < 3) { if (P.swim) this.swum += d; else this.walk += d; } this.turn += Math.abs(G.inp.look0 || 0); } this.px = p.x; this.pz = p.z; if (P.speed > 4.2 && !P.swim) this.fast += dt; this.under = P.under ? this.under + dt : 0; const n = Object.values(G.inv).reduce((a, b) => a + b, 0); if (this.n !== undefined && n > this.n) this.took = true; this.n = n;
    if (this.cur) { this.age += dt; const [k, w, d] = this.cur; if (d(G, this) || this.age > 14) { if (this.age > .6) { this.seen[k] = 1; G.saveOpt(); this.cur = null; this.gap = 1.1; this.e.classList.remove('on'); } } else if (!w(G, this) && this.age > 2.5) { this.cur = null; this.e.classList.remove('on'); } return; }
    if ((this.gap = (this.gap || 0) - dt) > 0) return; for (const q of L) if (!this.seen[q[0]] && q[1](G, this)) { if (q[2](G, this)) { this.seen[q[0]] = 1; continue; } this.cur = q; this.age = 0; this.e.textContent = G.ui.touch ? q[3] : q[4]; this.e.classList.add('on'); break; }
  }
}
