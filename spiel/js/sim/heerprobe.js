// Die Heerprobe am Kammstein (lehre4): reine, deterministische Missionslogik.
// Kein DOM, kein three.js, kein Math.random, keine neuen Felder auf u oder V.
// Aller Zustand liegt JSON-serialisierbar in w.flags.hp (Save/Load bitgleich).
import { MEHR } from './mission-registry.js';
import { UNITS } from '../data/units.js';
import { TER } from '../data/terrain.js';
import { SCHLACHT } from '../data/schlacht.js';
import { commandDoctrineArmy, initDoktrin, mapInfoFromWorld } from './field-doktrin.js';
import { ensureBaumeister } from './field-pionier.js';

const { hypot, max, min, floor, ceil } = Math;

const DEFAULT_HP = () => ({
  zug: 1,
  formiert: 0,
  hornT: 0,
  welle: [],
  welle2Spawn: 0,
  ermuedet: 0,
  abgeloest: 0,
  welle3Spawn: 0,
  wende: 0,
  hinterhalt: 0,
  welle4Spawn: 0,
  pechWerk: 0,
  kiT: 0,
});

function state(w) {
  w.flags.hp ||= DEFAULT_HP();
  return w.flags.hp;
}

function sag(w, who, txt, x, z) {
  w.emit('say', x === undefined ? { who, txt } : { who, txt, x, z });
}

function bildeGruppe(w, pl, ids, yaw, opt = {}) {
  const lebend = ids.filter(id => {
    const u = w.unit(id);
    return u && u.hp > 0 && !u.rm && !u.vb && u.u !== 'lord' && !UNITS[u.u]?.engine;
  });
  if (lebend.length < 3) return [];
  const res = w.cmd({ t: 'verband', pl, o: 'bilden', ids: lebend, yaw });
  const vbIds = res?.ok && Array.isArray(res.vb) ? res.vb : [];
  if (opt.verf !== undefined) {
    for (const vid of vbIds) {
      w.cmd({ t: 'verband', pl, o: 'verfolgen', vb: vid, v: opt.verf ? 1 : 0 });
    }
  }
  return vbIds;
}

function spawnBlock(w, pl, units, cx, cz, yaw, opt = {}) {
  const entries = [];
  for (const [typ, n] of Object.entries(units)) {
    for (let i = 0; i < n; i++) entries.push(typ);
  }
  const cols = max(3, min(8, ceil(Math.sqrt(entries.length * 1.6))));
  const rows = ceil(entries.length / cols);
  const ids = [];
  for (let i = 0; i < entries.length; i++) {
    const col = i % cols;
    const row = floor(i / cols);
    const x = max(8, min(w.N - 8, cx + (col - (cols - 1) / 2) * 1.15));
    const z = max(8, min(w.N - 8, cz + (row - (rows - 1) / 2) * 1.15));
    const u = w.addSoldier(entries[i], pl, x, z, { st: opt.st || 'defend' });
    if (u) {
      u.yaw = yaw;
      ids.push(u.id);
    }
  }
  const vbIds = opt.noForm ? [] : bildeGruppe(w, pl, ids, yaw, opt);
  return { ids, vbIds };
}

function countLiveWave(w, hp) {
  const routed = new Set((w.vb || []).filter(v => v.ph === 'flieht').map(v => v.id));
  let n = 0;
  for (const id of hp.welle || []) {
    const u = w.unit(id);
    if (u && u.hp > 0 && !u.rm && !routed.has(u.vb)) n++;
  }
  return n;
}

function routeWave(w, hp) {
  const vbSet = new Set();
  for (const id of hp.welle || []) {
    const u = w.unit(id);
    if (!u || u.hp <= 0 || u.rm) continue;
    if (u.vb) vbSet.add(u.vb);
    else {
      u.o = { k: 'flee' };
      u.path = null;
    }
  }
  for (const vid of vbSet) {
    const v = w.vb.find(q => q.id === vid);
    if (v && v.ph !== 'flieht') {
      v.mo = min(v.mo, SCHLACHT.MORAL.flucht - 4);
      v.ph = 'flieht';
      v.bef = 'zurueck';
    }
  }
}

