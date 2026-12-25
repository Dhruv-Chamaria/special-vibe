import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const C = window.CONFIG, G = window.GIFTS;
if (window.BONUS_GIFT) G.push({ ...window.BONUS_GIFT, bonus: true });
const NMAIN = G.filter((g) => !g.bonus).length;
const $ = (id) => document.getElementById(id);
const STORE = "xmas-opened-v1";
const params = new URLSearchParams(location.search);
const previewMode = params.has("preview"); // testing only: skips the lock

/* ====================== 2D snow (lock screen only) ====================== */
const cv = $("snow"), ctx2 = cv.getContext("2d");
const flakes = [];
function sizeSnow() { cv.width = innerWidth; cv.height = innerHeight; }
sizeSnow(); addEventListener("resize", sizeSnow);
for (let i = 0; i < 90; i++) flakes.push({ x: Math.random(), y: Math.random(), r: Math.random() * 2.4 + .8, s: Math.random() * .6 + .25, d: Math.random() * 6.28 });
let snow2d = true;
(function snowLoop() {
  if (snow2d) {
    ctx2.clearRect(0, 0, cv.width, cv.height);
    ctx2.fillStyle = "rgba(255,255,255,.85)";
    for (const f of flakes) {
      f.y += f.s / 400; f.d += .01; f.x += Math.sin(f.d) * .0004;
      if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
      ctx2.beginPath(); ctx2.arc(f.x * cv.width, f.y * cv.height, f.r, 0, 7); ctx2.fill();
    }
  }
  requestAnimationFrame(snowLoop);
})();

/* ====================== Lock ====================== */
const unlockTime = new Date(C.unlockAt).getTime();
$("lockedTitle").textContent = C.lockedTitle;
$("lockedSub").textContent = C.lockedSubtitle;
let started = false;
function showTree() {
  if (started) return; started = true;
  snow2d = false; ctx2.clearRect(0, 0, cv.width, cv.height); cv.classList.add("hidden");
  $("locked").classList.add("hidden");
  $("main").classList.remove("hidden");
  $("greeting").textContent = "Merry Christmas, " + C.herName;
  buildWorld(); updateCounter();
}
function tick() {
  const left = unlockTime - Date.now();
  if (previewMode || left <= 0) { showTree(); return; }
  const s = Math.floor(left / 1000);
  $("cd-d").textContent = Math.floor(s / 86400);
  $("cd-h").textContent = String(Math.floor(s % 86400 / 3600)).padStart(2, "0");
  $("cd-m").textContent = String(Math.floor(s % 3600 / 60)).padStart(2, "0");
  $("cd-s").textContent = String(s % 60).padStart(2, "0");
  setTimeout(tick, 250);
}

/* ====================== Opened state ====================== */
let opened = new Set();
try { opened = new Set(JSON.parse(localStorage.getItem(STORE) || "[]")); } catch (e) {}
const save = () => { try { localStorage.setItem(STORE, JSON.stringify([...opened])); } catch (e) {} };
function updateCounter() {
  $("openedCount").textContent = [...opened].filter((i) => i < NMAIN).length; $("totalCount").textContent = NMAIN;
  $("finaleBtn").classList.toggle("hidden", opened.size < G.length);
  $("hint").classList.toggle("hidden", opened.size > 0);
}

/* ====================== helpers ====================== */
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const shortAngle = (from, to) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const updaters = [];
const run = (fn) => new Promise((res) => updaters.push((dt) => { if (fn(dt)) { res(); return true; } return false; }));
const tween = (ms, fn) => { const t0 = performance.now(); return run(() => { const k = Math.min(1, (performance.now() - t0) / ms); fn(k); return k >= 1; }); };
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function glowTexture(inner = "255,230,160") {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${inner},1)`); gr.addColorStop(.25, `rgba(${inner},.55)`); gr.addColorStop(1, `rgba(${inner},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const STD = (color, rough = .8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
function box(w, h, d, mat, x, y, z, parent, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
}


/* ====================== ambient sound (generated in the browser) ====================== */
const Amb = (() => {
  let ctx, master, music, sfx, stepBuf, started = false, ducked = false, muted = false;
  try { muted = localStorage.getItem("xmas-muted") === "1"; } catch (e) {}
  const F = { C3: 130.81, G2: 98, F2: 87.31, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46 };
  // "Silent Night" (public domain), 6/8 — [note, length in eighth-notes]
  const TUNE = [["G4",3],["A4",1],["G4",2],["E4",6],["G4",3],["A4",1],["G4",2],["E4",6],["D5",4],["D5",2],["B4",6],["C5",4],["C5",2],["G4",6],
    ["A4",4],["A4",2],["C5",3],["B4",1],["A4",2],["G4",3],["A4",1],["G4",2],["E4",6],["A4",4],["A4",2],["C5",3],["B4",1],["A4",2],["G4",3],["A4",1],["G4",2],["E4",6],
    ["D5",4],["D5",2],["F5",3],["D5",1],["B4",2],["C5",6],["E5",6],["C5",3],["G4",2],["E4",1],["G4",3],["F4",1],["D4",2],["C4",6]];
  const BASS = ["C3","C3","C3","C3","G2","G2","C3","C3","F2","F2","C3","C3","F2","F2","C3","C3","G2","G2","C3","C3","C3","G2","C3"];
  const EIGHTH = .46;
  function noise(sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  function bell(freq, t, dur, vol, dest) {
    for (const [mul, g] of [[1, 1], [2, .28], [3.01, .1]]) {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.type = mul === 1 ? "triangle" : "sine"; o.frequency.value = freq * mul;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol * g, t + .015); e.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(e); e.connect(dest || music); o.start(t); o.stop(t + dur + .05);
    }
  }
  function pad(freq, t, dur) {
    const o = ctx.createOscillator(), e = ctx.createGain(); o.type = "sine"; o.frequency.value = freq;
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.09, t + .5); e.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(e); e.connect(music); o.start(t); o.stop(t + dur + .05);
  }
  function playSong() {
    if (!ctx) return;
    let t = ctx.currentTime + .3, bar = 0, acc = 0;
    for (const [n, len] of TUNE) {
      if (acc % 6 === 0) { pad(F[BASS[bar]], t, 6 * EIGHTH + .4); bar++; }
      bell(F[n], t, Math.max(.9, len * EIGHTH * 1.4), .16); t += len * EIGHTH; acc += len;
    }
    setTimeout(playSong, (t - ctx.currentTime + 7) * 1000);   // pause, then repeat
  }
  function start() {
    if (started) { if (ctx.state === "suspended") ctx.resume(); return; }
    started = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = .55; music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 1; sfx.connect(master); stepBuf = noise(.12);
    const dly = ctx.createDelay(); dly.delayTime.value = .33; const fb = ctx.createGain(); fb.gain.value = .4; const wet = ctx.createGain(); wet.gain.value = .4;
    music.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(master);
    playSong();
  }
  function ding() { if (!ctx || ctx.state !== "running") return; const t = ctx.currentTime; [1046.5, 1318.5, 1568].forEach((f, i) => bell(f, t + i * .07, 1.6, .16, sfx)); }
  function step() {
    if (!ctx || ctx.state !== "running") return; const t = ctx.currentTime, s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), e = ctx.createGain();
    s.buffer = stepBuf; lp.type = "lowpass"; lp.frequency.value = 260 + Math.random() * 80; e.gain.setValueAtTime(.22, t); e.gain.exponentialRampToValueAtTime(.001, t + .09);
    s.connect(lp); lp.connect(e); e.connect(sfx); s.start(t);
  }
  function setMuted(m) { muted = m; try { localStorage.setItem("xmas-muted", m ? "1" : "0"); } catch (e) {} if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, .15); }
  function duck(d) { if (d === ducked || !music) return; ducked = d; music.gain.setTargetAtTime(d ? .05 : .55, ctx.currentTime, .4); }
  return { start, setMuted, duck, ding, step, get muted() { return muted; } };
})();
const soundBtn = $("soundBtn"), setSoundIcon = () => { soundBtn.textContent = Amb.muted ? "🔇" : "🔊"; };
setSoundIcon();
soundBtn.addEventListener("click", (e) => { e.stopPropagation(); Amb.start(); Amb.setMuted(!Amb.muted); setSoundIcon(); });
["pointerdown", "touchend", "click", "keydown"].forEach((ev) => addEventListener(ev, () => { Amb.start(); if (G.some((x) => x.youtube)) loadYT(); }, { once: false, passive: true }));


/* ====================== open-in-order rule ====================== */
function nextGiftIndex() { let n = 0; while (n < G.length && opened.has(n)) n++; return n; }
let toastTimer;
function showToast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

