// Eigener Armee-Aufbau für die Feldschlacht: Budgets, Truppengruppen, Vorlagen und Bewertung.
import { UNITS } from './units.js';

export const ARMY_BUDGETS = { 120: 4200, 240: 8400, 400: 14000, 600: 21000 };
export const ARMY_SIZE_LABELS = { 120: 'Vorhut (120)', 240: 'Aufgebot (240)', 400: 'Heerbann (400)', 600: 'Heerzug (600)' };

export const BUILDER_ROLES = ['vorn', 'reserve', 'fluegelL', 'fluegelR', 'schuetzen'];
export const BUILDER_ROLE_LABELS = {
  vorn: 'Vordertreffen',
  reserve: 'Reserve',
  fluegelL: 'Linker Flügel',
  fluegelR: 'Rechter Flügel',
  schuetzen: 'Schützenlinie',
};

const FALLBACK_PREIS = { halberdier: 22, pavisier: 20, lightcav: 38 };
const FALLBACK_NAME = {
  halberdier: 'Hellebardier',
  pavisier: 'Pavesenschütze',
  lightcav: 'Leichte Reiter',
};
export function feldPreis(typ) {
  if (Object.hasOwn(UNITS, typ) && UNITS[typ].gold > 0) return UNITS[typ].gold;
  return FALLBACK_PREIS[typ] ?? 20;
}

export function feldEinheitName(typ) {
  if (Object.hasOwn(UNITS, typ) && UNITS[typ].n) return UNITS[typ].n;
  return FALLBACK_NAME[typ] ?? typ;
}

export function feldEinheitBild(typ) {
  return typ;
}

export const BUILDER_GROUP_LABELS = {
  linie: 'Linie',
  fern: 'Fernkampf',
  reiter: 'Reiterei',
  rueckhalt: 'Rückhalt',
};

const eintrag = (typ, schritt, rolle, kurz) => ({
  typ,
  n: feldEinheitName(typ),
  kurz: kurz || feldEinheitName(typ),
  schritt,
  preis: feldPreis(typ),
  rolle,
});

export const BUILDER_UNITS = {
  linie: [
    eintrag('pikeman', 6, 'vorn', 'Langspieß'),
    eintrag('halberdier', 6, 'vorn', 'Hellebarde'),
    eintrag('spearman', 8, 'vorn', 'Spießknecht'),
    eintrag('swordsman', 4, 'reserve', 'Schwertknecht'),
    eintrag('maceman', 6, 'reserve', 'Kolben'),
    eintrag('axeman', 4, 'reserve', 'Axtkämpfer'),
  ],
  fern: [
    eintrag('pavisier', 6, 'schuetzen', 'Pavese'),
    eintrag('xbowman', 6, 'schuetzen', 'Armbrust'),
    eintrag('archer', 8, 'schuetzen', 'Bogen'),
    eintrag('ranger', 4, 'fluegelL', 'Waldschütze'),
    eintrag('javelin', 4, 'fluegelR', 'Speerwerfer'),
  ],
  reiter: [
    eintrag('knight', 4, 'fluegelL', 'Ritter'),
    eintrag('lightcav', 4, 'fluegelR', 'Leichte Reiter'),
  ],
  rueckhalt: [
    eintrag('banner', 1, 'reserve', 'Banner'),
    eintrag('medic', 1, 'reserve', 'Feldscher'),
    eintrag('monk', 2, 'reserve', 'Klosterbruder'),
    eintrag('firebug', 2, 'schuetzen', 'Brandwerfer'),
  ],
};

