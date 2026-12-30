// Wie eine Bresche geflickt wird: wer wo steht, was er holt und wohin er schaut. Rein rechnerisch, ohne Zufall.
// Dauer, Kosten und Wirkung stehen in bresche.js (tickFlick), hier geht es nur um die Aufstellung. js/render/bresche-bohlwerk.js zeichnet dieselben Abschnitte.
// Eintrag in w.notbau: { i, p, pl, t } und, freiwillig, d = Richtung zur Innenseite (0 +z, 1 +x, 2 -z, 3 -x), h = [x, z] Holzstapel, s = [x, z] Schutthaufen, w = [x, z] Ablage der Waffen,
//   h0, h1 = Schutthöhe vor dem Räumen auf der Kachel und davor, a = Griffstelle längs des Stapels, g = so viele Hölzer sind vom Stapel geholt, v = 1: die Strebe liegt vor der Wand bereit, seit Takt sv, st = Takt, in dem der Ständer in die Kerbe kam, m = so weit neben der Mitte steht der Mann am Seil, z = so weit ist der Bau zu sehen (bleibt hinter p zurück, solange eine Hand fehlt), f = so oft kam eine Schaufel oder Trage voll auf den Haufen, na = Takt, in dem einer allein den letzten Balken festnagelte
// w.nachbau: dieselben Einträge, wenn die Lücke zählt (die Kachel steht), im Bild aber noch die letzten Handgriffe fehlen. leute = die bis zu drei, die daran waren. Sie bleiben, bis es fertig aussieht. t = Takt, seit dem sie zählt
// Befehl flick eines Mannes: da = er steht innen an der Baustelle, al = nach einem Alarm ist er noch nicht wieder an der Arbeit und zählt nicht, ab = [x, z, Platz] seine Waffe steht dort, an = [Kachel, Innenseite] seiner letzten Baustelle, mit = dieser Lücke hilft er in der Rechnung schon, während er am Nachbau steht (ab Takt ms), wo = [x, z, Takt] hier war er vor höchstens einer Sekunde, durch = bis zu diesem Takt drängt er sich an anderen vorbei, hs, hl = seit wann und bis wann er an diesem Platz hämmert, ho, hz = dasselbe für den Hammer in der Luft, trag = Last, r = was seine Hände gerade tun (WERK), tut = steht, geht oder schaufelt er (TUT in move.js, fehlt in alten Spielständen), st = [[x, z, d], …] Holzstapel fertiger Baustellen, sie liegen noch eine Weile
// w.naht[i]: 1 bis 4 = hier steht ein Bohlwerk mit der Innenseite d + 1, ab 8 = später zugemauert, der jüngere Stein bleibt sichtbar (8 über blankem Schutt, 9 bis 12 über einem Bohlwerk mit der Innenseite von vorher)
import { hyp } from './unit.js';
import { setAnim, slide, TUT } from './move.js';

export const TEIL = { raeumen: 0.12, schwelle: 0.17, richten: 0.25, staender: 0.36, balken: 0.84, streben: 0.92 }; // bis zu diesem Anteil läuft der Abschnitt, danach wird angefüllt. Ab richten geht der Ständer hoch
export const WERK = { richten: 1, heben: 2, ziehen: 3, strebe: 4, legen: 5 }; // o.r: Der Ständer, der Balken, das Seil oder die Strebe ist in seinen Händen
export const RX = [0, 1, 0, -1], RZ = [1, 0, -1, 0];
export const ZU = 8, STAPELMASS = [0.78, 0.37]; // halbe Länge und halbe Tiefe des Holzstapels
const EIGEN = -0.34, REST = 40, STAPEL = 2.75, GRIFF = 0.5, FREI = 0.49; // so weit vor der Stapelmitte steht, wer Holz aufnimmt, und so weit bleibt jeder weg

// Aufzüge: In so vielen Zügen kommen die Balken an die Wand, je zwei Lagen zugleich. Der erste wird von Hand gehoben, die anderen zieht einer am Seil über den Ständer hoch
export const ZUEGE = 5, HUB = 0.7; // Anteil eines Aufzugs, in dem der Balken steigt. Danach kommt das Seil wieder herunter
export const FUELLEN = 0.88, SPAET = 0.6; // ab hier schaufelt der eine schon an, während der andere die Strebe hochdrückt · so lange warten alle auf den Ständer
export const LEGEN = [0.165, 0.245]; // in dieser Zeit legt einer die ersten Balken vor die Wand
export const zugzeit = j => TEIL.staender + (TEIL.balken - TEIL.staender) * j / ZUEGE;

// Punkt vor der Kachel: s längs der Mauer, o nach innen, beides ab der Kachelmitte
export const punkt = (w, i, d, s, o) => { const r = (d + 1) & 3; return [i % w.N + 0.5 + RX[d] * o + RX[r] * s, ((i / w.N) | 0) + 0.5 + RZ[d] * o + RZ[r] * s]; };
const frei = (w, x, z, y) => { if (!w.inside(x, z, 2)) return false; const i = w.idx(x, z); return !w.wk[i] && !w.nav.solid[i] && w.moat[i] !== 2 && !w.notbau.some(q => q.i === i) && (w.schuttK[i] & 4) === 0 && Math.abs(w.hAt(x, z) - y) < 0.8; };

