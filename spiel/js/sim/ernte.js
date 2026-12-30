// Weizenernte: Das Feld merkt sich, was schon geschnitten, zusammengeschoben und gebunden ist. Daraus folgt, was der Nächste zu tun hat, auch wenn mitten in der Ernte einer dazukommt, geht oder ersetzt wird. Das Bild (js/render/werkstueck-hof.js) zeichnet denselben Stand.
// b.korn, nur während der Ernte (b.ph 2), darf fehlen: { s: je Stück die Takte des Hiebs, HIEB = liegt, r: je Hälfte des Ackers, so weit ist gerecht (Kacheln entlang der beiden Bahnen), v: 0 … 1 so weit ist die Garbe gebunden, 2 = weggetragen, o: [x, z, Blick] dessen, der den Haufen zuletzt vor sich hatte, örtlich, oder 0 }
import { KORN } from '../data/gewerke-hof.js';
import { BLD } from '../data/buildings.js';
import { amWerk, imZug, kVon, schrittNr } from './gewerk.js';
import { hyp } from './unit.js';
import { halbeReif } from './reife.js';

export const HIEB = KORN.hieb, BEUGT = 0.26; // BEUGT: so weit holt er im Stehen heran, was vor der Gabel liegt
const { abs, max, min, sin, cos, ceil } = Math, haelfte = i => i >> 2, bahnen = g => [KORN.mitte[g * 4][1], KORN.mitte[g * 4 + 3][1]];
// So weit (0 … haelfte) ist die Gabel am Ort (x, z) gekommen: die erste Bahn nach Osten, um die Kehre, die zweite zurück
export const gerecht = (g, x, z) => { const [a, c] = bahnen(g); return abs(z - a) <= abs(z - c) ? max(0, min(KORN.bahn, x - KORN.west)) : KORN.bahn + max(0, min(KORN.bahn, KORN.ost - x)); };
export const gabel = (g, [x, z, a]) => gerecht(g, x + KORN.gabel * sin(a), z + KORN.gabel * cos(a));
export const reicht = (G, p) => gabel(p.startsWith('bund') ? +p[4] : haelfte(+p[6]), G.platz[p]); // so weit reicht die Gabel dessen, der am Platz p steht
export const seite = p => (p === 'holt' ? 0 : /^(bund|haufen)/.test(p) ? +p.at(-1) : haelfte(+p.at(-1))); // Hälfte des Ackers, zu der ein Platz gehört
export const oertlich = (b, x, z, a) => { const c = cos(b.rot * Math.PI / 2), s = sin(b.rot * Math.PI / 2), dx = x - b.cx, dz = z - b.cz; return [dx * c - dz * s, dx * s + dz * c, a - b.rot * Math.PI / 2]; };

// Ohne Eintrag (alter Spielstand) steht das Korn noch, bis auf die Hälften, die schon weggetragen sind oder gerade werden
export function feldstand(b) {
  if (b.korn) return b.korn; const j = BLD[b.t].job, weg = b.ph === 2 ? 2 - ceil((b.left || 0) / j.trip) : 0, je = f => [0, 1].map(g => (g < weg ? f : 0));
  return { s: KORN.mitte.map((_, i) => (haelfte(i) < weg ? HIEB : 0)), r: je(KORN.haelfte), v: je(2), o: [0, 0] };
}

// Jeden Takt: Was haben die Leute eben geschafft? Es wird nur mehr, nie weniger
export function merke(w, b, G) {
  const K = (b.korn ||= feldstand(b)); for (const id of b.ws) {
    const u = w.unit(id); if (!u || u.inside || u.inb !== b.id) continue; const q = amWerk(u), s = q && q.k >= 2000 && q.k < 4000 && schrittNr(G, q.k); if (!s) continue;
    const zug = imZug(w, u); if (!q.dran && !zug) continue; const g = seite(s.p), fertig = q.n - q.rest; // der letzte Takt eines Schritts steht nie in der Liste
    if (s.a === 'reap') { const i = +s.p[4]; K.s[i] = max(K.s[i], fertig >= q.n - 1 ? HIEB : fertig); continue; }
    if (s.auf?.[0] === 'ware') { if (u.carry === BLD[b.t].job.crop) K.v[g] = 2; continue; } if (s.a !== 'sweep' && s.a !== 'binden' || s.p === 'seile' || q.wartet && !zug) continue;
    const da = K.o[g] = oertlich(b, u.x, u.z, u.yaw); if (zug) { K.r[g] = max(K.r[g], min(reicht(G, s.p), gabel(g, da))); continue; }
    if (s.a === 'binden') { K.r[g] = KORN.haelfte; K.v[g] = max(K.v[g], fertig >= q.n - 1 ? 1 : fertig / q.n); } else if (s.p.startsWith('schwad')) K.r[g] = max(K.r[g], rechts(G, s.p, fertig >= q.n - 1 ? 1 : fertig / q.n));
  }
}
// So weit ist gerecht, wenn er am Platz p den Teil f seiner Arbeit getan hat. An den ersten Platz bringt er noch nichts mit
export const rechts = (G, p, f) => (+p[6] % 4 ? reicht(G, p) + BEUGT * f : (reicht(G, p) + BEUGT) * f);

