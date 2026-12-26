'use strict';
/* ============================================================
   MEZZOGIORNO DI FUOCO - render.js
   Disegno del mondo e della scena.
   ============================================================ */
// ============================================================
//  RENDERING: MONDO
// ============================================================
// sprite disegnati su canvas offscreen alla risoluzione dello schermo, senza sfocatura
const SPR = { S: 112, O: 56, pool: {} };
const HERO_S = 1.4, FOE_S = 1.35;
// capriola: quanto si stringe in palla e quanto salta al culmine del tuck
const ROLL_TUCK_BALL = 0.30, ROLL_TUCK_HOP = 5.6;
// versione bianca di una palette: serve per il lampo quando un nemico viene colpito
const flashPalCache = new WeakMap();
function flashPal(pal) {
  let w = flashPalCache.get(pal);
  if (!w) { w = {}; for (const k in pal) w[k] = '#ffffff'; w.kind = pal.kind; flashPalCache.set(pal, w); }
  return w;
}
// versione arancione della palette: tinta calda del caricamento (telegraph)
const warmPalCache = new WeakMap();
function warmPal(pal) {
  let w = warmPalCache.get(pal);
  if (!w) { w = {}; for (const k in pal) w[k] = '#ff7a3a'; w.kind = pal.kind; w.tint = '#ff7a3a'; warmPalCache.set(pal, w); }
  return w;
}
// intensita' (0..1) del caricamento di un nemico o boss, per la tinta calda
function windupGlow(e) {
  if (e.type === 'boss') {
    if (e.bp === 'charge') return clamp(1 - (e.bpT || 0) / 0.62, 0, 1);
    if (e.bp === 'blink') return clamp(1 - (e.bpT || 0) / 0.62, 0, 1) * 0.8;
    return 0;
  }
  if (e.state === 'windup') {
    const def = CFG.enemy[e.type] || {};
    const total = def.windup || (e.ai === 'cane' ? 0.21 : 0.4);
    return clamp(1 - (e.stateT || 0) / total, 0, 1);
  }
  return 0;
}
// cadute a fotogrammi: riquadro, punto dei piedi, unita' per pixel, altezza dei piedi e ombra
const FALLS = {
  uomo: { w: 164, h: 92, x: 69, y: 82, u: 2 / 3, feet: 8 * FOE_S, shift: -12, rx: 11, ry: 5 },
  caricatore: { w: 200, h: 116, x: 84, y: 104, u: 2 / 3, feet: 8 * 1.4, shift: 20, rx: 14, ry: 6 },
  lupo: { w: 120, h: 76, x: 60, y: 66, u: 0.5, feet: 8 * 1.3, shift: 2, rx: 14, ry: 5 },
  cavaliere: { w: 244, h: 176, x: 152, y: 162, u: 0.5, feet: 10 * FOE_S, shift: -22, rx: 14, ry: 5 },
  jefe: { w: 200, h: 116, x: 84, y: 104, u: 0.75, feet: 12, shift: 24, rx: 14, ry: 6 },
  toro: { w: 300, h: 190, x: 109, y: 172, u: 0.45, feet: 12, shift: 26, rx: 24, ry: 9 },
  reverendo: { w: 200, h: 116, x: 84, y: 104, u: 0.75, feet: 12, shift: 24, rx: 14, ry: 6 },
  cuervo: { w: 220, h: 140, x: 92, y: 128, u: 0.75, feet: 12, shift: 24, rx: 14, ry: 6 },
  verdugo: { w: 220, h: 140, x: 92, y: 128, u: 2.375 / 3, feet: 12, shift: 24, rx: 14, ry: 6 }
};
const FACE_DOWN = { melee: 1, pistolero: 1, piromane: 1 };
function drawScaled(g, s, fn) {
  const k = s * ART.RS; // pixel del canvas per unita d'arte
  const size = Math.ceil(SPR.S * k / 2) * 2; // lato pari: il centro cade su un pixel intero
  let slot = SPR.pool[size];
  if (!slot) {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    slot = SPR.pool[size] = { c: c, g: c.getContext('2d') };
  }
  const og = slot.g;
  og.setTransform(1, 0, 0, 1, 0, 0);
  og.imageSmoothingEnabled = false;
  og.clearRect(0, 0, size, size);
  og.save();
  og.setTransform(k, 0, 0, k, size / 2, size / 2);
  const prevSnap = ART.setSnap(k);
  try { fn(og); } finally { ART.setSnap(prevSnap); }
  og.restore();
  // copia 1:1 sul canvas principale: un pixel dello sprite e un pixel dello schermo
  const d = size / ART.RS, o = -size / (2 * ART.RS);
  g.drawImage(slot.c, 0, 0, size, size, o, o, d, d);
}
function entityPhase(e) {
  // assegnata una volta sola: ricavarla dalla posizione faceva saltare il respiro a ogni spinta
  if (typeof e.phaseOffset !== 'number') e.phaseOffset = Math.random() * TAU;
  return e.phaseOffset;
}
// o: { t, phase, moving, walk, windup 0..1, attack 0..1, hit 0..1, kx, ky }
function procTransform(g, o) {
  const ph = o.phase || 0;
  const wu = clamp(o.windup || 0, 0, 1), atk = clamp(o.attack || 0, 0, 1), hit = clamp(o.hit || 0, 0, 1);
  const moving = !!o.moving;
  const kbx = o.kx || 0, kby = o.ky || 0, kb = Math.hypot(kbx, kby);
  // respiro da fermo: oscillazione verticale + scala appena percettibile, sfasata per entità
  let br = 0;
  if (!moving && wu <= 0 && hit <= 0.02 && !o.noBreath) br = Math.sin((o.t || 0) * 2.1 + ph);
  let sx = 1, sy = 1, dy = 0, rot = 0;
  const FOOT = 10; // altezza dei piedi sotto l'origine: perno di schiacciamenti e inclinazioni
  g.translate(0, FOOT);
  // camminata: sobbalzo e leggera inclinazione laterale
  if (moving) {
    const w = o.walk || 0;
    dy -= Math.abs(Math.sin(w * 2)) * 1.25;
    rot += Math.sin(w) * 0.055;
  }
  // caricamento: si abbassa e si allarga; attacco: si allunga e si assottiglia
  if (wu > 0) { dy += wu * 1.5; sx *= 1 + 0.09 * wu; sy *= 1 - 0.10 * wu; }
  if (atk > 0) { dy -= atk * 1.1; sx *= 1 - 0.05 * atk; sy *= 1 + 0.10 * atk; }
  // colpo subito: spinta elastica e schiacciamento lungo la direzione del rinculo
  if (kb > 1.5 || hit > 0.02) {
    const ang = Math.atan2(kby, kbx);
    const push = Math.min(2.4, kb * 0.011);
    g.translate(Math.cos(ang) * push, Math.sin(ang) * push * 0.6);
    g.rotate(ang);
    const k = Math.min(1, hit + kb * 0.0012);
    g.scale(1 + 0.16 * k, 1 - 0.12 * k);
    g.rotate(-ang);
  }
  if (br) { sy *= 1 + 0.016 * br; sx *= 1 - 0.010 * br; dy += br * 0.9; }
  if (sx !== 1 || sy !== 1) g.scale(sx, sy);
  if (dy) g.translate(0, dy);
  if (rot) g.rotate(rot);
  g.translate(0, -FOOT);
}
// posa della carica di El Toro secondo lo stato reale del boss
function toroFrame(e) {
  if (e.bp === 'charge') return 'windup';
  if (e.bp === 'bcharge') return 'lunge';
  if (e.bp === 'bstun' && e.bpT > 0.5) return 'skid';
  return null;
}
// avanzamento del caricamento/attacco per i nemici (0 = fermo, 1 = massimo)
function entityProc(g, e, t) {
  const def = CFG.enemy[e.type] || {}, st = e.state, bp = e.bp;
  let windup = 0, attack = 0;
  if (st === 'windup') {
    const total = def.windup || (e.ai === 'cane' ? 0.21 : 0.4);
    windup = clamp(1 - (e.stateT || 0) / total, 0, 1);
  } else if (e.type === 'caricatore' && st === 'charge') attack = 0.75;
  else if (st === 'pounce' || st === 'strike' || st === 'throw' || st === 'charge') {
    const total = def.strikeTime || def.pounceTime || def.chargeTime || def.windup || 0.3;
    attack = clamp((e.stateT || 0) / total, 0, 1);
  }
  if (e.type === 'boss') {
    if (bp === 'charge') windup = clamp(1 - (e.bpT || 0) / 0.62, 0, 1);
    else if (bp === 'blink') windup = clamp(1 - (e.bpT || 0) / 0.62, 0, 1) * 0.8;
    else if (bp === 'bcharge') attack = Math.max(attack, 0.8);
  }
  attack = Math.max(attack, clamp((e.recoil || 0) / 4.5, 0, 1));
  procTransform(g, {
    t: t, phase: entityPhase(e), moving: !!e.moving, walk: e.walk || 0,
    windup: windup, attack: attack, noBreath: (e.ai !== 'cane' || e.type === 'cane') && e.type !== 'cavaliere', hit: e.flash || 0, kx: e.kx || 0, ky: e.ky || 0
  });
}
function drawCoverProp(g, pr, t) {
  const cx = Math.round(pr.x + pr.w / 2), cy = Math.round(pr.y + pr.h / 2);
  const hor = pr.w >= pr.h;
  // interni del Paese: tavolo e bancone rovesciati visti dall'alto, con le gambe dalla parte giusta
  const top = SCENERY.furniture((pr.orig === 'counter' ? 'bancone' : pr.orig === 'table' ? 'tavolo' : '') + '_giu_' + pr.fall);
  if (top) {
    // di lato il disco del tavolo copre l'ingombro e le gambe sporgono
    const legs = pr.orig === 'table' && !hor ? (pr.fall === 'o' ? 3 : -3) : 0;
    SCENERY.put(g, top, cx + legs, pr.y + pr.h + (pr.orig === 'counter' ? 2 : hor ? 4 : 3));
    drawCoverBar(g, pr, cx);
    return;
  }
  // tavolo e carro rovesciati hanno lo sprite; il bancone resta a codice
  const id = pr.orig === 'wagon' ? 'prop_carro_giu' : pr.orig === 'table' ? (hor ? 'prop_tavolo_giu' : 'prop_tavolo_taglio') : null;
  if (id && SCENERY.has(id)) {
    SCENERY.shaded(g, id, cx, pr.y + pr.h + 1, pr.orig === 'wagon' ? Math.max(pr.w, pr.h) + 8 : 0);
    drawCoverBar(g, pr, cx);
    return;
  }
  ART.rect(g, pr.x + 3, pr.y + 2, pr.w + 2, pr.h + 2, 'rgba(28,11,8,0.38)');
  if (pr.orig === 'wagon') {
    ART.rect(g, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, '#120a08');
    ART.rect(g, pr.x, pr.y, pr.w, pr.h, '#a06a38');
    ART.rect(g, pr.x, pr.y, pr.w, 4, '#d49a56');
    ART.rect(g, pr.x, pr.y + pr.h - 4, pr.w, 4, '#6b4222');
    if (hor) { for (let k = 6; k < pr.w - 4; k += 10) { ART.rect(g, pr.x + k, pr.y + 4, 1, pr.h - 8, '#7a4e28'); ART.rect(g, pr.x + k + 1, pr.y + 4, 1, pr.h - 8, 'rgba(255,220,160,0.16)'); } }
    else { ART.rect(g, pr.x, pr.y, 3, pr.h, '#d49a56'); ART.rect(g, pr.x + pr.w - 4, pr.y, 4, pr.h, '#6b4222'); for (let k = 6; k < pr.h - 4; k += 10) ART.rect(g, pr.x + 3, pr.y + k, pr.w - 7, 1, '#7a4e28'); }
    ART.rect(g, pr.x + 4, pr.y + 4, Math.max(4, pr.w - 8), 3, '#e8d8b0');
    ART.ell(g, cx, cy, 8, 7, '#120a08'); ART.ell(g, cx, cy, 6.4, 5.4, '#4a2e1a');
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; ART.line(g, cx, cy, cx + Math.cos(a) * 6, cy + Math.sin(a) * 5, '#2a1a10', 1); }
    ART.ell(g, cx, cy, 2.8, 2.4, '#c9913c'); ART.ell(g, cx - 0.6, cy - 0.6, 1.2, 1, '#ffe08a');
  } else if (pr.orig === 'counter') {
    ART.rect(g, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, '#120a08');
    ART.rect(g, pr.x, pr.y, pr.w, pr.h, '#4a2c1a');
    if (hor) {
      ART.rect(g, pr.x, pr.y, pr.w, 6, '#b87a44'); ART.rect(g, pr.x, pr.y, pr.w, 2, '#e0a860'); ART.rect(g, pr.x, pr.y + 6, pr.w, 3, '#6b4526');
      ART.rect(g, pr.x + 2, pr.y, pr.w - 4, 1, '#ffe0a0');
      for (let k = 8; k < pr.w - 6; k += 14) ART.rect(g, pr.x + k, pr.y + 9, 1, pr.h - 11, '#24160d');
      for (let k = 12; k < pr.w - 12; k += 22) {
        ART.rect(g, pr.x + k, pr.y - 5, 3, 5, '#120a08'); ART.rect(g, pr.x + k + 1, pr.y - 3, 1, 3, '#4a9a5a'); ART.rect(g, pr.x + k, pr.y - 5, 3, 1, '#e8bc64');
      }
    } else {
      ART.rect(g, pr.x, pr.y, 6, pr.h, '#b87a44'); ART.rect(g, pr.x, pr.y, 2, pr.h, '#e0a860'); ART.rect(g, pr.x + 6, pr.y, 3, pr.h, '#6b4526');
      for (let k = 8; k < pr.h - 6; k += 14) ART.rect(g, pr.x + 9, pr.y + k, pr.w - 11, 1, '#24160d');
    }
    ART.rect(g, hor ? pr.x : pr.x + pr.w - 2, hor ? pr.y + pr.h - 3 : pr.y, hor ? pr.w : 2, hor ? 2 : pr.h, '#c9913c');
  } else {
    ART.rect(g, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, '#120a08');
    ART.rect(g, pr.x, pr.y, pr.w, pr.h, '#b07a44');
    ART.rect(g, pr.x, pr.y, pr.w, 4, '#dca864');
    ART.rect(g, pr.x, pr.y + pr.h - 3, pr.w, 3, '#6b4222');
    if (hor) { for (let k = 5; k < pr.w - 4; k += 11) { ART.rect(g, pr.x + k, pr.y + 4, 3, pr.h - 6, '#7a4e28'); ART.rect(g, pr.x + k, pr.y + 4, 1, pr.h - 6, 'rgba(255,220,160,0.18)'); } }
    else { for (let k = 5; k < pr.h - 4; k += 11) { ART.rect(g, pr.x + 5, pr.y + k, pr.w - 6, 3, '#7a4e28'); ART.rect(g, pr.x + 5, pr.y + k, pr.w - 6, 1, 'rgba(255,220,160,0.18)'); } }
    ART.rect(g, pr.x + 2, pr.y + 2, 2, 2, '#ffe08a'); ART.rect(g, pr.x + pr.w - 4, pr.y + 2, 2, 2, '#ffe08a');
    ART.rect(g, pr.x + 2, pr.y + pr.h - 4, 2, 2, '#ffe08a'); ART.rect(g, pr.x + pr.w - 4, pr.y + pr.h - 4, 2, 2, '#ffe08a');
    ART.star(g, cx, cy, Math.min(6, Math.max(3, Math.round(Math.min(pr.w, pr.h) / 4))), 'rgba(160,36,40,0.8)');
  }
  const dmg = 1 - pr.hp / pr.maxHp;
  if (dmg > 0.15) {
    const rr = ART.rng(pr.seed || 7);
    const n = Math.ceil(dmg * 6);
    for (let i = 0; i < n; i++) {
      const x0 = pr.x + 3 + rr() * (pr.w - 6), y0 = pr.y + 3 + rr() * (pr.h - 6);
      ART.line(g, x0, y0, x0 + (rr() - 0.5) * 10, y0 + (rr() - 0.5) * 10, '#2a150d', 1);
      ART.line(g, x0 + 1, y0 + 1, x0 + 1 + (rr() - 0.5) * 8, y0 + 1 + (rr() - 0.5) * 8, 'rgba(255,200,140,0.22)', 1);
    }
    if (dmg > 0.6) { ART.rect(g, pr.x + pr.w * 0.3, pr.y + pr.h * 0.4, 4, 3, '#120a08'); ART.rect(g, pr.x + pr.w * 0.6, pr.y + pr.h * 0.5, 3, 4, '#120a08'); }
  }
  drawCoverBar(g, pr, cx);
}
function drawCoverBar(g, pr, cx) {
  if (pr.hp < pr.maxHp) {
    const bw = 20, bx = cx - bw / 2, by = Math.round(pr.y) - 6;
    ART.rect(g, bx - 1, by - 1, bw + 2, 4, '#1d110b');
    ART.rect(g, bx, by, Math.round(bw * clamp(pr.hp / pr.maxHp, 0, 1)), 2, '#ffd24a');
  }
}
const DYN_PROP_RECT = { x: 0, y: 0, w: 0, h: 0 };
const DYN_PROP_DOT = { x: 0, y: 0, r: 0 };
function drawPuddles(g, t) {
  const list = G.room && G.room.puddles; if (!list) return;
  for (let i = 0; i < list.length; i++) {
    const q = list[i], rr = ART.rng(Math.floor(q.seed)), k = Math.min(1, q.t * 4);
    if (drawPuddleArt(g, q, t)) continue;
    g.save(); g.globalAlpha = 0.62;
    ART.ell(g, q.x, q.y, q.r * k, q.r * 0.6 * k, '#7a3f10');
    for (let j = 0; j < 5; j++) ART.ell(g, q.x + (rr() - 0.5) * q.r * 1.7, q.y + (rr() - 0.5) * q.r, 6 + rr() * 6, 4 + rr() * 3, '#7a3f10');
    ART.ell(g, q.x - q.r * 0.25, q.y - q.r * 0.15, q.r * 0.3 * k, q.r * 0.12 * k, '#d9902a');
    g.restore();
    if (q.burn > 0) for (let j = 0; j < 11; j++) {
      const x = Math.round(q.x + (rr() - 0.5) * q.r * 1.7), y = Math.round(q.y + (rr() - 0.5) * q.r * 0.9);
      const h = Math.round((5 + rr() * 8) * (0.7 + 0.3 * Math.sin(t * 11 + j * 2)) * Math.min(1, q.burn));
      ART.rect(g, x - 2, y - h, 5, h, '#e8581e');
      ART.rect(g, x - 1, y - Math.round(h * 0.7), 3, Math.round(h * 0.7), '#ffb02a');
      ART.rect(g, x, y - Math.round(h * 0.4), 1, Math.round(h * 0.4), '#fff0a0');
    }
  }
}
// fori e crepe: uno per ogni punto vita perso
function drawDamage(g, pr) {
  if (!pr.big || !(pr.hp < pr.maxHp)) return;
  const rr = ART.rng((pr.seed || 3) + 41);
  const w = pr.rectMode ? pr.w : pr.r * 2, h = pr.rectMode ? pr.h : pr.r * 2;
  const x = pr.rectMode ? pr.x : pr.x - pr.r, y = pr.rectMode ? pr.y : pr.y - pr.r;
  for (let i = 0; i < pr.maxHp - pr.hp; i++) {
    const px = Math.round(x + 3 + rr() * (w - 6)), py = Math.round(y + 2 + rr() * (h - 6));
    ART.rect(g, px - 1, py - 1, 3, 3, '#1a0c06');
    ART.rect(g, px - 2, py - 2, 1, 1, '#e0b070');
    ART.line(g, px, py, px + (rr() - 0.5) * 9, py + (rr() - 0.5) * 7, '#2a150a', 1);
  }
}
// parete di legno: il piano di sopra e la faccia davanti, alzati di 20 dalla pianta
function drawPlank(g, pr) {
  const H = 20, x = Math.round(pr.x + (pr.wob > 0 ? Math.sin(pr.t * 42) * pr.wob * 1.4 : 0));
  const y = Math.round(pr.y), w = Math.round(pr.w), h = Math.round(pr.h), fy = y + h - H;
  // l'ombra non si somma dove i pezzi si toccano
  const up = pr.low ? 0 : H, sy = pr.ju && !pr.low ? y + 2 : y - up + 2;
  ART.rect(g, x + 3, sy, pr.jr ? w - 3 : w, y + h + 2 - sy, ART.SHADOW);
  // bordo scuro solo dove la parete finisce: i pezzi vicini si leggono come uno solo
  const l = pr.jl ? x : x + 1, r = pr.jr ? x + w : x + w - 1;
  ART.rect(g, x, y - up, w, h + up, '#1d110b');
  // la venatura segue la stanza, non il singolo pezzo
  if (!(h > w ? SCENERY.strip(g, SCENERY.furniture('assi_taglio') || 'muro_assi_taglio', x + 1, y - up + 1, w - 2, h - H + up - 1, 0, y) : SCENERY.strip(g, SCENERY.furniture('assi_cima') || 'muro_assi_cima', l, y - H + 1, r - l, h - 1, l, 0))) ART.rect(g, l, y - H + 1, r - l, h - 1, '#a9713f');
  if (!SCENERY.strip(g, SCENERY.furniture('assi_fronte') || 'muro_assi', l, fy, r - l, H - 1, l, 0)) ART.rect(g, l, fy + 1, r - l, H - 2, '#7a4a2a');
  if (pr.hp < pr.maxHp) drawDamage(g, { big: true, rectMode: true, x: x, y: fy, w: w, h: H, hp: pr.hp, maxHp: pr.maxHp, seed: pr.seed });
}

