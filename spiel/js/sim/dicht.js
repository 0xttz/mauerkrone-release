// Ist der Ring dicht, und wo nicht? Rein lesend: kein Wert der Welt ändert sich, auch kein Zwischenspeicher der Wegsuche. Gehört der Oberfläche und läuft nie im Rechentakt der Simulation.
//   ringCheck(w, pl) → { mauer, hat, zu, luecken: [{ x, z, breite, pts }], zahl, tore: [{ id, x, z, offen, bruch }], schwach: { x, z, anteil, hp, art } | null, tuerme, graben }
//     mauer   eigene Mauerkacheln; hat = genug davon (ab MIND), um von einer Burg zu reden. Dieselbe Schwelle wie das Missionsziel 'closed'
//     zu      liegt die Burgtür im Schutzraum? Die Antwort gibt nav.inner(), alle Tore gelten dabei als zu. Ein offenes Tor ist also keine Lücke, steht aber in tore
//     luecken höchstens sechs, die nächste zur Hauptburg zuerst. zahl zählt alle. pts = Kacheln, die zum geschlossenen Ring fehlen
//     schwach die Stelle in Mauer oder Tor, die am wenigsten aushält
//   bestand(w, pl) → dasselbe ohne zu, luecken und zahl; kostet fast nichts
// Wie die Lücken gefunden werden: Gesucht ist der billigste Zug einmal um die Hauptburg herum. Eigene Mauern, Türme und Tore kosten nichts, ebenso, was von Natur aus niemand überquert (Tiefe, Fels, Graben).
// Freie Kacheln kosten. Die Freien auf diesem Zug sind genau die Lücken: So viele Kacheln fehlen, und dort fehlen sie. Schräg stehende Mauern schließen, denn über die Ecke kommt niemand hindurch.
import { BLD, WALL_BY_K } from '../data/buildings.js';
import { TER } from '../data/terrain.js';

export const MIND = 12, HOECHST = 6;
const RAND = 12, FREMD = -9; // FREMD: der gedachte Fremde aus nav.js, für den jedes Tor zu ist
// Kachelarten in der Suche. SPERRIG: frei, aber kein Baugrund (Furt, Feld). NIE: Rand und die Burg selbst, die ja umschlossen sein soll. ZU: Zusatz für „gedanklich geschlossen“
const RING = 0, NATUR = 1, HAUS = 2, FREI = 3, SPERRIG = 4, NIE = 9, ZU = 16;
// Was es kostet, den Zug dort entlangzuführen. GENAU trifft jede kleine Lücke auf die Kachel. SCHOEN gilt, wenn eine ganze Seite offen steht: Häuser sind dort teuer, damit der Zug vor dem Dorf vorbeiläuft statt von Haus zu Haus quer durch den Hof
const GENAU = [0, 0, 97, 100, 170], SCHOEN = [0, 0, 210, 100, 170], SCHMAL = 12;
const SCHRAEG = 6, INNEN = 30, FACH = 256; // Umwege kosten etwas, damit der Zug gerade läuft; nah an der Burg kostet es mehr, damit er außen bleibt

// ---------- Schutzraum ----------
const SCHATTEN = new WeakMap();
// Wie w.nav.inner(i), aber auf einem Abbild der Wegsuche: Gebietskarten, Zähler und Kontingent der Welt bleiben unberührt. lab und marke: Die Kacheln mit lab[j] === marke bilden zusammen das Gebiet um i
export function schutzraum(w, i) {
  const nav = w.nav; let s = SCHATTEN.get(nav); if (!s) { s = Object.create(nav); s.eigen = null; SCHATTEN.set(nav, s); }
  const da = nav.comp.get(FREMD); if (da && !da.bad && !nav.dirty) s.comp = new Map([[FREMD, { ...da, mv: -1 }]]); // die Welt kennt die Antwort schon
  else { s.comp = new Map(s.eigen ? [[FREMD, s.eigen]] : []); if (s.eigen) { s.eigen.bad = 2; s.eigen.mv = -1; } s.fl = 1; s.eigen = s.regions(FREMD); }
  const innen = s.inner(i), lab = s.comp.get(FREMD).lab; return { innen, lab, marke: lab[i] };
}
// Kachel vor der Burgtür. door() merkt sich sein Ergebnis am Gebäude, darum bekommt es eine Kopie
export const tuer = (w, k) => { const [x, z] = w.door({ ...k, _dv: -1 }); return w.idx(x, z); };
const amRing = b => !!BLD[b.t].top; // Türme und Tore gehören zur Mauer