// Innenseite einer Lücke: quer zum Mauerzug, zur Hauptburg hin. Die ganze Linie L wird von derselben Seite gebaut, nur wo dort fast nirgends Platz ist, von der anderen
export function innenseite(w, pl, L) {
  const N = w.N, da = d => i => { const j = i + RX[d] + RZ[d] * N; return w.wk[j] || w.occ[j] || (w.schuttK[j] & 12) === 4 ? 1 : 0; }, p = w.pl[pl], D = new Map();
  for (const achse of [0, 1]) {
    const G = L.filter(i => (da(1)(i) + da(3)(i) >= da(0)(i) + da(2)(i) ? 0 : 1) === achse); if (!G.length) continue; const platz = d => G.filter(i => vorn(w, i, d, 0)).length;
    const burg = G.reduce((a, i) => a + (achse ? (p?.sx ?? 0) - i % N : (p?.sz ?? 0) - ((i / N) | 0)), 0) >= 0 ? 0 : 2, a = achse + burg, b = achse + 2 - burg; for (const i of G) D.set(i, platz(a) * 2 >= G.length || platz(a) >= platz(b) ? a : b);
  } return D;
}
const luecke = (w, i) => w.naht[i] > 0 || w.notbau.some(q => q.i === i); // hier wird oder wurde geflickt
const seite = (w, i, d, s) => { const y = w.hAt(...punkt(w, i, d, s, 1.6)); return [-0.12, 0.12].every(a => [0.86, 1.4, 2].every(b => frei(w, ...punkt(w, i, d, s + a, b), y))); };
const vorn = (w, i, d, s) => { const y = w.hAt(i % w.N + 0.5, ((i / w.N) | 0) + 0.5) - w.schutt[i] * 0.006; return [-0.35, 0.35].every(a => frei(w, ...punkt(w, i, d, s + a, 0.9), y) && frei(w, ...punkt(w, i, d, s + a, 1.4), y)); };

