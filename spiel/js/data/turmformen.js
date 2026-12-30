// Formen der Türme und Tore: Maße, Handschrift der Bauherren und die Wahl beim Bauen. Regeln und Katalog: docs/BURGEN.md. Reine Daten und reine Rechnung, gilt für Simulation und Bild.
// Am Bauwerk stehen drei Felder, alle freiwillig: b.form (Schlüssel aus TURMFORM), b.top (Höhe der Platte, nur wenn sie von BLD[b.t].top abweicht), b.mass { kx, kz } (nur bei abweichender Breite).
// Fehlt b.form (alte Spielstände, Bastion, großes Tor), gilt die Bauart mit ihrem gewöhnlichen Modell. Die Körper baut js/render/models/tuerme.js.
import { BLD } from './buildings.js';
import { hash2 } from '../core/rng.js';

// n       Name in der Oberfläche, fehlt er, gilt der der Bauart
// top     Höhe, auf der Leute stehen       spitze  höchster Punkt          mass  [Breite, Tiefe] im Verhältnis zur Bauart
// zu      verdeckte Kacheln [lx, lz] wie World.localTile(): Truppen füllen sie zuletzt, im Bild rücken sie zur Seite
// innen 1  die verdeckten Kacheln sind Stuben mit Schießscharten: Dort stehen Truppen so gut wie im Freien, und wer drin ist, den sieht man nicht. Nur im Handgemenge zeigt das Bild alle vorn auf der Platte
// platz   Standfläche im Bild, von der Turmmitte aus: r halbe Breite (rund 1: Halbmesser), kern Halbmesser des Aufsatzes in der Mitte, hof größtes z vor dem Geländer, frei Plätze für Leute von verdeckten Kacheln, ecke [x, z, r, x', z'] dort steht ein Treppenturm (treppe 1: immer, sonst nur mit Geschütz ein Kran), wer im Weg stünde, weicht zur Seite, wer mitten darin stünde, nach x', z'; oder feld [x0, z0, x1, z1]
// dach 1  trägt eine Dachhaut, die sich öffnet, wenn man hineinsehen will (BuildingView.aufgedeckt)      einmal 1  höchstens einer je Burg      haupt 1  Hauptturm      weicht 1  Aufsatz oder Kran müssen einem Geschütz Platz machen
// mast    [x, z] dort steckt in der Belagerung die Stange mit der Flagge, sonst auf der Ecke zwischen den Kacheln (nur Tore)
// rund 1  runder Grundriss      spiel [d …]  so viel darf die Platte von top abweichen: Kein Maurer hat zwei Türme gleich hoch gebaut. Offene Mauertürme bleiben bei 4,8, darüber führt vom Wehrgang (3,2) keine Stufe mehr hinauf, nur noch die Turmpforte
const mitte4 = [[1, 1], [2, 1], [1, 2], [2, 2]], hinten = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]];
export const TURMFORM = {
  turret: {
    mauer: { top: 4.6, spitze: 5.5, platz: { r: 1.18 }, spiel: [0, -0.5, 0.2] },
    schale: { n: 'Schalenturm', top: 3.6, spitze: 4.5, rund: 1, platz: { r: 1.02, rund: 1, hof: 0.88 }, spiel: [0, 0.3] },
    hurde: { n: 'Hurdenturm', top: 4.6, spitze: 5.7, platz: { r: 1.24 }, spiel: [0, -0.4, 0.2] },
    dach: { n: 'Gedeckter Mauerturm', top: 4.6, spitze: 9.2, dach: 1, platz: { r: 1.1 }, spiel: [0, -0.4] },
    hoch: { n: 'Wartturm', top: 6.2, spitze: 11.5, dach: 1, platz: { r: 0.94 } },
    nadel: { n: 'Butterfassturm', top: 5.4, spitze: 10.1, rund: 1, zu: [[1, 1]], platz: { r: 1.16, rund: 1, kern: 0.82 }, spiel: [0, -0.4] },
  },
  towerSq: {
    eck: { top: 5.8, spitze: 6.7, platz: { r: 1.66 }, spiel: [0, -0.5] },
    eckdach: { n: 'Gedeckter Viereckturm', top: 5.8, spitze: 11.2, dach: 1, platz: { r: 1.6 }, spiel: [0, -0.5] },
    keil: { n: 'Keilturm', top: 5.8, spitze: 6.9, platz: { r: 1.42, keil: 1 }, spiel: [0, -0.5] },
    stumpf: { n: 'Unfertiger Turm', top: 4.4, spitze: 8.6, einmal: 1, weicht: 1, zu: mitte4, platz: { r: 1.1, kern: 1.0, frei: [[0, 1.1], [-1.1, 0], [0, -1.1], [1.1, 0]], ecke: [-1.3, -1.3, 0.62, 0, -1.1] } },
    berg: { n: 'Bergfried', top: 7.8, spitze: 14.4, einmal: 1, haupt: 1, weicht: 1, zu: mitte4, platz: { r: 1.45, kern: 1.25, frei: [[0, -1.45], [-1.45, 0], [1.45, -0.05], [-0.97, -1.45]], ecke: [1.28, 1.28, 0.9, 0, 1.45], treppe: 1 } },
    rondell: { n: 'Rondell', top: 4.4, spitze: 5.3, rund: 1, mass: [1.1, 1.1], platz: { r: 1.42, rund: 1 } },
  },
  towerRd: {
    rund: { top: 6.0, spitze: 6.9, rund: 1, platz: { r: 1.68, rund: 1 }, spiel: [0, -0.5] },
    rondell: { n: 'Rondell', top: 4.4, spitze: 5.3, rund: 1, mass: [1.1, 1.1], platz: { r: 1.42, rund: 1 } },
    berg: { n: 'Bergfried', top: 7.8, spitze: 14.4, rund: 1, einmal: 1, haupt: 1, weicht: 1, zu: mitte4, platz: { r: 1.64, rund: 1, kern: 1.3, frei: [[0, -1.6], [-1.6, 0], [1.6, -0.05], [-0.84, -1.36]], ecke: [1.28, 1.28, 0.9, 0, 1.6], treppe: 1 } },
  },
  gate1: {
    tor: { top: 4.4, spitze: 6.8, platz: { r: 1.18 } },
    torhaus: { n: 'Hohes Torhaus', top: 4.4, spitze: 9.2, zu: hinten, innen: 1, platz: { feld: [-1.1, 0.78, 1.1, 1.08] }, mast: [1.36, 1.36] },
    paar: { n: 'Doppelturmtor', top: 4.4, spitze: 8.8, platz: { feld: [-1.12, -1.12, 1.12, 0.98] } },
  },
  lookout: {
    blick: { top: 5.2, spitze: 7.4 },
    haube: { n: 'Gedeckter Holzausguck', top: 5.2, spitze: 8.6, dach: 1 },
  },
};
export const HEUTE = { turret: 'mauer', towerSq: 'eck', towerRd: 'rund', gate1: 'tor', lookout: 'blick' }; // so sieht die Bauart ohne Form aus

