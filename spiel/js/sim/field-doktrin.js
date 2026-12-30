// Feld-Doktrinen, Parteien-Sonderregeln & kartenübergreifende Feld-KI.
// 100 % rein (kein DOM, kein Math.random, keine Render-/UI-Imports, kein .anim).
import { FIELD_SPEZIAL, feldTyp, getFieldProfile } from '../data/field-parteien.js';
import { SCHLACHT } from '../data/schlacht.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { pionierCmd, ensureBaumeister } from './field-pionier.js';
import { seite } from './verband.js';

const { hypot, max, min, abs } = Math;

function ensureDoktrin(w) {
  if (!w.mission) return null;
  if (!Array.isArray(w.mission.doktrin) || w.mission.doktrin.length < 2) {
    return initDoktrin(w);
  }
  for (let i = 0; i < 2; i++) {
    w.mission.doktrin[i].rollen ||= {};
    w.mission.doktrin[i].finten ||= {};
  }
  return w.mission.doktrin;
}

function emptyState() {
  return {
    polenMesseT: 0,
    polenEntfesselt: 0,
    polenEntfesseltAb: -1,
    polenErmuedung: 0,
    danzigKasse: 0,
    hauptmannGefallen: 0,
    scheinfluchtCdBis: 0,
    heulbolzenHits: 0,
    heulbolzenAbbruch: 0,
    startZahl: 0,
    letztTick: -10,
    rollen: {},
    finten: {},
  };
}

export function initDoktrin(w) {
  if (!w.mission) w.mission = {};
  w.mission.doktrin = [emptyState(), emptyState()];
  if (w.mission.vorbereitung) ensureBaumeister(w, 0);
  return w.mission.doktrin;
}

// Startmodifikatoren beim Erstellen eines Feldschlacht-Soldaten.
// Keine dynamischen Felder auf u (Figur bleibt monomorph & save/load-bitgleich).
export function applyFactionOnSpawn(w, u, pl, info = {}) {
  if (!u) return u;
  const partei = w?.pl?.[pl]?.partei;
  if (info.gr !== undefined) u.gr = max(u.gr || 0, info.gr);

  if (partei === 'orden') {
    const S = FIELD_SPEZIAL.orden;
    if (UNITS[u.u]?.mount) {
      u.hp = Math.round(u.hp * S.ritterHp);
      u.mhp = Math.round(u.mhp * S.ritterHp);
      u.gr = max(u.gr || 0, 2);
    }
  } else if (partei === 'prussen') {
    const S = FIELD_SPEZIAL.prussen;
    if (u.u === 'spearman' && S.schildtraegerHp) {
      u.hp = Math.round(u.hp * S.schildtraegerHp);
      u.mhp = Math.round(u.mhp * S.schildtraegerHp);
    }
  }
  return u;
}

// Ordens-Heulbolzen: Wenn ein Ordens-Armbruster/Pavesenschütze einen Reiter trifft,
// sinkt die Moral leicht und ein knapper Anritt kann abbrechen.
export function heulbolzenTreffer(w, schuetze, ziel) {
  if (!w || !schuetze || !ziel) return false;
  if (w.pl?.[schuetze.pl]?.partei !== 'orden') return false;
  if (schuetze.u !== 'xbowman' && schuetze.u !== 'pavisier') return false;
  if (!UNITS[ziel.u]?.mount) return false;

  const S = FIELD_SPEZIAL.orden;
  const dist = hypot(ziel.x - schuetze.x, ziel.z - schuetze.z);
  if (dist > S.heulbolzenScheu) return false;

  const ds = ensureDoktrin(w);
  const d = ds ? ds[schuetze.pl] : null;
  if (d) d.heulbolzenHits++;

  const v = ziel.vb ? w.vb.find(g => g.id === ziel.vb) : null;
  if (!v) return false;
  v.mo = max(0, v.mo - S.heulbolzenMut);

  if ((v.ph === 'anlauf' || v.bef === 'sturm') && v.mo < SCHLACHT.MORAL.wankt + 12) {
    v.bef = 'halten';
    v.ph = 'steht';
    v.ziel = 0;
    v.zg = 0;
    const zd = ds ? ds[ziel.pl] : null;
    if (zd) {
      zd.scheuBis ||= {};
      zd.scheuBis[v.id] = w.t + 60;
    }
    if (d) d.heulbolzenAbbruch++;
    w.emit?.('verband', { id: v.id, pl: v.pl, was: 'scheu', x: v.mx, z: v.mz });
    return true;
  }
  return false;
}

// Litauen (und Prußen): Prüft, ob ein Reiterfähnlein eine aktive Scheinflucht starten darf.
export function scheinfluchtMoeglich(w, v) {
  if (!w || !v || v.g !== 'reiter') return false;
  const partei = w.pl?.[v.pl]?.partei;
  if (partei !== 'litauen' && partei !== 'prussen') return false;
  const S = FIELD_SPEZIAL.litauen;
  const minMut = SCHLACHT.MORAL.weichen * S.scheinfluchtMut;
  if (v.mo < minMut) return false;
  if (v.ph !== 'gedraenge' && !(v.ph === 'marsch' && v.kt >= 0 && w.t - v.kt < 30)) return false;
  const d = ensureDoktrin(w)?.[v.pl];
  if (!d) return false;
  return w.t >= (d.scheinfluchtCdBis || 0);
}

