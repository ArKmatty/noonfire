/* Arredi, pavimenti, NPC del rifugio, proiettili, effetti, cappelli ed eroe del menu.
   I PNG stanno in assets/sprites/ (riquadri in sprite-manifest.js).
   Senza file, o finche' l'immagine non e' pronta, resta il disegno a codice. */
var SCENERY = (function () {
  // w = larghezza a schermo in unita' di gioco (640x360); rows = altezza in pixel veri (NPC)
  const SPEC = {
    npc_viejo: { rows: 64 }, npc_arsenale: { rows: 64 }, npc_pianista: { rows: 64 }, npc_sarto: { rows: 64 },
    prop_pianoforte: { w: 50 }, prop_tavolino: { w: 42 }, prop_bacheca: { w: 46 }, prop_bancone: { w: 96 },
    prop_tappeto: { w: 64 }, prop_carro: { w: 84 }, prop_staccionata: { w: 56 }, prop_veranda: { w: 138 },
    proj_player: {}, proj_pellet: {}, proj_boss_bomb: {}, fx_dust_puff: {},
    floor_saloon: {}, floor_strada: {}, floor_sassi: { strip: true },
    wall_saloon: {}, wall_strada: {}, door_leaf: {}, fx_boom: {},
    // effetti degli oggetti: fogli a fotogrammi, disegnati da item-art.js
    fx_fiamma: {}, fx_gas: {}, fx_stella: {}, fx_cannone: {}, fx_scheggia: {}, fx_pozza: {}, fx_vortice: {}, fx_scarica: {},
    fx_treno: {}, fx_fumo: {}, fx_cappello: {}, fx_fiasca: {}, fx_serpe: {}, fx_scintille: {},
    // effetti di combattimento (render.js)
    fx_avviso: {}, fx_bossolo: {}, fx_colpo_p: {}, fx_colpo_m: {}, fx_colpo_g: {}, fx_comparsa: {}, fx_fendente: {}, fx_giro: {}, fx_lampo: {}, fx_lampo_g: {}, fx_miccia: {}, fx_parata: {}, fx_polvere: {}, fx_polvere_g: {}, fx_riflesso: {}, fx_rottura: {}, fx_sbuffo: {}, fx_scintilla: {}, fx_stordito: {},
    // eroe: gambe e busto 64x82, 16 per riga; capriola 88x82, mani 8x8, morte 164x92 (sprites.js)
    eroe_a_gambe_davanti: {}, eroe_a_gambe_lato: {}, eroe_a_gambe_dietro: {}, eroe_a_busto_davanti: {}, eroe_a_busto_lato: {}, eroe_a_busto_dietro: {}, eroe_a_capriola_davanti: {}, eroe_a_capriola_lato: {}, eroe_a_capriola_dietro: {}, eroe_a_mani: {}, eroe_a_morte: {},
    // bandito (pistolero): stessa misura dell'eroe
    bandito_a_fermo_davanti: {}, bandito_a_fermo_lato: {}, bandito_a_fermo_dietro: {}, bandito_a_passo_davanti: {}, bandito_a_passo_lato: {}, bandito_a_passo_dietro: {}, bandito_a_mira_davanti: {}, bandito_a_mira_lato: {}, bandito_a_mira_dietro: {}, bandito_a_sparo_davanti: {}, bandito_a_sparo_lato: {}, bandito_a_sparo_dietro: {}, bandito_a_colpito_davanti: {}, bandito_a_colpito_lato: {}, bandito_a_colpito_dietro: {}, bandito_a_morte: {},
    // spadaccino (128x100), bandolero e tiratore
    melee_a_fermo_davanti: {}, melee_a_fermo_lato: {}, melee_a_fermo_dietro: {}, melee_a_passo_davanti: {}, melee_a_passo_lato: {}, melee_a_passo_dietro: {}, melee_a_colpito_davanti: {}, melee_a_colpito_lato: {}, melee_a_colpito_dietro: {}, melee_a_carica_davanti: {}, melee_a_carica_lato: {}, melee_a_carica_dietro: {}, melee_a_fendente_davanti: {}, melee_a_fendente_lato: {}, melee_a_fendente_dietro: {}, melee_a_fiato_davanti: {}, melee_a_fiato_lato: {}, melee_a_fiato_dietro: {}, melee_a_morte: {}, bandolero_a_fermo_davanti: {}, bandolero_a_fermo_lato: {}, bandolero_a_fermo_dietro: {}, bandolero_a_passo_davanti: {}, bandolero_a_passo_lato: {}, bandolero_a_passo_dietro: {}, bandolero_a_colpito_davanti: {}, bandolero_a_colpito_lato: {}, bandolero_a_colpito_dietro: {}, bandolero_a_mira_davanti: {}, bandolero_a_mira_lato: {}, bandolero_a_mira_dietro: {}, bandolero_a_sparo_davanti: {}, bandolero_a_sparo_lato: {}, bandolero_a_sparo_dietro: {}, bandolero_a_morte: {}, tiratore_a_fermo_davanti: {}, tiratore_a_fermo_lato: {}, tiratore_a_fermo_dietro: {}, tiratore_a_passo_davanti: {}, tiratore_a_passo_lato: {}, tiratore_a_passo_dietro: {}, tiratore_a_colpito_davanti: {}, tiratore_a_colpito_lato: {}, tiratore_a_colpito_dietro: {}, tiratore_a_mira_davanti: {}, tiratore_a_mira_lato: {}, tiratore_a_mira_dietro: {}, tiratore_a_sparo_davanti: {}, tiratore_a_sparo_lato: {}, tiratore_a_sparo_dietro: {}, tiratore_a_morte: {},
    // cecchino, dinamitardo e piromane a fotogrammi
    cecchino_a_fermo_davanti: {}, cecchino_a_fermo_lato: {}, cecchino_a_fermo_dietro: {}, cecchino_a_passo_davanti: {}, cecchino_a_passo_lato: {}, cecchino_a_passo_dietro: {}, cecchino_a_colpito_davanti: {}, cecchino_a_colpito_lato: {}, cecchino_a_colpito_dietro: {}, cecchino_a_mira_davanti: {}, cecchino_a_mira_lato: {}, cecchino_a_mira_dietro: {}, cecchino_a_sparo_davanti: {}, cecchino_a_sparo_lato: {}, cecchino_a_sparo_dietro: {}, cecchino_a_morte: {}, dinamitardo_a_fermo_davanti: {}, dinamitardo_a_fermo_lato: {}, dinamitardo_a_fermo_dietro: {}, dinamitardo_a_passo_davanti: {}, dinamitardo_a_passo_lato: {}, dinamitardo_a_passo_dietro: {}, dinamitardo_a_colpito_davanti: {}, dinamitardo_a_colpito_lato: {}, dinamitardo_a_colpito_dietro: {}, dinamitardo_a_carica_davanti: {}, dinamitardo_a_carica_lato: {}, dinamitardo_a_carica_dietro: {}, dinamitardo_a_tiro_davanti: {}, dinamitardo_a_tiro_lato: {}, dinamitardo_a_tiro_dietro: {}, dinamitardo_a_morte: {}, piromane_a_fermo_davanti: {}, piromane_a_fermo_lato: {}, piromane_a_fermo_dietro: {}, piromane_a_passo_davanti: {}, piromane_a_passo_lato: {}, piromane_a_passo_dietro: {}, piromane_a_colpito_davanti: {}, piromane_a_colpito_lato: {}, piromane_a_colpito_dietro: {}, piromane_a_carica_davanti: {}, piromane_a_carica_lato: {}, piromane_a_carica_dietro: {}, piromane_a_tiro_davanti: {}, piromane_a_tiro_lato: {}, piromane_a_tiro_dietro: {}, piromane_a_morte: {},
    // scudiero (_n: senza scudo) e caricatore a fotogrammi
    scudiero_a_fermo_davanti: {}, scudiero_a_fermo_lato: {}, scudiero_a_fermo_dietro: {}, scudiero_a_passo_davanti: {}, scudiero_a_passo_lato: {}, scudiero_a_passo_dietro: {}, scudiero_a_colpito_davanti: {}, scudiero_a_colpito_lato: {}, scudiero_a_colpito_dietro: {}, scudiero_a_carica_davanti: {}, scudiero_a_carica_lato: {}, scudiero_a_carica_dietro: {}, scudiero_a_spinta_davanti: {}, scudiero_a_spinta_lato: {}, scudiero_a_spinta_dietro: {}, scudiero_a_fiato_davanti: {}, scudiero_a_fiato_lato: {}, scudiero_a_fiato_dietro: {}, scudiero_a_fermo_n_davanti: {}, scudiero_a_fermo_n_lato: {}, scudiero_a_fermo_n_dietro: {}, scudiero_a_passo_n_davanti: {}, scudiero_a_passo_n_lato: {}, scudiero_a_passo_n_dietro: {}, scudiero_a_colpito_n_davanti: {}, scudiero_a_colpito_n_lato: {}, scudiero_a_colpito_n_dietro: {}, scudiero_a_carica_n_davanti: {}, scudiero_a_carica_n_lato: {}, scudiero_a_carica_n_dietro: {}, scudiero_a_spinta_n_davanti: {}, scudiero_a_spinta_n_lato: {}, scudiero_a_spinta_n_dietro: {}, scudiero_a_fiato_n_davanti: {}, scudiero_a_fiato_n_lato: {}, scudiero_a_fiato_n_dietro: {}, scudiero_a_stordito_davanti: {}, scudiero_a_stordito_lato: {}, scudiero_a_stordito_dietro: {}, scudiero_a_morte_n: {}, scudiero_a_morte: {}, caricatore_a_fermo_davanti: {}, caricatore_a_fermo_lato: {}, caricatore_a_fermo_dietro: {}, caricatore_a_passo_davanti: {}, caricatore_a_passo_lato: {}, caricatore_a_passo_dietro: {}, caricatore_a_colpito_davanti: {}, caricatore_a_colpito_lato: {}, caricatore_a_colpito_dietro: {}, caricatore_a_rincorsa_davanti: {}, caricatore_a_rincorsa_lato: {}, caricatore_a_rincorsa_dietro: {}, caricatore_a_corsa_davanti: {}, caricatore_a_corsa_lato: {}, caricatore_a_corsa_dietro: {}, caricatore_a_frenata_davanti: {}, caricatore_a_frenata_lato: {}, caricatore_a_frenata_dietro: {}, caricatore_a_stordito_davanti: {}, caricatore_a_stordito_lato: {}, caricatore_a_stordito_dietro: {}, caricatore_a_morte: {},
    // El Jefe
    jefe_a_fermo_davanti: {}, jefe_a_fermo_lato: {}, jefe_a_fermo_dietro: {}, jefe_a_passo_davanti: {}, jefe_a_passo_lato: {}, jefe_a_passo_dietro: {}, jefe_a_mira_davanti: {}, jefe_a_mira_lato: {}, jefe_a_mira_dietro: {}, jefe_a_sparo_davanti: {}, jefe_a_sparo_lato: {}, jefe_a_sparo_dietro: {}, jefe_a_anello_davanti: {}, jefe_a_anello_lato: {}, jefe_a_anello_dietro: {}, jefe_a_bombe_davanti: {}, jefe_a_bombe_lato: {}, jefe_a_bombe_dietro: {}, jefe_a_lancio_davanti: {}, jefe_a_lancio_lato: {}, jefe_a_lancio_dietro: {}, jefe_a_carica_davanti: {}, jefe_a_carica_lato: {}, jefe_a_carica_dietro: {}, jefe_a_corsa_davanti: {}, jefe_a_corsa_lato: {}, jefe_a_corsa_dietro: {}, jefe_a_stordito_davanti: {}, jefe_a_stordito_lato: {}, jefe_a_stordito_dietro: {}, jefe_a_fischio_davanti: {}, jefe_a_fischio_lato: {}, jefe_a_fischio_dietro: {}, jefe_a_spirale_lato: {}, jefe_a_furia_davanti: {}, jefe_a_morte: {},
    // El Toro
    toro_a_fermo_davanti: {}, toro_a_fermo_lato: {}, toro_a_fermo_dietro: {}, toro_a_passo_davanti: {}, toro_a_passo_lato: {}, toro_a_passo_dietro: {}, toro_a_mira_davanti: {}, toro_a_mira_lato: {}, toro_a_mira_dietro: {}, toro_a_sparo_davanti: {}, toro_a_sparo_lato: {}, toro_a_sparo_dietro: {}, toro_a_anello_davanti: {}, toro_a_anello_lato: {}, toro_a_anello_dietro: {}, toro_a_bombe_davanti: {}, toro_a_bombe_lato: {}, toro_a_bombe_dietro: {}, toro_a_lancio_davanti: {}, toro_a_lancio_lato: {}, toro_a_lancio_dietro: {}, toro_a_carica_davanti: {}, toro_a_carica_lato: {}, toro_a_carica_dietro: {}, toro_a_corsa_davanti: {}, toro_a_corsa_lato: {}, toro_a_corsa_dietro: {}, toro_a_stordito_davanti: {}, toro_a_stordito_lato: {}, toro_a_stordito_dietro: {}, toro_a_fischio_davanti: {}, toro_a_fischio_lato: {}, toro_a_fischio_dietro: {}, toro_a_spirale_lato: {}, toro_a_furia_davanti: {}, toro_a_morte: {},
    // Il Reverendo
    reverendo_a_fermo_davanti: {}, reverendo_a_fermo_lato: {}, reverendo_a_fermo_dietro: {}, reverendo_a_passo_davanti: {}, reverendo_a_passo_lato: {}, reverendo_a_passo_dietro: {}, reverendo_a_mira_davanti: {}, reverendo_a_mira_lato: {}, reverendo_a_mira_dietro: {}, reverendo_a_sparo_davanti: {}, reverendo_a_sparo_lato: {}, reverendo_a_sparo_dietro: {}, reverendo_a_anello_davanti: {}, reverendo_a_anello_lato: {}, reverendo_a_anello_dietro: {}, reverendo_a_bombe_davanti: {}, reverendo_a_bombe_lato: {}, reverendo_a_bombe_dietro: {}, reverendo_a_lancio_davanti: {}, reverendo_a_lancio_lato: {}, reverendo_a_lancio_dietro: {}, reverendo_a_carica_davanti: {}, reverendo_a_carica_lato: {}, reverendo_a_carica_dietro: {}, reverendo_a_corsa_davanti: {}, reverendo_a_corsa_lato: {}, reverendo_a_corsa_dietro: {}, reverendo_a_stordito_davanti: {}, reverendo_a_stordito_lato: {}, reverendo_a_stordito_dietro: {}, reverendo_a_fischio_davanti: {}, reverendo_a_fischio_lato: {}, reverendo_a_fischio_dietro: {}, reverendo_a_sparisci_davanti: {}, reverendo_a_sparisci_lato: {}, reverendo_a_sparisci_dietro: {}, reverendo_a_spirale_lato: {}, reverendo_a_furia_davanti: {}, reverendo_a_morte: {},
    // Il Verdugo
    verdugo_a_fermo_davanti: {}, verdugo_a_fermo_lato: {}, verdugo_a_fermo_dietro: {}, verdugo_a_passo_davanti: {}, verdugo_a_passo_lato: {}, verdugo_a_passo_dietro: {}, verdugo_a_mira_davanti: {}, verdugo_a_mira_lato: {}, verdugo_a_mira_dietro: {}, verdugo_a_sparo_davanti: {}, verdugo_a_sparo_lato: {}, verdugo_a_sparo_dietro: {}, verdugo_a_anello_davanti: {}, verdugo_a_anello_lato: {}, verdugo_a_anello_dietro: {}, verdugo_a_bombe_davanti: {}, verdugo_a_bombe_lato: {}, verdugo_a_bombe_dietro: {}, verdugo_a_lancio_davanti: {}, verdugo_a_lancio_lato: {}, verdugo_a_lancio_dietro: {}, verdugo_a_carica_davanti: {}, verdugo_a_carica_lato: {}, verdugo_a_carica_dietro: {}, verdugo_a_corsa_davanti: {}, verdugo_a_corsa_lato: {}, verdugo_a_corsa_dietro: {}, verdugo_a_stordito_davanti: {}, verdugo_a_stordito_lato: {}, verdugo_a_stordito_dietro: {}, verdugo_a_fischio_davanti: {}, verdugo_a_fischio_lato: {}, verdugo_a_fischio_dietro: {}, verdugo_a_sparisci_davanti: {}, verdugo_a_sparisci_lato: {}, verdugo_a_sparisci_dietro: {}, verdugo_a_spirale_lato: {}, verdugo_a_furia_davanti: {}, verdugo_a_morte: {},
    // Il Cuervo
    cuervo_a_fermo_davanti: {}, cuervo_a_fermo_lato: {}, cuervo_a_fermo_dietro: {}, cuervo_a_passo_davanti: {}, cuervo_a_passo_lato: {}, cuervo_a_passo_dietro: {}, cuervo_a_mira_davanti: {}, cuervo_a_mira_lato: {}, cuervo_a_mira_dietro: {}, cuervo_a_sparo_davanti: {}, cuervo_a_sparo_lato: {}, cuervo_a_sparo_dietro: {}, cuervo_a_anello_davanti: {}, cuervo_a_anello_lato: {}, cuervo_a_anello_dietro: {}, cuervo_a_bombe_davanti: {}, cuervo_a_bombe_lato: {}, cuervo_a_bombe_dietro: {}, cuervo_a_lancio_davanti: {}, cuervo_a_lancio_lato: {}, cuervo_a_lancio_dietro: {}, cuervo_a_carica_davanti: {}, cuervo_a_carica_lato: {}, cuervo_a_carica_dietro: {}, cuervo_a_corsa_davanti: {}, cuervo_a_corsa_lato: {}, cuervo_a_corsa_dietro: {}, cuervo_a_stordito_davanti: {}, cuervo_a_stordito_lato: {}, cuervo_a_stordito_dietro: {}, cuervo_a_fischio_davanti: {}, cuervo_a_fischio_lato: {}, cuervo_a_fischio_dietro: {}, cuervo_a_sparisci_davanti: {}, cuervo_a_sparisci_lato: {}, cuervo_a_sparisci_dietro: {}, cuervo_a_spirale_lato: {}, cuervo_a_furia_davanti: {}, cuervo_a_morte: {},
    // lupo e cavaliere, solo di profilo (sciolto: cavallo che scappa senza uomo)
    lupo_a_fermo_lato: {}, lupo_a_corsa_lato: {}, lupo_a_colpito_lato: {}, lupo_a_carica_lato: {}, lupo_a_balzo_lato: {}, lupo_a_atterra_lato: {}, lupo_a_morte: {}, cavaliere_a_fermo_lato: {}, cavaliere_a_passo_lato: {}, cavaliere_a_corsa_lato: {}, cavaliere_a_sciolto_lato: {}, cavaliere_a_colpito_lato: {}, cavaliere_a_impenna_lato: {}, cavaliere_a_frenata_lato: {}, cavaliere_a_sbattuto_lato: {}, cavaliere_a_morte: {},
    fx_distintivo: {}, fx_mirino: {}, fx_binari: {},
    // bottega: mercante (riposo 12, vendita 8, rifiuto 6), bancarella a strati, tappeto, espositore, moneta
    fx_mercante: {}, fx_dollaro: {}, fx_bottega_retro: {}, fx_bottega_banco: {}, fx_bottega_tenda: {}, fx_bottega_tappeto: {}, fx_espositore: {},
    // stanze: roccia del dirupo, ponti e pareti di legno (2 pixel di schermo per pixel, si ripetono)
    // facoltativi: finche' mancano resta il disegno a codice (detriti: 3 varianti affiancate)
    prop_detriti: {}, prop_detriti_mini: {}, prop_piedistallo: {}, prop_lucchetto: {},
    muro_dirupo: {}, muro_ponte: {}, muro_ponte_stretto: {}, muro_assi: {}, muro_assi_cima: {}, muro_assi_taglio: {},
    bandito_walk: { strip: true },
  };
  // questi file sono gia' alla grandezza di schermo: 3 pixel per unita' di gioco
  ('item_dinamite item_molotov item_rotolante item_cuore item_munizioni forziere_legno forziere_legno_aperto forziere_oro forziere_oro_aperto forziere_boss forziere_boss_aperto prop_sedia prop_sgabello prop_bottiglia prop_abbeveratoio prop_fieno prop_bancone_v prop_tavolo_giu prop_tavolo_taglio prop_carro_giu fac_finestra fac_lanterna fac_manifesto hub_rastrelliera trofeo_sombrero trofeo_corna trofeo_libro trofeo_ascia trofeo_piuma').split(' ').forEach((id) => { SPEC[id] = { native: true }; });
  ('icon_barile icon_whisky icon_treno icon_orologio icon_mezzogiorno icon_tonico icon_taglia icon_dado icon_cuore icon_grilletto icon_ricarica icon_stivali icon_schivata icon_calibro icon_perforante icon_mira icon_sangue icon_frenesia icon_riflesso icon_fortuna icon_rimbalzo icon_ultimo icon_tuffo icon_fuoco icon_lazo icon_dinamite icon_doppia icon_ferro icon_calamita icon_punte icon_serpente icon_telegrafo icon_fiaschetta icon_stella icon_carta icon_goccia icon_moneta icon_dollaro icon_cura icon_munizioni ui_bg ui_bg_eroe ui_logo ui_panel ui_button ui_button_sel ui_ribbon').split(' ').forEach((id) => { SPEC[id] = { native: true }; });
  const UNIT = 2 / 3; // un pixel vero = 2 pixel del canvas = 2/3 di unita' di gioco
  ('muro_cima_saloon muro_fronte_saloon muro_cima_strada muro_fronte_strada tenda tenda_stretta telo telo_stretto panni_camicia panni_calzoni panni_mutandoni panni_lenzuolo panni_tovaglia panni_palo porta_chiusa porta_aperta porta_sottile_chiusa porta_sottile_aperta').split(' ').forEach((id) => { SPEC[id] = { native: true }; });
  const art = {}; // id -> canvas ritagliato
  const manifest = typeof SPRITE_MANIFEST !== 'undefined' ? SPRITE_MANIFEST : {};
  // ambienti dei piani (scripts/environments.py): pavimenti e pareti a file intero, il resto a grandezza di schermo
  Object.keys(manifest).filter((id) => /^amb_/.test(id)).forEach((id) => { SPEC[id] = /_(pav_int|pav_est|parete)$/.test(id) ? {} : { native: true }; });
  // arredi delle stanze: un pixel del file = 2 del canvas, come muri e pavimenti
  Object.keys(manifest).filter((id) => /^arr_/.test(id)).forEach((id) => { SPEC[id] = {}; });
  // velo scuro sui pavimenti: le texture sono chiare, cosi' personaggi e colpi staccano
  const VEIL = {
    paese: ['rgba(30,14,8,0.42)', 'rgba(44,24,12,0.36)'], gola: ['rgba(34,14,6,0.32)', 'rgba(38,12,8,0.42)'],
    missione: ['rgba(34,14,10,0.30)', 'rgba(24,18,16,0.20)'], forte: ['rgba(24,16,14,0.34)', 'rgba(40,22,10,0.30)'],
  };
  let env = null; // ambiente dello sfondo che si sta disegnando
  const setEnv = (e) => { env = e; };
  // pavimento dell'ambiente, ripetuto; false se non c'e'
  function ground(g, rand, inside, x, y, w, h) {
    const img = env && art['amb_' + env + (inside ? '_pav_int' : '_pav_est')];
    if (!img) return false;
    const tw = img.width * 2, th = img.height * 2;
    onFloor(g, x, y, w, h, (cw, ch) => {
      const ox = Math.floor(rand() * img.width) * 2, oy = Math.floor(rand() * img.height) * 2;
      for (let py = -oy; py < ch; py += th) for (let px = -ox; px < cw; px += tw) g.drawImage(img, px, py, tw, th);
      g.fillStyle = VEIL[env][inside ? 0 : 1];
      g.fillRect(0, 0, cw, ch);
    });
    return true;
  }

  Object.keys(SPEC).forEach((id) => {
    const ent = manifest[id];
    if (!ent) return;
    const img = new Image();
    img.onload = () => {
      const [x, y, w, h] = ent.rects[0], s = SPEC[id];
      // il file si usa alla sua risoluzione: rimpicciolirlo qui creava bordi a scaletta
      const block = 1;
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w / block)); c.height = Math.max(1, Math.round(h / block));
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
      // strisce: un canvas per figura, alla grandezza vera del file
      art[id] = s.strip ? ent.rects.map(([fx, fy, fw, fh]) => {
        const f = document.createElement('canvas'); f.width = fw; f.height = fh;
        f.getContext('2d').drawImage(img, fx, fy, fw, fh, 0, 0, fw, fh);
        return f;
      }) : c;
      if (typeof hub !== 'undefined') hub.bg = null;
      // stanze gia' disegnate prima che pavimento, muri, arredi o facciata fossero pronti
      if (/^(floor_|wall_|prop_|fac_|muro_|tenda|telo|panni_|porta_|amb_|arr_)/.test(id) && typeof G !== 'undefined' && G) {
        new Set([G.room, ...Object.values(G.rooms || {}), ...Object.values(G.secretRooms || {})])
          .forEach((r) => { if (r && r.bg) r.bg = ART.buildBackground(r); });
      }
    };
    img.src = ent.file;
  });

  // riempie un riquadro ripetendo una texture (nome o disegno gia' scelto); ox, oy = punto da cui si comincia a leggerla
  function strip(g, id, x, y, w, h, ox, oy) {
    const img = typeof id === 'string' ? art[id] : id;
    if (!img) return false;
    const tw = img.width * UNIT, th = img.height * UNIT;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.imageSmoothingEnabled = false;
    for (let py = y - ((oy || 0) % th); py < y + h; py += th) for (let px = x - ((ox || 0) % tw); px < x + w; px += tw) g.drawImage(img, px, py, tw, th);
    g.restore();
    return true;
  }

  const has = (id) => !!art[id];
  const get = (id) => art[id] || null; // canvas a 3 pixel per unita' di gioco
  function size(id, w) {
    const c = art[id], s = SPEC[id];
    if (s.native && !w) return [c.width / 3, c.height / 3];
    const width = w || (s.rows ? (c.width * s.rows * UNIT) / c.height : s.w);
    return [width, (c.height * width) / c.width];
  }
  // disegna con la base centrata in (cx, by)
  function stand(g, id, cx, by, w, mirror) {
    const [dw, dh] = size(id, w);
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(Math.round(cx * 3) / 3, Math.round(by * 3) / 3); // allineato ai pixel del canvas
    if (mirror) g.scale(-1, 1);
    g.drawImage(art[id], -dw / 2, -dh, dw, dh);
    g.restore();
  }
  // proiettile rivolto verso destra nel file, ruotato nella direzione di volo; la testa sta in (x, y)
  function shot(g, id, x, y, ang, len, head) {
    if (!art[id]) return false;
    const [dw, dh] = size(id, len);
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(x, y);
    g.rotate(ang);
    g.drawImage(art[id], -dw * (head === undefined ? 0.8 : head), -dh / 2, dw, dh);
    g.restore();
    return true;
  }
  // passatoia lunga quanto serve: testa, trama centrale ripetuta e coda dello sprite
  function runner(g, id, cx, top, len, w) {
    const c = art[id];
    if (!c) return false;
    const k = w / c.width, cap = Math.round(c.height * 0.12), mid = c.height - cap * 2;
    const x = cx - w / 2, end = top + len - cap * k;
    g.drawImage(c, 0, 0, c.width, cap, x, top, w, cap * k);
    for (let y = top + cap * k; y < end - 0.01; y += mid * k) {
      const hh = Math.min(mid * k, end - y);
      g.drawImage(c, 0, cap, c.width, hh / k, x, y, w, hh);
    }
    g.drawImage(c, 0, c.height - cap, c.width, cap, x, end, w, cap * k);
    return true;
  }
  function centred(g, id, x, y, w) {
    if (!art[id]) return false;
    const [dw, dh] = size(id, w);
    g.save();
    g.imageSmoothingEnabled = false;
    g.drawImage(art[id], x - dw / 2, y - dh / 2, dw, dh);
    g.restore();
    return true;
  }

  function nine(g, id, x, y, w, h, corner) {
    const c = art[id];
    if (!c) return false;
    const sw = c.width, sh = c.height;
    // corner = larghezza dell'angolo a schermo; nel file e' in proporzione all'altezza
    const sc = Math.round(Math.min(sh, sw) * 0.22), dc = corner;
    const xs = [0, sc, sw - sc], ws = [sc, sw - 2 * sc, sc], ys = [0, sc, sh - sc], hs = [sc, sh - 2 * sc, sc];
    const dx = [x, x + dc, x + w - dc], dw = [dc, w - 2 * dc, dc], dy = [y, y + dc, y + h - dc], dh = [dc, h - 2 * dc, dc];
    g.save();
    g.imageSmoothingEnabled = false;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) g.drawImage(c, xs[i], ys[j], ws[i], hs[j], dx[i], dy[j], dw[i], dh[j]);
    g.restore();
    return true;
  }

  // ---- pavimenti: si lavora in pixel del canvas, 2 per ogni pixel del file ----
  function onFloor(g, x, y, w, h, paint) {
    const R = ART.RS;
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.translate(x, y); g.scale(1 / R, 1 / R);
    g.imageSmoothingEnabled = false;
    paint(w * R, h * R);
    g.restore();
  }
  // assi del saloon: ogni fila pesca assi a caso e parte sfalsata, cosi' il disegno non si ripete
  const PLANK = { w: 128, h: 21, n: 12 };
  function planks(g, rand, x, y, w, h) {
    const img = art.floor_saloon;
    if (!img) return false;
    const pw = PLANK.w * 2, ph = PLANK.h * 2;
    onFloor(g, x, y, w, h, (cw, ch) => {
      let shift = Math.floor(rand() * PLANK.w), above = [];
      for (let py = 0; py < ch; py += ph) {
        const row = [];
        for (let px = -shift * 2; px < cw; px += pw) {
          let k;
          do k = Math.floor(rand() * PLANK.n); while (k === row[row.length - 1] || above.includes(k));
          row.push(k);
          g.drawImage(img, 0, k * PLANK.h, PLANK.w, PLANK.h, px, py, pw, ph);
        }
        above = row.length < PLANK.n - 1 ? row : [];
        // giunti lontani almeno un quarto d'asse da quelli della fila sopra
        shift = (shift + Math.floor(PLANK.w * (0.25 + rand() * 0.5))) % PLANK.w;
      }
    });
    return true;
  }
  // sabbia della strada: base senza giunture e sassi sparsi a caso
  const SAND_VEIL = 'rgba(44,24,12,0.36)'; // la texture e' molto chiara: velata, personaggi e colpi staccano
  function sand(g, rand, x, y, w, h) {
    const img = art.floor_strada, stones = art.floor_sassi;
    if (!img || !stones) return false;
    const tw = img.width * 2, th = img.height * 2;
    onFloor(g, x, y, w, h, (cw, ch) => {
      const ox = Math.floor(rand() * img.width) * 2, oy = Math.floor(rand() * img.height) * 2;
      for (let py = -oy; py < ch; py += th) for (let px = -ox; px < cw; px += tw) g.drawImage(img, px, py, tw, th);
      for (let i = Math.round((w * h) / 4500); i > 0; i--) {
        const s = stones[Math.floor(rand() * stones.length)];
        g.drawImage(s, Math.floor((rand() * cw) / 2) * 2, Math.floor((rand() * ch) / 2) * 2, s.width * 2, s.height * 2);
      }
      g.fillStyle = SAND_VEIL;
      g.fillRect(0, 0, cw, ch);
    });
    return true;
  }

  // muri: la tessera e' ancorata all'angolo (0, 0), cosi' i pezzi vicini combaciano
  function wall(g, theme, x, y, w, h) {
    const img = (env && art['amb_' + env + '_parete']) || art[theme === 'street' ? 'wall_strada' : 'wall_saloon'];
    if (!img) return false;
    const tw = img.width * 2, th = img.height * 2, R = ART.RS;
    onFloor(g, x, y, w, h, (cw, ch) => {
      for (let py = -((y * R) % th); py < ch; py += th) {
        for (let px = -((x * R) % tw); px < cw; px += tw) g.drawImage(img, px, py, tw, th);
      }
    });
    return true;
  }
  // anta della porta: il file ha le cerniere a sinistra, la destra e' specchiata
  function leaf(g, x, y, w, h, mirror) {
    if (!art.door_leaf) return false;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(mirror ? x + w : x, y);
    if (mirror) g.scale(-1, 1);
    g.drawImage(art.door_leaf, 0, 0, w, h);
    g.restore();
    return true;
  }

  // veranda: poggia sul bordo basso del blocco solido che gia' esisteva
  function porch(g, s) {
    if (!art.prop_veranda) return false;
    stand(g, 'prop_veranda', s.x + s.w / 2, s.y + s.h, s.w);
    return true;
  }

  // ---- arredi: ogni ruolo ha un disegno per posto (arr_<ruolo>_<posto>_<int|est>, con il meno preciso di riserva) ----
  function furniture(role, street) {
    const room = typeof G !== 'undefined' && G ? G.room : null;
    const place = env || (room && room.floor && typeof floorAreaIndex === 'function' ? ['paese', 'gola', 'missione', 'forte'][floorAreaIndex(room.floor)] : 'paese');
    const st = street === undefined ? !!room && room.theme === 'street' : street;
    for (const id of [role + '_' + place + (st ? '_est' : '_int'), role + '_' + place, role]) if (art['arr_' + id]) return art['arr_' + id];
    return null;
  }
  // l'ombra e' la sagoma del disegno spostata in basso a destra, come quella di muri e blocchi
  const shades = new Map();
  function cast(g, img, x, y, w, h) {
    let c = shades.get(img);
    if (!c) {
      c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const s = c.getContext('2d');
      s.drawImage(img, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = ART.SHADOW; s.fillRect(0, 0, c.width, c.height);
      shades.set(img, c);
    }
    g.save(); g.imageSmoothingEnabled = false; g.drawImage(c, x + 3, y + 3, w, h); g.restore();
  }
  // un arredo con la base centrata in (cx, by), sempre alla sua misura; only = 'ombra' o 'disegno' per farne meta'
  function put(g, img, cx, by, only) {
    const w = img.width * UNIT, h = img.height * UNIT;
    const x = Math.round((cx - w / 2) * 3) / 3, y = Math.round((by - h) * 3) / 3;
    if (only !== 'disegno') cast(g, img, x, y, w, h);
    if (only === 'ombra') return;
    g.save();
    g.imageSmoothingEnabled = false;
    g.drawImage(img, x, y, w, h);
    g.restore();
  }
  // ripari fissi: un pezzo ogni due celle, uno singolo per la cella che avanza
  function covers(g, list, street, only) {
    for (const s of list) {
      const by = s.y + s.h, one = furniture('singolo', street), two = furniture('doppio', street);
      if (s.kind === 'pillar') { put(g, furniture('piccolo', street), s.x + s.w / 2, by + 2, only); continue; }
      const n = Math.max(1, Math.round(s.w / 46.77)), cell = s.w / n;
      for (let i = 0; i < n; i += 2) put(g, i + 1 < n ? two : one, s.x + (i + (i + 1 < n ? 1 : 0.5)) * cell, by, only);
    }
  }
  const coversReady = (street) => !!(furniture('piccolo', street) && furniture('singolo', street) && furniture('doppio', street));

  // [ruolo, quanto la base scende sotto l'ingombro]
  const ROLE = { barrel: ['barile', 3], powder: ['polvere', 3], crate: ['cassa', 2], table: ['tavolo', 3], piano: ['piano', 2], trough: ['abbeveratoio', 2], hay: ['fieno', 2], rock: ['sasso', 2], cactus: ['cactus', 2] };
  Object.keys(ROLE).forEach((kind) => {
    const code = ART.PROP_PAINTERS[kind], [role, drop] = ROLE[kind];
    ART.PROP_PAINTERS[kind] = function (g, p) {
      const img = furniture(role);
      if (!img || (p.w && p.h > p.w * 1.2)) return code.apply(this, arguments);
      put(g, img, p.w ? p.x + p.w / 2 : p.x, (p.w ? p.y + p.h : p.y + p.r) + drop);
    };
  });
  // carro, staccionata, sedie, sgabelli e bottiglie hanno gia' il file alla grandezza di schermo
  [['wagon', 'prop_carro', 3], ['fence', 'prop_staccionata', 1], ['chair', 'prop_sedia', 1, 'sedia'], ['stool', 'prop_sgabello', 1, 'sgabello'], ['bottle', 'prop_bottiglia', 1]].forEach(([kind, id, drop, role]) => {
    const code = ART.PROP_PAINTERS[kind];
    ART.PROP_PAINTERS[kind] = function (g, p) {
      const cx = p.w ? p.x + p.w / 2 : p.x, by = (p.w ? p.y + p.h : p.y + (p.r || 5)) + drop, img = role && furniture(role);
      if (img) {
        // la sedia guarda il suo tavolo
        g.save(); if (p.flip) { g.translate(2 * cx, 0); g.scale(-1, 1); }
        put(g, img, cx, by + 1); g.restore();
        return;
      }
      if (!art[id]) return code.apply(this, arguments);
      shaded(g, id, cx, by);
    };
  });
  // come stand, ma con l'ombra
  function shaded(g, id, cx, by, w) {
    const [dw, dh] = size(id, w);
    cast(g, art[id], Math.round(cx * 3) / 3 - dw / 2, Math.round(by * 3) / 3 - dh, dw, dh);
    stand(g, id, cx, by, w);
  }
  // bancone verticale: il piano si accorcia, la facciata in fondo resta intera
  const counter = ART.PROP_PAINTERS.counter;
  ART.PROP_PAINTERS.counter = function (g, p) {
    const img = furniture('bancone_v');
    if (!img || p.w > p.h) return counter.apply(this, arguments);
    const w = img.width * UNIT, x = Math.round(p.x + p.w / 2 - w / 2), y = Math.round(p.y - 6), h = p.h + 8, foot = 29, rows = Math.min(img.height - foot, Math.round(h / UNIT) - foot);
    g.save();
    g.imageSmoothingEnabled = false;
    ART.shadowBox(g, x, y, w, (rows + foot) * UNIT);
    g.drawImage(img, 0, 0, img.width, rows, x, y, w, rows * UNIT);
    g.drawImage(img, 0, img.height - foot, img.width, foot, x, y + rows * UNIT, w, foot * UNIT);
    g.restore();
  };

  // cappello caduto: mappa di pixel colorata con la palette di chi lo portava
  const HAT = [
    '.....kkkkkk.....',
    '....khhhcccdk...',
    '....khccccccdk..',
    '....kbbbbbbbbk..',
    '.kkkkbbbbbbbbkkk',
    'khhhhccccccccddk',
    '.kddddddddddddk.',
    '..kkkkkkkkkkkk..',
  ];
  const hats = new WeakMap();
  function hatImage(pal) {
    let c = hats.get(pal);
    if (c) return c;
    const col = { k: '#120a0a', h: pal.hatHi || '#84582f', c: pal.hat || '#5a3a22', d: pal.hatDk || '#3a2414', b: pal.band || '#2c1c12' };
    c = document.createElement('canvas'); c.width = HAT[0].length; c.height = HAT.length;
    const g = c.getContext('2d');
    HAT.forEach((row, y) => [...row].forEach((ch, x) => { if (col[ch]) { g.fillStyle = col[ch]; g.fillRect(x, y, 1, 1); } }));
    hats.set(pal, c);
    return c;
  }
  ART.drawLooseHat = function (g, x, y, spin, tilt, pal) {
    const c = hatImage(pal), w = c.width * UNIT, h = c.height * UNIT;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(x, y);
    g.rotate(tilt || 0);
    g.scale(Math.cos(spin || 0) < 0 ? -1 : 1, 1);
    g.drawImage(c, -w / 2, -h / 2, w, h);
    g.restore();
  };

  // menu: l'eroe vero, di fronte, ingrandito di un fattore intero
  const silhouette = ART.heroSil;
  let stage = null;
  ART.heroSil = function (g, cx, by) {
    if (!ART.SPRITE_IMG || !ART.SPRITE_IMG.eroe_davanti1 || !ART.SPRITE_IMG.eroe_davanti1.naturalWidth) return silhouette.apply(this, arguments);
    const R = ART.RS, W0 = 64, H0 = 64, FOOT = 48, Z = 3;
    if (!stage) { stage = document.createElement('canvas'); stage.width = W0 * R; stage.height = H0 * R; }
    const o = stage.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, stage.width, stage.height);
    o.setTransform(R, 0, 0, R, (W0 / 2) * R, FOOT * R);
    o.imageSmoothingEnabled = false;
    const set = heroSet();
    ART.drawGunslinger(o, { aim: Math.PI / 2 - 0.35, moving: false, moveAng: 0, walk: 0, recoil: 0, arm: set.arm, bowler: false, flaps: false, hero: true, t: 0 }, set.pal);
    g.save();
    g.imageSmoothingEnabled = false;
    g.drawImage(stage, cx - (W0 / 2) * Z, by - (FOOT + 8) * Z, W0 * Z, H0 * Z);
    g.restore();
  };

  // capriola dell'eroe: 12 fotogrammi 88x82 per direzione, piedi alla riga 80, k = avanzamento 0..1
  // over(vista, figura) disegna sopra, con le coordinate in pixel del fotogramma; color = sagoma a tinta unita
  const ROLL_N = 12;
  const hasRoll = () => !!art.eroe_a_capriola_lato && !(typeof SAVE !== 'undefined' && SAVE.skin && SAVE.skin !== 'classico');
  function roll(g, ang, k, over, color) {
    const ax = Math.cos(ang), ay = Math.sin(ang), face = ay > 0.7 ? 'davanti' : ay < -0.7 ? 'dietro' : 'lato';
    const id = 'eroe_a_capriola_' + face, sheet = art[id];
    if (!sheet || !hasRoll()) return false;
    const i = Math.max(0, Math.min(ROLL_N - 1, Math.floor(k * ROLL_N)));
    g.save();
    g.imageSmoothingEnabled = false;
    if (ax < 0 && face === 'lato') g.scale(-1, 1);
    g.scale(2 / 3, 2 / 3); g.translate(-44, 17 - 80); // 2 pixel del canvas per pixel, piedi dove li ha da fermo
    g.drawImage(ART.tintSheet({ sheet: sheet, id: id }, color), i * 88, 0, 88, 82, 0, 0, 88, 82);
    if (over) over(face, i);
    g.restore();
    return true;
  }

  return { put, strip, setEnv, ground, furniture, covers, coversReady, shaded, get, nine, roll, hasRoll, has, size, stand, shot, runner, centred, porch, planks, sand, wall, leaf, frames: (id) => art[id] || null };
})();
