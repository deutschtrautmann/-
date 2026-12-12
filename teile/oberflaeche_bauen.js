#!/usr/bin/env node
'use strict';
/* Baut die Oberfläche „Konfigurator für die Interaktive Tafel“ (eine einzelne HTML-Datei) aus konfig_kern.js und oberflaeche_vorlage.html.
   Aufruf: node tools/konfig/oberflaeche_bauen.js [--out <Datei.html>]   (Standard: ./Konfigurator_für_Tafel.html) */
const fs = require('fs'), path = require('path');
const i = process.argv.indexOf('--out'); const out = i > 0 ? process.argv[i + 1] : 'Konfigurator_für_Tafel.html';
const kern = fs.readFileSync(path.join(__dirname, 'konfig_kern.js'), 'utf8');
const vorlage = fs.readFileSync(path.join(__dirname, 'oberflaeche_vorlage.html'), 'utf8');
if(kern.includes('</script')) { console.error('FEHLER: konfig_kern.js enthält </script>'); process.exit(1); }
if(vorlage.split('/*@@KERN@@*/').length !== 2) { console.error('FEHLER: Platzhalter /*@@KERN@@*/ nicht genau einmal in der Vorlage'); process.exit(1); }
fs.writeFileSync(out, vorlage.replace('/*@@KERN@@*/', () => kern), 'utf8');
console.log('Geschrieben: ' + out);
