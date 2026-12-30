// Nachschlagewerk: macht aus den Spieldaten Artikel über Gebäude, Waren, Truppen, Geräte, Burgherren und das Volk. Dazu die Warenwege.
//   suche(text) → [Kennung…]   artikel(kennung, auf) → Element   ABTEILUNGEN → [{ id, n, farbe, gruppen: [[titel, [Kennung…]]] }]
// Kennungen: k:Kapitel  b:Gebäude oder Mauer  g:Ware  u:Truppe oder Gerät  l:Burgherr  v:Beliebtheit  e:Ereignis. Ohne Vorsilbe wird gesucht (finde).
import { h, zahl, roemisch } from './menu-kit.js';
import { icon, hasIcon, thumb, portrait, arms } from './art/index.js';
import { truppenbild } from './art/aufgebot.js';
import { PREUSSEN_AKTIV } from '../data/campaign.js';
import { BLD, WALLS, MENU, CATS } from '../data/buildings.js';
import { GOODS, STOCK, FOODS, LUX, ARMS } from '../data/goods.js';
import { UNITS, ENGINES, MOUNTED, MULT, TROOPS } from '../data/units.js';
import { TEAM } from '../data/teams.js';
import { D, LORD_IDS, GUIDE } from './menu-daten.js';
import { FRAKTIONEN, FRAKTION_IDS, gegnerInfo } from '../data/fraktionen.js';
import { INN_COVERS, TPS, MINE, ROUND, STEIN } from '../data/balance.js';
import { grund } from './menu-malen.js';
import { handbuch as fecht, schulnamen } from './fechtboden-hud.js';
import { sturmbild } from './menu-sturm.js';
import { mauerbild, wehrbild, SCHILDER } from './menu-mauer.js';

const POPN = D.texts.POPN || {}, EVT = D.texts.EVT || {}, BAU = id => BLD[id] || WALLS[id], E = o => Object.entries(o || {}), RUEST = { cloth: 'Stoff', leather: 'Leder', mail: 'Kette', plate: 'Platte', wood: 'Holz', beast: 'Fell' };
const LAGER = { stock: ['stock', 'Lagerplatz'], food: ['granary', 'Kornspeicher'], lux: ['kitchen', 'Hofküche'], arms: ['armoury', 'Rüstkammer'], none: ['stable', 'Stall'] };

// ---------- Warenwege: wer erzeugt, wer verbraucht ----------
const AUS = {}, EIN = {}, rein = (M, g, b) => { (M[g] ||= new Set()).add(b); };
export const wege = id => { // Arbeitsgänge eines Betriebs: [{ ein: [[Ware, Menge]], aus: [[Ware, Menge]], t }]
  const j = BLD[id]?.job; if (!j) return []; switch (j.k) {
    case 'craft': return j.rec.map(r => ({ ein: E(r.in), aus: E(r.out), t: r.t })); case 'wood': case 'quarry': case 'farm': case 'fish': return [{ ein: [], aus: E(j.out), t: j.t || j.grow }]; case 'herd': return [{ ein: [], aus: [...E(j.out), ...E(j.by)], t: j.t }];
    case 'hunt': return [{ ein: [], aus: [...E(j.out), ...E(j.by), ...(j.lux ? [[j.lux, 1]] : [])] }]; case 'inn': return [{ ein: [['ale', 1]], aus: [], dient: 'mood4', wort: 'Stimmung' }]; case 'priest': return [{ ein: [['candle', 1]], aus: [], dient: 'faith', wort: 'Glaube' }]; case 'dance': return [{ ein: [['robe', j.robes || 4]], aus: [], dient: 'honour', wort: 'Ehre' }]; case 'cook': return [{ ein: LUX.map(g => [g, 1]), aus: [], dient: 'honour', wort: 'Ehre' }]; case 'stable': return [{ ein: [], aus: [['horse', 1]], t: j.t }];
    default: return [];
  }
};
for (const id of Object.keys(BLD)) for (const r of wege(id)) { for (const [g] of r.ein) rein(EIN, g, id); for (const [g] of r.aus) rein(AUS, g, id); }
for (const [u, d] of E(UNITS)) for (const [g] of E(d.kit)) rein(EIN, g, 'u:' + u);
const erzeuger = g => [...(AUS[g] || [])], nutzer = g => [...(EIN[g] || [])];

