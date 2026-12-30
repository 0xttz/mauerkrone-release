// Warnung in der Feldschlacht: Ein feindlicher Reitertrupp hält auf den eigenen Fürsten oder auf Schützen zu, und niemand steht dazwischen. Rechtzeitig, damit man Spieße oder eigene Reiter davorstellen kann.
//   const f = umritt(H)   f() je Bild, sieht alle paar Takte nach, liest nur. Gemeldet wird nur, wen der Spieler sieht (im Bild oder in Sichtweite eigener Leute, nie im Nebel). Der Sprung der Meldung führt zu den Bedrohten
import { UMRITTRUF as R } from '../data/lagezeichen.js';
import { SCHLACHT as S } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';

const { hypot, sin, cos } = Math;
const steht = (w, V) => V.ph === 'steht' && w.t - V.pt >= R.stehen; // an der Flanke, noch vor dem Anritt
// Steht der Trupp seitlich neben unserer Linie? Gemessen quer zur Richtung, in der das gegnerische Fußvolk steht. Wer geradeaus gegenüber wartet, ist noch keine Gefahr für die Flanke
function seitlich(w, me, V) {
  const G = w.vb.filter(q => w.foe(me, q.pl) && q.g === 'fuss' && q.n > 0 && q.ph !== 'flieht'), L = w.units.filter(u => u.pl === me && u.mil && u.hp > 0 && !u.up && u.o?.k !== 'flee' && !UNITS[u.u].engine); if (!G.length || L.length < R.koepfe) return true;
  const x = L.reduce((a, u) => a + u.x, 0) / L.length, z = L.reduce((a, u) => a + u.z, 0) / L.length, n = G.reduce((a, q) => a + q.n, 0), dx = G.reduce((a, q) => a + q.mx * q.n, 0) / n - x, dz = G.reduce((a, q) => a + q.mz * q.n, 0) / n - z, l = hypot(dx, dz) || 1, quer = (a, b) => ((a - x) * dz - (b - z) * dx) / l;
  const Q = L.map(u => quer(u.x, u.z)).sort((a, b) => a - b), rand = Math.floor(Q.length * 0.05), v = quer(V.mx, V.mz); return v < Q[rand] || v > Q[Q.length - 1 - rand]; // die äußersten fünf Hundertstel zählen nicht, ein Versprengter macht die Linie nicht breiter
}
// Vor dem ersten Befehl stehen die Leute noch lose, ohne Fähnlein. Die Schützen, die den Reitern am nächsten sind, zählen dann als Haufen
function haufen(L, V) {
  if (L.length < R.koepfe) return []; let n = null, d = 1e9; for (const u of L) { const e = hypot(u.x - V.mx, u.z - V.mz); if (e < d) { d = e; n = u; } } const G = L.filter(u => hypot(u.x - n.x, u.z - n.z) < 6);
  return G.length < R.koepfe ? [] : [{ x: G.reduce((a, u) => a + u.x, 0) / G.length, z: G.reduce((a, u) => a + u.z, 0) / G.length, wer: 'schuetzen' }];
}
export function umritt(H) {
  let welt = null, naechster = 0, zuletzt = -1e9, flanke = -1e9; const war = new Map();
  return () => {
    const { w, me } = H; if (!w?.mission || (w.mission.id !== 'field' && !w.mission.feldSchlacht) || w.over) return;
    if (w !== welt || w.t < naechster - R.alle) { welt = w; naechster = 0; zuletzt = flanke = -1e9; war.clear(); } if (w.t < naechster) return; naechster = w.t + R.alle;
    let da = null, eigen = null, lose = null; for (const V of w.vb) {
      if (V.g !== 'reiter' || V.n < R.koepfe || !w.foe(me, V.pl) || (!steht(w, V) && V.ph !== 'marsch' && V.ph !== 'anlauf') || w.t - (war.get(V.id + ':' + steht(w, V)) ?? -1e9) < R.pause || w.t - zuletzt < R.eine || (steht(w, V) && w.t - flanke < R.flanken)) continue; const st = steht(w, V);
      eigen ||= w.vb.filter(q => q.pl === me && q.n > 0 && q.ph !== 'flieht'); lose ||= w.units.filter(u => u.pl === me && u.mil && u.hp > 0 && !u.vb && !u.up && !UNITS[u.u].engine && u.u !== 'lord' && u.u !== 'banner'); const herr = w.unit(w.pl[me]?.lordId), ziele = [...(herr?.hp > 0 && !herr.inside ? [{ x: herr.x, z: herr.z, wer: 'herr' }] : []), ...eigen.filter(q => q.g === 'schuetzen').map(q => ({ x: q.mx, z: q.mz, wer: 'schuetzen' })), ...haufen(lose.filter(u => UNITS[u.u].rng), V)];
      const ziel = ziele.map(q => ({ ...q, d: hypot(q.x - V.mx, q.z - V.mz) })).filter(q => q.d < R.weit && (st ? seitlich(w, me, V) : ((q.x - V.mx) * sin(V.yaw) + (q.z - V.mz) * cos(V.yaw)) / (q.d || 1) > R.winkel)).sort((a, b) => (b.wer === 'herr') - (a.wer === 'herr') || a.d - b.d)[0]; if (!ziel) continue;
      const dx = (ziel.x - V.mx) / ziel.d, dz = (ziel.z - V.mz) / ziel.d; if (!st && eigen.some(q => { if (q.g === 'schuetzen') return false; const a = (q.mx - V.mx) * dx + (q.mz - V.mz) * dz; return a > 0 && a < ziel.d && Math.abs((q.mx - V.mx) * dz - (q.mz - V.mz) * dx) < R.gedeckt; })) continue; // eigene Leute stehen im Weg
      if (!st && lose.filter(u => { if (UNITS[u.u].rng) return false; const a = (u.x - V.mx) * dx + (u.z - V.mz) * dz; return a > 0 && a < ziel.d && Math.abs((u.x - V.mx) * dz - (u.z - V.mz) * dx) < R.gedeckt; }).length >= R.koepfe) continue;
      da ||= new Set(H.game.stage?.seen || []); const fog = H.karte?.fog, L = V.ids.map(i => w.unit(i)).filter(u => u?.hp > 0 && (!fog || fog[w.idx(u.x, u.z)])); if (!L.length || !(L.some(u => da.has(u)) || eigen.some(q => hypot(q.mx - V.mx, q.mz - V.mz) < S.SICHT) || lose.some(u => hypot(u.x - V.mx, u.z - V.mz) < S.SICHT))) continue;
      war.set(V.id + ':' + st, w.t); zuletzt = w.t; if (st) flanke = w.t; const [bild, txt] = R[st ? 'flanke' : ziel.wer]; H.meld.neu1({ id: 'umritt', lvl: st ? 1 : 2, bild, txt, x: st ? V.mx : ziel.x, z: st ? V.mz : ziel.z }); return;
    }
  };
}
