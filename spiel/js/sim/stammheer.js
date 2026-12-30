// Stamm-Heer-Simulation: 100 % rein & deterministisch, ohne DOM/Browser-Globals.
// Verknüpft benannte Fähnlein mit der Schlacht über w.mission.stammZuordnung
// statt neue Felder an Figur oder Verband zu hängen (monomorph & bitgleich serialisierbar).
import { UNITS } from '../data/units.js';
import { GRADES, SCHOOLS, school } from '../data/drill.js';
import { nameFuer } from '../data/drill-texte.js';
import { SCHLACHT } from '../data/schlacht.js';
import {
  FAEHNL_NAMEN, ROLLEN, EHRENZEICHEN, HEERZUG_KETTEN, HEIL_ANTEIL,
  STANDARD_GROESSE, feldTyp, faehnleinPreis, auffrischMannPreis,
} from '../data/stammheer.js';

const { ceil, floor, max, min, round, sin, cos, PI } = Math;

const roemisch = n => {
  const k = n | 0;
  if (k <= 0 || k >= 40) return String(k);
  return 'X'.repeat(floor(k / 10)) + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][k % 10];
};

const findeFaehnlein = (stamm, fid) => (stamm && Array.isArray(stamm.faehnlein) ? stamm.faehnlein.find(f => f.id === fid) || null : null);

function schiebeChronik(liste, text, maxLen = 12) {
  if (!text) return;
  liste.push(text);
  while (liste.length > maxLen) liste.shift();
}

function waehleFaehnleinName(stamm, typ) {
  const real = feldTyp(typ, UNITS);
  const vorrat = FAEHNL_NAMEN[typ] || FAEHNL_NAMEN[real] || ['Feldhaufen', 'Bannerwacht', 'Treuhand'];
  const genutzt = new Set((stamm.faehnlein || []).map(f => f.name));
  for (const cand of vorrat) if (!genutzt.has(cand)) return cand;
  const idx = ((stamm.naechsteNr || 1) - 1) % vorrat.length;
  return `${vorrat[idx]} ${roemisch(stamm.naechsteNr || 1)}`;
}

// ---------- Ränge ----------
export function gradVonXp(xp) {
  let g = 0;
  for (let i = 1; i < GRADES.length; i++) if ((xp || 0) >= GRADES[i].xp) g = i;
  return g;
}

// ---------- Auffrischen (Neulinge verwässern XP anteilig) ----------
export function auffrischVorschau(faehnlein, anzahl, units = UNITS) {
  if (!faehnlein) return { anzahl: 0, kosten: 0, nNeu: 0, xpAlt: 0, xpNeu: 0, grAlt: 0, grNeu: 0, verliertRang: false };
  const fehl = max(0, (faehnlein.n0 | 0) - (faehnlein.n | 0));
  const menge = max(0, min(fehl, anzahl | 0));
  const nAlt = max(0, faehnlein.n | 0);
  const nNeu = nAlt + menge;
  const xpAlt = max(0, round(faehnlein.xp || 0));
  const xpNeu = nNeu > 0 ? round((xpAlt * nAlt) / nNeu) : 0;
  const grAlt = gradVonXp(xpAlt);
  const grNeu = gradVonXp(xpNeu);
  const preisJe = auffrischMannPreis(faehnlein.typ, units);
  return {
    anzahl: menge,
    kosten: menge * preisJe,
    nNeu,
    xpAlt,
    xpNeu,
    grAlt,
    grNeu,
    verliertRang: grNeu < grAlt,
  };
}

export function auffrischen(stamm, faehnleinId, anzahl, units = UNITS) {
  const f = findeFaehnlein(stamm, faehnleinId);
  if (!f) return { ok: false, why: 'Fähnlein nicht gefunden.' };
  const fehl = max(0, (f.n0 | 0) - (f.n | 0));
  if (fehl <= 0) return { ok: false, why: 'Das Fähnlein ist bereits vollzählig.' };
  const v = auffrischVorschau(f, anzahl, units);
  if (v.anzahl <= 0) return { ok: false, why: 'Keine Neulinge gewählt.' };
  if ((stamm.gold | 0) < v.kosten) return { ok: false, why: `Es fehlen ${v.kosten - (stamm.gold | 0)} Gold.` };
  stamm.gold -= v.kosten;
  f.n = v.nNeu;
  f.xp = v.xpNeu;
  f.gr = v.grNeu;
  f.chronik ||= [];
  if (v.verliertRang) {
    schiebeChronik(f.chronik, `${v.anzahl} Neulinge eingereiht — Rang sank auf ${GRADES[v.grNeu].n}.`);
  } else {
    schiebeChronik(f.chronik, `${v.anzahl} Neulinge eingereiht (XP ${v.xpAlt} → ${v.xpNeu}).`);
  }
  return { ok: true, ergebnis: v };
}