function drawDynProp(g, pr, t) {
  if (pr.kind === 'plank') { drawPlank(g, pr); return; }
  if (drawGimmickProp(g, pr, t)) return;
  if (pr.state === 'cover') { drawCoverProp(g, pr, t); drawDamage(g, pr); return; }
  const isRect = pr.rectMode;
  const cx = isRect ? pr.x + pr.w / 2 : pr.x;
  const cy = isRect ? pr.y + pr.h / 2 : pr.y;
  if (cx < view.x - 90 || cx > view.x + W + 90 || cy < view.y - 90 || cy > view.y + H + 90) return;
  const hw = pr.wob > 0 ? Math.sin(pr.t * 42) * pr.wob * 1.4 : 0;
  const hv = pr.wob > 0 ? Math.cos(pr.t * 38) * pr.wob * 0.8 : 0;
  let rot = 0;
  if (pr.state === 'loose') rot = clamp(Math.hypot(pr.vx, pr.vy) / 260, 0, 1) * 0.6 * (pr.seed % 2 ? 1 : -1);
  const p = isRect ? DYN_PROP_RECT : DYN_PROP_DOT;
  p.kind = pr.kind; p.seed = pr.seed; p.col = pr.col; p.hi = pr.hi; p.side = pr.side; p.flip = pr.flip;
  g.save();
  g.translate(Math.round(cx + hw), Math.round(cy + hv));
  if (rot) g.rotate(rot);
  if (isRect) { p.x = -pr.w / 2; p.y = -pr.h / 2; p.w = pr.w; p.h = pr.h; }
  else { p.x = 0; p.y = 0; p.r = pr.r; }
  ART.paintProp(g, p);
  g.restore();
  drawDamage(g, pr);
  if (pr.big && pr.hp < pr.maxHp) {
    const bw = 16, bx = Math.round(cx - bw / 2), by = Math.round((isRect ? pr.y : pr.y - pr.r) - 6);
    ART.rect(g, bx - 1, by - 1, bw + 2, 4, '#1d110b');
    ART.rect(g, bx, by, Math.round(bw * clamp(pr.hp / pr.maxHp, 0, 1)), 2, '#ffd24a');
  }
}
function drawRubble(g, pr) {
  if (pr.kind === 'candle') { drawFallenCandle(g, pr); return; }
  const rr = ART.rng((pr.seed || 3) + 17);
  const cx = pr.rectMode ? pr.x + pr.w / 2 : pr.x, cy = pr.rectMode ? pr.y + pr.h / 2 : pr.y;
  const big = pr.big;
  if (pr.kind === 'bottle') {
    for (let i = 0; i < 6; i++) { const a = rr() * TAU, r = 2 + rr() * 7; ART.rect(g, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.6), 2, 1, i % 2 ? (pr.hi || '#bfe0e8') : (pr.col || '#3f7a4a')); }
    return;
  }
  const n = big ? 7 : 4;
  ART.shadow(g, cx, cy + 2, big ? 15 : 9);
  // foglio di 3 varianti affiancate, se il PNG c'e'
  const img = SCENERY.get(big ? 'prop_detriti' : 'prop_detriti_mini');
  if (img) {
    const fw = img.width / 3, w = fw * 2 / 3, h = img.height * 2 / 3;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(cx), Math.round(cy));
    if (rr() < 0.5) g.scale(-1, 1);
    g.drawImage(img, Math.floor(rr() * 3) * fw, 0, fw, img.height, -w / 2, -h / 2, w, h);
    g.restore();
    return;
  }
  for (let i = 0; i < n; i++) {
    const x = cx + (rr() - 0.5) * (big ? 18 : 9), y = cy + (rr() - 0.5) * (big ? 9 : 5);
    const a = rr() * Math.PI, len = (big ? 6 : 4) + rr() * 6, th = 1.2 + rr();
    g.save(); g.translate(x, y); g.scale(1, 0.65); g.rotate(a);
    const shard = (grow, col) => {
      const l = len / 2 + grow, h = th + grow;
      g.fillStyle = col; g.beginPath();
      g.moveTo(-l, -h); g.lineTo(l - 2, -h); g.lineTo(l + 1.5, -h * 0.1); g.lineTo(l - 1, h * 0.2); g.lineTo(l, h);
      g.lineTo(-l + 1, h); g.lineTo(-l - 1.5, h * 0.1); g.closePath(); g.fill();
    };
    shard(0.6, '#3a2416'); shard(0, i % 3 ? '#8a5a2e' : '#a8743c');
    g.fillStyle = '#d3a466'; g.fillRect(-len / 2 + 1, -th, len - 4, 0.7);
    g.restore();
  }
  for (let i = 0; i < n; i++) ART.rect(g, Math.round(cx + (rr() - 0.5) * (big ? 30 : 18)), Math.round(cy + (rr() - 0.5) * (big ? 16 : 10)), 2, 1, i % 2 ? '#b98a4a' : '#5a3a1e');
}
function drawCrack(g, ck, t) {
  if (ck.broken) return;
  const side = ck.side === 'L', dir = side ? 1 : -1;
  const x0 = side ? A.x0 + 1 : A.x1 - 1, y = ck.y;
  const pulse = 0.55 + 0.45 * Math.sin(t * 3 + y);
  ART.rect(g, Math.min(x0, x0 + dir * 14), y - 14, 14, 28, '#120a08');
  ART.rect(g, Math.min(x0, x0 + dir * 12), y - 12, 12, 24, '#2a1810');
  const rr = ART.rng(y * 13 + (side ? 5 : 99));
  for (let i = 0; i < 7; i++) {
    const py = y - 12 + i * 4;
    ART.line(g, x0 + dir * 2, py, x0 + dir * (7 + rr() * 5), py + (rr() - 0.5) * 4, '#ffd76a', 1);
    ART.line(g, x0 + dir * 5, py + 1, x0 + dir * (9 + rr() * 3), py - 2, '#0d0705', 1);
  }
  g.save(); g.globalAlpha = 0.4 + 0.4 * pulse;
  ART.rect(g, side ? A.x0 : A.x1 - 5, y - 11, 5, 22, '#ffe36a');
  ART.rect(g, side ? A.x0 : A.x1 - 3, y - 8, 3, 16, '#fff8d8');
  g.restore();
  ART.star(g, x0 + dir * (5 + Math.round(Math.sin(t * 7) * 2)), y - 10 + ((t * 26 + y) % 20), 2, '#fff6d0');
}
// bottega: bancarella a strati col mercante in mezzo
function drawStall(g, s, t) {
  const y = s.y + 2;
  ART.ell(g, s.x, y - 1, 64, 7, 'rgba(0,0,0,0.32)');
  if (!itemFx(g, 'fx_bottega_retro', 0, s.x, y, { ay: 1 })) ART.rect(g, s.x - 58, y - 32, 116, 32, '#623524');
  // riposo: lancia e riprende una moneta; vendita: si toglie il cilindro; rifiuto: scuote il dito
  const f = s.saleT > 0 ? 12 + Math.min(7, Math.floor((1.1 - s.saleT) * 7.4)) : s.noT > 0 ? 20 + Math.min(5, Math.floor((0.7 - s.noT) * 8.6)) : Math.floor(s.t * 8) % 12;
  itemFx(g, 'fx_mercante', f, s.x, y - 15, { ay: 1 });
  itemFx(g, 'fx_bottega_banco', 0, s.x, y, { ay: 1 });
  // chi passa dietro resta visibile attraverso la tenda
  const p = G.player, behind = p && p.y < s.y - SHOP.h && p.y > s.y - 100 && Math.abs(p.x - s.x) < 72;
  itemFx(g, 'fx_bottega_tenda', 0, s.x, y, { ay: 1, alpha: behind ? 0.4 : 1 });
}
// cartellino del prezzo sotto l'espositore: rosso se i dollari non bastano
function drawPriceTag(g, c) {
  const txt = String(c.spec.price), w = 21 + uiMeasure(txt, 10, 700), x = Math.round(c.x - w / 2), y = Math.round(c.y) + 12;
  // quello che hai davanti si accende: oro se puoi comprarlo, rosso se no
  const near = G.interact && G.interact.ref === c, ok = G.coins >= c.spec.price;
  if (near) ART.rect(g, x - 2, y - 2, w + 4, 16, ok ? '#ffd24a' : '#e0433f');
  ART.rect(g, x - 1, y - 1, w + 2, 14, '#17101c');
  ART.rect(g, x, y, w, 12, '#e8d2a4');
  ART.rect(g, x, y, w, 1, '#f8eccc'); ART.rect(g, x, y + 11, w, 1, '#b89868');
  drawUpIcon(g, 'dollaro', x + 7.5, y + 6, 0.72);
  ART.uiText(g, txt, x + 15, y + 0.5, G.coins >= c.spec.price ? '#3a2014' : '#b02a24', { size: 10, weight: 700 });
}
// zoccolo, colonna e piano
function drawPlinth(g, x, y) {
  const k = '#2a1a12';
  ART.rect(g, x - 12, y + 2, 24, 8, k);
  ART.rect(g, x - 11, y + 3, 22, 6, '#6f6258');
  ART.rect(g, x - 11, y + 3, 22, 1, '#9a8c7c');
  ART.rect(g, x - 8, y - 6, 16, 9, k);
  ART.rect(g, x - 7, y - 6, 14, 9, '#8d8072');
  ART.rect(g, x - 7, y - 6, 3, 9, '#ac9d8b');
  ART.rect(g, x + 4, y - 6, 3, 9, '#5d5249');
  ART.rect(g, x - 11, y - 11, 22, 6, k);
  ART.rect(g, x - 10, y - 10, 20, 4, '#b3a491');
  ART.rect(g, x - 10, y - 10, 20, 1, '#dccfba');
}
// piedistallo di pietra con l'oggetto che galleggia sopra
function drawPedestal(g, c, t) {
  const x = Math.round(c.x), y = Math.round(c.y);
  const col = itemDef(c.spec.id).col;
  const grow = c.spawnT > 0 ? clamp(1 - c.spawnT / 0.7, 0, 1) : 1;
  const inShop = !!G.room.shop;
  const stone = !inShop && SCENERY.get('prop_piedistallo');
  // altezza dell'oggetto dal piano: segue lo sprite (y - 22 con lo zoccolo disegnato a codice)
  const iy = stone ? y - 1 - Math.round(stone.height * 2 / 3) : y - 22;
  if (inShop) ART.ell(g, x + 1, y + 8, 22, 8, 'rgba(12,4,6,0.6)');
  else ART.shadow(g, x, y + 8, 15);
  if (!c.open && !inShop) {
    g.save();
    g.globalAlpha = (0.2 + 0.08 * Math.sin(t * 3 + c.x)) * grow;
    ART.ell(g, x, iy + 2, 17, 17, col);
    g.globalAlpha *= 0.5;
    ART.ell(g, x, iy + 2, 25, 23, col);
    g.restore();
  }
  if (stone) SCENERY.put(g, stone, x, y + 10);
  else if (!inShop || !itemFx(g, 'fx_espositore', 0, x, y + 10, { ay: 1 })) drawPlinth(g, x, y);
  if (c.open) return;
  if (inShop) {
    // fondo scuro a scalini dietro la merce: stacca dal pavimento qualunque sia il colore
    for (let i = 0; i < 2; i++) {
      const r = i ? 9 : 12, k = i ? 4 : 5;
      g.save(); g.globalAlpha = i ? 0.5 : 0.28;
      ART.rect(g, x - r, y - 22 - r + k, r * 2, (r - k) * 2, '#17101c');
      ART.rect(g, x - r + k, y - 22 - r, (r - k) * 2, r * 2, '#17101c');
      ART.rect(g, x - r + 2, y - 22 - r + 2, r * 2 - 4, r * 2 - 4, '#17101c');
      g.restore();
    }
  }
  if (c.spec.price) drawPriceTag(g, c);
  const bob = Math.round(Math.sin(t * 2.6 + c.x) * 2);
  g.save();
  g.globalAlpha = grow;
  drawUpIcon(g, c.spec.id, x, iy + bob - Math.round((1 - grow) * 10), 1.5);
  g.restore();
  if (Math.floor(t * 3 + c.x) % 4 === 0) ART.star(g, x + 10, iy - 7 + bob, 3, '#fff6d0');
}
// nome e descrizione dell'oggetto quando gli sei accanto
function drawItemCard(g, it) {
  const c = it.ref, def = itemDef(c.spec.id), w = 190;
  const desc = uiWrap(sentence(def.desc), w - 16, 10, 500).slice(0, 3);
  const syn = synHintsFor(c.spec.id, G.player).find(function (h) { return h.ready; });
  // attivabile: come si usa, cosa lasci in cambio, con quali oggetti presi si combina
  const act = DATA.ACTIVES[c.spec.id], own = G.player.act, notes = [];
  if (act) {
    notes.push([T('Tasto destro') + ' · ' + T('si ricarica in') + ' ' + act.rooms + ' ' + T(act.rooms > 1 ? 'stanze' : 'stanza'), '#8fd0e0']);
    const bo = activeBoosts(act.id, G.player);
    if (bo.length) notes.push([uiTruncate(T('Si combina con') + ' ' + bo.map(function (k) { return sentence(itemDef(k).name); }).join(', '), w - 12, 10, 700), '#ffe36a']);
    if (own) notes.push([T('Lasci qui') + ': ' + sentence(itemDef(own.id).name), '#c9b48a']);
  }
  const h = 26 + desc.length * 10 + (syn ? 13 : 0) + (notes.length ? 3 + notes.length * 11 : 0);
  // in bottega la scheda sta di fianco alla bancarella, cosi' il mercante si vede
  const shop = G.room.shop;
  const x = shop ? (c.x < shop.x ? shop.x - 70 - w : shop.x + 70) : clamp(Math.round(c.x - w / 2), A.x0 + 4, A.x1 - w - 4);
  // sopra l'oggetto; se non ci sta, sotto il personaggio
  let y = Math.round(c.y) - 62 - h;
  if (y < A.y0 + 4) y = Math.round(c.y) + 24;
  flatPanel(g, x, y, w, h, def.col);
  ART.uiText(g, sentence(def.name), x + w / 2, y + 7, '#fff0cd', { align: 'center', size: 13, weight: 700 });
  for (let i = 0; i < desc.length; i++) ART.uiText(g, desc[i], x + w / 2, y + 22 + i * 10, '#e0cca4', { align: 'center', size: 10 });
  for (let i = 0; i < notes.length; i++) ART.uiText(g, notes[i][0], x + w / 2, y + 24 + desc.length * 10 + i * 11, notes[i][1], { align: 'center', size: 10, weight: 600 });
  if (syn) ART.uiText(g, T('Sinergia pronta:') + ' ' + sentence(syn.name), x + w / 2, y + 24 + desc.length * 10, '#ffe36a', { align: 'center', size: 10, weight: 700 });
}
function drawChest(g, c, t) {
  if (c.kind === 'item') { drawPedestal(g, c, t); return; }
  const x = Math.round(c.x), y = Math.round(c.y);
  const pal = c.kind === 'gold' ? CHEST_PAL_GOLD : c.kind === 'boss' ? CHEST_PAL_BOSS : CHEST_PAL_WOOD;
  const grow = c.spawnT > 0 ? clamp(1 - c.spawnT / 0.7, 0, 1) : 1;
  const bob = c.spawnT > 0 ? Math.round(Math.sin(t * 22) * 1.5) : 0;
  ART.shadow(g, x, y + 7, 15);
  g.save();
  g.globalAlpha = (0.26 + 0.12 * Math.sin(t * 4 + c.x)) * grow;
  ART.ell(g, x, y - 4 + bob, 22, 17, 'rgb(' + pal.glow + ')');
  g.restore();
  g.save();
  g.globalAlpha = (0.13 + 0.07 * Math.sin(t * 4 + c.x)) * grow;
  ART.ell(g, x, y - 4 + bob, 30, 24, 'rgb(' + pal.glow + ')');
  g.restore();
  if (c.spawnT > 0) {
    g.save(); g.globalAlpha = clamp(1 - c.spawnT / 0.7, 0, 1) * 0.6;
    ART.ell(g, x, y, 20, 16, 'rgb(' + pal.glow + ')');
    g.restore();
  }
  const by = y - 7 + bob;
  const chestId = 'forziere_' + (c.kind === 'gold' ? 'oro' : c.kind === 'boss' ? 'boss' : 'legno') + (c.open ? '_aperto' : '');
  if (SCENERY.has(chestId)) {
    SCENERY.stand(g, chestId, x, y + 9 + bob);
    if (c.open) {
      for (let i = 0; i < 6; i++) { const sx = x - 9 + i * 4 + Math.round(Math.sin(t * 5 + i * 1.7) * 2); const sy = by - 14 - Math.round((Math.sin(t * 3 + i) + 1) * 6); ART.rect(g, sx, sy, i % 2 ? 2 : 1, i % 2 ? 2 : 1, i % 2 ? '#ffe36a' : '#fff6d0'); }
    } else if (Math.floor(t * 3 + c.x) % 5 === 0) ART.star(g, x + 8, by - 6, 3, '#fff6d0');
    return;
  }
  // coperchio
  if (c.open) {
    ART.rect(g, x - 12, by - 10, 24, 8, '#120a08');
    ART.rect(g, x - 11, by - 9, 22, 6, pal.dark);
    ART.rect(g, x - 11, by - 9, 22, 2, pal.base);
    ART.rect(g, x - 11, by - 5, 22, 1, pal.trim);
  } else {
    ART.rect(g, x - 12, by - 4, 24, 5, '#120a08');
    ART.rect(g, x - 11, by - 3, 22, 3, pal.hi);
    ART.rect(g, x - 11, by - 3, 22, 1, pal.trim);
  }
  // corpo
  ART.rect(g, x - 13, by, 26, 16, '#120a08');
  ART.rect(g, x - 12, by + 1, 24, 14, pal.base);
  ART.rect(g, x - 12, by + 1, 24, 3, pal.hi);
  ART.rect(g, x - 12, by + 11, 24, 4, pal.dark);
  ART.rect(g, x - 12, by + 1, 2, 14, pal.dark);
  ART.rect(g, x + 10, by + 1, 2, 14, pal.dark);
  // fascia e serratura
  ART.rect(g, x - 3, by, 6, 15, '#120a08');
  ART.rect(g, x - 2, by, 4, 15, pal.trim);
  ART.rect(g, x - 2, by, 1, 15, '#fff8dc');
  ART.rect(g, x - 2, by + 6, 4, 4, '#120a08');
  ART.rect(g, x - 1, by + 7, 2, 2, pal.trim);
  // borchie
  ART.rect(g, x - 10, by + 2, 2, 2, pal.trim); ART.rect(g, x + 8, by + 2, 2, 2, pal.trim);
  ART.rect(g, x - 10, by + 11, 2, 2, pal.trim); ART.rect(g, x + 8, by + 11, 2, 2, pal.trim);
  if (c.open) {
    ART.ell(g, x, by + 3, 9, 6, '#fff6d0');
    ART.ell(g, x, by + 3, 6, 4, pal.hi);
    ART.ell(g, x, by + 3, 3, 2, '#ffffff');
    for (let i = 0; i < 6; i++) { const sx = x - 9 + i * 4 + Math.round(Math.sin(t * 5 + i * 1.7) * 2); const sy = by - 14 - Math.round((Math.sin(t * 3 + i) + 1) * 6); ART.rect(g, sx, sy, i % 2 ? 2 : 1, i % 2 ? 2 : 1, i % 2 ? '#ffe36a' : '#fff6d0'); }
  } else {
    const sp = Math.floor(t * 3 + c.x) % 5;
    if (sp === 0) { ART.star(g, x + 8, by - 3, 3, '#fff6d0'); }
    if (sp === 2) { ART.rect(g, x - 9, by - 2, 2, 2, '#fff6d0'); }
    ART.rect(g, x - 10, by + 2, 1, 3, 'rgba(255,255,255,0.4)');
  }
}
const CHEST_PAL_GOLD = { base: '#e8a82e', dark: '#8a5a18', hi: '#ffe36a', trim: '#fff3c4', glow: '255,214,96' };
const CHEST_PAL_BOSS = { base: '#a02428', dark: '#521216', hi: '#e04a3c', trim: '#ffd24a', glow: '255,120,80' };
const CHEST_PAL_WOOD = { base: '#b87a3c', dark: '#5e3a1e', hi: '#e0a860', trim: '#ffd24a', glow: '255,214,96' };
const PICKUP_HEART = ['.oo...oo.', 'oXXo.oXXo', 'oXggXoXXo', 'oXgXXXXXo', '.oXXXXXo.', '..oXddo..', '...odo...', '....o....'];
const PICKUP_HEART_LEG = { o: '#1a0c0a', X: '#e23a30', g: '#ffb09a', d: '#a8201f' };
const HEART_PIXELS = [];
for (let ry = 0; ry < PICKUP_HEART.length; ry++) {
  const row = PICKUP_HEART[ry];
  for (let rx = 0; rx < row.length; rx++) {
    const col = PICKUP_HEART_LEG[row[rx]];
    if (col) HEART_PIXELS.push([rx, ry, col]);
  }
}
function drawPickups(g, t) {
  for (let i = 0; i < G.pickups.length; i++) {
    const pk = G.pickups[i];
    const bob = pk.state === 'rest' ? Math.sin(t * 4 + pk.t) * 1.5 : 0;
    ART.shadow(g, pk.x, pk.y + 3, pk.kind === 'coin' ? 4 : 7);
    const y = Math.round(pk.y - 6 - pk.h + bob), x = Math.round(pk.x);
    if (pk.kind === 'coin') {
      if (!itemFx(g, 'fx_dollaro', fxFrame('fx_dollaro', t, pk.t * 5), x, y + 2, { scale: pk.value > 4 ? 1.2 : 0.9 })) ART.ell(g, x, y + 2, 4, 4, '#e2ecf0');
      continue;
    }
    if (pk.kind === 'heart') {
      g.save(); g.globalAlpha = 0.26 + 0.12 * Math.sin(t * 5 + pk.t);
      ART.ell(g, x, y + 1, 13, 12, '#ff6a6a');
      g.restore();
      for (let pi = 0; !SCENERY.centred(g, 'item_cuore', x, y) && pi < HEART_PIXELS.length; pi++) {
        const hp = HEART_PIXELS[pi];
        ART.rect(g, x - 4 + hp[0], y - 4 + hp[1], 1, 1, hp[2]);
      }
      if (pk.state === 'rest') ART.rect(g, x + 7, y - 9 + Math.round(Math.sin(t * 5 + pk.t) * 1.5), 1, 1, '#ffd0d0');
      continue;
    }
    g.save(); g.globalAlpha = 0.26 + 0.1 * Math.sin(t * 5 + pk.t);
    ART.ell(g, x, y + 1, 11, 10, '#8fd0e0');
    g.restore();
    if (SCENERY.centred(g, 'item_munizioni', x, y)) continue;
    ART.rect(g, x - 6, y - 5, 12, 11, '#120a08');
    ART.rect(g, x - 5, y - 4, 10, 9, '#2f6a8c');
    ART.rect(g, x - 5, y - 4, 10, 2, '#5aa8c8');
    ART.rect(g, x - 5, y + 3, 10, 2, '#1e4863');
    ART.rect(g, x - 5, y - 1, 10, 2, '#ffd24a');
    ART.rect(g, x - 3, y - 2, 2, 4, '#fff0a8'); ART.rect(g, x - 1, y - 3, 2, 5, '#fff0a8'); ART.rect(g, x + 1, y - 2, 2, 4, '#fff0a8');
    if (pk.state === 'rest') ART.rect(g, x + 6, y - 9 + Math.round(Math.sin(t * 5 + pk.t) * 1.5), 1, 1, '#eaf8fc');
  }
}

