// Gewachsene Mauern. Im Raster der Simulation ist jede Mauer ein Lineal oder eine Treppe aus Kacheln. Im Bild folgt jeder Mauerzug einer geglätteten Linie und zeigt seine Bauabschnitte.
//
// 1. Linie    faden(V) sammelt die Mauerzüge zwischen zwei festen Stellen (Turm, Tor, Abzweig, scharfe Ecke, freies Ende) und glättet sie: höchstens 0,45 neben dem Raster. An jeder Baufuge knickt die Flucht um bis zu 0,4, denn jeder Maurer setzte neu an.
// 2. Streifen Jeder Zug liegt in Gedanken noch einmal schnurgerade in einem kleinen eigenen Raster, außen = −z. Dort zeichnen walls.js, bresche-mauer.js, mauer-orden.js und mauer-holz.js wie immer.
//             Erst beim Schreiben jeder Ecke legt lege() sie auf die Linie. So passen Steinlagen, Schäden, Backstein und Palisaden ohne eigenen Mauerzeichner.
// 3. Orte     Wer an der Mauer steht, fragt dieselbe Abbildung: aufMauer() Figuren, Kessel, Feuerkörbe · davor() Leiter, Ebenhoch · anWand(), strahl() und flucht() Treffer · kachelBei() und krone() Mausklick · neben() Leute am Mauerfuß.
// 4. Bühne    ort(), liegt(), steht(), ereignis(): je eine Zeile in stage.js und buildings.js rückt Leute, Gerät, Kessel und Einschläge auf die gezeichnete Mauer.
// Bauabschnitte rechnet js/sim/mauerwuchs.js, Baufuge, Hurde und Strebepfeiler zeichnet mauer-beiwerk.js im selben Rahmen, also biegen sie sich mit.
//
// Die Simulation bleibt im Raster. Gefallene Kacheln bleiben Teil ihres Zugs: Eine Bresche verzieht den Rest nicht.
import { hash2 } from '../core/rng.js';
import { glatt } from '../sim/mauerwuchs.js';

const { hypot, min, max, floor, abs, sign } = Math, DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0], CONN = 0, INNER = 1, OUTER = 2, DOCK = 4, PLAIN = 5; // Richtungen und Kantenarten wie in walls.js
export const WUCHS = { glatt: 14, grenze: 0.45, knick: 0.44, hart: 4, eng: 0.1 }; // Glättungen, größter Versatz, davon höchstens an einer Baufuge, ab so vielen geraden Kacheln bleibt eine Ecke scharf, Versatz neben Graben und Haus
const VON = 64, WEITE = 260, REIHE = 2, REIHEN = 5; // Lage im gedachten Raster: erste Spalte, Streuung (sonst trüge jeder Zug denselben Efeu), Zeile der Mauer, Zahl der Zeilen
const PAAR = { 3: [0, 1], 5: [0, 2], 6: [1, 2], 9: [0, 3], 10: [1, 3], 12: [2, 3] }; // Bitmuster zweier Anschlüsse
const kl = (v, a, b) => (v < a ? a : v > b ? b : v), sm = t => { t = kl(t, 0, 1); return t * t * (3 - 2 * t); }, kante = (c, d) => (c >> (4 * (d & 3))) & 15;

// ---------- 1. Linie ----------
// Glättet die Punkte (x, z) an Ort und Stelle. fest[j]: bleibt liegen. raum(j) -> [innen, außen] erlaubter Versatz, außen = rechts der Laufrichtung. naht[j]: hier stößt ein neuer Bauabschnitt an. Ohne naht bleibt die Linie ohne Knicke
function glaette(x, z, fest, ring, raum, naht) {
  const m = x.length, n = m - 1, ox = x.slice(), oz = z.slice(), a = new Float64Array(m), b = new Float64Array(m), vor = j => (j ? j - 1 : ring ? n - 1 : 0), nach = j => (j < n ? j + 1 : ring ? 1 : n), G = WUCHS.grenze;
  const setz = (j, X, Z) => { const dx = X - ox[j], dz = Z - oz[j], l = hypot(dx, dz), k = l > G ? G / l : 1; a[j] = ox[j] + dx * k; b[j] = oz[j] + dz * k; }, fertig = () => { if (ring) { a[n] = a[0]; b[n] = b[0]; } x.set(a); z.set(b); };
  for (let s = 0; s < WUCHS.glatt; s++) { for (let j = 0; j < m; j++) { if (fest[j]) { a[j] = ox[j]; b[j] = oz[j]; continue; } const p = vor(j), q = nach(j); setz(j, x[j] * 0.5 + (x[p] + x[q]) * 0.25, z[j] * 0.5 + (z[p] + z[q]) * 0.25); } fertig(); }
  if (!naht) return; const w = fluchten(ox, oz, fest, ring, naht), T = tangenten(x, z, ring), eng = Array.from({ length: m }, (_, j) => raum(j)), frei = x.map((v, j) => G - 0.02 - hypot(v - ox[j], z[j] - oz[j])); // frei: So viel bleibt bis zum größten Versatz. Wo die geglättete Linie ihn schon braucht, knickt sie nicht noch dazu, sonst gäbe es Wellen
  for (let d = 1; d < 4; d++) for (let j = 0; j < m; j++) for (const q of [vor(j), nach(j)]) { if (d < 3) frei[j] = min(frei[j], frei[q] + 0.05); for (const s of [0, 1]) eng[j][s] = min(eng[j][s], eng[q][s] + 0.12); } // Engstellen kündigen sich an, sonst entsteht ein Zacken
  for (let j = 0; j < m; j++) {
    if (fest[j]) { a[j] = ox[j]; b[j] = oz[j]; continue; } const nx = T[j * 2 + 1], nz = -T[j * 2], v = kl(w[j], -max(0, frei[j]), max(0, frei[j])); let X = x[j] + nx * v, Z = z[j] + nz * v; const o = (X - ox[j]) * nx + (Z - oz[j]) * nz, e = kl(o, -eng[j][0], eng[j][1]) - o; setz(j, X + nx * e, Z + nz * e);
  } fertig();
}
// Flucht der Bauabschnitte: Versatz quer zur Linie, je Punkt. An einer Naht zählt ein Wert aus dem Ort, damit sie beim Weiterbauen stehen bleibt, dazwischen läuft die Mauer gerade. Zwischen zwei Türmen ohne Naht knickt sie leicht in der Mitte
function fluchten(ox, oz, fest, ring, naht) {
  const m = ox.length, n = m - 1, w = new Float64Array(m), P = [], L = 0.13, wert = j => { const X = Math.round(ox[j] * 2), Z = Math.round(oz[j] * 2); return (hash2(X, Z, 614) < 0.5 ? -1 : 1) * (0.6 + 0.4 * hash2(X, Z, 613)) * WUCHS.knick; }; // L: größte Neigung gegen den Zug, gut sieben Grad
  for (let j = 0; j < m; j++) { if (ring && j === n) break; if (fest[j]) { while (P.length && !P.at(-1)[2] && j - P.at(-1)[0] < 3) P.pop(); P.push([j, 0, 1]); } else if (naht[j] && (!P.length || j - P.at(-1)[0] > 2)) P.push([j, wert(j), 0]); } // dicht neben Turm oder Treppe und in kurzen Stücken knickt nichts
  if (!P.length) return w; if (ring) { while (P.length > 1 && !P.at(-1)[2] && P[0][0] + n - P.at(-1)[0] < 3) P.pop(); P.push([P[0][0] + n, P[0][1], P[0][2]]); } // rundherum: hinter der letzten Stelle kommt wieder die erste
  for (let k = P.length - 1; k > 0; k--) { const [p, , f] = P[k - 1], [q, , g] = P[k]; if (f && g && q - p > 4) P.splice(k, 0, [(p + q) >> 1, wert(((p + q) >> 1) % n) * 0.6, 0]); }
  for (const r of [1, -1]) for (let k = r > 0 ? 1 : P.length - 2; k >= 0 && k < P.length; k += r) { const A = P[k - r], B = P[k], d = abs(B[0] - A[0]) * L; if (!B[2]) B[1] = kl(B[1], A[1] - d, A[1] + d); }
  for (let k = 0; k + 1 < P.length; k++) { const [p, u] = P[k], [q, v] = P[k + 1]; for (let j = p; j <= q; j++) w[ring ? j % n : j] = u + (v - u) * (j - p) / (q - p); } if (ring) w[n] = w[0];
  { const t = w.slice(); for (let j = 0; j < m; j++) if (!fest[j]) w[j] = t[j] * 0.5 + (t[j ? j - 1 : ring ? n - 1 : 0] + t[j < n ? j + 1 : ring ? 1 : n]) * 0.25; } return w; // Knicke ein wenig verschliffen
}
function tangenten(x, z, ring) { const m = x.length, n = m - 1, T = new Float64Array(m * 2); for (let j = 0; j < m; j++) { const p = j ? j - 1 : ring ? n - 1 : 0, q = j < n ? j + 1 : ring ? 1 : n, dx = x[q] - x[p], dz = z[q] - z[p], l = hypot(dx, dz) || 1; T[j * 2] = dx / l; T[j * 2 + 1] = dz / l; } return T; }

