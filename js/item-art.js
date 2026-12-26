'use strict';
/* ============================================================
   NOONFIRE - item-art.js
   Disegno degli effetti degli oggetti: scie e forme dei colpi, fiamme, veleno,
   scosse, pozze, stella e risucchio. La logica sta in items.js.
   ============================================================ */
// fogli a fotogrammi affiancati: larghezza, altezza, numero, fotogrammi al secondo
const ITEM_FX = {
  fx_fiamma: [30, 44, 12, 14], fx_gas: [46, 38, 12, 9], fx_stella: [30, 30, 12, 14], fx_cannone: [50, 24, 8, 16],
  fx_scheggia: [16, 7, 1, 1], fx_pozza: [96, 58, 8, 6], fx_vortice: [150, 108, 10, 18], fx_scarica: [40, 40, 6, 30],
  fx_treno: [444, 140, 8, 24], fx_fumo: [44, 44, 8, 10], fx_cappello: [24, 34, 12, 14], fx_fiasca: [10, 13, 1, 1], fx_serpe: [24, 20, 8, 5], fx_scintille: [46, 52, 12, 14], fx_distintivo: [13, 13, 1, 1], fx_mirino: [42, 42, 8, 15], fx_binari: [48, 40, 1, 1],
  fx_mercante: [84, 80, 26, 8], fx_dollaro: [16, 16, 8, 11], fx_bottega_retro: [192, 128, 1, 1], fx_bottega_banco: [192, 128, 1, 1], fx_bottega_tenda: [192, 128, 1, 1],
  fx_bottega_tappeto: [450, 78, 1, 1], fx_espositore: [42, 36, 1, 1],
  // combattimento: chi ha 1 fotogramma al secondo segue la durata dell'effetto (lifeFrame)
  fx_avviso: [9, 17, 1, 1], fx_bossolo: [11, 11, 8, 1], fx_colpo_p: [29, 11, 4, 16], fx_colpo_m: [38, 15, 4, 16], fx_colpo_g: [46, 19, 4, 16], fx_comparsa: [66, 36, 8, 1], fx_fendente: [82, 150, 6, 1], fx_giro: [160, 160, 6, 1], fx_lampo: [40, 30, 4, 1], fx_lampo_g: [60, 48, 4, 1], fx_miccia: [9, 9, 4, 18], fx_parata: [34, 34, 5, 1], fx_polvere: [22, 18, 6, 1], fx_polvere_g: [34, 24, 7, 1], fx_riflesso: [9, 9, 5, 1], fx_rottura: [92, 92, 9, 1], fx_sbuffo: [18, 18, 6, 1], fx_scintilla: [7, 14, 12, 1], fx_stordito: [40, 20, 8, 12],
};
const FX_UNIT = 2 / 3; // un pixel del foglio = 2 pixel di schermo, come gli altri sprite
// disegna un fotogramma col centro in x,y (ax, ay = punto di appoggio, 0..1). false se manca il file
function itemFx(g, id, frame, x, y, o) {
  const sheet = typeof SCENERY !== 'undefined' && SCENERY.get(id);
  if (!sheet) return false;
  o = o || {};
  const d = ITEM_FX[id], w = d[0], h = d[1], u = FX_UNIT * (o.scale || 1);
  const n = ((Math.floor(frame) % d[2]) + d[2]) % d[2];
  const rc = SPRITE_MANIFEST[id].rects[0]; // il manifest ritaglia il foglio al contenuto
  g.save();
  g.imageSmoothingEnabled = false;
  if (o.alpha !== undefined) g.globalAlpha = o.alpha;
  g.translate(x, y);
  if (o.rot) g.rotate(o.rot);
  if (o.flip) g.scale(-1, 1);
  const ax = o.ax === undefined ? 0.5 : o.ax, ay = o.ay === undefined ? 0.5 : o.ay;
  g.drawImage(sheet, n * w - rc[0], -rc[1], w, h, -w * u * ax, -h * u * ay, w * u, h * u);
  g.restore();
  return true;
}
// fotogramma di un effetto che dura quanto il suo timer: k da 0 (nato) a 1 (finito)
function lifeFrame(id, k) { const n = ITEM_FX[id][2]; return clamp(Math.floor(k * n), 0, n - 1); }
function fxFrame(id, t, seed) { return t * ITEM_FX[id][3] + (seed || 0); }

