// Sparky puppet engine: makeSparky(canvas, { embed, skin, base }) -> { postMessage(cmd), ready }
// Needs sprites/rig/rig.js (window.RIG) loaded first.
window.makeSparky = function makeSparky(cv, opts = {}) {
// =====================================================================================
//  Sparky puppet. Everything is in a 512x512 stage. "Art pixels" are 3 stage units:
//  code-drawn parts (arms, legs, pupils, brows, keyboard, sparks) are drawn on 171px
//  layers and scaled x3 so they match the pixel size of the drawings.
// =====================================================================================
const R = window.RIG, N = 512, AP = 3, LN = 171, TAU = Math.PI * 2;
const ctx = cv.getContext('2d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EMBED = !!opts.embed;

// ---------- small math helpers ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angDelta = (a, b) => ((b - a + Math.PI * 3) % TAU) - Math.PI;
const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = t => t * t * (3 - 2 * t);
const rnd = (a, b) => a + Math.random() * (b - a);
const spring = (v, k = 300, d = 22) => ({ v, t: v, vel: 0, k, d });
const sstep = (s, dt) => { s.vel += ((s.t - s.v) * s.k - s.vel * s.d) * dt; s.v += s.vel * dt; return s.v; };

// ---------- palette ----------
const C = { ink:'#08080e', blue:'#00a1ff', dblue:'#2f3cf0', lblue:'#86dcff', white:'#ffffff', cream:'#ffeed3',
            yellow:'#ffd21f', lyellow:'#fff3a0', grey:'#cfccc6', dgrey:'#8d8a86', mgrey:'#aeaaa4' };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// ---------- off-screen layers ----------
function layer(w = LN, h = LN) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return { c, x };
}
// snap a code-drawn layer to a small palette with hard edges, so it reads as pixel art
function quantizer(list) {
  const P = list.map(hex), cache = new Map();
  return l => {
    const d = l.x.getImageData(0, 0, l.c.width, l.c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] < 110) { a[i + 3] = 0; continue; }
      const key = (a[i] >> 3) << 10 | (a[i + 1] >> 3) << 5 | (a[i + 2] >> 3);
      let k = cache.get(key);
      if (k === undefined) {
        let best = 1e9;
        for (let j = 0; j < P.length; j++) {
          const p = P[j], dd = (p[0] - a[i]) ** 2 + (p[1] - a[i + 1]) ** 2 + (p[2] - a[i + 2]) ** 2;
          if (dd < best) { best = dd; k = j; }
        }
        cache.set(key, k);
      }
      const p = P[k]; a[i] = p[0]; a[i + 1] = p[1]; a[i + 2] = p[2]; a[i + 3] = 255;
    }
    l.x.putImageData(d, 0, 0);
  };
}
// skins: "main" is the blue Sparky; "biz" is Biz Sparky (money-green fur, tweed flat cap, dark coat and tie)
const hueShift = (hex, deg, light = 1) => { // rotate a colour's hue (used to turn blue fur green)
  let [r, g, b] = typeof hex === 'string' ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) : hex.map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  h = (h + deg + 360) % 360; const L = Math.min(1, l * light);
  const c = (1 - Math.abs(2 * L - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = L - c / 2;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [R + m, G + m, B + m].map(v => Math.round(v * 255));
};
const toHex = (rgb) => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const BIZ_HUE = -72, BIZ_LIGHT = .82;
const SKINS = {
  main: { blue: C.blue, dblue: C.dblue, lblue: C.lblue },
  biz: { blue: toHex(hueShift(C.blue, BIZ_HUE, BIZ_LIGHT)), dblue: toHex(hueShift(C.dblue, BIZ_HUE, BIZ_LIGHT)), lblue: toHex(hueShift(C.lblue, BIZ_HUE, BIZ_LIGHT)) },
};
let skin = opts.skin === 'biz' ? 'biz' : 'main';
const Q = { main: { tube: quantizer([C.ink, C.blue, C.dblue, C.lblue]), eye: quantizer([C.ink, C.white, C.blue]) },
            biz: { tube: quantizer([C.ink, SKINS.biz.blue, SKINS.biz.dblue, SKINS.biz.lblue]), eye: quantizer([C.ink, C.white, SKINS.biz.blue]) } };
const qTube = (l) => Q[skin].tube(l);
const qInk = quantizer([C.ink]);
const qEye = (l) => Q[skin].eye(l);
const qSleeve = quantizer([C.ink, '#2b3448', '#1c2232', '#46526b']);
const qOutfit = quantizer([C.ink, '#3b3d45', '#2a2b31', '#5d606b', '#7a1f2b', '#f3eee2', '#d9a62e', '#b3202f']);
const LY = { outfit: layer(), back: layer(), arm: layer(), hands: layer(), brow: layer(), kb: layer(), fx: layer(), shadow: layer(), eyeA: [layer(), layer()] };
const EYE = [layer(N, N), layer(N, N)];
const BODYC = layer(N, N), JELLYC = layer(N, N);
let jelly = 0;

// ---------- images ----------
const IM = {};
const names = ['body', 'eye_L', 'eye_R', ...Object.keys(R.gloves).map(g => 'glove_' + g),
  ...Object.keys(R.shoes).map(s => 'shoe_' + s), ...Object.keys(R.face).map(m => 'mouth_' + m)];
const loaded = Promise.all(names.map(n => new Promise(res => {
  const i = new Image(); i.onload = () => { IM[n] = i; res(); }; i.onerror = res; i.src = (opts.base || 'sprites/rig/') + n + '.png';
})));

// =====================================================================================
//  Rig state
// =====================================================================================
const G = { ...R.gloves, type: { ang: Math.PI / 2, tip: [0, 30], px: 0, py: 0 } };
const wristOf = g => ({ x: G[g].x + G[g].px, y: G[g].y + G[g].py });
const gAng = (g, flip) => flip ? Math.PI - G[g].ang : G[g].ang;
const shoeAt = n => ({ x: R.shoes[n].x + R.shoes[n].px, y: R.shoes[n].y + R.shoes[n].py });

// keyboard (art pixels, body space)
const KB = { l: 64, t: 107, w: 46, rows: [11, 10, 9] };
const KEYS = [];
const ROWCH = ['qwertyuiop[', 'asdfghjkl;', 'zxcvbnm,.'];
KB.rows.forEach((n, r) => { for (let j = 0; j < n; j++)
  KEYS.push({ ch: ROWCH[r][j], ax: KB.l + 2 + r + j * 4, ay: KB.t + 2 + r * 3, w: 3, h: 2, lit: 0 }); });
KEYS.push({ ch: ' ', ax: KB.l + 2 + 3 + 9, ay: KB.t + 2 + 9, w: 19, h: 2, lit: 0 });
KEYS.forEach(k => { k.x = (k.ax + k.w / 2) * AP; k.y = (k.ay + k.h / 2) * AP; });
const KB_MID = (KB.l + KB.w / 2 + 2) * AP, KB_C = { x: (KB.l + KB.w / 2 + 2) * AP, y: (KB.t + 8) * AP };

// hand poses: g = glove drawing, (x, y) = wrist in body space, d = direction the hand points
const hand = (g, extra = {}) => ({ g, ...wristOf(g), d: G[g].ang, ...extra });
const TYPE_L = { g: 'type', x: 222, y: 306, d: Math.PI / 2 };
const TYPE_R = { g: 'type', flip: true, x: 302, y: 306, d: Math.PI / 2 };
const BROW = {   // per eye: [dx, dy, half-width, tilt, curve] from the top of the eye
  happy: [[-27, -9, 9, -.55, 3], [-2, -12, 15, .08, 5]],
  up:    [[-28, -18, 10, -.6, 5], [-2, -21, 15, .02, 6]],
  think: [[-12, -3, 14, .38, 1], [0, -19, 15, -.08, 7]],
  focus: [[-24, -6, 10, -.15, 2], [-2, -8, 15, .16, 2]],
};
const POSES = {
  wave:  { arms: [hand('open'), hand('wave')], stance: 'stand', mouth: 'type', brow: BROW.happy, lid: 0, kb: 0 },
  cheer: { arms: [hand('cheerL'), hand('cheerR')], stance: 'stand', mouth: 'cheer', brow: BROW.up, lid: 0, kb: 0 },
  think: { arms: [hand('fist'), hand('chin')], stance: 'stand', mouth: 'think', brow: BROW.think, lid: .14, kb: 0 },
  type:  { arms: [TYPE_L, TYPE_R], stance: 'stand', mouth: 'type', brow: BROW.focus, lid: .2, kb: 1 },
  walk:  { arms: [hand('open'), { g: 'open', flip: true, x: 2 * 258 - wristOf('open').x, y: wristOf('open').y, d: Math.PI - G.open.ang }],
           stance: 'stand', mouth: 'type', brow: BROW.happy, lid: 0, kb: 0 },
  point: { arms: [hand('open'), hand('point')], stance: 'stand', mouth: 'cheer', brow: BROW.up, lid: 0, kb: 0 },
  sleep: { arms: [hand('open'), { g: 'open', flip: true, x: 2 * 258 - wristOf('open').x, y: wristOf('open').y + 6, d: Math.PI - G.open.ang }],
           stance: 'stand', mouth: 'think', brow: BROW.focus, lid: .95, kb: 0 },
};
const STANCE = { walk: ['walkL', 'walkR'], stand: ['standL', 'standR'] };

let now = 0, pose = 'wave', poseT = 0;
const BA = { x: 258, y: 350 };   // body pivot: bottom centre
const body = { x: spring(0, 220, 20), y: spring(0, 300, 18), sx: spring(1, 280, 13), sy: spring(1, 280, 13), rot: spring(0, 140, 15) };
const jump = { y: 0, vy: 0, air: false };
let M = new DOMMatrix();

function mkArm(def) {
  return { g: def.g, flip: !!def.flip, tx: def.x, ty: def.y, td: def.d, tsx: def.sx || 1, tsy: def.sy || 1, tw: null,
    wx: spring(def.x, 420, 26), wy: spring(def.y, 420, 26), d: spring(def.d, 300, 22),
    sx: spring(def.sx || 1, 300, 20), sy: spring(def.sy || 1, 300, 20), pop: spring(1, 380, 15), drag: spring(0, 220, 18),
    typing: false, ox: 0, oy: 0, od: 0 };
}
const arms = POSES.wave.arms.map(mkArm);
// both feet stay flat on the ground in every pose
const feet = STANCE.stand.map(s => ({ s, ...shoeAt(s), rot: 0, tw: null, lift: 0 }));
let stance = 'stand';
const mouth = { cur: 'type', next: null, t0: -9, t1: -9 };
const brow = POSES.wave.brow.map(b => b.slice());
const gaze = { x: spring(R.gaze.wave[0][0], 160, 18), y: spring(R.gaze.wave[0][1], 160, 18) };
const kb = spring(0, 260, 15);
let lidBase = 0, blinkT = -1, blinkAt = 1.2;
// typing hands: wrist springs + how far each of the 4 fingers is pressed
const FING = [-6.5, -2.5, 1.5, 5.5];     // finger centres in art px from the wrist (left hand; mirrored for the right)
const mkHand = (x, y) => ({ x: spring(x, 520, 32), y: spring(y, 520, 32), press: [0, 0, 0, 0], dip: 0 });
const typing = { next: 0, hands: [mkHand(TYPE_L.x, TYPE_L.y), mkHand(TYPE_R.x, TYPE_R.y)],
  burst: 0, userT: -9, pointUntil: 0, pointing: false, last: 1 };
const timers = [];
// little bits of life on top of the poses
const life = { face: 1, faceTo: 1, mirror: false, talk: false, walk: false, walkT: 0, sleep: false, back: 'wave', shiver: 0, nextShiver: 5, emote: null, nextZ: 0,
  lookUntil: 0, lookX: 0, lookY: 0, nextLook: 3, tickled: -9 };
const later = (dt, fn) => timers.push({ t: now + dt, fn });

// =====================================================================================
//  Moves
// =====================================================================================
function armTo(i, def, delay = 0, speed = 1) {
  const a = arms[i];
  const from = { x: a.tx, y: a.ty, d: a.td, sx: a.tsx, sy: a.tsy };
  const dist = Math.hypot(def.x - from.x, def.y - from.y);
  // swing on an arc that bulges away from the body centre, so hands travel around him
  const mx = (from.x + def.x) / 2, my = (from.y + def.y) / 2;
  let ox = mx - 252, oy = my - 222; const ol = Math.hypot(ox, oy) || 1;
  const push = Math.min(70, .38 * dist);
  a.tw = { t0: now + delay, dur: (.42 + dist / 800) / speed, from,
    to: { ...def, flip: !!def.flip, sx: def.sx || 1, sy: def.sy || 1 },
    c: { x: mx + ox / ol * push, y: my + oy / ol * push - dist * .08 } };
  a.typing = false;
}
function stepTo(st) {
  if (st === stance) return;
  stance = st;
  feet.forEach((f, i) => {
    const s = STANCE[st][i];
    f.tw = { t0: now + .05 + i * .17, dur: .3, from: { x: f.x, y: f.y }, to: { ...shoeAt(s), s } };
  });
}
function setMouth(m) { if (m !== mouth.cur || mouth.next) { mouth.next = m; mouth.t0 = now; } }

function setPose(p, opts = {}) {
  if (!POSES[p]) return;
  if (p === pose && !opts.force) { if (p === 'cheer') hop(); return; }
  const P = POSES[p], prev = pose;
  pose = p; poseT = now;
  typing.pointing = false; typing.pointUntil = 0;
  // the hand that travels farther leaves first, the other follows a beat later (overlapping action)
  const d0 = Math.hypot(P.arms[0].x - arms[0].tx, P.arms[0].y - arms[0].ty);
  const d1 = Math.hypot(P.arms[1].x - arms[1].tx, P.arms[1].y - arms[1].ty);
  const lead = d0 > d1 ? 0 : 1;
  armTo(lead, P.arms[lead], .04);
  armTo(1 - lead, P.arms[1 - lead], .11);
  stepTo(P.stance);
  later(.12, () => setMouth(P.mouth));
  lidBase = P.lid;
  kb.t = P.kb;
  if (P.kb && !(POSES[prev] || {}).kb) later(.22, () => burst(KB_C, 14, true));
  if (!P.kb && (POSES[prev] || {}).kb) burst(KB_C, 8, true);
  // anticipation: dip, then stretch up into the new pose
  body.sy.vel -= 1.4; body.sx.vel += 1.0; jelly = Math.max(jelly, 2.5);
  later(.16, () => { body.sy.vel += 2.4; body.sx.vel -= 1.6; });
  body.rot.vel += (P.arms[1].y < arms[1].ty ? -.25 : .25);
  if (p === 'think') later(.5, () => thought.on = true); else thought.on = false;
  if (!EMBED) document.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === p));
}

