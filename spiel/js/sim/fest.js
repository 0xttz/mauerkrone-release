// Feste auf dem Platz: Jahrmarkt, Hochzeit, fahrende Sänger und ausgebrochene Gänse finden dort statt, wo man sie sieht.
// events.js ruft ausrufen(), feiern() und gaeste(). Besucher (u.u === 'gast') kommen über das Kartentor und ziehen wieder ab, das Volk läuft zusammen, wer Arbeit hat, macht eine Pause.
// Alles vorhandene Figuren und Bewegungen, Plätze und Zeiten stehen in js/data/fest.js. Die Gänse selbst zeichnet js/render/getier.js, hier geht es um die Leute, die ihnen nachlaufen.
// Gespeichert: p.auflauf { id, x, z, a Blickrichtung des Platzes, t Beginn, da ab wann es losgeht, bis, soll, G Gäste, P Brautpaar, W wer wo steht, msg Meldung steht noch aus }.
import { BLD } from '../data/buildings.js';
import { TER } from '../data/terrain.js';
import { reigen, abtanzen, freieSpur } from './reigen.js';
import { FEST, GASSE } from '../data/fest.js';
import { hyp } from './unit.js';
import { OP, go, griffZu } from './jobs.js';
import { GRIFF } from '../data/gewerke.js';
import { ankunft } from './people.js';
import { brautleute, traue } from './person.js';
import { himmel, insHaus, unterbrich, erreicht, heim, zwischen, besuch } from './tageslauf.js';

const blick = (x, z, X, Z) => Math.atan2(X - x, Z - z), { sin, cos, PI } = Math;
const frei = (w, x, z) => { const i = w.idx(x, z); return w.inside(x, z, 3) && w.nav.solid[i] === 0 && !w.wk[i] && !w.moat[i] && w.treeAt[i] < 0 && !(w.occ[i] && BLD[w.bld(w.occ[i])?.t]?.walk !== 'open'); };
export const tags = w => himmel(w).ph < 0 || zwischen(w, 6.4, 16.5); // gefeiert wird bei Tag, damit bis zum Abend Zeit bleibt

// ---------- Der Platz ----------
// Vor dem Burgtor oder vor der Tür des passenden Baus, dort, wo am meisten Raum ist: [x, z, Richtung vom Tor weg]
function platz(w, p, id) {
  const k = w.bld(p.keep); if (!k) return null; const L = [], [kx, kz] = w.door(k), vor = (b, D, g, dreh = 0) => { const [x, z] = w.door(b), l = hyp(x - b.cx, z - b.cz) || 1, a = Math.atan2(x - b.cx, z - b.cz) + dreh, vx = sin(a), vz = cos(a), X = b.cx + vx * l, Z = b.cz + vz * l; for (const [d, s] of D) L.push([X + vx * d - vz * s, Z + vz * d + vx * s, a, g - Math.abs(s) * 0.4 - d * 0.1]); };
  vor(k, [[5.8, 0], [5.8, 3], [5.8, -3], [7.4, 0], [7.4, 3.5], [7.4, -3.5], [9, 0]], 3); for (const [t, g] of FEST[id].wo || []) for (const b of w.blds) if (b.t === t && b.pl === p.id && b.prog >= 1 && !(b.burn > 0) && hyp(b.cx - k.cx, b.cz - k.cz) < 30) for (let q = 0; q < (BLD[t].walk === 'open' ? 4 : 1); q++) vor(b, [[2.6, 0], [3.4, 0], [3.4, 1.5], [3.4, -1.5]], g, q * PI / 2); // ein offener Platz hat vier Seiten
  let best = null, bs = 0; for (const [x, z, a, g] of L) { let n = 0; for (let i = 0; i < 20; i++) { const r = i < 7 ? 1.3 : 2.9, q = i * 2.399; if (frei(w, x + sin(q) * r, z + cos(q) * r)) n++; } let s = n + g - hyp(x - kx, z - kz) * 0.15; for (let i = 0; i < 8; i++) { const j = w.idx(x + sin(i * 0.785) * 4.6, z + cos(i * 0.785) * 4.6); if (w.map.ter[j] === TER.DEEP || w.map.ter[j] === TER.SHALLOW) s -= 0.8; } // lieber mitten im Dorf als am Ufer
     if (n > 11 && s > bs && w.nav.reach(w.idx(...w.door(k)), w.idx(x, z), p.id)) { bs = s; best = [x, z, a]; } } return best;
}
// Der aufgenommene Spielmann behält seine Nummer und die Laute. Bei einem
// laufenden Fest, Unwetter oder Alarm bleibt es beim Gruß am Tor.
export function gastspiel(w, p, u) {
  if (p.auflauf || p.alarm || !tags(w) || !u || u.rm || u.hp <= 0 || u.u !== 'guest') return false;
  const A = ausrufen(w, p, 'spielmann');
  if (!A) return false;
  Object.assign(u, { u: 'gast', base: u.kind, wi: 0, q: [['do', 'verneigen', 16]], wait: 0, path: null, st2: 0, zi: null });
  A.G.push(u.id);
  return true;
}