// Handschrift je Bauweise oder Burgherr. turret … gate1: Reihenfolge, in der gebaut wird, danach von vorn. Namen in eckigen Klammern werden bei jedem Durchgang neu gemischt, dann steht auch nie zweimal dasselbe nebeneinander
// haupt: Hauptturm für den ersten großen Turm (4x4), bei den Zwieselbrüdern zwei, je Bauart angebbar      einzeln: Formen, die es hier nur einmal gibt      streng 1: alle Türme einer Form gleich hoch
// Nur für ganze Burgpläne (planformen): links, rechts: Mauertürme auf dieser Seite der Burg      hinten 1: der Hauptturm steht ganz hinten statt früh      wart: Form des einen Mauerturms, der eine kleine Burg ohne großen Turm überragt (sonst hoch, 0 = keiner)
// kleid: Baustoff und Dach, nur Bild: { wand: quader|warm|grau|bruch|putz|ocker|holz, dach: ziegel|schiefer|schindel, helm: kegel|zelt|offen }, dazu Abweichungen je Form
export const HANDSCHRIFT = {
  // vorn Pracht, an den Seiten nackte Mauer
  meinloh: { turret: ['nadel', 'mauer', 'nadel', 'mauer', 'mauer', 'mauer'], towerSq: ['eck'], towerRd: ['rund'], gate1: ['paar', 'tor'], haupt: ['berg'], kleid: { wand: 'putz', dach: 'ziegel' } },
  // zwei Brüder, jeder nach seinem Kopf: Der eine deckt seine Türme mit Ziegeln, der andere lässt Zinnen und nackten Stein. Zwei Haupttürme, zweierlei Tore
  zwiesel: { turret: ['dach', 'mauer'], links: ['dach'], rechts: ['mauer'], towerSq: ['eck'], towerRd: ['rund'], gate1: ['tor', 'torhaus', 'tor'], haupt: { towerSq: ['eckdach', 'berg'], towerRd: ['berg', 'berg'] }, kleid: { wand: 'quader', dach: 'ziegel', berg: { wand: 'bruch', dach: 'schiefer' } } },
  // spart an Stein und Dach, der Kran steht seit Jahren
  ortlieb: { turret: ['schale', 'mauer', 'schale'], wart: 0, towerSq: ['eck'], towerRd: ['rund'], gate1: ['tor'], haupt: { towerSq: ['stumpf'] }, kleid: { wand: 'bruch', dach: 'schindel' } },
  // Holz bis unters Dach, Stein nur am Fuß
  hiltrud: { lookout: ['haube', 'blick', 'blick', 'haube', 'blick', 'haube'], turret: ['hurde', 'hoch', 'hurde'], towerSq: ['eckdach'], towerRd: ['rund'], gate1: ['tor'], haupt: { towerSq: ['berg'] }, einzeln: ['hoch'], kleid: { wand: 'holz', dach: 'schindel', helm: 'zelt' } },
  // Wehrkirchhof: Zeltdächer, einer steht noch ohne, der Hauptturm steht wie ein Kirchturm
  adelheid: { turret: ['dach', 'hoch', 'dach', 'mauer'], towerSq: ['eckdach'], towerRd: ['rund'], gate1: ['torhaus'], haupt: ['berg'], einzeln: ['hoch'], kleid: { wand: 'ocker', dach: 'schindel', helm: 'zelt', hoch: { dach: 'ziegel' } } },
  // flach, breit und rund am Wasser, kein Spitzdach: Der Hauptturm trägt oben nur einen zweiten Zinnenkranz
  richenza: { turret: ['schale', 'mauer', 'schale'], wart: 0, towerSq: ['rondell'], towerRd: ['rund', 'rondell'], gate1: ['tor'], haupt: ['berg'], kleid: { wand: 'quader', dach: 'schiefer', helm: 'offen' } },
  // überall dasselbe Dach
  volkmar: { turret: ['dach'], towerSq: ['eckdach'], towerRd: ['rund'], gate1: ['torhaus'], haupt: ['berg'], streng: 1, kleid: { wand: 'quader', dach: 'schiefer' } },
  // ewige Baustelle: Nur ein Turm wurde je fertig, an einem steht der Kran, bei den anderen ist mal der Hof noch offen und mal steht noch der Bretterkranz
  gerwig: { turret: ['hoch', ['mauer', 'schale', 'hurde']], towerSq: [['eck', 'keil']], towerRd: ['rund'], gate1: ['tor'], haupt: { towerSq: ['stumpf'] }, einzeln: ['hoch'], kleid: { wand: 'warm', dach: 'schindel' } },
  // Felsnest: Keile gegen den Berg, Bretter gegen die Steine, dazwischen runde Schalen
  eberwin: { turret: ['hurde', 'schale', 'hurde'], towerSq: ['keil'], towerRd: ['rund'], gate1: ['torhaus'], haupt: ['berg'], kleid: { wand: 'bruch', dach: 'schindel', helm: 'zelt' } },
  // steil in den Himmel, grauer Stein und Schiefer, der Hauptturm ganz hinten am Fels
  irmhild: { lookout: ['haube'], turret: ['nadel', 'mauer', 'hoch', 'mauer'], hinten: 1, towerSq: ['eck'], towerRd: ['rund'], gate1: ['paar', 'tor', 'tor'], haupt: ['berg'], kleid: { wand: 'grau', dach: 'schiefer' } },
  // Bauweisen der Parteien, der Stoff kommt aus js/render/models/bauweise.js. mauer, eck, rund und tor haben dort eigene Modelle (orden-burg.js, danzig-burg.js …), das erste Tor ist deshalb immer das eigene
  orden: { turret: ['mauer'], towerSq: ['eck'], towerRd: ['rund'], gate1: ['tor', 'torhaus'], haupt: { towerSq: ['eckdach'] }, streng: 1 },
  prussen: { turret: ['mauer'], towerSq: ['eck'], towerRd: ['rund'], gate1: ['tor'] },
  litauen: { turret: ['mauer', 'hurde', 'mauer'], towerSq: ['eck'], towerRd: ['rund'], gate1: ['tor'], haupt: { towerSq: ['eckdach'] } },
  polen: { turret: ['mauer'], towerSq: ['eck'], towerRd: ['rund'], gate1: ['tor'], haupt: ['berg'] },
  danzig: { turret: ['schale', 'dach', 'schale'], towerSq: ['eck', 'eckdach'], towerRd: ['rund'], gate1: ['tor', 'torhaus'] },
  // Spieler ohne Bauherr: drei Mauertürme hintereinander sind immer drei verschiedene
  frei: {
    turret: [['mauer', 'hurde', 'dach'], ['hoch', 'mauer', 'hurde', 'dach']], towerSq: [['eckdach', 'keil', 'eck']], towerRd: ['rund'], gate1: [['tor', 'torhaus', 'paar']], lookout: ['blick', 'haube', 'blick', 'blick', 'haube'], haupt: ['berg'],
    kleid: { wand: 'quader', dach: 'schindel', hoch: { dach: 'ziegel' }, eckdach: { dach: 'ziegel' }, berg: { dach: 'schiefer' }, torhaus: { dach: 'ziegel' }, paar: { dach: 'schiefer' } },
  },
};
export const handschrift = p => (p && (HANDSCHRIFT[p.bauweise] || HANDSCHRIFT[p.lord || p.ai?.lord])) || HANDSCHRIFT.frei;
export const formenVon = (H, t) => new Set([...(H[t] || []).flat(), ...(Array.isArray(H.haupt) ? H.haupt : H.haupt?.[t] || []), ...(t === 'turret' ? [...(H.links || []), ...(H.rechts || []), ...(H.wart === 0 ? [] : [H.wart || 'hoch'])] : [])].filter(f => TURMFORM[t][f])); // alle Formen, die dieser Bauherr von der Bauart t baut
export const kleidVon = (p, form) => { const k = handschrift(p).kleid; return k ? { wand: k.wand, dach: k.dach, helm: k.helm, ...k[form] } : null; }; // null: Baustoff nach der Bauweise

