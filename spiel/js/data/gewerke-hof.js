// Regiebuch der Höfe: Felder, Gärten, Vieh, Wald und Wasser. Datenform und Felder stehen in gewerke.js, die Vorlage in docs/tagwerk/land.md. Reine Daten, hier wird nichts aus gewerke.js geladen (das lädt diese Datei).
const N = Math.PI, S = 0, O = Math.PI / 2, W = -Math.PI / 2, SCHWER = 10;
const rund = v => Math.round(v * 1000) / 1000, felder = L => Object.fromEntries(L.flat());
// Wege über einen freien Streifen: A[p] sind die Punkte, über die man von p aus dorthin kommt. Von jedem Platz zu jedem anderen und zu den Orten in aussen geht es darüber
const streifen = (A, aussen) => felder([Object.keys(A).flatMap((p, i, L) => [...L.slice(i + 1).map(q => [`${p}>${q}`, [...A[p], ...A[q].slice().reverse()]]), ...aussen.map(q => [`${p}>${q}`, A[p]])])]);

// ---------- Krautgarten ----------
// Zwei Beete im Wechsel: Ist das eine reif, steht das andere halb hoch. Geschnitten wird immer nur das reife, zwölf Köpfe für zwölf Kraut, danach wird dieses neu gesät (b.cyc zählt die Ernten).
// Ein Stück sind vier Köpfe um den Korb. stuecke: Mitte der sechs Stücke, 0 bis 2 das vordere Beet, 3 bis 5 das hintere. kopf: die vier Köpfe darum in der Reihenfolge, in der sie geschnitten werden. Der Korb steht immer links von ihr
export const BEET = { stuecke: [[0, 1.40], [1.5, 1.40], [-1.5, 1.40], [0, 0.26], [1.5, 0.26], [-1.5, 0.26]], kopf: [[0.45, 0.30], [0.45, -0.30], [-0.45, -0.30], [-0.45, 0.30]], vor: 0.255, je: 4 };
const KRAUT = { stand: [0, BEET.vor, N], kopf0: [0.13, 0.325, O], kopf1: [0.475, 0.02, N], kopf2: [-0.13, -0.325, W], kopf3: [-0.475, -0.02, S], ost: [-0.04, 0.05, O], west: [0.04, 0.05, W], mitte: [0, 0.42, N] };
const GASSE = 2.06; // zwischen Beet und Zaun
const krautplatz = felder(BEET.stuecke.map(([x, z], j) => Object.entries(KRAUT).map(([p, q]) => [p + j, [rund(x + q[0]), rund(z + q[1]), q[2]]])));
const krautweg = felder(BEET.stuecke.map(([x, z], j) => ['tor', 'korb', 'mittag', 'fass', 'eimer'].flatMap(von => ['stand', 'ost', 'mitte', 'kopf0'].map(p => { const L = []; if (von === 'tor' || von === 'korb') { if (x) L.push(x > 0 ? [0.36, GASSE] : [-0.36, 2.22], [x, GASSE]); } else L.push([rund(x < 0 ? -0.75 : x > 0 ? 0.75 : 0), -0.38]); return [`${von}>${p}${j}`, L]; }))));
// Zum Mittag aus der Ernte heraus: um den Korb in der Mitte des Stücks herum in die Furche daneben
const krautmittag = felder(BEET.stuecke.map(([x, z], j) => { const s = x < 0 ? 1 : -1, furche = rund(x + 0.75 * s), hinum = [rund(x - 0.38 * s), rund(z + 0.40)], vorn = [furche, rund(z + 0.40)]; return [['stand', [vorn]], ['kopf0', [vorn]], ['kopf1', s > 0 ? [] : [hinum, vorn]], ['kopf2', []], ['kopf3', s > 0 ? [hinum, vorn] : []]].map(([p, L]) => [`${p}${j}>mittag`, [...L, [furche, -0.38]]]); }));
const krauternte = j => ({ kette: [
  { p: 'korb', a: 'heb', falls: '', auf: ['korb', 1], tx: 'Nimmt den leeren Korb' },
  { p: 'stand' + j, a: 'setz', ab: 1, tx: 'Stellt den Korb ins Beet' },
  ...[0, 1, 2, 3].map(i => ({ p: `kopf${i}${j}`, a: 'ernten', wz: ['messer'], t: 20, ganz: 1, tx: 'Schneidet Kraut' })),
  { p: 'stand' + j, a: 'heb', auf: ['ware'], tx: 'Hebt den vollen Korb auf' },
] });
const krautsaat = L => ({ kette: [
  { p: 'korb', a: 'setz', falls: 'korb', ab: 1, tx: 'Stellt den Korb ans Tor' },
  ...L.flatMap(j => [{ p: 'ost' + j, a: 'hacken', t: 26, tx: 'Hackt die Strünke unter' }, { p: 'west' + j, a: 'hacken', t: 12, tx: 'Hackt die Strünke unter' }, { p: 'mitte' + j, a: 'sow', t: 14, rest: j === L[2] ? 1 : 0, tx: 'Sät Kraut' }]),
] });