// ---------- Ausruhen & Wundpflege (kein XP-Verlust) ----------
export function ausruhenUndHeilen(stamm, faehnleinId) {
  if (!stamm) return { ok: false, why: 'Kein Stamm-Heer vorhanden.' };
  if (faehnleinId) {
    const f = findeFaehnlein(stamm, faehnleinId);
    if (!f) return { ok: false, why: 'Fähnlein nicht gefunden.' };
    if (f.geheilt) return { ok: false, why: 'Dieses Fähnlein hat sich bereits ausgeruht.' };
    const fehl = max(0, (f.n0 | 0) - (f.n | 0));
    if (fehl <= 0) return { ok: false, why: 'Keine Verwundeten in diesem Fähnlein.' };
    const menge = min(fehl, max(1, ceil(fehl * HEIL_ANTEIL)));
    f.n += menge;
    f.geheilt = 1;
    f.chronik ||= [];
    schiebeChronik(f.chronik, `Wundpflege: ${menge} Leichtverwundete kehrten zurück.`);
    const nochOffen = (stamm.faehnlein || []).some(q => !q.geheilt && q.n < q.n0);
    if (!nochOffen) stamm.gerastet = 1;
    return { ok: true, geheilt: menge, nNeu: f.n, xpUnveraendert: f.xp };
  }
  if (stamm.gerastet) return { ok: false, why: 'Das Heer hat zwischen den Schlachten bereits gerastet.' };
  let gesamt = 0;
  for (const f of stamm.faehnlein || []) {
    if (f.geheilt || f.n >= f.n0) continue;
    const fehl = f.n0 - f.n;
    const menge = min(fehl, max(1, ceil(fehl * HEIL_ANTEIL)));
    f.n += menge;
    f.geheilt = 1;
    gesamt += menge;
    f.chronik ||= [];
    schiebeChronik(f.chronik, `Wundpflege: ${menge} Leichtverwundete kehrten zurück.`);
  }
  if (gesamt <= 0) return { ok: false, why: 'Alle Fähnlein sind bereits versorgt.' };
  stamm.gerastet = 1;
  return { ok: true, geheilt: gesamt };
}

// ---------- Kampfschulen ----------
export function schuleWaehlen(stamm, faehnleinId, sc, units = UNITS) {
  const f = findeFaehnlein(stamm, faehnleinId);
  if (!f) return { ok: false, why: 'Fähnlein nicht gefunden.' };
  if ((f.gr | 0) < 1) return { ok: false, why: 'Erst ab Rang Erprobt wählbar.' };
  const real = feldTyp(f.typ, units);
  const liste = SCHOOLS[f.typ] || SCHOOLS[real];
  if (!liste || !liste.length) return { ok: false, why: 'Für diese Gattung gibt es keine Kampfschule.' };
  const wahl = sc | 0;
  if (wahl !== 1 && wahl !== 2) return { ok: false, why: 'Ungültige Schulwahl.' };
  const S = school(f.typ, wahl) || school(real, wahl);
  if (!S) return { ok: false, why: 'Schule nicht verfügbar.' };
  if (f.sc === wahl) return { ok: false, why: 'Diese Schule wird bereits geführt.' };
  f.sc = wahl;
  f.chronik ||= [];
  schiebeChronik(f.chronik, `Kampfschule gewählt: ${S.n}.`);
  return { ok: true, schule: S };
}

// ---------- Ehrenzeichen ----------
export function ehrenzeichenVerleihen(stamm, faehnleinId, ehrenId) {
  const f = findeFaehnlein(stamm, faehnleinId);
  if (!f) return { ok: false, why: 'Fähnlein nicht gefunden.' };
  const e = EHRENZEICHEN[ehrenId];
  if (!e) return { ok: false, why: 'Unbekanntes Ehrenzeichen.' };
  f.ehren ||= [];
  if (f.ehren.includes(ehrenId)) return { ok: false, why: 'Bereits verliehen.' };
  if ((f.gr | 0) < e.abGrad) return { ok: false, why: `Erst ab Rang ${GRADES[e.abGrad].n}.` };
  if ((stamm.ruhm | 0) < e.ruhm) return { ok: false, why: `Es fehlen ${e.ruhm - (stamm.ruhm | 0)} Ruhm.` };
  stamm.ruhm -= e.ruhm;
  f.ehren.push(ehrenId);
  f.chronik ||= [];
  schiebeChronik(f.chronik, `Ehrenzeichen erhalten: ${e.n}.`);
  return { ok: true, ehrenzeichen: e };
}

