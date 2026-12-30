// Wie die vier Ereignisse auf dem Platz aussehen. Reine Daten für js/sim/fest.js.
// soll: so viele laufen zusammen (höchstens knapp die Hälfte des Volkes), dauer: so lange geht es, sobald alle da sind, warten: spätestens dann geht es ohne sie los, wo: [Bau, Vorliebe], sonst vor dem Burgtor
// gaeste: Figuren, die über das Kartentor kommen. auftritt je Gast: [Abstand zur Mitte, Winkel, Bewegungen]. tun: [Bewegung, Takte von, bis, Gewicht]. rund: Gedränge zwischen den Buden statt Zuschauer im Halbkreis
// Links und rechts zuerst, mit einer Gasse in der Mitte für die Ankunft.
const RUNDE = [2, 6, 3, 5, 1, 7, 0, 8, 4];
const REDEN = [['talk', 50, 110, 6], ['idle', 25, 60, 3], ['cheer', 10, 18, 1]];
// Einladung, Wechselschritt und Schlussgruß teilen sich einen Takt.
export const REIGEN = { gruss: 18, schritte: 48, schluss: 16, abstand: 0.91, auftakt: 66, pause: 81 };
export const FEST = {
  fair: {
    gut: 1, soll: 12, dauer: 720, warten: 520, klang: 'feast', lied: 'lute_riff', musik: 260, wo: [['market', 4]], rund: 1, kauf: ['bread', 'apple', 'cheese', 'robe', 'fish', 'honey'],
    gaeste: ['oxcart', 'trader', 'jester', 'oxcart', 'trader', 'minstrel'],
    auftritt: [[4.1, -1.9, [['idle', 80, 160, 1]]], [3.0, -1.45, REDEN], [0.1, 0, [['juggle', 130, 260, 6], ['cheer', 10, 20, 1], ['dance', 72, 144, 1]]], [4.1, 1.9, [['idle', 80, 160, 1]]], [3.0, 1.45, REDEN], [1.1, 2.6, [['lute', 160, 280, 5], ['drink', 50, 80, 1]]]],
    tun: [['talk', 40, 90, 6], ['idle', 25, 60, 4], ['cheer', 10, 20, 2], ['drink', 50, 90, 2], ['eat', 45, 80, 2]],
  },
  wedding: {
    gut: 1, soll: 11, dauer: 560, warten: 700, klang: 'bell_church', lied: 'lute_riff', musik: 190, wo: [['minster', 12], ['church', 12], ['chapel', 11], ['abbey', 8], ['kapellenzelt', 8]],
    tun: [['dance', 72, 144, 4], ['cheer', 12, 26, 3], ['drink', 50, 90, 3], ['talk', 30, 70, 3], ['idle', 20, 45, 1]],
  },
  spielmann: {
    gut: 1, plaetze: RUNDE, soll: 6, dauer: 360, warten: 340, lied: 'lute_riff', musik: 150, wo: [['fountain', 4], ['maypole', 5], ['well', 3]],
    auftritt: [[0.38, 0, [['lute', 96, 142, 1]]]],
    tun: [['talk', 35, 55, 1], ['klatschen', 36, 84, 3], ['idle', 27, 55, 2]],
  },
  minstrels: {
    gut: 1, plaetze: RUNDE, soll: 10, dauer: 680, warten: 520, lied: 'lute_riff', musik: 150, wo: [['stage', 5], ['fountain', 4], ['maypole', 4], ['well', 3]],
    gaeste: ['minstrel', 'jester', 'minstrel'],
    auftritt: [[0.55, 1.3, [['lute', 180, 320, 6], ['cheer', 10, 16, 1]]], [0.9, 0, [['juggle', 120, 240, 4], ['dance', 72, 144, 3]]], [0.55, -1.3, [['lute', 160, 300, 6], ['talk', 25, 50, 1]]]],
    tun: [['idle', 40, 90, 3], ['sit', 70, 140, 2], ['klatschen', 36, 96, 4], ['dance', 72, 144, 2], ['talk', 25, 55, 2]],
  },
  geese: {
    soll: 8, dauer: 420, warten: 120, klang: 'geese', lied: 'geese', musik: 130, rund: 0, jagd: 1, wo: [['market', 20]],
    tun: [['cheer', 14, 30, 4], ['talk', 30, 70, 4], ['idle', 25, 60, 3]],
  },
};
// Wer seinen Posten nicht verlässt und wie weit der Ruf reicht
export const GASSE = { weit: 26, bleibt: new Set(['inn', 'guard', 'fire', 'heal', 'priest', 'judge', 'show']) };
