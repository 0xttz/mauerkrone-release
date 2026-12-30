// Wegweiser: zeigt im Gelände, welche Stelle ein Auftrag meint. Dort pulsiert ein goldener Ring (bei Mauern liegt ein Strich). Dazu zeigt ein Pfeil mit Namen hin,
// bis man die Stelle einmal gut im Bild hatte, danach immer dann, wenn sie nicht zu sehen ist. Ein Klick darauf fliegt hin.
//   Ziel.wo = { nah: 'wald' | 'fels' | 'au' }      nächste passende Stelle zur Hauptburg, an der sich das Gewünschte auch bauen lässt
//           | { nah: 'luecke' }                    wo der Mauerring noch offen ist
//           | { bei: 'quarry' }                    freier Platz gleich neben diesem eigenen Bau
//           | { x, z } | { linie: [[x,z],[x,z]] }  feste Kacheln; vom Strich bleibt nur, was noch fehlt
//   dazu n = Aufschrift. Ziele der Art near (Truppen an einen Ort) bringen ihren Ort selbst mit. Alles liegt im Ziel, also auch im Spielstand.
// Der erste Teil rechnet nur und läuft auch in Node (tests/viertelstunde.mjs), den Rest legt js/ui/hud-lehre.js als hud.weiser an; js/stage.js ruft je Bild stage.weiser(O), daran hängt auch der Takt.
import { h, I, txt, zeig, kl, kopf } from './hud-core.js';
import { BLD, WALL_BY_K } from '../data/buildings.js';
import { TER, DEP, FERTILE, KRONE } from '../data/terrain.js';
import { plattform } from '../data/turmformen.js';

const { hypot, max, min, sin, cos, tan, atan2, round, abs, PI } = Math;

// ---------- Aufträge lesen ----------
// Bauten, um die es geht: aus dem Ziel selbst oder aus seiner Kennung am Baupult
export const bauart = g => [g.k === 'build' ? g.b : (/^build:(\w+)$/.exec([g.ui].flat()[0] || '') || [])[1]].flat().filter(t => BLD[t]); // b an anderen Zielen meint Gebäude, die schon stehen (Wache am Tor, Abriss beim Gegner)
// Ist genug gesetzt, auch wenn noch gezimmert wird? Dann braucht niemand mehr Werkzeug, Hilfe oder Pfeil
export function reicht(w, me, g) { const B = bauart(g), n = g.k === 'build' ? g.n || 1 : g.k === 'cov' ? 1 : 0; return n > 0 && B.length > 0 && !g.lvl && w.blds.filter(b => b.pl === me && B.includes(b.t)).length >= n; }
export const erstes = w => w?.mission?.goals.find(g => !g.done && !g.opt) || null;

