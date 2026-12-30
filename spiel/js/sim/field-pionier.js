// Vorbereitungs- und Pionierphase für freie Feldschlachten.
// Rein rechnerisch: kein DOM, kein three.js, kein Math.random. Alle Daten sind JSON-serialisierbar.
import { PIONIER_BUDGET, PIONIER_WERKE, AI_PIONIER_STIL } from '../data/field-pionier.js';
import { FIELD_MAPS } from '../data/field-maps.js';
import { UNITS } from '../data/units.js';
import { TER } from '../data/terrain.js';
import { hurt, rangeOf } from './army.js';
import { setAnim } from './move.js';
import { drueckt } from './moral.js';
import { igniteTile } from './siege.js';

const { sin, cos, atan2, hypot, floor, round, max, min, sqrt } = Math;

const CLEARING_DMG = {
  axeman: 18,
  halberdier: 14,
  maceman: 12,
  swordsman: 10,
  spearman: 8,
};

function mitteZVon(w) {
  return FIELD_MAPS[w.mission?.battlefield]?.eigenschaften?.linieZ ?? 72;
}

function defaultYaw(pl) {
  return pl === 0 ? Math.PI : 0; // Südheer schaut nach Norden (-z), Nordheer nach Süden (+z)
}

function normalizeSegment(x, z, x2, z2, yaw, laenge) {
  const half = laenge / 2;
  if (Number.isFinite(x2) && Number.isFinite(z2)) {
    const dx = x2 - x;
    const dz = z2 - z;
    const d = hypot(dx, dz);
    if (d >= 0.75) {
      const k = d > laenge ? laenge / d : 1;
      const ex = x + dx * k;
      const ez = z + dz * k;
      // Normalenrichtung zur Linie: vorwärts zum Feind hin (im Zweifel anhand yaw)
      const nyaw = Number.isFinite(yaw) ? yaw : atan2(dz, -dx);
      return { ax: x, az: z, bx: ex, bz: ez, len: d * k, yaw: nyaw };
    }
  }
  const ry = Number.isFinite(yaw) ? yaw : 0;
  // In Mauerkrone ist vorwärts (sin(yaw), cos(yaw)), rechts davon (cos(yaw), -sin(yaw)).
  const tx = cos(ry);
  const tz = -sin(ry);
  return {
    ax: x - tx * half,
    az: z - tz * half,
    bx: x + tx * half,
    bz: z + tz * half,
    len: laenge,
    yaw: ry,
  };
}

function samplePoints(seg, abstand) {
  const n = max(2, round(seg.len / abstand) + 1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    out.push([seg.ax + (seg.bx - seg.ax) * t, seg.az + (seg.bz - seg.az) * t]);
  }
  return out;
}