/* ====================== world state ====================== */
const ROOM = { x0: -7, x1: 7, z0: -7, z1: 5, h: 6.5 };
const TREE_POS = new THREE.Vector3(1.2, 0, -3.2), TREE_S = .62;
const SEAT_HER = new THREE.Vector3(-5.55, 0, 1.05), SEAT_HIM = new THREE.Vector3(-5.55, 0, -1.05), STAND_HER = new THREE.Vector3(-4.1, 0, 1.05);
const giftObjs = [], pickables = [];
let camTween = null, controls, camera, renderer, composer, scene, bloom;
let savedView = null, busy = false, hoverIdx = -1, baseDist = 17;
let her, him, firelight; const flames = [];
const twinkles = [];
const bursts = [];
const clock = new THREE.Clock();
let starMesh = null;

/* ====================== tree ====================== */
const TIERS = [];
for (let i = 0; i < 10; i++) TIERS.push({ radius: 2.9 * (1 - i / 10.5), h: 1.9 - i * .045, yBottom: 1.2 + i * .62, seed: i * 1.7 });
const spikeFn = (th, seed) => {
  const a = Math.pow(Math.abs(Math.sin(th * 7 + seed)), .5);
  const b = Math.pow(Math.abs(Math.sin(th * 13 + seed * 2)), .7) * .5;
  return Math.min(1, a * .7 + b * .5);
};
function tierSurface(t, k, th) {
  const rad = t.radius * k * (1 + .22 * spikeFn(th, t.seed) * k);
  const y = t.yBottom + t.h / 2 + (t.h / 2 - t.h * k) - .38 * k * k * k;
  return new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
}
function tierGeometry(t) {
  const geo = new THREE.ConeGeometry(t.radius, t.h, 96, 8, true);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const rr = Math.hypot(v.x, v.z); if (rr < 1e-5) continue;
    const th = Math.atan2(v.z, v.x), k = rr / t.radius;
    const sc = 1 + .22 * spikeFn(th, t.seed) * k;
    p.setXYZ(i, v.x * sc, v.y - .38 * k * k * k, v.z * sc);
  }
  geo.computeVertexNormals();
  return geo;
}
function addTwinkle(mesh, N, cols) {
  const base = [], phase = [];
  for (let i = 0; i < N; i++) { const c = cols[i % cols.length]; base.push(c); phase.push(Math.random() * 6.28); mesh.setColorAt(i, c); }
  twinkles.push({ mesh, base, phase, N });
}

function buildTree(mobile) {
  const tree = new THREE.Group(); tree.position.copy(TREE_POS); tree.scale.setScalar(TREE_S); scene.add(tree);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.28, .4, 2.2, 14), STD(0x4d3118, .95));
  trunk.position.y = 1.1; trunk.castShadow = true; tree.add(trunk);
  const branchMat = new THREE.MeshStandardMaterial({ color: 0x0a3a20, roughness: .9, side: THREE.DoubleSide });
  for (const t of TIERS) { const m = new THREE.Mesh(tierGeometry(t), branchMat); m.position.y = t.yBottom + t.h / 2; m.castShadow = m.receiveShadow = true; tree.add(m); }
  { const N = mobile ? 5000 : 9000, ng = new THREE.ConeGeometry(.032, .55, 4); ng.translate(0, .275, 0);
    const mesh = new THREE.InstancedMesh(ng, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }), N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const t = TIERS[Math.min(TIERS.length - 1, (Math.pow(Math.random(), 1.25) * TIERS.length) | 0)];
      const th = Math.random() * 6.283, k = rnd(.08, 1), pos = tierSurface(t, k, th);
      const dir = new THREE.Vector3(Math.cos(th) * .9 + rnd(-.35, .35), -.45 + rnd(-.3, .3), Math.sin(th) * .9 + rnd(-.35, .35)).normalize();
      pos.addScaledVector(dir, -.12); q.setFromUnitVectors(up, dir); s.set(1, rnd(.7, 1.35), 1);
      m.compose(pos, q, s); mesh.setMatrixAt(i, m);
      col.setHSL(.36 + rnd(-.015, .03), rnd(.5, .65), rnd(.06, .13) + k * .03); mesh.setColorAt(i, col);
    }
    tree.add(mesh); }
  { const skirt = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, .18, 48), STD(0xb3202c, .8)); skirt.position.y = .09; skirt.receiveShadow = true; tree.add(skirt);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(3.25, .1, 8, 64), STD(0xf4f1ea, .9)); trim.rotation.x = Math.PI / 2; trim.position.y = .1; tree.add(trim); }
  { const N = mobile ? 150 : 230, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
    const m = new THREE.Matrix4(), cols = [0xff4d4d, 0xffd54a, 0x69f0ae, 0x40c4ff, 0xff80ab, 0xfff0c0].map((c) => new THREE.Color(c));
    for (let i = 0; i < N; i++) { const t = TIERS[(Math.random() * TIERS.length) | 0], p = tierSurface(t, rnd(.3, 1), Math.random() * 6.283); m.makeTranslation(p.x * 1.02, p.y + .02, p.z * 1.02); mesh.setMatrixAt(i, m); }
    addTwinkle(mesh, N, cols); tree.add(mesh); }
  { const mats = [0xc8323c, 0xe8b53a, 0xd9dde6, 0x2b5fb8, 0x8a2b9e, 0x1b8a5a].map((c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: .95, roughness: .12, clearcoat: 1, envMapIntensity: 2.2 }));
    const geo = new THREE.SphereGeometry(.14, 20, 16);
    for (let i = 0; i < 60; i++) { const t = TIERS[(Math.random() * (TIERS.length - 1)) | 0], p = tierSurface(t, rnd(.55, .98), Math.random() * 6.283), o = new THREE.Mesh(geo, mats[i % mats.length]); o.scale.setScalar(rnd(.8, 1.3)); o.position.set(p.x * 1.03, p.y - .14, p.z * 1.03); o.castShadow = true; tree.add(o); } }
  { const sh = new THREE.Shape(), R = .5, r = .22;
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R; sh[i ? "lineTo" : "moveTo"](Math.cos(a) * rad, Math.sin(a) * rad); }
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 }); geo.translate(0, 0, -.07);
    starMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffd54a, emissive: 0xffb300, emissiveIntensity: 2.4, metalness: .5, roughness: .3, toneMapped: false }));
    const top = TIERS[TIERS.length - 1]; starMesh.position.y = top.yBottom + top.h + .45; tree.add(starMesh);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending }));
    gl.scale.set(3, 3, 1); gl.position.copy(starMesh.position); tree.add(gl); }
  const inner = new THREE.PointLight(0xffb870, 14, 6, 2); inner.position.set(TREE_POS.x, 2.4, TREE_POS.z + .6); scene.add(inner);
}

/* ====================== gifts ====================== */
function numberSprite(n) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 10, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,225,130,.95)"); gr.addColorStop(.62, "rgba(255,200,60,.9)"); gr.addColorStop(1, "rgba(255,200,60,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#4a2000"; g.font = "700 54px Quicksand, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 64, n === "★" ? 70 : 68);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, toneMapped: false }));
  s.scale.set(.6, .6, .6); s.renderOrder = 20; return s;
}
function paperTexture(a, b, pattern) {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.fillStyle = b; g.strokeStyle = b; g.globalAlpha = .9;
    if (pattern === 0) { for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 24, 256); }
    else if (pattern === 1) { for (let y = 16; y < 256; y += 48) for (let x = 16 + ((y / 48) % 2) * 24; x < 256; x += 48) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } }
    else if (pattern === 2) { g.lineWidth = 3; for (let y = 32; y < 256; y += 96) for (let x = 32 + ((y / 96) % 2) * 48; x < 256; x += 96) for (let k = 0; k < 3; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 3); g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.stroke(); g.restore(); } }
    else { for (let i = -256; i < 512; i += 56) { g.save(); g.translate(i, 0); g.rotate(Math.PI / 4); g.fillRect(0, -300, 12, 900); g.restore(); } }
    g.globalAlpha = .08; for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() > .5 ? "#fff" : "#000"; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  });
}
const PAPERS = [["#b3202c", "#f6e7c1"], ["#14573a", "#e8c35b"], ["#f3efe6", "#b3202c"], ["#1c3f7a", "#e9edf5"], ["#6a2c82", "#f0d98a"], ["#c9a24a", "#7a1822"], ["#a11d4b", "#f7e8ee"], ["#e0e6ee", "#1c3f7a"]];
const RIBBONS = ["#ffd54a", "#e8e8ee", "#c8323c", "#ffd54a", "#c8323c", "#1d4a8a", "#ffd54a", "#c8323c"];