// ---------- Stellen finden ----------
const NAH = { wald: { n: 'Waldrand', b: 'woodcutter' }, fels: { n: 'Steinvorkommen', b: 'quarry' }, au: { n: 'Fruchtbare Au', b: 'wheat' } };
// Wohin kommt man von der Hauptburg aus zu Fuß? Der schönste Waldrand nützt nichts, wenn der Fluss dazwischenliegt
function erreichbar(w, me) {
  const N = w.N, L = new Uint8Array(N * N), S = w.nav.solid, k = w.bld(w.pl[me].keep), [x, z] = k ? w.door(k) : [w.pl[me].sx, w.pl[me].sz], q = [w.idx(x, z)]; L[q[0]] = 1;
  for (let a = 0; a < q.length; a++) for (const d of [1, -1, N, -N]) { const j = q[a] + d; if (j >= 0 && j < L.length && !L[j] && (S[j] === 0 || S[j] === 2)) { L[j] = 1; q.push(j); } } return L;
}
// Bauplatz mit Mitte auf der Kachel (X, Z): frei und zu erreichen? Liefert die Mitte des Baus oder null
function platz(w, me, t, X, Z, weg) { const [W, D] = w.dims(t, 0), x = X - (W >> 1), z = Z - (D >> 1); if (w.canBuild(me, t, x, z, 0, { free: true })) return null; for (let c = z - 1; c <= z + D; c++) for (let a = x - 1; a <= x + W; a++) if (weg[w.idx(a, c)]) return { x: x + W / 2, z: z + D / 2, W, D }; return null; }
// Wie viel vom Ring um (x, z) verdecken Kronen und Bauten, 0 bis 1? v = Blick der Kamera, T = Bäume in der Nähe
function verdeckt(w, x, z, r, v, T) {
  const cx = -sin(v.yaw), cz = -cos(v.yaw), c = cos(v.pitch), s = sin(v.pitch), t = s / c, N = w.N; let zu = 0;
  for (let k = 0; k < 12; k++) {
    const px = x + cos(k * PI / 6) * r, pz = z + sin(k * PI / 6) * r; let da = T.some(b => { const [R, u, o] = KRONE[b.k] || KRONE[1], h = (o - u) / 2 * b.g, q = R * b.g, e = (b.x - px) / q, f = (o + u) / 2 * b.g / h, g = (b.z - pz) / q, i = cx * c / q, j = s / h, m = cz * c / q, l = max(0, (e * i + f * j + g * m) / (i * i + j * j + m * m)); return (e - i * l) ** 2 + (f - j * l) ** 2 + (g - m * l) ** 2 < 0.9; }); // Krone als Ellipsoid, am Rand licht
    for (let l = 0.5; !da && l * t < 9; l += 0.7) { const i = ((pz + cz * l) | 0) * N + ((px + cx * l) | 0), q = w.occ[i] && w.bld(w.occ[i]), d = q && BLD[q.t]; if (d ? d.walk !== 'open' && !Array.isArray(d.walk) && l * t < (q.t === 'keep' ? 8.5 : d.top || 3.6) : w.wk[i] > 1 && l * t < 3.2) da = true; } if (da) zu++;
  } return zu / 12;
}
// Bäume, die einen Ort verdecken können: alle zwischen ihm und der Kamera, und das reicht bei zwölf Kacheln hohen Fichten weit
const nahe = (T, q, v) => { const a = -sin(v.yaw), b = -cos(v.yaw), weit = 13 / tan(v.pitch) + 4; return T.filter(t => { const x = t.x - q.x, z = t.z - q.z, l = x * a + z * b; return l > -7 && l < weit && abs(x * b - z * a) < 8; }); }, stehen = w => w.trees.filter(b => b.st === 0 && b.g > 0.4);
// Ragt ein Findling in den Bauplatz? Er würde beim Bauen verschwinden, aber Ring und Vorschau lägen halb auf dem Stein. S = [{ x, z, r }]
const steinig = (S, q) => (S.some(b => abs(b.x - q.x) < q.W / 2 + b.r && abs(b.z - q.z) < q.D / 2 + b.r) ? 4 : 0);
// Waldrand: nahe an der Burg, mindestens zwölf ausgewachsene Bäume im Umkreis sieben und mindestens zwei ganz dicht daran. Am schönsten ist es, wo nichts den Ring verdeckt, nichts gefällt werden muss und kein Vorkommen zugebaut wird
function amWald(w, me, t, weg, v, S) {
  const N = w.N, p = w.pl[me], um = new Uint8Array(N * N), nahU = new Uint8Array(N * N), L = [], T = stehen(w), R = 3.8;
  for (const b of T) if (b.g > 0.88) for (let z = max(0, Math.ceil(b.z - 7.5)); z < min(N, b.z + 7); z++) for (let x = max(0, Math.ceil(b.x - 7.5)); x < min(N, b.x + 7); x++) {
    const d2 = (x + 0.5 - b.x) ** 2 + (z + 0.5 - b.z) ** 2; if (d2 <= 49) um[z * N + x]++; if (d2 <= R * R) nahU[z * N + x]++;
  }
  const eng = nahU.some(n => n >= 2);
  for (let i = 0; i < um.length; i++) if (um[i] >= 12 && (!eng || nahU[i] >= 2)) L.push([hypot(i % N + 0.5 - p.sx, ((i / N) | 0) + 0.5 - p.sz), i]); L.sort((a, b) => a[0] - b[0]); let best = null, bs = 1e9;
  for (const [d, i] of L) {
    if (d >= bs) break; const q = platz(w, me, t, i % N, (i / N) | 0, weg); if (!q) continue;
    let md = 99; for (const b of T) if (b.g > 0.88) md = min(md, hypot(b.x - q.x, b.z - q.z));
    let s = d + max(0, md - 2.6) * 2.5 + steinig(S, q); const K = nahe(T, q, v); for (const b of K) if (abs(b.x - q.x) < q.W / 2 + 1 && abs(b.z - q.z) < q.D / 2 + 1) s += 1.2; if (s >= bs) continue;
    for (let c = q.z - q.D / 2 - 1; c <= q.z + q.D / 2; c++) for (let e = q.x - q.W / 2 - 1; e <= q.x + q.W / 2; e++) if (w.map.dep[c * N + e]) s += 0.6; if (s < bs) s += 4 * verdeckt(w, q.x, q.z, 2.2, v, K); if (s < bs) { bs = s; best = q; }
  } return best;
}
// Vorkommen oder Au: zusammenhängende Flecken ab zwölf Kacheln, der nächste zuerst. Gezeigt wird der Bauplatz, der seinem Schwerpunkt am nächsten liegt
function amFleck(w, me, t, weg, passt) {
  const N = w.N, p = w.pl[me], da = new Uint8Array(N * N), F = [];
  for (let i = 0; i < da.length; i++) if (!da[i] && passt(i)) { const q = [i]; da[i] = 1; for (let a = 0; a < q.length; a++) for (const d of [1, -1, N, -N]) { const j = q[a] + d; if (j >= 0 && j < da.length && !da[j] && passt(j)) { da[j] = 1; q.push(j); } } if (q.length < 12) continue; const x = q.reduce((s, j) => s + j % N, 0) / q.length, z = q.reduce((s, j) => s + ((j / N) | 0), 0) / q.length; F.push({ q, x, z, d: hypot(x - p.sx, z - p.sz) }); }
  F.sort((a, b) => a.d - b.d); for (const f of F) { const L = f.q.map(j => [(j % N - f.x) ** 2 + (((j / N) | 0) - f.z) ** 2, j]).sort((a, b) => a[0] - b[0]); for (const [, j] of L) { const q = platz(w, me, t, j % N, (j / N) | 0, weg); if (q) return q; } } return null;
}
// Gleich neben einem Bau: kurze Wege, eine Kachel Gasse, möglichst nicht auf der Straße, eher zur Burg hin und auf der Seite, auf die man gerade schaut
function daneben(w, me, t, bei, weg, v, S) {
  const p = w.pl[me], A = w.blds.filter(b => b.pl === me && b.t === bei), b = A.at(-1); if (!b) return null; const N = w.N, R = max(b.w, b.d) / 2 + 13, T = stehen(w); let best = null, bs = 1e9;
  for (let Z = Math.ceil(b.cz - R); Z <= b.cz + R; Z++) for (let X = Math.ceil(b.cx - R); X <= b.cx + R; X++) {
    if (!w.inside(X, Z, 6)) continue; const q = platz(w, me, t, X, Z, weg); if (!q) continue; const d = hypot(q.x - b.cx, q.z - b.cz); let s = d + hypot(q.x - p.sx, q.z - p.sz) * 0.2 + 4 * (1 + ((q.x - b.cx) * sin(v.yaw) + (q.z - b.cz) * cos(v.yaw)) / (d || 1)) + steinig(S, q); if (s >= bs) continue; const x = q.x - q.W / 2, z = q.z - q.D / 2;
    for (let c = z - 1; c <= z + q.D; c++) for (let a = x - 1; a <= x + q.W; a++) { const i = c * N + a; if (w.occ[i] || w.wk[i]) s += 1.5; else if (w.map.ter[i] === TER.DIRT || w.trail[i] > 90) s += 0.6; } if (s < bs) s += 8 * verdeckt(w, q.x, q.z, max(q.W, q.D) / 2 + 0.7, v, nahe(T, q, v)); if (s < bs) { bs = s; best = q; }
  } return best;
}
// Wo ist der Ring noch offen? Den Weg eines Fremden vom Kartentor zur Hauptburg suchen (Tore gelten als zu) und darauf die engste Stelle zwischen eigenen Mauern, Türmen und Toren nehmen
function luecke(w, me) {
  const N = w.N, S = w.nav.solid, k = w.bld(w.pl[me].keep), T = w.map.gates?.[0]; if (!k || !T) return null; const [dx, dz] = w.door(k), her = new Int32Array(N * N).fill(-1), q = [w.idx(dx, dz)]; her[q[0]] = q[0]; let e = -1;
  for (let a = 0; a < q.length && e < 0; a++) { const i = q[a]; if (hypot(i % N - T.x, ((i / N) | 0) - T.z) < 5) e = i; for (const d of [1, -1, N, -N]) { const j = i + d; if (her[j] === -1 && S[j] === 0) { her[j] = i; q.push(j); } } } if (e < 0) return null;
  const wand = (x, z) => { const i = z * N + x, b = w.occ[i] && w.bld(w.occ[i]), d = b && BLD[b.t]; return (w.wk[i] && w.wown[i] === me) || !!(b && b.pl === me && (d.gate || d.tower)); }; let best = null, bs = 60;
  for (let i = e; her[i] !== i; i = her[i]) { const x = i % N, z = (i / N) | 0; for (const [ax, az] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const weit = s => { for (let n = 1; n < 40; n++) { const X = x + ax * n * s, Z = z + az * n * s; if (!w.inside(X, Z)) return 99; if (wand(X, Z)) return n; } return 99; }, a = weit(1), b = weit(-1), n = a + b - 1; if (n < bs) { bs = n; best = { x: x + ax * (a - b) / 2 + 0.5, z: z + az * (a - b) / 2 + 0.5, r: kl(n / 2 + 0.7, 1.3, 3.2), n: 'Hier ist noch offen' }; } } } return best;
}
// Tor und Wache richten sich nach der Mauer, wie sie wirklich steht, auch wenn jemand sie weiter gezogen hat als gedacht: nächste passende Stelle zu (x, z). t = Tor, das hineinsoll; ohne t zuerst ein fertiges Tor
function anDerMauer(w, me, x, z, t) {
  let best = null, bs = 16; if (!t) for (const b of w.blds) if (b.pl === me && b.gate && b.prog >= 1) { const d = hypot(b.cx - x, b.cz - z); if (d < bs) { bs = d; best = { x: b.cx, z: b.cz }; } } if (best) return best; const [W, D] = t ? w.dims(t, 0) : [1, 1];
  for (let Z = max(2, (z | 0) - 15); Z <= min(w.N - 3, z + 15); Z++) for (let X = max(2, (x | 0) - 15); X <= min(w.N - 3, x + 15); X++) { const i = Z * w.N + X, d = hypot(X + 0.5 - x, Z + 0.5 - z); if (d < bs && w.wown[i] === me && w.wk[i] > (t ? 0 : 1) && !(t && w.canBuild(me, t, X - (W >> 1), Z - (D >> 1), 0, { free: true }))) { bs = d; best = { x: X + 0.5, z: Z + 0.5 }; } } return best;
}
// Die Stelle zu einem Ziel: { x, z, n, linie? } oder null. Mitten von Bauten, bei Strichen der Anfang. v = { yaw, pitch }: Blick der Kamera, S = Findlinge, die nur die Bühne kennt
export function stelle(w, me, g, v = { yaw: PI - 0.62, pitch: 0.72 }, S = []) {
  const o = g.wo || (g.k === 'near' ? { x: g.x, z: g.z } : null); if (!o) return null;
  if (o.linie) { // nur was noch fehlt
    const [[x0, z0], [x1, z1]] = o.linie, n = max(abs(x1 - x0), abs(z1 - z0)), k = WALL_BY_K[g.w]?.id || 'wall', L = []; for (let i = 0; i <= n; i++) { const x = round(x0 + (x1 - x0) * i / max(1, n)), z = round(z0 + (z1 - z0) * i / max(1, n)); if (!w.canWall(me, k, x, z)) L.push([x + 0.5, z + 0.5]); }
    return L.length ? { x: L[0][0], z: L[0][1], linie: [L[0], L.at(-1)], n: o.n || 'Hier fehlt die Mauer' } : null;
  }
  if (o.x !== undefined) { const x = (o.x | 0) + 0.5, z = (o.z | 0) + 0.5, t = bauart(g).find(t => BLD[t].gate); return { x, z, ...((t || g.up) && anDerMauer(w, me, x, z, t)), n: o.n || 'Hierher' }; }
  if (o.nah === 'luecke') return luecke(w, me);
  const A = NAH[o.nah], t = bauart(g)[0] || A?.b; if (!BLD[t]) return null; const weg = erreichbar(w, me), q = o.nah === 'wald' ? amWald(w, me, t, weg, v, S) : o.nah === 'fels' ? amFleck(w, me, t, weg, i => w.map.dep[i] === DEP.STONE) : o.nah === 'au' ? amFleck(w, me, t, weg, i => FERTILE.has(w.map.ter[i])) : o.bei ? daneben(w, me, t, o.bei, weg, v, S) : null;
  return q && { x: q.x, z: q.z, t, r: max(q.W, q.D) / 2 + 0.7, bx: q.x - q.W / 2, bz: q.z - q.D / 2, n: o.n || A?.n || BLD[o.bei]?.n || 'Hierher' };
}
// Gilt eine einmal gefundene Stelle noch, oder ist sie inzwischen zugebaut?
export const gilt = (w, me, s) => !s.t || !w.canBuild(me, s.t, s.bx, s.bz, 0, { free: true });

