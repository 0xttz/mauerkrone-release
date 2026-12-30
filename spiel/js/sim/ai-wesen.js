// Das Wesen der Burgherren: woran man jeden erkennt, ohne seinen Namen zu lesen. Womit er kommt, wann er kommt und wen er straft.
// Nur Zusätze zu ai-war.js und ai-eco.js. Gemerkt wird in p.brain.w (reines JSON, alte Spielstände haben die Felder nicht), Zufall nur über w.rng. Die Zahlen je Burgherr stehen in js/data/lords.js, was er sagt, in ai-worte.js.
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { ent, clamp, worth } from './ai-util.js';
import { schirmgasse } from './ai-danzig.js';

const HILF = new Set(['engineer', 'ladder', 'sapper', 'medic', 'banner']);
export const soeldner = t => !!UNITS[t].merc && !HILF.has(t);

// ---------- Womit er kommt ----------
// Was fehlt seinem Heer am meisten? mix = gewünschte Anteile, have = was schon da ist, darf(t) = lässt sich gerade ausheben.
// Wovon er schon genug hat, steht nicht auf der Liste: Lieber wartet er auf den nächsten Langspießer, als die Lücke mit irgendwem zu füllen
export function bedarf(mix, have, darf) {
  const L = ent(mix).filter(([t]) => darf(t)); let s = 0, n = 0; for (const [t, v] of L) if (!HILF.has(t)) { s += v; n += have[t] || 0; }
  return L.map(([t, v]) => [t, HILF.has(t) ? 0.5 : v / s * (n + 2) - (have[t] || 0)]).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1]).map(q => q[0]);
}
// Söldner nimmt er nur, wenn er das ohnehin tut oder das eigene Volk nicht reicht, und dann seine, nicht irgendwelche
export const werbung = (S, mix, have, levy, sold, darf) => bedarf(levy ? mix : { ...S.L.sold?.[1], ...mix }, have, t => darf(t) && (soeldner(t) ? sold : HILF.has(t) || levy));
export function soldFrei(S, want, sorge) { let n = 0; for (const u of S.mine) if (soeldner(u.u)) n++; const a = S.L.sold?.[0] ?? 0.2; return n < (a && a * (S.V.skill > 0.8 ? 1.3 : 1) + clamp((S.p.gold - 6000) / 20000, 0, 0.1) + (sorge ? 0.35 : 0)) * want; } // volle Truhen: ein paar mehr, aber nie die Hälfte des Heeres. Nur wenn der Mensch nebenan aufrüstet (ai-vorsicht.js), greift er tiefer in die Truhe; wer nie Söldner nimmt, bleibt dabei
// Wenn gar nichts mehr geht: das Billigste aus seinem eigenen Heer, in höchster Not jeder
export const notnagel = (S, not) => { const M = { ...S.L.army.guard, ...S.L.army.assault }, L = Object.keys(M).filter(t => !UNITS[t].merc && UNITS[t].gold < 30).sort((a, b) => worth(a) - worth(b)); return not ? [...new Set([...L, 'spearman', 'archer', 'militia'])] : L; };

export const masse = S => S.L.masse || 1;
// Was ein Mann seines Sturmheeres im Schnitt wert ist (Gold samt Waffen)
const KW = new Map(); export function kopfwert(L) { let v = KW.get(L); if (v === undefined) { let s = 0, n = 0; for (const [t, k] of ent(L.army.assault)) if (!HILF.has(t)) { s += worth(t) * k; n += k; } KW.set(L, v = s / (n || 1)); } return v; }
// Köpfe unter Waffen: Wer teure Leute hat, kommt mit weniger aus, das Aufgebot darf größer sein. Der Wert des Heeres bleibt so auf jeder Stufe ähnlich
export const kopfzahl = S => clamp(Math.sqrt(85 / kopfwert(S.L)), 0.8, 1.4);
// So lange vor dem Termin fängt er an auszuheben. Ein doppelt so großer Haufen braucht länger: Es ziehen nur so viele Leute zu, wie eben zuziehen
export const vorlauf = S => 5200 * clamp(masse(S), 1, 1.9);
// Mehr Leute, als das Land unter Waffen stellen kann, kommen auch durch Warten nicht zusammen. Söldner zählen extra
export const hergeben = S => (S.B.w.land ? S.B.w.land / Math.max(0.2, 1 - (S.L.sold?.[0] ?? 0.2)) : 1e9);
// Wer viele Schlechte schickt, zählt Köpfe statt Rüstungen und hält sich deshalb für stärker, als er ist: Einer von seinen gilt ihm so viel wie einer auf der Mauer
export const schaetzt = (S, wert, n, F) => (masse(S) > 1.5 ? Math.max(wert, n * (F?.n ? F.def / F.n : 58)) : wert);