function refreshOwnArmies(w, minMo = 70, maxMue = 22) {
  for (const v of w.vb || []) {
    if (v.pl !== 0 || v.n <= 0 || v.ph === 'flieht') continue;
    if (v.mo < minMo) v.mo = minMo;
    if (v.mue > maxMue) v.mue = maxMue;
  }
}

function formStartArmies(w) {
  const hp = state(w);
  if (hp.formiert) return;
  hp.formiert = 1;

  const p0 = w.pl[0];
  if (p0) p0.fieldArmy = true;

  // Spielertruppen sauber nach Gattung formieren (Spieße + Pavesenschützen + Banner)
  const p0Foot = [], p0Bow = [];
  for (const u of w.units) {
    if (u.pl !== 0 || !u.mil || u.hp <= 0 || u.rm || u.vb || u.u === 'lord') continue;
    if (UNITS[u.u]?.rng) p0Bow.push(u.id);
    else if (u.u !== 'banner') p0Foot.push(u.id);
  }
  if (p0Foot.length >= 3) bildeGruppe(w, 0, p0Foot, Math.PI);
  if (p0Bow.length >= 3) bildeGruppe(w, 0, p0Bow, Math.PI);

  // Kunz' Vorhut sichtbar im Norden halten, bis das Horn ertönt
  const p1Cav = [], p1Foot = [], p1Bow = [];
  for (const u of w.units) {
    if (u.pl !== 1 || !u.mil || u.hp <= 0 || u.rm) continue;
    hp.welle.push(u.id);
    if (!u.vb) {
      if (UNITS[u.u]?.mount) p1Cav.push(u.id);
      else if (UNITS[u.u]?.rng) p1Bow.push(u.id);
      else p1Foot.push(u.id);
    }
  }
  if (p1Cav.length >= 3) bildeGruppe(w, 1, p1Cav, 0, { verf: 1 });
  if (p1Foot.length >= 3) bildeGruppe(w, 1, p1Foot, 0);
  if (p1Bow.length >= 3) bildeGruppe(w, 1, p1Bow, 0);
  ensureBaumeister(w, 0);
}

function launchWave1(w, hp) {
  if (hp.hornT) return;
  hp.hornT = w.t || 1;
  sag(w, 'meinloh', 'Ein paar angespitzte Stecken auf einem Maulwurfshügel? Haltet die Linie, wenn Ihr könnt — Reiter vor!', 72, 48);
  for (const v of w.vb || []) {
    if (v.pl !== 1 || v.n <= 0 || v.ph === 'flieht') continue;
    if (v.g === 'reiter') w.cmd({ t: 'verband', pl: 1, o: 'sturm', vb: v.id, x: 72, z: 80, W: 5 });
    else w.cmd({ t: 'verband', pl: 1, o: 'vor', vb: v.id, x: 72, z: 82, W: 5 });
  }
}

function startAct2(w) {
  const hp = state(w);
  if (hp.welle2Spawn) return;
  hp.welle2Spawn = 1;
  hp.zug = 2;
  hp.welle = [];
  refreshOwnArmies(w, 66, 30);

  // Eigene Reserve: Hellebardiere + Feldscher hinter den Kamm
  const res = spawnBlock(w, 0, { halberdier: 16 }, 72, 102, Math.PI);
  spawnBlock(w, 0, { medic: 2 }, 72, 106, Math.PI, { noForm: true });
  for (const vid of res.vbIds) {
    w.cmd({ t: 'verband', pl: 0, o: 'halten', vb: vid, x: 72, z: 86, W: 6, yaw: Math.PI });
  }

  // Kunz' Welle 2: Schweres Fußvolk + Bogenschützen
  const inf = spawnBlock(w, 1, { swordsman: 16, maceman: 14 }, 72, 40, 0);
  const bow = spawnBlock(w, 1, { archer: 8 }, 72, 33, 0);
  hp.welle.push(...inf.ids, ...bow.ids);
  for (const vid of inf.vbIds) w.cmd({ t: 'verband', pl: 1, o: 'vor', vb: vid, x: 72, z: 80, W: 7 });
  for (const vid of bow.vbIds) w.cmd({ t: 'verband', pl: 1, o: 'vor', vb: vid, x: 72, z: 58, W: 6 });

  sag(w, 'burgwart', 'Die Reiter sind gebrochen! Jetzt schickt Kunz sein Fußvolk. Sechzehn Hellebardiere sind aus Immenwang eingetroffen — Eure Reserve für das zweite Treffen.', 72, 86);
}

