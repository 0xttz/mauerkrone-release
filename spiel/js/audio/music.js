// Musik: Besetzungen und Formen aller Stimmungen (Stueck) und der Spieler, der die fertigen Zeilen aneinanderhängt (Musik).
// Ein Stück liefert Zeile um Zeile. Jede Stimme einer Zeile wird im Hintergrund gerechnet (js/audio/werker.js) und hier nur noch gestartet.
// Stärke 0..1 blendet Stimmen auf Taktgrenzen ein und aus. Kein Stück kommt zweimal: jedes wird frisch erfunden, nur das Titellied kehrt wieder.
import { estampie, MODUS, verziere, kern, gegen, begleitung, schlaege, noten, zeitkarte, wahl, Zufall, hz } from './komponist.js';
import { kl, db } from './dsp.js';
const { max, min, sin, PI, abs, floor } = Math;
export const SR = 32000, VOR = 0.5; // Abtastrate der Stimmen, Vorlauf jeder Zeile für Auftakte und Vorschläge

// ---------- Zeile und Rollen ----------
class Zeile {
  constructor(S, takte, { e = S.e, frei = S.frei, ende = S.ende, drang = 0, kraft = 1 } = {}) { this.T = takte; this.kraft = kraft; this.Z = zeitkarte(S.R, takte, e, { frei, ende, drang }); this.sek = this.Z(takte * 6); this.takte = Array.from({ length: takte + 1 }, (_, i) => this.Z(i * 6)); this.stimmen = []; }
  // von: Stärke, ab der die Stimme mitspielt; g dB; p Platz links-rechts; h Hallanteil
  dazu(n, N, { von = 0, g = 0, p = 0, h = 0.3, o, nach = n === 'glocke' ? 4.5 : 1.5 } = {}) { N = N.filter(x => x.t > -VOR + 0.01).map(x => ({ ...x, t: x.t + VOR, v: min(1, x.v * (this.kraft || 1)) })).sort((a, b) => a.t - b.t); if (N.length) this.stimmen.push({ n, N, von, g, p, h, o, sek: VOR + this.sek + nach }); return this; }
}
const ART = { fiedel: 'bogen', chor: 'chor', floete: 'zunge', schalmei: 'zunge', busine: 'zunge', portativ: 'bogen' };
const RUFE = [[[7, 1], [7, 1], [7, 1], [11, 3], [7, 1], [11, 2], [14, 3]], [[11, 2], [7, 1], [11, 3], [14, 5]], [[7, 2], [7, 1], [11, 2], [11, 1], [14, 3], [11, 3]], [[14, 3], [11, 1], [11, 1], [11, 1], [14, 5]], [[4, 1], [7, 2], [11, 3], [7, 3], [11, 3]]]; // Naturtöne auf d
const ROLLE = {
  mel: (S, Z, L, P, n, o, w) => noten(S.R, o.zier && (w || o.zier > 0.3) ? verziere(S.R, L, o.zier) : L, Z.Z, { okt: o.okt || 0, v: o.v || 0.7, art: ART[n] || 'zupf', spaet: o.spaet || 0, laut: o.l }),
  kern: (S, Z, L, P, n, o) => noten(S.R, kern(L, o.lang || 3), Z.Z, { okt: o.okt || 0, v: o.v || 0.6, art: ART[n] || 'zupf', spaet: o.spaet ?? 0.012, laut: o.l }),
  gegen: (S, Z, L, P, n, o) => noten(S.R, gegen(L, S.M.f), Z.Z, { okt: o.okt || 0, v: o.v || 0.6, art: ART[n] || 'zupf', spaet: o.spaet ?? 0.01, laut: o.l }),
  begl: (S, Z, L, P, n, o, w, k) => begleitung(S.R, P, Z.Z, S.M.f, Array.isArray(o.m) ? o.m[(k + w) % o.m.length] : o.m || 'wiege', { v: o.v || 0.55, okt: o.okt || 0 }),
  bord: (S, Z, L, P, n, o) => [{ t: -0.25, d: Z.sek + 0.45, F: (o.F || S.M.bord).map(s => hz(s)), v: o.v || 0.6, weich: o.weich || 0.45 }],
  halt: (S, Z, L, P, n, o) => { const A = [], q = o.alle || 2; for (let i = 0; i < Z.T; i += q) A.push({ t: Z.Z(i * 6) + 0.02, d: Z.Z(min(Z.T, i + q) * 6) - Z.Z(i * 6) - 0.12, f: hz((o.F || S.M.bord)[(o.wahl || 0)] + (o.okt || 0)), v: o.v || 0.5, l: o.l?.[i % o.l.length] || 'o', m: 'm' }); return A; },
  schlag: (S, Z, L, P, n, o) => schlaege(S.R, Z.T, Z.Z, o.m, { v: o.v || 0.7, wechsel: o.wechsel, jede: o.jede || 4 }),
  gel: (S, Z, L, P, n, o) => { const A = []; for (let i = o.ab0 || 0; i < Z.T; i += o.alle || 4) A.push({ t: Z.Z(i * 6), s: 'D', f: hz(o.s ?? S.M.f), v: (o.v || 0.5) * S.R.r(0.85, 1), T: o.T || 5, d: 1 }); return A; },
  ruf: (S, Z, L, P, n, o) => { const F = S.R.p(RUFE), p0 = (o.bei || 0) * 6; let p = 0; return noten(S.R, F.map(([s, d]) => { const x = { p: p0 + p, n: d, s, h: 1 }; p += d; return x; }).filter(x => x.p < Z.T * 6), Z.Z, { okt: 0, v: o.v || 0.8, art: 'zunge', betont: 0.18, kurz: 0.9 }); },
};
// Eine Zeile mit allen Stimmen, die in diesem Punctum (k) und Durchgang (w: 0 offen, 1 geschlossen) dran sind
function spiel(S, L, plan, besetzung, { k = 0, w = 0, ...z } = {}) {
  const Z = new Zeile(S, plan.length, { kraft: 0.93 + 0.05 * min(k, 2) + 0.03 * w, ...z }); for (const [n, rolle, o = {}] of besetzung) { if (k < (o.ab || 0) || k > (o.bis ?? 99) || (o.w !== undefined && o.w !== w)) continue; const oo = n === 'fiedel' && o.leer ? { leer: hz(S.M.f - 3 + (o.okt || 0)) } : n === 'leier' && o.schnarr ? { schnarr: schlaege(S.R, Z.T, Z.Z, o.schnarr, { v: 0.6 }).map(x => [x.t + VOR, x.v]) } : o.o; Z.dazu(n, ROLLE[rolle](S, Z, L, plan, n, o, w, k), { ...o, o: oo }); } return Z;
}
const lied = t => { let p = 0; return t.split(/\s+/).map(x => { const [s, n = 1] = x.split(':').map(Number), r = { p, n, s, h: p % 3 === 0 ? 1 : 0 }; p += n; return isNaN(s) ? null : r; }).filter(Boolean); };
// Das Lied von der Mauerkrone (eigene Weise, dorisch, Barform): Stollen, Stollen, Abgesang
const STOLLEN = lied('7:2 8 9:2 8 7:3 11:3 10:2 9 8:2 9 8:5 _ 7:2 8 9:2 10 11:3 13:2 12 11 10 9 8:2 6 7:3 7:2 _'), STOLLEN_P = ['T', 'T', 'C', 'V', 'T', 'M', 'C', 'T'];
const ABGESANG = lied('14:3 13:2 14 11:3 11:2 12 13:2 12 11:2 10 11:5 _ 9:2 10 11:2 9 10:2 8 6:3 7 8 9 8:2 6 7:3 7:2 _'), ABGESANG_P = ['T', 'V', 'C', 'V', 'M', 'C', 'TC', 'T'];
const vor = (S, plan, B, o) => spiel(S, [], plan, B, { kraft: 0.88, ...o }); // Vorspiel, Zwischenspiel, Nachklang ohne Melodie