// a happy bounce that keeps both feet on the ground: squash, then stretch up, then settle
function hop() {
  body.sy.vel -= 2.6; body.sx.vel += 2;
  later(.08, () => { body.sy.vel += 4.5; body.sx.vel -= 3; jelly = Math.max(jelly, 3); });
}

// typing --------------------------------------------------------------
function tapKey(k) {
  let h = k.x < KB_MID ? 0 : 1;
  if (h === 1 && (typing.pointing || !arms[1].typing)) h = 0;
  if (h === 0 && !arms[0].typing) return;
  const H = typing.hands[h], home = h ? TYPE_R : TYPE_L, mir = h ? -1 : 1;
  // pick the finger that keeps the hand closest to its home spot, then move the hand so that finger is over the key
  let f = 0, best = 1e9;
  FING.forEach((fx, j) => { const d = Math.abs(k.x - fx * AP * mir - home.x); if (d < best) { best = d; f = j; } });
  H.x.t = k.x - FING[f] * AP * mir; H.y.t = k.y - 29;
  H.press[f] = 1; H.dip = 1;
  later(.045, () => { k.lit = 1; if (Math.random() < .45) spark(T({ x: k.x, y: k.y }), 2); });
  body.y.vel += 18;
  typing.last = h;
}
function autoType() {
  if (now < typing.next) return;
  if (typing.burst <= 0) {               // pause between bursts: glance up, sometimes point
    typing.burst = 6 + (Math.random() * 12 | 0);
    typing.next = now + rnd(.45, .9);
    if (Math.random() < .45 && now - typing.userT > 2) pointGesture();
    return;
  }
  typing.burst--;
  const h = Math.random() < .72 ? 1 - typing.last : typing.last;
  const pool = KEYS.filter(k => k.ch !== ' ' && ((k.x < KB_MID) === (h === 0)));
  const k = Math.random() < .1 ? KEYS[KEYS.length - 1] : pool[Math.random() * pool.length | 0];
  tapKey(k);
  typing.next = now + rnd(.075, .17);
}
function pointGesture() {
  if (pose !== 'type' || typing.pointing) return;
  typing.pointing = true;
  armTo(1, hand('point'), 0, 1.3);
  typing.pointUntil = now + 1.5;
}