function startAct3(w) {
  const hp = state(w);
  if (hp.welle3Spawn) return;
  hp.welle3Spawn = 1;
  hp.zug = 3;
  hp.welle = [];
  refreshOwnArmies(w, 72, 22);

  // Eigene Flankentruppen: Leichte Reiter (Westflanke) + Waldschützen (Westwald)
  const cav = spawnBlock(w, 0, { lightcav: 12 }, 42, 88, Math.PI);
  const rng = spawnBlock(w, 0, { ranger: 10 }, 29, 73, Math.PI * 0.65);
  for (const vid of cav.vbIds) w.cmd({ t: 'verband', pl: 0, o: 'halten', vb: vid, x: 42, z: 84, W: 4, yaw: Math.PI });
  for (const vid of rng.vbIds) w.cmd({ t: 'verband', pl: 0, o: 'halten', vb: vid, x: 29, z: 73, W: 5, yaw: Math.PI * 0.65 });

  // Kunz' Welle 3: Spieße & Armbrüste vorn, hitzige Axtkämpfer (verf=1) auf der Westflanke
  const mid = spawnBlock(w, 1, { spearman: 14 }, 64, 45, 0);
  const xb = spawnBlock(w, 1, { xbowman: 10 }, 64, 37, 0);
  const axe = spawnBlock(w, 1, { axeman: 12 }, 45, 48, 0, { verf: 1 });
  hp.welle.push(...mid.ids, ...xb.ids, ...axe.ids);
  for (const vid of mid.vbIds) w.cmd({ t: 'verband', pl: 1, o: 'vor', vb: vid, x: 66, z: 76, W: 6 });
  for (const vid of xb.vbIds) w.cmd({ t: 'verband', pl: 1, o: 'vor', vb: vid, x: 66, z: 58, W: 5 });
  for (const vid of axe.vbIds) w.cmd({ t: 'verband', pl: 1, o: 'vor', vb: vid, x: 45, z: 78, W: 5 });

  sag(w, 'burgwart', 'Leichte Reiter auf Eurer Linken und Waldschützen im Westgehölz! Mit „Vor“ plänkeln die Reiter mit Wurfspeeren. Lockt die hitzigen Axtkämpfer mit „Zurück“ heraus und wendet beim Zeichen „Wende bereit“ zum Stoß!', 42, 84);
}

function layFreePitchLine(w, hp) {
  if (hp.pechWerk) return;
  const v = w.mission?.vorbereitung;
  if (!v) return;
  const tiles = [];
  for (let x = 64; x <= 80; x++) {
    for (let dz = 0; dz <= 1; dz++) {
      const z = 66 + dz;
      if (!w.inside(x, z, 1)) continue;
      const idx = z * w.N + x;
      if (w.occ[idx] || w.map.ter[idx] === TER.DEEP) continue;
      w.pitch[idx] = 1;
      w.moatOwn[idx] = 0;
      w.emit('wall', { x, z });
      tiles.push([x, z]);
    }
  }
  if (!tiles.length) return;
  const wid = (v.nid ||= 1);
  v.nid = wid + 1;
  v.werke ||= [];
  v.werke.push({
    id: wid,
    pl: 0,
    art: 'pechspur',
    kosten: 0,
    x: 64,
    z: 66.5,
    x2: 80,
    z2: 66.5,
    yaw: Math.PI,
    tiles,
    gezuendet: 0,
    prog: 1,
    bauIds: [],
  });
  hp.pechWerk = wid;
  w.emit('vorbereitung', { aktiv: v.aktiv, pl: 0, bau: wid, art: 'pechspur' });
}

