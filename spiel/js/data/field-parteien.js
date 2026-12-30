// Feldschlacht-Profile aller 10 Burgherren, der neutralen Wache und der 5 großen Parteien.
// Reine Daten + deterministischer Armee-Generator. Keine DOM-/Sim-Seiteneffekte.
import { LORDS } from './lords.js';
import { PARTEIEN } from './parteien.js';
import { LEITER } from './leiter.js';
import { UNITS } from './units.js';

export const ALL_FIELD_LORDS = [
  null,
  'meinloh',
  'zwiesel',
  'ortlieb',
  'hiltrud',
  'adelheid',
  'richenza',
  'volkmar',
  'gerwig',
  'eberwin',
  'irmhild',
];

export const FIELD_FACTIONS = ['orden', 'prussen', 'litauen', 'polen', 'danzig'];

// Ausweich-Zuordnung, solange neue Einheiten aus agy/feldwucht noch nicht in UNITS stehen.
const FALLBACK = {
  halberdier: 'pikeman',
  pavisier: 'xbowman',
  lightcav: 'javelin',
};

export const feldTyp = (id, unitsObj = UNITS) => (unitsObj?.[id] ? id : FALLBACK[id] || id);

// Datengetriebene Sonderregeln der 5 großen Parteien (gelesen von js/sim/field-doktrin.js).
export const FIELD_SPEZIAL = {
  orden: {
    ritterHp: 1.02,
    ritterMaxAnteil: 0.10,
    ritterSold: 0,
    heulbolzenScheu: 14,
    heulbolzenMut: 3,
    heulbolzenTempo: 0.85,
  },
  prussen: {
    moorWaldFrei: 1,
    hinterhaltSchaden: 1.42,
    bolzenEmpfindlich: 1.00,
    hauptmannMoralSchock: 16,
    schildtraegerHp: 1.44,
    keulenreiterSchaden: 1.40,
    speerWurfArmor: 1.40,
  },
  litauen: {
    scheinfluchtAbkling: 0.5,
    scheinfluchtMut: 1.0,
    scheinfluchtWeit: 14,
    flankenTempo: 1.12,
  },
  polen: {
    masseBonus: 1.00,
    ersterStossDauer: 240,
    ersterStossCharge: 1.22,
    ersterStossMoral: 8,
    ermuedungAb: 1800,
    ermuedungFaktor: 1.25,
  },
  danzig: {
    ohneRitter: 1,
    schiffskindSchaden: 1.08,
    schiffskindMutBoden: 55,
    schiffskindVerzoege: 1.5,
    kriegskasse: {
      kosten: 0,
      einmalig: 1,
      basisGroesse: 120,
      truppen: { halberdier: 3, pavisier: 2, axeman: 3 },
    },
  },
};

// Hilfsfunktion: zieht Metadaten sauber aus LORDS bzw. PARTEIEN/LEITER.
const lordMeta = (id, extra) => {
  const L = LORDS[id];
  return {
    id,
    art: 'lord',
    n: L.n,
    kurz: L.kurz,
    titel: L.titel,
    sex: L.sex,
    color: L.color,
    arms: L.arms,
    ...extra,
  };
};

const factionLeiter = {
  orden: 'winrich',
  prussen: 'herkus',
  litauen: 'kestutis',
  polen: 'jagiello',
  danzig: 'niederhof',
};

const factionMeta = (id, extra) => {
  const P = PARTEIEN[id];
  const leiterId = factionLeiter[id];
  const L = LEITER[leiterId];
  return {
    id,
    art: 'partei',
    n: P.n,
    kurz: P.kurz,
    titel: L.titel,
    leiter: leiterId,
    sex: 'm',
    color: P.farbe,
    arms: P.wappen,
    ...extra,
  };
};