// ---------- Lücken ----------
let M = null; // Arbeitsspeicher der Suche, wächst bei Bedarf
const platz = n => { if (!M || M.n < n) M = { n, art: new Uint8Array(n), stueck: new Int32Array(n), seit: new Uint8Array(n), nah: new Uint8Array(n), kreuz: new Uint8Array(n), geld: new Int32Array(n), weit: new Int32Array(n * 2), von: new Int32Array(n * 2), wer: new Int32Array(n * 12), naechst: new Int32Array(n * 12), fach: new Int32Array(FACH), q: new Int32Array(n) }; return M; };

function luecken(w, pl, k, tuerI, B) {
  const N = w.N, nav = w.nav, kx1 = k.x + k.w - 1, kz1 = k.z + k.d - 1, x0 = Math.max(0, Math.min(B[0], k.x) - RAND), z0 = Math.max(0, Math.min(B[1], k.z) - RAND), x1 = Math.min(N - 1, Math.max(B[2], kx1) + RAND), z1 = Math.min(N - 1, Math.max(B[3], kz1) + RAND);
  const W = x1 - x0 + 3, n = W * (z1 - z0 + 3), { art, stueck, seit, nah, kreuz, geld, weit, von, wer, naechst, fach, q } = platz(n), T = w.map.ter, D = Int32Array.of(1, W, -1, -W, 1 + W, W - 1, -1 - W, 1 - W); // ein Rand aus NIE spart jede Grenzprüfung
  art.fill(NIE, 0, n); stueck.fill(0, 0, n); kreuz.fill(0, 0, n); const ringe = [], fern = new Uint32Array(256);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const i = z * N + x, j = (z - z0 + 1) * W + x - x0 + 1; if (i === tuerI || (x >= k.x && x <= kx1 && z >= k.z && z <= kz1)) continue;
    const o = w.occ[i], b = o ? w.bld(o) : null, d = nah[j] = Math.min(255, Math.max(k.x - x, x - kx1, k.z - z, z - kz1)); let a; // nah: Abstand zur Burg
    if (nav.pass(i, FREMD)) a = o || T[i] === TER.SHALLOW || T[i] === TER.MARSH ? SPERRIG : FREI; else if (w.wk[i]) a = w.wown[i] === pl ? RING : NATUR; else if (b) a = b.pl === pl && amRing(b) ? RING : b.t === 'bridge' ? NATUR : HAUS; else a = NATUR;
    art[j] = a; if (a === RING) { ringe.push(j); fern[d]++; }
  }
  if (!ringe.length) return []; let rad = 0; for (let s = 0; s * 2 < ringe.length; rad++) s += fern[rad]; rad = Math.max(4, rad - 1); // so weit weg steht die Mauer in der Mitte
  // Einmal herum heißt: Der Zug quert den Strahl von der Burg nach Osten ungerade oft. Jede Kachel hat darum zwei Zustände, 2j gerade und 2j + 1 ungerade
  // kreuz: 1 = Reihe am Strahl, 2 = die darunter. Wer von einer in die andere tritt, wechselt den Zustand
  const zs = ((k.z + kz1) >> 1) - z0 + 1; for (let x = kx1 - x0 + 2; x < W; x++) { kreuz[zs * W + x] = 1; kreuz[(zs + 1) * W + x] = 2; }
  // zusammenhängende Stücke der eigenen Mauer; seit sagt, in welchem Zustand eine Kachel vom Anfang des Stücks aus liegt
  const S = []; for (const s of ringe) { if (stueck[s]) continue; const nr = S.length + 1; let a = 0, b = 1; q[0] = s; stueck[s] = nr; seit[s] = 0; while (a < b) { const j = q[a++]; for (const d of D) { const t = j + d; if (art[t] === RING && !stueck[t]) { stueck[t] = nr; seit[t] = seit[j] ^ ((kreuz[j] | kreuz[t]) === 3 ? 1 : 0); q[b++] = t; } } } S.push({ nr, n: b }); } S.sort((a, b) => b.n - a.n);
  // billigster Zug von einem Mauerstück einmal herum zu sich selbst (Fächer statt Haufen: kleine ganze Zahlen)
  const zug = preis => {
    for (let j = 0; j < n; j++) { const a = art[j]; geld[j] = a === NIE || a < HAUS ? 0 : preis[a] + (nah[j] < rad ? Math.round(INNEN * (1 - nah[j] / rad)) : 0); } let best = 1e9, ziel = null;
    for (const { nr, n: m } of S.slice(0, 2)) { // das zweite Stück zählt nur, wenn es selbst ein Ring sein könnte
      if (m !== S[0].n && (m < MIND || m * 3 < S[0].n)) break; const voll = wer.length - 1; weit.fill(1e9, 0, n * 2); fach.fill(-1); let e = 0, offen = 0, c = 0;
      for (const j of ringe) if (stueck[j] === nr) { const s = j * 2 + seit[j]; weit[s] = 0; von[s] = -1; wer[e] = s; naechst[e] = fach[0]; fach[0] = e++; offen++; }
      while (offen > 0 && c < best) {
        const f = fach[c & 255]; if (f < 0) { c++; continue; } fach[c & 255] = naechst[f]; offen--; const s = wer[f]; if (weit[s] !== c) continue; const j = s >> 1, p = s & 1, kr = kreuz[j];
        if (stueck[j] === nr && p !== seit[j]) { best = c; ziel = []; for (let v = s; v >= 0; v = von[v]) ziel.push(v >> 1); break; }
        for (let d = 0; d < 8; d++) { const t = j + D[d]; if (art[t] === NIE) continue; const g = geld[t], u = t * 2 + (p ^ ((kr | kreuz[t]) === 3 ? 1 : 0)), v = c + g + (g > 0 && d > 3 ? SCHRAEG : 0); if (v >= weit[u] || e > voll) continue; weit[u] = v; von[u] = s; wer[e] = u; naechst[e] = fach[v & 255]; fach[v & 255] = e++; offen++; }
      }
    }
    const L = []; let lauf = null; ziel?.forEach((j, i) => { if (frei(j)) { if (!lauf) L.push(lauf = { a: ziel[i - 1], L: [] }); lauf.L.push(j); lauf.b = ziel[i + 1]; } else lauf = null; });
    for (const l of L) { const G = l.L.length > 2 ? strich(l.a, l.b, W) : null; if (G && G.length <= l.L.length && G.every(frei)) l.L = G; } return L.map(l => l.L);
  }, frei = j => art[j] === FREI || art[j] === SPERRIG, summe = L => L.reduce((s, l) => s + l.length, 0);
  let L = zug(GENAU); if (summe(L) > SCHMAL) { const G = zug(SCHOEN); if (G.length && summe(G) < summe(L) * 1.5 + 8) L = G; }
  // Gegenprobe: Um ein eingemauertes Haus macht der Zug gern einen Bogen, dort fehlt aber nichts. Eine echte Lücke führt vom Hof hinaus, eine falsche nirgendwohin
  const tj = (((tuerI / N) | 0) - z0 + 1) * W + tuerI % N - x0 + 1, zu = (l, d) => { for (const j of l) art[j] += d; }, hof = grenze => { let a = 0, b = 1; seit.fill(0, 0, n); q[0] = tj; seit[tj] = 1; while (a < b && b <= grenze) { const j = q[a++]; for (let d = 0; d < 4; d++) { const t = j + D[d]; if (!seit[t] && frei(t)) { seit[t] = 1; q[b++] = t; } } } return b; };
  for (const l of L) zu(l, ZU); const innen = hof(n); return L.filter(l => { zu(l, -ZU); const echt = hof(innen + l.length + 6) > innen + l.length + 5; zu(l, ZU); return echt; }).map(l => { const P = l.map(j => [j % W + x0 - 1, ((j / W) | 0) + z0 - 1]), m = P.length; return { x: P.reduce((s, p) => s + p[0], 0) / m + 0.5, z: P.reduce((s, p) => s + p[1], 0) / m + 0.5, breite: m, pts: P }; });
}
// gerade Linie zwischen zwei Kacheln, ohne die beiden selbst: So zieht man die fehlende Mauer am kürzesten
function strich(a, b, W) { if (a === undefined || b === undefined) return null; const ax = a % W, az = (a / W) | 0, dx = b % W - ax, dz = ((b / W) | 0) - az, m = Math.max(Math.abs(dx), Math.abs(dz)), L = []; for (let i = 1; i < m; i++) L.push((az + Math.round(dz * i / m)) * W + ax + Math.round(dx * i / m)); return L; }