function startAct4(w) {
  const hp = state(w);
  if (hp.welle4Spawn) return;
  hp.welle4Spawn = 1;
  hp.zug = 4;
  hp.welle = [];
  refreshOwnArmies(w, 76, 18);
  layFreePitchLine(w, hp);

  // Kleiner eigener Rückhalt aus Immenwang
  const sup = spawnBlock(w, 0, { swordsman: 8 }, 72, 108, Math.PI);
  spawnBlock(w, 0, { banner: 1 }, 72, 111, Math.PI, { noForm: true });
  for (const vid of sup.vbIds) {
    w.cmd({ t: 'verband', pl: 0, o: 'halten', vb: vid, x: 72, z: 85, W: 4, yaw: Math.PI });
  }

  // Kunz' Hauptbanner am Haldenlager — ab hier führt die echte Feld-KI
  const wCav = spawnBlock(w, 1, { knight: 8 }, 48, 38, 0, { verf: 1 });
  const eCav = spawnBlock(w, 1, { knight: 8 }, 96, 38, 0, { verf: 1 });
  const mid = spawnBlock(w, 1, { pikeman: 14, swordsman: 14 }, 72, 41, 0);
  const rear = spawnBlock(w, 1, { pavisier: 10, archer: 12 }, 72, 33, 0);
  spawnBlock(w, 1, { banner: 1 }, 72, 36, 0, { noForm: true });
  hp.welle.push(...wCav.ids, ...eCav.ids, ...mid.ids, ...rear.ids);

  if (w.pl[1]) {
    w.pl[1].ai = { lord: 'meinloh', lvl: 2 };
  }
  initDoktrin(w);
  hp.kiT = w.t;

  sag(w, 'burgwart', 'Eine Pechspur liegt vor dem Nordhang! Jetzt führt Kunz sein Hauptbanner heran. Ab hier überlasse ich Euch das Feld — ich schau nur, ob noch Bier auf dem Wagen ist.', 72, 67);
}

function tickAct4AI(w, hp) {
  if (!hp.welle4Spawn || w.t - (hp.kiT || 0) < 20) return;
  hp.kiT = w.t;
  const army = (w.vb || []).filter(v => v.pl === 1 && v.n > 0 && v.ph !== 'flieht');
  if (!army.length) return;
  const seen = [];
  for (const u of w.units) {
    if (u.pl === 0 && u.mil && u.hp > 0 && !u.rm && !u.inside && !u.under) seen.push(u);
  }
  const send = (v, o, x, z, width, target = 0, yaw) => {
    if (v.zg === target && v.bef === o && v.ort && hypot(v.ort[0] - x, v.ort[1] - z) < 3 && (v.ziel || v.fd < v.rw)) return;
    w.cmd({ t: 'verband', pl: 1, o, vb: v.id, x, z, W: width, tg: target, yaw });
  };
  commandDoctrineArmy(w, 1, army, seen, send, mapInfoFromWorld(w));
}

function countOwnOnRidge(w) {
  let n = 0;
  for (const u of w.units) {
    if (u.pl === 0 && u.mil && u.hp > 0 && !u.rm && u.u !== 'lord' && u.z <= 86) n++;
  }
  return n;
}

MEHR.start.heerprobe = w => {
  w.flags.hp = DEFAULT_HP();
  const p0 = w.pl[0];
  if (p0) p0.fieldArmy = true;
};