function stripTiles(w, seg, breite) {
  const seen = new Set();
  const out = [];
  const halfW = breite * 0.5;
  const dx = seg.bx - seg.ax;
  const dz = seg.bz - seg.az;
  const l = hypot(dx, dz) || 1;
  const nx = -dz / l;
  const nz = dx / l;
  const steps = max(1, Math.ceil(l * 2));
  const across = max(1, Math.ceil(halfW * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = seg.ax + dx * t;
    const pz = seg.az + dz * t;
    for (let j = -across; j <= across; j++) {
      const s = (j / across) * halfW;
      const tx = floor(px + nx * s);
      const tz = floor(pz + nz * s);
      if (!w.inside(tx, tz, 1)) continue;
      const idx = tz * w.N + tx;
      if (w.map.ter[idx] === TER.DEEP || seen.has(idx)) continue;
      seen.add(idx);
      out.push([tx, tz]);
    }
  }
  return out;
}

function ensureGrabenMap(w) {
  const werke = w.mission?.vorbereitung?.werke;
  if (!werke || !werke.length) {
    w._grabenMap = null;
    w._grabenVer = 0;
    return null;
  }
  let ver = werke.length;
  for (const wk of werke) if (wk.art === 'erdgraben') ver = ver * 31 + wk.id;
  if (w._grabenMap && w._grabenVer === ver) return w._grabenMap;
  const N = w.N;
  const mask = new Uint8Array(N * N); // Bit 0 = pl 0, Bit 1 = pl 1
  for (const wk of werke) {
    if (wk.art !== 'erdgraben' || !wk.tiles || (wk.prog ?? 1) < 1) continue;
    const bit = wk.pl === 1 ? 2 : 1;
    for (const [tx, tz] of wk.tiles) {
      if (tx >= 0 && tz >= 0 && tx < N && tz < N) mask[tz * N + tx] |= bit;
    }
  }
  w._grabenMap = mask;
  w._grabenVer = ver;
  return mask;
}

function inOwnFieldArea(w, pl, x, z) {
  if (!w.inside(x, z, 2)) return false;
  const mz = mitteZVon(w);
  // Bis knapp vor den jenseitigen Hang darf geschanzt werden, solange keine feindliche Einheit in Reichweite steht.
  return pl === 0 ? z >= mz - 6 : z <= mz + 6;
}

export function feindGefahrRadius(w, u) {
  const def = UNITS[u.u];
  if (!def) return 0;
  if (def.rng) return rangeOf(w, u, def) + 2.5;
  if (def.mount) return 16.5;
  return 11.5;
}

export function feindGefahrZonen(w, pl = 0) {
  const out = [];
  for (const u of w.units) {
    if (!u || u.rm || u.hp <= 0 || !u.mil || u.under || u.inside || !w.foe(pl, u.pl)) continue;
    const def = UNITS[u.u];
    if (!def || def.engine) continue;
    // Versteckte Waldschützen verraten ihren Gefahrenkreis erst, wenn sie geschossen haben oder nah sind.
    if (def.stealth && !(w.t - (u.sT || -99) < 40) && w.map.ter[w.idx(u.x, u.z)] === TER.FOREST) continue;
    if (u.vb) {
      const vb = w.vb.find(v => v.id === u.vb);
      if (vb && vb.ph === 'flieht') continue;
    }
    out.push({ x: u.x, z: u.z, r: feindGefahrRadius(w, u), rng: !!def.rng, mount: !!def.mount });
  }
  return out;
}

export function feindGefahrBeiWerk(w, pl, punkte, zonen = null) {
  const Z = zonen || feindGefahrZonen(w, pl);
  for (const [px, pz] of punkte) {
    for (const f of Z) {
      if (hypot(px - f.x, pz - f.z) <= f.r) return f;
    }
  }
  return null;
}

function defaultBaumeisterPos(w, pl) {
  const mz = mitteZVon(w);
  const vbs = (w.vb || []).filter(v => v.pl === pl && v.g === 'fuss' && v.n > 0);
  let cx = 72;
  let fz = pl === 0 ? mz + 18 : mz - 18;
  if (vbs.length) {
    cx = vbs.reduce((s, v) => s + v.mx, 0) / vbs.length;
    fz = pl === 0 ? max(...vbs.map(v => v.mz)) + 4 : min(...vbs.map(v => v.mz)) - 4;
  }
  return [max(14, min(w.N - 14, cx)), max(12, min(w.N - 12, fz))];
}

export function ensureBaumeister(w, pl = 0) {
  const v = w.mission?.vorbereitung;
  if (!v) return [];
  v.bmSpawned ||= [0, 0];
  v.bmIds ||= [[], []];
  const existing = w.units.filter(u => u.pl === pl && u.u === 'engineer' && u.hp > 0 && !u.rm && !u.crew);
  if (v.bmSpawned[pl]) {
    v.bmIds[pl] = existing.map(u => u.id);
    return existing;
  }
  v.bmSpawned[pl] = 1;
  if (existing.length >= 2) {
    v.bmIds[pl] = existing.map(u => u.id);
    return existing;
  }
  const budget = Array.isArray(v.max) ? (v.max[pl] || 0) : (typeof v.max === 'number' ? v.max : 0);
  if (budget <= 0) return existing;
  const need = max(0, 4 - existing.length);
  const [cx, cz] = defaultBaumeisterPos(w, pl);
  const yaw = defaultYaw(pl);
  const spawned = [];
  for (let i = 0; i < need; i++) {
    const off = (i - (need - 1) / 2) * 1.6;
    const x = max(6, min(w.N - 6, cx + off));
    const z = max(6, min(w.N - 6, cz));
    const u = w.addSoldier('engineer', pl, x, z, { st: 'hold' });
    if (u) {
      u.yaw = yaw;
      u.hx = u.x;
      u.hz = u.z;
      spawned.push(u);
    }
  }
  const all = [...existing, ...spawned];
  v.bmIds[pl] = all.map(u => u.id);
  return all;
}

export function lebendeBaumeister(w, pl = 0) {
  return w.units.filter(u => u.pl === pl && u.u === 'engineer' && u.hp > 0 && !u.rm && !u.crew);
}

function removeWerkById(w, v, id, pl) {
  const idx = v.werke.findIndex(wk => wk.id === id && wk.pl === pl);
  if (idx < 0) return false;
  const wk = v.werke[idx];
  v.werke.splice(idx, 1);
  v.punkte[pl] = min(v.max[pl], v.punkte[pl] + (wk.kosten || 0));
  if (wk.art === 'spitzpfaehle' && w.pfaehle?.length) {
    w.pfaehle = w.pfaehle.filter(pf => pf.wid !== wk.id);
  } else if (wk.art === 'erdgraben') {
    w._grabenMap = null;
  } else if (wk.art === 'pechspur' && wk.tiles) {
    for (const [tx, tz] of wk.tiles) {
      if (!w.inside(tx, tz, 0)) continue;
      const i = tz * w.N + tx;
      if (w.moatOwn[i] === pl) {
        w.pitch[i] = 0;
        w.moatOwn[i] = -1;
        w.emit('wall', { x: tx, z: tz });
      }
    }
  } else if (wk.art === 'schirmwand' && wk.uids) {
    for (const uid of wk.uids) {
      const u = w.unit(uid);
      if (u) {
        u.rm = 1;
        u.hp = 0;
      }
    }
  }
  w.emit('vorbereitung', { aktiv: v.aktiv, pl, abbau: wk.id, art: wk.art });
  return true;
}

export function initVorbereitung(w, size = 240, opts = {}) {
  const budget = opts.budget ?? PIONIER_BUDGET[size] ?? 8;
  w.mission ||= {};
  w.mission.vorbereitung = {
    aktiv: opts.aktiv === undefined ? 1 : opts.aktiv ? 1 : 0,
    punkte: [budget, budget],
    max: [budget, budget],
    werke: [],
    aiDone: 0,
    nid: 1,
    bmSpawned: [0, 0],
    bmIds: [[], []],
  };
  w.pfaehle = [];
  w._grabenMap = null;
  w._grabenVer = 0;
  return w.mission.vorbereitung;
}

function werkMitte(wk) {
  return [(wk.x + (wk.x2 ?? wk.x)) * 0.5, (wk.z + (wk.z2 ?? wk.z)) * 0.5];
}

function finalisiereWerk(w, wk) {
  wk.prog = 1;
  const [mx, mz] = werkMitte(wk);
  if (wk.art === 'spitzpfaehle' && w.pfaehle?.length) {
    for (const pf of w.pfaehle) {
      if (pf.wid === wk.id) pf.prog = 1;
    }
  } else if (wk.art === 'erdgraben') {
    w._grabenMap = null;
    w._grabenVer = 0;
  } else if (wk.art === 'pechspur' && wk.tiles) {
    for (const [tx, tz] of wk.tiles) {
      if (!w.inside(tx, tz, 0)) continue;
      const i = tz * w.N + tx;
      if (w.occ[i] || w.map.ter[i] === TER.DEEP) continue;
      w.pitch[i] = 1;
      w.moatOwn[i] = wk.pl;
      w.emit('wall', { x: tx, z: tz });
    }
  } else if (wk.art === 'schirmwand' && (!wk.uids || !wk.uids.length)) {
    const spec = PIONIER_WERKE.schirmwand;
    const yaw = wk.yaw ?? defaultYaw(wk.pl);
    const tx = cos(yaw);
    const tz = -sin(yaw);
    const uids = [];
    for (let i = 0; i < spec.anzahl; i++) {
      const off = (i - (spec.anzahl - 1) / 2) * spec.abstand;
      const px = wk.x + tx * off;
      const pz = wk.z + tz * off;
      if (!w.inside(px, pz, 1)) continue;
      if (w.map.ter[w.idx(px, pz)] === TER.DEEP) continue;
      const u = w.addSoldier('mantlet', wk.pl, px, pz);
      u.st = 'hold';
      u.yaw = yaw;
      uids.push(u.id);
    }
    wk.uids = uids;
  }
  w.sfx?.(wk.art === 'erdgraben' ? 'dig' : 'place_wood', mx, mz);
  w.fx?.(wk.art === 'erdgraben' ? 'dust' : 'chips', mx, w.hAt(mx, mz) + 0.25, mz);
  w.emit('vorbereitung', { aktiv: w.mission?.vorbereitung?.aktiv || 0, pl: wk.pl, fertig: wk.id, art: wk.art });
}

function bauWerk(w, v, pl, c) {
  const spec = PIONIER_WERKE[c.art];
  if (!spec) return { ok: false, r: 'Unbekanntes Pionierwerk' };
  if ((v.punkte[pl] || 0) < spec.kosten) return { ok: false, r: 'Zu wenig Pionierpunkte' };
  const baumeister = ensureBaumeister(w, pl);
  if (!baumeister.length) return { ok: false, r: 'Keine Baumeister mehr einsatzfähig' };
  const x = c.x;
  const z = c.z;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, r: 'Ungültige Position' };
  const yaw = Number.isFinite(c.yaw) ? c.yaw : defaultYaw(pl);
  if (!inOwnFieldArea(w, pl, x, z)) return { ok: false, r: 'Zu weit im feindlichen Aufmarschraum' };
  if (Number.isFinite(c.x2) && Number.isFinite(c.z2) && !inOwnFieldArea(w, pl, c.x2, c.z2)) {
    return { ok: false, r: 'Zu weit im feindlichen Aufmarschraum' };
  }
  const tile = w.idx(x, z);
  if (w.map.ter[tile] === TER.DEEP) return { ok: false, r: 'Nicht im tiefen Wasser' };

  const wid = v.nid++;
  if (spec.id === 'spitzpfaehle') {
    const seg = normalizeSegment(x, z, c.x2, c.z2, yaw, spec.laenge);
    if (!inOwnFieldArea(w, pl, seg.ax, seg.az) || !inOwnFieldArea(w, pl, seg.bx, seg.bz)) {
      return { ok: false, r: 'Zu weit im feindlichen Aufmarschraum' };
    }
    const pts = samplePoints(seg, spec.abstand);
    if (!c.missionsbau && feindGefahrBeiWerk(w, pl, [[seg.ax, seg.az], [(seg.ax + seg.bx) * 0.5, (seg.az + seg.bz) * 0.5], [seg.bx, seg.bz]])) {
      return { ok: false, r: 'Zu nah am Feind — Baumeister in Reichweite' };
    }
    w.pfaehle ||= [];
    const pids = [];
    for (const [px, pz] of pts) {
      if (!w.inside(px, pz, 1)) continue;
      if (w.map.ter[w.idx(px, pz)] === TER.DEEP) continue;
      const pid = v.nid++;
      w.pfaehle.push({
        id: pid,
        wid,
        pl,
        x: Math.round(px * 100) / 100,
        z: Math.round(pz * 100) / 100,
        yaw: Math.round(seg.yaw * 1000) / 1000,
        hp: spec.hp,
        mhp: spec.hp,
        cd: 0,
        prog: c.sofort ? 1 : 0,
      });
      pids.push(pid);
    }
    if (!pids.length) return { ok: false, r: 'Kein Platz für Pfähle' };
    v.punkte[pl] -= spec.kosten;
    v.werke.push({
      id: wid,
      pl,
      art: spec.id,
      kosten: spec.kosten,
      x: seg.ax,
      z: seg.az,
      x2: seg.bx,
      z2: seg.bz,
      yaw: seg.yaw,
      pids,
      prog: c.sofort ? 1 : 0,
      bauIds: [],
    });
    w.emit('vorbereitung', { aktiv: v.aktiv, pl, bau: wid, art: spec.id });
    return { ok: true, id: wid };
  }

  if (spec.id === 'erdgraben') {
    const seg = normalizeSegment(x, z, c.x2, c.z2, yaw, spec.laenge);
    if (!inOwnFieldArea(w, pl, seg.ax, seg.az) || !inOwnFieldArea(w, pl, seg.bx, seg.bz)) {
      return { ok: false, r: 'Zu weit im feindlichen Aufmarschraum' };
    }
    if (!c.missionsbau && feindGefahrBeiWerk(w, pl, [[seg.ax, seg.az], [(seg.ax + seg.bx) * 0.5, (seg.az + seg.bz) * 0.5], [seg.bx, seg.bz]])) {
      return { ok: false, r: 'Zu nah am Feind — Baumeister in Reichweite' };
    }
    const tiles = stripTiles(w, seg, spec.breite);
    if (!tiles.length) return { ok: false, r: 'Kein Platz für den Graben' };
    v.punkte[pl] -= spec.kosten;
    v.werke.push({
      id: wid,
      pl,
      art: spec.id,
      kosten: spec.kosten,
      x: seg.ax,
      z: seg.az,
      x2: seg.bx,
      z2: seg.bz,
      yaw: seg.yaw,
      tiles,
      prog: c.sofort ? 1 : 0,
      bauIds: [],
    });
    w._grabenMap = null;
    w.emit('vorbereitung', { aktiv: v.aktiv, pl, bau: wid, art: spec.id });
    return { ok: true, id: wid };
  }

  if (spec.id === 'pechspur') {
    const seg = normalizeSegment(x, z, c.x2, c.z2, yaw, spec.laenge);
    if (!inOwnFieldArea(w, pl, seg.ax, seg.az) || !inOwnFieldArea(w, pl, seg.bx, seg.bz)) {
      return { ok: false, r: 'Zu weit im feindlichen Aufmarschraum' };
    }
    if (!c.missionsbau && feindGefahrBeiWerk(w, pl, [[seg.ax, seg.az], [(seg.ax + seg.bx) * 0.5, (seg.az + seg.bz) * 0.5], [seg.bx, seg.bz]])) {
      return { ok: false, r: 'Zu nah am Feind — Baumeister in Reichweite' };
    }
    const tiles = stripTiles(w, seg, 1.3).filter(([tx, tz]) => {
      const i = tz * w.N + tx;
      return !w.occ[i] && w.map.ter[i] !== TER.DEEP;
    });
    if (!tiles.length) return { ok: false, r: 'Kein Platz für die Pechspur' };
    v.punkte[pl] -= spec.kosten;
    const wk = {
      id: wid,
      pl,
      art: spec.id,
      kosten: spec.kosten,
      x: seg.ax,
      z: seg.az,
      x2: seg.bx,
      z2: seg.bz,
      yaw: seg.yaw,
      tiles,
      gezuendet: 0,
      prog: c.sofort ? 1 : 0,
      bauIds: [],
    };
    v.werke.push(wk);
    if (c.sofort) finalisiereWerk(w, wk);
    w.emit('vorbereitung', { aktiv: v.aktiv, pl, bau: wid, art: spec.id });
    return { ok: true, id: wid };
  }

  if (spec.id === 'schirmwand') {
    if (!c.missionsbau && feindGefahrBeiWerk(w, pl, [[x, z]])) {
      return { ok: false, r: 'Zu nah am Feind — Baumeister in Reichweite' };
    }
    v.punkte[pl] -= spec.kosten;
    const wk = {
      id: wid,
      pl,
      art: spec.id,
      kosten: spec.kosten,
      x,
      z,
      yaw,
      uids: [],
      prog: c.sofort ? 1 : 0,
      bauIds: [],
    };
    v.werke.push(wk);
    if (c.sofort) finalisiereWerk(w, wk);
    w.emit('vorbereitung', { aktiv: v.aktiv, pl, bau: wid, art: spec.id });
    return { ok: true, id: wid };
  }

  return { ok: false, r: 'Unbekanntes Pionierwerk' };
}