// ---------------- colpi ----------------
// scie sotto il proiettile: una per effetto, si vedono tutte insieme
function drawShotTrail(g, b, t) {
  if (!b.shot || b.orb) return;
  const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, seed = b.ox * 7 + b.oy;
  const dots = function (n, gap, wave, cols, size) {
    for (let i = 1; i <= n; i++) {
      const s = Math.sin(t * 26 + i * 1.9 + seed) * wave;
      const q = size - (i > n * 0.6 ? 1 : 0);
      if (q <= 0) continue;
      ART.rect(g, Math.round(b.x - ux * i * gap - uy * s - q / 2), Math.round(b.y - uy * i * gap + ux * s - q / 2), q, q, cols[Math.min(cols.length - 1, Math.floor(i / n * cols.length))]);
    }
  };
  if (upN('fuoco') && !b.cannon) dots(b.shard ? 3 : 7, 3, 1.4, ['#ffd95a', '#ffa62c', '#f0701c', '#cc3d16'], b.shard ? 2 : 3);
  if (upN('serpente')) dots(b.shard ? 2 : 5, 4.5, 3, ['#c4e87a', '#7cc040', '#3f7a26'], 2);
  if (upN('telegrafo') && !b.shard) {
    const k = Math.floor(t * 30 + seed);
    pixelBolt(g, b.x - ux * 15, b.y - uy * 15, b.x, b.y, k, 3, 1);
  }
  if (b.back) ART.line(g, b.x - ux * 17, b.y - uy * 17, b.x, b.y, 'rgba(201,212,224,0.6)', 2);
  if (upN('calamita') && !b.shard && !b.back) { ART.rect(g, Math.round(b.x - ux * 9 - uy * 3), Math.round(b.y - uy * 9 + ux * 3), 1, 1, '#ff8a80'); ART.rect(g, Math.round(b.x - ux * 9 + uy * 3), Math.round(b.y - uy * 9 - ux * 3), 1, 1, '#c9d4e0'); }
}
// forme speciali: true se il colpo e' gia' disegnato
function drawShotShape(g, b, t) {
  if (b.shard) return itemFx(g, 'fx_scheggia', 0, b.x, b.y, { rot: b.ang });
  if (b.cannon) return itemFx(g, 'fx_cannone', fxFrame('fx_cannone', t, b.ox), b.x, b.y, { rot: Math.atan2(b.vy, b.vx), ax: 0.78 });
  return false;
}
function drawWhiskyDrop(g, b) {
  if (!b.whisky) return;
  ART.ell(g, b.x, b.y, 4.5, 4.5, '#2a150a'); ART.ell(g, b.x, b.y, 3.5, 3.5, '#d9902a'); ART.rect(g, Math.round(b.x) - 2, Math.round(b.y) - 2, 2, 1, '#fff0c0');
}

// ---------------- scosse ----------------
function pixelBolt(g, x0, y0, x1, y1, seed, amp, width) {
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / 9)), rr = ART.rng(seed), pts = [[x0, y0]];
  const nx = -(y1 - y0) / (L || 1), ny = (x1 - x0) / (L || 1);
  for (let i = 1; i < n; i++) { const o = (rr() - 0.5) * 2 * amp; pts.push([x0 + (x1 - x0) * i / n + nx * o, y0 + (y1 - y0) * i / n + ny * o]); }
  pts.push([x1, y1]);
  const u = FX_UNIT;
  [['#2f7fd0', width + 1], ['#bfeaff', width]].forEach(function (c) {
    const s = c[1] * u;
    g.fillStyle = c[0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / u));
      for (let j = 0; j <= k; j++) g.fillRect(Math.round((a[0] + (b[0] - a[0]) * j / k) / u) * u - s / 2, Math.round((a[1] + (b[1] - a[1]) * j / k) / u) * u - s / 2, s, s);
    }
  });
}
function drawZaps(g, t) {
  for (let i = 0; G.zaps && i < G.zaps.length; i++) {
    const z = G.zaps[i], k = 1 - z.life / z.max;
    if (k < 0.85) pixelBolt(g, z.x0, z.y0, z.x1, z.y1, z.seed + Math.floor(k * 4), 6, k < 0.4 ? 2 : 1);
    itemFx(g, 'fx_scarica', Math.min(5, k * 6), z.x1, z.y1);
  }
}