// Bauvorschau: dieselbe Linie für einen Zug, den der Spieler gerade aufzieht (list: Kacheln der Reihe nach, jede berührt die nächste). -> [x, z, Drehung] je Kachel, null = gerade, dann reicht das Raster
export function vorschau(list) {
  const n = list.length; if (n < 3) return null; const x = new Float64Array(n + 1), z = new Float64Array(n + 1), d = q => [list[q + 1][0] - list[q][0], list[q + 1][1] - list[q][1]]; let ecke = false; for (let q = 0; q < n; q++) { const [a, b] = d(min(q, n - 2)), [e, f] = d(max(0, q - 1)); if (abs(a) + abs(b) !== 1) return null; if (a !== e || b !== f) ecke = true; x[q] = list[q][0] + 0.5 - e * 0.5; z[q] = list[q][1] + 0.5 - f * 0.5; if (q === n - 1) { x[n] = list[q][0] + 0.5 + a * 0.5; z[n] = list[q][1] + 0.5 + b * 0.5; } }
  if (!ecke) return null; const fest = new Uint8Array(n + 1); fest[0] = fest[n] = 1; glaette(x, z, fest, false, null); return list.map((_, q) => { let a = Math.atan2(z[q] - z[q + 1], x[q + 1] - x[q]); if (a <= -Math.PI / 2 + 1e-6) a += Math.PI; else if (a > Math.PI / 2 + 1e-6) a -= Math.PI; return [(x[q] + x[q + 1]) / 2, (z[q] + z[q + 1]) / 2, a]; });
}

