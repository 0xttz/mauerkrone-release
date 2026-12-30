// Wer jemand ist: Name, Alter, Herkunft, Eigenarten, Familie, Lebenslauf. Aus Kennung und Saat gerechnet, ohne w.rng, damit alte und neue Stände gleich weiterlaufen.
// Gespeichert je Mensch: da (Takt der Ankunft, 0 = von Anfang an, -1 = keine Person), fam [Partner, Vater, Mutter] als Kennungen, ch Lebenslauf [[Takt, Art, Zusatz, Satz] …] höchstens MASS.ch, Satz nur, wenn der übliche in diesem Leben schon steht, vor (erste Nummer, wenn der Mensch durch Aushebung oder Entlassung eine neue bekam),
//   tag [Lichttag, Gänge, { Ware: Menge }], dazu u.heim. Je eigene Burg p.buch: Tote und Fortgezogene.
// Die Kennung ist die erste Nummer eines Menschen und bleibt ihm. An ihr hängen Name, Alter und Eigenart, am Geschlecht (u.fem) die Figur (js/data/tracht.js, trachtNach).
//   person(w, u)        alles für die Tafel          druck(w, u)   was ihn gerade drückt, nur wahre Gründe     heute(w, u)  Gänge und Ware seit Sonnenaufgang
//   merke(w, u, art, x) ins Leben schreiben (nur eigene Leute, nicht die der Rechnergegner)                    angehoerige(w, u), wer(w, kennung)
//   uebergib(w, von, an, was)  aus einem Dorfbewohner wird derselbe Mensch als Soldat und zurück               abgang(w, u)  Tod oder Fortzug, ruft world.tick
//   w.emit('person', { id, neu, was, pl })   was: soldat, heim, tod, fort. neu = neue Nummer oder 0
import { BLD } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import { wen, bauwer, alsWas, mehrere } from '../data/worte.js';
import * as BAL from '../data/balance.js';
import { JOB_KIND } from '../data/kinds.js';
import { UHR } from '../data/tageslauf.js';
import { hash2 } from '../core/rng.js';
import { releaseWorker, einstellen } from './jobs.js';
import { beuge, namenspaar, erbname, umfang, spruch, reihe, gleicht, BERUFE, ZUG, AUCH, KAM, CHRONIK, DRUCK, KLEIN, WARUM, VERWANDT, ENDE, FRISCH } from '../data/person.js';

export const MASS = { ch: 8, buch: 60, kurz: BAL.WEEK * 2, trauer: BAL.SEASON * 2, brand: BAL.SEASON };
const WERT = { kennt: 9, hochzeit: 9, verlust: 9, soldat: 8, heim: 7, allein: 7, pranger: 6, dieb: 5, bau: 4, gesund: 4, brand: 3, haus: 3, fest: 2, wechsel: 1, stelle: 1 }; // wird es voll, geht das Unwichtigste zuerst
export const istPerson = u => !!u && u.da >= 0, kennung = u => u.vor || u.id;
const saat = w => (w.map.seed | 0) || 1, lebt = u => !!u && u.hp > 0 && !u.rm, nimm = (L, x) => L[Math.floor(x * L.length) % L.length];
const eigen = (w, u) => { const p = w.pl[u.pl]; return !!p && !p.ai; };
// Ändern Familie und eigenes Haus den Alltag? Nur in der eigenen Burg im Frieden des Dorfs. Burgen der Rechnergegner und Sturmgefechte laufen Takt für Takt wie ohne Personen, damit sich an Gegnern und Belagerungen nichts verschiebt
export const sesshaft = (w, p) => !!p && !p.ai && !w.mission?.id?.startsWith('sturm-');
// Lebender Mensch zu einer Kennung. Wer nie Soldat war, trägt sie noch als Nummer
export function wer(w, k) { if (!k) return null; const u = w.unit(k); if (istPerson(u) && !u.vor) return u; for (const c of w.units) if (c.vor === k && c.da >= 0) return c; return null; }

