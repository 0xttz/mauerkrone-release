// Handgriffe des Regiebuchs (docs/tagwerk/LIESMICH.md, Abschnitt 5): heben, absetzen, hantieren, schneiden, brechen. Im neuen Koerpermass, mit weltfesten Fuessen wie arbeit-schlag.js.
// Zeiten in Takten der Rechnung (10 je Sekunde), Treffer wie in SCHLEIFE (js/data/gewerke.js).
//
// Haende stehen in der WELT (Modellraum der Figur, Blick nach +z): W(x, y, z). Der Rumpf beugt sich so weit, dass sie hinkommen, das prueft tests/arbeit.mjs.
// Jede Bewegung hat drei Tempi: langsam hin, schnell zugreifen oder schlagen, nachgeben und aufrichten. Das Gewicht geht mit: Becken zuerst, dann Ruecken, zuletzt die Hand. Der Kopf schaut auf die Hand, die arbeitet.
// Fassungen: 'x' und 'x2' dauern gleich lang und treffen gleichzeitig, unterscheiden sich aber in Ausschlag, Seite und Zwischenzeiten. Jede Figur behaelt ihre (figures.js, HUMAN).
import { B, J, S, K, eul, app, inv, add, sub, pose, solve } from './rig.js';
import { schluessel, becken, nach, knoechel, mische, FELD, FUSS } from './bewegung.js';
import { punkt } from './umrechnen.js';
import { EIGEN, sm, cl, winkel, brust, werk, fuehre, stecke, schau, atme } from './arbeit-schlag.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI, W = (x, y, z) => [x, y, z, 1], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const vz = (v, s) => v && v.map((q, i) => (i === 0 ? q * s : q)); // spiegeln
// Hand an einer Stelle des Modellraums, die gerade gezeigt wird
const faust = (M, s) => { const b = s > 0 ? B.HAL : B.HAR, k = b * 12, v = [J[b][0], J[b][1] - FAUST, 0]; return [0, 1, 2].map(i => M[k + i * 4] * v[0] + M[k + i * 4 + 1] * v[1] + M[k + i * 4 + 2] * v[2] + M[k + i * 4 + 3]); }, FAUST = 0.045;
// Haltung einer fertigen Bewegung, die Haende als Stellen im Raum: So laesst sie sich mit einer Haltung mischen, in der die Haende am Boden sind
function haltung(c, u = 0) { const p = pose(); c.f(p, u); const M = solve(p); p.hL = [...faust(M, 1), 1]; p.hR = [...faust(M, -1), 1]; p.bru ||= [0, 0, 0]; p.nek ||= [0, 0, 0]; p.cL ||= [0, 0]; p.cR ||= [0, 0]; return p; }
const fuesse = (p, x, z, dl = 0.20, dr = -0.28, rl = 0, rr = 0) => { p.fL = knoechel(x, z, dl, rl); p.fR = knoechel(-x, -z, dr, rr); p.kL = [0.20, 0, 1]; p.kR = [-0.24, 0, 1]; };
const BEINE = new Set(['pel', 'pelR', 'fL', 'fR', 'kL', 'kR', 'skirt', 'robe', 'falte']), HAENDE = new Set(['hL', 'hR', 'eL', 'eR', 'cL', 'cR', 'tr', 'x3', 'hnd']);

// Die Hand greift den oberen Rand des Krautkopfs. Bis zum Loslassen
// benutzt das Werkstück dieselben Punkte wie die linke Hand.
export function krautgriff(u) {
  const greifen = W(0.026, 0.261, 0.320), heben = W(0.079, 0.399, 0.317);
  const links = W(0.281, 0.333, 0.158), zurueck = W(0.092, 0.30, 0.231);
  if (u < 0.45) return mix(zurueck, greifen, sm(u, 0.03, 0.20));
  if (u < 0.57) return mix(greifen, heben, sm(u, 0.45, 0.57));
  if (u < 0.70) return mix(heben, links, sm(u, 0.57, 0.70));
  return mix(links, zurueck, sm(u, 0.72, 0.95));
}

