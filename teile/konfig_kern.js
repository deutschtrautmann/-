/*
  konfig_kern.js – gemeinsamer Kern des Konfigurationsprogramms (Kommandozeile tafel_konfig.js und Oberfläche Konfigurator).
  Reine Textfunktionen ohne Dateizugriff: läuft in Node und im Browser. Fehler werden als KonfigFehler geworfen.
*/
(function(root, factory){
  if(typeof module === 'object' && module.exports) module.exports = factory();
  else root.TafelKonfigKern = factory();
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';
const SPRACHEN = [
  ['de','Deutsch'],['en','English'],['ja','日本語'],['zh','中文'],['ko','한국어'],['es','Español'],
  ['fr','Français'],['it','Italiano'],['pt','Português'],['ru','Русский'],['ar','العربية']
];
const SPRACH_LABEL = Object.fromEntries(SPRACHEN);

class KonfigFehler extends Error { constructor(m){ super(m); this.name = 'KonfigFehler'; } }
function fail(msg){ throw new KonfigFehler(msg); }
function count(re, s){ const m = s.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')); return m ? m.length : 0; }
function one(re, s, name){
  const n = count(re, s);
  if(n !== 1) fail(`Stelle „${name}“ im Code nicht eindeutig gefunden (${n}×). Die Tafel-Version passt nicht zu diesem Programm; bitte das Programm anpassen.`);
  return re.exec(s);
}

/* ───────────── Stellen im Code der Tafel ───────────── */
const RE = {
  fbTafel : /(const _FB_CONFIG = \{\s*apiKey\s*:\s*')([^']*)(',\s*databaseURL\s*:\s*')([^']*)(',\s*projectId\s*:\s*')([^']*)(',\s*appId\s*:\s*')([^']*)('\s*\};)/,
  fbDV    : /(const FB_CFG=\{\s*apiKey:\s*')([^']*)(',\s*databaseURL:\s*')([^']*)(',\s*projectId:\s*')([^']*)(',\s*appId:\s*')([^']*)('\s*\};)/,
  sprache : /(applyLanguage\(LANGUAGES\.some\(x=>x\.code===p\.lang\) \? p\.lang : ')([a-z]{2})('\);)/,
  design  : /(applyTheme\(THEMES\.some\(x=>x\.id===p\.theme\) \? p\.theme : ')(\w+)(', \(p\.mode === 'light' \|\| p\.mode === 'dark'\) \? p\.mode : ')(dark|light)('\);)/,
  langList: /const LANGUAGES = \[\n([\s\S]*?)\n\];/,
  a11y    : /(const o = \(_prefs && _prefs\.a11y\) \|\| )(\{[^}]*\})(;)/,
  tonAn   : /(let soundEnabled = )(true|false)(;)/,
  tonVol  : /(let soundVolume  = )([0-9.]+)(;)/,
  tonSound: /(let currentSound = ')([\w-]+)(';)/,
  titel   : /(\n<title>)([^<\n]*)(<\/title>\n)/,
  dvLang  : /(if\(!LANGS\.includes\(currentLang\)\) currentLang = ')(\w+)(';)/,
  leisteBlock: /\/\* KONFIG:leiste \*\/[\s\S]*?\/\* \/KONFIG:leiste \*\//,
  funk: /const _FUNKTIONEN_AUS = \[([^\]]*)\];/,
  funkBlock: /\/\* KONFIG:funktionen \*\/[\s\S]*?\/\* \/KONFIG:funktionen \*\//,
};

function themeIds(src){
  const i = src.indexOf('const THEMES');
  if(i < 0) fail('THEMES nicht gefunden');
  const ids = []; const re = /\n\s*\{\s*id:'(\w+)'/g; let m; const seg = src.slice(i, i + 12000);
  while((m = re.exec(seg))) ids.push(m[1]);
  return ids;
}
function soundIds(src){
  const i = src.indexOf('const SOUNDS = ['); if(i < 0) fail('SOUNDS nicht gefunden');
  const seg = src.slice(i, src.indexOf('];', i)); const ids = ['pop']; const re = /id:'([\w-]+)'/g; let m;
  while((m = re.exec(seg))) ids.push(m[1]);
  return ids;
}
function leistenIds(src){
  const i = src.indexOf('<div id="launcher">'); if(i < 0) fail('Widget-Leiste nicht gefunden');
  const seg = src.slice(i, i + 40000); const out = []; const re = /id="([\w-]+)-tool-btn"/g; let m;
  while((m = re.exec(seg))) if(!out.includes(m[1])) out.push(m[1]);
  return out;
}
function leisteLesen(src){
  const ids = leistenIds(src); const m = RE.leisteBlock.exec(src);
  const res = { ausblenden: [], reihenfolge: ids.slice() };
  if(m){
    const hid = [...m[0].matchAll(/#launcher #(\w+)-tool-btn\{display:none!important;\}/g)].map(x => x[1]);
    const ord = [...m[0].matchAll(/#launcher #(\w+)-tool-btn\{order:(\d+);\}/g)].map(x => [x[1], +x[2]]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    res.ausblenden = hid;
    if(ord.length) res.reihenfolge = ord.concat(ids.filter(i => !ord.includes(i)));
  }
  return res;
}


/* ───────────── Anzeigenamen für die Oberfläche ───────────── */
function themeInfo(src){
  const i = src.indexOf('const THEMES'); if(i < 0) fail('THEMES nicht gefunden');
  const seg = src.slice(i, i + 14000); const out = [];
  const re = /\{\s*id:'(\w+)',\s*label:'([^']*)'[\s\S]*?dark:\{\s*bg:'(#[0-9a-fA-F]{3,8})'[\s\S]*?accent:'(#[0-9a-fA-F]{3,8})'[\s\S]*?light:\{\s*bg:'(#[0-9a-fA-F]{3,8})'[\s\S]*?accent:'(#[0-9a-fA-F]{3,8})'/g; let m;
  while((m = re.exec(seg))) out.push({ id: m[1], label: m[2], dunkel: { bg: m[3], akzent: m[4] }, hell: { bg: m[5], akzent: m[6] } });
  return out;
}
function soundListe(src){
  const i = src.indexOf('const SOUNDS = ['); if(i < 0) fail('SOUNDS nicht gefunden');
  const seg = src.slice(i, src.indexOf('];', i)); const out = [{ id: 'pop', label: 'Pop (Standard)' }]; const re = /id:'([\w-]+)',\s*label:'([^']*)'/g; let m;
  while((m = re.exec(seg))) out.push({ id: m[1], label: m[2] });
  return out;
}
function leistenListe(src){
  const i = src.indexOf('<div id="launcher">'); if(i < 0) fail('Widget-Leiste nicht gefunden');
  const seg = src.slice(i, i + 40000); const out = []; const re = /<button class="tool-btn" id="([\w-]+)-tool-btn"[\s\S]*?<\/button>/g; let m;
  while((m = re.exec(seg))){
    const l = /data-i18n="[^"]*">([^<]*)</.exec(m[0]);
    out.push({ id: m[1], label: l ? l[1].trim() : m[1].toUpperCase() });
  }
  return out;
}
function istGebaut(src){ return !/const _FB_CONFIG = \{/.test(src); }
function aenderungen(tafel, dv, cfg){
  const fehler = pruefe(cfg, tafel, dv);
  if(fehler.length) return { fehler, logT: [], logD: [], tafelNeu: null, dvNeu: null };
  const logT = [], logD = [];
  const tafelNeu = anwendenTafel(tafel, cfg, logT);
  const dvNeu = dv ? anwendenDV(dv, cfg.datenverwaltung || {}, logD) : null;
  return { fehler: [], logT, logD, tafelNeu, dvNeu };
}

/* ───────────── Funktionen (nicht angebotene Funktionen ausblenden; ab Tafel v95) ───────────── */
function funktionenUnterstuetzt(src){ return RE.funk.test(src); }
function labelDe(src, key){
  const m = new RegExp("\\n\\s+" + key + ":'([^']*)'").exec(src);
  return m ? m[1].replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '').trim() : key;
}
function funktionenKatalog(src){
  const i = src.indexOf('const TAFEL_SETUP_WIDGETS = ['); if(i < 0) fail('TAFEL_SETUP_WIDGETS nicht gefunden');
  const seg = src.slice(i, src.indexOf('\n];', i)); const out = []; let eltern = null;
  const re = /\{key:'(\w+)',\s*labelKey:'(\w+)',[^\n]*?sel:'([^']*)'([^\n]*?)\}/g; let m;
  while((m = re.exec(seg))){
    const sub = /sub:true/.test(m[4]);
    if(!sub) eltern = m[1];
    out.push({ id: m[1], label: labelDe(src, m[2]), eltern: sub ? eltern : null, sel: m[3] });
    if(m[1] === 'puzzle'){
      out.push({ id: 'dialog', label: labelDe(src, 'pzDialogPuzzle'), eltern: 'puzzle', sel: null });
      out.push({ id: 'paare', label: labelDe(src, 'pzPaareZuordnen'), eltern: 'puzzle', sel: null });
    }
  }
  out.push({ id: 'qr', label: 'QR', eltern: null, sel: '#qr-tool-btn' });
  return out;
}
// Hülle: Unterfunktionen mit ausblenden; sind alle Spiele bzw. alle Foto-Funktionen aus, auch „Spiele“ bzw. „Fotos“; Alias „chat“ = „nachricht“
function funktionenHuelle(ids, kat){
  const set = new Set(ids);
  for(let weiter = true; weiter;){ weiter = false; for(const k of kat) if(k.eltern && set.has(k.eltern) && !set.has(k.id)){ set.add(k.id); weiter = true; } }
  for(const p of ['spiele', 'was']){ const kids = kat.filter(k => k.eltern === p); if(kids.length && kids.every(k => set.has(k.id))) set.add(p); }
  const out = [];
  for(const k of kat){ if(set.has(k.id)){ out.push(k.id); if(k.id === 'nachricht') out.push('chat'); } }
  return out;
}
function funktionenLesen(src){
  if(!funktionenUnterstuetzt(src)) return null;
  const m = one(RE.funk, src, 'Funktionen (nicht angeboten)');
  return [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]).filter(x => x !== 'chat');
}
function funktionenCss(eff, kat){
  const sel = []; for(const k of kat) if(eff.includes(k.id) && k.sel) sel.push(k.sel);
  return sel.length ? '/* KONFIG:funktionen */\n' + sel.map(s => `${s}{display:none!important;}`).join('\n') + '\n/* /KONFIG:funktionen */\n' : '';
}

/* ───────────── Lesen ───────────── */
function lesen(tafel, dv){
  const f = RE.fbTafel.exec(tafel); if(!f) fail('_FB_CONFIG nicht gefunden');
  const a = RE.a11y.exec(tafel);
  const a11yText = a ? a[2] : '{}';
  const flag = k => new RegExp(k + '\\s*:\\s*true').test(a11yText);
  const langs = [...one(RE.langList, tafel, 'Sprachliste')[1].matchAll(/code:'(\w+)'/g)].map(x => x[1]);
  const cfg = {
    firebase: { apiKey: f[2], databaseURL: f[4], projectId: f[6], appId: f[8] },
    startsprache: one(RE.sprache, tafel, 'Startsprache')[2],
    sprachen: langs,
    startdesign: { farbschema: one(RE.design, tafel, 'Startdesign')[2], modus: RE.design.exec(tafel)[4] },
    barrierefreiheit: { zoom_per_geste: flag('zoom'), starker_kontrast: flag('contrast') },
    ton: { an: one(RE.tonAn, tafel, 'Ton an')[2] === 'true', lautstaerke: parseFloat(one(RE.tonVol, tafel, 'Lautstärke')[2]), klang: one(RE.tonSound, tafel, 'Klang')[2] },
    leiste: leisteLesen(tafel),
    seitentitel: one(RE.titel, tafel, 'Seitentitel')[2],
  };
  const fl = funktionenLesen(tafel); if(fl) cfg.funktionen = { ausblenden: fl };
  if(dv){
    const d = RE.fbDV.exec(dv); if(!d) fail('FB_CFG in der Datenverwaltung nicht gefunden');
    cfg.datenverwaltung = { firebase: { apiKey: d[2], databaseURL: d[4], projectId: d[6], appId: d[8] }, startsprache: one(RE.dvLang, dv, 'Startsprache der Datenverwaltung')[2] };
  }
  return cfg;
}

/* ───────────── Prüfen der Konfiguration ───────────── */
const FB_ZEICHEN = /^[A-Za-z0-9_.:\/-]{1,200}$/;
function pruefeFirebase(fb, wo, fehler){
  if(typeof fb !== 'object' || !fb) { fehler.push(`${wo}: Objekt erwartet`); return; }
  for(const k of ['apiKey','databaseURL','projectId','appId']){
    if(fb[k] === undefined) continue;
    if(typeof fb[k] !== 'string' || !FB_ZEICHEN.test(fb[k])) fehler.push(`${wo}.${k}: nur Buchstaben, Ziffern und _ . : / - erlaubt (höchstens 200 Zeichen)`);
  }
  if(fb.databaseURL !== undefined && !/^https:\/\/[A-Za-z0-9.-]+\.(firebasedatabase\.app|firebaseio\.com)\/?$/.test(fb.databaseURL)) fehler.push(`${wo}.databaseURL: muss https://….firebasedatabase.app (oder .firebaseio.com) sein`);
  for(const k of Object.keys(fb)) if(!['apiKey','databaseURL','projectId','appId'].includes(k)) fehler.push(`${wo}: unbekannter Schlüssel „${k}“`);
}
function pruefe(cfg, tafel, dv){
  const fehler = [];
  const bekannt = ['firebase','teile_adresse','startsprache','sprachen','startdesign','barrierefreiheit','ton','leiste','funktionen','seitentitel','datenverwaltung'];
  for(const k of Object.keys(cfg)) if(!bekannt.includes(k) && !k.startsWith('_')) fehler.push(`unbekannter Schlüssel „${k}“ (erlaubt: ${bekannt.join(', ')})`);
  if(cfg.firebase !== undefined) pruefeFirebase(cfg.firebase, 'firebase', fehler);
  if(cfg.teile_adresse !== undefined && !/^(https:\/\/|file:\/\/\/)[^\s'"<>]+\/$/.test(cfg.teile_adresse)) fehler.push('teile_adresse: muss mit https:// (oder file:///) beginnen und mit / enden');
  const codes = SPRACHEN.map(s => s[0]);
  let liste = null;
  if(cfg.sprachen !== undefined){
    if(!Array.isArray(cfg.sprachen) || !cfg.sprachen.length) fehler.push('sprachen: nicht leere Liste erwartet');
    else {
      for(const c of cfg.sprachen) if(!codes.includes(c)) fehler.push(`sprachen: unbekannter Code „${c}“ (erlaubt: ${codes.join(', ')})`);
      if(new Set(cfg.sprachen).size !== cfg.sprachen.length) fehler.push('sprachen: Codes doppelt');
      liste = cfg.sprachen;
    }
  }
  if(cfg.startsprache !== undefined){
    if(!codes.includes(cfg.startsprache)) fehler.push(`startsprache: unbekannter Code „${cfg.startsprache}“`);
    else {
      const aktuell = liste || [...one(RE.langList, tafel, 'Sprachliste')[1].matchAll(/code:'(\w+)'/g)].map(x => x[1]);
      if(!aktuell.includes(cfg.startsprache)) fehler.push(`startsprache „${cfg.startsprache}“ muss in der Sprachliste stehen`);
    }
  } else if(liste){
    const cur = one(RE.sprache, tafel, 'Startsprache')[2];
    if(!liste.includes(cur)) fehler.push(`die bisherige Startsprache „${cur}“ fehlt in „sprachen“; bitte „startsprache“ setzen`);
  }
  if(cfg.startdesign !== undefined){
    const d = cfg.startdesign; const ids = themeIds(tafel);
    if(typeof d !== 'object' || !d) fehler.push('startdesign: Objekt erwartet');
    else {
      if(d.farbschema !== undefined && !ids.includes(d.farbschema)) fehler.push(`startdesign.farbschema: „${d.farbschema}“ unbekannt (erlaubt: ${ids.join(', ')})`);
      if(d.modus !== undefined && !['dark','light'].includes(d.modus)) fehler.push('startdesign.modus: „dark“ oder „light“');
      for(const k of Object.keys(d)) if(!['farbschema','modus'].includes(k)) fehler.push(`startdesign: unbekannter Schlüssel „${k}“`);
    }
  }
  if(cfg.barrierefreiheit !== undefined){
    const b = cfg.barrierefreiheit;
    if(typeof b !== 'object' || !b) fehler.push('barrierefreiheit: Objekt erwartet');
    else for(const k of Object.keys(b)){
      if(!['zoom_per_geste','starker_kontrast'].includes(k)) fehler.push(`barrierefreiheit: unbekannter Schlüssel „${k}“`);
      else if(typeof b[k] !== 'boolean') fehler.push(`barrierefreiheit.${k}: true oder false`);
    }
  }
  if(cfg.ton !== undefined){
    const t = cfg.ton;
    if(typeof t !== 'object' || !t) fehler.push('ton: Objekt erwartet');
    else {
      if(t.an !== undefined && typeof t.an !== 'boolean') fehler.push('ton.an: true oder false');
      if(t.lautstaerke !== undefined && !(typeof t.lautstaerke === 'number' && t.lautstaerke >= 0 && t.lautstaerke <= 1)) fehler.push('ton.lautstaerke: Zahl von 0 bis 1');
      if(t.klang !== undefined && !soundIds(tafel).includes(t.klang)) fehler.push(`ton.klang: „${t.klang}“ unbekannt (erlaubt: ${soundIds(tafel).join(', ')})`);
      for(const k of Object.keys(t)) if(!['an','lautstaerke','klang'].includes(k)) fehler.push(`ton: unbekannter Schlüssel „${k}“`);
    }
  }
  if(cfg.leiste !== undefined){
    const l = cfg.leiste; const ids = leistenIds(tafel);
    if(typeof l !== 'object' || !l) fehler.push('leiste: Objekt erwartet');
    else {
      for(const k of Object.keys(l)) if(!['ausblenden','reihenfolge'].includes(k)) fehler.push(`leiste: unbekannter Schlüssel „${k}“`);
      for(const k of ['ausblenden','reihenfolge']){
        if(l[k] === undefined) continue;
        if(!Array.isArray(l[k])) { fehler.push(`leiste.${k}: Liste erwartet`); continue; }
        for(const x of l[k]) if(!ids.includes(x)) fehler.push(`leiste.${k}: „${x}“ unbekannt (erlaubt: ${ids.join(', ')})`);
        if(new Set(l[k]).size !== l[k].length) fehler.push(`leiste.${k}: Einträge doppelt`);
      }
    }
  }
  if(cfg.funktionen !== undefined){
    const f = cfg.funktionen;
    if(!funktionenUnterstuetzt(tafel)) fehler.push('funktionen: diese Quelle kann Funktionen noch nicht ausblenden (erst ab Tafel v95)');
    else if(typeof f !== 'object' || !f) fehler.push('funktionen: Objekt erwartet');
    else {
      const ids = funktionenKatalog(tafel).map(k => k.id);
      for(const k of Object.keys(f)) if(k !== 'ausblenden') fehler.push(`funktionen: unbekannter Schlüssel „${k}“`);
      if(f.ausblenden !== undefined){
        if(!Array.isArray(f.ausblenden)) fehler.push('funktionen.ausblenden: Liste erwartet');
        else {
          for(const x of f.ausblenden) if(!ids.includes(x)) fehler.push(`funktionen.ausblenden: „${x}“ unbekannt (erlaubt: ${ids.join(', ')})`);
          if(new Set(f.ausblenden).size !== f.ausblenden.length) fehler.push('funktionen.ausblenden: Einträge doppelt');
        }
      }
    }
  }
  if(cfg.seitentitel !== undefined && !(typeof cfg.seitentitel === 'string' && /^[^<>&"\n]{1,80}$/.test(cfg.seitentitel))) fehler.push('seitentitel: 1–80 Zeichen ohne < > & "');
  if(cfg.datenverwaltung !== undefined){
    const d = cfg.datenverwaltung;
    if(!dv) fehler.push('datenverwaltung: ohne --dv <Datei> nicht anwendbar');
    if(typeof d !== 'object' || !d) fehler.push('datenverwaltung: Objekt erwartet');
    else {
      for(const k of Object.keys(d)) if(!['firebase','startsprache'].includes(k)) fehler.push(`datenverwaltung: unbekannter Schlüssel „${k}“`);
      if(d.firebase !== undefined) pruefeFirebase(d.firebase, 'datenverwaltung.firebase', fehler);
      if(d.startsprache !== undefined && !['de','en','ja'].includes(d.startsprache)) fehler.push('datenverwaltung.startsprache: de, en oder ja');
    }
  }
  return fehler;
}

/* ───────────── Anwenden ───────────── */
function ersetzeGruppe(src, re, name, werte, log){
  const m = one(re, src, name);
  // werte: {gruppenNr: neuerText}
  let out = '', pos = m.index;
  const teile = m.slice(1);
  let neu = teile.map((t, i) => (werte[i + 1] !== undefined ? werte[i + 1] : t)).join('');
  const alt = m[0];
  if(neu !== alt) log.push(`  ${name}: ${teile.filter((t, i) => werte[i + 1] !== undefined).map((t, i) => t).join(' | ')} → ${Object.values(werte).join(' | ')}`);
  return src.slice(0, m.index) + neu + src.slice(m.index + alt.length);
}
function alteFirebaseWerteRest(src, alt, neu, name){
  for(const k of ['apiKey','databaseURL','projectId','appId']){
    if(alt[k] === neu[k]) continue;
    let host = alt[k]; if(k === 'databaseURL') host = alt[k].replace(/^https:\/\//, '');
    const rest = src.split(host).length - 1;
    if(rest > 0) fail(`${name}: der alte Wert von ${k} kommt noch ${rest}× im Code vor (${host}); bitte prüfen, bevor er geändert wird.`);
  }
}
function anwendenTafel(src, cfg, log){
  if(cfg.firebase){
    const m = one(RE.fbTafel, src, 'Firebase-Werte (Tafel)');
    const alt = { apiKey: m[2], databaseURL: m[4], projectId: m[6], appId: m[8] };
    const neu = Object.assign({}, alt, cfg.firebase);
    const w = { 2: neu.apiKey, 4: neu.databaseURL, 6: neu.projectId, 8: neu.appId };
    const was = Object.keys(alt).filter(k => alt[k] !== neu[k]);
    if(was.length) log.push('  Firebase (Tafel): ' + was.join(', ') + ' geändert');
    src = src.slice(0, m.index) + m.slice(1).map((t, i) => (w[i + 1] !== undefined ? w[i + 1] : t)).join('') + src.slice(m.index + m[0].length);
    alteFirebaseWerteRest(src, alt, neu, 'Tafel');
  }
  if(cfg.sprachen){
    const m = one(RE.langList, src, 'Sprachliste');
    const zeilen = cfg.sprachen.map((c, i) => `  {code:'${c}', label:'${SPRACH_LABEL[c]}'}${i < cfg.sprachen.length - 1 ? ',' : ''}`).join('\n');
    if(m[1] !== zeilen) log.push(`  Sprachliste: ${cfg.sprachen.join(', ')}`);
    src = src.replace(RE.langList, () => `const LANGUAGES = [\n${zeilen}\n];`);
  }
  if(cfg.startsprache !== undefined){
    const m = one(RE.sprache, src, 'Startsprache');
    if(m[2] !== cfg.startsprache) log.push(`  Startsprache: ${m[2]} → ${cfg.startsprache}`);
    src = src.replace(RE.sprache, (x, a, b, c) => a + cfg.startsprache + c);
  }
  if(cfg.startdesign){
    const m = one(RE.design, src, 'Startdesign');
    const th = cfg.startdesign.farbschema !== undefined ? cfg.startdesign.farbschema : m[2];
    const mo = cfg.startdesign.modus !== undefined ? cfg.startdesign.modus : m[4];
    if(m[2] !== th || m[4] !== mo) log.push(`  Startdesign: ${m[2]}/${m[4]} → ${th}/${mo}`);
    src = src.replace(RE.design, (x, a, b, c, d, e) => a + th + c + mo + e);
    // gleiche Anfangswerte der Merker (ohne Wirkung auf die Anzeige, aber konsistent)
    src = src.replace(/let _activeThemeId = '\w+';/, () => `let _activeThemeId = '${th}';`).replace(/let _activeThemeMode = '(dark|light)';/, () => `let _activeThemeMode = '${mo}';`);
  }
  if(cfg.barrierefreiheit){
    const m = one(RE.a11y, src, 'Barrierefreiheit-Standard');
    const alt = { zoom: /zoom\s*:\s*true/.test(m[2]), contrast: /contrast\s*:\s*true/.test(m[2]) };
    const z = cfg.barrierefreiheit.zoom_per_geste !== undefined ? cfg.barrierefreiheit.zoom_per_geste : alt.zoom;
    const k = cfg.barrierefreiheit.starker_kontrast !== undefined ? cfg.barrierefreiheit.starker_kontrast : alt.contrast;
    const text = (!z && !k) ? '{}' : `{ zoom:${z}, contrast:${k} }`;
    if(m[2] !== text) log.push(`  Barrierefreiheit-Standard: Zoom ${z}, Kontrast ${k}`);
    src = src.replace(RE.a11y, (x, a, b, c) => a + text + c);
  }
  if(cfg.ton){
    if(cfg.ton.an !== undefined){ const m = one(RE.tonAn, src, 'Ton an'); if(m[2] !== String(cfg.ton.an)) log.push(`  Ton an: ${m[2]} → ${cfg.ton.an}`); src = src.replace(RE.tonAn, (x, a, b, c) => a + cfg.ton.an + c); }
    if(cfg.ton.lautstaerke !== undefined){ const m = one(RE.tonVol, src, 'Lautstärke'); if(parseFloat(m[2]) !== cfg.ton.lautstaerke) log.push(`  Lautstärke: ${m[2]} → ${cfg.ton.lautstaerke}`); src = src.replace(RE.tonVol, (x, a, b, c) => a + cfg.ton.lautstaerke + c); }
    if(cfg.ton.klang !== undefined){ const m = one(RE.tonSound, src, 'Klang'); if(m[2] !== cfg.ton.klang) log.push(`  Klang: ${m[2]} → ${cfg.ton.klang}`); src = src.replace(RE.tonSound, (x, a, b, c) => a + cfg.ton.klang + c); }
  }
  if(cfg.seitentitel !== undefined){
    const m = one(RE.titel, src, 'Seitentitel');
    if(m[2] !== cfg.seitentitel) log.push(`  Seitentitel: ${m[2]} → ${cfg.seitentitel}`);
    src = src.replace(RE.titel, (x, a, b, c) => a + cfg.seitentitel + c);
  }
  if(cfg.leiste){
    const ids = leistenIds(src); const aktuell = leisteLesen(src);
    const hid = cfg.leiste.ausblenden !== undefined ? cfg.leiste.ausblenden : aktuell.ausblenden;
    const ord = cfg.leiste.reihenfolge !== undefined ? cfg.leiste.reihenfolge : aktuell.reihenfolge;
    const ordVoll = ord.concat(ids.filter(i => !ord.includes(i)));
    const standard = ordVoll.join(',') === ids.join(',');
    const hidS = ids.filter(i => hid.includes(i));   // immer in der Reihenfolge der Leiste: Ergebnis hängt nicht von der Eingabereihenfolge ab
    let css = '';
    if(hidS.length || !standard){
      css = '/* KONFIG:leiste */\n' + hidS.map(i => `#launcher #${i}-tool-btn{display:none!important;}`).join('\n') + (hidS.length ? '\n' : '')
          + (standard ? '' : ordVoll.map((i, n) => `#launcher #${i}-tool-btn{order:${n + 1};}`).join('\n') + '\n') + '/* /KONFIG:leiste */\n';
    }
    const hatBlock = RE.leisteBlock.test(src);
    const neuIds = JSON.stringify([hidS, standard ? [] : ordVoll]), altIds = JSON.stringify([ids.filter(i => aktuell.ausblenden.includes(i)), JSON.stringify(aktuell.reihenfolge) === JSON.stringify(ids) ? [] : aktuell.reihenfolge]);
    if(neuIds !== altIds) log.push(`  Leiste: ausgeblendet [${hidS.join(', ')}], Reihenfolge ${standard ? 'Standard' : ordVoll.join(', ')}`);
    if(hatBlock) src = src.replace(RE.leisteBlock, () => css.trim());
    else if(css){
      const i = src.indexOf('</style>'); if(i < 0) fail('Stil-Block nicht gefunden');
      src = src.slice(0, i) + css + src.slice(i);
    }
    if(hatBlock && !css.trim()) src = src.replace(/\n\n+(?=<\/style>)/, '\n');
  }
  if(cfg.funktionen){
    const kat = funktionenKatalog(src); const alt = funktionenLesen(src);
    const ids = cfg.funktionen.ausblenden !== undefined ? cfg.funktionen.ausblenden : alt;
    const eff = funktionenHuelle(ids, kat);
    const text = '[' + eff.map(i => `'${i}'`).join(',') + ']';
    const m = one(RE.funk, src, 'Funktionen (nicht angeboten)');
    if(m[0] !== `const _FUNKTIONEN_AUS = ${text};`) log.push(`  Funktionen: nicht angeboten [${eff.filter(i => i !== 'chat').join(', ')}]`);
    src = src.replace(RE.funk, () => `const _FUNKTIONEN_AUS = ${text};`);
    const css = funktionenCss(eff, kat); const hat = RE.funkBlock.test(src);
    if(hat) src = src.replace(RE.funkBlock, () => css.trim());
    else if(css){ const i = src.indexOf('</style>'); if(i < 0) fail('Stil-Block nicht gefunden'); src = src.slice(0, i) + css + src.slice(i); }
    if(hat && !css.trim()) src = src.replace(/\n\n+(?=<\/style>)/, '\n');
  }
  return src;
}
function anwendenDV(src, cfg, log){
  if(cfg.firebase){
    const m = one(RE.fbDV, src, 'Firebase-Werte (Datenverwaltung)');
    const alt = { apiKey: m[2], databaseURL: m[4], projectId: m[6], appId: m[8] };
    const neu = Object.assign({}, alt, cfg.firebase);
    const w = { 2: neu.apiKey, 4: neu.databaseURL, 6: neu.projectId, 8: neu.appId };
    const was = Object.keys(alt).filter(k => alt[k] !== neu[k]);
    if(was.length) log.push('  Firebase (Datenverwaltung): ' + was.join(', ') + ' geändert');
    src = src.slice(0, m.index) + m.slice(1).map((t, i) => (w[i + 1] !== undefined ? w[i + 1] : t)).join('') + src.slice(m.index + m[0].length);
    alteFirebaseWerteRest(src, alt, neu, 'Datenverwaltung');
  }
  if(cfg.startsprache !== undefined){
    const m = one(RE.dvLang, src, 'Startsprache (Datenverwaltung)');
    if(m[2] !== cfg.startsprache) log.push(`  Startsprache (Datenverwaltung): ${m[2]} → ${cfg.startsprache}`);
    src = src.replace(RE.dvLang, (x, a, b, c) => a + cfg.startsprache + c);
  }
  return src;
}

return { SPRACHEN, SPRACH_LABEL, RE, KonfigFehler, lesen, pruefe, anwendenTafel, anwendenDV, aenderungen, funktionenUnterstuetzt, funktionenKatalog, funktionenHuelle, funktionenLesen, themeIds, themeInfo, soundIds, soundListe, leistenIds, leistenListe, leisteLesen, istGebaut };
});