// ---------- Schäferei ----------
// Das Schaf steht vor der Schurbank, er zwischen beiden mit dem Blick zur Weide, so sieht man es. Der Sack steht zwischen Korb und Bank. rolle: so weit vor dem Knienden liegt das Vlies
export const SCHUR = { schaf: [1.10, -1.30, O], rolle: 0.225, sack: [0.55, -2.82] };
const schafe = {
  ziel: { schaf: SCHUR.schaf }, platz: { zufuehr: [0.52, -1.22, O], schur: [1.10, -1.70, S], sack: [0.55, -2.50, N], sackauf: [0.55, -2.62, S], leine: [0.95, -2.66, N], wacht: [1.55, -1.10, -0.7], raufe: [2.62, 0.6, O] },
  weg: { 'tor>sack': [[1.42, 1.9], [1.55, -1.3], [0.55, -1.85]], 'tor>sackauf': [[1.42, 1.9], [1.55, -1.3], [0.55, -1.85]], 'zufuehr>schur': [[0.62, -1.62]], 'schur>sack': [[0.62, -1.85]], 'sack>tier1': [[0.45, -1.75]], 'sackauf>tier1': [[0.45, -1.75]], 'wacht>sack': [[0.55, -1.85]], 'raufe>sack': [[1.55, -1.3], [0.55, -1.85]] },
  drin: null, mittag: [[1.72, -1.48, S]], gefaess: ['tuch', 'sack'], treib: 'schaf', zeit: 0.86,
  rollen: [{ kette: [
    { p: 'sack', a: 'setz', falls: 'tuch', ab: 1, tx: 'Hängt den leeren Sack auf' },
    { p: 'tier1', a: 'talk', t: 10, tx: 'Sucht ein Schaf aus' },
    { p: 'zufuehr', treib: 'schaf', zeit: 0.86, tx: 'Treibt es zur Schurbank' },
    { p: 'schur', a: 'shear', t: 75, tx: 'Schert das Schaf' },
    { p: 'schur', a: 'shear', t: 75, vieh: 'dreh', rest: 1, tx: 'Schert die andere Seite' },
    { p: 'schur', a: 'binden', wz: [], t: 40, vieh: 'los', tx: 'Rollt das Vlies' },
    { p: 'schur', a: 'heb', auf: ['vlies', 1], tx: 'Hebt das Vlies auf' },
    { p: 'sack', a: 'setz', h: 0.3, ab: 1, tx: 'Steckt das Vlies in den Sack' },
    { p: 'sack', a: 'stampfen', t: 30, tx: 'Stampft die Wolle fest' },
    { p: 'sackauf', a: 'heb', auf: ['ware'], tx: 'Schultert den Wollsack' },
  ] }],
  neben: [{ p: 'leine', a: 'griff', t: 72, tx: 'Lüftet die Vliese' }, { p: 'wacht', a: 'idle', t: 60, tx: 'Zählt seine Schafe' }, { p: 'raufe', a: 'griff', t: 56, tx: 'Steckt Heu in die Raufe' }],
  regung: [{ nach: 8, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
};
delete schafe.drin;

// ---------- Schweinehof ----------
// Er füttert von hinten über den Trog, treibt ein Schwein durch das rechte Rundbogenloch, geht durch die Menschentür hinterher und kommt mit einer Hälfte heraus. Zerlegt wird auf dem Hackklotz, die Haut bleibt dort liegen und kommt mit dem zweiten Gang
export const SCHWEIN = { trog: [0.94, -0.42], klotz: [0.56, -1.12], eimer: [1.38, -1.72], hoch: 0.36 };
const HOF = [0.14, -0.72], KOPPEL = [0.10, 0.10], VORN = [0.95, -0.75], HINTEN = [0.20, -1.32], RAUS = [HOF, [0.10, -0.25]]; // zwischen Stallecke und Trog, zwischen Klotz und Trog, hinter den Klotz
const schweine = {
  platz: { eimer: [1.42, -1.36, N], kufe: [1.02, -1.55, N], trogL: [1.10, -0.80, S], stroh: [-1.30, -0.28, N], klotz: [0.56, -1.50, S], hinterm: [-0.98, -0.02, -2.2], hinein: [-1.46, -0.36, N], tuer: [-0.68, -0.40, N], sau: [-1.9, 0.0, S] },
  weg: { ...streifen({ eimer: [VORN, ...RAUS], kufe: [VORN, ...RAUS], trogL: [VORN, ...RAUS], klotz: [HINTEN, ...RAUS] }, ['stroh', 'hinterm', 'hinein', 'sau', 'tier1', 'drin']), ...felder([[['eimer', VORN], ['kufe', VORN], ['trogL', VORN], ['klotz', HINTEN]].map(([p, q]) => ['tor>' + p, [[0.10, 1.2], KOPPEL, HOF, q]])]), 'eimer>kufe': [], 'kufe>trogL': [], 'eimer>trogL': [], 'klotz>eimer': [HINTEN, HOF, VORN], 'klotz>kufe': [HINTEN, HOF, VORN], 'klotz>trogL': [HINTEN, HOF, VORN], 'eimer>mittag': [], 'kufe>mittag': [], 'trogL>mittag': [], ...felder([['stroh', 'hinterm', 'hinein', 'sau', 'drin'].map(p => [p + '>mittag', [RAUS[1], HOF, VORN]])]), 'klotz>mittag': [HINTEN, HOF, VORN] },
  mittag: [[1.80, -1.22, S]], treib: 'vorm', ziel: { vorm: [-1.54, -0.42, N], loch: [-1.54, -1.10, N] }, nah: 1, zeit: 0.88, trog: [1.02, 0.02, N, 0.34],
  rollen: [{ kette: [
    { p: 'eimer', a: 'heb', auf: ['eimer', 1], tx: 'Nimmt den Futtereimer' },
    { p: 'kufe', a: 'tauchen', t: 22, wird: ['eimerVoll', 1], tx: 'Schöpft den Trank' },
    { p: 'trogL', a: 'pour', wz: ['slop'], t: 52, vieh: 'ruf', wird: ['eimer', 1], tx: 'Füllt den Trog' },
    { p: 'eimer', a: 'setz', ab: 1, tx: 'Stellt den Eimer zurück' },
    { p: 'stroh', a: 'sweep', t: 70, tx: 'Mistet vor dem Stall aus' },
    { p: 'tier1', a: 'talk', t: 8, tx: 'Sucht ein Schwein aus' },
    { p: 'hinterm', treib: 'vorm', tx: 'Treibt es zum Stall' },
    { p: 'hinein', treib: 'loch', rein: 1, tx: 'Treibt es hinein' },
    { p: 'drin', a: 'idle', t: 90, wird: ['haelfte', 1], tx: 'Schlachtet im Stall' },
    { p: 'klotz', a: 'setz', t: SCHWER, h: 0.4, ab: 1, tx: 'Legt die Hälfte auf den Klotz' },
    { p: 'klotz', a: 'hammer', wz: ['beil'], t: 98, rest: 1, tx: 'Zerlegt das Fleisch' },
    { p: 'klotz', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt das Fleisch auf' },
  ] }],
  mit: { hide: [{ p: 'klotz', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt die Haut mit' }] },
  neben: [{ p: 'stroh', a: 'sweep', t: 70, tx: 'Streut frisches Stroh' }, { p: 'klotz', a: 'wetzen', t: 60, tx: 'Wetzt das Beil' }, { p: 'sau', a: 'idle', t: 50, tx: 'Schaut nach den Ferkeln' }],
  regung: [{ nach: 4, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
};

// ---------- Schwaighof ----------
// Zwei Mägde, jede mit eigenem Joch und eigener Seite am Kessel. Dort setzt sie es um sich herum ab, beide Eimer stehen in Reichweite. Die eine ist gegen die andere um einen halben Durchgang versetzt. bord: Höhe und Tiefe des mittleren Bretts, faecher: je Magd zwei. In das eine kommt das Formbrett mit den jungen Laiben, aus dem anderen nimmt sie die reifen, beim nächsten Mal umgekehrt (u.dg)
export const KAESE = { bord: [0.60, -1.86], faecher: [[1.92, 2.25], [2.59, 2.92]], stange: [-0.44, -1.86] };
const UM = { kesselA: [[1.05, -0.64]], bordA: [[2.12, -0.62]], kesselB: [[0.02, -1.40], [0.02, -0.74]], bordB: [[2.62, -0.92], [2.40, -0.58]], haut: [[0.08, -0.80]] }; // um Kessel und abgestellte Joche herum
const melken = (n, versatz) => ({ versatz, kette: [
  { p: 'kessel' + n, a: 'heb', auf: ['jochLeer', 1], tx: 'Nimmt das Joch mit den Eimern' },
  { p: 'tier1', a: 'setz', zuende: 1, ab: 1, tx: 'Geht zu einer Kuh' },
  { p: 'tier2', a: 'milk', t: 84, fest: 1, zuende: 1, tx: 'Melkt' },
  { p: 'tier1', a: 'heb', erst: 5 /* steht erst vom Melken auf */, vieh: 'frei', fest: 1, zuende: 1, auf: ['milk', 1], tx: 'Nimmt die volle Milch auf' },
  { p: 'kessel' + n, a: 'setz', zuende: 1, ab: 1, tx: 'Trägt die Milch zum Kessel' },
  { p: 'kessel' + n, a: 'pour', wz: ['milchguss'], t: 32, zuende: 1, tx: 'Gießt die Milch in den Kessel' },
  { p: 'kessel' + n, a: 'idle', wz: [], t: 10, zuende: 1, tx: 'Wechselt zum zweiten Eimer' },
  { p: 'kessel' + n, a: 'pour', wz: ['milchgussL'], t: 32, zuende: 1, tx: 'Gießt die Milch in den Kessel' },
  { p: 'kessel' + n, a: 'stir', t: 60, rest: 1, tx: 'Rührt den Bruch' },
  { p: 'kessel' + n, a: 'heb', h: 0.4, auf: ['teig', 1], tx: 'Hebt den Käse in die Formen' },
  { p: 'bord' + n, a: 'setz', h: 0.6, ab: 1, tx: 'Stellt die jungen Laibe ins Bord' },
  { p: 'bord' + n, a: 'griff', t: 36, tx: 'Salzt und wendet den Käse' },
  { p: 'bord' + n, a: 'heb', h: 0.6, auf: ['ware'], tx: 'Nimmt reife Laibe mit' },
] });
const kuehe = {
  platz: { kesselA: [0.95, -1.04, N], bordA: [2.085, -1.52, N], kesselB: [0.38, -1.62, O], bordB: [2.755, -1.52, N], haut: [0.0, -1.86, W] },
  weg: streifen(UM, ['tor', 'tier1', 'mittag']),
  mittag: [[-0.34, -0.60, S], [0.22, -0.50, S]], melken: 1, feierabend: 220 /* so lange dauert es vom Joch bis zur Milch im Kessel. Reicht die Zeit nicht mehr, fängt keine an, und wer melkt, bringt die Milch noch weg (zuende) */, zeit: 0.93,
  rollen: [melken('A', 0), melken('B', 170)],
  mit: { hide: [{ p: 'haut', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt eine Haut von der Stange' }] },
  neben: [{ p: 'bordA', a: 'griff', t: 72, tx: 'Wendet die Laibe' }, { p: 'kesselA', a: 'stir', t: 70, tx: 'Scheuert den Kessel' }, { p: 'bordB', a: 'griff', t: 64, tx: 'Reibt den Käse mit Salz ab' }],
  regung: [{ nach: 11, a: 'pruefen', t: 14, je: 5, tx: 'Prüft die Käselaibe' }],
};

// Alter (t.g), in dem aus dem Setzling, wie ihn der Förster in der Hand hatte, der Baum hervorwächst
export const JUNG = [0.10, 0.22];

// ---------- Weizenfeld ----------
// Der Acker in vier Bahnen zu zwei Stücken, hin und her gemäht, der Mäher steht an der Kante des Stücks, auf schon geschnittenem Boden. Der Binder geht mit der Gabel dieselben Bahnen ab und schiebt vor sich her, was liegt. Nach je zwei Bahnen ist er wieder am Rand und bindet dort eine Garbe.
// mitte: Mitte jedes Stücks in der Reihenfolge des Mähens, r: Blick. gabel: so weit vor ihm greift sie. hieb: so viele Takte dauert ein Stück. haelfte: so lang sind zwei Bahnen hintereinander, west und ost: Enden der Bahnen. Die Sense liegt am Rand auf halber Höhe, von dort ist es zu jeder Bahn gleich weit
export const KORN = { mitte: [-2.85, -0.95, 0.95, 2.85].flatMap((z, j) => (j % 2 ? [2.90, 0.10] : [0.10, 2.90]).map(x => [x, z, j % 2 ? W : O])), halb: [1.40, 0.95], garbe: 0.235, gabel: 0.36, hieb: 18, west: -1.30, ost: 4.30, bahn: 5.60, haelfte: 11.20 };
// Gesät wird in der Reihenfolge, in der gemäht wird: Was zuerst fällt, ging zuerst auf (js/sim/reife.js)
export const SAAT = [[-0.6, -1.9], [1.4, -1.9], [3.3, -1.9], [3.3, 1.9], [1.4, 1.9], [-0.6, 1.9]];
const richtung = i => (Math.floor(i / 2) % 2 ? -1 : 1), stelle = (i, zurueck) => { const [x, z, r] = KORN.mitte[i]; return [rund(x - richtung(i) * zurueck), z, r]; };
// Rechen: Anfang der ersten Bahn, vor deren zweitem Stück, ihr Ende, vor dem zweiten Stück der anderen. Vor den zweiten Stücken bleibt er eine gute Länge hinter dem Mäher stehen
const RECHEN = [-1.25, 0.50, 3.75, 2.50], BUND = -0.85, HAEUFT = ['Schiebt das Korn zusammen', 'Bindet eine Garbe'];
const SCHNITTE = KORN.mitte.map((_, i) => i), maehen = L => L.map(i => ({ p: 'maeh' + i, a: 'reap', t: KORN.hieb, tx: 'Mäht das Korn' }));
// h: Hälfte des Ackers. '#m3': Stück 3 liegt, '#g0': Garbe 0 ist gebunden, siehe js/sim/ernte.js. Wer allein ist, wartet auf niemanden: Er schiebt beide Bahnen in einem Zug zusammen
const haeufen = (h, allein) => [...(allein ? [0] : [0, 1, 2, 3]).map(i => ({ p: 'schwad' + (h * 4 + i), ...(i ? { schiebt: 1, fest: 1 } : {}), a: 'sweep', t: 14, tx: HAEUFT[0], ...(allein ? {} : { braucht: ['#m' + (h * 4 + i), 260], ...(i ? {} : { vorher: 1 }), warte: i ? 'sweep' : 'idle' }) })), { p: 'bund' + h, schiebt: 1, fest: 1, a: 'binden', t: allein ? 20 : 40, tx: HAEUFT[1] }];
// Hat ihn etwas weggerufen oder übernimmt er von einem anderen, fasst er den Haufen dort neu, wo er liegt. Diese Schritte stehen hinten in der Kette, js/sim/ernte.js holt sie nach vorn
const fasst = h => ({ p: 'haufen' + h, a: 'sweep', t: 14, tx: HAEUFT[0] });
const kornallein = h => ({ kette: [{ p: 'sense', a: 'heb', auf: ['sense', 1], tx: 'Holt die Sense' }, ...maehen([0, 1, 2, 3].map(i => h * 4 + i)), { p: 'sense', a: 'setz', ab: 1, tx: 'Stellt die Sense ab' }, ...haeufen(h, 1), { p: 'bund' + h, a: 'heb', auf: ['ware'], tx: 'Schultert die Garbe' }, fasst(h)] });
// Durch stehendes Korn geht niemand: Vom Tor am Rand entlang und dann durch eine Bahn, die schon liegt. RAND: am Tor vorbei an Puppen und Sense. EIN: von dort zu jedem Platz auf dem Acker
const RAND = [-1.46, 3.0], KEHRE = [4.20, -2.60], OBEN = [-1.34, -2.80], UNTEN = [-1.42, 0.80], EIN = {
  maeh0: [[-1.34, -2.60]], maeh1: [OBEN], maeh2: [OBEN, KEHRE], maeh3: [OBEN, [1.30, -2.70], [1.70, -1.90]], maeh4: [], maeh5: [UNTEN], maeh6: [UNTEN, [4.20, 1.20]], maeh7: [UNTEN, [1.30, 1.10], [1.70, 1.90]],
  schwad0: [[-1.34, -2.60]], schwad1: [OBEN], schwad2: [OBEN], schwad3: [OBEN, [2.50, -2.40]], bund0: [[-1.42, -0.25], [-0.90, -0.30]], schwad4: [], schwad5: [UNTEN], schwad6: [UNTEN], schwad7: [UNTEN, [2.50, 1.30]],
}, acker = Object.keys(EIN), hinten = L => L.slice().reverse();
const korn = {
  platz: {
    ...felder([SCHNITTE.map(i => ['maeh' + i, stelle(i, 1.45)]), SCHNITTE.map(i => ['schwad' + i, [RECHEN[i % 4], KORN.mitte[i - (i % 4 === 2 ? 1 : 0)][1], KORN.mitte[i - (i % 4 === 2 ? 1 : 0)][2]]]), [0, 1].map(h => ['bund' + h, [BUND, KORN.mitte[h * 4 + 3][1], W]]), [0, 1].map(h => ['haufen' + h, [1.20, KORN.mitte[h * 4][1], O]])]) /* nur als Muster, er liegt, wo er liegt */, holt: [rund(BUND - 2 * KORN.garbe), KORN.mitte[3][1], O], sense: [-1.50, 1.55, W], seile: [-1.86, -0.30, O], ...felder([SAAT.map(([x, z], i) => ['saat' + i, [x, z, i < 3 ? O : W]]), SAAT.map(([x, z], i) => ['egge' + i, [x, z + (i < 3 ? 1.05 : -1.15), i < 3 ? O : W]])]),
    rand0: [-1.48, 2.2, O], rand1: [-1.48, 0.7, O], rand2: [-1.48, -0.6, O], rand3: [-1.48, 3.55, O], rand4: [-1.48, 2.75, O], rand5: [-1.48, 0.1, O], tenne: [-2.50, -0.52, N], dresch: [-3.55, -1.5, N, 0.125], gabel: [-2.72, -1.02, W], puppe: [-2.10, 2.56, W],
  },
  weg: {
    ...felder([acker.map(p => ['tor>' + p, [RAND, ...EIN[p]]]), ['rand0', 'rand1', 'rand2', 'rand4', 'rand5', 'seile', 'sense', 'mittag', 'mittag0', 'mittag1'].map(p => ['tor>' + p, [RAND, ...(p.startsWith('mittag') ? [[-1.42, 0.45]] : [])]])]), 'tor>bund1': [[-1.0, 3.5]], 'tor>holt': [RAND, [-1.50, 1.60], [-1.56, 0.90], [-1.50, -0.20]],
    ...felder([['tor', 'sense', 'rand0', 'rand1', 'rand3', 'rand4', 'rand5', 'mittag'].map(p => [p + '>tenne', [...(p === 'tor' ? [[-1.60, 3.3]] : []), [-1.52, -0.30]]])]), 'tor>puppe': [[-1.60, 3.3]], 'sense>puppe': [[-1.50, 2.30]], 'puppe>tenne': [[-1.50, 2.30], [-1.52, -0.30]], 'seile>schwad0': [[-1.34, -0.90], [-1.34, -2.50]],
    // Bei Schnee zum Dreschen und Gabeln (SCHEUNE in tageslauf.js): vor der Tenne entlang, nicht durch den Erntewagen
    ...felder([['tor', 'sense', 'puppe', 'mittag', 'rand0', 'rand1', 'rand2', 'rand3', 'rand4', 'rand5', ...[0, 1, 2, 3, 4, 5].flatMap(i => ['saat' + i, 'egge' + i])].flatMap(p => [['dresch', [[-2.55, -0.50], [-3.45, -0.90]]], ['gabel', [[-2.50, -0.55]]]].map(([q, W]) => [p + '>' + q, [...(p === 'tor' ? [[-1.60, 3.3]] : p === 'puppe' ? [[-1.50, 2.30]] : []), [-1.52, -0.30], ...W]]))]), 'tenne>dresch': [[-2.55, -0.50], [-3.45, -0.90]],
    'sense>maeh0': [[-1.42, -0.40]], 'maeh1>maeh2': [[4.20, -2.70]], 'maeh3>maeh4': [[-1.20, -0.80]], 'maeh5>maeh6': [[4.20, 1.10]], 'maeh7>sense': [[-1.20, 2.60]], 'maeh3>sense': [[-1.38, -0.80]], 'sense>schwad0': [[-1.42, -0.40]], // am Ende der Bahn um das stehende Korn herum
    'schwad2>schwad3': [[4.15, -2.40], [4.35, -1.25], [4.05, -0.95]], 'schwad6>schwad7': [[4.15, 1.40], [4.35, 2.55], [4.05, 2.85]], 'bund0>schwad4': [[-0.90, -0.30], [-1.20, 0.30]], 'schwad0>bund0': [[3.75, -2.85], [4.15, -2.40], [4.35, -1.25], [4.05, -0.95]], 'schwad4>bund1': [[3.75, 0.95], [4.15, 1.40], [4.35, 2.55], [4.05, 2.85]], 'sense>holt': [[-1.56, 0.90], [-1.50, -0.20]], // hinter dem Mäher her, um die Garbe herum, am Binder vorbei
    // Zum Mittag: Was er eben noch brauchte, liegt schon, was daneben steht, nicht unbedingt
    ...felder([acker.map(p => [p + '>mittag', [...hinten(EIN[p]), ...(p === 'schwad0' || p === 'maeh0' || p === 'bund0' ? [] : EIN[p][0] === OBEN ? [[-1.42, -0.50]] : [])]]), ['sense', 'rand0', 'rand3', 'rand4'].map(p => [p + '>mittag', [[-1.42, 0.45]]])]),
    // Beim Säen steht auf der anderen Hälfte vielleicht noch das Korn: am Rand entlang und in der eigenen Reihe hinein
    ...felder(SAAT.flatMap(([, z], i) => ['saat', 'egge'].map(a => ['tor', 'sense', 'tenne', 'puppe', 'mittag', 'holt'].map(p => [p + '>' + a + i, [...(p === 'tor' ? [RAND] : p === 'tenne' ? [[-1.52, -0.30]] : p === 'puppe' ? [[-1.50, 2.30]] : p === 'mittag' ? [[-1.42, i < 3 ? -0.30 : 0.45]] : []), ...(i < 3 && (p === 'tor' || p === 'puppe') ? [[-1.68, 1.00], [-1.42, -0.40]] /* hinter dem herum, der an der Kante mäht */ : []), [i < 3 ? -1.36 : -1.50, z]]])))), 'schwad3>mittag': [[-1.38, -0.80]], 'bund1>mittag': [[-0.80, 2.20], UNTEN], 'puppe>mittag': [[-1.50, 2.30], [-1.42, 0.45]], 'holt>mittag': [[-1.50, -0.30]],
  },
  mittag: [[-2.95, -0.45, S], [-2.05, 0.10, S]], fest: 1, raus: acker, ein: { ...EIN, tor: [RAND], holt: [[-1.50, -0.20]], tenne: [[-1.52, -0.30]], puppe: [[-1.50, 2.30]], ...Object.fromEntries(SAAT.map(([, z], i) => ['saat' + i, [[i < 3 ? -1.36 : -1.50, z]]])) }, wechsel: 2, /* kein wuchs: Wann geerntet wird, sagt allein die Reife (js/sim/reife.js) */
  phasen: [
    [{ kette: [0, 1, 2, 3, 4, 5].map(i => ({ p: 'saat' + i, a: 'sow', t: 17, zuende: 1, tx: 'Sät Weizen' })) }, { kette: [0, 1, 2, 3, 4, 5].map(i => ({ p: 'egge' + i, a: 'hacken', t: 12, tx: 'Zieht Erde über die Saat' })) }],
    [
      { kette: [0, 1, 2].map(i => ({ p: 'rand' + i, a: 'hacken', t: 24, tx: 'Hackt Disteln am Rand' })) }, { kette: [3, 4, 5].map(i => ({ p: 'rand' + i, a: 'ernten', wz: [], t: 20, tx: 'Zieht Unkraut' })) },
      { kette: [{ p: 'tenne', a: 'sweep', t: 70, tx: 'Fegt die Tenne' }] }, { kette: [{ p: 'sense', a: 'wetzen', t: 60, tx: 'Wetzt die Sense' }] },
    ],
    [
      { kette: [{ p: 'sense', a: 'heb', auf: ['sense', 1], tx: 'Holt die Sense' }, ...maehen(SCHNITTE), { p: 'sense', a: 'setz', ab: 1, tx: 'Stellt die Sense ab' }, { p: 'holt', a: 'heb', braucht: ['#g0', 200], auf: ['ware'], tx: 'Schultert die Garbe' }] },
      { kette: [{ p: 'seile', a: 'binden', wz: [], t: 80, tx: 'Dreht Strohseile' }, ...haeufen(0), ...haeufen(1), { p: 'bund1', a: 'heb', auf: ['ware'], tx: 'Schultert die Garbe' }, fasst(0), fasst(1)] },
    ],
    [kornallein(0), kornallein(1)],
  ],
  // Winter: Der eine drischt auf der Tenne, der andere gabelt davor und holt Garben herbei, jeder an eigenen Stellen. drusch: so viele Takte dauert ein Gang allein und zu zweit, damit er so viel einbringt wie das Feld in dieser Zeit
  drusch: [690, 1180],
  mit: {
    drusch0: [...[0, 1, 2, 3, 4].flatMap(i => [{ p: 'dresch', a: 'dreschen', wz: ['flegel'], t: 70, ...(i ? {} : { rest: 1 }), tx: 'Drischt Korn vom Herbst' }, { p: 'dresch', a: 'sweep', t: 56, tx: 'Kehrt die Körner zusammen' }]), { p: 'dresch', a: 'griff', wz: [], t: 48, tx: 'Bindet zusammen, was fertig ist' }, { p: 'dresch', a: 'heb', auf: ['ware'], tx: 'Trägt Korn aus der Scheune' }],
    drusch1: [...[0, 1, 2, 3].flatMap(i => [{ p: 'puppe', a: 'griff', t: 72, tx: 'Holt Garben vom Stapel' }, { p: 'gabel', a: 'sweep', t: 78, ...(i ? {} : { rest: 1 }), tx: 'Gabelt das Stroh beiseite' }, ...(i % 2 ? [{ p: 'sense', a: 'wetzen', t: 60, tx: 'Wetzt die Sense' }] : [])]), { p: 'puppe', a: 'griff', t: 48, tx: 'Bindet zusammen, was fertig ist' }, { p: 'puppe', a: 'heb', auf: ['ware'], tx: 'Trägt Korn aus der Scheune' }],
  },
  neben: [{ p: 'puppe', a: 'griff', t: 64, tx: 'Stellt Garben auf' }, { p: 'tenne', a: 'sweep', t: 70, tx: 'Fegt die Tenne' }, { p: 'sense', a: 'wetzen', t: 60, tx: 'Wetzt die Sense' }],
};

// ---------- Dauerpflanzen: Apfelgarten, Hopfen, Wein ----------
// PFLUECKT: je Stück, welche Pflanzen (Nummern aus plantCells, Reihe für Reihe) bei welchem Schritt der Kette leer werden. Danach zeichnet js/render/werkstueck-hof.js das Feld
const spalten = (a, b) => [[9, 8, 7], [6, 5, 4, 3], [2, 1, 0]].map(R => R.flatMap(j => [4 * j + a, 4 * j + b])), schritte = (L, von) => Object.fromEntries(L.map((q, i) => [von + i, q]));
export const REIFT = { korn: [580, 450], kurz: 450, reserve: 260 }; // Takte von der Saat bis zur Reife, allein und zu zweit, auch bei reicher Ernte nie unter kurz, und so viel früher als der Winter muss es damit fertig sein. Bei Obst, Wein und Hopfen steht reift im Regiebuch: so lange braucht ein Baum, ein Stock, eine Ranke, bis sie wieder voll hängt. gang: so viele Takte dauert ein Gang der Ernte mindestens
export const PFLUECKT = {
  orchard: [3, 2, 1, 0].map(j => ({ 2: [2 * j], 3: [2 * j + 1] })),
  hopyard: [schritte([[16, 20, 24, 17], [21, 25, 18, 22, 26], [19, 23, 27, 15, 14]], 2), schritte([[8, 4, 0, 12], [9, 5, 1, 13, 10], [6, 2, 11, 7, 3]], 2)],
  vineyard: [schritte(spalten(0, 1), 2), schritte(spalten(2, 3), 2)],
};
// Gesammelt wird in den Handkorb am linken Arm. Er steht neben dem großen Korb oder der Kiepe bereit, wandert mit, wird darüber ausgekippt und wieder hingestellt. ARM: so weit links und vor ihm steht er
export const ARM = [0.20, 0.02];
const nimmHand = p => ({ p, a: 'heb', auf: ['handkorb', 1], tx: 'Nimmt den Handkorb' }), kippe = (p, tx, h) => ({ p, a: 'heb', t: SCHWER, h, auf: ['handkorb', 1], tx }), stellHand = p => ({ p, a: 'setz', ab: 1, tx: 'Stellt den Handkorb ab' });
// Apfelgarten: vier Reihen zu zwei Bäumen, die vordere zuerst. Der große Korb bleibt am Tor stehen
export const OBST = { reihe: [2.535, 0.845, -0.845, -2.535] };
const obstplatz = felder(OBST.reihe.map((z, s) => [['links' + s, [1.04, rund(z + 0.30), Math.atan2(0.63 - 1.04, -0.30)]], ['rechts' + s, [2.02, rund(z + 0.30), Math.atan2(2.43 - 2.02, -0.30)]]]));
const obstgasse = [-0.36, 3.22], links = [[-1.32, 2.86], [-1.60, 2.35]]; // Auch bei Erntereife auf halbem Weg bleibt der direkte Rückweg zum großen Korb neben dem Handkorb frei.
const obstweg = felder(OBST.reihe.map((z, s) => ['links', 'rechts'].flatMap(p => [['korb', s ? [...links, [-0.45, 1.95]] : [[-0.95, 3.28]]], ['tor', s ? [obstgasse, [-0.36, 2.70]] : []], ['mittag', s > 1 ? [[-0.36, 1.525]] /* am Sortiertisch und an der Bank vor dem Haus vorbei */ : s ? [] : [[-0.36, 2.40]]], ['tisch', s ? [] : [[-0.36, 2.40]]]].map(([von, L]) => [`${von}>${p}${s}`, [...L, s ? [-0.36, rund(z + 0.68)] : obstgasse]]))));
const obst = {
  platz: { ...obstplatz, korb: [-0.95, 2.92, O], tisch: [-0.52, 0.86, W], traufe: [-0.62, -1.90, S] }, weg: { ...obstweg, 'tor>korb': [[-1.0, 3.3]], 'tisch>korb': [[-0.55, 1.90], ...links.slice().reverse()], 'traufe>korb': [[-0.36, -1.20], [-0.36, 0.10], [-0.52, 0.86], [-0.55, 1.90], ...links.slice().reverse()], 'korb>mittag': links, 'tor>tisch': [obstgasse, [-0.36, 2.40]], 'tor>traufe': [obstgasse, [-0.36, 2.40], [-0.52, 0.86], [-0.36, 0.10], [-0.36, -1.20]] },
  mittag: [[-1.42, 1.75, S]], gefaess: ['korb', 'korb'], stueck: 1, wechsel: 2, wuchs: 4.8, wuchsErst: 0.93, reift: 1500, gang: 470,
  phasen: [null, [
    { kette: [0, 1].map(s => ({ p: 'links' + s, a: 'hacken', t: 24, tx: 'Hackt um die Stämme' })) }, { kette: [2, 1].map(s => ({ p: 'rechts' + s, a: 'griff', wz: ['messer'], t: 24, tx: 'Schneidet Wasserschosse' })) },
    { kette: [1, 0].map(s => ({ p: 'rechts' + s, a: 'ernten', wz: [], t: 20, tx: 'Liest Fallobst auf' })) }, { kette: [{ p: 'tisch', a: 'griff', t: 48, tx: 'Sortiert Äpfel' }] },
  ], OBST.reihe.map((_, s) => ({ kette: [
    { p: 'korb', a: 'setz', falls: 'korb', ab: 1, tx: 'Stellt den großen Korb ab' }, nimmHand('korb'),
    { p: 'links' + s, a: 'pluck', t: 32, ganz: 1, wird: ['handapfel', 1], tx: 'Pflückt Äpfel' }, { p: 'rechts' + s, a: 'pluck', t: 32, ganz: 1, tx: 'Pflückt Äpfel' },
    kippe('korb', 'Schüttet die Äpfel in den Korb'), stellHand('korb'),
    { p: 'korb', a: 'heb', auf: ['ware'], tx: 'Hebt den vollen Korb auf' },
  ] }))],
  neben: [{ p: 'tisch', a: 'griff', t: 64, tx: 'Sortiert Äpfel' }, { p: 'traufe', a: 'griff', t: 56, tx: 'Flickt einen Korb' }],
};

// ---------- Fischer ----------
// Am Wasser stellt er den Korb ab und angelt einen Fisch nach dem anderen hinein (js/sim/jobs.js, PLAN.fish, der Platz hängt an der Karte). An der Hütte wird ausgenommen, der Korb steht so lange neben ihm
const fischer = {
  platz: { korb: [0.30, 0.76, O], tisch: [0.30, 0.99, O], netz: [-0.70, 1.52, N], boot: [0.42, 0.12, 2.2] },
  weg: {
    'korb>netz': [[0.10, 1.50]], 'tisch>netz': [[0.0, 1.45]],
    // Zur Treppe am Steg zwischen Netzpfosten und Putztisch hindurch.
    'tor>drin': [[0.08, 0.76]], 'netz>drin': [[0.08, 1.50], [0.08, 0.76]],
    'tisch>drin': [[0.13, 0.74]], 'boot>drin': [[0.17, 0.60]], 'mittag>drin': [[0.08, 0.65]],
    'boot>tor': [[0.10, 0.65]], 'tisch>tor': [[0.10, 1.12]],
  },
  mittag: [[0.16, 0.42, S]], gefaess: ['korb', 'korb'],
  rollen: [{ kette: [{ p: 'korb', a: 'setz', h: 0.405, ab: 1, tx: 'Stellt den Fang ab' }, { p: 'tisch', a: 'saw', wz: ['dagger'], t: 42, rest: 1, tx: 'Nimmt die Fische aus' }, { p: 'korb', a: 'heb', h: 0.405, auf: ['ware'], tx: 'Nimmt den Korb auf' }] }],
  neben: [{ p: 'netz', a: 'griff', t: 72, tx: 'Flickt das Netz' }, { p: 'boot', a: 'griff', t: 64, tx: 'Teert das Boot' }],
  regung: [{ nach: 1, a: 'pruefen', t: 14, je: 5, tx: 'Prüft den Fang' }],
};

// ---------- Zeidlerei ----------
const zeideln = n => ({ kette: [
  { p: 'tisch', a: 'heb', h: 0.4, auf: ['schuessel', 1], tx: 'Nimmt die Wabenschüssel' },
  { p: n, a: 'setz', ab: 1, tx: 'Stellt die Schüssel vor die Körbe' },
  { p: n, a: 'griff', wz: ['rauchtopf'], t: 32, tx: 'Räuchert die Bienen ein' },
  { p: n, a: 'griff', wz: ['messer'], t: 56, tx: 'Schneidet Waben heraus' },
  { p: n, a: 'heb', auf: ['waben', 1], tx: 'Hebt die volle Schüssel auf' },
  { p: 'tisch', a: 'setz', h: 0.4, ab: 1, tx: 'Trägt die Waben zum Tisch' },
  { p: 'tisch', a: 'knead', t: 100, rest: 1, tx: 'Presst den Honig aus' },
  { p: 'wachs', a: 'griff', wz: [], t: 40, tx: 'Formt Wachsscheiben' },
  { p: 'wachs', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt Wachs und Honig mit' },
] });
const zeidler = {
  platz: { tisch: [-1.08, -0.32, S], wachs: [-0.82, -0.32, S], hinten: [1.36, -1.46, N], rechts: [1.42, 0.02, O], links: [-1.50, 1.18, W], bank: [-0.35, 1.30, S] },
  weg: { 'tisch>hinten': [[-0.45, -0.30], [0.10, -0.25], [0.72, -1.30]], 'tisch>rechts': [[-0.40, -0.24]], 'tisch>links': [[-0.42, -0.24], [-0.42, 0.60], [-1.10, 1.05]], 'wachs>hinten': [[-0.45, -0.30], [0.10, -0.25], [0.72, -1.30]], 'wachs>rechts': [[-0.40, -0.24]], 'wachs>links': [[-0.42, -0.24], [-0.42, 0.60], [-1.10, 1.05]], 'hinten>links': [[0.72, -1.30], [0.10, -0.25], [-0.42, 0.60], [-1.10, 1.05]], 'tor>tisch': [[-0.20, 1.6], [-0.42, -0.10]], 'tor>wachs': [[-0.20, 1.6], [-0.42, -0.10]], 'tisch>mittag': [[-0.42, -0.20]], 'wachs>mittag': [[-0.42, -0.20]] },
  mittag: [[-0.42, 0.92, S]], wechsel: 1, zeit: 0.94,
  rollen: [zeideln('hinten'), zeideln('rechts'), zeideln('links')],
  zugleich: 'honey', // steht auf der Wachskiste und geht vom ersten Lager gleich zum zweiten
  neben: [{ p: 'links', a: 'griff', wz: ['rauchtopf'], t: 64, tx: 'Schaut nach dem Schwarm' }, { p: 'tisch', a: 'griff', wz: [], t: 56, tx: 'Bindet Hauben aus Stroh' }],
  regung: [{ nach: 6, a: 'strecken', t: 24, je: 5, tx: 'Wischt sich die Hände ab' }],
};

// Hopfen und Wein: Die Kiepe steht hinter ihm, so nimmt er sie auf den Rücken. hinter: so weit
export const KIEPE = { hinter: 0.20, wein: [0.80, 2.50], wein0: [-0.92, 2.40], hopfen: [-1.02, 1.86] };
// Pfähle bei x = -0.18, 0.94, 2.06, 3.18. Die rechte Hand greift jeweils 0.08 neben der Blickachse.
const hopfengasse = [1.41, -1.41], hopfen = {
  platz: { ...felder(hopfengasse.map((z, s) => [-0.26, 1.02, 3.10].map((x, i) => [`ranke${i}${s}`, [x, z, i % 2 ? S : N]]))), kiepe: [KIEPE.hopfen[0], KIEPE.hopfen[1] - KIEPE.hinter, N], fuellen: [KIEPE.hopfen[0] - 0.29, KIEPE.hopfen[1], O], horde: [-1.10, 0.96, W], horde2: [-1.10, 0.10, W] },
  weg: { ...felder(hopfengasse.map((z, s) => [0, 1, 2].flatMap(i => ['kiepe', 'fuellen', 'horde', 'horde2', 'mittag', 'tor'].map(p => [`${p}>ranke${i}${s}`, [...(p === 'tor' ? [[-0.62, 2.8]] : p === 'fuellen' ? [[-0.94, 1.56]] : []), [-0.62, z]]])))), 'tor>kiepe': [[-0.62, 2.8]], 'tor>horde': [[-0.62, 2.8], [-0.70, 1.5]], 'tor>horde2': [[-0.62, 2.8], [-0.70, 1.5]], 'tor>fuellen': [[-0.62, 2.8], [-0.62, 1.60], [-0.94, 1.56]], 'fuellen>mittag': [[-0.94, 1.56]], 'fuellen>horde2': [[-0.94, 1.56]] },
  mittag: [[-1.02, -1.12, S]], gefaess: ['kiepe', 'kiepe'], stueck: 1, wechsel: 2, wuchs: 2.0, wuchsErst: 1.05, reift: 950, gang: 460,
  phasen: [null, [
    { kette: [0, 1].map(i => ({ p: `ranke${i}0`, a: 'griff', wz: [], t: 24, tx: 'Bindet Ranken an' })), ab: 0.15 /* vorher sind die Stangen kahl */ }, { kette: [2, 1].map(i => ({ p: `ranke${i}1`, a: 'hacken', t: 24, tx: 'Häufelt Erde an' })) }, { kette: [{ p: 'horde2', a: 'griff', wz: [], t: 48, tx: 'Wendet die Dolden' }] },
  ], [0, 1].map(s => ({ kette: [
    { p: 'kiepe', a: 'setz', falls: 'kiepe', ab: 1, tx: 'Stellt die Kiepe ab' }, nimmHand('fuellen'),
    ...[0, 1, 2].map(i => ({ p: `ranke${i}${s}`, a: 'pluck', t: 32, ganz: 1, ...(i ? {} : { wird: ['handdolde', 1] }), tx: 'Zupft Dolden von den Ranken' })),
    kippe('horde', 'Schüttet die Dolden auf die Horde', 0.4), { p: 'horde', a: 'griff', wz: [], t: 24, wird: ['handdolde', 1], tx: 'Nimmt gedarrten Hopfen auf' },
    kippe('fuellen', 'Füllt die Kiepe'), stellHand('fuellen'),
    { p: 'kiepe', a: 'heb', auf: ['ware'], tx: 'Schultert die Kiepe' },
  ] }))],
  neben: [{ p: 'horde2', a: 'griff', wz: [], t: 64, tx: 'Wendet die Dolden' }, { p: 'horde', a: 'griff', wz: [], t: 56, tx: 'Liest Blätter aus' }],
};
const wein = {
  platz: { ...felder(KIEPE.wein.map((x, s) => [1.75, 0, -1.75].map((z, i) => [`rebe${i}${s}`, [x, z, i % 2 ? O : W]]))), kiepe: [KIEPE.wein0[0], KIEPE.wein0[1] + KIEPE.hinter, S], fuellen: [KIEPE.wein0[0] - 0.29, KIEPE.wein0[1], O] },
  weg: { ...felder(KIEPE.wein.map((x, s) => [0, 1, 2].flatMap(i => ['kiepe', 'fuellen', 'tor', 'mittag'].map(q => [`${q}>rebe${i}${s}`, [...(q === 'fuellen' ? [[-1.10, 2.80]] : []), [-0.40, 2.98], [x, 3.00]]])))), 'tor>kiepe': [[-0.60, 3.1]], 'tor>fuellen': [[-0.60, 3.1], [-1.10, 2.80]], 'kiepe>mittag': [[-0.60, 2.55], [-0.60, 1.90]], 'fuellen>mittag': [[-1.45, 2.25], [-1.30, 1.70]] },
  mittag: [[-0.92, 1.30, S]], gefaess: ['kiepe', 'kiepe'], stueck: 1, wechsel: 2, wuchs: 2.1, wuchsErst: 1.08, reift: 850, gang: 430,
  phasen: [null, [
    { kette: [0, 1].map(i => ({ p: `rebe${i}0`, a: 'griff', wz: ['messer'], t: 24, tx: 'Bindet Reben auf' })) }, { kette: [0, 1].map(i => ({ p: `rebe${i}1`, a: 'hacken', t: 24, tx: 'Hackt die Gasse' })) }, { kette: [1, 2].map(i => ({ p: `rebe${i}0`, a: 'griff', wz: [], t: 24, tx: 'Bricht Laub aus' })) },
  ], [0, 1].map(s => ({ kette: [
    { p: 'kiepe', a: 'setz', falls: 'kiepe', ab: 1, tx: 'Stellt die Kiepe ab' }, nimmHand('fuellen'),
    ...[0, 1, 2].map(i => ({ p: `rebe${i}${s}`, a: 'griff', wz: ['messer'], t: 24, ganz: 1, ...(i ? {} : { wird: ['handtraube', 1] }), tx: 'Schneidet Trauben' })),
    kippe('fuellen', 'Schüttet die Trauben in die Kiepe'), stellHand('fuellen'),
    { p: 'kiepe', a: 'heb', auf: ['ware'], tx: 'Schultert die Kiepe' },
  ] }))],
  neben: [{ p: 'kiepe', a: 'griff', wz: ['messer'], t: 56, tx: 'Schärft das Rebmesser' }],
};

// ---------- Jäger, Förster ----------
const jaeger = {
  platz: { tisch: [-0.06, 0.74, O], fell: [0.34, 1.46, 0.6] }, weg: { 'tisch>fell': [[-0.08, 1.46]] }, mittag: [[-0.62, 0.72, S]], zeit: 0.95,
  rollen: [{ kette: [
    { p: 'tisch', a: 'setz', t: SCHWER, h: 0.4, ab: 1, tx: 'Legt das Wild auf den Tisch' }, { p: 'tisch', a: 'saw', wz: ['dagger'], t: 42, tx: 'Zieht die Decke ab' },
    { p: 'tisch', a: 'hammer', wz: ['beil'], t: 70, rest: 1, tx: 'Zerlegt das Wild' }, { p: 'tisch', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt das Fleisch auf' },
  ] }],
  mit: { hide: [{ p: 'tisch', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt die Decke mit' }], venison: [{ p: 'tisch', a: 'heb', h: 0.4, auf: ['ware'], tx: 'Nimmt das Wildbret mit' }] },
  neben: [{ p: 'fell', a: 'griff', wz: ['dagger'], t: 64, tx: 'Schabt ein Fell' }, { p: 'tisch', a: 'wetzen', t: 60, tx: 'Wetzt das Messer' }],
  regung: [{ nach: 1, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
};
const foerster = { // gepflanzt wird draußen (js/sim/jobs.js, PLAN.plant)
  platz: { beet: [0.35, 1.02, O], klein: [0.33, 0.20, O], bank: [-0.30, 0.72, S] }, weg: {}, mittag: [[-0.30, 0.72, S]],
  rollen: [{ kette: [{ p: 'beet', a: 'dig', t: 26, rest: 1, tx: 'Sticht einen Setzling aus' }, { p: 'beet', a: 'heb', auf: ['sapling', 1], tx: 'Hebt den Setzling heraus' }] }],
  neben: [{ p: 'klein', a: 'pour', t: 52, tx: 'Gießt die Saat' }, { p: 'beet', a: 'hacken', t: 60, tx: 'Lockert die Beete' }],
};

export const HOEFE = {
  hunter: jaeger, forester: foerster,
  hopyard: hopfen, vineyard: wein,
  fisher: fischer, bees: zeidler,
  orchard: obst,
  wheat: korn,
  dairy: kuehe,
  piggery: schweine,
  sheep: schafe,
  cabbage: {
    platz: { ...krautplatz, korb: [0.50, 2.30, O], fass: [-0.17, -0.90, W], eimer: [0.02, -0.72, W] }, weg: { ...krautweg, ...krautmittag }, mittag: [[-1.22, -0.52, S]], gefaess: ['korb', 'korb'], stueck: 1, umlauf: 2, wechsel: 2, wuchs: 1.02,
    phasen: [
      [krautsaat([5, 4, 3]), krautsaat([2, 1, 0])], // nach der wievielten Ernte: erst das hintere, dann das vordere Beet
      [
        { kette: [0, 3, 4].map(j => ({ p: 'ost' + j, a: 'hacken', t: 26, tx: 'Hackt zwischen den Reihen' })) },
        { kette: [{ p: 'eimer', a: 'heb', auf: ['eimer', 1], tx: 'Nimmt den Eimer' }, { p: 'fass', a: 'tauchen', t: 22, wird: ['bucket', 1], tx: 'Schöpft Wasser' }, { p: 'ost3', a: 'pour', t: 26, wird: ['eimer', 1], tx: 'Gießt das Kraut' }, { p: 'eimer', a: 'setz', ab: 1 }] },
        { kette: [3, 0, 1].map(j => ({ p: 'kopf0' + j, a: 'ernten', wz: [], t: 20, tx: 'Liest Raupen ab' })) },
      ],
      [0, 1, 2, 3, 4, 5].map(krauternte),
    ],
    neben: [{ p: 'eimer', a: 'sweep', t: 60, tx: 'Kehrt vor der Hütte' }, { p: 'fass', a: 'griff', t: 48, tx: 'Wäscht das Messer' }],
  },
};
// Vom Tor zur Haustür, wo es geradeaus durch Beet, Kessel oder Bienenstand ginge: Wer weit weg wohnt, schläft in der Kammer am Hof (kammer in js/sim/tageslauf.js), Jäger und Förster immer
for (const [t, W] of Object.entries({ wheat: [[-2.15, 0.45]], cabbage: [[-0.36, 2.22], [-0.75, 2.06], [-0.75, -0.38]], hopyard: [[-2.1, 1.75], [-2.55, 1.3], [-2.55, -0.35]], vineyard: [[-1.85, 0.1], [-2.15, -0.2]], dairy: [[-1.45, 0.55]], bees: [[0, 0.6], [-0.6, -0.3]], forester: [[-0.2, 1.1], [-0.4, 0.9]], hunter: [[-0.6, 1.1]] })) HOEFE[t].weg['tor>drin'] = W;
HOEFE.forester.weg['klein>drin'] = [[0.23, 0.6]];
