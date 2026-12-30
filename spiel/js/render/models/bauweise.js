// Bauweisen: Baustoffe, Merkmale und Maße je Bauherr als reine Daten. Belege in docs/research/bauweisen.md und docs/research/ordensland.md.
// Wer in welcher Bauweise baut, entscheidet buildings.js ueber den Besitzer. kit.js laedt diese Datei nie (palette.js laedt kit.js, sonst Kreis).
import { LAY } from '../textures.js';
import { P } from '../palette.js';

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), st = (lay, c) => ({ lay, c });

// ---------- Baustoffe ----------
// Nur Palettenfarben und Mischungen daraus, alle innerhalb der Farbregel in kit.js (gedeckt laesst sie unveraendert).
// Backstein ist ueberall P.brick, derselbe wie in ordensland.js. Kalkfuge und dunkel gebrannte Binder kommen aus der Textur, nicht aus der Farbe.
const BACKSTEIN = st(LAY.BRICK, P.brick);
const FELDSTEIN = st(LAY.COBBLE, mix(P.base, P.rock, 0.5)), BRUCHSTEIN = st(LAY.RUBBLE, P.rubble), QUADER = st(LAY.ASHLAR, P.stone);
const KALK = st(LAY.PLASTER, P.plaster), LEHM = st(LAY.PLASTER, mix(P.plasterWarm, P.plasterGrey, 0.3));
const STAMM = st(LAY.TIMBER, mix(P.oakLight, P.woodGrey, 0.5)), KIEFER = st(LAY.TIMBER, mix(P.oak, P.oakLight, 0.5)); // vergraut, dunkel
const ZIEGEL = st(LAY.TILE, mix(mix(P.tileDark, P.base, 0.35), P.soot, 0.35)), ZIEGEL_ALT = st(LAY.TILE, mix(P.tileOld, P.base, 0.25)); // dunkler als Backstein, damit sich das Dach von der Wand absetzt
const STROH = st(LAY.THATCH, mix(P.thatch, P.woodGrey, 0.3)), STROH_ALT = st(LAY.THATCH, P.thatchOld);
const SCHINDEL = st(LAY.SHINGLE, P.shingle), SCHINDEL_DUNKEL = st(LAY.SHINGLE, mix(P.shingle, P.oak, 0.5)), SCHIEFER = st(LAY.SLATE, P.slate);
const BOHLEN = c => st(LAY.PLANKS, c);

// ---------- Saetze ----------
// giebel 'walm'|'steil'|'staffel', bogen 'rund'|'spitz', rauch 'loch'|'haube'|'schlot', geruest 'pfosten'|'staender'|'stockwerk', ziegel: Dachziegel ueblich
// block: Waende aus liegenden Rundstaemmen (geht vor geruest)
// stoff: ersetzt Texturlagen fertiger Modelle. Kein Ziel ist selbst Schluessel, das Ersetzen darf also mehrfach laufen.
// wand, dach: Stoff je Rang ('herr' | 'buerger' | 'bauer'), sockel: Stoff des Wandfusses
// bauer: Merkmale, die am einfachen Haus anders sind
// wehr: art 'holzerde'|'stein'|'backstein', gang (Wehrgang) 'offen'|'dach', parcham: Zwinger vor der Hauptmauer
// mass in Einheiten (Figur 0,95 = 1,75 m), neigung in Grad
const MASS = { tuer: [0.5, 1.0], fenster: [0.2, 0.28], geschoss: [1.15, 1.05], traufe: [1.2, 1.4], neigung: 52, sockel: 0.3, sockelHerr: 0.6, stamm: 0.14 };
const satz = (id, o) => ({
  id, bauer: {}, sockel: FELDSTEIN, block: false, ...o, mass: { ...MASS, ...o.mass },
  farbe: { wand: o.wand.bauer.c, putz: KALK.c, lehm: LEHM.c, holz: STAMM.c, dach: o.dach.bauer.c, dachHerr: o.dach.herr.c, sockel: (o.sockel || FELDSTEIN).c, backstein: BACKSTEIN.c, ...o.farbe },
});
const OHNE_ZIEGEL = { [LAY.TILE]: SCHINDEL, [LAY.BRICK]: BRUCHSTEIN };
// Die Saetze teilen sich Farben und Stoffe, deshalb fest: Eine Aenderung an einem wuerde still auf andere wirken
const fest = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) Object.values(Object.freeze(o)).forEach(fest); return o; };