MEHR.tat.heerprobe = (w, a) => {
  if (a.akt === 1) formStartArmies(w);
  else if (a.akt === 2) startAct2(w);
  else if (a.akt === 3) startAct3(w);
  else if (a.akt === 4) startAct4(w);
};

MEHR.ziel.heerprobe = (w, c) => {
  const hp = state(w);
  const v = w.mission?.vorbereitung;

  if (c.was === 'aufstellen') {
    if (!hp.formiert) formStartArmies(w);
    if (v && !v.aktiv) return [1, 1];
    const hasWork = (v?.werke || []).some(wk => wk.pl === 0 && (wk.prog ?? 1) >= 1);
    const onRidge = countOwnOnRidge(w) >= 12;
    return [hasWork && onRidge ? 1 : 0, 1];
  }

  if (c.was === 'welle1') {
    if (!hp.formiert) formStartArmies(w);
    if (v?.aktiv) return [0, 1];
    if (!hp.hornT) launchWave1(w, hp);
    const live = countLiveWave(w, hp);
    const timedOut = w.t - hp.hornT >= 1100 && live <= 4;
    if (live <= 2 || timedOut) {
      routeWave(w, hp);
      return [1, 1];
    }
    return [0, 1];
  }

  if (c.was === 'welle2') {
    if (!hp.welle2Spawn) return [0, 1];
    // Wenn das vordere eigene Fuß-Fähnlein im Gedränge steht, einmalig leicht ermüden,
    // damit „Reserve wählen“ und „Ablösen“ zuverlässig aufleuchten.
    if (!hp.ermuedet) {
      const front = (w.vb || []).find(q => q.pl === 0 && q.g === 'fuss' && q.ph === 'gedraenge' && w.t - (q.kt || 0) >= 35);
      if (front) {
        front.mue = max(front.mue || 0, 48);
        hp.ermuedet = 1;
        sag(w, 'burgwart', 'Die erste Reihe wird müde! Klickt auf „Reserve wählen“ und dann „Ablösen“ — die Hellebardiere schieben sich frisch durch die Gasse.', front.mx, front.mz);
      }
    }
    if (!hp.abgeloest) {
      const vbs0 = (w.vb || []).filter(q => q.pl === 0 && q.g === 'fuss' && q.ph !== 'flieht');
      const swapped = vbs0.some(q => q.bef === 'zurueck') && vbs0.some(q => q.bef === 'vor' || q.ph === 'gedraenge');
      if (swapped) {
        hp.abgeloest = 1;
        sag(w, 'burgwart', 'Sauber abgelöst! Die Spieße atmen durch und die Hellebarden fangen den Stoß frisch auf.', 72, 82);
      }
    }
    const live = countLiveWave(w, hp);
    const timedOut = w.t - (hp.hornT || 0) >= 2600 && live <= 5;
    if (live <= 3 || timedOut) {
      routeWave(w, hp);
      return [1, 1];
    }
    return [0, 1];
  }

  if (c.was === 'welle3') {
    if (!hp.welle3Spawn) return [0, 1];
    if (!hp.wende) {
      const wendeDone = (w.vb || []).some(q => q.pl === 0 && q.g === 'reiter' && q.finteT > 0 && q.bef === 'sturm');
      if (wendeDone) {
        hp.wende = 1;
        sag(w, 'beraterin', 'Ein Lehrbuch-Wendestoß! Die Verfolger haben ihre Ordnung verloren.', 45, 76);
      }
    }
    const live = countLiveWave(w, hp);
    if (live <= 3) {
      routeWave(w, hp);
      return [1, 1];
    }
    return [0, 1];
  }

  if (c.was === 'finale') {
    if (!hp.welle4Spawn) return [0, 1];
    tickAct4AI(w, hp);
    const liveEnemy = w.units.filter(u => u.pl === 1 && u.mil && u.hp > 0 && !u.rm).length;
    return [liveEnemy < 8 ? 1 : 0, 1];
  }

  return [0, 1];
};
