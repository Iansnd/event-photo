import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { U } from './gfx.js';

const GLB = `jack gear karst cragA cragB cragC cragD cragE palm island_tree_02 tree_small_02 pachira_aquatica_01 fern_02 anthurium_botany_01 calathea_orbifolia_01 weed_plant_02 nettle_plant
boulder_01 namaqualand_boulder_04 namaqualand_boulder_02 rock_moss_set_01 rock_moss_set_02 coast_rocks_05 coast_land_rocks_02 namaqualand_cliff_02 dead_tree_trunk dead_tree_trunk_02 dry_branches_medium_01 street_rat animals fish heli
jungle banana shrub_04 periwinkle_plant rock_face_02 wreck liner
crowbar_01 wooden_axe_02 machete life_jacket lifebuoy binoculars wooden_crate_01 wooden_crate_02 plastic_crate_02 Lantern_01 metal_jerrycan_green medical_box wooden_bucket_01 pot_enamel_01 bananas barrel_03 Barrel_01 metal_toolbox old_military_crate portable_generator vintage_flashlight lambis_shell treasure_chest ocean_buoy vintage_radio_transceiver vintage_suitcase plastic_bottle_gallon can_rusted old_bed_frame painted_wooden_cabinet dining_chair_02 round_wooden_table_01 korean_fire_extinguisher_01 rusted_spade_01 worn_metal_rack Sofa_01 painted_wooden_nightstand food_lime_01 wicker_basket_01`.split(/\s+/);
const TEX = 'sky_day sky_clear sky_gold sky_eve sky_storm water_a water_b foam rust rust_n paint plate plate_n deck deck_n thatch thatch_n bamboo bamboo_n cloth cloth_n crease_n log log_n plank plank_n facade facade_e'.split(' ');

const FOL = ['imp_tree_small_02', 'imp_island_tree_01', 'imp_island_tree_02', 'imp_kapok', 'imp_banyan', 'grass', 'karst0', 'karst1', 'karst2', 'karst3', 'karst4'];

const shrink = (i, c) => { const w = i.width, h = i.height, k = c / Math.max(w, h); if (k >= 1) return i; const v = document.createElement('canvas'); v.width = Math.round(w * k); v.height = Math.round(h * k); const x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, v.width, v.height); return v; };

const drop = t => { t.image.data = null; };