// ---------- Formen ----------
// Friedliche Stücke je Jahreszeit: Frühling, Sommer, Herbst, Winter
const FRIEDEN = [
  { tempo: [68, 76], stil: 'ruhig', mod: [['mixolydisch', 3], ['dorisch', 1.5]], B: m => [['floete', 'mel', { zier: 0.28, v: 0.62, h: 0.42, p: -0.12, bis: 0 }], ['psalter', 'mel', { zier: 0.3, v: 0.62, h: 0.4, p: -0.15, ab: 1, bis: 1, w: 0 }], ['floete', 'mel', { zier: 0.28, v: 0.62, h: 0.42, p: -0.12, ab: 1, bis: 1, w: 1 }], ['floete', 'mel', { zier: 0.3, v: 0.64, h: 0.42, p: -0.12, ab: 2 }], ['harfe', 'begl', { m, g: 0, p: 0.28 }], ['psalter', 'kern', { von: 0.3, w: 1, g: -4, p: -0.4, v: 0.5, ab: 2 }], ['fiedel', 'gegen', { von: 0.4, ab: 1, w: 1, g: -7, p: 0.12, v: 0.5, h: 0.4 }], ['schellen', 'schlag', { von: 0.5, ab: 2, m: ['D.....', '...t..'], g: -6, p: 0.4 }]] },
  { tempo: [72, 80], stil: 'ruhig', mod: [['dorisch', 2], ['mixolydisch', 2]], B: m => [['fiedel', 'mel', { zier: 0.25, v: 0.64, g: -1, h: 0.36, p: -0.15, leer: 1, bis: 1 }], ['floete', 'mel', { zier: 0.25, ab: 2, bis: 2, v: 0.64, h: 0.4, p: -0.1 }], ['fiedel', 'mel', { zier: 0.3, v: 0.68, g: -1, h: 0.36, p: -0.15, leer: 1, ab: 3 }], ['laute', 'begl', { m, g: 0, p: 0.25 }], ['harfe', 'kern', { von: 0.35, w: 1, g: -4, p: 0.42, v: 0.5 }], ['fiedel', 'gegen', { von: 0.4, ab: 2, bis: 2, w: 1, g: -6, p: 0.1, v: 0.5 }], ['trommel', 'schlag', { von: 0.42, ab: 1, m: ['D..t..', 'D..t.k'], g: -4, h: 0.2, v: 0.6 }]] },
  { tempo: [58, 65], stil: 'ruhig', mod: [['aeolisch', 2], ['dorisch', 2]], B: m => [['laute', 'mel', { zier: 0.35, v: 0.7, g: 1, h: 0.3, p: -0.1, bis: 1 }], ['fiedel', 'mel', { zier: 0.25, v: 0.6, g: -1, h: 0.4, p: -0.12, ab: 2, bis: 2 }], ['laute', 'kern', { v: 0.6, g: -3, h: 0.3, p: 0.12, ab: 2, bis: 2 }], ['laute', 'mel', { zier: 0.35, v: 0.7, g: 1, h: 0.3, p: -0.1, ab: 3 }], ['harfe', 'begl', { m: ['karg', 'schlicht', 'wiege'], g: -1, p: 0.3 }], ['leier', 'bord', { von: 0.3, g: -8, p: 0.1, v: 0.5, h: 0.4 }], ['fiedel', 'gegen', { von: 0.35, ab: 1, bis: 1, w: 1, g: -5, p: 0.2, v: 0.55, h: 0.42 }], ['trommel', 'schlag', { von: 0.5, ab: 1, m: ['d.....', 'd..k..'], g: -4 }]] },
  { tempo: [50, 56], stil: 'karg', mod: [['aeolisch', 3], ['dorisch', 1]], B: () => [['psalter', 'mel', { zier: 0.2, v: 0.58, h: 0.55, p: -0.1, g: 1, bis: 0 }], ['harfe', 'mel', { zier: 0.2, v: 0.64, h: 0.5, p: -0.1, g: 2, ab: 1, bis: 1 }], ['psalter', 'mel', { zier: 0.25, v: 0.6, h: 0.55, p: -0.1, g: 1, ab: 2 }], ['harfe', 'begl', { m: ['karg', 'schlicht'], g: 1, p: 0.3, h: 0.45, v: 0.5 }], ['chor', 'halt', { von: 0.35, ab: 1, alle: 4, wahl: 0, l: ['m', 'u'], g: 0, h: 0.7, v: 0.45 }], ['floete', 'kern', { von: 0.45, ab: 1, w: 1, lang: 6, g: -6, p: 0.35, h: 0.7, v: 0.5 }]] },
];
const FORM = {
  *menu(S) {
    const { R } = S; S.M = MODUS.dorisch; S.tempo(R.r(61, 66)); S.frei = 0.036; S.ende = 0.13; S.pause = R.r(6, 12); const ha = { g: 0, p: 0.28, h: 0.4 }, dr = ['leier', 'bord', { von: 0.3, g: -8, h: 0.4, v: 0.5 }], tr = ['trommel', 'schlag', { von: 0.4, m: ['D..t..', 'D..t.k'], g: -4, h: 0.25, v: 0.62 }], ch = ['chor', 'kern', { von: 0.35, lang: 6, okt: -7, l: ['o', 'a', 'o', 'u'], g: -3, h: 0.6, v: 0.55 }];
    yield vor(S, ['T', 'C', 'T', 'V'], [['harfe', 'begl', { ...ha, m: 'perlen', g: 1 }], dr, ['glocke', 'gel', { s: 7, alle: 4, g: -6, h: 0.8, v: 0.5 }]]);
    if (S.lauf % 2) { // dazwischen etwas frei Erfundenes im selben Ton
      S.M = MODUS[wahl(R, [['mixolydisch', 1], ['dorisch', 1]])]; const P = estampie(R, S.M, 'ruhig', { puncta: 3 }), m = R.p(['wiege', 'perlen']); for (let k = 0; k < 3; k++) for (const w of [0, 1]) yield spiel(S, w ? P[k].zu : P[k].offen, w ? P[k].planZ : P[k].planO, [['laute', 'mel', { zier: 0.35, bis: 0, h: 0.35, p: -0.1, g: 1 }], ['floete', 'mel', { zier: 0.25, ab: 1, bis: 1, h: 0.42, p: -0.1, v: 0.62 }], ['fiedel', 'mel', { zier: 0.25, ab: 2, h: 0.36, p: -0.15, leer: 1, g: -1 }], ['harfe', 'begl', { ...ha, m }], dr, ['fiedel', 'gegen', { von: 0.4, ab: 1, bis: 1, w: 1, g: -8, p: 0.1, h: 0.4 }], ['chor', 'halt', { von: 0.45, ab: 2, alle: 2, wahl: 0, l: ['o', 'u'], g: -10, h: 0.6 }], [...tr.slice(0, 2), { ...tr[2], ab: 1 }]], { k, w }); S.M = MODUS.dorisch;
    } else {
      yield spiel(S, STOLLEN, STOLLEN_P, [['floete', 'mel', { v: 0.6, h: 0.42, p: -0.1 }], ['harfe', 'begl', { ...ha, m: 'wiege' }], dr]);
      yield spiel(S, STOLLEN, STOLLEN_P, [['floete', 'mel', { v: 0.64, zier: 0.22, h: 0.42, p: -0.1 }], ['harfe', 'begl', { ...ha, m: 'perlen' }], ['fiedel', 'kern', { von: 0.3, okt: -7, g: -6, p: 0.12, h: 0.4, v: 0.55 }], dr, tr], { w: 1 });
      yield spiel(S, ABGESANG, ABGESANG_P, [['fiedel', 'mel', { v: 0.7, g: -0.5, h: 0.4, p: -0.15 }], ['floete', 'kern', { von: 0.35, okt: 0, g: -5, p: 0.2, h: 0.5, v: 0.55 }], ['harfe', 'begl', { ...ha, m: 'perlen' }], ch, tr]);
      yield vor(S, ['T', 'C', 'S', 'V'], [['harfe', 'begl', { ...ha, m: 'weit' }], dr, ['glocke', 'gel', { s: 11, alle: 4, g: -8, h: 0.8 }]]);
    }
    yield spiel(S, STOLLEN, STOLLEN_P, [['psalter', 'mel', { v: 0.64, h: 0.4, p: -0.18, zier: 0.35 }], ['laute', 'begl', { ...ha, m: 'wiege' }], ['fiedel', 'gegen', { von: 0.3, g: -5, p: 0.15, h: 0.42, v: 0.55 }], ['chor', 'halt', { von: 0.4, alle: 2, wahl: 0, l: ['m'], g: -10, h: 0.6 }]]);
    yield spiel(S, STOLLEN, STOLLEN_P, [['floete', 'mel', { v: 0.66, zier: 0.3, h: 0.42, p: -0.2, g: -1 }], ['fiedel', 'mel', { v: 0.62, h: 0.4, p: 0.15, spaet: 0.014, g: -3, leer: 1 }], ['laute', 'begl', { ...ha, m: 'perlen' }], dr, tr, ch], { w: 1 });
    yield spiel(S, ABGESANG, ABGESANG_P, [['fiedel', 'mel', { v: 0.74, h: 0.4, p: -0.15, leer: 1 }], ['floete', 'mel', { okt: 0, v: 0.6, g: -3, p: 0.2, h: 0.45, zier: 0.35 }], ['harfe', 'begl', { ...ha, m: 'perlen', g: 1 }], dr, tr, ['chor', 'mel', { von: 0.35, okt: -7, l: ['o', 'a', 'o', 'e', 'a'], g: -5, h: 0.6, v: 0.62 }], ['glocke', 'gel', { s: 0, alle: 8, g: -4, h: 0.8, T: 6 }]], { ende: 0.24 });
    yield vor(S, ['T', 'T'], [['harfe', 'begl', { ...ha, m: 'perlen' }], dr, ['glocke', 'gel', { s: 7, alle: 8, g: -6, h: 0.8 }]], { ende: 0.4 });
  },
  *peace(S) {
    const { R } = S, F = FRIEDEN[S.jahr % 4], art = wahl(R, F.mod); S.M = MODUS[art]; S.tempo(R.r(...F.tempo)); S.frei = 0.045; S.ende = 0.15; S.pause = R.r(28, 60); const m = R.p([['wiege', 'perlen'], ['schlicht', 'wiege'], ['wiege', 'weit'], ['ruhe', 'perlen']]), B = F.B(m), P = estampie(R, S.M, F.stil, { puncta: 3 + R.i(2) }), be = B.filter(b => b[1] === 'begl' || b[1] === 'bord');
    yield vor(S, R.p([['T', 'T'], ['T', 'C', 'T', 'T'], ['T', 'V']]), be); for (let k = 0; k < P.length; k++) for (const w of [0, 1]) yield spiel(S, w ? P[k].zu : P[k].offen, w ? P[k].planZ : P[k].planO, B, { k, w }); yield vor(S, ['T', 'T'], be, { ende: 0.45 });
  },
  *night(S) {
    const { R } = S, tief = R.ja(0.5); S.M = MODUS[wahl(R, [['aeolisch', 2], ['dorisch', 2]])]; S.tempo(R.r(43, 49)); S.frei = 0.06; S.ende = 0.22; S.pause = R.r(35, 80); const P = estampie(R, S.M, 'karg', { puncta: 2, konturen: ['fall', 'welle'], umfang: [-1, 7] }), B = [[tief ? 'laute' : 'harfe', 'mel', { v: 0.56, h: 0.55, p: -0.1, g: 2 }], ['harfe', 'begl', { m: 'karg', v: 0.45, g: -1, p: 0.3, h: 0.5 }], ['floete', 'kern', { von: 0.45, ab: 1, w: 1, lang: 6, g: -6, h: 0.8, v: 0.45, p: 0.3 }], ['chor', 'halt', { von: 0.6, ab: 1, alle: 4, l: ['m'], g: -1, h: 0.8, v: 0.4 }]];
    yield vor(S, ['T', 'T'], [B[1]]); for (let k = 0; k < 2; k++) for (const w of [0, 1]) yield spiel(S, w ? P[k].zu : P[k].offen, w ? P[k].planZ : P[k].planO, B, { k, w }); yield vor(S, ['T'], [B[1]], { ende: 0.6 });
  },
  // Fest: abwechselnd die lauten Spielleute draußen und die leisen in der Halle
  *feast(S) {
    const { R } = S, laut = S.lauf % 2 === 0; S.M = MODUS[wahl(R, [['dorisch', 2], ['mixolydisch', 2]])]; S.tempo(R.r(114, 126)); S.frei = 0.008; S.ende = 0.03; S.pause = R.r(2, 5); const P = estampie(R, S.M, 'tanz', { puncta: 5, konturen: ['bogen', 'fall', 'hoch', 'welle', 'bogen'] }), fuell = ['DtDtDt', 'D.tttt', 'DttDDD'];
    const B = laut ? [['schalmei', 'mel', { zier: 0.35, v: 0.7, p: -0.15, h: 0.25 }], ['leier', 'bord', { g: -5, p: 0.2, schnarr: ['D..D..'], h: 0.25, weich: 0.2 }], ['trommel', 'schlag', { m: ['D.tD.t', 'D.tDtt'], wechsel: fuell, g: -4, h: 0.15, v: 0.75 }], ['schalmei', 'gegen', { von: 0.45, ab: 2, w: 1, g: -7, p: 0.3, v: 0.6 }], ['floete', 'mel', { von: 0.35, ab: 1, w: 1, okt: 7, g: -8, p: 0.35, v: 0.55, zier: 0.4, h: 0.35 }], ['schellen', 'schlag', { ab: 1, m: ['D..D..', 'D..Dt.'], g: -2, p: 0.4, v: 0.8 }], ['pauke', 'schlag', { von: 0.5, ab: 3, m: ['D..a..', 'D..aDa'], g: -7, p: -0.3 }], ['hand', 'schlag', { von: 0.3, ab: 2, m: ['...D..'], g: 2, p: -0.35, h: 0.4 }]]
      : [['fiedel', 'mel', { zier: 0.35, v: 0.72, p: -0.15, h: 0.28, leer: 1 }], ['laute', 'begl', { m: 'schlag', g: -2, p: 0.25, h: 0.2, v: 0.6 }], ['trommel', 'schlag', { m: ['D.tD.t', 'D.kD.t'], wechsel: fuell, g: -6, h: 0.18, v: 0.65 }], ['floete', 'mel', { von: 0.3, ab: 1, w: 1, okt: 7, g: -7, p: 0.3, v: 0.55, zier: 0.45, h: 0.35 }], ['psalter', 'kern', { von: 0.45, ab: 2, okt: 7, g: -5, p: 0.45, v: 0.55 }], ['schellen', 'schlag', { von: 0.35, ab: 2, m: ['D..D..'], g: -3, p: 0.4, v: 0.7 }], ['hand', 'schlag', { von: 0.3, ab: 3, m: ['...D..', '...D.D'], g: 2, p: -0.35, h: 0.4 }]];
    yield vor(S, ['T', 'T'], B.filter(b => ['bord', 'begl'].includes(b[1]) || b[0] === 'trommel').map(b => [b[0], b[1], { ...b[2], ab: 0, wechsel: null }])); for (let k = 0; k < 5; k++) for (const w of [0, 1]) yield spiel(S, w ? P[k].zu : P[k].offen, w ? P[k].planZ : P[k].planO, B, { k, w, ende: k === 4 && w ? 0.3 : S.ende });
  },
  // Spannung: liegende Töne, Herzschlag, kleine Sekunden. Läuft, solange der Feind in der Nähe ist
  *tension(S) {
    const { R } = S; S.M = MODUS.phrygisch; S.tempo(R.r(76, 84)); S.frei = 0.01; S.ende = 0; S.pause = 0; const MOT = [[[8, 6], [9, 3], [8, 9]], [[8, 3], [9, 2], [8, 1], [7, 3], [8, 9]], [[12, 6], [13, 3], [12, 3], [11, 6]], [[8, 3], [10, 3], [9, 6], [8, 6]], [[12, 3], [13, 1], [12, 1], [11, 1], [12, 6], [9, 3], [8, 6]], [[5, 6], [6, 3], [5, 9]]];
    for (let i = 0; ; i++) {
      const Z = new Zeile(S, 4), F = R.p(MOT), linie = (L, okt, v, art, o) => { let p = o || 0; return noten(R, L.map(([s, n]) => { const x = { p, n, s, h: 1 }; p += n; return x; }).filter(x => x.p < 24), Z.Z, { okt, v, art, bogen: 0.4, streu: 0.02 }); };
      Z.dazu('leier', ROLLE.bord(S, Z, [], [], '', { F: i % 4 === 3 ? [-6, -1] : [-6, -2], weich: 1.1, v: 0.6 }), { g: -5, h: 0.45 });
      Z.dazu('heer', schlaege(R, 4, Z.Z, R.p([['d.d...', 'd.....'], ['d.d...'], ['d.d...', 'd.d..d']]), { v: 0.6 }), { von: 0.1, g: 0, h: 0.35 });
      Z.dazu('chor', [{ t: 0.05, d: Z.Z(11), f: hz(-2), v: 0.5, l: 'm', m: 'm' }, { t: Z.Z(12), d: Z.Z(18) - Z.Z(12) - 0.05, f: hz(R.p([-1, -1, -3])), v: 0.55, l: 'u', b: 1 }, { t: Z.Z(18), d: Z.Z(23) - Z.Z(18), f: hz(-2), v: 0.45, l: 'm', b: 1 }], { von: 0.3, g: -3, h: 0.65, p: 0.1 });
      if (i % 2) Z.dazu('fiedel', linie(F, R.ja(0.5) ? -7 : 0, 0.55, 'bogen', R.p([0, 3, 6])), { von: 0.4, g: -4, h: 0.5, p: -0.25 }); else if (i) Z.dazu('schalmei', linie([[8, 5], [9, 1], [8, 6]], -7, 0.45, 'zunge', 6), { von: 0.6, g: -5, h: 0.7, p: 0.3 });
      const O = []; for (let b = 0; b < 4; b++) for (const [p, s, v] of [[0, 1, 1], [2, -2, 0.7], [3, b === 3 ? 0 : 2, 0.85], [5, 1, 0.6]]) O.push({ p: b * 6 + p, n: 1.5, s, h: 1, v }); Z.dazu('harfe', noten(R, O, Z.Z, { okt: 0, v: 0.5, bogen: 0.05 }), { von: 0.5, g: -6, p: 0.3, h: 0.35 });
      Z.dazu('pauke', schlaege(R, 4, Z.Z, ['......', '....d.', '......', 'd..ada'], { v: 0.6 }), { von: 0.65, g: -1, p: -0.2, h: 0.35 }); if (i % 3 === 0) Z.dazu('glocke', [{ t: Z.Z(0), s: 'D', f: hz(-6), v: 0.6, T: 6, d: 1 }], { von: 0.25, g: -1, h: 0.7, nach: 2 }); yield Z;
    }
  },
  // Schlacht: Heertrommel und Pauken treiben, Schalmeien, Naturtrompeten, zuletzt der Chor
  *battle(S) {
    const { R } = S; S.M = MODUS.dorisch; S.tempo(R.r(118, 128)); S.frei = 0.006; S.ende = 0.012; S.pause = 0; const he = ['heer', 'schlag', { m: ['D..D..', 'D.dD..', 'D..D.d', 'D.dD.D'], wechsel: ['D.dDDD', 'DdDdDD', 'D..r..'], g: -1, h: 0.22, v: 0.85 }], pa = ['pauke', 'schlag', { von: 0.3, m: ['..aaDa', 'a.aaDa', '..aDaa', 'a.aDar'], g: -5, p: 0.25, h: 0.25, v: 0.7 }], le = ['leier', 'bord', { von: 0.15, g: -8, p: -0.2, schnarr: ['D..D.D'], h: 0.25, weich: 0.2 }], ru = (bei, von = 0.45) => ['busine', 'ruf', { von, bei, g: -3, p: -0.35, h: 0.45, v: 0.85 }], cho = (l, g = -4) => [['chor', 'kern', { von: 0.7, lang: 6, okt: -7, l, g, h: 0.5, v: 0.8, p: 0.05, o: { hell: 3200 } }], ['chor', 'gegen', { von: 0.8, okt: -7, l, g: g - 3, h: 0.5, v: 0.75, o: { n: 3, hell: 3000 } }]];
    yield vor(S, ['T', 'T'], [he, [...pa.slice(0, 2), { ...pa[2], von: 0 }], le], { kraft: 1 });
    for (let r = 0; ; r++) {
      const P = estampie(R, S.M, 'wild', { puncta: 3, konturen: R.p([['bogen', 'hoch', 'fall'], ['fall', 'stieg', 'hoch'], ['welle', 'hoch', 'bogen']]) });
      for (let k = 0; k < 3; k++) { for (const w of [0, 1]) yield spiel(S, w ? P[k].zu : P[k].offen, w ? P[k].planZ : P[k].planO, [he, pa, le, ['schalmei', 'mel', { von: 0.25, v: 0.8, zier: 0.25, g: -2, p: -0.1, h: 0.3 }], ['schalmei', 'gegen', { von: 0.6, w: 1, g: -6, p: 0.3, v: 0.7, h: 0.3 }], ...(w || k === 1 ? cho(['a', 'o']) : []), ...(k === 2 ? [ru(w ? 6 : 4)] : [])], { k, w });
        yield vor(S, k === 2 ? ['T', 'C', 'T', 'T'] : ['T', 'T'], [he, [...pa.slice(0, 2), { ...pa[2], m: ['D.aaDa', 'aaDaar'], g: -3 }], le, ru(0, 0.3), ['chor', 'halt', { von: 0.65, alle: 1, wahl: 1, l: ['o', 'a'], g: -4, h: 0.5, v: 0.8 }]], { kraft: 1 }); }
    }
  },
  *victory(S) {
    const { R } = S; S.M = MODUS.dorisch; S.tempo(R.r(92, 98)); S.frei = 0.01; S.ende = 0.05; S.pause = R.r(25, 45); const pa = ['pauke', 'schlag', { m: ['D.aD.a', 'D.aDaa'], wechsel: ['D..r..'], g: -5, p: 0.25, h: 0.3 }], he = ['heer', 'schlag', { m: ['D.....', 'D..d..'], g: -4, h: 0.3 }], gl = s => ['glocke', 'gel', { s, alle: 2, g: -3, h: 0.7, T: 5, p: 0.2 }], bu = bei => ['busine', 'ruf', { bei, g: -2, p: -0.3, h: 0.45, v: 0.85 }], so = ['schellen', 'schlag', { m: ['D..D..'], g: -2, p: 0.4 }];
    yield vor(S, ['T', 'T', 'T'], [bu(0), pa, he, gl(7)], { ende: 0.15, kraft: 1 }); yield spiel(S, STOLLEN, STOLLEN_P, [['schalmei', 'mel', { v: 0.74, h: 0.35, p: -0.1 }], ['busine', 'halt', { alle: 2, wahl: 2, g: -8, p: -0.3, h: 0.45 }], pa, he, so, ['leier', 'bord', { g: -7 }]]);
    yield spiel(S, STOLLEN, STOLLEN_P, [['schalmei', 'mel', { v: 0.76, h: 0.35, p: -0.12, zier: 0.3 }], ['schalmei', 'gegen', { g: -5, p: 0.3, v: 0.65, h: 0.35 }], ['chor', 'mel', { okt: -7, l: ['a', 'o', 'e'], g: -4, h: 0.55, v: 0.7 }], pa, he, so, gl(7)], { w: 1 });
    yield spiel(S, ABGESANG, ABGESANG_P, [['schalmei', 'mel', { v: 0.8, h: 0.35, p: -0.12 }], ['fiedel', 'mel', { g: -4, p: 0.25, v: 0.7, h: 0.4 }], ['chor', 'mel', { okt: -7, l: ['a', 'o', 'a'], g: -3, h: 0.55, v: 0.75 }], pa, he, so, gl(11), ['leier', 'bord', { g: -7 }]], { ende: 0.2 });
    yield vor(S, ['T', 'T', 'T'], [bu(0), ['pauke', 'schlag', { m: ['r..r..', 'D.....', '......'], g: -4, h: 0.4 }], he, gl(7), gl(0), ['chor', 'halt', { alle: 3, wahl: 1, l: ['a'], g: -4, h: 0.6, v: 0.7 }]], { ende: 0.5, kraft: 1 });
  },
  *defeat(S) {
    const { R } = S; S.M = MODUS.dorisch; S.tempo(R.r(41, 45)); S.frei = 0.05; S.ende = 0.22; S.pause = R.r(30, 60); const gl = ['glocke', 'gel', { s: 0, alle: 4, g: 3, h: 0.8, T: 7 }], ch = (l, g = 1) => ['chor', 'halt', { alle: 2, wahl: 0, l, g, h: 0.75, v: 0.5 }], ha = ['harfe', 'begl', { m: 'karg', v: 0.5, g: 0, p: 0.3, h: 0.5 }];
    yield vor(S, ['T', 'T'], [gl, ch(['m']), ['heer', 'schlag', { m: ['D.....', '......'], g: -1, h: 0.5, v: 0.6 }]]); yield spiel(S, STOLLEN, STOLLEN_P, [['fiedel', 'mel', { okt: -7, v: 0.6, h: 0.5, p: -0.1, leer: 1, g: 1 }], ha, ch(['m', 'u'], -1), gl]);
    yield spiel(S, ABGESANG.map(x => ({ ...x })), ABGESANG_P, [['floete', 'mel', { v: 0.5, h: 0.6, p: -0.1 }], ['fiedel', 'gegen', { okt: 0, g: -5, p: 0.15, h: 0.5, v: 0.5 }], ha, ch(['o', 'u'], -4), gl], { ende: 0.35 }); yield vor(S, ['T', 'T'], [gl, ha, ch(['m']), ['heer', 'schlag', { m: ['D.....', 'd.....'], g: -2, h: 0.5, v: 0.5 }]], { ende: 0.5 });
  },
  // Choral: freie Rede auf einem Ton, Vorsänger und Schola im Wechsel, später in Quarten
  *church(S) {
    const { R } = S; S.M = MODUS[wahl(R, [['dorisch', 2], ['mixolydisch', 1]])]; S.pause = R.r(9, 18); const f = S.M.bord[1] === 4 ? 0 : -4, F = S.M.bord, AN = [[0, 1, 2, 4], [0, 2, 4], [2, 3, 4], [0, -1, 0, 2, 4]], MI = [[5, 4, 3, 4], [3, 4, 5, 4], [5, 5, 4], [3, 2, 3, 4]], EN = [[3, 2, 1, 2, 0], [4, 3, 1, 2, 1, 0], [3, 1, 2, 0, 0], [2, 3, 2, 1, 0]];
    const vers = () => { const L = [], geh = (A, lang) => A.forEach((s, i) => L.push([s + f, i === A.length - 1 ? lang : R.ja(0.22) ? 1.5 : 1])), rez = n => { for (let i = 0; i < n; i++) L.push([4 + f + (R.ja(0.16) ? R.p([1, -1]) : 0), R.ja(0.25) ? 1.4 : 1]); }; geh(R.p(AN), 1.3); rez(2 + R.i(3)); geh(R.p(MI), 2.4); L.push(null); rez(2 + R.i(2)); geh(R.p(EN), 3.2); return L; };
    for (let i = 0; i < 6; i++) {
      const L = vers(), q = 0.44 * R.r(0.95, 1.06), chor = i % 2, Z = { T: 1, Z: null, stimmen: [], dazu: Zeile.prototype.dazu }, N = [], VO = ['a', 'e', 'o', 'u', 'i', 'o', 'e']; let t = 0.1, neu = 1, v = R.i(7), rest = 1; for (const x of L) { if (!x) { t += q * 1.3; neu = 1; continue; } const [s, d] = x; if (--rest <= 0 || neu) { rest = 1 + R.i(3); v = R.i(7); } const b = !neu && rest > 1 ? 1 : 0; N.push({ t, d: d * q * 0.97, s, v: 0.6 + 0.1 * sin(PI * kl(N.length / L.length)), l: VO[v], ...(b ? { b: 1 } : neu ? { m: 'm' } : {}) }); t += d * q * (1 + 0.05 * R.w()); neu = 0; }
      Z.sek = t + 1.1; Z.takte = [0, Z.sek]; const ton = (o, w = 1) => N.map(n => ({ ...n, f: hz(n.s + o), v: n.v * w })); Z.dazu('chor', ton(0), { h: 0.85, g: chor ? -3 : -4, p: chor ? 0 : -0.15, o: chor ? { n: 5 } : { n: 1, weit: 0 } }); if (chor && i > 2) Z.dazu('chor', N.map(n => { const s = n.s - 3; return { ...n, f: hz([2, 5].includes(((s % 7) + 7) % 7) && [2, 5].includes(((n.s % 7) + 7) % 7) ? s - 1 : s), v: n.v * 0.8 }; }), { h: 0.85, g: -7, p: 0.2, von: 0.3, o: { n: 3 } });
      if (i > 1) Z.dazu('portativ', [F[0] + (F[0] < -5 ? 7 : 0), F[1]].map((s, j) => ({ t: 0, d: Z.sek + 0.2, f: hz(s), v: j ? 0.3 : 0.42 })), { von: 0.35, g: -8, h: 0.7, p: 0.25 }); if (i === 0) Z.dazu('glocke', [{ t: 0, s: 'D', f: hz(7), v: 0.5, T: 6 }], { g: -2, h: 0.8, nach: 4 }); yield Z;
    }
  },
  *march(S) { yield* FORM.peace(S); },
  *intrigue(S) { yield* FORM.tension(S); },
};
// Namen aus dem Spiel und Verwandtes → Stimmung, Jahreszeit
const NAME = { menu: 'menu', peace: 'peace', march: 'march', intrigue: 'intrigue', night: 'night', feast: 'feast', tension: 'tension', tense: 'tension', battle: 'battle', victory: 'victory', defeat: 'defeat', church: 'church', winter: ['peace', 3], spring: ['peace', 0], summer: ['peace', 1], autumn: ['peace', 2] };
const NAHE = [[/schlacht|kampf|krieg|siege|belager|fight|war|attack|sturm/, 'battle'], [/spann|gefahr|danger|alarm|threat|raid|warn/, 'tension'], [/intrig|verrat|list|schatten|spion/, 'intrigue'], [/marsch|aufbruch|reise|wander|zug|march/, 'march'], [/fest|feast|markt|tanz|dance|hochzeit|wedding|fair|turnier/, 'feast'], [/kirche|messe|glaube|church|abbey|chapel|priest|choral/, 'church'], [/nacht|night|dunkel/, 'night'], [/sieg|win|triumph/, 'victory'], [/nieder|verlor|lose|loss|tod|death|trauer/, 'defeat'], [/titel|title|haupt|main|karte|credits/, 'menu'], [/winter|schnee|snow/, 'winter'], [/fr(ü|ue)hling|lenz/, 'spring'], [/sommer/, 'summer'], [/herbst/, 'autumn']];
export function stimmung(n) { n = String(n || 'peace').toLowerCase(); const x = NAME[n] || NAME[NAHE.find(([r]) => r.test(n))?.[1]] || 'peace'; return Array.isArray(x) ? { m: x[0], jahr: x[1] } : { m: x }; }
export const STIMMUNGEN = Object.keys(FORM);