export const FIELD_PROFILES = {
  // ---------- Neutrale Wache (null) ----------
  guard: {
    id: 'guard',
    art: 'wache',
    n: 'Landeswache',
    kurz: 'Wache',
    titel: 'Hauptmann',
    sex: 'm',
    color: 0,
    arms: { div: 'plain', a: '#4d6f8c', b: '#e9e6de', charge: '' },
    stil: 'Ausgewogene Linie',
    doktrin: 'ausgewogen',
    pionierStil: 'wall',
    staerken: ['Stabile Langspießer in der Mitte', 'Ausgeglichener Mix aus Schützen und Reitern'],
    schwaechen: ['Keine besondere Stoßspitze', 'Berechenbares Vorrücken auf der Straße'],
    taktik: 'Hält die Mitte mit Spießen und lässt die Schützen in ruhigem Tempo nachrücken.',
    mix: { pikeman: 30, swordsman: 18, archer: 16, xbowman: 16, knight: 14, banner: 2, medic: 1 },
    aufstellung: {
      reiheVorn: ['pikeman', 'swordsman'],
      reiheHinten: ['archer', 'xbowman'],
      flanken: ['knight'],
      veteranenRang: 0,
      schirmwaende: 1,
    },
    rolle: 'Allrounder',
    masseFaktor: 1.0,
  },

  // ---------- Alle 10 Burgherren ----------
  meinloh: lordMeta('meinloh', {
    stil: 'Ungestümer Rittersturm',
    doktrin: 'rittersturm',
    pionierStil: 'keine',
    staerken: ['Viele schwere Ritter für den frühen Anritt', 'Wuchtige Kolbenträger im Nachstoß'],
    schwaechen: ['Kaum Schützen zur Feuerunterstützung', 'Läuft ungeduldig in stehende Spieße'],
    taktik: 'Wirft seine Reiterei früh und ohne Umschweife nach vorn, um Ruhm und Lücken zu erzwingen.',
    mix: { knight: 28, lightcav: 8, maceman: 28, swordsman: 14, pikeman: 10, archer: 10, banner: 2 },
    aufstellung: {
      reiheVorn: ['maceman', 'pikeman'],
      reiheReserve: ['swordsman'],
      reiheHinten: ['archer'],
      flanken: ['knight', 'lightcav'],
      veteranenRang: 1,
      schirmwaende: 0,
    },
    rolle: 'Schockkavallerie',
    masseFaktor: 0.90,
  }),

  zwiesel: lordMeta('zwiesel', {
    stil: 'Zwei versetzte Flügel',
    doktrin: 'zwei_fluegel',
    pionierStil: 'hecke',
    staerken: ['Zwei getrennte Angriffskeile auf beiden Seiten', 'Hohe Zahl an Kolbenträgern und Bögen'],
    schwaechen: ['Die Brüder stimmen ihren Angriff selten ab', 'Mitte bleibt zwischen den Flügeln dünn'],
    taktik: 'Erst stößt der eine Flügel vor, dann fällt der zweite verzögert in die entblößte Seite.',
    mix: { maceman: 28, archer: 18, spearman: 18, axeman: 18, lightcav: 16, banner: 2 },
    aufstellung: {
      reiheVorn: ['maceman', 'spearman'],
      reiheReserve: ['axeman'],
      reiheHinten: ['archer'],
      flanken: ['lightcav'],
      lueckeMitte: true,
      veteranenRang: 0,
      schirmwaende: 0,
    },
    rolle: 'Zangenangriff',
    masseFaktor: 1.16,
  }),

  ortlieb: lordMeta('ortlieb', {
    stil: 'Söldner & Kalkül',
    doktrin: 'sparen_abloesen',
    pionierStil: 'graben',
    staerken: ['Viele zähe Söldner mit Axt und Speerwurf', 'Löst angeschlagene Fähnlein rechtzeitig ab'],
    schwaechen: ['Wenig schwere Platte in der ersten Reihe', 'Zögert bei verlustreichen Nahkämpfen'],
    taktik: 'Rechnet jeden Verlust gegen den Gewinn und zieht wankende Haufen früh hinter die Reserve zurück.',
    mix: { pavisier: 16, axeman: 24, halberdier: 12, javelin: 10, ranger: 8, lightcav: 12, maceman: 12, xbowman: 2, medic: 2, banner: 2 },
    aufstellung: {
      reiheVorn: ['axeman', 'halberdier'],
      reiheReserve: ['maceman'],
      reiheHinten: ['pavisier', 'xbowman', 'javelin', 'ranger'],
      flanken: ['lightcav'],
      veteranenRang: 0,
      schirmwaende: 1,
    },
    rolle: 'Söldnerheer',
    masseFaktor: 1.14,
  }),

  hiltrud: lordMeta('hiltrud', {
    stil: 'Waldflügel & Feuer',
    doktrin: 'wald_feuer',
    pionierStil: 'wald',
    staerken: ['Waldschützen und Äxte sind im Dickicht tödlich', 'Brandwerfer und Plänkler stören den Gegner'],
    schwaechen: ['Geringe Rüstung auf freiem Feld', 'Leicht durch geschlossene Ritter zu überrennen'],
    taktik: 'Drängt über die bewaldeten Flügel heran und deckt das Feld mit Pfeilen und Brandgeschossen ein.',
    mix: { ranger: 16, axeman: 26, maceman: 26, archer: 6, firebug: 4, lightcav: 20, banner: 2 },
    aufstellung: {
      reiheVorn: ['axeman', 'maceman'],
      reiheHinten: ['ranger', 'archer', 'firebug'],
      flanken: ['lightcav'],
      imWald: true,
      veteranenRang: 0,
      schirmwaende: 0,
    },
    rolle: 'Plänkler & Hinterhalt',
    masseFaktor: 1.36,
  }),

  adelheid: lordMeta('adelheid', {
    stil: 'Tiefe Volkshaufen',
    doktrin: 'tiefe_haufen',
    pionierStil: 'tross',
    staerken: ['Größtes Bauern- und Spießaufgebot der Burgherren', 'Feldschere und Klosterbrüder halten die Moral hoch'],
    schwaechen: ['Schwach gerüstete Massen leiden unter Flächen- und Fernkampf', 'Kaum schnelle Reiterei'],
    taktik: 'Marschiert in tiefen, eng geschlossenen Haufen an und erdrückt den Gegner durch schiere Zahl.',
    mix: { spearman: 20, militia: 10, halberdier: 22, maceman: 24, archer: 8, monk: 10, medic: 4, banner: 2 },
    aufstellung: {
      reiheVorn: ['spearman', 'militia', 'halberdier'],
      reiheReserve: ['monk', 'maceman'],
      reiheHinten: ['archer'],
      flanken: [],
      veteranenRang: 0,
      schirmwaende: 0,
    },
    rolle: 'Massenaufgebot',
    masseFaktor: 1.48,
  }),

  richenza: lordMeta('richenza', {
    stil: 'Bolzenmauer',
    doktrin: 'bolzenmauer',
    pionierStil: 'schirm',
    staerken: ['Vernichtender Armbrust- und Pavesenhagel', 'Langspießer und Hellebardiere schirmen die Linie ab'],
    schwaechen: ['Träge im offenen Manöver', 'Verwundbar, sobald schnelle Reiter durchbrechen'],
    taktik: 'Baut eine feste Schützenwand hinter Schirmwänden auf und zwingt den Feind in ihr Kreuzfeuer.',
    mix: { xbowman: 24, pavisier: 20, pikeman: 18, halberdier: 16, axeman: 10, lightcav: 8, medic: 2, banner: 2 },
    aufstellung: {
      reiheVorn: ['pikeman', 'halberdier'],
      reiheReserve: ['axeman'],
      reiheHinten: ['pavisier', 'xbowman'],
      flanken: ['lightcav'],
      veteranenRang: 1,
      schirmwaende: 3,
    },
    rolle: 'Feuerkraft',
    masseFaktor: 0.90,
  }),

  volkmar: lordMeta('volkmar', {
    stil: 'Geschlossener Gevierthaufen',
    doktrin: 'gevierthaufen',
    pionierStil: 'pfahl',
    staerken: ['Disziplinierter Block aus Hellebarden und Langspießen', 'Starke Armbrust-Unterstützung gegen Panzer'],
    schwaechen: ['Wenig beweglich gegen weite Umgehungen', 'Kaum leichte Flankentruppen'],
    taktik: 'Rückt im rechten Winkel als geschlossener Gevierthaufen vor und bricht weder Reihe noch Schritt.',
    mix: { pikeman: 26, halberdier: 20, xbowman: 24, pavisier: 12, swordsman: 12, knight: 4, banner: 2 },
    aufstellung: {
      reiheVorn: ['pikeman', 'halberdier'],
      reiheReserve: ['swordsman'],
      reiheHinten: ['xbowman', 'pavisier'],
      flanken: ['knight'],
      veteranenRang: 1,
      schirmwaende: 2,
    },
    rolle: 'Ordnungslinie',
    masseFaktor: 0.94,
  }),

  gerwig: lordMeta('gerwig', {
    stil: 'Schwerer Schlüsselpunkt',
    doktrin: 'schluesselpunkt',
    pionierStil: 'wall',
    staerken: ['Gepanzerte Schwertknechte und Hellebardiere', 'Zähes Halten zentraler Anhöhen und Engen'],
    schwaechen: ['Sehr langsamer Vormarsch', 'Anfällig gegen schnelle Fernkämpfer auf den Flanken'],
    taktik: 'Zieht im ruhigen Schritt direkt auf die Mitte der Schlachtlinie und weicht dort keinen Fuß breit.',
    mix: { swordsman: 32, halberdier: 20, pikeman: 16, pavisier: 14, maceman: 10, archer: 6, banner: 2 },
    aufstellung: {
      reiheVorn: ['swordsman', 'halberdier', 'pikeman'],
      reiheReserve: ['maceman'],
      reiheHinten: ['pavisier', 'archer'],
      flanken: [],
      veteranenRang: 1,
      schirmwaende: 2,
    },
    rolle: 'Schwere Infanterie',
    masseFaktor: 0.97,
  }),

  eberwin: lordMeta('eberwin', {
    stil: 'Nahkampf-Walze',
    doktrin: 'nahkampfwalze',
    pionierStil: 'graben',
    staerken: ['Brutale Kolben-, Axt- und Schwertkraft im Gedränge', 'Zerbricht schwere Rüstungen rasch'],
    schwaechen: ['Fast kein Fernkampf', 'Kann im offenen Feld lange beschossen werden'],
    taktik: 'Sucht ohne Zögern das direkte Handgemenge und walzt mit tiefen Schlägerreihen über die Front.',
    mix: { maceman: 30, swordsman: 22, axeman: 14, halberdier: 24, archer: 8, banner: 2 },
    aufstellung: {
      reiheVorn: ['maceman', 'axeman'],
      reiheReserve: ['swordsman', 'halberdier'],
      reiheHinten: ['archer'],
      flanken: [],
      veteranenRang: 1,
      schirmwaende: 0,
    },
    rolle: 'Brecher',
    masseFaktor: 1.14,
  }),

  irmhild: lordMeta('irmhild', {
    stil: 'Geduldige Defensive & Gegenstoß',
    doktrin: 'defensiv_konter',
    pionierStil: 'pfahl',
    staerken: ['Stark gepanzerte Linie mit vielen Armbrüsten', 'Hohe Ausdauer und späte Ritter-Reserve'],
    schwaechen: ['Lässt dem Angreifer anfangs die Initiative', 'Braucht Raum für den eigenen Gegenstoß'],
    taktik: 'Wartet ruhig ab, bis sich der Feind an Pavesen und Spießen abnutzt, und schlägt dann geschlossen zurück.',
    mix: { swordsman: 24, xbowman: 18, pavisier: 14, pikeman: 14, halberdier: 14, knight: 12, medic: 2, banner: 2 },
    aufstellung: {
      reiheVorn: ['swordsman', 'pikeman'],
      reiheReserve: ['halberdier'],
      reiheHinten: ['xbowman', 'pavisier'],
      flanken: ['knight'],
      veteranenRang: 2,
      schirmwaende: 2,
    },
    rolle: 'Konter-Meisterin',
    masseFaktor: 1.00,
  }),

  // ---------- Die 5 großen Parteien ----------
  orden: factionMeta('orden', {
    stil: 'Heulbolzen & Ritterbrüder',
    doktrin: 'orden',
    pionierStil: 'schirm',
    staerken: ['Heulbolzen der Armbrüste lassen feindliche Pferde scheuen', 'Ritterbrüder mit erhöhter Lebenskraft und Veteranenrang'],
    schwaechen: ['Kleineres Gesamtheer durch Elite-Struktur', 'Nur begrenzte Zahl an Ritterbrüdern'],
    taktik: 'Zermürbt Angreifer mit pfeifenden Bolzen hinter Setzschilden und schickt dann die Ritterbrüder zum Konter.',
    mix: { pikeman: 16, halberdier: 12, swordsman: 12, spearman: 16, pavisier: 12, xbowman: 12, knight: 10, medic: 2, monk: 4, banner: 2 },
    aufstellung: {
      reiheVorn: ['pikeman', 'halberdier', 'spearman'],
      reiheReserve: ['swordsman', 'monk'],
      reiheHinten: ['pavisier', 'xbowman'],
      flanken: ['knight'],
      veteranenRang: 0,
      schirmwaende: 3,
    },
    rolle: 'Ordenstruppen',
    masseFaktor: 0.85,
  }),

  prussen: factionMeta('prussen', {
    stil: 'Hinterhalt in Wald & Moor',
    doktrin: 'prussen',
    pionierStil: 'wald',
    staerken: ['Kein Tempomalus in Wald und Moor, +42 % Hinterhaltschaden', 'Zähe Schildträger (+44 % HP) und wuchtige Keulenreiter (+40 % Schaden)'],
    schwaechen: ['Empfindlich gegen gezielten Beschuss auf offenem Feld', 'Fällt der Hauptmann, trifft ein schwerer Moralschock'],
    taktik: 'Nutzt Bäume und Sumpf als Schnellstraße in Flanke und Rücken statt eines offenen Sturms.',
    mix: { spearman: 20, maceman: 26, axeman: 20, lightcav: 20, javelin: 8, ranger: 4, banner: 2 },
    aufstellung: {
      reiheVorn: ['spearman', 'maceman'],
      reiheReserve: ['axeman'],
      reiheHinten: ['javelin'],
      flanken: ['lightcav'],
      imWald: true,
      veteranenRang: 1,
      schirmwaende: 0,
    },
    rolle: 'Waldkrieger',
    masseFaktor: 1.38,
  }),

  litauen: factionMeta('litauen', {
    stil: 'Scheinflucht & Flankenritt',
    doktrin: 'litauen',
    pionierStil: 'flanke',
    staerken: ['Meister der aktiven Scheinflucht mit schnellen Reitern', 'Hohes Flankentempo und starke Bogen-Plänkler'],
    schwaechen: ['Leichtere Rüstungen als Orden oder Polen', 'Schwach im statischen Frontal-Gedränge'],
    taktik: 'Lockt Verfolger durch Scheinrückzüge aus der Ordnung und überflügelt weit außen herum.',
    mix: { lightcav: 22, knight: 10, halberdier: 8, spearman: 18, maceman: 16, axeman: 6, archer: 12, javelin: 4, ranger: 2, banner: 2 },
    aufstellung: {
      reiheVorn: ['spearman', 'halberdier', 'maceman'],
      reiheReserve: ['axeman'],
      reiheHinten: ['archer', 'javelin', 'ranger'],
      flanken: ['lightcav', 'knight'],
      veteranenRang: 1,
      schirmwaende: 0,
    },
    rolle: 'Leichte Reiterei',
    masseFaktor: 1.20,
  }),

  polen: factionMeta('polen', {
    stil: 'Erst die Messe, dann der Stoß',
    doktrin: 'polen',
    pionierStil: 'lager',
    staerken: ['Breites Aufgebot mit wuchtigem Ersten Stoß (+22 % Anritt)', 'Starke Ritter mit Strohbinden und breite Infanterie'],
    schwaechen: ['Dauert die Schlacht lang, zehrt die Ermüdung am Heer', 'Braucht Ruhe zum Sammeln vor dem Angriff'],
    taktik: 'Sammelt sich geschlossen unter Segen und bricht dann mit dem gesamten Heer zugleich los.',
    mix: { knight: 14, halberdier: 10, pikeman: 12, swordsman: 10, spearman: 20, maceman: 8, archer: 14, xbowman: 6, monk: 3, banner: 2, medic: 1 },
    aufstellung: {
      reiheVorn: ['pikeman', 'spearman'],
      reiheReserve: ['halberdier', 'swordsman', 'maceman'],
      reiheHinten: ['archer', 'xbowman', 'monk'],
      flanken: ['knight'],
      veteranenRang: 1,
      schirmwaende: 1,
    },
    rolle: 'Großes Aufgebot',
    masseFaktor: 0.98,
  }),

  danzig: factionMeta('danzig', {
    stil: 'Pavesen, Äxte & Kriegskasse',
    doktrin: 'danzig',
    pionierStil: 'schirm',
    staerken: ['Schiffskinder teilen +8 % mehr Nahkampfschaden aus', 'Einmalige Kriegskasse ruft frische Söldner aufs Feld'],
    schwaechen: ['Kein eigener Adel und keine Ritter', 'Auf offenem Feld auf Schirmwände und Reserve angewiesen'],
    taktik: 'Sichert Armbrüste und Pavesen mit Hellebarden und wirft bei Bedarf die Kriegskasse in die Schlacht.',
    mix: { pavisier: 18, xbowman: 16, halberdier: 18, pikeman: 12, axeman: 22, spearman: 8, medic: 2, firebug: 2, banner: 2 },
    aufstellung: {
      reiheVorn: ['halberdier', 'pikeman', 'spearman'],
      reiheReserve: ['axeman'],
      reiheHinten: ['pavisier', 'xbowman', 'firebug'],
      flanken: [],
      veteranenRang: 1,
      schirmwaende: 3,
    },
    rolle: 'Stadt- & Söldnerheer',
    masseFaktor: 0.88,
  }),
};