function makeGift(i, w, h, d, bonus) {
  const [pa, pb] = bonus ? ["#c9a227", "#fff3c4"] : PAPERS[i % PAPERS.length];
  const paper = new THREE.MeshStandardMaterial({ map: paperTexture(pa, pb, bonus ? 2 : i % 4), roughness: bonus ? .3 : .55, metalness: .03 });
  const rib = new THREE.MeshPhysicalMaterial({ color: bonus ? "#c8323c" : RIBBONS[i % RIBBONS.length], roughness: .28, metalness: .35, clearcoat: .6 });
  const lidH = Math.min(.2, h * .3), bodyH = h - lidH, rw = Math.min(w, d) * .16;
  const grp = new THREE.Group();
  const mk = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };
  grp.add(mk(new THREE.BoxGeometry(w, bodyH, d), paper, bodyH / 2), mk(new THREE.BoxGeometry(rw, bodyH + .004, d + .006), rib, bodyH / 2), mk(new THREE.BoxGeometry(w + .006, bodyH + .004, rw), rib, bodyH / 2));
  const lid = new THREE.Group(); lid.position.y = bodyH;
  const lw = w * 1.06, ld = d * 1.06;
  lid.add(mk(new THREE.BoxGeometry(lw, lidH, ld), paper, lidH / 2), mk(new THREE.BoxGeometry(rw, lidH + .004, ld + .006), rib, lidH / 2), mk(new THREE.BoxGeometry(lw + .006, lidH + .004, rw), rib, lidH / 2));
  const bowG = new THREE.Group(); bowG.position.y = lidH; const loop = new THREE.TorusGeometry(.17, .05, 10, 24);
  for (const s of [-1, 1]) { const l = new THREE.Mesh(loop, rib); l.scale.set(1, 1.25, .55); l.position.set(s * .15, .12, 0); l.rotation.set(0, s * .5, s * -.9); l.castShadow = true; bowG.add(l); }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.075, 14, 12), rib); knot.position.y = .08; bowG.add(knot);
  const tail = new THREE.BoxGeometry(.07, .015, .28);
  for (const s of [-1, 1]) { const t = new THREE.Mesh(tail, rib); t.position.set(s * .08, .03, .12); t.rotation.set(0, s * .5, 0); bowG.add(t); }
  bowG.scale.setScalar(Math.max(.7, Math.min(w, d) * 1.2)); lid.add(bowG); grp.add(lid);
  const meshes = []; grp.traverse((o) => { if (o.isMesh) { o.userData.idx = i; meshes.push(o); } });
  return { grp, lid, meshes, bodyH, lidH };
}
function buildGifts() {
  const rings = [{ n: 7, r: 2.7, lo: .1, hi: Math.PI + .6 }, { n: 8, r: 3.9, lo: .2, hi: Math.PI + .55 }, { n: 10, r: 5.1, lo: .3, hi: Math.PI + .45 }];
  let gi = 0; const glowT = glowTexture("255,214,120");
  for (const ring of rings) for (let k = 0; k < ring.n && gi < NMAIN; k++, gi++) {
    const a = ring.lo + (ring.hi - ring.lo) * (k + .5) / ring.n, r = ring.r + rnd(-.1, .1);
    const w = rnd(.55, .8), h = rnd(.45, .75), d = rnd(.55, .8), o = makeGift(gi, w, h, d);
    o.grp.position.set(TREE_POS.x + Math.cos(a) * r, 0, TREE_POS.z + Math.sin(a) * r); o.grp.rotation.y = rnd(0, 6.283); scene.add(o.grp);
    const marker = numberSprite(gi + 1); marker.position.set(0, h + .65, 0); marker.userData.idx = gi; marker.userData.baseY = h + .65; o.grp.add(marker);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(1.6, 1.6, 1); glow.position.y = h + .1; o.grp.add(glow);
    const obj = { ...o, marker, glow, idx: gi, w, h, d, lidStart: o.lid.position.clone(), lidEnd: new THREE.Vector3(w * .85, 0, d * .25) };
    giftObjs.push(obj); pickables.push(...o.meshes, marker); if (opened.has(gi)) setOpenedPose(obj);
  }
  const bi = G.findIndex((x) => x.bonus);
  if (bi >= 0) {   // the golden extra gift, hidden until gift 25 is opened
    const w = 1.25, h = 1.05, d = 1.25, o = makeGift(bi, w, h, d, true);
    o.grp.position.set(TREE_POS.x, 0, 3.4); o.grp.rotation.y = .15; scene.add(o.grp);
    const marker = numberSprite("★"); marker.position.set(0, h + .65, 0); marker.userData.idx = bi; marker.userData.baseY = h + .65; o.grp.add(marker);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(2.2, 2.2, 1); glow.position.y = h + .1; o.grp.add(glow);
    const obj = { ...o, marker, glow, idx: bi, w, h, d, bonus: true, lidStart: o.lid.position.clone(), lidEnd: new THREE.Vector3(w * .85, 0, d * .25) };
    giftObjs.push(obj); pickables.push(...o.meshes, marker);
    o.grp.visible = mainOpened() >= NMAIN; if (opened.has(bi)) setOpenedPose(obj);
  }
  [...opened].forEach((i) => showFrame(i, false));
}
const mainOpened = () => [...opened].filter((i) => i < NMAIN).length;
function revealBonus() {
  const o = giftObjs.find((x) => x.bonus); if (!o || o.grp.visible) return;
  o.grp.visible = true; o.grp.scale.setScalar(.01);
  const wp = o.grp.position.clone(); wp.y += 1; burst(wp); Amb.ding(); showToast("One more gift appeared by the tree 🎁");
  tween(900, (k) => o.grp.scale.setScalar(.01 + ease(k) * .99 + Math.sin(k * Math.PI) * .12));
}

/* ====================== photo frames on the walls ====================== */
const frames = new Map(); let frameSlots = null, heartTex = null;
function buildSlots() {
  // two even rows on the left and right walls, filled back-to-front, alternating walls
  const out = [], ys = [4.7, 3.25];
  for (let c = 0; c < 7; c++) for (let r = 0; r < 2; r++) {
    const z = -5.9 + c * 1.6;
    out.push({ p: new THREE.Vector3(ROOM.x1 - .06, ys[r], z), r: -Math.PI / 2 });
    out.push({ p: new THREE.Vector3(ROOM.x0 + .06, ys[r], z), r: Math.PI / 2 });
  }
  return out;
}
function loadFramePhoto(url, mat) {
  const img = new Image();
  img.onload = () => {
    const W = 512, H = 398, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
    const ar = img.width / img.height, far = W / H; let sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (ar > far) { sw = img.height * far; sx = (img.width - sw) / 2; } else { sh = img.width / far; sy = (img.height - sh) / 2; }
    x.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat.map = t; mat.needsUpdate = true;
  };
  img.src = url;
}
function showFrame(i, animate) {
  if (frames.has(i) || !G[i]) return; if (!frameSlots) frameSlots = buildSlots();
  const slot = frameSlots[i]; if (!slot) return;
  if (!heartTex) heartTex = canvasTex(128, 100, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#ffd1d8"); gr.addColorStop(1, "#ffe9b8"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.font = "60px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#e0405a"; g.fillText("♥", w / 2, h / 2 + 4); });
  const grp = new THREE.Group(); grp.position.copy(slot.p); grp.rotation.y = slot.r;
  box(1.18, .98, .06, STD(0x5a3a1e, .5), 0, 0, 0, grp, false); box(1.04, .84, .07, STD(0xf4ecd8, .9), 0, 0, .005, grp, false);
  const mat = new THREE.MeshBasicMaterial({ map: heartTex, color: 0xe6e6e6 });
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(.9, .7), mat); photo.position.z = .045; grp.add(photo);
  if (G[i].photo) loadFramePhoto(G[i].photo, mat);
  scene.add(grp); frames.set(i, grp);
  if (animate) { grp.scale.setScalar(.01); Amb.ding(); tween(700, (k) => grp.scale.setScalar(.01 + ease(k) * .99 + Math.sin(k * Math.PI) * .15)); }
}
function setOpenedPose(o) { o.lid.position.copy(o.lidEnd); o.lid.position.y = 0; o.lid.rotation.set(0, .7, 0); o.marker.visible = false; o.glow.material.opacity = .65; o.opened = true; }