function zuendePechspur(w, v, pl, c) {
  let werk = null;
  if (Number.isFinite(c.id)) {
    werk = v.werke.find(wk => wk.id === c.id && wk.pl === pl && wk.art === 'pechspur' && !wk.gezuendet && (wk.prog ?? 1) >= 1);
  } else {
    let bd = 1e9;
    for (const wk of v.werke) {
      if (wk.pl !== pl || wk.art !== 'pechspur' || wk.gezuendet || (wk.prog ?? 1) < 1) continue;
      const mx = (wk.x + (wk.x2 ?? wk.x)) * 0.5;
      const mz = (wk.z + (wk.z2 ?? wk.z)) * 0.5;
      const d = Number.isFinite(c.x) && Number.isFinite(c.z) ? hypot(mx - c.x, mz - c.z) : 0;
      if (d < bd) {
        bd = d;
        werk = wk;
      }
    }
  }
  if (!werk || !werk.tiles?.length) return { ok: false, r: 'Keine Pechspur gefunden' };
  const mx = (werk.x + (werk.x2 ?? werk.x)) * 0.5;
  const mz = (werk.z + (werk.z2 ?? werk.z)) * 0.5;
  let zuender = false;
  for (const u of w.units) {
    if (u.rm || u.hp <= 0 || u.pl !== pl || !u.mil) continue;
    if (u.u === 'firebug' || u.u === 'firecart' || u.u === 'archer' || u.u === 'xbowman' || u.u === 'pavisier' || u.u === 'ranger' || u.fa > w.t) {
      if (hypot(u.x - mx, u.z - mz) <= 28) {
        zuender = true;
        break;
      }
    }
  }
  if (!zuender && w.fires?.some(f => hypot(f.x - mx, f.z - mz) <= 6)) zuender = true;
  if (!zuender) return { ok: false, r: 'Kein Schütze oder Feuer nah genug' };

  werk.gezuendet = 1;
  const mid = werk.tiles[floor(werk.tiles.length / 2)];
  const midIdx = mid[1] * w.N + mid[0];
  igniteTile(w, midIdx, pl);
  // Falls die mittlere Kachel schon abgebrannt war, erste noch nasse Kachel zünden.
  for (const [tx, tz] of werk.tiles) {
    const i = tz * w.N + tx;
    if (w.pitch[i]) {
      igniteTile(w, i, pl);
      break;
    }
  }
  w.emit('vorbereitung', { aktiv: v.aktiv, pl, zuend: werk.id });
  return { ok: true, id: werk.id };
}

