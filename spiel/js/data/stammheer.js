// Stamm-Heer: Namen, Rollen, Ehrenzeichen, Heerzug-Ketten, Preise und Start-/Beispielheere.
// Reine Daten ohne DOM, kompatibel mit und ohne agy/feldwucht (über feldTyp).
import { UNITS } from './units.js';
import { GRADES } from './drill.js';
import { PREUSSEN_AKTIV } from './campaign.js';

export const FELD_ERSATZ = { halberdier: 'pikeman', pavisier: 'xbowman', lightcav: 'javelin' };
export function feldTyp(id, units = UNITS) {
  if (units && units[id]) return id;
  const ersatz = FELD_ERSATZ[id];
  if (ersatz && units && units[ersatz]) return ersatz;
  return units && units.spearman ? 'spearman' : id;
}

export const FAEHNL_NAMEN = {
  pikeman: ['Eisendorn', 'Langer Wall', 'Stahlesche', 'Igelwacht'],
  halberdier: ['Rabenbeil', 'Hakenwacht', 'Gassenbrecher', 'Kammbeil'],
  pavisier: ['Graue Sehne', 'Brettwall', 'Bolzenwacht', 'Schildsehne'],
  lightcav: ['Windhunde', 'Steppenhuf', 'Fliegende Lanze', 'Spürreiter'],
  knight: ['Rote Lanze', 'Eisenreiter', 'Silberhelm', 'Sattelsturm'],
  swordsman: ['Eisenwacht', 'Klingenwall', 'Schildtreue', 'Harnischbrüder'],
  spearman: ['Eschenwacht', 'Furtspieße', 'Dorfwehr', 'Lindenreihe'],
  maceman: ['Bleikolben', 'Beulenschläger', 'Eisenbrecher', 'Sturmhammer'],
  axeman: ['Waldscharte', 'Torbrecher', 'Rabenäxte', 'Spaltholz'],
  archer: ['Eibenbögen', 'Rohrpfeil', 'Falkensehne', 'Windpfeile'],
  xbowman: ['Stahlbogen', 'Riegelbolzen', 'Zinnenschützen', 'Kerntreffer'],
  ranger: ['Laubschatten', 'Tannenschützen', 'Fuchsgang', 'Pirschhaufen'],
  javelin: ['Wurfspeere', 'Flugesch', 'Kurzspeer', 'Spießflügel'],
  banner: ['Sonnenfahne', 'Goldwimpel', 'Feldzeichen', 'Heerfahne'],
  medic: ['Lindwund', 'Balsamtroß', 'Feldärzte', 'Kräuterwagen'],
  monk: ['Stabträger', 'Stille Brüder', 'Klosterwacht', 'Bußreihe'],
  firebug: ['Pechträger', 'Funkenhaufen', 'Gluttopf', 'Brandwacht'],
  militia: ['Gabelhaufen', 'Dorfaufgebot', 'Ackerwehr', 'Zaunknechte'],
};

export const ROLLEN = {
  vorn: 'Vordertreffen',
  reserve: 'Zweites Treffen',
  fluegelL: 'Linker Flügel',
  fluegelR: 'Rechter Flügel',
  schuetzen: 'Schützenlinie',
};
export const ROLLEN_IDS = Object.keys(ROLLEN);

export const EHRENZEICHEN = {
  eisen: { id: 'eisen', n: 'Eiserne Spitze', abGrad: 2, ruhm: 15, d: 'Hält die Linie länger fest (+8 Moralboden).', moralBoden: 8, hpFaktor: 1, ausdauer: 0, erstschaden: 0 },
  sturm: { id: 'sturm', n: 'Sturmbänder', abGrad: 2, ruhm: 15, d: 'Geht unermüdlicher in den Angriff (+10 % Anritt/Ausdauer).', moralBoden: 0, hpFaktor: 1.04, ausdauer: 0.1, erstschaden: 0 },
  scharf: { id: 'scharf', n: 'Scharfblick', abGrad: 2, ruhm: 15, d: 'Trifft auch nach langem Marsch sicher (+8 % Erstschaden).', moralBoden: 0, hpFaktor: 1, ausdauer: 0, erstschaden: 0.08 },
  meisterwappen: { id: 'meisterwappen', n: 'Meisterfahne', abGrad: 3, ruhm: 30, d: 'Hebt den Mut im Umkreis (nur für Meister-Fähnlein).', moralBoden: 12, hpFaktor: 1.08, ausdauer: 0.05, erstschaden: 0.04 },
};
export const EHREN_IDS = Object.keys(EHRENZEICHEN);