// Rechnet Anteile proportional auf EXAKT `size` Köpfe um (und ersetzt Ritter bei Danzig).
function baueAusAnteilen(size, anteile, partei = null) {
  const bereinigt = anteile.map(a => {
    if (partei === 'danzig' && a.typ === 'knight') {
      return { ...a, typ: a.rolle === 'fluegelL' ? 'halberdier' : 'axeman' };
    }
    return { ...a };
  });
  // Gleichartige Einträge nach Rolle + Typ nicht unnötig doppeln, wenn umgewandelt
  const budget = ARMY_BUDGETS[size] ?? Math.round(size * 35);
  const summe = bereinigt.reduce((s, a) => s + (a.fest ? 0 : a.w), 0) || 1;
  const festK = bereinigt.filter(e => e.fest).reduce((s, e) => s + e.fest, 0);
  const flexSoll = Math.max(0, size - festK);

  // Größtes-Rest-Verfahren (Hamilton) für exakt `size` Köpfe
  const liste = bereinigt.map(a => {
    if (a.fest) return { typ: a.typ, n: a.fest, rolle: a.rolle, fest: true, rem: 0, w: 0 };
    const exact = (flexSoll * a.w) / summe;
    const base = Math.floor(exact);
    return { typ: a.typ, n: base, rolle: a.rolle, fest: false, rem: exact - base, w: a.w };
  });
  let rest = size - koepfeVonListe(liste);
  const nachRest = liste.filter(e => !e.fest).sort((a, b) => b.rem - a.rem || b.w - a.w);
  for (let i = 0; i < rest && nachRest.length; i++) nachRest[i % nachRest.length].n += 1;

  // Sicherheitsnetz gegen eventuelle Budgetspitzen (tauscht teure Posten gegen Speerknechte, Kopfzahl bleibt exakt!)
  let guard = 0;
  while (kostenVonListe(liste) > budget && guard++ < size) {
    const teuer = liste.filter(e => !e.fest && e.n > 1 && feldPreis(e.typ) > feldPreis('spearman'))
      .sort((a, b) => feldPreis(b.typ) - feldPreis(a.typ))[0];
    if (!teuer) break;
    teuer.n -= 1;
    const billig = liste.find(e => !e.fest && e.typ === 'spearman');
    if (billig) billig.n += 1;
    else liste.push({ typ: 'spearman', n: 1, rolle: 'vorn', fest: false, rem: 0, w: 0 });
  }

  return liste.filter(e => e.n > 0).map(({ typ, n, rolle }) => ({ typ, n, rolle }));
}

export const PARTEI_HEER_NAMEN = {
  orden: 'Ordensheer',
  prussen: 'Prußen-Aufgebot',
  litauen: 'Litauisches Reiterheer',
  polen: 'Polnisches Aufgebot',
  danzig: 'Danziger Söldnerheer',
};

const PARTEI_PLAENE = {
  orden: [
    { typ: 'pikeman', w: 0.24, rolle: 'vorn' },
    { typ: 'halberdier', w: 0.14, rolle: 'vorn' },
    { typ: 'swordsman', w: 0.10, rolle: 'reserve' },
    { typ: 'xbowman', w: 0.24, rolle: 'schuetzen' },
    { typ: 'knight', w: 0.10, rolle: 'fluegelL' },
    { typ: 'knight', w: 0.08, rolle: 'fluegelR' },
    { typ: 'monk', w: 0.04, rolle: 'reserve' },
    { typ: 'banner', fest: 1, rolle: 'reserve' },
  ],
  prussen: [
    { typ: 'spearman', w: 0.34, rolle: 'vorn' },
    { typ: 'maceman', w: 0.16, rolle: 'reserve' },
    { typ: 'archer', w: 0.24, rolle: 'schuetzen' },
    { typ: 'javelin', w: 0.06, rolle: 'fluegelL' },
    { typ: 'ranger', w: 0.05, rolle: 'fluegelR' },
    { typ: 'lightcav', w: 0.12, rolle: 'fluegelL' },
    { typ: 'banner', fest: 1, rolle: 'reserve' },
  ],
  litauen: [
    { typ: 'spearman', w: 0.28, rolle: 'vorn' },
    { typ: 'archer', w: 0.22, rolle: 'schuetzen' },
    { typ: 'lightcav', w: 0.18, rolle: 'fluegelL' },
    { typ: 'lightcav', w: 0.16, rolle: 'fluegelR' },
    { typ: 'knight', w: 0.06, rolle: 'reserve' },
    { typ: 'javelin', w: 0.05, rolle: 'fluegelR' },
    { typ: 'banner', fest: 1, rolle: 'reserve' },
  ],
  polen: [
    { typ: 'halberdier', w: 0.22, rolle: 'vorn' },
    { typ: 'spearman', w: 0.22, rolle: 'vorn' },
    { typ: 'archer', w: 0.24, rolle: 'schuetzen' },
    { typ: 'xbowman', w: 0.10, rolle: 'schuetzen' },
    { typ: 'knight', w: 0.09, rolle: 'fluegelL' },
    { typ: 'knight', w: 0.09, rolle: 'fluegelR' },
    { typ: 'banner', fest: 1, rolle: 'reserve' },
  ],
  danzig: [
    { typ: 'spearman', w: 0.20, rolle: 'vorn' },
    { typ: 'halberdier', w: 0.12, rolle: 'vorn' },
    { typ: 'pavisier', w: 0.26, rolle: 'schuetzen' },
    { typ: 'xbowman', w: 0.22, rolle: 'schuetzen' },
    { typ: 'maceman', w: 0.10, rolle: 'reserve' },
    { typ: 'lightcav', w: 0.06, rolle: 'fluegelR' },
    { typ: 'banner', fest: 1, rolle: 'reserve' },
  ],
};