function fail(r) { return { ok: false, r, why: r }; }

function formiereAufstellung(w, pl, form) {
  if (!w.vb.some(v => v.pl === pl)) {
    const ids = w.units.filter(u => u.pl === pl && u.mil && u.hp > 0 && !u.vb && u.u !== 'lord' && u.u !== 'banner' && !UNITS[u.u]?.engine).map(u => u.id);
    if (ids.length >= 6) w.cmd({ t: 'verband', pl, o: 'bilden', ids, yaw: defaultYaw(pl) });
  }
  const vbs = w.vb.filter(v => v.pl === pl && v.ph !== 'flieht');
  if (!vbs.length) return fail('Keine Fähnlein bereit');
  const mz = mitteZVon(w);
  const dir = pl === 0 ? 1 : -1;
  const bf = w.mission?.battlefield;
  const eig = FIELD_MAPS[bf]?.eigenschaften || {};
  const isCauseway = bf === 'causeway' || !!eig.moor;
  const isPass = bf === 'pass';
  const gapScale = isCauseway ? 0.6 : isPass ? 0.8 : 1;
  const wingBase = isCauseway ? 14 : isPass ? 16 : 26;
  const foot = vbs.filter(v => v.g === 'fuss');
  const bows = vbs.filter(v => v.g === 'schuetzen');
  const horse = vbs.filter(v => v.g === 'reiter');
  const FIRST_LINE = new Set(['pikeman', 'spearman', 'halberdier']);
  const SECOND_LINE = new Set(['swordsman', 'maceman', 'axeman']);
  const vbScore = v => {
    let f = 0, s = 0;
    for (const id of v.ids) {
      const u = w.unit(id);
      if (!u || u.hp <= 0 || u.rm) continue;
      if (FIRST_LINE.has(u.u)) f++;
      else if (SECOND_LINE.has(u.u)) s++;
    }
    return f - s;
  };
  const hasType = (v, typ) => v.ids.some(id => {
    const u = w.unit(id);
    return u && u.hp > 0 && !u.rm && u.u === typ;
  });
  const footSorted = foot.slice().sort((a, b) => vbScore(b) - vbScore(a) || a.id - b.id);
  const frontFoot = footSorted.filter(v => vbScore(v) >= 0);
  const backFoot = footSorted.filter(v => vbScore(v) < 0);
  const yaw = defaultYaw(pl);
  const clampZ = z => (pl === 0 ? max(mz + 4, min(w.N - 10, z)) : min(mz - 4, max(10, z)));
  const stell = (v, x, z, W, freePass = false) => {
    const cx = isPass && !freePass ? max(56, min(88, x)) : max(10, min(w.N - 10, x));
    return w.cmd({ t: 'verband', pl, o: 'stell', vb: v.id, x: cx, z: clampZ(z), W: W || v.W, yaw });
  };
  const reihe = (list, z, gap = 9, cx = 72, W, freePass = false) => {
    const g = max(5, gap * gapScale);
    list.forEach((v, i) => stell(v, cx + (i - (list.length - 1) / 2) * g, z, W, freePass));
  };

  if (form === 'linie') {
    if (frontFoot.length && backFoot.length) {
      reihe(frontFoot, mz + dir * 15, 10);
      reihe(backFoot, mz + dir * 20, 10);
    } else {
      reihe(footSorted, mz + dir * 16, 10);
    }
    reihe(bows, mz + dir * 24, 11);
    horse.forEach((v, i) => stell(v, 72 + (i % 2 ? wingBase : -wingBase) + (i > 1 ? (i % 2 ? 6 : -6) : 0), mz + dir * 18, 4));
  } else if (form === 'reserve') {
    const vorn = frontFoot.length && backFoot.length ? frontFoot : footSorted.slice(0, Math.ceil(footSorted.length / 2));
    const res = frontFoot.length && backFoot.length ? backFoot : footSorted.slice(Math.ceil(footSorted.length / 2));
    reihe(vorn, mz + dir * 15, 9);
    reihe(res, mz + dir * 27, 9);
    reihe(bows, mz + dir * 21, 10);
    const resWing = isCauseway ? 12 : isPass ? 14 : 20;
    horse.forEach((v, i) => stell(v, 72 + (i % 2 ? resWing : -resWing), mz + dir * 23, 4));
  } else if (form === 'fluegel') {
    reihe(footSorted, mz + dir * 18, 8);
    reihe(bows, mz + dir * 26, 9);
    const wideWing = isCauseway ? 16 : isPass ? 16 : 34;
    horse.forEach((v, i) => stell(v, 72 + (i % 2 ? wideWing : -wideWing), mz + dir * (16 + Math.floor(i / 2) * 5), 4));
  } else if (form === 'schuetzen') {
    reihe(bows, mz + dir * 14, 10);
    reihe(footSorted, mz + dir * 21, 10);
    const shWing = isCauseway ? 13 : isPass ? 15 : 24;
    horse.forEach((v, i) => stell(v, 72 + (i % 2 ? shWing : -shWing), mz + dir * 21, 4));
  } else if (form === 'kamm') {
    let bestZ = mz + dir * 16;
    let bestScore = -1e9;
    for (let dist = 5; dist <= 24; dist++) {
      const z = mz + dir * dist;
      if (!w.inside(72, z, 2)) continue;
      let sum = 0;
      let cnt = 0;
      for (let x = 48; x <= 96; x += 2) {
        if (!w.inside(x, z, 1)) continue;
        const idx = w.idx(x, z);
        if (w.map.ter[idx] === TER.DEEP || !w.nav.pass(idx, pl)) continue;
        sum += w.hAt(x, z);
        cnt++;
      }
      if (cnt >= 8) {
        const avg = sum / cnt;
        if (avg > bestScore + 1e-4) {
          bestScore = avg;
          bestZ = z;
        }
      }
    }
    const pav = bows.filter(v => hasType(v, 'pavisier'));
    const restBows = bows.filter(v => !pav.includes(v));
    if (frontFoot.length && backFoot.length) {
      reihe(frontFoot, bestZ, 9);
      reihe(backFoot, bestZ + dir * 5, 9);
    } else {
      reihe(footSorted, bestZ, 10);
    }
    if (pav.length) reihe(pav, bestZ + dir * (backFoot.length ? 8 : 4), 10, 72, undefined, isPass);
    if (restBows.length) reihe(restBows, bestZ + dir * (backFoot.length ? 12 : 8), 10, 72, undefined, isPass);
    horse.forEach((v, i) => stell(v, 72 + (i % 2 ? wingBase : -wingBase) + (i > 1 ? (i % 2 ? 5 : -5) : 0), bestZ + dir * 2, 4));
  } else if (form === 'wald') {
    const zones = (FIELD_MAPS[bf]?.ambushZones || []).filter(z => (pl === 0 ? z.z >= mz + 2 : z.z <= mz - 2));
    if (zones.length) {
      vbs.forEach((v, i) => {
        const z = zones[i % zones.length];
        stell(v, z.x + ((i % 3) - 1) * 3, z.z, v.W, true);
      });
    } else {
      reihe(footSorted, mz + dir * 19, 9, 48);
      reihe(bows, mz + dir * 24, 9, 48);
      horse.forEach((v, i) => stell(v, 98 + (i % 2) * 5, mz + dir * 20, 4, true));
    }
  } else {
    return fail('Unbekannte Aufstellung');
  }
  w.emit('vorbereitung', { aktiv: 1, pl, form });
  return { ok: true, form };
}

