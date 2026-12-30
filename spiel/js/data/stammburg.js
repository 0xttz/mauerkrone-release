// Persistentes Gefolge und wachsende Stammburg Zinnwart im Firngau.
// Reines Datenmodul ohne DOM-/Three-/Sim-Importe (js/sim/ liest nur w.opt.gefolge und w.opt.stammburg).
import { BLD, WALL_BY_K } from './buildings.js';
import { UNITS } from './units.js';

const SPEICHER = 'mk.firngau.stand';
const MAX_GEFOLGE = 24;
const MAX_LEIBWACHE = 8;
const HOFBAUTEN = new Set([
  'chapel', 'church', 'inn', 'stage', 'healer', 'smith',
  'bowyer', 'fletcher', 'garden', 'fountain', 'bakery', 'mill',
]);
const NICHT_STAMMBURG = new Set(['keep', 'siegetent', 'ruin']);
const REIHENFOLGE = ['ranger', 'xbowman', 'maceman', 'spearman', 'archer', 'swordsman', 'pikeman', 'knight', 'medic', 'militia'];

function liesStand() {
  try { return JSON.parse(localStorage.getItem(SPEICHER) || '{}') || {}; }
  catch { return {}; }
}

function schreibStand(s) {
  try { localStorage.setItem(SPEICHER, JSON.stringify(s)); return true; }
  catch { return false; }
}

export function erfasseGefolge(w, pl = 0) {
  if (!w?.units) return null;
  const roh = {};
  let summe = 0;
  for (const u of w.units) {
    if (u.pl !== pl || !u.mil || u.hp <= 0 || u.rm || u.crew) continue;
    if (u.vip === 'korbinian' || u.u === 'lord' || UNITS[u.u]?.hero || UNITS[u.u]?.engine) continue;
    roh[u.u] = (roh[u.u] || 0) + 1;
    summe++;
  }
  if (!summe) return null;
  const units = {};
  let rest = MAX_GEFOLGE;
  const arten = [...new Set([...REIHENFOLGE, ...Object.keys(roh)])];
  for (const art of arten) {
    if (!roh[art] || rest <= 0) continue;
    const n = Math.min(roh[art], rest);
    units[art] = n;
    rest -= n;
  }
  const gesamt = Object.values(units).reduce((a, b) => a + b, 0);
  return gesamt > 0 ? { units, gesamt } : null;
}

export function erfasseStammburg(w, pl = 0) {
  const p = w?.pl?.[pl], K = p && w.bld(p.keep);
  if (!K) return null;
  const X = K.x + 4, Z = K.z + 4;
  const blds = [];
  for (const b of w.blds || []) {
    if (b.pl !== pl || b.prog < 1 || b.hp <= 0 || NICHT_STAMMBURG.has(b.t) || !BLD[b.t]) continue;
    blds.push([b.t, b.x - X, b.z - Z, b.rot || 0, b.lvl || 0, b.form || 0]);
  }
  const walls = [];
  const moats = [];
  const N = w.N;
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const i = z * N + x;
      const wk = w.wk[i];
      if (wk > 0 && w.wown[i] === pl) {
        const info = WALL_BY_K[wk];
        if (info && info.id !== 'moat' && Math.abs(x - X) <= 44 && Math.abs(z - Z) <= 44) {
          walls.push([info.id, x - X, z - Z]);
        }
      }
      if (w.moat[i] >= 2 && Math.abs(x - X) <= 46 && Math.abs(z - Z) <= 46) {
        moats.push([x - X, z - Z]);
      }
    }
  }
  return {
    keepLvl: K.lvl || 0,
    keepAusbau: K.ausbau || 0,
    blds,
    walls,
    moats,
  };
}

export function speichereKampagnenstand({ missionId, ort, gefolge, stammburg }) {
  const stand = liesStand();
  stand.v = 1;
  stand.stand = Date.now();
  if (missionId === 'p01' && gefolge) stand.gefolgeP01 = gefolge;
  else if (missionId === 'p02' && gefolge) stand.gefolgeP02 = gefolge;
  else if (gefolge && ['m01', 'm02', 'm03'].includes(missionId)) stand.gefolgeZinnwart = gefolge;
  if (stammburg && (ort === 'zinnwart' || missionId === 'm01' || missionId === 'm03')) {
    stand.stammburg = stammburg;
    stand.stammburgVon = missionId;
  }
  schreibStand(stand);
  return stand;
}

export function ladeGefolgeFuer(missionId) {
  const stand = liesStand();
  if (missionId === 'p02') return stand.gefolgeP01 || null;
  if (missionId === 'm01') {
    const quelle = stand.gefolgeP02 || stand.gefolgeP01;
    if (!quelle?.units) return null;
    const units = {};
    let rest = MAX_LEIBWACHE;
    for (const art of [...new Set([...REIHENFOLGE, ...Object.keys(quelle.units)])]) {
      if (art === 'medic' || !quelle.units[art] || rest <= 0) continue;
      const n = Math.min(quelle.units[art], rest);
      units[art] = n;
      rest -= n;
    }
    const gesamt = Object.values(units).reduce((a, b) => a + b, 0);
    return gesamt > 0 ? { units, gesamt } : null;
  }
  return null;
}

export function ladeStammburgFuer(missionId) {
  const stand = liesStand();
  if (!stand.stammburg) return null;
  if (missionId === 'm03') return stand.stammburg;
  if (missionId === 'm09' || missionId === 'm12') {
    return {
      keepLvl: stand.stammburg.keepLvl || 0,
      keepAusbau: stand.stammburg.keepAusbau || 0,
      blds: (stand.stammburg.blds || []).filter(([t]) => HOFBAUTEN.has(t)),
      walls: [],
      moats: [],
      nurHof: true,
    };
  }
  return null;
}

export function leereStammburg() {
  try { localStorage.removeItem(SPEICHER); } catch { /* egal */ }
}

export { HOFBAUTEN, MAX_GEFOLGE, MAX_LEIBWACHE };