// ---------- Platz auf dem Schirm ----------
export const schneidet = (a, b, l = 0) => a.left < b.right + l && a.right > b.left - l && a.top < b.bottom + l && a.bottom > b.top - l;
// Rechtecke sichtbarer Teile der Oberfläche
export const kasten = (R, sel) => [...R.querySelectorAll(sel)].filter(e => !e.closest('[hidden]') && e.getClientRects().length && !e.classList.contains('weg')).map(e => e.getBoundingClientRect());
// Zettel (w × k) an ein Rechteck legen: unter, über, rechts, links davon. Er rutscht seitlich, solange seine Spitze das Ziel noch trifft, und nimmt den ersten Platz, der nichts aus meide berührt.
// Liefert { seite, x, y, px }: px = Lage der Spitze entlang der Kante. Ist nirgends frei, der Platz mit der kleinsten Überdeckung. dach: Oberkante des Pults; dann sitzt der Zettel dicht darüber
// last(x, y) sagt, was sonst noch unter dem Zettel läge, 0 bis 45 (hud-lehre.js nimmt Stichproben); gefragt wird nur an Plätzen, die sonst frei sind, und auch dort nur an jedem dritten
export function anlegen(r, w, k, meide, { W = innerWidth, H = innerHeight, luft = 20, rand = 8, ecke = 14, dach = Infinity, last = null } = {}) {
  let best = null, bs = 1e12, n0 = 0; const mx = r.left + r.width / 2, my = r.top + r.height / 2;
  for (const seite of dach < H ? ['ueber'] : ['unter', 'ueber', 'rechts', 'links']) {
    const quer = seite === 'unter' || seite === 'ueber', y0 = (seite === 'unter' ? r.bottom + luft : dach < H ? dach - 8 - k : r.top - luft - k), x0 = seite === 'rechts' ? r.right + luft : r.left - w - luft, a = quer ? r.left : r.top, b = quer ? r.right : r.bottom, n = quer ? w : k, m = quer ? mx : my, e = min(ecke, n / 2), rutsch = max(0, (b - a) / 2 + n / 2 - e - 3);
    if (quer ? y0 < rand || y0 + k > H - rand : x0 < rand || x0 + w > W - rand) continue; const U = quer ? W : H;
    for (let d = 0; d <= rutsch; d += 6) for (const v of d ? [1, -1] : [1]) {
      const p = kl(m - n / 2 + d * v, rand, max(rand, U - n - rand)), x = quer ? p : x0, y = quer ? y0 : p, q = { left: x, right: x + w, top: y, bottom: y + k }; let s = 0; for (const o of meide) if (schneidet(q, o)) s += max(1, (min(q.right, o.right) - max(q.left, o.left)) * (min(q.bottom, o.bottom) - max(q.top, o.top)));
      if (!s && last) { if (n0++ % 3) continue; s = last(x, y) / 45 * w * k; } if (s < bs) { bs = s; best = { seite, x, y, px: kl(m - p, e, n - e) }; } if (!s) return best;
    }
  } return best || { seite: my > H / 2 ? 'ueber' : 'unter', x: kl(mx - w / 2, rand, W - w - rand), y: kl(my > H / 2 ? min(r.top - luft, dach - 8) - k : r.bottom + luft, rand, H - k - rand), px: w / 2 };
}