export function pionierCmd(w, p, c) {
  const pl = p?.id ?? c?.pl ?? 0;
  const v = w.mission?.vorbereitung;
  if (!v) return fail('Keine Vorbereitungsphase');
  if (c.o === 'start') {
    if (!v.aktiv) return { ok: true };
    v.aktiv = 0;
    w.sfx('horn_attack', 72, 90);
    w.emit('vorbereitung', { aktiv: 0 });
    return { ok: true };
  }
  if (c.o === 'zuend') {
    const r = zuendePechspur(w, v, pl, c);
    return r.ok ? r : fail(r.r || 'Zünden fehlgeschlagen');
  }
  if (c.o === 'bau') {
    const r = bauWerk(w, v, pl, c);
    return r.ok ? r : fail(r.r || 'Bau nicht möglich');
  }
  if (c.o === 'abbau') {
    return removeWerkById(w, v, c.id, pl) ? { ok: true } : fail('Werk nicht gefunden');
  }
  if (!v.aktiv) return fail('Vorbereitungsphase beendet');
  if (c.o === 'form') return formiereAufstellung(w, pl, c.form);
  return fail('Unbekannter Pionierbefehl');
}

export function aiPionierPhase(w, pl = 1) {
  const v = w.mission?.vorbereitung;
  if (!v || !v.aktiv || v.aiDone) return false;
  v.aiDone = 1;
  const p = w.pl[pl];
  if (!p) return false;
  const key = p.partei || p.lord || 'default';
  const plan = AI_PIONIER_STIL[key] || AI_PIONIER_STIL.default;
  const bf = w.mission?.battlefield;
  const eig = FIELD_MAPS[bf]?.eigenschaften || {};
  const isCauseway = bf === 'causeway' || !!eig.moor;
  const isPass = bf === 'pass';
  const isRidge = bf === 'ridge';
  const DEF_LORDS = new Set(['gerwig', 'irmhild', 'volkmar', 'richenza', 'orden', 'danzig']);
  const mz = mitteZVon(w);
  const frontDist = isRidge && DEF_LORDS.has(key) ? 10 : 16;
  const frontZ = pl === 1 ? mz - frontDist : mz + frontDist;
  const yaw = defaultYaw(pl);
  const dir = pl === 1 ? 1 : -1;
  let schirmIdx = 0;
  for (const item of plan) {
    const spec = PIONIER_WERKE[item.art];
    if (!spec || v.punkte[pl] < spec.kosten) continue;
    let dx = item.dx || 0;
    if (isCauseway) {
      dx *= 0.55;
    } else if (isPass) {
      if (item.art === 'schirmwand') {
        dx = dx < 0 ? -23 : dx > 0 ? 23 : (schirmIdx++ % 2 === 0 ? -23 : 23);
      } else {
        dx = max(-15, min(15, dx));
      }
    }
    const x = 72 + dx;
    const z = frontZ + dir * (item.dz || 0);
    bauWerk(w, v, pl, { art: item.art, x, z, yaw });
  }
  return true;
}