// Plattformhöhe über dem Grund (b.y). Fehlt b.top, gilt die Bauart
export const plattform = b => b.top ?? BLD[b.t].top;
export const formVon = b => (b.form && TURMFORM[b.t]?.[b.form]) || null;
// Beim Einsturz schlägt die Krone eines Turms mit hohem Helm oder Dach um so viele Sekunden später auf als die Platte (js/render/sturm-einsturz.js)
export const nachschlag = b => { const F = formVon(b); return F ? 0.08 * Math.max(0, F.spitze - F.top - 2.6) : 0; };

const reihe = (L, s) => L.flatMap((e, n) => { if (!Array.isArray(e)) return e; const A = [...e]; for (let i = A.length - 1; i > 0; i--) { const j = Math.floor(hash2(s + n * 131, i, 907) * (i + 1)); [A[i], A[j]] = [A[j], A[i]]; } return A; }); // mischen ohne w.rng: Die Wahl darf den Verlauf der Partie nicht verschieben
// Baufolge ohne Ende: Jeder Durchgang mischt seine Gruppen neu, und dann steht auch nie zweimal dasselbe hintereinander. So entsteht an langen Mauern kein Takt. Reihen ohne Gruppen bleiben, wie sie geschrieben sind
function folge(L, s) {
  const P = [], misch = L.some(Array.isArray); let n = 0; return k => {
    while (P.length <= k) { const R = reihe(L, s + 7919 * n++); if (misch) for (let i = 0; i < R.length; i++) if (R[i] === (i ? R[i - 1] : P.at(-1))) { const j = R.findIndex((f, q) => q > i && f !== R[i]); if (j > 0) [R[i], R[j]] = [R[j], R[i]]; } P.push(...R); } return P[k];
  };
}
// Erster Platz der Folge, der noch nicht besetzt ist. So fehlt nach einem Einsturz genau die Form, die gefallen ist
function naechste(L, s, stehen, nie) { if (L.flat().every(nie)) return undefined; const F = folge(L, s), da = new Map(); for (const f of stehen) da.set(f, (da.get(f) || 0) + 1); for (let k = 0; k < 400; k++) { const f = F(k), n = da.get(f) || 0; if (nie(f)) continue; if (!n) return f; da.set(f, n - 1); } return F(0); }
// Form des nächsten Bauwerks der Art t für Spieler pl, undefined = ohne Form. wunsch gilt, wenn es ihn für diese Bauart gibt; wunsch 0 = ausdrücklich ohne. Wem die Marienburg gehört, der baut überall ohne Form: Sie behält ihr Gesicht, auch wenn ein Turm neu errichtet wird.
// Hängt nur vom Bestand ab, nie vom Ort: Der Bauschatten springt beim Verschieben nicht, und was er zeigt, steht danach
export function turmform(w, pl, t, wunsch) {
  const F = TURMFORM[t], p = w.pl[pl]; if (!F || wunsch === 0) return undefined; if (wunsch && F[wunsch]) return wunsch; if (!p) return undefined;
  const H = handschrift(p), haupt = (Array.isArray(H.haupt) ? H.haupt : H.haupt?.[t] || []).filter(f => F[f]), art = [], alle = [];
  for (const b of w.blds) if (b.pl === pl && b.t.startsWith('mb_')) return undefined; else if (b.pl === pl && TURMFORM[b.t] && !b.gone) { const f = b.form || HEUTE[b.t]; alle.push(f); if (b.t === t) art.push(f); }
  if (haupt.length) { const da = [...alle], offen = haupt.filter(f => { const i = da.indexOf(f); if (i < 0) return true; da.splice(i, 1); return false; }); if (offen.length) return offen[0]; }
  const saat = (w.map?.seed ?? 1) * 31 + pl * 977 + t.length, einmal = f => (F[f].einmal || H.einzeln?.includes(f)) && alle.includes(f);
  return naechste(H[t] || [HEUTE[t]], saat, art, einmal) ?? HEUTE[t];
}
// Formen für alle Türme und Tore eines Burgplans auf einmal (planSteps() in js/sim/castleplan.js, S: seine Schritte, rot: Drehung). Erst der ganze Plan verrät, welches Tor in einem Zaun sitzt, wo einmal ein Geschütz steht und ob es überhaupt einen großen Turm gibt. Schritte mit eigener Form bleiben, wie sie sind
//   Tore: Torhaus und Doppelturmtor nur, wo links und rechts die Ringmauer anstößt, in Zaun und niedriger Mauer das schlichte
//   Hauptturm: der früheste große Turm. Steht dort ein Geschütz, zieht es auf einen anderen großen Turm um, wenn einer frei ist: Sonst müsste ihm der Aufsatz weichen
//   Kleine Burg ohne großen Turm: Ein Mauerturm wird höher als alle anderen
export function planformen(w, pl, S, rot = 0) {
  const p = w.pl[pl], B = S.filter(s => s.k === 'b'), T = B.filter(s => TURMFORM[s.b]); if (!p || !T.length || B.some(s => s.b.startsWith('mb_'))) return S;
  const H = handschrift(p), saat = (w.map?.seed ?? 1) * 31 + pl * 977, mass = s => (s.rot & 1 ? [BLD[s.b].s[1], BLD[s.b].s[0]] : BLD[s.b].s), drauf = t => { const [W, D] = mass(t); return B.filter(e => BLD[e.b].onTower && e.x >= t.x && e.x < t.x + W && e.z >= t.z && e.z < t.z + D); };
  const lage = s => { const [W, D] = mass(s), x = s.x + W / 2 - p.sx, z = s.z + D / 2 - p.sz; return [[x, -z, -x, z][rot & 3], [z, x, -z, -x][rot & 3]]; }, art = t => T.filter(s => s.b === t), offen = t => art(t).filter(s => !s.form), hat = f => T.some(s => s.form === f); // lage: rechts und vorn vom Burgsitz aus
  const nimm = (f, L, rang) => { const t = L.filter(s => !s.form && TURMFORM[s.b][f]).sort((a, b) => rang(a) - rang(b) || S.indexOf(a) - S.indexOf(b))[0]; if (t) t.form = f; };
  // Tore
  const wall = new Set(); for (const s of S) if (s.k === 'wall' && s.b === 'wall') for (const [x, z] of s.pts) wall.add(z * w.N + x);
  for (const s of offen('gate1')) { const [W, D] = mass(s), q = s.rot & 1, stark = e => { for (let k = 0; k < (q ? W : D); k++) if (wall.has(q ? (s.z + (e ? D : -1)) * w.N + s.x + k : (s.z + k) * w.N + s.x + (e ? W : -1))) return true; return false; }; if (!stark(0) || !stark(1)) s.form = HEUTE.gate1; }
  // Hauptturm
  const gross = B.filter(s => BLD[s.b].mount), rang = H.hinten ? s => lage(s)[1] : s => s.ph * 9 + drauf(s).length; for (const [t, L] of Array.isArray(H.haupt) ? [[0, H.haupt]] : Object.entries(H.haupt || {})) { const da = T.filter(s => s.form && (!t || s.b === t)).map(s => s.form); for (const f of L) { const i = da.indexOf(f); if (i >= 0) da.splice(i, 1); else nimm(f, t ? offen(t) : gross.filter(s => TURMFORM[s.b]), rang); } }
  for (const t of T) if (TURMFORM[t.b][t.form]?.weicht) for (const e of drauf(t)) {
    const q = gross.filter(s => s !== t && !TURMFORM[s.b]?.[s.form]?.weicht && !drauf(s).length).sort((a, b) => a.ph - b.ph || Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0]; if (!q) break;
    const [W, D] = mass(q); e.x = q.x + (W >> 1); e.z = q.z + (D >> 1); if (q.ph > e.ph) { e.ph = q.ph; S.splice(S.indexOf(e), 1); S.splice(S.findLastIndex(s => s.ph <= e.ph) + 1, 0, e); } // erst der Turm, dann das Geschütz
  }
  if (!gross.length && H.wart !== 0 && offen('turret').length > 2 && !hat(H.wart || 'hoch')) nimm(H.wart || 'hoch', offen('turret'), s => s.ph * 99 + lage(s)[1]);
  // alle übrigen der Reihe nach
  for (const t in TURMFORM) for (const seite of t === 'turret' && H.links ? ['links', 'rechts'] : [t]) {
    const L = H[seite] || [HEUTE[t]], F = folge(L, saat + t.length), einmal = f => (TURMFORM[t][f].einmal || H.einzeln?.includes(f)) && hat(f); let k = 0; for (const s of offen(t)) { if (seite === 'links' && lage(s)[0] >= 0) continue; if (L.flat().every(einmal)) { s.form = HEUTE[t]; continue; } while (einmal(F(k))) k++; s.form = F(k++); }
  } return S;
}
// Plattformhöhe des nächsten Bauwerks dieser Form. Wie turmform() nur vom Bestand abhängig
export function wuchs(w, pl, t, form) { const F = TURMFORM[t]?.[form], S = F?.spiel, p = w.pl[pl]; if (!S || !p || handschrift(p).streng) return F?.top; let n = 0; for (const b of w.blds) if (b.pl === pl && b.t === t) n++; return Math.round((F.top + S[(n + Math.floor(hash2(w.map?.seed ?? 1, pl * 13 + n, 911) * 2)) % S.length]) * 100) / 100; }
// Felder am neuen Bauwerk setzen
export function setzeForm(b, form, top) { const F = TURMFORM[b.t]?.[form]; if (!F) return; b.form = form; if ((top ??= F.top) !== BLD[b.t].top) b.top = top; if (F.mass) b.mass = { kx: F.mass[0], kz: F.mass[1] }; }
// So hoch häuft sich der Schutt eines steinernen Turms (Einheit wie world.schutt). Nach dem Laden verrät nur diese Höhe, ob hier ein runder oder ein eckiger stand (rund() in js/render/bresche.js). Bergfried und Rondell gibt es in beiden Bauarten gleich hoch, runder Schutt liegt dort deshalb eine Spur tiefer
export const schutthoehe = (t, top) => Math.min(185, 34 + top * 23) - (t === 'towerRd' && Object.values(TURMFORM.towerSq).some(F => F.top === top) ? 4 : 0);
export const schutthoehen = t => [...new Set(Object.values(TURMFORM[t]).flatMap(F => [0, ...(F.spiel || [])].map(d => schutthoehe(t, Math.round((F.top + d) * 100) / 100))))];
// Liegt die örtliche Kachel (World.localTile) unter Aufsatz, Kran oder Obergeschoss?
export const zugestellt = (b, lx, lz) => { const Z = formVon(b)?.zu; return !!Z && Z.some(q => q[0] === lx && q[1] === lz); };
export const drinnen = (b, lx, lz) => !!formVon(b)?.innen && zugestellt(b, lx, lz); // … und ist dort eine Stube, in der Truppen stehen?

