import { AUFGEBOT, DORF_HALTEN } from './missions/aufgebot.js';
import { PLAIN_MAP } from './field-plain.js';
import { LORDS } from './lords.js';
import { UNITS } from './units.js';
import { FIELD_MAPS, FIELD_MAP_IDS, getFieldMap } from './field-maps.js';
import { ALL_FIELD_LORDS, FIELD_FACTIONS, FIELD_PROFILES, getFieldProfile, composeArmy, feldTyp } from './field-parteien.js';
import { PIONIER_BUDGET } from './field-pionier.js';
import { FRAKTIONEN } from './fraktionen.js';
import { LEITER } from './leiter.js';

export const ARMY_SIZES = [120, 240, 400, 600];
export const FIELD_LORDS = [null, 'meinloh', 'zwiesel', 'richenza'];
export { ALL_FIELD_LORDS, FIELD_FACTIONS, FIELD_MAP_IDS };
const terrain = AUFGEBOT.map.gen;
// Clear the deployment lanes on both flanks without changing the campaign map.
const lanes = [49, 95].flatMap(x => [47, 97].map(z => ({ op: 'clear', x, z, r: 12 })));
export const FIELD_MAP = { gen: { ...terrain, ops: [...terrain.ops, ...lanes] } };

// The garrison spawner places four soldiers per rank. Leave an aisle for the road.
function deployment(pl, size, lord) {
  const steps = [], start = terrain.ops.find(op => op.op === 'start' && op.i === pl);
  const post = (type, n, x, z) => steps.push(['guard', type, n, [x - start.x, z - start.z]]);
  const block = size / 20, deep = size === 600;
  // Eight ranks reach the old banner position in the south.
  const bannerZ = pl ? 50 : deep ? 98 : 96;
  for (const flank of [-1, 1]) {
    // Leave extra room for the road bending east around the northern hamlet.
    const gap = deep ? (pl && flank > 0 ? 7 : 4) : 3;
    const file = i => 70 + flank * (gap + 4 * i);
    for (let i = 0; i < 5; i++) {
      post(i < 3 ? 'pikeman' : 'swordsman', block, file(i), pl ? 53 : 90);
      if (!i) continue;
      if (lord === 'meinloh' && i === 4) post('knight', block, file(i), 45);
      else {
        const crossbow = i >= 3 || (lord === 'richenza' && i === 2);
        post(crossbow ? 'xbowman' : 'archer', block - (i === 1 ? 1 : 0), file(i), pl ? 39 : 100);
      }
    }
    post('banner', 1, file(1), bannerZ);
    post('knight', block, file(5), pl ? 51 : 92);
  }
  return { pl, steps };
}