export const HEERZUG_KETTEN = {
  firngau: {
    id: 'firngau',
    n: 'Heerzug im Firngau',
    d: 'Vier Treffen von der Furt bei Lodenried bis zum Höhenrücken.',
    etappen: [
      { id: 'lodenried', nr: 1, n: 'Vorhut bei Lodenried', map: 'ford', wetter: 'klar', tageszeit: 'mittag', gegner: 'meinloh', gegnerName: 'Meinloh von Lautenbruck', gold: 260, ruhm: 20, feindStaerke: 1.0 },
      { id: 'koehlerforst', nr: 2, n: 'Hinterhalt am Köhlerforst', map: 'clearing', wetter: 'nebel', tageszeit: 'morgen', gegner: 'hiltrud', gegnerName: 'Hiltrud von der Kohlstatt', gold: 340, ruhm: 30, feindStaerke: 1.15 },
      { id: 'rabenstein', nr: 3, n: 'Sperre am Rabenstein', map: 'pass', wetter: 'regen', tageszeit: 'abend', gegner: 'volkmar', gegnerName: 'Volkmar von Lotrecht', gold: 420, ruhm: 40, feindStaerke: 1.3 },
      { id: 'hoehenruecken', nr: 4, n: 'Entscheidung am Höhenrücken', map: 'ridge', wetter: 'klar', tageszeit: 'mittag', gegner: 'polen', gegnerName: 'Das Königreich Polen', gold: 600, ruhm: 60, feindStaerke: 1.5 },
    ],
  },
  preussen: {
    id: 'preussen',
    n: 'Preußischer Heerzug',
    zurueckgestellt: true,
    d: 'Vier Feldzüge zwischen Bruch, gefrorenem Weiher und offenem Feld.',
    etappen: [
      { id: 'bruch', nr: 1, n: 'Damm im Bruch', map: 'causeway', wetter: 'regen', tageszeit: 'morgen', gegner: 'prussen', gegnerName: 'Die Prußen', gold: 300, ruhm: 25, feindStaerke: 1.05 },
      { id: 'firnweiher', nr: 2, n: 'Gefrorener Firnweiher', map: 'frozen', wetter: 'schnee', tageszeit: 'mittag', gegner: 'litauen', gegnerName: 'Litauen', gold: 380, ruhm: 35, feindStaerke: 1.2 },
      { id: 'kammwacht', nr: 3, n: 'Gegenstoß bei Kammwacht', map: 'ridge', wetter: 'sturm', tageszeit: 'abend', gegner: 'danzig', gegnerName: 'Die Stadt Danzig', gold: 460, ruhm: 45, feindStaerke: 1.35 },
      { id: 'ordensfeld', nr: 4, n: 'Feldtag des Ordens', map: 'plain', wetter: 'klar', tageszeit: 'mittag', gegner: 'orden', gegnerName: 'Der Deutsche Orden', gold: 650, ruhm: 70, feindStaerke: 1.55 },
    ],
  },
};
export const HEERZUG_IDS = Object.keys(HEERZUG_KETTEN);
export const SICHTBARE_HEERZUEGE = Object.values(HEERZUG_KETTEN).filter(k => PREUSSEN_AKTIV || !k.zurueckgestellt);

export const AUFFRISCH_KOSTEN_FAKTOR = 0.55;
export const HEIL_ANTEIL = 0.30;

export const STANDARD_GROESSE = {
  pikeman: 16,
  halberdier: 14,
  pavisier: 12,
  lightcav: 8,
  knight: 8,
  swordsman: 12,
  spearman: 16,
  maceman: 14,
  axeman: 12,
  archer: 14,
  xbowman: 12,
  ranger: 10,
  javelin: 12,
  banner: 1,
  medic: 2,
  monk: 10,
  firebug: 8,
  militia: 16,
};

