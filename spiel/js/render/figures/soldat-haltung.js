// Eine fertige Haltung verstellen, ohne dass eine Hand die Waffe verliert: Gewicht verlagern, ducken, drehen, Schild und Waffe heben, Füße umsetzen.
// Grundlage für alles, was Soldaten zwischen den Hieben tun (soldat-reihe.js, soldat-marsch.js). Rein: ohne three.js und ohne DOM.
// Die Kampfhaltungen beschreiben Waffen sehr verschieden (in der Hand, frei im Raum, im Rumpfraum, auf dem Rücken). Hier zählt nur, was zusammengehört:
// Eine Waffe mit den Händen daran ist ein starres Stück. Es hängt am Brustkorb, dreht sich um die führende Hand und behält auf Wunsch seine Richtung im Raum.
//
// Verstellung v = { … }, alles Zuschläge, Längen im Körpermaß (gelenke.js), Winkel im Bogenmaß, fehlend = 0:
//   x, z, tief   Becken nach links, nach vorn, nach unten      py, pr     Becken drehen (nach links), kippen
//   n, d, r      Rumpf vorbeugen, drehen, neigen               kn, kd, kr Kopf nicken (> 0 = Kinn zur Brust), drehen (> 0 = nach links), neigen
//   hs           beide Schultern hochziehen
//   su, sx, sz   Schild oder linke Hand heben, nach außen, nach vorn      sd, sk   Schild wegdrehen, oben zum Körper kippen
//   wx, wy, wz   Waffe nach links, heben, vor                             wp, wd, wr   Spitze heben, nach links drehen, rollen
//   lx, lz, ld   linker Fuß nach links, nach vorn, nach außen drehen      lf   linke Ferse heben (Bogenmaß)      rx, rz, rd, rf   rechts, x und Drehung auch dort nach außen
//   helm, arm    0 bis 1: Die freie Hand (die ohne Waffe, Schild und Griff) greift an den Helm, zeigt vor der Brust. Ist keine frei, geschieht nichts
//   eb           0 bis 1: linker Ellbogen dicht am Leib nach hinten statt nach außen
//   frei         0 bis 1: Kopf hält seine Richtung im Raum, während sich der Körper darunter dreht (Vorgabe 0,85)
import { eul, mul, app, inv, add, sub, sc, len, mixR, J, B, ID, Rx, Ry, Rz } from './rig.js';
import { LEN } from './gelenke.js';
import { becken, knoechel, ankleFloor, FUSS } from './bewegung.js';

const { max, abs, asin, atan2 } = Math, cl = (v, a, b) => v < a ? a : v > b ? b : v, ARM = (LEN.UPPER + LEN.FORE + LEN.FAUST) * 0.985;
const winkel = m => [asin(cl(-m[5], -1, 1)), atan2(m[2], m[8]), atan2(m[3], m[4])]; // Umkehrung von eul
const rumpf = p => { const Rp = eul(p.pelR), Rt = mul(Rp, eul(p.tor)), R = p.bru ? mul(Rt, eul(p.bru)) : Rt, tp = add(J[B.PEL], p.pel), t = add(add(tp, app(Rp, sub(J[B.TOR], J[B.PEL]))), app(Rt, sub(J[B.BRU], J[B.TOR]))); return { R, aus: v => add(t, app(R, sub(v, J[B.BRU]))) }; };
const punkt = (F, v) => v[3] ? v.slice(0, 3) : F.aus(v), richtung = (F, q) => q.m ? eul(q.r) : mul(F.R, eul(q.r));
const AUFSTAND = 0.10; // was tiefer endet, steht auf dem Boden und bleibt dort (Spieß bei Fuß, Schild vor den Zehen)