// Liegt bereit, worauf er wartet? '#m3': Stück 3 ist geschnitten, '#g0': Garbe 0 ist gebunden. undefined: Das ist keine Sache des Weizenfelds
export const bereitet = (b, name) => (name[0] !== '#' || !b.korn ? undefined : name[1] === 'm' ? b.korn.s[name[2]] >= HIEB : b.korn.v[name[2]] >= 1);

// Was die anderen noch auf ihrer Liste haben: Stücke, Garben zu binden, Garben zu tragen. da: Überhaupt ist einer bei der Ernte
function vergeben(w, u, b, G) {
  const A = { s: new Set(), v: new Set(), g: new Set(), da: false }; for (const id of b.ws) { const q = id !== u.id && w.unit(id); if (q) for (const o of q.q) {
    const k = kVon(o), s = k >= 2000 && k < 4000 && schrittNr(G, k); if (!s) continue; A.da = true; if (s.a === 'reap') A.s.add(+s.p[4]); else if (s.auf?.[0] === 'ware') A.g.add(seite(s.p)); else if (s.a === 'binden' && s.p !== 'seile') A.v.add(seite(s.p)); } } return A;
}
export const senseWeg = (w, u, b, G) => vergeben(w, u, b, G).s.size > 0; // ein anderer mäht noch und hat die Sense
// Worauf er wartet, kommt nicht mehr: Kein anderer hat es auf seiner Liste. Zu Beginn der Ernte ist der Mäher vielleicht nur noch nicht zurück
export function vergeblich(w, u, b, G, name) { if (!b.korn || name[0] !== '#' || !b.korn.s[0]) return false; const A = vergeben(w, u, b, G); return !(name[1] === 'm' ? A.s : A.v).has(+name[2]); }