// ripassa il tracciato corrente con un bordo scuro sotto il colore: si legge sul legno
function hazardStroke(g) {
  const col = g.strokeStyle, lw = g.lineWidth;
  g.strokeStyle = '#140604'; g.lineWidth = lw + 2; g.stroke();
  g.strokeStyle = col; g.lineWidth = lw; g.stroke();
}
function drawTelegraphLine(g, x0, y0, ang, len, col, t, width) {
  g.save();
  g.globalAlpha = 0.75 + 0.2 * Math.sin(t * 18);
  g.strokeStyle = col; g.lineWidth = width || 1;
  g.setLineDash([5, 5]); g.lineDashOffset = -((t * 40) % 10);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); hazardStroke(g);
  g.restore();
}
function drawTelegraphs(g, t) {
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i];
    if (e.dead || e.state === 'spawn' || e.state === 'idle' || e.state === 'enter') continue;
    if (!enemyVisible(e)) continue;
    if (e.ai === 'cecchino' && (e.state === 'aim' || e.state === 'burst')) {
      const cdef = CFG.enemy[e.type] || CFG.enemy.cecchino;
      const mx = e.x + Math.cos(e.aim) * cdef.muzzleDist, my = e.y - 4 + Math.sin(e.aim) * cdef.muzzleDist;
      const len = Math.max(0, (e.laserEnd || 520) - cdef.muzzleDist);
      const k = e.state === 'burst' ? 0.95 : 1 - clamp(e.stateT / cdef.aimTime, 0, 1);
      g.save();
      g.globalAlpha = 0.45 + 0.5 * k;
      g.strokeStyle = '#ff4a3a'; g.lineWidth = 1 + (k > 0.7 ? 1 : 0);
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + Math.cos(e.aim) * len, my + Math.sin(e.aim) * len); hazardStroke(g);
      g.setLineDash([]);
      g.restore();
      ART.rect(g, Math.round(mx + Math.cos(e.aim) * len) - 2, Math.round(my + Math.sin(e.aim) * len) - 2, 4, 4, '#ff4a3a');
    } else if (e.type === 'melee' && e.state === 'windup') {
      const md = CFG.enemy.melee;
      if (e.dash) {
        drawTelegraphLine(g, e.x, e.y, e.aim, md.slashReach + md.dashSpeed * md.dashTime * 0.85, '#ff4a3a', t, 3);
        g.save(); g.globalAlpha = 0.13 + 0.12 * Math.sin(t * 26); ART.ell(g, e.x, e.y, 19, 15, '#ff7a4a'); g.restore();
      } else drawTelegraphLine(g, e.x, e.y, e.aim, md.slashReach, '#ff9a6a', t, 2);
    } else if (e.type === 'caricatore' && (e.state === 'windup' || e.state === 'charge')) {
      drawTelegraphLine(g, e.x, e.y, e.lockAng, e.state === 'windup' ? 130 : 80, '#ff7a4a', t, 3);
      if (e.state === 'windup') { g.save(); g.globalAlpha = 0.12 + 0.12 * Math.sin(t * 26); ART.ell(g, e.x, e.y, 20, 16, '#ff7a4a'); g.restore(); }
    } else if (e.type === 'cavaliere' && (e.state === 'windup' || e.state === 'charge')) {
      drawTelegraphLine(g, e.x, e.y, e.lockAng, e.state === 'windup' ? 150 : 90, '#ff7a4a', t, 3);
      if (e.state === 'windup') { g.save(); g.globalAlpha = 0.12 + 0.12 * Math.sin(t * 26); ART.ell(g, e.x, e.y, 24, 18, '#ff7a4a'); g.restore(); }
    } else if (e.type === 'scudiero' && e.state === 'windup') {
      drawTelegraphLine(g, e.x, e.y, e.aim, CFG.enemy.scudiero.bashReach, '#ffd24a', t, 2);
    } else if (e.type === 'piromane' && e.state === 'throw') {
      g.save(); g.globalAlpha = 0.18 + 0.12 * Math.sin(t * 24); ART.ell(g, e.x, e.y, 22, 18, '#ff9a4a'); g.restore();
    } else if (e.ai === 'cane' && e.state === 'windup') {
      drawTelegraphLine(g, e.x, e.y, e.lockAng, e.type === 'lupo' ? 62 : 56, '#ff9a6a', t, 2);
    } else if (e.type === 'dinamitardo' && e.state === 'throw') {
      g.save(); g.globalAlpha = 0.18 + 0.12 * Math.sin(t * 24); ART.ell(g, e.x, e.y, 22, 18, '#ffd24a'); g.restore();
    } else if (e.type === 'boss') {
      if (e.bp === 'fan') {
        const n = bossFanCount(e);
        for (let k = 0; k < n; k++) { const a = e.aim + (n > 1 ? (k / (n - 1) - 0.5) * 0.56 : 0); drawTelegraphLine(g, e.x, e.y - 4, a, 150, '#ff7a4a', t, 1.5); }
      } else if (e.bp === 'ring') {
        const k = clamp(1 - e.bpT / 0.55, 0, 1);
        g.save(); g.globalAlpha = 0.75 + 0.2 * Math.sin(t * 20); g.strokeStyle = '#ff7a4a'; g.lineWidth = 2; g.setLineDash([6, 6]); g.lineDashOffset = -((t * 30) % 12);
        g.beginPath(); g.arc(e.x, e.y, 26 + 16 * Math.sin(clamp(k, 0, 1) * Math.PI), 0, TAU); hazardStroke(g); g.setLineDash([]); g.restore();
      } else if (e.bp === 'bombs') {
        g.save(); g.globalAlpha = 0.16 + 0.14 * Math.sin(t * 22); ART.ell(g, e.x, e.y, 30, 22, '#ff7a4a'); g.restore();
      } else if (e.bp === 'charge' || e.bp === 'bcharge') {
        drawTelegraphLine(g, e.x, e.y, e.lockAng, 150, '#ff4a3a', t, 4);
        if (e.bp === 'charge') { g.save(); g.globalAlpha = 0.14 + 0.12 * Math.sin(t * 26); ART.ell(g, e.x, e.y, 26, 20, '#ff7a4a'); g.restore(); }
      } else if (e.bp === 'spiral') {
        g.save(); g.globalAlpha = 0.1 + 0.06 * Math.sin(t * 16); ART.ell(g, e.x, e.y, 30, 24, '#ff4a3a'); g.restore();
      } else if (e.bp === 'blink') {
        const k = 1 - clamp(e.bpT / 0.62, 0, 1);
        g.save(); g.globalAlpha = 0.3 + 0.3 * Math.sin(t * 26); g.strokeStyle = '#c9a0e0'; g.lineWidth = 2;
        g.beginPath(); g.arc(e.x, e.y, 18 + k * 46, 0, TAU); hazardStroke(g); g.restore();
      } else if (e.bp === 'summon') {
        g.save(); g.globalAlpha = 0.16 + 0.14 * Math.sin(t * 22); ART.ell(g, e.x, e.y, 34, 24, '#ffd24a'); g.restore();
      } else if (e.bp === 'trans') {
        const k = 1 - clamp(e.transT / 1.35, 0, 1);
        g.save(); g.globalAlpha = 0.35 + 0.3 * Math.sin(t * 24); g.strokeStyle = '#ffd24a'; g.lineWidth = 2;
        g.beginPath(); g.arc(e.x, e.y, 20 + k * 70, 0, TAU); hazardStroke(g); g.restore();
      }
    }
  }
  for (let i = 0; i < G.bombs.length; i++) {
    const b = G.bombs[i];
    const k = clamp(b.t / b.T, 0, 1);
    g.save();
    const tcol = b.kind === 'molotov' ? '#ffb04a' : '#ff7a4a';
    g.globalAlpha = 0.75 + 0.2 * Math.sin(t * 22);
    g.strokeStyle = tcol; g.lineWidth = 2; g.setLineDash([4, 4]); g.lineDashOffset = -((t * 30) % 8);
    g.beginPath(); g.arc(b.tx, b.ty, b.r * (0.55 + 0.45 * k), 0, TAU); hazardStroke(g);
    g.setLineDash([]);
    g.globalAlpha = 0.1 + 0.18 * k;
    ART.ell(g, b.tx, b.ty, b.r * (0.55 + 0.45 * k), b.r * (0.55 + 0.45 * k) * 0.8, tcol);
    g.restore();
  }
}