/* ====================== window view: falling snow + fireworks ====================== */
let winCv, winCtx, winTex, winAcc = 0, finaleActive = false;
const winStars = Array.from({ length: 70 }, () => ({ x: Math.random() * 256, y: Math.random() * 150, a: .3 + Math.random() * .7 }));
const winTrees = Array.from({ length: 6 }, (_, i) => ({ x: 20 + i * 44, h: 50 + Math.random() * 40 }));
const winFlakes = Array.from({ length: 90 }, () => ({ x: Math.random() * 256, y: Math.random() * 256, r: .8 + Math.random() * 1.3, s: 8 + Math.random() * 20, p: Math.random() * 6 }));
const fireworks = [];
function drawWindow(dt) {
  const g = winCtx; if (!g) return;
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#050a22"); gr.addColorStop(1, "#1d2a5c"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (const st of winStars) { g.fillStyle = `rgba(255,255,255,${st.a})`; g.fillRect(st.x, st.y, 1.5, 1.5); }
  g.fillStyle = "#fff6d6"; g.beginPath(); g.arc(70, 52, 20, 0, 7); g.fill();
  if (finaleActive && Math.random() < dt * 1.6) fireworks.push({ x: 40 + Math.random() * 180, y: 25 + Math.random() * 95, age: 0, hue: Math.random() * 360, n: 34 });
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i]; f.age += dt; if (f.age > 1.7) { fireworks.splice(i, 1); continue; }
    const r = 62 * (1 - Math.exp(-f.age * 2.4)), fade = 1 - f.age / 1.7;
    for (let k = 0; k < f.n; k++) { const a = k / f.n * 6.283; g.fillStyle = `hsla(${f.hue + (k % 3) * 25},100%,${70 + (k % 2) * 15}%,${fade})`; g.beginPath(); g.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r + f.age * f.age * 16, 1.9, 0, 7); g.fill(); }
  }
  g.fillStyle = "#e8eefc"; g.fillRect(0, 205, 256, 51);
  g.fillStyle = "#0c2a22"; for (const t of winTrees) { g.beginPath(); g.moveTo(t.x, 210); g.lineTo(t.x + 18, 210 - t.h); g.lineTo(t.x + 36, 210); g.fill(); }
  g.fillStyle = "#fff";
  for (const f of winFlakes) { f.y += f.s * dt; f.p += dt; f.x += Math.sin(f.p) * dt * 6; if (f.y > 258) { f.y = -3; f.x = Math.random() * 256; } g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.fill(); }
  if (winTex) winTex.needsUpdate = true;
}