export function autoStartWennVorrueckt(w, pl, zielZ) {
  const v = w.mission?.vorbereitung;
  if (!v || !v.aktiv) return false;
  const mz = mitteZVon(w);
  const vorrueckt = (pl === 0 && zielZ < mz + 2) || (pl === 1 && zielZ > mz - 2);
  if (!vorrueckt) return false;
  v.aktiv = 0;
  w.sfx('horn_attack', 72, 90);
  w.emit('vorbereitung', { aktiv: 0, auto: 1 });
  return true;
}

export function grabenTempoFaktor(w, u) {
  const mask = ensureGrabenMap(w);
  if (!mask || !u || u.up || u.under) return 1;
  if (!w.inside(u.x, u.z, 0)) return 1;
  const m = mask[w.idx(u.x, u.z)];
  if (!m) return 1;
  const feindBit = u.pl === 1 ? 1 : 2;
  if (m & feindBit) return PIONIER_WERKE.erdgraben.tempoFaktor;
  // Eigener Graben bremst beim Durchqueren ebenfalls leicht ab.
  return m ? PIONIER_WERKE.erdgraben.tempoFaktor : 1;
}

export function grabenDeckung(w, u) {
  const werke = w.mission?.vorbereitung?.werke;
  if (!werke || !u || u.up || u.under) return 1;
  for (const wk of werke) {
    if (wk.art !== 'erdgraben' || wk.pl !== u.pl || (wk.prog ?? 1) < 1) continue;
    const mx = (wk.x + (wk.x2 ?? wk.x)) * 0.5;
    const mz = (wk.z + (wk.z2 ?? wk.z)) * 0.5;
    if (hypot(u.x - mx, u.z - mz) <= 5.5) {
      // Eigene Truppen stehen hinter dem Graben (weiter weg von der Feldmitte als die Grabenlinie).
      const behind = u.pl === 0 ? u.z >= mz - 0.5 && u.z <= mz + 3.0 : u.z <= mz + 0.5 && u.z >= mz - 3.0;
      if (behind) return PIONIER_WERKE.erdgraben.deckungFaktor;
    }
  }
  return 1;
}

