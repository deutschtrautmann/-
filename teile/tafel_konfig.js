#!/usr/bin/env node
'use strict';
/*
  tafel_konfig.js – passt die QUELLE der Interaktiven Tafel (und die Datenverwaltung) anhand einer Konfigurationsdatei an.

  Aufrufe
    node tools/konfig/tafel_konfig.js --lesen <Tafel_QUELLE.html> [--dv <Datenverwaltung.html>]
        Gibt die AKTUELLEN Werte als Konfiguration (JSON) aus. Daraus entsteht die Vorlage für eigene Änderungen.
    node tools/konfig/tafel_konfig.js <konfig.json> <Tafel_QUELLE.html> [--dv <Datenverwaltung.html>] [--out <Ordner>] [--pruefen] [--bauen]
        Wendet die Konfiguration an. Ergebnis in <Ordner> (Standard: ./konfig_ausgabe): <Name>_KONFIG.html (und die Datenverwaltung).
        --pruefen  prüft und zeigt nur, was sich ändern würde (schreibt nichts)
        --bauen    baut danach index.html + teile/ mit tools/split/split_build.js (Adresse aus "teile_adresse")

  Regeln: Nur Schlüssel, die in der Konfiguration stehen, werden geändert. Jede Stelle im Code muss genau einmal gefunden werden,
  sonst bricht das Programm ab und schreibt NICHTS. Werte werden geprüft (Firebase-Zeichen, bekannte Sprachen, Farbschemata, Leistenknöpfe).
*/
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const K = require('./konfig_kern.js');
const { SPRACHEN, SPRACH_LABEL, RE, lesen, pruefe, anwendenTafel, anwendenDV, KonfigFehler } = K;
function fail(msg){ console.error('FEHLER: ' + msg); process.exit(1); }
function readFile(p){ try{ return fs.readFileSync(p, 'utf8'); }catch(e){ fail('Datei nicht lesbar: ' + p); } }

/* ───────────── Hauptprogramm ───────────── */
function main(){
  const args = process.argv.slice(2);
  const opt = n => { const i = args.indexOf(n); if(i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
  const flag = n => { const i = args.indexOf(n); if(i < 0) return false; args.splice(i, 1); return true; };
  const dvPfad = opt('--dv'); const outDir = opt('--out') || 'konfig_ausgabe';
  const lesenModus = flag('--lesen'), nurPruefen = flag('--pruefen'), bauen = flag('--bauen');
  if(lesenModus){
    if(args.length < 1) fail('Aufruf: --lesen <Tafel_QUELLE.html> [--dv <Datenverwaltung.html>]');
    const cfg = lesen(readFile(args[0]), dvPfad ? readFile(dvPfad) : null);
    cfg._hinweis = 'Aktuelle Werte der Quelle. Nur die Schlüssel behalten, die geändert werden sollen. teile_adresse (nur für --bauen) ergänzen.';
    console.log(JSON.stringify(cfg, null, 2)); return;
  }
  if(args.length < 2) fail('Aufruf: node tafel_konfig.js <konfig.json> <Tafel_QUELLE.html> [--dv <Datenverwaltung.html>] [--out <Ordner>] [--pruefen] [--bauen]   (oder --lesen <Tafel_QUELLE.html>)');
  let cfg; try{ cfg = JSON.parse(readFile(args[0])); }catch(e){ fail('Konfiguration ist kein gültiges JSON: ' + e.message); }
  const tafelPfad = args[1];
  const tafel = readFile(tafelPfad); const dv = dvPfad ? readFile(dvPfad) : null;
  if(/<script>[\s\S]{0,400}\(function\(\)\{/.test(tafel.slice(0, 5000)) && tafel.length < 1.5e6) console.warn('HINWEIS: Das sieht nach einer gebauten index.html aus. Dieses Programm braucht die QUELLE (…_QUELLE.html).');
  const fehler = pruefe(cfg, tafel, dv);
  if(fehler.length){ console.error('Die Konfiguration ist nicht gültig:\n - ' + fehler.join('\n - ')); process.exit(1); }
  const logT = [], logD = [];
  const tafelNeu = anwendenTafel(tafel, cfg, logT);
  const dvNeu = dv ? anwendenDV(dv, cfg.datenverwaltung || {}, logD) : null;
  console.log(logT.length || logD.length ? 'Änderungen:' : 'Keine Änderungen (die Quelle entspricht schon der Konfiguration).');
  for(const l of logT.concat(logD)) console.log(l);
  if(nurPruefen){ console.log('(--pruefen: nichts geschrieben)'); return; }
  fs.mkdirSync(outDir, { recursive: true });
  const tName = path.basename(tafelPfad).replace(/(_KONFIG)?\.html$/i, '') + '_KONFIG.html';
  const tOut = path.join(outDir, tName); fs.writeFileSync(tOut, tafelNeu, 'utf8'); console.log('Geschrieben: ' + tOut);
  if(dvNeu !== null){
    const dName = path.basename(dvPfad).replace(/(_KONFIG)?\.html$/i, '') + '_KONFIG.html';
    const dOut = path.join(outDir, dName); fs.writeFileSync(dOut, dvNeu, 'utf8'); console.log('Geschrieben: ' + dOut);
  }
  if(bauen){
    const split = path.join(__dirname, '..', 'split', 'split_build.js');
    if(!fs.existsSync(split)) fail('tools/split/split_build.js nicht gefunden');
    let basis = cfg.teile_adresse;
    if(!basis){ try{ basis = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'split', 'parts.json'), 'utf8')).basis; }catch(e){} }
    if(!basis) fail('Für --bauen fehlt "teile_adresse" in der Konfiguration.');
    const dist = path.join(outDir, 'dist');
    console.log('Baue index.html + teile/ nach ' + dist + ' (Teile-Adresse ' + basis + ') …');
    const r = cp.spawnSync(process.execPath, [split, tOut, '--out', dist, '--basis', basis], { stdio: 'inherit' });
    if(r.status !== 0) fail('Bau fehlgeschlagen (split_build.js, Code ' + r.status + ')');
  }
}
try{ main(); }catch(e){ if(e instanceof KonfigFehler){ console.error('FEHLER: ' + e.message); process.exit(1); } throw e; }
