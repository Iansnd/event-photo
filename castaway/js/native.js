// The bridge to the iPhone, iPad and Android app. In a browser none of this does anything
const C = globalThis.Capacitor, app = !!C?.isNativePlatform?.(), P = app ? C.Plugins : {};
const KEYS = ['castaway.save.1', 'castaway.opt'];
export const isApp = app;
export async function wake() { // the system may clear a web view's storage; the app keeps its own copy of the saved game
  if (!app || !P.Preferences) return; for (const k of KEYS) try { if (localStorage.getItem(k) === null) { const { value } = await P.Preferences.get({ key: k }); if (value) localStorage.setItem(k, value); } } catch { }
}
export function mirror(k, v) { if (app && P.Preferences && KEYS.includes(k)) try { (v === null ? P.Preferences.remove({ key: k }) : P.Preferences.set({ key: k, value: v }))?.catch?.(() => { }); } catch { } }
export function feel(G) { // a tap in the hand for blows, falls and finished goals
  if (!app || !P.Haptics) return;
  let last = 0; const buzz = s => { const t = performance.now(); if (t - last < 70 || G.opt.nobuzz) return; last = t; try { P.Haptics.impact({ style: s })?.catch?.(() => { }); } catch { } };
  for (const [k, s] of [['chop', 'HEAVY'], ['hurt', 'HEAVY'], ['boom', 'HEAVY'], ['door', 'MEDIUM'], ['crate', 'MEDIUM'], ['build', 'MEDIUM'], ['pick', 'LIGHT'], ['done', 'LIGHT']]) { const f = G.audio[k]; if (typeof f === 'function') G.audio[k] = function (...a) { buzz(s); return f.apply(this, a); }; }
}
// A saved game as text, so it can be carried from the web page to the app or between devices
export const pack = sv => 'CASTAWAY1.' + btoa(unescape(encodeURIComponent(JSON.stringify(sv))));
export function unpack(t, N, ITEMS) {
  try {
    const m = /CASTAWAY1\.([A-Za-z0-9+/=\s]+)/.exec(t); if (!m) return null; const s = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s+/g, ''))))), n = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, id = v => typeof v === 'string' && /^[\w.:-]{1,40}$/.test(v), num = (o, ok = id) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => ok(k) && Number.isFinite(+v)).map(([k, v]) => [k, +v]));
    const isl = s.isl; if (!Number.isInteger(isl) || !N[isl] || !s.stats) return null; const S = s.stats || {};
    return { isl, ph: Math.floor(n(s.ph, 0, N[isl].phases.length - 1, 0)), cnts: (Array.isArray(s.cnts) ? s.cnts : []).slice(0, 12).map(q => [n(q?.[0], 0, 999, 0), q?.[1] ? 1 : 0]), total: n(s.total, 0, 9999, 0), inv: num(s.inv, k => k in ITEMS), cnt: num(s.cnt), flags: num(s.flags), taken: num(s.taken), built: (s.built || []).filter(id), doors: (s.doors || []).filter(id), stats: { hp: n(S.hp, 1, 100, 100), food: n(S.food, 0, 100, 70), water: n(S.water, 0, 100, 60), stam: 100, maxStam: 100, breath: 32, maxBreath: 32, warm: n(S.warm, 0, 100, 100) }, fever: n(s.fever, 0, 1, 0), t: n(s.t, 0, 1e6, 8), day: Math.floor(n(s.day, 1, 9999, 1)), day0: n(s.day0, 0, 9999, 0), pos: Array.isArray(s.pos) && s.pos.length === 2 && s.pos.every(v => Number.isFinite(+v)) ? s.pos.map(Number) : undefined };
  } catch { return null; }
}
