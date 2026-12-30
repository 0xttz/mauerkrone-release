// Der Weg zurück in die eigene Burg, nach einem Ausfall und für jeden, der sonst draußen steht. Gilt für den Burgherrn der KI (besatzung in ai-war.js) und für den Ausfall des Spielers (tickAusfall in bresche.js).
// Reihenfolge: offener Fußweg durch Tor oder Lücke. Ein verriegeltes Tor geht für die eigenen Leute kurz auf, wenn sie sicher vor dem Feind durch sind (nur, wer es darf, siehe auf). Steht der Feind vor dem Tor am Weg, geht es zum nächsten freien Eingang.
// Ist keiner frei, sammeln sie sich an der eigenen Mauer, dort, wo die eigenen Schützen stehen und der Feind fern ist. Rechnet nur, befiehlt nichts. Zahlen: SCHLACHT.ENGE.HEIMWEG
import { UNITS } from '../data/units.js';
import { SCHLACHT } from '../data/schlacht.js';
import { NO_DECK } from './nav.js';
import { nodeOf } from './move.js';
import { hyp } from './unit.js';

const Z = () => SCHLACHT.ENGE.HEIMWEG, mitte = (w, n) => [n % w.N + 0.5, ((n / w.N) | 0) + 0.5];
const feinde = (w, pl, x, z, r) => w.near(x, z, r).filter(u => u.mil && u.hp > 0 && !u.up && !u.under && !u.crew && !UNITS[u.u].engine && u.o?.k !== 'flee' && w.foe(u.pl, pl));
// Hält der Feind dieses Tor zu? Dieselbe Grenze wie tickGate in world.js: Näher als sperrt Kacheln geht es für niemanden auf
export const torGesperrt = (w, b) => b.gate.m === 2 || (!b.gate.br && b.gate.m !== 1 && feinde(w, b.pl, b.cx, b.cz, Z().sperrt).length > 0);
// Sind die Leute us sicher durch dieses Tor, bevor der schnellste Feind dort ist? Gerechnet mit Luftlinie, dem Letzten der Eigenen und der Zeit, die die Flügel brauchen
export function torReicht(w, b, us) {
  const H = Z(); let wir = 0, sie = Infinity; for (const u of us) wir = Math.max(wir, hyp(u.x - b.cx, u.z - b.cz) / UNITS[u.u].spd); for (const u of feinde(w, b.pl, b.cx, b.cz, H.sicht)) sie = Math.min(sie, Math.max(0, hyp(u.x - b.cx, u.z - b.cz) - H.sperrt) / UNITS[u.u].spd);
  return wir + H.fluegel < sie;
}
// Eigene Tore am Weg, in der Reihenfolge, in der er sie kreuzt
function toreAm(w, pl, P) { const T = []; for (const n of P || []) if (n < w.nav.S && w.nav.solid[n] === 2) { const b = w.bld(w.occ[n]); if (b?.gate && b.pl === pl && !T.includes(b)) T.push(b); } return T; }
const lang = (w, a, P) => { let s = 0, [x, z] = mitte(w, a % w.nav.S); for (const n of P) { const [X, Q] = mitte(w, n % w.nav.S); s += hyp(X - x, Q - z); x = X; z = Q; } return s; };
// Weg durch ein noch verriegeltes Tor: Platz davor (auf der Seite der Leute bei x, z), von a aus zu Fuß erreichbar, und von der anderen Seite weiter bis g. null = es führt nicht hinein
function torweg(w, pl, b, a, g, x, z, voll) {
  let r = null; for (const [p, q] of [[b.w / 2 + 1, 0], [0, b.d / 2 + 1]]) { let v = w.idx(b.cx + p, b.cz + q), n = w.idx(b.cx - p, b.cz - q); if (w.nav.solid[v] || w.nav.solid[n]) continue; if (hyp(b.cx + p - x, b.cz + q - z) > hyp(b.cx - p - x, b.cz - q - z)) [v, n] = [n, v]; if (!w.nav.reach(a, v, pl, true)) continue;
    const P = w.nav.find(n, g, pl, { raw: 1, ground: true }); if (!P || toreAm(w, pl, P).some(q => torGesperrt(w, q))) continue; const s = hyp(b.cx - x, b.cz - z) + b.d / 2 + lang(w, n, P) + voll; if (!r || s < r.s) r = { id: b.id, vor: v, s }; } return r;
}
// Plätze rund um den Zielpunkt, je Haufen einer, alle auf derselben Seite jeder Mauer
function plaetze(w, pl, y, n) {
  const H = Z(), [x, z] = mitte(w, y), L = [y]; for (let r = H.platz; r <= H.platz * 4 && L.length < n; r += H.platz) for (let k = 0; k < 8 && L.length < n; k++) {
    const a = k * 0.7854 + r, i = w.nav.nearest(x + Math.sin(a) * r, z + Math.cos(a) * r, pl, y, 1, true); if (i < 0 || i >= w.nav.S || w.nav.solid[i] || !w.nav.clear(y, i, pl)) continue; const [X, Q] = mitte(w, i); if (L.every(j => { const [a, b] = mitte(w, j); return hyp(a - X, b - Q) >= H.platz * 0.8; })) L.push(i);
  } return L;
}
// Sammelplatz vor der eigenen Mauer: nah, weit weg vom Feind, unter den eigenen Schützen
function anDerMauer(w, pl, a, us) {
  const H = Z(), N = w.N, [x, z] = mitte(w, a), F = feinde(w, pl, x, z, H.sicht), S = w.near(x, z, H.mauer + 6).filter(u => u.up && u.pl === pl && u.mil && UNITS[u.u].rng); let b = -1, bs = Infinity; const R = H.mauer | 0;
  for (let c = Math.max(2, (z | 0) - R); c <= Math.min(N - 3, (z | 0) + R); c += 2) for (let e = Math.max(2, (x | 0) - R); e <= Math.min(N - 3, (x | 0) + R); e++) {
    const i = c * N + e; if (w.nav.solid[i] || w.occ[i] || !w.nav.reach(a, i, pl, true)) continue; let wand = 0; for (const [p, q] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const j = i + q * N + p; if (w.nav.deck[j] > NO_DECK && (w.wk[j] ? w.wown[j] === pl : w.bld(w.occ[j])?.pl === pl)) wand = 1; } if (!wand) continue;
    let s = hyp(e + 0.5 - x, c + 0.5 - z); for (const u of F) s += 2 * Math.max(0, 14 - hyp(u.x - e, u.z - c)) / 14 * 6 / Math.sqrt(F.length); for (const u of S) if (hyp(u.x - e, u.z - c) < 7) s -= 1.5; if (s < bs) { bs = s; b = i; }
  } return b < 0 ? null : mitte(w, b);
}
// ids sollen zum Punkt (x, z) in der Burg. auf: Darf ein verriegeltes Tor für sie aufgehen? (KI ja, Spieler nein, denn er hat es selbst verriegelt)
// Rückgabe je Haufen { ids, vb, art, x, z, tor?, ueber? }: art 'weg' = geht hinein, 'tor' = erst muss Tor tor aufgehen, 'mauer' = kommt nicht hinein und sammelt sich dort, 'spaeter' = die Wegsuche hat gerade keine Zeit. ueber: zuerst zu diesem Eingang
export function heimPlan(w, pl, ids, x, z, { auf = false } = {}) {
  const H = Z(), G = new Map(); for (const id of ids) { const u = w.unit(id); if (!u || u.hp <= 0 || u.rm || u.pl !== pl) continue; let k = u.vb || 0; if (!k) for (const [q, L] of G) if (q <= 0 && hyp(L[0].x - u.x, L[0].z - u.z) < H.haufen) { k = q; break; } if (!k) k = -G.size - 1; (G.get(k) || G.set(k, []).get(k)).push(u); } // ohne Fähnlein: wer beisammensteht, geht zusammen
  const k = w.bld(w.pl[pl].keep), tuer = k ? w.door(k) : [x, z], y = w.nav.nearest(x, z, pl, w.nav.nearest(tuer[0], tuer[1], pl, -1, 4), 8, true); if (y < 0) return [];
  const tore = w.blds.filter(b => b.pl === pl && b.gate && b.prog >= 1 && !(b.gate.cap >= 0) && !b.gone), P = plaetze(w, pl, y, G.size), R = []; let nr = 0;
  const luecken = [...tore.filter(b => !torGesperrt(w, b)).map(b => [b.cx, b.cz]), ...w.wund.filter(q => q.pl === pl && q.k === 'bresche' && w.nav.pass(w.idx(q.x, q.z), pl) && !feinde(w, pl, q.x, q.z, H.sperrt).length).map(q => [q.x, q.z])];
  const [yx, yz] = mitte(w, y), fern = us => us.reduce((s, u) => s + hyp(u.x - yx, u.z - yz), 0) / us.length, last = {}; let voll = 0; // so viele stehen schon am offenen Eingang und an jedem Tor an
  for (const [vb, us] of [...G].sort((a, b) => fern(a[1]) - fern(b[1]) || a[0] - b[0])) {
    const mx = us.reduce((s, u) => s + u.x, 0) / us.length, mz = us.reduce((s, u) => s + u.z, 0) / us.length, l = us.slice().sort((a, b) => hyp(a.x - mx, a.z - mz) - hyp(b.x - mx, b.z - mz) || a.id - b.id)[0], a = nodeOf(w, l), g = P[nr++ % P.length], [X, Q] = mitte(w, g), r = { ids: us.map(u => u.id), vb: Math.max(0, vb), art: 'weg', x: X, z: Q };
    const p = w.nav.find(a, g, pl, { raw: 1, ground: a < w.nav.S }), T = toreAm(w, pl, p), zu = T.find(b => torGesperrt(w, b)), frei = p && !zu; R.push(r); if (p === undefined) { r.art = 'spaeter'; continue; }
    const offen = frei ? lang(w, a, p) + voll * H.schlange : Infinity, kurz = auf ? tore.filter(b => b.gate.m === 2 && !b.gate.br && torReicht(w, b, us)).map(b => torweg(w, pl, b, a, g, mx, mz, (last[b.id] || 0) * H.schlange)).filter(q => q && q.s * H.umweg < offen).sort((b, c) => b.s - c.s || b.id - c.id)[0] : null;
    if (kurz) { r.art = 'tor'; r.tor = kurz.id; r.ueber = mitte(w, kurz.vor); last[kurz.id] = (last[kurz.id] || 0) + us.length; continue; } voll += us.length;
    if (frei) continue; if (zu) r.tor = zu.id;
    const e = luecken.map(q => [q, hyp(q[0] - mx, q[1] - mz)]).filter(([q]) => { const n = w.nav.nearest(q[0], q[1], pl, a, 3, true); if (n < 0) return false; const A = w.nav.find(a, n, pl, { raw: 1, ground: true }), C = A && w.nav.find(n, g, pl, { raw: 1, ground: true }); return A && C && ![...toreAm(w, pl, A), ...toreAm(w, pl, C)].some(b => torGesperrt(w, b)); }).sort((q, s) => q[1] - s[1])[0];
    if (e) { r.ueber = e[0]; continue; } const m = anDerMauer(w, pl, a % w.nav.S, us); r.art = 'mauer'; [r.x, r.z] = m || [mx, mz];
  } return R;
}