// ---------- Rekrutieren, Rollen & Auflösen ----------
export function neuesFaehnleinAusheben(stamm, typ, rolle = 'vorn', groesse, units = UNITS) {
  if (!stamm) return { ok: false, why: 'Kein Stamm-Heer vorhanden.' };
  const real = feldTyp(typ, units);
  if (!units?.[typ] && !units?.[real]) return { ok: false, why: 'Unbekannte Truppengattung.' };
  const g = max(1, round(groesse || STANDARD_GROESSE[typ] || STANDARD_GROESSE[real] || 12));
  const r = ROLLEN[rolle] ? rolle : 'vorn';
  const kosten = faehnleinPreis(typ, g, units);
  if ((stamm.gold | 0) < kosten) return { ok: false, why: `Es fehlen ${kosten - (stamm.gold | 0)} Gold.` };
  const nr = stamm.naechsteNr || ((stamm.faehnlein?.length || 0) + 1);
  stamm.naechsteNr = nr + 1;
  stamm.gold -= kosten;
  const f = {
    id: `f${nr}`,
    nr,
    name: waehleFaehnleinName(stamm, typ),
    typ,
    rolle: r,
    n: g,
    n0: g,
    xp: 0,
    gr: 0,
    sc: 0,
    ehren: [],
    geheilt: 0,
    schlachten: 0,
    verluste: 0,
    kills: 0,
    chronik: [`Neu ausgehoben (${g} Mann).`],
  };
  stamm.faehnlein ||= [];
  stamm.faehnlein.push(f);
  return { ok: true, faehnlein: f, kosten };
}

export function rolleAendern(stamm, faehnleinId, rolle) {
  const f = findeFaehnlein(stamm, faehnleinId);
  if (!f) return { ok: false, why: 'Fähnlein nicht gefunden.' };
  if (!ROLLEN[rolle]) return { ok: false, why: 'Unbekannte Rolle.' };
  f.rolle = rolle;
  return { ok: true, rolle };
}

export function faehnleinAufloesen(stamm, faehnleinId) {
  if (!stamm || !Array.isArray(stamm.faehnlein)) return { ok: false, why: 'Kein Stamm-Heer vorhanden.' };
  const idx = stamm.faehnlein.findIndex(f => f.id === faehnleinId);
  if (idx < 0) return { ok: false, why: 'Fähnlein nicht gefunden.' };
  if (stamm.faehnlein.length <= 1) return { ok: false, why: 'Mindestens ein Fähnlein muss verbleiben.' };
  const [entfernt] = stamm.faehnlein.splice(idx, 1);
  return { ok: true, entfernt };
}

// ---------- Aufstellung & Spawn ----------
function ehrenBoni(ehren) {
  let moralBoden = 0, hpFaktor = 1, ausdauer = 0, erstschaden = 0;
  for (const id of ehren || []) {
    const e = EHRENZEICHEN[id];
    if (!e) continue;
    moralBoden += e.moralBoden || 0;
    if (e.hpFaktor && e.hpFaktor > hpFaktor) hpFaktor = e.hpFaktor;
    ausdauer += e.ausdauer || 0;
    erstschaden += e.erstschaden || 0;
  }
  return { moralBoden, hpFaktor, ausdauer, erstschaden };
}

function clampCoord(v, N) {
  const lo = 4, hi = max(lo, N - 4);
  return v < lo ? lo : v > hi ? hi : v;
}

