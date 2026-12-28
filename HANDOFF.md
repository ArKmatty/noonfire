# Handoff (26/12/2026)

**Obiettivo:** portare Noonfire sui portali (CrazyGames, itch.io) come roguelite che si ha voglia di rigiocare.

Si lavora su un worktree e si pubblica con `git push origin HEAD:main`. Come verificare: i quattro comandi in `CLAUDE.md`; per guardare, `index.html?debug` (`window.__mdf`). Sorgenti dei disegni in `~/.claude/noonfire-arte/`.

**Lavoro in corso (piano approvato il 26/12):** animazioni di più, più fluide e continue, e sprite veri al posto dei disegni a codice. Inventario: `docs/inventario-animazioni.md`.

**Strumenti (deciso con l'utente):** `codixel` anima ciò che esiste già (eroe, nemici, boss); Aseprite disegna ciò che manca (effetti, porte, pezzi rotti, seconda mano, cartucce). Aseprite va aperto prima (`C:\aseprite\build\bin\aseprite.exe`); il collegamento parte dopo una ventina di secondi.

1. Eroe: **montato e pubblicato, da provare giocando** (ricarica, sparo e colpo mentre cammina, giro, capriola, morte). Provato a fotogrammi con tutte le armi, il machete, gli oggetti addosso, rifugio.
   - Fogli `eroe_a_gambe/busto/capriola_<vista>`, `eroe_a_morte`, `eroe_a_mani`. Gambe e busto si scelgono separati in `heroPose` (`js/sprites.js`, tabelle `LEGS` e `TORSO`); `track` ricorda quando e' iniziata ogni mossa del giocatore. Rifugio e menu usano solo fermo e passo.
   - Sorgenti in `noonfire-arte/eroe2/`: `mosse.js` (fotogrammi), `morte2.js`, `stivali` e `mani` (Aseprite), `esporta.js <progetto>` (scrive i fogli e stampa `GEAR_ROLL`), `prova.js` (ritagli dal gioco, con `srv.py`). Le pose vecchie della capriola stanno li', servono a `mosse.js`.
   - Scelte: ricarica uguale per tutte le armi da fuoco (tre cartucce, anche fucili); i bossoli cadono quando l'arma si apre, e il suono con loro (prima a meta' ricarica). La capriola ha ancora le gambe vecchie.
2. Effetti di combattimento in sprite: **pubblicati, da provare giocando** (soprattutto la polvere alla morte dei nemici e l'avviso "!" in stanze affollate). Confronto `docs/effetti/effetti-prima-dopo.gif` (non in un commit).
   - Fogli `fx_lampo`, `fx_lampo_g` (fucili), `fx_colpo_p/m/g` (per raggio), `fx_bossolo`, `fx_sbuffo`, `fx_polvere`, `fx_polvere_g`, `fx_scintilla` (riga 0 colorata dal codice, `sparkSheet`), `fx_fendente`, `fx_giro`, `fx_parata`, `fx_riflesso`, `fx_rottura`, `fx_stordito`, `fx_comparsa`, `fx_avviso`, `fx_miccia`. Misure in `ITEM_FX`, durata con `lifeFrame` (`js/item-art.js`), disegno in `js/render.js`.
   - Sorgenti in `noonfire-arte/effetti/`: `forme.py` (forme di base) -> `effetti.aseprite` -> `effetti.png` -> `esporta.py <progetto>`; `scatti.js` (scene nel gioco, prima/dopo), `gif.py`.
   - Restano calcolati gli anelli (`pixelRing`): hanno raggi qualsiasi. Il lampo dei nemici ora parte dalla punta dell'arma (prima ce n'erano due, uno staccato).
3. Mondo che si muove: porte, forzieri, tavoli che si rovesciano, casse e barili che si rompono, crepa segreta.
4. Nemici a gruppi, poi boss uno alla volta, poi gli abitanti del rifugio.
5. Aree di pericolo a pixel (stessa misura di oggi), HUD, e via il codice di riserva (dipende da cosa si decide per le skin).

Restano a codice: testi, luci, nebbia, barre della vita. Tempi, danni e collisioni non cambiano.

## Stato adesso

**Machete pubblicato su `main`**, con i quattro punti corretti; da provare giocando (portata 52, angolo della lama a riposo). Si lavora nel worktree `~/.freebuff/worktrees/3f96f49c/7f82e5c5342615d5ed6131e9fdc926e18f642b698b07127a`.

- Portata 40 → 52 (`js/data.js`).
- Banner, numeri volanti e insegne erano scritti a 1-3 px (`glyphPass` in `js/art.js`): c'era da prima del machete.
- Rifugio: senza corsa `gunName` usa `SAVE.primary`.
- Impugnatura: pugno al posto del calcio della pistola, lama alzata a riposo (`js/sprites.js`).

## Da fare