export function getFieldProfile(id) {
  return FIELD_PROFILES[id || 'guard'] || FIELD_PROFILES.guard;
}

// Kleiner deterministischer PRNG (Mulberry32) ohne Math.random.
function makeRng(seed) {
  let s = (seed | 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rolleFuerTyp(profile, rawTyp, resolvedTyp, unitsObj) {
  const auf = profile.aufstellung || {};
  if (rawTyp === 'banner' || rawTyp === 'medic') return 'reserve';
  if (auf.imWald && (rawTyp === 'ranger' || rawTyp === 'firebug')) return 'wald';
  if (auf.flanken?.includes(rawTyp) || unitsObj?.[resolvedTyp]?.mount || rawTyp === 'lightcav' || rawTyp === 'knight') return 'flanke';
  if (auf.reiheReserve?.includes(rawTyp)) return 'reserve';
  if (auf.reiheHinten?.includes(rawTyp) || unitsObj?.[resolvedTyp]?.rng) return 'hinten';
  return 'front';
}

function parteiTypFuer(profileId, rawTyp, resolvedTyp, unitsObj) {
  if (profileId === 'orden') {
    if (unitsObj?.[resolvedTyp]?.mount || rawTyp === 'knight') return 'ritterbruder';
    if (rawTyp === 'xbowman' || rawTyp === 'pavisier') return 'bremsenschuetze';
  }
  if (profileId === 'prussen') {
    if (rawTyp === 'lightcav' || unitsObj?.[resolvedTyp]?.mount) return 'keulenreiter';
    if (rawTyp === 'spearman') return 'schildtraeger';
  }
  if (profileId === 'litauen') {
    if (rawTyp === 'lightcav' || unitsObj?.[resolvedTyp]?.mount) return 'sulicereiter';
  }
  if (profileId === 'polen') {
    if (unitsObj?.[resolvedTyp]?.mount || rawTyp === 'knight') return 'strohbinde';
  }
  if (profileId === 'danzig') {
    if (rawTyp === 'axeman') return 'schiffskind';
  }
  return null;
}

// Erstellt deterministisch die Truppenliste eines Profils.
// Summe aller `n` ist exakt `size` (oder mit `opt.mitMasse` skaliert per `masseFaktor`).
export function composeArmy(profileId, size, unitsObj = UNITS, rngSeed = 0, opt = {}) {
  const profile = getFieldProfile(profileId);
  const target = opt?.mitMasse
    ? Math.max(12, Math.round(size * (profile.masseFaktor || 1)))
    : Math.max(0, Math.round(size));
  if (target <= 0) return [];

  const rng = makeRng(rngSeed);
  const baseMix = { ...(profile.mix || {}) };

  // Harte Parteien-Sonderregel: Danzig führt keine Ritter.
  if (profile.id === 'danzig' && FIELD_SPEZIAL.danzig.ohneRitter) {
    delete baseMix.knight;
  }

  // Stabseinheiten (Banner / Feldscher) gezielt statt zu groß zuteilen.
  const specials = [];
  let reserved = 0;
  if (baseMix.banner && target >= 40) {
    const nb = Math.max(1, Math.min(target >= 400 ? 4 : target >= 240 ? 2 : 2, Math.round(target * (baseMix.banner / 100) * 0.6)));
    const actual = Math.min(nb, Math.max(1, Math.floor(target * 0.02)));
    specials.push({ rawTyp: 'banner', n: actual });
    reserved += actual;
  }
  delete baseMix.banner;

  if (baseMix.medic && target >= 80) {
    const nm = Math.max(1, Math.min(target >= 400 ? 4 : 2, Math.round(target * (baseMix.medic / 100) * 0.6)));
    const actual = Math.min(nm, Math.max(1, Math.floor(target * 0.02)));
    if (reserved + actual <= target) {
      specials.push({ rawTyp: 'medic', n: actual });
      reserved += actual;
    }
  }
  delete baseMix.medic;

  // Harte Parteien-Sonderregel: Deutscher Orden begrenzt Ritterbrüder auf <= 16 %.
  const ritterCap = profile.id === 'orden'
    ? Math.max(1, Math.floor(target * FIELD_SPEZIAL.orden.ritterMaxAnteil))
    : Infinity;

  let remaining = Math.max(0, target - reserved);
  const entries = Object.entries(baseMix).filter(([, w]) => w > 0);
  if (!entries.length) {
    entries.push(['spearman', 1]);
  }

  // Leichte deterministische Schwankung bei rngSeed != 0, damit sich wiederholte Gefechte variieren lassen.
  const jitter = rngSeed ? () => 0.92 + rng() * 0.16 : () => 1;
  const weighted = entries.map(([rawTyp, w]) => ({ rawTyp, weight: w * jitter() }));

  // Hamilton-Verteilung (größte Reste) mit optionalem Ritter-Cap.
  const counts = new Map();
  const locked = new Set();
  const allocate = () => {
    const open = weighted.filter(e => !locked.has(e.rawTyp));
    const sumW = open.reduce((s, e) => s + e.weight, 0);
    if (!open.length || sumW <= 0) return false;
    const shares = open.map(e => {
      const exact = (remaining * e.weight) / sumW;
      const base = Math.floor(exact);
      return { rawTyp: e.rawTyp, base, rem: exact - base };
    });
    let left = remaining - shares.reduce((s, e) => s + e.base, 0);
    shares.sort((a, b) => b.rem - a.rem || a.rawTyp.localeCompare(b.rawTyp));
    for (let i = 0; i < left; i++) shares[i % shares.length].base++;

    let capped = false;
    for (const s of shares) {
      if (s.rawTyp === 'knight' && s.base > ritterCap) {
        counts.set('knight', ritterCap);
        locked.add('knight');
        remaining -= ritterCap;
        capped = true;
      }
    }
    if (capped) return true;
    for (const s of shares) counts.set(s.rawTyp, s.base);
    remaining = 0;
    return false;
  };
  while (allocate()) { /* Re-Distribute excess over knight cap */ }

  // Zusammenführen in Zielformat [{ typ, n, rolle, gr, parteiTyp }]
  const baseGr = profile.aufstellung?.veteranenRang || 0;
  const outMap = new Map();
  const push = (rawTyp, n) => {
    if (!n || n <= 0) return;
    const typ = feldTyp(rawTyp, unitsObj);
    const rolle = rolleFuerTyp(profile, rawTyp, typ, unitsObj);
    const parteiTyp = parteiTypFuer(profile.id, rawTyp, typ, unitsObj);
    const isKnight = unitsObj?.[typ]?.mount || rawTyp === 'knight';
    const gr = profile.id === 'orden' && isKnight ? Math.max(baseGr, 2) : baseGr;
    const key = `${typ}|${rolle}|${gr}|${parteiTyp || ''}`;
    const prev = outMap.get(key);
    if (prev) prev.n += n;
    else outMap.set(key, { typ, n, rolle, gr, parteiTyp });
  };

  for (const w of weighted) push(w.rawTyp, counts.get(w.rawTyp) || 0);
  for (const s of specials) push(s.rawTyp, s.n);

  const out = [...outMap.values()];
  // Endkontrolle: Summe exakt gleich target.
  const total = out.reduce((s, e) => s + e.n, 0);
  if (total !== target && out.length) {
    const idx = out.findIndex(e => e.rolle === 'front' || e.rolle === 'vorn');
    const fix = out[idx >= 0 ? idx : 0];
    fix.n = Math.max(1, fix.n + (target - total));
  }
  return out;
}