// =====================================================================================
//  Effects: sparks, zaps, thought bubbles
// =====================================================================================
let parts = [], bolts = [];
const thought = { on: false, a: 0 };
const PCOL = [C.yellow, C.lyellow, C.blue, C.lblue, C.white];
function spark(p, n = 1, sp = 1) {
  for (let i = 0; i < n; i++) {
    const a = rnd(-Math.PI, 0) + rnd(-.6, .6);
    parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * rnd(40, 140) * sp, vy: Math.sin(a) * rnd(40, 160) * sp,
      life: 0, max: rnd(.25, .6), c: PCOL[Math.random() * 3 | 0], star: Math.random() < .3 });
  }
}
function burst(pBody, n, isBody) {
  const p = isBody ? T(pBody) : pBody;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), v = rnd(60, 220);
    parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, max: rnd(.3, .8),
      c: PCOL[Math.random() * PCOL.length | 0], star: Math.random() < .4 });
  }
}
function ambient(n = 1) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), r = rnd(120, 150);
    const p = T({ x: 252 + Math.cos(a) * r, y: 215 + Math.sin(a) * r * .9 });
    parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * rnd(10, 40), vy: Math.sin(a) * rnd(10, 40) - 20, life: 0, max: rnd(.6, 1.4),
      c: PCOL[Math.random() * PCOL.length | 0], star: Math.random() < .5 });
  }
}
function zap() {
  const a = rnd(0, TAU), r0 = 118, r1 = 165, pts = [];
  for (let i = 0; i <= 5; i++) { const r = lerp(r0, r1, i / 5);
    pts.push(T({ x: 252 + Math.cos(a) * r + rnd(-9, 9), y: 215 + Math.sin(a) * r * .9 + rnd(-9, 9) })); }
  bolts.push({ pts, life: 0, max: rnd(.1, .2) });
}

// =====================================================================================
//  Drawing
// =====================================================================================
const T = p => ({ x: M.a * p.x + M.c * p.y + M.e, y: M.b * p.x + M.d * p.y + M.f });
const bez = (p0, p1, p2, p3, t) => { const u = 1 - t;
  return { x: u*u*u*p0.x + 3*u*u*t*p1.x + 3*u*t*t*p2.x + t*t*t*p3.x, y: u*u*u*p0.y + 3*u*u*t*p1.y + 3*u*t*t*p2.y + t*t*t*p3.y }; };

// a rubber-hose limb: outline, body colour, a shade on the lower side and a highlight on the upper side
function tube(x, p0, p1, p2, p3, w, pal) {
  const pts = []; for (let i = 0; i <= 22; i++) pts.push(bez(p0, p1, p2, p3, i / 22));
  const line = (arr, col, lw) => { x.beginPath(); arr.forEach((p, i) => i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y));
    x.strokeStyle = col; x.lineWidth = lw; x.stroke(); };
  x.lineCap = 'round'; x.lineJoin = 'round';
  const P = pal || SKINS[skin];
  line(pts, C.ink, w); line(pts, P.blue, w - 7);
  const off = s => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(b.y - a.y), ny = b.x - a.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (nx * .6 + ny < 0) { nx = -nx; ny = -ny; }
    return { x: p.x + nx * s, y: p.y + ny * s }; });
  line(off((w - 7) / 2 - 2), P.dblue, 4.5);
  line(off(-((w - 7) / 2 - 2.5)), P.lblue, 3);
}

function drawLimbs() {
  const L = LY.back, x = L.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN);
  x.setTransform(1 / AP, 0, 0, 1 / AP, 0, 0);
  // legs
  feet.forEach((f, i) => {
    const hip = T({ x: R.hips[i][0], y: R.hips[i][1] - 14 });
    const an = { x: f.x, y: f.y + f.lift + 8 };
    tube(x, hip, { x: hip.x, y: hip.y + 18 }, { x: an.x, y: an.y - 16 }, an, 23);
  });
  qTube(L);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

// arms sit in front of the body, but a spiky "fur core" over the middle of the body hides
// whatever part of an arm crosses it, so arms seem to grow out of the fluff
const FUR = [...Array(22)].map((_, i) => (i % 2 ? .84 : 1) - (i * 37 % 5) * .015);
const CORE = { x: 252, y: 234, rx: 92, ry: 97 };
function drawArms() {
  const L = LY.arm, x = L.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN);
  x.setTransform(1 / AP, 0, 0, 1 / AP, 0, 0);
  arms.forEach((a, i) => {
    const S = T({ x: R.shoulders[i][0], y: R.shoulders[i][1] }), W = T({ x: a.wx.v, y: a.wy.v });
    const d = a.d.v + body.rot.v + a.drag.v, dist = Math.hypot(W.x - S.x, W.y - S.y);
    const k = clamp(dist * .45, 16, 70);
    const C2 = { x: W.x - Math.cos(d) * k, y: W.y - Math.sin(d) * k };
    const C1 = { x: S.x + (C2.x - S.x) * .35, y: S.y + (C2.y - S.y) * .35 + 10 };
    tube(x, S, C1, C2, W, 21);
  });
  x.globalCompositeOperation = 'destination-out';
  x.beginPath();
  FUR.forEach((r, j) => { const a = j / FUR.length * TAU;
    const p = T({ x: CORE.x + Math.cos(a) * CORE.rx * r, y: CORE.y + Math.sin(a) * CORE.ry * r }); x.lineTo(p.x, p.y); });
  x.closePath(); x.fill();
  x.globalCompositeOperation = 'source-over';
  qTube(L);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

// Biz Sparky's outfit, in the same pixel size: a dark coat with lapels, shirt and tie, and a tweed flat cap
function drawOutfit(bx) {
  const L = LY.outfit, x = L.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN); x.setTransform(1 / AP, 0, 0, 1 / AP, 0, 0);
  x.lineJoin = 'round';
  // a red tie under his mouth: knot, then a long blade with a pointed tip
  x.strokeStyle = C.ink; x.lineWidth = 4;
  x.beginPath(); x.moveTo(252, 298); x.lineTo(272, 298); x.lineTo(268, 312); x.lineTo(256, 312); x.closePath(); x.fillStyle = '#b3202f'; x.fill(); x.stroke();
  x.beginPath(); x.moveTo(256, 312); x.lineTo(268, 312); x.lineTo(276, 346); x.lineTo(262, 358); x.lineTo(248, 346); x.closePath(); x.fill(); x.stroke();
  x.strokeStyle = '#7a1f2b'; x.lineWidth = 3; x.beginPath(); x.moveTo(258, 322); x.lineTo(268, 330); x.moveTo(255, 336); x.lineTo(270, 346); x.stroke();
  // flat cap: a low tweed crown with a short brim at the front (he faces right)
  x.beginPath(); x.ellipse(262, 136, 66, 34, 0, Math.PI, 0); x.quadraticCurveTo(326, 150, 262, 151); x.quadraticCurveTo(198, 150, 196, 136); x.closePath();
  x.fillStyle = '#5d606b'; x.fill(); x.strokeStyle = C.ink; x.lineWidth = 5; x.stroke();
  x.beginPath(); x.ellipse(300, 147, 52, 10, -.1, 0, TAU); x.fillStyle = '#3b3d45'; x.fill(); x.stroke();                             // brim
  x.fillStyle = '#2a2b31'; for (let i = 0; i < 22; i++) { const a = i * 2.39, r = 12 + (i * 37 % 40); x.fillRect(262 + Math.cos(a) * r * 1.35, 122 + Math.sin(a) * r * .5, 4, 4); } // tweed flecks
  x.fillStyle = '#2a2b31'; x.fillRect(200, 139, 124, 6);                                                                                 // band
  qOutfit(L);
  bx.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