export const BAUWEISEN = fest({
  A: satz('A', {
    name: 'Pfostenbau', zeit: [950, 1050], giebel: 'walm', bogen: 'rund', rauch: 'loch', geruest: 'pfosten', ziegel: false, stoff: { ...OHNE_ZIEGEL, [LAY.SLATE]: SCHINDEL },
    wand: { herr: BRUCHSTEIN, buerger: LEHM, bauer: LEHM }, dach: { herr: SCHINDEL, buerger: STROH, bauer: STROH_ALT },
    wehr: { art: 'holzerde', gang: 'offen', parcham: false }, mass: { neigung: 50, sockel: 0 },
  }),
  B: satz('B', {
    name: 'Bruchstein und Ständerbau', zeit: [1050, 1250], giebel: 'steil', bogen: 'rund', rauch: 'haube', geruest: 'staender', ziegel: false, stoff: OHNE_ZIEGEL,
    wand: { herr: QUADER, buerger: KALK, bauer: LEHM }, dach: { herr: SCHINDEL, buerger: SCHINDEL, bauer: STROH }, sockel: BRUCHSTEIN,
    bauer: { geruest: 'pfosten', rauch: 'loch' }, wehr: { art: 'stein', gang: 'offen', parcham: false },
  }),
  C: satz('C', {
    name: 'Spitzbogen und Stockwerksfachwerk', zeit: [1250, 1380], giebel: 'steil', bogen: 'spitz', rauch: 'haube', geruest: 'stockwerk', ziegel: true, stoff: {},
    wand: { herr: QUADER, buerger: KALK, bauer: LEHM }, dach: { herr: ZIEGEL_ALT, buerger: SCHINDEL, bauer: STROH }, sockel: BRUCHSTEIN,
    bauer: { geruest: 'staender', rauch: 'loch' }, wehr: { art: 'stein', gang: 'offen', parcham: true }, mass: { neigung: 54 },
  }),
  D: satz('D', {
    name: 'Vorkragung und Treppengiebel', zeit: [1380, 1490], giebel: 'staffel', bogen: 'spitz', rauch: 'schlot', geruest: 'stockwerk', ziegel: true, stoff: {},
    wand: { herr: QUADER, buerger: KALK, bauer: LEHM }, dach: { herr: SCHIEFER, buerger: ZIEGEL_ALT, bauer: STROH }, sockel: BRUCHSTEIN,
    bauer: { giebel: 'steil', geruest: 'staender', rauch: 'haube' }, wehr: { art: 'stein', gang: 'dach', parcham: true }, mass: { neigung: 55 },
  }),
  orden: satz('orden', {
    name: 'Ordensland', zeit: [1280, 1460], giebel: 'staffel', bogen: 'spitz', rauch: 'schlot', geruest: 'staender', ziegel: true,
    stoff: { [LAY.ASHLAR]: BACKSTEIN, [LAY.RUBBLE]: FELDSTEIN, [LAY.SLATE]: ZIEGEL },
    wand: { herr: BACKSTEIN, buerger: BACKSTEIN, bauer: LEHM }, dach: { herr: ZIEGEL, buerger: ZIEGEL, bauer: STROH },
    bauer: { giebel: 'steil', rauch: 'loch' }, wehr: { art: 'backstein', gang: 'dach', parcham: true }, mass: { neigung: 55, sockelHerr: 0.8 },
  }),
  prussen: satz('prussen', {
    name: 'Prußen', zeit: [1200, 1283], giebel: 'walm', bogen: 'rund', rauch: 'loch', geruest: 'pfosten', ziegel: false, block: true,
    stoff: { [LAY.ASHLAR]: BOHLEN(STAMM.c), [LAY.RUBBLE]: FELDSTEIN, [LAY.BRICK]: FELDSTEIN, [LAY.TILE]: STROH, [LAY.SLATE]: STROH_ALT, [LAY.SHINGLE]: STROH },
    wand: { herr: STAMM, buerger: STAMM, bauer: STAMM }, dach: { herr: STROH, buerger: STROH, bauer: STROH_ALT },
    wehr: { art: 'holzerde', gang: 'offen', parcham: false }, mass: { neigung: 50, sockel: 0.12, sockelHerr: 0.2, traufe: [1.1, 1.3] },
  }),
  litauen: satz('litauen', {
    name: 'Litauen', zeit: [1250, 1410], giebel: 'steil', bogen: 'rund', rauch: 'loch', geruest: 'staender', ziegel: false, block: true,
    stoff: { [LAY.ASHLAR]: BOHLEN(KIEFER.c), [LAY.RUBBLE]: FELDSTEIN, [LAY.BRICK]: FELDSTEIN, [LAY.TILE]: SCHINDEL_DUNKEL, [LAY.SLATE]: SCHINDEL_DUNKEL },
    wand: { herr: KIEFER, buerger: KIEFER, bauer: KIEFER }, dach: { herr: SCHINDEL_DUNKEL, buerger: SCHINDEL_DUNKEL, bauer: STROH_ALT },
    wehr: { art: 'holzerde', gang: 'dach', parcham: false }, farbe: { holz: KIEFER.c }, mass: { neigung: 45, sockel: 0.12, sockelHerr: 0.2, stamm: 0.16 },
  }),
  polen: satz('polen', {
    name: 'Polen', zeit: [1333, 1460], giebel: 'steil', bogen: 'spitz', rauch: 'haube', geruest: 'staender', ziegel: false,
    stoff: { [LAY.ASHLAR]: FELDSTEIN, [LAY.RUBBLE]: FELDSTEIN, [LAY.TILE]: SCHINDEL, [LAY.SLATE]: SCHINDEL },
    wand: { herr: FELDSTEIN, buerger: STAMM, bauer: LEHM }, dach: { herr: SCHINDEL, buerger: SCHINDEL, bauer: STROH },
    bauer: { rauch: 'loch' }, wehr: { art: 'stein', gang: 'dach', parcham: false }, mass: { neigung: 54, sockelHerr: 0.8 },
  }),
  danzig: satz('danzig', {
    name: 'Danzig', zeit: [1340, 1460], giebel: 'staffel', bogen: 'spitz', rauch: 'schlot', geruest: 'stockwerk', ziegel: true,
    stoff: { [LAY.ASHLAR]: BACKSTEIN, [LAY.RUBBLE]: BACKSTEIN, [LAY.SLATE]: ZIEGEL },
    wand: { herr: BACKSTEIN, buerger: BACKSTEIN, bauer: KALK }, dach: { herr: ZIEGEL, buerger: ZIEGEL, bauer: SCHINDEL },
    bauer: { giebel: 'steil', geruest: 'staender', rauch: 'haube' }, wehr: { art: 'backstein', gang: 'dach', parcham: false }, mass: { neigung: 57 },
  }),
});