// ---------- Es geht los ----------
export function ausrufen(w, p, id) {
  const F = FEST[id], O = platz(w, p, id); if (!O || himmel(w).sturm) return null; if (p.auflauf) schluss(w, p); const leute = Math.max(4, p.people);
  const A = p.auflauf = { id, x: O[0], z: O[1], a: O[2], t: w.t, da: 0, bis: 0, soll: Math.min(F.soll, Math.ceil(leute * 0.45)), G: [], P: [], W: {}, msg: 0 };
  const T = F.gaeste && ankunft(w, p);
  if (T) F.gaeste.forEach((kind, i) => {
    const m = w.nav.nearest(T.g.x + w.rng.range(-1.6, 1.6), T.g.z + w.rng.range(-1.6, 1.6), p.id, T.her, 8);
    if (m < 0) return;
    const u = w.addUnit({ u: 'gast', kind, base: kind, pl: p.id, x: m % w.N + 0.5, z: ((m / w.N) | 0) + 0.5, q: [], wi: i, fem: 0, nm: w.rng.int(4096), carry: kind === 'oxcart' ? 'robe' : null });
    u.wait = w.t + i * 9;
    if (kind === 'trader' && F.kauf) { u.carry = F.kauf[(u.nm + i) % F.kauf.length]; u.cn = 1; }
    A.G.push(u.id);
  });
  if (id === 'wedding') brautpaar(w, p, A); return A;
}
const umkleiden = (S, was) => { const i = S.findIndex(s => s[0] === 'hide'); S.splice(i < 0 ? S.length : i, 0, ['fn', 'kleid', was]); return S; }; // hinter der Haustür, nicht auf der Gasse
// Zwei aus dem Volk gehen heim, ziehen sich um und kommen als Brautpaar wieder heraus
function brautpaar(w, p, A) {
  const L = w.units.filter(u => u.u === 'civ' && u.pl === p.id && u.hp > 0 && !u.leave && !u.sick && !u.crim && !u.carry && !(u.pauseT > w.t) && u.kind !== 'priest').sort((a, b) => (a.job ? 1 : 0) - (b.job ? 1 : 0) || hyp(a.x - A.x, a.z - A.z) - hyp(b.x - A.x, b.z - A.z) || a.id - b.id), paar = brautleute(w, L); if (!paar) return;
  paar.forEach((u, i) => { const h = heim(w, u), s = i ? 0.38 : -0.38, x = A.x + cos(A.a) * s, z = A.z - sin(A.a) * s, S = [...umkleiden(h ? insHaus(w, h, w.t + 90, 1.15, u.inb) : [], i ? 'courtier' : 'lady'), go(x, z), ['in', x, z, A.a + PI], ['do', 'pray', 70, A.a + PI], ['do', 'cheer', 24, A.a], ['do', 'talk', 40, A.a + (i ? -1.3 : 1.3)], ['do', 'dance', 330, A.a + (i ? -1.57 : 1.57)], ['do', 'drink', 60], ...umkleiden(h ? insHaus(w, h, w.t + 60) : [], '')]; dazu(w, u, S, 900); u.pause = 'braut'; A.P.push(u.id); });
}
const dazu = (w, u, S, n) => { if (u.job) unterbrich(w, u, S); else { u.q = S; u.path = null; u.wait = 0; u.carry = null; u.cn = 0; } u.pause = 'fest'; u.pauseT = w.t + n; };