// ---------- 2. Streifen ----------
// Was lehnte an einer gefallenen Mauerkachel? classify() fragt nur stehende; ohne das rutschte die Linie, sobald die Kachel vor einer Treppe fällt
function anlehnt(V, j, d) { const id = V.world.occ[j]; if (!id) return OUTER; if (V.docks.has(id)) return DOCK; const b = V.live.get(id)?.b; return b?.t === 'stairs' && (b.rot & 3) === d && abs(j % V.N + 0.5 - b.cx + DX[d] * 0.5) + abs(((j / V.N) | 0) + 0.5 - b.cz + DZ[d] * 0.5) < 0.2 ? PLAIN : OUTER; }
// T: Kacheln des Zugs [Weltkachel, Richtung zurück, Richtung weiter], außen liegt rechts der Laufrichtung. erste = Spalte der ersten Kachel im gedachten Raster
class Streifen {
  constructor(V, T, ring, erste, kenn) {
    const n = T.length, m = n + 1, N = V.N, w = V.world; Object.assign(this, { V, T, ring, erste, kenn, n, ox: new Float64Array(m), oz: new Float64Array(m), fest: new Uint8Array(m), stand: -1 });
    const mitte = (j, i, d) => { this.ox[j] = i % N + 0.5 + DX[d] * 0.5; this.oz[j] = ((i / N) | 0) + 0.5 + DZ[d] * 0.5; }; mitte(0, T[0][0], T[0][1]); T.forEach(([i, , b], q) => mitte(q + 1, i, b)); if (!ring) this.fest[0] = this.fest[n] = 1;
    // Je Kachel: Kantenart außen und innen, was davor und dahinter steht, Ecke oder gerade. Treppe, Ausguck und ein gestreifter Turm halten den Zug im Raster fest
    this.art = T.map(([i, a, b], q) => {
      const tx = this.ox[q + 1] - this.ox[q], tz = this.oz[q + 1] - this.oz[q], r = { au: OUTER, inn: INNER, nau: -1, nin: -1, ecke: (a + 2 & 3) !== b, treppe: 0 };
      for (let d = 0; d < 4; d++) if (d !== a && d !== b) { const j = i + DX[d] + DZ[d] * N, k = w.wk[i] ? kante(V.cls[i], d) : anlehnt(V, j, d), halt = k === PLAIN || k === DOCK; if (halt) this.fest[q] = this.fest[q + 1] = 1; if (k === PLAIN) r.treppe |= 1 << d; if (DX[d] * tz - DZ[d] * tx > 0) { if (r.nau < 0 || w.moat[j]) r.nau = j; if (halt) r.au = PLAIN; } else { if (r.nin < 0 || w.occ[j]) r.nin = j; if (halt) r.inn = PLAIN; } } return r;
    });
    if (ring) this.fest[0] = this.fest[n] = this.fest[0] | this.fest[n]; const herr = T.find(([i]) => w.wown[i] >= 0); this.teile(glatt(herr && w.pl?.[w.wown[herr[0]]]?.bauweise)); // gefallene Kacheln haben keinen Herrn mehr
    const voll = j => j >= 0 && (w.moat[j] === 2 || w.occ[j] || V.bar[j]), je = q => (q < 0 ? (ring ? n - 1 : 0) : q >= n ? (ring ? 0 : n - 1) : q); this.x = this.ox.slice(); this.z = this.oz.slice();
    glaette(this.x, this.z, this.fest, ring, j => { const A = this.art[je(j - 1)], B = this.art[je(j)], f = (p, q) => (voll(p) || voll(q) ? WUCHS.eng : WUCHS.grenze); return [f(A.nin, B.nin), f(A.nau, B.nau)]; }, this.naht);
    const t = tangenten(this.x, this.z, ring); this.nx = new Float64Array(m); this.nz = new Float64Array(m); for (let j = 0; j < m; j++) { let a = t[j * 2], b = t[j * 2 + 1]; if (!ring && (j === 0 || j === n)) { const d = j ? T[n - 1][2] : T[0][1] + 2 & 3; a = DX[d]; b = DZ[d]; } this.nx[j] = b; this.nz[j] = -a; } // an den Enden rechtwinklig zum Turm
    this.ansicht();
  }
  // Bauabschnitte des Zugs. Wo eine Schräge eine Feldecke streift, bleiben Stücke von ein, zwei Kacheln: Sie sehen aus wie ihr Nachbar. stell[q] = Kachel, deren Abschnitt hier gilt, frei[q] = ohne Hurde, weil am selben Stück eine Treppe außen lehnt
  teile(ruhig) {
    const { V, T, n, ring, art } = this, nr = T.map(([i]) => V.abschnitt(i).nr), stell = this.stell = T.map(([i]) => i), frei = this.frei = new Uint8Array(n); this.naht = null;
    for (let p = 0, q; p < n; p = q) { for (q = p + 1; q < n && nr[q] === nr[p]; ) q++; if (q - p < 3 && (p || q < n)) for (let k = p; k < q; k++) stell[k] = p ? stell[p - 1] : T[q][0]; } const N = stell.map(i => V.abschnitt(i).nr);
    for (let p = 0, q; p < n; p = q) { for (q = p + 1; q < n && N[q] === N[p]; ) q++; if (art.some((A, k) => k >= p && k < q && A.treppe && A.au === PLAIN)) frei.fill(1, p, q); }
    if (ruhig) return; this.naht = new Uint8Array(n + 1); for (let q = 1; q < n; q++) if (N[q] !== N[q - 1]) this.naht[q] = 1; if (ring && N[0] !== N[n - 1]) this.naht[0] = this.naht[n] = 1;
  }
  teil(q) { return this.V.abschnitt(this.stell[q]); }
  // Das gedachte Raster: eine Ansicht wie WallView, nur mit den Kacheln dieses Zugs in Zeile REIHE. Alles, was über eine Kachelnummer fragt, wird hier übersetzt
  ansicht() {
    const { V, T, n, erste, ring } = this, N = this.N = erste + n + 4, M = N * REIHEN, W = this.W = Object.create(V.world), Q = this.sicht = Object.create(V), P = [0, 0, 0, 0], v0 = REIHE * N + erste, ende = d => (d ? T[n - 1] : T[0]), jenseits = (i, d) => i + DX[d] + DZ[d] * V.N;
    for (const [k, A] of [['wk', Uint8Array], ['moat', Uint8Array], ['pitch', Uint8Array], ['whp', Uint16Array], ['wown', Int8Array], ['top', Float32Array], ['occ', Int32Array]]) W[k] = new A(M); W.N = N; W._sn = 0; // _sn 0: Schutthöhen fragt hier niemand über Kachelnummern ab
    Q.N = N; Q.world = W; Q.cls = new Uint16Array(M); Q.dia = new Uint16Array(M); Q.fallen = new Uint8Array(M); Q.bar = new Uint8Array(M); Q.linie = null; Q.ground = (x, z) => { this.lege(x, z, P); return V.ground(P[0], P[1]); }; Q.hc = Q.ground;
    this.rand = ring ? [[v0 - 1, T[n - 1][0]], [v0 + n, T[0][0]]] : [[v0 - 1, jenseits(T[0][0], T[0][1])], [v0 + n, jenseits(T[n - 1][0], T[n - 1][2])]]; // Nachbarn vor dem ersten und hinter dem letzten Stück, damit Zinnen und Schäden über die Grenze hinweg stimmen
    const echt = v => T[v - v0]?.[0] ?? this.rand.find(r => r[0] === v)?.[1] ?? -1; Q.notschanze = v => V.notschanze(echt(v)); Q.imBau = v => V.imBau(echt(v)); Q.verbaut = v => V.verbaut(echt(v)); Q.schuttum = v => V.schuttum(echt(v)); Q.schanzen = { set: (v, s) => V.schanzen.set(echt(v), s) }; const platz = v => { const q = v - v0; return ring && q >= -1 && q <= n ? (q + n) % n : q; }; Q.abschnitt = v => (T[platz(v)] ? this.teil(platz(v)) : V.abschnitt(echt(v))); Q.ohneHurde = v => this.frei[platz(v)] === 1; Q.offen = v => V.offen(echt(v));
    const turm = ([i, a, b], e) => { const d = e ? b : a, D = V.dockAt(i % V.N + DX[d], ((i / V.N) | 0) + DZ[d]); return D ? Object.create(D, { ext: { value: () => D.ext(i % V.N, (i / V.N) | 0, d) } }) : null; }, A = ring ? null : turm(ende(0), 0), B = ring ? null : turm(ende(1), 1); this.eck = []; Q.dockAt = (x, z) => (z === REIHE ? (x === erste - 1 ? A : x === erste + n ? B : null) : this.eck.find(q => q[0] === z * N + x)?.[2] || null);
    const cls = (v, a, b, c, d) => { Q.cls[v] = a | b << 4 | c << 8 | d << 12; }; T.forEach(([i, a, b], q) => cls(v0 + q, this.art[q].inn, kante(V.cls[i], b), this.art[q].au, kante(V.cls[i], a)));
    this.rand.forEach(([v, j], e) => { if (ring) { Q.cls[v] = Q.cls[e ? v0 : v0 + n - 1]; return; } const k = e ? n : 0, au = [0, 1, 2, 3].reduce((m, d) => (DX[d] * this.nx[k] + DZ[d] * this.nz[k] > DX[m] * this.nx[k] + DZ[m] * this.nz[k] ? d : m), 0), l = e ? T[n - 1][2] : T[0][1], c = V.cls[j]; cls(v, kante(c, au + 2), e ? kante(c, l) : CONN, kante(c, au), e ? CONN : kante(c, l));
      for (const [u, d] of [[v - N, au], [v + N, au + 2 & 3]]) { const i = jenseits(j, d), t = jenseits(e ? T[n - 1][0] : T[0][0], d), D = V.dockAt(i % V.N, (i / V.N) | 0); this.eck.push([u, i, D && Object.create(D, { ext: { value: () => D.ext(t % V.N, (t / V.N) | 0, l) } })]); } }); // schräg gegenüber: schließt dort eine Mauer an, treffen sich die Fluchten in der Ecke
    this.randCls = this.rand.map(([v]) => Q.cls[v]);
  }
  // Zustand der echten Kacheln übernehmen: Haltbarkeit, Höhe, gefallen, Nachbarn. nr = laufende Nummer des Umbaus
  lade(nr) {
    if (this.stand === nr) return this; this.stand = nr; const { V, W, N, erste, art } = this, w = V.world, Q = this.sicht, nimm = (v, i) => { W.wk[v] = w.wk[i]; W.whp[v] = w.whp[i]; W.top[v] = w.top[i]; W.wown[v] = w.wown[i]; W.occ[v] = w.occ[i]; Q.fallen[v] = V.fallen[i]; };
    this.T.forEach(([i], q) => { const v = REIHE * N + erste + q, { nau, nin } = art[q]; nimm(v, i); for (const [u, j] of [[v - N, nau], [v + N, nin]]) { W.moat[u] = j >= 0 ? w.moat[j] : 0; W.occ[u] = j >= 0 ? w.occ[j] : 0; } }); for (const [v, i] of this.eck) nimm(v, i); this.rand.forEach(([v, i], e) => { nimm(v, i); if (!this.ring) Q.cls[v] = w.wk[i] > 1 && !V.linie.has(i) && (V.stage(i) || V.stage(this.T[e ? this.n - 1 : 0][0])) ? 0 : this.randCls[e]; }); return this; // 0: siehe grenze()
  }
  // Punkt im gedachten Raster -> Welt. R = [x, z, Richtung nach außen x, z]
  lege(x, z, R) {
    const { n, nx, nz } = this, s = x - this.erste, o = REIHE + 0.5 - z; let c = floor(s), f = s - c; if (this.ring) c = ((c % n) + n) % n; else { c = kl(c, 0, n - 1); f = s - c; } // vor und hinter dem Zug geht es geradeaus weiter, in den Turm hinein
    // Keep split courses on the same straight edge as the unsplit wall face.
    // Normalize only the returned direction, never the offset of a partial course.
    const g = kl(f, 0, 1), ax = this.x[c], az = this.z[c], ux = nx[c] + (nx[c + 1] - nx[c]) * g, uz = nz[c] + (nz[c + 1] - nz[c]) * g, l = 1 / (hypot(ux, uz) || 1);
    R[0] = ax + (this.x[c + 1] - ax) * g - uz * (f - g) + ux * o; R[1] = az + (this.z[c + 1] - az) * g + ux * (f - g) + uz * o; R[2] = ux * l; R[3] = uz * l;
  }
  // Beyond the intersection of two consecutive cross sections a rubble apron folds inside out.
  clearance(column) {
    const j = column - this.erste, { x, z, nx, nz } = this, turn = nx[j + 1] * nz[j] - nz[j + 1] * nx[j];
    if (turn <= 0) return Infinity;
    const dx = x[j + 1] - x[j], dz = z[j + 1] - z[j];
    return min(dz * nx[j] - dx * nz[j], dz * nx[j + 1] - dx * nz[j + 1]) / turn;
  }
}

