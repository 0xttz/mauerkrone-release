// Was der Spieler am Geschehen selbst ablesen soll, nicht nur auf den Karten: Befehl angekommen, wer mit wem ringt, warum eines wankt oder steht. Liest nur, ändert nichts an der Welt.
//   warum(w, V)          Ursache des sinkenden Muts: Schlüssel aus GRUND oder ''. Solange es wankt, bleibt die letzte bekannte stehen. '' heißt unbekannt, zum Beispiel gleich nach dem Laden. Muss regelmäßig gefragt werden, denn die Welt merkt sich nur die Moral, nicht ihre Gründe
//   ringt(w, V)          { id, n, x, z }: das feindliche Fähnlein, mit dem die meisten Leute von V gerade Hiebe tauschen, und die Mitte dieser Hiebe. Oder null
//   kraft(V, E)          Anteil 0 … 1, mit dem V gegen E die Oberhand hat. Der eigene Mut ist bekannt, vom Gegner zählt nur, was man sieht: ob das Banner wankt und wie viele schon fehlen
//   umfasst(w, pl)       Fähnlein von pl → { s, n, x, z }: 1 = in der Flanke, 2 = im Rücken gefasst, von so vielen Leuten, Mitte der Getroffenen
//   stockt(w, V)         [lang, kurz, Zeichen]: warum es trotz Befehl steht, oder null
//   new Lagezeichen(B)   .befehl(e) aus dem Ereignis 'befehl', .zeichne(dt, w, g, O, gewaehlt) je Bild. B = VerbandBild
import { SCHLACHT as S } from '../data/schlacht.js';
import { LAGEZEICHEN as L, GRUND } from '../data/lagezeichen.js';
import { verband, glieder, seite } from '../sim/verband.js';
import { stufe, wankt } from '../sim/moral.js';
import { hindernis } from '../sim/befolgen.js';
import { lin } from './kit.js';
import { REL } from './overlay.js';
import { smooth } from '../core/math.js';

const { sin, cos, min, max, floor, hypot, atan2, PI } = Math, M = S.MORAL;
const ART = { stell: 'halten', halten: 'halten', vor: 'vor', sturm: 'sturm', zurueck: 'zurueck', move: 'gehen', abloesen: 'vor', stop: 'halten', amove: 'vor', att: 'sturm' };
export const STURM = lin('#ff8420');
const HELL = lin('#ffeec2'), EIGEN = lin(REL.own), FEIND = lin(REL.foe), ROT = lin(REL.bad), BLAU = lin('#8fc4ff'), OBEN = { dy: 0 };

// ---------- Ursachen ----------
const merk = new WeakMap(); // je Welt: Fähnlein → Gedächtnis. Gehört der Anzeige, steht nie im Spielstand
const von = (w, V) => { let W = merk.get(w); if (!W) merk.set(w, W = new Map()); let m = W.get(V.id); if (!m || m.t > w.t) W.set(V.id, m = { t: w.t, mo: V.mo, fl: V.fl, rk: V.rk, shT: V.shT, paT: V.paT, baT: V.baT, X: {}, zuletzt: '' }); return m; };
const sekunden = (V, a, b) => floor((b + V.id) / 10) - floor((a + V.id) / 10); // so oft hat js/sim/verband.js dazwischen tickMoral gerufen