// Danzigs einmalige Kriegskasse: ruft frische Söldner am eigenen Kartenrand aufs Feld.
export function kriegskasseCmd(w, pl) {
  if (!w || (pl !== 0 && pl !== 1)) return { ok: false, why: 'Ungültige Seite' };
  if (w.pl?.[pl]?.partei !== 'danzig') return { ok: false, why: 'Keine Danziger Kriegskasse' };
  const ds = ensureDoktrin(w);
  const d = ds[pl];
  if (d.danzigKasse) return { ok: false, why: 'Kriegskasse bereits ausgegeben' };

  const cfg = FIELD_SPEZIAL.danzig.kriegskasse;
  const info = mapInfoFromWorld(w);
  const edgeZ = pl === 1 ? max(10, info.nordZ - 14) : min(w.N - 10, info.suedZ - 14);
  const spawnX = info.dammX || 72;
  const basis = cfg.basisGroesse || 120;
  const groesse = w.mission?.groesse || d.startZahl || basis;
  const skal = max(1, groesse / basis);
  const spawnedFoot = [];
  const spawnedRanged = [];
  let idx = 0;

  for (const [rawTyp, baseCount] of Object.entries(cfg.truppen)) {
    const count = max(1, Math.round(baseCount * skal));
    const typ = feldTyp(rawTyp, UNITS);
    if (!UNITS[typ]) continue;
    for (let i = 0; i < count; i++) {
      const col = (idx % 6) - 2.5;
      const row = Math.floor(idx / 6);
      const sx = max(6, min(w.N - 6, spawnX + col * 1.6));
      const sz = max(6, min(w.N - 6, edgeZ + (pl === 1 ? row * 1.4 : -row * 1.4)));
      const u = w.addSoldier(typ, pl, sx, sz);
      if (u) {
        applyFactionOnSpawn(w, u, pl, rawTyp === 'axeman' ? { parteiTyp: 'schiffskind' } : {});
        if (UNITS[typ].rng) spawnedRanged.push(u.id);
        else spawnedFoot.push(u.id);
      }
      idx++;
    }
  }

  const total = spawnedFoot.length + spawnedRanged.length;
  if (!total) return { ok: false, why: 'Konnte keine Söldner aufstellen' };

  d.danzigKasse = 1;
  const yaw = pl === 1 ? 0 : Math.PI;
  const created = [];
  for (const ids of [spawnedFoot, spawnedRanged]) {
    if (ids.length >= SCHLACHT.MIN) {
      const res = w.cmd({ t: 'verband', pl, o: 'bilden', ids, yaw });
      if (res?.ok && res.vb?.length) created.push(...res.vb);
    }
  }
  w.emit?.('verband', { id: created[0] || 0, pl, was: 'verstaerkt', x: spawnX, z: edgeZ, n: total });
  w.sfx?.('horn_attack', spawnX, edgeZ);
  return { ok: true, n: total, vb: created };
}

// Reiner Multiplikator für Parteien-Schadensregeln.
export function doktrinSchadenFaktor(w, angreifer, ziel, typ) {
  if (!w || !angreifer || !ziel) return 1;
  let f = 1;
  const aPartei = w.pl?.[angreifer.pl]?.partei;
  const zPartei = w.pl?.[ziel.pl]?.partei;
  const fern = typ === 'arrow' || typ === 'bolt' || typ === 'javelin' || typ === 'fire' || typ === 'stone';

  if (aPartei === 'danzig' && angreifer.u === 'axeman' && !fern) {
    f *= FIELD_SPEZIAL.danzig.schiffskindSchaden;
  }
  if (zPartei === 'prussen' && typ === 'bolt') {
    f *= FIELD_SPEZIAL.prussen.bolzenEmpfindlich;
  }
  if (aPartei === 'prussen') {
    if (angreifer.u === 'lightcav' && !fern && FIELD_SPEZIAL.prussen.keulenreiterSchaden) {
      f *= FIELD_SPEZIAL.prussen.keulenreiterSchaden;
    }
    if (typ === 'javelin' && FIELD_SPEZIAL.prussen.speerWurfArmor) {
      const zArm = UNITS[ziel.u]?.armor;
      if (zArm === 'mail' || zArm === 'plate') f *= FIELD_SPEZIAL.prussen.speerWurfArmor;
    }
    const aTer = w.map?.ter?.[w.idx(angreifer.x, angreifer.z)];
    const zTer = w.map?.ter?.[w.idx(ziel.x, ziel.z)];
    if (aTer === TER.FOREST || zTer === TER.FOREST || aTer === TER.MARSH || zTer === TER.MARSH) {
      f *= FIELD_SPEZIAL.prussen.hinterhaltSchaden;
    }
  }
  if (aPartei === 'polen') {
    const S = FIELD_SPEZIAL.polen;
    const d = w.mission?.doktrin?.[angreifer.pl];
    if (d?.polenEntfesselt && w.t - d.polenEntfesseltAb <= S.ersterStossDauer) {
      const v = angreifer.vb ? w.vb.find(g => g.id === angreifer.vb) : null;
      if (v && (v.ph === 'anlauf' || v.bef === 'sturm')) {
        const messe = min(1, (d.polenMesseT || 0) / 300);
        f *= 1 + (S.ersterStossCharge - 1) * max(0.35, messe);
      }
    }
  }
  return f;
}