// Alle Mauerzüge der Karte: Map Weltkachel -> Platz { S: Streifen, q: Nummer im Zug, x, z, i: Lage im gedachten Raster }. Züge, an denen sich nichts geändert hat, werden übernommen
export function faden(V) {
  const { N, bar, cls, world: w, fallen } = V, alt = V.linie, out = new Map(), O = [N, 1, -N, -1], M = V.nahe ||= new Uint8Array(N * N), nr = V.platz ||= new Int16Array(N * N); M.fill(0); if (V.opts.raster) { if (alt) for (const i of alt.keys()) V.eine(i); return out; }
  const turm = j => w.occ[j] && V.docks.has(w.occ[j]), lauf = (i, d) => { let n = 0; for (let j = i + O[d]; n < WUCHS.hart && bar[j]; j += O[d]) n++; return n; };
  const verb = i => { let m = 0, n = 0, t = 0; for (let d = 0; d < 4; d++) if (bar[i + O[d]]) { m |= 1 << d; n++; if (turm(i + O[d])) t |= 1 << d; } return n === 2 ? m : n === 1 ? m | (m << 2 & 15) | m >> 2 : n === 3 && t && !(t & t - 1) ? m & ~t : 0; }; // zwei Anschlüsse. Ein freies Ende bekommt ein gedachtes Gegenstück, ein nur gestreifter Turm zählt nicht
  const K = new Map(); for (let i = 0; i < N * N; i++) {
    if (!w.wk[i] && !(fallen[i] && !w.occ[i])) continue; const x = i % N, z = (i / N) | 0, p = x > 1 && z > 1 && x < N - 2 && z < N - 2 && PAAR[verb(i)]; if (!p) continue; const [a, b] = p;
    if ((a + 2 & 3) !== b && (bar[i + O[a] + O[b]] || (lauf(i, a) >= WUCHS.hart && lauf(i, b) >= WUCHS.hart))) continue; K.set(i, p); // dicke Mauern und scharfe Ecken bleiben im Raster
  }
  const geh = (start, d) => { const L = []; let i = start, e = d; for (;;) { const j = i + O[e], p = K.get(j), r = e + 2 & 3; if (j === start) return { L, ring: true }; if (!p || L.length > 900 || (p[0] !== r && p[1] !== r)) return { L, ring: false }; const f = p[0] === r ? p[1] : p[0]; L.push([j, r, f]); i = j; e = f; } }, seen = new Set();
  for (const [s, [d0, d1]] of K) {
    if (seen.has(s)) continue; const h = geh(s, d1), ring = h.ring; let T = [[s, d0, d1], ...h.L]; if (!ring) T = [...geh(s, d0).L.reverse().map(([j, a, b]) => [j, b, a]), ...T]; for (const [j] of T) seen.add(j); const n = T.length; if (n < 3 && (n < 2 || (T[0][1] + 2 & 3) === T[n - 1][2] !== T.some(([, a, b]) => (a + 2 & 3) !== b))) continue; // kurze Geraden und einzelne Ecken sind im Raster schon richtig, zwei Stufen einer Schräge nicht
    let r = 0; for (const [j, a, b] of T) { const tx = DX[b] - DX[a], tz = DZ[b] - DZ[a]; for (let d = 0; d < 4; d++) if (d !== a && d !== b) { const k = kante(cls[j], d), v = sign(DX[d] * tz - DZ[d] * tx); r += k === OUTER ? v : k === INNER ? -v : 0; } } if (r < 0) T = T.reverse().map(([j, a, b]) => [j, b, a]); // außen gehört rechts der Laufrichtung hin
    let e = 0; for (let q = 0; q < n && !e; q++) if (nr[T[q][0]]) e = nr[T[q][0]] - q; if (e < 3 || e > VON + 2 * WEITE) e = VON + floor(hash2(T[0][0] % N, (T[0][0] / N) | 0, 641) * WEITE); // Steine und Efeu behalten ihren Platz, wenn weitergebaut wird
    let k1 = n * 2 + (ring ? 1 : 0), k2 = e; const misch = v => { k1 = Math.imul(k1 ^ v, 0x9e3779b1) ^ k1 >>> 15; k2 = Math.imul(k2 + v | 0, 0x85ebca6b) ^ k2 >>> 13; }; for (const [j, a, b] of T) { misch(j); misch(a * 4 + b); for (let d = 0; d < 4; d++) { const g = j + O[d]; misch(w.occ[g] * 8 + (w.moat[g] === 2 ? 4 : 0) + (bar[g] ? 1 : 0)); } misch(cls[j]); } if (!ring) { misch(cls[T[0][0] + O[T[0][1]]]); misch(cls[T[n - 1][0] + O[T[n - 1][2]]]); }
    const kenn = k1 + ':' + k2, o = alt?.get(T[0][0])?.S, S = o && o.kenn === kenn ? o : new Streifen(V, T, ring, e, kenn); T.forEach(([j], q) => { nr[j] = e + q; out.set(j, { S, q, x: e + q, z: REIHE, i: REIHE * S.N + e + q }); });
  }
  // Nur Kacheln neu zeichnen, deren Stück der Linie sich bewegt hat, samt den Nachbarn im Zug (Zinnen greifen über die Grenze)
  const nah = (p, q) => abs(p - q) < 1e-7, gleich = (S, j, U, k) => nah(S.x[j], U.x[k]) && nah(S.z[j], U.z[k]) && nah(S.nx[j], U.nx[k]) && nah(S.nz[j], U.nz[k]);
  for (const [i, f] of out) { const o = alt?.get(i), S = f.S, U = o?.S; for (let c = -1; c < 2; c++) for (let a = -1; a < 2; a++) M[i + a + c * N] = 1; if (!o) { V.touch(i % N, (i / N) | 0); continue; } if (S === U && o.q === f.q) continue; if (o.x !== f.x || S.stell[f.q] !== U.stell[o.q] || S.frei[f.q] !== U.frei[o.q] || !gleich(S, f.q, U, o.q) || !gleich(S, f.q + 1, U, o.q + 1) || S.sicht.cls[f.i] !== U.sicht.cls[o.i]) for (const q of [f.q - 1, f.q, f.q + 1]) { const t = S.T[S.ring ? (q + S.n) % S.n : q]; if (t) V.eine(t[0]); } }
  if (alt) for (const i of alt.keys()) if (!out.has(i)) V.touch(i % N, (i / N) | 0); return out;
}