function drawAim(g, t) {
  const p = G.player; if (!p || p.dead || curDef(p).melee) return;
  const ax = Math.cos(p.aim), ay = Math.sin(p.aim);
  // dalla canna fino al mirino
  const sx = p.x + ax * 12, sy = p.y - 17.8 + ay * 12;
  const dx = mouse.x + view.x - sx, dy = mouse.y + view.y - sy, ang = Math.atan2(dy, dx);
  const dist = Math.hypot(dx, dy), len = rayEnd(sx, sy, ang, dist, 1.5, 1);
  const col = p.active === 'secondary' ? '#ffd98a' : '#f6ecd0';
  if (len < 14) return;
  const cx = Math.cos(ang), cy = Math.sin(ang), end = Math.min(len - 2, dist - 8);
  // puntini sul pixel del canvas, che scorrono in avanti: tenui vicino all'eroe, pieni verso il reticolo
  const snap = (v) => Math.round(v * 3) / 3;
  g.save();
  for (let d = 4 + (t * 14) % 6; d < end; d += 6) {
    g.globalAlpha = 0.3 + 0.6 * (d / end);
    ART.rect(g, snap(sx + cx * d - 0.5), snap(sy + cy * d - 0.5), 1, 1, col);
  }
  // colpo fermato da un ostacolo: un punto piu' grosso dove arriva
  if (len < dist) {
    g.globalAlpha = 0.85;
    ART.rect(g, snap(sx + cx * (len - 2) - 1), snap(sy + cy * (len - 2) - 1), 2, 2, col);
  }
  g.restore();
}

// sprite dell'ombra della capriola: si disegna una volta per direzione e si riusa per tutte le scie
const ghostSpriteCache = {};
function ghostSprite(aim) {
  // quantizza la direzione: la scia non ha bisogno di un canvas per ogni angolo
  const q = Math.round(aim * 50) / 50;
  const key = q.toFixed(2);
  let e = ghostSpriteCache[key];
  if (e) return e;
  const k = HERO_S * ART.RS;
  const size = Math.ceil(SPR.S * k / 2) * 2;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const og = c.getContext('2d');
  og.imageSmoothingEnabled = false;
  og.setTransform(k, 0, 0, k, size / 2, size / 2);
  const prev = ART.setSnap(k);
  try {
    ART.drawGunslinger(og, { aim: q, moving: false, moveAng: q, walk: 0, recoil: 0, arm: null, bowler: false, flaps: false, hero: true, t: 0 }, ART.GHOST_PAL);
  } finally { ART.setSnap(prev); }
  e = { c: c, d: size / ART.RS };
  const keys = Object.keys(ghostSpriteCache);
  if (keys.length >= 24) delete ghostSpriteCache[keys[0]];
  ghostSpriteCache[key] = e;
  return e;
}
function drawGroundFx(g, t) {
  for (let i = 0; i < G.casings.length; i++) {
    const c = G.casings[i];
    itemFx(g, 'fx_bossolo', Math.round(c.ang / (Math.PI / 4)), Math.round(c.x), Math.round(c.y - c.h));
  }
  g.globalAlpha = 1;
  for (let i = 0; i < G.air.length; i++) {
    const q = G.air[i];
    const a = clamp(q.life / q.max, 0, 1);
    if (q.kind === 'leaf') {
      g.globalAlpha = Math.min(0.85, a * 1.5);
      ART.rect(g, Math.round(q.x), Math.round(q.y), Math.round(q.r), Math.round(q.r * 0.8), q.col);
    } else {
      // folata: qualche granello in fila invece di una riga piena
      g.globalAlpha = 0.4 * Math.sin(a * Math.PI);
      for (let j = 0; j < 4; j++) ART.rect(g, Math.round(q.x - q.len / 2 + j * q.len / 4), Math.round(q.y + (j % 2) * 2), 2, 1, 'rgb(' + q.col + ')');
    }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < G.ghosts.length; i++) {
    const gh = G.ghosts[i];
    const a = clamp(gh.life / gh.max, 0, 1);
    g.save();
    g.globalAlpha = a * (0.14 + 0.34 * a);
    g.translate(Math.round(gh.x), Math.round(gh.y));
    if (gh.roll && SCENERY.roll(g, gh.moveAng, gh.k, null, ART.GHOST_PAL.cloth)) { g.restore(); continue; }
    if (gh.roll) {
      g.translate(0, -ROLL_TUCK_HOP * gh.tuck);
      g.rotate(gh.spin);
      const sc = (1 - ROLL_TUCK_BALL * gh.tuck) * (0.93 + 0.07 * a);
      if (sc !== 1) g.scale(sc, sc);
    }
    const gs = ghostSprite(gh.roll ? gh.moveAng : gh.aim);
    g.drawImage(gs.c, -gs.d / 2, -gs.d / 2, gs.d, gs.d);
    g.restore();
  }
}
function drawSpun(g, id, x, y, ang) {
  if (!SCENERY.has(id)) return false;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  SCENERY.centred(g, id, 0, 0);
  g.restore();
  return true;
}
function drawTumble(g, t) {
  const tw = G.tumble; if (!tw) return;
  ART.shadow(g, tw.x, tw.y + 8, 9);
  if (drawSpun(g, 'item_rotolante', Math.round(tw.x), Math.round(tw.y - 4), (tw.ph * Math.PI) / 2)) return;
  const f = ((Math.floor(tw.ph) % 4) + 4) % 4;
  g.drawImage(ART.tumble[f], 0, 0, 22 * ART.RS, 22 * ART.RS, Math.round(tw.x) - 11, Math.round(tw.y - 4) - 11, 22, 22);
}

// scia del fendente: la mezzaluna segue la lama e si sfilaccia; il giro completo ha il suo foglio
function drawBlade(g, p) {
  const bl = p.blade; if (!bl || bl.t <= 0) return;
  const id = bl.full ? 'fx_giro' : 'fx_fendente', n = lifeFrame(id, 1 - bl.t / BLADE.time);
  const sweep = function (ang) {
    g.save();
    g.translate(Math.round(p.x), Math.round(p.y - 6)); g.rotate(ang); g.scale(1, bl.side);
    itemFx(g, id, n, 0, 0, { ax: bl.full ? 0.5 : 0, scale: bl.reach / 52 });
    g.restore();
  };
  sweep(bl.ang);
  if (bl.back && !bl.full) sweep(bl.ang + Math.PI);
}
function drawPlayer(g, t) {
  const p = G.player; if (!p) return;
  const x = Math.round(p.x), y = Math.round(p.y);
  if (p.dead) {
    // l'ombra segue il corpo che cade all'indietro
    const slide = Math.min(1, G.deathT / 0.5) * 34 * (Math.cos(p.aim) < 0 ? 1 : -1);
    ART.shadow(g, x + slide, y + 8, 15);
    const fall = (typeof SAVE === 'undefined' || !SAVE.skin || SAVE.skin === 'classico') && SCENERY.get('eroe_a_morte');
    if (fall) {
      // caduta a fotogrammi: piedi a (116, 82) in un riquadro 164x92, specchiata se guardava a sinistra
      const u = 2 / 3, i = Math.min(9, Math.floor(G.deathT * 10));
      g.save(); g.imageSmoothingEnabled = false;
      g.translate(x, y);
      if (Math.cos(p.aim) < 0) g.scale(-1, 1);
      g.drawImage(fall, i * 164, 0, 164, 92, -116 * u, 8 * HERO_S - 82 * u, 164 * u, 92 * u);
      g.restore();
      return;
    }
    g.save(); g.globalAlpha = 0.85;
    g.translate(x, y);
    drawScaled(g, HERO_S, function (o) { ART.drawGunslinger(o, { aim: p.aim, moving: false, moveAng: 0, walk: 0, recoil: 0, arm: null, bowler: false, flaps: false, hero: true, t: 0 }, heroSet().pal); });
    g.restore();
    return;
  }
  const rolling = p.rollT > 0;
  const tuck = rolling ? rollTuck(p) : 0;
  ART.shadow(g, x, y + 7, 11 - 2 * tuck);
  if (rolling) {
    // scia di polvere dietro la capriola
    const k = 1 - clamp(p.rollT / CFG.player.rollTime, 0, 1);
    g.save(); g.globalAlpha = 0.34 * (1 - k * 0.5);
    ART.ell(g, x - p.rollDX * (8 + k * 16), y + 4 - p.rollDY * (6 + k * 10), 11, 5, '#ffe4a8');
    g.globalAlpha = 0.22 * (1 - k * 0.5);
    ART.ell(g, x - p.rollDX * (4 + k * 9), y + 2 - p.rollDY * (3 + k * 6), 7, 3.5, '#fff2cf');
    g.restore();
  }
  g.save();
  g.translate(x, y);
  if (rolling) {
    const spin = rollSpin(p);
    // scia calda del giro: puntini che inseguono il corpo nella direzione della rotazione
    const dir = p.rollSign, cy = -ROLL_TUCK_HOP * tuck;
    // scia calda del giro: trattini tangenti che rincorrono il bordo del corpo nella direzione della rotazione
    const R = 16.5 - 4.0 * tuck;
    // coi fotogrammi disegnati l'arco sembrava un difetto: resta solo per il disegno a codice
    for (let i = 0; !SCENERY.hasRoll() && i < 6; i++) {
      const fade = 1 - i / 6;
      const a1 = spin - dir * (0.24 + i * 0.22), a0 = a1 - dir * (0.20 + 0.10 * fade);
      g.globalAlpha = 0.6 * tuck * fade;
      ART.line(g,
        Math.cos(a0) * R, cy + Math.sin(a0) * R * 0.92,
        Math.cos(a1) * R, cy + Math.sin(a1) * R * 0.92,
        i < 2 ? '#fff3d0' : '#ffcf7a', 1.7 * fade + 0.5);
    }
    g.globalAlpha = 1;
    // con i fotogrammi disegnati il giro e' gia' nelle pose; altrimenti si ruota il disegno a codice
    if (!SCENERY.roll(g, p.rollAng, 1 - clamp(p.rollT / CFG.player.rollTime, 0, 1), function (face, i) { drawGear(g, GEAR_ROLL[face][i], 1.5); })) {
      // capriola: il corpo si accuccia in una palla, salta e compie un giro completo nella direzione del tuffo
      const ball = 1 - ROLL_TUCK_BALL * tuck;
      g.translate(0, cy);
      g.rotate(spin);
      g.scale(ball, ball);
      drawScaled(g, HERO_S, function (o) { ART.drawGunslinger(o, { aim: p.rollAng, moving: false, moveAng: p.rollAng, walk: 0, recoil: 0, arm: null, bowler: false, flaps: false, hero: true, tuck: tuck, t: t }, heroSet().pal); });
      if (p.hitFlash > 0.02) {
        g.globalAlpha = clamp(p.hitFlash, 0, 1) * 0.7;
        drawScaled(g, HERO_S, function (o) { ART.drawGunslinger(o, { aim: p.rollAng, moving: false, moveAng: p.rollAng, walk: 0, recoil: 0, arm: null, bowler: false, flaps: false, hero: true, tuck: tuck, t: t }, flashPal(heroSet().pal)); });
      }
    }
  } else {
    // coi fotogrammi disegnati niente deformazioni: rialzarsi, colpo e passo sono gia' nelle pose
    const drawn = SCENERY.hasRoll();
    if (!drawn && p.rollRecT > 0) {
      const rk = clamp(p.rollRecT / CFG.player.rollRecover, 0, 1);
      g.scale(1 + 0.04 * rk, 1 - 0.10 * rk);
    }
    if (!drawn) procTransform(g, {
      t: t, phase: 0.4, moving: p.moving, walk: p.walk || 0,
      attack: clamp((p.recoil || 0) / 4.5, 0, 1), hit: p.hitFlash || 0, kx: p.kx || 0, ky: p.ky || 0
    });
    const body = (pal) => drawScaled(g, HERO_S, function (o) { ART.drawGunslinger(o, { aim: p.aim, moving: p.moving, moveAng: p.moveAng, walk: p.walk, recoil: p.recoil, arm: heroSet().arm, swing: p.active === 'primary' ? bladeSwing(p) : 0, bowler: false, flaps: false, hero: true, gear: true, t: t }, pal); });
    // invulnerabile dopo un colpo: contorno chiaro che pulsa, l'eroe resta pieno
    if (p.iframe > 0 && p.hurtGlow) {
      g.save(); g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 16);
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.translate(ox, oy); body(flashPal(heroSet().pal)); g.translate(-ox, -oy); }
      g.restore();
    }
    body(heroSet().pal);
    if (p.hitFlash > 0.02) {
      g.globalAlpha = clamp(p.hitFlash, 0, 1) * 0.7;
      body(flashPal(heroSet().pal));
    }
  }
  g.restore();
  drawBlade(g, p);
  // lampo alla bocca della pistola, breve e leggibile
  if (p.muzzleT > 0) {
    const big = p.muzzleS > 1, id = big ? 'fx_lampo_g' : 'fx_lampo', tip = gunTip(p, p.muzzleA);
    itemFx(g, id, lifeFrame(id, 1 - p.muzzleT / 0.07), tip.x, tip.y, { rot: p.muzzleA, ax: big ? 0.05 : 0.08 });
  }
  // anello "schivata pronta" dopo un colpo andato a segno
  if (p.canDodge && p.rollCD <= 0) {
    g.save(); g.globalAlpha = 0.35 + 0.2 * Math.sin(t * 8);
    ART.rect(g, x - 12, y + 11, 3, 1, '#ffe36a'); ART.rect(g, x + 10, y + 11, 3, 1, '#ffe36a');
    g.restore();
  }
}

