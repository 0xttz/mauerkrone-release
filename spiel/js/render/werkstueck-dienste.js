// Brunnen, Feuerwache, Heilerin, Holzfäller und Pechsieder: was liegt, hängt und steht, während keiner es in der Hand hat. Aufbau und Regeln wie in werkstueck.js und werkstueck-handwerk.js, die Ketten stehen in js/data/gewerke-dienste.js.
import { lage, clip, nebenarbeit } from './werkstueck.js';
import { hat, abgelegt, nochDa, liegt, weich, klemm, fassreihe } from './werkstueck-handwerk.js';
import { kurbelwinkel } from './figures/arbeit-griff.js';
import { gewerkVon, amWerk, schrittVon, woBin, ablage, liegengelassen, auswaerts, zumKranken, nochDraussen, ART } from '../sim/gewerk.js';
import { LAY, lin } from './kit.js';
import { SPOTS } from '../data/spots/index.js';
import { JOB_KIND } from '../data/kinds.js';
import { BLD } from '../data/buildings.js';
import { BRUNNEN, WACHE, PECH, HEILERIN, ABLAGE, fach } from '../data/gewerke-dienste.js';

const { floor, max, min, PI } = Math, FALL = 0.22, /* Kacheln je Takt */ LOESCHT = new Set(['bucket', 'loescheimer']);
// Rolle dessen, der reihum andere Durchgänge macht (wechsel), auch zwischen zwei Ketten
const rolle = (G, u) => { const q = u && amWerk(u); return q ? floor(q.k / 100) % 10 : u ? (u.wi + max(1, u.dg || 1) - 1) % G.rollen.length : 0; };
// Was jemand auf Zuruf hingestellt hat (Mittag, ein Kranker, Feierabend), steht dort, bis er es wieder nimmt, auch wenn er inzwischen etwas anderes trägt
// An seinem Platz auf Tischhöhe (ablage) oder dort, wo er steht, auf Tritt und Bühne
export function abgelegtes(Z, b, G, w) { for (const id of b.ws || []) { const u = w.unit(id); if (u) for (const { last, x, z, a } of liegengelassen(u)) { const p = woBin(w, { x, z }, b, G); Z.frei(x, G.platz[p] ? b.y + (G.platz[p][3] || 0) : w.hAt(x, z), z, a).last(last, ablage(w, b, x, z)); } } }

// Dieselbe Last wie beim Absetzen, auch zwischen zwei Lieferungen und
// nach Feierabend. Das Modell der Kiste beginnt 0,038 über der Griffpose.
export function dienstvorrat(view, b) {
  const w = view.world, s = SPOTS[b.t].work[0], [x, z] = w.toWorld(b, s[0], s[1]);
  const u = w.unit(b.ws?.[0]), mass = u ? 0.92 + 0.13 * ((u.sd ?? 0.5) * 7.77 % 1) : 1;
  const gewand = b.t === 'bower', n = fach(b, BLD[b.t]);
  for (let i = 0; i < n; i++) {
    const [a, h] = ABLAGE[b.t][i];
    (view.ruhe ||= []).push([0, gewand ? 'robe' : 'candle', x, b.y + h - (gewand ? 0.06 : 0.038) * mass,
      z, a + b.rot * PI / 2, 0.1, JOB_KIND[b.t], mass, 1]);
  }
}