// ---------- Name und Alter ----------
const paar = (w, pl, k, fem) => namenspaar(w.pl[pl]?.partei, fem, k, saat(w));
// Kinder tragen den Beinamen des Vaters, ohne Vater den der Mutter. Er folgt aus der Kennung, darum gilt er auch, wenn die Eltern längst fort sind
const beiname = (w, u) => { const [, v, m] = u.fam || [], e = v || m; return e ? erbname(paar(w, u.pl, e, v ? 0 : 1)[1], u.fem) : paar(w, u.pl, kennung(u), u.fem)[1]; };
export const vorname = (w, u) => paar(w, u.pl, kennung(u), u.fem)[0];
export const name = (w, u) => `${vorname(w, u)} ${beiname(w, u)}`;
const ALT = k => 16 + Math.floor(46 * hash2(k, 11, 5) ** 1.35); // Alter bei der Ankunft
export const alter = (w, u) => ALT(kennung(u)) + Math.floor(Math.max(0, w.t - Math.max(0, u.da)) / BAL.YEAR);
// Monat und Jahr zu einem Takt. Der Kalender der Preußen-Kapitel läuft eigene Wege, dort bleibt es unbestimmt
export function datum(w, t) { if (w.opt.tagebuch || w.flags?.kal) return ''; const T = t + (w.opt.start || 0); return `${BAL.MONTHS[Math.floor(T % BAL.YEAR / BAL.MONTH)]} ${1250 + Math.floor(T / BAL.YEAR) + (T % BAL.YEAR / BAL.MONTH >= 10 ? 1 : 0)}`; }
const zeit = (w, t) => { const d = datum(w, t); return d ? 'Im ' + d : 'Vor einer Weile'; };
const fuelle = (s, u, z, n = '', N = n) => beuge(s.replace('{z}', z).replace('{n}', n).replace('{N}', N), u.fem).replace(/^./, c => c.toUpperCase());

// ---------- Familie ----------
const verwandt = (a, b) => { const x = kennung(a), y = kennung(b), A = a.fam || [], B = b.fam || []; return A.includes(y) || B.includes(x) || (A[1] && A[1] === B[1]) || (A[2] && A[2] === B[2]); };
export const partner = (w, u) => (u.fam?.[0] ? wer(w, u.fam[0]) : null);
export const ledig = (w, u) => !lebt(partner(w, u));
const binde = (a, b) => { (a.fam ||= [0, 0, 0])[0] = kennung(b); (b.fam ||= [0, 0, 0])[0] = kennung(a); };
// Wer zusammen ankommt, gehört oft zusammen: Paare ähnlichen Alters, dazu halbwüchsige Kinder, wenn die Jahre es hergeben
export function haushalte(w, L) {
  L = L.filter(u => istPerson(u) && eigen(w, u) && !u.fam && u.base !== 'child').sort((a, b) => a.id - b.id); const frei = new Set(L), P = [], jahre = u => ALT(kennung(u));
  for (const f of L) if (f.fem && hash2(f.id, 5, 77) < 0.62) for (const m of L) if (!m.fem && frei.has(f) && frei.has(m) && jahre(f) > 18 && jahre(m) > 18 && Math.abs(jahre(f) - jahre(m)) < 13) { binde(f, m); frei.delete(f); frei.delete(m); P.push([m, f]); }
  const passt = (e, c) => !e || (jahre(e) - jahre(c) > 16 && jahre(e) - jahre(c) < (e.fem ? 43 : 60)), eins = L.filter(u => frei.has(u)).map(u => (u.fem ? [null, u] : [u, null]));
  const da = new Set(), zahl = new Map(); for (const c of L) if (frei.has(c) && jahre(c) < 27 && hash2(c.id, 9, 77) < 0.7) { if (!da.size) for (const u of w.units) if (istPerson(u)) da.add(name(w, u)); const q = [...P, ...eins].find(([v, m]) => v !== c && m !== c && !(v || m).fam?.[1] && !(v || m).fam?.[2] && (zahl.get(v || m) || 0) < 3 && passt(v, c) && passt(m, c)); if (!q) continue; c.fam = [0, q[0] ? kennung(q[0]) : 0, q[1] ? kennung(q[1]) : 0]; const n = name(w, c); if (da.has(n)) { c.fam = null; continue; } /* zwei gleiche Namen im Dorf verwirren nur */ da.add(n); zahl.set(q[0] || q[1], (zahl.get(q[0] || q[1]) || 0) + 1); frei.delete(c); }
}
export function kinder(w, u) { const k = kennung(u), i = u.fem ? 2 : 1; return w.units.filter(c => c.da >= 0 && c.fam && c.fam[i] === k && lebt(c)); }
// Lebende Angehörige mit dem Verhältnis, in dem sie zu u stehen: p Partner, v Vater, m Mutter, s Sohn, t Tochter
export function angehoerige(w, u) {
  const R = [], [p, v, m] = u.fam || [], dazu = (k, art) => { const c = wer(w, k); if (lebt(c)) R.push({ u: c, art }); };
  dazu(p, 'p'); dazu(v, 'v'); dazu(m, 'm'); for (const c of kinder(w, u)) R.push({ u: c, art: c.fem ? 't' : 's' }); return R;
}
// Zwei Ledige für die Hochzeit, nach der Reihenfolge der Liste. Findet sich kein passendes Paar, feiert eines noch einmal
export function brautleute(w, L) {
  for (const f of L) if (f.fem && ledig(w, f)) for (const m of L) if (!m.fem && ledig(w, m) && !verwandt(f, m) && Math.abs(alter(w, f) - alter(w, m)) < 18) return [f, m];
  for (const f of L) if (f.fem) { const m = partner(w, f); if (m && L.includes(m)) return [f, m]; } return null;
}
export function traue(w, a, b) {
  if (!lebt(a) || !lebt(b)) return; if (a.fam?.[0] === kennung(b)) { merke(w, a, 'fest'); merke(w, b, 'fest'); return; }
  binde(a, b); merke(w, a, 'hochzeit', name(w, b)); merke(w, b, 'hochzeit', name(w, a));
}