// ---------- Kennungen ----------
const HERR = id => gegnerInfo(id), EIGEN = Object.values(BLD).filter(d => d.partei).map(d => d.id); // Burgherr oder Anführer einer Partei; Bauwerke, die nur eine Partei kennt
export const name = k => { const [a, id] = [k[0], k.slice(2)]; return { k: () => GUIDE.find(q => q.id === id)?.n, b: () => BAU(id)?.n, g: () => GOODS[id]?.n, u: () => UNITS[id]?.n, l: () => HERR(id)?.kurz || HERR(id)?.n, v: () => POPN[id]?.n, e: () => EVT[id]?.n }[a]?.() || id; };
export function finde(id) { if (!id) return null; if (/^[kbgulve]:/.test(id) && name(id) !== id.slice(2)) return id; const r = id.replace(/^[a-z]:/, ''); return BAU(r) ? 'b:' + r : UNITS[r] ? 'u:' + r : GOODS[r] ? 'g:' + r : HERR(r) ? 'l:' + r : GUIDE.some(q => q.id === r) ? 'k:' + r : POPN[r] ? 'v:' + r : EVT[r] ? 'e:' + r : null; }
// Im Handbuch stehen die gemalten Kapitelmotive. Die Bedienknöpfe behalten ihre Befehlszeichen.
const KAPITELBILD = { defend: 'cat:mil', shield: 'cat:mil', attack: 'joust', star: 'crown', season: 'season1' };
const EREIGNIS = { wedding: 'ev:wedding', minstrels: 'music', sickness: 'sick', rats: 'rats', wolves: 'wolf', bandits: 'bandit', thieves: 'crime' };
function zeichenVon(k) {
  const id = k.slice(2), a = k[0];
  if (a === 'k') {
    const j = GUIDE.find(q => q.id === id)?.icon;
    if (hasIcon('kap:' + j)) return 'kap:' + j;
    return KAPITELBILD[j] || (hasIcon(j) ? j : 'book');
  }
  if (a === 'b') return 'b:' + id;
  if (a === 'v' && id.startsWith('ev:') && !hasIcon(id)) return id.slice(3);
  if (a === 'e') return hasIcon('ev:' + id) ? 'ev:' + id : EREIGNIS[id] || id;
  return id;
}
// Bild einer Kennung in Größe g (rem)
export function bildchen(k, g = 3.5) {
  const id = k.slice(2), px = Math.round(g * 16 * 1.5), style = { '--g': g + 'rem' };
  if (k[0] === 'l') {
    const herr = HERR(id);
    return h('span.mm-kb.mm-bildnis', { style, html: portrait(herr.bild, 'neutral', { size: px, crop: 'kopf', color: TEAM[herr.color]?.hex }) });
  }
  if (k[0] === 'b') return h('span.mm-kb.bau', { style: { ...style, background: thumb(id) } });
  const zeichen = zeichenVon(k);
  // Einheiten und Kapitel mit derselben Figur zeigen überall dasselbe Gesicht.
  // Gerät, Themenzeichen und Ereignisse behalten ihre Buchmalerei.
  const klein = g <= 3.5;
  const bild = (k[0] === 'u' || k[0] === 'k') && truppenbild(zeichen, { size: px, crop: klein ? 'kopf' : undefined });
  if (bild && klein) return h('span.mm-kb.mm-bildnis', { style, html: bild });
  if (bild) return h('span.bildnis', { style: { width: g + 'rem' }, html: bild });
  return h('span.mm-kb', { style, html: icon(zeichen, { size: px }) });
}

// Nur die Orte der Marienburg, keine weiteren Missionsbauten. Lage und Suchwörter
// nach preussen/burg.js, kap9.js und docs/research/preussen/01-burg-und-stadt.md (auch § 5.5).
const ORTE = {
  mb_hochschloss: ['Im eigenen Zwinger', 'Rechtes Hus'],
  mb_westfluegel: ['Westflügel des Mittelschlosses', 'Großen Remter Firmarie'],
  mb_nordfluegel: ['Mittelschloss, zur Vorburg hin'],
  mb_ostfluegel: ['Ostflügel des Mittelschlosses', 'Gastkammern'],
  mb_danzker: ['Über dem Graben am Hochschloss', 'Dansker Danczk Abortturm'],
  mb_karwan: ['Vorburg', 'Karwen Zeughaus Wagenschuppen'],
  mb_lorenz: ['Vorburg', 'St Lorenz Sankt Lorenz Kapelle'],
  mb_speicher: ['Vorburg an der Nogat', 'Kornhaus am Fluss'],
  mb_bruecke: ['Über die Nogat', 'Nogat-Brücke Brücke über die Nogat'],
  mb_pfaehle: ['In der Nogat', 'Pfahlstümpfe'],
  mb_johannes: ['Stadt', 'St Johannes Sankt Johannes Johanneskirche Pfarrkirche'],
  mb_rathaus: ['Stadt'], mb_brandstatt: ['Stadt'],
  mb_wagen: ['Burghöfe'], mb_vorrat: ['Burghöfe'], mb_lager: ['Burghöfe'], mb_pferch: ['Burghöfe'],
};
const MARIENBURG = Object.keys(ORTE).map(id => 'b:' + id);