// Reiner Geländetempo-Ausgleich für Prußen und Litauer (Wald/Moor ohne Malus).
export function doktrinTempoFaktor(w, u, ter) {
  if (!w || !u) return 1;
  const partei = w.pl?.[u.pl]?.partei;
  if (partei === 'prussen' || partei === 'litauen') {
    if (ter === TER.MARSH) return 1.7;
    if (ter === TER.FOREST) return 1.15;
    if (partei === 'litauen' && UNITS[u.u]?.mount) return FIELD_SPEZIAL.litauen.flankenTempo;
  }
  return 1;
}

// Leichtgewichtiger Doktrin-Takt (alle 10 Takte).
export function tickDoktrin(w) {
  if (!w?.mission) return;
  const ds = ensureDoktrin(w);
  const info = mapInfoFromWorld(w);

  for (const pl of [0, 1]) {
    const partei = w.pl?.[pl]?.partei;
    if (!partei) continue;
    const d = ds[pl];
    if (w.t - (d.letztTick ?? -10) < 10) continue;
    d.letztTick = w.t;

    const myVbs = w.vb.filter(v => v.pl === pl);
    const liveUnits = w.units.filter(u => u.pl === pl && u.mil && u.hp > 0);
    if (!d.startZahl && liveUnits.length) d.startZahl = liveUnits.length;

    // Polen: Messe aufbauen -> erster Stoß -> späte Ermüdung
    if (partei === 'polen') {
      const S = FIELD_SPEZIAL.polen;
      const inKampf = myVbs.some(v => v.ph === 'gedraenge' || (v.kt >= 0 && w.t - v.kt < 30));
      if (!d.polenEntfesselt) {
        if (inKampf) {
          d.polenEntfesselt = 1;
          d.polenEntfesseltAb = w.t;
          const bonus = min(1, d.polenMesseT / 300);
          const mutPlus = Math.round(S.ersterStossMoral * bonus);
          if (mutPlus > 0) {
            for (const v of myVbs) v.mo = min(100, v.mo + mutPlus);
          }
        } else {
          d.polenMesseT = min(600, d.polenMesseT + 10);
        }
      }
      if (w.t >= S.ermuedungAb) {
        d.polenErmuedung = 1;
        for (const v of myVbs) {
          if (v.ph !== 'steht' && v.mue !== undefined) {
            v.mue = min(100, v.mue + 0.35 * (S.ermuedungFaktor - 1));
          }
        }
      }
    }

    // Prußen: fällt der Hauptmann, trifft ein spürbarer Moralschock
    if (partei === 'prussen' && !d.hauptmannGefallen) {
      const lordId = w.pl[pl]?.lordId;
      const lordUnit = lordId ? w.unit(lordId) : w.units.find(u => u.pl === pl && u.u === 'lord');
      if (lordUnit && lordUnit.hp <= 0) {
        d.hauptmannGefallen = 1;
        const schock = FIELD_SPEZIAL.prussen.hauptmannMoralSchock;
        for (const v of myVbs) {
          v.mo = max(0, v.mo - schock);
        }
        w.emit?.('verband', { id: myVbs[0]?.id || 0, pl, was: 'schrecken', x: lordUnit.x, z: lordUnit.z });
      }
    }

    // Danzig: KI zieht die Kriegskasse, sobald bedrängt
    if (partei === 'danzig' && !d.danzigKasse && (w.pl[pl]?.ai || pl === 1)) {
      const schwach = d.startZahl > 0 && liveUnits.length < d.startZahl * 0.65;
      const ownZ = pl === 1 ? info.nordZ : info.suedZ;
      const bedroht = w.units.filter(u => u.pl === 1 - pl && u.mil && u.hp > 0 && hypot(u.x - info.dammX, u.z - ownZ) < 24).length >= SCHLACHT.MIN;
      if (schwach || bedroht) {
        kriegskasseCmd(w, pl);
      }
    }
  }
}

// Kartenunabhängige Lesart aus w.mission.karteInfo (mit sauberem Fallback).
export function mapInfoFromWorld(w) {
  const k = w?.mission?.karteInfo;
  if (k) {
    return {
      id: k.id || w.mission?.battlefield || 'plain',
      offen: !!k.offen,
      engpass: !!k.engpass,
      moor: !!k.moor,
      wald: !!k.wald,
      eis: !!k.eis,
      fluss: !!k.fluss,
      linieZ: k.linieZ ?? 72,
      nordZ: k.nordZ ?? 46,
      suedZ: k.suedZ ?? 127,
      flankenX: k.flankenX || [52, 92],
      dammX: k.dammX ?? 72,
      dammHalbBreite: k.dammHalbBreite ?? (k.moor ? 8 : k.engpass ? 10 : 30),
    };
  }
  const bf = w?.mission?.battlefield || 'ford';
  return {
    id: bf,
    offen: bf === 'plain' || bf === 'ridge',
    engpass: bf === 'pass',
    moor: bf === 'causeway',
    wald: bf === 'clearing',
    eis: bf === 'frozen',
    fluss: bf === 'ford',
    linieZ: 72,
    nordZ: 46,
    suedZ: 127,
    flankenX: bf === 'causeway' ? [62, 82] : bf === 'pass' ? [56, 88] : [48, 96],
    dammX: 72,
    dammHalbBreite: bf === 'causeway' ? 8 : bf === 'pass' ? 10 : 30,
  };
}

function clampMap(w, x, z) {
  const lim = (w?.N || 144) - 6;
  return [max(6, min(lim, x)), max(6, min(lim, z))];
}

function nearest(units, x, z) {
  let best = null, bestD = Infinity;
  for (const u of units) {
    const d = hypot(u.x - x, u.z - z);
    if (d < bestD) { bestD = d; best = u; }
  }
  return best;
}