// Geht die Strecke von a nach b durch das Rechteck um m (halbe Länge l längs r, halbe Tiefe t)?
function kreuzt(a, b, m, r, l, t) {
  const L = p => [(p[0] - m[0]) * RX[r] + (p[1] - m[1]) * RZ[r], (p[0] - m[0]) * RZ[r] - (p[1] - m[1]) * RX[r]], A = L(a), B = L(b); let u = 0, v = 1;
  for (const [k, g] of [[0, l], [1, t]]) { const d = B[k] - A[k]; if (Math.abs(d) < 1e-6) { if (Math.abs(A[k]) > g) return false; continue; } const p = (-g - A[k]) / d, q = (g - A[k]) / d; u = Math.max(u, Math.min(p, q)); v = Math.min(v, Math.max(p, q)); }
  return u < v;
}
// Je drei Kacheln teilen sich einen Holzstapel vor der Lücke, einen Haufen für den Schutt daneben und eine Ablage für die Waffen. leute = wer dort arbeiten wird: Der Stapel liegt nicht in ihrem Weg und nie dort, wo jemand steht
export function einrichten(w, L, leute = []) {
  const D = innenseite(w, L[0].pl, L.map(q => q.i)); for (const q of L) { q.d = D.get(q.i); q.h0 = w.schutt[q.i]; const [x, z] = punkt(w, q.i, q.d, 0, 1), j = w.idx(x, z); q.h1 = w.schuttK[j] & 4 ? 0 : w.schutt[j]; }
  for (let k = 0; k < L.length;) {
    let e = k + 1; while (e < L.length && e - k < 3 && L[e].d === L[k].d) e++; const G = L.slice(k, e), { d } = L[k], n = G.length; k = e;
    const cx = G.reduce((a, q) => a + q.i % w.N + 0.5, 0) / n, cz = G.reduce((a, q) => a + ((q.i / w.N) | 0) + 0.5, 0) / n, r = (d + 1) & 3, ort = (s, o) => [cx + RX[d] * o + RX[r] * s, cz + RZ[d] * o + RZ[r] * s], y = w.hAt(...ort(0, 1.6)), l = n / 2;
    const da = w.near(cx, cz, 7).filter(u => !u.up && !u.under && !u.inside && u.hp > 0), wege = leute.filter(u => !u.up).flatMap(u => G.map(q => [[u.x, u.z], punkt(w, q.i, d, 0, 0.9)]));
    // Frei liegt ein Ort nur, wenn man von der Lücke geradewegs hinkommt (nicht hinter einer Mauer) und dort nicht schon Holz, Schutt oder Waffen einer anderen Baustelle liegen
    const offen = ([s, o]) => { for (let k = 1; k <= 8; k++) if (!frei(w, ...ort(s * k / 8, 1.1 + (o - 1.1) * k / 8), y)) return false; return true; }, eng = (m, r) => w.notbau.some(q => !G.includes(q) && ((q.h && hyp(q.h[0] - m[0], q.h[1] - m[1]) < r + 0.9) || (q.s && hyp(q.s[0] - m[0], q.s[1] - m[1]) < r + 0.4) || (q.w && hyp(q.w[0] - m[0], q.w[1] - m[1]) < r + 0.4)));
    let holz = null, best = 1e9; for (const s of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2]) for (const o of [STAPEL, STAPEL + 0.6]) {
      const m = ort(s, o); if (![-0.8, 0, 0.8].every(a => frei(w, ...ort(s + a, o), y)) || !offen([s, o])) continue; let k = Math.abs(s) * 0.5 + (o - STAPEL) + (eng(m, 0.9) ? 6 : 0); for (const q of L) { const v = punkt(w, q.i, D.get(q.i), 0, 1.3); if (kreuzt(v, [v[0] + 1e-3, v[1]], m, r, STAPELMASS[0] + 0.35, FREI + 0.2)) k += 4; }
      for (const u of da) if (kreuzt([u.x, u.z], [u.x + 1e-3, u.z], m, r, STAPELMASS[0] + 0.22, FREI)) k += 20; for (const [a, b] of wege) if (kreuzt(a, b, m, r, STAPELMASS[0] + 0.12, FREI)) k += 0.8 / wege.length; if (k < best) { best = k; holz = [s, o]; }
    }
    const zu = ([s, o]) => holz && Math.abs(s - holz[0]) < 1.25 && Math.abs(o - holz[1]) < 0.85, geht = ([s, o]) => frei(w, ...ort(s, o), y) && offen([s, o]) && !zu([s, o]) && !eng(ort(s, o), 0.5);
    const weg = [[-l - 0.75, 1.35], [l + 0.75, 1.35], [-l - 0.9, 2.2], [l + 0.9, 2.2], [-l - 0.4, 3.4], [l + 0.4, 3.4]].find(geht), M = leute.length ? [leute.reduce((a, u) => a + u.x, 0) / leute.length, leute.reduce((a, u) => a + u.z, 0) / leute.length] : ort(0, 5);
    // Waffen: auf der Seite, von der die Leute kommen, nie im Weg der Träger und möglichst nie so, dass einer im Holz stehen müsste, um an seine zu kommen
    let ab = null; best = 1e9; for (const p of [[l + 0.55, 2.3], [-l - 0.55, 2.3], [l + 1, 1.6], [-l - 1, 1.6], [l + 1.1, 2.7], [-l - 1.1, 2.7], [1.5, 3.4], [-1.5, 3.4], [l + 1.4, 3.4], [-l - 1.4, 3.4], [0, 4.1], [1.35, 2.1], [-1.35, 2.1]]) { if (!geht(p) || (weg && hyp(p[0] - weg[0], p[1] - weg[1]) < 1.05)) continue; const [x, z] = ort(...p), k = 0.6 * hyp(x - M[0], z - M[1]) + hyp(x - cx, z - cz) + (Math.abs(p[0]) < l + 0.3 && p[1] < 3 ? 0.8 : 0) + (holz && Math.abs(p[0] - holz[0]) < 1.58 && Math.abs(p[1] - holz[1]) < 1.15 ? 9 : 0); if (k < best) { best = k; ab = p; } }
    for (const q of G) { if (holz) q.h = ort(...holz); if (weg) q.s = ort(...weg); if (ab) q.w = ort(...ab); q.g = q.v = 0; q.a = Math.round(((q.i % w.N + 0.5 - cx) * RX[r] + (((q.i / w.N) | 0) + 0.5 - cz) * RZ[r]) * 58) / 100; }
  }
  for (const q of L) for (const k of [1, -1]) { const e = L.find(e => e.d === q.d && e.i === w.idx(...punkt(w, q.i, q.d, k, 0))); if (e && e !== q && !seite(w, e.i, e.d, 0) && seite(w, q.i, q.d, -0.3 * k)) q.m = -0.3 * k; } // vor der Lücke daneben steht etwas (eine Treppe): Hier rückt man zusammen, damit ihr Mann neben dem eigenen Platz findet
}
// Der Stapel einer fertigen Baustelle bleibt noch liegen: Jeder merkt ihn sich, bis er fort ist
export function merke(w, q) { if (q.h) for (const u of w.units) if (u.o?.k === 'flick' && u.pl === q.pl && !u.o.st?.some(h => h[0] === q.h[0] && h[1] === q.h[1])) (u.o.st ||= []).push([q.h[0], q.h[1], q.d]); }
const stapel = (w, u) => { const L = []; for (const q of w.notbau) if (q.h && !L.some(h => h[0] === q.h[0] && h[1] === q.h[1])) L.push([q.h[0], q.h[1], q.d]); for (const h of u.o?.st || []) if (!L.some(q => q[0] === h[0] && q[1] === h[1])) L.push(h); return L; };
const imStapel = (L, x, z, rand = 0) => L.some(([X, Z, d]) => { const r = (d + 1) & 3; return Math.abs((x - X) * RX[r] + (z - Z) * RZ[r]) < STAPELMASS[0] + 0.14 + rand && Math.abs((x - X) * RX[d] + (z - Z) * RZ[d]) < FREI + rand; });
// Niemand läuft durch den Holzstapel: Wer an ihn gerät, wird am Rand entlanggeführt. Liegt der nächste Wegpunkt darin, gilt der übernächste. ziel = [x, z], wenn er ohne Weg geradeaus geht
const geht = u => u.o.tut === TUT.geht;
export function ausweichen(w, u, ziel) {
  const o = u.o; if (!geht(u)) o.wo = undefined; else if (!o.wo || w.t - o.wo[2] > 8) { if (o.wo && w.t - o.wo[2] < 12 && hyp(u.x - o.wo[0], u.z - o.wo[1]) < 0.4) o.durch = w.t + 12; o.wo = [u.x, u.z, w.t]; } // zwei kommen nicht aneinander vorbei: Nach einer Sekunde drängt er sich durch
  const x0 = u.x, z0 = u.z;
  if (geht(u) && !(o.durch > w.t)) for (const v of w.units) if (v !== u && v.o?.k === 'flick' && v.pl === u.pl) { // zwei auf demselben Weg lassen einander Platz
    const x = u.x - v.x, z = u.z - v.z, l = hyp(x, z), R = geht(v) ? 0.44 : 0.34; if (l > R || l < 1e-3) continue; const a = Math.min(0.09, R - l) / l, e = geht(v) ? 0.05 / l : 0, X = u.x + x * a - z * e, Z = u.z + z * a + x * e; if (!w.nav.solid[w.idx(X, Z)] && !w.notbau.some(q => q.i === w.idx(X, Z))) { u.x = X; u.z = Z; }
  }
  const ruck = hyp(u.x - x0, u.z - z0); if (ruck > 0.11) { const X = x0 + (u.x - x0) * 0.11 / ruck, Z = z0 + (u.z - z0) * 0.11 / ruck; if (!w.nav.solid[w.idx(X, Z)]) { u.x = X; u.z = Z; } } // zwischen mehreren zugleich nicht weiter als neben einem: sonst springt er
  for (const [hx, hz, d] of stapel(w, u)) {
    const r = (d + 1) & 3, L = (x, z) => [(x - hx) * RX[r] + (z - hz) * RZ[r], (x - hx) * RX[d] + (z - hz) * RZ[d]], A = STAPELMASS[0] + 0.14, in_ = p => Math.abs(p[0]) < A && Math.abs(p[1]) < FREI;
    while (u.path && u.pi < u.path.length - 1 && u.path[u.pi] < w.nav.S && in_(L(u.path[u.pi] % w.N + 0.5, ((u.path[u.pi] / w.N) | 0) + 0.5))) u.pi++;
    const p = L(u.x, u.z); if (!in_(p)) continue; let [s, o] = p; const ds = A - Math.abs(s), dq = FREI - Math.abs(o), n = u.path?.[u.pi], z = ziel ? L(ziel[0], ziel[1]) : n < w.nav.S ? L(n % w.N + 0.5, ((n / w.N) | 0) + 0.5) : [0, 0.9 - STAPEL], alt = L(u.ox, u.oz), mv = Math.min(0.14, Math.max(0.09, hyp(u.x - u.ox, u.z - u.oz)));
    if (Math.abs(alt[0]) > A - 1e-6 || (Math.abs(alt[1]) < FREI - 1e-6 && ds < dq)) { s = Math.sign(s || 1) * A; if (z[0] * s < A * A) o = alt[1] + (Math.abs(alt[1] - FREI) + Math.abs(z[1] - FREI) < Math.abs(alt[1] + FREI) + Math.abs(z[1] + FREI) ? 1 : -1) * mv; } // das Ziel liegt dahinter: an der Kante entlang zum günstigeren Ende
    else { o = Math.sign(o || 1) * FREI; if (z[1] * o < FREI * FREI) s = alt[0] + (Math.abs(alt[0] - A) + Math.abs(z[0] - A) < Math.abs(alt[0] + A) + Math.abs(z[0] + A) ? 1 : -1) * mv; }
    u.x = hx + RX[r] * s + RX[d] * o; u.z = hz + RZ[r] * s + RZ[d] * o; const l = hyp(u.x - u.ox, u.z - u.oz); if (l > 0.24) { u.x = u.ox + (u.x - u.ox) * 0.24 / l; u.z = u.oz + (u.z - u.oz) * 0.24 / l; }
  }
}