// ---------- Lebenslauf ----------
export function merke(w, u, art, x) {
  if (!istPerson(u) || !eigen(w, u)) return; const L = (u.ch ||= []), alt = L[L.length - 1];
  if (art === 'kennt' && L.some(e => e[1] === art)) return; if ((art === 'brand' || art === 'dieb' || art === 'haus') && L.some(e => e[1] === art && w.t - e[0] < MASS.brand)) return;
  if (art === 'stelle') { const S = L.filter(e => e[1] === art || e[1] === 'wechsel'), q = S.pop(); if (q && q[2] === x) return; if (alt && alt === q && w.t - alt[0] < MASS.kurz) L.pop(); /* kaum angefangen, schon versetzt: Das zählt nicht */ else if (q) S.push(q); if (S.length) { if (S.at(-1)[2] === x) return; art = 'wechsel'; } } // gewechselt hat nur, wer vorher schon eine Stelle hatte
  if (art === 'bau') { const B = L.filter(e => e[1] === art); if (B.some(e => e[2] === x)) return; if (B.length > 1) L.splice(L.indexOf(B[1]), 1); } // zwei Bauten genügen, der erste bleibt
  const e = x === undefined ? [w.t, art] : [w.t, art, x]; { const S = CHRONIK[art], n = S ? umfang(S) : 0, d = n && wahl(u, e, n), da = L.filter(q => q[1] === art).map(q => wahl(u, q, n)); let i = d; for (let k = 0; k < n && da.some(j => gleicht(S, i, j)); k++) i = (i + 1) % n; if (i !== d) { e[2] ??= 0; e[3] = i; } } L.push(e);
  while (L.length > MASS.ch) { const fest = k => L[k][1] === 'heim' && L[k][0] === u.da; /* so kam er her */ let i = fest(0) ? 1 : 0; for (let k = i + 1; k < L.length - 1; k++) if ((WERT[L[k][1]] || 0) < (WERT[L[i][1]] || 0)) i = k; L.splice(i, 1); }
}
// Welcher Satz zu einem Eintrag gehört, hängt nur an Mensch, Takt und Art. Er bleibt ihm, auch wenn andere Einträge wegfallen
const wahl = (u, e, n) => (e[3] ?? reihe(kennung(u) + e[0] * 17, n, e[1].length * 31 + e[1].charCodeAt(0))) % n;
const sache = (u, art, x) => (art === 'soldat' ? alsWas(x) : art === 'bau' ? wen(x) : art === 'stelle' || art === 'wechsel' ? (BERUFE[JOB_KIND[x]] || BERUFE[x])?.[u.fem ? 1 : 0] || 'Arbeitskraft' : BLD[x]?.n) || x || '';
const namen = (u, [, art, x]) => { if (art !== 'verlust' && art !== 'allein') return [sache(u, art, x), art === 'bau' ? bauwer(x) : undefined]; const [a, V] = [String(x)[0], String(x).slice(2)]; return [0, 1].map(i => `${VERWANDT[a]?.[i]} ${V}`); };
export function satz(w, u, e) {
  const [t, art] = e, L = CHRONIK[art]; return L ? fuelle(spruch(L, wahl(u, e, umfang(L))), u, zeit(w, t), ...namen(u, e)) : '';
}
// Dasselbe am Tag, an dem es geschah: nur, was schon wahr ist
export const frisch = (w, u, e, vor = '') => (FRISCH[e[1]] ? fuelle(vor + FRISCH[e[1]], u, '', ...namen(u, e)) : ''), vonHeute = (w, t) => t > 0 && Math.floor((t + UHR.versatz) / BAL.SEASON) === lichttag(w);
export function ankunft(w, u) { const k = kennung(u), L = u.ch?.[0]?.[1] === 'heim' && u.ch[0][0] === u.da ? KAM.heer : u.da > 0 ? KAM.zuzug : KAM.anfang; const i = reihe(k, umfang(L), saat(w)); return fuelle(vonHeute(w, u.da) ? L[0][i % L[0].length] : spruch(L, i), u, zeit(w, u.da)); } // wer heute erst kam, hat noch keine Geschichte dazu