export const ARMY_TEMPLATES = [
  {
    id: 'ausgewogen',
    n: 'Ausgewogenes Heer',
    kurz: 'Linie, Schützen & Reiter',
    d: 'Spießmitte, Schützen dahinter und Reiter auf beiden Flügeln.',
    baue: (size, partei) => baueAusAnteilen(size, [
      { typ: 'pikeman', w: 0.20, rolle: 'vorn' },
      { typ: 'spearman', w: 0.18, rolle: 'vorn' },
      { typ: 'swordsman', w: 0.10, rolle: 'reserve' },
      { typ: 'archer', w: 0.22, rolle: 'schuetzen' },
      { typ: 'xbowman', w: 0.14, rolle: 'schuetzen' },
      { typ: 'knight', w: 0.08, rolle: 'fluegelL' },
      { typ: 'lightcav', w: 0.07, rolle: 'fluegelR' },
      { typ: 'banner', fest: 1, rolle: 'reserve' },
    ], partei),
  },
  {
    id: 'spiesswall',
    n: 'Eiserner Spießwall',
    kurz: 'Bricht jeden Reitersturm',
    d: 'Dichte Piken, Hellebarden und Schwerter — unerschütterlich in der Mitte.',
    baue: (size, partei) => baueAusAnteilen(size, [
      { typ: 'pikeman', w: 0.34, rolle: 'vorn' },
      { typ: 'halberdier', w: 0.24, rolle: 'vorn' },
      { typ: 'spearman', w: 0.16, rolle: 'reserve' },
      { typ: 'xbowman', w: 0.14, rolle: 'schuetzen' },
      { typ: 'archer', w: 0.09, rolle: 'schuetzen' },
      { typ: 'banner', fest: 1, rolle: 'reserve' },
    ], partei),
  },
  {
    id: 'pavesen',
    n: 'Schützen & Pavesen',
    kurz: 'Feuerkraft aus Deckung',
    d: 'Starke Armbrust- und Pavesenlinie hinter einem festen Spießschirm.',
    baue: (size, partei) => baueAusAnteilen(size, [
      { typ: 'pavisier', w: 0.30, rolle: 'schuetzen' },
      { typ: 'xbowman', w: 0.24, rolle: 'schuetzen' },
      { typ: 'archer', w: 0.12, rolle: 'schuetzen' },
      { typ: 'spearman', w: 0.22, rolle: 'vorn' },
      { typ: 'halberdier', w: 0.09, rolle: 'reserve' },
      { typ: 'banner', fest: 1, rolle: 'reserve' },
    ], partei),
  },
  {
    id: 'fluegelsturm',
    n: 'Reiter- & Flügelsturm',
    kurz: 'Wuchtiger Zangenangriff',
    d: 'Schwere Ritter und flinke Wurfspeer-Reiter zum schnellen Überflügeln.',
    baue: (size, partei) => baueAusAnteilen(size, [
      { typ: 'knight', w: 0.16, rolle: 'fluegelL' },
      { typ: 'knight', w: 0.12, rolle: 'fluegelR' },
      { typ: 'lightcav', w: 0.14, rolle: 'fluegelR' },
      { typ: 'maceman', w: 0.20, rolle: 'reserve' },
      { typ: 'spearman', w: 0.24, rolle: 'vorn' },
      { typ: 'archer', w: 0.12, rolle: 'schuetzen' },
      { typ: 'banner', fest: 1, rolle: 'reserve' },
    ], partei),
  },
  {
    id: 'hinterhalt',
    n: 'Schneller Waldhaufen',
    kurz: 'Flink in Forst & Moor',
    d: 'Waldschützen, Äxte und leichte Reiter für Überfälle und unwegsames Gelände.',
    baue: (size, partei) => baueAusAnteilen(size, [
      { typ: 'spearman', w: 0.24, rolle: 'vorn' },
      { typ: 'archer', w: 0.22, rolle: 'schuetzen' },
      { typ: 'ranger', w: 0.08, rolle: 'fluegelL' },
      { typ: 'javelin', w: 0.08, rolle: 'fluegelR' },
      { typ: 'lightcav', w: 0.22, rolle: 'fluegelL' },
      { typ: 'maceman', w: 0.14, rolle: 'reserve' },
      { typ: 'banner', fest: 1, rolle: 'reserve' },
    ], partei),
  },
  {
    id: 'partei',
    n: 'Aufgebot des Banners',
    kurz: 'Typisches Partei-Heer',
    d: 'Folgt der überlieferten Bewaffnung des gewählten Banners.',
    baue: (size, partei) => {
      const plan = (partei && PARTEI_PLAENE[partei]) || [
        { typ: 'pikeman', w: 0.18, rolle: 'vorn' },
        { typ: 'halberdier', w: 0.14, rolle: 'vorn' },
        { typ: 'spearman', w: 0.18, rolle: 'vorn' },
        { typ: 'swordsman', w: 0.10, rolle: 'reserve' },
        { typ: 'archer', w: 0.20, rolle: 'schuetzen' },
        { typ: 'xbowman', w: 0.10, rolle: 'schuetzen' },
        { typ: 'knight', w: 0.08, rolle: 'fluegelL' },
        { typ: 'banner', fest: 1, rolle: 'reserve' },
      ];
      return baueAusAnteilen(size, plan, partei);
    },
  },
];