// So hoch liegt der Schutt noch, wenn der Bau bei p steht: erst wird davor frei gemacht, dann auf der Linie. Ein Rest bleibt, darauf sitzt die Schwelle
export const rest = (h, p, bis, soll) => Math.round(h - Math.max(0, h - soll) * Math.min(1, p / bis));
export const schuttRest = q => [rest(q.h0, q.p, TEIL.raeumen, REST), rest(q.h1, q.p, TEIL.raeumen * 0.7, 5)];

// Gezählt wird nach Mann-Takten (q.p), aber ohne Hände bewegt sich nichts: Der Ständer wartet auf den Träger, der Balken auf den am Seil, die Strebe auf den, der sie hochdrückt. q.z ist der Stand, den man sieht und nach dem die Leute sich richten. Es holt in ruhigem Tempo auf
export const tempo = z => (z < TEIL.richten - 0.002 ? 0.25 : z < TEIL.staender ? 0.17 : z < TEIL.balken ? 0.15 : z < TEIL.streben ? 0.13 : 0.12); // höchstens so viel je Sekunde: ein Aufzug nie schneller als in 0,64 s. Lieber läuft das Bild bis zu etwa 6 s hinterher (w.nachbau), als dass die Balken hochschießen
const AUFZUG = (TEIL.balken - TEIL.staender) / ZUEGE;
export const stand = q => q.z ?? (q.h ? 0 : q.p); // bevor der erste zupackt, ist nichts zu sehen, auch wenn einer von draußen schon mitzählt
export function bauzug(w, q, L) { // L = wer gerade an dieser Kachel arbeitet
  const p = q.p, u = stand(q), am = (...R) => L.some(v => R.includes(v.o.r)); let z = p;
  if (u <= TEIL.richten && q.h && q.st === undefined && (p < SPAET || L.some(v => v.o.trag === 'staender'))) z = Math.min(z, TEIL.richten - 0.003);
  if (z > TEIL.staender && u < TEIL.balken && !am(WERK.heben, WERK.ziehen)) { // niemand am Seil: Was hängt, sinkt nach einem Augenblick zurück
    if (u < TEIL.staender) z = TEIL.staender; else { q.los = (q.los || 0) + 1; const k = Math.min(ZUEGE - 1, Math.floor((u - TEIL.staender) / AUFZUG + 1e-6)), a = zugzeit(k); z = Math.min(z, u - a >= AUFZUG * 0.69 ? zugzeit(k + 1) : q.los < 6 ? u : a); }
  } else q.los = 0;
  if (q.h && u <= TEIL.balken + 0.001 && !am(WERK.strebe)) z = Math.min(z, TEIL.balken); q.z = Math.min(z, u + tempo(u) * (q.leute && w.t - q.t > 35 ? 0.13 : 0.1)); // liegt das Bild lange zurück, holt es etwas auf
}

