// Handverlesene Karten. players 1 = Freies Bauen, sonst Gefecht bis zu so vielen Burgen. diff: 1 gemütlich, 2 lebhaft, 3 knifflig.
// gen geht unverändert an generate() in js/sim/mapgen.js.
const K = (id, n, d, players, size, diff, gen) => ({ id, n, d, players, size, diff, art: players > 1 ? 'gefecht' : 'bauen', gen: { name: n, size, players, ...gen } });

export const MAPS = [
  // ---------- Zwei Burgen ----------
  K('zwei-brueder', 'Zwei Brüder', 'Ein Tal, zwei Burgen und dazwischen eine Enge. Morgens winkt man sich zu, mittags zählt man die Bogenschützen.', 2, 128, 1, { template: 'tal', seed: 51, turn: 0, season: 0, rich: 0.6, woods: 0.55, wild: 0.3, sites: 2, camps: 0 }),
  K('krummes-wasser', 'Krummes Wasser', 'Der Fluss nimmt jede Kurve doppelt und hat dabei zwei alte Arme vergessen. Drei Furten gibt es, und jede liegt falsch.', 2, 160, 2, { template: 'fluss', seed: 77, turn: 0, season: 1, rich: 0.55, woods: 0.5, wild: 0.5, sites: 4, camps: 1, ops: [
    { op: 'river', pts: [[-5, 96], [18, 104], [40, 92], [52, 74], [70, 66], [84, 80], [82, 100], [100, 108], [116, 92], [120, 70], [140, 62], [165, 70]], w: 4.2, fords: [0.13, 0.5, 0.86], wob: 3 },
    { op: 'lake', pts: [[60, 98, 3.4], [55, 104, 3.6], [57, 111, 3.2], [64, 114, 2.8]] }, { op: 'lake', pts: [[104, 62, 3], [98, 56, 3.4], [100, 49, 3]] }] }),
  K('nebeljoch', 'Nebeljoch', 'Zwischen den Nachbarn steht ein Berg, und er lässt nur an zwei Stellen mit sich reden.', 2, 160, 2, { template: 'gebirge', seed: 4, turn: 0, season: 2, rich: 0.6, woods: 0.6, wild: 0.6, sites: 3, camps: 1 }),
  K('spiegelsee', 'Spiegelsee', 'In der Luftlinie ein Katzensprung, zu Fuß ein halber Tag. Der See hat beide Burgen im Blick und verrät nichts.', 2, 160, 1, { template: 'see', seed: 3, turn: 0, season: 1, rich: 0.55, woods: 0.6, wild: 0.5, sites: 4, camps: 1 }),
  K('baerenwinkel', 'Bärenwinkel', 'So viel Wald, dass man die andere Burg erst am Rauch erkennt. Die Bären sind friedlich, die Köhler weniger.', 2, 160, 3, { template: 'wald', seed: 9, turn: 2, season: 2, rich: 0.45, woods: 0.7, wild: 1, sites: 3, camps: 2 }),
  // ---------- Drei Burgen ----------
  K('dreiwasser', 'Dreiwasser', 'Drei Flüsse treffen sich in der Mitte und streiten, wer hier wohin fließt. Die Burgen halten es genauso.', 3, 160, 2, { template: 'furt', seed: 12, turn: 0, season: 0, rich: 0.55, woods: 0.5, wild: 0.4, sites: 4, camps: 1 }),
  K('irrlichtfilz', 'Irrlichtfilz', 'Trockene Inseln im Moor, dazwischen Wege, die man besser nicht verlässt. Pech gibt es reichlich, Glück eher selten.', 3, 160, 3, { template: 'moor', seed: 13, turn: 0, season: 2, rich: 0.5, woods: 0.45, wild: 0.6, sites: 4, camps: 1 }),
  K('tafelstein', 'Tafelstein', 'Oben auf der Tafel liegt das Eisen, unten sitzen drei Burgen mit Appetit.', 3, 192, 2, { template: 'hochebene', seed: 15, turn: 0, season: 1, rich: 0.6, woods: 0.5, wild: 0.5, sites: 5, camps: 1 }),
  // ---------- Vier Burgen ----------
  K('marktinsel', 'Marktinsel', 'Der Fluss teilt sich und umarmt eine Insel voller Weiler. Umarmen möchten sie auch die vier Burgen am Ufer.', 4, 192, 2, { template: 'fluss', seed: 21, turn: 0, season: 0, rich: 0.55, woods: 0.5, wild: 0.4, sites: 6, camps: 1, ops: [
    { op: 'river', pts: [[-5, 92], [24, 98], [50, 94], [70, 76], [96, 66], [122, 74], [142, 96], [168, 98], [197, 92]], w: 3.8, fords: [0.12, 0.5, 0.88], wob: 4 }, { op: 'river', pts: [[48, 95], [66, 114], [94, 126], [120, 118], [143, 97]], w: 3.4, fords: [0.5], wob: 4 },
    { op: 'site', x: 86, z: 92, good: 'ale', n: 5, name: 'Oberwörth' }, { op: 'site', x: 108, z: 101, good: 'iron', n: 3, name: 'Unterwörth' }] }),
  K('kesselgrund', 'Kesselgrund', 'Vier Kessel, vier Pässe und in der Mitte ein Weiher, an dem niemand gern allein trinkt.', 4, 192, 3, { template: 'gebirge', seed: 11, turn: 0, season: 3, rich: 0.6, woods: 0.55, wild: 0.6, sites: 5, camps: 2 }),
  K('vier-linden', 'Vier Linden', 'Offenes Bauernland, kein Berg und keine Ausrede. Hier gewinnt, wer die Mauern früher anfängt als den Streit.', 4, 160, 1, { template: 'flach', seed: 17, turn: 0, season: 1, rich: 0.6, woods: 0.45, wild: 0.3, sites: 4, camps: 0 }),
  K('krebssee', 'Krebssee', 'Ein See, eine Insel, vier Burgen und genau eine Uferstraße. Wer sie sperrt, macht sich drei Feinde auf einmal.', 4, 192, 2, { template: 'see', seed: 12, turn: 0, season: 1, rich: 0.55, woods: 0.55, wild: 0.5, sites: 6, camps: 1 }),
  K('kreuztal', 'Kreuztal', 'Vier Täler laufen auf eine Wegkreuzung zu. Der Wirt dort verdient an jedem Krieg zweimal.', 4, 192, 2, { template: 'gebirge', seed: 23, turn: 0, phase: 0.5, season: 2, rich: 0.55, woods: 0.6, wild: 0.5, sites: 5, camps: 1, drop: ['lakes'], ops: [{ op: 'site', x: 96, z: 96, good: 'ale', n: 5, name: 'Wirtsau' }] }),
  // ---------- Fuenf und sechs Burgen ----------
  K('fuenf-kuppen', 'Fünf Kuppen', 'Jede Burg hat ihren eigenen Hügel. Neid gibt es trotzdem, der Hügel gegenüber sieht immer höher aus.', 5, 224, 2, { template: 'wald', seed: 11, turn: 0, season: 0, rich: 0.55, woods: 0.35, wild: 0.4, sites: 5, camps: 1, mound: 3.4, ops: [{ op: 'forest', x: 168, z: 138, r: 8, k: ['beech', 'oak'], d: 0.45 }] }),
  K('sternmoos', 'Sternmoos', 'Fünf Dämme laufen im Moor zu einem Stern zusammen. Von oben sieht das hübsch aus, von unten vor allem nass.', 5, 192, 3, { template: 'moor', seed: 33, turn: 0, season: 3, rich: 0.55, woods: 0.45, wild: 0.6, sites: 6, camps: 2, ops: [{ op: 'site', x: 97, z: 95, good: 'pitch', n: 4, name: 'Fünfwegen' }] }),
  K('seeumgang', 'Seeumgang', 'Einmal rund um den See sind es sechs Burgen, sechs Zölle und ein sehr müder Bote.', 6, 224, 2, { template: 'see', seed: 18, turn: 0, season: 1, rich: 0.5, woods: 0.5, wild: 0.5, sites: 7, camps: 2 }),
  K('rossgrat', 'Rossgrat', 'Ein langer Bergrücken, drei Sättel, je drei Burgen im Norden und im Süden. Geredet wird nur mit der eigenen Seite.', 6, 224, 3, { template: 'wald', seed: 24, turn: 0, season: 2, rich: 0.55, woods: 0.4, wild: 0.6, sites: 7, camps: 2, drop: ['rivers'], ops: [
    { op: 'ridge', pts: [[-10, 106], [36, 116], [84, 106], [132, 116], [184, 106], [234, 114]], w: 19, h: 12.5, pass: [0.17, 0.5, 0.83] }] }),
  K('sechs-am-ufer', 'Sechs am Ufer', 'Drei Burgen mit Seeblick, drei mit Bergblick. Getauscht hat noch keiner freiwillig.', 6, 224, 2, { template: 'kueste', seed: 54, turn: 0, season: 0, rich: 0.5, woods: 0.5, wild: 0.4, sites: 7, camps: 1 }),
  // ---------- Freies Bauen ----------
  K('sonnenleite', 'Sonnenleite', 'Sanfte Hänge, fette Erde und niemand, der einem hineinredet. Nur der Hahn.', 1, 192, 1, { template: 'flach', seed: 51, turn: 0, season: 0, rich: 1, woods: 0.55, wild: 0.4, sites: 4, camps: 0 }),
  K('adlerkanzel', 'Adlerkanzel', 'Ein Felsklotz mit drei Rampen und Platz für eine ganze Stadt. Die Aussicht ist umsonst, der Aufstieg nicht.', 1, 160, 1, { template: 'hochebene', seed: 53, turn: 0, season: 1, rich: 0.8, woods: 0.6, wild: 0.5, sites: 3, camps: 0, ops: [{ op: 'dep', k: 'STONE', x: 45, z: 107, r: 4.5 }] }),
  K('inselruh', 'Inselruh', 'Eine Burg im See, zwei nasse Zufahrten und viel Himmel. Besuch kommt mit hochgekrempelten Hosen.', 1, 192, 1, { template: 'see', seed: 55, turn: 0, season: 1, rich: 0.8, woods: 0.5, wild: 0.4, sites: 4, camps: 0, ops: [
    { op: 'start', i: 0, x: 96, z: 94 }, { op: 'lake', pts: [[88, 88, 52], [108, 106, 50]], isle: [[90, 88, 36], [104, 103, 34]] }, { op: 'gate', x: 5.5, z: 84 }, { op: 'gate', x: 186.5, z: 112 },
    { op: 'road', pts: [[6, 84], [22, 88], [38, 86], [56, 92], [74, 96]] }, { op: 'road', pts: [[186, 112], [170, 106], [154, 104], [136, 98], [118, 97]] }] }),
  K('moosgrund', 'Moosgrund', 'Ein trockener Fleck zwischen Moor und Mückentanz. Wer hier baut, baut entweder klug oder zweimal.', 1, 160, 2, { template: 'moor', seed: 57, turn: 0, season: 2, rich: 0.8, woods: 0.5, wild: 0.6, sites: 3, camps: 1 }),
  K('talschluss', 'Talschluss', 'Auf drei Seiten Berge, auf der vierten der Rest der Welt. Beides hält sich meist zurück.', 1, 160, 1, { template: 'gebirge', seed: 59, turn: 0, season: 3, rich: 0.8, woods: 0.6, wild: 0.6, sites: 3, camps: 0, drop: ['ridges'], ops: [
    { op: 'start', i: 0, x: 76, z: 82 }, { op: 'ridge', pts: [[6, 168], [10, 118], [12, 66], [38, 22], [84, 10], [128, 26], [148, 70], [150, 118], [156, 168]], w: 24, h: 14, pass: [0.5] },
    { op: 'river', pts: [[122, 40], [112, 60], [116, 84], [108, 108], [112, 134], [104, 165]], w: 2.2, fords: [0.42, 0.78], wob: 5, spring: 1 }] }),
  K('fischerbucht', 'Fischerbucht', 'Ein stilles Ufer mit zwei Inseln davor. Die Fische beißen gut und reden wenig, da hat man es schon schlechter getroffen.', 1, 160, 1, { template: 'kueste', seed: 61, turn: 1, season: 1, rich: 0.8, woods: 0.55, wild: 0.4, sites: 3, camps: 0 }),
];
export const mapById = id => MAPS.find(m => m.id === id);