function drawBody() {
  const B = R.body, bx = BODYC.x;
  bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, N, N);
  if (flicker > 0) bx.filter = `brightness(${1.08 + Math.random() * .08})`;
  bx.drawImage(skin === 'biz' && IM.bodyBiz ? IM.bodyBiz : IM.body, B.x, B.y);
  if (skin === 'biz') drawOutfit(bx);
  bx.filter = 'none';
  // mouth: pops shut, swaps, pops open with a little overshoot
  let s = 1, m = mouth.cur;
  if (mouth.next) { const u = (now - mouth.t0) / .09; s = 1 - clamp(u, 0, 1);
    if (u >= 1) { mouth.cur = mouth.next; mouth.next = null; mouth.t1 = now; m = mouth.cur; s = 0; } }
  else { const u = clamp((now - mouth.t1) / .26, 0, 1); s = u >= 1 ? 1 : 1 + 2.4 * Math.pow(u - 1, 3) + 1.4 * Math.pow(u - 1, 2); }
  if (pose === 'cheer' && !mouth.next) s *= 1 + .1 * Math.sin(now * 17);
  if (life.talk && !mouth.next) s *= .55 + .5 * Math.abs(Math.sin(now * 13)) + .15 * Math.sin(now * 31); // chatter
  const F = R.face[m];
  if (s > .03 && IM['mouth_' + m]) {
    bx.setTransform(new DOMMatrix().translate(F.x + F.px, F.y + F.py).scale(.75 + .25 * s, s));
    bx.drawImage(IM['mouth_' + m], -F.px, -F.py);
    bx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

function drawEyes(lid) {
  const pr = R.pupil;
  R.eyes.forEach((e, i) => {
    const L = LY.eyeA[i], x = L.x;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN); x.setTransform(1 / AP, 0, 0, 1 / AP, 0, 0);
    // pupil: follows the gaze, kept inside the eye
    const mx = e.rx - pr[0] - 3, my = e.ry - pr[1] - 3;
    let ox = (gaze.x.v + (i ? .04 : 0)) * e.rx, oy = gaze.y.v * e.ry;
    const q = Math.hypot(ox / mx, oy / my); if (q > 1) { ox /= q; oy /= q; }
    const px = e.cx + ox, py = e.cy + oy;
    x.fillStyle = C.ink; x.beginPath(); x.ellipse(px, py, pr[0] - .5, pr[1] - .5, 0, 0, TAU); x.fill();
    x.fillStyle = C.white; x.fillRect(px + 2, py - 11, 5, 7); x.fillRect(px - 7, py + 5, 3, 3);
    // eyelid
    if (lid > .01) {
      const top = e.cy - e.ry - 6, yl = e.cy - e.ry - 3 + lid * (2 * e.ry + 8);
      x.fillStyle = SKINS[skin].blue; x.beginPath(); x.moveTo(e.cx - e.rx - 8, top); x.lineTo(e.cx + e.rx + 8, top);
      x.lineTo(e.cx + e.rx + 8, yl - 4); x.quadraticCurveTo(e.cx, yl + 8, e.cx - e.rx - 8, yl - 4); x.closePath(); x.fill();
      // the lid edge; once the lid passes the middle it stays there as a closed-eye lash line
      const ye = Math.min(yl, e.cy + e.ry * .35), sag = lid > .6 ? 8 + (lid - .6) * 14 : 8;
      x.strokeStyle = C.ink; x.lineWidth = 5; x.beginPath(); x.moveTo(e.cx - e.rx * .9, ye - 4);
      x.quadraticCurveTo(e.cx, ye + sag, e.cx + e.rx * .9, ye - 4); x.stroke();
    }
    qEye(L);
    // clip to the eye-white shape
    const E = EYE[i].x, m = R.eyeMask[i];
    E.globalCompositeOperation = 'source-over'; E.clearRect(m.x - 4, m.y - 4, m.w + 8, m.h + 8);
    E.drawImage(IM[i ? 'eye_R' : 'eye_L'], m.x, m.y);
    E.globalCompositeOperation = 'source-atop'; E.drawImage(L.c, 0, 0, LN * AP, LN * AP);
    E.globalCompositeOperation = 'source-over';
    BODYC.x.drawImage(EYE[i].c, 0, 0);
  });
}

function drawBrows(lid) {
  const L = LY.brow, x = L.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN); x.setTransform(1 / AP, 0, 0, 1 / AP, 0, 0);
  x.strokeStyle = C.ink; x.lineWidth = 6.5; x.lineCap = 'round';
  R.eyes.forEach((e, i) => {
    const [dx, dy, w, tilt, c] = brow[i];
    const cx = e.cx + dx, cy = e.cy - e.ry + dy + lid * 3;
    const ux = Math.cos(tilt) * w, uy = Math.sin(tilt) * w;
    x.beginPath(); x.moveTo(cx - ux, cy - uy);
    x.quadraticCurveTo(cx + Math.sin(tilt) * c * 2, cy - Math.cos(tilt) * c * 2, cx + ux, cy + uy); x.stroke();
  });
  qInk(L);
  BODYC.x.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

// blit the composed body; rows slide sideways a little after impacts (jelly wobble)
function blitBody() {
  ctx.setTransform(M);
  const B = R.body, y0 = B.y - 4, y1 = B.y + B.h + 4;
  if (jelly < .15) { ctx.drawImage(BODYC.c, 0, 0); return; }
  // shift rows at whole-pixel steps in body space first, then draw once (no seams between strips)
  const J = JELLYC.x; J.clearRect(0, 0, N, N);
  for (let y = y0; y < y1; y += 6) {
    const k = (y - y0) / (y1 - y0), off = Math.round(Math.sin(y * .045 - now * 26) * jelly * (1 - k * .7));
    J.drawImage(BODYC.c, 0, y, N, 6, off, y, N, 6);
  }
  ctx.drawImage(JELLYC.c, 0, 0);
}

function drawShoes() {
  feet.forEach(f => {
    const S = R.shoes[f.s];
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.translate(Math.round(f.x), Math.round(f.y + f.lift)); ctx.rotate(f.rot);
    ctx.drawImage(IM['shoe_' + f.s], -S.px, -S.py);
  });
}

function drawKeyboard() {
  const s = Math.max(0, kb.v); if (s < .02) return;
  const L = LY.kb, x = L.x, { l, t, w } = KB, r = (X, Y, W, H, c) => { x.fillStyle = c; x.fillRect(X, Y, W, H); };
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN);
  // body of the keyboard: a slightly skewed slab with a front edge
  for (let row = 0; row < 14; row++) { const o = row * 4 / 13 | 0;
    r(l + o, t + row, w + 3, 1, C.ink); r(l + o + 1, t + row, w + 1, 1, row === 0 || row === 13 ? C.ink : C.grey); }
  r(l + 4, t + 13, w + 1, 1, C.ink); r(l + 5, t + 14, w - 1, 2, C.dgrey); r(l + 4, t + 16, w + 1, 1, C.ink);
  r(l + 4, t + 14, 1, 2, C.ink); r(l + w + 4, t + 14, 1, 2, C.ink);
  r(l + 2, t + 1, w - 1, 11, C.ink);
  KEYS.forEach(k => {
    const lit = k.lit > .05, dn = lit ? 1 : 0;
    r(k.ax, k.ay + dn, k.w, 1, lit ? C.yellow : C.cream);
    r(k.ax, k.ay + 1 + dn, k.w, 1 - dn, lit ? C.yellow : C.mgrey);
    if (lit && k.lit > .6) r(k.ax + (k.w >> 1), k.ay + dn, 1, 1, C.white);
  });
  ctx.setTransform(M.translate(KB_C.x, KB_C.y).scale(s, s).translate(-KB_C.x, -KB_C.y));
  ctx.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