// Um die Kehre am Ostrand, von dort, wo der Haufen liegt. In der zweiten Bahn: nichts mehr
const kehre = (g, [x, z]) => { const [a, c] = bahnen(g); return [[3.75, a], [4.15, a + 0.45], [4.35, a + 1.60], [4.05, c]].filter(([X, Z], i) => (i ? Z > z + 0.15 : x < 3.65 && z < a + 0.3)); };
// Was hat er jetzt zu tun? { ph, r: Rolle, K: seine Kette, null statt der Schritte, die entfallen, G: Regiebuch mit den Wegen dafür, ort } oder null: nichts, solange der andere nicht weiter ist
// rolle: wer mäht, wenn das Feld noch unberührt ist. von: Name des Orts, an dem er steht (null: anderswo)
export function ernteplan(w, u, b, G, rolle, von) {
  const F = (b.korn ||= feldstand(b)), A = vergeben(w, u, b, G), reif = g => F.s.some((t, i) => haelfte(i) === g && t > 0) || halbeReif(b, g, g > 0 && b.ws.length > 1), P = KORN.mitte.map((_, i) => i).filter(i => F.s[i] < HIEB && !A.s.has(i) && reif(haelfte(i))), V = [0, 1].filter(g => F.v[g] < 1 && !A.v.has(g) && reif(g)); let S = [0, 1].filter(g => F.v[g] < 2 && !A.g.has(g) && reif(g));
  if (!S.length) { if (A.da || !(b.left > 0) || F.v.some(v => v < 2)) return null; F.v[1] = 1; S = [1]; } // nur nach einem alten Stand: Es fehlt noch eine Fuhre
  const g = S[0], neu = !F.s.some(Boolean); let ph = 3, r = g; if (!A.da) { if (S.length > 1 && P.length && b.ws.length > 1 && !u.al) { ph = 2; r = neu ? rolle() : 0; } } else if (!(P.length && V.includes(g)) && (P.length || !V.length || g)) { ph = 2; r = P.length ? 0 : g; if (!r && g) return null; }
  const alt = G.phasen[ph][r].kette, maeht = ph === 3 ? P.filter(i => haelfte(i) === g) : r ? [] : P; if (maeht.length && A.s.size) return null; // es gibt nur eine Sense
  const bindet = h => V.includes(h) && (ph === 2 ? r === 1 : h === g), K = alt.map(s => {
    if (s.a === 'reap') return maeht.includes(+s.p[4]) ? s : null; if (s.p === 'sense') return maeht.length ? s : null; if (s.p === 'seile') return neu ? s : null; if (s.auf?.[0] === 'ware') return s;
    const h = seite(s.p); if (!bindet(h)) return null; if (s.p === 'haufen' + h) return F.r[h] > 0.01 && F.o[h] ? s : null; return s.a === 'binden' || F.r[h] < 0.01 || reicht(G, s.p) > F.r[h] + 0.05 ? s : null;
  });
  const erst = K.find(Boolean); if (u.al && erst.braucht && !bereitet(b, erst.braucht[0])) return null; // er hat schon vergebens gewartet und tut so lange etwas anderes
  // Der Haufen kommt vor den Schritten, die ihn weiterschieben. Seine Nummer in der Kette behält jeder Schritt
  const R = K.flatMap((s, i) => (s && !s.p.startsWith('haufen') ? [[s, i]] : [])); K.forEach((s, i) => { if (s?.p.startsWith('haufen')) { const j = R.findIndex(([q]) => q.p !== 'holt' && q.p !== 'seile' && q.p !== 'sense' && q.a !== 'reap' && seite(q.p) === seite(s.p)); R.splice(j, 0, [s, i]); } });
  const ort = {}, ein = { ...G.ein }, weg = {}; for (const h of [0, 1]) if (F.o[h]) { ort['haufen' + h] = F.o[h]; ein['haufen' + h] = G.ein[naechster(G, F.o[h], p => /^(schwad|bund)/.test(p) && seite(p) === h)]; }
  const [x, z, yaw] = oertlich(b, u.x, u.z, u.yaw);
  // Mitten im Rückschnitt ist der direkte Weg zur Sense noch zugewachsen.
  // Nach einer Unterbrechung erst durch die bereits gemähte Bahn zurück.
  const rueckweg = [3, 7].find(i => F.s[i] > 0 && F.s[i] < HIEB && abs(z - KORN.mitte[i][1]) < KORN.halb[1] && x > KORN.west);
  const steht = rueckweg != null ? 'hier' : von || 'hier';
  if (steht === 'hier') {
    ort.hier = [x, z, yaw];
    ein.hier = rueckweg != null ? G.ein['maeh' + rueckweg] : aufAcker(x, z) ? G.ein[naechster(G, [x, z])] : [];
  }
  // Wege, die es im Regiebuch nicht gibt, führen über den Rand: durch das Geschnittene hinaus und wieder hinein
  let a = steht; const folgt = (p, q) => alt.some((s, i) => s.p === p && alt[i + 1]?.p === q); for (const [s] of R) { const p = s.p, key = a + '>' + p; if (p !== a && !G.weg[key] && !(G.weg[p + '>' + a] && s.a !== 'reap') && !folgt(a, p)) weg[key] = a.startsWith('haufen') && seite(p) === seite(a) ? (p.startsWith('bund') || +p[6] % 4 === 3 ? kehre(seite(a), F.o[seite(a)]) : []) : [...(ein[a] || []).slice().reverse(), ...(ein[p] || [])]; a = p; }
  return { ph, r, R, ort, von: steht, G: { ...G, weg: { ...G.weg, ...weg } } };
}
const aufAcker = (x, z) => x > KORN.west && x < KORN.ost + 0.3 && abs(z) < 3.8;
export function naechster(G, [x, z], gilt = () => true) { let p = null, n = Infinity; for (const q of G.raus) if (gilt(q)) { const d = hyp(G.platz[q][0] - x, G.platz[q][1] - z); if (d < n) { n = d; p = q; } } return p; }
// Wer nichts mehr zu tun hat, geht erst an den Rand: Zwischenpunkte örtlich, leer, wenn er dort schon ist
export const hinaus = (b, u, G) => { const [x, z] = oertlich(b, u.x, u.z, 0); return aufAcker(x, z) && x > -1.2 ? G.ein[naechster(G, [x, z])].slice().reverse() : []; };
// Muss er mitten im Schieben weg, bleibt der Haufen liegen. Danach geht er dorthin zurück und fasst ihn neu: Schritt dafür oder nichts
export function nimmtHaufen(w, u, G) {
  const q = amWerk(u), s = q && schrittNr(G, q.k); if (!s?.schiebt) return []; const K = G.phasen[Math.floor(q.k / 1000)][Math.floor(q.k / 100) % 10].kette, i = K.findIndex(o => o.p === 'haufen' + seite(s.p)); return i < 0 ? [] : [['do', K[i].a, K[i].t, u.yaw, q.k - q.k % 100 + i, K[i].t]];
}