export function imWaldHinterhalt(w, u) {
  if (!w || !u || u.up || u.under || !w.inside(u.x, u.z, 0)) return false;
  if (w.map.ter[w.idx(u.x, u.z)] === TER.FOREST) return true;
  const zones = FIELD_MAPS[w.mission?.battlefield]?.ambushZones;
  if (!zones?.length) return false;
  for (const z of zones) {
    if (hypot(u.x - z.x, u.z - z.z) <= z.r) return true;
  }
  return false;
}

function tickBaumeister(w, v) {
  for (const pl of [0, 1]) {
    const budget = Array.isArray(v.max) ? (v.max[pl] || 0) : 0;
    if (budget <= 0) continue;
    const bm = ensureBaumeister(w, pl);
    const offen = (v.werke || []).filter(wk => wk.pl === pl && (wk.prog ?? 1) < 1);
    if (!offen.length) continue;
    if (!bm.length) continue;

    // Zuordnung der Baumeister auf offene Baustellen (gleichmäßig, ohne neue Felder auf u)
    const busy = new Map();
    offen.forEach((wk, i) => {
      wk.bauIds = (wk.bauIds || []).filter(id => bm.some(u => u.id === id));
      for (const id of wk.bauIds) busy.set(id, wk);
    });
    for (const u of bm) {
      if (busy.has(u.id)) continue;
      offen.sort((a, b) => (a.bauIds?.length || 0) - (b.bauIds?.length || 0) || a.id - b.id);
      const tgt = offen[0];
      tgt.bauIds.push(u.id);
      busy.set(u.id, tgt);
    }

    for (const wk of offen) {
      const [mx, mz] = werkMitte(wk);
      const workers = (wk.bauIds || []).map(id => w.unit(id)).filter(u => u && u.hp > 0 && !u.rm);
      if (!workers.length) continue;

      // Gefahr direkt an der Baustelle -> Baumeister weichen hinter das eigene Heer zurück!
      const feindNah = w.near(mx, mz, 8.5).some(u => u.mil && u.hp > 0 && !u.rm && w.foe(pl, u.pl));
      if (feindNah) {
        const [rx, rz] = defaultBaumeisterPos(w, pl);
        const rn = w.nav.nearest(rx, rz, pl, -1, 12);
        if (rn >= 0) {
          for (const u of workers) {
            u.o = { k: 'move', n: rn, eil: 2.6 };
            u.path = null;
          }
        }
        continue;
      }

      let amWerk = 0;
      for (const u of workers) {
        const d = hypot(u.x - mx, u.z - mz);
        if (d <= 2.9) {
          amWerk++;
          u.o = null;
          u.path = null;
          u.yaw = atan2(mx - u.x, mz - u.z);
          setAnim(w, u, 'dig');
        } else {
          const targetN = w.nav.nearest(mx, mz, pl, -1, 8);
          if (targetN >= 0 && (!u.o || u.o.k !== 'move' || u.o.n !== targetN)) {
            u.o = { k: 'move', n: targetN, eil: v.aktiv ? 3.2 : 2.5 };
            u.path = null;
          }
        }
      }

      if (amWerk > 0) {
        const delta = 0.05 + 0.024 * (amWerk - 1);
        wk.prog = min(1, Math.round(((wk.prog ?? 0) + delta) * 1000) / 1000);
        if (wk.art === 'spitzpfaehle' && w.pfaehle?.length) {
          for (const pf of w.pfaehle) if (pf.wid === wk.id) pf.prog = wk.prog;
        }
        if (w.t % 14 === 0) {
          w.fx?.(wk.art === 'erdgraben' ? 'dust' : 'chips', mx, w.hAt(mx, mz) + 0.25, mz);
        }
        if (wk.prog >= 1) {
          finalisiereWerk(w, wk);
          wk.bauIds = [];
          // Nach getaner Arbeit hinter die eigene Linie zurückziehen
          const [rx, rz] = defaultBaumeisterPos(w, pl);
          const rn = w.nav.nearest(rx, rz, pl, -1, 12);
          if (rn >= 0) {
            for (const u of workers) {
              u.o = { k: 'move', n: rn };
              u.hx = (rn % w.N) + 0.5;
              u.hz = ((rn / w.N) | 0) + 0.5;
              u.path = null;
            }
          }
        }
      }
    }
  }
}