export function stammheerAufstellen(stamm, mapInfo = {}) {
  const N = mapInfo.N ?? mapInfo.size ?? mapInfo.gen?.size ?? 144;
  const startOp = mapInfo.gen?.ops?.find?.(op => op.op === 'start' && op.i === 0);
  const cx = mapInfo.startX ?? mapInfo.x ?? startOp?.x ?? N / 2;
  const cz = mapInfo.startZ ?? mapInfo.z ?? startOp?.z ?? min(N - 24, round(N * 0.68));
  const yaw = mapInfo.yaw ?? PI; // Blick nach Norden (negative Z-Richtung)
  const fx = sin(yaw), fz = cos(yaw);
  const rx = -cos(yaw), rz = sin(yaw);

  const aktiv = (stamm?.faehnlein || []).filter(f => (f.n | 0) > 0);
  const nachRolle = { vorn: [], schuetzen: [], reserve: [], fluegelL: [], fluegelR: [] };
  for (const f of aktiv) (nachRolle[f.rolle] || nachRolle.vorn).push(f);

  const eintraege = [];
  const lege = (liste, depth, lateralStart, step, maxStep = 10) => {
    if (!liste.length) return;
    const breite = (liste.length - 1) * step;
    liste.forEach((f, i) => {
      const lat = lateralStart !== null ? lateralStart + i * (step < 0 ? -maxStep : maxStep) : -breite / 2 + i * step;
      const x = clampCoord(cx + rx * lat + fx * depth, N);
      const z = clampCoord(cz + rz * lat + fz * depth, N);
      eintraege.push({
        faehnleinId: f.id,
        nr: f.nr,
        typ: f.typ,
        n: f.n | 0,
        x,
        z,
        yaw,
        xp: f.xp || 0,
        gr: f.gr | 0,
        sc: f.sc | 0,
        ehren: Array.isArray(f.ehren) ? f.ehren.slice() : [],
        name: f.name,
        rolle: f.rolle,
      });
    });
  };

  lege(nachRolle.vorn, 0, null, 9);
  lege(nachRolle.schuetzen, -7, null, 9);
  lege(nachRolle.reserve, -13, null, 9);
  lege(nachRolle.fluegelL, -2, -20, -1, 9);
  lege(nachRolle.fluegelR, -2, 20, 1, 9);

  return { pl: 0, eintraege };
}

export function spawneStammheer(w, stamm, mapInfo = {}) {
  const plan = stammheerAufstellen(stamm, { N: w.N, ...mapInfo });
  if (!w.mission) w.mission = {};
  const zuord = { units: {}, vb: {}, meta: {} };
  w.mission.stammZuordnung = zuord;

  const gespawnteIds = [];
  const verbaende = [];
  const ohneVerband = new Set(SCHLACHT.OHNE || []);

  for (const e of plan.eintraege) {
    const spawnTyp = feldTyp(e.typ, UNITS);
    const boni = ehrenBoni(e.ehren);
    const unitIds = [];
    const cols = max(1, min(e.n, round(Math.sqrt(e.n * 2))));
    const spacing = UNITS[spawnTyp]?.mount ? 1.55 : 1.05;
    const rx = -cos(e.yaw), rz = sin(e.yaw);
    const fx = sin(e.yaw), fz = cos(e.yaw);

    for (let i = 0; i < e.n; i++) {
      const col = i % cols;
      const row = floor(i / cols);
      const lat = (col - (cols - 1) / 2) * spacing;
      const back = row * spacing;
      const ux = e.x + rx * lat - fx * back;
      const uz = e.z + rz * lat - fz * back;
      const u = w.addSoldier(spawnTyp, plan.pl, ux, uz, { yaw: e.yaw });
      if (!u) continue;
      if (boni.hpFaktor > 1) {
        const hpNeu = round(u.mhp * boni.hpFaktor);
        u.mhp = hpNeu;
        u.hp = hpNeu;
      }
      u.xp = e.xp;
      u.gr = e.gr;
      u.sc = e.sc;
      if (e.gr >= 2 && !u.nam) u.nam = nameFuer(u.id, w.map?.seed || 0);
      zuord.units[u.id] = e.faehnleinId;
      unitIds.push(u.id);
      gespawnteIds.push(u.id);
    }

    zuord.meta[e.faehnleinId] = {
      name: e.name,
      nr: e.nr,
      typ: e.typ,
      rolle: e.rolle,
      ehren: e.ehren,
      boni,
      killsStart: 0,
    };

    if (unitIds.length >= SCHLACHT.MIN && !ohneVerband.has(spawnTyp)) {
      const res = w.cmd({ t: 'verband', o: 'bilden', pl: plan.pl, ids: unitIds, yaw: e.yaw });
      const vbIds = res && res.ok && Array.isArray(res.vb) ? res.vb : [];
      for (const vid of vbIds) {
        zuord.vb[vid] = e.faehnleinId;
        verbaende.push(vid);
        if (boni.moralBoden > 0 && Array.isArray(w.vb)) {
          const V = w.vb.find(q => q.id === vid);
          if (V) {
            V.mo0 = min(100, (V.mo0 || 70) + boni.moralBoden);
            V.mo = min(100, (V.mo || 70) + boni.moralBoden);
          }
        }
      }
    }
  }

  return { unitIds: gespawnteIds, vbIds: verbaende, zuordnung: zuord };
}