// ---------------- pozze e fiamme a terra ----------------
// true se la pozza e' disegnata con gli sprite
function drawPuddleArt(g, q, t) {
  if (!SCENERY.has('fx_pozza') || !SCENERY.has('fx_fiamma')) return false;
  const rr = ART.rng(Math.floor(q.seed)), grow = Math.min(1, q.t * 5), fade = q.burn > 0 ? Math.min(1, q.burn * 2) : 1;
  if (q.flame) {
    g.save(); g.globalAlpha = 0.5 * fade;
    ART.ell(g, q.x, q.y, q.r * 0.9, q.r * 0.5, '#2a0f08');
    g.restore();
  } else itemFx(g, 'fx_pozza', fxFrame('fx_pozza', t, q.seed), q.x, q.y, { scale: q.r / 32 * (0.4 + 0.6 * grow), alpha: 0.88 * fade, flip: q.seed % 2 < 1 });
  if (q.shockT > 0) for (let i = 0; i < 3; i++) {
    const a = rr() * TAU + Math.floor(t * 20) * 1.3 + i * 2.1;
    pixelBolt(g, q.x - Math.cos(a) * q.r * 0.85, q.y - Math.sin(a) * q.r * 0.5, q.x + Math.cos(a) * q.r * 0.85, q.y + Math.sin(a) * q.r * 0.5, Math.floor(t * 24) + i * 31, 5, 1);
  }
  if (!(q.burn > 0)) {
    // miccia: qualche fiammella annuncia che sta per prendere
    if (q.auto && q.t > q.auto - 0.6) itemFx(g, 'fx_fiamma', fxFrame('fx_fiamma', t), q.x, q.y + 3, { ay: 0.95, scale: 0.45 });
    return true;
  }
  flameRing(g, t, q.x, q.y, q.r, fade, rr);
  return true;
}
// corona di lingue, dal fondo verso chi guarda
function flameRing(g, t, x, y, r, fade, rr) {
  const n = Math.max(3, Math.round(r / 4.2)), fl = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rr() * 0.7, d = 0.35 + rr() * 0.45; fl.push([x + Math.cos(a) * r * d, y + Math.sin(a) * r * d * 0.6, 0.6 + rr() * 0.4, rr() * 12]); }
  fl.sort(function (a, b) { return a[1] - b[1]; });
  for (let i = 0; i < n; i++) itemFx(g, 'fx_fiamma', fxFrame('fx_fiamma', t, fl[i][3]), fl[i][0], fl[i][1] + 3, { ay: 0.95, scale: fl[i][2] * (0.35 + 0.65 * fade) * (r < 20 ? 0.8 : 1), flip: i % 2 === 1 });
}

// ---------------- sopra i personaggi ----------------
function drawItemAuras(g, t) {
  const p = G.player;
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i];
    if (e.dead || e.state === 'spawn') continue;
    if (e.burnT > 0) itemFx(g, 'fx_fiamma', fxFrame('fx_fiamma', t, i * 5), e.x, e.y + 5, { ay: 0.95, scale: 0.75, alpha: 0.92 });
    if (e.poisT > 0) itemFx(g, 'fx_gas', fxFrame('fx_gas', t, i * 4), e.x, e.y - 27, { alpha: 0.72 * Math.min(1, e.poisT * 2), scale: e.type === 'boss' ? 1 : 0.62 });
  }
  if (p && !p.dead) for (let i = 0; i < starCount(); i++) {
    const s = starPos(p, i), off = p.starCD && p.starCD[i] > 0;
    ART.shadow(g, s.x, s.y + 12, 5);
    itemFx(g, 'fx_stella', fxFrame('fx_stella', t, i * 4), s.x, s.y, { alpha: off ? 0.45 : 1 });
  }
}
// Pacco regalo: polvere risucchiata verso il candelotto
function drawPull(g, b, t) {
  if (b.fuse > 0) itemFx(g, 'fx_vortice', fxFrame('fx_vortice', t), b.tx, b.ty, { scale: 1.6 + b.fuse * 0.8, alpha: 0.55 });
}