export function griffe(loop, once, CLIPS) {
  const N = { neu: 1 }, sicher = (p, s = 0.995) => { becken(p, p.pel[1], s, 0.002); };

  // ---------- heb, setz: 6 Takte, die Last wechselt in der Mitte ----------
  // Bis 0,44 hinunter: Das Becken sinkt zuerst, der Ruecken folgt gerade, die Haende greifen zuletzt zu. Bis 0,56 zugepackt. Dann druecken die Beine hoch, erst danach richtet sich der Ruecken auf und die Last kommt an ihren Platz.
  // setz laeuft denselben Weg zurueck. Ein Paar je Trageart, S und F dazu als Fassung T (Tisch, Bock, Stapel: Zielhoehe um 0,45), F auch als M (niedriger Tisch, um 0,35) und L (Esse, Kesselrand, um 0,62). Anfang und Ende sind die Haltungen von idle und hold, darum reisst nichts ab
  const LAST = add(punkt(B.TOR, [-0.150, 0.785, 0.005]), [0, 0.040, 0.010]); // Mitte einer Schulterlast in Ruhelage
  const TIEF = { // unterste Haltung. last = Mitte der Last am Boden, gier = wie sie dort liegt
    F: { pel: [0, -0.255, -0.090], pelR: [0.60, 0, 0], tor: [0.30, 0, 0], bru: [0.12, 0, 0], head: [-0.20, 0, 0], hL: W(0.105, 0.100, 0.200), hR: W(-0.105, 0.100, 0.200) },
    S: { pel: [-0.015, -0.255, -0.095], pelR: [0.60, 0.06, 0], tor: [0.32, 0.05, 0], bru: [0.12, 0, 0], head: [-0.22, -0.05, 0], hL: W(0.120, 0.120, 0.205), hR: W(-0.120, 0.120, 0.205), last: [0, 0.080, 0.235], gier: 1.45 },
    B: { pel: [0, -0.366, 0.022], pelR: [-0.06, 0, 0], tor: [0.10, 0, 0], bru: [0.06, 0, 0], head: [0.06, 0, 0], hL: W(0.128, 0.290, 0.000), hR: W(-0.128, 0.290, 0.000) },
    H: { pel: [-0.030, -0.175, -0.060], pelR: [0.34, -0.10, 0.10], tor: [0.34, -0.12, 0.20], bru: [0.10, -0.05, 0.06], head: [0.05, -0.15, 0], hL: W(0.150, 0.330, 0.130), hR: W(-0.165, 0.225, 0.110) },
    Y: { pel: [0, -0.322, 0.010], pelR: [0.10, 0, 0], tor: [0.12, 0, 0], bru: [0.06, 0, 0], head: [-0.06, 0, 0] },
    FK: { pel: [0, -0.090, -0.062], pelR: [0.46, 0, 0], tor: [0.32, 0, 0], bru: [0.12, 0, 0], head: [0.02, 0, 0], hL: W(0.108, 0.300, 0.290), hR: W(-0.108, 0.300, 0.290) },
    // A: Handkorb am linken Arm, sein Boden haengt 0,165 unter der Hand. AK: Er kippt ihn vor sich aus
    A: { pel: [0.030, -0.215, -0.060], pelR: [0.40, 0.10, -0.10], tor: [0.36, 0.12, -0.20], bru: [0.12, 0.05, -0.06], head: [0.02, 0.15, 0], hR: W(-0.150, 0.330, 0.130), hL: W(0.200, 0.172, 0.020) },
    AK: { pel: [0.010, -0.080, -0.050], pelR: [0.40, -0.06, 0], tor: [0.32, -0.10, 0], bru: [0.12, -0.04, 0], head: [0.10, 0, 0], hL: W(0.025, 0.601, 0.367), hR: W(-0.044, 0.641, 0.240) },
    HT: { pel: [-0.012, -0.062, 0.012], pelR: [0.52, 0.10, 0], tor: [0.40, 0.16, 0], bru: [0.14, 0.08, 0], head: [-0.10, -0.10, 0], hL: W(0.160, 0.640, 0.240), hR: W(-0.026, 0.388, 0.518) },
    HL: { pel: [-0.008, -0.030, 0.030], pelR: [0.46, 0.10, 0], tor: [0.36, 0.16, 0], bru: [0.12, 0.08, 0], head: [-0.06, -0.10, 0], hL: W(0.120, 0.600, 0.330), hR: W(-0.026, 0.470, 0.518) }, // Eimer am Haken über dem Brunnenkranz
    HK: { pel: [-0.006, -0.040, 0.010], pelR: [0.42, 0.06, 0], tor: [0.36, 0.08, 0], bru: [0.12, 0.04, 0], head: [-0.04, -0.06, 0], hL: W(0.110, 0.480, 0.360), hR: W(-0.030, 0.430, 0.420) }, // Eimer eintauchen am Beckenrand
    FT: { pel: [0, -0.050, -0.040], pelR: [0.26, 0, 0], tor: [0.26, 0, 0], bru: [0.10, 0, 0], head: [0.10, 0, 0], hL: W(0.105, 0.470, 0.270), hR: W(-0.105, 0.470, 0.270) },
    FM: { pel: [0, -0.070, -0.052], pelR: [0.36, 0, 0], tor: [0.31, 0, 0], bru: [0.12, 0, 0], head: [0.06, 0, 0], hL: W(0.105, 0.372, 0.280), hR: W(-0.105, 0.372, 0.280) },
    FL: { pel: [0, -0.018, -0.016], pelR: [0.10, 0, 0], tor: [0.16, 0, 0], bru: [0.06, 0, 0], head: [0.10, 0, 0], hL: W(0.105, 0.630, 0.300), hR: W(-0.105, 0.630, 0.300) },
    ST: { pel: [-0.012, -0.055, -0.040], pelR: [0.26, 0.04, 0], tor: [0.28, 0.04, 0], bru: [0.10, 0, 0], head: [0.08, -0.05, 0], hL: W(0.120, 0.500, 0.265), hR: W(-0.120, 0.500, 0.265), last: [0, 0.490, 0.300], gier: 1.45 },
  };
  const schulterWelt = (p, v) => { const b = brust(p); return { o: add(b.t, app(b.R, sub(v, J[B.BRU]))), R: b.R }; };
  // BODEN: So weit sinkt, was auf dem Ruecken haengt, bis seine Unterkante den Boden beruehrt (alle Ruecklasten in props.js haben dieselbe). Dort steht die Kraxe auch, wenn keiner sie traegt (js/render/werkstueck.js)
  // Fassung K: Die Last bleibt bei ihm, nur ihr Inhalt wechselt (Kraxe abkippen oder beladen, Korb ausschuetten). Dann geht es aus der Trage hinunter und in die Trage zurueck
  const BODEN = 0.497;
  function heber(m, art) {
    const kipp = art.endsWith('K'), rand = art === 'HL' ? 0.115 : art === 'HK' ? 0.075 : 0, ruecken = m === 'B' || m === 'Y'; art = kipp && !TIEF[art] ? m : art;
    let A, T, E; const bau = () => {
      A = haltung(CLIPS.idle); E = haltung(CLIPS['hold' + m]); T = pose(); T.bru = [0, 0, 0]; T.nek = [0, 0, 0]; const t = TIEF[art]; Object.assign(T, t); delete T.last; delete T.gier; T.cL = [-0.02, 0.10]; T.cR = [-0.02, 0.10]; T.eL = [0.9, -0.1, -0.5]; T.eR = [-0.9, -0.1, -0.5]; T.cape = [0.16, 0, 0.06];
      const hoch = !/[TML]|[FHA]K/.test(art); fuesse(T, 0.057, 0.017, 0.22, -0.28, 0, hoch ? 0.42 : 0.16); if (hoch) { T.kL = [0.42, 0.1, 1]; T.kR = [-0.42, 0.1, 1]; T.skirt = 0.95; T.robe = 0.72; }
      if (ruecken) { T.fL = knoechel(0.062, 0.022, 0.34, 0.55); T.fR = knoechel(-0.062, -0.022, -0.40, 0.62); T.kL = [0.24, 0.1, 1]; T.kR = [-0.28, 0.1, 1]; T.skirt = 1.06; T.robe = 0.85; }
      A.haengt = T.haengt = E.haengt = 1;
      if (m === 'B') { const e = schulterWelt(E, [0, 0, 0]); E.griff = ['hL', 'hR'].map(k => app(inv(e.R), sub(E[k], e.o))); T.griff = ['hL', 'hR'].map(k => add(T[k], [0, BODEN, 0])); T.eL = [0.9, -0.3, -0.6]; T.eR = [-0.9, -0.3, -0.6]; } // Haende an den Gurten, erst am stehenden Rahmen, dann vor der Brust
      if (m === 'Y') { const b = brust(T), e = brust(E); for (const k of ['hL', 'hR']) T[k] = [...add(b.t, app(b.R, app(inv(e.R), sub(E[k], e.t)))), 1]; T.eL = E.eL; T.eR = E.eR; } // Haende am Joch
      if (m === 'H') { T.eL = [1, 0, -0.2]; T.tr = { r: [0, 0, 0], m: 1, gR: 0 }; A.tr = T.tr; } else A.tr = T.tr = E.tr = null; if (m === 'A') { T.eR = [-1, 0, -0.2]; T.tl = { r: [kipp ? 2.05 : 0, 0, 0], m: 1, gR: 0 }; if (!kipp) A.tl = { r: [0, 0, 0], m: 1, gR: 0 }; }
      for (const q of [A, T, E]) { q.x3 = null; q.hnd = m === 'F' ? [q === T ? (kipp ? 1.05 : hoch ? 0.05 : art.endsWith('L') ? 0.30 : 0) : q === E ? 0.4 * (q.tor[0] + q.pelR[0]) : 0, 0, 0] : null; }
      E.fL = A.fL = knoechel(ruecken ? 0.062 : 0.057, ruecken ? 0.022 : 0.017, T.fL[4]); E.fR = knoechel(ruecken ? -0.062 : -0.057, ruecken ? -0.022 : -0.017, T.fR[4]); A.fR = E.fR; A.kR = E.kR = [-0.30, 0, 1]; A.kL = E.kL = [0.22, 0, 1];
    };
    // z = Weg von oben (0) nach unten (1), seite: 0 vor dem Wechsel, 1 danach
    return (p, u, setzt = 0) => {
      if (!A) bau(); let v = u < 0.5 ? u / 0.5 : (1 - u) / 0.5; if (u < 0.5 !== !!setzt) v = cl((v - 0.14) / (1 - 0.14)); /* hinunter erst, wenn er steht: Wer eben noch ging oder sich umdrehte, zieht die Fuesse nach */ const Q = u < 0.5 && !kipp ? A : E;
      const nah = (a, b) => (u < 0.5 ? sm(v, a, b) : sm(v, a * 0.9, b)), tB = nah(0.02, 0.80), tR = u < 0.5 ? nah(0.10, 0.90) : nah(0.18, 1), tH = nah(u < 0.5 ? 0.08 : 0.02, 0.90);
      const a = mische(Q, T, tB), b = mische(Q, T, tR), c = mische(Q, T, tH), arm = p.arm; for (const k of FELD) p[k] = (BEINE.has(k) ? a : HAENDE.has(k) ? c : b)[k]; p.hnd = c.hnd; p.arm = arm;
      if (ruecken) { p.fL = knoechel(0.062, 0.022, 0.34, 0.55 * tB); p.fR = knoechel(-0.062, -0.022, -0.40, 0.62 * tB); }
      if (Q.hnd && T.hnd) p.hnd = mix(Q.hnd, T.hnd, tH);
      // Haende gehen im Bogen vor dem Koerper her, nicht durch die Knie
      const bogen = sin(PI * tH) * (m === 'F' || m === 'S' ? 0.045 : 0); p.hL = [p.hL[0] + bogen * 0.3, p.hL[1], p.hL[2] + bogen, 1]; p.hR = [p.hR[0] - bogen * 0.3, p.hR[1] + rand * sin(PI * tH), p.hR[2] + bogen, 1]; // rand: über den Kranz hinweg
      if (ruecken && Q === E) { const L = sm(1 - v, 0.02, 0.30) * (1 - sm(1 - v, 0.42, 0.95)); p.pelR[0] += 0.34 * L; p.tor[0] += 0.16 * L; p.pel[2] -= 0.050 * L; } // Er lehnt sich vor und nimmt das Gewicht ueber die Fuesse, dann druecken die Beine
      sicher(p, 0.997);
      if (m === 'S') { // Die Last liegt quer vor den Fuessen, dreht sich im Heben laengs und kommt auf die Schulter
        const w = 1 - tH, oben = schulterWelt(p, LAST), t = TIEF[art], dreh = sm(w, 0.25, 0.85), weg = cl(sm(w, 0.02, 1.0) * 1.0), ober = [-0.090, 0.60, 0.30], c2 = mix(mix(t.last, ober, weg), mix(ober, oben.o, weg), weg), q = winkel(oben.R), r = [q[0] * weg, t.gier * (1 - dreh) + q[1] * dreh, q[2] * weg], Rr = eul(r);
        p.x3 = { at: [...sub(c2, app(Rr, LAST)), 1], r, m: 1 };
        if (u > 0.5) { const hin = l => add(c2, app(Rr, [0, -0.045, l])); p.hL = [...mix(hin(0.120 + 0.04 * dreh), Q.hL, sm(w, 0.55, 0.95)), 1]; p.hR = [...mix(hin(-0.120 + 0.20 * dreh), Q.hR, sm(w, 0.60, 1)), 1]; }
      } else if (m === 'B') { // Die Last steht hinter ihm am Boden, rutscht in die Gurte und geht dann mit dem Ruecken hoch
        const o = schulterWelt(p, [0, 0, 0]), k = Q === E ? sm(1 - v, 0.03, 0.40) : 0, r = winkel(o.R).map(q => q * k), at = mix([0, -BODEN, 0], o.o, k); p.x3 = { at: [...at, 1], r, m: 1 };
        if (Q === E) { const R = eul(r); ['hL', 'hR'].forEach((h, i) => { p[h] = [...add(at, app(R, mix(T.griff[i], E.griff[i], sm(1 - v, 0.08, 0.70)))), 1]; }); }
      }
      schau(p, m === 'B' || m === 'Y' ? [0, 0.3, 0.8] : m === 'H' ? [-0.16, 0.15, 0.16] : m === 'A' && !kipp ? [0.18, 0.12, 0.14] : [0, art.endsWith('T') ? 0.45 : art.endsWith('M') ? 0.35 : art.endsWith('L') ? 0.62 : 0.08, 0.26], 0.8 * sm(v, 0.15, 0.7)); atme(p, u < 0.5 ? 0.8 * v : 0.8 * v * v);
    };
  }
  for (const m of ['S', 'B', 'F', 'H', 'Y', 'A']) for (const t of { S: ['', 'T'], B: ['', 'K'], F: ['', 'T', 'M', 'L', 'K'], H: ['', 'T', 'L', 'K'], Y: [''], A: ['', 'K'] }[m]) { const f = heber(m, m + t); once('heb' + m + t, 0.6, 0.5, f, { ...N, n: 18, flink: 1 }); once('setz' + m + t, 0.6, 0.5, (p, u) => f(p, 1 - u, 1), { ...N, n: 18, flink: 1 }); }
  loop('ding', 1, p => { p.x1 = { at: [0, 0, 0, 1], r: [0, 0, 0], m: 1 }; }, { ...N, n: 2 }); // keine Bewegung: So steht ein einzelnes Ding aufrecht an seinem Ort (FigureView.stueck)
  // Griff ohne Last: hinunter und mit leeren Haenden wieder hoch
  const leer = K => (p, u) => { const v = u < 0.5 ? u : 1 - u; K(p, v); }; for (const t of ['', 'T']) for (const a of ['heb', 'setz']) once(a + t, 0.6, 0.5, leer((p, u) => CLIPS['hebF' + t].f(p, Math.min(u, 0.4999))), { ...N, n: 18 });

  // ---------- griff: 24 Takte, je 8 ein Griff an eine andere Stelle auf Brusthoehe ----------
  // Je Griff: hinschauen, das Gewicht aufs vordere Bein, zugreifen (Treffer bei 4), kurz fuehren, die Hand zurueck zum Koerper. Die eine Hand fuehrt, die andere geht verspaetet mit
  const griff = (Z, k) => (p, u) => {
    const i = Math.min(2, Math.floor(u * 3)), q = u * 3 - i, [x, y, z, s] = Z[i], hin = q < 0.5 ? sm(q, 0.10, 0.50) : 1 - sm(q, 0.64, 0.98), an = q < 0.5 ? sm(q, 0.0, 0.42) : 1 - sm(q, 0.58, 0.94), neben = q < 0.5 ? sm(q, 0.18, 0.56) : 1 - sm(q, 0.60, 0.92), zug = nach(q, 0.5, 2.6, 7) * 0.018;
    fuesse(p, 0.062, 0.052, 0.18, -0.34, 0, 0.24 * an); p.pel = [x * 0.16 * an, -0.016 - 0.010 * an, -0.022 + 0.046 * an * k]; p.pelR = [0.03 + 0.05 * an, x * 0.7 * an, -0.02 * s * an]; const tief = (0.66 - y) * 1.1;
    p.tor = [0.06 + (0.10 + tief) * an * k, x * 1.3 * an + s * 0.05 * an, -s * 0.03 * an]; p.bru = [0.03 + 0.05 * an, x * 0.6 * an + s * 0.06 * an, 0]; p.nek = [0.03, 0, 0]; p.haengt = 1; p.cape = [0.12, 0, 0.06];
    const ruhL = [0.085, 0.575 + 0.012 * S(u), 0.165], ruhR = [-0.085, 0.585 - 0.012 * S(u), 0.160], ziel = [x, y + zug, z], beid = [x + (s > 0 ? -0.105 : 0.105), y - 0.030, z - 0.050];
    const f = mix(s > 0 ? ruhL : ruhR, ziel, hin), g = mix(s > 0 ? ruhR : ruhL, beid, neben); f[1] += 0.022 * sin(PI * hin); if (s > 0) { p.hL = [...f, 1]; p.hR = [...g, 1]; } else { p.hR = [...f, 1]; p.hL = [...g, 1]; }
    p.eL = [0.7, -0.9, -0.3]; p.eR = [-0.7, -0.9, -0.3]; p.cL = [0, 0.10 * (s > 0 ? hin : neben)]; p.cR = [0, 0.10 * (s < 0 ? hin : neben)]; p.tr = { r: [0.12, 0, 0], m: 1, gR: 0 }; sicher(p); atme(p, 0.5 + 0.5 * S(u * 1.5 - 0.1)); schau(p, mix([0, 0.55, 0.40], ziel, 0.35 + 0.65 * an), 0.85);
  };
  const G = { ...N, eigen: EIGEN, hit: 4 / 24, hits: [4 / 24, 12 / 24, 20 / 24], n: 36 };
  loop('griff', 2.4, griff([[-0.080, 0.660, 0.385, -1], [0.120, 0.815, 0.350, 1], [-0.020, 0.500, 0.380, -1]], 1.2), G); loop('griff2', 2.4, griff([[0.085, 0.520, 0.375, 1], [-0.130, 0.700, 0.375, -1], [0.050, 0.835, 0.345, 1]], 1.35), G);

  // ---------- ernten: 20 Takte, Schnitt bei 9 ----------
  // 0 bis 4 die Linke fasst den Kopf am Boden, das Gewicht geht aufs vordere Bein · bis 9 setzt das Messer an und zieht durch · bis 13 hebt sie ihn an, der Ruecken kommt halb hoch · bis 16 in den Korb am Fuss · dann der naechste
  const ernten = k => {
    const hut = p => { p.fL = knoechel(0.078, 0.085, 0.18); p.fR = knoechel(-0.085, -0.075, -0.40); p.kL = [0.40, 0, 1]; p.kR = [-0.45, 0, 1]; p.skirt = 0.95; p.robe = 0.60; p.haengt = 1; p.pel = [0.010, -0.085, -0.090]; p.pelR = [0.92, 0.06, 0]; p.tor = [0.50, 0.04, 0]; p.bru = [0.24, 0, 0]; p.nek = [0, 0, 0]; p.cL = [0, 0.10]; p.cR = [0, 0.10]; p.eL = [0.9, 0.1, -0.5]; p.eR = [-0.9, 0.1, -0.4]; p.cape = [0.12, 0, 0.04];
      p.hL = W(0.060, 0.190, 0.270); p.hR = W(-0.130, 0.200, 0.230); p.tr = { r: [1.35, 0.60, 0], m: 1, gR: 0 }; };
    const f = schluessel(hut, [
      [0.20, '', { hL: W(0.030, 0.120, 0.320), hR: W(-0.150, 0.165, 0.230), pel: [0.018, -0.115, -0.060], pelR: [0.98, 0.02, 0], tor: [0.54, -0.02, 0], bru: [0.26, -0.03, 0], tr: { r: [1.50, 0.75, 0] } }],
      [0.32, 'h', { hL: W(0.030, 0.125, 0.315), hR: W(-0.115, 0.085, 0.265), pel: [0.020, -0.128, -0.054], pelR: [1.00, 0.00, 0], tor: [0.56, -0.06, 0], bru: [0.26, -0.05, 0], tr: { r: [1.60, 0.95, 0] } }],
      [0.45, 'x', { hL: W(0.026, 0.135, 0.305), hR: W(-0.020, 0.080, 0.245), pel: [0.014, -0.122, -0.066], pelR: [1.00, 0.08, 0], tor: [0.54, 0.06, 0], bru: [0.26, 0.04, 0], tr: { r: [1.60, 0.35, 0] } }],
      [0.57, '', { hL: W(0.075, 0.360 + 0.06 * k, 0.330), hR: W(-0.090, 0.260, 0.270), pel: [0.012, -0.055, -0.080], pelR: [0.66, 0.10, 0], tor: [0.42, 0.12, 0], bru: [0.16, 0.06, 0], tr: { r: [1.30, 0.45, 0] } }],
      [0.69, '', { hL: W(0.265, 0.290, 0.210), hR: W(-0.115, 0.270, 0.240), pel: [0.030, -0.085, -0.074], pelR: [0.76, 0.26, -0.05], tor: [0.46, 0.28, -0.05], bru: [0.18, 0.12, 0], tr: { r: [1.25, 0.55, 0] } }],
      [0.77, 'h', { hL: W(0.272, 0.180, 0.190), hR: W(-0.115, 0.235, 0.225), pel: [0.032, -0.105, -0.072], pelR: [0.86, 0.26, -0.05], tor: [0.50, 0.28, -0.05], bru: [0.20, 0.12, 0], tr: { r: [1.30, 0.55, 0] } }],
      [0.88, '', { hL: W(0.170, 0.290, 0.260), hR: W(-0.125, 0.230, 0.235), pel: [0.018, -0.070, -0.086], pelR: [0.80, 0.12, 0], tor: [0.48, 0.12, 0], bru: [0.18, 0.05, 0] }],
    ], { vor: { pelR: 0.012, pel: 0.012, tor: 0.006, bru: 0 } });
    return (p, u) => { f(p, u); sicher(p); schau(p, u < 0.52 || u > 0.94 ? [0.02, 0.06, 0.33] : [0.02 + 0.22 * sm(u, 0.5, 0.64) * (1 - sm(u, 0.80, 0.94)), 0.08, 0.33 - 0.12 * sm(u, 0.5, 0.64) * (1 - sm(u, 0.80, 0.94))], 0.7); p.x1 = { at: [0.275, 0, 0.180, 1], m: 1 }; const ab = sm(u, 0.72, 0.78); p.x2 = { at: mix([p.hL[0], p.hL[1] - 0.070, p.hL[2] + 0.016], [0.290, 0.095, 0.185], ab).concat(1), m: 1, s: u > 0.45 && u < 0.84 ? Math.max(0.001, sm(u, 0.44, 0.47)) : 0.001 }; }; // ab 0,78 liegt der Kopf am Boden, von da an zeigt ihn das Beet (js/render/harvest.js)
  };
  loop('krautSchneiden', 2.0, (p, u) => { CLIPS.ernten.f(p, u); p.hL = krautgriff(u); }, { ...N, hit: 0.45, n: 40 });
  loop('ernten', 2.0, ernten(1), { ...N, hit: 0.45, n: 36 }); loop('ernten2', 2.0, ernten(-0.6), { ...N, hit: 0.45, n: 36 });

  // ---------- shear: tief ueber dem Schaf. Die Linke haelt es und zieht das Vlies weg, die Rechte schnippt sich in fuenf Schnitten 0,30 vor der Figur am Leib entlang nach unten ----------
  const shear = k => (p, u) => {
    const q = K(u, 0, 0, 0.72, 1, 0.80, 1, 1, 0), s = Math.max(0, S(u * 5 / 0.75)) * (u < 0.75 ? 1 : 0), w = S(u - 0.1) * k;
    p.fL = knoechel(0.100, 0.085, 0.35); p.fR = knoechel(-0.105, -0.090, -0.50, 0.30); p.kL = [0.60, 0.05, 1]; p.kR = [-0.55, 0.05, 1]; p.skirt = 0.95; p.robe = 0.65; p.haengt = 1;
    p.pel = [0.010 * w, -0.121 - 0.004 * k - 0.020 * q, -0.070 + 0.014 * q]; p.pelR = [0.70 + 0.06 * q, 0.10 - 0.12 * q, 0]; p.tor = [0.40 + 0.08 * q + (1 - k) * 0.02, 0.08 - 0.16 * q, 0.02 * (1 - k)]; p.bru = [0.14, -0.03 * q, 0]; p.nek = [0, 0, 0]; p.cL = [0, 0.10]; p.cR = [0, 0.10]; p.eL = [0.9, 0.2, -0.4]; p.eR = [-0.9, 0.2, -0.4]; p.cape = [0.03, 0, -0.36];
    const x = -0.085 + 0.105 * q, y = 0.410 - 0.120 * q, z = 0.268 + 0.018 * sin(PI * q); p.hR = W(x, y + 0.006 * s, z + 0.010 * s); p.hL = W(0.120 - 0.03 * q, 0.425 - 0.105 * q, 0.305 + 0.012 * s); p.tr = { r: [1.62 + 0.25 * q, 0.42 - 0.2 * q, 0, 0.5 * s], m: 1, gR: 0 };
    p.stab = { at: [0.300, 0.605, -0.080], r: [-0.07, 0.4, -0.05] }; sicher(p); schau(p, [x + 0.04, y - 0.02, 0.36], 0.85); atme(p, 0.4 + 0.4 * w); p.head[2] += 0.05 * (1 - k); // den Hirtenstab hat er neben sich in den Boden gesteckt
  };
  loop('shear', 1.5, shear(1), { ...N, n: 26, streu: 0.08 }); loop('shear2', 1.5, shear(-1), { ...N, n: 26, streu: 0.08 });

  // ---------- lachen: 24 Takte. Er wirft sich zurueck, die Rechte am Bauch, die Schultern wippen, dann knickt er vor und stuetzt sich mit der Linken aufs Knie ----------
  const lachen = k => (p, u) => {
    const zur = K(u, 0, 0, [0.13, 'o'], 1, 0.44, 0.85, 0.60, 0, 1, 0), vor = K(u, 0.42, 0, 0.62, 1, 0.78, 0.92, 0.97, 0, 1, 0), an = K(u, 0.02, 0, 0.14, 1, 0.80, 1, 0.98, 0), lauf = u * (13 + k), stoss = Math.max(0, S(lauf)) ** 0.7 * K(u, 0.06, 0, 0.14, 1, 0.42, 1, 0.52, 0.25, 0.62, 0.8, 0.80, 0.25, 0.90, 0), dreh = 0.10 * k;
    p.fL = knoechel(0.066, 0.030, 0.24); p.fR = knoechel(-0.066, -0.026, -0.30, 0.10 * zur); p.kL = [0.25, 0, 1]; p.kR = [-0.30, 0, 1]; p.haengt = 1;
    p.pel = [0.010 * k * vor, -0.012 - 0.030 * vor - 0.006 * stoss, 0.022 * zur - 0.050 * vor]; p.pelR = [-0.05 * zur + 0.22 * vor, dreh * vor, 0]; p.tor = [0.02 - 0.17 * zur + 0.36 * vor + 0.035 * stoss, -dreh * zur, 0.03 * k * zur]; p.bru = [-0.12 * zur + 0.12 * vor + 0.05 * stoss, 0, 0]; p.nek = [-0.06 * zur, 0, 0]; p.head = [-0.24 * zur - 0.04 * vor - 0.05 * stoss, 0.16 * k * zur, 0.07 * k * zur];
    p.cL = [0.13 * stoss * an, 0]; p.cR = [0.13 * stoss * an, 0]; p.cape = [0.10, 0, 0.06];
    p.hR = mix([-0.170, 0.440, 0.050], [-0.020, 0.612 + 0.008 * stoss, 0.118], an); p.eR = mix([-0.6, -0.6, -0.6], [-1, -0.35, 0], an); sicher(p);
    const b = brust(p), welt = v => add(b.t, app(b.R, sub(v, J[B.BRU]))), knie = W(0.094, 0.335, 0.150); p.hL = [...mix(welt(mix([0.170, 0.440, 0.050], [0.185, 0.520, 0.110], zur)), knie, sm(vor, 0.30, 1)), 1]; p.eL = [1, -0.2, -0.4];
  };
  loop('lachen', 2.4, lachen(1), { ...N, hit: 0.14, n: 40 }); loop('lachen2', 2.4, lachen(-1), { ...N, hit: 0.14, n: 40 });

  // Grundstand fuer die Arbeit: x halbe Spur, z Schrittstellung
  const stand = (p, x, z, o = {}) => { fuesse(p, x, z, o.dl, o.dr, o.rl || 0, o.rr || 0); p.haengt = 1; p.cape = [0.13, 0, 0.06]; p.nek = [0.03, 0, 0]; p.eL = [0.8, -0.7, -0.4]; p.eR = [-0.8, -0.7, -0.4]; };
  const beideWelt = (p, l, r) => { p.hL = [...l, 1]; p.hR = [...r, 1]; };

  // ---------- schieben: 14 Takte, Treffer bei 6. Brotschieber, Kruecke, Schuerhaken: Ausfallschritt, bis der Stiel waagerecht in der Oeffnung steckt (0,6 vor der Figur, 0,5 hoch), ein kurzer Ruck, dann zieht das hintere Bein den ganzen Mann zurueck ----------
  const schieben = k => (p, u) => {
    const v = K(u, 0, 0, 0.06, 0, [0.40, 'i'], 0.93, 0.43, 1, 0.50, 0.94, 0.56, 1.03, 0.92, 0, 1, 0), r = K(u, 0.40, 0, 0.44, 1, 0.50, 0.2, 0.56, 0.8, 0.66, 0), w = S(u);
    stand(p, 0.070, 0.135, { dl: 0.05, dr: -0.62, rr: 0.42 * v, rl: -0.10 * (1 - v) }); p.kL = [0.15, 0, 1]; p.pel = [-0.006, -0.050 - 0.030 * v, -0.085 + 0.150 * v]; p.pelR = [0.08 + 0.12 * v, -0.34 + 0.20 * v, 0]; p.tor = [0.02 + 0.20 * v + 0.03 * r, -0.12 + 0.18 * v, 0]; p.bru = [-0.04 + 0.12 * v, -0.06 + 0.10 * v, 0]; p.cL = [0, 0.04 + 0.12 * v]; p.cR = [0, -0.10 + 0.24 * v];
    const z = -0.030 + 0.285 * v, y = 0.545 - 0.040 * v + 0.012 * sin(PI * v) + 0.006 * k * w; p.tr = { at: [-0.120, y, z, 1], r: [PI / 2 + 0.02 + 0.05 * (1 - v), 0.13, 0], m: 1, gR: 0, gL: 0.205 }; p.eR = [-1, 0.1, -0.7]; p.eL = [0.7, -1, 0]; sicher(p, 0.997); schau(p, [0, 0.50, 0.75], 0.9); atme(p, 0.7 * (1 - v));
  };
  loop('schieben', 1.4, schieben(1), { ...N, eigen: EIGEN, hit: 6 / 14, n: 32 }); loop('schieben2', 1.4, schieben(-1), { ...N, eigen: EIGEN, hit: 6 / 14, n: 32 });

  // ---------- tauchen: 22 Takte, Treffer bei 9. Aufrecht an Kessel, Wanne, Trog: beide Haende senken etwas unter den Rand, warten, heben es hoch und lassen es abtropfen ----------
  const tauchen = k => (p, u) => {
    const t = K(u, 0, 0, 0.10, 0.02, [0.36, 'i'], 0.86, 0.43, 1, 0.52, 1, 0.70, 0, 1, 0), hub = K(u, 0.52, 0, 0.72, 1, 0.86, 1, 1, 0), tropf = K(u, 0.70, 0, 0.74, 1, 0.88, 0) * S(u * 11), wieg = K(u, 0.40, 0, 0.46, 1, 0.52, 0);
    stand(p, 0.068, 0.045, { rr: 0.22 * t }); p.pel = [0, -0.018 - 0.036 * t, -0.020 + 0.018 * t - 0.012 * hub]; p.pelR = [0.06 + 0.20 * t, 0.03 * k * wieg, 0]; p.tor = [0.08 + 0.24 * t - 0.07 * hub, 0.05 * k * wieg, 0]; p.bru = [0.04 + 0.10 * t - 0.03 * hub, 0, 0]; p.cL = [0.06 * hub, 0.08]; p.cR = [0.06 * hub, 0.08];
    const y = 0.610 - 0.215 * t + 0.085 * hub + 0.006 * tropf, z = 0.225 + 0.085 * t + 0.020 * hub, kipp = K(u, 0.20, 0, 0.36, 0.9, 0.46, 0.75, 0.60, 0, 1, 0) + 0.12 * tropf; p.tr = { at: [0, y - 0.055 * cos(kipp), z - 0.055 * sin(kipp), 1], r: [kipp, 0, 0.05 * k * tropf], m: 1, gR: null }; beideWelt(p, [0.088, y, z - 0.004], [-0.088, y, z - 0.004]); sicher(p); schau(p, [0, y - 0.10, z + 0.08], 0.85); atme(p, 0.9 * hub);
  };
  loop('tauchen', 2.2, tauchen(1), { ...N, eigen: EIGEN, hit: 9 / 22, n: 34 }); loop('tauchen2', 2.2, tauchen(-1), { ...N, eigen: EIGEN, hit: 9 / 22, n: 34 });

  // Dienste: Erst über die Kante greifen, dann eintauchen. Beim
  // Ausgießen bleibt der Strahl lotrecht an der gedrehten Gefäßlippe.
  // y und z bezeichnen die Mitte des Gefäßes (B.TR). Beide Hände
  // folgen denselben Punkten auf den Seitenwänden, auch beim Kippen.
  const gefaess = (schale, guss, ziel, hoehe, laenge = 0, korb = false) => (p, u) => {
    const vor = K(u, 0, 0, 0.24, 1, 0.74, 1, 1, 0);
    const neig = K(u, 0.22, 0, 0.42, 1, 0.56, 1, 0.72, 0);
    const a = neig * (guss ? 1.65 : 0.88);
    // Beide Schalen laufen nach dem letzten Tropfen in dieselbe
    // Haltung zurück. So kann die Füllung aus dem Netz verschwinden.
    const rueck = schale && guss ? K(u, 0.58, 0, 0.72, 1) : 0;
    const z = 0.23 + (ziel + (0.34 - ziel) * rueck - 0.23) * vor;
    const y = 0.55 + ((guss ? hoehe + (0.78 - hoehe) * rueck : 0.66) - 0.55) * vor - (guss ? 0 : (0.66 - hoehe) * neig);
    const b = korb ? 0.115 : schale ? 0.079 : 0.067, rand = korb ? 0.030 : schale ? 0.042 : 0.066;
    const beugen = guss ? 0.40 * vor : 0.34 * vor + 0.57 * neig;
    stand(p, 0.085, 0.048, { rr: 0.2 * beugen });
    p.pel = [0, -0.012 - 0.052 * beugen, -0.01 + 0.025 * vor];
    p.pelR = [0.075 + 0.47 * beugen, 0, 0]; p.tor = [0.06 + 0.5 * beugen, 0, 0];
    p.bru = [0.03 + 0.16 * beugen, 0, 0];
    p.tr = { at: W(0, y, z), r: [a, 0, 0], m: 1, gR: null };
    beideWelt(p, [b, y + 0.02 * cos(a), z + 0.02 * sin(a)], [-b, y + 0.02 * cos(a), z + 0.02 * sin(a)]);
    if (guss) p.x1 = {
      at: W(0, y + rand * cos(a) - b * sin(a), z + rand * sin(a) + b * cos(a)),
      m: 1, s: laenge * K(u, 0.30, 0, 0.41, 1, 0.57, 1, 0.66, 0),
    };
    sicher(p); schau(p, [0, y - 0.07, z + 0.09], 0.86);
  };
  once('eimerFuellen', 2.2, 9 / 22, gefaess(false, false, 0.436, 0.30), { ...N, n: 37 });
  once('schaleFuellen', 2.2, 9 / 22, gefaess(true, false, 0.37, 0.578), { ...N, n: 37 });
  // Fass, Kessel und Presskorb stehen in unterschiedlicher Höhe. Die
  // Strahllängen beziehen sich auf das jeweilige Netz in props.js.
  once('pechSieden', 2.6, 12 / 26, gefaess(false, true, 0.35, 0.715, 0.62), { ...N, n: 41 });
  once('pechAbfuellen', 2.6, 12 / 26, gefaess(false, true, 0.245, 0.735, 0.30), { ...N, n: 41 });
  once('maischeGiessen', 2.6, 12 / 26, gefaess(false, true, 0.43, 0.82, 1.10), { ...N, n: 41 });
  once('hopfenGeben', 2.6, 12 / 26, gefaess(false, true, 0.40, 0.75, 0.55, true), { ...N, n: 41 });
  once('wasserGiessen', 2.6, 12 / 26, gefaess(false, true, 0.36, 0.68, 1.48), { ...N, n: 41 });
  once('pulverGiessen', 2.6, 12 / 26, gefaess(true, true, 0.34, 0.78, 0.72), { ...N, n: 41 });
  once('trankGiessen', 2.6, 12 / 26, gefaess(true, true, 0.47, 0.82, 1.16), { ...N, n: 41 });

  // Den Lappen über die Kante des Trogs führen, mit der anderen Hand
  // abstützen. Am Futterplatz lockert er das Heu mit denselben Griffen.
  loop('trogPflegen', 2.2, (p, u) => {
    const druck = K(u, 0, 0, 0.18, 1, 0.8, 1, 1, 0);
    const x = -0.075 + 0.115 * S(2 * u) * druck;
    const y = 0.51 - 0.10 * druck, z = 0.22 + 0.05 * druck;
    stand(p, 0.09, 0.046);
    p.pel = [0, -0.045, -0.015]; p.pelR = [0.26, 0, 0];
    p.tor = [0.30 + 0.12 * druck, 0.07 * S(2 * u), 0]; p.bru = [0.12, 0, 0];
    p.tr = { at: W(x, y, z), r: [0.7, 0, 0], m: 1, gR: null };
    beideWelt(p, [0.18, 0.414, 0.225], [x, y, z]);
    sicher(p); schau(p, [x, 0.38, 0.30], 0.72);
  }, { ...N, n: 37, hit: 9 / 22 });

  // Am Turnierplatz mit der Linken das Schild festhalten und mit der
  // Rechten über die Wölbung wischen. Es hängt höher als ein Werktisch.
  loop('schildPflegen', 2.4, (p, u) => {
    const x = -0.045 + 0.06 * S(u * 2), y = 0.975 + 0.062 * cos(u * 4 * PI);
    stand(p, 0.083, 0.041);
    p.pel = [0, -0.012, 0.023]; p.pelR = [0.20, 0, 0];
    p.tor = [0.24, 0.035 * S(u * 2), 0]; p.bru = [-0.16, 0, 0];
    p.tr = { at: W(x, y, 0.305), r: [-0.84, 0, 0], m: 1, gR: null };
    beideWelt(p, [0.118, 1.01, 0.324], [x, y, 0.305]);
    sicher(p); schau(p, [0, 1.01, 0.36], 0.88);
  }, { ...N, n: 37, hit: 4 / 24 });

  // Buch, Siegel und Waagschale liegen auf verschiedenen Höhen.
  // Eine Hand bleibt an der Kante, die andere fährt die Zeilen nach
  // oder prüft die Schale von unten. Zum Zeilenwechsel kurz abheben.
  const nachsehen = (x, y, z, links = false) => (p, u) => {
    const waage = y > 0.8, neig = waage ? 0.12 : 0.75;
    const hub = K(u, 0, 0, 0.33, 0, 0.46, 1, 0.6, 0, 0.78, 0, 0.92, 1, 1, 0);
    stand(p, 0.082, 0.036);
    p.pel = [0, -0.055 * neig, 0.012]; p.pelR = [0.40 * neig, 0, 0];
    p.tor = [0.44 * neig, 0.04 * S(u), 0]; p.bru = [0.17 * neig, 0, 0];
    const hand = [x + 0.050 * S(2 * u), y + (waage ? -0.08 : 0.060) * hub, z + 0.018 * S(u)];
    const ruhe = [links ? -0.104 : 0.14, waage ? 0.87 : y, waage ? 0.303 : 0.335];
    beideWelt(p, links ? hand : ruhe, links ? ruhe : hand);
    sicher(p); schau(p, [x, y, z], 0.80);
  };
  const lesegriff = { ...N, n: 37, hit: 4 / 24 };
  loop('siegelPruefen', 2.4, nachsehen(0.083, 0.46, 0.40, true), lesegriff);
  loop('gerichtsbuch', 2.4, nachsehen(-0.175, 0.55, 0.38), lesegriff);
  loop('zehntPruefen', 2.4, nachsehen(-0.045, 0.54, 0.402), lesegriff);
  loop('waagePruefen', 2.4, nachsehen(-0.085, 0.83, 0.344), lesegriff);

  // ---------- seilziehen: 28 Takte, zwei Zuege, das ganze Gewicht faellt bei 7 und 21 ins Seil. Das Seil haengt senkrecht 0,24 vor der Figur, die Haende greifen bei 0,93 und ziehen bis zur Huefte ----------
  const SEIL = 0.225, seilziehen = k => (p, u) => {
    const zug = v => { v -= Math.floor(v); return v < 0.60 ? 0.945 - 0.370 * K(v, 0, 0, 0.12, 0.03, 0.30, 0.45, 0.52, 1, 0.60, 1)   : 0.575 + 0.370 * K(v, 0.60, 0, 0.96, 1, 1, 1); }, vor = v => { v -= Math.floor(v); return v < 0.60 ? 0 : sin(PI * (v - 0.60) / 0.40); };
    const q = (u * 2) % 1, haeng = K(q, 0, 0.25, 0.14, 0, [0.46, 's'], 1, 0.62, 0.9, 1, 0.25), seite = K(u, 0, -1, 0.20, 1, 0.46, 1, 0.70, -1, 0.96, -1, 1, -1);
    stand(p, 0.080, 0.070, { dl: 0.15, dr: -0.45, rl: -0.10 * haeng }); p.pel = [0.010 * seite * k, -0.020 - 0.105 * haeng, -0.012 - 0.048 * haeng]; p.pelR = [0.02 + 0.03 * haeng, 0.10 * seite, 0]; p.tor = [-0.06 - 0.02 * haeng - 0.005 * (1 - k), 0.14 * seite, 0.03 * seite * (k > 0 ? 1 : 0.4)]; p.bru = [-0.04 + 0.04 * haeng, 0.06 * seite, 0];
    const yl = zug(u), yr = zug(u + 0.5); beideWelt(p, [0.010 + 0.035 * vor(u), yl, SEIL - 0.045 * vor(u)], [-0.010 - 0.035 * vor(u + 0.5), yr, SEIL - 0.045 * vor(u + 0.5)]); p.cL = [0.16 * sm(yl, 0.70, 0.95), 0.05]; p.cR = [0.16 * sm(yr, 0.70, 0.95), 0.05]; p.eL = [0.9, -0.7, 0]; p.eR = [-0.9, -0.7, 0];
    p.x1 = { at: [0, 0, SEIL, 1], r: [0.006 * haeng, 0, 0.005 * S(u * 4)], m: 1 }; sicher(p); schau(p, [0, 0.98 - 0.16 * haeng, SEIL + 0.10], 0.8); atme(p, 1 - haeng);
  };
  for (const [id, k] of [['seilziehen', 1], ['seilziehen2', -1]]) loop(id, 2.8, seilziehen(k), { ...N, eigen: EIGEN, hit: 0.25, hits: [[0.25, 1], [0.75, 0.9]], n: 44 });

  // ---------- kurbeln: 14 Takte je Umdrehung. Der Griff laeuft auf einem Kreis um KURBEL, hinunter drueckt er mit dem Gewicht (schneller), herauf zieht er mit den Beinen (langsamer). Rueckwaerts: o.rueck in figures.js ----------
  const kurbeln = k => (p, u) => {
    const a = kurbelwinkel(u), c = cos(a), s = sin(a), y = KURBEL.y + KURBEL.r * c, z = KURBEL.z + KURBEL.r * s; // c = 1 oben, s = 1 vorn
    stand(p, 0.080, 0.095, { dl: 0.05, dr: -0.50, rr: 0.20 * Math.max(0, s) }); p.pel = [0.012 * (1 - k), -0.058 + 0.034 * c * k, -0.040 + 0.040 * s * k]; p.pelR = [0.16 - 0.08 * c * k + 0.05 * s, -0.12, 0]; p.tor = [0.18 - 0.13 * c * k + 0.06 * s, -0.06 + 0.06 * s, -0.03 * c]; p.bru = [0.07 - 0.05 * c, 0, 0]; p.cL = [0.08 * Math.max(0, c), 0.10]; p.cR = [0.08 * Math.max(0, c), 0.10]; p.eL = [0.9, -0.5, 0]; p.eR = [-0.9, -0.5, 0];
    beideWelt(p, [0.050, y, z], [-0.050, y, z]); sicher(p); schau(p, [0, KURBEL.y - 0.02, KURBEL.z + 0.10], 0.8); atme(p, 0.5 + 0.4 * c); p.tr = { r: [0, 0, PI / 2], m: 1, gR: 0, on: 1 };
  };
  loop('kurbeln', 1.4, kurbeln(1), { ...N, hit: 0.5, n: 28 }); loop('kurbeln2', 1.4, kurbeln(0.72), { ...N, hit: 0.5, n: 28 }); // die zweite schiebt mehr aus den Armen, weniger aus Knie und Ruecken. Der Griff laeuft bei beiden gleich

  // ---------- treten: 14 Takte fuer zwei Tritte, der linke Fuss setzt bei 7 auf, der rechte am Ende. Haende an einer Stange, 0,60 hoch und 0,26 vor der Brust ----------
  const treten = k => (p, u) => {
    const heb = v => { v -= Math.floor(v); return K(v, 0, 0, 0.06, 0, 0.26, 1, 0.32, 1, [0.48, 'i'], 0, 1, 0); }, hl = heb(u), hr = heb(u + 0.5), l = -0.026 * K(u, 0, 0, 0.12, 1, 0.40, 1, 0.50, 0, 0.62, -1, 0.90, -1, 1, 0), last = Math.max(0, nach(u, 0.48, 1.1, 7), nach(u < 0.4 ? u + 1 : u, 0.98, 1.1, 7)) * 2;
    p.fL = knoechel(0.060, 0.015 + 0.050 * hl, 0.16, 0.34 * hl, 0.165 * hl); p.fR = knoechel(-0.060, 0.015 + 0.050 * hr, -0.16, 0.34 * hr, 0.165 * hr); p.kL = [0.16 + 0.05 * k, 0.2, 1]; p.kR = [-0.16 - 0.05 * k, 0.2, 1]; p.haengt = 1; p.skirt = 0.95; p.robe = 0.62; p.cape = [0.13, 0, 0.06];
    p.pel = [l, -0.020 - 0.018 * last, -0.022]; p.pelR = [0.08, 0.05 * (hl - hr) * -1, l * 2.6]; p.tor = [0.16 + 0.05 * last, 0.10 * (hr - hl), -l * 3.2]; p.bru = [0.06, 0, 0]; p.nek = [0.02, 0, 0]; p.eL = [0.9, -0.6, -0.3]; p.eR = [-0.9, -0.6, -0.3]; p.cL = [0.05, 0.08]; p.cR = [0.05, 0.08];
    beideWelt(p, [0.115, 0.600, 0.260], [-0.115, 0.600, 0.260]); sicher(p); schau(p, [0, 0.18, 0.30], 0.75); p.head[2] += l * 1.5;
  };
  loop('treten', 1.4, treten(1), { ...N, hit: 0.5, hits: [[0.49, 1], [0.99, 0.9]], n: 32 });

  // ---------- binden: 20 Takte, der Ruck bei 15. Das linke Knie auf dem Buendel, die Arme raffen weit zusammen, der Strick laeuft darunter durch, dann mit dem ganzen Ruecken zugezogen ----------
  const binden = k => {
    const hut = p => { p.fL = knoechel(0.075, -0.100, 0.10, 1.05); p.fR = knoechel(-0.110, 0.120, -0.35); p.kL = [0.25, 0.1, 1]; p.kR = [-0.65, 0.2, 1]; p.skirt = 0.92; p.robe = 0.70; p.haengt = 1; p.pel = [0.012, -0.215, -0.045]; p.pelR = [0.52, 0.02, 0]; p.tor = [0.36, 0, 0]; p.bru = [0.14, 0, 0]; p.nek = [0, 0, 0]; p.cL = [0, 0.08]; p.cR = [0, 0.08]; p.eL = [1, 0.3, -0.3]; p.eR = [-1, 0.3, -0.3]; p.cape = [0.12, 0, 0.04]; p.hL = W(0.120, 0.215, 0.255); p.hR = W(-0.120, 0.215, 0.255); };
    const f = schluessel(hut, [
      [0.17, 'h', { hL: W(0.270, 0.130, 0.265), hR: W(-0.270, 0.130, 0.265), pel: [0.012, -0.222, -0.030], pelR: [0.58, 0.02, 0], tor: [0.42, 0.06 * k, 0], bru: [0.18, 0, 0] }],
      [0.36, '', { hL: W(0.085, 0.120, 0.275), hR: W(-0.085, 0.120, 0.275), pel: [0.012, -0.236, -0.018], pelR: [0.62, 0, 0], tor: [0.44, 0, 0], bru: [0.20, 0, 0] }],
      [0.50, '', { hL: W(-0.045, 0.205, 0.265), hR: W(0.055, 0.190, 0.280), pel: [0.012, -0.226, -0.030], pelR: [0.56, 0, 0], tor: [0.40, -0.06 * k, 0], bru: [0.18, 0, 0] }],
      [0.64, 'h', { hL: W(0.050, 0.200, 0.250), hR: W(-0.050, 0.200, 0.250), pel: [0.012, -0.232, -0.022], pelR: [0.58, 0, 0], tor: [0.42, 0, 0], bru: [0.19, 0, 0] }],
      [0.75, 'x', { hL: W(0.215, 0.300, 0.215), hR: W(-0.215, 0.300, 0.215), pel: [0.012, -0.205, -0.062], pelR: [0.42, 0, 0], tor: [0.24, 0, 0], bru: [0.04, 0, 0], cL: [0.08, -0.04], cR: [0.08, -0.04] }],
      [0.83, 'h', { hL: W(0.205, 0.290, 0.215), hR: W(-0.205, 0.290, 0.215), pel: [0.012, -0.208, -0.058], pelR: [0.43, 0, 0], tor: [0.25, 0, 0], bru: [0.06, 0, 0], cL: [0.06, 0], cR: [0.06, 0] }],
    ], { vor: { pelR: 0.02, pel: 0.02, tor: 0.012, bru: 0.006 } });
    return (p, u) => { f(p, u); const z = nach(u, 0.75, 7, 12); p.hL[0] += 0.010 * z; p.hR[0] -= 0.010 * z; sicher(p); schau(p, [0, 0.12, 0.30], 0.8); atme(p, sm(u, 0.40, 0.62) * (1 - sm(u, 0.70, 0.80))); p.x1 = { at: [0, 0, 0.225, 1], m: 1, s: 1 }; };
  };
  loop('binden', 2.0, binden(1), { ...N, eigen: EIGEN, hit: 0.75, n: 36 }); loop('binden2', 2.0, binden(-1), { ...N, eigen: EIGEN, hit: 0.75, n: 36 });

  // ---------- strecken: 24 Takte. Die Arme steigen, der Ruecken biegt sich durch, er steht auf den Ballen, dann faellt alles, und der Unterarm wischt ueber die Stirn ----------
  const strecken = k => (p, u) => {
    const hoch = K(u, 0, 0, 0.26, 1, 0.38, 1, [0.52, 'i'], 0, 1, 0), hohl = K(u, 0.05, 0, 0.30, 1, 0.40, 1.08, 0.54, 0, 1, 0), wisch = K(u, 0.52, 0, 0.64, 1, 0.84, 1, 0.98, 0), quer = K(u, 0.62, -1, 0.80, 1, 1, 1), sack = K(u, 0.44, 0, 0.56, 1, 0.70, 0.3, 1, 0), zit = hoch * hohl * S(u * 26) * 0.003;
    p.fL = knoechel(0.066, 0.022, 0.22, 0.34 * hohl); p.fR = knoechel(-0.066, -0.018, -0.28, 0.34 * hohl); p.kL = [0.22, 0, 1]; p.kR = [-0.28, 0, 1]; p.haengt = 1; p.cape = [0.10, 0, 0.06]; p.pel = [0.006 * k * wisch, -0.010 - 0.030 * sack + 0.040 * hohl, 0.024 * hohl]; p.pelR = [-0.08 * hohl, 0, 0]; p.tor = [0.03 - 0.13 * hohl + 0.13 * sack, 0.10 * hohl * k, 0.05 * k * hohl]; p.bru = [0.02 - 0.16 * hohl + 0.08 * sack, 0, 0]; p.nek = [-0.05 * hohl, 0, 0]; p.head = [-0.02 - 0.34 * hohl + 0.16 * sack + 0.12 * wisch, 0.10 * quer * wisch, 0.06 * k * hohl];
    const a = [0.168, 0.445, 0.030], h = [0.215, 1.010, -0.020 + zit], bg = sin(PI * K(u, 0, 0, 0.26, 1, 0.38, 1, 0.52, 0)) * 0.090, L = mix(a, h, hoch); L[2] += bg * 1.3; L[0] += bg * 1.5; p.hL = L; let R = vz(L, -1); R = mix(R, [-0.030 + 0.050 * quer, 0.905, 0.108], wisch); R[2] += 0.05 * sin(PI * wisch); p.hR = R; p.eL = mix([0.6, -0.6, -0.6], [1, -0.1, 0.3], hoch); p.eR = mix(mix([-0.6, -0.6, -0.6], [-1, -0.1, 0.3], hoch), [-1, 0.35, 0.35], wisch); p.cL = [0.24 * hoch, 0]; p.cR = [0.24 * hoch + 0.12 * wisch, 0.05 * wisch]; sicher(p, 0.998); atme(p, hoch - 0.6 * sack);
  };
  loop('strecken', 2.4, strecken(1), { ...N, hit: 0.5, n: 48 }); loop('strecken2', 2.4, strecken(-1), { ...N, hit: 0.5, n: 48 });

  // ---------- pruefen: 14 Takte. Das Stueck auf Augenhoehe, drehen, den Kopf schief legen, nicken ----------
  const pruefen = k => (p, u) => {
    const t = K(u, 0, 0, 0.30, 1, 0.74, 1, 1, 0), dreh = K(u, 0.28, 0, 0.44, 1, 0.52, 1, 0.68, -0.6, 1, 0), nick = K(u, 0.68, 0, 0.76, 1, 0.84, 0) + 0.6 * K(u, 0.84, 0, 0.90, 1, 0.97, 0);
    stand(p, 0.062, 0.030, { rl: 0 }); p.pel = [0.012 * k * dreh, -0.012, -0.010 - 0.016 * t]; p.pelR = [0.02, 0.05 * k * dreh, 0]; p.tor = [0.05 - 0.09 * t, 0.10 * k * dreh, 0.03 * k * dreh]; p.bru = [0.03 - 0.05 * t, 0, 0];
    const y = 0.640 + 0.215 * t, z = 0.205 + 0.055 * t, w = 0.115; p.cL = [0.10 * t, 0.06]; p.cR = [0.10 * t, 0.06]; const n = k * dreh * 0.35, c = cos(n), s = sin(n); p.hL = W(w * c, y + 0.035 * k * dreh, z - w * s); p.hR = W(-w * c, y - 0.035 * k * dreh, z + w * s); p.eL = [0.9, -0.9, 0]; p.eR = [-0.9, -0.9, 0];
    p.tr = { at: [0, y, z, 1], r: [0, n, -PI / 2 + 0.30 * k * dreh, 0.55 * dreh], m: 1, gR: null }; sicher(p); schau(p, [0, y, z + 0.02], 0.9 - 0.2 * nick); p.head[0] += 0.16 * nick; p.head[2] += 0.13 * k * t * (1 - nick * 0.5);
  };
  loop('pruefen', 1.4, pruefen(1), { ...N, eigen: EIGEN, hit: 0.5, n: 26 }); loop('pruefen2', 1.4, pruefen(-1), { ...N, eigen: EIGEN, hit: 0.5, n: 26 });

  // ---------- dreschen: 14 Takte, der Kloeppel klatscht bei 7 flach auf. Der Stiel steigt ueber den Kopf, der Kloeppel haengt am Riemen nach und ueberholt ihn im Schlag ----------
  const RIEMEN = 0.60, dreschen = k => {
    const hut = p => { stand(p, 0.080, 0.090, { dl: 0.08, dr: -0.50 }); p.pel = [0, -0.050, -0.030]; p.pelR = [0.20, -0.04, 0]; p.tor = [0.24, 0, 0]; p.bru = [0.10, 0, 0]; p.cL = [0, 0.08]; p.cR = [0, 0.08]; p.tr = { at: W(-0.020, 0.470, 0.130), r: [1.78, 0.03, 0], m: 1, gR: 0, gL: 0.170 }; };
    const f = schluessel(hut, [
      [0.16, '', { pel: [-0.004, -0.040, -0.042], pelR: [0.12, -0.08, 0], tor: [0.12, -0.05, 0], bru: [0.03, 0, 0], tr: { at: W(-0.045, 0.610, 0.150), r: [1.10, 0.02, 0] } }],
      [0.36, 'h', { pel: [-0.006, -0.012 - 0.006 * k, -0.050], pelR: [0.00, -0.10, 0], tor: [-0.10, -0.08, 0], bru: [-0.12, 0, 0], cL: [0.14, 0], cR: [0.18, -0.04], tr: { at: W(-0.050, 0.860, 0.090), r: [-0.30 - 0.12 * k, 0, 0] } }],
      [0.445, '', { pel: [0.000, -0.046, -0.026], pelR: [0.14, -0.02, 0], tor: [0.10, 0, 0], bru: [0.02, 0, 0], cL: [0.06, 0.08], cR: [0.06, 0.08], tr: { at: W(-0.030, 0.730, 0.180), r: [0.95, 0.02, 0] } }],
      [0.5, 'x', { pel: [0.002, -0.086, 0.006], pelR: [0.30, 0.02, 0], tor: [0.34, 0.02, 0], bru: [0.14, 0, 0], tr: { at: W(-0.020, 0.390, 0.160), r: [2.10, 0.03, 0] } }],
      [0.60, 'h', { pel: [0.002, -0.094, 0.004], pelR: [0.31, 0.02, 0], tor: [0.36, 0.02, 0], bru: [0.15, 0, 0], tr: { at: W(-0.020, 0.395, 0.155), r: [2.08, 0.03, 0] } }],
      [0.80, '', { pel: [0, -0.066, -0.016], pelR: [0.24, 0, 0], tor: [0.28, 0, 0], bru: [0.10, 0, 0], tr: { at: W(-0.020, 0.440, 0.140), r: [1.90, 0.03, 0] } }],
    ], { vor: { pelR: 0.035, pel: 0.03, tor: 0.02, bru: 0.01 } });
    return (p, u) => {
      f(p, u); const r = nach(u, 0.5, 3.4, 10); p.tor[0] += 0.03 * r; sicher(p); schau(p, [0, 0.05, 0.75], 0.85); atme(p, sm(u, 0.05, 0.34) * (1 - sm(u, 0.40, 0.5)) + 0.7 * sm(u, 0.64, 0.82) * (1 - sm(u, 0.86, 1)));
      const a = p.tr.r[0], q = [p.tr.at[0] + RIEMEN * sin(a) * sin(p.tr.r[1]), p.tr.at[1] + RIEMEN * cos(a), p.tr.at[2] + RIEMEN * sin(a)]; // Riemen am Ende des Stiels
      const w = K(u, 0, 2.05, 0.18, 2.75, 0.34, 3.60, 0.42, 3.85, [0.5, 'i'], 1.60 + 2 * PI, 0.60, 1.60 + 2 * PI, 0.80, 1.80 + 2 * PI, 1, 2.05 + 2 * PI); p.x1 = { at: [q[0], Math.max(0.030, q[1]), q[2], 1], r: [w, 0.03, 0], m: 1 };
    };
  };
  loop('dreschen', 1.4, dreschen(0), { ...N, eigen: EIGEN, hit: 0.5, n: 34 }); loop('dreschen2', 1.4, dreschen(1), { ...N, eigen: EIGEN, hit: 0.5, n: 34 });

  // ---------- schoepfen: 28 Takte, tief bei 12. Mit rundem Ruecken hinunter bis vor die Fuesse, den Eimer eintauchen und fuellen, mit beiden Haenden auf Huefthoehe heben, Luft holen ----------
  const schoepfen = k => (p, u) => {
    const t = K(u, 0, 0, 0.06, 0, [0.36, 's'], 0.94, 0.43, 1, 0.52, 1, 0.80, 0, 1, 0), hub = K(u, 0.56, 0, 0.80, 1, 0.90, 1, 1, 0), kipp = K(u, 0.18, 0, 0.38, 1.15, 0.45, 0.95, 0.58, 0, 1, 0), wank = K(u, 0.60, 0, 0.72, 1, 0.86, -0.5, 1, 0);
    p.fL = knoechel(0.095, 0.060, 0.30); p.fR = knoechel(-0.095, -0.055, -0.36, 0.10 * t); p.kL = [0.45, 0, 1]; p.kR = [-0.45, 0, 1]; p.haengt = 1; p.skirt = 0.95; p.robe = 0.62; p.cape = [0.12, 0, 0.04]; p.nek = [0, 0, 0];
    p.pel = [0.012 * k * wank, -0.020 - 0.110 * t, -0.020 - 0.050 * t - 0.018 * hub]; p.pelR = [0.08 + 0.84 * t, 0, 0.02 * k * wank]; p.tor = [0.10 + 0.44 * t - 0.12 * hub, 0.05 * k * wank, 0]; p.bru = [0.05 + 0.20 * t - 0.06 * hub, 0, 0]; p.cL = [0.04 * hub, 0.10]; p.cR = [0.04 * hub, 0.10]; p.eL = [0.9, -0.2, -0.4]; p.eR = [-0.9, -0.2, -0.4];
    const y = 0.560 - 0.430 * t, z = 0.215 + 0.070 * t; p.tr = { at: [0, y - 0.055 * cos(kipp), z - 0.055 * sin(kipp), 1], r: [kipp, 0, 0.05 * k * wank], m: 1, gR: null }; beideWelt(p, [0.088, y, z - 0.004], [-0.088, y, z - 0.004]); sicher(p); schau(p, [0, y - 0.12, z + 0.08], 0.8 - 0.5 * hub); atme(p, hub);
  };
  loop('schoepfen', 2.8, schoepfen(1), { ...N, eigen: EIGEN, hit: 12 / 28, n: 40 }); loop('schoepfen2', 2.8, schoepfen(-1), { ...N, eigen: EIGEN, hit: 12 / 28, n: 40 });

  // ---------- verneigen: 16 Takte. Der Oberkoerper sinkt 45 Grad vor, die Rechte liegt auf der Brust. verneigenF: Knie beugen, den Rock zu beiden Seiten fassen, den Kopf neigen ----------
  const neige = frau => (p, u) => {
    const t = K(u, 0, 0, 0.32, 1, 0.58, 1, 1, 0), h = K(u, 0, 0, 0.22, 1, 0.70, 1, 0.96, 0), nick = K(u, 0, 0, 0.40, 1, 0.56, 1, 0.80, 0);
    p.haengt = 1; p.cape = [0.10, 0, 0.06]; p.nek = [0.04 * nick, 0, 0]; if (frau) { p.fL = knoechel(0.058, 0.040 , 0.16); p.fR = knoechel(-0.062, -0.030, -0.30, 0.50 * t, 0.0); p.kL = [0.35, 0, 1]; p.kR = [-0.45, 0, 1]; p.pel = [0.004, -0.012 - 0.110 * t, -0.012 - 0.010 * t]; p.pelR = [0.03 + 0.05 * t, 0, 0]; p.tor = [0.02 + 0.12 * t, 0, 0]; p.bru = [0.02 + 0.04 * t, 0, 0]; p.head = [0.02 + 0.34 * nick, 0, 0]; }
    else { p.fL = knoechel(0.055, 0.018, 0.18); p.fR = knoechel(-0.058, -0.040, -0.30); p.kL = [0.22, 0, 1]; p.kR = [-0.30, 0, 1]; p.pel = [0, -0.012 - 0.012 * t, -0.010 - 0.050 * t]; p.pelR = [0.02 + 0.40 * t, 0, 0]; p.tor = [0.02 + 0.30 * t, -0.04 * t, 0]; p.bru = [0.01 + 0.12 * t, 0, 0]; p.head = [0.18 * nick, 0, 0]; }
    if (frau) { p.hL = mix([0.160, 0.440, 0.040], [0.245, 0.500, 0.055], h); p.hR = vz(p.hL, -1); p.eL = [0.7, -0.4, -0.7]; p.eR = [-0.7, -0.4, -0.7]; p.skirt = 1; } else { p.hR = mix([-0.160, 0.440, 0.040], [0.022, 0.690, 0.106], h); p.eR = mix([-0.6, -0.6, -0.6], [-1, -0.5, 0.1], h); p.hL = mix([0.160, 0.440, 0.040], [0.200, 0.470, -0.060], h); p.eL = [0.8, 0, -0.8]; } sicher(p); atme(p, 0.6 * h * (1 - t));
  };
  loop('verneigen', 1.6, neige(0), { ...N, hit: 0.4, n: 26 }); loop('verneigenF', 1.6, neige(1), { ...N, hit: 0.4, n: 26 });

  // ---------- stampfen: 10 Takte, unten bei 6. Beide Faeuste am senkrechten Stiel, hoch bis zum Kinn, mit dem Gewicht hinunter bis zur Huefte ----------
  const stampfen = k => (p, u) => {
    const t = K(u, 0, 0.12, 0.10, 0.10, [0.36, 's'], 1, 0.42, 1, [0.6, 'i'], 0, 0.70, 0.02, 1, 0.12), r = nach(u, 0.6, 3, 8), dreh = S(u) * 0.05 * k;
    stand(p, 0.085, 0.040, { rr: 0.26 * t, rl: 0.14 * t }); p.pel = [0, -0.092 + 0.082 * t - 0.010 * r, -0.050 + 0.030 * t]; p.pelR = [0.24 - 0.22 * t, dreh, 0]; p.tor = [0.22 - 0.22 * t + 0.03 * r, dreh, 0]; p.bru = [0.10 - 0.14 * t, 0, 0]; p.cL = [0.20 * t, 0.10]; p.cR = [0.20 * t, 0.10]; p.eL = mix([0.9, -0.4, -0.3], [1, 0.2, 0], t); p.eR = mix([-0.9, -0.4, -0.3], [-1, 0.2, 0], t);
    p.tr = { at: [0, 0.430 + 0.300 * t, 0.250, 1], r: [0.03 * (1 - t), 0, 0.02 * k * S(u)], m: 1, gR: 0.110, gL: 0 }; sicher(p); schau(p, [0, 0.20, 0.30], 0.75); atme(p, t);
  };
  loop('stampfen', 1.0, stampfen(1), { ...N, eigen: EIGEN, hit: 0.6, n: 24 }); loop('stampfen2', 1.0, stampfen(-1), { ...N, eigen: EIGEN, hit: 0.6, n: 24 });

  // ---------- wetzen: 10 Takte. Die Klinge steht vor der Brust, der Stein streicht erst links, dann rechts mit einem Zug hinunter ----------
  const wetzen = k => (p, u) => {
    const q = (u * 2) % 1, s = K(u, 0, 1, 0.34, 1, 0.50, -1, 0.84, -1, 1, 1), t = K(q, 0, 0, [0.60, 's'], 1, 1, 0), ab = K(q, 0.62, 0, 0.80, 1, 0.98, 0);
    stand(p, 0.066, 0.040); p.pel = [0.006 * s * k, -0.018 - 0.006 * t, -0.012]; p.pelR = [0.03, 0.03 * s * k, 0]; p.tor = [0.11 - 0.03 * k + 0.04 * t, 0.04 * s, 0]; p.bru = [0.06, 0.03 * s, 0]; p.cL = [0.04, 0.06]; p.cR = [0.06 * (1 - t), 0.08];
    const kl = [0.030, 0.555, 0.245]; p.hL = [...kl, 1]; p.tl = { r: [0.10, 0, -0.06], m: 1, gR: 0 }; p.hR = W(0.014 + 0.024 * s - 0.045 * ab, 0.845 - 0.200 * t + 0.01 * ab, 0.262 + 0.030 * ab); p.tr = { r: [0.9, 0.5 * s, 0.9], m: 1, gR: 0 }; p.eL = [0.7, -1, -0.2]; p.eR = [-1, -0.2, -0.2]; sicher(p); schau(p, [0.02, 0.74, 0.27], 0.85); p.head[2] += 0.10 * (1 - k);
  };
  for (const [id, k] of [['wetzen', 1], ['wetzen2', 0.45]]) loop(id, 1.0, wetzen(k), { ...N, eigen: EIGEN, hit: 0.5, hits: [[0.18, 1], [0.68, 0.85]], n: 24 });
}
// Kurbel: Mitte des Kreises im Modellraum der Figur, Radius bis zum Griff. kurbelwinkel(u): 0 = Griff oben, PI/2 = vorn, fuer jede Phase 0..1 der Bewegung. Maschinen (Haspel, Balg, Spule) drehen genau so weit wie der Mann daran
export const KURBEL = { y: 0.640, z: 0.265, r: 0.120 };
export const kurbelwinkel = u => 2 * PI * u - 0.32 * sin(2 * PI * u);