// ---------- Nachbereitung nach der Schlacht ----------
function istSieg(end) {
  if (typeof end === 'boolean') return end;
  if (typeof end === 'string') return end === 'win' || end === 'sieg';
  if (end && typeof end === 'object') {
    if (typeof end.win === 'boolean') return end.win;
    if (typeof end.sieg === 'boolean') return end.sieg;
    if (typeof end.winner === 'number') return end.winner === 0;
  }
  return false;
}

export function stammheerNachSchlacht(w, stamm, end, gegnerName = '', ortName = '') {
  const sieg = istSieg(end);
  const kette = HEERZUG_KETTEN[stamm.ketteId] || HEERZUG_KETTEN.firngau;
  const etappe = kette.etappen[min(stamm.schlachtNr | 0, kette.etappen.length - 1)] || null;
  const ort = ortName || etappe?.n || 'dem Feld';
  const gegner = gegnerName || etappe?.gegnerName || 'dem Feind';
  const zuord = w?.mission?.stammZuordnung;
  const unitMap = zuord?.units || {};

  const gruppen = {};
  for (const [uidStr, fid] of Object.entries(unitMap)) {
    const uid = Number(uidStr);
    const u = typeof w.unit === 'function' ? w.unit(uid) : (w.units || []).find(q => q.id === uid);
    (gruppen[fid] ||= []).push(u || null);
  }

  let gesamtVerluste = 0;
  let gesamtUeberlebend = 0;
  const aufstiege = [];
  const gefalleneNamen = [];
  const eintraege = [];
  const xpBonus = sieg ? 14 : 6;

  for (const f of stamm.faehnlein || []) {
    const liste = gruppen[f.id];
    if (!liste || !liste.length) continue;

    const lebend = liste.filter(u => u && u.hp > 0 && !u.rm);
    const altN = f.n | 0;
    const ueberlebend = lebend.length;
    const gefallen = max(0, altN - ueberlebend);
    const kills = liste.reduce((s, u) => s + (u?.kl || 0), 0);
    const alterGrad = f.gr | 0;

    f.n = ueberlebend;
    f.verluste = (f.verluste | 0) + gefallen;
    f.schlachten = (f.schlachten | 0) + 1;
    f.kills = (f.kills | 0) + kills;
    f.geheilt = 0;
    gesamtVerluste += gefallen;
    gesamtUeberlebend += ueberlebend;

    f.chronik ||= [];
    const titel = `${roemisch(f.nr)}. ${f.name}`;

    if (ueberlebend > 0) {
      const sumXp = lebend.reduce((s, u) => s + max(0, u.xp || 0), 0);
      const avgXp = round(sumXp / ueberlebend);
      const basisXp = max(f.xp || 0, avgXp);
      f.xp = basisXp + xpBonus;
      f.gr = gradVonXp(f.xp);

      const zeile = sieg
        ? (gefallen > 0 ? `${ort} gehalten (${gefallen} gefallen).` : `${ort} verlustlos gehalten.`)
        : `Rückzug bei ${ort} (${gefallen} gefallen).`;
      schiebeChronik(f.chronik, zeile);
      eintraege.push(`${titel}: ${ueberlebend}/${f.n0} zurück (+${xpBonus} XP${gefallen ? `, ${gefallen} gefallen` : ''}).`);

      if (f.gr > alterGrad) {
        const rangName = GRADES[f.gr]?.n || `Rang ${f.gr}`;
        schiebeChronik(f.chronik, `Aufgestiegen zu ${rangName}.`);
        aufstiege.push({ id: f.id, name: titel, von: alterGrad, auf: f.gr, rang: rangName });
      }
    } else {
      gefalleneNamen.push(titel);
      schiebeChronik(f.chronik, `Bei ${ort} vollständig aufgerieben.`);
      eintraege.push(`${titel}: vollständig aufgerieben.`);
    }
  }

  let belohnungGold = 0;
  let belohnungRuhm = 0;
  if (etappe) {
    if (sieg) {
      belohnungGold = etappe.gold | 0;
      belohnungRuhm = etappe.ruhm | 0;
    } else {
      belohnungGold = round((etappe.gold | 0) * 0.35);
      belohnungRuhm = round((etappe.ruhm | 0) * 0.25);
    }
  } else {
    belohnungGold = sieg ? 220 : 80;
    belohnungRuhm = sieg ? 20 : 5;
  }

  stamm.gold = (stamm.gold | 0) + belohnungGold;
  stamm.ruhm = (stamm.ruhm | 0) + belohnungRuhm;
  stamm.gerastet = 0;
  stamm.chronik ||= [];

  if (sieg) {
    stamm.siege = (stamm.siege | 0) + 1;
    stamm.schlachtNr = min(kette.etappen.length, (stamm.schlachtNr | 0) + 1);
    schiebeChronik(stamm.chronik, `${ort} gegen ${gegner} gewonnen (${gesamtVerluste} gefallen).`);
  } else {
    stamm.niederlagen = (stamm.niederlagen | 0) + 1;
    schiebeChronik(stamm.chronik, `Bei ${ort} gegen ${gegner} zurückgewichen (${gesamtVerluste} gefallen).`);
  }

  return {
    sieg,
    ort,
    gegner,
    siege: stamm.siege,
    verluste: gesamtVerluste,
    ueberlebende: gesamtUeberlebend,
    aufstiege,
    gefalleneNamen,
    belohnungGold,
    belohnungRuhm,
    eintraege,
  };
}