// ---------- Brunnen ----------
// 0 hinunter · 1 herauf · 2 vom Haken · 3 ins Becken · 4 einhängen. Dritter Durchgang: Pflege
const well = {
  antrieb(w, b, T, r) {
    const G = gewerkVon(w, b), u = w.unit(b.ws?.[0]), nr = rolle(G, u), L = lage(w, b, G, nr, T), W = r.work?.tief === undefined ? { a: 0, tief: 0 } : r.work, D = clip('kurbeln').dur * 10, i = nr < 2 && L.u ? L.i : 9;
    const f = i < 2 ? klemm(kurbelwinkel(L.t / D) / (2 * PI * max(1, L.n / D))) : 0; W.a = i < 2 && L.los ? kurbelwinkel(L.lauf / D) * (i ? 1 : -1) : 0; const ganz = BRUNNEN.umdrehungen * 2 * PI * BRUNNEN.trommel, seil = L.u && nr < 2 ? 0 : b.st?.seil || 0, dt = T - (W.T ?? -1e9); W.T = T;
    if (seil === 1) { W.tief = dt >= 0 && dt < 5 ? min(ganz, W.tief + dt * FALL) : ganz; W.a = W.tief < ganz ? -W.tief / BRUNNEN.trommel : 0; } /* er hat losgelassen: Der Eimer fällt, die Kurbel dreht mit */ else W.tief = (i === 0 ? f : i === 1 ? 1 - f : 0) * ganz; W.voll = i === 1 || i === 2 || seil === 2; return W;
  },
  zeichne(Z, b, G, w, T) {
    const P = G.platz, u = w.unit(b.ws?.[0]), W = Z.r.work || {}, g = u?.carry; const loescht = LOESCHT.has(g), amHaken = loescht && u.eim === 'haken'; if (g !== 'wassereimer' && g !== 'leereimer' && !amHaken) { // u.eim: mit welchem Eimer er löscht (js/sim/jobs.js)
       Z.platz(P.haken); Z.y -= W.tief || 0; Z.last(W.voll ? 'wassereimer' : 'leereimer', 0.6); }
    if (!loescht || amHaken) Z.platz([...BRUNNEN.becken, 0]).ding('schwimmeimer', 0.015 * Math.sin(T * 0.07), 0.275 + 0.006 * Math.sin(T * 0.11), 0.10, 0.6 + 0.1 * Math.sin(T * 0.05)); // schwimmt im rechten Becken
  },
};
// ---------- Feuerwache ----------
// Wasser: 0 Eimer · 1 Brunnen · 2 Bottich · 3 zurück. Gerät: 0 Ledereimer · 1 Haken · 2 Kehren · 3 Bank. Ohne Brunnen: je Eimer nehmen, ausgießen, füllen, hinstellen
const firewatch = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, A = lage(w, b, G, 0, T), B = lage(w, b, G, 1, T), C = lage(w, b, G, 2, T), fort = p => (b.ws || []).some(id => { const u = w.unit(id); return u && LOESCHT.has(u.carry) && (u.eim || G.eimer[u.wi % G.eimer.length]) === p; });
    if (!fort('eimerplatz') && (!A.u || nochDa(A, 0) || abgelegt(A, 3))) Z.platz(P.eimerplatz).last('leereimer');
    for (const n of [0, 1]) if (!fort('reihe' + (n + 1)) && (!C.u || nochDa(C, 4 * n) || abgelegt(C, 4 * n + 3))) Z.platz(P['reihe' + (n + 1)]).last('wassereimer');
    Z.platz([WACHE.haken[0], WACHE.haken[1], 0]).ding('feuerhaken', 0, 0, 0, 0, 1, 1, B.u ? [B.u.id, 'pruefen', true, 1] : null);
  },
};
// ---------- Heilerin ----------
// 0 Korb · 1 ans Beet · 2 Schneiden · 3 heben · 4 ans Gestell · 5 Aufhängen · 6 Abnehmen · 7 heben · 8 abstellen · 9 Zerstoßen · 10 Sieben · 11 Schale · 12 in den Kessel · 13 abstellen · 14 Rühren · 15 Schale · 16 Schöpfen · 17 Abfüllen · 18 zurück
const healer = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i } = L, u = w.unit(b.ws?.[0]), f = L.h / L.N, da = !!L.u; if (da && u?.carry === 'arznei') L.u = { ...L.u, carry: null }; // der Arzneikorb gehört nicht zur Kette, alles andere bleibt so lange liegen
    if (!da || nochDa(L, 0) || abgelegt(L, 8)) Z.platz(P.sammel).last(da && (i === 8 || i === 9 && !L.h) ? 'trockenkraut' : 'korb');
    if (liegt(L, 1, 3)) Z.platz(P.beet).last(i > 2 || i === 2 && L.h ? 'kraeuter' : 'korb');
    if (liegt(L, 4, 7)) Z.platz(P.gestell).last(i < 5 || i === 5 && f < 0.7 ? 'kraeuter' : i === 5 || i === 6 && f < 0.6 ? 'korb' : 'trockenkraut');
    // Vorn am Gestell sind vier Haken: Zwei bekommen die frischen Bunde, von den anderen beiden nimmt sie die trockenen. Beim nächsten Mal ist es umgekehrt
    const neu = (u?.dg || 0) % 2, [gx, gz] = HEILERIN.gestell; Z.platz([gx, gz, 0.12]); for (let k = 0; k < 4; k++) { const frisch = (k + neu) % 2 === 0, n = k >> 1; if (frisch ? da && (i > 5 || i === 5 && L.h / L.N > 0.3 + 0.35 * n) : !da || i < 6 || i === 6 && L.h / L.N < 0.4 + 0.45 * n) Z.ding(frisch ? 'bundfrisch' : 'bundtrocken', -0.06 + k * 0.135, 0.79, 0.115, k); }
    Z.platz([...HEILERIN.moerser, 0]).ding('stoessel', 0.03, 0.10, 0, 0.4, 1, 1, u ? [u.id, 'stampfen', true, 1] : null);
    if (!da || i < 11 || i === 11 && !hat(L) || abgelegt(L, 18)) Z.platz(P.tisch).last(da && (i === 11 || i === 10 && L.h) ? 'pulver' : 'schale', 0.42); if (liegt(L, 13, 15)) Z.platz(P.tisch).last('schale', 0.42);
    if (da && i > 11 && i < 17) Z.platz([...HEILERIN.kessel, 0]).dampf(0, -0.07, 0.59, 0.08, i === 14 ? 0.35 : 0.14);
    if (!u || u.carry !== 'arznei' && (!zumKranken(u) || nochDraussen(u, 5)) && !liegengelassen(u).some(q => q.last === 'arznei')) Z.platz(P.arznei).last('arznei', 0.42); // bis sie ihn greift, und nicht, solange er draußen neben dem Kranken steht
  },
};
// ---------- Holzfäller ----------
// Bock: 0 auflegen · 1 Sägen · 2 schultern. Klotz: 0 ablegen · 1 Spalten · 2 schultern
const imWald = u => !!u && auswaerts(u);
const woodcutter = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, u = w.unit(b.ws?.[0]), nr = rolle(G, u), L = lage(w, b, G, nr, T), { i } = L, wald = imWald(u);
    if (!wald && !nr && liegt(L, 0, 2)) { const f = i === 1 ? L.t / max(1, L.n) : i; Z.platz(P.bock).last(f < 0.3 ? 'log' : f < 0.58 ? 'stamm1' : f < 0.86 ? 'stamm2' : 'wood', 0.45); if (i === 1 && L.los && Z.neu('saege', floor(L.t / 5)) && L.t > 4) { const [x, y, z] = Z.welt(-0.052, 0.505, 0.30); Z.E.push({ stoss: 'chips', x, y, z, s: 0.3, dir: [0, 0, 0] }); } }
    if (!wald && nr && liegt(L, 0, 2)) { const f = i === 1 ? L.h / L.N : i; Z.platz(P.leg).last(f < 0.45 ? 'log' : f < 0.95 ? 'scheite2' : 'wood'); }
    Z.platz(P.klotz); if (!wald && nr && i === 1 && L.u) { if (L.los && L.h && L.seit < 6) for (const s of [-1, 1]) { const q = L.seit / 6; Z.ding('halbholz', s * (0.030 + 0.13 * q), 0.30 * (1 - q * q) + 0.02, 0.37, 0, 1); } else if (L.h < L.N) Z.ding('klotzholz', 0, 0.30, 0.37, 0.3); if (L.los) { if (Z.neu('spalt', L.h) && L.h) { const [x, y, z] = Z.welt(0, 0.40, 0.37); Z.E.push({ stoss: 'chips', x, y, z, s: 0.6, dir: [0, 0, 0] }); } } else Z.neu('spalt', 0); }
    if (!wald && !(nr && i === 1 && L.los) && !nebenarbeit(w, b, 'wetzen')) Z.ding('axtklotz', 0.27, 0, 0.34, 0.4); // hat er sie nicht mit, lehnt sie am Klotz
  },
  // Was im Wald neben ihm liegt, auch wenn die Hütte gerade nicht im Bild ist
  draussen(Z, b, G, w) { const u = w.unit(b.ws?.[0]), s = u && imWald(u) && !u.carry && schrittVon(w, u); if (s?.da && (s.k === ART.draussen + 2 && s.f >= 0.5 || s.k === ART.draussen + 3)) Z.frei(u.x, w.hAt(u.x, u.z), u.z, u.yaw).last('log'); },
};
healer.draussen = abgelegtes;
// ---------- Pechsieder ----------
// 0 Eimer · 1 Schöpfen · 2 in den Kessel · 3 unter die Rinne · 4 Kienholz · 5 nachlegen · 6 Rühren · 7 Zapfen · 8 leeres Fass · 9 hinlegen · 10 Eimer · 11 ins Fass · 12 Eimer ab · 13 Spund · 14 schultern
const pitchery = {
  zeichne(Z, b, G, w, T) {
    const P = G.platz, L = lage(w, b, G, 0, T), { i } = L, da = !!L.u, laeuft = i === 7 && L.h || i === 8 || i === 9;
    if (!da || nochDa(L, 0) || abgelegt(L, 12)) Z.platz(P.eimer).last('eimer'); if (liegt(L, 3, 10)) Z.platz(P.ablauf).last(i > 8 || i === 8 && L.t > 2 ? 'pecheimer' : 'eimer');
    if (da && laeuft) { const [x, z, y] = PECH.ablauf; Z.platz([x, z, 0]).seil('teerstrahl', [0, y, 0], [0, 0.13, 0]); }
    Z.platz(P.holz).last('scheite'); if (da && (i === 5 && L.los && !hat(L) || i === 6 && L.t < 40)) { Z.platz(P.kessel); Z.y -= i === 6 ? 0.09 * weich((L.t - 12) / 26) : 0; Z.last('scheite'); } // sie verbrennen unter dem Kessel
    if (da && (i === 6 || laeuft)) Z.platz([...PECH.kessel, 0]).dampf(0, 0.05, 0.55, 0, 0.8);
    fassreihe(Z, w, b, L, P.reihe, PECH, 8, 'pechfass'); if (liegt(L, 9, 14)) Z.platz(P.fass).last(i > 11 ? 'pitch' : 'pechfass', 0.42); else if (nebenarbeit(w, b, 'hammer')) Z.platz(P.fass).last('pechfass', 0.42);
  },
};
export const DIENSTFORM = { teerstrahl: m => m.cyl(0, -1, 0, 0.011, 0.008, 1, 6, { c: lin('#15110f'), lay: LAY.PLAIN, bottom: true }) };
// Ab dem zweiten Haufen hat er den Eimer dabei. Zum Schaufeln braucht er
// beide Hände, der Eimer steht neben der Schaufel bis zum nächsten Griff.
const nightman = {
  zeichne() {},
  draussen(Z, b, G, w) {
    abgelegtes(Z, b, G, w);
    for (const id of b.ws) {
      const u = w.unit(id);
      if (u?.carry === 'waste' && u.anim === 'sweep') Z.frei(u.x, w.hAt(u.x, u.z), u.z, u.yaw + 1.15).last('waste', 0.1, 1, [id, 'sweep', true]);
    }
  },
};
const bath = {
  zeichne(Z, b, G, w, T) {
    const L = lage(w, b, G, 0, T);
    if (!L.u || nochDa(L, 0) || abgelegt(L, 3)) Z.platz(G.platz.eimer).last('leereimer');
  },
  draussen: abgelegtes,
};
export const DIENSTBILD = { well, firewatch, healer, woodcutter, pitchery, nightman, bath };