// Der Ständer kommt auf der Schulter, die Spitze sinkt in die Kerbe der Schwelle, dann geht er in den Händen hoch. e = 0 bis 1: Winkel gegen den Boden
const weich = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
export const KERBE = 0.265, SCHULTER = 1.7; // Fußpunkt außen an der Schwelle · dort steht der Träger, wenn die Spitze über der Kerbe ist
export const aufrecht = e => 0.5 * Math.PI * (0.272 * weich(e / 0.22) + 0.728 * weich((e - 0.22) / 0.78));
export const richtE = p => Math.max(0, Math.min(1, (p - TEIL.richten) / (TEIL.staender - 0.015 - TEIL.richten)));
export const untermHolz = (e, nah = 0.26) => Math.min(SCHULTER, Math.max(nah, 0.09 + 0.86 / Math.tan(Math.max(0.3, aufrecht(e))) - KERBE)); // so weit innen steht er mit gestreckten Armen darunter

// Die Strebe liegt vor der Wand auf dem Boden, die Spitze zu ihr hin, und wird hochgedrückt. s längs der Mauer
export const STREBE = 1.68, STREBE_S = 0.3, SEITLICH = 0.15, strebeE = p => Math.max(0, Math.min(1, (p - TEIL.balken) / ((TEIL.streben - TEIL.balken) * 0.92))); // SEITLICH: so weit neben der Figur liegt die Last auf der rechten Schulter

// So weit kommt man vor der Kachel nach beiden Seiten, ohne um etwas herum zu müssen: Steht eine Treppe vor der Lücke, liegt der Platz auf der Seite, auf der auch das Holz liegt, nie dahinter
function gang(w, q) {
  const r = (q.d + 1) & 3, m = q.h ? Math.max(-3, Math.min(3, (q.h[0] - q.i % w.N - 0.5) * RX[r] + (q.h[1] - ((q.i / w.N) | 0) - 0.5) * RZ[r])) : 0, zu = s => [0.9, 1.75].some(a => w.nav.solid[w.idx(...punkt(w, q.i, q.d, s, a))]), G = [m, m];
  for (const k of [0, 1]) while (Math.abs(G[k]) < 3.2 && !zu(G[k] + (k ? 0.1 : -0.1))) G[k] += k ? 0.1 : -0.1; return G;
}
// Eigener Platz längs der Mauer, solange einer an derselben Kachel dasselbe tut: möglichst bei soll, nie dort, wo ein anderer aus derselben Reihe (1 am Werkstück, 2 dahinter, 3 am Seil) schon arbeitet
function platz(w, u, q, soll, reihe) {
  const o = u.o, andre = []; for (const v of w.units) if (v !== u && v.o?.k === 'flick' && v.o.da && v.o.sr && v.pl === u.pl) andre.push([...punkt(w, v.o.sa, q.d, v.o.ss, 0), v.o.sr, v.o.r]);
  if (o.sa === q.i && o.sr === reihe && o.so === soll) { // am Seil und am Ständer steht einer genau davor, die anderen rücken
    const [x, z] = punkt(w, q.i, q.d, o.ss, 0), r = (q.d + 1) & 3, stoert = (l, f) => andre.some(a => f(a) && hyp(a[0] - x, a[1] - z) < l), dort = Math.abs((u.x - x) * RX[r] + (u.z - z) * RZ[r]) < 0.12;
    // Wer schon dort arbeitet, bleibt, auch wenn daneben ein besserer Platz frei wird: Sonst ließe er das Seil los. Wer erst kommt, weicht dem aus, der schon etwas in Händen hat
    if (Math.abs(o.ss - soll) < 0.25 ? !stoert(0.34, a => reihe === 3 && !dort && a[2] === 3 && a[3]) && (reihe === 3 || !stoert(0.3, a => a[2] === 3)) : dort && (reihe === 3 || !stoert(0.5, a => a[2] === reihe) && !stoert(0.28, () => true))) return o.ss;
  }
  const [von, bis] = gang(w, q); let best = soll, bk = 1e9; // am Seil und am Ständer steht einer genau davor, die anderen rücken
  for (let a = -16; a <= 16; a++) { const s = a / 10, [x, z] = punkt(w, q.i, q.d, s, 0); let k = Math.abs(s - soll) + (seite(w, q.i, q.d, s) ? 0 : 20) + (s < von - 0.01 || s > bis + 0.01 ? 20 : 0) - (o.sa === q.i && o.sr === reihe && o.so === soll && Math.abs(s - o.ss) < 0.01 ? 1.2 : 0) + (luecke(w, w.idx(x, z)) ? 0 : 2); for (const [X, Z, r] of andre) { const l = hyp(X - x, Z - z), m = r === reihe ? 0.56 : reihe === 3 ? 0 : 0.34; if (l < m) k += 6 * (m - l) + 1 + (l < 0.34 && (m > 0.5 || r === 3) ? 3 : 0); } if (k < bk) { bk = k; best = s; } }
  o.sa = q.i; o.sr = reihe; o.so = soll; return o.ss = best;
}
// Welcher Platz in der Pyramide ist noch frei?
const ablage = (w, u, q) => { const da = new Set(); for (const v of w.units) if (v !== u && v.o?.k === 'flick') { const a = v.o.ab || v.o.az; if (a && a[0] === q.w[0] && a[1] === q.w[1]) da.add(a[2]); } let k = 0; while (da.has(k)) k++; return [q.w[0], q.w[1], k]; };
export const WAFFENKREIS = 0.34, waffenOrt = (a, r = WAFFENKREIS) => { const v = a[2] * 2.4 + 0.4; return [a[0] + Math.sin(v) * r, a[1] + Math.cos(v) * r]; };