// ---------- Tageswerk ----------
const lichttag = w => Math.floor((w.t + UHR.versatz) / BAL.SEASON);
// Ein Gang ist getan: n von g abgeliefert. fertig = false: Er lädt noch ab, die Ware zählt schon, der Gang erst mit dem letzten Griff
export function gang(w, u, g, n, fertig = true) { if (!istPerson(u) || !eigen(w, u)) return; const d = lichttag(w); if (!u.tag || u.tag[0] !== d) u.tag = [d, 0, {}]; if (fertig) u.tag[1]++; u.tag[2][g] = Math.round(((u.tag[2][g] || 0) + n) * 100) / 100; }
export const heute = (w, u) => (u.tag && u.tag[0] === lichttag(w) ? { gaenge: u.tag[1], waren: Object.entries(u.tag[2]) } : { gaenge: 0, waren: [] });

// ---------- Was drückt ----------
const grund = why => { const [k, g] = (why || '').split(':'); return k === 'need' && GOODS[g] ? `Es ${mehrere(g) ? 'fehlen' : 'fehlt'} ${GOODS[g].n}` : WARUM[k] || ''; };
// Höchstens zwei Gründe, das Ärgste zuerst. ernst 0 = nur eine Kleinigkeit, wenn sonst nichts ist
export function druck(w, u) {
  const p = w.pl[u.pl], k = kennung(u), R = [], dazu = (art, ernst, n, N) => { const L = DRUCK[art]; if (L) R.push({ k: art, ernst, txt: fuelle(spruch(L, reihe(k, umfang(L), art.length + art.charCodeAt(0))), u, '', n, N) }); }; if (!p) return R;
  if (u.sick) dazu('krank', 9); const L = u.ch || [], e = L.filter(q => (q[1] === 'verlust' || q[1] === 'allein') && w.t - q[0] < MASS.trauer).pop();
  if (e) { const a = String(e[2])[0], V = String(e[2]).slice(2); dazu(e[1] === 'verlust' ? 'trauer' : 'allein', 8, `${VERWANDT[a]?.[0]} ${V}`, `${VERWANDT[a]?.[1]} ${V}`); }
  if (u.u === 'civ') {
    if (!u.heim && p.people > p.homes) dazu('bett', 6); const b = u.job && w.bld(u.job), why = b && !b.site && u.wait > w.t - 5 ? grund(b.why) : ''; if (why) dazu('betrieb', 5, why); else if (!u.job && !u.sick && !u.crim && w.t - u.da > BAL.WEEK * 2) dazu('arbeit', 2.5);
    for (const f of p.popList || []) if (f.v < 0 && !(f.id === 'crowd' && !u.heim)) { const art = f.id === 'ev:dead' ? 'dead' : f.id; if (DRUCK[art]) dazu(art, Math.min(7, -f.v) * (0.45 + 0.9 * hash2(k, art.length * 7 + art.charCodeAt(0), 3))); } // jeden stört etwas anderes am meisten
  }
  R.sort((a, b) => b.ernst - a.ernst); if (!R.length) R.push({ k: 'klein', ernst: 0, txt: fuelle(nimm(KLEIN, hash2(k, Math.floor(w.t / BAL.SEASON), 41)), u, '') }); return R.slice(0, 2);
}