// ---------- Alle zehn Takte ----------
const feiert = (w, u) => u && u.hp > 0 && !u.rm && u.pause === 'fest' && u.pauseT > w.t;
export function feiern(w) {
  for (const p of w.pl) {
    const A = p.auflauf; if (!A) continue; const F = FEST[A.id], H = himmel(w), T = w.t; if (!p.alive || p.alarm || H.sturm || (A.da && T > A.bis) || T - A.t > 2400 || zwischen(w, 20.6, 5)) { schluss(w, p); continue; }
    const G = A.G.map(id => w.unit(id)).filter(u => u && !u.leave), nah = (u, r) => u && hyp(u.x - A.x, u.z - A.z) < r; for (const i in A.W) if (!feiert(w, w.unit(A.W[i]))) delete A.W[i]; const n = Object.values(A.W).filter(id => nah(w.unit(id), 5)).length;
    if (!A.da && ((A.P.length ? A.P.every(id => nah(w.unit(id), 1.4)) : G.length ? G.some(u => nah(u, 5)) : n >= Math.min(4, A.soll)) || T - A.t > F.warten)) { A.da = T; A.bis = T + F.dauer; if (A.msg) { A.msg = 0; w.msg(p.id, 'ev:' + A.id, F.gut ? 1 : 2, A.x, A.z); } if (F.klang) w.sfx(F.klang, A.x, A.z, 0.8); if (A.id === 'wedding') segen(w, p, A); }
    if (A.da && A.id === 'wedding' && T - A.da >= 70 && T - A.da < 80) { if (A.P.length > 1) traue(w, w.unit(A.P[0]), w.unit(A.P[1])); w.fx('confetti', A.x, w.hAt(A.x, A.z) + 2, A.z); w.sfx('cheer', A.x, A.z, 0.6); }
    // Die Leute kommen zur Musik zusammen, sobald die ersten Gäste in
    // Sicht sind. Eine Hochzeit und die Gänse haben keine Gastmusiker.
    const musikanten = F.lied === 'lute_riff' && A.G.length;
    if (A.da && F.musik && T >= (A.lied || 0)) {
      const spielt = musikanten && G.find(g => g.kind === 'minstrel' && g.anim === 'lute');
      if (spielt || !musikanten) {
        w.sfx(F.lied, spielt?.x ?? A.x, spielt?.z ?? A.z, 0.55);
        A.lied = T + F.musik;
      }
    }
    if (!musikanten || A.da || G.some(g => nah(g, 9))) rufen(w, p, A, F, H);
    if (A.kauf && A.da && T >= A.da + 80 && A.bis > T + 60) einkauf(w, A, G);
  }
}
// Leute zusammenrufen: erst wer nichts zu tun hat, dann macht die Nachbarschaft eine Pause. Drei auf einmal, von nah nach fern
function rufen(w, p, A, F, H) {
  let platzfrei = A.soll - Object.keys(A.W).length; for (const u of w.near(A.x, A.z, 5.5)) if (u.u === 'civ' && u.pl === p.id && !u.job && u.pause !== 'fest' && !u.path && !u.inside) platzfrei--; if (platzfrei <= 0) return; // wer ohnehin schon hier sitzt, zählt mit
  const kann = u => u.u === 'civ' && u.pl === p.id && !u.leave && !u.sick && !u.crim && !u.inside && !u.carry && !(u.pauseT > w.t) && !(u.scare > w.t) && !(u.job && (w.bld(u.job)?.burn > 0 || GASSE.bleibt.has(BLD[w.bld(u.job)?.t]?.job?.k))), kost = u => hyp(u.x - A.x, u.z - A.z) + (u.job ? 12 : 0);
  const L = w.near(A.x, A.z, GASSE.weit).filter(kann).sort((a, b) => kost(a) - kost(b) || a.id - b.id); let neu = 0; for (const u of L) { if (neu > 2 || platzfrei <= 0) break; if (H.nass && u.job) continue; const S = stelle(w, u, p, A, F); if (!S) continue; dazu(w, u, S, 700); neu++; platzfrei--; }
}
// Freier Platz im Rund und was man dort tut
function stelle(w, u, p, A, F) {
  for (let nr = 0; nr < 26; nr++) {
    const i = F.plaetze?.[nr] ?? nr;
    if (A.W[i]) continue; const [a, r] = F.rund ? [A.a + i * 2.399, 1.7 + (i % 9) * 0.24] : [A.a + ((i % 9) - 4) * 0.36 * (i % 18 < 9 ? 1 : 0.92), 2.5 + ((i / 9) | 0) * 0.85], x = A.x + sin(a) * r, z = A.z + cos(a) * r; if (!frei(w, x, z) || w.near(x, z, 0.45).some(c => c !== u && !c.path)) continue; if (!erreicht(w, u, x, z)) return null;
    A.W[i] = u.id; const y = blick(x, z, A.x, A.z), S = [go(x, z), ['in', x, z, y]]; let n = Math.max(120, (A.bis || w.t + F.dauer) - w.t - hyp(u.x - x, u.z - z) * 6);
    if (F.jagd && i % 3 === 0) { for (let k = 0; k < 5; k++) { const b = w.rng.next() * 2 * PI, q = 2 + w.rng.next() * 2.6, X = A.x + sin(b) * q, Z = A.z + cos(b) * q; if (frei(w, X, Z)) S.push(['go', X, Z, 1.3], ['do', w.rng.chance(0.5) ? 'sweep' : 'cheer', 12 + w.rng.int(14)]); } S.push(['do', 'idle', 30]); return S; } // den Gänsen nach, mit wechselndem Erfolg
    while (n > 0) { const [an, lo, hi] = w.rng.weighted(F.tun, e => e[3]), d = Math.min(lo + w.rng.int(hi - lo), n); S.push(['do', an, Math.max(8, Math.round(d)), y + w.rng.range(-0.2, 0.2)]); n -= d; }
    if (F.kauf && !u.job && w.rng.chance(0.5)) (A.kauf ||= {})[u.id] = 1;
    return S;
  } return null;
}
// Für die Folgekamera am Jahrmarkt den ersten verabredeten Kauf finden.
export function marktkunde(w, p) {
  for (const id of p.auflauf?.G || []) {
    const o = w.unit(id)?.q?.[0];
    if (o?.[6] === 'verkauf' && o[7]) return w.unit(o[7]);
  }
}
// Der Einkauf auf dem Jahrmarkt ist Privatsache. Nur wer dem fahrenden
// Händler tatsächlich begegnet, nimmt etwas mit. Die Burg bucht keine Ware.
function einkauf(w, A, gaeste) {
  for (const m of gaeste) {
    if (m.kind !== 'trader' || !m.carry || m.rm || m.hp <= 0 || !m.zi || m.path || m.q[0]?.[0] !== 'do' || m.q[0][6] === 'verkauf') continue;
    for (const [i, id] of Object.entries(A.W)) {
      const u = w.unit(id);
      if (!A.kauf[id] || !feiert(w, u) || u.job || u.path || u.inside || u.carry || u.sick || u.crim || u.leave ||
          u.wait > w.t || u.scare > w.t || u.q[0]?.[0] !== 'do' || !['idle', 'talk'].includes(u.q[0][1])) continue;
      const d = hyp(u.x - m.x, u.z - m.z), a = blick(m.x, m.z, u.x, u.z);
      const x = m.x + 0.72 * sin(a), z = m.z + 0.72 * cos(a);
      if (d < 0.6 || d > 2.6 || !freieSpur(w, u, m, x, z)) continue;
      const h = heim(w, u);
      if (!h) continue;
      // Eine Person pro Händler. Die Hände gehen zum selben Paket, dann
      // trägt der Käufer es bis in die Wohnung. Erst bei der Rückkehr hat er die Hände frei.
      m.q.unshift(['do', 'idle', 42, a, null, null, 'verkauf', id]);
      const griff = griffZu('heb', GRIFF, ['kauf', m.carry, m.id], a + PI);
      for (const o of griff) if (o[0] === 'do') o.push('jahrmarkt', m.id);
      u.q = [['in', x, z, a + PI], ['do', 'talk', 14, a + PI, null, null, 'jahrmarkt', m.id], ...griff,
        ...besuch(w, h, ['drin', 16, -1, 1, 0, 0, 'jahrmarkt'], ['drop'])];
      u.pauseT = Math.max(u.pauseT, w.t + 80);
      delete A.kauf[id]; delete A.W[i];
      break;
    }
  }
}
// Beide Seiten benutzen die normale Hebe- und Absetzbewegung. Erst
// planen, wenn der Kunde dort ist. Die Ware wechselt bei Handkontakt.
function ueberreichen(w, m, o) {
  const b = w.unit(o[7]), q = b?.q?.[0];
  if (q?.[7] !== m.id || q[1] !== 'talk' || q[6] !== 'jahrmarkt' || b.wait > w.t || b.sick || b.job ||
      Math.abs(hyp(m.x - b.x, m.z - b.z) - 0.72) > 0.08) return;
  const a = o[3];
  // Der Käufer war in diesem Takt schon an der Reihe.
  o[2] = q[2] + 1;
  o.length = 7;
  m.q.splice(1, 0, ['do', 'setz', GRIFF, a, null, GRIFF, 'verkauf', b.id], ['do', 'verneigen', 16, a, null, null, 'verkauf']);
}
// Der Priester kommt aus der Kirche und gibt den Segen
function segen(w, p, A) { const b = w.blds.find(q => q.pl === p.id && BLD[q.t].faith && q.ws?.length && hyp(q.cx - A.x, q.cz - A.z) < 14), u = b && w.unit(b.ws[0]); if (!u || u.inside || u.carry || u.pauseT > w.t) return; const x = A.x - sin(A.a) * 0.95, z = A.z - cos(A.a) * 0.95; if (frei(w, x, z) && erreicht(w, u, x, z)) dazu(w, u, [['go', x, z, 1.2], ['in', x, z, A.a], ['do', 'bless', 60, A.a], ['bless']], 200); }