// disegno scritto a pixel (una lettera = un pixel), preparato una volta su un canvas suo
const pixelCache = new Map();
function pixelSprite(rows, pal) {
  let c = pixelCache.get(pal);
  if (c) return c;
  c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
  const o = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) { o.fillStyle = pal[ch]; o.fillRect(x, y, 1, 1); } }));
  pixelCache.set(pal, c);
  return c;
}
// disegno centrato in (x, y), un pixel = 2 del canvas
function putPixels(g, img, x, y) {
  const w = img.width * 2 / 3, h = img.height * 2 / 3;
  g.save(); g.imageSmoothingEnabled = false;
  g.drawImage(img, Math.round((x - w / 2) * 3) / 3, Math.round((y - h / 2) * 3) / 3, w, h);
  g.restore();
}
// cartuccia in piedi: punta dorata, bossolo d'ottone, fondello piu' scuro; la tavolozza dice lo stato
const CARTRIDGE = ['..k..', '.kTk.', 'kTTtk', 'kTTtk', 'kkkkk', 'kHBDk', 'kHBDk', 'kHBDk', 'kRRRk', 'kkkkk'];
const CARTRIDGE_PAL = {
  full: { k: '#2a1a12', T: '#ffe08a', t: '#d9a536', H: '#eeb96a', B: '#c07c38', D: '#8a5226', R: '#6b3d1e' },
  load: { k: '#2a1a12', T: '#fffbe0', t: '#ffe08a', H: '#ffe0a0', B: '#eeb96a', D: '#c07c38', R: '#8a5226' },
  flash: { k: '#2a1a12', T: '#ffffff', t: '#fff6d0', H: '#fffbe0', B: '#ffe9b0', D: '#ffd24a', R: '#d9a536' },
  empty: { k: '#2a1a12', T: '#4a3628', t: '#3e2c20', H: '#4a3628', B: '#3e2c20', D: '#35241a', R: '#2f2017' },
};
// marker dei banditi elite: stella da sceriffo in ottone
const ELITE_STAR = ['.....k.....', '....khk....', '....khk....', 'kkkkhhgkkkk', 'khhhhggggok', '.kggggggok.', '..kggggok..', '..kgggggk..', '.kggkkkook.', '.kkk...kkk.'];
const ELITE_PAL = { k: '#2a1a12', h: '#ffe9a0', g: '#e0a93a', o: '#a8702a' };
// altezza della stella sopra il centro del nemico: piu' su del cappello
const ELITE_LIFT = { caricatore: 40, cavaliere: 52, cane: 22, lupo: 24 };

// colpi rimasti nel tamburo, in arco sotto il personaggio
function chamberPipState(p) {
  const rdef = primDef(p), pri = p.wep.primary;
  const filled = clamp(pri.mag, 0, rdef.mag), reloading = !!pri.reloading;
  let k = 0;
  if (reloading) k = 1 - clamp(pri.reloadT / (rdef.reloadTime * modReload(p)), 0, 1);
  return { filled: filled, reloading: reloading, k: k, max: rdef.mag };
}
function drawChamberPips(g, t) {
  const p = G.player; if (!p || p.dead || primDef(p).melee) return;
  if (G.state !== 'playing' && G.state !== 'transitionIn') return;
  const st = chamberPipState(p), n = st.max, rad = 30;
  if (!st.reloading && st.filled >= n) return;
  const active = p.active === 'primary';
  const blink = G.emptyFlash > 0 && Math.floor(t * 22) % 2 === 0;
  const prog = st.reloading ? st.k * (n - st.filled) : 0;
  g.save();
  g.globalAlpha = active ? 1 : 0.6;
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.24;
    const x = Math.round(p.x + Math.cos(a) * rad), y = Math.round(p.y + 1 + Math.sin(a) * rad * 0.55);
    let on = i < st.filled, glow = false;
    if (st.reloading) {
      if (i >= st.filled && i < st.filled + Math.floor(prog + 0.0001)) on = true;
      glow = i >= st.filled && i < st.filled + Math.ceil(prog);
    }
    const kind = blink ? (on ? 'flash' : 'load') : on ? (glow ? 'load' : 'full') : 'empty';
    g.globalAlpha = (active ? 1 : 0.6) * (kind === 'empty' ? 0.6 : 1);
    putPixels(g, pixelSprite(CARTRIDGE, CARTRIDGE_PAL[kind]), x, y);
  }
  g.restore();
}