// ---------------- oggetti addosso all'eroe ----------------
// punti sul corpo, in pixel dello sprite [x, y, giro]: s = stella sul petto, h = cima del cappello,
// f = fiaschetta al fianco, v = serpente sulla spalla, c = centro del corpo (scintille).
// Quello che da un lato non si vede manca; nella capriola ogni figura ha i suoi punti.
const GEAR_BODY = {
  davanti: { s: [30, 33], h: [24, 4], f: [34, 47], v: [12, 29], c: [23, 33] },
  lato: { s: [30, 34], h: [30, 6], f: [20, 46], v: [16, 29], c: [25, 34] },
  dietro: { h: [26, 5], f: [33, 48], v: [14, 28], c: [25, 34] },
};
const GEAR_ROLL = {
  davanti: [
    { s: [53, 51], h: [43, 24], f: [57, 61], v: [33, 42], c: [44, 49] },
    { s: [53, 53], h: [43, 30], f: [57, 62], v: [33, 45], c: [44, 52] },
    { h: [44, 40], v: [27, 33], c: [44, 45] },
    { h: [44, 43], v: [27, 37], c: [44, 47] },
    { h: [44, 45], v: [27, 39], c: [44, 49] },
    { h: [44, 50], v: [27, 45], c: [44, 53] },
    { s: [55, 53, 3.14], h: [45, 72, 3.14], f: [56, 46, 3.14], c: [45, 52] },
    { s: [55, 50, 3.14], h: [45, 72, 3.14], f: [56, 42, 3.14], c: [45, 49] },
    { s: [55, 49, 3.14], h: [45, 73, 3.14], f: [56, 40, 3.14], c: [45, 48] },
    { s: [55, 53, 3.14], h: [45, 75, 3.14], f: [56, 45, 3.14], c: [45, 52] },
    { s: [56, 57], h: [48, 34], v: [35, 52], c: [48, 56] },
    { s: [56, 54], h: [48, 27], v: [35, 48], c: [48, 53] }],
  lato: [
    { s: [54, 53], h: [58, 23], f: [50, 63], v: [38, 41], c: [47, 50] },
    { s: [52, 54, 0.28], h: [64, 29, 0.28], f: [46, 62, 0.28], v: [40, 39, 0.28], c: [46, 50, 0.28] },
    { h: [73, 34, 0.98], f: [37, 55, 0.61], v: [38, 33, 0.11], c: [45, 43, -0.59] },
    { h: [74, 47, 1.36], f: [34, 54, 0.99], v: [42, 33, 0.49], c: [45, 45, -0.21] },
    { h: [71, 66, 1.78], f: [31, 55, 1.41], v: [47, 40, 0.91], c: [45, 52, 0.21] },
    { h: [63, 70, 2.2], f: [31, 44, 1.83], v: [52, 37, 1.33], c: [45, 47, 0.63] },
    { h: [68, 64, 1.8], f: [32, 52, 1.9], c: [41, 57, -0.7] },
    { h: [60, 69, 2.26], f: [33, 43, 2.36], c: [39, 51, -0.24] },
    { h: [49, 74, 2.71], f: [36, 39, 2.81], c: [38, 49, 0.21] },
    { h: [38, 76, 3.16], f: [41, 39, 3.26], c: [39, 49, 0.66] },
    { s: [51, 52, -0.24], h: [50, 26, -0.24], f: [42, 62, -0.24], v: [36, 48, -0.24], c: [45, 51, -0.24] },
    { s: [51, 56], h: [56, 29], f: [39, 64], v: [37, 48], c: [45, 54] }],
  dietro: [
    { h: [47, 24], f: [55, 62], v: [31, 44], c: [44, 50] },
    { h: [47, 29], f: [55, 63], v: [31, 47], c: [44, 53] },
    { f: [53, 44], v: [32, 31], c: [47, 46] },
    { f: [53, 46], v: [32, 34], c: [47, 48] },
    { f: [53, 48], v: [32, 38], c: [47, 50] },
    { f: [53, 52], v: [32, 44], c: [47, 54] },
    { h: [40, 74, 3.14], f: [55, 51, 3.14], c: [52, 53] },
    { h: [40, 75, 3.14], f: [55, 47, 3.14], c: [52, 50] },
    { h: [40, 76, 3.14], f: [55, 46, 3.14], c: [52, 49] },
    { h: [40, 77, 3.14], f: [55, 51, 3.14], c: [52, 53] },
    { h: [46, 35], f: [59, 69], v: [34, 53], c: [45, 57] },
    { h: [46, 28], f: [59, 68], v: [34, 49], c: [45, 54] }],
};
// scale = quanti pixel dello sprite vale un'unita' di gioco
function drawGear(g, at, scale) {
  const put = function (up, id, q, ay) {
    if (q && upN(up)) itemFx(g, id, fxFrame(id, G.runTime), q[0], q[1], { scale: scale, rot: q[2], ay: ay });
  };
  put('fiaschetta', 'fx_fiasca', at.f);
  put('stella', 'fx_distintivo', at.s);
  put('serpente', 'fx_serpe', at.v, 0.72);
  put('fuoco', 'fx_cappello', at.h, 0.88);
  put('telegrafo', 'fx_scintille', at.c);
}