export function warum(w, V) {
  const m = von(w, V), X = m.X, zeit = w.t - m.t;
  if (zeit > 0) {
    const n = V.n || 1, k = 1 + V.mue / S.MUEDE.moral, ab = L.grund.klingt ** zeit; let rest = max(0, m.mo - V.mo); for (const q in X) X[q] *= ab;
    const zu = (q, x) => { x = min(rest, x * k); if (x > 0) { X[q] = (X[q] || 0) + x; rest -= x; } };
    // Dieselben Abzüge wie in js/sim/moral.js. Was übrig bleibt, sind Wunden und Tote. fl und rk zählen bis zum Urteil einmal je Sekunde, danach stehen sie wieder auf 0
    if (V.shT !== m.shT) zu(V.rk > V.fl || m.rk > m.fl ? 'ruecken' : 'flanke', M.stoss); if (V.paT !== m.paT) zu('panik', M.panik); if (V.baT !== m.baT && V.baT) zu('banner', M.banner);
    if (m.rk > V.rk) zu('ruecken', M.ruecken * min(1, m.rk / (n * M.anteil))); if (m.fl > V.fl) zu('flanke', M.flanke * min(1, m.fl / (n * M.anteil)));
    if (V.nf > n * M.ueberzahl && V.fd < M.unterNah) zu('unterzahl', M.unterzahl * sekunden(V, m.t, w.t)); if (rest > 0) zu(w.t - V.bs < S.LOESEN && w.t - V.kt >= S.LOESEN ? 'beschuss' : 'verluste', rest);
    Object.assign(m, { t: w.t, mo: V.mo, fl: V.fl, rk: V.rk, shT: V.shT, paT: V.paT, baT: V.baT });
  }
  let best = '', v = L.grund.ab; for (const q in X) if (X[q] > v) { v = X[q]; best = q; } if (best || stufe(V) === 'fest') m.zuletzt = best; return best || m.zuletzt;
}
export function ringt(w, V) {
  const Z = new Map(); for (const id of V.ids) {
    const u = w.unit(id), t = u && u.hp > 0 && !u.up && u.tg ? w.unit(u.tg) : null; if (!t || t.hp <= 0 || t.up || !t.vb || !w.foe(V.pl, t.pl) || hypot(t.x - u.x, t.z - u.z) > S.NAHKAMPF) continue;
    let q = Z.get(t.vb); if (!q) Z.set(t.vb, q = { id: t.vb, n: 0, x: 0, z: 0 }); q.n++; q.x += (u.x + t.x) / 2; q.z += (u.z + t.z) / 2;
  }
  let b = null; for (const q of Z.values()) if (!b || q.n > b.n || (q.n === b.n && q.id < b.id)) b = q; return b && { id: b.id, n: b.n, x: b.x / b.n, z: b.z / b.n };
}
// Früher zählten hier die Köpfe. Vier Ritter im Rücken von zwanzig Mann sahen dann aus wie ein sicherer Sieg, während das Fähnlein schon wankte
export function kraft(V, E) {
  const K = L.ringen.kraft, k = L.ringen.koepfe, a = V.ph === 'flieht' ? K.flieht : max(0.05, V.mo / 100), b = K[stufe(E)] * (0.6 + 0.4 * min(1, E.n / (E.n0 || E.n || 1)));
  const p = a ** L.ringen.scharf * V.n ** k, q = b ** L.ringen.scharf * E.n ** k; return p / (p + q || 1);
}
export function umfasst(w, pl) {
  const Z = new Map(); for (const u of w.units) {
    if (!u.mil || u.hp <= 0 || u.rm || u.up || !u.tg || !w.foe(pl, u.pl)) continue; const t = w.unit(u.tg); if (!t || t.pl !== pl || t.hp <= 0 || t.up || !t.vb || hypot(t.x - u.x, t.z - u.z) > L.umfasst.nah) continue;
    const V = verband(w, t.vb); if (!V || V.ph === 'flieht') continue; const s = seite({ mx: t.x, mz: t.z, yaw: V.yaw }, u.x, u.z); /* am Ort des Getroffenen gemessen, wie es woher() in js/sim/verband.js für die Wirkung tut: Auch am Flügel einer breiten Front ist vorn vorn */ if (!s) continue; let q = Z.get(V.id); if (!q) Z.set(V.id, q = [null, { s: 1, n: 0, x: 0, z: 0 }, { s: 2, n: 0, x: 0, z: 0 }]); q[s].n++; q[s].x += (t.x + u.x) / 2; q[s].z += (t.z + u.z) / 2;
  }
  const R = new Map(); for (const [id, q] of Z) { const a = q[2].n >= L.umfasst.ab ? q[2] : q[1].n >= L.umfasst.ab ? q[1] : null; if (a) R.set(id, { s: a.s, n: a.n, x: a.x / a.n, z: a.z / a.n }); } return R;
}
const ZEICHEN = { 'Kein Weg': 'forbid', 'Kein Schuss': 'eye', 'Kein Feind': 'eye', 'Zu wenige': 'unterzahl' };
export function stockt(w, V) { if (V.st === 2 && V.ph === 'steht') return ['Eigene Leute stehen im Weg', 'Blockiert', 'sleep']; const h = hindernis(w, V); return h && h[1] !== 'Durchbruch' && h[1] !== 'Ausfall' ? [h[0], h[1], ZEICHEN[h[1]] || 'sleep'] : null; }