// a white cartoon glove seen from above, resting on the keys: cuff, palm with stitch lines,
// thumb on the inner side and four fingers; a pressed finger reaches one pixel further
function drawTypingHands() {
  const L = LY.hands, x = L.x; let any = false;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN);
  arms.forEach((a, i) => {
    if (a.g !== 'type') return; any = true;
    const mir = a.flip ? -1 : 1, H = typing.hands[i], press = a.typing ? H.press : [0, 0, 0, 0];
    const cx = Math.round(a.wx.v / AP), cy = Math.round(a.wy.v / AP);
    const px = new Map(), set = (lx, ly, c) => px.set(lx + ',' + ly, [lx, ly, c]);
    for (let ly = -3; ly < 0; ly++) for (let lx = -5; lx <= 4; lx++) set(lx, ly, ly === -1 ? C.mgrey : C.cream);   // cuff
    for (let ly = 0; ly <= 7; ly++) for (let lx = -8; lx <= 6; lx++) {                                              // palm
      if ((ly === 0 || ly === 7) && (lx === -8 || lx === 6)) continue; set(lx, ly, lx === -8 ? C.mgrey : C.cream); }
    for (let ly = 2; ly <= 6; ly++) for (let lx = 7; lx <= 9; lx++)                                                 // thumb
      if (!((lx === 9 && (ly === 2 || ly === 6)) || (lx === 8 && ly === 6 && false))) set(lx, ly, lx === 9 ? C.mgrey : C.cream);
    [-8, -4, 0, 4].forEach((fx, f) => {                                                                           // fingers
      const len = 4 + (press[f] > .25 ? 2 : 0);
      for (let ly = 8; ly < 8 + len; ly++) for (let lx = fx; lx < fx + 3; lx++) {
        const tip = ly === 7 + len; if (tip && lx !== fx + 1) continue;    // rounded tip
        set(lx, ly, ly >= 6 + len ? C.mgrey : C.cream); }
    });
    const ink = new Set();
    for (const [lx, ly] of px.values()) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (!px.has((lx + dx) + ',' + (ly + dy))) ink.add((lx + dx) + ',' + (ly + dy));
    [[-4, 1], [-4, 2], [-1, 1], [-1, 2], [2, 1], [2, 2]].forEach(([lx, ly]) => ink.add(lx + ',' + ly));   // stitches
    for (const [lx, ly, c] of px.values()) { x.fillStyle = c; x.fillRect(cx + lx * mir, cy + ly, 1, 1); }
    x.fillStyle = C.ink;
    for (const k of ink) { const [lx, ly] = k.split(',').map(Number); x.fillRect(cx + lx * mir, cy + ly, 1, 1); }
  });
  if (!any) return;
  ctx.setTransform(M); ctx.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

function drawGloves() {
  arms.forEach(a => {
    if (a.g === 'type') return;
    const Gd = G[a.g], img = IM['glove_' + a.g]; if (!img) return;
    const W = T({ x: a.wx.v, y: a.wy.v });
    const rot = a.d.v + a.drag.v - gAng(a.g, a.flip) + body.rot.v;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(Math.round(W.x), Math.round(W.y));
    ctx.scale(a.sx.v * a.pop.v, a.sy.v * (2 - a.pop.v));
    ctx.rotate(rot);
    if (a.flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -Gd.px, -Gd.py);
  });
}

function drawShadow() {
  const L = LY.shadow, x = L.x;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN);
  const lift = clamp(-jump.y / 80, 0, 1), cx = 262 / AP, cy = 441 / AP, rx = (88 - 30 * lift) / AP, ry = (11 - 3 * lift) / AP;
  x.fillStyle = '#000';
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) { const h = 1 - ((y + .5 - cy) / ry) ** 2; if (h <= 0) continue;
    const half = rx * Math.sqrt(h); x.fillRect(Math.round(cx - half), y, Math.round(half * 2), 1); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = .3 - .12 * lift;
  ctx.drawImage(L.c, 0, 0, LN * AP, LN * AP); ctx.globalAlpha = 1;
}