// steht = die Waffe steht mit dem Ende auf dem Boden: Der Körper bewegt sich, sie bleibt
export function stelle(p, v, o = {}) {
  const F0 = rumpf(p), N = k => v[k] || 0;
  // ---------- was gehört zusammen? ----------
  const t = p.tr, s = p.tl, zwei = t && (t.gL != null || (t.at && t.gR === null && p.hL)), bogen = !t && s && !s.at && s.b == null && p.hL && p.hR && len(sub(punkt(F0, p.hL), punkt(F0, p.hR))) < 0.16;
  const waffe = t && t.b == null && (t.at || p.hR) /* sonst schwingt sie mit dem freien Arm */ ? { q: t, h: [!t.at || t.gR == null && p.hR ? 'hR' : null, zwei && t.gL == null && p.hL ? 'hL' : null].filter(k => k && p[k]) } : bogen || !t && s && !s.at && s.b == null && p.hL && o.bogen ? { q: s, h: bogen ? ['hL', 'hR'] : ['hL'], links: 1 } : null;
  const schild = s && s.b == null && (s.at || p.hL) && !waffe?.links && !zwei ? { q: s, h: p.hL ? ['hL'] : [] } : null;
  const lose = []; for (const k of ['hL', 'hR']) if (p[k] && !waffe?.h.includes(k) && !schild?.h.includes(k)) lose.push(k);
  const fest = G => { // Lage vorher im Raum
    G.R = richtung(F0, G.q); G.at = G.q.at ? punkt(F0, G.q.at) : null; G.H = G.h.map(k => punkt(F0, p[k])); G.p = G.H[0] || (G.at && add(G.at, sc([G.R[1], G.R[4], G.R[7]], G.q.gR ?? G.q.gL ?? 0))); };
  if (waffe) fest(waffe); if (schild) fest(schild); const frei = lose.map(k => punkt(F0, p[k]));
  // ---------- Körper ----------
  p.pelR = [p.pelR[0], p.pelR[1] + N('py'), (p.pelR[2] || 0) + N('pr')]; p.tor = [p.tor[0] + N('n'), p.tor[1] + N('d'), (p.tor[2] || 0) + N('r')];
  const halt = v.frei ?? 0.85; p.head = [p.head[0] + N('kn') - halt * N('n'), p.head[1] + N('kd') - halt * (N('py') + N('d')), (p.head[2] || 0) + N('kr') - 0.6 * (N('r') + N('pr'))];
  if (N('hs')) { const hoch = c => [(c?.[0] || 0) + N('hs'), c?.[1] || 0]; p.cL = hoch(p.cL); p.cR = hoch(p.cR); }
  p.pel = [p.pel[0] + N('x'), p.pel[1], p.pel[2] + N('z')];
  if (!o.gang) { fuss(p, 'fL', 1, N('lx'), N('lz'), N('ld'), N('lf'), v.lh || 0); fuss(p, 'fR', -1, N('rx'), N('rz'), N('rd'), N('rf'), v.rh || 0); becken(p, p.pel[1] - N('tief'), 0.992, 0.003); } else p.pel[1] -= N('tief');
  // ---------- Hände, Waffen ----------
  const F1 = rumpf(p), Q = mul(F1.R, inv(F0.R)), alt = v => add(F1.aus(J[B.BRU]), app(Q, sub(v, F0.aus(J[B.BRU])))); // Punkt am Brustkorb mitnehmen
  const dreh = mul(Ry(N('wd')), Rx(-N('wp')));
  if (waffe) {
    const G = waffe, y = [G.R[1], G.R[4], G.R[7]], steht = o.steht; let R, p1;
    if (steht) { R = mul(dreh, G.R); const lang = len(sub(G.p, steht)); p1 = add(steht, sc([R[1], R[4], R[7]], lang + N('wy'))); G.gleit = N('wy'); }
    else { R = mul(dreh, mul(mixR(ID, Q, o.folgt ?? (t && (zwei || abs(y[1]) < 0.5) ? 0.35 : 1)), G.R)); p1 = add(alt(G.p), [N('wx'), N('wy'), N('wz')]); }
    if (N('wr')) R = mul(R, Ry(N('wr'))); setze(p, G, R, p1, F1);
  }
  if (schild && !(schild.at && schild.at[1] < 0.42)) setze(p, schild, mul(mul(F1.R, mul(Ry(N('sd')), Rx(-N('sk')))), mul(inv(F0.R), schild.R)), add(alt(schild.p), app(F1.R, [N('sx'), N('su'), N('sz')])), F1);
  if (N('eb')) p.eL = [p.eL[0] + (-0.1 - p.eL[0]) * v.eb, p.eL[1] + (-0.5 - p.eL[1]) * v.eb, p.eL[2] + (-1 - p.eL[2]) * v.eb];
  lose.forEach((k, i) => { const l = k === 'hL', q = alt(frei[i]); p[k] = [...(l ? add(q, app(F1.R, [N('sx'), N('su'), N('sz')])) : add(q, t ? [0, 0, 0] : [N('wx'), N('wy'), N('wz')])), 1]; });
  if (N('helm') > 0 || N('arm') > 0) { const l = !p.hL && t?.gL == null, r = !p.hR && !t; if (l || r) greife(p, l ? 1 : -1, F1, max(0, N('helm')), max(0, N('arm'))); }
  return p;
}
// Freier Arm: aus dem Hängen an den Helmrand oder zeigend vor die Brust. Der Weg führt außen am Körper vorbei
function greife(p, s, F, helm, arm) {
  const a = s > 0 ? p.aL : p.aR, R1 = mul(Rz(s * a[1]), mul(Rx(-a[0]), Ry(-s * a[2]))), S = J[s > 0 ? B.UAL : B.UAR], R2 = mul(R1, Rx(-a[3])), h0 = add(add(S, app(R1, [0, -LEN.UPPER, 0])), app(R2, [0, -LEN.FORE - LEN.FAUST, 0])), k = cl(helm + arm, 0, 1), w = helm / (helm + arm);
  const ziel = add(sc([s * 0.066, 0.905, 0.070], w), sc([s * 0.150, 0.640, 0.200], 1 - w)), q = add(sc(h0, 1 - k), sc(ziel, k)), b = 4 * k * (1 - k); p[s > 0 ? 'hL' : 'hR'] = [...F.aus(add(q, [s * 0.050 * b, 0, 0.045 * b])), 1]; p[s > 0 ? 'eL' : 'eR'] = [s, -0.5 + 0.2 * helm, -0.4 + 0.3 * helm];
}
// Stück an seinen neuen Ort legen. Reicht ein Arm nicht, rückt das ganze Stück heran, statt dass die Hand abreißt
function setze(p, G, R, p1, F1) {
  const Q = mul(R, inv(G.R)), H = G.H.map(h => sub(h, G.p)), y = [R[1], R[4], R[7]], q = G.q, at = G.at && sub(G.at, G.p), griffe = [...H.map((h, i) => [G.h[i] === 'hL' ? 1 : -1, app(Q, h)]), ...(at && !G.links ? [[-1, q.gR], [1, q.gL]].filter(g => g[1] != null).map(([s, g]) => [s, add(app(Q, at), sc(y, g))]) : [])];
  for (let n = 0; n < 6; n++) for (const [s, h] of griffe) { const S = F1.aus(J[s > 0 ? B.UAL : B.UAR]), d = sub(add(p1, h), S), l = len(d); if (l > ARM) p1 = sub(p1, sc(d, 1 - ARM / l)); }
  G.h.forEach((k, i) => { p[k] = [...add(p1, app(Q, H[i])), 1]; }); const neu = { ...q, r: winkel(R), m: 1 }; if (G.gleit) { neu.gR = (q.gR || 0) + G.gleit; if (at) at_(at, y, -G.gleit, Q); } if (at) neu.at = [...add(p1, app(Q, at)), 1]; p[G.links || q === p.tl ? 'tl' : 'tr'] = neu;
}
const at_ = (at, y, d, Q) => { const v = app(inv(Q), sc(y, d)); for (let i = 0; i < 3; i++) at[i] += v[i]; };
// Fuß umsetzen: außen, vorn, Drehung nach außen, Ferse, hoch = Hub mitten im Tritt
function fuss(p, k, s, x, z, dr, f, hoch) {
  const a = p[k], flach = abs(a[3] || 0) < 0.03, d = (a[4] || 0) + s * dr; if (a[5] || flach && !x && !z && !dr && !f && !hoch) return;
  if (flach) { p[k] = knoechel(a[0] + s * x, a[2] + z, d, max(0, f) + 6 * hoch, hoch, FUSS.tip); return; } // hebt die Ferse über der Zehenspitze
  const r = a[3] + max(0, f); p[k] = [a[0] + s * x, max(a[1], ankleFloor(r)) + hoch, a[2] + z, r, d]; // steht schon auf den Zehen: der ganze Fuß hebt ab
}
// Endpunkt des Schafts auf dem Boden, wenn die Waffe dort steht, sonst null. lang = Griffmitte bis Schaftende
export function aufstand(p, lang = 0.60) { const t = p.tr; if (!t || t.b != null || !t.r) return null; const F = rumpf(p), R = richtung(F, t), y = [R[1], R[4], R[7]], h = t.at ? punkt(F, t.at) : p.hR ? sub(punkt(F, p.hR), sc(y, t.gR || 0)) : null; if (!h || y[1] < 0.9) return null; const e = sub(h, sc(y, lang)); return e[1] < AUFSTAND && e[1] > -AUFSTAND ? e : null; }
