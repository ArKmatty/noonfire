'use strict';
/* Legge assets/sprites/*.png e scrive js/sprite-manifest.js con i riquadri di ritaglio.
   Uso: node scripts/sprites.js          (poi node scripts/build.js)
   I PNG devono essere RGBA a 8 bit, non interlacciati, con sfondo trasparente. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'assets', 'sprites');
const THREE = 'melee cecchino scudiero piromane dinamitardo bandolero tiratore jefe toro reverendo verdugo cuervo cane lupo caricatore'.split(' ');
const ONE = 'cavaliere arma_doppietta arma_longcolt arma_winchester arma_gemelli arma_cannotto arma_machete'.split(' ');
// asset del rework: un riquadro per file (NPC del rifugio, arredi, props della strada, proiettili, effetti)
const EXTRA = 'npc_viejo npc_arsenale npc_pianista npc_sarto prop_pianoforte prop_tavolino prop_bacheca prop_bancone prop_tappeto prop_carro prop_staccionata prop_veranda proj_player proj_pellet prop_piedistallo prop_lucchetto proj_boss_bomb fx_dust_puff'.split(' ')
  // oggetti, forzieri, arredi, facciata e trofei (scripts/cutouts.py)
  .concat('icon_barile icon_whisky icon_treno icon_orologio icon_mezzogiorno icon_tonico icon_taglia icon_dado icon_cuore icon_grilletto icon_ricarica icon_stivali icon_schivata icon_calibro icon_perforante icon_mira icon_sangue icon_frenesia icon_riflesso icon_fortuna icon_rimbalzo icon_ultimo icon_tuffo icon_fuoco icon_lazo icon_dinamite icon_doppia icon_ferro icon_calamita icon_punte icon_serpente icon_telegrafo icon_fiaschetta icon_stella icon_carta icon_goccia icon_moneta icon_dollaro icon_cura icon_munizioni ui_bg ui_bg_eroe ui_logo ui_panel ui_button ui_button_sel ui_ribbon'.split(' '))
  .concat('item_dinamite item_molotov item_rotolante item_cuore item_munizioni forziere_legno forziere_legno_aperto forziere_oro forziere_oro_aperto forziere_boss forziere_boss_aperto prop_sedia prop_sgabello prop_bottiglia prop_abbeveratoio prop_fieno prop_bancone_v prop_tavolo_giu prop_tavolo_taglio prop_carro_giu fac_finestra fac_lanterna fac_manifesto hub_rastrelliera trofeo_sombrero trofeo_corna trofeo_libro trofeo_ascia trofeo_piuma muro_cima_saloon muro_fronte_saloon muro_cima_strada muro_fronte_strada tenda tenda_stretta telo telo_stretto panni_camicia panni_calzoni panni_mutandoni panni_lenzuolo panni_tovaglia panni_palo porta_chiusa porta_aperta porta_sottile_chiusa porta_sottile_aperta'.split(' '));
// pavimenti (scripts/floors.py): il file intero; floor_sassi e' una striscia di sassi
// muri e anta della porta (scripts/walls.py): anche questi a file intero
const FLOOR = ['floor_saloon', 'floor_strada', 'wall_saloon', 'wall_strada', 'door_leaf', 'fx_boom', 'fx_fiamma', 'fx_gas', 'fx_stella', 'fx_cannone', 'fx_scheggia', 'fx_pozza', 'fx_vortice', 'fx_scarica', 'fx_treno', 'fx_fumo', 'fx_cappello', 'fx_fiasca', 'fx_serpe', 'fx_scintille', 'fx_avviso', 'fx_bossolo', 'fx_colpo_p', 'fx_colpo_m', 'fx_colpo_g', 'fx_comparsa', 'fx_fendente', 'fx_giro', 'fx_lampo', 'fx_lampo_g', 'fx_miccia', 'fx_parata', 'fx_polvere', 'fx_polvere_g', 'fx_riflesso', 'fx_rottura', 'fx_sbuffo', 'fx_scintilla', 'fx_stordito', 'eroe_a_gambe_davanti', 'eroe_a_gambe_lato', 'eroe_a_gambe_dietro', 'eroe_a_busto_davanti', 'eroe_a_busto_lato', 'eroe_a_busto_dietro', 'eroe_a_capriola_davanti', 'eroe_a_capriola_lato', 'eroe_a_capriola_dietro', 'eroe_a_mani', 'eroe_a_morte', 'bandito_a_fermo_davanti', 'bandito_a_fermo_lato', 'bandito_a_fermo_dietro', 'bandito_a_passo_davanti', 'bandito_a_passo_lato', 'bandito_a_passo_dietro', 'bandito_a_mira_davanti', 'bandito_a_mira_lato', 'bandito_a_mira_dietro', 'bandito_a_sparo_davanti', 'bandito_a_sparo_lato', 'bandito_a_sparo_dietro', 'bandito_a_colpito_davanti', 'bandito_a_colpito_lato', 'bandito_a_colpito_dietro', 'bandito_a_morte', 'melee_a_fermo_davanti', 'melee_a_fermo_lato', 'melee_a_fermo_dietro', 'melee_a_passo_davanti', 'melee_a_passo_lato', 'melee_a_passo_dietro', 'melee_a_colpito_davanti', 'melee_a_colpito_lato', 'melee_a_colpito_dietro', 'melee_a_carica_davanti', 'melee_a_carica_lato', 'melee_a_carica_dietro', 'melee_a_fendente_davanti', 'melee_a_fendente_lato', 'melee_a_fendente_dietro', 'melee_a_fiato_davanti', 'melee_a_fiato_lato', 'melee_a_fiato_dietro', 'melee_a_morte', 'bandolero_a_fermo_davanti', 'bandolero_a_fermo_lato', 'bandolero_a_fermo_dietro', 'bandolero_a_passo_davanti', 'bandolero_a_passo_lato', 'bandolero_a_passo_dietro', 'bandolero_a_colpito_davanti', 'bandolero_a_colpito_lato', 'bandolero_a_colpito_dietro', 'bandolero_a_mira_davanti', 'bandolero_a_mira_lato', 'bandolero_a_mira_dietro', 'bandolero_a_sparo_davanti', 'bandolero_a_sparo_lato', 'bandolero_a_sparo_dietro', 'bandolero_a_morte', 'tiratore_a_fermo_davanti', 'tiratore_a_fermo_lato', 'tiratore_a_fermo_dietro', 'tiratore_a_passo_davanti', 'tiratore_a_passo_lato', 'tiratore_a_passo_dietro', 'tiratore_a_colpito_davanti', 'tiratore_a_colpito_lato', 'tiratore_a_colpito_dietro', 'tiratore_a_mira_davanti', 'tiratore_a_mira_lato', 'tiratore_a_mira_dietro', 'tiratore_a_sparo_davanti', 'tiratore_a_sparo_lato', 'tiratore_a_sparo_dietro', 'tiratore_a_morte', 'cecchino_a_fermo_davanti', 'cecchino_a_fermo_lato', 'cecchino_a_fermo_dietro', 'cecchino_a_passo_davanti', 'cecchino_a_passo_lato', 'cecchino_a_passo_dietro', 'cecchino_a_colpito_davanti', 'cecchino_a_colpito_lato', 'cecchino_a_colpito_dietro', 'cecchino_a_mira_davanti', 'cecchino_a_mira_lato', 'cecchino_a_mira_dietro', 'cecchino_a_sparo_davanti', 'cecchino_a_sparo_lato', 'cecchino_a_sparo_dietro', 'cecchino_a_morte', 'dinamitardo_a_fermo_davanti', 'dinamitardo_a_fermo_lato', 'dinamitardo_a_fermo_dietro', 'dinamitardo_a_passo_davanti', 'dinamitardo_a_passo_lato', 'dinamitardo_a_passo_dietro', 'dinamitardo_a_colpito_davanti', 'dinamitardo_a_colpito_lato', 'dinamitardo_a_colpito_dietro', 'dinamitardo_a_carica_davanti', 'dinamitardo_a_carica_lato', 'dinamitardo_a_carica_dietro', 'dinamitardo_a_tiro_davanti', 'dinamitardo_a_tiro_lato', 'dinamitardo_a_tiro_dietro', 'dinamitardo_a_morte', 'piromane_a_fermo_davanti', 'piromane_a_fermo_lato', 'piromane_a_fermo_dietro', 'piromane_a_passo_davanti', 'piromane_a_passo_lato', 'piromane_a_passo_dietro', 'piromane_a_colpito_davanti', 'piromane_a_colpito_lato', 'piromane_a_colpito_dietro', 'piromane_a_carica_davanti', 'piromane_a_carica_lato', 'piromane_a_carica_dietro', 'piromane_a_tiro_davanti', 'piromane_a_tiro_lato', 'piromane_a_tiro_dietro', 'piromane_a_morte', 'scudiero_a_fermo_davanti', 'scudiero_a_fermo_lato', 'scudiero_a_fermo_dietro', 'scudiero_a_passo_davanti', 'scudiero_a_passo_lato', 'scudiero_a_passo_dietro', 'scudiero_a_colpito_davanti', 'scudiero_a_colpito_lato', 'scudiero_a_colpito_dietro', 'scudiero_a_carica_davanti', 'scudiero_a_carica_lato', 'scudiero_a_carica_dietro', 'scudiero_a_spinta_davanti', 'scudiero_a_spinta_lato', 'scudiero_a_spinta_dietro', 'scudiero_a_fiato_davanti', 'scudiero_a_fiato_lato', 'scudiero_a_fiato_dietro', 'scudiero_a_fermo_n_davanti', 'scudiero_a_fermo_n_lato', 'scudiero_a_fermo_n_dietro', 'scudiero_a_passo_n_davanti', 'scudiero_a_passo_n_lato', 'scudiero_a_passo_n_dietro', 'scudiero_a_colpito_n_davanti', 'scudiero_a_colpito_n_lato', 'scudiero_a_colpito_n_dietro', 'scudiero_a_carica_n_davanti', 'scudiero_a_carica_n_lato', 'scudiero_a_carica_n_dietro', 'scudiero_a_spinta_n_davanti', 'scudiero_a_spinta_n_lato', 'scudiero_a_spinta_n_dietro', 'scudiero_a_fiato_n_davanti', 'scudiero_a_fiato_n_lato', 'scudiero_a_fiato_n_dietro', 'scudiero_a_stordito_davanti', 'scudiero_a_stordito_lato', 'scudiero_a_stordito_dietro', 'scudiero_a_morte_n', 'scudiero_a_morte', 'caricatore_a_fermo_davanti', 'caricatore_a_fermo_lato', 'caricatore_a_fermo_dietro', 'caricatore_a_passo_davanti', 'caricatore_a_passo_lato', 'caricatore_a_passo_dietro', 'caricatore_a_colpito_davanti', 'caricatore_a_colpito_lato', 'caricatore_a_colpito_dietro', 'caricatore_a_rincorsa_davanti', 'caricatore_a_rincorsa_lato', 'caricatore_a_rincorsa_dietro', 'caricatore_a_corsa_davanti', 'caricatore_a_corsa_lato', 'caricatore_a_corsa_dietro', 'caricatore_a_frenata_davanti', 'caricatore_a_frenata_lato', 'caricatore_a_frenata_dietro', 'caricatore_a_stordito_davanti', 'caricatore_a_stordito_lato', 'caricatore_a_stordito_dietro', 'caricatore_a_morte', 'lupo_a_fermo_lato', 'lupo_a_corsa_lato', 'lupo_a_colpito_lato', 'lupo_a_carica_lato', 'lupo_a_balzo_lato', 'lupo_a_atterra_lato', 'lupo_a_morte', 'cavaliere_a_fermo_lato', 'cavaliere_a_passo_lato', 'cavaliere_a_corsa_lato', 'cavaliere_a_sciolto_lato', 'cavaliere_a_colpito_lato', 'cavaliere_a_impenna_lato', 'cavaliere_a_frenata_lato', 'cavaliere_a_sbattuto_lato', 'cavaliere_a_morte', 'jefe_a_fermo_davanti', 'jefe_a_fermo_lato', 'jefe_a_fermo_dietro', 'jefe_a_passo_davanti', 'jefe_a_passo_lato', 'jefe_a_passo_dietro', 'jefe_a_mira_davanti', 'jefe_a_mira_lato', 'jefe_a_mira_dietro', 'jefe_a_sparo_davanti', 'jefe_a_sparo_lato', 'jefe_a_sparo_dietro', 'jefe_a_anello_davanti', 'jefe_a_anello_lato', 'jefe_a_anello_dietro', 'jefe_a_bombe_davanti', 'jefe_a_bombe_lato', 'jefe_a_bombe_dietro', 'jefe_a_lancio_davanti', 'jefe_a_lancio_lato', 'jefe_a_lancio_dietro', 'jefe_a_carica_davanti', 'jefe_a_carica_lato', 'jefe_a_carica_dietro', 'jefe_a_corsa_davanti', 'jefe_a_corsa_lato', 'jefe_a_corsa_dietro', 'jefe_a_stordito_davanti', 'jefe_a_stordito_lato', 'jefe_a_stordito_dietro', 'jefe_a_fischio_davanti', 'jefe_a_fischio_lato', 'jefe_a_fischio_dietro', 'jefe_a_spirale_lato', 'jefe_a_furia_davanti', 'jefe_a_morte', 'verdugo_a_fermo_davanti', 'verdugo_a_fermo_lato', 'verdugo_a_fermo_dietro', 'verdugo_a_passo_davanti', 'verdugo_a_passo_lato', 'verdugo_a_passo_dietro', 'verdugo_a_mira_davanti', 'verdugo_a_mira_lato', 'verdugo_a_mira_dietro', 'verdugo_a_sparo_davanti', 'verdugo_a_sparo_lato', 'verdugo_a_sparo_dietro', 'verdugo_a_anello_davanti', 'verdugo_a_anello_lato', 'verdugo_a_anello_dietro', 'verdugo_a_bombe_davanti', 'verdugo_a_bombe_lato', 'verdugo_a_bombe_dietro', 'verdugo_a_lancio_davanti', 'verdugo_a_lancio_lato', 'verdugo_a_lancio_dietro', 'verdugo_a_carica_davanti', 'verdugo_a_carica_lato', 'verdugo_a_carica_dietro', 'verdugo_a_corsa_davanti', 'verdugo_a_corsa_lato', 'verdugo_a_corsa_dietro', 'verdugo_a_stordito_davanti', 'verdugo_a_stordito_lato', 'verdugo_a_stordito_dietro', 'verdugo_a_fischio_davanti', 'verdugo_a_fischio_lato', 'verdugo_a_fischio_dietro', 'verdugo_a_sparisci_davanti', 'verdugo_a_sparisci_lato', 'verdugo_a_sparisci_dietro', 'verdugo_a_spirale_lato', 'verdugo_a_furia_davanti', 'verdugo_a_morte', 'cuervo_a_fermo_davanti', 'cuervo_a_fermo_lato', 'cuervo_a_fermo_dietro', 'cuervo_a_passo_davanti', 'cuervo_a_passo_lato', 'cuervo_a_passo_dietro', 'cuervo_a_mira_davanti', 'cuervo_a_mira_lato', 'cuervo_a_mira_dietro', 'cuervo_a_sparo_davanti', 'cuervo_a_sparo_lato', 'cuervo_a_sparo_dietro', 'cuervo_a_anello_davanti', 'cuervo_a_anello_lato', 'cuervo_a_anello_dietro', 'cuervo_a_bombe_davanti', 'cuervo_a_bombe_lato', 'cuervo_a_bombe_dietro', 'cuervo_a_lancio_davanti', 'cuervo_a_lancio_lato', 'cuervo_a_lancio_dietro', 'cuervo_a_carica_davanti', 'cuervo_a_carica_lato', 'cuervo_a_carica_dietro', 'cuervo_a_corsa_davanti', 'cuervo_a_corsa_lato', 'cuervo_a_corsa_dietro', 'cuervo_a_stordito_davanti', 'cuervo_a_stordito_lato', 'cuervo_a_stordito_dietro', 'cuervo_a_fischio_davanti', 'cuervo_a_fischio_lato', 'cuervo_a_fischio_dietro', 'cuervo_a_sparisci_davanti', 'cuervo_a_sparisci_lato', 'cuervo_a_sparisci_dietro', 'cuervo_a_spirale_lato', 'cuervo_a_furia_davanti', 'cuervo_a_morte', 'reverendo_a_fermo_davanti', 'reverendo_a_fermo_lato', 'reverendo_a_fermo_dietro', 'reverendo_a_passo_davanti', 'reverendo_a_passo_lato', 'reverendo_a_passo_dietro', 'reverendo_a_mira_davanti', 'reverendo_a_mira_lato', 'reverendo_a_mira_dietro', 'reverendo_a_sparo_davanti', 'reverendo_a_sparo_lato', 'reverendo_a_sparo_dietro', 'reverendo_a_anello_davanti', 'reverendo_a_anello_lato', 'reverendo_a_anello_dietro', 'reverendo_a_bombe_davanti', 'reverendo_a_bombe_lato', 'reverendo_a_bombe_dietro', 'reverendo_a_lancio_davanti', 'reverendo_a_lancio_lato', 'reverendo_a_lancio_dietro', 'reverendo_a_carica_davanti', 'reverendo_a_carica_lato', 'reverendo_a_carica_dietro', 'reverendo_a_corsa_davanti', 'reverendo_a_corsa_lato', 'reverendo_a_corsa_dietro', 'reverendo_a_stordito_davanti', 'reverendo_a_stordito_lato', 'reverendo_a_stordito_dietro', 'reverendo_a_fischio_davanti', 'reverendo_a_fischio_lato', 'reverendo_a_fischio_dietro', 'reverendo_a_sparisci_davanti', 'reverendo_a_sparisci_lato', 'reverendo_a_sparisci_dietro', 'reverendo_a_spirale_lato', 'reverendo_a_furia_davanti', 'reverendo_a_morte', 'toro_a_fermo_davanti', 'toro_a_fermo_lato', 'toro_a_fermo_dietro', 'toro_a_passo_davanti', 'toro_a_passo_lato', 'toro_a_passo_dietro', 'toro_a_mira_davanti', 'toro_a_mira_lato', 'toro_a_mira_dietro', 'toro_a_sparo_davanti', 'toro_a_sparo_lato', 'toro_a_sparo_dietro', 'toro_a_anello_davanti', 'toro_a_anello_lato', 'toro_a_anello_dietro', 'toro_a_bombe_davanti', 'toro_a_bombe_lato', 'toro_a_bombe_dietro', 'toro_a_lancio_davanti', 'toro_a_lancio_lato', 'toro_a_lancio_dietro', 'toro_a_carica_davanti', 'toro_a_carica_lato', 'toro_a_carica_dietro', 'toro_a_corsa_davanti', 'toro_a_corsa_lato', 'toro_a_corsa_dietro', 'toro_a_stordito_davanti', 'toro_a_stordito_lato', 'toro_a_stordito_dietro', 'toro_a_fischio_davanti', 'toro_a_fischio_lato', 'toro_a_fischio_dietro', 'toro_a_spirale_lato', 'toro_a_furia_davanti', 'toro_a_morte', 'fx_distintivo', 'fx_mirino', 'fx_binari', 'fx_mercante', 'fx_dollaro', 'fx_bottega_retro', 'fx_bottega_banco', 'fx_bottega_tenda', 'fx_bottega_tappeto', 'fx_espositore', 'muro_dirupo', 'muro_ponte', 'muro_ponte_stretto', 'muro_assi', 'muro_assi_cima', 'muro_assi_taglio', 'prop_detriti', 'prop_detriti_mini'];
// animazioni facoltative: <id>_<nome>.png, dove <id> e' un nemico o un boss
const ANIM = /^(.+?)_(idle|walk|attack|death|carica|charge_windup|charge_lunge|charge_skid)$/;

function readAlpha(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('non è un PNG');
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (buf[24] !== 8 || buf[25] !== 6 || buf[28] !== 0) throw new Error('serve un PNG RGBA a 8 bit non interlacciato');
  const data = [];
  for (let p = 8; p < buf.length; p += 12 + buf.readUInt32BE(p)) {
    if (buf.toString('ascii', p + 4, p + 8) === 'IDAT') data.push(buf.slice(p + 8, p + 8 + buf.readUInt32BE(p)));
  }
  const raw = zlib.inflateSync(Buffer.concat(data)), stride = w * 4;
  const alpha = new Uint8Array(w * h);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const type = raw[y * (stride + 1)];
    const line = Buffer.from(raw.slice(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? line[i - 4] : 0, b = prev[i], c = i >= 4 ? prev[i - 4] : 0;
      let add = 0;
      if (type === 1) add = a;
      else if (type === 2) add = b;
      else if (type === 3) add = (a + b) >> 1;
      else if (type === 4) {
        const q = a + b - c, da = Math.abs(q - a), db = Math.abs(q - b), dc = Math.abs(q - c);
        add = da <= db && da <= dc ? a : db <= dc ? b : c;
      }
      line[i] = (line[i] + add) & 255;
    }
    for (let x = 0; x < w; x++) alpha[y * w + x] = line[x * 4 + 3] >= 128 ? 1 : 0;
    prev = line;
  }
  return { w: w, h: h, alpha: alpha };
}

// gruppi di colonne occupate: una per vista, da sinistra a destra
function findViews(img, expected) {
  const used = [];
  for (let x = 0; x < img.w; x++) {
    let n = 0;
    for (let y = 0; y < img.h; y++) n += img.alpha[y * img.w + x];
    used.push(n > 0);
  }
  let runs = [];
  for (let x = 0; x < img.w; x++) {
    if (!used[x]) continue;
    const last = runs[runs.length - 1];
    if (last && x - last[1] <= Math.max(1, img.w * 0.012)) last[1] = x;
    else runs.push([x, x]);
  }
  runs = runs.filter(function (r) { return r[1] - r[0] > img.w * 0.03; });
  if (expected === 1 && runs.length) runs = [[runs[0][0], runs[runs.length - 1][1]]];
  if (expected && runs.length !== expected) throw new Error('attese ' + expected + ' figure separate, trovate ' + runs.length);
  return runs.map(function (r) {
    let top = img.h, bottom = 0;
    for (let y = 0; y < img.h; y++) {
      for (let x = r[0]; x <= r[1]; x++) {
        if (img.alpha[y * img.w + x]) { top = Math.min(top, y); bottom = y; break; }
      }
    }
    return [r[0], top, r[1] - r[0] + 1, bottom - top + 1];
  });
}

const out = {};
let failed = false;
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(function (f) { return /\.png$/.test(f); }).sort() : [];
files.forEach(function (f) {
  const id = f.slice(0, -4);
  const m = ANIM.exec(id), anim = m && THREE.concat('cavaliere', 'bandito').indexOf(m[1]) >= 0 ? m : null;
  // 0 = numero di figure libero (strisce di animazione)
  const expected = /^(amb|arr)_/.test(id) ? 1 : id === 'floor_sassi' ? 0 : anim ? (anim[2] === 'carica' ? 3 : anim[2].indexOf('charge_') === 0 ? 1 : 0)
    : EXTRA.indexOf(id) >= 0 || FLOOR.indexOf(id) >= 0 || ONE.indexOf(id) >= 0 ? 1 : THREE.indexOf(id) >= 0 ? 3 : -1;
  if (expected < 0) { console.warn('ignorato (nome non previsto): ' + f); return; }
  try {
    const img = readAlpha(path.join(dir, f));
    // fogli a fotogrammi (item-art.js): il file intero, i fotogrammi sottili o vuoti non vanno tagliati
    const sheet = /^(fx_|[a-z]+_a_|prop_detriti)/.test(id) && id !== 'fx_boom' && FLOOR.indexOf(id) >= 0;
    const rects = sheet ? [[0, 0, img.w, img.h]] : findViews(img, expected);
    out[id] = { file: 'assets/sprites/' + f, rects: rects };
    if (anim) Object.assign(out[id], { base: anim[1], anim: anim[2] });
  } catch (e) { console.error(f + ': ' + e.message); failed = true; }
});
const target = path.join(root, 'js', 'sprite-manifest.js');
const header = fs.readFileSync(target, 'utf8').split('var SPRITE_MANIFEST')[0];
fs.writeFileSync(target, header + 'var SPRITE_MANIFEST = ' + JSON.stringify(out, null, 1) + ';\n');
console.log('manifest: ' + Object.keys(out).length + ' sprite.');
const missing = THREE.concat('cavaliere').filter(function (id) { return !out[id]; });
if (missing.length) console.log('mancano (resta il disegno a codice): ' + missing.join(', '));
if (failed) process.exit(1);