const EMO = {
  '!': { c: '#e5484d', p: ['##', '##', '##', '##', '##', '..', '##'] },
  '?': { c: '#2f7cf6', p: ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'] },
  heart: { c: '#f0466e', p: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'] },
  note: { c: '#8b5cf6', p: ['..####', '..#..#', '..#..#', '..#..#', '###.##', '###.##'] },
  star: { c: '#f2b300', p: ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'] },
  sparkle: { c: '#18a06b', p: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'] },
  sweat: { c: '#3aa0ff', bare: true, p: ['..#..', '.###.', '#####', '#####', '.###.'] },
  zzz: { c: '#6b7085', bare: true, p: ['####', '..#.', '.#..', '####'] },
};
function drawEmote(px) {
  const e = life.emote; if (!e) return;
  const age = now - e.t0, dur = e.kind === 'zzz' ? 2 : 1.8;
  if (age > dur) { life.emote = null; return; }
  const E = EMO[e.kind]; if (!E) { life.emote = null; return; }
  const K = 4;                                   // one emote pixel = 4 art pixels, so it reads even when Sparky is small
  const fx = LY.fx.x, blk = (x, y, c) => { fx.fillStyle = c; fx.fillRect(x, y, K, K); };
  const w = E.p[0].length * K, h = E.p.length * K;
  const pop = Math.min(1, age / .12), rise = e.kind === 'zzz' ? age * 14 : pop * 6 + age * 3;
  const anchor = e.kind === 'sweat' ? T({ x: 150, y: 150 }) : T({ x: 340, y: 105 });
  let ax = Math.round(anchor.x / AP - w / 2), ay = Math.max(2, Math.round(anchor.y / AP - h - rise));
  fx.globalAlpha = (age > dur - .3 ? (dur - age) / .3 : 1) * (e.kind === 'zzz' ? 1 : (.4 + .6 * pop));
  if (e.kind === 'zzz') { // three Zs of growing size drifting up
    for (let k = 0; k < 3; k++) { const kk = age * 1.5 - k * .45; if (kk < 0) continue;
      const kz = K - 1 + Math.min(k, 1), zx = ax + k * 18 - 10 + Math.round(Math.sin(kk * 3) * 2), zy = Math.max(1, ay + 20 - k * 16);
      const cols = E.p[0].length;
      E.p.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { fx.fillStyle = E.c; fx.fillRect(zx + (life.mirror ? cols - 1 - x : x) * kz, zy + y * kz, kz, kz); } })); }
    fx.globalAlpha = 1; return;
  }
  if (!E.bare) { // white speech bubble: rounded, outlined, with a tail pointing at his head
    const pad = 3, x0 = ax - pad, y0 = ay - pad, x1 = ax + w + pad, y1 = ay + h + pad, B = 2;
    fx.fillStyle = C.ink; fx.fillRect(x0 + B, y0, x1 - x0 - 2 * B, y1 - y0); fx.fillRect(x0, y0 + B, x1 - x0, y1 - y0 - 2 * B);
    fx.fillStyle = C.white; fx.fillRect(x0 + B, y0 + B, x1 - x0 - 2 * B, y1 - y0 - 2 * B);
    fx.fillStyle = C.ink; fx.fillRect(x0 + 2, y1, 5, 2); fx.fillRect(x0, y1 + 2, 4, 2);
    fx.fillStyle = C.white; fx.fillRect(x0 + 4, y1 - 2, 3, 2);
  }
  // the page may show him mirrored (facing left): draw the icon pre-flipped so it still reads the right way round
  const cols = E.p[0].length;
  E.p.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') blk(ax + (life.mirror ? cols - 1 - x : x) * K, ay + y * K, E.c); }));
  fx.globalAlpha = 1;
}

function drawFx(dt) {
  const L = LY.fx, x = L.x, px = (X, Y, c) => { x.fillStyle = c; x.fillRect(X, Y, 1, 1); };
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, LN, LN);
  parts = parts.filter(p => (p.life += dt) < p.max);
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy = p.vy * .96 + 60 * dt;
    const f = 1 - p.life / p.max, X = Math.round(p.x / AP), Y = Math.round(p.y / AP);
    x.globalAlpha = Math.min(1, f * 1.6);
    if (p.star && f > .4) { px(X, Y, C.white); px(X - 1, Y, p.c); px(X + 1, Y, p.c); px(X, Y - 1, p.c); px(X, Y + 1, p.c);
      if (f > .75) { px(X - 2, Y, p.c); px(X + 2, Y, p.c); px(X, Y - 2, p.c); px(X, Y + 2, p.c); } }
    else px(X, Y, p.c);
  }
  x.globalAlpha = 1;
  bolts = bolts.filter(b => (b.life += dt) < b.max);
  for (const b of bolts) {
    const c = Math.random() < .5 ? C.lyellow : C.yellow;
    for (let i = 1; i < b.pts.length; i++) {
      let x0 = Math.round(b.pts[i - 1].x / AP), y0 = Math.round(b.pts[i - 1].y / AP);
      const x1 = Math.round(b.pts[i].x / AP), y1 = Math.round(b.pts[i].y / AP);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy;
      for (let n = 0; n < 60; n++) { px(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
    }
  }
  // motion marks beside the waving hand, like in the drawing
  if (pose === 'wave' && !arms[1].tw && arms[1].g === 'wave') {
    const cyc = now % 3.6, env = smooth(clamp(cyc / .3, 0, 1)) * smooth(clamp((2.6 - cyc) / .3, 0, 1));
    const sw = Math.sin(now * TAU * 2.1);
    if (env > .5 && Math.abs(sw) > .55) {
      const a = arms[1], W = T({ x: a.wx.v, y: a.wy.v }), d = a.d.v + body.rot.v;
      const side = sw > 0 ? 1 : -1, nx = -Math.sin(d) * side, ny = Math.cos(d) * side;
      for (let j = 0; j < 3; j++) {
        const along = 26 + j * 14, bx = W.x + Math.cos(d) * along + nx * 46, by = W.y + Math.sin(d) * along + ny * 46;
        for (let q = 0; q < 3; q++) px(Math.round((bx + Math.cos(d) * q * 3) / AP), Math.round((by + Math.sin(d) * q * 3) / AP), C.cream);
      }
    }
  }
  drawEmote(px);
  // thought bubbles while thinking
  thought.a = clamp(thought.a + (thought.on ? dt * 3 : -dt * 5), 0, 1);
  if (thought.a > 0) {
    [[332, 150, 2.2, 0], [350, 122, 3.2, .25], [374, 86, 5.5, .5]].forEach(([bx, by, br, d]) => {
      const k = clamp(thought.a * 3 - d * 3, 0, 1); if (k <= 0) return;
      const p = T({ x: bx, y: by + Math.sin(now * 2 + d * 6) * 4 }), cx = p.x / AP, cy = p.y / AP, rr = br * smooth(k);
      for (let yy = Math.floor(cy - rr - 1); yy <= cy + rr + 1; yy++) for (let xx = Math.floor(cx - rr - 1); xx <= cx + rr + 1; xx++) {
        const dd = Math.hypot(xx + .5 - cx, yy + .5 - cy);
        if (dd < rr - .6) px(xx, yy, C.white); else if (dd < rr + .5) px(xx, yy, C.ink);
      }
    });
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(L.c, 0, 0, LN * AP, LN * AP);
}

// =====================================================================================
//  Update
// =====================================================================================
let pointer = { x: 256, y: 200, t: -9 }, auto = !EMBED, lastInput = -9;
const AUTO = ['wave', 'type', 'think', 'cheer'], HOLD = { wave: 4.2, type: 7, think: 4.6, cheer: 3.4 };

function update(dt) {
  const s = now;
  // timers
  for (let i = timers.length - 1; i >= 0; i--) if (now >= timers[i].t) { const f = timers[i].fn; timers.splice(i, 1); f(); }

  // ---- body: breathing + per-pose rhythm
  let br = Math.sin(s * 2.5), rot = 0, by = 0;
  if (pose === 'wave') rot = Math.sin(s * 1.7) * .025;
  if (pose === 'think') rot = -.03 + Math.sin(s * .9) * .025;
  if (pose === 'cheer') { br = Math.sin(s * 6); by = -Math.abs(Math.sin(s * 3)) * 4; }
  if (pose === 'type') br *= .6;
  body.sy.t = 1 + br * .018; body.sx.t = 1 - br * .014; body.rot.t = rot + (pointer.x - 256) / 256 * .04 * (now - pointer.t < 2);
  if (life.walk) { life.walkT += dt; const ph = life.walkT * TAU * 1.9;
    by = -Math.abs(Math.cos(ph)) * 7; rot = .05 + Math.sin(ph) * .035; br = Math.sin(ph * 2) * .6; }
  if (life.sleep) { br = Math.sin(s * 1.3) * 1.7; rot = .07 + Math.sin(s * 1.3) * .015; }
  body.sy.t = 1 + br * .018; body.sx.t = 1 - br * .014;
  if (life.walk || life.sleep) body.rot.t = rot;
  body.y.t = by; body.x.t = 0;
  for (const k in body) sstep(body[k], dt);
  // electric shivers: now and then on his own, and when something startles him
  life.nextShiver -= dt;
  if (life.nextShiver <= 0 && !life.sleep) { life.nextShiver = rnd(7, 18); life.shiver = rnd(.25, .45); if (!reduce) { zap(); flicker = .1; } }
  if (life.shiver > 0) { life.shiver -= dt; body.x.v += (Math.random() - .5) * 7; body.rot.v += (Math.random() - .5) * .03; jelly = Math.max(jelly, 1.2); }

  // ---- jump
  if (jump.air) { jump.vy += 2300 * dt; jump.y += jump.vy * dt;
    if (jump.y >= 0) { jump.y = 0; jump.vy = 0; jump.air = false; body.sy.vel -= 4; body.sx.vel += 3; jelly = Math.max(jelly, 4);
      spark({ x: 220, y: 440 }, 3, .8); spark({ x: 320, y: 440 }, 3, .8); } }

  M = new DOMMatrix().translate(BA.x + body.x.v, BA.y + body.y.v + jump.y).rotate(body.rot.v * 180 / Math.PI)
    .scale(body.sx.v, body.sy.v).translate(-BA.x, -BA.y);

  // ---- feet
  const feetLift = Math.min(0, jump.y + 10) * .95;
  feet.forEach((f, i) => {
    let tapRot = 0;
    if (f.tw) {
      const u = (now - f.tw.t0) / f.tw.dur;
      if (u >= 0) { const e = easeIO(Math.min(1, u)), U = Math.min(1, u);
        f.x = lerp(f.tw.from.x, f.tw.to.x, e); f.y = lerp(f.tw.from.y, f.tw.to.y, e) - Math.sin(Math.PI * U) * 20;
        f.rot = -Math.sin(Math.PI * U) * .22 * (i ? -1 : 1);
        if (U >= .5 && f.s !== f.tw.to.s) f.s = f.tw.to.s;
        if (U >= 1) { f.tw = null; f.rot = 0; body.y.vel += 30; spark({ x: f.x, y: f.y + 60 }, 2, .6); } }
    } else if (life.walk) {
      const base = shoeAt(STANCE[stance][i]), ph = life.walkT * TAU * 1.9 + i * Math.PI, up = Math.max(0, Math.sin(ph));
      f.x = base.x + Math.cos(ph) * 12; f.y = base.y - up * 16; f.rot = -up * .18;
      if (up > .98 && Math.random() < .3) spark({ x: f.x, y: base.y + 60 }, 1, .5);
    } else {
      const base = shoeAt(STANCE[stance][i]);
      f.x = lerp(f.x, base.x, Math.min(1, dt * 14)); f.y = lerp(f.y, base.y, Math.min(1, dt * 14));
      f.rot = lerp(f.rot, tapRot, Math.min(1, dt * 14));
    }
    f.lift = feetLift;
  });

  // ---- arms: transitions + per-pose loops
  const P = POSES[pose];
  if (pose === 'type') {
    if (typing.pointing && now > typing.pointUntil && !arms[1].tw) { typing.pointing = false; armTo(1, TYPE_R, 0, 1.2); }
    if (now - typing.userT > 1.1) autoType();
  }
  arms.forEach((a, i) => {
    const tw = a.tw;
    if (tw) {
      const u = (now - tw.t0) / tw.dur;
      if (u >= 0) {
        const U = Math.min(1, u), e = easeIO(U), f = tw.from, o = tw.to, c = tw.c, q = 1 - e;
        a.tx = q * q * f.x + 2 * q * e * c.x + e * e * o.x;
        a.ty = q * q * f.y + 2 * q * e * c.y + e * e * o.y;
        a.td = f.d + angDelta(f.d, o.d) * e;
        a.tsx = lerp(f.sx, o.sx, e); a.tsy = lerp(f.sy, o.sy, e);
        if (U >= .5 && (a.g !== o.g || a.flip !== o.flip)) { a.g = o.g; a.flip = o.flip; a.pop.v = .8; a.pop.vel = 0; }
        if (U >= 1) { a.tw = null; a.typing = pose === 'type' && o.g === 'type';
          if (a.typing) { const H = typing.hands[i]; H.x.v = H.x.t = a.tx; H.y.v = H.y.t = a.ty; H.x.vel = H.y.vel = 0; } }
      }
    }
    // overlays (offsets on top of the pose)
    let ox = 0, oy = 0, od = 0;
    if (!a.tw) {
      if (pose === 'wave' && i === 1) {
        const cyc = (s % 3.6), env = smooth(clamp(cyc / .3, 0, 1)) * smooth(clamp((2.6 - cyc) / .3, 0, 1));
        od = Math.sin(s * TAU * 2.1) * .42 * env; ox = Math.sin(s * TAU * 2.1 + .6) * 5 * env; oy = -Math.abs(Math.sin(s * TAU * 2.1)) * 3 * env;
      }
      if (pose === 'wave' && i === 0) { od = Math.sin(s * 1.6) * .1; oy = Math.sin(s * 1.6 + 1) * 2; }
      if (pose === 'cheer') { const ph = s * TAU * 1.6 + (i ? Math.PI : 0);
        oy = -Math.max(0, Math.sin(ph)) * 13; od = Math.sin(ph) * .16 * (i ? 1 : -1); ox = Math.sin(ph) * 3 * (i ? 1 : -1); }
      if (pose === 'think' && i === 1) { const tap = Math.pow(Math.max(0, Math.sin(s * TAU * 2.4)), 4) * (Math.sin(s * 1.1) > -.2);
        od = -tap * .12; oy = -tap * 2; }
      if (pose === 'think' && i === 0) { oy = Math.sin(s * 1.4) * 2; od = Math.sin(s * 1.4) * .05; }
      if (pose === 'walk') { const ph = life.walkT * TAU * 1.9 + (i ? 0 : Math.PI);
        od = Math.sin(ph) * .45 * (i ? -1 : 1); ox = Math.sin(ph) * 10; oy = -Math.abs(Math.sin(ph)) * 3; }
      if (pose === 'sleep') { oy = Math.sin(s * 1.3 + i) * 2; }
      if (pose === 'point' && i === 1) { const j = Math.pow(Math.max(0, Math.sin(s * 5)), 3); ox = j * 7; oy = -j * 4; od = -j * .08; }
      if (pose === 'point' && i === 0) { od = Math.sin(s * 2) * .08; oy = Math.sin(s * 2 + 1) * 2; }
      if (a.typing) {
        const H = typing.hands[i]; sstep(H.x, dt); sstep(H.y, dt);
        ox = H.x.v - a.tx; oy = H.y.v - a.ty + H.dip * 3;
        H.dip = Math.max(0, H.dip - dt * 10);
        H.press = H.press.map(v => Math.max(0, v - dt * 9));
      }
      if (pose === 'type' && i === 1 && a.g === 'point') { oy = Math.sin(s * 8) * 2; od = Math.sin(s * 8) * .05; }
    }
    a.wx.t = a.tx + ox; a.wy.t = a.ty + oy; a.d.t = a.td + od;
    a.sx.t = a.tsx; if (!a.typing) a.sy.t = a.tsy;
    sstep(a.wx, dt); sstep(a.wy, dt); sstep(a.d, dt); sstep(a.sx, dt); sstep(a.sy, dt); sstep(a.pop, dt);
    // follow-through: the glove trails behind fast movement
    const dx = Math.cos(a.d.v), dy = Math.sin(a.d.v);
    a.drag.t = clamp((dx * -a.wy.vel - dy * -a.wx.vel) * .0011, -.5, .5);
    sstep(a.drag, dt);
  });

  // ---- face
  const tb = P.brow;
  brow.forEach((b, i) => b.forEach((v, j) => b[j] = lerp(v, tb[i][j], Math.min(1, dt * 10))));
  if (pose === 'cheer') { brow[0][1] += Math.sin(s * 6) * .3; brow[1][1] += Math.sin(s * 6) * .3; }
  // gaze: the cursor if it moved recently, otherwise the pose's own look with small eye darts
  let gx = ((R.gaze[pose] || R.gaze.wave)[0][0] + (R.gaze[pose] || R.gaze.wave)[1][0]) / 2, gy = ((R.gaze[pose] || R.gaze.wave)[0][1] + (R.gaze[pose] || R.gaze.wave)[1][1]) / 2;
  if (pose === 'type') {
    const H = typing.hands[typing.last]; gx = clamp((H.x.v - 262) / 90, -.5, .5); gy = .5;
    if (typing.pointing) { gx = 0; gy = 0; }
  }
  if (pose === 'think') { gx += Math.sin(s * .8) * .15; }
  life.nextLook -= dt;
  if (life.nextLook <= 0) { life.nextLook = rnd(2.5, 6.5);
    if (!life.sleep && now - pointer.t > 1.6 && pose !== 'type') { life.lookUntil = now + rnd(.6, 1.4); life.lookX = rnd(-.8, .8); life.lookY = rnd(-.6, .4); } }
  if (now < life.lookUntil) { gx = life.lookX; gy = life.lookY; }
  if (life.walk) { gx = .55; gy = .1; }
  if (now - pointer.t < 1.6 && !(pose === 'type' && now - typing.userT < 1)) {
    const T0 = T({ x: 280, y: 215 }); gx = clamp((pointer.x - T0.x) / 160, -.9, .9); gy = clamp((pointer.y - T0.y) / 160, -.9, .9);
  }
  if (Math.random() < dt * .7) { gaze.x.vel += rnd(-3, 3); gaze.y.vel += rnd(-2, 2); }
  gaze.x.t = gx; gaze.y.t = gy; sstep(gaze.x, dt); sstep(gaze.y, dt);

  // keyboard pop + key lights
  sstep(kb, dt);
  KEYS.forEach(k => k.lit = Math.max(0, k.lit - dt * 7));

  // electric life
  if (!reduce) {
    if (Math.random() < dt * (pose === 'cheer' ? 14 : 4)) ambient(1);
    if (Math.random() < dt * .9) { zap(); if (Math.random() < .5) zap(); flicker = .08; }
  }
  flicker = Math.max(0, flicker - dt);
  jelly = Math.max(0, jelly - dt * 7);

  // auto mode
  if (auto && now - lastInput > 5 && now - poseT > HOLD[pose]) setPose(AUTO[(AUTO.indexOf(pose) + 1) % AUTO.length]);
}
let flicker = 0;

function blinkVal(dt) {
  let c = 0;
  if (blinkT < 0 && now > blinkAt) blinkT = 0;
  if (blinkT >= 0) {
    blinkT += dt; const d = .15;
    c = blinkT < d / 2 ? blinkT / (d / 2) : 1 - (blinkT - d / 2) / (d / 2);
    if (blinkT >= d) { blinkT = -1; c = 0; blinkAt = now + (Math.random() < .2 ? .2 : rnd(1.8, 4.8)); }
  }
  if (life.sleep && now > life.nextZ) { life.nextZ = now + 2.2; life.emote = { kind: 'zzz', t0: now }; }
  return clamp(Math.max(c, lidBase), 0, 1);
}

// =====================================================================================
//  Main loop
// =====================================================================================
let last = 0;
function frame(ms) {
  const t = ms / 1000; let dt = Math.min(.05, t - (last || t)); last = t;
  // fixed sub-steps keep the springs stable on slow frames
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  for (let i = 0; i < n; i++) { now += dt / n; update(dt / n); }
  const lid = blinkVal(dt);
  if (life.face !== life.faceTo) {
    life.face += Math.max(-dt * 5, Math.min(dt * 5, life.faceTo - life.face));
    cv.style.transformOrigin = '50% 86%';
    cv.style.transform = `scale(${life.face.toFixed(3)}, ${(1 + .07 * (1 - Math.abs(life.face))).toFixed(3)})`;
    life.mirror = life.face < 0;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, N, N); ctx.imageSmoothingEnabled = false;
  drawShadow();
  drawLimbs();
  drawBody();
  drawEyes(lid);
  drawBrows(lid);
  blitBody();
  drawArms();
  drawShoes();
  drawKeyboard();
  drawTypingHands();
  drawGloves();
  drawFx(dt);
  requestAnimationFrame(frame);
}

// =====================================================================================
//  Input
// =====================================================================================
const toStage = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * N, y: (e.clientY - r.top) / r.height * N }; };
if (!EMBED) {
addEventListener('pointermove', e => { const p = toStage(e); pointer = { ...p, t: now }; });
cv.addEventListener('pointerdown', e => {
  const p = toStage(e); pointer = { ...p, t: now }; lastInput = now;
  if (p.x > 90 && p.x < 430 && p.y > 60 && p.y < 450) { if (pose !== 'cheer') setPose('cheer'); else hop(); burst(p, 10); }
});
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { lastInput = now; setPose(b.dataset.go); });
document.getElementById('auto').onclick = e => { auto = !auto; e.currentTarget.classList.toggle('on', auto); lastInput = now; };
addEventListener('keydown', e => {
  if (EMBED) return;
  if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const ch = e.key.length === 1 ? e.key.toLowerCase() : null;
  if (!ch) return;
  lastInput = now; typing.userT = now;
  if (pose !== 'type') { setPose('type'); return; }
  const k = KEYS.find(k => k.ch === ch) || KEYS[(ch.charCodeAt(0) * 7) % (KEYS.length - 1)];
  tapKey(k);
  if (e.key === ' ') e.preventDefault();
});
}