// A diagonal that lost its only matching step to a curved strip now meets
// a square end. Its other neighbour must use the same corner for the joint.
function squareEnd(V, i) {
  const d = (V.dia[i] & 7) - 1;
  if (d < 0 || V.world.wk[i] < 2) return false;
  const e = (d + 1) & 3, a = i + DX[d] + DZ[d] * V.N, b = i + DX[e] + DZ[e] * V.N;
  const opposite = ((d + 2) & 3) + 1;
  if (!(V.typ[a] === opposite && V.linie.has(a)) && !(V.typ[b] === opposite && V.linie.has(b))) return false;
  return (V.dia[a] & 7) !== opposite && (V.dia[b] & 7) !== opposite;
}
// Rasterkachel (scharfe Ecke, Abzweig, dicke Mauer) neben einem Zug: Schäden werden aus Kachelkoordinaten gewürfelt, und die sind im gedachten Raster andere. Damit an der Grenze kein Loch klafft,
// gilt der beschädigte Nachbar dort als fremd: Beide Seiten lassen dann einen schmalen Rand heil. Rückgabe: die Ansicht für diese Kachel
export function grenze(V, i) {
  if (!V.nahe[i] || !(V.world.wk[i] > 1)) return V;
  const st = V.stage(i);
  let Q = null;
  for (const o of [0, 1, -1, V.N, -V.N]) {
    const j = i + o;
    if (squareEnd(V, j)) {
      Q ||= Object.create(V);
      if (Q.dia === V.dia) Q.dia = V.dia.slice();
      Q.dia[j] = 0;
    }
    if (!o || !V.linie.has(j) || !(V.world.wk[j] > 1) || !(st || V.stage(j))) continue;
    Q ||= Object.create(V);
    if (Q.cls === V.cls) Q.cls = V.cls.slice();
    Q.cls[j] = 0;
  }
  return Q || V;
}