// Vor der Wand von Ort zu Ort. Wer längs muss, tritt erst hinter die anderen zurück: beladen auf der einen Gasse, leer auf der anderen. Treppen und Gebäude am Mauerfuß werden umgangen. true = angekommen
function gasse(w, u, q, P, m, tempo, last) {
  if (hyp(P[0] - u.x, P[1] - u.z) < 0.03) { u.x = P[0]; u.z = P[1]; return true; } const d = q.d, r = (d + 1) & 3, [mx, mz] = punkt(w, q.i, d, 0, 0), S = (x, z) => (x - mx) * RX[r] + (z - mz) * RZ[r], O = (x, z) => (x - mx) * RX[d] + (z - mz) * RZ[d], an = (s, a) => punkt(w, q.i, d, s, a);
  const s0 = S(u.x, u.z), s1 = S(P[0], P[1]), o0 = O(u.x, u.z), g = (last ? 1.62 : 1.92) + 0.08 * (m % 2), l = Math.abs(s1 - s0); let Z = P; if (l > 0.8 && o0 < g - 0.06) Z = an(s0 + Math.sign(s1 - s0) * 0.12, g); else if (l > 0.8 && o0 > g + 0.06 && O(P[0], P[1]) > 2.1) Z = an(s0 + Math.sign(s1 - s0) * Math.min(l - 0.6, 0.12 + 1.2 * (o0 - g)), g); /* am Stapel stehen andere: Wer dorthin will, kommt auch von innen durch die Gasse */ else if (l > 0.8 && O(P[0], P[1]) < g) Z = an(s1, g);
  const v = hyp(Z[0] - u.x, Z[1] - u.z) || 1, i = w.idx(u.x + (Z[0] - u.x) / v * Math.min(v, 0.2), u.z + (Z[1] - u.z) / v * Math.min(v, 0.2)); if (w.nav.solid[i] && !w.nav.solid[w.idx(u.x, u.z)]) { const a = an(s0, o0 + 0.6); if (!w.nav.solid[w.idx(...a)]) Z = a; else return true; } // da steht etwas: erst weiter nach innen
  const x = u.x, z = u.z, da = slide(w, u, Z[0], Z[1], tempo, undefined, last ? 'carry' : 'walk'); if (w.nav.solid[w.idx(u.x, u.z)] && !w.nav.solid[w.idx(x, z)]) { [u.x, u.z] = an(s0, o0 + 0.1); if (w.nav.solid[w.idx(u.x, u.z)]) { u.x = x; u.z = z; } return false; } return da && Z === P;
}
// Zum Ablageplatz gehen, zugreifen, fertig. an = wahr: Waffe wieder aufnehmen. Liefert true, wenn es getan ist
export function waffe(w, u, tempo, an, q) {
  const o = u.o, a = an ? o.ab : o.az, S = stapel(w, u); let P = waffenOrt(a, WAFFENKREIS + 0.3); for (let k = 1; k < 9 && (imStapel(S, P[0], P[1], 0.02) || w.nav.solid[w.idx(P[0], P[1])]); k++) P = waffenOrt([a[0], a[1], a[2] + (k & 1 ? 1 : -1) * (k + 1 >> 1) * 0.18], WAFFENKREIS + 0.3); o.trag = undefined; o.r = 0;
  if (!o.e || o.w !== 'waffe') { if (hyp(P[0] - u.x, P[1] - u.z) > 0.12) { const v = Math.max(an ? 1.7 : 1.1, tempo * 0.9); if (q) gasse(w, u, q, P, u.id, v); else slide(w, u, P[0], P[1], v); ausweichen(w, u, P); return false; } o.w = 'waffe'; o.e = w.t + 3; }
  u.path = null; u.yaw = Math.atan2(a[0] - u.x, a[1] - u.z); o.tut = TUT.steht; setAnim(w, u, 'knead'); if (w.t < o.e) return false; o.w = undefined; o.e = 0; o.ab = an ? undefined : a; o.az = undefined; return true;
}
// Wer auf dem Weg zur Baustelle an der Ablage vorbeikommt, stellt die Waffe im Gehen ab
export function imGehen(w, u, q) { const o = u.o; if (o.ab || !q.w) return; const a = o.az ||= ablage(w, u, q), P = waffenOrt(a); if (hyp(P[0] - u.x, P[1] - u.z) < 0.55) { o.ab = a; o.az = undefined; } }