function drawEntity(g, e, t) {
  const x = Math.round(e.x), y = Math.round(e.y);
  // fuori camera: niente disegno (le stanze grandi scorrono con la camera)
  if (x < view.x - 64 || x > view.x + W + 64 || y < view.y - 64 || y > view.y + H + 64) return;
  if (e.dead) {
    const dt0 = e.deadT || 0;
    // cadute a fotogrammi (piedi a 69, 82 in un riquadro 164x92); bandito, spadaccino e piromane finiscono di faccia, gli altri di schiena
    const boss = e.type === 'boss' && ART.animatedBoss(bossCfg(e).id) && bossCfg(e).id;
    const fall = boss ? SCENERY.get(boss + '_a_morte') : ART.FRAMED[e.type] && SCENERY.get(ART.FRAMED[e.type] + (e.type === 'scudiero' && ART.shieldBroken(e) ? '_a_morte_n' : '_a_morte'));
    if (fall) {
      const f = FALLS[boss || e.type] || FALLS.uomo, i = Math.min(9, Math.floor(dt0 / 0.065)), q = 1 - Math.pow(1 - clamp(dt0 / 0.28, 0, 1), 2), sd = Math.cos(e.aim) < 0 ? -1 : 1;
      const lie = clamp((dt0 - 0.2) / 0.2, 0, 1);
      g.save(); g.imageSmoothingEnabled = false;
      // il cavallo senza uomo scappa nella direzione in cui guardava: solo scena
      const horse = e.type === 'cavaliere' && SCENERY.get('cavaliere_a_sciolto_lato');
      if (horse && dt0 < 1) {
        const run = 40 * dt0 + 250 * dt0 * dt0, hu = 0.5;
        g.save(); g.globalAlpha = clamp((1 - dt0) / 0.4, 0, 1);
        g.translate(x + sd * run, y); g.scale(sd, 1);
        ART.shadow(g, 0, 7, 22);
        g.drawImage(horse, Math.floor(dt0 * 20) % 8 * 184, 0, 184, 176, -92 * hu, f.feet - 162 * hu, 184 * hu, 176 * hu);
        g.restore();
      }
      g.globalAlpha = boss ? 1 : clamp(1 - (dt0 - 0.9) / 0.35, 0, 1);
      g.translate(x + Math.cos(e.killAng || 0) * 18 * q, y + Math.sin(e.killAng || 0) * 10 * q);
      g.scale(sd, 1);
      ART.shadow(g, (FACE_DOWN[e.type] ? 14 : f.shift) * lie, 7, f.rx + 9 * lie, f.ry);
      g.drawImage(fall, i * f.w, 0, f.w, f.h, -f.x * f.u, f.feet - f.y * f.u, f.w * f.u, f.h * f.u);
      g.restore();
      return;
    }
    // il cane ha la morte disegnata: niente rotazione, e resta visibile un po' di piu'
    const drawn = e.type === 'cane';
    const k = e.type === 'boss' ? 1 : clamp(1 - (dt0 - (drawn ? 0.55 : 0.42)) / (drawn ? 0.3 : 0.43), 0, 1);
    const f = clamp(dt0 / 0.2, 0, 1);
    g.save(); g.globalAlpha = k;
    g.translate(x, y);
    // il nemico viene sbalzato nella direzione del colpo
    if (e.type !== 'boss') {
      const q = 1 - Math.pow(1 - clamp(dt0 / 0.28, 0, 1), 2);
      g.translate(Math.cos(e.killAng || 0) * 18 * q, Math.sin(e.killAng || 0) * 10 * q);
    }
    // rimbalzo elastico alla caduta: due piccoli salti che si spengono in fretta
    if (!drawn && dt0 < 0.5) g.translate(0, -Math.abs(Math.sin(dt0 * Math.PI * 2 / 0.24)) * 5.5 * (1 - dt0 / 0.5));
    if (e.type !== 'boss' && !drawn) { g.rotate((e.fallDir || 1) * f * 1.35); g.translate(0, f * 3); }
    const aim = e.aim;
    if (e.ai === 'cane') drawScaled(g, 1.3, function (o) { ART.drawDog(o, { corpse: true, corpseT: dt0, aim: aim, moving: false, walk: 0, t: e.t, mad: false }, e.type === 'lupo' ? ART.WOLF_PAL : ART.DOG_PAL); });
    else if (e.type === 'caricatore') drawScaled(g, 1.4, function (o) { ART.drawBrute(o, { anim: true, corpse: true, corpseT: dt0, aim: aim, moving: false, walk: 0, windup: false }, ART.BRUTE_PAL); });
    else if (e.type === 'boss') {
      const bc = bossCfg(e);
      if (bc.sprite === 'brute') drawScaled(g, 1.5, function (o) { ART.drawBrute(o, { anim: true, corpse: true, corpseT: dt0, aim: aim, moving: false, walk: 0, windup: false }, ART.TORO_PAL); });
      else { const bs = ART.BOSS_SETS[bc.id] || ART.BOSS_SET; drawScaled(g, 1.55, function (o) { ART.drawGunslinger(o, { anim: true, corpse: true, corpseT: dt0, aim: aim, moving: false, moveAng: 0, walk: 0, recoil: 0, arm: bs.arm, bowler: false, flaps: true, t: e.t }, bs.pal); }); }
    }
    else if (e.type === 'cavaliere') {
      const set = ART.BANDIT_SETS[e.type][e.variant % ART.BANDIT_SETS[e.type].length];
      drawScaled(g, FOE_S, function (o) { ART.drawRider(o, { aim: aim, moving: false, walk: 0, t: e.t }, set.pal, CAVALLO_PAL); });
    }
    else {
      const set = ART.BANDIT_SETS[e.type][e.variant % ART.BANDIT_SETS[e.type].length];
      const st = ART.BANDIT_DEFS[e.type].style;
      drawScaled(g, FOE_S, function (o) { ART.drawGunslinger(o, { aim: aim, moving: false, moveAng: 0, walk: 0, recoil: 0, arm: null, bowler: st.bowler, flaps: st.flaps, t: e.t, anim: true, corpse: true, corpseT: dt0 }, set.pal); });
    }
    g.restore();
    return;
  }
  ART.shadow(g, x, y + 7, e.r + 4, Math.max(5, e.r * 0.7));
  // anello a terra: legge subito il nemico
  {
    const ringCol = e.type === 'boss' ? (e.phase === 1 ? '#ffd24a' : e.phase === 2 ? '#ff8a3c' : '#ff5a4a') : (e.ally ? '#7fe07a' : e.elite ? '#ffd24a' : '#e0433f');
    g.save(); g.globalAlpha = (e.state === 'spawn' ? 0.25 : 0.7);
    g.strokeStyle = ringCol; g.lineWidth = 1;
    g.beginPath(); g.ellipse(x, y + 7, e.r + 4, (e.r + 4) * 0.42, 0, 0, TAU); g.stroke();
    g.restore();
  }
  const sp = e.state === 'spawn' ? clamp(1 - e.stateT / ((CFG.enemy[e.type] && CFG.enemy[e.type].spawnTime) || 0.4), 0, 1) : 1;
  g.save();
  if (sp < 1) g.globalAlpha = 0.3 + 0.7 * sp;
  if (e.elite) {
    g.save(); g.globalAlpha = (sp < 1 ? sp : 1) * (0.16 + 0.07 * Math.sin(t * 6));
    ART.ell(g, x, y + 1, e.r + 6, (e.r + 6) * 0.6, '#ffd24a');
    g.restore();
  }
  g.translate(x, y);
  // i nemici entrano in scena cadendo dall'alto
  if (e.type !== 'boss' && sp < 1) g.translate(0, -(1 - sp) * (1 - sp) * 26);
  entityProc(g, e, t);
  // tinta calda pulsante durante il caricamento: si legge prima dello scatto o dello sparo
  const warmA = windupGlow(e) * 0.42 * (0.72 + 0.28 * Math.sin(t * 24 + (e.variant || 0)));
  if (e.ai === 'cane') {
    const dp = e.type === 'lupo' ? ART.WOLF_PAL : ART.DOG_PAL;
    drawScaled(g, 1.3, function (o) { ART.drawDog(o, { foe: e, moveAng: e.moveAng, hit: e.flash > 0.45, aim: e.aim, moving: e.moving, walk: e.walk, t: e.t, mad: e.state === 'windup' || e.state === 'pounce', state: e.state }, dp); });
    if (warmA > 0.03) {
      g.save(); g.globalAlpha = warmA;
      drawScaled(g, 1.3, function (o) { ART.drawDog(o, { foe: e, moveAng: e.moveAng, hit: e.flash > 0.45, aim: e.aim, moving: e.moving, walk: e.walk, t: e.t, mad: true, state: e.state }, warmPal(dp)); });
      g.restore();
    }
    if (e.flash > 0.05) {
      g.save(); g.globalAlpha = clamp(e.flash, 0, 1) * 0.75;
      drawScaled(g, 1.3, function (o) { ART.drawDog(o, { foe: e, moveAng: e.moveAng, hit: e.flash > 0.45, aim: e.aim, moving: e.moving, walk: e.walk, t: e.t, mad: false }, flashPal(dp)); });
      g.restore();
    }
  } else if (e.type === 'caricatore') {
    const cwk = e.state === 'windup' ? clamp(1 - e.stateT / (CFG.enemy.caricatore.windup || 0.56), 0, 1) : 1;
    drawScaled(g, 1.4, function (o) { ART.drawBrute(o, { anim: true, t: e.t, foe: e, moveAng: e.moveAng, aim: e.aim, moving: e.moving, walk: e.walk, windup: e.state === 'windup' || e.state === 'charge', windupK: cwk }, ART.BRUTE_PAL); });
    if (warmA > 0.03) {
      g.save(); g.globalAlpha = warmA;
      drawScaled(g, 1.4, function (o) { ART.drawBrute(o, { anim: true, t: e.t, foe: e, moveAng: e.moveAng, aim: e.aim, moving: e.moving, walk: e.walk, windup: true, windupK: cwk }, warmPal(ART.BRUTE_PAL)); });
      g.restore();
    }
    if (e.flash > 0.05) {
      g.save(); g.globalAlpha = clamp(e.flash, 0, 1) * 0.75;
      drawScaled(g, 1.4, function (o) { ART.drawBrute(o, { anim: true, t: e.t, foe: e, moveAng: e.moveAng, aim: e.aim, moving: e.moving, walk: e.walk, windup: false }, flashPal(ART.BRUTE_PAL)); });
      g.restore();
    }
    if (e.state === 'stunned') {
      drawStunned(g, t, -38);
    }
  } else if (e.type === 'boss') {
    // aura di fase
    const auraCol = e.phase === 1 ? '255,210,74' : e.phase === 2 ? '255,140,60' : '255,80,70';
    g.save(); g.globalAlpha = 0.2 + 0.1 * Math.sin(t * 5);
    ART.ell(g, 0, 3, e.r + 9 + Math.sin(t * 6) * 1.5, (e.r + 9) * 0.6, 'rgb(' + auraCol + ')');
    g.restore();
    const bcv = bossCfg(e);
    if (bcv.sprite === 'brute' && !ART.animatedBoss(bcv.id)) {
      const twk = e.bp === 'charge' ? clamp(1 - (e.bpT || 0) / 0.62, 0, 1) : 1;
      drawScaled(g, 1.5, function (o) { ART.drawBrute(o, { anim: true, t: e.t, aim: e.aim, moving: e.moving, walk: e.walk, windup: e.bp === 'charge' || e.bp === 'bcharge', windupK: twk, chargeFrame: toroFrame(e), lockAng: e.lockAng }, ART.TORO_PAL); });
      if (warmA > 0.03) {
        g.save(); g.globalAlpha = warmA;
        drawScaled(g, 1.5, function (o) { ART.drawBrute(o, { anim: true, t: e.t, aim: e.aim, moving: e.moving, walk: e.walk, windup: true, windupK: twk, chargeFrame: toroFrame(e), lockAng: e.lockAng }, warmPal(ART.TORO_PAL)); });
        g.restore();
      }
      if (e.flash > 0.05) {
        g.save(); g.globalAlpha = clamp(e.flash, 0, 1) * 0.75;
        drawScaled(g, 1.5, function (o) { ART.drawBrute(o, { anim: true, t: e.t, aim: e.aim, moving: e.moving, walk: e.walk, windup: false }, flashPal(ART.TORO_PAL)); });
        g.restore();
      }
    } else if (ART.animatedBoss(bcv.id)) {
      ART.drawJefe(g, e, null);
      if (warmA > 0.03) { g.save(); g.globalAlpha = warmA; ART.drawJefe(g, e, '#ff7a3a'); g.restore(); }
      if (e.flash > 0.05) { g.save(); g.globalAlpha = clamp(e.flash, 0, 1) * 0.75; ART.drawJefe(g, e, '#ffffff'); g.restore(); }
    } else {
      const bs = ART.BOSS_SETS[bcv.id] || ART.BOSS_SET;
      drawScaled(g, 1.55, function (o) { ART.drawGunslinger(o, { anim: true, aim: e.aim, moving: e.moving, moveAng: e.moveAng, walk: e.walk, recoil: e.recoil, arm: bs.arm, bowler: false, flaps: true, t: e.t }, bs.pal); });
      if (warmA > 0.03) {
        g.save(); g.globalAlpha = warmA;
        drawScaled(g, 1.55, function (o) { ART.drawGunslinger(o, { anim: true, aim: e.aim, moving: e.moving, moveAng: e.moveAng, walk: e.walk, recoil: e.recoil, arm: null, bowler: false, flaps: false, t: e.t }, warmPal(bs.pal)); });
        g.restore();
      }
      if (e.flash > 0.05) {
        g.save(); g.globalAlpha = clamp(e.flash, 0, 1) * 0.75;
        drawScaled(g, 1.55, function (o) { ART.drawGunslinger(o, { anim: true, aim: e.aim, moving: e.moving, moveAng: e.moveAng, walk: e.walk, recoil: e.recoil, arm: null, bowler: false, flaps: false, t: e.t }, flashPal(e.type === 'boss' ? (ART.BOSS_SETS[bossCfg(e).id] || ART.BOSS_SET).pal : ART.BANDIT_SETS[e.type][0].pal)); });
        g.restore();
      }
      if (bcv.id === 'cuervo' && e.bp === 'blink') {
        g.save(); g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 24);
        ART.ell(g, 0, -2, e.r + 8, e.r + 6, '#b890e0');
        g.restore();
      }
    }
    if (e.phase === 3) {
      for (let k = 0; k < 2; k++) { const a = t * 3 + k * Math.PI; ART.rect(g, Math.cos(a) * 12, -16 - (Math.floor(t * 10 + k * 5) % 5), 1, 2, '#ffb04a'); }
    }
    if (e.bp === 'bstun' && !(bcv.id === 'toro' && ART.toroReady())) { // il Toro ha le stelle nel foglio
      drawStunned(g, t, -44);
    }
  } else {
    const set = ART.BANDIT_SETS[e.type][e.variant % ART.BANDIT_SETS[e.type].length];
    const st = ART.BANDIT_DEFS[e.type].style;
    const s = { aim: e.aim, moving: e.moving, moveAng: e.moveAng, walk: e.walk, recoil: e.recoil, arm: (e.type === 'scudiero' && !shieldUp(e)) ? null : set.arm, bowler: st.bowler, flaps: st.flaps, t: e.t + e.variant, anim: true, foe: e };
    if (e.type === 'cavaliere') {
      const hpal = (e.variant % 3) === 0 ? CAVALLO_PAL : (e.variant % 3) === 1 ? CAVALLO_PAL2 : CAVALLO_PAL3;
      drawScaled(g, FOE_S, function (o) { ART.drawRider(o, { foe: e, moveAng: e.moveAng, anim: true, aim: e.aim, moving: e.moving, walk: e.walk, t: e.t, windup: e.state === 'windup', charge: e.state === 'charge' }, set.pal, hpal); });
      if (warmA > 0.03) {
        g.save(); g.globalAlpha = warmA;
        drawScaled(g, FOE_S, function (o) { ART.drawRider(o, { foe: e, moveAng: e.moveAng, anim: true, aim: e.aim, moving: e.moving, walk: e.walk, t: e.t, windup: true, charge: false }, warmPal(set.pal), warmPal(hpal)); });
        g.restore();
      }
      if (e.state === 'recover') {
        drawStunned(g, t, -48);
      }
    } else {
      drawScaled(g, FOE_S, function (o) { ART.drawGunslinger(o, s, set.pal); });
      if (warmA > 0.03) {
        g.save(); g.globalAlpha = warmA;
        drawScaled(g, FOE_S, function (o) { ART.drawGunslinger(o, s, warmPal(set.pal)); });
        g.restore();
      }
    }
    if (e.flash > 0.05) {
      g.save(); g.globalAlpha = clamp(e.flash, 0, 1) * 0.75;
      if (e.type === 'cavaliere') {
        const hp = (e.variant % 3) === 0 ? CAVALLO_PAL : (e.variant % 3) === 1 ? CAVALLO_PAL2 : CAVALLO_PAL3;
        drawScaled(g, FOE_S, function (o) { ART.drawRider(o, { foe: e, moveAng: e.moveAng, anim: true, aim: e.aim, moving: e.moving, walk: e.walk, t: e.t, windup: false, charge: false }, flashPal(set.pal), flashPal(hp)); });
      }
      else drawScaled(g, FOE_S, function (o) { ART.drawGunslinger(o, { aim: e.aim, moving: e.moving, moveAng: e.moveAng, walk: e.walk, recoil: e.recoil, arm: null, bowler: st.bowler, flaps: st.flaps, t: s.t, anim: s.anim, foe: e }, flashPal(e.type === 'boss' ? (ART.BOSS_SETS[bossCfg(e).id] || ART.BOSS_SET).pal : ART.BANDIT_SETS[e.type][0].pal)); });
      g.restore();
    }
    if (e.type === 'scudiero') {
      // scudo alzato: ogni tanto un riflesso lo attraversa; di spalle non si vede
      if (shieldUp(e)) {
        const c = Math.cos(e.aim), n = Math.sin(e.aim), k = (t * 0.55 + e.variant * 0.37) % 1;
        if (k < 0.3 && n > -0.7) itemFx(g, 'fx_riflesso', lifeFrame('fx_riflesso', k / 0.3), Math.round(c * 8 - 4 + k * 26), Math.round(-13 + k * 26));
        if (e.blockT > 0) itemFx(g, 'fx_parata', lifeFrame('fx_parata', 1 - e.blockT / 0.2), c * 12, -7 + n * 10, { rot: e.aim, ax: 0.28 });
      }
      if (e.shieldBreakT > 0) itemFx(g, 'fx_rottura', lifeFrame('fx_rottura', 1 - e.shieldBreakT / 0.36), 0, -7);
      if (e.stunT > 0.12) drawStunned(g, t, -36);
      if (e.state === 'windup' || e.state === 'strike') {
        const k = e.state === 'strike' ? 1 : clamp(1 - e.stateT / CFG.enemy.scudiero.windup, 0, 1);
        g.save(); g.globalAlpha = 0.35 + 0.35 * k; g.strokeStyle = '#ffd24a'; g.lineWidth = 2;
        g.beginPath(); g.arc(0, -3, CFG.enemy.scudiero.bashReach - 6, e.aim - 0.5, e.aim + 0.5); g.stroke();
        g.restore();
      }
    }
    if (e.type === 'piromane' && e.state === 'throw') {
      const fx2 = Math.cos(e.aim) * 16, fy2 = -5 + Math.sin(e.aim) * 16;
      if (!ART.framesReady('piromane')) ART.rect(g, fx2 - 2, fy2 - 2, 4, 4, Math.floor(t * 20) % 2 ? '#ffe36a' : '#ff8a2a');
      g.save(); g.globalAlpha = 0.25 + 0.2 * e.aimT;
      g.strokeStyle = '#ff9a4a'; g.lineWidth = 1; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(0, -3); g.lineTo(Math.cos(e.aim) * 96, -3 + Math.sin(e.aim) * 96); g.stroke(); g.setLineDash([]);
      g.restore();
    }
    if (e.type === 'dinamitardo' && e.state === 'throw') {
      const fx = Math.cos(e.aim) * 15, fy = -5 + Math.sin(e.aim) * 15;
      if (!ART.framesReady('dinamitardo')) ART.rect(g, fx - 2, fy - 2, 4, 4, Math.floor(t * 20) % 2 ? '#ffe36a' : '#ff8a2a');
      g.save(); g.globalAlpha = 0.25 + 0.2 * e.aimT;
      g.strokeStyle = '#ff7a4a'; g.lineWidth = 1; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(0, -3); g.lineTo(Math.cos(e.aim) * 96, -3 + Math.sin(e.aim) * 96); g.stroke(); g.setLineDash([]);
      g.restore();
    }
    if (e.type === 'melee' && e.state === 'strike' && !ART.framesReady('melee')) {
      const k = clamp(e.stateT / CFG.enemy.melee.strikeTime, 0, 1);
      g.save(); g.globalAlpha = 0.5 + 0.4 * k; g.strokeStyle = '#fff0c8'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, -3, CFG.enemy.melee.slashReach - 4, e.lockAng - 0.55, e.lockAng + 0.55); g.stroke();
      g.restore();
    }
  }
  g.restore();
  // barra vita (solo feriti) appena sopra il cappello; la stella degli elite le sta sopra
  const lift = ELITE_LIFT[e.type] || 34, hurt = e.maxHp > 1 && e.hp < e.maxHp && e.type !== 'boss';
  if (e.elite) putPixels(g, pixelSprite(ELITE_STAR, ELITE_PAL), x, e.y - lift - (hurt ? 4 : 0) + Math.sin(t * 3 + x * 0.05) * 1.5);
  if (hurt) {
    const bw = e.elite ? 18 : 16, bx = x - bw / 2, by = Math.round(e.y - lift + 1);
    ART.rect(g, bx - 1, by - 1, bw + 2, 4, '#1d110b');
    ART.rect(g, bx, by, Math.round(bw * clamp(e.hp / e.maxHp, 0, 1)), 2, e.elite ? '#ffd24a' : (e.type === 'caricatore' ? '#ff8a4a' : '#e0433f'));
  }
}