export class Assets {
  constructor(q, r) { this.q = q; this.g = {}; this.t = {}; this.aniso = Math.min(8, r.capabilities.getMaxAnisotropy()); }
  async load(cb) {
    const gl = new GLTFLoader(); gl.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'plainImages' }; }); // <img> decoding works under a strict CSP
    const tl = new THREE.TextureLoader(), tla = tl.loadAsync.bind(tl); tl.loadAsync = s => tla(s).catch(() => { throw new Error(s.split('/').pop()); }); let done = 0; const total = GLB.length + TEX.length + FOL.length + 22; const tick = () => cb(++done / total);
    const img = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image ' + s)); i.src = s; });
    const jobs = [], ph = this.q.tex < 1000, desk = this.q.mp > 4, FULL = /^(jack|crag.|palm|island_tree_02|tree_small_02|wreck|gear)$/, dir = n => ph || (!desk && /^sky/.test(n)) ? 'assets/m/' : 'assets/', gdir = n => desk || (!ph && FULL.test(n)) ? 'assets/' : 'assets/m/'; // assets/m holds the same art at phone sizes
    for (const n of GLB) jobs.push(async () => { const g = await gl.loadAsync(`${gdir(n)}glb/${n}.glb`).catch(e => { throw new Error(`${n}.glb ${e?.message || ''}`.slice(0, 160)); }); this.prep(n, g); this.g[n] = { scene: g.scene, animations: g.animations }; // not the parser: it keeps the whole file in memory
      tick(); });
    for (const n of TEX) jobs.push(async () => { const t = await tl.loadAsync(`${dir(n)}tex/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.aniso; if (n.startsWith('sky')) { t.wrapT = THREE.ClampToEdgeWrapping; } else if (!/_n$|water|foam|_e$/.test(n)) t.colorSpace = THREE.SRGBColorSpace; this.t[n] = t; tick(); });
    for (const n of FOL) jobs.push(async () => { const f = async (s, c) => { const t = await tl.loadAsync(s); t.anisotropy = 4; if (c) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t; }; this.t[n] = await f(`${dir(n)}tex/${n}.webp`, 1); if (n[0] === 'i') this.t[n + '_n'] = await f(`${dir(n)}tex/${n}_n.jpg`); else if (n[0] === 'k') this.t[n + '_n'] = await f(`${dir(n)}tex/${n}_n.webp`); tick(); });
    for (const n of ['fx', 'noise']) jobs.push(async () => { const t = await tl.loadAsync(`${dir(n)}tex/${n}.png`); t.wrapS = t.wrapT = THREE.RepeatWrapping; this.t[n] = t; tick(); });
    const S = this.q.tex, layers = 10, A = new Uint8Array(S * S * 4 * layers), B = new Uint8Array(S * S * 4 * layers), cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < layers; i++) for (const [k, D] of [['t', A], ['n', B]]) jobs.push(async () => { const im = await img(`${dir('t')}tex/${k}${i}.jpg`), hm = k === 't' && await img(`${dir('t')}tex/h${i}.jpg`); cx.drawImage(im, 0, 0, S, S); const px = cx.getImageData(0, 0, S, S).data; if (hm) { cx.drawImage(hm, 0, 0, S, S); const h = cx.getImageData(0, 0, S, S).data; for (let q = 0; q < px.length; q += 4) px[q + 3] = h[q]; } D.set(px, i * S * S * 4); tick(); });
    let i = 0; await Promise.all(Array.from({ length: this.q.tex < 1000 ? 4 : 6 }, async () => { while (i < jobs.length) { const job = jobs[i++]; for (let k = 0; ; k++) try { await job(); break; } catch (e) { if (k > 3) throw e; await new Promise(r => setTimeout(r, 500 * 2 ** k)); } } })); // a dropped connection gets four more tries
    const arr = d => { const t = new THREE.DataArrayTexture(d, S, S, layers); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, this.aniso); t.needsUpdate = true; if (!desk) t.onUpdate = drop; return t; }; // the graphics chip has its own copy now
    this.terA = arr(A); this.terN = arr(B); U.uFx.value = this.t.fx; U.uFoam.value = this.t.foam; U.uWA.value = this.t.water_a; U.uWB.value = this.t.water_b; U.uSkyS.value = this.t.sky_storm; U.uSkyA.value = this.t.sky_day; U.uSkyB.value = this.t.sky_gold;
  }
  prep(n, g) { g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k].anisotropy = this.aniso; const i = m[k].image, small = this.q.tex < 1000, leafy = m.transparent || m.alphaTest > 0; let c = n === 'jack' ? (this.q.mp > 4 ? 2048 : 1024) : small && !leafy ? 512 : 1024; if (small) c = Math.min(c, this.q.tex * 2); if (k === 'roughnessMap') c /= 2; if (i && i.width > c) { m[k].image = shrink(i, c); m[k].needsUpdate = true; } } if (m.map && m.alphaTest === 0 && m.transparent) { m.transparent = false; m.alphaTest = .4; } m.metalness = Math.min(m.metalness, 1); } }); }
  mesh(n, name) { let r; this.g[n].scene.traverse(o => { if (o.isMesh && (!name || o.name === name || o.parent.name === name)) r = r || o; }); return r; }
  parts(n, name) { const r = []; this.g[n].scene.traverse(o => { if (o.isMesh && (!name || o.name === name || o.parent.name === name)) { const g = o.geometry; r.push({ geo: g, mat: o.material, m: o.matrixWorld.clone() }); } }); return r; }
  obj(n, name, s = 1) { const src = name ? (() => { let r; this.g[n].scene.traverse(o => { if (o.name === name) r = r || o; }); return r; })() : this.g[n].scene; const o = src.clone(true); o.position.set(0, 0, 0); const w = new THREE.Group(); w.add(o); w.scale.setScalar(s); return w; }
  // tiling PBR surface from the shared texture set
  surf(n, rep = 1, o = {}) { const c = t => { if (!t) return null; const k = t.clone(); k.repeat.set(rep, o.repY || rep); k.needsUpdate = true; return k; }; return new THREE.MeshStandardMaterial({ map: c(this.t[n]), normalMap: c(this.t[n + '_n']), roughness: .85, metalness: 0, ...((({ repY, ...k }) => k)(o)) }); }
}