// ---------- Abfragen ----------
// Kennung ('orden') oder Stufe 1 bis 6 aus docs/KUNST.md Abschnitt 8. Fehlt sie oder ist sie unbekannt: B
const STUFE = { 1: 'A', 2: 'B', 3: 'B', 4: 'C', 5: 'D', 6: 'D' };
export function bauweise(id) { const k = STUFE[id] || id; return typeof k === 'string' && Object.hasOwn(BAUWEISEN, k) ? BAUWEISEN[k] : BAUWEISEN.B; }

// Rang eines Gebaeudes: 'herr' (Burg, Kirche, Hof), 'buerger' (Stadt und feines Handwerk), sonst 'bauer'. Wohnhaus: Stufe 0 Bauer, darueber Buerger
// Eigene Bauwerke der Parteien: Remter 'herr', Speicher mit Kran 'buerger', Gestuet 'bauer' wie der Stall. Hain und Kapellenzelt haben keine Wand und bleiben 'bauer' wie das Belagerungszelt
const HERR = new Set(['keep', 'stairs', 'gate1', 'gate2', 'bridge', 'turret', 'towerSq', 'towerRd', 'towerGr', 'chapel', 'church', 'minster', 'abbey', 'guardhouse', 'court', 'dungeon', 'bower', 'kitchen', 'armoury', 'barracks', 'tithe', 'steinofen']);
const BUERGER = new Set(['guild', 'inn', 'brewery', 'bakery', 'bath', 'market', 'firewatch', 'smith', 'armourer', 'weaver', 'chandler', 'siegeyard', 'speicherkran']);
export const rangVon = (id, lvl = 0) => HERR.has(id) ? 'herr' : BUERGER.has(id) || (id === 'house' && lvl > 0) ? 'buerger' : 'bauer';

// Merkmal unter Beachtung des Rangs, etwa merkmal(bw, 'giebel', rang): Staffelgiebel am Herrenbau, schlichter Giebel am Bauernhaus
export const merkmal = (bw, name, rang) => (rang === 'bauer' ? bw.bauer[name] : undefined) ?? bw[name];
export const wandVon = (bw, rang = 'bauer') => bw.wand[rang];  // { lay, c }
export const dachVon = (bw, rang = 'bauer') => bw.dach[rang];  // { lay, c }