// Auch am verblassenden Seitenrand bleibt der Name beim Blättern mit den Pfeiltasten lesbar.
export const kachel = (k, auf, g = 3.5) => h('button.mm-kachel', { type: 'button', data: { k }, style: MARIENBURG.includes(k) && { 'scroll-margin-block': '1.75rem' }, onclick: () => auf(k) }, bildchen(k, g), h('span', name(k)));

const GEZEIGTE_TRUPPEN = new Set([...BLD.barracks.recruit, ...BLD.merc.recruit, ...BLD.siegeyard.recruit, ...(BLD.abbey?.recruit || [])]);
const WEITERE_TRUPPEN = TROOPS.filter(u => !GEZEIGTE_TRUPPEN.has(u));
export const ABTEILUNGEN = [
  { id: 'k', n: 'Kapitel', farbe: '#8e2c1b', gruppen: [['Inhalt', GUIDE.map(q => 'k:' + q.id)]] },
  { id: 'b', n: 'Bauten', farbe: '#6b4a2a', gruppen: [...E(MENU).map(([c, L]) => [CATS[c].n, [...(c === 'castle' ? ['b:keep'] : []), ...L.map(i => 'b:' + i), ...(c === 'mil' ? ['b:hamlet', 'b:camp'] : [])]]), ['Nur für eine Partei', EIGEN.map(i => 'b:' + i)]] },
  { id: 'g', n: 'Waren', farbe: '#5f8a3a', gruppen: [['Auf dem Lagerplatz', STOCK], ['Im Kornspeicher', FOODS], ['In der Hofküche', LUX], ['In der Rüstkammer', [...ARMS, 'horse']]].map(([n, L]) => [n, L.map(g => 'g:' + g)]) },
  { id: 'u', n: 'Truppen', farbe: '#2c63ad', gruppen: [['Aus der Kaserne', BLD.barracks.recruit], ['Aus dem Söldnerlager', BLD.merc.recruit], ['Aus Blidenhaus und Kloster', [...BLD.siegeyard.recruit, ...(BLD.abbey?.recruit || [])]], ...(WEITERE_TRUPPEN.length ? [['Weitere Truppen', WEITERE_TRUPPEN]] : []), ['Belagerungsgerät', ENGINES], ['Du selbst', ['lord']]].map(([n, L]) => [n, L.map(u => 'u:' + u)]) },
  { id: 'l', n: 'Nachbarn', farbe: '#7a3b8f', gruppen: [['Anführer der Parteien', FRAKTION_IDS.map(l => 'l:' + l)], ['Die Burgherren des Firngaus', LORD_IDS.map(l => 'l:' + l)]] },
  { id: 'v', n: 'Volk', farbe: '#b9752a', gruppen: [['Was die Stimmung bewegt', Object.keys(POPN).map(i => 'v:' + i)], ['Was so dazwischenkommt', Object.keys(EVT).map(i => 'e:' + i)]] },
  ...(PREUSSEN_AKTIV ? [{ id: 'orte', n: 'Orte', farbe: '#38645b', gruppen: [['Die Marienburg', MARIENBURG]] }] : []),
];
const ALLE = [...new Set(ABTEILUNGEN.flatMap(a => a.gruppen.flatMap(q => q[1])))], klein = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), TEXT = k => { const id = k.slice(2), d = { b: BAU, u: i => UNITS[i], l: HERR, v: i => POPN[i], e: i => EVT[i] }[k[0]]?.(id); return [name(k), d?.d, d?.vice, k[0] === 'b' ? CATS[d?.cat]?.n : '', k[0] === 'u' ? schulnamen(id).join(' ') : ''].filter(Boolean).join(' '); };
// Nur Namen, Lage und belegte Stichwörter durchsuchen. Die Beschreibungen verraten teils den Verlauf.
const ORTSTEXT = new Map(MARIENBURG.map(k => {
  const t = [name(k), ...ORTE[k.slice(2)]].join(' ').toLowerCase().replaceAll('ß', 'ss');
  return [k, klein(t + ' ' + t.replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue'))];
}));
// Nur die Nachbarn im Register. Name, Beiname und Sitz ergänzen die bisherigen Treffer.
const namensform = s => klein(s).replaceAll('ł', 'l').replaceAll('ß', 'ss');
const STECKBRIEFE = new Map(ALLE.filter(k => k[0] === 'l').map(k => {
  const { n, bei, seat } = HERR(k.slice(2));
  return [k, [n, bei, seat].filter(Boolean).map(namensform)];
}));
export function suche(t) {
  const q = klein(t.trim()); if (!q) return [];
  const ort = q.replaceAll('ß', 'ss'), gruppe = PREUSSEN_AKTIV && q.length >= 3 && 'marienburg'.startsWith(q.replace(/^die +/, ''));
  const nachbar = namensform(q);
  const w = k => {
    if (!PREUSSEN_AKTIV && ORTSTEXT.has(k)) return 9;
    const n = klein(name(k));
    if (n === q) return 0;
    if (n.startsWith(q)) return 1;
    if (n.includes(q)) return 2;
    if (k.startsWith('k:')) return klein(GUIDE.find(item => item.id === k.slice(2))?.keywords || '').includes(q) ? 3 : 9;
    if (ORTSTEXT.has(k)) return gruppe || ORTSTEXT.get(k).includes(ort) ? 3 : 9;
    if (klein(TEXT(k)).includes(q)) return 3;
    return q.length >= 3 && STECKBRIEFE.get(k)?.some(s => s.includes(nachbar)) ? 4 : 9;
  };
  return ALLE.map(k => [w(k), k]).filter(a => a[0] < 9).sort((a, b) => a[0] - b[0]).map(a => a[1]).slice(0, 40);
}

// ---------- Verweise im Fließtext: Namen von Bauten, Waren, Truppen und Nachbarn führen zu ihrem Artikel, je Artikel einmal, auch gebeugt ----------
const UML = { a: 'ä', o: 'ö', u: 'ü', au: 'äu' }, formen = n => { const m = n !== 'Kraut' && /^(.*?)(au|a|o|u)([^aeiouäöü]+)$/.exec(n), r = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return [r + '(?:e?n|e?s|er?|ern)?', m && m[1] + UML[m[2]] + m[3] + '(?:er?n?)'].filter(Boolean).join('|'); };
// Allgemeine Wörter wie „Vorräte“ im Fließtext nicht auf einen einzelnen Ort der Kampagne verlinken.
const WORT = ALLE.filter(k => 'bgul'.includes(k[0]) && !MARIENBURG.includes(k)).map(k => [k, name(k)]).sort((a, b) => b[1].length - a[1].length), MUSTER = new RegExp(`(?<![\\p{L}-])(?:${WORT.map(w => `(${formen(w[1])})`).join('|')})(?![\\p{L}-])`, 'gu');
const verweise = (t, auf, schon, ab = 0) => { if (!auf) return t; const T = []; let i = 0; for (const m of t.matchAll(MUSTER)) { const k = WORT[m.slice(1).findIndex(Boolean)][0]; if (schon.has(k) || m.index < ab) continue; schon.add(k); T.push(t.slice(i, m.index), h('button.mm-wort', { type: 'button', onclick: () => auf(k) }, m[0])); i = m.index + m[0].length; } return [...T, t.slice(i)]; };

// ---------- Bausteine der Artikel ----------
const preis = c => h('span.mm-preis', E(c).filter(([, n]) => n).map(([g, n]) => h('span', { title: GOODS[g]?.n || (g === 'gold' ? 'Gold' : 'Ehre'), html: icon(g, { size: 26 }) }, h('b', n % 1 ? n.toFixed(n < 0.4 ? 2 : 1).replace('.', ',') : zahl(n)))));
const zeile = (n, w) => w !== undefined && w !== null && w !== '' && w !== false && [h('dt', n), h('dd', w)], verweis = (k, auf) => h('button.mm-verweis', { type: 'button', onclick: () => auf(k), data: { k } }, bildchen(k, 1.625), name(k)), liste = (L, auf) => h('.mm-verweise', L.map(k => verweis(k, auf))), saetze = (t, auf, schon = new Set()) => (Array.isArray(t) ? t : [t]).filter(Boolean).map(p => h('p', verweise(p, auf, schon)));
const kopf = (k, unter, bild) => h('.mm-artikelkopf', h('div', h('.unterzeile', unter), h('h2', name(k))), bild || h('span.mm-artikelbild', bildchen(k, 7.5)));
const pfeil = (g, n, auf) => (g ? h('button.mm-pfeil', { type: 'button', onclick: () => auf('g:' + g), title: GOODS[g]?.n, 'aria-label': GOODS[g]?.n }, h('span', { html: icon(g, { size: 30 }) }), n > 1 && h('b', String(n))) : h('span.mm-pfeil.leer'));
// Warenweg als Band: Betrieb → Ware → Betrieb … bis zum Verbraucher
function band(id, r, auf) {
  const vor = [], nach = [], da = new Set([id]); let g = r.ein[0]; if (r.ein.length === 1) while (g && vor.length < 3) { const p = erzeuger(g[0]).find(b => !da.has(b)); if (!p) break; da.add(p); const w = wege(p).find(q => q.aus.some(a => a[0] === g[0])); vor.unshift({ b: p, g: g[0], n: g[1] }); g = w?.ein[0]; }
  let a = r.aus[0], letzt = null; while (a && nach.length < 3) { const u = nutzer(a[0]).filter(b => !da.has(b)), c = u.find(b => !b.startsWith('u:')); if (!c) { letzt = { g: a[0], n: a[1], b: LAGER[GOODS[a[0]].s][0], u }; break; } da.add(c); nach.push({ b: c, g: a[0], n: a[1] }); const w = wege(c).find(q => q.ein.some(e => e[0] === a[0])); a = w?.aus[0]; if (!a && w?.dient) { letzt = { sinn: w.dient, wort: w.wort }; } }
  const K = (b, ich) => h('button.mm-glied', { type: 'button', class: ich ? 'ich' : '', onclick: () => auf('b:' + b) }, bildchen('b:' + b, 3.25), h('span', BLD[b].n)); const T = []; vor.forEach(v => T.push(K(v.b), pfeil(v.g, v.n, auf))); T.push(K(id, 1)); nach.forEach(v => T.push(pfeil(v.g, v.n, auf), K(v.b)));
  if (letzt?.sinn || r.dient) T.push(h('span.mm-pfeil.leer'), h('span.mm-glied.sinn', h('span.mm-kb', { style: { '--g': '3.25rem' }, html: icon(letzt?.sinn || r.dient, { size: 64 }) }), h('span', letzt?.wort || r.wort))); else if (letzt) { T.push(pfeil(letzt.g, letzt.n, auf)); const s = letzt.u.filter(x => x.startsWith('u:')); T.push(s.length ? h('span.mm-glied.leute', h('span', s.slice(0, 3).map(u => bildchen(u, 2.5))), h('span', 'Kaserne')) : K(letzt.b)); }
  return T.length > 1 && h('.mm-band', T);
}
const werte = L => h('.mm-werte', L.filter(Boolean).map(([n, w, t]) => [h('span', n), h('span.balken.schmal', { style: { '--w': Math.max(0.02, Math.min(1, w)) } }, h('i')), h('b.zahl', t)]));

// ---------- Belagerung: wie viele Treffer ein Bauwerk aushält (Haltbarkeit und Wucht wie in js/sim) ----------
const HAELT = ['palisade', 'gateWood', 'wallLow', 'wall', 'gate1', 'gate2', 'turret', 'towerSq', 'towerRd', 'towerGr'], STUERMT = ['ram', 'catapult', 'trebuchet', 'sapper'];
const treffer = (b, u) => Math.ceil(BAU(b).hp / (b === 'towerRd' ? ROUND : 1) / (u === 'sapper' ? (WALLS[b] ? MINE.wall : MINE.tower) : UNITS[u].bdmg * (WALLS[b]?.k > 1 ? STEIN.wall : 1))), haerte = n => (n > 12 ? 'gut' : n < 5 ? 'mau' : ''), womit = u => (u === 'sapper' ? 'Stollen' : UNITS[u].n), sek = u => String(Math.round((UNITS[u].rcd || UNITS[u].cd) / TPS)).replace('.', ',');
const haltetafel = auf => [h('h3', 'Wie viele Treffer hält was aus?'), h('table.mm-haltetafel', h('thead', h('tr', h('th'), STUERMT.map(u => h('th', h('button', { type: 'button', onclick: () => auf('u:' + u), title: UNITS[u].n }, bildchen('u:' + u, 2.5), h('span', womit(u))))))), h('tbody', HAELT.map(b => h('tr', h('th', verweis('b:' + b, auf)), STUERMT.map(u => h('td', { class: haerte(treffer(b, u)) }, zahl(treffer(b, u)))))))), h('p.leise', `Der Widder stößt alle ${sek('ram')} Sekunden zu, die Mange wirft alle ${sek('catapult')}, die Blide alle ${sek('trebuchet')}. Ein Stollen zählt als ein Treffer. Aber was für einer.`)];
const DREI = [['I', 'Oben drüber', 32, 19], ['II', 'Mitten hindurch', 66, 76], ['III', 'Unten durch', 22, 90]], sturmtafel = () => grund(h('.mm-sturm', { role: 'img', 'aria-label': 'Tafelbild: Ebenhoch und Leiter an der Mauer, der Widder am Tor, ein Stollen unter dem Turm' }, DREI.map(([z, t, x, y]) => h('span', { style: { left: x + '%', top: y + '%' } }, h('b', z), t))), (g, w, H) => sturmbild(g, w, H));

// ---------- Mauern der Größe nach und alles, was im Weg steht: Tafelbilder mit Namensschildern, die zum Artikel führen ----------
const komma = n => String(n).replace('.', ','), schildertafel = (id, malen, was, auf, mass) => grund(h('.mm-sturm.mm-reihe', { class: id, role: 'group', 'aria-label': was }, SCHILDER[id].map(([k, x, y]) => h('button', { type: 'button', tabindex: -1, style: { left: x + '%', top: y + '%' }, onclick: () => auf(k) }, name(k), mass && h('b', mass(k.slice(2)))))), malen);
const TAFEL = { sturm: sturmtafel, mauern: auf => [schildertafel('mauern', mauerbild, 'Tafelbild: Palisade, Mauern, Torhaus und Türme der Größe nach', auf, i => komma(BAU(i).top || BAU(i).h)), h('p.leise.mm-legende', 'Höhen in Kacheln. Ein Feld der Messlatte ist eine Kachel, ein Bogenschütze ungefähr auch.')], abwehr: auf => schildertafel('abwehr', wehrbild, 'Tafelbild: ein Heer im Regen vor Fallgrube, Rollstämmen und Wassergraben, dahinter Turm, Mauer, Tor und ein voller Speicher', auf) };

// ---------- Artikel ----------
export function steckbrief(id, auf) {
  const l = HERR(id), t = l.traits || {}, schon = new Set(['l:' + id]); return [h('.mm-artikelkopf.lord', h('div', h('.unterzeile', `${l.titel ? l.titel + ', ' : ''}${l.bei || ''}`), h('h2', l.n), h('p.mm-motto', /^[„»]/.test(l.motto) ? l.motto : `„${l.motto}“`)), h('span.mm-lordbild', h('span.bildnis', { html: portrait(l.bild, 'neutral', { size: 132, color: TEAM[l.color]?.hex }) }), h('span.mm-svg', { html: arms(l.arms, { size: 54 }) }))), saetze(l.d, auf, schon), l.tip && h('p.mm-rat', h('b', 'Rat: '), verweise(l.tip, auf, schon)),
    h('.mm-zuege', [['Baulust', t.build], ['Wirtschaft', t.eco], ['Angriffslust', t.aggro], ['Belagerung', t.siege], ['Geduld', t.wait]].filter(q => q[1] !== undefined).map(([n, v]) => [h('span', n), h('span.balken.schmal', { style: { '--w': v } }, h('i'))])), h('.mm-gefahr', h('span', 'Gefahr'), h('span', { 'aria-label': `${l.tier} von 10` }, Array.from({ length: 10 }, (_, i) => h('i', { class: i < l.tier ? 'an' : '' }))))];
}
const ART = {
  k(id, auf) { const i = GUIDE.findIndex(q => q.id === id), q = GUIDE[i], schon = new Set(id === 'nachbarn' ? LORD_IDS.map(l => 'l:' + l) : []); return [kopf('k:' + id, `Kapitel ${roemisch(i + 1)}`), TAFEL[id]?.(auf), q.txt.map((t, n) => (n ? h('p', verweise(t, auf, schon)) : h('p.initiale', verweise(t, auf, schon, 1)))), id === 'nachbarn' && liste(LORD_IDS.map(l => 'l:' + l), auf), id === 'sturm' && haltetafel(auf), q.see?.length > 0 && [h('h3', 'Zum Nachschlagen'), liste(q.see.map(finde).filter(Boolean), auf)]]; },
  b(id, auf) {
    const d = BAU(id), W = wege(id), m = MOUNTED[d.engine], gross = d.s ? `${d.s[0]} × ${d.s[1]} Kacheln` : 'je Kachel', B = d.bonus || {}, holt = [...new Set(W.flatMap(r => r.ein.map(e => e[0])))], gibt = [...new Set(W.flatMap(r => r.aus.map(e => e[0])))];
    const lage = ORTE[id]?.[0];
    return [kopf('b:' + id, lage ? 'Marienburg' : CATS[d.cat]?.n || ''), saetze(d.d, auf, new Set(['b:' + id])), d.f && h('p.mm-rand', d.f), W.map(r => band(id, r, auf)), h('dl.mm-daten', zeile('Baut nur', d.partei && FRAKTIONEN[d.partei]?.name), lage ? zeile('Lage', lage) : zeile('Kosten', d.unbuildable ? 'Steht schon oder gar nicht' : Object.keys(d.cost || {}).length ? preis(d.cost) : 'nichts'), zeile('Platz', gross), zeile('Arbeitskräfte', d.w > 0 && zahl(d.w)), zeile('Bedienung', d.crew && `${d.crew} Rüstmeister`), zeile('Wohnraum', d.house && `${d.house} Menschen`), zeile('Rang', d.rank > 1 && `ab Rang ${d.rank}`), zeile('Höchstens', d.max && `${d.max} je Burg`), zeile('Haltbarkeit', d.hp && zahl(d.hp)), zeile('Höhe', (d.top || d.h) && `${String(d.top || d.h).replace('.', ',')} Kacheln`), zeile('Reichweite', m ? `${m.rng} Kacheln` : d.job?.range && `${d.job.range} Kacheln`), zeile('Beliebtheit', B.pop && `+${B.pop}`), zeile('Burgpracht', d.pr && `+${d.pr}`), zeile('Versorgt', id === 'inn' ? `${INN_COVERS} Kehlen` : d.covers && `${d.covers} Menschen`), W.length > 0 && W[0].t && zeile('Ein Arbeitsgang', `rund ${zahl(W[0].t / 10)} Sekunden, dazu die Wege`), zeile('Boden', { 1: 'nur auf Steinvorkommen', 2: 'nur auf Erzvorkommen', 3: 'nur im Moor' }[d.need?.dep] || (d.need?.near === 'water' ? 'nahe am Wasser' : d.need?.fertile && 'nur auf fruchtbarem Boden'))),
      HAELT.includes(id) && [h('h3', 'Hält so viele Treffer aus'), h('.mm-wirkung.vier', STUERMT.map(u => h('div', { class: haerte(treffer(id, u)) }, h('b', zahl(treffer(id, u))), h('span', womit(u)))))],
      d.up && [h('h3', 'Ausbau'), h('dl.mm-daten', d.up.map(u => zeile(u.n, h('span', preis(u.cost), ` Rang ${u.rank}, ${u.house} Menschen`))))], d.recruit && [h('h3', 'Hier zu haben'), liste(d.recruit.map(u => 'u:' + u), auf)], (holt.length > 0 || gibt.length > 1) && [h('h3', 'Waren'), liste([...holt, ...gibt].map(g => 'g:' + g), auf)]];
  },
  g(id, auf) { const d = GOODS[id], L = LAGER[d.s], P = erzeuger(id), N = nutzer(id), bn = N.filter(b => !b.startsWith('u:')), un = N.filter(b => b.startsWith('u:')), p = P[0], r = p && wege(p).find(w => w.aus.some(a => a[0] === id)), bau = ['wood', 'stone', 'iron', 'pitch'].includes(id); return [kopf('g:' + id, `Liegt ${{ stock: 'auf dem Lagerplatz', food: 'im Kornspeicher', lux: 'in der Hofküche', arms: 'in der Rüstkammer', none: 'im Stall' }[d.s]}`), h('p', { stock: bau ? 'Rohstoff für fast alles, was stehen bleiben soll.' : 'Zwischenware. Bringt erst etwas, wenn sie weiterwandert.', food: 'Kommt auf den Tisch. Je mehr Sorten, desto besser die Laune.', lux: 'Feines für die Festtafel. Das Volk bekommt davon nur den Duft.', arms: 'Gerät für die Kaserne. Nicht zum Spielen.', none: 'Frisst viel, trägt mehr.' }[d.s]), p && band(p, { ein: r.ein, aus: [r.aus.find(a => a[0] === id)] }, auf), h('dl.mm-daten', zeile('Einkauf', d.buy > 0 && h('span', preis({ gold: d.buy }), ' je Stück')), zeile('Verkauf', d.sell > 0 && h('span', preis({ gold: d.sell }), ' je Stück')), zeile('Lagerort', L[1])), P.length > 0 && [h('h3', 'Kommt von'), liste(P.map(b => 'b:' + b), auf)], N.length > 0 && [h('h3', 'Geht an'), liste([...bn.map(b => 'b:' + b), ...un], auf)]]; },
  u(id, auf) {
    const d = UNITS[id], wo = Object.keys(BLD).filter(b => BLD[b].recruit?.includes(id)), s = d.rdmg || d.dmg || 0, typ = d.rdmg ? d.rtype : d.type, F = MULT[typ] || MULT[{ boulder: 'stone', firebolt: 'fire' }[typ]] || MULT.stone, FE = fecht(id, auf);
    return [kopf('u:' + id, d.engine ? 'Belagerungsgerät' : d.merc ? 'Söldner' : d.mount ? 'Reiterei' : d.hero ? 'Burgherrschaft' : 'Truppe'), saetze(d.d, auf, new Set(['u:' + id])), d.v && h('p.mm-rand', d.v), FE[0],
      werte([['Leben', d.hp / (d.engine ? 1100 : 400), zahl(d.hp)], ['Tempo', d.spd / 4, d.spd ? d.spd.toFixed(1).replace('.', ',') : 'steht'], d.dmg > 0 && ['Nahkampf', d.dmg / 60, zahl(d.dmg)], d.rdmg > 0 && ['Fernkampf', d.rdmg / (d.engine ? 160 : 60), zahl(d.rdmg)], d.rng > 0 && ['Reichweite', d.rng / 44, zahl(d.rng)], d.bdmg > 0 && ['Gegen Mauern', d.bdmg / (d.engine ? 230 : 16), zahl(d.bdmg)]]),
      h('dl.mm-daten', zeile('Kosten', !d.hero && h('span', preis({ gold: d.gold, ...(d.wood ? { wood: d.wood } : {}), honour: d.honour, ...d.kit }))), zeile('Rüstung', RUEST[d.armor]), zeile('Mannschaft', d.engine && `${d.crew} Rüstmeister`), zeile('Vorrat', d.ammo && `${d.ammo} Schuss`), zeile('Rang', d.rank > 1 && `ab Rang ${d.rank}`), zeile('Gegen Reiter', d.vsMount && `${String(d.vsMount).replace('.', ',')}-facher Schaden`), zeile('Ausgehoben in', wo.length > 0 && liste(wo.map(b => 'b:' + b), auf))),
      STUERMT.includes(id) && [h('h3', id === 'sapper' ? 'So viele Stollen, bis es fällt' : 'So viele Treffer, bis es fällt'), h('.mm-wirkung.fuenf', HAELT.map(b => h('div', { class: { gut: 'mau', mau: 'gut' }[haerte(treffer(b, id))] || '' }, h('b', zahl(treffer(b, id))), h('span', BAU(b).n))))],
      s > 0 && !d.engine && [h('h3', d.rdmg ? 'Ein Schuss wirkt gegen' : 'Ein Schlag wirkt gegen'), h('.mm-wirkung', ['cloth', 'leather', 'mail', 'plate', 'wood'].map(a => h('div', { class: F[a] >= 0.85 ? 'gut' : F[a] < 0.45 ? 'mau' : '' }, h('b', zahl(s * F[a])), h('span', RUEST[a]))))], FE[1]];
  },
  l: (id, auf) => steckbrief(id, auf), v(id, auf) { const d = POPN[id], schon = new Set(); return [kopf('v:' + id, 'Beliebtheit'), saetze(d.d, auf, schon), h('p.mm-rat', h('b', 'Abhilfe: '), verweise(d.fix, auf, schon))]; }, e(id, auf) { const d = EVT[id], schon = new Set(); return [kopf('e:' + id, d.good ? 'Erfreuliches Ereignis' : 'Unerfreuliches Ereignis'), saetze(d.d, auf, schon), d.fix && h('p.mm-rat', h('b', 'Was hilft: '), verweise(d.fix, auf, schon))]; },
};
export const artikel = (k, auf) => h('.mm-artikel', { data: { k } }, ART[k[0]](k.slice(2), auf));