// Sucht im Zentrumskorridor die begehbare Kammhöhe im Z-Band [zMin, zMax].
export function sucheKammZ(w, x, zMin, zMax, dir = 1) {
  const N = w?.N || 144;
  const lo = max(6, Math.floor(min(zMin, zMax)));
  const hi = min(N - 6, Math.ceil(max(zMin, zMax)));
  const cx = max(6, min(N - 6, x));
  let bestZ = Math.round((lo + hi) * 0.5);
  let bestH = -Infinity;
  let minH = Infinity;
  for (let z = lo; z <= hi; z++) {
    let sum = 0;
    let cnt = 0;
    for (let ox = -10; ox <= 10; ox += 2) {
      const sx = max(6, min(N - 6, cx + ox));
      const idx = w.idx(sx, z);
      if (w.nav?.solid?.[idx] || w.map?.ter?.[idx] === TER.DEEP) continue;
      sum += typeof w.hAt === 'function' ? w.hAt(sx, z) : (w.h?.[idx] ?? 0);
      cnt++;
    }
    if (!cnt) continue;
    const avg = sum / cnt;
    if (avg < minH) minH = avg;
    if (avg > bestH + 0.01 || (abs(avg - bestH) <= 0.01 && dir * (z - bestZ) < 0)) {
      bestH = avg;
      bestZ = z;
    }
  }
  return { z: bestZ, h: bestH === -Infinity ? 0 : bestH, gain: bestH === -Infinity ? 0 : bestH - minH };
}

function isLightCavUnit(w, v) {
  if (!v?.ids?.length) return false;
  let light = 0, total = 0;
  for (const id of v.ids) {
    const u = w.unit?.(id);
    if (!u || u.hp <= 0 || u.rm) continue;
    total++;
    if (u.u === 'lightcav') light++;
  }
  return total > 0 && light * 2 >= total;
}