// ---------- Anzeige ----------
export const TEILE = '.kopf, .krone, .unten > :not(.trupps), .trupps, .minikarte, .kt-l, .ziele, .blase, .meldung, .zuruf, .modus, .lehr-w, .steht-b, .kapitel, .kfrage, .sturmlage, .aud-k, .aud-n, .aud-s, .untertitel, .bh-karte'; // darunter sieht man nichts, dort sitzt kein Pfeil
// Pfeil mit Namen am Rand, der auf eine Stelle außerhalb des Bildes zeigt. Der Wegweiser hat einen, die Marken der Kapitel (js/ui/hud-marken.js) je Ziel einen eigenen
export class Randpfeil {
  constructor(H, o) {
    this.H = H; this.name = h('span'); this.bild = h('span.we-b'); this.spitze = h('i.we-s', { html: '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-8.8-8.9Q.2-6 10.1 0Q.2 6-8.8 8.9L-4.9 0Z"/><polygon points="-4.9 0 8.1 0 -6.5 6.8" fill="#bd7d2c"/><polygon points="-6.6 -6.9 5 -.8 -4.7 -2" fill="#fff7d1"/></svg>' });
    this.el = h('button.weiser', { hidden: true, ...o }, this.spitze, h('span.we-t', this.bild, this.name)); H.el.append(this.el); this.meide = []; this.F = null; this.x = this.y = null; this.fern = false;
  }
  weg() { zeig(this.el, false); this.x = null; }
  // Platz, den er samt Spitze gerade einnimmt
  kasten() { const w = this.el.offsetWidth / 2 + 12, k = this.el.offsetHeight / 2 + 12; return { left: this.x - w, right: this.x + w, top: this.y - k, bottom: this.y + k }; }
  // Freier Teil des Bildes, zwischen Leiste und Pult
  frei() { const { H } = this, o = H.top.el.getBoundingClientRect().bottom, u = H.unten.getBoundingClientRect().top; return { left: 0, right: innerWidth, top: o, bottom: u > o + 160 ? u : innerHeight }; }
  // Liegt der Punkt außerhalb des Bildes oder unter einer Tafel? Verlangte Luft: s seitlich, u nach unten, o nach oben (dort schwebt das Abzeichen)
  verdeckt(q, s, u, o) { return !q.vor || q.x < s || q.x > innerWidth - s || q.y < o || q.y > innerHeight - u || this.meide.some(r => q.x > r.left - s && q.x < r.right + s && q.y > r.top - u && q.y < r.bottom + o); }
  // Pfeil von der Bildmitte aus Richtung Ziel schieben, so weit es geht, ohne etwas zu verdecken: keine Tafel und keinen Ring um eine der Stellen (P), die man doch schon sieht, denn dort will jemand hinklicken. Ist in gerader Richtung nirgends Platz, weicht er zur Seite aus. Die Spitze zeigt immer aufs Ziel
  zeige(q, S, P) {
    zeig(this.el, true); const F = this.F, cx = (F.left + F.right) / 2, cy = (F.top + F.bottom) / 2, v = S.rig.view; let dx = q.x - cx, dy = q.y - cy;
    if (!q.vor) { const a = q.X - v.x, b = q.Z - v.z; dx = -cos(v.yaw) * a + sin(v.yaw) * b; dy = -(sin(v.yaw) * a + cos(v.yaw) * b) * sin(v.pitch); } const n = hypot(dx, dy) || 1; dx /= n; dy /= n;
    const w = this.el.offsetWidth / 2, k = this.el.offsetHeight / 2, s = 25, da = P.filter(p => !this.verdeckt(p, 18, 18, 18)).map(p => { const a = p.r + 4, b = a * sin(v.pitch); return { left: p.x - a, right: p.x + a, top: p.y - max(b, 48), bottom: p.y + b }; });
    const frei = (x, y) => { const r = { left: x - w - s, right: x + w + s, top: y - k - s, bottom: y + k + s }; return r.left >= F.left && r.right <= F.right && r.top >= F.top && r.bottom <= F.bottom && !this.meide.some(m => schneidet(r, m)) && !da.some(m => schneidet(r, m)); };
    let x = cx, y = cy; for (const a of [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5, 2.2, -2.2, PI]) { const ux = dx * cos(a) - dy * sin(a), uy = dx * sin(a) + dy * cos(a); let d = min(max(n, a ? 200 : 0), hypot(F.right - F.left, F.bottom - F.top) / 2); while (d > 0 && !frei(cx + ux * d, cy + uy * d)) d -= 6; if (d > 0) { x = cx + ux * d; y = cy + uy * d; break; } }
    const t = performance.now(), g = this.x === null || S.rig.reduced ? 1 : 1 - Math.exp(-(t - this.t0) / 75); this.t0 = t; this.x = (this.x ?? x) + (x - (this.x ?? x)) * g; this.y = (this.y ?? y) + (y - (this.y ?? y)) * g;
    const l = q.vor ? hypot(q.x - this.x, q.y - this.y) : 0; if (l > 30) { dx = (q.x - this.x) / l; dy = (q.y - this.y) / l; }
    this.el.style.transform = `translate(${round(this.x - w)}px, ${round(this.y - k)}px)`; const z = min(w / max(1e-3, abs(dx)), k / max(1e-3, abs(dy))) + k * 0.8; this.spitze.style.transform = `translate(${(dx * z).toFixed(1)}px, ${(dy * z).toFixed(1)}px) rotate(${(atan2(dy, dx) * 180 / PI).toFixed(1)}deg)`;
  }
}
export class Wegweiser extends Randpfeil {
  constructor(H) {
    super(H, { ui: 'weiser', click: () => this.hin(), tip: () => [kopf(this.ort?.n || ''), h('p', 'Hier geht der Auftrag weiter. Anklicken: Die Kamera fliegt hin.')] });
    this.punkt = h('i.we-k', { hidden: true }); const gleich = () => queueMicrotask(() => { if (H.w && H.an) this.tick(); }); H.game.on('goal', gleich); H.game.on('cmd', gleich); this.neu(); // gebaut oder erledigt: sofort weg, nicht erst beim nächsten Takt
  }
  neu() { this.ziel = this.ort = null; this.meide = []; this.x = this.y = null; this.fern = this.war = false; this.seit = this.takt = 0; zeig(this.el, false); zeig(this.punkt, false); const S = this.H.game.stage; if (S) S.weiser = O => this.male(O); if (this.H.w) this.tick(); }
  get an() { const { H } = this, g = H.game; return H.an && !!H.w && !g.paused && g.settings.tips !== false && !H.buch.offen && !H.offenesFenster && !H.marken?.fuehrt; }
  // Alle Viertelsekunden: Welches Ziel ist dran, wo liegt es, was verdeckt den Blick?
  tick() {
    const { H } = this, { w, me } = H; if (!w) return; const g = erstes(w), t = performance.now(); this.takt = t + 250; if (g !== this.ziel) { this.ziel = g; this.ort = null; this.such = 0; this.war = false; }
    const vor = this.ort; if (!g || reicht(w, me, g)) this.ort = null; else if (g.wo?.linie || g.wo?.nah === 'luecke' || g.wo?.x !== undefined || (this.ort && !gilt(w, me, this.ort)) || (!this.ort && t >= this.such)) { this.ort = stelle(w, me, g, H.game.view, H.game.stage?.flora?.findlinge?.()); this.such = t + 2000; if (vor && this.ort && hypot(vor.x - this.ort.x, vor.z - this.ort.z) > 12) this.war = false; }
    const o = this.an ? this.ort : null; if (o) { txt(this.name, o.n); const b = o.t || (o.linie ? 'wall' : bauart(g)[0]); if (this._b !== b) { this._b = b; this.bild.replaceChildren(b ? I('b:' + b, 20) : ''); } this.meide = kasten(document, TEILE); this.F = this.frei(); }
    if (!this.punkt.isConnected) H.karte.al.append(this.punkt); zeig(this.punkt, !!o); if (o) { const [x, z] = this.mitte(o); this.punkt.style.left = x / w.N * 100 + '%'; this.punkt.style.top = z / w.N * 100 + '%'; } else zeig(this.el, false);
  }
  // Höhe des Rings: auf dem Wehrgang, wenn Leute hinaufsollen, sonst am Boden
  hoehe(o) { const { w } = this.H, i = w.idx(o.x, o.z), b = w.occ[i] && w.bld(w.occ[i]), k = b && plattform(b); return max(this.ziel?.up ? (k ? b.y + k : w.wk[i] > 1 ? w.top[i] : -9) : -9, w.hAt(o.x, o.z), -0.35); }
  mitte(o) { return o.linie ? [(o.linie[0][0] + o.linie[1][0]) / 2, (o.linie[0][1] + o.linie[1][1]) / 2] : [o.x, o.z]; }