// embed mode: the page around Sparky sends commands with postMessage
//   { sparky: 'pose', pose: 'wave' | 'cheer' | 'think' | 'type' }
//   { sparky: 'tap', ch: 'a' }         press a key (only while typing)
//   { sparky: 'look', x: 0..1, y: 0..1 } where the cursor is, relative to this frame
//   { sparky: 'bounce' }               a happy bounce, feet on the ground
const handle = m => {
  if (!m || typeof m !== 'object' || typeof m.sparky !== 'string') return;
  lastInput = now;
  if (m.sparky === 'pose' && POSES[m.pose]) { life.walk = false; life.sleep = false; setPose(m.pose); }
  else if (m.sparky === 'tap' && pose === 'type') {
    typing.userT = now;
    const ch = typeof m.ch === 'string' ? m.ch.toLowerCase() : '';
    tapKey(KEYS.find(k => k.ch === ch) || KEYS[Math.random() * (KEYS.length - 1) | 0]);
  }
  else if (m.sparky === 'look' && isFinite(m.x) && isFinite(m.y)) {
    pointer = { x: m.x * N, y: m.y * N, t: now };
    // the cursor touching him tickles: a giggly shiver and a heart
    if (m.x > .3 && m.x < .7 && m.y > .2 && m.y < .85 && now - life.tickled > 4 && !life.sleep) {
      life.tickled = now; life.shiver = .4; life.emote = { kind: 'heart', t0: now }; burst(T({ x: 252, y: 215 }), 6);
    }
  }
  else if (m.sparky === 'walk') {
    const on = !!m.on;
    if (on && !life.walk) { life.back = pose === 'walk' || pose === 'sleep' ? 'wave' : pose; life.walk = true; life.walkT = 0; setPose('walk'); }
    else if (!on && life.walk) { life.walk = false; setPose(life.back || 'wave'); }
  }
  else if (m.sparky === 'sleep') {
    const on = !!m.on;
    if (on && !life.sleep) { life.walk = false; life.back = pose === 'sleep' || pose === 'walk' ? 'wave' : pose; life.sleep = true; life.nextZ = now + 1; setPose('sleep'); }
    else if (!on && life.sleep) { life.sleep = false; life.shiver = .5; setPose(life.back || 'wave'); }
  }
  else if (m.sparky === 'emote' && EMO[m.kind]) { life.emote = { kind: m.kind, t0: now }; if (m.kind === '!') life.shiver = .3; }
  else if (m.sparky === 'talk') { life.talk = !!m.on; }
  else if (m.sparky === 'skin') { skin = m.skin === 'biz' ? 'biz' : 'main'; life.shiver = .4; burst(T({ x: 252, y: 215 }), 14); }
  else if (m.sparky === 'facing' || m.sparky === 'face') { life.faceTo = m.dir < 0 ? -1 : 1; if (m.instant || m.sparky === 'facing') life.face = life.faceTo - (life.faceTo - life.face) * 0.999; }
  else if (m.sparky === 'shake') { life.shiver = .6; burst(T({ x: 252, y: 215 }), 10); if (!reduce) zap(); }
  else if (m.sparky === 'bounce') { hop(); burst(T({ x: 252, y: 215 }), 12); }
};
if (!EMBED) window.SPARKY = { life, arms, feet, body, typing, setPose, blink: () => { blinkAt = now; }, lid: v => { lidBase = v; }, get pose() { return pose; }, get now() { return now; } };
function makeBizBody() { // recolour only the blue fur; the yellow sparks, outline and eyes stay
  const c = document.createElement('canvas'); c.width = IM.body.width; c.height = IM.body.height;
  const x = c.getContext('2d'); x.drawImage(IM.body, 0, 0);
  let d; try { d = x.getImageData(0, 0, c.width, c.height); } catch { return; }
  const a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3] || a[i + 2] < a[i] + 40) continue;               // blue-ish pixels only
    const [r, g, b] = hueShift([a[i], a[i + 1], a[i + 2]], BIZ_HUE, BIZ_LIGHT); a[i] = r; a[i + 1] = g; a[i + 2] = b;
  }
  x.putImageData(d, 0, 0); IM.bodyBiz = c;
}
loaded.then(() => {
  makeBizBody();
  if (!EMBED) { document.getElementById('load')?.remove(); document.querySelector('[data-go="wave"]')?.classList.add('on'); }
  poseT = now;
  requestAnimationFrame(frame);
});
return { postMessage: handle, ready: loaded, canvas: cv };
};
