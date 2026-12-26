'use strict';
/* Test sulla logica di gioco: carica i file in un contesto Node con browser e audio finti.
   node tests/game-tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// oggetto che accetta qualsiasi proprietà o chiamata: sostituisce canvas, grafica e audio
function dummy() {
  const cache = {};
  return new Proxy(function () {}, {
    get: function (_, k) {
      if (k === Symbol.toPrimitive) return function () { return 0; };
      if (!(k in cache)) cache[k] = dummy();
      return cache[k];
    },
    apply: function () { return dummy(); },
  });
}
function loadGame(storage) {
  const store = Object.assign({}, storage);
  const art = dummy();
  const ART = new Proxy({ W: 640, H: 360, RS: 3, A: { x0: 16, y0: 44, x1: 624, y1: 338 }, TAU: Math.PI * 2, rng: function (seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  } }, {
    get: function (t, k) { return k in t ? t[k] : art[k]; },
  });
  const window = {
    addEventListener: function () {},
    localStorage: {
      getItem: function (k) { return k in store ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
    },
  };
  // nel browser "window" è l'oggetto globale: DATA, FloorGen e Contracts ci si appendono
  const ctx = vm.createContext(Object.assign(window, { document: { getElementById: dummy }, ART: ART, Sfx: dummy(), console: { info: function () {}, warn: function () {}, error: function () {} } }));
  vm.runInContext('var window = this;', ctx);
  ['error', 'i18n', 'data', 'floorgen', 'contracts', 'core', 'world', 'engine', 'enemies', 'bosses', 'combat', 'items', 'melee', 'actives', 'gimmicks', 'events'].forEach(function (n) {
    const file = path.join(__dirname, '..', 'js', n + '.js');
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  });
  return { run: function (code) { return vm.runInContext(code, ctx); }, store: store, ctx: ctx };
}

// porta il gioco in una stanza di combattimento del piano 1
const HELPERS = `
  function settle() {
    for (let i = 0; i < 60; i++) {
      G.player.iframe = 9;
      G.enemies.forEach(function (e) { e.dead = true; });
      G.room.reinforce.forEach(function (r) { r.done = true; });
      update(0.05);
    }
  }
  function goCombat(opts) {
    toMenu(); startRun();
    // warp rigenera la mappa: il nodo va cercato in quella nuova
    warp(1, null, Object.assign({ type: 'combat' }, opts));
  }`;

let passed = 0;
// --part 1/4: una prova ogni quattro, per lanciare le parti insieme
const part = (process.argv[process.argv.indexOf('--part') + 1] || '').match(/^(\d+)\/(\d+)$/);
let count = 0;
function test(name, fn) {
  if (part && count++ % +part[2] !== part[1] - 1) return;
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n      ' + (e && e.message)); process.exitCode = 1; }
}

console.log('GIOCO');
const SEED = 'Math.random = (function () { let a = 99; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();';
test('imboscata: la stanza paga la pulizia una volta sola', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  // l'imboscata scatta prendendo l'oggetto nella stanza del tesoro
  g.run('goCombat(); G.room.mod = "tesoro"; G.room.itemSpec = { id: "stivali", spawned: false, taken: false }; settle();');
  const before = g.run('({ flawless: G.runStats.flawless, rooms: G.roomsCleared })');
  g.run('const rnd = Math.random; Math.random = function () { return 0.01; }; openChest(G.chests[0]); Math.random = rnd;');
  assert.strictEqual(g.run('G.door.state'), 'closed', 'l\'imboscata non è scattata');
  g.run('G.pickups = G.pickups.filter(function (p) { return p.kind !== "coin"; });');
  const credits = g.run('G.runCredits');
  g.run('G.room.reinforce.forEach(function (r) { r.done = true; }); G.enemies = [];');
  g.run('for (let i = 0; i < 60; i++) update(0.05);');
  assert.strictEqual(g.run('G.door.state'), 'open');
  assert.strictEqual(g.run('G.runCredits'), credits, 'crediti pagati due volte');
  assert.strictEqual(g.run('G.runStats.flawless'), before.flawless, 'stanza senza danni contata due volte');
  assert.strictEqual(g.run('G.roomsCleared'), before.rooms, 'stanza contata due volte');
});
test('stanza segreta: si rientra finché l\'oggetto è sul piedistallo', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat({ secret: true }); settle();');
  assert.ok(g.run('!!G.room.crack'), 'nessuna crepa nella stanza');
  g.run('breakCrack(); settle();');
  assert.strictEqual(g.run('G.inSecret'), true);
  const leave = 'G.trans = { kind: "door", dir: "S", target: "back" }; finishTransitionOut(); settle();';
  const nearCrack = 'G.player.x = G.room.crack.px; G.player.y = G.room.crack.py; updateInteract();';
  g.run(leave); g.run(nearCrack);
  assert.strictEqual(g.run('G.interact && G.interact.type'), 'crack', 'non si può rientrare');
  g.run('doInteract(); settle();');
  assert.strictEqual(g.run('G.inSecret'), true);
  assert.strictEqual(g.run('G.chests.length'), 1, 'oggetto sparito');
  assert.strictEqual(g.run('G.chests[0].kind'), 'item');
  g.run('openChest(G.chests[0]);');
  g.run(leave); g.run(nearCrack);
  assert.ok(g.run('!G.interact || G.interact.type !== "crack"'), 'la crepa resta attiva a oggetto preso');
});
test('stanza segreta: se la crepa non si raggiunge, la stanza si rigenera', function () {
  const g = loadGame();
  g.run(HELPERS);
  // il caso capita circa 3 volte su 1000: qui lo si provoca al primo tentativo, con una crepa dentro il muro
  g.run('var vera = placeCrackCandidate, chiamate = 0; placeCrackCandidate = function () {'
    + ' return chiamate++ ? vera.apply(this, arguments) : { side: "L", y: 9999, broken: false, px: 0, py: 9999 }; };');
  g.run('goCombat({ secret: true });');
  assert.ok(g.run('chiamate > 1'), 'la stanza non è stata rigenerata');
  assert.ok(g.run('!!G.room.crack && G.room.crack.y < 9999'), 'nessuna crepa raggiungibile');
});
test('salvataggio illeggibile: viene conservata una copia', function () {
  const g = loadGame({ mdf_save_v3: '{"credits":500' });
  g.run('saveGame();');
  assert.strictEqual(g.store.mdf_save_v3_corrotto, '{"credits":500');
});
test('salvataggio valido: viene riletto senza copie', function () {
  const g = loadGame({ mdf_save_v3: '{"credits":500}' });
  assert.strictEqual(g.run('SAVE.credits'), 500);
  assert.ok(!('mdf_save_v3_corrotto' in g.store));
});

test('nuovi potenziamenti: Rimbalzo, Ultimo colpo, Tuffo', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle();');
  // Rimbalzo: il colpo parte con un rimbalzo e si riflette sul muro
  g.run('G.player.ups.rimbalzo = 1; G.player.wep.primary.mag = 6; G.player.wep.primary.reloading = false; G.player.fireCD = 0; G.pb.length = 0; tryFire(G.player);');
  assert.strictEqual(g.run('G.pb[G.pb.length - 1].bounce'), 1, 'il colpo non ha il rimbalzo');
  assert.strictEqual(g.run('(function () { const b = { x: A.x0 + 1, y: 200, px: A.x0 + 1, py: 200, vx: -300, vy: 0, r: 3, bounce: 1, life: 1, ang: Math.PI, hit: [], hitProps: [] }; const hit = bounceWall(b); return hit && b.vx > 0 && b.bounce === 0; })()'), true, 'il proiettile non si riflette sul muro');
  // Rimbalzo: dopo il muro il proiettile punta a un bandita vicino, fa +1 danno e vive di piu
  const ric = g.run('(function () { const b = { x: A.x0 + 1, y: 200, px: A.x0 + 1, py: 200, vx: -300, vy: 0, r: 3, dmg: 1, bounce: 1, life: 0.2, ang: Math.PI, hit: [], hitProps: [] }; const foe = { x: A.x0 + 120, y: 120, vx: 0, vy: 0, dead: false, state: "chase", r: 8, hp: 3, type: "bandito" }; G.enemies.push(foe); bounceWall(b); const ang = Math.atan2(b.vy, b.vx), toFoe = Math.atan2((foe.y - 2) - b.y, foe.x - b.x); const out = { aim: Math.abs(angDiff(ang, toFoe)), dmg: b.dmg, life: b.life, r: b.r }; G.enemies.pop(); return out; })()');
  assert.ok(ric.aim < 0.01, 'Rimbalzo: il proiettile rimbalzato non punta al bandita');
  assert.strictEqual(ric.dmg, 2, 'Rimbalzo: +1 danno dopo il rimbalzo errato');
  assert.strictEqual(ric.life, 0.55, 'Rimbalzo: durata dopo il rimbalzo errata');
  // Tuffo: senza il potenziamento non si spara in capriola, con Tuffo sì
  g.run('G.player.rollT = 0.2; G.player.fireCD = 0; G.pb.length = 0; G.player.wep.primary.mag = 6; G.player.wep.primary.reloading = false; tryFire(G.player);');
  assert.strictEqual(g.run('G.pb.length'), 0, 'senza Tuffo non si spara in capriola');
  g.run('G.player.ups.tuffo = 1; G.player.fireCD = 0; G.pb.length = 0; tryFire(G.player);');
  assert.strictEqual(g.run('G.pb.length'), 1, 'Tuffo permette il colpo in capriola');
  // Ultimo colpo: ultimo proiettile del tamburo con danno e nemici colpiti in più
  const base = g.run('({ dmg: DATA.WEAPONS.revolver.dmg, pierce: DATA.WEAPONS.revolver.pierce || 1 })');
  const res = g.run('(function () { const p = G.player; p.rollT = 0; p.ups.ultimo = 1; p.wep.primary.mag = 1; p.wep.primary.reloading = false; p.fireCD = 0; G.pb.length = 0; tryFire(p); const b = G.pb[G.pb.length - 1]; return { dmg: b.dmg, pierce: b.pierce, kind: b.kind }; })()');
  assert.strictEqual(res.dmg, base.dmg + 2, 'Ultimo colpo: danno errato');
  assert.strictEqual(res.pierce, 3, 'Ultimo colpo: deve colpire 3 banditi in totale');
  assert.strictEqual(res.kind, 'heavy', 'Ultimo colpo: proiettile non pesante');
  // copia extra di Ultimo colpo: +1 danno e +1 bandito
  const res2 = g.run('(function () { const p = G.player; p.rollT = 0; p.ups.ultimo = 2; p.wep.primary.mag = 1; p.wep.primary.reloading = false; p.fireCD = 0; G.pb.length = 0; tryFire(p); const b = G.pb[G.pb.length - 1]; return { dmg: b.dmg, pierce: b.pierce }; })()');
  assert.strictEqual(res2.dmg, base.dmg + 3, 'Ultimo colpo liv. 2: danno errato');
  assert.strictEqual(res2.pierce, 4, 'Ultimo colpo liv. 2: nemici colpiti errati');
});

test('Traforo: il revolver colpisce un nemico in più', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle();');
  const r = g.run('(function () { const p = G.player; p.ups.perforante = 1; p.rollT = 0; p.wep.primary.mag = 6; p.wep.primary.reloading = false; p.fireCD = 0; G.pb.length = 0; tryFire(p); return G.pb[G.pb.length - 1].pierce; })()');
  assert.strictEqual(r, 2, 'Traforo 1: il proiettile deve colpire 2 nemici');
  // il secondo bandito colpito subisce +1 danno
  const dmg = g.run('(function () { const mk = function () { return { x: 200, y: 200, vx: 0, vy: 0, dead: false, state: "chase", r: 8, hp: 10, maxHp: 10, type: "bandito", ai: "bandito", flash: 0, kx: 0, ky: 0, t: 0, aim: 0, shootCD: 9, atkCD: 9, stateT: 0, stunT: 0 }; }; const a = mk(), b2 = mk(); G.enemies.push(a, b2); const b = { x: 200, y: 200, vx: 100, vy: 0, dmg: 1, pierce: 2, pierceMax: 2, knock: 10, hit: [], hitProps: [] }; hitEnemy(a, b); b.pierce--; hitEnemy(b2, b); const out = { a: a.hp, b: b2.hp }; G.enemies.pop(); G.enemies.pop(); return out; })()');
  assert.strictEqual(dmg.a, 9, 'Traforo: il primo bandito subisce il danno base');
  assert.strictEqual(dmg.b, 8, 'Traforo: il secondo bandito subisce +1 danno');
  const dmg3 = g.run('(function () { const mk = function () { return { x: 200, y: 200, vx: 0, vy: 0, dead: false, state: "chase", r: 8, hp: 10, maxHp: 10, type: "bandito", ai: "bandito", flash: 0, kx: 0, ky: 0, t: 0, aim: 0, shootCD: 9, atkCD: 9, stateT: 0, stunT: 0 }; }; const a = mk(), b2 = mk(), c = mk(); G.enemies.push(a, b2, c); const b = { x: 200, y: 200, vx: 100, vy: 0, dmg: 1, pierce: 3, pierceMax: 3, knock: 10, hit: [], hitProps: [] }; hitEnemy(a, b); b.pierce--; hitEnemy(b2, b); b.pierce--; hitEnemy(c, b); const out = { a: a.hp, b: b2.hp, c: c.hp }; G.enemies.pop(); G.enemies.pop(); G.enemies.pop(); return out; })()');
  assert.strictEqual(dmg3.c, 7, 'Traforo: il terzo bandito subisce +2 danni');
});

test('Mirino dorato: solo il primo colpo del tamburo fa più danno', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle();');
  const r = g.run('(function () { const p = G.player; p.ups.mira = 2; p.rollT = 0; p.wep.primary.mag = 6; p.wep.primary.reloading = false; p.fireCD = 0; G.pb.length = 0; tryFire(p); const first = G.pb[G.pb.length - 1].dmg; p.fireCD = 0; tryFire(p); const second = G.pb[G.pb.length - 1].dmg; return { first: first, second: second }; })()');
  assert.strictEqual(r.first, 1 + 4, 'Mirino dorato: il primo colpo deve fare +4 a livello 2');
  assert.strictEqual(r.second, 1, 'Mirino dorato: il secondo colpo non ha bonus');
});

test('Calibro: +1 danno ma cadenza ridotta', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle();');
  const r = g.run('(function () { const p = G.player; p.ups.calibro = 1; p.wep.primary.mag = 6; const fire = modFire(p); p.wep.primary.mag = 6; p.rollT = 0; p.wep.primary.reloading = false; p.fireCD = 0; G.pb.length = 0; tryFire(p); return { fire: fire, dmg: G.pb[G.pb.length - 1].dmg }; })()');
  assert.strictEqual(r.dmg, 2, 'Calibro: danno errato');
  assert.ok(Math.abs(r.fire - 1.2) < 1e-6, 'Calibro: cadenza attesa 1.2, vista ' + r.fire);
});

test('Tiro in tuffo: colpi in capriola più forti e gratis', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle();');
  const r = g.run('(function () { const p = G.player; p.ups.tuffo = 2; p.wep.primary.mag = 6; p.wep.primary.reloading = false; p.rollT = 0.2; p.fireCD = 0; G.pb.length = 0; tryFire(p); const b = G.pb[G.pb.length - 1]; const solo = { dmg: b.dmg, tuffo: b.tuffo, mag: p.wep.primary.mag }; return { solo: solo }; })()');
  assert.strictEqual(r.solo.dmg, 1 + 2, 'Tuffo 2: +2 danni in capriola');
  assert.strictEqual(r.solo.tuffo, true, 'Tuffo: il colpo non è marcato');
  assert.strictEqual(r.solo.mag, 6, 'Tuffo: il colpo in capriola non deve consumare munizioni');
});

test('bottino: cambia carte e salta il bottino', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  g.run('goCombat({ chest: true }); G.room.chestSpec.cards = true; settle();');
  g.run('openChest(G.chests[0]);');
  const before = g.run('G.loot.cards.map(function (c) { return c.id; })');
  assert.strictEqual(g.run('G.loot.rerollsLeft'), 1, 'una sola risposta');
  assert.strictEqual(g.run('rerollLoot()'), true, 'il cambio carte non funziona');
  const after = g.run('G.loot.cards.map(function (c) { return c.id; })');
  assert.notDeepStrictEqual(after, before, 'le carte non sono cambiate');
  assert.strictEqual(g.run('G.loot.rerollsLeft'), 0, 'resta un cambio');
  assert.strictEqual(g.run('rerollLoot()'), false, 'secondo cambio non consentito');
  g.run('G.player.hp = G.player.maxHp - 1;');
  assert.strictEqual(g.run('skipLoot()'), true, 'salto del bottino non riuscito');
  assert.strictEqual(g.run('G.state'), 'playing', 'stato errato dopo il salto');
  assert.strictEqual(g.run('G.player.hp'), g.run('G.player.maxHp'), 'il salto non cura 1 vita');
});

test('bottega: una per piano, si compra in dollari e solo una volta', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('toMenu(); startRun();');
  for (let f = 1; f <= 4; f++) for (let i = 0; i < 30; i++) {
    assert.strictEqual(g.run('makeFloorPlan(' + f + ').nodes.filter(function (n) { return n.type === "shop"; }).length'), 1, 'botteghe al piano ' + f);
  }
  g.run('warp(1, null, { type: "shop" }); G.enemies.length = 0; settle();');
  assert.strictEqual(g.run('G.room.kind'), 'shop');
  assert.strictEqual(g.run('G.enemies.length'), 0, 'nemici nella bottega');
  assert.strictEqual(g.run('G.door.state'), 'open', 'la bottega non deve chiudere le porte');
  assert.strictEqual(g.run('G.chests.length'), 4, 'la bottega deve avere 4 offerte');
  assert.notStrictEqual(g.run('G.chests[2].spec.id'), g.run('G.chests[3].spec.id'), 'due volte lo stesso oggetto');
  // la merce si raggiunge a piedi
  assert.ok(g.run('G.chests.every(function (c) { return !hitCollider(c.x, c.y + 16, G.player.r); })'), 'merce coperta');
  const buy = 'G.chests.find(function (c) { return c.spec.id === "cura"; })';
  g.run('G.coins = 0; G.player.hp = G.player.maxHp - 1; SAVE.credits = 500;');
  assert.strictEqual(g.run('buyItem(' + buy + ')'), false, 'si compra senza dollari');
  g.run('G.coins = 100;');
  assert.strictEqual(g.run('buyItem(' + buy + ')'), true, 'acquisto cura non riuscito');
  assert.strictEqual(g.run('G.coins'), 100 - g.run('CFG.shop.heal'));
  assert.strictEqual(g.run('SAVE.credits'), 500, 'i crediti del rifugio non si toccano');
  assert.strictEqual(g.run('G.player.hp'), g.run('G.player.maxHp'), 'la cura non ha curato');
  // un oggetto comprato entra tra quelli del giocatore; rientrando la merce venduta non torna
  g.run('var it = G.chests[2], itId = it.spec.id; openChest(it); settle();');
  assert.strictEqual(g.run('G.player.ups[itId]'), 1, 'oggetto pagato ma non preso');
  g.run('G.chests.length = 0; respawnRewards(G.room);');
  assert.ok(g.run('G.chests.every(function (c) { return c.spec.id !== "cura" && c.spec.id !== itId; })'), 'merce venduta di nuovo in vendita');
});

test('dollari: si raccolgono, si azzerano a ogni corsa e non toccano i crediti', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle(); var cr = SAVE.credits; G.pickups.length = 0; G.coins = 0; dropCoins(320, 200, 9);');
  assert.strictEqual(g.run('G.pickups.reduce(function (n, p) { return n + p.value; }, 0)'), 9);
  // uscendo dalla stanza finiscono in tasca
  g.run('pocketCoins();');
  assert.strictEqual(g.run('G.coins'), 9);
  assert.strictEqual(g.run('G.pickups.length'), 0);
  assert.strictEqual(g.run('SAVE.credits'), g.run('cr'));
  g.run('startRun();');
  assert.strictEqual(g.run('G.coins'), 0, 'la corsa nuova non parte da zero');
});

test('porta del boss: si passa subito al piano dopo', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); settle(); G.floor = 1; G.trans = { kind: "door", dir: "N", target: "next" }; finishTransitionOut();');
  assert.strictEqual(g.run('G.floor'), 2);
});

test('sfida del giorno: stessa data, stessa mappa', function () {
  const g = loadGame();
  const a = g.run('(function () { toMenu(); startRun({ daily: true }); const b1 = G.floorPlan.bossId; const n1 = G.floorPlan.nodes.map(function (n) { return n.id + ":" + n.gx + ":" + n.gy; }).join(","); const mod = G.runMod ? G.runMod.id : ""; const d = G.daily.dateKey; toMenu(); return { key: d, map: n1, boss: b1, mod: mod }; })()');
  const b = g.run('(function () { toMenu(); startRun({ daily: true }); const b1 = G.floorPlan.bossId; const n1 = G.floorPlan.nodes.map(function (n) { return n.id + ":" + n.gx + ":" + n.gy; }).join(","); const mod = G.runMod ? G.runMod.id : ""; const d = G.daily.dateKey; toMenu(); return { key: d, map: n1, boss: b1, mod: mod }; })()');
  assert.strictEqual(a.key, b.key);
  assert.strictEqual(a.map, b.map, 'mappa diversa nella stessa data');
  assert.strictEqual(a.boss, b.boss);
  assert.strictEqual(a.mod, b.mod);
  assert.strictEqual(g.run('G.daily'), null, 'la sfida del giorno resta attiva dopo il ritorno al menu');
});

test('prima corsa: un clic per giocare, oggetto all\'ingresso, poi il rifugio si apre', function () {
  const g = loadGame();
  g.run(HELPERS);
  assert.strictEqual(g.run('SAVE.finished'), false);
  g.run('toMenu(); startRun();');
  assert.strictEqual(g.run('G.chests.filter(function (c) { return c.kind === "item"; }).length'), 1);
  g.run('goCombat(); G.player.dead = true; G.deathT = 2; update(0.05);');
  assert.strictEqual(g.run('G.state'), 'gameover');
  assert.strictEqual(g.run('SAVE.finished'), true);
  g.run('toMenu(); startRun();');
  assert.strictEqual(g.run('G.chests.length'), 0, 'oggetto di benvenuto anche dopo la prima corsa');
});

test('salvataggi vecchi: rifugio aperto, skin classica, volume riletto', function () {
  const g = loadGame({ mdf_save_v3: JSON.stringify({ runs: 3, skin: 'nero', skins: ['classico', 'nero'] }) });
  assert.strictEqual(g.run('SAVE.finished'), true);
  assert.strictEqual(g.run('SAVE.skin'), 'classico');
  assert.strictEqual(g.run('SAVE.skins.length'), 2, 'le skin comprate restano');
  const fresh = loadGame({ mdf_save_v3: JSON.stringify({ lang: 'it' }) });
  assert.strictEqual(fresh.run('SAVE.finished'), false);
});

test('abbandona la corsa: serve premere due volte', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('pauseMenu.confirm = false;');
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8'), g.ctx, { filename: 'ui.js' });
  g.run('goCombat(); G.state = "playing"; pauseGame(); pauseActivate(5);');
  assert.strictEqual(g.run('G.state'), 'paused');
  g.run('const r = pauseRects().find(function (x) { return x.id === "abandon"; }); mouse.x = r.x + 2; mouse.y = r.y + 2; pauseClick();');
  assert.strictEqual(g.run('G.state'), 'menu');
});

// motore audio vero con un contesto finto: l'orologio si sposta a mano
function loadAudio() {
  const clock = { t: 0 };
  function node() {
    const param = { value: 0, setValueAtTime: function () {}, setTargetAtTime: function () {}, linearRampToValueAtTime: function () {}, exponentialRampToValueAtTime: function () {}, cancelScheduledValues: function () {} };
    return new Proxy({}, { get: function (o, k) {
      if (k in o) return o[k];
      if (k === 'connect' || k === 'disconnect' || k === 'start' || k === 'stop') return function () {};
      return param;
    } });
  }
  const ac = { state: 'running', sampleRate: 8000, destination: node(), get currentTime() { return clock.t; },
    createBuffer: function (c, n) { const d = new Float32Array(n); return { duration: n / 8000, getChannelData: function () { return d; } }; },
    decodeAudioData: function (b, ok) { ok({ duration: 0.5 }); } };
  ['Gain', 'DynamicsCompressor', 'BiquadFilter', 'Delay', 'BufferSource', 'Oscillator', 'StereoPanner'].forEach(function (n) { ac['create' + n] = node; });
  const errors = [], read = function (f) { return fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'); };
  const make = new Function('window', 'setInterval', 'atob', 'ErrorHandler', read('samples.js') + '\n' + read('audio.js') + '\nreturn { Sfx: Sfx };');
  const S = make({ AudioContext: function () { return ac; } }, function () { return 1; }, atob, { log: function (e) { errors.push(e); }, CATEGORY: {}, SEVERITY: {} }).Sfx;
  S.init();
  return { S: S, clock: clock, errors: errors, voices: function () { return S.audioInfo().voices; } };
}

test('audio: ogni suono chiamato dal gioco esiste e parte', function () {
  const dir = path.join(__dirname, '..', 'js'), names = {};
  fs.readdirSync(dir).filter(function (f) { return f !== 'audio.js' && f !== 'samples.js'; }).forEach(function (f) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    (src.match(/Sfx\.play\([^;]*?\)[;,]/g) || []).forEach(function (c) {
      // nei ternari contano solo i valori, non il confronto
      (c.replace(/===\s*'\w+'/g, '').match(/'(\w+)'/g) || []).forEach(function (n) { names[n.slice(1, -1)] = f; });
    });
    (src.match(/snd: '(\w+)'/g) || []).forEach(function (n) { names[n.slice(6, -1)] = f; });
  });
  assert.ok(Object.keys(names).length > 50, 'nomi trovati: ' + Object.keys(names).length);
  const a = loadAudio();
  Object.keys(names).forEach(function (n) {
    a.clock.t += 5;
    a.S.play(n, 100);
    assert.strictEqual(a.errors.length, 0, n + ': ' + (a.errors[0] && a.errors[0].message));
    assert.strictEqual(a.voices(), 1, n + ' (' + names[n] + ') non suona');
  });
});

test('audio: tetto di 16 voci, il danno passa sempre, gli impatti cedono', function () {
  const a = loadAudio(), S = a.S;
  // 3 partenze ogni 120 ms per gruppo
  a.clock.t = 1; S.play('enemyShoot'); S.play('enemyShoot'); assert.strictEqual(a.voices(), 1, 'stesso suono nello stesso istante');
  S.play('tiratoreShot'); S.play('sniperShot'); S.play('bossShot'); assert.strictEqual(a.voices(), 3, 'quarto sparo nemico');
  a.clock.t = 10; S.play('impact'); S.play('woodHit');
  // riempie le voci con suoni lunghi: gli impatti lasciano il posto
  ['itemGet', 'synergy', 'heal', 'victory', 'gameover', 'chestOpen', 'doorOpen', 'eliteDown', 'reloadStart', 'cock', 'shockwave', 'dash', 'zap', 'frenzy', 'slash', 'dodgeOk'].forEach(function (n) { S.play(n); });
  assert.strictEqual(a.voices(), 16);
  S.play('impact'); S.play('step'); S.play('coin'); assert.strictEqual(a.voices(), 16);
  const before = a.S.audioInfo().groups.join();
  assert.ok(before.indexOf('impact') < 0 && before.indexOf('minor') < 0 && before.indexOf('coin') < 0, before);
  S.play('hurt'); assert.ok(S.audioInfo().groups.indexOf('hurt') >= 0, 'il danno non si sente');
  assert.strictEqual(a.voices(), 16);
  a.clock.t = 20; S.play('step'); assert.strictEqual(a.voices(), 1, 'le voci finite non si liberano');
});

test('tasti rimappati: il comando usa il nuovo tasto', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('toMenu(); startRun(); SAVE.keys.reload = "KeyF"; keys.KeyF = true;');
  assert.strictEqual(g.run('keyDown("reload")'), true, 'il nuovo tasto non risponde');
  assert.strictEqual(g.run('isGameKey("KeyF", "reload")'), true);
  assert.strictEqual(g.run('isGameKey("KeyR", "reload")'), false, 'il vecchio tasto risponde ancora');
  g.run('keys.KeyF = false; SAVE.keys = freshKeys();');
  assert.strictEqual(g.run('isGameKey("KeyR", "reload")'), true);
});

test('interfaccia: menu, pausa, tasti e bottino si disegnano', function () {
  const g = loadGame();
  g.run(HELPERS);
  // carica ui.js e chiama le schermate nuove con un contesto grafico finto
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'icons.js'), 'utf8'), g.ctx, { filename: 'icons.js' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8'), g.ctx, { filename: 'ui.js' });
  g.run('var __g = (function () { const cache = {}; const fn = function () { return __g; }; return new Proxy(fn, { get: function (t, k) { if (k === Symbol.toPrimitive) return function () { return 0; }; if (!(k in cache)) cache[k] = __g; return cache[k]; }, apply: function () { return __g; } }); })();');
  g.run('toMenu(); drawMenu(__g, 1); G.state = "help"; drawHelp(__g, 1);');
  g.run('goCombat(); settle(); G.state = "playing"; drawPause(__g); G.state = "pausedKeys"; keyBind.sel = 1; keyBind.waiting = true; drawPausedKeys(__g); keyBind.waiting = false;');
  g.run('G.state = "playing"; G.chests.length = 0; G.room.chestSpec = { kind: "gold", spawned: true, taken: false, cards: true }; spawnChest("gold"); openChest(G.chests[0]); G.loot.t = 0; drawLoot(__g, 1); lootKey("KeyR", "R"); drawLoot(__g, 1); lootKey("KeyS", "S");');
  assert.strictEqual(g.run('G.state'), 'playing', 'il bottino non si salta col tasto S');
});

test('bacheca trofei: i quattro boss e il segreto', function () {
  const g = loadGame();
  g.run(HELPERS);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'icons.js'), 'utf8'), g.ctx, { filename: 'icons.js' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8'), g.ctx, { filename: 'ui.js' });
  g.run('I18N.setLang("it"); SAVE.bossKills = ["jefe", "toro", "reverendo", "verdugo"];');
  const lines = g.run('trophyLines()');
  assert.strictEqual(lines.length, 6, 'la bacheca deve elencare 4 boss, il segreto e un suggerimento');
  ['El Jefe', 'El Toro', 'Il Reverendo', 'El Verdugo', 'El Cuervo (segreto)'].forEach(function (n) {
    assert.ok(lines.some(function (l) { return l.indexOf(n) >= 0; }), 'la bacheca non elenca ' + n);
  });
  assert.ok(lines.every(function (l) { return l.indexOf('ancora in piedi') < 0; }), 'un boss battuto risulta ancora in piedi');
  g.run('I18N.setLang("en");');
  const en = g.run('trophyLines()');
  assert.ok(en.some(function (l) { return l.indexOf('The Reverend') >= 0; }), 'Il Reverendo non viene tradotto');
  assert.ok(en.some(function (l) { return l.indexOf('El Cuervo (secret)') >= 0; }), 'El Cuervo non viene tradotto');
  g.run('I18N.setLang("it");');
});

test('boss segreto: nei piani 2 e 3, non nel quarto', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('toMenu(); startRun(); warp(2, "combat", { secret: true }); settle(); breakCrack(); settle();');
  assert.strictEqual(g.run('G.room.defs.sb && G.room.defs.sb.id'), 'cuervo', 'El Cuervo manca nella stanza segreta del piano 2');
  g.run('warp(4, "combat", { secret: true }); settle(); breakCrack(); settle();');
  assert.strictEqual(g.run('G.room.defs.sb'), null, 'El Cuervo compare nella stanza segreta del piano 4');
});

test('pausa: lo scuotimento cicla col click e con Invio', function () {
  const g = loadGame();
  g.run(HELPERS);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'icons.js'), 'utf8'), g.ctx, { filename: 'icons.js' });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8'), g.ctx, { filename: 'ui.js' });
  g.run('toMenu(); startRun(); pauseGame();');
  assert.strictEqual(g.run('G.state'), 'paused');
  // dal massimo ('Pieno', predefinito) un click deve scendere, non restare fermo
  g.run('SAVE.shake = 1; mouse.x = 172; mouse.y = 183;');
  g.run('pauseClick();');
  assert.strictEqual(g.run('SAVE.shake'), 0, 'il click su Scuotimento dal massimo non cambia il valore');
  g.run('pauseClick();');
  assert.strictEqual(g.run('SAVE.shake'), 0.5);
  g.run('pauseClick();');
  assert.strictEqual(g.run('SAVE.shake'), 1);
  g.run('pauseMenu.sel = 3; pauseActivate(3);');
  assert.strictEqual(g.run('SAVE.shake'), 0, 'Invio sulla riga deve ciclare il livello');
  g.run('pauseKey("ArrowLeft");');
  assert.strictEqual(g.run('SAVE.shake'), 0, 'la freccia al minimo non deve scendere sotto 0');
});

test('stanze evento: duello, prigioniero, poker e patto', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('function goEvent(type) { toMenu(); startRun(); warp(1, null, { type: type, secret: false }); G.state = "playing"; G.player.iframe = 0; }');
  g.run('goEvent("duel")');
  assert.strictEqual(g.run('G.door.state'), 'open', 'prima di accettare si passa');
  // vittoria: clic dopo il segnale
  g.run('startEvent(); mouse.down = false; for (let i = 0; i < 200 && G.room.ev.phase === "wait"; i++) updateEvent(0.02); mouse.down = true; updateEvent(0.02);');
  assert.strictEqual(g.run('G.chests.length'), 1);
  // clic in anticipo: si combatte
  g.run('mouse.down = false; goEvent("duel"); startEvent(); mouse.down = true; updateEvent(0.02);');
  assert.strictEqual(g.run('G.enemies.length'), 1);
  assert.strictEqual(g.run('G.door.state'), 'closed');
  // prigioniero: porte chiuse, banda, poi premio
  g.run('mouse.down = false; goEvent("prisoner"); startEvent(); update(0.05);');
  assert.strictEqual(g.run('G.door.state'), 'closed');
  g.run('settle()');
  assert.strictEqual(g.run('G.chests.length'), 1);
  assert.strictEqual(g.run('G.door.state'), 'open');
  // poker: si paga e la scelta chiude la schermata
  g.run('goEvent("poker"); G.coins = 100; startEvent(); pickLootCard(0);');
  assert.strictEqual(g.run('G.state'), 'playing');
  assert.ok(g.run('G.room.ev.done'));
  // patto: rifiutare non costa niente
  g.run('goEvent("pact"); startEvent(); skipLoot();');
  assert.strictEqual(g.run('G.state'), 'playing');
  g.run('startEvent(); pickLootCard(0);');
  assert.strictEqual(g.run('G.player.maxHp'), 4);
});

test('potenziamenti: fuoco, lazo, candelotto', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); G.state = "playing"; applyUpgrade("fuoco"); applyUpgrade("lazo"); applyUpgrade("dinamite");');
  g.run('var e = G.enemies[0]; e.state = "chase"; e.hp = e.maxHp = 50; delete e.shieldHp; e.type = "bandito"; e.speed = 60; var v = e.speed; e.kx = 0; hitEnemy(e, { dmg: 1, vx: 100, vy: 0, x: e.x, y: e.y, r: 2 });');
  assert.ok(g.run('e.kx < 0 && e.speed < v'), 'il lazo tira e rallenta');
  g.run('for (let i = 0; i < 30; i++) updateBurn(0.05);');
  assert.strictEqual(g.run('e.hp'), 48, 'colpo 1 piu fuoco 1, una volta sola');
  g.run('G.bombs = []; G.player.iframe = 0; for (let i = 0; i < 10; i++) { G.player.fireCD = 0; G.player.wep.primary.mag = 6; tryFire(G.player); }');
  assert.strictEqual(g.run('G.bombs.filter(function (b) { return b.friendly; }).length'), 1);
  const hp = g.run('G.player.hp');
  g.run('var b = G.bombs[0]; b.tx = G.player.x; b.ty = G.player.y; updateBombs(1);');
  assert.strictEqual(g.run('G.player.hp'), hp, 'il proprio candelotto non fa male');
});

// stanza vuota e piatta con i nemici messi a mano, per provare gli oggetti
const ARENA = `
  function arena(ids, foes) {
    // i colpi si provano in una stanza grande quanto lo schermo
    do goCombat(); while (G.room.sx !== 1 || G.room.sy !== 1);
    G.state = "playing"; G.enemies.length = 0;
    G.room.colliders = []; G.room.dyn = []; G.room.pits = []; G.room.bridges = []; G.room.puddles = []; G.room.reinforce = []; G.room.solids = []; G.room.visStatic = []; G.room.grid = buildWalkGrid(G.room);
    G.room.hazard = null; G.room.track = null; G.ball = null;
    G.pb = []; G.eb = []; G.bombs = []; G.zaps = []; G.booms = [];
    const p = G.player; p.x = 200; p.y = 180; p.aim = 0; p.iframe = 0; p.fireCD = 0; p.ups = {}; p.syn = {};
    ids.forEach(function (id) { applyUpgrade(id); });
    (foes || []).forEach(function (f) { const e = makeEnemy("melee", 0, f[0], f[1], Math.random, false); e.state = "chase"; e.hp = e.maxHp = f[2] || 50; G.enemies.push(e); });
  }
  function shoot() { const p = G.player; p.fireCD = 0; p.wep.primary.mag = 6; p.wep.primary.reloading = false; tryFire(p); }
  function fly(s) { for (let i = 0; i < s * 60; i++) updateBullets(1 / 60); }
  function lost(i) { return G.enemies[i].maxHp - G.enemies[i].hp; }
`;
function arenaGame() { const g = loadGame(); g.run(HELPERS); g.run(SEED); g.run(ARENA); return g; }

test('oggetti: gli otto nuovi cambiano il colpo e si sommano', function () {
  const g = arenaGame();
  g.run('arena(["doppia"]); shoot();');
  assert.strictEqual(g.run('G.pb.length'), 2);
  g.run('arena(["ferro"]); shoot(); while (G.pb.length && !G.pb[0].back) updateBullets(1 / 60);');
  assert.ok(g.run('G.pb.length === 1'), 'il colpo torna');
  g.run('fly(3);');
  assert.strictEqual(g.run('G.pb.length'), 0, 'e viene ripreso');
  g.run('arena(["calamita"], [[330, 215]]); DATA.WEAPONS.revolver.spread = 0; shoot(); fly(0.6);');
  assert.ok(g.run('lost(0) >= 1'), 'la calamita curva il colpo');
  g.run('arena(["punte", "serpente"], [[300, 180]]); shoot(); while (!G.pb.some(function (b) { return b.shard; })) updateBullets(1 / 60);');
  assert.ok(g.run('G.pb.filter(function (b) { return b.shard; }).length === 2 && G.enemies[0].poisT > 0'), 'schegge e veleno insieme');
  g.run('arena(["serpente"], [[300, 180, 1], [330, 200]]); shoot(); poison(G.enemies[0]); fly(0.4);');
  assert.ok(g.run('G.enemies[0].dead && G.enemies[1].poisT > 0'), 'il veleno passa ai vicini');
  g.run('arena(["telegrafo"], [[300, 180], [340, 230]]); shoot(); fly(0.4);');
  assert.ok(g.run('lost(1) === 0.5'), 'la scossa salta');
  g.run('arena(["fiaschetta"]); for (let i = 0; i < 6; i++) shoot(); fly(2);');
  assert.strictEqual(g.run('G.room.puddles.length'), 1);
  g.run('for (let i = 0; i < 40; i++) updatePuddles(0.05);');
  assert.ok(g.run('G.room.puddles[0].burn > 0'), 'la pozza prende fuoco da sola');
  g.run('arena(["stella"], [[230, 176]]); G.eb = [{ x: 200, y: 206, px: 200, py: 206, vx: 0, vy: 0, r: 3, dmg: 1, life: 9 }]; for (let i = 0; i < 120; i++) updateStars(G.player, 1 / 60);');
  assert.ok(g.run('lost(0) >= 1 && G.eb.length === 0'), 'la stella ferisce e ferma');
});

test('sinergie: tutte e sedici fanno quello che dicono', function () {
  const g = arenaGame();
  g.run('DATA.WEAPONS.revolver.spread = 0;');
  const ok = function (code, msg) { assert.ok(g.run(code), msg); };
  g.run('arena(["fuoco", "fiaschetta"]); for (let i = 0; i < 6; i++) shoot(); fly(2);');
  ok('G.room.puddles[0].burn === 4', 'flambe');
  g.run('arena(["fuoco", "dinamite"]); boomStrike({ x: 300, y: 180, r: 30, friendly: true });');
  ok('G.room.puddles.length === 1 && G.room.puddles[0].flame', 'rogo');
  g.run('arena(["fuoco", "serpente"], [[300, 180], [325, 180]]); poison(G.enemies[0]); G.enemies[0].burnT = 0.01; updateBurn(0.05);');
  ok('G.booms.length === 1 && lost(1) >= 2', 'gas');
  g.run('arena(["telegrafo", "fiaschetta"], [[300, 180], [310, 190], [290, 170]]); spillWhisky(300, 180); shockPuddles(300, 180);');
  ok('lost(0) === 1 && lost(1) === 1 && lost(2) === 1', 'corto');
  g.run('arena(["telegrafo", "rimbalzo"], [[A.x1 - 40, 260]]); G.player.x = A.x1 - 120; shoot(); while (!G.zaps.length && G.pb.length) updateBullets(1 / 60);');
  ok('lost(0) >= 1', 'linea');
  g.run('arena(["punte", "rimbalzo"]); shoot(); while (G.pb.length === 1) updateBullets(1 / 60);');
  ok('G.pb.filter(function (b) { return b.shard; }).length === 2', 'flipper');
  g.run('arena(["ferro", "perforante"], [[260, 180], [300, 180], [340, 180]]); shoot(); fly(3);');
  ok('lost(0) >= 3 && lost(1) >= 2 && G.pb.length === 0', 'ritorno ' + g.run('[lost(0), lost(1), lost(2)].join()'));
  g.run('arena(["ferro", "calamita"]); shoot(); fly(1.8);');
  ok('G.pb.length === 1 && !!G.pb[0].orb', 'avvoltoi girano');
  g.run('{ const e = makeEnemy("melee", 0, 290, 200, Math.random, false); e.state = "chase"; e.hp = e.maxHp = 50; G.enemies.push(e); } fly(1);');
  ok('lost(0) >= 1 && G.pb.length === 0', 'avvoltoi si lanciano');
  g.run('arena(["lazo", "dinamite"], [[360, 180]]); spawnBomb(200, 180, 300, 180, 0.1, 5, 36, "dinamite"); G.bombs[0].friendly = true; updateBombs(0.2);');
  ok('G.bombs.length === 1 && G.enemies[0].kx < 0', 'pacco');
  g.run('for (let i = 0; i < 12; i++) updateBombs(0.05);');
  ok('G.bombs.length === 0 && G.booms.length === 1', 'pacco scoppia');
  g.run('arena(["calibro", "perforante"]); var box = { kind: "crate", big: true, rectMode: true, x: 260, y: 168, w: 24, h: 24, hp: 4, maxHp: 4, state: "idle", vx: 0, vy: 0, t: 0 }; G.room.dyn.push(box); shoot(); fly(0.3);');
  ok('box.state === "broken" && G.pb.length === 1 && G.pb[0].x > 300', 'cannone');
  g.run('arena(["doppia", "ultimo"]); G.player.wep.primary.mag = 1; tryFire(G.player);');
  ok('G.pb.length === 13', 'finale');
  g.run('arena(["doppia", "tuffo"]); G.player.rollT = 0.2; shoot();');
  ok('G.pb.length === 9', 'girandola');
  g.run('arena(["stella", "riflesso"], [[320, 180]]); { const s = starPos(G.player, 0); G.eb = [{ x: s.x, y: s.y, vx: -50, vy: 0, r: 3, dmg: 1, life: 9 }]; } updateStars(G.player, 0.001);');
  ok('G.eb.length === 0 && G.pb.length === 1 && G.pb[0].vx > 0', 'mittente');
  g.run('arena(["fuoco", "schivata"]); G.player.rollT = 0.2; updateItems(0.01); G.player.x += 30; updateItems(0.01);');
  ok('G.room.puddles.length === 2', 'scia');
  g.run('arena(["frenesia", "grilletto"]); G.player.frenzyT = 1; G.player.wep.primary.mag = 3; tryFire(G.player);');
  ok('G.player.wep.primary.mag === 3', 'raffica');
  g.run('arena(["cuore", "sangue"]); G.player.hp = 1; G.player.breathFloor = 0; damagePlayer(G.player, 1, 0, 0);');
  ok('!G.player.dead && G.player.hp === 1', 'respiro');
  g.run('G.player.iframe = 0; damagePlayer(G.player, 1, 0, 0);');
  ok('G.player.dead', 'respiro una sola volta');
});

test('oggetti: con tutto addosso il gioco regge e i colpi restano sotto il tetto', function () {
  const g = arenaGame();
  g.run('arena([], [[320, 150, 400], [360, 200, 400], [300, 260, 400], [420, 180, 400]]); DATA.UPGRADE_IDS.forEach(function (id) { applyUpgrade(id); applyUpgrade(id); }); var most = 0;');
  g.run('for (let i = 0; i < 900; i++) { G.player.iframe = 1; G.player.aim = i * 0.05; if (i % 8 === 0) shoot(); update(1 / 60); G.player.dead = false; if (G.state !== "playing") G.state = "playing"; most = Math.max(most, G.pb.length); }');
  assert.ok(g.run('most <= ITEM.maxShots + 14'), 'troppi colpi: ' + g.run('most'));
  assert.ok(g.run('G.room.puddles.length <= ITEM.maxPuddles + 1'));
  assert.ok(g.run('G.enemies.every(function (e) { return isFinite(e.hp) && isFinite(e.x); }) && G.pb.every(function (b) { return isFinite(b.x); })'));
});

test('arredi: la botte calciata stordisce e il whisky brucia solo i banditi', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); G.state = "playing"; G.enemies.length = 1; var e = G.enemies[0]; e.type = "bandito"; e.state = "chase"; e.hp = e.maxHp = 40; delete e.shieldHp;');
  g.run('var b = { kind: "barrel", big: true, x: e.x, y: e.y, r: 10, state: "idle", vx: 200, vy: 0, hp: 3, maxHp: 3 }; ramEnemy(b);');
  assert.ok(g.run('e.stunT > 1 && e.hp === 38 && b.state === "broken"'), 'la botte stordisce e va in pezzi');
  g.run('var q = G.room.puddles[G.room.puddles.length - 1]; G.pb = []; G.booms = []; G.fires = []; updatePuddles(0.1);');
  assert.strictEqual(g.run('q.burn'), 0);
  g.run('G.booms = [{ x: q.x, y: q.y, r: 20 }]; updatePuddles(0.1); G.booms = []; e.x = q.x; e.y = q.y; G.player.x = q.x; G.player.y = q.y; G.player.iframe = 0;');
  const hp = g.run('G.player.hp');
  g.run('updatePuddles(0.1);');
  assert.strictEqual(g.run('e.hp'), 37);
  assert.strictEqual(g.run('G.player.hp'), hp, 'il fuoco non fa male al giocatore');
});

test('stanze: ogni disposizione si genera e tutte le porte si raggiungono', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  const bad = g.run('(function () { const bad = []; for (const id in DATA.SHAPES) for (let i = 0; i < 24; i++) { const room = buildRoom({ floor: 2, node: i, theme: DATA.THEME_SHAPES.saloon.indexOf(id) < 0 && DATA.THEME_SHAPES.street.indexOf(id) >= 0 ? "street" : DATA.THEME_SHAPES.street.indexOf(id) < 0 && DATA.THEME_SHAPES.saloon.indexOf(id) >= 0 ? "saloon" : i % 2 ? "saloon" : "street", shapeId: id, kind: "combat", count: 6, secret: i % 3 === 0, secretSide: i % 2 ? "L" : "R", north: true }); if (!room) { bad.push(id + ": non si genera"); break; } if (room.spawnPoints.length !== 6) bad.push(id + ": pochi posti"); if (i % 3 === 0 && !room.crack) bad.push(id + ": senza crepa"); } return bad.join(", "); })()');
  assert.strictEqual(bad, '');
});

test('stanze: il dirupo ferma i piedi e non i colpi, la parete di legno si sfonda', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  g.run('goCombat(); G.enemies = []; function put(id, th) { G.room = buildRoom({ floor: 1, node: 1, theme: th, shapeId: id, kind: "combat", count: 2, north: true }); }');
  g.run('put("gola", "street"); var q = G.room.pits[0]; var who = { x: q.x + q.w / 2, y: q.y + q.h / 2 - 9 }; collide(who, 7);');
  assert.ok(g.run('who.y <= q.y - 6.9'), 'il dirupo deve respingere chi cammina');
  assert.ok(g.run('!hitCollider(q.x + q.w / 2, q.y + q.h / 2, 2) && hitCollider(q.x + q.w / 2, q.y + q.h / 2, 2, true)'));
  assert.ok(g.run('losClear(G.room, q.x + 40, q.y - 12, q.x + 40, q.y + q.h + 12)'), 'sopra il dirupo si vede');
  g.run('put("fort", "saloon"); var w = G.room.dyn.find(function (p) { return p.kind === "plank" && p.w > p.h; }); var cx = w.x + (w.x < 320 ? 8 : w.w - 8);');
  assert.ok(g.run('!losClear(G.room, cx, w.y - 6, cx, w.y + w.h + 6)'), 'la parete copre la vista');
  g.run('for (var i = 0; i < 3; i++) damageProp(w, 1, 0);');
  assert.ok(g.run('w.state === "broken" && losClear(G.room, cx, w.y - 6, cx, w.y + w.h + 6)'), 'tre colpi la aprono');
});

test('mappa del piano: ogni volta diversa, con qualche stanza speciale', function () {
  const g = loadGame();
  g.run(SEED);
  g.run('startRun();');
  const r = JSON.parse(g.run('(function () { const maps = new Set(); let big = 0; for (let i = 0; i < 40; i++) { const p = makeFloorPlan(1); maps.add(p.nodes.map(function (n) { return n.gx + ":" + n.gy + ":" + n.shapeId; }).join()); big += p.nodes.filter(function (n) { return n.w * n.h > 1; }).length; } return JSON.stringify({ maps: maps.size, big: big }); })()'));
  assert.strictEqual(r.maps, 40);
  assert.ok(r.big >= 40 && r.big <= 80, 'stanze speciali su 40 piani: ' + r.big);
});

test('stanze grandi: la forma corrisponde alle caselle e le porte stanno al centro di ognuna', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  const r = JSON.parse(g.run('(function () { const bad = [], seen = {}; toMenu(); startRun(); for (let i = 0; i < 70; i++) { const f = 1 + i % 4; G.floor = f; G.floorPlan = makeFloorPlan(f); G.rooms = {}; G.secretRooms = {};'
    + ' G.floorPlan.nodes.filter(function (n) { return n.w * n.h > 1; }).forEach(function (n) { G.node = n.id; enterNode(f, n.id, {}); const m = G.room; seen[m.shapeId] = 1;'
    + ' if (m.sx !== n.w || m.sy !== n.h || m.cut !== n.cut) bad.push("misura " + m.shapeId);'
    + ' const want = Object.keys(n.doors).filter(function (k) { return n.doors[k] != null; }).length; if (m.doors.length !== want) bad.push("porte " + m.shapeId);'
    + ' m.doors.forEach(function (d) { if (hitCollider(doorInside(d.key, 34).x, doorInside(d.key, 34).y, 8, true)) bad.push("ingombro " + m.shapeId + d.key); }); }); }'
    + ' return JSON.stringify({ bad: bad, seen: Object.keys(seen).sort() }); })()'));
  assert.deepStrictEqual(r.bad, []);
  assert.deepStrictEqual(r.seen, ['cratere', 'double', 'terrazzi', 'valico', 'vicolo', 'long', 'elle'].sort(), 'forme uscite: ' + r.seen);
});

test('stanze grandi: si esce camminando da ogni porta e si rientra da quella di fronte', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  const r = JSON.parse(g.run('(function () { const bad = [], keys = {}; toMenu(); startRun(); for (let i = 0; i < 40; i++) { G.floor = 2; G.floorPlan = makeFloorPlan(2); G.floorPlan.hasKey = true; G.rooms = {}; G.secretRooms = {};'
    + ' const n = G.floorPlan.nodes.find(function (o) { return o.w * o.h > 1; }); if (!n) continue;'
    + ' Object.keys(n.doors).filter(function (k) { return n.doors[k] != null; }).forEach(function (k) { G.node = n.id; enterNode(2, n.id, {}); G.enemies = []; G.room.reinforce = []; G.room.cleared = true; G.door.state = "open"; G.state = "playing"; keys[k] = 1;'
    + ' const at = doorInside(k, 8); G.player.x = at.x; G.player.y = at.y; updatePlayer(0.001); if (G.state !== "transitionOut") { bad.push("chiusa " + k); return; }'
    + ' finishTransitionOut(); if (G.node !== n.doors[k]) bad.push("meta " + k); const back = G.room.doors.find(function (d) { return Math.hypot(d.x - G.player.x, d.y - G.player.y) < 40; }); if (!back || back.target !== n.id) bad.push("ritorno " + k); }); }'
    + ' return JSON.stringify({ bad: bad, keys: Object.keys(keys).length }); })()'));
  assert.deepStrictEqual(r.bad, []);
  assert.strictEqual(r.keys, 8, 'porte provate: ' + r.keys);
});

test('ultimo respiro: il colpo mortale con altri proiettili in volo non blocca il gioco', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); G.enemies = []; var p = G.player; p.syn.respiro = true; p.breathFloor = -1; p.hp = 1; p.iframe = 0; p.rollIF = 0; G.eb = [0, 1, 2].map(function () { return { x: p.x, y: p.y - 3, vx: 1, vy: 0, r: 3, dmg: 1, life: 2 }; }); updateBullets(1 / 60);');
  assert.ok(g.run('p.hp === 1 && !p.dead && G.eb.length === 0'));
});

test('stanza a L: anche le porte sui muri interni si attraversano nei due versi', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  const r = JSON.parse(g.run('(function () { const bad = [], seen = {}; toMenu(); startRun(); for (let i = 0; i < 6000 && Object.keys(seen).length < 4; i++) { const plan = makeFloorPlan(2);'
    + ' const n = plan.nodes.find(function (o) { return o.cut && (o.cut === "SW" ? o.doors.S != null || o.doors.W1 != null : o.doors.S1 != null || o.doors.E1 != null) && !Object.keys(o.doors).every(function (k) { return seen[o.cut + k] || o.doors[k] == null; }); }); if (!n) continue;'
    + ' G.floor = 2; G.floorPlan = plan; plan.hasKey = true; G.rooms = {}; G.secretRooms = {};'
    + ' (n.cut === "SW" ? ["S", "W1"] : ["S1", "E1"]).forEach(function (k) { if (n.doors[k] == null || seen[n.cut + k]) return; seen[n.cut + k] = 1; G.node = n.id; enterNode(2, n.id, {}); G.enemies = []; G.room.reinforce = []; G.door.state = "open"; G.state = "playing";'
    + ' const at = doorInside(k, 9); G.player.x = at.x; G.player.y = at.y; updatePlayer(0.001); if (G.state !== "transitionOut") { bad.push("chiusa " + k); return; } finishTransitionOut(); if (G.node !== n.doors[k]) bad.push("meta " + k);'
    + ' const back = G.room.doors.find(function (d) { return Math.hypot(d.x - G.player.x, d.y - G.player.y) < 40; }); G.enemies = []; G.room.reinforce = []; G.door.state = "open"; G.state = "playing"; exitRoom(back.key); finishTransitionOut();'
    + ' const e = doorInside(k, 34); if (G.node !== n.id || Math.hypot(e.x - G.player.x, e.y - G.player.y) > 2) bad.push("ritorno " + k); if (hitCollider(G.player.x, G.player.y, 8, true)) bad.push("nel muro " + k); }); }'
    + ' return JSON.stringify({ bad: bad, seen: Object.keys(seen).sort() }); })()'));
  assert.deepStrictEqual(r.bad, []);
  assert.deepStrictEqual(r.seen, ['SEE1', 'SES1', 'SWS', 'SWW1']);
});

test('stanze grandi: i rinforzi entrano dalla loro porta', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  g.run('goCombat(); var room = buildRoom({ floor: 1, node: 1, theme: "street", shapeId: "double", kind: "combat", count: 2, w: 2, h: 2 }); room.doors = makeRoomDoors({ doors: { E1: 3, N: 4 } }, "combat"); G.room = room; G.enemies = []; spawnReinforcement(room, { type: "pistolero", door: "E1" });');
  assert.ok(g.run('G.enemies[0].x > A.x1 - 40 && Math.abs(G.enemies[0].y - 485) < 2'), 'il rinforzo non entra dalla seconda porta a est');
});

test('sfondi: resta in memoria solo la stanza in cui si e', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); var a = G.node; var b = G.floorPlan.nodes.find(function (n) { return n.id !== a; }).id; enterNode(1, b, {});');
  assert.strictEqual(g.run('G.rooms[a].bg'), null);
  assert.ok(g.run('!!G.room.bg'));
  g.run('enterNode(1, a, {});');
  assert.ok(g.run('!!G.room.bg && G.rooms[b].bg === null'));
});

test('a terra restano bossoli e bruciature, anche cambiando stanza', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); G.enemies = []; tryFire(G.player); addBoom(G.player.x, G.player.y, 40, 0.3); for (let i = 0; i < 90; i++) updateParticles(1 / 60);');
  assert.strictEqual(g.run('G.casings.length'), 0);
  assert.strictEqual(g.run('G.room.stains.length'), 2);
  g.run('var a = G.node; var b = G.floorPlan.nodes.find(function (n) { return n.id !== a; }).id; enterNode(1, b, {}); enterNode(1, a, {});');
  assert.strictEqual(g.run('G.room.stains.length'), 2);
});

test('il candelotto che uccide il boss non blocca il gioco con altre cariche in volo', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); var boss = makeEnemy("pistolero", 0, 300, 180, Math.random); boss.type = "boss"; boss.bossId = "jefe"; boss.state = "chase"; boss.phase = 3; boss.hp = 1; boss.maxHp = 40; G.enemies = [boss];');
  g.run('spawnBomb(300, 180, 100, 100, 9, 30, 30); spawnBomb(300, 180, 300, 180, 0.01, 30, 36, "dinamite"); G.bombs[1].friendly = true; updateBombs(0.05);');
  assert.ok(g.run('boss.dead'));
  g.run('boss.dead = false; boss.hp = 1; G.strikes = [{ x: 100, y: 100, t: 0, T: 9, r: 34 }, { x: 300, y: 180, t: 0, T: 0.01, r: 34 }]; updateHazards(0.05);');
  assert.ok(g.run('boss.dead'));
});

test('il barile rosso colpito da un proiettile esplode', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); G.enemies = []; G.player.x = 60; G.player.y = 300; G.room.colliders = []; G.room.dyn = []; var k = addDynCircle(G.room, "powder", 10, Math.random, { pushable: true, kickable: true, hp: 1, maxHp: 1, fuse: -1 }); k.x = 300; k.y = 180;');
  g.run('G.pb = [{ x: 270, y: 180, px: 270, py: 180, vx: 400, vy: 0, r: 2, dmg: 1, life: 1, pierce: 1, hit: [], hitProps: [], bounce: 0 }]; updateBullets(0.1);');
  assert.ok(g.run('k.fuse >= 0'), 'la miccia deve partire');
  g.run('updateDynProps(0.3);');
  assert.ok(g.run('k.state === "broken" && G.booms.length > 0'), 'deve esplodere');
  g.run('G.room.dyn = []; var k2 = addDynCircle(G.room, "powder", 10, Math.random, { hp: 1, maxHp: 1, fuse: -1 }); k2.x = 300; k2.y = 180;');
  g.run('G.eb = [{ x: 270, y: 180, px: 270, py: 180, vx: 400, vy: 0, r: 3, dmg: 1, life: 1 }]; updateBullets(0.1);');
  assert.ok(g.run('k2.fuse >= 0 && G.eb.length === 0'), 'anche il colpo nemico accende la miccia');
});

test('piedistallo: l\'oggetto si prende una sola volta', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  g.run('goCombat(); G.room.itemSpec = { id: "stivali", spawned: false, taken: false }; settle();');
  g.run('var c = G.chests.find(function (c) { return c.kind === "item"; }); openChest(c); openChest(c);');
  assert.strictEqual(g.run('G.player.ups.stivali'), 1, 'oggetto preso due volte');
  g.run('enterNode(G.floor, G.node, {});');
  assert.strictEqual(g.run('G.chests.length'), 0, 'l\'oggetto preso ricompare');
});

test('piedistallo: se lo lasci, rientrando è lo stesso oggetto', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat(); G.room.itemSpec = { id: null, spawned: false, taken: false }; settle();');
  const id = g.run('G.room.itemSpec.id');
  assert.ok(id, 'nessun oggetto sorteggiato');
  g.run('enterNode(G.floor, G.node, {});');
  // pulendo la stanza puo' comparire anche una cassa: qui conta solo il piedistallo
  assert.strictEqual(g.run('G.chests.filter(function (c) { return c.kind === "item"; }).length'), 1);
  assert.strictEqual(g.run('G.chests.filter(function (c) { return c.kind === "item"; })[0].spec.id'), id);
});

test('boss: lascia un oggetto e il forziere senza potenziamenti', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('toMenu(); startRun(); warp(1, null, { type: "boss" }); settle();');
  assert.deepStrictEqual(g.run('G.chests.map(function (c) { return c.kind; }).join()'), 'item,boss');
  g.run('openChest(G.chests[1]);');
  assert.ok(g.run('!G.loot || G.loot.cards.every(function (c) { return c.type === "weapon"; })'), 'il forziere del boss offre potenziamenti');
});

test('chiave: la porta del boss resta chiusa finché non pulisci la stanza elite', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run(SEED);
  g.run('goCombat(); var plan = G.floorPlan; var vicino = plan.nodes.find(function (n) { return n.id !== plan.bossId && Object.keys(n.doors).some(function (d) { return n.doors[d] === plan.bossId; }); });'
    + ' if (vicino.type === "elite") vicino.type = "combat";'
    + ' if (!plan.nodes.some(function (n) { return n.type === "elite"; })) plan.nodes.find(function (n) { return n.type === "combat" && n !== vicino && !n.secret; }).type = "elite";'
    + ' var porta = Object.keys(vicino.doors).find(function (d) { return vicino.doors[d] === plan.bossId; });'
    + ' var elite = plan.nodes.find(function (n) { return n.type === "elite"; });');
  assert.ok(g.run('!!elite'), 'il piano non ha una stanza elite');
  g.run('enterNode(1, vicino.id, {}); settle(); G.state = "playing"; exitRoom(porta);');
  assert.strictEqual(g.run('G.state'), 'playing', 'si passa senza chiave');
  g.run('enterNode(1, elite.id, {}); settle();');
  assert.strictEqual(g.run('G.floorPlan.hasKey'), true, 'la stanza elite non dà la chiave');
  g.run('enterNode(1, vicino.id, {}); G.state = "playing"; exitRoom(porta);');
  assert.strictEqual(g.run('G.state'), 'transitionOut', 'con la chiave non si passa');
  g.run('finishTransitionOut();');
  assert.strictEqual(g.run('G.room.kind'), 'boss');
});

test('chiave: nessun piano impossibile da finire', function () {
  const g = loadGame();
  const bad = g.run('(function () { let bad = 0, senza = 0; for (let s = 0; s < 4000; s++) { const floor = 1 + s % 4; const plan = FloorGen.generate(floor, ART.rng(s + 1)); const seen = {}; seen[plan.startId] = true; const q = [plan.startId];'
    + ' while (q.length) { const n = plan.nodes[q.pop()]; for (const d in n.doors) { const x = n.doors[d]; if (x != null && x !== plan.bossId && !seen[x]) { seen[x] = true; q.push(x); } } }'
    + ' const elite = plan.nodes.filter(function (n) { return n.type === "elite"; }); if (!elite.length) senza++; else if (!elite.some(function (n) { return seen[n.id]; })) bad++; } return { bad: bad, senza: senza }; })()');
  assert.strictEqual(bad.bad, 0, 'piani con la chiave dietro il boss: ' + bad.bad);
  assert.ok(bad.senza < 40, 'troppi piani senza elite: ' + bad.senza);
});

test('banditi: la vita cresce con il piano, quella dei boss no', function () {
  const g = loadGame();
  g.run(HELPERS);
  g.run('goCombat();');
  const hp = g.run('[1, 2, 3, 4].map(function (f) { G.floor = f; return makeEnemy("pistolero", 0, 100, 100, Math.random).maxHp; })');
  const base = g.run('CFG.enemy.pistolero.hp');
  assert.deepStrictEqual(Array.from(hp), [1, 1.35, 1.7, 2.1].map(function (m) { return Math.round(base * m); }));
  assert.ok(g.run('(function () { G.floor = 4; const e = makeEnemy("pistolero", 0, 100, 100, Math.random, true); return e.hp === e.maxHp && e.hp > ' + hp[3] + '; })()'), 'l\'elite non ha più vita del bandito');
});

// ---------------- oggetti attivabili ----------------
const GIVE = 'function give(id) { G.player.act = { id: id, charge: DATA.ACTIVES[id].rooms }; mouse.x = 330 - view.x; mouse.y = 180 - view.y; G.player.aim = 0; return useActive(G.player); }' +
  'function tick(s) { for (let i = 0; i < s * 60; i++) { G.hitstop = 0; G.slowT = 0; G.player.iframe = Math.max(G.player.iframe, 0); update(1 / 60); } }';
function activeGame() { const g = arenaGame(); g.run(GIVE); return g; }

test('attivabili: si usano da carichi, si ricaricano pulendo le stanze e si scambiano sul piedistallo', function () {
  const g = activeGame();
  g.run('arena([], [[300, 180]]);');
  assert.ok(g.run('give("orologio") && G.player.act.charge === 0'));
  assert.strictEqual(g.run('useActive(G.player)'), false, 'scarico non parte');
  g.run('for (let i = 0; i < 9; i++) chargeActive(G.player);');
  assert.strictEqual(g.run('G.player.act.charge'), 3, 'non supera il massimo');
  g.run('goCombat(); G.player.act = { id: "treno", charge: 0 }; G.room.itemSpec = null; settle();');
  assert.strictEqual(g.run('G.player.act.charge'), 1, 'una stanza pulita, una tacca');
  g.run('arena([], []); G.player.act = { id: "treno", charge: 1 }; G.chests = []; spawnPedestal({ id: "dado" }); G.chests[0].spawnT = 0; openChest(G.chests[0]);');
  assert.ok(g.run('G.player.act.id === "dado" && G.player.act.charge === 4 && !G.chests[0].open && G.chests[0].spec.id === "treno"'));
  g.run('var n = G.runStats.chests; openChest(G.chests[0]);');
  assert.ok(g.run('G.player.act.id === "treno" && G.player.act.charge === 1 && G.runStats.chests === n'), 'la carica resta quella di prima e lo scambio non conta come premio');
});
test('attivabili: barile, bottiglia e treno', function () {
  const g = activeGame();
  g.run('arena([], [[300, 180]]); give("barile"); tick(0.4); var k = G.room.dyn[0]; G.player.x = 60; G.enemies[0].x = k.x + 30; G.enemies[0].y = k.y; explodeKeg(k);');
  assert.ok(g.run('lost(0) >= 5'));
  g.run('arena(["dinamite", "fuoco"]); give("barile"); G.player.x = 60; explodeKeg(G.room.dyn[0]);');
  assert.ok(g.run('G.bombs.length === 3 && G.bombs[0].friendly && G.room.puddles[0].flame'), 'candelotti e fiamme');
  g.run('arena([], [[330, 180], [330, 300]]); give("whisky"); for (let i = 0; i < 40; i++) updateBombs(1 / 60);');
  assert.ok(g.run('G.room.puddles.length === 1 && foeTime(G.enemies[0]) < 1 && foeTime(G.enemies[1]) === 1'), 'la pozza rallenta');
  g.run('arena(["fuoco"]); give("whisky"); for (let i = 0; i < 40; i++) updateBombs(1 / 60);');
  assert.ok(g.run('G.room.puddles[0].burn > 0'));
  g.run('arena(["telegrafo"], [[330, 180]]); give("whisky"); for (let i = 0; i < 40; i++) updateBombs(1 / 60);');
  assert.ok(g.run('lost(0) >= 1'), 'la pozza conduce la scossa');
  g.run('arena([], [[330, 180], [330, 300]]); G.player.x = 330; give("treno"); var hp = G.player.hp; for (let i = 0; i < 240; i++) updateTrain(1 / 60);');
  assert.ok(g.run('lost(0) === 10 && lost(1) === 0 && G.player.hp === hp && G.train === null'), 'travolge solo chi sta sui binari');
});
test('attivabili: orologio, mezzogiorno, tonico, taglia e dado', function () {
  const g = activeGame();
  g.run('arena([], [[500, 180]]); fireEB(400, 100, 0, 100, 2, 1); give("orologio"); var x0 = G.eb[0].x; updateBullets(0.1);');
  assert.ok(Math.abs(g.run('G.eb[0].x - x0') - 3.5) < 0.01, 'proiettili al rallentatore');
  g.run('arena(["serpente"], [[300, 180], [300, 260]]); give("mezzogiorno"); for (let i = 0; i < 40; i++) updateActives(1 / 60); fly(0.6);');
  assert.ok(g.run('lost(0) >= 2 && lost(1) >= 2 && G.enemies[1].poisT > 0'));
  assert.strictEqual(g.run('arena([]); give("mezzogiorno")'), false, 'senza bersagli non si spreca');
  assert.ok(g.run('G.player.act.charge === 3'));
  assert.strictEqual(g.run('arena([]); G.player.hp = G.player.maxHp; give("tonico")'), false);
  assert.ok(g.run('G.player.hp = 1; give("tonico"); G.player.hp === 2 && G.player.dizzyT > 0'));
  assert.ok(g.run('arena(["cuore"]); G.player.hp = 1; give("tonico"); G.player.hp === 3'));
  g.run('arena([], [[330, 180], [380, 180]]); G.player.iframe = 99; give("taglia");');
  assert.ok(g.run('G.enemies.length === 1 && G.allies.length === 1'));
  g.run('var hp = G.player.hp; G.player.iframe = 0; G.player.x = 60; G.player.y = 60; for (let i = 0; i < 240; i++) updateAllies(1 / 60);');
  assert.ok(g.run('lost(0) > 0 && G.player.hp === hp && G.turn === null'), 'il bandito colpisce i suoi');
  ['pistolero', 'cecchino', 'dinamitardo', 'cane', 'caricatore', 'cavaliere', 'scudiero', 'piromane', 'lupo', 'bandolero', 'tiratore'].forEach(function (type) {
    g.run('arena([], [[380, 180, 900]]); G.player.x = 60; G.player.y = 60; var a = makeEnemy("' + type + '", 0, 300, 180, Math.random, false); a.state = "chase"; G.enemies.push(a); recruit(a);' +
      'var hp = G.player.hp; for (let i = 0; i < 900; i++) { updateAllies(1 / 60); updateBullets(1 / 60); updateBombs(1 / 60); G.enemies[0].x = 380; G.enemies[0].y = 180; }');
    assert.ok(g.run('lost(0) > 0 && G.player.hp === hp && G.eb.length === 0'), type + ' alleato combatte e non ferisce il giocatore');
  });
  g.run('arena([]); G.allies = []; G.chests = []; spawnPedestal({ id: "stivali" }); spawnPedestal({ id: "treno" }); give("dado");');
  assert.ok(g.run('G.chests[0].spec.id !== "stivali" && !!DATA.UPGRADES[G.chests[0].spec.id] && G.chests[1].spec.id !== "treno" && !!DATA.ACTIVES[G.chests[1].spec.id]'));
});

test('I boss animati: ogni stato chiede un fotogramma che esiste nel foglio', function () {
  const ART = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (t[k] = dummy())) });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'sprites.js'), 'utf8'), { ART: ART, Image: dummy() });
  const frames = (p, id, fw) => fs.readFileSync(path.join(__dirname, '..', 'assets', 'sprites', id + '_a_' + p.kind + (p.kind === 'spirale' || p.kind === 'furia' ? '' : '_' + p.face) + (p.kind === 'spirale' ? '_lato' : p.kind === 'furia' ? '_davanti' : '') + '.png')).readUInt32BE(16) / fw;
  const states = [{ bp: 'move', moving: true }, { bp: 'idle' }, { bp: 'trans', transT: 1.35 }, { bp: 'spiral' }, { bp: 'fan', bpT: 0.5 }, { bp: 'ring', bpT: 0.55 }, { bp: 'bombs', bpT: 0.45 }, { bp: 'summon', bpT: 0.5 },
    { bp: 'charge', bpT: 0.62 }, { bp: 'bcharge', bpT: 0.95 }, { bp: 'bstun', bpT: 0.95 }, { bp: 'idle', lastAct: 'fan', recoil: 5.6 }, { bp: 'idle', lastAct: 'ring', recoil: 5.6 }, { bp: 'idle', lastAct: 'bombs', recoil: 5.6 }];
  [['jefe', 128], ['toro', 200], ['reverendo', 128], ['verdugo', 160], ['cuervo', 160]].forEach(([id, fw]) => states.concat(id === 'reverendo' || id === 'verdugo' || id === 'cuervo' ? [{ bp: 'blink', bpT: 0.62 }, { bp: 'fan', bpT: 0.24, blinked: true }] : []).forEach(function (st) {
    for (let a = -3.1; a < 3.2; a += 0.4) {
      for (let k = 0; k < 60; k++) {
        const e = Object.assign({ bossId: id, t: k / 37, aim: a, lockAng: a, moveAng: a, walk: k, spiralAng: a * k }, st);
        if (e.bpT) e.bpT *= 1 - k / 60;
        if (e.transT) e.transT *= 1 - k / 60;
        if (e.recoil) e.recoil *= 1 - k / 60;
        const p = ART.jefePose(e);
        assert.ok(Number.isInteger(p.i) && p.i >= 0 && p.i < frames(p, id, fw), id + ' ' + st.bp + ': ' + p.kind + ' ' + p.face + ' ' + p.i);
      }
    }
  }));
});

// ---------------- meccaniche dei luoghi ----------------
test('meccaniche: ognuna sta nel suo luogo e trova posto', function () {
  const g = arenaGame();
  const bad = g.run(`toMenu(); startRun(); var bad = [], seen = {};
    for (let k = 0; k < 4; k++) for (let n = 0; n < 3; n++) {
      G.floorOrder = [k, (k + 1) % 4, (k + 2) % 4, (k + 3) % 4];
      const own = DATA.PLACE_HAZARDS[k], plan = makeFloorPlan(1);
      G.floorPlan = plan; G.rooms = {};
      plan.nodes.forEach(function (nd) {
        if (!nd.hazard || DATA.PLACE_HAZARDS.indexOf(nd.hazard) < 0) return;
        if (nd.hazard !== own) bad.push(nd.hazard + " in " + own);
        if (nd.type !== "combat" && nd.type !== "elite") return;
        enterNode(1, nd.id, {});
        const r = G.room;
        if (r.hazard === own) seen[own] = (seen[own] || 0) + 1;
        if (r.track && r.colliders.some(function (c) { return c.type === "rect" ? c.y < r.track.y + 10 && c.y + c.h > r.track.y - 10 : Math.abs(c.y - r.track.y) < c.r + 10; })) bad.push("binario ostruito in " + r.shapeId);
      });
    }
    DATA.PLACE_HAZARDS.filter(Boolean).forEach(function (id) { if (!seen[id]) bad.push(id + " mai vista"); });
    bad.join(", ")`);
  assert.strictEqual(bad, '');
});
test('carrello: travolge chi sta sul binario, si schiva in capriola, tace a stanza pulita', function () {
  const g = arenaGame();
  const track = 'G.room.track = { y: 180, dir: 1, t: 0, run: false, x: 0, hit: [] }; ';
  const go = 'for (let i = 0; i < 60 * 9; i++) updateGimmicks(1 / 60);';
  g.run('arena([], [[400, 180], [400, 260]]); ' + track + 'var hp = G.player.hp;' + go);
  assert.ok(g.run('lost(0) === GIMMICK.cartDmg && lost(1) === 0'), 'una volta sola, e solo sul binario');
  assert.ok(g.run('G.player.hp === hp - 1 && G.room.track.dir === -1'), 'prende anche il giocatore e poi torna');
  g.run('arena([], [[400, 260]]); ' + track + 'hp = G.player.hp; G.player.rollIF = 1;' + go);
  assert.strictEqual(g.run('G.player.hp'), g.run('hp'), 'in capriola si passa');
  g.run('arena([], []); G.player.rollIF = 0; ' + track + go);
  assert.ok(g.run('!G.room.track.run && G.player.hp === hp'), 'senza banditi non parte');
});
test('ceri: cadono nel verso del colpo e il fuoco brucia tutti', function () {
  const g = arenaGame();
  g.run('arena([], [[340, 180], [240, 180]]); G.player.x = 60; var c = putCircle(G.room, "candle", 300, 180, 7, Math.random, { hp: 1 }); damageProp(c, 1, 0, true);');
  assert.ok(g.run('c.state === "broken" && G.room.puddles.length === GIMMICK.flameN && G.room.puddles.every(function (q) { return q.x > 300; })'));
  g.run('for (let i = 0; i < 90; i++) { updatePuddles(1 / 60); updateGimmicks(1 / 60); }');
  assert.ok(g.run('lost(0) > 0 && lost(1) === 0'));
  g.run('var hp = G.player.hp; G.player.x = 340; updateGimmicks(1 / 60);');
  assert.strictEqual(g.run('G.player.hp'), g.run('hp - 1'));
});
test('campana: stordisce tutti, poi resta muta; i banditi non la suonano', function () {
  const g = arenaGame();
  g.run('arena([], [[400, 180], [100, 300]]); var b = putCircle(G.room, "bell", 300, 100, 12, Math.random, { hp: 1, cd: 0 }); damageProp(b, 1, 0, true);');
  assert.ok(g.run('!G.enemies[0].stunT'));
  g.run('damageProp(b, 1, 0);');
  assert.ok(g.run('G.enemies.every(function (e) { return e.stunT === GIMMICK.bellStun; }) && b.state === "idle"'));
  g.run('G.enemies[0].stunT = 0; damageProp(b, 1, 0);');
  assert.strictEqual(g.run('G.enemies[0].stunT'), 0, 'muta');
  g.run('for (let i = 0; i < 60 * 12.1; i++) updateGimmicks(1 / 60); damageProp(b, 1, 0);');
  assert.ok(g.run('G.enemies[0].stunT > 0'), 'torna a suonare');
});
test('cannone: si accende con E, spara una volta, sfonda i ripari e si ferma al muro', function () {
  const g = arenaGame();
  g.run('arena([], [[300, 180], [560, 180], [300, 260]]); G.player.x = 90; G.player.y = 205; G.room.colliders = [{ type: "rect", x: 480, y: 150, w: 40, h: 60, solid: true }];'
    + 'var k = putRect(G.room, "cannon", 40, 169, 42, 22, Math.random, { hp: 1, dir: 1, fuse: -1, spent: false }), box = putRect(G.room, "crate", 380, 169, 22, 22, Math.random, { hp: 2 });'
    + 'damageProp(k, 1, 0, true); var quiet = k.fuse < 0; updateInteract(); var lab = G.interact && G.interact.label; doInteract(); for (let i = 0; i < 150; i++) updateGimmicks(1 / 60);');
  assert.ok(g.run('quiet && lab === "ACCENDI"'));
  assert.ok(g.run('lost(0) === GIMMICK.ballDmg && lost(1) === 0 && lost(2) === 0'), 'solo chi sta in linea, prima del muro');
  assert.ok(g.run('box.state === "broken" && k.spent && !G.ball'));
  g.run('lightCannon(k);');
  assert.ok(g.run('k.fuse < 0'), 'un colpo solo');
});

// ---- armi primarie ----
function withUi(g) {
  ['icons', 'ui'].forEach(function (n) { vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', n + '.js'), 'utf8'), g.ctx, { filename: n + '.js' }); });
  g.run('I18N.setLang("it");');
  return g;
}
const MACHETE = JSON.stringify({ runs: 3, primaries: ['revolver', 'machete'], primary: 'machete' });
// arena col machete in mano; cut() da' un fendente e lascia finire il gesto
function bladeGame() {
  const g = loadGame({ mdf_save_v3: MACHETE });
  g.run(HELPERS); g.run(SEED); g.run(ARENA);
  g.run(`function cut(mag) { const p = G.player, s = p.wep.primary; p.fireCD = 0; s.reloading = false; s.mag = mag || 3; tryFire(p); for (let i = 0; i < 24; i++) updateBlade(p, 1 / 60); }
    function shotAt(x, y) { G.eb = [{ x: x, y: y, px: x, py: y, vx: -100, vy: 0, r: 3, dmg: 1, life: 9 }]; }`);
  return g;
}
test('primaria: scelta salvata, salvataggi vecchi o rovinati col revolver, mai nelle casse', function () {
  const pick = function (save) { const g = loadGame({ mdf_save_v3: JSON.stringify(save) }); g.run('toMenu(); startRun();'); return g.run('G.player.wep.primary.id'); };
  assert.strictEqual(pick({ runs: 2, credits: 10 }), 'revolver');
  assert.strictEqual(pick({ primaries: ['revolver'], primary: 'boh' }), 'revolver');
  assert.strictEqual(pick({ primaries: 'x', primary: 'machete' }), 'revolver', 'non comprata');
  assert.strictEqual(pick({ primaries: ['revolver', 'doppietta'], primary: 'doppietta' }), 'revolver', 'non e\' una primaria');
  const g = bladeGame();
  g.run('goCombat(); settle();');
  assert.ok(g.run('G.player.wep.primary.id === "machete" && G.player.wep.primary.mag === 3'));
  g.run('G.player.wep.primary.mag = 1; G.player.recut = { t: 1 }; warp(1, null, { type: "combat", keepPlayer: true });');
  assert.ok(g.run('G.player.wep.primary.mag === 3 && !G.player.recut'), 'nuova stanza, combo intera e nessun taglio in sospeso');
  assert.ok(g.run('weaponPool().indexOf("machete") < 0'));
});
test('titoli: il carattere ha il corpo della scala, non la scala in pixel', function () {
  // ART qui e' finto: si carica quello vero in un contesto a parte
  const c = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'art.js'), 'utf8') + ';this.A = ART;', c);
  const fonts = [], g = { fillText: function () { fonts.push(parseFloat(this.font)); } };
  c.A.title(g, 'PIANO', 0, 0, 3);
  assert.ok(fonts.length && fonts.every(function (px) { return px === 28.5; }), String(fonts));
});

test('Gola: i massi si tagliano a ogni misura senza buchi e senza uscire dal disegno', function () {
  const c = vm.createContext({ ART: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'gorge.js'), 'utf8'), c);
  const go = c.ART.gorge, Z = go.sizes;
  const check = function (L, want, cuts, loop) {
    for (let j = -4; j <= 4; j++) {
      let at = 0;
      go.runs(L, want, cuts, loop, j).forEach(function (r) {
        assert.ok(r[1] === at && r[0] >= 0 && r[0] + r[2] <= L, [L, want, j, r].join());
        at += r[2];
      });
      assert.strictEqual(at, want, [L, want, j].join());
    }
  };
  // da una a sette caselle, anche con la parte che entra nei muri
  for (let w = 76; w < 620; w++) check(146, w, [[Math.round(w / 2), 146]], Z.LOOP_W);
  for (let h = 72; h < 620; h++) check(135, h, Z.CUT_H, Z.LOOP_H);
});

test('saloon: muri e blocchi coprono le caselle piene, con i lati in vista giusti', function () {
  const c = vm.createContext({ ART: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'saloon.js'), 'utf8'), c);
  const a = { x0: 16, x1: 624, y0: 44, y1: 338 };
  const room = { w: 640, h: 360, solids: [{ kind: 'mass', x: 16, y: 44, w: 94, h: 42 }, { kind: 'pillar', x: 300, y: 100, w: 30, h: 26 }] };
  const q = c.ART.saloon.plan(room, a), at = function (x, y) { return q.filter(function (k) { return x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h; }); };
  assert.strictEqual(q.length, 7 * 2 + 15 + 2, 'lati, fondo e le due caselle del blocco');
  assert.ok(at(50, 80)[0].s && at(50, 80)[0].e === false && at(150, 80)[0].e, 'il blocco mostra facciata e lato destro');
  assert.ok(at(10, 80)[0].e === false && at(10, 200)[0].e, 'il muro ha il bordo solo dove c\'e\' la stanza');
  assert.strictEqual(at(480, 170).length, 0, 'i ripari non sono muri');
  assert.ok(at(959, 539).length === 1 && at(480, 539)[0].n, 'arriva fino in fondo');
});

test('machete: combo, arco, muri, scudo, proiettili e arredi', function () {
  const g = bladeGame();
  g.run('arena([], [[230, 180], [220, 205], [170, 180], [270, 180]]); cut();');
  assert.strictEqual(g.run('[0, 1, 2, 3].map(lost).join()'), '1,1,0,0', 'solo chi sta nell\'arco');
  g.run('arena([], [[230, 180]]); mouse.down = true; mouse.x = 400 - view.x; mouse.y = 175 - view.y; G.player.wep.primary.mag = 3; var hits = []; for (let i = 0; i < 90; i++) { const l = lost(0); G.enemies[0].x = 230; G.enemies[0].y = 180; updatePlayer(1 / 60); if (lost(0) > l) hits.push([i, lost(0) - l]); } mouse.down = false;');
  assert.strictEqual(g.run('hits.slice(0, 4).map(function (h) { return h[1]; }).join()'), '1,1,2,1', 'il terzo pesa, poi si ricomincia');
  assert.ok(g.run('hits[3][0] - hits[2][0] > 28 && hits[3][0] - hits[2][0] < 34'), 'mezzo secondo di pausa');
  g.run('arena([], [[230, 180]]); G.room.visStatic = [{ x: 212, y: 120, w: 6, h: 120 }]; cut();');
  assert.strictEqual(g.run('lost(0)'), 0, 'i muri fermano la lama');
  g.run('arena([], [[230, 180]]); var s = G.enemies[0]; s.type = "scudiero"; s.shieldHp = 5; s.aim = Math.PI; cut();');
  assert.ok(g.run('lost(0) === 0 && s.shieldHp === 4'), 'lo scudo para');
  g.run('arena([]); shotAt(228, 178); cut();');
  assert.strictEqual(g.run('G.eb.length'), 0, 'taglia il proiettile');
  g.run('arena([]); shotAt(160, 178); cut();');
  assert.strictEqual(g.run('G.eb.length'), 1, 'non quelli alle spalle');
  g.run('arena([]); var box = putRect(G.room, "crate", 220, 169, 22, 22, Math.random, { hp: 1 }); cut();');
  assert.strictEqual(g.run('box.state'), 'broken');
  g.run('arena([]); var keg = putCircle(G.room, "powder", 230, 180, 9, Math.random, { hp: 1 }); var lit = null; igniteKeg = function (k) { lit = k; }; cut();');
  assert.ok(g.run('lit === keg'), 'accende il barile di polvere');
});
test('machete: ogni oggetto fa qualcosa', function () {
  const g = bladeGame();
  g.run('arena(["rimbalzo"], [[330, 180]]); shotAt(228, 178); cut(); fly(1);');
  assert.ok(g.run('lost(0) >= 1'), 'Rimbalzo rimanda il proiettile');
  g.run('arena(["calamita"], [[255, 180]]); cut();');
  assert.ok(g.run('G.player.kx > 100'), 'Calamita avvicina');
  g.run('arena(["ferro"], [[230, 180]]); cut();');
  assert.strictEqual(g.run('lost(0)'), 1.5, 'Ferro: taglio di ritorno');
  g.run('arena(["doppia"], [[230, 180], [170, 180]]); cut();');
  assert.strictEqual(g.run('[lost(0), lost(1)].join()'), '1,0.75', 'Canna doppia: anche alle spalle');
  g.run('arena(["perforante"], [[252, 180]]); G.enemies[0].r = 8; cut();');
  assert.strictEqual(g.run('lost(0)'), 1, 'Traforo: arriva piu\' lontano');
  g.run('arena(["tuffo"], [[230, 180]]); G.player.rollT = 0.2; cut(); G.player.rollT = 0;');
  assert.strictEqual(g.run('lost(0)'), 2, 'Tiro in tuffo');
  g.run('arena(["serpente", "fuoco", "telegrafo"], [[230, 180], [290, 180]]); cut();');
  assert.ok(g.run('G.enemies[0].poisT > 0 && G.enemies[0].burnT > 0 && lost(1) === 0.5'), 'veleno, fuoco e scossa');
  g.run('arena(["punte"], [[230, 180]]); cut();');
  assert.strictEqual(g.run('G.pb.length'), 2, 'schegge');
  g.run('arena(["fiaschetta"]); G.player.flaskN = 0; for (let i = 0; i < 6; i++) cut();');
  assert.strictEqual(g.run('G.room.puddles.length'), 1, 'whisky');
  g.run('arena(["mira"], [[230, 180, 90]]); G.player.sixN = 0; var log = []; for (let i = 0; i < 7; i++) { const l = lost(0); cut(); log.push(lost(0) - l); }');
  assert.strictEqual(g.run('log.join()'), '3,1,1,1,1,1,3', 'Mirino ogni 6');
  g.run('arena(["ultimo"], [[230, 180, 90]]); G.player.sixN = 0; log = []; for (let i = 0; i < 7; i++) { const l = lost(0); cut(); log.push(lost(0) - l); }');
  assert.strictEqual(g.run('log.join()'), '1,1,1,1,1,3,1', 'Ultimo colpo ogni 6');
  g.run('arena(["doppia", "ultimo"], [[200, 148]]); G.player.sixN = 5; cut();');
  assert.ok(g.run('lost(0) > 0'), 'Gran finale: giro completo');
  g.run('arena(["doppia", "tuffo"], [[200, 148]]); G.player.rollT = 0.2; cut(); G.player.rollT = 0;');
  assert.ok(g.run('lost(0) > 0'), 'Girandola: giro completo');
});
test('Roco: le primarie si comprano, si vincono e si impugnano', function () {
  const g = withUi(loadGame({ mdf_save_v3: JSON.stringify({ runs: 1, credits: 100 }) }));
  g.run('toHub(); hubActivate(HUB_POSTS.findIndex(function (p) { return p.id === "arsenal"; })); hubKey("ArrowDown"); hubKey("Enter");');
  assert.ok(g.run('SAVE.credits === 100 && SAVE.primary === "revolver"'), 'crediti insufficienti');
  g.run('SAVE.credits = 200; hubKey("Enter");');
  assert.ok(g.run('SAVE.credits === 50 && SAVE.primary === "machete"'), 'comprato e in mano');
  g.run('hubKey("ArrowUp"); hubKey("Enter");');
  assert.ok(g.run('SAVE.primary === "revolver" && SAVE.credits === 50'));
  g.run('hubKey("ArrowDown"); hubKey("Enter");');
  assert.ok(g.run('SAVE.primary === "machete" && SAVE.credits === 50'), 'riprenderla non costa');
  assert.strictEqual(JSON.parse(g.store.mdf_save_v3).primary, 'machete');
  g.run('hubKey("ArrowRight"); SAVE.credits = 180; hubKey("Enter");');
  assert.ok(g.run('SAVE.unlocked.join() === "winchester" && SAVE.credits === 0 && SAVE.primary === "machete"'), 'le secondarie come prima');
  g.run('SAVE.primaries = ["revolver"]; SAVE.primary = "revolver"; SAVE.counters.kills = 100; hubKey("ArrowLeft"); hubKey("ArrowDown"); hubKey("Enter");');
  assert.ok(g.run('SAVE.primary === "machete" && SAVE.credits === 0'), 'gratis con la sfida');
  g.run('mouse.x = HUB_TABS[1].x + 5; mouse.y = 48; hubClick();');
  assert.strictEqual(g.run('hub.tab'), 1, 'schede col mouse');
});
test('tavolo rovesciato: cade dalla parte opposta a chi lo spinge', function () {
  const g = loadGame();
  g.run('startRun({}); G.enemies = [];');
  const push = function (dx, dy) {
    return g.run('G.room.dyn = []; G.room.colliders = []; G.room.solids = []; var tb = putCircle(G.room, "table", 320, 180, 16, Math.random, { flippable: true, hp: 8, maxHp: 8 }); G.player.x = 320 + ' + dx + '; G.player.y = 180 + ' + dy + '; flipProp(tb); tb.fall');
  };
  assert.strictEqual([push(0, 50), push(0, -50), push(-50, 0), push(50, 0)].join(), 'n,s,e,o');
});

test('eroe: i fogli hanno tutti i fotogrammi che il codice chiede, e i file si leggono', function () {
  const js = path.join(__dirname, '..', 'js'), read = function (f) { return fs.readFileSync(path.join(js, f), 'utf8'); };
  fs.readdirSync(js).forEach(function (f) { new vm.Script(read(f), { filename: f }); });
  const M = new Function(read('sprite-manifest.js') + '; return SPRITE_MANIFEST;')(), size = function (id) { return M[id].rects[0].slice(2).join('x'); };
  const gear = new Function(read('item-art.js').match(/const GEAR_ROLL = \{[\s\S]*?\n\};/)[0] + ' return GEAR_ROLL;')();
  ['davanti', 'lato', 'dietro'].forEach(function (v) {
    // 43 gambe e 65 busti, 16 per riga da 64x82; 12 pose di capriola da 88x82
    assert.strictEqual(size('eroe_a_gambe_' + v), '1024x246');
    assert.strictEqual(size('eroe_a_busto_' + v), '1024x410');
    assert.strictEqual(size('eroe_a_capriola_' + v), '1056x82');
    assert.strictEqual(gear[v].length, 12, v);
  });
  assert.strictEqual(size('eroe_a_morte'), '1640x92');
});

test('effetti: ogni foglio e\' lungo quanto i fotogrammi dichiarati in ITEM_FX', function () {
  const js = path.join(__dirname, '..', 'js'), read = function (f) { return fs.readFileSync(path.join(js, f), 'utf8'); };
  const M = new Function(read('sprite-manifest.js') + '; return SPRITE_MANIFEST;')();
  const FX = new Function(read('item-art.js').match(/const ITEM_FX = \{[\s\S]*?\n\};/)[0] + ' return ITEM_FX;')();
  Object.keys(FX).filter(function (id) { return FX[id][2] > 1; }).forEach(function (id) {
    assert.deepStrictEqual(M[id].rects[0].slice(2), [FX[id][0] * FX[id][2], FX[id][1]], id);
  });
});

if (process.exitCode) console.error('\nAlcuni test sono falliti.');
else console.log('\nTutti i test passano (' + passed + ').');