// ---------- Nur Bild ----------
// Ort der Flagge, die ein Tor in der Belagerung zeigt (js/render/sturm-feld.js), in der Welt: beim hohen Torhaus an der Ecke der Brüstung, mitten auf der Platte steht dort das Obergeschoss
export function mastort(b) { const M = formVon(b)?.mast; if (!M) return [b.cx + 0.5, b.cz + 0.5]; const c = [1, 0, -1, 0][b.rot & 3], s = [0, 1, 0, -1][b.rot & 3]; return [b.cx + M[0] * c + M[1] * s, b.cz - M[0] * s + M[1] * c]; }
// Wohin rückt eine Figur, die laut Simulation in Zinnen, Aufsatz oder Dachstuhl stünde?
// x, z: Lage ab Turmmitte im Rahmen des Modells (+z = Tür oder Feldseite des Tors). nr >= 0: steht auf einer verdeckten Kachel und ist dort der wievielte. mnt: ein Geschütz hat den Aufsatz verdrängt. Ergebnis: die sichtbare Lage
export function standplatz(F, x, z, nr = -1, mnt = false) {
  const P = F.platz; if (!P) return [x, z]; if (P.ecke && (mnt || P.treppe)) return neben(P.ecke, ...platte(F, P, x, z, nr, mnt)); return platte(F, P, x, z, nr, mnt);
}
function platte(F, P, x, z, nr, mnt) {
  const { max, min, hypot, sin, cos, abs, PI } = Math; if (mnt) { nr = -1; const l = hypot(x, z) || 1e-3; if (l < 1.02) { x *= 1.02 / l; z *= 1.02 / l; } } // neben das Geschütz, nicht hinein
  if (P.feld) { const [x0, z0, x1, z1] = P.feld; if (nr >= 0) return [(nr % 5 - 2) * 0.5 + (nr > 4 ? 0.22 : 0), nr > 4 ? z0 : z1]; if (z < z0 - 0.2 && abs(x) < 0.3) x = 0.55; /* neben den Kessel, nicht hinein */ return [min(x1, max(x0, x)), min(z1, max(z0, z))]; }
  if (P.kern && !mnt) { if (nr >= 0 && P.frei) return P.frei[nr % P.frei.length]; const m = (P.kern + P.r) / 2, n = P.r > 1.3 ? 12 : 8; if (nr >= 0) { const a = (nr * 5 % n + 0.5) / n * 2 * PI, k = P.rund ? 1 : min(1.3, 1 / max(abs(sin(a)), abs(cos(a)))); return [sin(a) * m * k, cos(a) * m * k]; } const l = hypot(x, z) || 1e-3; if (l < P.kern) { x *= P.kern / l; z *= P.kern / l; } }
  if (P.keil) { const k = min(1, P.r / max(abs(x), abs(z), 1e-3), 2.1 / max(2.1, abs(x) * 1.9 / P.r - z)); return [x * k, z * k]; } // zur Spitze hin schmaler: Wer daneben stünde, rückt zur Mitte hin, sonst stünden dort zwei ineinander
  if (P.rund) { const l = hypot(x, z), k = l > P.r ? P.r / l : 1; return [x * k, min(P.hof ?? 9, z * k)]; } return [min(P.r, max(-P.r, x)), min(P.r, max(-P.r, z))];
}
// um die Turmmitte herum zur Seite, bis der Treppenturm nicht mehr im Weg ist
function neben([ex, ez, er, ax, az], x, z) { const d = Math.hypot(x - ex, z - ez); if (d >= er) return [x, z]; if (d < 0.45) return [ax, az]; const l = Math.hypot(x, z), e = Math.hypot(ex, ez), a = Math.atan2(ex, ez), q = a + Math.sign(Math.sin(Math.atan2(x, z) - a) || 1) * Math.acos(Math.min(1, (l * l + e * e - er * er) / (2 * l * e))); return [Math.sin(q) * l, Math.cos(q) * l]; }