export function kostenVonListe(liste = []) {
  let sum = 0;
  for (const e of liste) sum += feldPreis(e.typ) * Math.max(0, e.n | 0);
  return sum;
}

export function koepfeVonListe(liste = []) {
  let sum = 0;
  for (const e of liste) sum += Math.max(0, e.n | 0);
  return sum;
}

const klemme = v => Math.max(0, Math.min(100, Math.round(v)));
const urteil = w => (w < 30 ? 'Schwach' : w < 58 ? 'Solide' : w < 82 ? 'Stark' : 'Überragend');

const W_DURCHBRUCH = { swordsman: 2.3, knight: 2.1, halberdier: 1.85, maceman: 1.8, axeman: 1.7, monk: 0.9, banner: 2.5 };
const W_REITERABWEHR = { pikeman: 2.2, halberdier: 1.9, spearman: 1.35, javelin: 0.7, banner: 1.2 };
const W_FERNKAMPF = { pavisier: 2.15, xbowman: 1.9, archer: 1.35, ranger: 1.75, javelin: 1.2, firebug: 1.1 };
const W_BEWEGLICHKEIT = { lightcav: 2.8, knight: 2.0, ranger: 1.5, javelin: 1.15, archer: 0.35, spearman: 0.25 };

export function bewerteHeer(liste = []) {
  const gesamt = koepfeVonListe(liste);
  if (!gesamt) {
    const leer = { wert: 0, urteil: 'Schwach' };
    return { durchbruch: { ...leer }, reiterabwehr: { ...leer }, fernkampf: { ...leer }, beweglichkeit: { ...leer } };
  }
  const summeMit = tab => {
    let s = 0;
    for (const e of liste) s += (tab[e.typ] || 0) * Math.max(0, e.n | 0);
    return s;
  };
  const d = klemme((summeMit(W_DURCHBRUCH) / gesamt) * 105);
  const r = klemme((summeMit(W_REITERABWEHR) / gesamt) * 102);
  const f = klemme((summeMit(W_FERNKAMPF) / gesamt) * 112);
  const b = klemme((summeMit(W_BEWEGLICHKEIT) / gesamt) * 108);
  return {
    durchbruch: { wert: d, urteil: urteil(d) },
    reiterabwehr: { wert: r, urteil: urteil(r) },
    fernkampf: { wert: f, urteil: urteil(f) },
    beweglichkeit: { wert: b, urteil: urteil(b) },
  };
}