export class Lagezeichen {
  constructor(B) { this.B = B; this.w = B.w; this.neu = new Map(); this.paar = new Map(); this.halt = new Map(); this.um = new Map(); this.belegt = []; this.t = 0; this.zt = 0; }
  leer() { this.neu.clear(); this.paar.clear(); this.halt.clear(); this.um.clear(); }
  // Jeder Befehl des Spielers, auch der stille und der abgelehnte
  befehl({ c, r, pl }) {
    const w = this.B.w, art = ART[c.o]; if (!art || (c.t !== 'verband' && c.t !== 'order') || (c.t === 'order' && c.up)) return;
    const Z = new Set(c.t === 'verband' ? [c.vb].flat() : (c.ids || []).map(id => w.unit(id)?.vb)); let n = 0;
    for (const V of w.vb) if (V.pl === pl && Z.has(V.id)) { n++; const taub = V.ph === 'flieht' || ((art === 'vor' || art === 'sturm') && wankt(V)); if (r.ok || taub) this.neu.set(V.id, { t: this.t, art, taub, q: !!c.q }); }
    if (!n && r.ok && c.o === 'stop') { let x = 0, z = 0, k = 0; for (const id of c.ids || []) { const u = w.unit(id); if (u) { x += u.x; z += u.z; k++; } } if (k) this.B.stage.over?.ping?.('guard', x / k, z / k, 'own'); } // lose Leute haben kein Rechteck
  }
  zeichne(dt, w, g, O, gewaehlt) {
    this.t += dt; const B = this.B, v = B.stage.rig?.view, fern = (v?.dist ?? 50) > L.ringen.fern; if ((this.zt -= dt) < 0 || this.w !== w) { if (this.w !== w) this.leer(); this.w = w; this.zt = L.ringen.alle; this.zaehle(w, g); }
    for (const [id, f] of this.neu) this.quittung(w, O, id, f, gewaehlt);
    this.gesagt = new Set(); const P = [...this.paar].map(([id, q]) => [id, q, v ? hypot(q.x - v.x, q.z - v.z) : 0]).sort((a, b) => gewaehlt.has(b[0]) - gewaehlt.has(a[0]) || a[2] - b[2]).slice(0, L.ringen.hoechst);
    for (const [id, q] of P) this.bogen(w, O, id, q, gewaehlt.has(id) || !gewaehlt.size, fern, 1 - Math.exp(-dt * 6));
    for (const [id, q] of this.um) { const V = verband(w, id); if (!V) continue; const k = 1 - Math.exp(-dt * 6); q.X += (q.x - q.X) * k; q.Z += (q.z - q.Z) * k; O.badge(q.X, B.h(q.X, q.Z) + L.umfasst.hoch, q.Z, q.s === 2 ? 'ruecken' : 'flanke', stufe(V) === 'fest' ? 'warn' : 'bad', L.umfasst.px, OBEN); }
    for (const V of w.vb) {
      if (V.pl !== g.me) continue; const Z = B.Z.get(V.id); warum(w, V); /* jedes Bild, damit keine Ursache verloren geht */ if (!Z || Z.oben === undefined || Z.liegt || this.gesagt.has(V.id) || this.neu.get(V.id)?.taub) continue;
      if (stufe(V) !== 'fest') { this.mut(w, V, O, Z.sx, Z.oben + 0.3, Z.sz, ...(Z.balken ? [{ dx: V.nr < 10 ? -49 : -56, dy: Z.dy || 0 }, 22] : [{ dy: 20 }, 26])); continue; }
      const h = this.halt.get(V.id); if (h && w.t - h.t >= L.stockt.nach) O.badge(Z.sx, Z.oben + 0.3, Z.sz, h.g[2], 'neutral', 22, Z.balken ? { dx: V.nr < 10 ? -47 : -54, dy: Z.dy || 0, a: 0.9 } : { dy: 18, a: 0.9 });
    }
  }
  zaehle(w, g) {
    const da = new Set(); for (const V of w.vb) {
      if (V.pl !== g.me) continue; const h = stockt(w, V), a = this.halt.get(V.id); if (!h) this.halt.delete(V.id); else if (a) a.g = h; else this.halt.set(V.id, { t: w.t, g: h });
      const q = V.ph !== 'flieht' && !V.oben ? ringt(w, V) : null, alt = this.paar.get(V.id); if (q) { this.paar.set(V.id, { ...q, t: w.t, A: alt?.id === q.id ? alt.A : null }); da.add(V.id); } else if (alt && w.t - alt.t < 15 && V.ph === 'gedraenge') da.add(V.id); // zwischen zwei Hieben nicht flackern
    }
    const U = umfasst(w, g.me); for (const [id, q] of U) { const a = this.um.get(id); this.um.set(id, { ...q, t: w.t, X: a ? a.X : q.x, Z: a ? a.Z : q.z }); } for (const [id, a] of this.um) if (!U.has(id) && w.t - a.t >= 15) this.um.delete(id);
    for (const M1 of [this.paar, this.halt]) for (const id of M1.keys()) if (M1 === this.paar ? !da.has(id) : !verband(w, id)) M1.delete(id);
  }
  // Über die Köpfe von der Mitte der eigenen Leute zum Banner des Gegners (liegt es, zu seiner Mitte), an der Berührung ein Balken mit der Nummer, der zeigt, wer die Oberhand hat. Das eigene Ende hängt nicht am Banner, denn das liegt im Gedränge oft am Boden
  bogen(w, O, id, q, voll, fern, k) {
    const B = this.B, V = verband(w, id), E = verband(w, q.id); if (!V || !E) return; const z = B.Z.get(E.id), auf = z && !z.liegt && z.bx !== undefined && hypot(z.bx - E.mx, z.bz - E.mz) < 8, jetzt = [V.mx, V.mz, auf ? z.bx : E.mx, auf ? z.bz : E.mz, q.x, q.z], A = q.A ||= jetzt.slice(); jetzt.forEach((x, i) => { A[i] += (x - A[i]) * k; });
    const [ax0, az0, bx0, bz0, qx, qz] = A, weg = (x, z) => hypot(x - qx, z - qz) > L.ringen.arm, [ax, az, bx, bz] = [ax0, az0, bx0, bz0], H = L.ringen.hoehe, y0 = B.h(ax, az) + H, y1 = B.h(bx, bz) + H, ym = B.h(qx, qz) + H + 0.9, al = voll ? 1 : 0.45;
    const [n0, n1] = L.ringen.nah, nah = min(1, max(0, ((B.stage.rig?.view?.dist ?? 50) - n0) / (n1 - n0)));
    if (!fern && nah > 0.02 && hypot(bx - ax, bz - az) <= L.ringen.weit) for (const [x, z, y, c] of this.um.has(id) ? [[bx, bz, y1, FEIND]] : [[ax, az, y0, EIGEN], [bx, bz, y1, FEIND]]) { if (weg(x, z)) continue; const p = t => [x + (qx - x) * t, y + (ym - y) * sin(t * PI / 2), z + (qz - z) * t]; for (let i = 0; i < 7; i++) B.stueck(p(i / 7), p((i + 1) / 7), L.ringen.dick * (0.4 + 0.6 * nah), c, al * nah); }
    // Tauziehen: links blau, wie gut die eigenen noch stehen, rechts rot die fremden. Wer umfasst ist, trägt statt des blauen Bogens das Zeichen dort, wo er getroffen wird
    const b = voll ? L.ringen.balken : L.ringen.balken * 0.7, links = Math.round(b * min(0.9, max(0.1, kraft(V, E)))), hoch = voll ? 7 : 5, o = { h: hoch, a: voll ? 1 : 0.7, dy: this.platz(qx, ym, qz, b, hoch + 7) };
    O.bar(qx, ym, qz, 1, 'foe', b - links, { ...o, dx: links / 2 }); O.bar(qx, ym, qz, 1, 'own', links, { ...o, dx: (links - b) / 2, squad: V.nr });
    if (stufe(V) !== 'fest') { this.mut(w, V, O, qx, ym, qz, { dx: -b / 2 - (V.nr < 10 ? 28 : 35), dy: o.dy }, 22); this.gesagt.add(id); } // wer im Ringen wankt, trägt das Zeichen neben seiner Nummer
  }
  mut(w, V, O, x, y, z, o, px) { const s = stufe(V), g = warum(w, V); if (this.um.has(V.id) && (g === 'flanke' || g === 'ruecken')) return; /* steht schon rot dort, wo er gefasst ist */ O.badge(x, y, z, s === 'flieht' ? 'panik' : GRUND[g]?.[2] || 'warn', s === 'wankt' ? 'warn' : 'bad', px, o); }
  // Stehen oder ringen mehrere dicht beieinander, stapeln sich ihre Balken nach oben, statt einander zu verdecken. js/render/verband.js leert belegt vor jedem Bild. → Versatz in Bildpunkten
  platz(x, y, z, breit, hoch) {
    const s = this.B.stage.screen?.(x, y, z); if (!s) return 0; let dy = 0; for (let k = 0; k < this.belegt.length; k++) { const [X, Y] = this.belegt[k]; if (Math.abs(X - s[0]) < breit + 18 && Math.abs(Y - (s[1] - dy)) < hoch) { dy = s[1] - Y + hoch; k = -1; } if (dy > 90) break; }
    this.belegt.push([s[0], s[1] - dy]); return dy;
  }
  // Wer auf Mauer oder Turm steht, hat kein Rechteck unter sich: Dort trägt jeder Mann das Zeichen des Befehls vor den Füßen. → true, wenn jemand oben ist
  jeMann(w, V, f, c, al, zeit) {
    const B = this.B, s = f.art === 'zurueck' ? -1 : 1, vor = f.art === 'halten' ? 0.22 : 0.4 + smooth(0, 0.5, zeit) * 0.2; let da = false;
    for (const id of V.ids) {
      const u = w.unit(id); if (!u || u.hp <= 0 || u.inside || !(u.up || V.oben)) continue; da = true; const m = B.stage.mem?.get(id) || u, y = m.y + 0.08, fx = sin(u.yaw) * s, fz = cos(u.yaw) * s, p = (v, q) => [m.x + fx * v - fz * q, y, m.z + fz * v + fx * q];
      if (f.art === 'halten') { B.stueck(p(vor, -0.5), p(vor, 0.5), 0.11, c, al); continue; }
      for (let i = 0; i < (f.art === 'sturm' ? 2 : 1); i++) for (const q of [-0.42, 0.42]) B.stueck(p(vor + i * 0.3, 0), p(vor + i * 0.3 - 0.36, q), 0.09, c, al);
    }
    return da;
  }
  // Im selben Bild: Das Rechteck leuchtet, und davor steht die Art des Befehls. Halten ein Balken, Gehen ein blauer Winkel in Marschrichtung, Vorrücken ein Winkel, Stürmen drei, Zurück einer nach hinten. Wer nicht hört, trägt das durchgestrichene Ohr
  quittung(w, O, id, f, gewaehlt) {
    const B = this.B, V = verband(w, id), Z = V && B.Z.get(id), zeit = this.t - f.t, lang = f.taub ? L.befehl.taub : L.befehl.zeit; if (!Z || zeit > lang) { this.neu.delete(id); return; } const a = 1 - smooth(lang * 0.6, lang, zeit);
    if (f.taub) { if (Z.oben !== undefined) O.badge(Z.sx, Z.oben + 0.3, Z.sz, 'taub', 'bad', 30, { dy: 22, a }); return; } if (V.ph === 'flieht') return;
    const al = a * (f.q ? 0.55 : 1), c = f.art === 'sturm' ? STURM : f.art === 'zurueck' || f.art === 'gehen' ? BLAU : HELL; if (this.jeMann(w, V, f, c, al, zeit) && V.oben) return;
    if (V.ids.filter(i => w.unit(i)?.o).length * 2 > V.n) return; // Sie gehen einzeln, über Leiter, Treppe oder durch die Bresche: Ein Rechteck auf dem Boden läge wie ein Brett quer über Mauer und Leuten
    const gl = glieder(V.n, V.We), E = B.ecken(Z.x, Z.z, Z.yaw, V.We, gl, V.ab, V.gl), s = sin(Z.yaw), k = cos(Z.yaw), lauf = smooth(0, 0.5, zeit) * 0.7; B.rahmen(E, c, al);
    if (V.ziel && f.art !== 'zurueck' && !f.q && !gewaehlt?.has(id) && hypot(V.zx - Z.x, V.zz - Z.z) > 2) { const T = B.ecken(V.zx, V.zz, V.zyaw ?? Z.yaw, min(V.W, V.n), glieder(V.n, min(V.W, V.n)), V.ab, V.gl); B.strich(...T[0], ...T[1], 0.07, c, al); } // auch dort, wo es hingeht. Ein gewähltes Fähnlein zeigt sein Ziel ohnehin
    if (f.art === 'gehen') { if (V.ziel) B.pfeil(Z.x, Z.z, atan2(V.zx - Z.x, V.zz - Z.z), 1.2, c, al, 0.9 + lauf); return; }
    if (f.art === 'halten') { const o = 0.35; B.strich(E[0][0] + s * o, E[0][1] + k * o, E[1][0] + s * o, E[1][1] + k * o, 0.1, c, al); return; }
    if (f.art === 'zurueck') { const h = (gl - 1) * V.gl; B.pfeil(Z.x - s * h, Z.z - k * h, Z.yaw + PI, 1.5, c, al, 0.9 + lauf); return; }
    for (let i = 0; i < (f.art === 'sturm' ? 3 : 1); i++) B.pfeil(Z.x, Z.z, Z.yaw, 1.5, c, al, 0.9 + lauf + i * 0.75);
  }
}