// Aufstellung für benutzerdefinierte Listen (Armee-Planer, neue Burgherren, große Parteien)
// ohne Überlappung (≥ 0.9 Kacheln Abstand) und mit freier Straße in der Mitte.
function deploymentFromList(pl, list, mapDef, opts = {}) {
  const steps = [];
  const start = mapDef.map.gen.ops.find(op => op.op === 'start' && op.i === pl) || { x: 72, z: pl ? 30 : 111 };
  const eig = mapDef.eigenschaften || {};
  const linieZ = eig.linieZ ?? 72;
  const post = (type, n, x, z) => {
    if (n <= 0) return;
    const cx = Math.max(18, Math.min(126, Math.round(x)));
    const cz = Math.max(18, Math.min(126, Math.round(z)));
    steps.push(['guard', feldTyp(type, UNITS), n, [cx - start.x, cz - start.z]]);
  };
  const buckets = { vorn: [], reserve: [], fluegelL: [], fluegelR: [], schuetzen: [], wald: [] };
  let flankeIdx = 0;
  const pushFlanke = e => {
    if (e.n >= 8) {
      const nL = Math.ceil(e.n / 2);
      const nR = Math.floor(e.n / 2);
      if (nL > 0) buckets.fluegelL.push({ ...e, n: nL });
      if (nR > 0) buckets.fluegelR.push({ ...e, n: nR });
    } else {
      (flankeIdx++ % 2 === 0 ? buckets.fluegelL : buckets.fluegelR).push(e);
    }
  };
  for (const e of list) {
    if (!e || e.n <= 0) continue;
    const r = e.rolle;
    if (r === 'front' || r === 'vorn') buckets.vorn.push(e);
    else if (r === 'reserve' || r === 'stab') buckets.reserve.push(e);
    else if (r === 'hinten' || r === 'schuetzen') buckets.schuetzen.push(e);
    else if (r === 'flanke') pushFlanke(e);
    else if (r === 'fluegelL' || r === 'fluegelR') buckets[r].push(e);
    else if (r === 'wald') buckets.wald.push(e);
    else {
      const uDef = UNITS[feldTyp(e.typ, UNITS)];
      if (uDef?.mount) pushFlanke(e);
      else if (uDef?.rng) buckets.schuetzen.push(e);
      else buckets.vorn.push(e);
    }
  }
  const placeRow = (entries, baseX, stepX, z, dirX = 1) => {
    let cursor = 0;
    for (const e of entries) {
      let rem = e.n;
      while (rem > 0) {
        const chunk = Math.min(rem, 12);
        const x = baseX + dirX * cursor * stepX;
        post(e.typ, chunk, x, z);
        cursor++;
        rem -= chunk;
      }
    }
  };
  // Tiefen staffeln aus mapDef.eigenschaften.aufstellungNord / aufstellungSued (mit sicherem Abstand).
  let zVorn, zRes, zSch;
  if (pl === 1) {
    const nord = eig.aufstellungNord;
    zVorn = nord ? Math.min(linieZ - 12, Math.max(36, nord[3] - 5)) : 51;
    zRes = Math.max(30, zVorn - 6);
    zSch = nord ? Math.max(24, Math.min(zRes - 5, nord[1] + 9)) : 39;
  } else {
    const sued = eig.aufstellungSued;
    zVorn = sued ? Math.max(linieZ + 12, Math.min(108, sued[1] + 4)) : 90;
    zRes = Math.min(114, zVorn + 6);
    zSch = sued ? Math.min(120, Math.max(zRes + 5, sued[2])) : 102;
  }
  zVorn = Math.max(18, Math.min(126, zVorn));
  zRes = Math.max(18, Math.min(126, zRes));
  zSch = Math.max(18, Math.min(126, zSch));

  const lueckeMitte = !!opts.lueckeMitte;
  const vornBaseL = lueckeMitte ? 56 : 66;
  const vornBaseR = lueckeMitte ? 88 : 78;
  const resBaseL = lueckeMitte ? 55 : 65;
  const resBaseR = lueckeMitte ? 89 : 79;
  const schBaseL = lueckeMitte ? 54 : 64;
  const schBaseR = lueckeMitte ? 90 : 80;

  // Vordertreffen links/rechts um die Mitte verteilt
  const vornL = [], vornR = [];
  buckets.vorn.forEach((e, i) => (i % 2 === 0 ? vornL : vornR).push(e));
  placeRow(vornL, vornBaseL, 5, zVorn, -1);
  placeRow(vornR, vornBaseR, 5, zVorn, 1);

  // Reserve hinter dem Vordertreffen: Stab (Banner/Feldscher) mittig direkt hinter der Linie
  const stab = buckets.reserve.filter(e => e.rolle === 'stab' || e.typ === 'banner' || e.typ === 'medic');
  const restRes = buckets.reserve.filter(e => !stab.includes(e));
  const resOrdered = [...stab, ...restRes];
  const resL = [], resR = [];
  resOrdered.forEach((e, i) => (i % 2 === 0 ? resL : resR).push(e));
  placeRow(resL, resBaseL, 5, zRes, -1);
  placeRow(resR, resBaseR, 5, zRes, 1);

  // Schützenlinie
  const schL = [], schR = [];
  buckets.schuetzen.forEach((e, i) => (i % 2 === 0 ? schL : schR).push(e));
  placeRow(schL, schBaseL, 5, zSch, -1);
  placeRow(schR, schBaseR, 5, zSch, 1);

  // Flügel außen (auf causeway näher am festen Damm halten)
  const wingBase = eig.moor ? 16 : lueckeMitte ? 32 : 26;
  placeRow(buckets.fluegelL, 72 - wingBase, 5, zVorn + (pl ? -1 : 1), -1);
  placeRow(buckets.fluegelR, 72 + wingBase, 5, zVorn + (pl ? -1 : 1), 1);

  // Wald-/Hinterhalt-Truppen in Waldtaschen auf der eigenen Seite oder weit auf den Außenflanken
  if (buckets.wald.length) {
    const zones = (mapDef.ambushZones || []).filter(zone => (pl === 1 ? zone.z <= linieZ - 4 : zone.z >= linieZ + 4));
    const waldChunks = [];
    for (const e of buckets.wald) {
      let rem = e.n;
      while (rem > 0) {
        const chunk = Math.min(rem, 12);
        waldChunks.push({ typ: e.typ, n: chunk });
        rem -= chunk;
      }
    }
    if (zones.length) {
      const slotCount = new Array(zones.length).fill(0);
      waldChunks.forEach((c, i) => {
        const zi = i % zones.length;
        const zone = zones[zi];
        const k = slotCount[zi]++;
        const dir = zone.x < 72 ? -1 : 1;
        const wx = zone.x + dir * (k * 5);
        const wz = zone.z + (k >= 2 ? (pl ? -4 : 4) : 0);
        post(c.typ, c.n, wx, wz);
      });
    } else {
      const wz = pl ? 54 : 88;
      const waldL = [], waldR = [];
      waldChunks.forEach((c, i) => (i % 2 === 0 ? waldL : waldR).push(c));
      placeRow(waldL, 40, 5, wz, -1);
      placeRow(waldR, 104, 5, wz, 1);
    }
  }
  return { pl, steps };
}