// ---------- Gäste ----------
// Jeden Takt: Besucher haben dieselben Schritte wie die eigenen Leute, nur keinen Betrieb
export function gaeste(w) {
  for (const u of w.units) {
    if (u.u !== 'gast' || u.hp <= 0 || u.rm || u.wait > w.t) continue;
    if (!u.q.length) { if (u.leave) { u.rm = 1; continue; } const p = w.pl[u.pl], A = p?.auflauf; if (!A || !A.G.includes(u.id)) { abziehen(w, u); if (!u.q.length) continue; } else auftritt(w, u, A); if (!u.q.length) { u.wait = w.t + 20; continue; } }
    if (u.q[0][1] === 'idle' && u.q[0][6] === 'verkauf' && u.q[0][7]) ueberreichen(w, u, u.q[0]);
    const r = OP[u.q[0][0]](w, u, u.q[0]); if (r === 1) { u.q.shift(); u.path = null; } else if (r === -1) { u.q = []; u.path = null; u.wait = w.t + 10; if (u.leave || ++u.tr > 6) u.rm = 1; }
  }
  for (const p of w.pl) if (p.auflauf) reigen(w, p.auflauf);
}
// Der vorgesehene Platz (a: Richtung, r: Abstand vom Festplatz). Ist er verbaut oder steht dort schon einer der Gäste, der nächste freie ringsum: ein Wagen braucht anderthalb Kacheln, ein Mensch weniger. Gemerkt in u.zi
const RUM = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 1.9, -1.9, 2.4, -2.4, PI];
function festplatz(w, u, A, a, r) {
  const wagen = q => q.kind === 'oxcart', G = A.G.map(id => w.unit(id)).filter(q => q && q !== u && q.zi && !q.leave), gut = (x, z, b) => frei(w, x, z) && (!wagen(u) || frei(w, x + sin(b) * 1.15, z + cos(b) * 1.15) && frei(w, x + sin(b) * 0.6, z + cos(b) * 0.6)) && !G.some(q => hyp(q.zi[0] - x, q.zi[1] - z) < (wagen(u) && wagen(q) ? 2.2 : wagen(u) || wagen(q) ? 1.5 : 0.7)) && erreicht(w, u, x, z);
  for (const d of [0, 0.8, 1.6, 2.4, -0.8]) for (const s of RUM) { const b = a + s, R = r + d, x = A.x + sin(b) * R, z = A.z + cos(b) * R; if (R > 0 && gut(x, z, b)) return [x, z, r > 1.5 ? b + PI : b]; } return null;
}
// Was er dort vorführt
function auftritt(w, u, A) {
  const F = FEST[A.id], [r, s, tun] = F.auftritt[u.wi % F.auftritt.length];
  if (u.zi && !frei(w, u.zi[0], u.zi[1])) u.zi = null;
  const P = u.zi ||= festplatz(w, u, A, A.a + s, r);
  if (!P) { u.wait = w.t + 40; return; }
  const [x, z, y] = P, d = hyp(u.x - x, u.z - z);
  if (d >= 0.08) {
    if (d > 3 || !freieSpur(w, u, null, x, z)) u.q.push(go(x, z));
    u.q.push(['in', x, z, y]); return;
  }
  // Den ersten Auftritt sieht jeder. Später wechselt der Gaukler zwischen
  // Tanz und Jonglage. Der zweite Spielmann begleitet den Paartanz.
  if (u.kind === 'trader' && u.carry) { u.q.push(['do', 'idle', 80, y]); return; }
  const eroeffnung = !u.gespielt && (u.kind === 'jester' || u.kind === 'minstrel');
  const [an, lo, hi] = eroeffnung || u.kind === 'minstrel' && A.id === 'minstrels' ? tun[0] : w.rng.weighted(tun, e => e[3]);
  u.gespielt = 1;
  u.q.push(['do', an, lo + w.rng.int(hi - lo), y]);
}
function abziehen(w, u) { const G = w.map.gates || [], g = G.length ? G.reduce((a, q) => (hyp(q.x - u.x, q.z - u.z) < hyp(a.x - u.x, a.z - u.z) ? q : a)) : null; u.leave = 1; const n = g ? w.nav.nearest(g.x, g.z, u.pl, w.idx(u.x, u.z), 12) : -1; if (n < 0) { u.rm = 1; return; } u.path = null; u.q = [go(n % w.N + 0.5, ((n / w.N) | 0) + 0.5)]; }
// Vorbei: Die Gäste ziehen ab, wer noch steht, geht in den nächsten Augenblicken seiner Wege
export function schluss(w, p) {
  const A = p.auflauf; if (!A) return; abtanzen(w, A); p.auflauf = null; for (const id of A.P) { const u = w.unit(id); if (u && !u.q.some(s => s[1] === 'kleid' && !s[2])) OP.fn(w, u, ['fn', 'kleid', '']); } if (A.msg) w.msg(p.id, 'ev:' + A.id, FEST[A.id].gut ? 1 : 2, A.x, A.z); for (const id of A.G) { const u = w.unit(id); if (u && !u.leave) { u.q = []; u.path = null; u.wait = w.t + 10 + u.wi * 12; abziehen(w, u); } }
  for (const i in A.W) { const u = w.unit(A.W[i]); if (!feiert(w, u)) continue; let k = 0; while (k < u.q.length && u.q[k][0] === 'do') k++; if (k) { u.q[0][2] = Math.min(u.q[0][2], 8 + w.rng.int(40)); u.q.splice(1, k - 1); } u.pauseT = w.t + 60; }
}