// Charaktervolle Feld-KI für alle 10 Burgherren, 5 großen Parteien und alle neuen Karten.
export function commandDoctrineArmy(w, pl, army, seen, send, mapInfo) {
  if (!army?.length) return;
  const info = mapInfo || mapInfoFromWorld(w);
  const p = w.pl?.[pl] || {};
  const partei = p.partei || null;
  const profile = getFieldProfile(partei || p.lord || 'guard');
  const dok = profile.doktrin;
  const ds = ensureDoktrin(w);
  const d = ds ? ds[pl] : null;
  const rollen = d?.rollen || {};
  const finten = d ? (d.finten ||= {}) : null;

  const dir = pl === 1 ? 1 : -1;
  const ownZ = pl === 1 ? info.nordZ : info.suedZ;
  const foeZ = pl === 1 ? info.suedZ : info.nordZ;
  const centerX = info.dammX ?? 72;
  const [westX, ostX] = info.flankenX || [52, 92];
  const dammHalf = info.dammHalbBreite ?? 20;
  const ownYaw = pl === 1 ? 0 : Math.PI;

  const forceSend = (v, o, x, z, width, target = 0, yaw) => {
    if (v.zg === target && v.bef === o && v.ort && hypot(v.ort[0] - x, v.ort[1] - z) < 3 &&
        (v.ziel || v.fd < v.rw || hypot(v.mx - x, v.mz - z) < 4)) return;
    w.cmd({ t: 'verband', pl, o, vb: v.id, x, z, W: width, tg: target, yaw });
  };

  const setVerf = (v, val) => {
    const tVal = val ? 1 : 0;
    if (v.verf === tVal) return;
    w.cmd({ t: 'verband', pl, o: 'verfolgen', vb: v.id, v: tVal });
  };

  // Kammhöhe ermitteln (für Höhenlinien-Doktrinen).
  const crestSeeking = dok === 'schluesselpunkt' || dok === 'defensiv_konter' || dok === 'bolzenmauer' ||
    dok === 'gevierthaufen' || dok === 'orden' || dok === 'danzig';
  const kamm = crestSeeking
    ? sucheKammZ(w, centerX, info.linieZ - 14, info.linieZ + 14, dir)
    : { z: info.linieZ, h: 0, gain: 0 };
  const anchorZ = crestSeeking && kamm.gain >= 0.5 ? kamm.z : info.linieZ;

  // Verfolgungseinstellungen je Doktrin sauber über w.cmd setzen.
  if (dok === 'rittersturm') {
    for (const v of army) if (v.g === 'reiter') setVerf(v, 1);
  } else if (dok === 'nahkampfwalze') {
    for (const v of army) if (v.g === 'fuss' || v.g === 'reiter') setVerf(v, 1);
  } else if (dok === 'defensiv_konter') {
    for (const v of army) setVerf(v, 0);
  }

  // Automatische Pechspur-Zündung für Hiltrud und Prußen, sobald >= 3 Feinde nahe sind.
  if ((dok === 'wald_feuer' || dok === 'prussen') && w.mission?.vorbereitung?.werke?.length) {
    for (const wk of w.mission.vorbereitung.werke) {
      if (wk.pl !== pl || wk.art !== 'pechspur' || wk.gezuendet) continue;
      const mx = (wk.x + (wk.x2 ?? wk.x)) * 0.5;
      const mz = (wk.z + (wk.z2 ?? wk.z)) * 0.5;
      let nearFoes = 0;
      for (const u of seen) {
        if (hypot(u.x - mx, u.z - mz) <= 4.5 && ++nearFoes >= 3) break;
      }
      if (nearFoes >= 3) {
        pionierCmd(w, w.pl[pl], { o: 'zuend', id: wk.id });
      }
    }
  }

  const foot = army.filter(v => v.g === 'fuss');
  const archers = army.filter(v => v.g === 'schuetzen');
  const horse = army.filter(v => v.g === 'reiter');
  const reserves = foot.filter(v => rollen[v.id] === 'reserve');
  const frontFoot = foot.filter(v => rollen[v.id] !== 'reserve');
  const frontZ = (frontFoot.length ? frontFoot : foot).length
    ? (pl === 1 ? max(...(frontFoot.length ? frontFoot : foot).map(v => v.mz)) : min(...(frontFoot.length ? frontFoot : foot).map(v => v.mz)))
    : ownZ + dir * 8;

  const foeNear = seen.filter(u => abs(u.z - frontZ) < 28);
  const foeRanged = seen.filter(u => UNITS[u.u]?.rng);
  const foeInOwn = seen.filter(u => hypot(u.x - centerX, u.z - ownZ) < 22);
  const threatened = foeInOwn.length >= SCHLACHT.REST;

  // Hilfsfunktion: sorgt dafür, dass schwere Reiter auf dem Moordamm nicht ins Moor geschickt werden.
  const canUseFlank = part => part === 'prussen' || part === 'litauen';
  const clampHorseX = (v, x) => {
    if (info.moor && !canUseFlank(partei)) {
      return max(centerX - dammHalf, min(centerX + dammHalf, x));
    }
    if (info.engpass && v.g === 'reiter') {
      return max(centerX - dammHalf, min(centerX + dammHalf, x));
    }
    return x;
  };

  // ---------- Ortlieb: geordneter Rückzug bei Unterzahl & schweren Verlusten ----------
  if (dok === 'sparen_abloesen' && d && d.startZahl > 0) {
    const aliveOwn = w.units.filter(u => u.pl === pl && u.mil && u.hp > 0 && !u.rm).length;
    if (aliveOwn < d.startZahl * 0.45 && seen.length >= aliveOwn * 1.6) {
      for (const v of army) {
        const [rx, rz] = clampMap(w, v.mx, ownZ);
        if (dir * (v.mz - rz) > 4) forceSend(v, 'zurueck', rx, rz, v.g === 'reiter' ? 4 : 6);
        else send(v, 'halten', rx, rz, v.g === 'reiter' ? 4 : 6, 0, ownYaw);
      }
      return;
    }
  }

  // ---------- Polen: erst die Messe, dann der Gesamtstoß ----------
  if (dok === 'polen' && d && !d.polenEntfesselt && d.polenMesseT < 220 && !threatened && foeNear.length < SCHLACHT.MIN) {
    const lineZ = ownZ + dir * 16;
    foot.forEach((v, i) => {
      const isRes = rollen[v.id] === 'reserve';
      const x = centerX + (i - (foot.length - 1) / 2) * 7;
      const [cx, cz] = clampMap(w, x, isRes ? lineZ - dir * 5 : lineZ);
      send(v, 'halten', cx, cz, 7, 0, ownYaw);
    });
    archers.forEach((v, i) => {
      const x = centerX + (i - (archers.length - 1) / 2) * 8;
      const [cx, cz] = clampMap(w, x, lineZ - dir * 8);
      send(v, 'halten', cx, cz, 8, 0, ownYaw);
    });
    horse.forEach((v, i) => {
      const side = (horse.some(h => rollen[h.id] === 'flankeL') && horse.some(h => rollen[h.id] === 'flankeR'))
        ? (rollen[v.id] === 'flankeL' ? -1 : rollen[v.id] === 'flankeR' ? 1 : (i % 2 === 0 ? -1 : 1))
        : (i % 2 === 0 ? -1 : 1);
      const x = clampHorseX(v, centerX + side * (info.moor ? 5 : 18 + Math.floor(i / 2) * 5));
      const [cx, cz] = clampMap(w, x, lineZ - dir * 2);
      send(v, 'halten', cx, cz, 5, 0, ownYaw);
    });
    return;
  }

  // ---------- Irmhild: geduldige Defensive auf Kammhöhe & später Zangen-Konter ----------
  const anyFootEngaged = foot.some(v => v.ph === 'gedraenge');
  const irmhildWait = dok === 'defensiv_konter' && w.t <= 550 && !threatened && !anyFootEngaged &&
    !seen.some(u => abs(u.z - anchorZ) < 16 && dir * (u.z - anchorZ) < 22);
  if (irmhildWait) {
    const holdZ = anchorZ - dir * (kamm.gain >= 0.5 ? 2 : 8);
    foot.forEach((v, i) => {
      const isRes = rollen[v.id] === 'reserve';
      const x = centerX + (i - (foot.length - 1) / 2) * 7;
      const [cx, cz] = clampMap(w, x, isRes ? holdZ - dir * 6 : holdZ);
      send(v, 'halten', cx, cz, 7, 0, ownYaw);
    });
    archers.forEach((v, i) => {
      const x = info.engpass ? (i % 2 === 0 ? 49 : 95) : centerX + (i - (archers.length - 1) / 2) * 8;
      const [cx, cz] = clampMap(w, x, holdZ - dir * 6);
      send(v, 'halten', cx, cz, 8, 0, ownYaw);
    });
    horse.forEach((v, i) => {
      const side = (horse.some(h => rollen[h.id] === 'flankeL') && horse.some(h => rollen[h.id] === 'flankeR'))
        ? (rollen[v.id] === 'flankeL' ? -1 : rollen[v.id] === 'flankeR' ? 1 : (i % 2 === 0 ? -1 : 1))
        : (i % 2 === 0 ? -1 : 1);
      const x = clampHorseX(v, centerX + side * (info.moor ? 5 : 16));
      const [cx, cz] = clampMap(w, x, holdZ - dir * 5);
      send(v, 'halten', cx, cz, 4, 0, ownYaw);
    });
    return;
  }

  // ---------- Notfall: Verteidigung des eigenen Dorfs ----------
  if (threatened) {
    const t = nearest(foeInOwn, centerX, ownZ);
    if (t) {
      const guardHorse = horse.find(v => v.ph !== 'gedraenge') || null;
      if (guardHorse) send(guardHorse, 'sturm', t.x, t.z, 4, t.vb || t.id);
    }
  }

  // Zwiesel: prüfen, ob Westflügel stark gebunden oder angeschlagen ist.
  const westFoot = foot.filter(v => (v.ort?.[0] ?? v.mx) < centerX);
  const westEngagedOrLosing = westFoot.some(v => v.ph === 'gedraenge' || v.mo < 58 || (v.n0 > 0 && v.n < v.n0 * 0.72));

  // ---------- Fußvolk ----------
  const hurtFront = dok === 'sparen_abloesen' && frontFoot.some(v => v.mo < 56 || (v.n0 > 0 && v.n < v.n0 * 0.65));
  foot.forEach((v, i) => {
    const r = rollen[v.id] || '';
    const side = dok === 'zwei_fluegel'
      ? (v.mx >= centerX ? 1 : -1)
      : ((v.ort?.[0] ?? v.mx) >= centerX ? 1 : -1);

    // Ortlieb: angeschlagene Fähnlein zurückziehen, frische Reserve nach vorn lösen.
    if (dok === 'sparen_abloesen') {
      if (r !== 'reserve' && (v.mo < 56 || (v.n0 > 0 && v.n < v.n0 * 0.65))) {
        const [rx, rz] = clampMap(w, v.mx, ownZ + dir * 10);
        if (dir * (v.mz - rz) > 5) {
          return forceSend(v, 'zurueck', rx, rz, 6);
        }
      }
      if (r === 'reserve' && (hurtFront || foeNear.length >= SCHLACHT.MIN || w.t > 380)) {
        const tgt = seen.length ? nearest(seen, v.mx, v.mz) : null;
        if (tgt) {
          const [cx, cz] = clampMap(w, tgt.x, tgt.z);
          return send(v, 'vor', cx, cz, 6, tgt.vb || tgt.id);
        }
      }
    }

    // Irmhild: Reserve (Hellebardiere etc.) greift nach Abwarten im Flankenhaken an.
    if (dok === 'defensiv_konter' && r === 'reserve' && (w.t > 550 || anyFootEngaged) && seen.length) {
      const tgt = nearest(seen, v.mx, v.mz);
      if (tgt) {
        const wingX = side < 0 ? min(westX, tgt.x - 14) : max(ostX, tgt.x + 14);
        const [wx, wz] = clampMap(w, wingX, tgt.z);
        if (abs(v.mx - tgt.x) < 10 || dir * (v.mz - tgt.z) >= -3) {
          return send(v, 'sturm', tgt.x, tgt.z, 6, tgt.vb || tgt.id);
        }
        return send(v, 'vor', wx, wz, 6);
      }
    }

    // Zwiesel: Westflügel rückt ab t >= 40 vor; Ostflügel wartet bis t >= 320 oder bis West bedrängt ist.
    if (dok === 'zwei_fluegel' && side > 0 && w.t < 320 && !westEngagedOrLosing && !threatened && dir * (v.mz - info.linieZ) < -6) {
      const [wx, wz] = clampMap(w, max(centerX + 14, ostX - 6), ownZ + dir * 18);
      return send(v, 'halten', wx, wz, 6, 0, ownYaw);
    }

    // Ziel-X nach Doktrin und Karte bestimmen.
    let tx;
    let width = 7;
    let bef = 'vor';
    const spread = i - (foot.length - 1) / 2;

    if (dok === 'zwei_fluegel') {
      const slot = i % 2;
      tx = side < 0
        ? min(centerX - 12, westX + 6 + slot * 4)
        : max(centerX + 12, ostX - 6 - slot * 4);
      width = 6;
    } else if (dok === 'tiefe_haufen') {
      tx = centerX + spread * 5.2;
      width = 6;
    } else if (dok === 'gevierthaufen') {
      tx = centerX + spread * 6;
      width = 6;
      if (kamm.gain >= 0.5 && dir * (v.mz - anchorZ) < -2 && !foeNear.length) bef = 'halten';
    } else if (dok === 'schluesselpunkt') {
      tx = centerX + spread * 5;
      width = 6;
      if (dir * (v.mz - anchorZ) < -2 && !foeNear.length) bef = 'halten';
    } else if (dok === 'nahkampfwalze') {
      tx = centerX + spread * 6.5;
      width = 7;
      bef = 'sturm';
    } else if (dok === 'polen') {
      tx = centerX + spread * 6.5;
      width = 7;
      bef = 'sturm';
    } else if (dok === 'wald_feuer' || dok === 'prussen') {
      // Mitte dünn/Köder, Hauptdruck über Wald-/Moorflügel.
      if (r === 'reserve' || (!info.wald && !info.moor && abs(spread) < 0.6)) {
        tx = centerX;
      } else {
        tx = side < 0 ? westX + (i % 2) * 5 : ostX - (i % 2) * 5;
      }
      width = 6;
    } else if (dok === 'danzig') {
      tx = centerX + spread * (info.engpass ? 4 : 6);
      width = 7;
      if (r === 'reserve' && foeNear.length) bef = 'sturm';
    } else if (dok === 'orden' && kamm.gain >= 0.5 && dir * (v.mz - anchorZ) < -2 && !foeNear.length) {
      tx = centerX + spread * 6;
      width = 6;
      bef = 'halten';
    } else if (info.engpass) {
      tx = centerX + spread * 4.2;
      width = 6;
    } else if (info.moor) {
      tx = centerX + max(-dammHalf, min(dammHalf, spread * 4.8));
      width = 6;
    } else if (info.wald) {
      tx = i % 2 === 0 ? westX + 4 : ostX - 4;
      width = 6;
    } else {
      tx = centerX + spread * 6.5;
    }

    const holdOnCrest = (dok === 'schluesselpunkt' || (crestSeeking && kamm.gain >= 0.5 && !foeNear.length && bef === 'halten'));
    const goalZ = holdOnCrest && dir * (v.mz - anchorZ) < 0 ? anchorZ : foeZ;
    const [cx, cz] = clampMap(w, tx, goalZ);
    send(v, bef, cx, cz, width);
  });

  // ---------- Schützen (inkl. Wald-Plänkler) ----------
  archers.forEach((v, i) => {
    const r = rollen[v.id] || '';
    const side = dok === 'zwei_fluegel'
      ? (v.mx >= centerX ? 1 : -1)
      : ((v.ort?.[0] ?? v.mx) >= centerX ? 1 : -1);
    if (v.bef === 'vor' && v.fd < v.rw - 1) return;
    const spread = i - (archers.length - 1) / 2;
    const back = (dok === 'bolzenmauer' || dok === 'orden' || dok === 'danzig') ? 5 : 7;
    let tx;
    let tz = foot.length ? frontZ - dir * back : anchorZ - dir * 6;

    if (info.engpass) {
      // Auf Passkarte Schützen auf die erhöhten Felsabsätze (x ≈ 49 / 95) stellen.
      tx = i % 2 === 0 ? 49 : 95;
      tz = anchorZ - dir * 4;
    } else if (r === 'wald' || dok === 'wald_feuer' || dok === 'prussen') {
      tx = side < 0 ? westX : ostX;
    } else if (dok === 'bolzenmauer' || dok === 'orden' || dok === 'danzig') {
      tx = centerX + spread * (info.moor ? 4.5 : 8);
      if (kamm.gain >= 0.5) tz = anchorZ - dir * (back - 1);
    } else {
      tx = centerX + spread * 7.5;
    }

    // Richenza / Orden / Danzig: erst Linie bilden, dann gezielt auf Reiter (Orden) schießen.
    const tgt = (dok === 'orden' && seen.some(u => UNITS[u.u]?.mount))
      ? nearest(seen.filter(u => UNITS[u.u]?.mount), v.mx, v.mz)
      : null;
    const [cx, cz] = clampMap(w, tx, dir * (tz - foeZ) < -10 ? tz : foeZ - dir * 4);
    if (tgt && hypot(tgt.x - v.mx, tgt.z - v.mz) <= v.rw + 4) {
      return send(v, 'vor', tgt.x, tgt.z, 8, tgt.vb || tgt.id);
    }
    send(v, 'vor', cx, cz, 8);
  });

  // Veraltete Finten-Einträge bereinigen.
  if (finten) {
    for (const k of Object.keys(finten)) {
      const f = finten[k];
      if (!f || w.t - f.t > 140 || !army.some(v => String(v.id) === k)) {
        delete finten[k];
      }
    }
  }

  // ---------- Reiter ----------
  const feintCapable = dok === 'litauen' || dok === 'prussen' || dok === 'sparen_abloesen' || dok === 'wald_feuer';
  const flankeLCount = horse.filter(v => rollen[v.id] === 'flankeL').length;
  const flankeRCount = horse.filter(v => rollen[v.id] === 'flankeR').length;
  const balancedWings = flankeLCount > 0 && flankeRCount > 0;
  horse.forEach((v, i) => {
    const r = rollen[v.id] || '';
    const side = balancedWings
      ? (r === 'flankeL' ? -1 : r === 'flankeR' ? 1 : (i % 2 === 0 ? -1 : 1))
      : (i % 2 === 0 ? -1 : 1);

    // Zweistufige Scheinflucht -> Wendestoß (mit wendeT +40 % Schaden in verband.js).
    if (feintCapable && finten) {
      const finte = finten[v.id];
      if (finte) {
        if (finte.wende) {
          if (v.ph === 'gedraenge') delete finten[v.id];
          else {
            const p = seen.find(u => (u.vb || u.id) === finte.tg) || nearest(seen, v.mx, v.mz);
            if (p) return send(v, 'sturm', p.x, p.z, 4, p.vb || p.id);
          }
        } else {
          const distBack = hypot(v.mx - finte.rx, v.mz - finte.rz);
          if (distBack >= 5 && w.t - finte.t >= 25) {
            const pursuer = seen.find(u => (u.vb || u.id) === finte.tg) || nearest(seen, v.mx, v.mz);
            if (pursuer) {
              const pV = pursuer.vb ? w.vb.find(g => g.id === pursuer.vb) : null;
              const exposed = !pV || pV.ph === 'marsch' || pV.ph === 'anlauf' || seite(pV, v.mx, v.mz) > 0;
              if (exposed || hypot(pursuer.x - v.mx, pursuer.z - v.mz) < 16) {
                finte.wende = 1;
                return forceSend(v, 'sturm', pursuer.x, pursuer.z, 4, pursuer.vb || pursuer.id);
              }
            }
          }
          // Weiter zurückweichen bis Wendepunkt erreicht.
          if (w.t - finte.t < 75) return;
          delete finten[v.id];
        }
      } else {
        const canFeint = (dok === 'litauen' || dok === 'prussen')
          ? scheinfluchtMoeglich(w, v)
          : (isLightCavUnit(w, v) && v.mo >= SCHLACHT.MORAL.weichen &&
            (v.ph === 'gedraenge' || (v.kt >= 0 && w.t - v.kt < 35)) &&
            w.t >= (d?.scheinfluchtCdBis || 0));
        const inSkirmish = (w.t - (v.pt || 0) >= 30) || (v.kt >= 0 && w.t - v.kt >= 30);
        if (canFeint && inSkirmish) {
          const S = FIELD_SPEZIAL.litauen;
          const foe = nearest(seen, v.mx, v.mz);
          const pullDist = dok === 'litauen' ? S.scheinfluchtWeit : 12;
          const [rx, rz] = clampMap(w, v.mx + side * 6, v.mz - dir * pullDist);
          finten[v.id] = { t: w.t, tg: foe ? (foe.vb || foe.id) : 0, rx: v.mx, rz: v.mz, wende: 0 };
          if (d) {
            const cdFak = dok === 'litauen' ? S.scheinfluchtAbkling : 0.8;
            d.scheinfluchtCdBis = w.t + Math.round(SCHLACHT.FELDHERR.SCHEINFLUCHT.sperre * cdFak);
          }
          return forceSend(v, 'zurueck', rx, rz, 4);
        }
      }
    }

    // Moordamm: schwere Reiter nicht ins Moor!
    const wantWide = info.moor && canUseFlank(partei)
      ? (side < 0 ? westX - 8 : ostX + 8)
      : (side < 0 ? westX : ostX);
    const laneX = clampHorseX(v, dok === 'rittersturm' ? centerX + side * 6 : wantWide + side * Math.floor(i / 2) * 4);

    // Orden: Reiterbrüder halten erst als Konter-Reserve, bis der Feind nah ist.
    if (dok === 'orden' && !foeNear.length && dir * (v.mz - anchorZ) < -12 && w.t < 420) {
      const [rx, rz] = clampMap(w, centerX + side * (info.moor ? 5 : 16), ownZ + dir * 16);
      return send(v, 'halten', rx, rz, 4, 0, ownYaw);
    }

    // Irmhild: nach Abwarten mit Rittern außen um den Flügel herum in den Sturm!
    if (dok === 'defensiv_konter' && (w.t > 550 || anyFootEngaged) && seen.length) {
      const tgt = foeRanged.length >= SCHLACHT.REST ? nearest(foeRanged, v.mx, v.mz) : nearest(seen, v.mx, v.mz);
      if (tgt) {
        const hookX = clampHorseX(v, side < 0 ? min(westX, tgt.x - 16) : max(ostX, tgt.x + 16));
        if (abs(v.mx - tgt.x) > 12 && dir * (v.mz - tgt.z) < -6) {
          const [wx, wz] = clampMap(w, hookX, tgt.z - dir * 4);
          return send(v, 'halten', wx, wz, 4);
        }
        return send(v, 'sturm', tgt.x, tgt.z, 4, tgt.vb || tgt.id);
      }
    }

    // Meinloh: ungestümer Rittersturm direkt voraus, ignoriert Infanterieschirm!
    if (dok === 'rittersturm' && seen.length) {
      const tgt = foeRanged.length >= SCHLACHT.REST ? nearest(foeRanged, v.mx, v.mz) : nearest(seen, v.mx, v.mz);
      if (tgt) {
        return send(v, 'sturm', clampHorseX(v, tgt.x), tgt.z, 4, tgt.vb || tgt.id);
      }
    }

    // Zielpriorität: feindliche Schützen an den Flanken oder Flankenstoß.
    const tgtRanged = foeRanged.length >= SCHLACHT.REST
      ? nearest(foeRanged, v.mx, v.mz)
      : null;
    if (tgtRanged && (dok === 'litauen' || dok === 'prussen' || hypot(tgtRanged.x - v.mx, tgtRanged.z - v.mz) < 26)) {
      const tx = info.moor && !canUseFlank(partei) ? clampHorseX(v, tgtRanged.x) : tgtRanged.x;
      return send(v, 'sturm', tx, tgtRanged.z, 4, tgtRanged.vb || tgtRanged.id);
    }

    // Weiter Bogen über die Flanke bis an den Rücken des Gegners.
    if ((dok === 'litauen' || dok === 'prussen' || dok === 'zwei_fluegel') && dir * (v.mz - info.linieZ) < 10) {
      const [wx, wz] = clampMap(w, laneX, info.linieZ + dir * 12);
      return send(v, 'halten', wx, wz, 4);
    }

    const [cx, cz] = clampMap(w, info.moor && !canUseFlank(partei) ? centerX + side * 4 : laneX, foeZ);
    send(v, 'sturm', cx, cz, 4);
  });
}