// ---------- Alles auf einmal, für die Tafel ----------
const kurz = (w, k, fem) => { const c = wer(w, k); if (c) return { id: lebt(c) ? c.id : 0, name: name(w, c), fem: c.fem, lebt: lebt(c) }; for (const p of w.pl) { const q = p.buch?.find(e => e.k === k); if (q) return { id: 0, name: q.n, fem: q.f, lebt: q.w === 'fort', fort: q.w === 'fort' }; } return { id: 0, name: '', fem, lebt: false, fort: true }; };
export function person(w, u) {
  if (!istPerson(u)) return null; const k = kennung(u), [p, v, m] = u.fam || [], N = name(w, u), i = N.indexOf(' '), nam = (c, f) => { const q = kurz(w, c, f); if (!q.name) q.name = paar(w, u.pl, c, f).join(' '); return q; };
  return { id: u.id, k, name: N, vorname: N.slice(0, i), herkunft: N.slice(i + 1), fem: u.fem, alter: alter(w, u), zug: [ZUG[reihe(k, ZUG.length, saat(w))], AUCH[reihe(k, AUCH.length, saat(w) * 7 + 3)]].map(s => beuge(s, u.fem)),
    seit: { t: u.da, datum: datum(w, u.da), txt: ankunft(w, u) }, haus: (u.heim && w.bld(u.heim)) || null, partner: p ? nam(p, u.fem ? 0 : 1) : null, eltern: [v && nam(v, 0), m && nam(m, 1)].filter(Boolean), kinder: kinder(w, u).map(c => kurz(w, kennung(c))),
    leben: (u.ch || []).map(e => ({ t: e[0], art: e[1], txt: vonHeute(w, e[0]) && FRISCH[e[1]] ? frisch(w, u, e, 'Heute ') + '.' : satz(w, u, e) })) };
}

// ---------- Aushebung und Entlassung ----------
export function uebergib(w, von, an, was) {
  if (!istPerson(von) || !an) return an; an.vor = kennung(von); an.da = von.da; an.fem = von.fem; an.nm = von.nm; an.fam = von.fam; an.ch = von.ch; an.heim = von.heim; an.tag = null;
  if (an.u === 'civ') an.kind = an.base = an.fem ? 'peasantF' : 'peasant'; else an.job = 0;
  von.da = -1; von.fam = von.ch = null; merke(w, an, was, was === 'soldat' ? an.u : undefined); w.emit('person', { id: von.id, neu: an.id, was, pl: an.pl }); return an;
}
// Truppen gibt es nur als Männer. Ausgehoben werden darum Männer; steht nur eine Frau am Feuer, nach der noch niemand gefragt hat und die zu niemandem gehört, war sie eben ein Mann. Zurück kommt false, wenn das nicht geht
export function alsMann(w, u) { if (!u.fem || !istPerson(u)) return !u.fem; if (u.fam || u.ch?.length || kinder(w, u).length) return false; u.fem = 0; u.kind = u.base = 'peasant'; return true; }

// Geht das nicht, rückt ein Mann aus einem Betrieb ein, und sie übernimmt seine Stelle. Gibt es auch den nicht, geht sie selbst
export function vertreten(w, u) {
  let best = null, bd = 1e12; for (const c of w.units) { const b = c.u === 'civ' && c.pl === u.pl && !c.fem && istPerson(c) && c.job && !c.siteJob ? w.bld(c.job) : null; if (!b?.ws || b.prog < 1 || !b.on || b.burn > 0 || c.carry || c.inside || c.up || c.sick || c.crim || c.leave || c.rm || c.hp <= 0 || c.kind === 'priest' || c.kind === 'oxcart') continue; const q = (c.x - u.x) ** 2 + (c.z - u.z) ** 2 + (c.fam ? 1e4 : 0); if (q < bd) { bd = q; best = c; } }
  if (!best) return u; const b = w.bld(best.job); releaseWorker(w, best); einstellen(w, u, b); return best;
}