  // Je Bild, aus stage.signs(): Ring und Strich im Gelände, Pfeil am Rand
  male(O) {
    if (performance.now() >= this.takt) this.tick(); const o = this.an ? this.ort : null, S = this.H.game.stage; if (!o || !S.rig) { zeig(this.el, false); return; } const w = this.H.w, t = O.t, y0 = this.hoehe(o), puls = S.rig.reduced ? 0 : sin(t * 2.6), P = o.linie || [[o.x, o.z]];
    if (o.linie) O.line(o.linie, 'warn', { w: 0.3 }); if (this.ziel?.up) O.ring(o.x, y0 + 0.05, o.z, 1.9 + 0.12 * puls, 'warn', { a: 0.9 + 0.1 * puls }); else O.circle(o.x, o.z, (o.r || 2.2) + 0.16 * puls, 'warn', { a: 0.9 + 0.1 * puls }); const m = this.H.game.mode, drin = m?.x !== undefined && m.k === 'build' && hypot(m.x + 1.5 - o.x, m.z + 1.5 - o.z) < 4 || m?.k === 'wall' && this.H.game.hover && hypot(this.H.game.hover.x - o.x, this.H.game.hover.z - o.z) < 2; if (!drin) O.badge(o.x, y0 + 0.9 + 0.12 * puls, o.z, o.linie ? 'repair' : this.ziel?.k === 'near' ? 'guard' : 'move', 'warn', 26, { dy: 12 });
    // Frei zu sehen heißt: Ring und Abzeichen stehen im Bild, nicht unter einer Tafel. Der Pfeil geht erst, wenn das deutlich so ist, und kommt erst, wenn es deutlich nicht mehr so ist: am Rand flackert nichts.
    // Solange noch niemand dort war, genügt das nicht: Ein Ring in der Bildecke pulsiert vergebens. Erst muss die Stelle (beim Strich seine Mitte) einmal im inneren Teil des Bildes gelegen haben
    const cam = S.camera, e = cam.matrixWorldInverse.elements, l = innerHeight / 840 * (this.fern ? 1.5 : 1), px = innerHeight / 2 / tan(cam.fov * PI / 360), punkt = (x, y, z, r) => { const [a, b] = S.screen(x, y, z), t = -(e[2] * x + e[6] * y + e[10] * z + e[14]); return { x: a, y: b, vor: t > 1, X: x, Z: z, r: r * px / max(1, t) }; };
    const Q = P.map(([x, z], i) => punkt(x, i ? w.hAt(x, z) : y0, z, i ? 0.3 : this.ziel?.up ? 1.9 : o.r || 2.2)), [mx, mz] = this.mitte(o), M = o.linie ? punkt(mx, w.hAt(mx, mz), mz, 0) : Q[0], h = this.H.game.hover, dort = m && h && hypot(h.x - o.x, h.z - o.z) < (o.r || 2.2); // dort: Mit dem Werkzeug in der Hand schon angekommen, der Pfeil stünde nur noch dem Zettel am Zeiger im Weg
    const blind = Q.find(q => this.verdeckt(q, 36 * l, 26 * l, 48 * l)), mitten = !blind && this.mittig(M), jetzt = performance.now(); if (!mitten) this.seit = 0; else if (!this.seit) this.seit = jetzt; else if (jetzt - this.seit > 400) this.war = true; // im Vorbeiflug zählt nicht
    const q = blind ? (dort && blind === Q[0] ? null : blind) : !this.war && !mitten && !dort ? M : null; this.fern = !!blind; if (q) this.zeige(q, S, Q); else { zeig(this.el, false); this.x = null; }
  }
  // Liegt der Punkt im inneren Teil des freien Bildes, ein Fünftel weg von jeder Seite?
  mittig(q) { const F = this.F, b = (F.right - F.left) * 0.2, h = (F.bottom - F.top) * 0.2; return q.x > F.left + b && q.x < F.right - b && q.y > F.top + h && q.y < F.bottom - h; }