// ---------------- oggetti attivabili ----------------
// binari: spuntano da un lato all'altro mentre il treno fischia, tremano, poi svaniscono dietro di lui
function drawRails(g, t) {
  const tr = G.train; if (!tr) return;
  const k = clamp(tr.t / (ACTIVE.trainWarn * 0.45), 0, 1), w = A.x1 - A.x0, sp = trainSpan(tr);
  const gone = tr.dir > 0 ? sp[0] > A.x1 : sp[1] < A.x0;
  const jit = tr.t > ACTIVE.trainWarn * 0.45 && !gone ? Math.round(Math.sin(t * 70)) / 3 : 0;
  g.save();
  g.beginPath(); g.rect(tr.dir > 0 ? A.x0 : A.x1 - w * k, tr.y - 20, w * k, 44); g.clip();
  if (gone) g.globalAlpha = clamp(1 - (tr.dir > 0 ? sp[0] - A.x1 : A.x0 - sp[1]) / 200, 0, 1);
  for (let x = A.x0 + 16; x < A.x1 + 16; x += 32) itemFx(g, 'fx_binari', 0, x, tr.y + 3 + jit, {});
  g.restore();
}
// esce da una parete ed entra nell'altra: si vede solo dentro la stanza
function drawTrain(g, t) {
  const tr = G.train; if (!tr || tr.t < ACTIVE.trainWarn) return;
  const cx = Math.round((tr.x - tr.dir * ACTIVE.trainLen / 2) * 1.5) / 1.5, base = tr.y + 12;
  g.save();
  g.beginPath(); g.rect(A.x0, tr.y - 130, A.x1 - A.x0, 160); g.clip();
  ART.rect(g, cx - ACTIVE.trainLen / 2 + 4, base - 3, ACTIVE.trainLen - 8, 6, ART.SHADOW);
  if (!itemFx(g, 'fx_treno', fxFrame('fx_treno', t), cx, base + Math.round(Math.sin(t * 38) * 0.6) / 1.5, { ay: 1, flip: tr.dir < 0 })) {
    ART.rect(g, cx - ACTIVE.trainLen / 2, base - 60, ACTIVE.trainLen, 54, '#2b2724');
  }
  g.restore();
}
function drawActiveFx(g, t) {
  const p = G.player; if (!p) return;
  if (G.train) G.train.puffs.forEach(function (q) { itemFx(g, 'fx_fumo', Math.min(7, q.t * 10), q.x, q.y - q.t * 26, { alpha: 0.92 }); });
  if (p.noon || p.clockT > 0) {
    // aria ferma: velo caldo per Mezzogiorno, freddo per l'orologio (negli ultimi istanti svanisce)
    const a = p.noon ? 0.2 : 0.13 * clamp(p.clockT / 0.5, 0, 1);
    ART.rect(g, view.x, view.y, W, H, (p.noon ? 'rgba(255,170,60,' : 'rgba(80,190,220,') + a.toFixed(3) + ')');
  }
  if (p.noon) {
    const u = 1 - p.noon.t / ACTIVE.noon;
    p.noon.list.forEach(function (e) { if (!e.dead) itemFx(g, 'fx_mirino', Math.min(7, u * 11), Math.round(e.x), Math.round(e.y - 9), {}); });
  }
  if (p.clockT > 0) {
    // quadrante attorno ai piedi: dodici tacche che si spengono col tempo
    const left = Math.ceil(p.clockT / ACTIVE.clock * 12);
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 - (i + 0.5) / 12 * TAU;
      ART.rect(g, Math.round(p.x + Math.cos(a) * 24) - 1, Math.round(p.y + 6 + Math.sin(a) * 13) - 1, 2, 2, i < left ? '#c8f0f8' : 'rgba(20,50,60,0.6)');
    }
  }
  if (p.dizzyT > 0) for (let i = 0; i < 4; i++) {
    const a = t * 5 + i * TAU / 4, x = Math.round(p.x + Math.cos(a) * 13), y = Math.round(p.y - 36 + Math.sin(a) * 4);
    ART.rect(g, x - 1, y, 3, 1, i % 2 ? '#c4e87a' : '#ffe36a'); ART.rect(g, x, y - 1, 1, 3, i % 2 ? '#c4e87a' : '#ffe36a');
  }
  if (G.allies) G.allies.forEach(function (e) {
    const y = Math.round(e.y - 42 + Math.sin(t * 4) * 1.5), x = Math.round(e.x);
    for (let i = 0; i < 4; i++) ART.rect(g, x - 3 + i, y + i, 7 - i * 2, 1, i ? '#7fe07a' : '#d6ffcf');
  });
}