export class Stueck {
  constructor(m, { seed = 1, jahr = 0, lauf = 0 } = {}) { this.R = new Zufall(seed); this.jahr = jahr; this.lauf = lauf; this.pause = 5; this.frei = 0.03; this.ende = 0.1; this.e = 0.3; this.M = MODUS.dorisch; this.nr = 0; this.art = m; this.lauf0 = FORM[m](this); }
  tempo(p) { this.e = 20 / p; } // Perfektionen in der Minute
  weiter() { const r = this.lauf0.next(); if (r.done) return null; const Z = r.value; return { sek: Z.sek, takte: Z.takte, stimmen: Z.stimmen, nr: this.nr++ }; }
}

// ---------- Der Spieler ----------
const RANG = { battle: 2, tension: 1 }, glatt = x => { x = kl(x); return x * x * (3 - 2 * x); }, anteil = (von, i) => (von <= 0 ? 1 : glatt((i - von + 0.1) / 0.16));
const RAUM = { saal: { sek: 2.1, vor: 0.018, dumpf: 0.5, hell: 6500, seed: 11 }, dom: { sek: 4.4, vor: 0.032, dumpf: 0.42, hell: 5200, seed: 12, weich: 0.06 } };
export class Musik {
  // bank: Werkbank aus werker.js (rechnet Zeilen und Hallräume), zufall: Startwerte
  constructor(ctx, ziel, bank, { zufall = Math.random } = {}) {
    this.ctx = ctx; this.bank = bank; this.zufall = zufall; this.aus = ctx.createGain(); this.aus.connect(ziel); this.nass = ctx.createGain(); this.nass.gain.value = 1; this.hall = {}; this.i = 0.5; this.m = null; this.jahr = null; /* 0..3; unbekannt: Frühling, Sommer und Herbst im Wechsel */ this.lauf = {}; this.gen = 0; this.schlange = []; this.spielt = []; this.bis = 0; this.holt = false; this.wunsch = null; this.seit = -99; this.t = 0; this.nummer = 0;
    this.nass.connect(this.aus); this._raum('saal');
  }
  // Hallraum anlegen, sobald er gebraucht wird
  _raum(n) { if (this.hall[n]) return this.hall[n]; const { ctx } = this, c = (this.hall[n] = ctx.createConvolver()); c.normalize = false; c.connect(this.nass); this.bank.auftrag({ typ: 'raum', sr: ctx.sampleRate, o: RAUM[n] }).then(K => { c.buffer = this._puffer(K, ctx.sampleRate); }).catch(() => { }); return c; }
  _puffer(K, sr) { const b = this.ctx.createBuffer(K.length, K[0].length, sr); K.forEach((d, c) => (b.copyToChannel ? b.copyToChannel(d, c) : b.getChannelData(c).set(d))); return b; }
  mood(name, staerke = 0.5, jahr) { const s = stimmung(name), w = this.wunsch; if (jahr !== undefined) this.jahr = jahr; if (!w || w.m !== s.m) this.wunsch = { m: s.m, t: this.t }; this.wunsch.j = s.jahr; this.wunsch.i = kl(staerke); }
  // Für eine Weile etwas anderes spielen (Fest, Choral), sofern gerade Friede oder Nacht ist
  einschub(m, sek = 45, i = 0.7) { this.gast = { m, i, bis: this.t + sek, t: this.t }; }
  // Regelmäßig rufen (mindestens zweimal je Sekunde); t = Uhrzeit des Tonwerks
  update(t = this.ctx.currentTime) {
    this.t = t; let W = this.wunsch; if (W && W.t > t) W.t = t; if (W && this.gast && t < this.gast.bis && (W.m === 'peace' || W.m === 'night')) W = this.gast;
    if (W) { const j = W.j ?? this.jahr ?? null; if (W.m === this.m && !(W.m === 'peace' && j !== this.j && t > this.bis)) { if (W.i !== this.i) { this.i = W.i; this._staerke(t); } } else if (this._darf(W, t)) this._wechsle(W, t, j); }
    this.spielt = this.spielt.filter(P => P.weg > t); if (!this.m) return; if (!this.holt && this.schlange.length < 2 && !this.fertig) this._hole();
    const Z = this.schlange[0]; if (!Z) return; if (this.wechsel) { this._loese(t, Z); } const an = max(this.bis + Z.pause, t + 0.07); if (an - t < 0.95) { this.schlange.shift(); this._setze(Z, an); }
  }
  // Aufwärts (Gefahr) sofort, abwärts erst, wenn es wirklich ruhig bleibt; Sieg und Niederlage dürfen ausspielen
  _darf(W, t) { if (!this.m) return true; const a = RANG[W.m] || 0, b = RANG[this.m] || 0; if (this.m === 'victory' || this.m === 'defeat') return W.m === 'menu' || W.m === 'victory' || W.m === 'defeat' || (!this.schlange.length && this.fertig && t > this.bis + 2) || t - this.seit > 90; if (a > b || ['victory', 'defeat', 'menu'].includes(W.m)) return true; if (a < b) return t - this.seit > 14 && t - W.t > 5; return t - W.t > 1.5; }
  _wechsle(W, t, j) { const alt = this.m; this.m = W.m; if (W.m === 'church') this._raum('dom'); this.j = j; this.i = W.i; this.seit = t; this.gen++; this.schlange = []; this.holt = false; this.fertig = false; this.warte = 0; const a = RANG[alt] || 0, b = RANG[W.m] || 0; this.einsatz = !alt ? 0.2 : b >= 1 || W.m === 'victory' ? 0 : a ? this.zufall() * 4 + 5 : W.m === 'menu' ? 0.8 : 1.5 + this.zufall() * 2; this.wechsel = { schwund: b === 2 ? 0.5 : b === 1 || W.m === 'victory' ? 1.4 : 3 }; this._neu(); if (this.einsatz > 1 || !this.spielt.length) this._loese(t, null); }
  _neu() { const n = (this.lauf[this.m] = (this.lauf[this.m] ?? -1) + 1); this.id = ++this.nummer; this.bank.auftrag({ typ: 'neu', id: this.id, m: this.m, seed: (this.zufall() * 2 ** 31) | 0, jahr: this.j ?? n % 3, lauf: n }).catch(() => { }); }
  async _hole() {
    this.holt = true; const g = this.gen; let Z = null; try { Z = await this.bank.auftrag({ typ: 'weiter', id: this.id, i: this.i }); } catch (e) { if (g === this.gen) { this.holt = false; console.warn('Musik: ' + e.message); this.pech = (this.pech || 0) + 1; if (this.pech > 3) this.fertig = true; else { this.warte = 3; this._neu(); } } return; } if (g !== this.gen) return; this.pech = 0; // misslingt eine Zeile, kommt ein neues Stück
    if (Z.ende) { this.holt = false; if (this.m === 'victory' || this.m === 'defeat') { this.fertig = true; return; } this.warte = Z.pause; this._neu(); return; } Z.pause = this.warte || 0; this.warte = 0; for (const x of Z.stimmen) if (x.K) { x.b = this._puffer(x.K, SR); x.stereo = x.K.length > 1; x.K = null; await new Promise(ok => setTimeout(ok)); if (g !== this.gen) return; } this.schlange.push(Z); this.holt = false; // Stimmen einzeln übernehmen, damit kein Bild ausfällt
  }
  // Alte Musik an der nächsten Taktgrenze ausklingen lassen, danach beginnt die neue
  _loese(t, Z) { const w = this.wechsel; if (!w) return; this.wechsel = null; let g = t + 0.1; const P = this.spielt.filter(p => p.ende > t); if (P.length) { let b = Infinity; for (const p of P) for (const x of p.takte) if (x > t + 0.12 && x < b) b = x; if (b < t + 2.6) g = b; else if (b === Infinity) g = max(...P.map(p => p.ende), t + 0.1); for (const p of P) for (const s of p.S) { const G = s.g.gain, k = w.schwund / 3; if (p.t0 >= g - 0.02) { if (t > p.t0 - VOR) { G.cancelScheduledValues(t); G.setTargetAtTime(0, t, 0.05); } try { s.q.stop(max(t + 0.3, p.t0 - VOR)); } catch { /* schon still */ } if (t <= p.t0 - VOR) G.value = 0; continue; } G.cancelScheduledValues(g); G.setTargetAtTime(0, g, k); try { s.q.stop(g + w.schwund * 2); } catch { /* schon still */ } } } this.bis = g + (this.einsatz || 0); }
  _staerke(t) { for (const p of this.spielt) { const b = p.takte.find(x => x > t + 0.05); if (b === undefined) continue; for (const s of p.S) if (s.von > 0) { s.g.gain.cancelScheduledValues(b); s.g.gain.setTargetAtTime(anteil(s.von, this.i) * s.a, b, 0.35); } } }
  _setze(Z, t0) {
    const { ctx } = this, S = [], jetzt = this.t; for (const s of Z.stimmen) {
      if (!s.b) continue; const q = ctx.createBufferSource(), g = ctx.createGain(), h = ctx.createGain(), a = db(s.g); q.buffer = s.b; g.gain.value = anteil(s.von, this.i) * a; let z = g; if (ctx.createStereoPanner && !s.stereo) { z = ctx.createStereoPanner(); z.pan.value = s.p; g.connect(z); } q.connect(g); z.connect(this.aus); h.gain.value = s.h; z.connect(h); h.connect(this._raum(this.m === 'church' ? 'dom' : 'saal')); const an = t0 - VOR; if (an > jetzt) q.start(an); else q.start(jetzt, jetzt - an); q.onended = () => { for (const n of [q, g, z, h]) try { n.disconnect(); } catch { /* egal */ } }; S.push({ q, g, von: s.von, a }); }
    this.bis = t0 + Z.sek; this.spielt.push({ t0, ende: this.bis, weg: this.bis + 6, takte: Z.takte.map(x => t0 + x), S }); this.zuletzt = Z;
  }
}
