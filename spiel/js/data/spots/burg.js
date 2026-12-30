// Arbeitsplaetze Paket C (Burg): [x, z, Blickrichtung, Bewegung, Hoehe?] relativ zur Gebaeudemitte bei Drehung 0.
// stand: gute Standplaetze fuer Schuetzen auf der Wehrplatte [x, z] (Luecken der Zinnen), Hoehe = BLD[id].top. up: Laufweg der Treppe [x, z, y].
const N = Math.PI, S = 0, T = Math.PI * 2, r2 = v => Math.round(v * 100) / 100; // Blick nach -z, +z
// Lagerfeuer im Hof der Hauptburg, in allen drei Ausbaustufen am selben Ort. Innen sitzen, aussen stehen die Untaetigen
export const FEUER = [-2.2, 2.6], FEUER_ORDEN = [-2.4, 7.2]; // der Palast des Ordens hat keinen Hof, dort brennt es vor der Tür
const ring = (n, r, a0, an, F = FEUER, zMax = 3.78) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * T; return [r2(F[0] + Math.sin(a) * r), r2(Math.min(zMax, F[1] + Math.cos(a) * r)), r2((a + N) % T), an[i % an.length]]; }); // z begrenzt: Abstand zur vorderen Hofmauer
// Standplaetze entlang der Kanten einer n x m Kacheln grossen Wehrplatte
const rand = (n, m) => { const o = []; for (let z = 0; z < m; z++) for (let x = 0; x < n; x++) if (!x || !z || x === n - 1 || z === m - 1) o.push([x - n / 2 + 0.5, z - m / 2 + 0.5]); return o; };
export const SPOTS = {
  keep: { door: [0, 4.95], work: [], idle: [...ring(7, 0.86, 0.25, ['sit']), ...ring(10, 1.36, 0.314, ['idle', 'talk', 'drink', 'idle', 'talk', 'idle']), [2.15, 2.55, 0.6, 'talk'], [2.6, 2.95, -2.5, 'talk'], [2.95, 2.4, -0.4, 'idle'], [2.4, 3.65, S, 'idle'], [3.15, 3.45, -1.2, 'drink'], [0.45, 3.7, -0.5, 'idle'], [-0.35, 3.5, -1.2, 'idle']] },
  'orden:keep': { feuer: FEUER_ORDEN, door: [0, 4.95], work: [], idle: [...ring(7, 0.86, 0.25, ['sit'], FEUER_ORDEN, 99), ...ring(10, 1.36, 0.314, ['idle', 'talk', 'drink', 'idle', 'talk', 'idle'], FEUER_ORDEN, 99), [2.2, 6.2, 0.6, 'talk'], [2.7, 6.6, -2.5, 'talk'], [3.2, 5.8, -0.4, 'idle'], [0.6, 6.9, S, 'idle'], [3.4, 7.6, -1.2, 'drink'], [0.9, 8.1, -0.5, 'idle'], [-0.3, 8.7, -1.2, 'idle']] },
  stairs: { door: [0, 1.3], work: [], idle: [], up: [[0, 1.2, 0], [0, 0.9, 0.12], [0, -1.05, 3.2]] },
  gateWood: { door: [-1.05, -0.95], work: [], idle: [], stand: [[-1, 0.12], [0, 0.12], [1, 0.12]] },
  gate1: { door: [0, -1.8], work: [], idle: [], stand: rand(3, 3) },
  gate2: { door: [2.05, -2.9], work: [], idle: [], stand: [[-2.42, 1.95], [-1.5, 2.0], [-0.5, 2.0], [0.5, 2.0], [1.5, 2.0], [2.42, 1.95], ...[-2, -1, 0, 1].flatMap(z => [[-2.45, z], [2.45, z]])] },
  lookout: { door: [0.42, 1.35], work: [], idle: [], stand: rand(2, 2) },
  turret: { door: [0.28, 1.85], work: [], idle: [], stand: rand(3, 3) },
  towerSq: { door: [0, 2.35], work: [], idle: [], stand: rand(4, 4) },
  towerRd: { door: [0, 2.35], work: [], idle: [], stand: Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * T; return [r2(Math.sin(a) * 1.62), r2(Math.cos(a) * 1.62)]; }) },
  towerGr: { door: [0, 3.35], work: [], idle: [], stand: rand(6, 6) },
  oil: { door: [0, -0.32], work: [[0, -0.32, S, 'pour']], idle: [[0, -0.32, S, 'idle']] },
  ballista: { door: [0, -0.98], work: [[0, -0.98, S, 'xload']], idle: [[0, -0.98, S, 'idle']] },
  mangonel: { door: [0, -1.1], work: [[-0.42, -1.05, S, 'push'], [0.42, -1.05, S, 'push']], idle: [[-0.42, -1.05, S, 'idle'], [0.42, -1.05, S, 'idle']] },
  kennel: { door: [0.53, 1.75], work: [], idle: [[0.53, 1.75, N, 'idle']], herd: [-1.0, -0.2, 1.05, 0.85] },
};
SPOTS['danzig:keep'] = SPOTS['orden:keep']; // das Rathaus hat keinen Hof, das Feuer brennt davor