// ---------- 3. Orte an der Mauer ----------
// Ort: [s längs 0..1, o quer (+ nach außen, 0 = Mitte des Gangs)] eines Rasterpunkts auf der Kachel des Platzes f. Wer im Raster von Kantenmitte über die Kachelmitte zu Kantenmitte geht, läuft genau auf o = 0
const O2 = [0, 0], R4 = [0, 0, 0, 0], ab = (d, u, v) => (d === 0 ? 1 - v : d === 1 ? 1 - u : d === 2 ? v : u); // Abstand von der Kante d
function ortIn(f, x, z) {
  const { S, q } = f, [i, a, b] = S.T[q], N = S.V.N, u = x - i % N, v = z - ((i / N) | 0), p = ab(a, u, v); if (!S.art[q].ecke) { O2[0] = p; O2[1] = (u - 0.5) * DZ[b] - (v - 0.5) * DX[b]; return O2; }
  const e = ab(b, u, v), r = max(p, e, 1e-6); O2[0] = p <= e ? 0.5 * p / r : 1 - 0.5 * e / r; O2[1] = (r - 0.5) * (S.art[q].nau >= 0 ? 1 : -1); return O2;
}
// Umkehrung: Rasterpunkt [x, z] zu einem Ort im Zug
function rasterZu(f, s, o, R) {
  const { S, q } = f, [i, a, b] = S.T[q], N = S.V.N; let p = kl(s, 0.01, 0.99), e; if (S.art[q].ecke) { const r = kl(0.5 + (S.art[q].nau >= 0 ? o : -o), 0.05, 0.97); if (p <= 0.5) { e = r; p = 2 * p * r; } else { e = 2 * (1 - p) * r; p = r; } } const X = i % N + 0.5, Z = ((i / N) | 0) + 0.5;
  if (e === undefined) { const k = kl(o, -0.48, 0.48); R[0] = X + DX[b] * (p - 0.5) + DZ[b] * k; R[1] = Z + DZ[b] * (p - 0.5) - DX[b] * k; } else { R[0] = X + DX[a] * (0.5 - p) + DX[b] * (0.5 - e); R[1] = Z + DZ[a] * (0.5 - p) + DZ[b] * (0.5 - e); } return R;
}
const GANG = [-0.4, 0.17]; // so weit reicht der Gang: Hofkante und Brustwehr
// Wo steht im Bild, wer im Raster auf (x, z) der Mauerkrone steht? R = [x, z, nach außen x, z]. false = dort ist Raster gleich Bild
export function aufMauer(V, x, z, R = R4) {
  const i = floor(z) * V.N + floor(x), f = V.linie?.get(i); if (!f || !(V.world.wk[i] > 1)) return false; const { S, q } = f, A = S.art[q], [s, o] = ortIn(f, x, z); S.lege(S.erste + q + s, REIHE + 0.5 - kl(o, A.inn === PLAIN ? -0.5 : GANG[0], A.au === PLAIN ? 0.5 : GANG[1]), R);
  if (A.treppe) for (let d = 0; d < 4; d++) if (A.treppe & 1 << d) { const k = sm(ab(d, x - floor(x), z - floor(z)) / 0.45); R[0] = x + (R[0] - x) * k; R[1] = z + (R[1] - z) * k; } return true; // von der Treppe herauf gleitet man auf die Linie
}
// Punkt vor der Mauerkachel (tx, tz) auf der Seite der Bodenkachel (gx, gz), abstand ab der Mauerkante: Leiterfuß, Ebenhoch, Widder. R = [x, z, von der Mauer weg x, z]. Gilt auch ohne Linie
export function davor(V, tx, tz, gx, gz, abstand, R = R4) {
  const nx = sign(gx - tx), nz = nx ? 0 : sign(gz - tz), f = V.linie?.get(tz * V.N + tx); if (!f) { R[0] = tx + 0.5 + nx * (0.5 + abstand); R[1] = tz + 0.5 + nz * (0.5 + abstand); R[2] = nx; R[3] = nz; return R; }
  const [s, o] = ortIn(f, tx + 0.5 + nx * 0.499, tz + 0.5 + nz * 0.499), v = o < 0 ? -1 : 1; f.S.lege(f.S.erste + f.q + s, REIHE + 0.5 - v * (0.5 + abstand), R); R[2] *= v; R[3] *= v; return R;
}
// Punkt an oder knapp vor der Mauerflucht des Rasters -> gezeichnete Flucht (Einschläge, Splitter)
export function anWand(V, x, z, R = R4) {
  const N = V.N, X = floor(x), Z = floor(z); if (!V.nahe?.[Z * N + X]) return false; let f = V.linie.get(Z * N + X), bd = 0.3; if (!f || !V.world.wk[Z * N + X]) { f = null; for (let d = 0; d < 4; d++) { const g = V.linie.get((Z + DZ[d]) * N + X + DX[d]), e = ab(d, x - X, z - Z); if (g && e < bd && V.world.wk[(Z + DZ[d]) * N + X + DX[d]]) { bd = e; f = g; } } } if (!f) return false;
  const [s, o] = ortIn(f, x, z); f.S.lege(f.S.erste + f.q + kl(s, 0, 1), REIHE + 0.5 - o, R); return true;
}
// Geschoss von a nach b gegen das gezeichnete Mauerstück der Kachel i, T = Oberkante, h = halbe Dicke. undefined = dort ist Raster gleich Bild, null = vorbei, sonst
// { t: Anteil der Strecke, n: Fläche [x, y, z], v: 1 Angriffsseite, -1 Hofseite, 0 Krone oder Stirn, rund: Krümmung der Fläche, nach außen gewölbt positiv }
export function strahl(V, i, ax, ay, az, bx, by, bz, T, h = 0.4) {
  const f = V.linie?.get(i); if (!f) return undefined; const { S, q } = f, { x, z, nx, nz } = S, p = q + 1, dx = bx - ax, dy = by - ay, dz = bz - az, wand = v => { const X = x[q] + nx[q] * h * v, Z = z[q] + nz[q] * h * v, a = x[p] + nx[p] * h * v - X, b = z[p] + nz[p] * h * v - Z, l = v / (hypot(a, b) || 1); return [b * l, 0, -a * l, X, 0, Z, v]; }; let t0 = -1e9, t1 = 1, F = null;
  for (const E of [wand(1), wand(-1), [nz[q], 0, -nx[q], x[q], 0, z[q], 0], [-nz[p], 0, nx[p], x[p], 0, z[p], 0], [0, 1, 0, 0, T, 0, 0]]) { const e = E[0] * (ax - E[3]) + E[1] * (ay - E[4]) + E[2] * (az - E[5]), g = E[0] * dx + E[1] * dy + E[2] * dz; if (abs(g) < 1e-9) { if (e > 0) return null; continue; } const u = -e / g; if (g > 0) t1 = min(t1, u); else if (u > t0) { t0 = u; F = E; } }
  if (t0 > t1 || !F) return null; if (t0 < 0) { t0 = 0; F = wand(dx * nx[q] + dz * nz[q] < 0 ? 1 : -1); } const u = max(0, q - 1), o = min(S.n, p + 1), l = hypot(x[o] - x[u], z[o] - z[u]) || 1; return { t: t0, n: [F[0], F[1], F[2]], v: F[6], rund: kl(F[6] * ((nx[o] - nx[u]) * (x[o] - x[u]) + (nz[o] - nz[u]) * (z[o] - z[u])) / (l * l), -0.5, 0.5) };
}
// Wie weit läuft die Fläche v (1 Angriffsseite, -1 Hofseite) der Kachel i vom Punkt (x, z) aus weiter? gut(j): Kachel j gehört noch dazu. -> [entgegen, entlang] der Achse (n.z, -n.x), für Risse. undefined wie oben
export function flucht(V, i, x, z, v, gut) {
  const f = V.linie?.get(i); if (!f) return undefined; const { S, q } = f, n = S.n, a = k => S.x[k + 1] - S.x[k], b = k => S.z[k + 1] - S.z[k], lang = k => hypot(a(k), b(k)), s = kl(((x - S.x[q]) * a(q) + (z - S.z[q]) * b(q)) / lang(q), 0, lang(q));
  const geh = r => { let d = r > 0 ? lang(q) - s : s; for (let k = q + r, c = 0; c < 3; c++, k += r) { const j = S.ring ? (k + n) % n : k, A = S.art[j]; if (!A || (v > 0 ? A.au !== OUTER : A.inn !== INNER) || !gut(S.T[j][0])) break; d += lang(j); } return d; }; return v > 0 ? [geh(1), geh(-1)] : [geh(-1), geh(1)];
}
// Liegt der Weltpunkt im gezeichneten Mauerstück f (halbe Dicke h)? O2 = Ort darin
function drin(f, x, z, h) {
  const { S, q } = f, ax = S.x[q], az = S.z[q], dx = S.x[q + 1] - ax, dz = S.z[q + 1] - az, px = x - ax, pz = z - az; if (px * -S.nz[q] + pz * S.nx[q] < 0 || (x - S.x[q + 1]) * -S.nz[q + 1] + (z - S.z[q + 1]) * S.nx[q + 1] > 0) return false;
  const s = kl((px * dx + pz * dz) / (dx * dx + dz * dz || 1), 0, 1), ux = S.nx[q] + (S.nx[q + 1] - S.nx[q]) * s, uz = S.nz[q] + (S.nz[q + 1] - S.nz[q]) * s, o = ((px - dx * s) * ux + (pz - dz * s) * uz) / (hypot(ux, uz) || 1); O2[0] = s; O2[1] = o; return abs(o) <= h;
}
// Welche Mauerkachel ist an diesem Weltpunkt gezeichnet? -1 = keine. R = derselbe Punkt im Raster, so wie ihn Bauvorschau und Befehle brauchen
export function kachelBei(V, x, z, R = R4) {
  const N = V.N, X = floor(x), Z = floor(z), i = Z * N + X, w = V.world; if (X < 0 || Z < 0 || X >= N || Z >= N) return -1; if (V.nahe?.[i]) for (const o of [0, 1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) { const f = V.linie.get(i + o); if (f && w.wk[i + o] && drin(f, x, z, 0.46)) { rasterZu(f, O2[0], O2[1], R); return i + o; } }
  if (!w.wk[i] || V.linie?.has(i)) return -1; R[0] = x; R[1] = z; return i;
}
// Mausstrahl von o in Richtung d, der dicht über oder an der Kachel i angekommen ist: Gemeint ist die Kachel, deren Krone er trifft. Auf Schrägen schwebt er vorher über der Nachbarkachel. Trifft er keine Krone, war es die Wand, dann bleibt es bei i. R wie bei kachelBei, wird nur bei einem anderen Fund umgeschrieben
const K4 = [0, 0, 0, 0];
export function krone(V, o, d, i, R) {
  const { top } = V.world; for (let n = 0; n < 3 && d.y < -1e-6; n++) { const s = (top[i] - o.y) / d.y, j = kachelBei(V, o.x + d.x * s, o.z + d.z * s, K4); if (j < 0) break; for (let k = 0; k < 4; k++) R[k] = K4[k]; if (j === i) break; i = j; } return i;
}
// Leute am Boden dicht an der Mauer: Steckten sie im gezeichneten Stein, rücken sie davor
export function neben(V, x, z, R = R4, luft = 0.16) {
  const N = V.N, i = floor(z) * N + floor(x); if (!V.nahe?.[i] || V.world.occ[i]) return false; for (const o of [0, 1, -1, N, -N]) { const f = V.linie.get(i + o); if (!f || !V.world.wk[i + o] || !drin(f, x, z, 0.42 + luft)) continue; const v = O2[1] < 0 ? -1 : 1; f.S.lege(f.S.erste + f.q + O2[0], REIHE + 0.5 - v * (0.42 + luft), R); return true; } return false;
}

// ---------- 4. Für die Bühne: Leute, Gerät, Ereignisse ----------
const PI = Math.PI, E4 = [0, 0, 0, 0], weich = sm, dreh = a => { a %= 2 * PI; return a > PI ? a - 2 * PI : a < -PI ? a + 2 * PI : a; };
// Wo steht einer im Bild? x, z = sein Ort in der Simulation, zwischen zwei Takten gemittelt. P = [x, z, Blick]; false = genau dort, wo ihn die Simulation hat
export function ort(V, u, x, z, P) {
  if (!V.linie?.size) return false; const w = V.world, N = w.N, o = u.o, L = V.linie, vor = (i, gx, gz) => { const tx = i % N, tz = (i / N) | 0; davor(V, tx, tz, gx, gz, 0.5, P); P[2] = Math.atan2(-P[2], -P[3]) - Math.atan2(tx - gx, tz - gz); P[0] -= gx + 0.5; P[1] -= gz + 0.5; }; // Versatz und Drehung des Platzes (gx, gz) vor der Mauerkachel i
  if (u.lk === 2 && u.path) { // auf der Leiter: unten steht sie vor der gezeichneten Mauer, oben endet sie auf deren Krone
    const S = N * N, n = u.path[u.pi], auf = n >= S, t = (auf ? n : u.ls) % S, g = auf ? u.ls : n; if (!L.has(t)) return false; const f = kl(1 - hypot(u.tx - x, u.tz - z) / (u.sl || 1), 0, 1), h = auf ? f : 1 - f, tx = t % N + 0.5, tz = ((t / N) | 0) + 0.5; vor(t, g % N, (g / N) | 0); const k = (1 - h) * weich(h / 0.15), a = P[0] * k, b = P[1] * k, r = P[2]; aufMauer(V, tx, tz, P); P[0] = x + a + (P[0] - tx) * h; P[1] = z + b + (P[1] - tz) * h; P[2] = u.yaw + dreh(r); return true;
  }
  const i = u.dock ? u.dock.i : o && (o.k === 'dock' || o.k === 'wall') && o.i >= 0 ? o.i : -1; if (i >= 0 && !u.up && L.has(i)) { // Ebenhoch, Widder und Äxte rücken mit der Mauer, an der sie arbeiten
    const tx = i % N, tz = (i / N) | 0, g = u.dock ? w.idx(u.x, u.z) : o.k === 'dock' && o.g >= 0 ? o.g : -1, dx = x - tx - 0.5, dz = z - tz - 0.5, quer = abs(dx) > abs(dz), gx = g >= 0 ? g % N : tx + (quer ? sign(dx) : 0), gz = g >= 0 ? (g / N) | 0 : tz + (quer ? 0 : sign(dz)), k = 1 - weich(g >= 0 ? hypot(x - gx - 0.5, z - gz - 0.5) / 3 : hypot(dx, dz) - 1);
    if (k > 0.001 && abs(gx - tx) + abs(gz - tz) === 1) { vor(i, gx, gz); P[0] = x + P[0] * k; P[1] = z + P[1] * k; P[2] = u.yaw + dreh(P[2]) * k; return true; }
  }
  if (!V.nahe[w.idx(x, z)]) return false; if (!u.up) { if (!neben(V, x, z, P)) return false; P[2] = u.yaw; return true; }
  let yaw = u.yaw; if (u.path && abs(u.x - u.ox) + abs(u.z - u.oz) > 0.02 && aufMauer(V, u.ox, u.oz, P)) { const a = P[0], b = P[1]; if (aufMauer(V, u.x, u.z, P) && hypot(P[0] - a, P[1] - b) > 0.01) yaw = Math.atan2(P[0] - a, P[1] - b); } if (!aufMauer(V, x, z, P)) return false; P[2] = yaw; return true; // wer geht, schaut die Mauer entlang statt im Zickzack der Kacheln
}
// Gefallene auf der Krone liegen längs des Gangs. P = [x, z, Lage] wird umgeschrieben, k = wie weit der Sturz ist (0..1)
export function liegt(V, P, k) { const a = P[2]; if (!aufMauer(V, P[0], P[1], P)) { P[2] = a; return; } const q = dreh(Math.atan2(-P[3], P[2]) - a); P[2] = a + (abs(q) > PI / 2 ? q - sign(q) * PI : q) * k; }
// Kessel und Feuerkörbe stehen auf der gezeichneten Mauer, nicht auf ihrer Kachel: Stellvertreter mit verschobener Mitte. rec: gemerkte Lagen der BuildingView, sie werden neu gerechnet, wenn sich die Linie bewegt
export function steht(V, b, rec) {
  if (!b.att || b.tw) return b; if (!aufMauer(V, b.cx, b.cz, E4)) { E4[0] = b.cx; E4[1] = b.cz; } const M = V.stellv ||= new Map(); let q = M.get(b.id); if (!q) { if (M.size > 400) M.clear(); M.set(b.id, q = Object.create(b, { cx: { value: b.cx, writable: true }, cz: { value: b.cz, writable: true } })); }
  if (abs(q.cx - E4[0]) + abs(q.cz - E4[1]) > 0.002) { q.cx = E4[0]; q.cz = E4[1]; rec.delete(b.id); } return q;
}
// Ereignisse der Simulation meinen Kacheln: Schüsse von und auf Leute auf der Krone, Einschläge an der Wand rücken dorthin, wo beides gezeichnet ist
export function ereignis(V, e) {
  if (e.wv) return; e.wv = 1; const w = V.world, wand = e.id === 'stonehit' || e.id === 'firehit' || e.id === 'rocks', krone = p => (p && w.inside(p[0], p[2]) && p[1] > w.top[w.idx(p[0], p[2])] - 0.3 && aufMauer(V, p[0], p[2], E4) ? [E4[0], p[1], E4[1]] : p);
  if (e.from) e.from = krone(e.from); if (e.k === 'proj') { e.a = krone(e.a); e.b = e.hit === 'wall' && anWand(V, e.b[0], e.b[2], E4) ? [E4[0], e.b[1], E4[1]] : krone(e.b); } else if (wand && anWand(V, e.x, e.z, E4)) { e.x = E4[0]; e.z = E4[1]; }
}