// ---------- Laden & Speichern ----------
function kloneFaehnlein(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const typ = String(raw.typ || 'spearman');
  const n0 = max(1, raw.n0 | 0 || STANDARD_GROESSE[typ] || 12);
  const n = max(0, min(n0, raw.n | 0));
  const xp = max(0, Number.isFinite(raw.xp) ? raw.xp : 0);
  const gr = gradVonXp(xp);
  const sc = raw.sc === 1 || raw.sc === 2 ? raw.sc : 0;
  const rolle = ROLLEN[raw.rolle] ? raw.rolle : 'vorn';
  const ehren = Array.isArray(raw.ehren) ? [...new Set(raw.ehren.filter(id => !!EHRENZEICHEN[id]))] : [];
  return {
    id: String(raw.id || `f${idx + 1}`),
    nr: max(1, raw.nr | 0 || idx + 1),
    name: String(raw.name || 'Fähnlein').slice(0, 36),
    typ,
    rolle,
    n,
    n0,
    xp,
    gr,
    sc,
    ehren,
    geheilt: raw.geheilt ? 1 : 0,
    schlachten: max(0, raw.schlachten | 0),
    verluste: max(0, raw.verluste | 0),
    kills: max(0, raw.kills | 0),
    chronik: Array.isArray(raw.chronik) ? raw.chronik.slice(-12).map(s => String(s)) : [],
  };
}

export function stammheerSpeichern(stamm) {
  if (!stamm || typeof stamm !== 'object') return null;
  return JSON.parse(JSON.stringify(stamm));
}

export function stammheerLaden(raw) {
  const data = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
  if (!data || typeof data !== 'object' || !Array.isArray(data.faehnlein) || !data.faehnlein.length) return null;
  const ketteId = HEERZUG_KETTEN[data.ketteId] ? data.ketteId : 'firngau';
  const faehnlein = data.faehnlein.map(kloneFaehnlein).filter(Boolean);
  if (!faehnlein.length) return null;
  const maxNr = faehnlein.reduce((m, f) => max(m, f.nr | 0), 0);
  return {
    v: 1,
    name: String(data.name || 'Firngauer Banner').slice(0, 48),
    partei: String(data.partei || 'frei'),
    ketteId,
    schlachtNr: max(0, data.schlachtNr | 0),
    siege: max(0, data.siege | 0),
    niederlagen: max(0, data.niederlagen | 0),
    gold: max(0, data.gold | 0),
    ruhm: max(0, data.ruhm | 0),
    gerastet: data.gerastet ? 1 : 0,
    naechsteNr: max(maxNr + 1, data.naechsteNr | 0),
    faehnlein,
    chronik: Array.isArray(data.chronik) ? data.chronik.slice(-12).map(s => String(s)) : [],
  };
}