export const AUSHEB_TYPEN = [
  'spearman', 'pikeman', 'halberdier', 'swordsman', 'maceman', 'axeman',
  'archer', 'xbowman', 'pavisier', 'ranger', 'javelin',
  'lightcav', 'knight', 'monk', 'firebug', 'banner', 'medic',
];

export const NEUES_FAEHNL_PREISE = {
  militia: 12,
  spearman: 18,
  archer: 22,
  xbowman: 32,
  pavisier: 36,
  pikeman: 36,
  halberdier: 40,
  maceman: 30,
  swordsman: 48,
  lightcav: 52,
  knight: 68,
  monk: 50,
  ranger: 68,
  javelin: 48,
  axeman: 72,
  firebug: 68,
  banner: 110,
  medic: 80,
};

export function mannBasisPreis(typ, units = UNITS) {
  if (NEUES_FAEHNL_PREISE[typ] !== undefined) return NEUES_FAEHNL_PREISE[typ];
  const real = feldTyp(typ, units);
  const d = units?.[real];
  if (!d) return 24;
  return Math.max(12, Math.round((d.gold || 20) * (d.merc ? 1 : 1.3)));
}

export function faehnleinPreis(typ, groesse, units = UNITS) {
  const n = Math.max(1, Math.round(groesse || STANDARD_GROESSE[typ] || 12));
  return Math.round(mannBasisPreis(typ, units) * n);
}

export function auffrischMannPreis(typ, units = UNITS) {
  return Math.max(6, Math.round(mannBasisPreis(typ, units) * AUFFRISCH_KOSTEN_FAKTOR));
}

export function stammGradVonXp(xp) {
  let g = 0;
  for (let i = 1; i < GRADES.length; i++) if ((xp || 0) >= GRADES[i].xp) g = i;
  return g;
}

const START_PRESET = {
  karg: { gold: 220, ruhm: 10 },
  normal: { gold: 380, ruhm: 20 },
  reich: { gold: 680, ruhm: 40 },
};

function macheStartFaehnlein(id, nr, name, typ, rolle, n0, extra = {}) {
  const xp = extra.xp ?? 0;
  return {
    id,
    nr,
    name,
    typ,
    rolle,
    n: extra.n ?? n0,
    n0,
    xp,
    gr: extra.gr ?? stammGradVonXp(xp),
    sc: extra.sc ?? 0,
    ehren: Array.isArray(extra.ehren) ? extra.ehren.slice() : [],
    geheilt: extra.geheilt ?? 0,
    schlachten: extra.schlachten ?? 0,
    verluste: extra.verluste ?? 0,
    kills: extra.kills ?? 0,
    chronik: Array.isArray(extra.chronik) ? extra.chronik.slice() : [],
  };
}

export function erstelleStammheer({ name = 'Firngauer Banner', partei = 'frei', ketteId = 'firngau', preset = 'normal' } = {}) {
  const kette = HEERZUG_KETTEN[ketteId] ? ketteId : 'firngau';
  const start = START_PRESET[preset] || START_PRESET.normal;
  const faehnlein = [
    macheStartFaehnlein('f1', 1, 'Eisendorn', 'pikeman', 'vorn', 16),
    macheStartFaehnlein('f2', 2, 'Rabenbeil', 'halberdier', 'vorn', 14),
    macheStartFaehnlein('f3', 3, 'Graue Sehne', 'pavisier', 'schuetzen', 12),
    macheStartFaehnlein('f4', 4, 'Windhunde', 'lightcav', 'fluegelL', 8),
    macheStartFaehnlein('f5', 5, 'Eisenwacht', 'swordsman', 'reserve', 12),
    macheStartFaehnlein('f6', 6, 'Rote Lanze', 'knight', 'fluegelR', 8),
    macheStartFaehnlein('f7', 7, 'Sonnenfahne', 'banner', 'vorn', 1),
    macheStartFaehnlein('f8', 8, 'Lindwund', 'medic', 'reserve', 2),
  ];
  return {
    v: 1,
    name: String(name || 'Firngauer Banner').trim().slice(0, 48),
    partei: String(partei || 'frei'),
    ketteId: kette,
    schlachtNr: 0,
    siege: 0,
    niederlagen: 0,
    gold: start.gold,
    ruhm: start.ruhm,
    gerastet: 0,
    naechsteNr: faehnlein.length + 1,
    faehnlein,
    chronik: [`Aufgestellt als „${String(name || 'Firngauer Banner').trim().slice(0, 48)}“ zum ${HEERZUG_KETTEN[kette].n}.`],
  };
}