export function tickPionier(w) {
  const v = w.mission?.vorbereitung;
  const pfaehle = w.pfaehle;
  if (!v && (!pfaehle || !pfaehle.length)) return;
  if (v) {
    ensureBaumeister(w, 0);
    if (v.aktiv && w.t >= 2 && !v.aiDone) {
      aiPionierPhase(w, 1);
    }
    tickBaumeister(w, v);
  }

  // 1. Reiterei gegen Spitzpfähle + Fußtruppen räumen feindliche Pfähle ab.
  if (pfaehle && pfaehle.length) {
    const clearTick = w.t % 10 === 0;
    const stakeSpec = PIONIER_WERKE.spitzpfaehle;
    const repelled = new Set();
    let broke = false;
    for (let i = 0; i < pfaehle.length; i++) {
      const pf = pfaehle[i];
      if ((pf.prog ?? 1) < 1) continue;
      if (pf.hp <= 0) {
        broke = true;
        continue;
      }
      if (pf.cd > 0) pf.cd--;
      const fx = sin(pf.yaw);
      const fz = cos(pf.yaw);
      for (const u of w.near(pf.x, pf.z, 1.15)) {
        if (!u.mil || u.rm || u.hp <= 0 || u.up || u.under || !w.foe(u.pl, pf.pl)) continue;
        const def = UNITS[u.u];
        if (!def) continue;
        if (def.mount) {
          if (pf.cd > 0 || repelled.has(u.id)) continue;
          const dx = u.x - pf.x;
          const dz = u.z - pf.z;
          const inFront = dx * fx + dz * fz >= -0.35;
          const cosDiff = -(sin(u.yaw) * fx + cos(u.yaw) * fz);
          if (inFront && (cosDiff >= 0.25 || u.run > 0)) {
            repelled.add(u.id);
            u.run = 0;
            u.vf = 0;
            const dmg = u.u === 'knight' ? stakeSpec.gegenReiterSchaden : stakeSpec.gegenLeichtSchaden;
            hurt(w, u, dmg, pf.pl);
            const nx = u.x + fx * 0.55;
            const nz = u.z + fz * 0.55;
            if (w.inside(nx, nz, 1) && w.nav.pass(w.idx(nx, nz), u.pl)) {
              u.x = nx;
              u.z = nz;
              u.y = w.hAt(nx, nz);
            }
            const vb = u.vb ? w.vb.find(v => v.id === u.vb) : null;
            if (vb) drueckt(vb, 2.5);
            w.emit('verband', { id: u.vb || 0, pl: u.pl, was: 'abgeprallt', x: u.x, z: u.z });
            pf.hp -= 18;
            pf.cd = 12;
            if (pf.hp <= 0) {
              broke = true;
              w.fx('chips', pf.x, w.hAt(pf.x, pf.z) + 0.3, pf.z);
              break;
            }
          }
        } else if (clearTick && CLEARING_DMG[u.u]) {
          pf.hp -= CLEARING_DMG[u.u];
          if (pf.hp <= 0) {
            broke = true;
            w.fx('chips', pf.x, w.hAt(pf.x, pf.z) + 0.3, pf.z);
            break;
          }
        }
      }
    }
    if (broke) w.pfaehle = pfaehle.filter(pf => pf.hp > 0);
  }

  // 2. Erdgraben: Anritt brechen & eigene Truppen dahinter in Deckung setzen.
  if (v?.werke?.length && w.t % 2 === 0) {
    const mask = ensureGrabenMap(w);
    if (mask) {
      for (const wk of v.werke) {
        if (wk.art !== 'erdgraben' || (wk.prog ?? 1) < 1) continue;
        const mx = (wk.x + (wk.x2 ?? wk.x)) * 0.5;
        const mz = (wk.z + (wk.z2 ?? wk.z)) * 0.5;
        const rad = max(3.5, hypot((wk.x2 ?? wk.x) - wk.x, (wk.z2 ?? wk.z) - wk.z) * 0.5 + 3.2);
        for (const u of w.near(mx, mz, rad)) {
          if (!u.mil || u.rm || u.hp <= 0 || u.up || u.under || !w.inside(u.x, u.z, 0)) continue;
          const onTile = mask[w.idx(u.x, u.z)] !== 0;
          if (onTile) {
            u.run = 0;
          } else if (u.pl === wk.pl) {
            const behind = u.pl === 0 ? u.z >= mz - 0.5 && u.z <= mz + 3.0 : u.z <= mz + 0.5 && u.z >= mz - 3.0;
            if (behind && u.cv < w.t + 8) u.cv = w.t + 8;
          }
        }
      }
    }
  }
}

export function pfaehleSichern(w) {
  return (w.pfaehle || []).map(pf => ({
    id: pf.id,
    wid: pf.wid,
    pl: pf.pl,
    x: pf.x,
    z: pf.z,
    yaw: pf.yaw,
    hp: pf.hp,
    mhp: pf.mhp,
    cd: pf.cd || 0,
    prog: Math.round((pf.prog ?? 1) * 1000) / 1000,
  }));
}

export function pfaehleLaden(w, data) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.pfaehle) ? data.pfaehle : [];
  w.pfaehle = list.map(pf => ({
    id: pf.id,
    wid: pf.wid,
    pl: pf.pl,
    x: pf.x,
    z: pf.z,
    yaw: pf.yaw,
    hp: pf.hp,
    mhp: pf.mhp,
    cd: pf.cd || 0,
    prog: pf.prog ?? 1,
  }));
  w._grabenMap = null;
  w._grabenVer = 0;
}