// ---------- Alles zusammen ----------
// Was an Mauer da ist, ohne die Suche nach Lücken: ein Durchgang über die Karte, billig genug für ein lebendiges Hinweisfenster. feld = [x0, z0, x1, z1] umfasst alles davon
export function bestand(w, pl) {
  const N = w.N, B = [1e9, 1e9, -1, -1], tore = []; let mauer = 0, tuerme = 0, graben = 0, s = null; const dehn = (a, c, b, d) => { if (a < B[0]) B[0] = a; if (c < B[1]) B[1] = c; if (b > B[2]) B[2] = b; if (d > B[3]) B[3] = d; }, matt = (hp, mhp, x, z, art) => { s = { x, z, anteil: Math.max(0, Math.min(1, hp / (mhp || 1))), hp, art }; };
  for (let i = 0; i < w.wk.length; i++) { if (w.wk[i] && w.wown[i] === pl) { const x = i % N, z = (i / N) | 0; mauer++; dehn(x, z, x, z); if (!s || w.whp[i] < s.hp - 0.5) matt(w.whp[i], w.wallHp(i), x + 0.5, z + 0.5, WALL_BY_K[w.wk[i]].id); } if (w.moat[i] === 2 && w.moatOwn[i] === pl) graben++; }
  for (const b of w.blds) { if (b.pl !== pl || b.att || b.gone || !amRing(b)) continue; dehn(b.x, b.z, b.x + b.w - 1, b.z + b.d - 1); if (BLD[b.t].tower && b.prog >= 1) tuerme++; if (b.gate) { tore.push({ id: b.id, x: b.cx, z: b.cz, offen: b.gate.m === 1, bruch: !!b.gate.br }); if (!s || b.hp < s.hp - 0.5) matt(b.hp, b.mhp, b.cx, b.cz, b.t); } }
  return { mauer, hat: mauer >= MIND, tore, schwach: s, tuerme, graben, feld: B };
}
export function ringCheck(w, pl) {
  const { feld, ...r } = bestand(w, pl), p = w.pl[pl], k = p && w.bld(p.keep); r.zu = false; r.luecken = []; r.zahl = 0; if (!k) return r; const t = tuer(w, k); r.zu = schutzraum(w, t).innen; if (r.zu || !r.hat) return r;
  const L = luecken(w, pl, k, t, feld), nah = q => (q.x - k.cx) ** 2 + (q.z - k.cz) ** 2; r.zahl = L.length; r.luecken = L.sort((a, b) => nah(a) - nah(b)).slice(0, HOECHST); return r;
}