// ---------- Tod und Fortzug ----------
function insBuch(w, u, wie, ursache) {
  const p = w.pl[u.pl]; if (!istPerson(u)) return; const N = name(w, u), V = vorname(w, u);
  if (p && !p.ai) {
    for (const { u: c, art } of angehoerige(w, u)) merke(w, c, wie === 'tod' ? 'verlust' : 'allein', { p: 'p', v: u.fem ? 't' : 's', m: u.fem ? 't' : 's', s: u.fem ? 'm' : 'v', t: u.fem ? 'm' : 'v' }[art] + ':' + V);
    const B = (p.buch ||= []); B.push({ k: kennung(u), n: N, f: u.fem, a: alter(w, u), da: u.da, t: w.t, w: wie, u: ursache, b: u.u === 'civ' ? u.kind : u.u }); if (B.length > MASS.buch) B.shift();
  }
  u.da = -1; w.emit('person', { id: u.id, neu: 0, was: wie, pl: u.pl });
}
export const gestorben = (w, u, ursache) => insBuch(w, u, 'tod', ursache);
// Entlassen, aber kein Bett frei: Er zieht weiter
export const fortgezogen = (w, u) => insBuch(w, u, 'fort', '');
// world.tick ruft das für jeden, der gleich aus der Welt genommen wird. Wer nur die Nummer gewechselt hat, ist keine Person mehr
export function abgang(w, u) { if (u.hp <= 0) insBuch(w, u, 'tod', u.u !== 'civ' ? 'gefallen' : u.hb && w.t - (u.ht || -99) < 20 ? 'kampf' : 'unglueck'); else if (u.leave) insBuch(w, u, 'fort', ''); }
export function nachruf(w, q) { const s = (L, a) => fuelle(nimm(L, hash2(q.k, a, 9)), { fem: q.f }, 'im ' + datum(w, q.t)); return q.w === 'fort' ? s(ENDE.fort, 1) : `${fuelle(ENDE.tod[q.u] || ENDE.tod.unglueck, { fem: q.f }, datum(w, q.t) ? 'im ' + datum(w, q.t) : 'vor einer Weile')} ${s(ENDE.tot, 2)}`; }

// ---------- Alte Spielstände ----------
// Menschen und Bauten teilen sich den Nummernzähler: Wer nach einem Bau kam, kam nicht früher als er. Wer zusammen ankam, wird wieder zu Familien
export function ergaenze(w) {
  const L = w.units.filter(u => u.u === 'civ' && !(u.da >= 0) && w.pl[u.pl]); if (!L.length) return 0; const B = w.blds.filter(b => b.born > 0).map(b => [b.id, b.born]).sort((a, b) => a[0] - b[0]), G = new Map(); L.sort((a, b) => a.id - b.id);
  let i = 0, t = 0; for (const u of L) { while (i < B.length && B[i][0] < u.id) t = Math.max(t, B[i++][1]); u.da = Math.min(t, w.t); const k = u.pl + ':' + u.da; if (!G.has(k)) G.set(k, []); G.get(k).push(u); } for (const g of G.values()) haushalte(w, g); return L.length;
}

// ---------- Ein Bett für jeden ----------
// Alle zwanzig Takte bekommen je Burg höchstens zwei Leute ein Haus zugeteilt, die schon eine Woche da sind und noch keines haben. suche = heim() aus tageslauf.js. Wer Familie hat, zieht zu ihr
export function betten(w, p, suche, platz) {
  const L = []; for (const u of w.units) if (u.u === 'civ' && u.pl === p.id && !u.heim && u.da >= 0 && w.t - u.da >= BAL.WEEK && !u.leave && !u.crim && !u.rm && u.hp > 0) L.push(u); if (!L.length) return;
  for (let i = 0, z = Math.floor(w.t / 20); i < Math.min(2, L.length); i++) { const u = L[(z * 2 + i) % L.length], b = angehoerige(w, u).map(a => a.u.u === 'civ' && a.u.heim && w.bld(a.u.heim)).find(q => q && q.prog >= 1 && platz(w, q)); if (b) u.heim = b.id; else suche(w, u, u.job && !u.siteJob ? w.bld(u.job) : null); }
}