/* ====================== room ====================== */
function buildRoom() {
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;
  const wood = canvasTex(512, 512, (g) => {
    for (let y = 0; y < 8; y++) { const l = 38 + Math.random() * 12; g.fillStyle = `hsl(25,45%,${l}%)`; g.fillRect(0, y * 64, 512, 64);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,30,10,${Math.random() * .12})`; g.fillRect(Math.random() * 512, y * 64 + Math.random() * 64, rnd(20, 120), 1); }
      g.fillStyle = "rgba(30,15,5,.55)"; g.fillRect(0, y * 64, 512, 2); const off = Math.random() * 512; g.fillRect(off, y * 64, 2, 64); }
  }); wood.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: wood, roughness: .5, metalness: .04 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true; scene.add(floor);
  const rugT = canvasTex(512, 512, (g) => {
    g.fillStyle = "#7a1620"; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "#b99a5e"; g.lineWidth = 10; g.beginPath(); g.arc(256, 256, 238, 0, 7); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 214, 0, 7); g.stroke();
    g.fillStyle = "#b99a5e"; g.globalAlpha = .55;
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; g.save(); g.translate(256 + Math.cos(a) * 170, 256 + Math.sin(a) * 170); g.rotate(a); g.fillRect(-4, -26, 8, 52); g.restore(); }
    g.globalAlpha = .07; for (let i = 0; i < 6000; i++) { g.fillStyle = Math.random() > .5 ? "#fff" : "#000"; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  }); rugT.wrapS = rugT.wrapT = THREE.ClampToEdgeWrapping;
  const rug = new THREE.Mesh(new THREE.CircleGeometry(6.0, 64), new THREE.MeshStandardMaterial({ map: rugT, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(.6, .012, -1.2); rug.receiveShadow = true; scene.add(rug);
  const paper = canvasTex(256, 256, (g) => {
    g.fillStyle = "#1c4a37"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#235a43";
    for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 256);
    g.fillStyle = "#c9a85a"; g.globalAlpha = .5;
    for (let y = 32; y < 256; y += 64) for (let x = 32; x < 256; x += 64) { g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.fill(); }
  });
  const wallMat = (rx) => { const t = paper.clone(); t.needsUpdate = true; t.repeat.set(rx / 2.4, ROOM.h / 2.4); return new THREE.MeshStandardMaterial({ map: t, roughness: .95 }); };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, ROOM.h), wallMat(W)); back.position.set(cx, ROOM.h / 2, ROOM.z0); back.receiveShadow = true; scene.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(D, ROOM.h), wallMat(D)); left.rotation.y = Math.PI / 2; left.position.set(ROOM.x0, ROOM.h / 2, cz); left.receiveShadow = true; scene.add(left);
  const right = new THREE.Mesh(new THREE.PlaneGeometry(D, ROOM.h), wallMat(D)); right.rotation.y = -Math.PI / 2; right.position.set(ROOM.x1, ROOM.h / 2, cz); right.receiveShadow = true; scene.add(right);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), STD(0xe9dcc4, .95)); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, ROOM.h, cz); scene.add(ceil);
  const cream = STD(0xe9dfca, .7), woodDk = STD(0x4a2e1a, .6);
  box(W, 1.9, .12, cream, cx, .95, ROOM.z0 + .06, scene); box(W, .12, .2, cream, cx, 1.95, ROOM.z0 + .1, scene);
  box(.12, 1.9, D, cream, ROOM.x0 + .06, .95, cz, scene); box(.2, .12, D, cream, ROOM.x0 + .1, 1.95, cz, scene);
  box(.12, 1.9, D, cream, ROOM.x1 - .06, .95, cz, scene); box(.2, .12, D, cream, ROOM.x1 - .1, 1.95, cz, scene);
  box(W, .22, .25, cream, cx, ROOM.h - .11, ROOM.z0 + .12, scene);
  box(.25, .22, D, cream, ROOM.x0 + .12, ROOM.h - .11, cz, scene); box(.25, .22, D, cream, ROOM.x1 - .12, ROOM.h - .11, cz, scene);
  // window
  { const wx = 5.1, wy = 3.7, ww = 2.6, wh = 2.8;
    winCv = document.createElement("canvas"); winCv.width = winCv.height = 256; winCtx = winCv.getContext("2d");
    const night = new THREE.CanvasTexture(winCv); night.colorSpace = THREE.SRGBColorSpace; winTex = night; drawWindow(0);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: night, toneMapped: false })); glass.position.set(wx, wy, ROOM.z0 + .13); scene.add(glass);
    const fr = STD(0xf3ecdc, .6); box(ww + .3, .15, .2, fr, wx, wy + wh / 2 + .07, ROOM.z0 + .15, scene); box(ww + .4, .18, .3, fr, wx, wy - wh / 2 - .08, ROOM.z0 + .2, scene);
    box(.15, wh, .2, fr, wx - ww / 2 - .07, wy, ROOM.z0 + .15, scene); box(.15, wh, .2, fr, wx + ww / 2 + .07, wy, ROOM.z0 + .15, scene); box(.08, wh, .12, fr, wx, wy, ROOM.z0 + .16, scene); box(ww, .08, .12, fr, wx, wy, ROOM.z0 + .16, scene);
    const cur = STD(0x8e1f2a, .95); box(.55, wh + .5, .22, cur, wx - ww / 2 - .45, wy + .1, ROOM.z0 + .25, scene); box(.55, wh + .5, .22, cur, wx + ww / 2 + .45, wy + .1, ROOM.z0 + .25, scene);
    const wl = new THREE.PointLight(0x7f9bff, 6, 7, 2); wl.position.set(wx, wy, ROOM.z0 + 1.2); scene.add(wl); }
  // fireplace
  { const fx = -2.7, fz = ROOM.z0, brick = canvasTex(256, 256, (g) => {
      g.fillStyle = "#4a2b22"; g.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { const x = c * 64 + (r % 2) * 32, l = 30 + Math.random() * 12; g.fillStyle = `hsl(12,45%,${l}%)`; g.fillRect(x + 2, r * 32 + 2, 60, 28); }
    }); brick.repeat.set(1.5, 1.5);
    const bm = new THREE.MeshStandardMaterial({ map: brick, roughness: .95 });
    box(.8, 2.9, .9, bm, fx - 1.45, 1.45, fz + .45, scene); box(.8, 2.9, .9, bm, fx + 1.45, 1.45, fz + .45, scene); box(3.7, .6, .9, bm, fx, 2.6, fz + .45, scene);
    box(2.1, 2.3, .3, STD(0x120a08, 1), fx, 1.15, fz + .2, scene);
    box(4.6, .22, 1.25, woodDk, fx, 2.98, fz + .62, scene); box(4.0, .12, 1.3, STD(0x2a2420, .9), fx, .06, fz + .7, scene);
    box(3.7, 1.6, .9, bm, fx, 3.9, fz + .45, scene);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 1.6, 10), STD(0x3a2312, 1)); l.rotation.z = Math.PI / 2; l.position.set(fx, .3 + (s > 0 ? .28 : 0), fz + .65 + s * .08); l.rotation.y = s * .3; l.castShadow = true; scene.add(l); }
    const gt = glowTexture("255,150,50");
    for (let i = 0; i < 7; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: i % 2 ? 0xffb050 : 0xff7a20 })); sp.position.set(fx + rnd(-.55, .55), .7, fz + .8 + rnd(-.1, .1)); sp.userData = { bx: sp.position.x, ph: rnd(0, 6), s: rnd(.8, 1.5) }; scene.add(sp); flames.push(sp); }
    firelight = new THREE.PointLight(0xff7a2a, 55, 13, 2); firelight.position.set(fx, 1.0, fz + 1.4); scene.add(firelight);
    const wr = new THREE.Mesh(new THREE.TorusGeometry(.62, .17, 12, 36), STD(0x14502d, .9)); wr.position.set(fx, 3.95, fz + .93); scene.add(wr);
    const bow = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 10), STD(0xc8323c, .5)); bow.position.set(fx, 3.35, fz + 1.0); scene.add(bow);
    for (let i = 0; i < 20; i++) { const a = Math.random() * 6.28, b = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), STD(i % 2 ? 0xc8323c : 0xffd54a, .4, .5)); b.position.set(fx + Math.cos(a) * .62, 3.95 + Math.sin(a) * .62, fz + 1.05); scene.add(b); }
    [-1.4, -.2, 1.0].forEach((dx, i) => { const st = new THREE.Group(); st.position.set(fx + dx, 2.88, fz + 1.28);
      const col = [0xc8323c, 0x1f6b45, 0xc8323c][i]; const leg = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .8, 10), STD(col, .9)); leg.position.y = -.4; st.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(.24, 10, 8), STD(col, .9)); foot.position.set(0, -.8, .12); foot.scale.set(1, .8, 1.3); st.add(foot);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .16, 10), STD(0xf4f1ea, 1)); cuff.position.y = -.02; st.add(cuff); st.rotation.z = rnd(-.05, .05); scene.add(st); }); }
  // sofa
  { const sofa = new THREE.Group(); sofa.position.set(-5.9, 0, 0); scene.add(sofa);
    const fab = STD(0x7a4a32, .85), cush = STD(0x93603f, .9);
    box(2.1, .45, 4.8, STD(0x3a2312, .7), 0, .23, 0, sofa); box(.55, 1.9, 4.8, fab, -.8, .95, 0, sofa);
    for (const z of [-2.2, 2.2]) box(2.1, 1.2, .5, fab, 0, .75, z, sofa);
    for (const z of [-1.05, 1.05]) box(1.5, .3, 2.0, cush, .2, .62, z, sofa);
    for (const z of [-1.05, 1.05]) { const b = box(.3, 1.0, 1.9, cush, -.42, 1.25, z, sofa); b.rotation.z = -.12; }
    const pc = [0xc8323c, 0x1f6b45]; for (let i = 0; i < 2; i++) { const p = box(.25, .75, .75, STD(pc[i], .9), -.25, 1.05, i ? -2.0 : 2.0, sofa); p.rotation.set(rnd(-.1, .1), rnd(-.3, .3), -.2); } }
  // floor lamp
  { const lx = -6.3, lz = 3.1; const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 4.2, 8), STD(0x2a2420, .4, .6)); pole.position.set(lx, 2.1, lz); scene.add(pole);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.35, .6, .75, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xffe3b0, emissive: 0xffb866, emissiveIntensity: 1.4, side: THREE.DoubleSide })); shade.position.set(lx, 4.3, lz); scene.add(shade);
    const ll = new THREE.PointLight(0xffc27a, 22, 11, 2); ll.position.set(lx + .3, 4.0, lz); scene.add(ll); }
  // string lights over the back wall
  { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(lerp(ROOM.x0 + .3, ROOM.x1 - .3, t), 6.0 - Math.sin(t * Math.PI) * .9 + (i % 2 ? -.15 : 0), ROOM.z0 + .25)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, .05, 6, false), STD(0x14502d, .9)));
    const N = 46, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), N), m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) { const p = curve.getPoint(i / (N - 1)); m.makeTranslation(p.x, p.y - .08, p.z + .05); mesh.setMatrixAt(i, m); }
    addTwinkle(mesh, N, [0xff4d4d, 0xffd54a, 0x69f0ae, 0x40c4ff, 0xfff0c0].map((c) => new THREE.Color(c))); scene.add(mesh); }
}

/* ====================== characters ====================== */
const STAND_Y = 1.7, SIT_Y = .9;
const POSE = {
  sit:   { hipY: SIT_Y,   thigh: -1.5708, shin: 1.5708, arm: -.35, fore: -1.15, torso: -.04, head: 0 },
  stand: { hipY: STAND_Y, thigh: 0,       shin: 0,      arm: .02,  fore: -.12,  torso: 0,    head: 0 },
  bend:  { hipY: STAND_Y - .1, thigh: -.15, shin: .25,  arm: -1.05, fore: -.45,  torso: .6,   head: .35 },
};
const lerpPose = (a, b, t) => { const o = {}; for (const k in b) o[k] = lerp(a[k], b[k], t); return o; };

function makeAvatar(o) {
  const root = new THREE.Group(), M = (c, r = .7) => STD(c, r);
  const skin = M(o.skin, .55), top = M(o.top, .9), pants = M(o.pants, .8), shoe = M(0x2a1d18, .6), hairM = M(o.hair, .5);
  const A = { root };
  const hips = new THREE.Group(); root.add(hips); A.hips = hips;
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(.3, 16, 12), pants); pelvis.scale.set(1.05, .7, .8); hips.add(pelvis);
  const torso = new THREE.Group(); torso.position.y = .1; hips.add(torso); A.torso = torso;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(.36, .55, 6, 16), top); chest.position.y = .62; chest.scale.set(1.05, 1, .72); torso.add(chest);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, .2, 10), skin); neck.position.y = 1.3; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 1.6; torso.add(head); A.head = head;
  head.add(new THREE.Mesh(new THREE.SphereGeometry(.36, 24, 18), skin));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), M(0x1a1010, .3)); e.position.set(s * .13, .04, .325); e.scale.z = .6; head.add(e);
    const ch = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff9ca0, roughness: 1, transparent: true, opacity: .55 })); ch.position.set(s * .21, -.07, .29); ch.scale.set(1, .6, .35); head.add(ch); }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(.075, .014, 6, 14, Math.PI), M(0x8a3a3a, .5)); mouth.rotation.z = Math.PI; mouth.position.set(0, -.1, .345); head.add(mouth);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), skin); nose.position.set(0, -.02, .36); head.add(nose);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.385, 24, 18, 0, Math.PI * 2, 0, Math.PI * .56), hairM); cap.position.y = .02; cap.rotation.x = -.32; head.add(cap);
  if (o.long) {
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .75, 6, 14), hairM); back.position.set(0, -.5, -.14); back.scale.set(1.15, 1, .6); head.add(back);
    for (const s of [-1, 1]) { const lock = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .55, 4, 10), hairM); lock.position.set(s * .33, -.35, .0); head.add(lock); }
  }
  { const hat = new THREE.Group(); hat.position.set(0, .22, -.04); hat.rotation.x = -.28;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.31, .68, 18), M(0xc8323c, .8)); cone.position.y = .3; cone.rotation.z = .12; hat.add(cone);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(.325, .075, 10, 26), M(0xf4f1ea, 1)); trim.rotation.x = Math.PI / 2; hat.add(trim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), M(0xf4f1ea, 1)); pom.position.set(.09, .64, 0); hat.add(pom); head.add(hat); }
  A.arm = []; A.fore = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * .5, 1.05, 0); torso.add(sh);
    const ua = new THREE.Mesh(new THREE.CylinderGeometry(.11, .1, .55, 10), top); ua.position.y = -.275; sh.add(ua);
    const el = new THREE.Group(); el.position.y = -.55; sh.add(el);
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(.1, .085, .5, 10), top); fa.position.y = -.25; el.add(fa);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.105, 10, 8), skin); hand.position.y = -.54; el.add(hand);
    A.arm.push(sh); A.fore.push(el);
  }
  A.thigh = []; A.shin = [];
  for (const s of [-1, 1]) {
    const th = new THREE.Group(); th.position.set(s * .17, 0, 0); hips.add(th);
    const tm = new THREE.Mesh(new THREE.CylinderGeometry(.17, .14, .8, 10), pants); tm.position.y = -.4; th.add(tm);
    const kn = new THREE.Group(); kn.position.y = -.8; th.add(kn);
    const sm = new THREE.Mesh(new THREE.CylinderGeometry(.14, .12, .8, 10), pants); sm.position.y = -.4; kn.add(sm);
    const ft = new THREE.Mesh(new THREE.BoxGeometry(.22, .13, .4), shoe); ft.position.set(0, -.82, .09); kn.add(ft);
    A.thigh.push(th); A.shin.push(kn);
  }
  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  A.pose = { ...POSE.sit }; A.walkPh = 0;
  return A;
}
function applyPose(A, p) {
  A.hips.position.y = p.hipY; A.torso.rotation.x = p.torso; A.head.rotation.x = p.head;
  for (let i = 0; i < 2; i++) { A.thigh[i].rotation.x = p.thighA ? p.thighA[i] : p.thigh; A.shin[i].rotation.x = p.shinA ? p.shinA[i] : p.shin; A.arm[i].rotation.x = p.armA ? p.armA[i] : p.arm; A.fore[i].rotation.x = p.fore; }
  A.pose = p;
}
function walkPose(ph) {
  const s = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
  return { hipY: STAND_Y - Math.abs(Math.cos(ph)) * .07, thighA: [-s * .7, -s2 * .7], shinA: [Math.max(0, s2) + .05, Math.max(0, s) + .05], armA: [s * .55, s2 * .55], fore: -.35, torso: .04, head: 0, thigh: 0, shin: 0, arm: 0 };
}
const flat = (p) => ({ hipY: p.hipY, thigh: p.thighA ? (p.thighA[0] + p.thighA[1]) / 2 * 0 : p.thigh, shin: p.shinA ? .05 : p.shin, arm: p.armA ? 0 : p.arm, fore: p.fore, torso: p.torso, head: p.head });

function route(a, b, ignoreIdx = -1) {
  const obs = [{ x: TREE_POS.x, z: TREE_POS.z, r: 2.0 }];
  giftObjs.forEach((o) => { if (o.idx !== ignoreIdx && o.grp.visible) obs.push({ x: o.grp.position.x, z: o.grp.position.z, r: .78 }); });
  const pts = [a.clone(), b.clone()];
  for (let iter = 0; iter < 8; iter++) {
    let changed = false;
    for (let i = 0; i < pts.length - 1 && !changed; i++) {
      const p = pts[i], q = pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, L2 = dx * dx + dz * dz || 1e-6;
      for (const ob of obs) {
        let t = ((ob.x - p.x) * dx + (ob.z - p.z) * dz) / L2; t = Math.max(0, Math.min(1, t));
        const cx = p.x + dx * t, cz = p.z + dz * t, ddx = cx - ob.x, ddz = cz - ob.z, dist = Math.hypot(ddx, ddz);
        if (dist < ob.r + .3 && t > .02 && t < .98) {
          let nx = ddx, nz = ddz, nl = Math.hypot(nx, nz);
          if (nl < .01) { nx = -dz; nz = dx; nl = Math.hypot(nx, nz); }
          pts.splice(i + 1, 0, new THREE.Vector3(ob.x + nx / nl * (ob.r + .6), 0, ob.z + nz / nl * (ob.r + .6))); changed = true; break;
        }
      }
    }
    if (!changed) break;
  }
  return pts;
}
function standSpotFor(o) {
  const g = o.grp.position, best = { d: 1e9, p: null };
  const free = (x, z) => { for (const q of giftObjs) if (q !== o && Math.hypot(q.grp.position.x - x, q.grp.position.z - z) < .85) return false; return Math.hypot(x - TREE_POS.x, z - TREE_POS.z) > 2.0 && x > ROOM.x0 + .8 && x < ROOM.x1 - .8 && z < ROOM.z1 - .5; };
  for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, dist = 1.05 + Math.max(o.w, o.d) * .3, x = g.x + Math.cos(a) * dist, z = g.z + Math.sin(a) * dist; if (!free(x, z)) continue; const d = Math.hypot(x - STAND_HER.x, z - STAND_HER.z) - (z > g.z ? 1.5 : 0); if (d < best.d) { best.d = d; best.p = new THREE.Vector3(x, 0, z); } }
  return best.p || new THREE.Vector3(g.x, 0, g.z + 1.3);
}
const standUp = () => tween(900, (k) => { const e = ease(k); applyPose(her, lerpPose(POSE.sit, POSE.stand, e)); her.root.position.x = lerp(SEAT_HER.x, STAND_HER.x, e); });
const sitDown = () => tween(1000, (k) => { const e = ease(k); applyPose(her, lerpPose(POSE.stand, POSE.sit, e)); her.root.position.x = lerp(STAND_HER.x, SEAT_HER.x, e); });
function walkPath(pts, speed = 3.3) {
  let i = 1;
  return run((dt) => {
    if (i >= pts.length) { applyPose(her, POSE.stand); return true; }
    const p = her.root.position, tgt = pts[i], dx = tgt.x - p.x, dz = tgt.z - p.z, dist = Math.hypot(dx, dz), step = speed * dt;
    her.root.rotation.y += shortAngle(her.root.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
    her.walkPh += dt * speed * 3.1; applyPose(her, walkPose(her.walkPh));
    const stp = Math.floor(her.walkPh / Math.PI); if (stp !== her.lastStep) { her.lastStep = stp; Amb.step(); }
    if (dist <= step) { p.x = tgt.x; p.z = tgt.z; i++; } else { p.x += dx / dist * step; p.z += dz / dist * step; }
    return false;
  });
}
const turnTo = (A, angle, ms = 450) => { const from = A.root.rotation.y, d = shortAngle(from, angle); return tween(ms, (k) => { A.root.rotation.y = from + d * ease(k); }); };
const poseTo = (A, to, ms = 450) => { const from = flat(A.pose); return tween(ms, (k) => applyPose(A, lerpPose(from, to, ease(k)))); };

/* ====================== build world ====================== */
function buildWorld() {
  const canvas = $("scene"), mobile = innerWidth < 700;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x0d080a);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;

  camera = new THREE.PerspectiveCamera(42, 1, .1, 120);
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = .07; controls.enablePan = false;
  controls.minDistance = 7; controls.maxDistance = 26; controls.minPolarAngle = .55; controls.maxPolarAngle = 1.58;
  controls.minAzimuthAngle = -.95; controls.maxAzimuthAngle = .95;

  scene.add(new THREE.HemisphereLight(0xffe3c0, 0x3a2418, .75));
  const spot = new THREE.SpotLight(0xffd9a8, 150, 40, 1.15, .7, 2); spot.position.set(-.5, 6.3, 1.5); spot.target.position.set(0, 0, -1.5); spot.castShadow = true;
  spot.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); spot.shadow.bias = -.0003; spot.shadow.normalBias = .03; scene.add(spot, spot.target);

  buildRoom(); buildTree(mobile); buildGifts();
  her = makeAvatar({ skin: 0xf0c6a0, hair: 0x2a1812, top: 0xc8323c, pants: 0x2b2d44, long: true });
  him = makeAvatar({ skin: 0xe0b08a, hair: 0x1d140e, top: 0x1f6b45, pants: 0x232838, long: false });
  for (const [A, seat] of [[her, SEAT_HER], [him, SEAT_HIM]]) { A.root.position.copy(seat); A.root.rotation.y = Math.PI / 2; applyPose(A, POSE.sit); scene.add(A.root); }

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .5, .5, .92); composer.addPass(bloom); composer.addPass(new OutputPass());

  function resize() {
    const w = innerWidth, h = innerHeight, ar = w / h;
    renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = ar; camera.fov = ar < 1 ? 62 : 42; camera.updateProjectionMatrix();
    baseDist = ar < 1 ? Math.min(21, Math.max(12, 7.9 / ar)) : 17;
  }
  resize(); addEventListener("resize", resize);
  let sweepTimer; controls.addEventListener("start", () => { sweepOn = false; clearTimeout(sweepTimer); });
  controls.addEventListener("end", () => { clearTimeout(sweepTimer); sweepTimer = setTimeout(() => { sweepOn = true; }, 5000); });
  camera.position.set(0.8, 4.6, baseDist); controls.target.set(-0.3, 2.2, -1.6); controls.update();
  setupPicking(canvas); renderer.setAnimationLoop(frame);
}

/* ====================== picking ====================== */
function setupPicking(canvas) {
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), v = new THREE.Vector3(); let down = null;
  const pick = (e) => {
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = -1, bd = e.pointerType === "mouse" ? 26 : 38;
    for (const o of giftObjs) { if (!o.grp.visible) continue; o.grp.getWorldPosition(v); v.y += o.h * .7; v.project(camera); if (v.z > 1) continue; const d = Math.hypot((v.x * .5 + .5) * r.width - px, (-v.y * .5 + .5) * r.height - py); if (d < bd) { bd = d; best = o.idx; } }
    if (best >= 0) return best;
    ptr.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1); ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables, false).find((h) => giftObjs[h.object.userData.idx] && giftObjs[h.object.userData.idx].grp.visible); return hit ? hit.object.userData.idx : -1;
  };
  canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener("pointerup", (e) => {
    if (!down || busy) { down = null; return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved < 8 && dt < 600) { const i = pick(e); if (i >= 0) openGift(i); }
  });
  canvas.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || busy) return; hoverIdx = pick(e); canvas.classList.toggle("pick", hoverIdx >= 0); });
}

/* ====================== main loop ====================== */
let talking = false, sweepOn = true;
function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  for (let i = updaters.length - 1; i >= 0; i--) if (updaters[i](dt)) updaters.splice(i, 1);
  if (camTween) {
    const k = Math.min(1, (performance.now() - camTween.t0) / camTween.dur), e = ease(k);
    camera.position.lerpVectors(camTween.fp, camTween.tp, e); controls.target.lerpVectors(camTween.ft, camTween.tt, e);
    if (k >= 1) { const cb = camTween.done; camTween = null; cb && cb(); }
  }
  if (sweepOn && !busy && !camTween && camera.aspect < 1) { const tx = lerp(-2.6, 1.8, .5 + .5 * Math.sin(t * .22 - 1.2)), d = (tx - controls.target.x) * Math.min(1, dt * 1.5); controls.target.x += d; camera.position.x += d; }
  controls.update();
  const c = new THREE.Color();
  for (const tw of twinkles) {
    for (let i = 0; i < tw.N; i++) { const f = .35 + .65 * (.5 + .5 * Math.sin(t * 2.2 + tw.phase[i] * 3)); c.copy(tw.base[i]).multiplyScalar(f * 2.2 * (finaleActive ? 1.3 : 1)); tw.mesh.setColorAt(i, c); }
    tw.mesh.instanceColor.needsUpdate = true;
  }
  if (confetti) { const { a, v, N } = confetti; for (let i = 0; i < N; i++) { a[i * 3 + 1] -= v[i] * dt * 1.2; a[i * 3] += Math.sin(t * .8 + i) * dt * .25; if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 6.3; } confetti.pts.geometry.attributes.position.needsUpdate = true; }
  winAcc += dt; if (winAcc > 1 / 24) { drawWindow(winAcc); winAcc = 0; }
  if (starMesh) { starMesh.rotation.y = t * .8; starMesh.material.emissiveIntensity = 2.2 + Math.sin(t * 2.4) * .5; }
  for (const f of flames) { const u = f.userData; f.position.x = u.bx + Math.sin(t * 5 + u.ph) * .06; f.position.y = .75 + (Math.sin(t * 7 + u.ph) * .5 + .5) * .35; const s = u.s * (1.1 + Math.sin(t * 9 + u.ph * 2) * .25); f.scale.set(s, s * 1.3, 1); f.material.opacity = .65 + Math.sin(t * 11 + u.ph) * .25; }
  if (firelight) firelight.intensity = 52 + Math.sin(t * 13) * 7 + Math.sin(t * 5.3) * 6;
  const nextIdx = nextGiftIndex();
  for (const o of giftObjs) {
    if (o.marker.visible) {
      const isNext = o.idx === nextIdx, pulse = isNext ? 1 + Math.sin(t * 4) * .12 : 1;
      o.marker.position.y = o.marker.userData.baseY + Math.sin(t * 2 + o.idx) * .07;
      o.marker.scale.setScalar(.6 * (hoverIdx === o.idx ? 1.25 : 1) * (isNext ? 1.3 : 1) * pulse);
      if (!o.anim) o.marker.material.opacity = isNext ? 1 : .45;
    }
    if (o.opened) o.glow.scale.setScalar(1.5 + Math.sin(t * 2 + o.idx) * .13);
  }
  Amb.duck(songPlaying());
  for (const A of [him, her]) if (A && A.pose && A.pose.hipY === SIT_Y) A.torso.rotation.x = -.04 + Math.sin(t * 1.6 + (A === her ? 1 : 0)) * .012;
  if (him) him.head.rotation.x = talking ? Math.sin(t * 9) * .06 + .03 : Math.sin(t * .7) * .02;
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.life += dt; const k = b.life / 1.4;
    if (k >= 1) { scene.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(i, 1); continue; }
    const p = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.n; j++) { p.array[j * 3] += b.v[j * 3] * dt; p.array[j * 3 + 1] += (b.v[j * 3 + 1] - 2.2 * b.life) * dt; p.array[j * 3 + 2] += b.v[j * 3 + 2] * dt; }
    p.needsUpdate = true; b.pts.material.opacity = 1 - k;
  }
  for (const o of giftObjs) if (o.anim) {
    const k = Math.min(1, (performance.now() - o.anim.t0) / o.anim.dur), e = ease(k);
    o.lid.position.x = o.lidStart.x + (o.lidEnd.x - o.lidStart.x) * e; o.lid.position.z = o.lidStart.z + (o.lidEnd.z - o.lidStart.z) * e;
    o.lid.position.y = o.lidStart.y + (0 - o.lidStart.y) * e + Math.sin(Math.PI * k) * 1.1;
    o.lid.rotation.set(Math.sin(k * Math.PI) * .6, e * .7, Math.sin(k * Math.PI) * -.5);
    o.glow.material.opacity = e * .65; o.marker.material.opacity = 1 - e;
    if (k >= 1) { const d = o.anim.done; o.anim = null; setOpenedPose(o); d && d(); }
  }
  composer.render();
}
function burst(pos) {
  const n = 70, a = new Float32Array(n * 3), v = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = pos.x; a[i * 3 + 1] = pos.y; a[i * 3 + 2] = pos.z; const th = rnd(0, 6.283), up = rnd(1, 4), sp = rnd(.8, 2.4); v[i * 3] = Math.cos(th) * sp; v[i * 3 + 1] = up; v[i * 3 + 2] = Math.sin(th) * sp; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture("255,225,140"), size: .28, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false;
  scene.add(pts); bursts.push({ pts, n, v, life: 0 });
}

/* ====================== the gift sequence ====================== */
const audio = window.__audio = new Audio(); audio.preload = "auto";
/* ---- songs: an mp3 file (g.song) or a YouTube video (g.youtube, optional g.start in seconds) ---- */
const yt = window.__yt = { player: null, ready: null, playing: false, mode: "a", failTimer: 0 };
const ytId = (v) => { const m = String(v || "").match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || String(v || "").match(/^([\w-]{11})$/); return m ? m[1] : null; };
function setSongUI(playing, text) { $("playBtn").textContent = playing ? "⏸" : "▶"; $("songState").textContent = text; }
function loadYT() {
  if (yt.ready) return yt.ready;
  yt.ready = new Promise((res) => {
    window.onYouTubeIframeAPIReady = () => { yt.player = new YT.Player("ytHost", { width: "200", height: "200", playerVars: { playsinline: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, origin: location.origin },
      events: { onReady: () => res(true), onStateChange: (e) => { yt.playing = e.data === 1 || e.data === 3; if (e.data === 1) { clearTimeout(yt.failTimer); setSongUI(true, "♪ playing"); } if (e.data === 2) setSongUI(false, "paused"); if (e.data === 0) setSongUI(false, "play again"); },
        onError: (e) => { yt.playing = false; yt.err = e.data; setSongUI(false, "can't play here"); const l = $("songLink"); if (yt.cur) { l.href = "https://music.youtube.com/watch?v=" + yt.cur; l.classList.remove("hidden"); } } } }); };
    const t = document.createElement("script"); t.src = "https://www.youtube.com/iframe_api"; t.onerror = () => res(false); document.head.appendChild(t);
  });
  return yt.ready;
}
/* ---- Spotify embed (used for songs YouTube won't let us play): she taps play inside the embed ---- */
const sp = { ctrl: null, ready: null, playing: false };
function loadSpotify() {
  if (sp.ready) return sp.ready;
  sp.ready = new Promise((res) => {
    window.onSpotifyIframeApiReady = (API) => { sp.api = API; res(true); };
    const t = document.createElement("script"); t.src = "https://open.spotify.com/embed/iframe-api/v1"; t.async = true; t.onerror = () => res(false); document.head.appendChild(t);
  });
  return sp.ready;
}
function spotShow(id) {
  $("spotWrap").classList.remove("hidden");
  loadSpotify().then((ok) => {
    if (!ok) { $("spotWrap").innerHTML = '<a class="songlink" target="_blank" rel="noopener" href="https://open.spotify.com/track/' + id + '">Open on Spotify ↗</a>'; return; }
    const uri = "spotify:track:" + id;
    if (sp.ctrl) { sp.ctrl.loadUri(uri); return; }
    sp.api.createController($("spotHost"), { uri, width: "100%", height: 80, theme: "dark" }, (c) => {
      sp.ctrl = c; c.addListener("playback_update", (e) => { sp.playing = !!(e.data && !e.data.isPaused); });
      sp.pending = null;
    });
  });
}
const songPlaying = () => (yt.mode === "s" ? sp.playing : yt.mode === "y" ? yt.playing : !!audio.src && !audio.paused && !audio.ended);
function songStop() { audio.pause(); sp.playing = false; if (sp.ctrl) try { sp.ctrl.pause(); } catch (e) {} $("spotWrap").classList.add("hidden"); clearTimeout(yt.failTimer); if (yt.player && yt.player.pauseVideo) try { yt.player.pauseVideo(); } catch (e) {} yt.playing = false; }
function songStart(g) {
  songStop(); $("songLink").classList.add("hidden"); yt.cur = ytId(g.youtube); yt.err = null;
  if (g.spotify) { yt.mode = "s"; spotShow(g.spotify); return; }
  const plist = String(g.youtube || "").match(/[?&]list=([\w-]+)/);
  if (g.youtube && (ytId(g.youtube) || plist)) {
    yt.mode = "y"; setSongUI(true, "♪ loading…");
    loadYT().then((ok) => { if (!ok || !yt.player.loadVideoById) return setSongUI(false, "needs internet");
      if (ytId(g.youtube)) yt.player.loadVideoById({ videoId: ytId(g.youtube), startSeconds: g.start || 0 });
      else yt.player.loadPlaylist({ listType: "playlist", list: plist[1], index: 0, startSeconds: g.start || 0 });
      yt.failTimer = setTimeout(() => { if (!yt.playing && !yt.err) setSongUI(false, "tap ▶ for the song"); }, 3500); });
  } else {
    yt.mode = "a"; audio.src = g.song || ""; audio.currentTime = 0;
    const pr = g.song ? audio.play() : null;
    if (pr && pr.catch) pr.catch(() => setSongUI(false, "tap ▶ for the song"));
    setSongUI(!!g.song, "♪ playing");
  }
}
let typeToken = 0, lastNew = -1;
const flyTo = (pos, target, dur) => new Promise((res) => { camTween = { t0: performance.now(), dur, fp: camera.position.clone(), tp: pos, ft: controls.target.clone(), tt: target, done: res }; });

function typeMessage(text) {
  const tok = ++typeToken, shown = $("msgShown"), rest = $("msgRest"); shown.textContent = ""; rest.textContent = text; talking = true;
  let i = 0; (function step() {
    if (tok !== typeToken) return; i = Math.min(text.length, i + 1); shown.textContent = text.slice(0, i); rest.textContent = text.slice(i);
    if (i < text.length) setTimeout(step, 32); else talking = false;
  })();
}

async function openGift(i) {
  const g = G[i], o = giftObjs[i]; if (!o || busy) return;
  if (!opened.has(i) && i > nextGiftIndex()) { showToast("Please open gift " + (nextGiftIndex() + 1) + " first 🎁"); return; }
  busy = true; $("scene").classList.remove("pick"); controls.enabled = false;
  const replay = opened.has(i), portrait = innerWidth < innerHeight;

  // the song starts on the tap (browsers only allow audio from a tap)
  songStart(g); $("playBtn").parentElement.classList.toggle("hidden", !!g.spotify || !(g.song || g.youtube));
  $("cardWho").textContent = "💬 " + C.fromName + " says"; $("cardTitle").textContent = g.title || ""; $("cardDate").textContent = g.date || "";
  $("msgShown").textContent = ""; $("msgRest").textContent = g.message || "";
  const img = $("cardImg"), ph = $("cardPlaceholder"); img.classList.remove("hidden"); ph.classList.add("hidden");
  img.onerror = () => { img.classList.add("hidden"); ph.classList.remove("hidden"); }; img.src = g.photo || ""; img.alt = g.title || "Us";

  savedView = { pos: camera.position.clone(), tgt: controls.target.clone() };
  const gp = o.grp.position.clone(), spot = standSpotFor(o), path = route(STAND_HER, spot, i);
  const mid = new THREE.Vector3((STAND_HER.x + gp.x) / 2, 1.6, (STAND_HER.z + gp.z) / 2);
  const camMid = flyTo(new THREE.Vector3(mid.x + .5, 4.4, mid.z + (portrait ? 13.5 : 9.5)), new THREE.Vector3(mid.x, 1.0, mid.z), 1500);
  await standUp(); await turnTo(her, Math.atan2(path[1].x - STAND_HER.x, path[1].z - STAND_HER.z), 250);
  await walkPath(path);
  await camMid;
  const face = Math.atan2(gp.x - her.root.position.x, gp.z - her.root.position.z);
  const cm = new THREE.Vector3((gp.x + spot.x) / 2, 0, (gp.z + spot.z) / 2);
  // side-on view of her + the gift so she never blocks it
  const ax = gp.x - spot.x, az = gp.z - spot.z, al = Math.hypot(ax, az) || 1;
  let px = az / al, pz = -ax / al;
  if (pz < -.01 || (Math.abs(pz) < .3 && px * (0 - cm.x) < 0)) { px = -px; pz = -pz; }
  const cd = portrait ? 10.5 : 6.0;
  const closeCam = flyTo(new THREE.Vector3(cm.x + px * cd, innerWidth < 700 ? 2.6 : 3.0, cm.z + pz * cd), new THREE.Vector3(cm.x, innerWidth < 700 ? -.5 : 1.35, cm.z), 1100);
  await turnTo(her, face, 450); await poseTo(her, POSE.bend, 550);
  if (!replay) {
    Amb.ding(); lastNew = i;
    await new Promise((res) => { o.anim = { t0: performance.now(), dur: 900, done: res }; });
    const wp = new THREE.Vector3(); o.grp.getWorldPosition(wp); wp.y += o.h + .2; burst(wp); opened.add(i); save(); updateCounter();
  } else { await wait(500); }
  await closeCam; await poseTo(her, { ...POSE.stand, arm: -.5, fore: -1.0, torso: -.05, head: -.12 }, 450);
  $("card").classList.remove("hidden"); $("modal").classList.remove("hidden"); sparkle(); typeMessage(g.message || "");
}

async function closeModal() {
  if ($("card").classList.contains("hidden")) return;
  songStop(); typeToken++; talking = false;
  $("modal").classList.add("hidden"); $("card").classList.add("hidden");
  const back = savedView, camBack = flyTo(back.pos, back.tgt, 2600);
  if (lastNew >= 0) { const n = lastNew; lastNew = -1; setTimeout(() => showFrame(n, true), 1500); }
  const from = her.root.position.clone(), pts = route(from, STAND_HER);
  await poseTo(her, POSE.stand, 300);
  if (pts.length > 1) await turnTo(her, Math.atan2(pts[1].x - from.x, pts[1].z - from.z), 250);
  await walkPath(pts); await turnTo(her, Math.PI / 2, 350); await sitDown(); await camBack;
  busy = false; controls.enabled = true;
  if (mainOpened() >= NMAIN) revealBonus();
  if (opened.size === G.length && !finaleShown) { finaleShown = true; runFinale(); }
}
$("closeBtn").addEventListener("click", closeModal);
$("playBtn").addEventListener("click", () => {
  if (yt.mode === "y") { if (!yt.player || !yt.player.playVideo) return; if (yt.playing) yt.player.pauseVideo(); else yt.player.playVideo(); return; }
  if (audio.paused) { audio.play().catch(() => {}); setSongUI(true, "♪ playing"); } else { audio.pause(); setSongUI(false, "paused"); }
});
audio.addEventListener("ended", () => { $("playBtn").textContent = "▶"; $("songState").textContent = "play again"; });
function sparkle() {
  const m = $("modal");
  for (let i = 0; i < 18; i++) {
    const s = document.createElement("div"); s.textContent = ["✨", "❄️", "⭐", "💖"][i % 4];
    Object.assign(s.style, { position: "fixed", left: "50%", top: "62%", fontSize: (12 + Math.random() * 16) + "px", pointerEvents: "none", zIndex: 120, transition: "transform 1.1s ease-out, opacity 1.1s" }); m.appendChild(s);
    requestAnimationFrame(() => { s.style.transform = `translate(${(Math.random() - .5) * 340}px, ${(Math.random() - .9) * 260}px) rotate(${Math.random() * 360}deg)`; s.style.opacity = 0; });
    setTimeout(() => s.remove(), 1200);
  }
}

/* ====================== Finale ====================== */
let finaleShown = false;
let confetti = null;
function startFinaleFx() {
  if (finaleActive) return; finaleActive = true; bloom.strength = .62;
  const N = 420, a = new Float32Array(N * 3), col = new Float32Array(N * 3), v = new Float32Array(N), pal = [0xffd54a, 0xff4d4d, 0x69f0ae, 0x40c4ff, 0xffffff, 0xff80ab].map((c) => new THREE.Color(c));
  for (let i = 0; i < N; i++) { a[i * 3] = rnd(-6.5, 6.5); a[i * 3 + 1] = rnd(0, 6.3); a[i * 3 + 2] = rnd(-6.5, 4.5); v[i] = rnd(.5, 1.6); const c = pal[i % pal.length]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .12, map: glowTexture("255,255,255"), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false;
  scene.add(pts); confetti = { pts, a, v, N };
}
async function runFinale() {
  startFinaleFx(); busy = true; controls.enabled = false; sweepOn = false;
  await flyTo(new THREE.Vector3(.8, 4.6, baseDist + 1.5), new THREE.Vector3(-.3, 2.2, -1.6), 3400);
  await wait(1200); controls.enabled = true; busy = false; sweepOn = true; showFinale();
}
function showFinale() { startFinaleFx(); $("finalTitle").textContent = C.finalTitle; $("finalMsg").textContent = C.finalMessage; $("finalSig").textContent = "— " + C.fromName; $("finale").classList.remove("hidden"); }
$("finaleBtn").addEventListener("click", showFinale);
$("finaleClose").addEventListener("click", () => $("finale").classList.add("hidden"));

tick(); // start last, after everything above is defined
