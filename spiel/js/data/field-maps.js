// Sieben Schlachtfeldkarten für freie Feldschlachten, Wetterlagen und Tageszeiten.
// Reine Daten + deterministische Gelände-/Wetter-Helfer ohne DOM/Renderer-Abhängigkeit.
import { AUFGEBOT } from './missions/aufgebot.js';
import { PLAIN_MAP } from './field-plain.js';
import { TER } from './terrain.js';
import { sculptFieldMap, FROZEN_EIS_ZONE, CLEARING_ZONES } from './field-sculpt.js';

export const FIELD_MAP_IDS = ['ford', 'plain', 'pass', 'ridge', 'causeway', 'clearing', 'frozen'];

const FORD_BASE = AUFGEBOT.map.gen;
const FORD_LANES = [49, 95].flatMap(x => [47, 97].map(z => ({ op: 'clear', x, z, r: 12 })));
const FORD_MAP = { gen: { ...FORD_BASE, ops: [...FORD_BASE.ops, ...FORD_LANES] } };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Grundgerüst für die fünf neuen 144×144-Karten (Start 0 im Süden, Start 1 im Norden).
function baseOps(midOps = []) {
  return [
    { op: 'start', i: 0, x: 72, z: 111 },
    { op: 'start', i: 1, x: 72, z: 30 },
    { op: 'gate', x: 51, z: 6 },
    { op: 'gate', x: 93, z: 6 },
    { op: 'flat', x: 72, z: 72, r: 44, y: 1.0 },
    ...[30, 111].flatMap(z => [
      { op: 'dep', k: 'pitch', x: 31, z: z === 30 ? 16 : 125, r: 4.5 },
      { op: 'dep', k: 'stone', x: 114, z: z - 11, r: 5.5 },
      { op: 'dep', k: 'iron', x: 114, z: z + 11, r: 4.5 },
    ]),
    { op: 'road', pts: [[51, 6], [64, 28], [72, 40], [72, 46], [72, 72], [72, 98], [72, 111], [72, 127], [72, 141]], wob: 0.35 },
    { op: 'clear', x: 72, z: 100, r: 24 },
    { op: 'clear', x: 72, z: 46, r: 22 },
    ...midOps,
  ];
}

// Gemeinsamer Abschluss nach direkter Höhen-/Bodenänderung auf einer World-Instanz: Nav & Höhen abgleichen.
function syncWorld(w, x0, z0, x1, z1) {
  const N = w.N;
  const C = N + 1;
  const ax = clamp(Math.floor(x0), 0, N - 1);
  const az = clamp(Math.floor(z0), 0, N - 1);
  const bx = clamp(Math.ceil(x1), 0, N - 1);
  const bz = clamp(Math.ceil(z1), 0, N - 1);
  if (w.map?.h && w.map.h !== w.h && w.map.h.length === w.h.length) {
    for (let z = az; z <= Math.min(N, bz + 1); z++) {
      for (let x = ax; x <= Math.min(N, bx + 1); x++) {
        const o = z * C + x;
        w.map.h[o] = w.h[o];
      }
    }
  }
  if (w.nav) {
    for (let z = az; z <= bz; z++) {
      for (let x = ax; x <= bx; x++) {
        const i = z * N + x;
        w.nav.initTile(i);
        w.nav.refresh(i);
      }
    }
    w.nav.touch?.();
    w.nav.update?.();
  }
}

const applySculpt = kind => w => {
  const box = sculptFieldMap(w, kind);
  if (box) syncWorld(w, ...box);
};