// Ein Mann an seinem Stück. k = der wievielte an dieser Kachel, n = wie viele dort sind, m = der wievielte auf der ganzen Baustelle. Setzt Ort, Blick, Bewegung, Last (o.trag) und Handgriff (o.r), liefert true, wenn in diesem Takt ein Hammer trifft
// Zu zweit: Der eine räumt, legt die Schwelle, verkeilt den Ständer und zieht die Balken hoch, der andere (Träger) bringt Ständer, Strebe und Balken, richtet auf und hämmert die Balken fest. Ein Dritter packt am Seil mit an und räumt Steine
export function werke(w, u, q, k, n, m, tempo) {
  const o = u.o, d = q.d, p = stand(q), t = w.t, eilt = q.p - p > 0.3, weg = eilt ? Math.max(1.5, tempo) : Math.max(1.1, tempo * 0.8), /* ist die Rechnung weit voraus, gehen sie zügig */ an = (s, a) => punkt(w, q.i, d, s, a), schau = () => { u.yaw = Math.atan2(-RX[d], -RZ[d]); }; o.r = 0;
  if (!o.ab) { if (!q.w) o.ab = 1; /* kein Platz für eine Pyramide */ else { o.az ||= ablage(w, u, q); if (!waffe(w, u, eilt ? Math.max(1.7, tempo * 1.1) : tempo, false, q)) return false; } }
  const geh = (P, last, schnell = 1) => { o.trag = last || undefined; return gasse(w, u, q, P, m, (last ? weg * 0.85 : weg) * schnell, last); };
  const halt = () => { u.path = null; o.tut = TUT.steht; u.y = w.hAt(u.x, u.z); };
  const gebraucht = S => w.units.some(v => v !== u && v.o?.r === WERK.richten && v.o.i === q.i && v.pl === u.pl && Math.abs(v.o.ss - S) < 0.34); // richtet einer genau hier den Ständer auf? Er braucht den Platz
  // Schaufeln oder hämmern am eigenen Platz
  const stehtBei = (S, tief, art) => {
    const P = an(S, tief), dort = hyp(P[0] - u.x, P[1] - u.z) < 0.12; // Steht genau dort schon einer am Werkstück, wartet er dahinter, bis Platz ist
    if (gebraucht(S) || !dort && w.units.some(v => v !== u && v.o?.k === 'flick' && v.o.da && v.o.sr && v.pl === u.pl && hyp(v.x - P[0], v.z - P[1]) < 0.32 && v.o.tut !== TUT.geht)) { o.so = undefined; /* vielleicht ist daneben Platz */ if (geh(an(S, 1.75))) { halt(); schau(); setAnim(w, u, 'idle'); } return false; }
    if (!geh(P)) return false; halt(); schau(); if (art === 'dig') { o.tut = TUT.schaufelt; setAnim(w, u, 'dig'); return false; }
    const T = 34 + u.id % 3 * 9; if (!(o.hl >= t - 2)) o.hs = t; o.hl = t; const e = t - o.hs - u.id % 3 * 2; if (e < 0 || e % T >= T - 7) { setAnim(w, u, 'knead'); return false; } // gleich zwei bis drei Schläge, dann den Balken richten. Nach der Uhr aller hörte mancher auf, bevor er einmal traf. Nachbarn fangen versetzt an
    return schlag();
  };
  const schlag = () => { if (o.hz !== t - 1) o.ho = t; o.hz = t; setAnim(w, u, 'hammer'); const a = t - u.at; return a >= 7 && (a - 7) % 14 === 0; }; // js/render/figures/arbeit-schlag.js: Schlag alle 1,4 s, Treffer bei der Hälfte
  // Hin und her zwischen zwei Orten: bei A aufnehmen, bei B ablegen
  const traegt = (A, B, last, blickA, gebracht) => {
    if (o.w !== last) { o.w = last; o.z = 0; o.e = 0; }
    if (o.z === 0) { if (!geh(A)) return false; o.z = 1; o.e = t + 3 + u.id % 2; }
    if (o.z === 1) { halt(); u.yaw = blickA; setAnim(w, u, 'knead'); if (t < o.e) return false; o.z = 2; }
    if (o.z === 2) { if (!geh(B, last)) return false; o.z = 3; o.e = t + 3 + (u.id >> 1) % 2; gebracht?.(); }
    halt(); o.trag = undefined; if (A) u.yaw = Math.atan2(B[0] - A[0], B[1] - A[1]); /* ohne A trug er schon und blickt, wohin er ging */ setAnim(w, u, 'knead'); if (t >= o.e) o.z = 0; return false;
  };
  const raeumt = p < TEIL.raeumen, fuellt = p >= TEIL.streben, Tr = n === 1 ? 0 : n === 2 ? 1 : 2; // Tr = der Träger dieser Kachel
  if (o.hz === t - 1 && o.hl === t - 1 && t - o.ho < 9 && !(k === Tr && p >= TEIL.balken) && !gebraucht(o.ss)) { o.hl = t; halt(); schau(); return schlag(); } // wer ausgeholt hat, schlägt auch zu
  const vor = z => { const f = an(0, 2.2), w0 = Math.atan2(f[0] - z[0], f[1] - z[1]) + [-0.5, 0.35, 1.15, -1.3][m % 4]; return [z[0] + Math.sin(w0) * 0.62, z[1] + Math.cos(w0) * 0.62]; }; // rings um den Haufen, jeder an seiner Stelle
  // Am Stapel hat jede Kachel ihre eigene Stelle (q.a)
  const r = (d + 1) & 3, amStapel = () => { const a = q.a || 0; return [q.h[0] + RX[r] * a - RX[d] * GRIFF, q.h[1] + RZ[r] * a - RZ[d] * GRIFF]; }, zumStapel = Math.atan2(RX[d], RZ[d]), laengs = Math.atan2(RX[r], RZ[r]);
  // Langes Holz: hingehen, bücken, dann längs zum Stapel auf die rechte Schulter heben. Wahr, wenn er es trägt
  const nimmt = (art, last) => {
    if (o.w !== art) { o.w = art; o.z = 0; o.e = 0; } if (o.z > 2) return true; if (o.z === 0) { if (!geh(amStapel(), undefined, art === 'pfosten' && p >= TEIL.richten - 0.01 ? 1.25 : 1)) return false; /* alle warten schon auf den Ständer */ o.z = 1; o.e = t + 3; }
    if (o.z === 1) { halt(); u.yaw = zumStapel; setAnim(w, u, 'knead'); if (t < o.e) return false; o.z = 2; o.e = t + 4; q.g = (q.g || 0) + 1; }
    halt(); o.trag = last; u.yaw = laengs; setAnim(w, u, 'idle'); if (t >= o.e) o.z = 3; return false;
  };
  if (o.w === 'stone' && o.z === 2 && q.s) return traegt(null, vor(q.s), 'stone', 0, () => { q.f = (q.f || 0) + 1; }); // wer Steine trägt, bringt sie auch hin

  // Der Träger holt gleich den Ständer, wartet mit ihm auf der Schulter, bis die Schwelle liegt, und richtet ihn auf. Kommt er zu spät, warten die Balken im Bild auf ihn (mauer-bau.js), gezählt wird trotzdem
  const steht = !q.h || q.st !== undefined || (q.p >= SPAET && !(o.w === 'pfosten' && o.z > 0 && o.z < 5));
  if (k === Tr && q.h && p >= (n === 1 ? 0.07 : 0) && (steht ? p < TEIL.staender || t - q.st < 7 : true)) {
    const s = platz(w, u, q, q.m || 0, 3); if (!steht) {
      if (!nimmt('pfosten', 'staender') || (o.z === 3 && !geh(an(s - SEITLICH, SCHULTER), 'staender', p < TEIL.richten - 0.01 ? 1 : 1.25))) return false; if (o.z === 3) { o.z = 4; o.e = t + 2; }
      halt(); schau(); setAnim(w, u, 'idle'); if (p < TEIL.richten - 0.004 || t < o.e) return false; q.st = t; o.trag = undefined;
    }
    o.w = 'pfosten'; o.z = 5; o.r = WERK.richten; geh(an(s, Math.max(0.62, untermHolz(richtE(p)))), undefined, 1.3); halt(); schau(); setAnim(w, u, 'push'); return false;
  }
  // Danach die Strebe: Er legt sie vor der Wand bereit
  if (o.w === 'strebe' && o.z > 0 && o.z < 5 || k === Tr && n > 1 && q.h && !q.v && p >= TEIL.staender && p < 0.7 && (q.p < 0.75 || p < 0.5)) {
    if (!nimmt('strebe', 'strebe') || (o.z === 3 && !geh(an(platz(w, u, q, STREBE_S, 2) - SEITLICH, STREBE), 'strebe', p < 0.7 ? 1 : 1.2))) return false; if (o.z === 3) { o.z = 4; o.e = t + 7; }
    halt(); schau(); if (o.e - t > 4) { setAnim(w, u, 'idle'); return false; } if (!q.v) q.sv = t; q.v = 1; o.trag = undefined; setAnim(w, u, 'knead'); if (t >= o.e) o.z = 5; return false;
  }
  // Der Träger drückt die Strebe hoch, auch wenn er sie erst spät gebracht hat
  const druck = () => { if (geh(an(platz(w, u, q, STREBE_S, 2), STREBE - 0.22 - 0.35 * strebeE(p)), undefined, 1.4)) { halt(); schau(); o.r = WERK.strebe; setAnim(w, u, 'knead'); } return false; };
  // Allein kommt er sonst nie zum Hämmern: Hängt der letzte Balken, schlägt er erst einen Nagel ein. Gezählt wird derweil weiter
  if (n === 1 && q.h && p >= TEIL.balken && p < TEIL.balken + 0.004 && !(q.na < t - 2)) { if (!geh(an(platz(w, u, q, 0, 1), 0.86))) return false; halt(); schau(); const trifft = schlag(); if (trifft) q.na = t; return trifft; }
  if (k === Tr && (p >= TEIL.balken ? t - q.sv < 15 : n > 1 && q.v && p > TEIL.balken - 0.05)) return druck(); // beim letzten Aufzug steht er schon bereit
  if (fuellt && n === 1 && p < 0.965) return stehtBei(platz(w, u, q, 0, 1), 0.86); // allein: erst die Streben verkeilen
  if (fuellt || p >= FUELLEN && k === 0 && n > 1) return k === 0 ? stehtBei(platz(w, u, q, EIGEN, 1), 1.3, 'dig') : stehtBei(platz(w, u, q, k === Tr ? 0.36 : 0, 1), 0.86); // der eine schaufelt an, die anderen verkeilen die Streben
  if (raeumt) {
    const ab = 1.28 - 0.3 * Math.min(1, p / TEIL.raeumen), reihe = k === 0 ? 1 : 2, spur = platz(w, u, q, [EIGEN, 0.36, 0.02][k % 3], reihe); if (!q.s || k === 0) { stehtBei(spur, ab, 'dig'); if (q.s && o.tut === TUT.schaufelt && (t - u.at) % 20 === 12 && hyp(q.s[0] - u.x, q.s[1] - u.z) < 1.5) q.f = (q.f || 0) + 1; return false; } // die Schaufel wirft nach links, dort liegt der Haufen
    return traegt(an(spur, ab + 0.4), vor(q.s), 'stone', Math.atan2(-RX[d], -RZ[d]), () => { q.f = (q.f || 0) + 1; });
  }
  if (k === 0 && p >= LEGEN[0] && p < LEGEN[1]) { if (!geh(an(platz(w, u, q, EIGEN, 1), 0.98))) return false; halt(); schau(); o.r = WERK.legen; setAnim(w, u, 'knead'); return false; } // die ersten Balken vor die Wand legen
  if (p < TEIL.staender || !steht) return stehtBei(platz(w, u, q, k ? 0.36 : EIGEN, 1), 0.8); // Schwelle festkeilen, dann den Fuß des Ständers
  if (p < TEIL.balken) {
    if (k === 0 || k === 1 && n > 2) { // der erste Aufzug von Hand, dann am Seil. Der zweite Mann greift dahinter ins selbe Seil
      const s = platz(w, u, q, q.m || 0, 3), hand = p < zugzeit(1); if (!geh(an(s, (hand ? 0.9 : 1.12) + (k ? 0.42 : 0)))) return false; halt(); schau(); o.r = hand ? (k ? 0 : WERK.heben) : WERK.ziehen; setAnim(w, u, 'knead'); return false;
    }
    return stehtBei(platz(w, u, q, 0.36, 1), 0.86);
  }
  if (k === Tr) return druck(); // die anderen schlagen Nägel
  return stehtBei(platz(w, u, q, k === 0 ? EIGEN : 0, 1), 0.86);
}