// stelle che girano sopra la testa
function drawStunned(g, t, y) { itemFx(g, 'fx_stordito', fxFrame('fx_stordito', t), 0, y); }
function drawBullets(g, t) {
  for (let i = 0; i < G.pb.length; i++) {
    const b = G.pb[i];
    if (b.ox === undefined) {
      b.ox = b.px === undefined ? b.x : b.px; b.oy = b.py === undefined ? b.y : b.py;
      // i colpi usciti dall'arma partono dalla sua punta e rientrano sulla traiettoria vera
      const p = G.player, sx = p.x + Math.cos(p.aim) * 13, sy = p.y - 5 + Math.sin(p.aim) * 13;
      b.lx = 0; b.ly = -12.8;
      if (b.shot && Math.cos(b.ang - p.aim) > 0.7 && Math.hypot(b.ox - sx, b.oy - sy) < 16) { const tip = gunTip(p, p.aim); b.lx = tip.x - sx; b.ly = tip.y - sy; }
    }
    const near = Math.max(0, 1 - Math.hypot(b.x - b.ox, b.y - b.oy) / 70);
    g.save(); g.translate(b.lx * near, b.ly * near);
    const tx = b.x - b.vx * 0.016, ty = b.y - b.vy * 0.016;
    // scia del colpo in capriola e scia del rimbalzo
    if (b.tuffo) ART.line(g, b.x - b.vx * 0.045, b.y - b.vy * 0.045, b.x, b.y, 'rgba(155,224,138,0.55)', 2.5);
    if (b.bounce > 0 && b.kind === 'bullet') ART.line(g, b.x - b.vx * 0.05, b.y - b.vy * 0.05, b.x, b.y, 'rgba(255,170,70,0.40)', 2);
    if (b.tuffo && b.kind !== 'heavy') ART.ell(g, b.x, b.y, 5, 5, 'rgba(155,224,138,0.20)');
    const way = Math.atan2(b.vy, b.vx);
    drawShotTrail(g, b, t);
    if (drawShotShape(g, b, t)) { drawWhiskyDrop(g, b); g.restore(); continue; }
    if (b.kind === 'pellet' && SCENERY.has('proj_pellet')) {
      ART.line(g, tx, ty, b.x, b.y, '#ffe36a', 1.5);
      SCENERY.shot(g, 'proj_pellet', b.x, b.y, way, 5, 0.5);
    } else if (b.kind !== 'pellet' && SCENERY.shot(g, 'proj_player', b.x, b.y, way, b.kind === 'heavy' ? 19 : 14)) {
      // disegnato dallo sprite
    } else if (b.kind === 'heavy') {
      ART.line(g, tx, ty, b.x, b.y, '#ffd24a', 4);
      ART.line(g, tx, ty, b.x, b.y, '#fff6d0', 2);
      ART.rect(g, b.x - 2, b.y - 2, 4, 4, '#ffffff');
    } else if (b.kind === 'pellet') {
      ART.line(g, tx, ty, b.x, b.y, '#ffe36a', 1.5);
      ART.rect(g, b.x - 1, b.y - 1, 2, 2, '#fff6d0');
    } else {
      ART.line(g, b.x - b.vx * 0.02, b.y - b.vy * 0.02, b.x, b.y, '#ffd24a', 2.5);
      ART.rect(g, b.x - 1.5, b.y - 1.5, 3, 3, '#fff6d0');
    }
    drawWhiskyDrop(g, b);
    g.restore();
  }
  for (let i = 0; i < G.eb.length; i++) {
    // tre misure, scelte perche' l'ogiva copra il raggio che colpisce; ax = centro dell'ogiva
    const b = G.eb[i], z = b.r < 3.8 ? 0 : b.r < 4.8 ? 1 : 2, id = ['fx_colpo_p', 'fx_colpo_m', 'fx_colpo_g'][z];
    itemFx(g, id, fxFrame(id, t, i), b.x, b.y, { rot: Math.atan2(b.vy, b.vx), ax: [0.71, 0.7, 0.71][z] });
  }
}
function drawBombs(g, t) {
  for (let i = 0; i < G.bombs.length; i++) {
    const b = G.bombs[i];
    drawPull(g, b, t);
    ART.shadow(g, b.x, b.y + 4, 5);
    const y = Math.round(b.y - b.h), x = Math.round(b.x);
    ART.ell(g, x, y - 2, 9, 9, 'rgba(255,214,120,0.34)');
    if (b.kind === 'whisky' && SCENERY.has('icon_whisky')) {
      g.save(); g.translate(x, y - 2); g.rotate(b.t * 13); SCENERY.centred(g, 'icon_whisky', 0, 0, 13); g.restore();
      continue;
    }
    if (b.kind === 'molotov' && drawSpun(g, 'item_molotov', x, y - 2, b.t * 9)) continue;
    if (b.kind === 'dinamite' && drawSpun(g, 'item_dinamite', x, y - 2, b.t * 9)) continue;
    if (b.kind === 'molotov') {
      ART.rect(g, x - 3, y - 4, 6, 9, '#1d110b');
      ART.rect(g, x - 2, y - 3, 4, 7, '#7a9a4a');
      ART.rect(g, x - 2, y - 3, 4, 2, '#b0d07a');
      ART.rect(g, x - 1, y - 7, 2, 4, '#1d110b');
      ART.rect(g, x - 1 + Math.round(Math.sin(b.t * 30) * 1.5), y - 10 + Math.round(Math.cos(b.t * 26) * 1.2), 2, 3, Math.floor(b.t * 20) % 2 ? '#ffe36a' : '#ff8a2a');
      continue;
    }
    if (SCENERY.centred(g, 'proj_boss_bomb', x + 1, y - 2, 15)) continue;
    ART.ell(g, x, y, 5.5, 5.5, '#1d110b');
    ART.ell(g, x, y, 4.4, 4.4, '#3f3d46');
    ART.ell(g, x - 1.2, y - 1.2, 1.8, 1.5, '#8a8894');
    ART.rect(g, x - 1, y - 8, 2, 3, '#6b4a2a');
    ART.rect(g, x + 1 + Math.round(Math.sin(b.t * 30) * 1.5), y - 10 + Math.round(Math.cos(b.t * 26) * 1.2), 2, 2, Math.floor(b.t * 20) % 2 ? '#ffe36a' : '#ff8a2a');
  }
}
function drawHats(g) {
  for (let i = 0; i < G.hats.length; i++) {
    const h = G.hats[i];
    if (!h.pal || !h.pal.hatOut) continue;
    g.save();
    g.globalAlpha = clamp(h.life / 0.6, 0, 1);
    if (h.landed) ART.shadow(g, h.x, h.y + 3, 9);
    ART.drawLooseHat(g, Math.round(h.x), Math.round(h.y - 4 - h.h), h.spin, h.landed ? 0.7 : Math.sin(h.spin * 1.6) * 0.6, h.pal);
    g.restore();
  }
}
// scintille: riga 0 del foglio presa nel colore richiesto, riga 1 (il cuore chiaro) sopra
const sparkInk = {};
function sparkSheet(col) {
  if (sparkInk[col]) return sparkInk[col];
  const src = SCENERY.get('fx_scintilla'); if (!src) return null;
  const c = document.createElement('canvas'); c.width = src.width; c.height = 7;
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, 7);
  x.globalCompositeOperation = 'source-over'; x.drawImage(src, 0, -7);
  return (sparkInk[col] = c);
}
// anello a pixel di raggio qualsiasi: spesso 2, poi 1 e a tratti mentre si spegne
function pixelRing(g, x, y, r, col, k) {
  const u = FX_UNIT, R = Math.max(1, Math.round(r / u)), n = Math.ceil(TAU * R), s = (k > 0.45 ? 2 : 1) * u;
  const cx = Math.round(x / u) * u, cy = Math.round(y / u) * u;
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < n; i++) {
    if (k < 0.5 && Math.floor(i / n * 24) * 7 % 12 / 12 > k * 2) continue;
    const a = i / n * TAU;
    g.rect(cx + Math.round(Math.cos(a) * R) * u, cy + Math.round(Math.sin(a) * R) * u, s, s);
  }
  g.fill();
}
function drawParticles(g, t) {
  const snap = (v) => Math.round(v * 3) / 3;
  g.save(); g.imageSmoothingEnabled = false;
  for (let i = 0; i < G.parts.length; i++) {
    const q = G.parts[i], k = clamp(q.life / q.max, 0, 1);
    if (q.kind === 'spark') {
      const img = sparkSheet(q.col); if (!img) continue;
      const n = (clamp(Math.round(q.size || 1), 1, 3) - 1) * 4 + Math.min(3, Math.floor((1 - k) * 4)), w = 7 * FX_UNIT;
      g.globalAlpha = 1;
      g.drawImage(img, n * 7, 0, 7, 7, snap(q.x - w / 2), snap(q.y - w / 2), w, w);
    } else if (q.kind === 'ring') {
      g.globalAlpha = Math.min(1, k * (q.alpha || 0.5) * 1.3);
      pixelRing(g, q.x, q.y, Math.max(1, q.r), 'rgb(' + q.col + ')', k);
    } else {
      // le nuvole grandi si aprono a corona: ferme al centro coprivano chi cade
      const big = q.grow >= 8, out = big ? 20 * (1 - k * k) : 0;
      if (q.way === undefined) q.way = i * 2.4; // angolo aureo: sbuffi vicini vanno in direzioni diverse
      const id = q.kind === 'smoke' ? 'fx_sbuffo' : big && q.way % 8 < 1 ? 'fx_polvere_g' : 'fx_polvere';
      itemFx(g, id, lifeFrame(id, 1 - k), snap(q.x + Math.cos(q.way) * out), snap(q.y + Math.sin(q.way) * out * 0.6), { alpha: big ? 0.55 : 0.7, flip: q.vx < 0 });
    }
  }
  g.restore();
  g.globalAlpha = 1;
  const sheet = typeof SCENERY !== 'undefined' && SCENERY.get('fx_boom');
  if (sheet) drawBoomSprites(g, sheet);
  for (let i = 0; i < (sheet ? 0 : G.booms.length); i++) {
    const b = G.booms[i];
    const k = clamp(b.life / b.max, 0, 1);
    g.globalAlpha = 0.55 * k;
    ART.ell(g, b.x, b.y, b.r * (1.05 - 0.25 * k), b.r * 0.85 * (1.05 - 0.25 * k), '#ffd24a');
    ART.ell(g, b.x, b.y, b.r * (0.9 - 0.25 * k), b.r * 0.72 * (0.9 - 0.25 * k), '#e8761e');
    g.globalAlpha = 0.9 * k;
    ART.ell(g, b.x, b.y, b.r * 0.6 * k + 5, b.r * 0.5 * k + 4, '#fff6d0');
    g.globalAlpha = 0.45 * k;
    g.strokeStyle = '#e8761e'; g.lineWidth = 2;
    g.beginPath(); g.arc(b.x, b.y, b.r * (1.2 - 0.2 * k), 0, TAU); g.stroke();
  }
  g.globalAlpha = 1;
}
// esplosioni disegnate (scripts/boom.js, 16 fotogrammi 200x180); durano piu' del lampo di gioco,
// che resta com'e' per danni e inneschi, quindi qui se ne tiene un elenco a parte
const boomSeen = new WeakSet();
let boomFx = [];
function drawBoomSprites(g, sheet) {
  const DUR = 0.55;
  for (const b of G.booms) if (!boomSeen.has(b)) { boomSeen.add(b); boomFx.push({ x: b.x, y: b.y, r: b.r, t0: G.runTime }); }
  boomFx = boomFx.filter((f) => G.runTime >= f.t0 && G.runTime - f.t0 < DUR);
  for (const f of boomFx) {
    const t = (G.runTime - f.t0) / DUR, n = Math.min(15, Math.floor(t * 16)), u = f.r / 74 * 0.75;
    g.globalAlpha = 0.88 * (t < 0.4 ? 1 : 1 - (t - 0.4) / 0.6);
    // il manifest ritaglia il foglio al contenuto: si tolgono i bordi tagliati
    const [ox, oy] = SPRITE_MANIFEST.fx_boom.rects[0];
    g.drawImage(sheet, (n % 4) * 200 - ox, Math.floor(n / 4) * 180 - oy, 200, 180, f.x - 100 * u, f.y - 110 * u, 200 * u, 180 * u);
    // il raggio vero del colpo, appena accennato
    g.globalAlpha = 0.35 * (1 - t);
    g.strokeStyle = '#ffb52e'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(f.x, f.y, f.r * (0.8 + 0.25 * t), 0, TAU); g.stroke();
  }
  g.globalAlpha = 1;
}
function drawTexts(g) {
  for (let i = 0; i < G.texts.length; i++) {
    const q = G.texts[i];
    g.save();
    g.globalAlpha = clamp(q.life / 0.3, 0, 1);
    ART.text(g, q.text, Math.round(q.x), Math.round(q.y), q.col, { align: 'center', scale: q.scale || 1, outline: '#1d110b' });
    g.restore();
  }
}
function drawInteractPrompt(g, t) {
  const it = G.interact; if (!it) return;
  const bob = Math.round(Math.sin(t * 5) * 1.5);
  const cost = it.type === 'chest' && it.ref.spec && it.ref.spec.price;
  const label = sentence(it.label || 'Apri') + (cost ? '  $' + cost : '');
  const w = keyPillWidth(label);
  const x = Math.round(it.x), y = Math.round(it.y) - 20 + bob;
  const bx = clamp(x - Math.round(w / 2), A.x0 + 8, A.x1 - 8 - w);
  const by = clamp(y - 8, A.y0 - 4, A.y1 - 22);
  if (it.type === 'chest' && it.ref.kind === 'item') { drawKeyPill(g, label, bx, clamp(Math.round(it.ref.y) - 56, A.y0 - 4, A.y1 - 22)); drawItemCard(g, it); return; }
  drawKeyPill(g, label, bx, by);
}