// Wer zieht mit? Von jeder Sorte so viele, wie sein Sturmheer verlangt. Posten bleiben, solange andere da sind, und genug Schützen halten zu Hause die Mauer
export function auszug(S, free, n) {
  const W = S.B.w, mix = S.L.army.assault, G = {}, take = {}, go = []; let bogen = -Math.ceil((free.length - n) * 0.6); for (const u of free) { (G[u.u] ||= []).push(u); if (UNITS[u.u].rng) bogen++; }
  let s = 0; for (const t in G) { G[t].sort((a, b) => (a.id in W.post) - (b.id in W.post) || b.hp / b.mhp - a.hp / a.mhp || a.id - b.id); s += mix[t] || 0.4; }
  while (go.length < n) {
    let b = null, bs = -1e9; for (const t in G) { if (!G[t].length || (UNITS[t].rng && bogen < 1)) continue; const v = (mix[t] || 0.4) / s * (go.length + 1) - (take[t] || 0) - (G[t][0].id in W.post ? 0.5 : 0); if (v > bs) { bs = v; b = t; } }
    if (bs < -1.2 && go.length >= n * 0.75 && masse(S) <= 1.5) break; // lieber ein paar weniger als ein zusammengewürfelter Haufen. Adelheid nimmt alle mit
    if (!b) { if (bogen >= 1e6 || go.length >= n * 0.75) break; bogen = 1e9; continue; } go.push(G[b].shift()); take[b] = (take[b] || 0) + 1; if (UNITS[b].rng) bogen--; // sind die Nahkämpfer alle, zieht er mit etwas weniger los; fehlt mehr als ein Viertel, gehen eben Schützen mit
  }
  return go;
}
// Schirmwände auch auf mittlerer Stufe, wenn sie zu ihm gehören. Aufruf nach kit(); je Wand ein Rüstmeister mehr
export function schirm(S, A, lage) {
  if (lage) return schirmgasse(S, A, lage); // Vor der Mauer nur noch das vorhandene Gerät führen
  if (masse(S) > 1.5) A.mut = Math.min(A.mut ?? 1, 0.7);
  const n = S.L.schirm || 0;
  if (!n || A.two || S.V.skill < 0.5) return;
  if (!A.e.includes('mantlet')) {
    if (!S.own.some(b => b.t === 'siegeyard' && b.prog >= 1) || S.p.rank < (UNITS.engineer.rank || 1)) return;
    for (let i = 0; i < n; i++) A.e.push('mantlet');
    A.need.engineer = Math.max(A.need.engineer || 0, A.e.reduce((s, e) => s + UNITS[e].crew, 0));
  }
  schirmgasse(S, A);
}

// ---------- Wann er kommt ----------
export const reif = S => S.V.siege * (0.72 + S.tr.wait * 0.78); // frühester Termin: Die Geduld zieht die zehn weit auseinander
// Heute nicht: Die eine wartet auf den Schnee, der andere auf den Ersten des Monats
export function rastet(S) { const { w, L } = S; return L.zeit === 'winter' ? w.time().season !== 3 : L.zeit === 'monat' ? w.t % BAL.MONTH >= 400 : false; }
// Wer lange auf die Übermacht gewartet hat, verlangt irgendwann weniger davon: Nach einem Jahr reißt jedem die Geduld, gegen einen Menschen bleibt ein Rest Verstand. Wer nur im Winter zieht, darf dann nicht wählerisch sein
export const drang = (S, late, mensch) => clamp(1.06 - Math.max(0, late - BAL.YEAR * 0.2) / BAL.YEAR * 0.75, mensch ? 0.7 : 0.5, 1) * (S.L.zeit === 'winter' ? 0.85 : 1);
// So viel stärker als die Besatzung will er sein: Geduld hebt die Latte, Angriffslust senkt sie, und wer Mauern brechen kann, braucht weniger Leute
export const latte = S => 1.25 + S.tr.wait * 0.25 - S.tr.aggro * 0.15 - S.tr.siege * 0.15;

// ---------- Wen er straft ----------
// Wie treibt es der Nachbar? -1 mild … 0 wie alle … 1 Schinder, gewogen mit den Gewichten des Burgherrn (straft in lords.js)
const URTEIL = { tax: q => (q.tax > 4 ? (q.tax - 4) / 3 : (q.tax - 4) / 2), ration: q => (2 - q.ration) / 2, regime: q => (q.regime - 3) / 2.5, pop: q => (55 - q.pop) / 40 };
export function schuld(L, q) { const G = L.straft; if (!G) return 0; let s = 0, n = 0; for (const k in G) { s += clamp(URTEIL[k](q), -1, 1) * G[k]; n += G[k]; } return clamp(s / n * 1.25, -1, 1); }
// Die Akte über den Nachbarn: jede Woche ein Eintrag, das Mittel verschiebt den Termin. Der Schinder bekommt ihn früher (eile), der Milde später (nachsicht), beides in Jahren. In Missionen gilt das Drehbuch
export function akte(S, q) {
  const { w, L, B } = S, W = B.w; if (!L.straft || !q || w.mission || w.t % BAL.WEEK >= 10) return; const s = schuld(L, q); W.akte = W.ak === q.id ? W.akte * 0.8 + s * 0.2 : s; W.ak = q.id; if (!W.next) return;
  if (W.next !== W.vn) W.vs = 0; const v = Math.round((W.akte > 0 ? -(L.eile ?? 0.3) : -(L.nachsicht ?? 0.3)) * W.akte * BAL.YEAR); W.next = Math.max(1, W.next + v - (W.vs || 0)); W.vs = v; W.vn = W.next; // vn: der Termin, auf den vs schon angerechnet ist
}
