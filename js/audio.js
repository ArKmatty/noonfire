'use strict';
/* ============================================================
   MEZZOGIORNO DI FUOCO - audio.js
   Audio WebAudio, in stile pixel/chiptune.
   - spari, colpi, passi, monete e animali: registrazioni (js/samples.js)
   - effetti: ricarica tamburo, bossoli, cane, impatti con rimbalzi, schivata...
   - ambiente: vento a più strati (rombo, raffiche, fischio)
   - musica: western da film in stile pixel (twang, galoppo, fischio)
   - mixaggio: ogni suono ha un gruppo (GROUPS: bus, precedenza, limiti) e un livello (MIX)
   ============================================================ */
const Sfx = (function () {
  let ctx = null, comp = null, master = null, musicBus = null, percBus = null;
  let bus = {}, enemyShotIn = null, echoIn = null, musicDuck = null, mMid = null;
  let mTone = null, mDelay = null, mWet = null;
  let noiseBuf = null;
  let ready = false, muted = false, volume = 0.7;
  let away = false; // finestra senza focus: tutto tace
  let audioUnavailable = false; // Track if WebAudio is unavailable

  // Fallback no-op functions for when WebAudio is unavailable
  const noop = function () {};
  let windGain = null, windLevel = 0.05, windLfo = null;
  let musicTimer = null, nextStep = 0, stepIdx = 0, mood = 'explore';
  const pluckCache = {};

  // ---------------- umori musicali (adattivi) ----------------
  const MOODS = {
    menu: { bpm: 84, music: 0.34, perc: 0.20, tone: 2400, delay: 0.24, wet: 0.30 },
    explore: { bpm: 98, music: 0.25, perc: 0.22, tone: 2600, delay: 0.18, wet: 0.22 },
    combat: { bpm: 126, music: 0.23, perc: 0.20, tone: 3200, delay: 0.15, wet: 0.18 },
    boss: { bpm: 140, music: 0.23, perc: 0.20, tone: 3500, delay: 0.13, wet: 0.15 },
    hub: { bpm: 82, music: 0.30, perc: 0.22, tone: 1900, delay: 0.24, wet: 0.28 },
  };
  function isDrive(m) { return m === 'combat' || m === 'boss'; }
  function moodCfg() { return MOODS[mood] || MOODS.explore; }
  function stepDur() { return 60 / moodCfg().bpm / 2; }
  function applyMoodMix(instant) {
    if (!ctx || !musicBus || !percBus || !mTone || !mDelay || !mWet) return;
    const m = moodCfg(), t = ctx.currentTime;
    const set = function (param, v) { if (instant) param.value = v; else param.setTargetAtTime(v, t, 0.25); };
    set(musicBus.gain, m.music); set(percBus.gain, m.perc);
    set(mMid.gain, isDrive(mood) ? -4 : 0); set(mTone.frequency, m.tone); set(mDelay.delayTime, m.delay); set(mWet.gain, m.wet);
  }
  function setMusicMood(name) {
    const m = MOODS[name] ? name : 'explore';
    if (m === mood) return mood;
    mood = m;
    applyMoodMix(false);
    return mood;
  }

  function AC() { return window.AudioContext || window.webkitAudioContext; }

  // ---------------- init (al primo gesto utente) ----------------
  function setAway(v) {
    away = v;
    if (!ctx) return;
    const p = v ? ctx.suspend() : ctx.resume();
    if (p && p.catch) p.catch(function () {});
  }
  function init() {
    away = false;
    if (ctx) {
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {
          ErrorHandler.log(e, { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.LOW, extra: { operation: 'resume' } });
        }
      }
      return;
    }
    if (audioUnavailable) return; // Already determined unavailable

    const Ctor = AC();
    if (!Ctor) {
      audioUnavailable = true;
      ErrorHandler.log(new Error('WebAudio API not supported'), { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.MEDIUM });
      return;
    }
    try { ctx = new Ctor(); } catch (e) {
      audioUnavailable = true;
      ErrorHandler.log(e, { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.MEDIUM, extra: { operation: 'AudioContext constructor' } });
      return;
    }

    try {
      // master: compressore leggero che incolla il mix, poi limiter per i picchi
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 12;
      comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.16;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2; limiter.knee.value = 0;
      limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.08;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : volume;
      // i compressori del browser rialzano da soli il volume: qui si torna sotto lo zero
      const trim = ctx.createGain(); trim.gain.value = 0.82;
      comp.connect(limiter); limiter.connect(trim); trim.connect(master); master.connect(ctx.destination);
      loadSamples();

      bus = {};
      ['music', 'player', 'enemy', 'world', 'alert', 'ui'].forEach((id) => { bus[id] = ctx.createGain(); bus[id].connect(comp); });
      // gli spari nemici perdono bassi e brillantezza: sottili e lontani, il tuo resta pieno
      enemyShotIn = ctx.createBiquadFilter(); enemyShotIn.type = 'highpass'; enemyShotIn.frequency.value = 300;
      const far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 2500;
      enemyShotIn.connect(far); far.connect(bus.enemy);
      // eco da canyon, solo per i tuoi colpi singoli e le esplosioni
      echoIn = ctx.createDelay(0.5); echoIn.delayTime.value = 0.19;
      const eTone = ctx.createBiquadFilter(); eTone.type = 'lowpass'; eTone.frequency.value = 1300;
      const eFb = ctx.createGain(); eFb.gain.value = 0.25;
      const eWet = ctx.createGain(); eWet.gain.value = 0.14;
      echoIn.connect(eTone); eTone.connect(eFb); eFb.connect(echoIn); eTone.connect(eWet); eWet.connect(comp);

      // musica: twang con slapback + percussioni, tutto sotto musicDuck
      musicDuck = ctx.createGain(); musicDuck.connect(bus.music);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.34;
      mMid = ctx.createBiquadFilter(); mMid.type = 'peaking'; mMid.frequency.value = 1000; mMid.Q.value = 0.7;
      mTone = ctx.createBiquadFilter(); mTone.type = 'lowpass'; mTone.frequency.value = 2600; mTone.Q.value = 0.5;
      mDelay = ctx.createDelay(0.6); mDelay.delayTime.value = 0.18;
      const mFb = ctx.createGain(); mFb.gain.value = 0.16;
      mWet = ctx.createGain(); mWet.gain.value = 0.22;
      musicBus.connect(mMid); mMid.connect(mTone);
      mTone.connect(musicDuck);
      mTone.connect(mDelay);
      mDelay.connect(mFb); mFb.connect(mDelay);
      mDelay.connect(mWet); mWet.connect(musicDuck);
      percBus = ctx.createGain(); percBus.gain.value = 0.32; percBus.connect(musicDuck);
      applyMoodMix(true);

      // rumore bianco (1s)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      startWind();
      startMusic();
      ready = true;
    } catch (e) {
      ErrorHandler.log(e, { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.HIGH, extra: { operation: 'audio graph setup' } });
      // Clean up on failure
      ctx = null; comp = null; master = null; musicBus = null; percBus = null;
      mTone = null; mDelay = null; mWet = null; noiseBuf = null;
      audioUnavailable = true;
    }
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  // ---------------- voci: gruppi, limiti e precedenze ----------------
  // bus: dove esce; prio: chi resta quando le voci finiscono (vince la più alta);
  // n in win secondi: quanti ne partono al massimo; voices: quanti ne suonano insieme
  const GROUPS = {
    hurt: { bus: 'alert', prio: 7 },
    shot: { bus: 'player', prio: 6 },
    alert: { bus: 'alert', prio: 5, n: 2, win: 0.15 },
    enemyShot: { bus: 'enemy', prio: 4, n: 3, win: 0.12 },
    hit: { bus: 'player', prio: 4, voices: 3 },
    self: { bus: 'player', prio: 4 },
    ui: { bus: 'ui', prio: 4 },
    enemy: { bus: 'enemy', prio: 3, n: 3, win: 0.12 },
    world: { bus: 'world', prio: 3, n: 3, win: 0.12 },
    coin: { bus: 'ui', prio: 1, n: 1, win: 0.07 },
    impact: { bus: 'world', prio: 0, n: 2, win: 0.08 },
    minor: { bus: 'player', prio: 0 },
  };
  const MAX_VOICES = 16, MIN_GAP = 0.04;
  let voices = [], listenX = 320;
  const lastPlay = {}, groupStarts = {};
  let out = null, outEnd = 0; // uscita e fine della voce che si sta costruendo
  function voiceUntil(t) { if (t > outEnd) outEnd = t; }
  function stopVoice(v, t) {
    voices.splice(voices.indexOf(v), 1);
    v.node.gain.cancelScheduledValues(t);
    v.node.gain.setTargetAtTime(0, t, 0.008);
  }
  // true se il suono può partire; se serve, toglie il posto a una voce meno importante
  function admit(name, gid, t) {
    const g = GROUPS[gid];
    voices = voices.filter((v) => { if (v.end > t) return true; v.node.disconnect(); return false; });
    if (t - (name in lastPlay ? lastPlay[name] : -1) < MIN_GAP) return false;
    const starts = groupStarts[gid] = (groupStarts[gid] || []).filter((s) => t - s < (g.win || 0));
    if (g.n && starts.length >= g.n) return false;
    const mine = voices.filter((v) => v.gid === gid);
    if (g.voices && mine.length >= g.voices) stopVoice(mine[0], t);
    if (voices.length >= MAX_VOICES) {
      const low = voices.reduce((a, b) => (GROUPS[b.gid].prio < GROUPS[a.gid].prio ? b : a));
      if (GROUPS[low.gid].prio > g.prio) return false;
      stopVoice(low, t);
    }
    starts.push(t); lastPlay[name] = t;
    return true;
  }
  // centro dello schermo nel mondo: da qui si calcola la posizione stereo
  function setListener(x) { listenX = x; }

  // ---------------- generatori ----------------
  // Uscita verso la voce corrente, con pan equal-power se il browser lo supporta.
  function clampPan(p) { return p < -1 ? -1 : p > 1 ? 1 : p; }
  function routeOut(node, pan) {
    if (pan && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = clampPan(pan);
      node.connect(p); p.connect(out);
    } else node.connect(out);
  }

  function noise(o) {
    const t0 = now() + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    if (o.rate) src.playbackRate.value = o.rate;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'lowpass';
    f.frequency.setValueAtTime(Math.max(30, o.f0 || 1000), t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + (o.dur || 0.1));
    f.Q.value = o.q || 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol || 0.3), t0 + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
    src.connect(f); f.connect(g); routeOut(g, o.pan);
    src.start(t0, Math.random() * 0.4);
    src.stop(t0 + (o.dur || 0.1) + 0.05); voiceUntil(t0 + (o.dur || 0.1) + 0.05);
  }

  function tone(o) {
    const t0 = now() + (o.delay || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, o.f0), t0);
    const dur = o.dur || 0.1;
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + (o.slide || dur));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol || 0.2), t0 + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); routeOut(g, o.pan);
    osc.start(t0); osc.stop(t0 + dur + 0.04); voiceUntil(t0 + dur + 0.04);
  }

  // ---------------- ambiente: vento ----------------
  // Tre strati: rombo basso del deserto, raffiche di sabbia e un fischio lontano nel canyon.
  function startWind() {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
      d[i] = last * 6;
    }
    windGain = ctx.createGain(); windGain.gain.value = windLevel;
    windGain.connect(bus.world);

    // rombo basso
    const low = ctx.createBufferSource(); low.buffer = buf; low.loop = true;
    const lowF = ctx.createBiquadFilter(); lowF.type = 'lowpass'; lowF.frequency.value = 420; lowF.Q.value = 0.4;
    const lowG = ctx.createGain(); lowG.gain.value = 0.7;
    low.connect(lowF); lowF.connect(lowG); lowG.connect(windGain);
    low.start();
    // raffiche di sabbia, spostate a destra
    const mid = ctx.createBufferSource(); mid.buffer = noiseBuf; mid.loop = true;
    const midF = ctx.createBiquadFilter(); midF.type = 'bandpass'; midF.frequency.value = 680; midF.Q.value = 0.65;
    const midG = ctx.createGain(); midG.gain.value = 0.42;
    mid.connect(midF); midF.connect(midG);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner(); p.pan.value = 0.28; midG.connect(p); p.connect(windGain);
    } else midG.connect(windGain);
    mid.start();
    // fischio lontano, a sinistra
    const wh = ctx.createBufferSource(); wh.buffer = noiseBuf; wh.loop = true; wh.playbackRate.value = 0.83;
    const whF = ctx.createBiquadFilter(); whF.type = 'bandpass'; whF.frequency.value = 1350; whF.Q.value = 6.5;
    const whG = ctx.createGain(); whG.gain.value = 0.15;
    wh.connect(whF); whF.connect(whG);
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner(); p.pan.value = -0.34; whG.connect(p); p.connect(windGain);
    } else whG.connect(windGain);
    wh.start();

    // lento respiro di ogni strato
    const lfo = function (freq, depth, target) {
      const o = ctx.createOscillator(); o.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = depth;
      o.connect(g); g.connect(target); o.start();
      return o;
    };
    windLfo = lfo(0.07, 0.26, lowG.gain);
    lfo(0.113, 0.24, midG.gain);
    lfo(0.049, 0.12, whG.gain);
    lfo(0.041, 380, whF.frequency);
  }

  function setWind(level) {
    windLevel = level;
    if (windGain && ctx) { try { windGain.gain.setTargetAtTime(level, now(), 0.5); } catch (e) {
      ErrorHandler.log(e, { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.LOW, extra: { operation: 'setWind' } });
    } }
  }

  // ---------------- musica: western da film, in stile pixel ----------------
  // 100 bpm, cadenza andalusa di 8 battute (Mi- Mi- Re Re Do Do Si Si):
  // chitarra twang con slapback, ritmo a galoppo, basso, fischio e legnetti.
  function pluckBuffer(freq, dur, damp) {
    const key = Math.round(freq * 10) + '_' + dur + '_' + (damp || 0);
    if (pluckCache[key]) return pluckCache[key];
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * dur);
    const N = Math.max(2, Math.round(sr / freq));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const ring = new Float32Array(N);
    let prev = 0;
    for (let i = 0; i < N; i++) {
      prev = prev * 0.42 + (Math.random() * 2 - 1) * 0.58;
      ring[i] = prev;
    }
    let idx = 0;
    const dp = damp || 0.995;
    for (let i = 0; i < len; i++) {
      const cur = ring[idx];
      const nxt = ring[(idx + 1) % N];
      ring[idx] = (cur + nxt) * 0.5 * dp;
      d[i] = cur;
      idx = (idx + 1) % N;
    }
    const fade = Math.min(600, len);
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    pluckCache[key] = buf;
    return buf;
  }

  function playPluck(freq, t0, vol, dur, damp, cutoff, dest) {
    if (t0 < ctx.currentTime - 0.02) return;
    const src = ctx.createBufferSource();
    src.buffer = pluckBuffer(freq, dur || 0.5, damp || 0.993);
    const g = ctx.createGain(); g.gain.value = vol;
    if (cutoff) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.6;
      src.connect(f); f.connect(g);
    } else src.connect(g);
    g.connect(dest || musicBus);
    src.start(Math.max(t0, ctx.currentTime));
  }

  // chitarra twang (baritono): corda che ringhia, filtrata e con slapback
  function playTwang(m, t0, vol, dur) {
    const f = midi(m);
    playPluck(f, t0, vol, dur || 0.6, 0.9935, 1250);
    playPluck(f * 0.5, t0, vol * 0.45, (dur || 0.6) * 0.9, 0.995, 700);
  }
  // accordo stoppato (pennata muta)
  function playMute(m, t0, vol) {
    playPluck(midi(m), t0, vol, 0.11, 0.985, 1500);
  }

  // nota morbida e sostenuta (basso, pad) programmata a un orario preciso
  function playSoft(freq, t0, vol, dur, attack, type) {
    if (t0 < ctx.currentTime - 0.02) return;
    const t = Math.max(t0, ctx.currentTime);
    const o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + (attack || 0.05));
    g.gain.setValueAtTime(vol, t + Math.max((attack || 0.05) + 0.02, dur - 0.08));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // fischio con vibrato e attacco in scivolata
  function playWhistle(freq, t0, dur, vol) {
    if (t0 < ctx.currentTime - 0.02) return;
    const t = Math.max(t0, ctx.currentTime);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq * 0.94, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 5.6;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(freq * 0.014, t + Math.min(0.35, dur * 0.6));
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.06);
    g.gain.setValueAtTime(vol, t + Math.max(0.09, dur - 0.12));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + dur + 0.05);
    lfo.start(t); lfo.stop(t + dur + 0.05);
  }

  // scacciapensieri: dente di sega in un filtro stretto che si apre e si chiude
  function playJawHarp(freq, t0, vol) {
    if (t0 < ctx.currentTime - 0.02) return;
    const t = Math.max(t0, ctx.currentTime);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq * 2;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 9;
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(1800, t + 0.07);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(f); f.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + 0.27);
  }
  // campana: parziali non armonici con code diverse
  function playBell(freq, t0, vol) {
    if (t0 < ctx.currentTime - 0.02) return;
    const t = Math.max(t0, ctx.currentTime);
    [[1, 1, 2.2], [2.76, 0.45, 1.3], [5.4, 0.2, 0.6]].forEach(([ratio, level, dur]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * level, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(musicBus);
      o.start(t); o.stop(t + dur + 0.05);
    });
  }

  // percussioni: cassa profonda, spazzola, legnetti, campanaccio
  function playPerc(kind, t0, vol) {
    if (t0 < ctx.currentTime - 0.02) return;
    const t = Math.max(t0, ctx.currentTime);
    if (kind === 'boom') {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(84, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      o.connect(g); g.connect(percBus); o.start(t); o.stop(t + 0.2);
      return;
    }
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); const g = ctx.createGain();
    let dur = 0.04;
    if (kind === 'chk') { f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 0.9; dur = 0.045; }
    else if (kind === 'clop') { f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 3.5; dur = 0.028; }
    else { f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 1.2; dur = 0.5; }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(percBus);
    src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.03);
  }

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // accordi: arpeggio twang, nota di basso, triade per le pennate mute
  const CH = {
    Em: { arp: [52, 59, 64, 67, 71, 67, 64, 59], bass: 40, chord: [52, 55, 59] },
    D: { arp: [50, 57, 62, 66, 69, 66, 62, 57], bass: 38, chord: [50, 54, 57] },
    C: { arp: [48, 55, 60, 64, 67, 64, 60, 55], bass: 36, chord: [48, 52, 55] },
    B: { arp: [47, 54, 59, 63, 66, 63, 59, 54], bass: 35, chord: [47, 51, 54] },
  };
  const PROG = ['Em', 'Em', 'D', 'D', 'C', 'C', 'B', 'B'];
  const BOSS_PROG = ['Em', 'Em', 'D', 'D', 'C', 'C', 'B', 'B'];
  // melodia twang: [passo nella battuta, midi, durata in crome]
  const MELODY = {
    0: [[0, 76, 3], [3, 74, 1], [4, 71, 2], [6, 69, 2]],
    1: [[0, 71, 3], [3, 67, 1], [4, 64, 4]],
    2: [[0, 74, 2], [2, 76, 2], [4, 74, 1], [5, 72, 1], [6, 71, 2]],
    3: [[0, 69, 3], [3, 66, 1], [4, 69, 4]],
    4: [[0, 76, 3], [3, 74, 1], [4, 72, 2], [6, 71, 2]],
    5: [[0, 72, 3], [3, 69, 1], [4, 71, 4]],
    6: [[0, 74, 2], [2, 71, 2], [4, 69, 2], [6, 66, 2]],
    7: [[0, 71, 4], [4, 74, 2], [6, 71, 2]],
  };
  // giro da saloon per il rifugio (Do La- Fa Sol)
  const HUB_CH = {
    C: { arp: [48, 55, 60, 64, 67, 64, 60, 55], bass: 36, chord: [48, 52, 55] },
    Am: { arp: [45, 52, 57, 60, 64, 60, 57, 52], bass: 33, chord: [45, 48, 52] },
    F: { arp: [41, 48, 53, 57, 60, 57, 53, 48], bass: 29, chord: [41, 45, 48] },
    G: { arp: [43, 50, 55, 59, 62, 59, 55, 50], bass: 31, chord: [43, 47, 50] },
  };
  const HUB_PROG = ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'];
  const HUB_MELODY = {
    0: [[0, 76, 2], [2, 79, 2], [4, 76, 1], [5, 74, 1], [6, 72, 2]],
    1: [[0, 72, 2], [2, 76, 2], [4, 72, 3], [7, 69, 1]],
    2: [[0, 69, 2], [2, 72, 2], [4, 77, 2], [6, 76, 2]],
    3: [[0, 74, 2], [2, 71, 2], [4, 67, 2], [6, 74, 2]],
    4: [[0, 76, 2], [2, 79, 2], [4, 84, 2], [6, 79, 2]],
    5: [[0, 76, 2], [2, 72, 2], [4, 69, 2], [6, 72, 2]],
    6: [[0, 77, 2], [2, 72, 2], [4, 69, 2], [6, 72, 2]],
    7: [[0, 74, 2], [2, 71, 2], [4, 67, 2], [6, 71, 2]],
  };

  function scheduleStep(step, t0) {
    const bar = Math.floor(step / 8) % 8, b = step % 8;
    const loop = Math.floor(step / 64) % 2;
    const sd = stepDur(), m = mood;
    if (m === 'hub') { scheduleHubStep(bar, b, loop, t0, sd); return; }
    const ch = CH[(m === 'boss' ? BOSS_PROG : PROG)[bar]];
    const drive = isDrive(m);
    // arpeggio twang sui tempi forti
    if (b === 0 || b === 4) playTwang(ch.arp[b === 0 ? 0 : 4] + 12, t0, drive ? 0.21 : 0.20, 0.55);
    else if (b === 2 || b === 6) playTwang(ch.arp[b === 2 ? 2 : 6] + 12, t0, drive ? 0.16 : 0.14, 0.38);
    if (drive && (b === 3 || b === 7)) playTwang(ch.arp[b === 3 ? 3 : 7] + 12, t0, 0.08, 0.22);
    // basso su 1 e 3 (con ottave di spinta in combattimento)
    if (b === 0) { playSoft(midi(ch.bass), t0, 0.11, sd * 1.9, 0.015, 'triangle'); playSoft(midi(ch.bass), t0, 0.06, sd * 1.9, 0.015, 'sine'); }
    else if (b === 4) { playSoft(midi(ch.bass), t0, 0.09, sd * 1.6, 0.015, 'triangle'); }
    if (drive && (b === 2 || b === 6)) playSoft(midi(ch.bass + 12), t0, 0.055, sd * 0.8, 0.01, 'triangle');
    if (m === 'boss' && b === 0) playSoft(midi(ch.bass - 12), t0, 0.05, sd * 7.6, 0.12, 'sawtooth');
    // ritmo a galoppo: accordi stoppati
    if (b === 2 || b === 6) { for (let i = 0; i < 3; i++) playMute(ch.chord[i], t0, i === 0 ? 0.11 : 0.085); }
    else if (b === 3 || b === 5 || b === 7) { for (let i = 0; i < 3; i++) playMute(ch.chord[i], t0, i === 0 ? (drive ? 0.08 : 0.07) : 0.055); }
    if (m === 'boss' && (b === 1 || b === 5)) { playMute(ch.chord[0] + 12, t0, 0.06); playMute(ch.chord[2] + 12, t0, 0.05); }
    // scacciapensieri sul levare e campana a morto che apre il giro
    if (b === 3 || (drive && b === 7)) playJawHarp(midi(ch.bass), t0, 0.06);
    if (bar === 0 && b === 0 && (m === 'boss' || loop === 0)) playBell(midi(ch.bass + 24), t0, m === 'boss' ? 0.12 : 0.07);
    // percussioni
    if (b === 0) playPerc('boom', t0, 0.62);
    else if (b === 4) playPerc('boom', t0, drive ? 0.48 : 0.42);
    else if (b === 2 || b === 6) playPerc('chk', t0, drive ? 0.38 : 0.34);
    else playPerc('clop', t0, m === 'boss' ? 0.30 : 0.24);
    if (drive) {
      if (b === 1 || b === 5) playPerc('chk', t0, 0.17);
      if (b === 3 || b === 7) playPerc('clop', t0, 0.18);
      if ((bar === 3 || bar === 7) && b >= 5) {
        playPerc('clop', t0 + sd * 0.5, 0.20);
        if (b === 7) playPerc('chk', t0 + sd * 0.5, 0.24);
      }
    }
    if (m === 'boss' && b === 0) playPerc('ding', t0, 0.08);
    else if (b === 0 && bar === 0) playPerc('ding', t0, loop ? 0.10 : 0.07);
    // melodia: twang, col fischio solo fuori dal combattimento; nel menu il fischio apre da solo
    if (b === 0 && MELODY[bar]) {
      const evs = MELODY[bar];
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i], mt = t0 + ev[0] * sd, md = ev[2] * sd;
        if (m !== 'menu' || loop === 1) playTwang(ev[1], mt, 0.26, Math.min(0.9, md + 0.12));
        if (m === 'boss') playTwang(ev[1] - 12, mt, 0.15, Math.min(0.8, md + 0.1));
        if (!drive) playWhistle(midi(ev[1]), mt, md + 0.14, 0.095);
        if (loop === 1 && ev[2] >= 2) playTwang(ev[1] - 12, mt + sd * 0.5, 0.10, md);
        if (m === 'combat' && loop === 1 && i === 0) playTwang(ev[1] + 12, mt + sd, 0.09, md * 0.8);
      }
    }
  }
  function scheduleHubStep(bar, b, loop, t0, sd) {
    const ch = HUB_CH[HUB_PROG[bar]];
    if (b === 0) { playSoft(midi(ch.bass), t0, 0.10, sd * 3.2, 0.03, 'triangle'); playSoft(midi(ch.bass), t0, 0.05, sd * 3.2, 0.03, 'sine'); }
    else if (b === 4) playSoft(midi(ch.bass + 7), t0, 0.07, sd * 2.2, 0.03, 'triangle');
    if (b % 2 === 0) {
      for (let i = 0; i < 3; i++) {
        const n = ch.chord[i] + (b === 0 ? 0 : 12);
        playSoft(midi(n), t0 + i * 0.012, 0.055, sd * 1.7, 0.012, 'triangle');
        playPluck(midi(n + 12), t0 + i * 0.012, 0.07, 0.5, 0.992, 2200);
      }
    } else if (b === 5 || b === 7) playMute(ch.chord[1], t0, 0.05);
    if (b === 0) playPerc('boom', t0, 0.26);
    else if (b === 2 || b === 6) playPerc('chk', t0, 0.16);
    else if (b === 4) playPerc('clop', t0, 0.20);
    else if (b === 1 || b === 3 || b === 5) playPerc('clop', t0, 0.12);
    if (b === 0 && HUB_MELODY[bar]) {
      const evs = HUB_MELODY[bar];
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i], mt = t0 + ev[0] * sd, md = ev[2] * sd;
        playSoft(midi(ev[1]), mt, 0.12, md + 0.1, 0.02, 'triangle');
        playPluck(midi(ev[1]), mt, 0.11, Math.min(0.7, md + 0.1), 0.994, 2400);
        if (loop === 1 && bar >= 4) playWhistle(midi(ev[1]), mt, md + 0.12, 0.055);
      }
    }
  }

  function startMusic() {
    stepIdx = 0;
    nextStep = ctx.currentTime + 0.5;
    musicTimer = setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      if (nextStep < ctx.currentTime - 1.2) nextStep = ctx.currentTime + 0.15;
      while (nextStep < ctx.currentTime + 0.7) {
        scheduleStep(stepIdx, nextStep);
        nextStep += stepDur();
        stepIdx++;
      }
    }, 90);
  }

  // plettrata di premi e interfaccia: stessa corda e stesse note (Mi minore) della colonna sonora
  function strum(notes, gap, dur, delay) {
    notes.forEach((n, i) => {
      const t = now() + 0.004 + (delay || 0) + i * gap, d = i === notes.length - 1 ? dur : Math.min(dur, 0.3);
      playPluck(midi(n), t, 0.3, d, 0.996, 3000, out);
      playPluck(midi(n - 12), t, 0.16, d, 0.996, 1100, out);
      voiceUntil(t + d);
    });
  }
  // corda stoppata: tocco secco per selezioni e rifiuti
  function mutedString(n, delay) {
    playPluck(midi(n), now() + 0.004 + (delay || 0), 0.4, 0.11, 0.985, 1800, out);
    voiceUntil(now() + (delay || 0) + 0.12);
  }

  // ---------------- effetti ----------------
  // Spari, colpi, animali e passi non stanno qui: sono registrazioni (SAMPLE_MAP).
  const SOUNDS = {
    dash() {
      noise({ type: 'highpass', f0: 1800, f1: 7000, dur: 0.09, vol: 0.09, attack: 0.07 }); // schiocco di frusta
      // scatto: frustata d'aria, fruscio di cuoio e spinta bassa
      const pan = (Math.random() * 2 - 1) * 0.15;
      noise({ type: 'bandpass', f0: 420, f1: 2100, dur: 0.15, vol: 0.28, q: 1.2, attack: 0.015, pan: pan });
      noise({ type: 'bandpass', f0: 1900, f1: 520, dur: 0.2, vol: 0.22, q: 1.0, attack: 0.025, delay: 0.06, pan: -pan });
      noise({ type: 'lowpass', f0: 520, f1: 180, dur: 0.12, vol: 0.12, attack: 0.01, pan: pan });
      tone({ type: 'sine', f0: 150, f1: 52, dur: 0.18, vol: 0.22, slide: 0.13, attack: 0.004, pan: pan });
      if (Math.random() < 0.5) noise({ type: 'highpass', f0: 4200, f1: 2400, dur: 0.08, vol: 0.045, attack: 0.01, delay: 0.03, pan: -pan });
    },
    dodgeOk() {
      strum([79, 83], 0.05, 0.3);
      noise({ type: 'highpass', f0: 5200, dur: 0.1, vol: 0.07 });
    },
    impact() {
      // proiettile su muro/legno: thwack polveroso, a volte con fischio di rimbalzo
      const r = 0.85 + Math.random() * 0.3, pan = (Math.random() * 2 - 1) * 0.24;
      noise({ type: 'bandpass', f0: 1700 * r, f1: 520, dur: 0.045, vol: 0.5, q: 1.2, attack: 0.001, pan: pan });
      noise({ type: 'lowpass', f0: 760 * r, f1: 180, dur: 0.07, vol: 0.36, attack: 0.001, pan: pan });
      tone({ type: 'square', f0: 430 * r, f1: 170, dur: 0.03, vol: 0.13, slide: 0.022, attack: 0.001, pan: pan });
      if (Math.random() < 0.3) noise({ type: 'highpass', f0: 3600, dur: 0.022, vol: 0.1, delay: 0.012, pan: -pan });
      if (Math.random() < 0.24) {
        // rimbalzo: fischio che scende e si spegne lontano
        const f = 2500 + Math.random() * 900;
        const rp = pan * 0.7 + (Math.random() * 2 - 1) * 0.3;
        tone({ type: 'sine', f0: f, f1: f * 0.42, dur: 0.24, vol: 0.022, slide: 0.2, delay: 0.02, pan: rp });
        tone({ type: 'triangle', f0: f * 1.5, f1: f * 0.62, dur: 0.16, vol: 0.009, slide: 0.14, delay: 0.02, pan: rp });
      }
    },
    locked() {
      tone({ type: 'sine', f0: 96, f1: 50, dur: 0.13, vol: 0.3 });
      noise({ type: 'lowpass', f0: 320, dur: 0.09, vol: 0.22 });
    },
    eject() {
      // bossoli espulsi: tintinnii metallici brevi con rimbalzo, sparsi in stereo
      const r = 0.94 + Math.random() * 0.12, pan = (Math.random() * 2 - 1) * 0.22;
      tone({ type: 'triangle', f0: 1850 * r, f1: 2380 * r, dur: 0.05, vol: 0.055, slide: 0.035, attack: 0.001, pan: pan });
      noise({ type: 'highpass', f0: 4200, dur: 0.02, vol: 0.07, pan: pan });
      tone({ type: 'triangle', f0: 2140 * r, f1: 1680 * r, dur: 0.05, vol: 0.045, slide: 0.04, attack: 0.001, delay: 0.068, pan: -pan * 0.7 });
      noise({ type: 'highpass', f0: 4600, dur: 0.016, vol: 0.05, delay: 0.068, pan: -pan * 0.7 });
      tone({ type: 'sine', f0: 2680 * r, dur: 0.035, vol: 0.025, delay: 0.118, pan: pan * 0.5 });
      noise({ type: 'bandpass', f0: 3100, dur: 0.016, vol: 0.028, q: 2.4, delay: 0.118, pan: pan * 0.5 });
    },
    reloadDone() {
      // tamburo che gira a scatti e si chiude: crepitio breve e pulito
      for (let i = 0; i < 4; i++) {
        const d = 0.02 + i * 0.04;
        noise({ type: 'bandpass', f0: 2300 + (i % 2) * 400, dur: 0.014, vol: 0.11 + i * 0.012, q: 2.4, delay: d });
        tone({ type: 'square', f0: 860 + i * 50, f1: 600, dur: 0.016, vol: 0.032, slide: 0.012, delay: d });
        tone({ type: 'triangle', f0: 1500 + i * 90, dur: 0.02, vol: 0.022, delay: d + 0.004 });
      }
      noise({ type: 'bandpass', f0: 1700, dur: 0.032, vol: 0.22, q: 2.0, delay: 0.19 });
      tone({ type: 'square', f0: 380, f1: 215, dur: 0.045, vol: 0.065, slide: 0.03, delay: 0.19 });
      noise({ type: 'bandpass', f0: 2500, dur: 0.02, vol: 0.11, q: 2.4, delay: 0.205 });
    },
    ammo() {
      strum([64, 71], 0.06, 0.25);
      noise({ type: 'highpass', f0: 5200, dur: 0.05, vol: 0.06, delay: 0.03 });
    },
    recover() {
      strum([59, 64], 0.08, 0.3);
    },
    pause() {
      strum([71, 64], 0.06, 0.2);
    },
    unpause() {
      strum([64, 71], 0.06, 0.2);
    },
    switchW() {
      // fondina: due tocchi di cuoio e corda stoppata
      noise({ type: 'bandpass', f0: 1500, dur: 0.025, vol: 0.32, q: 1.5 });
      noise({ type: 'bandpass', f0: 1000, dur: 0.03, vol: 0.26, q: 1.3, delay: 0.06 });
      mutedString(59);
    },
    empty() {
      // a secco o rifiutato: scatto metallico e corda bassa stoppata
      noise({ type: 'bandpass', f0: 2400, dur: 0.03, vol: 0.3, q: 2.2 });
      mutedString(47, 0.01);
    },
    chestOpen() {
      tone({ type: 'sawtooth', f0: 140, f1: 240, dur: 0.28, vol: 0.08, attack: 0.04 });
      noise({ type: 'bandpass', f0: 800, f1: 1500, dur: 0.24, vol: 0.16, q: 2 });
      strum([64, 67, 71, 76], 0.09, 0.6, 0.2);
    },
    itemGet() {
      strum([64, 67, 71, 76], 0.07, 0.55);
    },
    secretOpen() {
      noise({ type: 'lowpass', f0: 520, f1: 90, dur: 0.5, vol: 0.8 });
      noise({ type: 'bandpass', f0: 1400, f1: 300, dur: 0.4, vol: 0.3 });
      tone({ type: 'sine', f0: 72, f1: 34, dur: 0.5, vol: 0.5 });
    },
    bombThrow() {
      noise({ type: 'bandpass', f0: 600, f1: 1700, dur: 0.2, vol: 0.24, q: 1.0, attack: 0.03 });
    },
    charge() {
      tone({ type: 'sawtooth', f0: 70, f1: 122, dur: 0.5, vol: 0.2, attack: 0.06 });
      noise({ type: 'lowpass', f0: 240, f1: 120, dur: 0.55, vol: 0.42, attack: 0.05 });
    },
    slam() {
      // schianto a terra: tonfo profondo, polvere e vibrazione
      noise({ type: 'lowpass', f0: 680, f1: 70, dur: 0.36, vol: 0.62, attack: 0.002 });
      noise({ type: 'bandpass', f0: 1300, f1: 320, dur: 0.12, vol: 0.2, q: 0.8, attack: 0.001 });
      tone({ type: 'sine', f0: 116, f1: 36, dur: 0.34, vol: 0.55, slide: 0.26, attack: 0.001 });
      tone({ type: 'triangle', f0: 178, f1: 52, dur: 0.14, vol: 0.2, slide: 0.1, attack: 0.001 });
      tone({ type: 'square', f0: 78, f1: 38, dur: 0.1, vol: 0.07, slide: 0.07, attack: 0.001 });
    },
    knock() {
      tone({ type: 'triangle', f0: 150, f1: 70, dur: 0.09, vol: 0.28 });
      noise({ type: 'bandpass', f0: 700, f1: 300, dur: 0.08, vol: 0.26 });
      tone({ type: 'triangle', f0: 140, f1: 64, dur: 0.09, vol: 0.24, delay: 0.14 });
      noise({ type: 'bandpass', f0: 640, f1: 280, dur: 0.08, vol: 0.22, delay: 0.14 });
      tone({ type: 'square', f0: 240, f1: 130, dur: 0.06, vol: 0.04, delay: 0.3 });
    },
    bossRoar() {
      tone({ type: 'sawtooth', f0: 96, f1: 44, dur: 0.8, vol: 0.24, attack: 0.08 });
      tone({ type: 'square', f0: 62, f1: 40, dur: 0.8, vol: 0.12, attack: 0.08 });
      noise({ type: 'lowpass', f0: 380, f1: 110, dur: 0.8, vol: 0.28, attack: 0.08 });
    },
    phase() {
      tone({ type: 'sawtooth', f0: 120, f1: 480, dur: 0.5, vol: 0.13, attack: 0.04 });
      noise({ type: 'bandpass', f0: 300, f1: 2400, dur: 0.5, vol: 0.2, q: 0.9, attack: 0.06 });
    },
    flip() {
      noise({ type: 'bandpass', f0: 700, f1: 240, dur: 0.16, vol: 0.38, q: 0.8 });
      tone({ type: 'triangle', f0: 120, f1: 60, dur: 0.14, vol: 0.26 });
      noise({ type: 'lowpass', f0: 300, dur: 0.2, vol: 0.2, delay: 0.05 });
    },
    victory() {
      strum([64, 67, 71, 76], 0.16, 0.7);
      strum([71, 74, 76, 79, 83], 0.14, 1, 0.8);
      tone({ type: 'sine', f0: 82.4, dur: 1.4, vol: 0.25, delay: 0.48 });
    },
    doorOpen() {
      // tavola che salta, cardini e plettrata
      noise({ type: 'lowpass', f0: 700, f1: 180, dur: 0.2, vol: 0.5 });
      tone({ type: 'sawtooth', f0: 92, f1: 168, dur: 0.4, vol: 0.09, attack: 0.03 });
      noise({ type: 'bandpass', f0: 620, f1: 1500, dur: 0.4, vol: 0.16, q: 3 });
      strum([59, 64, 71], 0.1, 0.6, 0.25);
    },
    newRoom() {
      noise({ type: 'bandpass', f0: 280, f1: 1500, dur: 0.36, vol: 0.32, q: 0.8, attack: 0.04 });
      tone({ type: 'sine', f0: 82, f1: 48, dur: 0.3, vol: 0.3 });
    },
    gameover() {
      strum([71, 67, 64, 59, 52], 0.27, 1, 0.1);
      tone({ type: 'sine', f0: 65, f1: 30, dur: 0.9, vol: 0.4, delay: 0.95 });
    },
    synergy() {
      strum([64, 71, 76, 79, 83], 0.065, 0.7);
      noise({ type: 'highpass', f0: 5200, dur: 0.22, vol: 0.05, delay: 0.18 });
    },
    heal() {
      strum([67, 71, 74], 0.1, 0.5);
    },
    eliteSpawn() {
      // avvistato un ricercato: corno basso e rullata
      tone({ type: 'sawtooth', f0: 98, f1: 82, dur: 0.42, vol: 0.18, attack: 0.04 });
      tone({ type: 'square', f0: 147, f1: 123.5, dur: 0.38, vol: 0.09, attack: 0.04, delay: 0.02 });
      noise({ type: 'lowpass', f0: 520, f1: 180, dur: 0.46, vol: 0.24, attack: 0.05 });
      noise({ type: 'bandpass', f0: 1800, f1: 700, dur: 0.18, vol: 0.12, q: 1.0, delay: 0.32 });
    },
    eliteDown() {
      strum([64, 64, 71, 76], 0.085, 0.6);
    },
    shockwave() {
      // onda di spinta (riflessi / schivata perfetta)
      noise({ type: 'bandpass', f0: 420, f1: 2400, dur: 0.22, vol: 0.3, q: 0.9, attack: 0.015 });
      noise({ type: 'bandpass', f0: 2400, f1: 380, dur: 0.2, vol: 0.22, q: 1.0, delay: 0.06 });
      tone({ type: 'sine', f0: 150, f1: 54, dur: 0.22, vol: 0.26 });
    },
    frenzy() {
      strum([64, 67, 71, 74], 0.035, 0.3);
      noise({ type: 'bandpass', f0: 900, f1: 2600, dur: 0.16, vol: 0.14, q: 1.2, attack: 0.01 });
    },
    trap() {
      // trappola / meccanismo a scatto
      noise({ type: 'bandpass', f0: 2600, dur: 0.02, vol: 0.24, q: 2.6 });
      tone({ type: 'square', f0: 760, f1: 220, dur: 0.06, vol: 0.09 });
      noise({ type: 'highpass', f0: 3600, f1: 1400, dur: 0.14, vol: 0.14, delay: 0.02 });
      tone({ type: 'triangle', f0: 130, f1: 60, dur: 0.12, vol: 0.2 });
    },
    howl() {
      // ululato del lupo
      tone({ type: 'sine', f0: 330, f1: 470, dur: 0.32, vol: 0.14, slide: 0.22, attack: 0.06 });
      tone({ type: 'triangle', f0: 340, f1: 445, dur: 0.42, vol: 0.1, slide: 0.28, attack: 0.07, delay: 0.05 });
      noise({ type: 'bandpass', f0: 700, f1: 500, dur: 0.4, vol: 0.06, q: 2.0, attack: 0.08 });
    },
    gamble() {
      noise({ type: 'bandpass', f0: 2200, dur: 0.02, vol: 0.2, q: 2.4 });
      strum([62, 65], 0.14, 0.35, 0.05);
    },
    zap() {
      // scossa del telegrafo: schiocco secco e ronzio che cade
      const r = 0.9 + Math.random() * 0.25;
      noise({ type: 'highpass', f0: 5200 * r, f1: 2400, dur: 0.07, vol: 0.12, attack: 0.001 });
      tone({ type: 'sawtooth', f0: 1500 * r, f1: 190, dur: 0.1, vol: 0.05, slide: 0.08, attack: 0.001 });
      tone({ type: 'square', f0: 110 * r, dur: 0.09, vol: 0.04, attack: 0.002 });
    },
    whistle() {
      // fischio a vapore: tre note insieme che salgono e calano, poi un secondo fischio piu' lungo
      [[0, 0.24], [0.32, 0.62]].forEach(function (b) {
        [587, 740, 880].forEach(function (f, i) { tone({ type: i ? 'triangle' : 'sawtooth', f0: f * 0.93, f1: f, slide: 0.07, dur: b[1], vol: i ? 0.09 : 0.035, delay: b[0], attack: 0.03 }); });
        noise({ type: 'bandpass', f0: 2600, f1: 2100, q: 0.7, dur: b[1], vol: 0.09, delay: b[0], attack: 0.03 });
      });
    },
    bell() {
      // campana dello sceriffo: colpo del batacchio e parziali non armonici che si spengono
      noise({ type: 'bandpass', f0: 2600, dur: 0.03, vol: 0.2, q: 1.5, attack: 0.001 });
      [[1, 0.2, 1.7], [2.02, 0.1, 1.2], [2.76, 0.1, 0.9], [5.4, 0.05, 0.4]].forEach(function (p) { tone({ type: 'sine', f0: 392 * p[0], dur: p[2], vol: p[1], attack: 0.003 }); });
    },
    train() {
      // passaggio del treno: rombo e colpi delle ruote che accelerano
      noise({ type: 'lowpass', f0: 420, f1: 130, dur: 1.5, vol: 0.4, attack: 0.12 });
      for (let i = 0; i < 11; i++) {
        noise({ type: 'bandpass', f0: 900, f1: 380, q: 1.2, dur: 0.07, vol: 0.2, delay: 0.04 + i * 0.13, attack: 0.002 });
        tone({ type: 'sine', f0: 96, f1: 46, dur: 0.09, vol: 0.2, delay: 0.04 + i * 0.13, attack: 0.002 });
      }
    },
    clock() {
      // quattro ticchettii che rallentano, sopra una nota che scende
      [0, 0.13, 0.31, 0.56].forEach(function (d, i) { tone({ type: 'square', f0: i % 2 ? 1500 : 2050, dur: 0.03, vol: 0.09, delay: d, attack: 0.001 }); noise({ type: 'highpass', f0: 5000, dur: 0.02, vol: 0.08, delay: d, attack: 0.001 }); });
      tone({ type: 'sine', f0: 520, f1: 130, slide: 0.6, dur: 0.7, vol: 0.12, attack: 0.01 });
    },
    molotov() {
      // lancio della bottiglia infuocata: fruscio in salita
      noise({ type: 'bandpass', f0: 800, f1: 2300, dur: 0.18, vol: 0.15, q: 1.1, attack: 0.02 });
      tone({ type: 'triangle', f0: 230, f1: 430, dur: 0.15, vol: 0.08, slide: 0.1 });
    },
    ignite() {
      // il fuoco prende: soffio basso e crepitio
      noise({ type: 'lowpass', f0: 1900, f1: 280, dur: 0.42, vol: 0.26, attack: 0.01 });
      noise({ type: 'highpass', f0: 3200, f1: 1100, dur: 0.14, vol: 0.10 });
      tone({ type: 'sawtooth', f0: 140, f1: 60, dur: 0.3, vol: 0.09, slide: 0.2 });
    },
    combo() {
      strum(Math.random() < 0.5 ? [71, 76] : [74, 79], 0.05, 0.25);
    },
  };


  // ---------------- suoni registrati ----------------
  // nome del gioco -> [campione, intonazione, durata massima]; gli altri nomi sono in SOUNDS
  const SAMPLE_MAP = {
    shoot: ['snap', 1], shootHeavy: ['blast', 1], shootRifle: ['crunch', 1.04], shootLong: ['snap', 0.78],
    shootLever: ['crunch', 0.92], shootTwin: ['snap', 1.15, 0.15], shootCannon: ['blast', 0.8],
    enemyShoot: ['revolver', 1.22, 0.2], tiratoreShot: ['rifle', 1.2, 0.25], sniperShot: ['crunch', 0.75], bossShot: ['shotgun', 1.15, 0.35],
    dry: ['dry', 1], cock: ['cock', 1], reloadStart: ['reload', 1], hit: ['hit', 1], kill: ['death', 1],
    playerDie: ['death', 0.8], breakWood: ['wood', 1], woodHit: ['wood', 1.3], glass: ['glass', 1],
    hurt: ['buzz', 1], explosion: ['explosion', 1], windup: ['rattle', 1], slash: ['knife', 1], clank: ['shield', 1],
    coin: ['coin', 1], bark: ['bark', 1], neigh: ['neigh', 1], step: ['step', 1],
  };
  // nome -> [gruppo, guadagno in dB]: tarati perche' ogni gruppo esca al suo livello
  const MIX = {
    shoot: ['shot', 8.4], shootHeavy: ['shot', 5], shootRifle: ['shot', 3.4], shootLong: ['shot', 7.4], shootLever: ['shot', 4.7], shootTwin: ['shot', 7.1], shootCannon: ['shot', 4.5],
    hurt: ['hurt', -0.7], playerDie: ['hurt', -1.5],
    windup: ['alert', -6.7], charge: ['alert', 3.2], eliteSpawn: ['alert', 1.8], locked: ['alert', 14.4], clock: ['alert', 1.4],
    enemyShoot: ['enemyShot', -7.7], tiratoreShot: ['enemyShot', -5.9], sniperShot: ['enemyShot', -0.8], bossShot: ['enemyShot', 4.2],
    hit: ['hit', -4.1], kill: ['hit', -4.4],
    dash: ['self', 6.5], dodgeOk: ['self', 2.1], slash: ['self', 3.5], reloadStart: ['self', -5.6], reloadDone: ['self', 8.3], cock: ['self', -10.4], dry: ['self', -5.3], shockwave: ['self', 8.8], frenzy: ['self', -4.9], zap: ['self', 23.6],
    bark: ['enemy', -6], howl: ['enemy', 0.4], neigh: ['enemy', -7.2], bossRoar: ['enemy', -2.2], phase: ['enemy', 4.7],
    explosion: ['world', -4.9], slam: ['world', 5.4], breakWood: ['world', -7.3], glass: ['world', -4.6], clank: ['world', -1.6], flip: ['world', 14.8], knock: ['world', 1.1], trap: ['world', 10.3], ignite: ['world', 9.7], molotov: ['world', 18.1], bombThrow: ['world', 15.9], secretOpen: ['world', -0.4], whistle: ['world', 1.3], train: ['world', 3.5], bell: ['world', 3], newRoom: ['world', 2.5],
    coin: ['coin', -8.4],
    impact: ['impact', 24.3], woodHit: ['impact', -11],
    step: ['minor', -12], eject: ['minor', 10.9],
    switchW: ['ui', -5.5], empty: ['ui', -2.5], ammo: ['ui', -3.9], itemGet: ['ui', -3.5], recover: ['ui', -6.3], pause: ['ui', -5.1], unpause: ['ui', -7.4], chestOpen: ['ui', -2.3], victory: ['ui', -5.7], doorOpen: ['ui', -2.9], gameover: ['ui', -8.5], synergy: ['ui', -2.5], heal: ['ui', -3.9], eliteDown: ['ui', -2.2], gamble: ['ui', -4.3], combo: ['ui', -2.5],
  };
  // ---------------- spari sintetizzati, a 8 bit ----------------
  const SYNTH_SR = 22050;
  // rumore che tiene il valore per un ciclo di ph: e' la grana 8 bit
  function noiser() { let v = 1, last = -1; return (ph) => { const n = ph | 0; if (n !== last) { last = n; v = Math.random() * 2 - 1; } return v; }; }
  const slide = (a, b, x) => a * Math.pow(b / a, x);
  // nome -> [durata, intonazione, fabbrica di (x da 0 a 1, p) -> campione]
  const SYNTHS = {
    // schiocco secco e una coda bassa
    snap: [0.16, 1, () => {
      const n = noiser(); let ph = 0;
      return (x, p) => { const hit = x < 0.11; ph += (hit ? 16000 : slide(3000, 500, x)) * p / SYNTH_SR; return n(ph) * (hit ? 1 : 0.55 * (1 - x) * (1 - x)); };
    }],
    // il danno: ronzio aspro che scende e trema
    buzz: [0.24, 1, () => {
      let ph = 0;
      return (x, p) => { ph += slide(220, 110, x) * (Math.sin(x * 45) > 0 ? 1.35 : 0.65) * p / SYNTH_SR; return (ph % 1 < 0.125 ? 1 : -1) * Math.pow(1 - x, 0.8); };
    }],
    blast: [0.51, 0.65, () => {
      const n = noiser(); let a = 0, b = 0;
      return (x, p) => {
        a += slide(160, 40, x) * p / SYNTH_SR; b += slide(5000, 300, x) * p / SYNTH_SR;
        return Math.round((((a % 1) * 2 - 1) * 0.5 + n(b) * 0.8) * 4) / 4 * Math.pow(1 - x, 2.2);
      };
    }],
    crunch: [0.153, 1.2, () => {
      const n = noiser(); let ph = 0;
      return (x, p) => { ph += slide(11000, 900, x) * p / SYNTH_SR; return n(ph) * (1 - x) * (1 - x); };
    }],
  };
  // prese ad altezze un po' diverse: il tamburo da sei non suona sempre uguale
  const TAKES = [1, 0.93, 1.08, 0.97];
  function synthBuffer(id, take) {
    const [dur, base, make] = SYNTHS[id], p = base * (id === 'snap' || id === 'buzz' ? take : 1), f = make(), buf = ctx.createBuffer(1, Math.ceil(dur * SYNTH_SR), SYNTH_SR), d = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < d.length; i++) { d[i] = f(i / d.length, p); peak = Math.max(peak, Math.abs(d[i])); }
    for (let i = 0; i < d.length; i++) d[i] *= 0.6 / peak * Math.min(1, i / 22); // 1 ms di salita contro lo schiocco
    return buf;
  }
  const sampleBank = {};
  function loadSamples() {
    // quattro prese di ognuno: il rumore cambia a ogni colpo
    Object.keys(SYNTHS).forEach((id) => { sampleBank[id] = TAKES.map((take) => synthBuffer(id, take)); });
    if (typeof SAMPLES === 'undefined' || !ctx.decodeAudioData) return;
    Object.keys(SAMPLES).forEach((id) => {
      sampleBank[id] = [];
      SAMPLES[id].forEach((b64) => {
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        ctx.decodeAudioData(bytes.buffer, (buf) => sampleBank[id].push(buf), () => {});
      });
    });
  }
  // suoni che tornano di continuo: [intonazione, volume] a caso di ± tanto, e un velo di filtro
  const VARY = { step: [0.18, 0.25], hurt: [0.05, 0.08] };
  ['shoot', 'shootHeavy', 'shootRifle', 'shootLong', 'shootLever', 'shootTwin', 'shootCannon', 'enemyShoot', 'tiratoreShot', 'sniperShot', 'bossShot'].forEach((n) => { VARY[n] = [0.09, 0.12]; });
  ['shoot', 'shootLong', 'shootTwin'].forEach((n) => { VARY[n] = [0.08, 0.08]; });
  const around = (w) => 1 - w + Math.random() * 2 * w;
  const lastTake = {}; // fra piu' registrazioni non esce due volte di fila la stessa
  let coinRun = 0;
  function playSample(name, t) {
    const m = SAMPLE_MAP[name], bank = m && sampleBank[m[0]];
    if (!bank || !bank.length) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), own = MIX[name][0] === 'shot';
    let i = (Math.random() * bank.length) | 0;
    if (i === lastTake[m[0]]) i = (i + 1) % bank.length;
    src.buffer = bank[lastTake[m[0]] = i];
    // monete in fila: ognuna sale di un gradino
    const vary = VARY[name];
    const rate = m[1] * (name === 'coin' ? 1 + Math.min(8, coinRun) * 0.06 : around(vary ? vary[0] : 0.04));
    src.playbackRate.value = rate;
    let len = src.buffer.duration / rate;
    if (m[2] && m[2] < len) {
      // coda tagliata: i colpi restano staccati
      len = m[2];
      g.gain.setValueAtTime(1, t + len * 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + len);
    }
    if (vary) {
      const f = ctx.createBiquadFilter(), v = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 4000 + Math.random() * 7000;
      v.gain.value = around(vary[1]);
      src.connect(f); f.connect(g); g.connect(v); v.connect(out);
    } else { src.connect(g); g.connect(out); }
    src.start(t); src.stop(t + len); voiceUntil(t + len);
    // corpo basso sotto il tuo colpo
    if (own && m[0] !== 'snap') tone({ type: 'sine', f0: 150 * rate, f1: 52, dur: 0.11, vol: m[2] ? 0.1 : 0.22, slide: 0.08, attack: 0.004 });
  }

  // x: posizione nel mondo di chi suona (nemici, urti); senza, il suono sta al centro
  function play(name, x) {
    if (!ready || !ctx || muted || away) return;
    const mix = MIX[name];
    if (!mix) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime, gid = mix[0], since = t - (name in lastPlay ? lastPlay[name] : -9);
      if (!admit(name, gid, t)) return;
      if (name === 'coin') coinRun = since < 0.6 ? coinRun + 1 : 0;
      const v = ctx.createGain();
      v.gain.value = Math.pow(10, mix[1] / 20);
      // scatti e fendenti sono gli stessi per tutti: con una posizione sono di un nemico
      let dest = gid === 'enemyShot' ? enemyShotIn : bus[x !== undefined && GROUPS[gid].bus === 'player' && gid !== 'hit' ? 'enemy' : GROUPS[gid].bus];
      if (x !== undefined && typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner(); p.pan.value = clampPan((x - listenX) / 320) * 0.7;
        p.connect(dest); dest = p;
      }
      v.connect(dest);
      if (name === 'explosion' || (gid === 'shot' && !SAMPLE_MAP[name][2])) v.connect(echoIn);
      out = v; outEnd = t;
      if (SAMPLE_MAP[name]) playSample(name, t); else SOUNDS[name]();
      voices.push({ gid: gid, end: outEnd, node: v });
      if (gid === 'hurt') duckMusic(0.35, 0.3);
      else if (gid === 'alert') duckMusic(0.6, 0.15);
      else if (gid === 'shot') duckMusic(0.58, 0.08);
    } catch (e) {
      ErrorHandler.log(e, { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.LOW, extra: { operation: 'play', sound: name } });
    }
  }

  // la musica fa posto; un abbassamento lieve non accorcia quello più forte in corso
  let duckDepth = 1, duckEnd = 0;
  function duckMusic(depth, hold) {
    const t = now(), gain = musicDuck.gain;
    if (t < duckEnd && depth > duckDepth) return;
    duckDepth = depth; duckEnd = t + hold;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(depth, t, 0.006);
    gain.setTargetAtTime(1, t + hold, 0.07);
  }

  function applyGain() {
    if (!master || !ctx) return;
    try { master.gain.setTargetAtTime(muted ? 0 : volume, now(), 0.02); } catch (e) {
      ErrorHandler.log(e, { category: ErrorHandler.CATEGORY.AUDIO, severity: ErrorHandler.SEVERITY.LOW, extra: { operation: 'applyGain' } });
    }
  }
  function toggleMute() {
    muted = !muted;
    applyGain();
    return muted;
  }
  // volume da 0.1 a 1.0 a passi di 0.1; regolare il volume toglie il muto
  function setVolume(v) {
    volume = Math.round(clamp01(v) * 10) / 10;
    if (volume < 0.1) volume = 0.1;
    if (muted) muted = false;
    applyGain();
    return { volume, muted };
  }
  function changeVolume(delta) { return setVolume(volume + delta); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  return {
    init, setAway, play, setWind, setMusicMood, setListener, toggleMute, setVolume, changeVolume,
    isMuted: () => muted, getVolume: () => volume, isReady: () => ready,
    audioInfo: () => {
      return { ready: ready, state: ctx ? ctx.state : 'none', music: !!musicTimer, voices: voices.length, groups: voices.map((v) => v.gid) };
    },
  };
})();