export const FIELD_MAPS = {
  ford: {
    id: 'ford',
    n: 'Die Furt von Lodenried',
    kurz: 'Lodenried',
    sub: 'Flussübergang mit drei Furten',
    detail: 'Drei Furten im Talboden',
    tipp: 'Die Reiterei muss durch die Furt Schritt gehen. Stelle Spieße ans Ufer und decke beide Außenbahnen.',
    ortMitte: 'Furt',
    ortNord: 'Fährhof',
    ortSued: 'Lodenried',
    map: FORD_MAP,
    eigenschaften: {
      offen: false, engpass: true, moor: false, wald: false, eis: false, hoehe: false,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [44, 86, 100, 114],
      aufstellungNord: [44, 30, 100, 56],
      flankenX: [46, 98],
      mitteZiel: { x: 72, z: 72, n: 'Furt' },
      nordZiel: { x: 72, z: 46, n: 'Fährhof' },
      suedZiel: { x: 72, z: 127, n: 'Lodenried' },
    },
    ambushZones: [
      { x: 30, z: 88, r: 8, n: 'Ufergehölz West' },
      { x: 114, z: 58, r: 8, n: 'Ufergehölz Ost' },
    ],
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
  plain: {
    id: 'plain',
    n: 'Hohenfeld',
    kurz: 'Hohenfeld',
    sub: 'Offenes Feld mit zwei Höhenschultern',
    detail: 'Offener Höhenrücken',
    tipp: 'Beide Schultern tragen weit, doch die Flanken liegen offen. Halte eine Reserve gegen Reiterstöße.',
    ortMitte: 'Höhe',
    ortNord: 'Wachhof',
    ortSued: 'Lodenried',
    map: PLAIN_MAP,
    eigenschaften: {
      offen: true, engpass: false, moor: false, wald: false, eis: false, hoehe: true,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [44, 86, 100, 114],
      aufstellungNord: [44, 30, 100, 56],
      flankenX: [42, 102],
      mitteZiel: { x: 72, z: 72, n: 'Höhe' },
      nordZiel: { x: 72, z: 46, n: 'Wachhof' },
      suedZiel: { x: 72, z: 127, n: 'Lodenried' },
    },
    ambushZones: [
      { x: 25, z: 64, r: 6, n: 'Westhain' },
      { x: 119, z: 80, r: 6, n: 'Osthain' },
    ],
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
  pass: {
    id: 'pass',
    n: 'Hohlweg am Rabenstein',
    kurz: 'Rabenstein',
    sub: 'Felsengpass mit Schützenabsätzen',
    detail: 'Steile Felsflanken, breite Talsohle',
    tipp: 'Halte die Talsohle mit Spießen und nutze die schmalen Höhenpfade links und rechts für deine Schützen.',
    ortMitte: 'Passwacht',
    ortNord: 'Wachturm',
    ortSued: 'Taldorf',
    map: {
      gen: {
        name: 'Hohlweg am Rabenstein',
        template: 'gebirge',
        fieldSculpt: 'pass',
        size: 144,
        seed: 1281,
        season: 2,
        players: 2,
        sites: 0,
        camps: 0,
        wild: 0,
        woods: 0.35,
        only: true,
        drop: ['ridges', 'rivers', 'brooks', 'lakes'],
        ops: baseOps([
          { op: 'site', x: 72, z: 46, name: 'Wachturm', good: 'stone', n: 8 },
          { op: 'site', x: 72, z: 127, name: 'Taldorf', good: 'wheat', n: 8 },
          { op: 'clear', x: 72, z: 72, r: 22 },
          { op: 'prop', k: 'boulder', x: 42, z: 66, s: 1.3 },
          { op: 'prop', k: 'boulder', x: 102, z: 78, s: 1.2 },
          { op: 'forest', x: 24, z: 42, r: 10, k: ['spruce', 'larch'] },
          { op: 'forest', x: 120, z: 102, r: 10, k: ['spruce', 'pine'] },
        ]),
      },
    },
    sculpt: applySculpt('pass'),
    eigenschaften: {
      offen: false, engpass: true, moor: false, wald: false, eis: false, hoehe: true,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [46, 86, 98, 114],
      aufstellungNord: [46, 30, 98, 56],
      flankenX: [49, 95],
      mitteZiel: { x: 72, z: 72, n: 'Passwacht' },
      nordZiel: { x: 72, z: 46, n: 'Wachturm' },
      suedZiel: { x: 72, z: 127, n: 'Taldorf' },
    },
    ambushZones: [
      { x: 48, z: 72, r: 6, n: 'Westabsatz' },
      { x: 96, z: 72, r: 6, n: 'Ostabsatz' },
    ],
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
  ridge: {
    id: 'ridge',
    n: 'Höhenrücken von Kammwacht',
    kurz: 'Kammwacht',
    sub: 'Langer Kamm quer über das Feld',
    detail: 'Höhenkamm mit zwei Waldflanken',
    tipp: 'Wer zuerst den Kamm besetzt, zwingt den Gegner bergauf. Über die bewaldeten Außenpfade lässt er sich umgehen.',
    ortMitte: 'Kammstein',
    ortNord: 'Nordhof',
    ortSued: 'Südhof',
    map: {
      gen: {
        name: 'Höhenrücken von Kammwacht',
        template: 'flach',
        fieldSculpt: 'ridge',
        size: 144,
        seed: 1283,
        season: 1,
        players: 2,
        sites: 0,
        camps: 0,
        wild: 0,
        woods: 0.28,
        only: true,
        drop: ['rivers', 'brooks', 'lakes', 'marshes'],
        ops: baseOps([
          { op: 'site', x: 72, z: 46, name: 'Nordhof', good: 'wood', n: 8 },
          { op: 'site', x: 72, z: 127, name: 'Südhof', good: 'wheat', n: 8 },
          { op: 'clear', x: 72, z: 72, r: 30 },
          { op: 'forest', x: 28, z: 72, r: 9, k: ['beech', 'oak'] },
          { x: 116, z: 72, op: 'forest', r: 9, k: ['beech', 'birch'] },
          { op: 'prop', k: 'findling', x: 72, z: 72, s: 1.0 },
        ]),
      },
    },
    sculpt: applySculpt('ridge'),
    eigenschaften: {
      offen: true, engpass: false, moor: false, wald: false, eis: false, hoehe: true,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [42, 86, 102, 114],
      aufstellungNord: [42, 30, 102, 56],
      flankenX: [34, 110],
      mitteZiel: { x: 72, z: 72, n: 'Kammstein' },
      nordZiel: { x: 72, z: 46, n: 'Nordhof' },
      suedZiel: { x: 72, z: 127, n: 'Südhof' },
    },
    ambushZones: [
      { x: 28, z: 72, r: 9, n: 'Westwald' },
      { x: 116, z: 72, r: 9, n: 'Ostwald' },
    ],
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
  causeway: {
    id: 'causeway',
    n: 'Moordamm im Bruch',
    kurz: 'Moordamm',
    sub: 'Fester Erddamm zwischen weiten Sümpfen',
    detail: 'Schmaler Damm, Erlenbruch und Moorinseln',
    tipp: 'Auf dem Damm entscheidet geschlossenes Fußvolk. Das Moor bremst jeden Umgehungsversuch empfindlich ab.',
    ortMitte: 'Zollbrücke',
    ortNord: 'Bruchhof',
    ortSued: 'Dammhof',
    map: {
      gen: {
        name: 'Moordamm im Bruch',
        template: 'moor',
        fieldSculpt: 'causeway',
        size: 144,
        seed: 1285,
        season: 2,
        players: 2,
        sites: 0,
        camps: 0,
        wild: 0,
        woods: 0.3,
        only: true,
        drop: ['lakes', 'brooks'],
        ops: baseOps([
          { op: 'site', x: 72, z: 46, name: 'Bruchhof', good: 'pitch', n: 8 },
          { op: 'site', x: 72, z: 127, name: 'Dammhof', good: 'wood', n: 8 },
          { op: 'clear', x: 72, z: 72, r: 12 },
          { op: 'ter', k: 'marsh', x: 46, z: 72, r: 14 },
          { op: 'ter', k: 'marsh', x: 98, z: 72, r: 14 },
          { op: 'forest', x: 40, z: 72, r: 5, k: ['birch', 'oak'] },
          { op: 'forest', x: 104, z: 72, r: 5, k: ['birch', 'spruce'] },
          { op: 'forest', x: 24, z: 54, r: 8, k: ['pine', 'birch'] },
          { op: 'forest', x: 120, z: 90, r: 8, k: ['pine', 'birch'] },
        ]),
      },
    },
    sculpt: applySculpt('causeway'),
    eigenschaften: {
      offen: false, engpass: true, moor: true, wald: false, eis: false, hoehe: false,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [44, 88, 100, 114],
      aufstellungNord: [44, 30, 100, 56],
      flankenX: [40, 104],
      mitteZiel: { x: 72, z: 72, n: 'Zollbrücke' },
      nordZiel: { x: 72, z: 46, n: 'Bruchhof' },
      suedZiel: { x: 72, z: 127, n: 'Dammhof' },
    },
    ambushZones: [
      { x: 40, z: 72, r: 6, n: 'Moorinsel West' },
      { x: 104, z: 72, r: 6, n: 'Moorinsel Ost' },
    ],
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
  clearing: {
    id: 'clearing',
    n: 'Waldschneise am Köhlerforst',
    kurz: 'Köhlerforst',
    sub: 'Offene Schneise im tiefen Forst',
    detail: 'Dichter Wald mit vier Hinterhaltzonen',
    tipp: 'Lass keine Flanke unaufgeklärt: In den Waldtaschen entlang der Schneise verschwinden ganze Fähnlein.',
    ortMitte: 'Köhlerplatz',
    ortNord: 'Forsthof',
    ortSued: 'Meilerhof',
    map: {
      gen: {
        name: 'Waldschneise am Köhlerforst',
        template: 'wald',
        fieldSculpt: 'clearing',
        size: 144,
        seed: 1287,
        season: 2,
        players: 2,
        sites: 0,
        camps: 0,
        wild: 0,
        woods: 0.72,
        only: true,
        drop: ['rivers', 'brooks', 'lakes'],
        ops: baseOps([
          { op: 'site', x: 72, z: 46, name: 'Forsthof', good: 'wood', n: 8 },
          { op: 'site', x: 72, z: 127, name: 'Meilerhof', good: 'pitch', n: 8 },
          { op: 'clear', x: 72, z: 72, r: 18 },
          { op: 'forest', x: 44, z: 62, r: 10, k: ['beech', 'oak', 'spruce'], d: 0.95 },
          { op: 'forest', x: 100, z: 62, r: 10, k: ['beech', 'pine', 'spruce'], d: 0.95 },
          { op: 'forest', x: 44, z: 82, r: 10, k: ['oak', 'spruce', 'beech'], d: 0.95 },
          { op: 'forest', x: 100, z: 82, r: 10, k: ['spruce', 'beech', 'larch'], d: 0.95 },
        ]),
      },
    },
    sculpt: applySculpt('clearing'),
    eigenschaften: {
      offen: false, engpass: false, moor: false, wald: true, eis: false, hoehe: true,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [44, 86, 100, 114],
      aufstellungNord: [44, 30, 100, 56],
      flankenX: [44, 100],
      mitteZiel: { x: 72, z: 72, n: 'Köhlerplatz' },
      nordZiel: { x: 72, z: 46, n: 'Forsthof' },
      suedZiel: { x: 72, z: 127, n: 'Meilerhof' },
    },
    ambushZones: CLEARING_ZONES,
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
  frozen: {
    id: 'frozen',
    n: 'Gefrorener See am Firnweiher',
    kurz: 'Firnweiher',
    sub: 'Zugefrorener Wintersee ohne Deckung',
    detail: 'Tragende Eisfläche im Winter',
    tipp: 'Auf dem blanken See gibt es weder Deckung noch Hindernisse. Reiterei und breite Linien dominieren die Eisfläche.',
    ortMitte: 'Fischerinsel',
    ortNord: 'Nordufer',
    ortSued: 'Südufer',
    eisZone: FROZEN_EIS_ZONE,
    map: {
      gen: {
        name: 'Gefrorener See am Firnweiher',
        template: 'flach',
        fieldSculpt: 'frozen',
        size: 144,
        seed: 1289,
        season: 3,
        players: 2,
        sites: 0,
        camps: 0,
        wild: 0,
        woods: 0.32,
        only: true,
        drop: ['rivers', 'brooks'],
        ops: baseOps([
          { op: 'site', x: 72, z: 46, name: 'Nordufer', good: 'wood', n: 8 },
          { op: 'site', x: 72, z: 127, name: 'Südufer', good: 'wheat', n: 8 },
          { op: 'clear', x: 72, z: 72, r: 34 },
          { op: 'forest', x: 26, z: 50, r: 10, k: ['spruce', 'larch'] },
          { op: 'forest', x: 118, z: 50, r: 10, k: ['spruce', 'pine'] },
          { op: 'forest', x: 26, z: 96, r: 10, k: ['spruce', 'pine'] },
          { op: 'forest', x: 118, z: 96, r: 10, k: ['spruce', 'larch'] },
          { op: 'prop', k: 'boulder', x: 72, z: 72, s: 0.85 },
        ]),
      },
    },
    sculpt: applySculpt('frozen'),
    eigenschaften: {
      offen: true, engpass: false, moor: false, wald: false, eis: true, hoehe: false,
      linieZ: 72, nordZ: 46, suedZ: 127,
      aufstellungSued: [42, 86, 102, 114],
      aufstellungNord: [42, 30, 102, 56],
      flankenX: [40, 104],
      mitteZiel: { x: 72, z: 72, n: 'Fischerinsel' },
      nordZiel: { x: 72, z: 46, n: 'Nordufer' },
      suedZiel: { x: 72, z: 127, n: 'Südufer' },
    },
    ambushZones: [
      { x: 26, z: 96, r: 9, n: 'Südwest-Fichten' },
      { x: 118, z: 50, r: 9, n: 'Nordost-Fichten' },
    ],
    trossPlatz: [{ x: 72, z: 119 }, { x: 72, z: 21 }],
  },
};

export const FIELD_WEATHER_IDS = ['klar', 'regen', 'sturm', 'nebel', 'schnee'];
export const FIELD_WEATHER = {
  klar: {
    id: 'klar',
    n: 'Klar',
    kurz: 'Klar',
    d: 'Trockener Boden und weite Sicht.',
    rain: 0,
    wx: { k: 'clear', str: 0 },
    sichtFaktor: 1,
    bogenReichweiteFaktor: 1,
    feuerFaktor: 1,
    tempoFaktor: 1,
    muedeFaktor: 1,
  },
  regen: {
    id: 'regen',
    n: 'Regen',
    kurz: 'Regen',
    d: 'Nasse Sehnen und schwerer Boden. Bögen tragen kürzer, Feuer erlischt rascher.',
    rain: 0.65,
    wx: { k: 'rain', str: 0.65 },
    sichtFaktor: 0.9,
    bogenReichweiteFaktor: 0.82,
    feuerFaktor: 0.45,
    tempoFaktor: 0.96,
    muedeFaktor: 1.06,
  },
  sturm: {
    id: 'sturm',
    n: 'Sturm',
    kurz: 'Sturm',
    d: 'Peitschender Regen und Böen. Fernbeschuss verliert Weite, Pechfeuer brennen kaum.',
    rain: 0.9,
    wx: { k: 'storm', str: 0.9 },
    sichtFaktor: 0.85,
    bogenReichweiteFaktor: 0.72,
    feuerFaktor: 0.25,
    tempoFaktor: 0.92,
    muedeFaktor: 1.12,
  },
  nebel: {
    id: 'nebel',
    n: 'Nebel',
    kurz: 'Nebel',
    d: 'Dichter Nebel schluckt die Weite. Feindliche Fähnlein werden erst spät sichtbar.',
    rain: 0.1,
    wx: { k: 'fog', str: 0.85 },
    sichtFaktor: 0.52,
    bogenReichweiteFaktor: 0.92,
    feuerFaktor: 0.85,
    tempoFaktor: 1,
    muedeFaktor: 1,
  },
  schnee: {
    id: 'schnee',
    n: 'Schneetreiben',
    kurz: 'Schnee',
    d: 'Winterliche Schneedecke. Märsche gehen schwerer und ermüden schneller.',
    rain: 0.35,
    season: 3,
    wx: { k: 'snow', str: 0.7 },
    sichtFaktor: 0.82,
    bogenReichweiteFaktor: 0.9,
    feuerFaktor: 0.65,
    tempoFaktor: 0.92,
    muedeFaktor: 1.18,
  },
};

export const FIELD_DAYTIME_IDS = ['morgen', 'mittag', 'abend', 'nacht'];
export const FIELD_DAYTIME = {
  morgen: { id: 'morgen', n: 'Morgengrauen', hour: 6.5, sichtFaktor: 0.88 },
  mittag: { id: 'mittag', n: 'Mittag', hour: 12.5, sichtFaktor: 1 },
  abend: { id: 'abend', n: 'Abendrot', hour: 18.2, sichtFaktor: 0.9 },
  nacht: { id: 'nacht', n: 'Nacht', hour: 22.5, sichtFaktor: 0.7 },
};

export function getFieldMap(id) {
  return FIELD_MAPS[id] || FIELD_MAPS.ford;
}

// Wendet die kartenabhängige Nachformung deterministisch nach generate() / World-Aufbau an.
export function applyFieldTerrain(w, battlefield = w?.mission?.battlefield) {
  const def = FIELD_MAPS[battlefield];
  if (!def || typeof def.sculpt !== 'function' || !w) return false;
  def.sculpt(w);
  return true;
}

// Setzt Wetter und Tageszeit fest in w.flags.wx, w.opt.rain und w.opt.hour.
export function applyFieldWeather(w, weatherId = 'klar', daytimeId = 'mittag') {
  if (!w) return;
  const weather = FIELD_WEATHER[weatherId] || FIELD_WEATHER.klar;
  const daytime = FIELD_DAYTIME[daytimeId] || FIELD_DAYTIME.mittag;
  w.flags ||= {};
  w.opt ||= {};
  w.flags.wx = {
    k: weather.wx.k,
    a: weather.wx.str,
    amt: weather.wx.str,
    want: weather.wx.k,
    n: 1e9,
    lock: 1,
  };
  w.flags.fieldWeather = weather.id;
  w.flags.fieldDaytime = daytime.id;
  w.opt.rain = weather.rain;
  w.opt.hour = daytime.hour;
  if (weather.season !== undefined && w.map) {
    w.map.season = weather.season;
  }
}

export function fieldSightRange(w, base = 36) {
  const weather = FIELD_WEATHER[w?.flags?.fieldWeather] || FIELD_WEATHER.klar;
  const daytime = FIELD_DAYTIME[w?.flags?.fieldDaytime] || FIELD_DAYTIME.mittag;
  return base * weather.sichtFaktor * daytime.sichtFaktor;
}

export function istAufEis(w, x, z) {
  if (w?.mission?.battlefield !== 'frozen') return false;
  const ez = FIELD_MAPS.frozen.eisZone;
  if (!ez) return false;
  if (Math.hypot((x - ez.x) / ez.rx, (z - ez.z) / ez.rz) > 1.0) return false;
  return Math.hypot(x - ez.x, z - ez.z) > 3.6;
}

export function hangGrad(w, x, z, ux, uz, dist = 1.2) {
  if (!w?.hAt) return 0;
  const len = Math.hypot(ux, uz);
  if (len < 1e-4) return 0;
  const maxC = w.N ? w.N - 1.01 : 1000;
  const ax = clamp(x + (ux / len) * dist, 1, maxC);
  const az = clamp(z + (uz / len) * dist, 1, maxC);
  const actual = Math.hypot(ax - x, az - z);
  if (actual < 0.1) return 0;
  return (w.hAt(ax, az) - w.hAt(x, z)) / actual;
}