// Kampferprobtes Stamm-Heer für den Abnahme-Rundgang (feldschlacht-stammheer):
// 2 geschlagene Schlachten, Veteranen, Erprobte mit offener Schulwahl und angeschlagene Fähnlein
// für die Live-XP-Verwässerungsvorschau beim Auffrischen vs. Ausruhen & Pflegen.
export function erstelleVeteranBeispiel() {
  const faehnlein = [
    macheStartFaehnlein('f1', 1, 'Eisendorn', 'pikeman', 'vorn', 16, {
      n: 14, xp: 128, gr: 2, sc: 1, ehren: ['eisen'], schlachten: 2, verluste: 2, kills: 19,
      chronik: ['Furt bei Lodenried gehalten (2 gefallen).', 'Aufgestiegen zu Veteranen.'],
    }),
    macheStartFaehnlein('f2', 2, 'Rabenbeil', 'halberdier', 'vorn', 14, {
      n: 12, xp: 112, gr: 2, sc: 0, ehren: [], schlachten: 2, verluste: 2, kills: 16,
      chronik: ['Hinterhalt am Köhlerforst durchbrochen (2 gefallen).', 'Aufgestiegen zu Veteranen.'],
    }),
    macheStartFaehnlein('f3', 3, 'Graue Sehne', 'pavisier', 'schuetzen', 12, {
      n: 11, xp: 56, gr: 1, sc: 0, ehren: [], schlachten: 2, verluste: 1, kills: 14,
      chronik: ['Vorhut bei Lodenried niedergehalten (1 gefallen).'],
    }),
    macheStartFaehnlein('f4', 4, 'Windhunde', 'lightcav', 'fluegelL', 8, {
      n: 7, xp: 48, gr: 1, sc: 0, ehren: [], schlachten: 2, verluste: 1, kills: 9,
      chronik: ['Köhlerforst umgangen und Flanke geworfen (1 gefallen).'],
    }),
    macheStartFaehnlein('f5', 5, 'Eisenwacht', 'swordsman', 'reserve', 12, {
      n: 8, xp: 108, gr: 2, sc: 1, ehren: [], schlachten: 2, verluste: 4, kills: 21,
      chronik: ['Dem Reitersturm Meinlohs standgehalten (3 gefallen).', 'Am Köhlerforst die Lücke geschlossen (1 gefallen).'],
    }),
    macheStartFaehnlein('f6', 6, 'Rote Lanze', 'knight', 'fluegelR', 8, {
      n: 7, xp: 76, gr: 1, sc: 1, ehren: [], schlachten: 2, verluste: 1, kills: 15,
      chronik: ['Vorhut bei Lodenried geworfen (1 gefallen).'],
    }),
    macheStartFaehnlein('f7', 7, 'Sonnenfahne', 'banner', 'vorn', 1, {
      n: 1, xp: 115, gr: 2, sc: 1, ehren: [], schlachten: 2, verluste: 0, kills: 0,
      chronik: ['Stand in beiden Schlachten ungebrochen in der Mitte.'],
    }),
    macheStartFaehnlein('f8', 8, 'Lindwund', 'medic', 'reserve', 2, {
      n: 2, xp: 34, gr: 1, sc: 1, ehren: [], schlachten: 2, verluste: 0, kills: 0,
      chronik: ['Versorgte die Verwundeten nach Lodenried und im Köhlerforst.'],
    }),
  ];
  return {
    v: 1,
    name: 'Firngauer Eisenbanner',
    partei: 'frei',
    ketteId: 'firngau',
    schlachtNr: 2,
    siege: 2,
    niederlagen: 0,
    gold: 460,
    ruhm: 55,
    gerastet: 0,
    naechsteNr: 9,
    faehnlein,
    chronik: [
      'Furt bei Lodenried gehalten — Meinlohs Vorhut zog geschlagen ab.',
      'Hinterhalt am Köhlerforst gebrochen — Hiltruds Schützen räumten den Wald.',
    ],
  };
}