1. Art design (rapporto in `docs/analisi-art-design.md`, figure nella cartella omonima, non in un commit). Fatte e pubblicate le correzioni 3.1, 7.2, 5.4, 5.3, 6.1, 5.5, 3.3 (contorno solo dopo un colpo; il lampo bianco è rimasto). Fatto e pubblicato anche 5.1 (fuoco a lingue su bruciatura, in `drawFires`). 1.3 (dischi piatti) fatto e pubblicato. 2.1 (lampo, fumo e colpo dalla punta dell'arma: `ART.heroTip` in `js/sprites.js`, `gunTip` in `js/engine.js`) fatto e pubblicato. 4.1 cima dei blocchi fatto e pubblicato (`massTop` in `js/art-room.js`, versione tenue). 3.2 (bordo chiaro sui nemici) chiuso senza modifiche: l'utente ha visto la prova e non lo vuole. In 5.5 l'annuncio "le fiamme" del Reverendo è rimasto.
2. 1.1 parete della missione fatta e pubblicata (400x300, immagine generata dall'utente, tutta terracotta; sorgenti in `noonfire-arte/stanze/parete_missione/`, `conv.py`). Nel rapporto restano 4.3 crepa, 5.2 proiettili per boss, 4.2 arene uniche (serve l'ok).
3. Passo 2 delle armi primarie: derringer.

## Prossimo giro grafico (proposto il 26/12 dopo il parere di Gemini; da confermare all'avvio)

1. Forte dall'alto: **pubblicato, da provare giocando** (confronto `docs/stanza-gungeon/forte-prima-dopo.png`, non in un commit). Lastre piccole, blocchi e muri `arr_forte_blocco` (`KIT` in `js/saloon.js`, interni ed esterni), muretti bassi `arr_*_forte_est`; sorgente `noonfire-arte/stanze/forte/disegna.py`. Restano di fronte bauli, sacchi, parete nord.
2. Bossoli e bruciature a terra: **pubblicati, da provare giocando** (`leaveMark` in `js/engine.js`, `ART.mark` in `js/art-room.js`: dipinti sullo sfondo, lista `room.stains`). I proiettili attorno all'eroe non si disegnano a caricatore pieno (pubblicato).
3. Terreno degli esterni di Paese, Gola e Frontiera: **pubblicato, da provare giocando** (tinte piatte, sassi e crepe; sorgente `noonfire-arte/stanze/terreno/disegna.py`; la Missione resta com'era).
4. Rifugio a tre angoli (bancone, piano e tavolini, armeria di Roco con `arr_rifugio_banco` e `arr_rifugio_armeria`; passatoia ridotta a zerbino): **pubblicato, da provare giocando**. Disegni da immagine generata, `noonfire-arte/stanze/rifugio/converti.py`. Le arene restano simmetriche e con pochi pezzi.

Regola per i disegni nuovi: 1 pixel del file = 2 del canvas. Fuori misura oggi: carro, forzieri, personaggi del rifugio e alcuni oggetti (1:1), lupo e cavaliere (1,5); vanno allineati quando si tocca il loro posto. Prima di ogni punto, fare le schermate attuali come riferimento.

## Segnalazioni dell'utente dal gioco (26/12)

Schermate in `~/.claude/noonfire-arte/segnalazioni-2026-12-26/`.

1. Arredi quasi tutti in piedi, di fronte: sembrano finti e messi a caso. Vuole un'atmosfera alla Enter the Gungeon (`3-riferimento-gungeon`). Tocca le regole attuali degli arredi in `CLAUDE.md`: ridiscuterle con lui.
2. Le stanze sembrano recintate.
3. Linea verticale nella tempesta: corretta (`drawFog` in `js/render.js`, centro della nebbia agganciato ai pixel).
4. Il negozio è di gran lunga la cosa fatta meglio (animazione e stile): prenderlo come riferimento.
5. Vuole animazioni più lineari e progressive (da chiarire quali).

**Punti 1 e 2, stile alla Gungeon (approvato):** la Gola è montata e pubblicata (`js/gorge.js`): tutte le forme, stanze a L, arena, bottega, porte aperte e chiuse, carrelli e binario nuovi. Da provare giocando. Restano di fronte, nella Gola: fieno, abbeveratoio, staccionata, cataste di tronchi, carro.

**Saloon dall'alto, pubblicato, da provare giocando:** muri e blocchi in `js/saloon.js` (`arr_saloon_blocco`), arredi `arr_*_paese_int`, `arr_piano_paese`; la sedia ha `flip` per guardare il tavolo. Sorgenti e script in `noonfire-arte/stanze/saloon/` (`esporta.py`, `scatta.js` per le schermate prima/dopo, `originali/`), confronto in `docs/stanza-gungeon/saloon-prima-dopo.png` (non in un commit). In tutti i luoghi: ombra degli arredi a sagoma, tolte travi, cornici dorate e bande d'ombra ai bordi (richiesta dell'utente). Il resto vale solo per gli interni del Paese; barili, cassa e piano nuovi si vedono anche nel rifugio. Ancora nel vecchio stile: bordo delle buche, porte, tutto l'esterno del Paese.

**Pareti di legno, tenda, tavolo e bancone rovesciati del saloon: pubblicati, da provare giocando.** Confronto `docs/stanza-gungeon/saloon-rovesciati-prima-dopo.png` (non in un commit). Disegnati da script: `noonfire-arte/stanze/saloon/rovesciati.py` (schermate con `scatta_rovesciati.js`; svuotare la cache del browser). File `arr_assi_*`, `arr_tenda`, `arr_tavolo_giu_<n|s|e|o>`, `arr_bancone_giu_<e|o>`, tutti `_paese_int`; `pr.fall` (`flipProp`, `js/engine.js`) dice da che parte e' caduto.

**Richieste dell'utente oltre al saloon (piano proposto, manca l'ok):**
- Ombre: **fatte e pubblicate** (un solo sistema, versione leggera scelta dall'utente). Da controllare giocando: nemici contro il pavimento (ombra da 0,55 a 0,24, resta l'anello).
- Arredi tutti di fronte: da ridisegnare con il piano visibile dall'alto e la facciata bassa, per tutti i luoghi.
- Animazioni più fluide e continue. Eroe fatto (vedi sopra). Nemici: fermo e passo 8 fotogrammi, sparo 3, colpito 2, cambio di posa secco; porte che scattano da chiuse ad aperte (`openT` < 0,5), arredi immobili.

## itch.io (28/12)

Pubblico: https://arkmatty.itch.io/noonfire (HTML, 960x540 con schermo intero, dichiarata IA per grafica, testi e codice). Aggiornare: `node scripts/build.js`, poi dalla radice `python ~/.claude/noonfire-arte/itch/pack.py <cartella>` (zip sotto 10 MB per il caricamento da Chrome) e caricarlo in https://itch.io/game/edit/5800390 al posto del vecchio. Pagina con 4 schermate, tag e stato "In development".

## Audio (28/12)

Passi, danno e spari con altezza e volume a caso (`VARY`). Danno (`buzz`), spari del giocatore e del cecchino sintetizzati (`SYNTHS` in `js/audio.js`, approvati dalla pagine di ascolto in `docs/audio`): `snap` revolver/Long Colt/gemelli, `blast` pompa/cannotto, `crunch` carabina/Winchester/cecchino. Altri nemici: registrazioni. Da provare giocando.

## Armi primarie

Progetto approvato in `docs/superpowers/specs/2026-12-25-armi-primarie-design.md` (provviste per corsa scartate dall'utente). Passo 1 (schede di Roco, machete in `js/melee.js`, `DATA.PRIMARIES`) fatto; poi derringer, poi tomahawk.

Bot (36 semi, `natural`): revolver identico a prima (piano 1,67); machete 1,67 con portata 52 (era 1,19 con 40), 0 vittorie; il bot combatte male da vicino.

## Contenuti oggi

4 piani, 5 boss, 26 potenziamenti, 16 sinergie, 8 oggetti attivabili, 8 armi (2 primarie, 6 secondarie), 4 modificatori di corsa, 35 forme di stanza più quelle grandi e le arene. Tutti i boss sono animati, meccaniche per luogo pubblicate (campana al Paese, carrelli nella Gola, ceri al Confine, cannoni alla Frontiera).

## Altri punti aperti

- Da provare giocando: animazioni dei boss, meccaniche per luogo (suono della campana compreso), campioni audio, leggibilità di mira e colpi in movimento, barre vita in stanze affollate. Se il gioco diventa troppo facile: `GIMMICK.bellStun` e `bellCD`.
- SDK di CrazyGames (dopo il rifugio).
- Minori: ritratti veri nei dialoghi; skin (nascoste, disegno vecchio); sfida del giorno (nascosta, serve un seed pulito).

## Parere sullo stato del gioco

Basato su codice, scene ferme e bot: ipotesi da controllare giocando. La grafica è il punto più forte; il combattimento ha una base completa; il punto debole è il motivo per tornare. Aiuterebbero potenziamenti che cambiano il modo di giocare, più attacchi dei boss e altre scelte che pesino a ogni corsa.

## Note tecniche

- Boss: fogli in `noonfire-arte/<boss>/` (l'ultimo è `cuervo/`: `cuervo.js`, `gif.js`, `esporta.js`, da lanciare in `noonfire-arte/`; `genera.py` non va rilanciato). Montaggio: `ART.animatedBoss` e `drawJefe` in `js/sprites.js`, `FALLS` in `js/render.js`.
- Braccia in codice: le ossa seguono la distanza della mano (richiesta dell'utente). El Jefe ha ancora ossa fisse e il Verdugo forse piega in dentro: sistemare se lo chiede.
- Meccaniche: sorgente dei disegni in `noonfire-arte/stanze/meccaniche/m.py`.
- Prova nel gioco: serve un server http (con `file://` manca `window.__mdf`); `m.render(1.3)` sempre con il tempo.