function buildEnemy(lord, garrison, plain) {
  if (lord && FRAKTIONEN[lord]) {
    const F = FRAKTIONEN[lord], P = LEITER[F.leiter];
    return { ...garrison, name: P.n, sex: 'm', color: F.farbe, arms: F.wappen, lord: F.herr, partei: lord };
  }
  const leader = LORDS[lord];
  if (leader) {
    return { ...garrison, name: leader.n, sex: leader.sex, color: leader.color, arms: leader.arms, lord };
  }
  return plain ? { ...garrison, name: 'Die Wache von Hohenfeld' } : garrison;
}

export function fieldBattle(size, lord = null, battlefield = 'ford', opt = null) {
  if (!ARMY_SIZES.includes(size)) throw new RangeError('Unsupported army size');
  // Klassischer Pfad (ohne opt) bleibt 100 % abwärtskompatibel für alle Bestandstests.
  if (!opt) {
    if (!FIELD_LORDS.includes(lord)) throw new RangeError('Unsupported commander');
    if (battlefield !== 'plain' && battlefield !== 'ford') throw new RangeError('Unsupported battlefield');
    const plain = battlefield === 'plain';
    const [player, garrison] = AUFGEBOT.players, leader = LORDS[lord];
    const enemy = leader ? { ...garrison, name: leader.n, sex: leader.sex, color: leader.color, arms: leader.arms, lord } : plain ? { ...garrison, name: 'Die Wache von Hohenfeld' } : garrison;
    const capture = size / 10, breakPoint = size / 5;
    const village = (pl, z, halt) => ({ k: 'near', pl, x: 72, z, r: 10, n: capture, hold: DORF_HALTEN, wehr: capture, halt });
    const sek = DORF_HALTEN / 10;
    const broken = pl => ({ k: 'units', pl, n: breakPoint, below: true });
    const target = { x: 72, z: 46, n: plain ? 'Wachhof' : 'Fährhof' };
    return {
      id: 'field', kind: 'skirmish', battlefield, n: plain ? 'Schlacht auf dem Hohenfeld' : 'Feldschlacht bei Lodenried',
      sub: `${size} gegen ${size}` + (leader ? ' · ' + leader.n : ''), map: plain ? PLAIN_MAP : FIELD_MAP, opt: AUFGEBOT.opt, players: [player, enemy],
      openingView: { x: 72, z: 96, dist: 65, yaw: Math.PI },
      prep: [deployment(0, size), deployment(1, size, lord)],
      trig: [{ at: 120, every: 60, do: [{ a: 'fieldCommand' }] }],
      goals: [
        { k: 'any', of: [{ ...village(0, target.z, {
          wort: `${target.n} fällt an dich in`,
          beginn: `Dein Heer steht im ${target.n}. Haltet ihn ${sek} Sekunden.`,
          steht: `Im ${target.n} wehrt sich der Feind. Solange steht die Zeit still.`,
          frei: `Zu wenige Leute im ${target.n}. Die Zeit beginnt von vorn.`,
        }), sieg: `Dein Heer hat den ${target.n} eingenommen.` }, { ...broken(1), sieg: 'Das gegnerische Heer hat sich aufgelöst.' }], wo: target,
          txt: `${capture} Mann ${sek} Sekunden im ${target.n} halten oder den Gegner auf unter ${breakPoint} Mann schlagen`,
          hint: `Schütze deinen Burgherrn. Der Gegner siegt auch, wenn ${capture} seiner Leute ${sek} Sekunden in Lodenried stehen, solange dort nicht ebenso viele von euch dagegenhalten, oder wenn dir weniger als ${breakPoint} Kämpfer bleiben.` },
      ],
      fail: [
        { ...village(1, 127, {
          wort: 'Lodenried fällt in',
          beginn: `Der Feind steht in Lodenried! Werft ihn binnen ${sek} Sekunden hinaus.`,
          steht: 'Deine Leute halten in Lodenried dagegen. Solange steht die Zeit still.',
          frei: 'Zu wenige Feinde in Lodenried. Die Zeit beginnt von vorn.',
        }), txt: 'Das feindliche Heer hat Lodenried eingenommen.' },
        { ...broken(0), txt: 'Dein Heer hat sich aufgelöst.' },
      ],
    };
  }

  // Erweiterter Pfad: alle 7 Karten, alle 10 Burgherren, 5 Parteien, Wetter, Pionierphase, Armee-Planer & Stammheer.
  const mapDef = getFieldMap(battlefield) || FIELD_MAPS.ford;
  const plain = mapDef.id === 'plain';
  const [basePlayer, garrison] = AUFGEBOT.players;
  const eigenePartei = opt.eigenePartei && FRAKTIONEN[opt.eigenePartei] ? opt.eigenePartei : null;
  const player = eigenePartei
    ? { ...basePlayer, partei: eigenePartei, color: FRAKTIONEN[eigenePartei].farbe, arms: FRAKTIONEN[eigenePartei].wappen }
    : { ...basePlayer };
  const enemy = buildEnemy(lord, garrison, plain);
  const enemyProfile = getFieldProfile(lord);
  const enemyName = enemyProfile?.n || enemy.name;

  // Truppenaufstellung Spieler
  const prep = [];
  let eigenKopf = size;
  if (opt.stammheer) {
    // Im Stammheer-Modus werden die benannten Fähnlein über spawneStammheer() in Game.attach erzeugt.
    prep.push({ pl: 0, steps: [] });
    eigenKopf = Math.max(12, (opt.stammheer.faehnlein || []).reduce((s, f) => s + (f.n | 0), 0));
  } else if (Array.isArray(opt.armeeListe) && opt.armeeListe.length) {
    prep.push(deploymentFromList(0, opt.armeeListe, mapDef));
    eigenKopf = opt.armeeListe.reduce((s, e) => s + (e.n | 0), 0);
  } else if (eigenePartei) {
    const list = composeArmy(eigenePartei, size, UNITS, 1, { mitMasse: true });
    prep.push(deploymentFromList(0, list, mapDef));
    eigenKopf = list.reduce((s, e) => s + (e.n | 0), 0);
  } else {
    prep.push(deployment(0, size));
  }

  // Truppenaufstellung Gegner
  const enemyBaseSize = opt.stammheer ? Math.max(60, Math.min(size, Math.round(eigenKopf * 1.05 / 10) * 10)) : size;
  let enemySize = enemyBaseSize;
  const legacyEnemy = !enemy.partei && FIELD_LORDS.includes(lord) && (mapDef.id === 'ford' || mapDef.id === 'plain');
  if (legacyEnemy) {
    prep.push(deployment(1, enemySize, lord));
  } else {
    const list = composeArmy(lord || 'guard', enemyBaseSize, UNITS, 7, { mitMasse: true });
    prep.push(deploymentFromList(1, list, mapDef, { lueckeMitte: !!enemyProfile?.aufstellung?.lueckeMitte }));
    enemySize = list.reduce((s, e) => s + (e.n | 0), 0);
  }

  const capture = Math.max(6, Math.round(Math.min(eigenKopf, enemySize) / 10));
  const breakEigen = Math.max(4, Math.round(eigenKopf / 5));
  const breakEnemy = Math.max(4, Math.round(enemySize / 5));
  const nordZiel = mapDef.eigenschaften?.nordZiel || { x: 72, z: 46, n: plain ? 'Wachhof' : 'Fährhof' };
  const suedZiel = mapDef.eigenschaften?.suedZiel || { x: 72, z: 127, n: 'Lodenried' };
  const sek = DORF_HALTEN / 10;
  const village = (pl, z, halt) => ({ k: 'near', pl, x: 72, z, r: 10, n: capture, hold: DORF_HALTEN, wehr: capture, halt });
  const vorbereitung = opt.vorbereitung === false ? null : {
    aktiv: 1,
    punkte: [PIONIER_BUDGET[size] ?? 8, PIONIER_BUDGET[size] ?? 8],
    max: [PIONIER_BUDGET[size] ?? 8, PIONIER_BUDGET[size] ?? 8],
    werke: [],
    aiDone: 0,
    nid: 1,
  };
  const karteInfo = {
    id: mapDef.id,
    n: mapDef.n,
    ortMitte: mapDef.ortMitte,
    ortNord: mapDef.ortNord,
    ortSued: mapDef.ortSued,
    ambushZones: mapDef.ambushZones || [],
    trossPlatz: mapDef.trossPlatz || [{ x: 72, z: 122 }, { x: 72, z: 36 }],
    ...(mapDef.eigenschaften || {}),
  };

  return {
    id: 'field',
    kind: 'skirmish',
    battlefield: mapDef.id,
    groesse: size,
    n: mapDef.n,
    sub: `${eigenKopf} gegen ${enemySize}` + (enemyName ? ' · ' + enemyName : ''),
    map: mapDef.map,
    opt: { ...AUFGEBOT.opt, ...(opt.seed !== undefined ? { seed: opt.seed } : null) },
    players: [player, enemy],
    openingView: { x: 72, z: 96, dist: 65, yaw: Math.PI },
    prep,
    trig: [{ at: 40, every: 20, do: [{ a: 'fieldCommand' }] }],
    wetter: opt.wetter || 'klar',
    zeit: opt.zeit || 'mittag',
    eigenePartei,
    karteInfo,
    vorbereitung,
    stammheer: opt.stammheer ? JSON.parse(JSON.stringify(opt.stammheer)) : null,
    stammStartZahl: opt.stammheer ? eigenKopf : 0,
    tross: [null, null], // vorbereitete Schnittstelle für späteren Tross & Munitionswagen
    goals: [
      { k: 'any', of: [{ ...village(0, nordZiel.z, {
        wort: `${nordZiel.n} fällt an dich in`,
        beginn: `Dein Heer steht in ${nordZiel.n}. Haltet den Ort ${sek} Sekunden.`,
        steht: `In ${nordZiel.n} wehrt sich der Feind. Solange steht die Zeit still.`,
        frei: `Zu wenige Leute in ${nordZiel.n}. Die Zeit beginnt von vorn.`,
      }), sieg: `Dein Heer hat ${nordZiel.n} eingenommen.` }, { k: 'units', pl: 1, n: breakEnemy, below: true, sieg: 'Das gegnerische Heer hat sich aufgelöst.' }], wo: nordZiel,
        txt: `${capture} Mann ${sek} Sekunden in ${nordZiel.n} halten oder den Gegner auf unter ${breakEnemy} Mann schlagen`,
        hint: `Schütze deinen Burgherrn. Der Gegner siegt auch, wenn ${capture} seiner Leute ${sek} Sekunden in ${suedZiel.n} stehen oder dir weniger als ${breakEigen} Kämpfer bleiben.` },
    ],
    fail: [
      { ...village(1, suedZiel.z, {
        wort: `${suedZiel.n} fällt in`,
        beginn: `Der Feind steht in ${suedZiel.n}! Werft ihn binnen ${sek} Sekunden hinaus.`,
        steht: `Deine Leute halten in ${suedZiel.n} dagegen. Solange steht die Zeit still.`,
        frei: `Zu wenige Feinde in ${suedZiel.n}. Die Zeit beginnt von vorn.`,
      }), txt: `Das feindliche Heer hat ${suedZiel.n} eingenommen.` },
      { k: 'units', pl: 0, n: breakEigen, below: true, txt: 'Dein Heer hat sich aufgelöst.' },
    ],
  };
}