  // Hinfliegen: Die Stelle soll im inneren Teil des freien Bildes landen (dann geht der Pfeil), nicht unter Pult oder Sprechblase, ein Strich ganz zu sehen sein, notfalls von weiter oben.
  // Dafür werden Bildausschnitte durchgerechnet (gleiche Kamera wie js/render/camera.js), der erste mit genug Luft um jeden Punkt gewinnt, sonst der mit der meisten
  hin() {
    const o = this.ort, G = this.H.game, r = G.stage?.rig; if (!o || !r) return; const P = o.linie || [[o.x, o.z]], [mx, mz] = this.mitte(o), F = this.frei(), M = this.meide, v = r.view, W = innerWidth, H = innerHeight, C = cos(v.yaw), N = sin(v.yaw), LUFT = 84; let best = null, bl = -1e9;
    const V = []; for (const x of [0, 80, -80, 160, -160, 240, -240, 330]) for (const y of [0, -45, 45, -90, 80]) if (abs(x) < (F.right - F.left) * 0.3 && abs(y) < (F.bottom - F.top) * 0.3) V.push([x, y]); V.sort((a, b) => hypot(...a) - hypot(...b));
    for (let dist = kl(v.dist, 30, 46); dist < 80 && bl < LUFT; dist *= 1.1) {
      const p = r._pitch(dist, r.t.tilt), f = kl((dist - 12) / 48, 0, 1), px = H / 2 / tan((38 - 6 * f * f * (3 - 2 * f)) * PI / 360), k = dist / px;
      for (const [vx, vy] of V) {
        const a = (F.left + F.right) / 2 + vx - W / 2, b = (F.top + F.bottom) / 2 + vy - H / 2, x = mx + C * a * k + N * b * k / sin(p), z = mz - N * a * k + C * b * k / sin(p);
        const l = min(...P.map(([X, Z]) => { const dx = X - x, dz = Z - z, vo = N * dx + C * dz, t = dist + vo * cos(p), sx = W / 2 + (N * dz - C * dx) / t * px, sy = H / 2 - vo * sin(p) / t * px; return min(sx - F.left, F.right - sx, sy - F.top, F.bottom - sy, ...M.map(q => max(q.left - sx, sx - q.right, q.top - sy, sy - q.bottom))); }));
        if (l > bl) { bl = l; best = [x, z, dist]; if (l >= LUFT) break; }
      }
    } G.focus(best[0], best[1], { dist: best[2], secs: 0.8 });
  }
}
