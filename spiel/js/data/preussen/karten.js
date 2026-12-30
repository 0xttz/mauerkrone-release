// Karten der Marienburg-Kampagne. 3 Meter je Kachel, Norden oben (-z). Der Fluss läuft im Westen von Süden nach Norden.
// KX, KZ = Mitte der Hauptburg (Palast des Hochmeisters) auf der Karte. Alle Ortsangaben der Missionen zählen ab hier: ort(x, z).
export const KX = 98, KZ = 92, N = 224;
export const ort = (x, z) => [KX + x, KZ + z];
const HOCH = 1.5;                                                     // Höhe des Burghügels über dem Fluss
const reihe = (n, f) => Array.from({ length: n }, (_, i) => f(i)), wasser = (x, z, r, k = 'DEEP') => ({ op: 'ter', k, x, z, r });
// Mittellinie der Nogat ab der Burg: leichte Biegung, an der Burg gut zwanzig Kacheln breit
export const nogat = z => -27 + 5 * Math.sin((z - 20) / 46);
// 1410 war der Fluss so flach, dass Wagen hindurchfuhren: zwei Furten, eine im Norden, eine im Süden
export const FURTEN = [-74, 68];
// An den Furten bleibt das Bett auf voller Breite flach. Tiefe Kacheln halten Abstand, sonst graben sie das Ufer zu steil ab. Im Sommer 1410 fuhren hier Wagen durch
const fluss = reihe(75, i => { const z = -KZ + i * 3.1, f = FURTEN.some(q => Math.abs(z - q) < 13); return wasser(KX + nogat(z), KZ + z, f ? 8.5 : 9.5, f ? 'SHALLOW' : 'DEEP'); });
export const marienburgKarte = (o = {}) => ({
  name: 'Marienburg', size: N, seed: 1410, template: 'flach', drop: ['rivers', 'brooks', 'lakes', 'hills', 'ridges'], players: 1, only: true, kahl: true, season: 1, wild: 0.1, rich: 0.3, woods: 0.3, sites: 0, camps: 0, ...o,
  ops: [
    { op: 'start', i: 0, x: KX, z: KZ }, ...[[-75, -50], [-75, 10], [-75, 65], [70, -50], [70, 10], [70, 65], [20, -45], [20, 0], [20, 45], [20, 90]].map(([x, z]) => ({ op: 'flat', x: KX + x, z: KZ + z, r: 46, y: x < 0 ? 0.7 : HOCH })), ...[[-4, -48], [-4, -10], [-4, 30], [30, -45], [30, 0], [30, 30], [55, 0], [55, -45], [20, 60]].map(([x, z]) => ({ op: 'ter', k: 'GRASS', x: KX + x, z: KZ + z, r: 24 })), ...fluss,
    ...[[20, -72], [20, 58], [66, -40], [66, 10], [20, 0], [20, -45], [20, 90]].map(([x, z]) => ({ op: 'clear', x: KX + x, z: KZ + z, r: 30 })),
    { op: 'gate', x: KX + 118, z: KZ - 50 }, { op: 'gate', x: KX + 50, z: KZ + 124 }, { op: 'gate', x: KX - 90, z: KZ + 66 }, { op: 'gate', x: KX + 100, z: KZ + 60 },
    { op: 'road', pts: [[KX + 117, KZ - 50], [KX + 84, KZ - 47], [KX + 54, KZ - 45]] }, { op: 'road', pts: [[KX + 50, KZ + 123], [KX + 42, KZ + 90], [KX + 39, KZ + 47]] }, { op: 'road', pts: [[KX - 89, KZ + 66], [KX - 62, KZ + 40], [KX - 46, KZ + 21]] },
    // Trampelpfade in den Höfen: Schnitztor, Vorburg, Mittelschloss, Hochschloss, dazu Brücktor und Stadttor
    ...[[[44, -43], [34, -44], [26, -41], [26, -34]], [[26, -26], [25, -15], [24, -4], [22, 6]], [[23, 3], [12, 6], [2, 7], [0, 16], [-2, 23]], [[39, 36], [36, 26], [36, 8], [26, 4]]].map(L => ({ op: 'road', pts: L.map(([x, z]) => [KX + x, KZ + z]) })),
    { op: 'glatt', pts: reihe(57, i => [KX + nogat(i * 4 - KZ), i * 4]), r: 16, n: 3 }, // grasige Böschung statt gezackter Felskante
    ...(o.ops || []),
  ],
});