// ------------------------------------------------------------
//  VISIBILITÀ: nebbia di guerra e nemici nascosti
// ------------------------------------------------------------
// sprite della nebbia: il gradiente si crea una volta per raggio, poi si copia soltanto
const fogSprCache = {};
function fogSprite(R) {
  const key = Math.round(R);
  let c = fogSprCache[key];
  if (c) return c;
  const S = 512;
  c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d');
  const h = S / 2;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  const p0 = Math.min(0.37, 26 / R);
  gr.addColorStop(0, 'rgba(10,6,18,0)');
  gr.addColorStop(p0, 'rgba(10,6,18,0)');
  gr.addColorStop(0.38, 'rgba(10,6,18,0.04)');
  gr.addColorStop(0.58, 'rgba(10,6,18,0.13)');
  gr.addColorStop(0.76, 'rgba(10,6,18,0.27)');
  gr.addColorStop(0.90, 'rgba(10,6,18,0.40)');
  gr.addColorStop(1, 'rgba(10,6,18,0.48)');
  x.fillStyle = gr; x.fillRect(0, 0, S, S);
  fogSprCache[key] = c;
  return c;
}
// buio morbido: una vignettatura che sfuma dal giocatore verso l'esterno.
// Nessun raggio, nessuna ombra netta: gli ostacoli non bloccano la vista.
const CAVALLO_PAL = { out: '#100c0c', hide: '#4a3020', hideHi: '#6e4a30', hideDk: '#2e1c12', mane: '#1c1410', hoof: '#1a1410', ear: '#6e4a30', eye: '#ffd24a' };
const CAVALLO_PAL2 = { out: '#100c0c', hide: '#c9c2b4', hideHi: '#ece6d8', hideDk: '#8e887c', mane: '#5a5248', hoof: '#2a2420', ear: '#c9c2b4', eye: '#7fd0e0' };
const CAVALLO_PAL3 = { out: '#100c0c', hide: '#1c1a1e', hideHi: '#3a3640', hideDk: '#0e0c10', mane: '#6a2a22', hoof: '#1a1418', ear: '#2a262c', eye: '#ff5a3c' };
function fogRadius() {
  const r = G.room;
  if (!r) return 385;
  if (r.hazard === 'sabbia') return r.kind === 'boss' ? 360 : 330;
  return r.kind === 'boss' ? 470 : 430;
}
function drawSandHaze(g, t) {
  const room = G.room; if (!room || room.hazard !== 'sabbia') return;
  g.save();
  g.fillStyle = 'rgba(214,176,116,0.10)'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const sp = 130 + (i % 7) * 26;
    const x = (i * 97 + t * sp) % (W + 40) - 20;
    const y = (i * 53 + t * (18 + (i % 5) * 6) + Math.sin(t * 2 + i) * 6) % (H + 20) - 10;
    g.globalAlpha = 0.16 + (i % 4) * 0.06;
    ART.rect(g, x, y, 2 + (i % 3), 1 + (i % 9 === 0 ? 1 : 0), '#f0d8a8');
  }
  g.restore();
}
// fiamme a terra (molotov) e cariche di dinamite in arrivo
function drawFires(g, t) {
  drawPuddles(g, t);
  for (let i = 0; i < G.fires.length; i++) {
    const f = G.fires[i];
    const k = f.life < 0.5 ? f.life / 0.5 : Math.min(1, f.t / 0.18);
    const rr = f.r * (0.55 + 0.45 * k);
    const rnd = ART.rng(Math.floor(f.seed * 1000) + 1);
    // bruciatura dal bordo irregolare, grande quanto l'area che fa danno
    g.save(); g.globalAlpha = 0.55 * k; g.fillStyle = '#2a0f08';
    g.beginPath(); // un solo riempimento: le macchie sovrapposte non si sommano
    g.ellipse(f.x, f.y, rr * 0.85, rr * 0.6, 0, 0, TAU);
    for (let j = 0; j < 9; j++) {
      const a = j / 9 * TAU + rnd() * 0.5, q = rr * (0.18 + rnd() * 0.14);
      const x = f.x + Math.cos(a) * (rr - q), y = f.y + Math.sin(a) * (rr - q) * 0.72;
      g.moveTo(x + q, y); g.ellipse(x, y, q, q * 0.72, 0, 0, TAU);
    }
    g.fill();
    g.globalAlpha = (0.2 + 0.06 * Math.sin(t * 7 + f.seed)) * k;
    ART.ell(g, f.x, f.y, rr * 0.8, rr * 0.56, '#ff6a1e');
    g.restore();
    flameRing(g, t, f.x, f.y, f.r, k, rnd);
  }
}
function drawStrikes(g, t) {
  for (let i = 0; i < G.strikes.length; i++) {
    const s = G.strikes[i];
    const u = clamp(s.t / s.T, 0, 1);
    g.save();
    g.globalAlpha = 0.65 + 0.3 * u;
    g.strokeStyle = '#ff5a3c'; g.lineWidth = 2; g.setLineDash([5, 4]);
    g.beginPath(); g.arc(s.x, s.y, s.r * (0.35 + 0.65 * u), 0, TAU); hazardStroke(g);
    g.setLineDash([]);
    g.globalAlpha = 0.35 + 0.25 * u;
    ART.ell(g, s.x, s.y, s.r * 0.35, s.r * 0.25, '#ff5a3c');
    g.globalAlpha = 1;
    // carica in caduta dall'alto: lo stesso candelotto dei lanci, con la miccia accesa
    g.translate(Math.round(s.x), Math.round(s.y - (1 - u) * 150)); g.rotate(s.t * 9);
    SCENERY.centred(g, 'item_dinamite', 0, 0, 40 * FX_UNIT);
    itemFx(g, 'fx_miccia', fxFrame('fx_miccia', t), -13, 3);
    g.restore();
  }
}
const lightC = document.createElement('canvas'); lightC.width = W * ART.RS; lightC.height = H * ART.RS;
const lightCtx = lightC.getContext('2d');
function makeRadialSprite(size, stops) {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const x = c.getContext('2d');
  const h = size / 2;
  const gr = x.createRadialGradient(h, h, 0, h, h, h);
  for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
  x.fillStyle = gr; x.fillRect(0, 0, size, size);
  return c;
}
// maschera di luce (buco nel velo scuro) e alone caldo (luce additiva): creati una volta sola
const lightMask = makeRadialSprite(160, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]);
const lightGlow = makeRadialSprite(160, [[0, 'rgba(255,176,84,1)'], [0.5, 'rgba(255,140,60,0.412)'], [1, 'rgba(255,120,40,0)']]);
const lightBuf = [];
let lightN = 0;
function pushLight(x, y, r, a) {
  const L = lightBuf[lightN];
  if (L) { L.x = x; L.y = y; L.r = r; L.a = a; } else lightBuf[lightN] = { x: x, y: y, r: r, a: a };
  lightN++;
}
function drawLighting(g, t) {
  const room = G.room, p = G.player; if (!room || !p) return;
  const cx = view.x, cy = view.y;
  const rw = room.w || W;
  lightN = 0;
  room.north.forEach(function (open, i) {
    if (!open) return;
    const mx = 320 + 608 * i;
    pushLight(mx - 48, 26, 132, 0.95);
    pushLight(mx + 48, 26, 132, 0.95);
    pushLight(mx - 102, 24, 86, 0.8);
    pushLight(mx + 102, 24, 86, 0.8);
  });
  pushLight(p.x, p.y - 6, 152, 0.95);
  if (room.shop) { pushLight(room.shop.x, room.shop.y - 34, 104, 0.85); pushLight(room.shop.x + 37, room.shop.y - 34, 46, 0.6); }
  for (let i = 0; i < G.chests.length; i++) { const c = G.chests[i]; pushLight(c.x, c.y - 4, c.open ? 34 : 52, c.open ? 0.4 : 0.62); }
  for (let i = 0; i < G.fires.length; i++) { const f = G.fires[i]; pushLight(f.x, f.y, f.r * 3.4, 0.75); }
  const lit = (G.room && G.room.puddles) || [];
  for (let i = 0; i < lit.length; i++) if (lit[i].burn > 0) pushLight(lit[i].x, lit[i].y, lit[i].r * 3.2, 0.6);
  for (let i = 0; G.zaps && i < G.zaps.length; i++) pushLight(G.zaps[i].x1, G.zaps[i].y1, 70, 0.7);
  // ogni bandito ha un alone, per non sparire nell'ombra
  for (let i = 0; i < G.enemies.length; i++) { const e = G.enemies[i]; if (!e.dead) pushLight(e.x, e.y - 6, 46, 0.7); }
  if (G.boss && !G.boss.dead) pushLight(G.boss.x, G.boss.y, 74, 0.5);
  lightCtx.setTransform(ART.RS, 0, 0, ART.RS, 0, 0);
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.globalAlpha = 1;
  lightCtx.imageSmoothingEnabled = true;
  lightCtx.clearRect(0, 0, W, H);
  lightCtx.fillStyle = 'rgba(12,7,20,0.18)';
  lightCtx.fillRect(0, 0, W, H);
  lightCtx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < lightN; i++) {
    const L = lightBuf[i], lx = L.x - cx, ly = L.y - cy;
    if (lx < -L.r || lx > W + L.r || ly < -L.r || ly > H + L.r) continue;
    lightCtx.globalAlpha = L.a;
    lightCtx.drawImage(lightMask, lx - L.r, ly - L.r, L.r * 2, L.r * 2);
  }
  lightCtx.globalAlpha = 1;
  lightCtx.globalCompositeOperation = 'source-over';
  g.drawImage(lightC, 0, 0, W, H);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.imageSmoothingEnabled = true;
  for (let i = 0; i < lightN; i++) {
    const L = lightBuf[i], lx = L.x - cx, ly = L.y - cy;
    if (lx < -L.r || lx > W + L.r || ly < -L.r || ly > H + L.r) continue;
    const r2 = L.r * 0.85;
    g.globalAlpha = 0.17 * L.a;
    g.drawImage(lightGlow, lx - r2, ly - r2, r2 * 2, r2 * 2);
  }
  g.restore();
}
function drawFog(g, t) {
  const room = G.room, p = G.player; if (!room || !p) return;
  // al pixel intero: a mezzo pixel, tra il quadrato e il velo attorno resta una linea chiara
  const px = Math.round((p.x - view.x) * ART.RS) / ART.RS, py = Math.round((p.y - 4 - view.y) * ART.RS) / ART.RS;
  const R = fogRadius();
  const fc = fogSprite(R);
  g.save();
  g.imageSmoothingEnabled = true;
  g.drawImage(fc, px - R, py - R, R * 2, R * 2);
  // fuori dal quadrato della nebbia resta il velo scuro pieno (stesso bordo del gradiente)
  g.fillStyle = 'rgba(10,6,18,0.48)';
  const x0 = Math.max(0, px - R), x1 = Math.min(W, px + R);
  if (px - R > 0) g.fillRect(0, 0, px - R, H);
  if (px + R < W) g.fillRect(px + R, 0, W - (px + R), H);
  const y0 = Math.max(0, py - R), y1 = Math.min(H, py + R);
  if (y0 > 0) g.fillRect(x0, 0, x1 - x0, y0);
  if (y1 < H) g.fillRect(x0, y1, x1 - x0, H - y1);
  g.restore();
}
// i nemici si disegnano sempre (il buio li attenua); questo serve solo per i telegrafici
function enemyVisible(e) {
  const p = G.player; if (!p) return false;
  if (e.type === 'boss') return true;
  if (e.state === 'spawn') return false;
  const dx = e.x - p.x, dy = e.y - p.y, R = fogRadius();
  return dx * dx + dy * dy <= R * R * 0.95;
}
// porte della stanza: nord, sud, ovest, est. Riusa il disegno della porta a saloon ruotandolo.
function drawDoors(g, t) {
  const room = G.room; if (!room || !room.doors) return;
  const open = G.door.state === 'open' ? clamp(G.door.openT, 0, 1) : 0;
  for (let i = 0; i < room.doors.length; i++) {
    const d = room.doors[i];
    const locked = bossLocked(d);
    drawOneDoor(g, t, d, locked ? 0 : open);
    if (locked) {
      // il lucchetto sta appena dentro la stanza, davanti alla porta
      const lx = d.x + (d.dir === 'W' ? 9 : d.dir === 'E' ? -9 : 0), ly = d.y + (d.dir === 'N' ? 4 : d.dir === 'S' ? -9 : 0);
      g.save();
      g.globalAlpha = 0.1 + 0.04 * Math.sin(t * 3);
      ART.ell(g, lx, ly, 14, 13, '#ffb04a');
      ART.ell(g, lx, ly, 9, 9, '#ffb04a');
      g.restore();
      const sy = ly + (d.warnT > 0 ? Math.round(Math.sin(t * 40)) : 0), img = SCENERY.get('prop_lucchetto');
      if (img) SCENERY.centred(g, 'prop_lucchetto', lx, sy, img.width * 2 / 3);
      else drawUpIcon(g, 'lucchetto', lx, sy, 1.5);
    }
  }
}
function drawOneDoor(g, t, d, open) {
  const shake = d.knockT > 0 ? Math.round(Math.sin(t * 52) * 1.8) : 0;
  if (floorAreaIndex(G.room.floor) === 1 && ART.gorge.door(g, d, open, shake)) return;
  if (d.dir === 'W' || d.dir === 'E') {
    if (!ART.drawThinDoor(g, d.x, d.y + shake, d.dir === 'W' ? Math.PI / 2 : -Math.PI / 2, open)) ART.drawSideDoor(g, d.x, d.y + shake, d.dir === 'W' ? -1 : 1, open, t);
    return;
  }
  if (d.dir === 'S' && ART.drawThinDoor(g, d.x + shake, d.y, 0, open)) return;
  g.save();
  if (d.dir === 'N') {
    g.translate(d.x - 320 + shake, 0);
  } else if (d.dir === 'S') {
    g.translate(d.x + shake, d.y); g.rotate(Math.PI); g.scale(1, 0.68); g.translate(-320, -44);
  }
  ART.drawDoor(g, { openT: open }, t);
  g.restore();
}

function drawDoorWarns(g, t) {
  const room = G.room; if (!room || !room.doors) return;
  const k = 0.5 + 0.5 * Math.sin(t * 24);
  for (let i = 0; i < room.doors.length; i++) {
    const d = room.doors[i]; if (d.warnT <= 0) continue;
    g.save();
    g.globalAlpha = 0.3 + 0.45 * k;
    if (d.dir === 'N') ART.rect(g, d.x - 28, d.y - 25, 56, 25, '#ffd24a');
    else if (d.dir === 'S') ART.rect(g, d.x - 28, d.y, 56, 18, '#ffd24a');
    else ART.rect(g, d.dir === 'W' ? d.x - 14 : d.x - 2, d.y - 22, 16, 44, '#ffd24a');
    g.globalAlpha = 0.9;
    ART.rect(g, d.dir === 'N' || d.dir === 'S' ? d.x - 2 : d.x - 6, d.dir === 'N' ? d.y - 22 : d.dir === 'S' ? d.y + 2 : d.y - 16, d.dir === 'N' || d.dir === 'S' ? 4 : 12, d.dir === 'N' || d.dir === 'S' ? 20 : 32, '#fff6d0');
    g.restore();
  }
}
// consigli della prima corsa, scritti sul pavimento dell'ingresso
function drawIntroHints(g) {
  const lines = [
    [keyLabel('roll'), T('capriola, passa tra i colpi')],
    [keyLabel('interact'), T('ribalta un tavolo e riparati')],
    ['', T('La chiave del boss è nella stanza elite')],
  ];
  const opt = { size: 11, weight: 600, shadow: '#140804' };
  lines.forEach(([key, text], i) => {
    const y = 196 + i * 18, kw = key ? uiMeasure(key, 10, 700) + 10 : 0;
    let x = Math.round(320 - (uiMeasure(text, 11, 600) + (key ? kw + 6 : 0)) / 2);
    if (key) {
      ART.rect(g, x, y - 2, kw, 15, '#1d110b'); ART.rect(g, x + 1, y - 1, kw - 2, 12, '#e2b85f'); ART.rect(g, x + 1, y - 1, kw - 2, 1, '#ffe9a0');
      ART.uiText(g, key, x + kw / 2, y + 1, '#1d110b', { align: 'center', size: 10, weight: 700 });
      x += kw + 6;
    }
    ART.uiText(g, text, x, y, '#fff0cd', opt);
  });
}
function drawScene(g, t, ox = 0, oy = 0) {
  const room = G.room; if (!room) return;
  updateCamera();
  // scossa: si sposta la visuale solo mentre si disegna il mondo, l'interfaccia resta ferma
  const stillX = view.x, stillY = view.y;
  view.x -= ox; view.y -= oy;
  const camX = view.x, camY = view.y;
  g.save();
  g.translate(-camX, -camY);
  if (ox || oy) g.drawImage(room.bg, -16, -16, (room.w || W) + 32, (room.h || H) + 32);
  g.drawImage(room.bg, 0, 0, room.w || W, room.h || H);
  if (room.shop) itemFx(g, 'fx_bottega_tappeto', 0, room.shop.x, SHOP.rowY + 4);
  drawDoors(g, t);
  if (room.crack) drawCrack(g, room.crack, t);
  if (room.kind === 'start' && G.floor === 1 && !SAVE.finished) drawIntroHints(g);
  drawGroundFx(g, t);
  drawFires(g, t);
  drawPickups(g, t);
  drawRails(g, t);
  drawTrack(g, t);
  drawCannonAim(g, t);
  const items = [];
  if (G.tumble) items.push({ y: G.tumble.y + 6, k: 0 });
  for (let i = 0; i < room.dyn.length; i++) {
    const pr = room.dyn[i];
    if (pr.state === 'broken') items.push({ y: (pr.rectMode ? pr.y + pr.h : pr.y) + 0.5, k: 1, ref: pr });
    else items.push({ y: (pr.rectMode ? pr.y + pr.h : pr.y + pr.r * 0.7), k: 2, ref: pr });
  }
  for (let i = 0; i < G.chests.length; i++) items.push({ y: G.chests[i].y + 7, k: 3, ref: G.chests[i] });
  if (room.ev && !room.ev.npc.dead && room.ev.phase !== 'fight') items.push({ y: room.ev.npc.y + 5, k: 7, ref: room.ev.npc });
  if (room.shop) items.push({ y: room.shop.y, k: 9, ref: room.shop });
  if (G.player) items.push({ y: G.player.y + (G.player.dead ? -2 : 6), k: 4, ref: G.player });
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i];
    if (e.state === 'spawn') { items.push({ y: e.y, k: 6, ref: e }); continue; }
    items.push({ y: e.y + (e.dead ? -2 : (e.type === 'boss' ? 9 : 5)), k: 5, ref: e });
  }
  for (let i = 0; G.allies && i < G.allies.length; i++) items.push({ y: G.allies[i].y + 5, k: 5, ref: G.allies[i] });
  if (G.train) items.push({ y: G.train.y + ACTIVE.trainHalf - 8, k: 8 });
  if (room.track && room.track.run) items.push({ y: room.track.y + GIMMICK.cartHalf, k: 10 });
  if (G.ball) items.push({ y: G.ball.y + 6, k: 11 });
  items.sort(function (a, b) { return a.y - b.y; });
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.k === 0) drawTumble(g, t);
    else if (it.k === 1) drawRubble(g, it.ref);
    else if (it.k === 2) drawDynProp(g, it.ref, t);
    else if (it.k === 3) drawChest(g, it.ref, t);
    else if (it.k === 4) drawPlayer(g, t);
    else if (it.k === 6) drawSpawnWarn(g, it.ref, t);
    else if (it.k === 8) drawTrain(g, t);
    else if (it.k === 7) drawEntity(g, it.ref, t);
    else if (it.k === 9) drawStall(g, it.ref, t);
    else if (it.k === 10) drawCart(g, room.track, t);
    else if (it.k === 11) itemFx(g, 'fx_cannone', fxFrame('fx_cannone', t), G.ball.x, G.ball.y - 6, { rot: G.ball.dir > 0 ? 0 : Math.PI, ax: 0.78, scale: 1.3 });
    else drawEntity(g, it.ref, t);
  }
  drawChamberPips(g, t);
  drawAim(g, t);
  drawTelegraphs(g, t);
  drawStrikes(g, t);
  drawBombs(g, t);
  drawItemAuras(g, t);
  drawBullets(g, t);
  drawZaps(g, t);
  drawActiveFx(g, t);
  drawHats(g);
  drawParticles(g, t);
  drawTexts(g);
  if (G.state === 'playing' || G.state === 'transitionIn') drawInteractPrompt(g, t);
  g.restore();
  drawLighting(g, t);
  // ombra fuori dalla visuale: la stanza si rivela avanzando (fissa sullo schermo, centrata sul giocatore)
  drawFog(g, t);
  drawSandHaze(g, t);
  g.save(); g.translate(-camX, -camY);
  drawDoorWarns(g, t);
  g.restore();
  view.x = stillX; view.y = stillY;
  const overlay = G.state === 'paused' || G.state === 'pausedKeys' || G.state === 'loot' || G.mapOpen;
  if (G.state !== 'gameover' && G.state !== 'victory' && !overlay) drawHUD(g, t);
  drawTitleCard(g, t);
  drawBanner(g, t);
  if (G.state !== 'loot') drawToast(g, t);
}
// avviso di comparsa nemico: corona di polvere a terra e punto esclamativo
function drawSpawnWarn(g, e, t) {
  const m = ((CFG.enemy[e.type] && CFG.enemy[e.type].spawnTime) || 0.4);
  const k = clamp(1 - (e.stateT || 0) / m, 0, 1);
  g.save();
  itemFx(g, 'fx_comparsa', lifeFrame('fx_comparsa', k), e.x, e.y + 4);
  itemFx(g, 'fx_avviso', 0, Math.round(e.x), Math.round(e.y - 15 - 5 * Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k)));
  g.restore();
}
