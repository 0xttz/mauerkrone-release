// Kartenwerkstatt: eigene Landschaften formen, ablegen, verschicken und bespielen.
// Eine Karte ist nur ihre Bauanleitung R (siehe werkstatt-werker.js). Jeder Strich hängt Handgriffe an R.ops, Zurücknehmen blättert in den alten Fassungen.
// Zwei Gesellen rechnen abwechselnd: Der vordere hält die gezeigte Karte und malt jeden Strich sofort mit, der hintere baut sie nach dem Loslassen vollständig neu.
import { h, svg, knopf, blaettern, schieber, schalter, zeichen, lesen, merken, zahl, kl, ruhig, roemisch, MAC } from './menu-kit.js';
import { grund, brett, pergament, maserung, zug as umzug, kurve, F } from './menu-malen.js';
import { rahmen } from './menu-rahmen.js';
import { einkleiden, gefechtSetup } from './menu-partie.js';
import { KARTEN, LANDSCHAFT, JAHR } from './menu-daten.js';
import { bildchen } from './menu-karten.js';
import { icon } from './art/index.js';
import * as Pinsel from './art/pinsel.js';
import { TEAM } from '../data/teams.js';
import { GOODS } from '../data/goods.js';
import { TER, TER_NAME, TREES } from '../data/terrain.js';
import { PAD, REACH, minSize } from '../sim/mapgen.js';
import { ziergrund } from './werkstatt-zier.js';
import { BILD } from './werkstatt-bilder.js';
import { Werk, ZIER, WINKEL, GROESSEN, MAX_OPS, MAX_BURGEN, RAND, WAREN, LIEFERT, PUNKTE, putzen, putzeOp, nummern, spielbar, vorlage, verdichten, strich, alsText, ausText, duenn, laenge, verlauf, naechste, furten, muendung, maengel, zaehl, halte } from './werkstatt-werker.js';

if (typeof document !== 'undefined' && !document.querySelector('link[href$="werkstatt.css"]')) await new Promise(ok => document.head.append(h('link', { rel: 'stylesheet', href: new URL('../../css/werkstatt.css', import.meta.url).href, onload: ok, onerror: ok })));
const { hypot, min, max, round, floor, abs, PI, log2 } = Math, TAU = 2 * PI, wuerfel = (a, b) => a + floor(Math.random() * (b - a + 1)), eins = L => L[floor(Math.random() * L.length)], komma = v => String(round(v * 10) / 10).replace('.', ',');

// ---------- Bilder der Werkzeuge ----------
const SONST = { hand: 'stop', STONE: 'stone', IRON: 'iron', PITCH: 'pitch', herd: 'deer', pack: 'wolf' }, bild = (k, vektor = false) => (BILD[k] ? Pinsel.svg('0 0 32 32', 32, 32, BILD[k]) : icon(SONST[k] || k, { size: 32, vektor })), symbol = (k, cls = '') => svg(bild(k), 'mm-svg mw-symbol ' + cls);

// ---------- Werkzeuge ----------
// art: 'tupf' (Tupfer reihen sich beim Ziehen), 'kreis' (viele Kreise werden eine Form), 'linie', 'platz' (ein Stück, beim Ziehen noch zu schieben)
// m: Regler [Feld, Name, von, bis, Schritt, Anfang, Anzeige]; gibt: feste Angaben des Handgriffs
const GRUPPE = ['Gelände', 'Wasser und Wege', 'Wald', 'Boden', 'Schätze', 'Tiere', 'Leute', 'Zier'], TASTE = { hand: 'G', weg: 'R' };
const breit = (a, b, w) => ['r', 'Größe', a, b, 1, w, v => String(v * 2)], mal2 = (k, n, a, b, s, w) => [k, n, a, b, s, w, v => komma(v * 2)], hoch = (n, a, b, w) => ['h', n, a, b, 0.5, w, komma], boden = (k, n, d) => ({ n, g: 3, art: 'tupf', op: 'ter', gibt: { k }, m: [breit(2, 24, 6)], d }), schatz = (k, n, r, d) => ({ n, g: 4, art: 'platz', op: 'dep', gibt: { k }, m: [['r', 'Größe', 3, 10, 0.5, r, v => String(v * 2)]], d });
export const WZ = {
  hand: { n: 'Greifen', g: -1, d: 'Burgen, Weiler, Wild, Schätze und Zierstücke anfassen und schieben. Flüsse und Wege haben dafür Griffe. Auf leerem Grund wandert das ganze Blatt.' },
  weg: { n: 'Radieren', g: -1, d: 'Mit dem Messer, wie es die Schreiber tun: Ein Klick schabt fort, was gesetzt wurde. Der Rechtsklick kann das mit jedem Werkzeug.' },
  hill: { n: 'Hügel', g: 0, art: 'tupf', op: 'hill', m: [breit(6, 32, 14), hoch('Höhe', 1, 10, 5)], d: 'Häuft Erde auf. Wer oben wohnt, sieht weiter und friert früher.' },
  pit: { n: 'Senke', g: 0, art: 'tupf', op: 'pit', m: [breit(4, 26, 10), hoch('Tiefe', 0.5, 6, 2.5)], d: 'Gräbt eine Mulde. Tief genug, und ein Teich stellt sich von allein ein.' },
  plateau: { n: 'Hochfläche', g: 0, art: 'kreis', op: 'plateau', m: [breit(8, 30, 16), hoch('Höhe', 1.5, 9, 4.5)], d: 'Eine Tafel mit Felskante und Rampen. Leicht zu verteidigen, mühsam zu beliefern.' },
  flat: { n: 'Einebnen', g: 0, art: 'tupf', op: 'flat', m: [breit(4, 30, 12)], d: 'Streicht glatt, was Berg war, und schüttet zu, was Wasser war.' },
  ridge: { n: 'Felsrücken', g: 0, art: 'linie', op: 'ridge', m: [['w', 'Breite', 6, 26, 1, 14, v => String(v * 2)], hoch('Höhe', 3, 16, 9)], d: 'Zieh eine Linie, und ein Kamm steht da. Ein Klick darauf schlägt einen Pass hinein oder schüttet ihn zu.' },
  river: { n: 'Fluss', g: 1, art: 'linie', op: 'river', m: [mal2('w', 'Breite', 1.2, 6, 0.2, 3), ['bluff', 'Steilufer', 0, 4, 0.5, 0, v => (v ? komma(v) : 'keins')]], d: 'Zieh ihn bis zum Kartenrand. Ein Klick auf den Fluss setzt eine Furt oder nimmt sie weg.' },
  lake: { n: 'See', g: 1, art: 'kreis', op: 'lake', m: [breit(4, 30, 11), ['deep', 'Tiefe', 0.6, 2.6, 0.2, 1.8, v => (v < 0.84 ? 'Waten' : komma(v))]], d: 'Ein Tupfer ist ein Weiher, ein langer Strich ein See. Die Fische ziehen von selbst ein.' },
  road: { n: 'Straße', g: 1, art: 'linie', op: 'road', m: [], d: 'Frei gezogen, durchs Wasser wird eine Furt daraus. Händler und Heere nehmen gern den bequemen Weg.' },
  forest: { n: 'Wald', g: 2, art: 'tupf', op: 'forest', m: [breit(3, 26, 9), ['d', 'Dichte', 0.2, 1, 0.1, 0.7, v => (v < 0.4 ? 'licht' : v < 0.65 ? 'locker' : v < 0.9 ? 'dicht' : 'finster')]], d: 'Pflanzt Bäume. Das Fällen übernehmen später andere.' },
  clear: { n: 'Roden', g: 2, art: 'tupf', op: 'clear', m: [breit(2, 30, 8)], d: 'Räumt Bäume und Gestrüpp fort. Ganz ohne Schwielen.' },
  MEADOW: boden('MEADOW', 'Fruchtbare Au', 'Dunkle, satte Erde. Weizen und Hopfen wachsen nur hier.'), GRASS: boden('GRASS', 'Wiese', 'Gewöhnliches Gras. Gut zum Bauen, für Weizen zu mager.'),
  MARSH: boden('MARSH', 'Moor', 'Zu sumpfig für jedes Haus. Nur die Pechsieder fühlen sich wohl.'), SAND: boden('SAND', 'Ufersand', 'Hübsch am Wasser. Sonst zu wenig nütze.'),
  STONE: schatz('STONE', 'Stein', 6, 'Grauer Fels für den Steinbruch. Ohne ihn bleibt die Mauer ein Vorsatz.'), IRON: schatz('IRON', 'Eisen', 5, 'Rostrote Erde. Davon träumen alle Schmiede und leider auch die Nachbarn.'), PITCH: schatz('PITCH', 'Pech', 5, 'Schwarze Lachen. Pech gehabt ist hier ein Lob.'),
  herd: { n: 'Rotwild', g: 5, art: 'platz', op: 'herd', m: [['n', 'Tiere', 2, 16, 1, 6, String]], d: 'Ein Rudel Hirsche für den Jäger. Die Hirsche sehen das anders.' }, pack: { n: 'Wölfe', g: 5, art: 'platz', op: 'pack', m: [['n', 'Tiere', 2, 8, 1, 3, String]], d: 'Streichen um die Höfe und zählen Schafe. Nicht zum Einschlafen.' },
  start: { n: 'Burgplatz', g: 6, art: 'platz', op: 'start', m: [], d: `Setzen oder verschieben, bis zu acht. Ringsum bleiben ${PAD} × ${PAD} Kacheln eben, damit eine Burg hinpasst.` },
  site: { n: 'Weiler', g: 6, art: 'platz', op: 'site', m: [['n', 'Fuhre', 1, 20, 1, 12, String]], d: 'Freies Dorf. Wer Leute auf den Dorfplatz stellt, bekommt jede Woche eine Fuhre.' },
  camp: { n: 'Räuberlager', g: 6, art: 'platz', op: 'camp', m: [], d: 'Zelte, Feuer, schlechte Manieren. Wer es ausräumt, findet eine Truhe.' }, gate: { n: 'Tor', g: 6, art: 'platz', op: 'gate', m: [], d: 'Hier kommen Händler und Feinde ins Land. Rastet von selbst am Kartenrand ein.' },
  prop: { n: 'Landschaftspinsel', g: 7, art: 'platz', op: 'prop',
    m: [['s', 'Größe', 0.5, 2, 0.1, 1, v => round(v * 100) + ' %'], ['r', 'Drehung', 0, WINKEL * 23, WINKEL, 0, v => round(v * 180 / PI) + '°']],
    d: 'Ein Klick setzt ein Stück. Zum Ändern erneut anklicken, zum Verschieben ziehen. Wege bleiben frei.' },
};
for (const k in WZ) WZ[k].id = k;
const WALD = { spruce: 'Fichte', beech: 'Buche', birch: 'Birke', pine: 'Kiefer', oak: 'Eiche', larch: 'Lärche' }, SCHRITT = { hill: 0.75, pit: 0.75, flat: 0.8, ter: 0.7, forest: 0.95, clear: 0.8 }, werkzeugFuer = q => WZ[q.op === 'ter' || q.op === 'dep' ? q.k : q.op] || WZ.hand, STUFEN = ['wenig', 'wenig', 'mäßig', 'mäßig', 'üblich', 'üblich', 'üblich', 'reichlich', 'reichlich', 'üppig', 'üppig'];
const VORN = 'Amsel Binsen Dachs Dinkel Eichel Erlen Farn Flachs Gersten Grillen Hummel Kiebitz Kuckucks Lupinen Mohn Nebel Pilz Quell Reiher Rüben Schlehen Schnaken Sommer Storchen Wacholder Wiesel Winter Zeisig'.split(' '), HINTEN = 'bach berg eck feld furt grund halde heim hof kamp loh moos rain rode tal weiler'.split(' '), ortsname = (belegt = []) => { for (let i = 0; i < 40; i++) { const n = eins(VORN) + eins(HINTEN); if (!belegt.includes(n)) return n; } return 'Nirgendheim'; };
const neuland = o => putzen({ wegnetz: 2, name: ortsname(KARTEN.map(k => k.n)), template: eins(['tal', 'fluss', 'see', 'hochebene', 'wald', 'flach', 'furt']), size: 160, seed: wuerfel(1, 9999), players: 2, season: 0, rich: 0.5, woods: 0.5, wild: 0.5, sites: 3, camps: 1, ...o });

// ---------- Mappe: abgelegte Karten im Browser (mk.karten) ----------
// Abgelegt wird nur der Kartentext; beim Lesen läuft alles durch dieselbe Prüfung wie Eingefügtes. Unlesbares bleibt liegen und wird nicht weggeworfen
export const mappe = { L: [], fremd: [] };
const VIELE = 80, eintrag = k => ({ id: k.id, n: k.R.name || 'Ohne Namen', d: `Aus der eigenen Werkstatt. ${LANDSCHAFT[k.R.template]?.d || ''}`.trim(), gen: spielbar(k.R), map: null, platz: k.R.players, size: k.R.size, season: k.R.season, wo: LANDSCHAFT[k.R.template]?.n || '', eigen: true });
function eintragen() { for (let i = KARTEN.length - 1; i >= 0; i--) if (KARTEN[i].eigen) KARTEN.splice(i, 1); KARTEN.push(...mappe.L.map(eintrag)); }
export function mappeLesen() { mappe.L = []; mappe.fremd = []; const L = lesen('mk.karten'); for (const k of Array.isArray(L) ? L.slice(0, 200) : []) { const r = typeof k?.t === 'string' && typeof k.id === 'string' && /^eigen-[\w-]{1,40}$/.test(k.id) && !mappe.L.some(q => q.id === k.id) ? ausText(k.t) : {}; if (r.R) mappe.L.push({ id: k.id, am: Number.isFinite(k.am) ? k.am : 0, R: r.R }); else if (k && typeof k === 'object') mappe.fremd.push(k); } eintragen(); }
const mappeSchreiben = () => { eintragen(); return merken('mk.karten', [...mappe.L.map(k => ({ id: k.id, am: k.am, t: alsText(k.R) })), ...mappe.fremd]); };
const freierName = (n, ausser) => { const da = new Set(KARTEN.filter(k => k.id !== ausser).map(k => k.n)), stamm = (n || 'Ohne Namen').replace(/ [IVX]+$/, ''); if (!da.has(n)) return n; for (let i = 2; i < 99; i++) { const w = `${stamm} ${roemisch(i)}`; if (!da.has(w)) return w; } return stamm; };
mappeLesen(); if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === 'mk.karten') mappeLesen(); }); // ein zweites Fenster hat abgelegt

// ---------- Gesellen: rechnen im Hintergrund. Fällt der Werker aus, springt der Hauptfaden ein ----------
class Geselle {
  constructor() { this.n = 0; this.offen = new Map(); try { this.w = new Worker(new URL('./werkstatt-werker.js', import.meta.url), { type: 'module' }); this.w.onmessage = ({ data }) => { const a = this.offen.get(data.id); this.offen.delete(data.id); if (a) data.fehler ? a.nein(new Error(data.fehler)) : a.ok(data); }; this.w.onerror = e => { e.preventDefault?.(); this.selbst(); }; } catch { this.selbst(); } }
  tu(was, d = {}) { return new Promise((ok, nein) => { const id = ++this.n; this.offen.set(id, { ok, nein, was, d }); if (this.w) this.w.postMessage({ id, was, ...d }); else this.haupt(id); }); }
  selbst() { this.w?.terminate(); this.w = null; this.werk = new Werk(); for (const id of this.offen.keys()) this.haupt(id); }
  haupt(id) { setTimeout(() => { const a = this.offen.get(id); if (!a) return; this.offen.delete(id); try { a.ok(this.werk[a.was](a.d)); } catch (e) { a.nein(e); } }, 16); }
  ende() { this.w?.terminate(); this.w = null; this.offen.clear(); }
}

// ---------- Malsachen für den Zeichentisch ----------
const flaeche = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, round(w)); c.height = max(1, round(h)); return [c, c.getContext('2d')]; };
const STEMPEL = new Map(); let nachstempeln = () => {}; // Bilder der Zeichen in der gebrauchten Größe
function stempel(k, px) {
  const id = k + '|' + (px = max(8, round(px))); if (STEMPEL.has(id)) return STEMPEL.get(id); STEMPEL.set(id, null); const i = new Image(); i.onload = () => { const [c, g] = flaeche(px, px); g.drawImage(i, 0, 0, px, px); STEMPEL.set(id, c); nachstempeln(); }; i.src = 'data:image/svg+xml,' + encodeURIComponent(bild(k, true).replace(/width="[\d.]+" height="[\d.]+"/, 'width="128" height="128"')); if (STEMPEL.size > 240) STEMPEL.delete(STEMPEL.keys().next().value); return null;
}
const FEDER = (() => { const f = k => `${Pinsel.dataURL(bild(k, true))} 2 29, crosshair`; return { feder: f('kiel'), messer: f('messer') }; })(); // Mauszeiger
let PLATTE = null, PAPIER = null; // Tischplatte je Größe, Zeichenblatt einmal
function platte(w, h, d) { // Tisch aus Eichenbohlen mit Kerzenschein, dazu was beim Zeichnen so herumliegt
  const id = `${w}|${h}|${d}`; if (PLATTE?.id === id) return PLATTE.c; const [c, g] = flaeche(w * d, h * d), u = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16; g.setTransform(d * u, 0, 0, d * u, 0, 0); g.lineJoin = g.lineCap = 'round'; const X = w / u, Y = h / u, b = 124; for (let y = 0, i = 0; y < Y; y += b, i++) { g.save(); g.translate(0, y); g.beginPath(); g.rect(0, 0, X, b); g.clip(); maserung(g, X, b, { seed: 40 + i * 7, farben: [['#5d4029', '#55391f', '#614630'][i % 3], '#2a190e', '#86623e'], dichte: 0.75, aeste: i % 3 === 1 ? 2 : 1 }); g.fillStyle = 'rgba(255,226,172,.12)'; g.fillRect(0, 1.5, X, 1.8); g.fillStyle = 'rgba(8,4,2,.6)'; g.fillRect(0, b - 2.5, X, 2.5); g.restore(); }
  const k = g.createRadialGradient(X * 0.3, Y * 0.2, 0, X * 0.5, Y * 0.5, max(X, Y) * 0.72); k.addColorStop(0, 'rgba(255,196,112,.2)'); k.addColorStop(0.55, 'rgba(255,196,112,0)'); k.addColorStop(1, 'rgba(8,4,1,.5)'); g.fillStyle = k; g.fillRect(0, 0, X, Y); PLATTE = { id, c, zeug: null }; if (X > Y + 60) { const [z, gz] = flaeche(w * d, h * d); gz.setTransform(d * u, 0, 0, d * u, 0, 0); gz.lineJoin = gz.lineCap = 'round'; beiwerk(gz, X, Y); PLATTE.zeug = z; } return c;
}
function beiwerk(g, X, Y) { // was neben dem Blatt liegt: Gänsefeder und Lineal links, Tintenfass und Stechzirkel rechts
  const px = g.getTransform().a, s = (P, f, l = 1.8, zu = true) => { umzug(g, P, zu); if (f) { g.fillStyle = f; g.fill(); } if (l) { g.lineWidth = l; g.strokeStyle = F.tinte; g.stroke(); } }, legt = (x, y, dreh, P, f) => { g.save(); g.translate(x, y); g.rotate(dreh); g.save(); g.shadowColor = 'rgba(8,4,1,.65)'; g.shadowBlur = 8 * px; g.shadowOffsetX = 3 * px; g.shadowOffsetY = 5 * px; s(P, F.tinte, 0); g.restore(); f(); g.restore(); }, rund_ = (x, y, r, f, l) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = f; g.fill(); if (l) { g.lineWidth = l; g.strokeStyle = F.tinte; g.stroke(); } };
  const lineal = [[0, 0], [250, 0], [250, 26], [0, 26]]; legt(14, Y - 26, -1.535, lineal, () => { s(lineal, '#b0824c'); s([[1, 1], [249, 1], [249, 6], [1, 6]], 'rgba(255,232,180,.4)', 0); g.strokeStyle = 'rgba(40,22,10,.8)'; g.lineWidth = 1.2; for (let i = 1; i < 25; i++) { g.beginPath(); g.moveTo(i * 10, 26); g.lineTo(i * 10, i % 5 ? 19 : 13); g.stroke(); } rund_(240, 9, 3.2, '#2a190e', 1.4); });
  const kiel = kurve([[0, 92], [-1, 62], [-9, 44], [-12, 8], [-9, -34], [-3, -72], [5, -98], [11, -70], [13, -32], [12, 6], [8, 40], [2, 62], [2, 92]], 6); legt(29, min(Y * 0.32, 230), 0.1, kiel, () => { s(kiel, '#ded0b2'); s([...kurve([[0, 62], [-9, 44], [-12, 8], [-9, -34], [-3, -72], [5, -98]], 6), [2, -60], [1, 0], [0, 62]], '#f6eeda', 0); for (const [y, x, u] of [[34, 11, 9], [12, 13.5, -10], [-22, 13.5, -40], [-52, 12, -68]]) s([[1.5, y], [x, u], [x + 1, u + 5]], 'rgba(74,48,24,.55)', 0); for (const [y, x, u] of [[26, -12, 8], [-12, -11, -30]]) s([[0.5, y], [x, u], [x - 1, u + 5]], 'rgba(74,48,24,.45)', 0); s(kurve([[0.5, 90], [1, 40], [1, -20], [4.5, -94]], 8), null, 1.5, false); s([[-1, 78], [2.5, 78], [1.5, 101], [0, 101]], '#1a1420', 1); });
  g.save(); g.shadowColor = 'rgba(8,4,1,.65)'; g.shadowBlur = 9 * px; g.shadowOffsetX = 3 * px; g.shadowOffsetY = 5 * px; rund_(X - 33, 46, 24, '#2b2e31'); g.restore(); for (const [r, f, l] of [[24, '#4d5359', 2], [20, '#7a848c', 0], [15.5, '#23262a', 1.6], [13, '#0d0b14', 0]]) rund_(X - 33, 46, r, f, l); g.beginPath(); g.ellipse(X - 37, 41, 5, 2.4, -0.6, 0, TAU); g.fillStyle = 'rgba(190,200,230,.4)'; g.fill(); g.beginPath(); g.arc(X - 33, 46, 22, 3.4, 4.9); g.lineWidth = 2.4; g.strokeStyle = 'rgba(232,240,246,.6)'; g.stroke(); for (const [x, y, r] of [[-61, 84, 2.6], [-55, 92, 1.4], [-66, 95, 1]]) rund_(X + x, y, r, '#1a1420');
  const bein = d => [[-4 * d, 8], [3 * d, 8], [11 * d, 128], [9 * d, 146], [6 * d, 128]]; g.save(); g.translate(X - 27, Y * 0.52); g.rotate(-0.06); for (const d of [1, -1]) legt(0, 0, 0, bein(d), () => { s(bein(d), '#6d757c', 1.7); s([[-2 * d, 10], [0, 10], [7.5 * d, 126], [6.5 * d, 126]], 'rgba(226,234,240,.65)', 0); }); legt(0, 0, 0, [[-7, -9], [7, -9], [9, 12], [-9, 12]], () => { s([[-7, -9], [7, -9], [9, 12], [-9, 12]], '#c9963c', 1.7); s([[-6, -8], [-2, -8], [-3, 11], [-7.5, 11]], 'rgba(255,238,180,.6)', 0); rund_(0, -16, 7, '#d9a441', 1.7); rund_(-2, -18, 2.2, '#fbeab4'); rund_(0, 3, 2.6, '#5a3d12', 1.2); }); g.restore();
}
function papier() { // Zeichenblatt mit weichem Schatten; Rand 40 von 1000 gehört dem Schatten
  if (PAPIER) return PAPIER; const [c, g] = flaeche(1000, 1000); g.lineJoin = g.lineCap = 'round'; g.save(); g.shadowColor = 'rgba(8,4,1,.75)'; g.shadowBlur = 26; g.shadowOffsetY = 9; g.fillStyle = '#e3d2ac'; g.fillRect(43, 43, 914, 914); g.restore(); g.save(); g.translate(36, 36); pergament(g, 928, 928, { seed: 23, rand: 5, riss: 0.9 }); g.restore(); return (PAPIER = c);
}
const pfad = (g, P, f = p => p) => { g.beginPath(); P.forEach((p, i) => { const [x, y] = f(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
const doppelt = (g, l = 1.5, hell = '#fff6df', strichel = null) => { g.setLineDash([]); g.lineWidth = l * 2.4; g.strokeStyle = 'rgba(24,13,6,.6)'; g.stroke(); if (strichel) g.setLineDash(strichel); g.lineWidth = l; g.strokeStyle = hell; g.stroke(); g.setLineDash([]); };
const schrift = (g, t, x, y, { px = 14, f = '#fff6df', titel = 0, halo = 'rgba(24,13,6,.85)', mitte = 1 } = {}) => { g.font = titel ? `600 ${px}px "Grenze Gotisch"` : `700 ${px}px "Alegreya Sans"`; g.textAlign = mitte ? 'center' : 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (halo) { g.lineWidth = px * 0.3; g.strokeStyle = halo; g.strokeText(t, x, y); } g.fillStyle = f; g.fillText(t, x, y); };
function schild(g, x, y, r, i, blass) { // Startwappen mit Nummer
  const p = new Path2D(), a = r * 0.86; p.moveTo(x - a, y - r); p.lineTo(x + a, y - r); p.lineTo(x + a, y + r * 0.1); p.bezierCurveTo(x + a, y + r * 0.72, x + r * 0.34, y + r * 1.04, x, y + r * 1.24); p.bezierCurveTo(x - r * 0.34, y + r * 1.04, x - a, y + r * 0.72, x - a, y + r * 0.1); p.closePath(); g.save(); if (blass) g.globalAlpha *= 0.55; g.shadowColor = 'rgba(8,4,1,.55)'; g.shadowBlur = r * 0.5; g.shadowOffsetY = r * 0.3; g.lineJoin = 'round'; g.lineWidth = r * 0.5; g.strokeStyle = F.tinte; g.stroke(p); g.shadowColor = 'transparent'; g.lineWidth = r * 0.26; g.strokeStyle = '#f4dfae'; g.stroke(p); g.fillStyle = TEAM[i % 8].hex; g.fill(p); g.save(); g.clip(p); g.fillStyle = 'rgba(255,240,210,.24)'; g.fillRect(x - a, y - r, a, r * 2.4); g.restore(); schrift(g, String(i + 1), x, y + r * 0.08, { px: r * 1.5, titel: 1, halo: 'rgba(16,9,4,.75)' }); g.restore();
}

// ---------- Die Seite ----------
let tisch = null; // was zwischen zwei Besuchen liegen bleibt: Fassungen V [{ R, s: { id in der Mappe } }], Werkzeug, Regler, Ausschnitt, letztes Bild
const BAHN = new WeakMap(), bahn = q => { let b = BAHN.get(q); if (!b) BAHN.set(q, b = verlauf(q.pts)); return b; }; // Verlauf eines Linienzugs
const deckt = (q, x, z) => (q.op === 'river' || q.op === 'road' || q.op === 'ridge' ? naechste(bahn(q), x, z).d < (q.op === 'river' ? q.w * 1.6 + 1.5 : q.op === 'road' ? 2.5 : q.w * 0.8) : q.pts ? q.pts.some(p => hypot(p[0] - x, p[1] - z) < p[2]) : hypot(q.x - x, q.z - z) < q.r * (q.op === 'dep' ? 1.4 : 1));
const ohneF = q => { const o = { ...q }; delete o.f; return o; }, versetzt = (q, dx, dz, k = -1) => (q.pts ? { ...q, pts: q.pts.map((p, i) => (k < 0 || k === i ? [p[0] + dx, p[1] + dz, ...p.slice(2)] : p)) } : { ...q, x: q.x + dx, z: q.z + dz });
const nurName = (a, b) => a === b || (a.ops === b.ops && Object.keys({ ...a, ...b }).every(k => k === 'name' || a[k] === b[k])); // dieselbe Karte, höchstens anders getauft
const wieviele = (n, eins, viele) => (n === 1 ? eins : `${zahl(n)} ${viele}`);

function seite(m, args = {}) {
  if (!tisch) { const d = lesen('mk.werkstatt'), r = typeof d?.t === 'string' ? ausText(d.t) : {}; tisch = { V: [{ R: r.R || neuland(), s: { id: r.R && mappe.L.some(k => k.id === d.id) ? d.id : null } }], v: 0, mit: null, wz: 'hill', mass: {}, wald: [], zier: 'boulder', ware: 'wood', blick: null, stand: null, blatt: null }; }
  const T = tisch, masse = wz => { const M = T.mass[wz.id] ||= {}; for (const [k, , , , , w] of wz.m || []) M[k] ??= w; return M; };
  let R = T.V[T.v].R, stand = T.stand, blatt = T.blatt, alt = null, wechsel = 0, zug = null, gewaehlt = null, wahlnr = 0, maus = null, leerfest = false, zu = false, Z = [], M = [], mi = 0, W = 0, H = 0, D = 1, rem = 16, nachricht = null, puls = null;
  const B = { s: 1, x: 0, y: 0, s0: 1 }, N = () => stand?.N || R.size, id = () => T.V[T.v].s.id, eigene = () => mappe.L.find(k => k.id === id()), wz = () => WZ[T.wz], gehalten = Q => !!Q.fest;

  // ---------- Rechnen: vorne die gezeigte Karte, hinten die nächste ----------
  let vorn = new Geselle(), hinten = new Geselle(), vornR = null, rechnet = null, frist = 0, wartet = null, spuren = [], fertigOk; const fertig = new Promise(ok => { fertigOk = ok; });
  const bildmass = () => { const n = N() * B.s * D * 0.92; return [512, 768, 1024, 1536, 2048].find(k => k >= n) || 2048; }, bald = ms => { clearTimeout(frist); frist = setTimeout(rechne, ms); leiste(); };
  const ruhig_ = () => !rechnet && !frist && !zug && stand?.R === R && !alt; // für Prüfungen: nichts mehr in Arbeit
  async function rechne() {
    frist = 0; if (zu || rechnet) return; if (stand?.R === R && vornR === R) { leiste(); return; } const Q = rechnet = R; leiste(); let r = null; try { r = await hinten.tu('karte', { rezept: Q, n: bildmass() }); } catch (e) { console.warn('Kartenwerkstatt:', e); }
    rechnet = null; if (zu) return; if (!nurName(R, Q)) { if (!frist) bald(0); return; } if (!r) { kaputt = R; leiste(); return; } if (zug) { wartet = [r, Q]; return; } nimmAn(r);
  }
  function nimmAn(r) { // fertige Karte zeigen, Gesellen tauschen
    [vorn, hinten] = [hinten, vorn]; const [c, g] = flaeche(r.n, r.n); g.drawImage(r.bild, 0, 0); r.bild.close?.(); delete r.bild; const war = N(); alt = blatt && !ruhig() ? blatt : null; wechsel = performance.now(); blatt = T.blatt = { c, g, n: r.n }; stand = T.stand = r; spuren = []; // Striche, die auf ihr Bild warten
    // Das Rechenergebnis gehört zum Blatt. Auch ein verschwundener Ort ändert weder Bauanleitung noch Mappe.
    r.R = vornR = R;
    r.fort = R.ops.filter(q => q.f && ((q.op === 'site' && !r.sites.some(o => hypot(o.x - q.x, o.z - q.z) < 2)) || (q.op === 'camp' && !r.camps.some(o => hypot(o.x - q.x, o.z - q.z) < 2))));
    const [fort] = r.fort;
    if (fort) sage(fort.op === 'site' ? `${fort.name || 'Ein Weiler'} ist weggezogen. Nasse Füße.` : 'Die Räuber haben ihr Lager verlegt, irgendwohin, wo es trocken ist.');
    M = maengel(r, R); mi = min(mi, max(0, M.length - 1)); merkBild(); if (war !== r.N) richte(); stelle(); tafel(); leiste(); male(); fertigOk(); if (r.n !== bildmass()) feiner();
  }
  let feinfrist = 0; const feiner = () => { clearTimeout(feinfrist); feinfrist = setTimeout(async () => { const n = bildmass(), Q = R; if (zu || zug || rechnet || !blatt || vornR !== R || n === blatt.n || (n < blatt.n && blatt.n <= 1536)) return; const r = await vorn.tu('blatt', { n }).catch(() => null); if (zu || !r?.bild || Q !== R || zug) return; const [c, g] = flaeche(n, n); g.drawImage(r.bild, 0, 0); r.bild.close?.(); blatt = T.blatt = { c, g, n }; merkBild(); male(1); }, 260); };
  const BILDER = new Map(), merkBild = () => { BILDER.delete(R); BILDER.set(R, [stand, blatt]); if (BILDER.size > 6) BILDER.delete(BILDER.keys().next().value); }; // letzte Fassungen, damit Zurücknehmen sofort sichtbar ist

  // Laufenden Strich an den vorderen Gesellen geben, immer nur einen Auftrag auf einmal; der letzte wartet nicht. Gemalt wird in eine Abschrift, das alte Bild gehört der alten Fassung
  async function funk(z, letzter) {
    if (!z.live || zu || z.aus || (z.funkt && !letzter)) return; if (letzter) z.aus = 1; const ganz = z.ganz || z.neu2, ops = ganz ? z.jetzt() : z.ops.slice(z.da), k = ganz ? JSON.stringify(ops) : 0, bis = z.ops.length; if (!ops.length || (ganz && k === z.k)) return; const neu = !z.lief, v = vorn; z.lief = 1; z.k = k; z.da = bis; z.neu2 = false; z.funkt = true;
    const r = await v.tu('strich', { ops, neu, ganz }).catch(() => null); z.funkt = false; if (zu || v !== vorn || z.ab) return; z.da2 = bis; if (r?.bild && blatt && r.n === blatt.n && (zug === z || vornR === R)) { if (!z.kopie) { const [c, g] = flaeche(blatt.n, blatt.n); g.drawImage(blatt.c, 0, 0); blatt = T.blatt = { c, g, n: blatt.n }; z.kopie = 1; } blatt.g.drawImage(r.bild, r.bx, r.by); male(); } r?.bild?.close?.(); funk(z);
  }

  // ---------- Fassungen: jede Änderung ist eine neue Bauanleitung ----------
  function setz(Q, { mit = null, still = false, kennung, ms = 240, nun } = {}) { // mit: gleichartige Änderungen in Folge gelten als eine; nun: Stück, das gewählt bleibt
    if (Q === R) return; const war = R, e = { R: Q, s: kennung === undefined ? T.V[T.v].s : { id: kennung } }; if (mit && T.mit === mit) T.V[T.v] = e; else { T.V.length = T.v + 1; T.V.push(e); if (T.V.length > 250) T.V.shift(); T.v = T.V.length - 1; } T.mit = mit; R = Q; if (still) { if (stand?.R === war) { stand.R = Q; BILDER.delete(war); BILDER.set(Q, [stand, blatt]); } if (vornR === war) vornR = Q; } if (nun) gewaehlt = finde(nun); nachR(); if (!still || stand?.R !== R) bald(ms);
  }
  function blaettere(d) { // zurücknehmen (-1) oder wiederholen (+1)
    if (zug) return; const v = T.v + d; if (v < 0 || v >= T.V.length) { sage(d < 0 ? 'Weiter zurück geht es nicht. Am Anfang war das Blatt.' : 'Da kommt nichts mehr. Die Zukunft ist unbeschrieben.'); return; } T.v = v; T.mit = null; R = T.V[v].R; gewaehlt = null; const b = BILDER.get(R); if (b) { const war = N(); [stand, blatt] = b; T.stand = stand; T.blatt = blatt; if (war !== N()) richte(); M = maengel(stand, R); mi = 0; tafel(); } nachR(); male(); m.game.play?.('page'); bald(b ? 500 : 60);
  }
  const nachR = () => { if (gewaehlt && !R.ops.includes(gewaehlt)) gewaehlt = null; stelle(); land(); zettel(); leiste(); male(); sichere(); };
  let sicherfrist = 0; const entwurf = () => { clearTimeout(sicherfrist); sicherfrist = 0; merken('mk.werkstatt', { t: alsText(R), id: id() }); }, sichere = () => { clearTimeout(sicherfrist); sicherfrist = setTimeout(() => { entwurf(); siegelzeile(); }, 500); };
  const offen = () => !!stand && (stand.R === R || gehalten(R)); // offen: gezeigte Karte und Bauanleitung passen zusammen
  function halten(griff) { // Erst bei einer Änderung festhalten. Nachgelegte Vorkommen nicht bei jedem Strich erneut übernehmen.
    if (stand?.R !== R) return R;
    const A = stand.fort.length ? zaehl({ ...R, ops: R.ops.filter(q => !stand.fort.includes(q)) }) : R;
    return stand.fest.length && (!A.fest || stand.fest.includes(griff)) ? halte(A, stand.fest) : A;
  }
  function anfuegen(neu, o) { const zier = neu[0]?.op === 'prop', A = zier ? R : halten(); let ops = [...(neu[0]?.op === 'start' ? A.ops.map(q => (q.op === 'start' && q.f ? ohneF(q) : q)) : A.ops), ...neu]; if (neu[0]?.op === 'ter') ops = verdichten(ops); if (ops.length > MAX_OPS) { sage('Mehr Striche passen nicht auf ein Pergament. Radieren schafft Platz.', 1); return false; } if (zier) setz({ ...A, ops }, { still: true }); else setz(zaehl(nummern({ ...A, ops })), o); return true; }
  function ersetze(q, nun, o) { // Handgriff q austauschen (nun = null: entfernen). Wer eine Burg anfasst, hat alle Burgplätze selbst gesetzt
    // Zierstücke liegen über dem Kartenbild. Dafür bleibt die Landschaft mitsamt allen automatischen Orten unangetastet.
    if (q.op === 'prop') {
      if (!R.ops.includes(q)) return false;
      const nein = nun && verbot(nun, q);
      if (nein) { sage(nein, 1); zettel(); return false; }
      const ops = nun ? R.ops.map(e => e === q ? nun : e) : R.ops.filter(e => e !== q);
      setz({ ...R, ops }, { ...o, still: true });
      return true;
    }
    const A = halten(q); if (!A.ops.includes(q)) return false; let ops = A.ops.flatMap(e => (e === q ? (nun ? [nun] : []) : [e])); if (q.op === 'start') ops = ops.map(e => (e.op === 'start' && e.f ? ohneF(e) : e)); setz(zaehl(nummern({ ...A, ops })), o); return true;
  }
  const finde = q => R.ops.find(e => e.op === q.op && (q.pts ? JSON.stringify(e.pts) === JSON.stringify(q.pts) : e.x === q.x && e.z === q.z)) || null;

  // ---------- Grundangaben ----------
  const strecke = (ops, f) => ops.map(q => (q.pts ? { ...q, pts: q.pts.map(p => [p[0] * f, p[1] * f, ...p.slice(2)]) } : { ...q, x: q.x * f, z: q.z * f }));
  const lage = (x, z, r, s) => { const n = stand.N; let nass = 0, a = 1e9, o = -1e9; for (let j = -r; j <= r; j += s) for (let i = -r; i <= r; i += s) { const X = kl(round(x + i), 0, n - 1), Y = kl(round(z + j), 0, n - 1), t = stand.ter[Y * n + X], y = stand.h[Y * (n + 1) + X]; if (t === TER.DEEP || t === TER.SHALLOW) nass++; a = min(a, y); o = max(o, y); } return { nass, hub: o - a }; }; // Nässe und Höhenunterschied im Umkreis
  function freieStelle(S) { // Bauplatz für eine weitere Burg: weit weg von den anderen, möglichst trocken und eben
    let b = null, bw = -1e9; const n = N(); for (let z = RAND + 2; z <= n - RAND - 2; z += 4) for (let x = RAND + 2; x <= n - RAND - 2; x += 4) { const d = min(...S.map(s => hypot(s.x - x, s.z - z))); if (d <= PAD + 3) continue; const l = lage(x, z, 20, 5), w = min(d, 90) - l.nass * 1.2 - l.hub * 2; if (w > bw) { bw = w; b = { op: 'start', x, z }; } } return b;
  }
  function freierFleck(op, L) { // trockener, halbwegs ebener Platz für ein weiteres Dorf oder Lager, abseits der Burgen
    let b = null, bw = 15; const n = N(); for (let i = 0; i < 600; i++) { const x = wuerfel(14, n - 14), z = wuerfel(14, n - 14), d = min(60, ...L.map(q => hypot(q.x - x, q.z - z) - (q.op === 'start' ? 22 : 0))); if (d <= bw) continue; const l = lage(x, z, 5, 2.5); if (l.nass || l.hub > 2.6) continue; bw = d; b = { x, z }; } if (!b) return null; const good = eins(WAREN); return putzeOp(op === 'site' ? { op, ...b, good, n: LIEFERT[good], name: ortsname(namen()) } : { op, ...b }, n);
  }
  function grundwert(k, v) {
    if (R[k] === v || (k === 'only' && !!R.only === !!v)) return; if (k === 'name') return setz({ ...R, name: v }, { mit: 'name', still: true }); if (k === 'season' || k === 'woods') return setz({ ...R, [k]: v }, { mit: k, ms: 60 }); const nein = t => { sage(t, 1); m.game.play?.('error'); land(); };
    if ((k === 'sites' || k === 'camps') && gehalten(R)) { // das Land bleibt, wie es ist: nur ein Dorf mehr oder weniger
      const op = k === 'sites' ? 'site' : 'camp', L = R.ops.filter(q => q.op === op), fort = [...L.filter(q => q.f).reverse(), ...L.filter(q => !q.f).reverse()].slice(0, max(0, L.length - v)), neu = []; for (let i = L.length; i < v; i++) { const q = stand && freierFleck(op, [...R.ops.filter(q => PUNKTE.has(q.op) && q.op !== 'prop'), ...neu]); if (!q) return nein('Dafür findet sich kein trockenes Plätzchen mehr.'); neu.push({ ...q, f: 1 }); } setz(zaehl({ ...R, ops: [...R.ops.filter(q => !fort.includes(q)), ...neu] }), { mit: k, ms: 60 }); return;
    }
    const { fest, ...Q } = { ...R, [k]: v }; let ops = R.ops.filter(q => !q.f); if (k === 'only') { if (v) Q.only = 1; else { delete Q.only; Q.sites = max(3, ops.filter(q => q.op === 'site').length); Q.camps = max(1, ops.filter(q => q.op === 'camp').length); } } if (k === 'template') for (const w of ['turn', 'phase', 'mound', 'drop']) delete Q[w];
    if (k === 'size' && v < minSize(R.players)) return nein(`Für ${wieviele(R.players, 'eine Burg', 'Burgen')} ist das zu eng.`);
    if (k === 'players') { const S = ops.filter(q => q.op === 'start'); if (S.length) { while (S.length > v) S.pop(); while (S.length < v) { const p = stand && freieStelle(S); if (!p) return nein('Für noch eine Burg ist kein Platz. Größeres Land oder kleinere Ansprüche.'); S.push(p); } ops = [...ops.filter(q => q.op !== 'start'), ...S]; } else if (Q.size < minSize(v)) { Q.size = minSize(v); sage(`${zahl(v)} Burgen brauchen Luft. Das Land wächst auf ${Q.size} × ${Q.size}.`); } }
    if (Q.size !== R.size) ops = strecke(ops, Q.size / R.size); if (Q.only) { Q.sites = ops.filter(q => q.op === 'site').length; Q.camps = ops.filter(q => q.op === 'camp').length; } setz(putzen({ ...Q, ops }), { mit: k === 'rich' || k === 'wild' || k === 'size' ? k : null, ms: 60 });
  }

  // ---------- Ausschnitt ----------
  const saum = () => 1.75 * rem, passend = () => (min(W, H) - 2 * saum()) / N();
  function richte() { // Ausschnitt aus T.blick herstellen; das Blatt bleibt im Bild oder in der Mitte
    if (!W) return; const b = T.blick ||= { z: 1, x: 0.5, y: 0.5 }, s0 = B.s0 = passend(), halt = (v, L, k) => { const r = (L / 2 - saum()) / k; return r >= 0.5 ? 0.5 : kl(v, r, 1 - r); }; b.z = kl(b.z, 1, 8); B.s = s0 * b.z; const k = N() * B.s; b.x = halt(b.x, W, k); b.y = halt(b.y, H, k); B.x = round((W / 2 - b.x * k) * D) / D; B.y = round((H / 2 - b.y * k) * D) / D; lupe(); male();
  }
  function zoom(f, px = W / 2, py = H / 2) { const b = T.blick, x = (px - B.x) / B.s, y = (py - B.y) / B.s; b.z = kl(b.z * f, 1, 8); const s = B.s0 * b.z, k = N() * s; b.x = (W / 2 - px + x * s) / k; b.y = (H / 2 - py + y * s) / k; richte(); feiner(); }
  const schwenk = (dx, dy) => { const k = N() * B.s; T.blick.x -= dx / k; T.blick.y -= dy / k; richte(); }, ganz = () => { T.blick = { z: 1, x: 0.5, y: 0.5 }; richte(); feiner(); };
  const hin = (x, z) => { const b = T.blick, n = N(), da = (v, o, L) => v * B.s + o > L * 0.2 && v * B.s + o < L * 0.8; if (b.z > 1.05 && da(x, B.x, W) && da(z, B.y, H)) return; b.z = max(b.z, 2); b.x = x / n; b.y = z / n; richte(); feiner(); };
  const ort = e => { const r = oben.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; return { px, py, x: (px - B.x) / B.s, z: (py - B.y) / B.s }; }, drin = (p, r = 0) => p.x > -r && p.z > -r && p.x < N() + r && p.z < N() + r;
  function mass() { const r = feld.getBoundingClientRect(), w = feld.clientWidth, hh = feld.clientHeight, d = min(2, devicePixelRatio || 1); rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; if (!w || !hh || !r.width || (w === W && hh === H && d === D)) return; W = w; H = hh; D = d; for (const c of [unten, oben]) { c.width = round(W * D); c.height = round(H * D); } richte(); if (stand?.R !== R || vornR !== R) bald(0); }

  // ---------- Was liegt wo ----------
  function stelle() { // Zeichen auf der Karte: aus der Bauanleitung, dazu was das Land selbst gesetzt hat
    const A = offen() ? [...R.ops, ...(stand.R === R ? stand.fest : [])] : stand ? [...stand.R.ops, ...stand.fest] : R.ops; let i = 0; Z = A.filter(q => PUNKTE.has(q.op) && !stand?.fort.includes(q)).map(q => ({ q, op: q.op, x: q.x, z: q.z, i: q.op === 'start' ? i++ : 0 })).sort((a, b) => (a.op === 'start') - (b.op === 'start') || a.z - b.z);
  }
  const amOrt = z => [B.x + z.x * B.s, B.y + z.z * B.s], gross = op => rem * (op === 'start' ? 2 : 2.05) * kl(1 + log2(B.s / B.s0) * 0.2, 1, 1.6), vorkommen = () => [...R.ops, ...(stand?.R === R ? stand.fest : [])].filter(q => q.op === 'dep');
  const zeichenmass = q => q.op === 'prop' ? kl(B.s * 1.95, rem * 0.95, rem * 2.7) * q.s : gross(q.op);
  const trifft = (p, nur) => { let b = null, bd = 1e9; for (const z of Z) { if (nur && z.op !== nur) continue; const [x, y] = amOrt(z), d = hypot(x - p.px, y - p.py); if (d < max(5, zeichenmass(z.q) * 0.62) && d < bd) { b = z; bd = d; } } return b; };
  function griff(p) { // was die Hand hier zu fassen bekommt: { q, k: Nummer des Linienpunkts oder -1 }
    const t = trifft(p, T.wz === 'hand' ? null : wz().op); if (t) return { q: t.q, k: -1 }; if (T.wz !== 'hand') return null; for (const q of R.ops) if (q.pts && !q.f) { const k = q.pts.findIndex(a => hypot(B.x + a[0] * B.s - p.px, B.y + a[1] * B.s - p.py) < 0.8 * rem); if (k >= 0 && q.op !== 'lake' && q.op !== 'plateau') return { q, k }; } for (const q of [...vorkommen(), ...R.ops.filter(q => q.pts && !q.f)].reverse()) if (deckt(q, p.x, p.z)) return { q, k: -1 }; return null;
  }
  function darunter(p) { // was das Schabmesser hier träfe: { q, L: alle Handgriffe des Strichs }
    const t = trifft(p); if (t) return { q: t.q, L: [t.q] }; for (let i = R.ops.length - 1; i >= 0; i--) { const q = R.ops[i]; if (PUNKTE.has(q.op) || (q.f && q.op !== 'dep') || !deckt(q, p.x, p.z)) continue; const [a, b] = strich(R.ops, i); return { q, L: R.ops.slice(a, b + 1) }; } const d = vorkommen().find(q => deckt(q, p.x, p.z)); return d ? { q: d, L: [d] } : null;
  }
  function schabe(p, t = offen() && darunter(p)) { // Stelle p abschaben oder das Stück t
    if (!offen()) return gleichSo(); if (!t) { sage(drin(p) ? 'Hier liegt nichts von deiner Hand.' : 'Daneben. Der Tisch bleibt heil.'); return; } const w = werkzeugFuer(t.q); if (t.q.op === 'start' && Z.filter(z => z.op === 'start').length < 2) { sage('Eine Burg muss bleiben. Sonst ist es nur Gegend.', 1); m.game.play?.('error'); return; }
    if (t.L.length === 1) { if (!ersetze(t.q, null)) return; } else { const A = halten(); setz(zaehl({ ...A, ops: A.ops.filter(q => !t.L.includes(q)) })); } gewaehlt = null; m.game.play?.('raze'); sage(t.q.op === 'site' ? `${t.q.name || 'Der Weiler'} ist fort. Die Leute nehmen es sportlich.` : t.q.op === 'dep' ? `${w.n} abgeräumt. Fehlt es dann einer Burg, legt das Land selbst welches nach.` : t.q.op === 'camp' ? 'Die Räuber ziehen murrend weiter.' : `${w.n}: spurlos fortgeschabt.`);
  }
  const gleichSo = () => sage('Das Land entsteht gerade. Einen Augenblick noch.'), namen = () => R.ops.map(q => q.name).filter(Boolean);
  const boden_ = p => { const x = floor(p.x), z = floor(p.z), n = stand?.N; if (!stand || x < 0 || z < 0 || x >= n || z >= n) return ''; const t = stand.dep[z * n + x], y = stand.h[z * (n + 1) + x] + 0.35, w = t ? ['', 'Stein', 'Eisen', 'Pech'][t] : TER_NAME[stand.ter[z * n + x]]; return y < 0 ? w : `${w}, ${komma(y)} über dem Wasser`; };
  const wort = z => { const q = z.q; return z.op === 'prop' ? ZIER[q.k] : z.op === 'start' ? `Burg ${z.i + 1}` : z.op === 'site' ? `${q.name || 'Weiler'}, liefert ${q.n} ${GOODS[q.good]?.n || ''} je Woche` : z.op === 'herd' ? `Rudel mit ${q.n} Hirschen` : z.op === 'pack' ? `${q.n} Wölfe` : WZ[z.op].n; };
  function verbot(q, ausser) { // Einwand gegen einen Platz oder ''
    const da = Z.filter(z => z.q !== ausser), D_ = (z, r) => hypot(z.x - q.x, z.z - q.z) < r, auf = da.find(z => z.op === 'start' && max(abs(z.x - q.x), abs(z.z - q.z)) < PAD / 2 + (q.op === 'dep' ? q.r * 1.2 : 5)), n = da.filter(z => z.op === q.op).length;
    if (q.op === 'prop') {
      if (da.some(z => z.op === 'start' && max(abs(z.x - q.x), abs(z.z - q.z)) < 6)) return 'Hier steht die Hauptburg.';
      if (da.some(z => z.op === 'prop' && D_(z, 0.5))) return 'Hier liegt schon ein Stück.';
      return ziergrund(q, stand);
    }
    if (q.op === 'start') { const s = da.find(z => z.op === 'start' && D_(z, PAD + 2)); return s ? `Zu nah an Burg ${s.i + 1}. Etwas Abstand erhält die Nachbarschaft.` : n >= MAX_BURGEN ? 'Acht Burgen sind genug. Irgendwo muss ja noch Land sein.' : ''; }
    if (auf && q.op !== 'herd' && q.op !== 'pack') return q.op === 'dep' ? `Hier wohnt bald jemand. Der Bauplatz von Burg ${auf.i + 1} bleibt frei.` : `Hier soll Burg ${auf.i + 1} stehen.`; if ((q.op === 'site' || q.op === 'camp') && da.some(z => (z.op === 'site' || z.op === 'camp') && D_(z, 11))) return 'So dicht aufeinander gibt es nur Streit.'; if (q.op === 'gate' && da.some(z => z.op === 'gate' && D_(z, 14))) return 'Hier steht schon ein Tor.';
    if (n >= ({ site: 15, camp: 15, gate: 8, herd: 40, pack: 20 }[q.op] || 99)) return { site: 'Fünfzehn Weiler sind genug. Wer soll die alle beschützen?', camp: 'Fünfzehn Räuberlager reichen. Man will ja auch einmal schlafen.', gate: 'Acht Tore. Es zieht schon.', herd: 'Mehr Wild frisst das Land kahl.', pack: 'Genug geheult.' }[q.op] || ''; return '';
  }

  // ---------- Striche ----------
  const nass = (x, z, r) => { if (!stand) return false; const n = stand.N; for (let b = -r; b <= r; b += 1.5) for (let a = -r; a <= r; a += 1.5) { const X = floor(x + a), Y = floor(z + b); if (X < 0 || Y < 0 || X >= n || Y >= n || hypot(a, b) > r) continue; const t = stand.ter[Y * n + X]; if (t === TER.DEEP || t === TER.SHALLOW) return true; } return false; };
  const rastet = p => { const n = N(), L = [p.x, n - p.x, p.z, n - p.z], k = L.indexOf(min(...L)), q = v => kl(v, 9, n - 9); return k < 2 ? { x: k ? n - 5.5 : 5.5, z: q(p.z) } : { x: q(p.x), z: k === 3 ? n - 5.5 : 5.5 }; }; // Tore gehören an den Rand
  const stueck = (w, p, mehr) => putzeOp({ op: w.op, ...(w.op === 'gate' ? rastet(p) : { x: p.x, z: p.z }), ...masse(w), ...w.gibt, ...(w.op === 'prop' ? { k: T.zier } : {}), ...(w.id === 'forest' && T.wald.length ? { k: T.wald } : {}), ...(w.op === 'site' ? { good: T.ware } : {}), ...(w.op === 'hill' && nass(p.x, p.z, masse(w).r * 0.8) ? { spaet: 1 } : {}), ...mehr }, N());
  const kreise = z => [putzeOp({ op: z.w.op, pts: z.P, ...masse(z.w), ...(z.w.op === 'plateau' && z.P.some(p => nass(p[0], p[1], p[2] * 0.8)) ? { spaet: 1 } : {}) }, N())].filter(Boolean);
  function linie(z, letzte) { // aus einem Freihandstrich wird Fluss, Straße oder Felsrücken
    const n = N(), { op } = z.w, L = duenn(z.P, op === 'road' ? 6 : 7), o = { op, ...masse(z.w), wob: op === 'ridge' ? 1.5 : 0.5 }; if (L.length < 2 || laenge(L) < 4) return []; if (op === 'river') { Object.assign(o, muendung(L, n)); if (letzte) o.fords = furten(o.pts, n); if (!o.bluff) delete o.bluff; } else o.pts = L; if (op === 'ridge') { if (letzte && laenge(L) > 40) o.pass = furten(L, n, 70); if (L.some(p => nass(p[0], p[1], o.w * 0.6))) o.spaet = 1; } return [putzeOp(o, n)].filter(Boolean);
  }
  function lueckeAuf(p) { // Klick auf Fluss oder Fels: Furt oder Pass setzen oder wegnehmen
    const w = wz(), k = w.op === 'river' ? 'fords' : 'pass', was = k === 'fords' ? 'Furt' : 'Pass', q = [...R.ops].reverse().find(q => q.op === w.op && !q.f && deckt(q, p.x, p.z)); if (!q) { sage(w.op === 'river' ? 'Ein Fluss braucht Anlauf. Gedrückt halten und ziehen.' : 'Ein Klick macht noch kein Gebirge. Gedrückt halten und ziehen.'); return; }
    const L = bahn(q), t = naechste(L, p.x, p.z).t, A = q[k] || [], nah = A.find(a => abs(a - t) * L.length < 9), nun = putzeOp({ ...q, [k]: nah === undefined ? [...A, t].sort((a, b) => a - b) : A.filter(a => a !== nah) }, N()); ersetze(q, nun); m.game.play?.('select'); sage(nah === undefined ? `Ein${was === 'Furt' ? 'e Furt' : ' Pass'}. Jetzt kommt man hinüber.` : `${was} geschlossen. Umwege machen auch schlank.`);
  }
  function zugAn(p) {
    const w = wz(), live = vornR === R; wartet = null; if (!offen() && T.wz !== 'hand') return gleichSo(); if (T.wz === 'hand' || w.art === 'platz') { const t = griff(p); if (t) { zug = { art: 'schieb', ...t, von: p, nun: t.q, weit: 0 }; return; } if (T.wz === 'hand') { zug = { art: 'blatt', px: p.px, py: p.py, weit: 0 }; return; } }
    if (T.wz === 'weg') { schabe(p); return; } if (gewaehlt) { gewaehlt = null; zettel(); } const auf = Z.some(z => z.op === 'start' && max(abs(z.x - p.x), abs(z.z - p.z)) < PAD / 2); if (auf && w.g === 0 && w.id !== 'flat') sage('Auf dem Bauplatz bleibt es eben. Versprochen ist versprochen.');
    if (w.art === 'platz') { zug = { art: 'platz', w, q: stueck(w, p, w.op === 'site' ? { name: ortsname(namen()) } : {}) }; return; } const z = zug = { art: w.art, w, live, P: [[p.x, p.z, masse(w).r || 1]], ops: [], da: 0, ganz: w.art !== 'tupf' }; z.jetzt = () => (z.art === 'tupf' ? z.ops : z.art === 'kreis' ? kreise(z) : linie(z)); if (w.art === 'tupf') z.ops.push(stueck(w, p)); funk(z);
  }
  function zugWeiter(p) {
    const z = zug; if (z.art === 'blatt') { const dx = p.px - z.px, dy = p.py - z.py; z.weit += abs(dx) + abs(dy); z.px = p.px; z.py = p.py; schwenk(dx, dy); return; }
    if (z.art === 'schieb') { z.weit = max(z.weit, hypot(p.px - z.von.px, p.py - z.von.py)); if (z.weit > 4 && offen()) { const q = versetzt(z.q, p.x - z.von.x, p.z - z.von.z, z.k); z.nun = putzeOp(q.op === 'gate' ? { ...q, ...rastet(q) } : ohneF(q), N()) || z.nun; } } else if (z.art === 'platz') z.q = stueck(z.w, p, z.q.name ? { name: z.q.name } : {});
    else if (z.art === 'linie') { const l = z.P[z.P.length - 1], n = N(), q = [kl(p.x, -4, n + 4), kl(p.z, -4, n + 4)]; if (hypot(q[0] - l[0], q[1] - l[1]) > 0.8 && z.P.length < 4000) { z.P.push(q); funk(z); } } else if (z.art === 'kreis') { const r = masse(z.w).r, n = N(), x = kl(p.x, 0, n), y = kl(p.z, 0, n); if (z.P.length < 32 && z.P.every(a => hypot(a[0] - x, a[1] - y) > r * 0.55)) { z.P.push([x, y, r]); funk(z); } }
    else { const n = N(), s = (SCHRITT[z.w.op] || 0.8) * masse(z.w).r; let neu = 0; for (let i = 0; i < 60; i++) { const l = z.ops[z.ops.length - 1], dx = kl(p.x, 0, n) - l.x, dy = kl(p.z, 0, n) - l.z, d = hypot(dx, dy); if (d < s) break; const q = stueck(z.w, { x: l.x + dx / d * s, z: l.z + dy / d * s }, z.w.op === 'hill' || z.w.op === 'pit' ? { h: masse(z.w).h * 0.72 } : {}); if (!q || (q.x === l.x && q.z === l.z)) break; z.ops.push(q); neu = 1; } if (neu) { if (z.ops[0].h > z.ops[1].h) { z.ops[0] = { ...z.ops[0], h: z.ops[1].h }; z.neu2 = true; } funk(z); } } // gereihte Hügel überlagern sich, darum je Tupfer weniger
  }
  function zugEnde(p) {
    const z = zug; zug = null; if (!z) return; const d = z.live; if (z.art === 'blatt') { if (z.weit < 4 && gewaehlt) { gewaehlt = null; zettel(); } feiner(); return doch(); }
    if (z.art === 'schieb') { if (z.weit <= 4 || !offen()) { waehle(z.q); return doch(); } const nein = PUNKTE.has(z.nun.op) || z.nun.op === 'dep' ? verbot(z.nun, z.q) : ''; if (nein) { sage(nein, 1); m.game.play?.('error'); return doch(); } wahlnr++; if (ersetze(z.q, z.nun, { nun: z.nun })) m.game.play?.('select'); return; }
    if (z.art === 'platz') { const nein = verbot(z.q); if (nein) { sage(nein, 1); m.game.play?.('error'); return doch(); } const live = vornR === R; wahlnr++; if (anfuegen([z.q], { nun: z.q })) { if (live && z.q.op !== 'prop') { funk({ live, ops: [z.q], da: 0 }, 1); vornR = R; } m.game.play?.('select'); } return; }
    const neu = z.art === 'tupf' ? z.ops : z.art === 'kreis' ? kreise(z) : linie(z, 1); if (!neu.length) { zurueckAuf(z); lueckeAuf(p); return; } if (!anfuegen(neu)) return zurueckAuf(z); z.jetzt = () => neu; if (d) { funk(z, 1); vornR = R; } else spuren.push(z); m.game.play?.('hover');
  }
  const doch = () => { if (wartet && nurName(wartet[1], R)) nimmAn(wartet[0]); wartet = null; male(); }; // während des Strichs fertig gewordene Karte nachreichen
  function zurueckAuf(z) { if (z?.lief) { z.ab = 1; if (vornR === R) vorn.tu('strich', { ops: [], ganz: true }).then(r => r.bild?.close?.(), () => {}); const b = BILDER.get(R); if (b) blatt = T.blatt = b[1]; } doch(); }
  const zugAb = () => { const z = zug; zug = null; zurueckAuf(z); male(); }, waehle = q => { gewaehlt = q; wahlnr++; zettel(); male(); };

  // ---------- Malen: unten Tisch, Blatt, Karte und Zeichen, oben Pinsel und alles Flüchtige ----------
  let dran = 0; function male(was = 3) { if (!dran) requestAnimationFrame(() => { const w = dran; dran = 0; if (zu || !W) return; if (w & 1) maleUnten(); if (w & 2) maleOben(); }); dran |= was; } nachstempeln = () => male();
  function maleUnten() {
    const g = gu, n = N(), k = n * B.s, { x, y } = B, q = saum() * 0.86, bl = k + 2 * q, r = bl / 928; g.setTransform(D, 0, 0, D, 0, 0); g.drawImage(platte(W, H, D), 0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(papier(), x - q - 36 * r, y - q - 36 * r, 1000 * r, 1000 * r); if (PLATTE.zeug && x - q > 1.75 * rem) g.drawImage(PLATTE.zeug, 0, 0, W, H);
    const t = alt ? min(1, (performance.now() - wechsel) / 170) : 1; if (alt && t < 1) { g.drawImage(alt.c, x, y, k, k); g.globalAlpha = t; } else alt = null; if (blatt) g.drawImage(blatt.c, x, y, k, k); g.globalAlpha = 1; if (alt) male(1);
    const a = 0.2 * rem, b = 0.36 * rem, z = n > 170 ? 16 : 10; g.fillStyle = '#efe0bb'; g.fillRect(x - a - b, y - a - b, k + 2 * (a + b), a + b); g.fillRect(x - a - b, y + k, k + 2 * (a + b), a + b); g.fillRect(x - a - b, y, a + b, k); g.fillRect(x + k, y, a + b, k); g.fillStyle = '#4a2f1a'; for (let i = 0, j = 0; i < n; i += z, j++) if (j & 1) { const u = i * B.s, l = min(z, n - i) * B.s; g.fillRect(x + u, y - a - b, l, b); g.fillRect(x + u, y + k + a, l, b); g.fillRect(x - a - b, y + u, b, l); g.fillRect(x + k + a, y + u, b, l); } // Maßstab ringsum
    g.strokeStyle = '#3a2413'; g.lineWidth = 0.07 * rem; g.strokeRect(x - a, y - a, k + 2 * a, k + 2 * a); g.lineWidth = 0.13 * rem; g.strokeRect(x, y, k, k); g.strokeRect(x - a - b, y - a - b, k + 2 * (a + b), k + 2 * (a + b)); if (!blatt) { schrift(g, 'Die Feder wird gespitzt …', W / 2, H / 2, { px: 1.75 * rem, titel: 1, f: '#5a3d20', halo: null }); return; }
    g.globalAlpha = offen() ? 1 : 0.45; for (const d of Z) if (!(zug?.art === 'schieb' && zug.q === d.q && zug.weit > 4)) zeichne(g, d.op, ...amOrt(d), { q: d.q, i: d.i, hand: !d.q.f && R.ops.includes(d.q), name: T.blick.z > 1.9 && d.q.name }); g.globalAlpha = 1;
  }
  function zeichne(g, op, x, y, { q, i = 0, hand, name, blass, k = 1 } = {}) { // ein Zeichen; hand: von Hand gesetzt, bekommt einen Goldnagel
    if (op === 'prop') {
      const s = zeichenmass(q), c = stempel(q.k, 96);
      g.save(); g.translate(x, y); g.rotate(-q.r);
      if (blass) { g.beginPath(); g.arc(0, 0, s / 2, 0, TAU); doppelt(g, 2, '#c23e25'); g.globalAlpha *= 0.5; }
      if (c) g.drawImage(c, -s / 2, -s / 2, s, s);
      g.restore();
      return;
    }
    const s = gross(op) * k; if (x < -s || y < -s || x > W + s || y > H + s) return; if (op === 'start') schild(g, x, y - s * 0.06, s * 0.44, i, blass); else { const c = stempel(op, s * D); if (blass) g.globalAlpha *= 0.6; g.fillStyle = 'rgba(20,11,5,.34)'; g.beginPath(); g.ellipse(x + s * 0.05, y + s * 0.42, s * 0.46, s * 0.14, 0, 0, TAU); g.fill(); if (c) g.drawImage(c, x - s / 2, y - s / 2, s, s); if (blass) g.globalAlpha /= 0.6; }
    if (hand) { const a = x + s * 0.4, b = y - s * 0.4, r = s * 0.11; g.beginPath(); g.arc(a, b, r * 1.5, 0, TAU); g.fillStyle = F.tinte; g.fill(); g.beginPath(); g.arc(a, b, r, 0, TAU); g.fillStyle = '#e8bd54'; g.fill(); g.beginPath(); g.arc(a - r * 0.3, b - r * 0.3, r * 0.4, 0, TAU); g.fillStyle = '#fff3c9'; g.fill(); } if (name) schrift(g, name, x, y + s * 0.74, { px: 0.94 * rem });
  }
  const kreis = (g, x, z, r) => { g.beginPath(); g.arc(B.x + x * B.s, B.y + z * B.s, r * B.s, 0, TAU); }, feldrand = (g, q, r) => { g.beginPath(); g.rect(B.x + (q.x - r) * B.s, B.y + (q.z - r) * B.s, 2 * r * B.s, 2 * r * B.s); }, aufBild = p => [B.x + p[0] * B.s, B.y + p[1] * B.s];
  const TON = { river: 'rgba(62,112,156,.75)', road: 'rgba(214,178,122,.85)', ridge: 'rgba(98,84,70,.6)', lake: 'rgba(62,112,156,.5)', plateau: 'rgba(150,132,96,.5)', hill: 'rgba(250,240,205,.3)', pit: 'rgba(64,42,24,.3)', flat: 'rgba(214,200,150,.35)', forest: 'rgba(58,92,44,.42)', clear: 'rgba(226,212,150,.4)', ter: 'rgba(214,190,120,.35)', dep: 'rgba(120,110,100,.4)' }, breite = q => (q.op === 'road' ? 2 : q.op === 'river' ? q.w * 2 : q.w * 1.5);
  function umriss(g, q, { f = '#fff6df', strichel = null, fuell = null } = {}) { // Handgriff als Umriss auf der Karte
    if (q.op === 'river' || q.op === 'road' || q.op === 'ridge') { g.lineCap = g.lineJoin = 'round'; pfad(g, bahn(q), aufBild); if (fuell) { g.lineWidth = max(3, breite(q) * B.s); g.strokeStyle = fuell; g.stroke(); } doppelt(g, 1.6, f, strichel); return; } const K = q.pts || [[q.x, q.z, q.r]]; if (fuell) { g.beginPath(); for (const [x, z, r] of K) { g.moveTo(B.x + (x + r) * B.s, B.y + z * B.s); g.arc(B.x + x * B.s, B.y + z * B.s, r * B.s, 0, TAU); } g.fillStyle = fuell; g.fill(); } for (const [x, z, r] of K) { kreis(g, x, z, r); doppelt(g, 1.4, f, strichel); }
  }
  function platzbild(g, q, i, hand, nein) { // schwebendes Stück beim Setzen und Schieben, mit allem, was man über den Ort wissen sollte
    const f = nein ? '#ffb199' : '#fff6df'; if (q.op === 'dep') umriss(g, q, { f, fuell: nein ? 'rgba(178,58,36,.4)' : TON.dep }); if (q.op === 'start') { feldrand(g, q, PAD / 2); g.fillStyle = nein ? 'rgba(178,58,36,.28)' : 'rgba(255,246,223,.16)'; g.fill(); doppelt(g, 1.5, f); kreis(g, q.x, q.z, REACH); doppelt(g, 1.1, f, [0.35 * rem, 0.45 * rem]); } if (q.op !== 'dep') zeichne(g, q.op, ...amOrt(q), { q, i, hand, k: 1.12, blass: !!nein });
  }
  function maleOben() {
    const g = go, w = wz(), p = maus, n = N(), z = zug; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (!stand) return; const hand = T.wz === 'hand', messer = T.wz === 'weg', still = !offen(); g.save(); g.beginPath(); g.rect(B.x - saum(), B.y - saum(), n * B.s + 2 * saum(), n * B.s + 2 * saum()); g.clip();
    if (w.g === 0 || w.g === 1 || w.g === 4) for (const s of Z) if (s.op === 'start') { feldrand(g, s, PAD / 2); g.setLineDash([0.3 * rem, 0.3 * rem]); g.lineWidth = 1.2; g.strokeStyle = 'rgba(40,22,8,.55)'; g.stroke(); g.setLineDash([]); } // Bauplätze: hier bleibt es eben
    if (hand || w.op === 'river' || w.op === 'ridge' || w.op === 'road') for (const q of R.ops) if (q.pts && !q.f && (hand ? q.op !== 'lake' && q.op !== 'plateau' : q.op === w.op)) { // Griffe, Furten und Pässe eigener Linien
      const L = bahn(q); if (hand) { pfad(g, L, aufBild); g.lineWidth = 1.3; g.setLineDash([5, 4]); g.strokeStyle = 'rgba(255,246,223,.75)'; g.stroke(); g.setLineDash([]); for (const a of q.pts) { const [x, y] = aufBild(a), r = 0.27 * rem; g.beginPath(); g.moveTo(x, y - r * 1.25); g.lineTo(x + r * 1.25, y); g.lineTo(x, y + r * 1.25); g.lineTo(x - r * 1.25, y); g.closePath(); g.fillStyle = '#f0c862'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = F.tinte; g.stroke(); } } for (const t of q.fords || q.pass || []) { const [x, y] = aufBild(L[round(t * (L.length - 1))]), r = 0.42 * rem; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#f3e4bd'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = F.tinte; g.stroke(); g.fillStyle = q.fords ? '#3f6f9c' : '#7a6a56'; for (const d of [-1, 0, 1]) { g.beginPath(); g.arc(x + d * r * 0.5, y + (d ? 0 : r * 0.1), r * 0.2, 0, TAU); g.fill(); } }
    }
    for (const s of [...spuren, ...(z?.w && z.art !== 'platz' ? [z] : [])]) if (s.art === 'tupf') { for (const q of s.ops.slice(s.live ? s.da2 || 0 : 0)) { kreis(g, q.x, q.z, q.r); g.fillStyle = TON[q.op]; g.fill(); } } else if (s.art === 'linie') { const q = { op: s.w.op, w: masse(s.w).w }; g.lineCap = g.lineJoin = 'round'; pfad(g, s.P, aufBild); g.lineWidth = max(3, breite(q) * B.s); g.strokeStyle = TON[q.op]; if (!s.kopie) g.stroke(); doppelt(g, 1.6, '#fff6df', [6, 5]); } else for (const q of s.jetzt()) umriss(g, q, { fuell: s.kopie ? null : TON[q.op], strichel: [6, 5] });
    if (gewaehlt && z?.art !== 'schieb') { if (PUNKTE.has(gewaehlt.op)) { const [x, y] = amOrt(gewaehlt); g.beginPath(); g.arc(x, y, zeichenmass(gewaehlt) * 0.74, 0, TAU); doppelt(g, 2.2, '#f4d283'); if (gewaehlt.op === 'start') { kreis(g, gewaehlt.x, gewaehlt.z, REACH); doppelt(g, 1.1, '#fff6df', [0.35 * rem, 0.45 * rem]); } } else umriss(g, gewaehlt, { f: '#f4d283' }); }
    if (z?.art === 'schieb' && z.weit > 4) { if (z.nun.pts) umriss(g, z.nun, { f: '#f4d283', fuell: TON[z.nun.op] }); else platzbild(g, z.nun, Z.find(d => d.q === z.q)?.i || 0, true, verbot(z.nun, z.q)); } else if (z?.art === 'platz') platzbild(g, z.q, Z.filter(d => d.op === 'start').length, true, verbot(z.q));
    else if (p && !leerfest && (!z || z.art === 'tupf' || z.art === 'kreis')) { const t = hand || w.art === 'platz' ? griff(p) : null, d = messer ? darunter(p) : null, ring = (q, f) => { if (PUNKTE.has(q.op)) { const [x, y] = amOrt(q); g.beginPath(); g.arc(x, y, zeichenmass(q) * 0.7, 0, TAU); doppelt(g, 1.8, f); } else umriss(g, q, { f }); };
      if (t) ring(t.q, '#fff6df'); else if (d) for (const q of d.L) ring(q, '#ff9d80'); else if (still || !drin(p, 6)) { /* nichts zu zeigen */ } else if (w.art === 'platz') { const q = stueck(w, p); if (q) { g.globalAlpha = 0.85; platzbild(g, q, Z.filter(d => d.op === 'start').length, false, verbot(q)); g.globalAlpha = 1; } } else if (w.art) { const r = masse(w).r ?? breite({ op: w.op, w: masse(w).w }) / 2; kreis(g, p.x, p.z, max(0.8, r)); if (!z && TON[w.op]) { g.fillStyle = TON[w.op]; g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1; } doppelt(g, 1.5); } }
    g.restore(); if (puls) { const t = (performance.now() - puls.t) / 1500; if (t < 1) { const a = (t * 2) % 1; g.globalAlpha = 1 - a; kreis(g, puls.x, puls.z, 0.1); g.beginPath(); g.arc(B.x + puls.x * B.s, B.y + puls.z * B.s, (1 + a * 2.6) * rem, 0, TAU); doppelt(g, 2.4, '#ffb199'); g.globalAlpha = 1; male(2); } else puls = null; }
    zettelchen(p);
  }
  function zettelchen(p) { // kleines Schild am Blattrand: was liegt unter dem Zeiger
    const z = p && !zug && trifft(p), t = !p || !stand ? '' : zug?.art === 'schieb' && zug.weit > 4 ? verbot(zug.nun, zug.q) || boden_(p) : zug?.art === 'platz' ? verbot(zug.q) || boden_(p) : z ? wort(z) : drin(p) ? (wz().art === 'platz' && !zug && offen() && !griff(p) && verbot(stueck(wz(), p) || {})) || boden_(p) : ''; if (schildchen._t !== t) { schildchen._t = t; schildchen.textContent = t; schildchen.classList.toggle('da', !!t); }
  }
  function zeiger() { const t = maus && !zug && (T.wz === 'hand' || wz().art === 'platz') ? griff(maus) : null; oben.style.cursor = leerfest || zug?.art === 'blatt' ? (zug ? 'grabbing' : 'grab') : zug?.art === 'schieb' ? 'grabbing' : t ? 'grab' : T.wz === 'hand' ? 'grab' : T.wz === 'weg' ? FEDER.messer : FEDER.feder; }

  // ---------- Möbel: Zeichentisch, Werkzeugkiste, Merkzettel ----------
  const unten = h('canvas.mw-karte', { 'aria-hidden': 'true' }), oben = h('canvas.mw-pinsel', { tabindex: 0, role: 'img', 'aria-label': 'Zeichenblatt' }), gu = unten.getContext('2d', { alpha: false }), go = oben.getContext('2d'), schildchen = h('.mw-schildchen', { 'aria-hidden': 'true' }), rede = h('.mw-rede', { role: 'status' }), feld = h('.mw-tisch', unten, oben, schildchen, rede);
  let redefrist = 0; const sage = (t, arg) => { rede.textContent = t; rede.classList.toggle('arg', !!arg); rede.classList.add('da'); clearTimeout(redefrist); redefrist = setTimeout(() => rede.classList.remove('da'), 2000 + t.length * 50); };
  const WK = {}, fach = (k, voll) => (WK[k] = h('button.fach.mw-wz', { type: 'button', class: voll ? 'voll' : '', title: voll ? null : WZ[k].n, 'aria-label': WZ[k].n, 'data-ton': 'select', onclick: () => nimm(k) }, symbol(k), voll && [h('b', WZ[k].n), h('kbd.taste', TASTE[k])]));
  const kiste = grund(h('.mw-kiste', h('.mw-griffe', fach('hand', 1), fach('weg', 1)), h('.mw-gruppen', GRUPPE.map((n, g) => { const L = Object.keys(WZ).filter(k => WZ[k].g === g); return h('.mw-gruppe', { role: 'group', 'aria-label': n, 'data-gruppe': true, style: { '--n': L.length } }, h('small', h('i', String(g + 1)), n), h('div', L.map(k => fach(k)))); }))), (g, w, H) => brett(g, w, H, { seed: 12, farben: ['#563c26', F.eicheD, '#80603f'], dicke: 5, naegel: [[12, 13, 3.4], [w - 12, 13, 3.4], [12, H - 18, 3.4], [w - 12, H - 18, 3.4]], roh: 0.8 }), { rand: 1 });
  function nimm(k) { if (zug || !WZ[k]) return; T.wz = k; gewaehlt = null; for (const i in WK) WK[i].setAttribute('aria-pressed', i === k); zettel(); zeiger(); male(2); }

  // Merkzettel: was das Werkzeug tut und seine Regler, oder das gewählte Stück zum Nachbessern
  const zl = h('.mw-zettelleib'), zettelblatt = grund(h('.mw-zettel', zl), (g, w, H) => pergament(g, w, H, { seed: 31, rand: 6 }), { rand: 6 }), GRIFFWORT = { start: 'Ziehen verschiebt den Bauplatz. Die gestrichelte Linie zeigt, wie weit die Leute zur Arbeit laufen.', river: 'An den goldenen Griffen biegt sich der Lauf, am Strich selbst wandert alles.', road: 'An den goldenen Griffen biegt sich der Weg, am Strich selbst wandert alles.', ridge: 'An den goldenen Griffen biegt sich der Kamm, am Strich selbst wandert alles.' }; let zettelart = null, stell = {};
  const regler = (w, q) => (w.m || []).filter(([k]) => !(q?.pts && k === 'r')), aendere = (was, mit) => { const q = gewaehlt; if (!q || !offen()) return; const nun = putzeOp({ ...ohneF(q), ...was }, N()); if (nun) ersetze(q, nun, { mit: `${mit}#${wahlnr}`, nun }); };
  function zettel() {
    const q = gewaehlt, w = q ? werkzeugFuer(q) : wz(), art = q ? q.op + wahlnr : T.wz; if (art !== zettelart) { zettelart = art; stell = {}; zettelNeu(q, w); if (document.activeElement === document.body && !m.dialog) oben.focus({ preventScroll: true }); } for (const k in stell) stell[k]((q || masse(w))[k]);
  }
  function zettelNeu(q, w) {
    const titel = h('h3', w.n), wahlreihe = (cls, L, bild_, namen_, an, tu) => { const B = L.map(k => h('button.fach', { type: 'button', title: namen_(k), 'aria-label': namen_(k), 'data-ton': 'select', onclick: () => { tu(k); mal(); } }, bild_(k))), mal = () => B.forEach((b, i) => b.setAttribute('aria-pressed', an(L[i]))); mal(); return h('.mw-wahl.' + cls, { 'data-gruppe': true }, B); };
    const L = regler(w, q).map(([k, n, von, bis, schritt, anfang, zeige]) => { const s = schieber({ min: von, max: bis, schritt, wert: anfang, zeige, name: n, on: v => { if (gewaehlt) aendere({ [k]: v }, k); else { masse(w)[k] = v; male(2); } } }); stell[k] = v => s.setz(v ?? anfang); return h('.mw-regler', h('span', n), s); });
    if (w.op === 'prop') {
      const t = h('small'), welches = () => gewaehlt?.k || T.zier;
      const zeige = () => { t.textContent = ZIER[welches()] + (gewaehlt ? ' · Esc löst die Auswahl' : ' · nur zur Zier'); };
      zeige();
      L.push(wahlreihe('baeume', Object.keys(ZIER), k => symbol(k), k => ZIER[k], k => welches() === k, k => {
        if (gewaehlt) aendere({ k }, 'zier'); else T.zier = k;
        zeige(); male(2);
      }), t);
    }
    if (w.id === 'forest' && !q) { const t = h('small'), mal = () => { t.textContent = T.wald.length ? T.wald.map(k => WALD[k]).join(', ') : 'Gemischt, wie der Boden es mag'; }; mal(); L.push(wahlreihe('baeume', TREES.filter(k => WALD[k]), k => symbol(k), k => WALD[k], k => T.wald.includes(k), k => { T.wald = T.wald.includes(k) ? T.wald.filter(i => i !== k) : [...T.wald, k]; mal(); }), t); }
    if (w.op === 'site') { const t = h('small'), was = () => (gewaehlt ? gewaehlt.good : T.ware), mal = () => { t.textContent = `Gibt ${GOODS[was()].n}`; }; mal(); L.push(wahlreihe('waren', WAREN, k => svg(icon(k, { size: 28 })), k => GOODS[k].n, k => was() === k, k => { if (gewaehlt) aendere({ good: k, n: LIEFERT[k] }, 'good'); else { T.ware = k; masse(w).n = LIEFERT[k]; } mal(); zettel(); }), t); if (q) L.unshift(h('input.feld', { type: 'text', maxlength: 24, value: q.name || '', placeholder: 'Name des Weilers', 'aria-label': 'Name des Weilers', spellcheck: 'false', oninput: e => aendere({ name: e.target.value }, 'name') })); }
    if (q) stell.titel = () => { const z = Z.find(z => z.q === gewaehlt); titel.textContent = z?.op === 'start' ? `Burg ${z.i + 1}` : z?.op === 'site' ? z.q.name || w.n : w.n; }; zl.replaceChildren(h('.mw-zettelkopf', symbol(w.id), titel, q && h('button.knopf.bild.klein.still', { type: 'button', title: 'Radieren', 'aria-label': 'Radieren', 'data-ton': 'hover', onclick: () => schabe(null, { q: gewaehlt, L: [gewaehlt] }) }, symbol('weg'))), h('p', (q && GRIFFWORT[q.op]) || w.d), ...L, h('.mw-skizze', symbol(w.id)));
  }
  const drehe = (i, d) => { const q = gewaehlt, w = q ? werkzeugFuer(q) : wz(), e = regler(w, q)[i]; if (!e) return; const [k, , a, b, s, anfang] = e, war = (q || masse(w))[k] ?? anfang, v = w.op === 'prop' && k === 'r' ? ((round(war / s) + d + 24) % 24) * s : round(kl(war + d * s * max(1, round((b - a) / s / 12)), a, b) * 100) / 100; if (q) aendere({ [k]: v }, k); else masse(w)[k] = v; zettel(); male(2); };

  // ---------- Bogen rechts: Name, Grundangaben, Wege ----------
  const name = h('input.mw-name', { type: 'text', maxlength: 40, placeholder: 'Ohne Namen', 'aria-label': 'Name der Karte', spellcheck: 'false', autocomplete: 'off', oninput: () => grundwert('name', name.value), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); oben.focus({ preventScroll: true }); } } }), ablage = h('.mw-ablage'), gegend = h('p.mw-gegend'), wege = h('.mw-wege.rollen'), steuer = {}, zeilen = {};
  const zeile = (k, n, e, mehr) => { steuer[k] = e; return (zeilen[k] = h('.mm-zeile', h('span', n), mehr || e)); }, bl = (k, n, L) => blaettern(L, R[k], v => grundwert(k, v), { name: n }), stufe = (k, n) => schieber({ min: 0, max: 1, schritt: 0.1, wert: R[k], name: n, zeige: v => STUFEN[round(v * 10)], on: v => grundwert(k, v) }), bis = n => Array.from({ length: n + 1 }, (_, i) => [i, i ? String(i) : 'keine']);
  const saat = h('input.feld.zahl', { type: 'text', inputmode: 'numeric', maxlength: 6, 'aria-label': 'Saat', onchange: () => { grundwert('seed', parseInt(saat.value.replace(/\D/g, ''), 10) || 1); saat.value = R.seed; } }); saat.setz = v => { if (document.activeElement !== saat) saat.value = v; };
  const bogen = grund(h('.mw-bogen', name, ablage, h('.mw-angaben', zeile('template', 'Landschaft', bl('template', 'Landschaft', Object.entries(LANDSCHAFT).map(([k, v]) => [k, v.n, v.d]))), gegend, zeile('size', 'Größe', bl('size', 'Größe', GROESSEN.map((g, i) => [g, ['klein', 'mittel', 'groß', 'riesig'][i], `${g} × ${g} Kacheln`]))), zeile('seed', 'Saat', saat, h('.mm-saat', saat, h('button.knopf.bild', { type: 'button', title: 'Neu würfeln', 'aria-label': 'Saat neu würfeln', onclick: () => { grundwert('seed', wuerfel(1, 9999)); } }, zeichen('wuerfel', 1.375)))), zeile('players', 'Burgen', bl('players', 'Zahl der Burgen', Array.from({ length: MAX_BURGEN }, (_, i) => [i + 1, String(i + 1)]))), zeile('season', 'Beginn im', bl('season', 'Jahreszeit', JAHR.map((n, i) => [i, n]))),
    zeile('rich', 'Erz und Stein', stufe('rich', 'Vorkommen')), zeile('woods', 'Wald', stufe('woods', 'Wald')), zeile('wild', 'Wild', stufe('wild', 'Wild')), zeile('sites', 'Weiler', bl('sites', 'Weiler', bis(15))), zeile('camps', 'Räuberlager', bl('camps', 'Räuberlager', bis(15))), zeile('only', 'Nur, was ich setze', schalter(R.only, v => grundwert('only', v), { name: 'Nur, was ich setze' }))), wege), (g, w, H) => pergament(g, w, H, { seed: 14, rand: 6 }), { rand: 6 });
  zeilen.only.title = 'Keine Weiler, Lager, Rudel und Extraschätze von selbst. Was eine Burg zum Leben braucht, legt das Land trotzdem dazu.';
  function land() { if (document.activeElement !== name) name.value = R.name || ''; for (const k in steuer) steuer[k].setz(k === 'only' ? !!R.only : R[k]); for (const k of ['sites', 'camps', 'wild']) { zeilen[k].classList.toggle('zu', !!R.only); zeilen[k].inert = !!R.only; } gegend.textContent = LANDSCHAFT[R.template]?.d || ''; kf.disabled = R.players < 2; kf.title = kf.disabled ? 'Zu einer Fehde gehören mindestens zwei Burgen' : ''; }
  function tafel() { // Fußwege jeder Burg
    const S = stand?.wege || [], zelle = (v, weit) => h('td', { class: !Number.isFinite(v) ? 'fehlt' : v > weit ? 'weit' : '' }, Number.isFinite(v) ? zahl(v) : '–'), kopf = (n, b) => h('th', { title: n, 'aria-label': n }, b), hinzu = i => { const z = Z.find(z => z.op === 'start' && z.i === i); if (z) { hin(z.x, z.z); puls = { x: z.x, z: z.z, t: performance.now() }; waehle(z.q); } };
    wege.replaceChildren(h('table', h('thead', h('tr', h('th.erst', 'Fußweg'), kopf('Stein', svg(icon('stone', { size: 26 }))), kopf('Eisen', svg(icon('iron', { size: 26 }))), kopf('Pech', svg(icon('pitch', { size: 26 }))), kopf('Wasser', symbol('lake')), kopf('Nächste Burg', svg(icon('keep', { size: 26 }))))), h('tbody', S.map((w, i) => h('tr', { onclick: () => hinzu(i), title: `Burg ${i + 1} zeigen` }, h('td.erst', h('span.mw-wappen', { style: { '--f': TEAM[i % 8].hex } }, String(i + 1))), zelle(w.stein, 60), zelle(w.eisen, 60), zelle(w.pech, 60), zelle(w.wasser, 60), S.length > 1 ? zelle(w.nachbar, 1e9) : h('td', '–'))))));
  }

  // ---------- Leiste unter dem Blatt: zurück und vor, ehrliches Urteil, Lupe ----------
  const klein = (b, titel, on, cls = '') => h('button.knopf.bild.still', { type: 'button', class: cls, title: titel, 'aria-label': titel, onclick: on }, svg(icon(b, { size: 28 }))), kz = klein('undo', 'Zurücknehmen', () => blaettere(-1)), kv = klein('undo', 'Wiederholen', () => blaettere(1), 'mw-vor'), kleiner = klein('zoomOut', 'Verkleinern', () => zoom(0.7)), groesser = klein('zoomIn', 'Vergrößern', () => zoom(1.43)), prozent = h('button.mw-prozent.zahl', { type: 'button', title: 'Ganzes Blatt zeigen', onclick: () => ganz() }), urteil = h('.mw-urteil', { role: 'status' });
  const kiel = h('.mw-kiel', symbol('kiel')), leistenbrett = grund(h('.mw-leiste', h('.mw-paar', kz, kv), h('.mw-spruch', kiel, urteil), h('.mw-paar', kleiner, prozent, groesser)), (g, w, H) => brett(g, w, H, { seed: 21, farben: ['#563c26', F.eicheD, '#80603f'], dicke: 4, naegel: [[9, H / 2 - 2, 3], [w - 9, H / 2 - 2, 3]], roh: 0.7 }), { rand: 1 }); let urteilart = '', kaputt = null;
  const lupe = () => { const { z } = T.blick; prozent.textContent = `${round(z * 100)} %`; kleiner.disabled = z <= 1.001; groesser.disabled = z >= 7.99; };
  function leiste() {
    kz.disabled = T.v < 1; kv.disabled = T.v >= T.V.length - 1; const e = M[mi], schreibt = kaputt !== R && (!stand || stand.R !== R || !!rechnet); leistenbrett.classList.toggle('schreibt', schreibt); const art = !stand ? '-' : kaputt === R ? 'x' : e ? `${mi}/${M.length}${e.txt}${e.rat}` : `gut${stand.baeume}|${stand.sites.length}|${stand.camps.length}|${stand.gates.length}`; if (art === urteilart) return; urteilart = art;
    if (!stand || kaputt === R) { urteil.className = 'mw-urteil' + (stand ? ' arg' : ''); urteil.replaceChildren(h('b', stand ? 'Diese Karte lässt sich nicht zeichnen.' : 'Die Feder wird gespitzt …'), ...(stand ? [h('span', 'Mit Zurücknehmen geht es weiter.')] : [])); return; } urteil.className = 'mw-urteil ' + (e ? 'arg' : 'gut');
    if (!e) { const n = (L, eins, viele) => L.length > 0 && (L.length > 1 ? `${zahl(L.length)} ${viele}` : eins); urteil.replaceChildren(h('span.mw-zeichen', zeichen('haken', 1.25)), h('span.mw-worte', h('b', 'Hier lässt es sich leben.'), h('small', [n(stand.sites, 'ein Weiler', 'Weiler'), n(stand.camps, 'ein Räuberlager', 'Räuberlager'), n(stand.gates, 'ein Tor', 'Tore'), `${zahl(stand.baeume)} Bäume`].filter(Boolean).join(', ')))); return; }
    const w = WZ[e.wz], dreh = d => { mi = (mi + d + M.length) % M.length; leiste(); }; urteil.replaceChildren(...[h('span.mw-zeichen', '!'), h('span.mw-worte', h('b', e.txt), h('small', e.rat)), M.length > 1 && h('span.mw-seiten', h('button', { type: 'button', 'aria-label': 'Voriger Mangel', onclick: () => dreh(-1) }, zeichen('links', 0.9)), h('i.zahl', `${mi + 1}/${M.length}`), h('button', { type: 'button', 'aria-label': 'Nächster Mangel', onclick: () => dreh(1) }, zeichen('rechts', 0.9))), (e.x !== undefined || w) && h('button.knopf.bild', { type: 'button', title: 'Hinsehen', 'aria-label': 'Hinsehen', onclick: () => { if (w) nimm(e.wz); if (e.x !== undefined) { hin(e.x, e.z); puls = { x: e.x, z: e.z, t: performance.now() }; } male(2); } }, svg(icon('eye', { size: 28 })))].filter(Boolean));
  }

  // ---------- Mappe, Neues Blatt, Post ----------
  const schliess = zu => h('button.knopf.still.bild.klein', { type: 'button', 'aria-label': 'Schließen', onclick: () => zu() }, zeichen('kreuz', 1.125)), angabe = Q => `${Q.size} × ${Q.size}, ${Q.players > 1 ? `${Q.players} Burgen` : 'eine Burg'}`;
  function oeffne(Q, kennung, worte) { if (!Q) return; T.mit = null; gewaehlt = null; mi = 0; if (Q.size !== R.size) T.blick = { z: 1, x: 0.5, y: 0.5 }; setz(Q, { kennung, ms: 30 }); if (worte) sage(worte); }
  const HIER = 'Das Vorige kommt mit Zurücknehmen wieder.';
  function siegelzeile() { const k = eigene(), gleich_ = k && alsText(k.R) === alsText(R); ablage.className = 'mw-ablage ' + (gleich_ ? 'gut' : ''); ablage.textContent = gleich_ ? 'Liegt in der Mappe' : k ? 'Seit dem Ablegen verändert' : 'Noch nicht in der Mappe'; ka.disabled = !!gleich_; }
  async function ablegen() { // in die Mappe legen → true, wenn sie dort liegt
    if (R.ops.length > MAX_OPS) { sage('Mehr Striche passen nicht auf ein Pergament. Radieren schafft Platz.', 1); return false; }
    const belegt = (kennung, t) => {
      const L = lesen('mk.karten');
      return Array.isArray(L) && L.some(q => q?.id === kennung && q.t === t);
    };
    let k = eigene();
    const n = putzen({ name: R.name })?.name || ortsname();
    if (k) {
      const t = alsText(R);
      if (alsText(k.R) === t && belegt(k.id, t)) return true;
      if ((k.R.name || '') !== n) {
        const w = await m.frage({ titel: 'Umgetauft?', text: `In der Mappe heißt diese Karte „${k.R.name || 'Ohne Namen'}“. Soll „${n}“ an ihre Stelle treten oder daneben liegen?`, knoepfe: [['zwei', 'Daneben legen', 'haupt'], ['um', 'Umbenennen'], [null, 'Doch nicht']] });
        if (!w || zu) return false;
        if (k !== eigene()) { sage('Die Mappe hat sich inzwischen geändert. Bitte noch einmal ablegen.', 1); return false; }
        if (w === 'zwei') k = null;
      }
    }
    if (!k && mappe.L.length >= VIELE) { sage('Die Mappe ist voll. Achtzig Länder sollten für einen Herrscher reichen.', 1); return false; }
    let frei = freierName(n, k?.id);
    // Auch bei einem langen Namen muss die Nummer nach dem erneuten Öffnen noch da sein.
    if ([...frei].length > 40) {
      const stamm = [...n.replace(/ [IVX]+$/, '')];
      for (let i = 2; ; i++) {
        const ende = ' ' + roemisch(i);
        frei = stamm.slice(0, 40 - ende.length).join('').trimEnd() + ende;
        if (!KARTEN.some(q => q.id !== k?.id && q.n === frei)) break;
      }
    }
    const Q = frei === R.name ? R : { ...R, name: frei }, t = alsText(Q), probe = ausText(t).R;
    if (!probe || probe.name !== frei || probe.ops.length !== Q.ops.length) { sage('Diese Karte lässt sich nicht vollständig lesen. Die Mappe bleibt unverändert.', 1); return false; }

    // Erst den ganzen Eintrag zurücklesen. Bis dahin bleiben Mappe, Spielauswahl und alle Fassungen beim alten Stand.
    const neu = { id: k?.id || 'eigen-' + Date.now().toString(36) + wuerfel(10, 99), am: Date.now(), R: Q };
    const L = k ? mappe.L.map(q => q === k ? neu : q) : [neu, ...mappe.L];
    const daten = [...L.map(q => ({ id: q.id, am: q.am, t: q === neu ? t : alsText(q.R) })), ...mappe.fremd];
    if (!merken('mk.karten', daten) || !belegt(neu.id, t)) {
      siegelzeile();
      if (ka.disabled) { ablage.className = 'mw-ablage'; ablage.textContent = 'Ablegen fehlgeschlagen'; ka.disabled = false; }
      sage('Der Browser konnte die Karte nicht ablegen. Über „Verschicken“ lässt sich der Text sichern.', 1);
      return false;
    }
    if (Q !== R) { setz(Q, { mit: 'name', still: true }); name.value = frei; }
    if (!k) {
      if (eigene()) T.V[T.v] = { ...T.V[T.v], s: { id: neu.id } };
      else T.V[T.v].s.id = neu.id;
    }
    mappe.L = L; eintragen(); entwurf(); siegelzeile(); m.game.play?.('stock');
    sage(frei !== n ? `„${n}“ gab es schon. Abgelegt als „${frei}“.` : `„${frei}“ liegt in der Mappe.`);
    return true;
  }
  const kachel = (k, Q, an) => h('button.mm-kartenblatt', { type: 'button', onclick: an }, bildchen(k, { size: 320, faul: true }), h('b', k.n), h('small', angabe(Q)));
  async function mappeAuf() {
    const w = await m.schau(zu => {
      let ort_ = mappe.L.length ? 0 : 1; const gitter = h('.mw-mappe.rollen'), reiter = h('.reiter', { role: 'tablist' }, ['Eigene Karten', 'Vorlagen'].map((t, i) => h('button', { type: 'button', role: 'tab', onclick: () => { ort_ = i; mal(); } }, t)));
      const eigen = blattVon => { // ein Blatt der Mappe, mit Umbenennen und Wegwerfen
        let k = blattVon; const frisch = () => (k = mappe.L.find(q => q.id === k.id) || k); // die Mappe kann inzwischen neu gelesen sein
        const e = h('.mw-stueck'), blatt_ = kachel(eintrag(k), k.R, () => zu(['auf', frisch()])), weg = () => { e.querySelector('.mw-frage')?.remove(); blatt_.inert = false; knoepfe.hidden = false; blatt_.focus({ preventScroll: true }); }, frage = (...kinder) => { blatt_.inert = true; knoepfe.hidden = true; const f = h('.mw-frage', { onkeydown: ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); weg(); } } }, kinder); e.append(f); f.querySelector('input,button')?.focus({ preventScroll: true }); };
        const taufen = () => { const f = h('input.feld', { type: 'text', maxlength: 40, value: k.R.name || '', 'aria-label': 'Neuer Name', spellcheck: 'false', onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); gut(); } } }), gut = () => { frisch(); const n = freierName(putzen({ name: f.value })?.name || k.R.name || ortsname(), k.id), war = alsText(k.R) === alsText(R); k.R = { ...k.R, name: n }; mappeSchreiben(); blatt_.querySelector('b').textContent = n; if (id() === k.id && war) setz({ ...R, name: n }, { mit: 'name', still: true }); siegelzeile(); weg(); }; frage(f, h('div', knopf('Gut so', { art: 'klein haupt', on: gut }), knopf('Doch nicht', { art: 'klein still', on: weg }))); f.select(); };
        const verbrennen = () => frage(h('p', 'Ins Feuer damit? Was brennt, kommt nicht wieder.'), h('div', knopf('Behalten', { art: 'klein', on: weg }), knopf('Verbrennen', { art: 'klein gefahr', on: () => { mappe.L = mappe.L.filter(q => q.id !== k.id); mappeSchreiben(); siegelzeile(); m.game.play?.('raze'); mal(); } })));
        const knoepfe = h('.mw-stueckknoepfe', h('button.knopf.bild.klein.still', { type: 'button', title: 'Umbenennen', 'aria-label': `${k.R.name} umbenennen`, onclick: taufen }, svg(icon('edit', { size: 24 }))), h('button.knopf.bild.klein.still', { type: 'button', title: 'Wegwerfen', 'aria-label': `${k.R.name} wegwerfen`, onclick: verbrennen }, svg(icon('trash', { size: 24 })))); if (k.id === id()) blatt_.setAttribute('aria-selected', 'true'); e.append(blatt_, knoepfe); return e;
      };
      const mal = () => { [...reiter.children].forEach((b, i) => b.setAttribute('aria-selected', i === ort_)); gitter.replaceChildren(...(ort_ ? KARTEN.filter(k => !k.eigen && k.gen).map(k => kachel(k, { size: k.size, players: k.platz }, () => zu(['vor', k]))) : mappe.L.length ? mappe.L.map(eigen) : [h('p.mw-leer', 'Hier liegt noch nichts. Was du mit „Ablegen“ sicherst, wartet hier auf dich.')])); gitter.scrollTop = 0; }; mal();
      return h('.tafel.mw-mappentafel', { 'aria-label': 'Kartenmappe' }, h('.tafel-kopf', h('h2', 'Kartenmappe'), schliess(zu)), reiter, gitter);
    });
    if (!w || zu) return; const [art, k] = w; if (art === 'auf') oeffne(k.R, k.id, `„${k.R.name}“ liegt auf dem Tisch. ${HIER}`); else oeffne(vorlage(k.gen, freierName(k.n)), null, `Eine Abschrift von „${k.n}“. Das Original bleibt heil.`);
  }
  async function neuesBlatt() {
    const hand = R.ops.some(q => !q.f), wahlknopf = (zu, b, t, d, wert, aus) => h('button.fach.mw-neu', { type: 'button', disabled: aus, onclick: () => zu(wert) }, symbol(b), h('span', h('b', t), h('small', d))), w = await m.schau(zu => h('.tafel.mw-neutafel', { 'aria-label': 'Neues Blatt' }, h('.tafel-kopf', h('h2', 'Neues Blatt'), schliess(zu)), wahlknopf(zu, 'ridge', 'Fremdes Land', 'Landschaft und Saat werden neu gewürfelt. Größe und Burgen bleiben.', 'fremd'), wahlknopf(zu, 'clear', 'Nur die Handarbeit fort', hand ? 'Alles Gemalte und Gesetzte verschwindet, das Land darunter bleibt.' : 'Hier hat noch niemand Hand angelegt.', 'hand', !hand), wahlknopf(zu, 'GRASS', 'Leere Wiese', 'Flach, friedlich, langweilig. Den Rest machst du.', 'leer'), h('p.leise', HIER)));
    if (!w || zu) return; const { size, players, season } = R; if (w === 'hand') { const { fest, only, ...Q } = R; oeffne(putzen({ ...Q, ...(only ? { only } : {}), sites: only ? 0 : 3, camps: only ? 0 : 1, ops: [] }), undefined, 'Sauber abgeschabt. ' + HIER); } else oeffne(w === 'leer' ? neuland({ template: 'flach', size, players, season, only: 1, sites: 0, camps: 0, wild: 0.5, woods: 0.4, drop: ['rivers', 'ridges', 'hills', 'lakes', 'isles', 'plats', 'brooks', 'coast'] }) : neuland({ size, players, season }), null, w === 'leer' ? 'Viel Gras, wenig Ausreden.' : `Ein neues Land. ${HIER}`);
  }
  const kopiere = async (t, f) => { try { await navigator.clipboard.writeText(t); return true; } catch { f?.focus(); f?.select(); try { return document.execCommand('copy'); } catch { return false; } } };
  async function post() {
    const t = alsText(R), w = await m.schau(zu => {
      const raus_ = h('textarea.feld.mw-text', { readonly: true, spellcheck: 'false', 'aria-label': 'Kartentext', onfocus: () => raus_.select() }, t), kk = knopf('Text kopieren', { art: 'haupt', on: async () => { const ok = await kopiere(t, raus_); kk.textContent = ok ? 'Liegt in der Zwischenablage' : 'Bitte von Hand kopieren'; setTimeout(() => { kk.textContent = 'Text kopieren'; }, 2400); }, 'data-erst': true });
      const rein = h('textarea.feld.mw-text', { spellcheck: 'false', placeholder: 'MK1:…, MK2:… oder MK3:…', 'aria-label': 'Kartentext einfügen', oninput: () => pruef() }), schau = h('.mw-vorschau'), los = knopf('Auf den Tisch damit', { aus: true, on: () => a && zu(a) }); let a = null, bild_ = null;
      const pruef = () => { const r = ausText(rein.value); a = r.R || null; los.disabled = !a; if (!a) { schau.replaceChildren(h('p', { class: r.fehler ? 'arg' : '' }, r.fehler || 'Hier hinein, was dir jemand geschickt hat. Ist es eine Karte, erscheint sie.')); return; } const k = eintrag({ id: 'post', R: a }); if (bild_) bild_.setz(k, true); else bild_ = bildchen(k, { size: 256, eilig: true }); schau.replaceChildren(bild_, h('div', h('b', k.n), h('small', [k.wo, angabe(a), JAHR[a.season]].filter(Boolean).join(', ')))); }; pruef();
      return h('.tafel.mw-post', { 'aria-label': 'Verschicken' }, h('.tafel-kopf', h('h2', 'Kartenpost'), schliess(zu)), h('.mw-postleib', h('section', h('h3', 'Diese Karte verschicken'), h('p', `„${R.name || 'Ohne Namen'}“ passt in ${zahl(t.length)} Zeichen. In einen Brief damit, der Rest wächst beim Empfänger nach.`), raus_, kk), h('section', h('h3', 'Karte bekommen?'), rein, schau, los)));
    }); if (w && !zu) oeffne(w, null, `Post! „${w.name || 'Ohne Namen'}“ liegt auf dem Tisch. ${HIER}`);
  }

  // ---------- Hinein ins Land ----------
  let unterwegs = false; async function spielen(art) {
    if (unterwegs) return; unterwegs = true; try {
      if (stand?.R !== R) { sage('Die Tinte trocknet noch. Gleich geht es los.'); for (let i = 0; i < 600 && !zu && stand?.R !== R && kaputt !== R; i++) await new Promise(ok => setTimeout(ok, 100)); if (zu || m.seite?.el !== el || stand?.R !== R) return; }
      if (M.length && !(await m.frage({ titel: 'Trotzdem hinein?', text: `${M[0].txt} ${M.length > 1 ? `Und ${M.length > 2 ? `${zahl(M.length - 1)} weitere Mängel` : 'noch ein Mangel'} dazu.` : ''} Spielen lässt sich das, bequem wird es nicht.`, knoepfe: [[true, 'Wird schon gehen', 'haupt'], [null, 'Lieber nachbessern']] }))) return; if (zu) return;
      if (art === 'probe') {
        // Unabhängig von der Mappe und vom letzten Bauauftrag. Die Werkstatt behält den Tisch im Speicher.
        const plaetze = [{ art: 'ich', team: 0 }];
        einkleiden(plaetze);
        const setup = gefechtSetup({ plaetze, start: 'rich', rang: true }, eintrag({ id: null, R }), 'bauen');
        const b = T.blick;
        await m.beginne({ ...setup, werkprobe: true });
        // In der Gesamtansicht bei der Burg beginnen, nach dem Heranzoomen am betrachteten Fleck.
        if (m.game.setup?.werkprobe && b?.z >= 1.8) m.game.focus(b.x * R.size, b.y * R.size, { dist: kl(R.size / b.z * 0.75, 16, 55), secs: 0 });
        return;
      }
      if (!(await ablegen())) return;
      merken('mk.' + art, { ...(lesen('mk.' + art) || {}), karte: id() }); m.open(art);
    } finally { unterwegs = false; }
  }

  // ---------- Tasten, Maus und Trackpad ----------
  const aktiv = () => !zu && m.seite?.el === el && !m.dialog, inText = e => !!e.target.matches?.('input[type=text],input:not([type]),textarea');
  function tasten(e) { // true: erledigt
    const k = e.key, K = k.toLowerCase(), hand = document.activeElement === oben; if (e.altKey || !aktiv()) return false; if (e.metaKey || e.ctrlKey) { if (K === 's') { if (!e.repeat) ablegen(); return true; } if (inText(e) || !'zy'.includes(K)) return false; blaettere(K === 'y' || e.shiftKey ? 1 : -1); return true; } if (inText(e)) return false;
    if (k === ' ') { if (!maus && !hand) return false; if (!leerfest) { leerfest = true; zeiger(); male(2); } return true; } if (/^[1-8]$/.test(k)) { const L = Object.keys(WZ).filter(i => WZ[i].g === k - 1); nimm(L[(L.indexOf(T.wz) + 1) % L.length]); m.game.play?.('select'); return true; }
    if (K === 'g' || K === 'r') { nimm(K === 'g' ? 'hand' : 'weg'); m.game.play?.('select'); return true; } if ('qwas'.includes(K)) { drehe(K === 'q' || K === 'w' ? 0 : 1, K === 'q' || K === 'a' ? -1 : 1); return true; } if (K === 'z' || K === 'y') { blaettere(K === 'z' ? -1 : 1); return true; }
    if (k === '+' || k === '=' || k === '-') { zoom(k === '-' ? 0.7 : 1.43, maus?.px, maus?.py); return true; } if (k === '0') { ganz(); return true; } if (k === 'Delete' || k === 'Backspace') { if (gewaehlt) schabe(null, { q: gewaehlt, L: [gewaehlt] }); else if (maus) schabe(maus); return true; }
    if (k.startsWith('Arrow') && hand && T.blick.z > 1.02) { const d = 5 * rem; schwenk(k === 'ArrowLeft' ? d : k === 'ArrowRight' ? -d : 0, k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0); return true; } return false;
  }
  const zurueck = () => { if (zug) { zugAb(); return true; } if (gewaehlt) { gewaehlt = null; zettel(); male(2); return true; } return false; };
  const lauscher = [[window, 'keydown', e => { if (!e.defaultPrevented && tasten(e)) { e.preventDefault(); e.stopPropagation(); } }, true], [window, 'keyup', e => { if (e.key === ' ' && leerfest) { leerfest = false; e.preventDefault(); zeiger(); male(2); } }, true], [window, 'blur', () => { leerfest = false; }], [document, 'paste', e => { if (!aktiv() || inText(e)) return; const a = ausText(e.clipboardData?.getData('text/plain') || ''); if (a.R) { e.preventDefault(); oeffne(a.R, null, `Post! „${a.R.name || 'Ohne Namen'}“ liegt auf dem Tisch. ${HIER}`); } else if (a.fehler) sage(a.fehler, 1); }], [document, 'copy', e => { if (!aktiv() || inText(e)) return; e.clipboardData.setData('text/plain', alsText(R)); e.preventDefault(); sage('Kartentext kopiert. Einfach in einen Brief einfügen.'); }]];
  for (const [o, was, f, frueh] of lauscher) o.addEventListener(was, f, !!frueh);
  const auf = (was, f, o) => oben.addEventListener(was, f, o); auf('contextmenu', e => e.preventDefault());
  auf('pointerdown', e => { const p = maus = ort(e); if (e.button === 2 || (MAC && e.button === 0 && e.ctrlKey)) { if (zug) zugAb(); else schabe(p); return; } if (zug || e.button > 1) return; if (e.button === 1) e.preventDefault(); try { oben.setPointerCapture(e.pointerId); } catch { /* künstliche Ereignisse */ } if (e.button === 1 || leerfest) zug = { art: 'blatt', px: p.px, py: p.py, weit: 9 }; else zugAn(p); zeiger(); male(); });
  auf('pointermove', e => { maus = ort(e); const L = zug && e.getCoalescedEvents?.(); if (zug) for (const c of L?.length ? L : [e]) zugWeiter(ort(c)); zeiger(); male(zug?.art === 'schieb' ? 3 : 2); }); auf('pointerup', e => { if (!zug || e.button > 1) return; maus = ort(e); zugEnde(maus); zeiger(); male(); }); auf('lostpointercapture', () => { if (zug) { zugAb(); zeiger(); } }); auf('pointerleave', () => { if (!zug) { maus = null; male(2); } });
  let padbis = 0, weite = 1; feld.addEventListener('wheel', e => { // Trackpad: zwei Finger schieben, Aufziehen vergrößert. Mausrad vergrößert
    e.preventDefault(); if (zug && zug.art !== 'blatt') return; const p = ort(e), k = e.deltaMode === 1 ? 30 : 1, dx = e.deltaX * k, dy = e.deltaY * k, t = performance.now(), art = m.game.settings?.pad; if (e.ctrlKey) zoom(Math.exp(-kl(dy * 0.0125, -0.4, 0.4)), p.px, p.py);
    else if (art === 'pad' || (art !== 'mouse' && (t < padbis || (e.deltaMode === 0 && (e.deltaX !== 0 || (e.wheelDeltaY !== undefined ? e.wheelDeltaY === -3 * e.deltaY && abs(e.wheelDeltaY) % 120 !== 0 : abs(e.deltaY) < 40)))))) { padbis = t + 350; schwenk(-dx, -dy); } else zoom(Math.exp(-kl(dy * 0.0022, -0.5, 0.5)), p.px, p.py); maus = ort(e); zeiger();
  }, { passive: false }); for (const was of ['gesturestart', 'gesturechange', 'gestureend']) feld.addEventListener(was, e => { e.preventDefault(); if (was === 'gesturestart') weite = 1; else if (e.scale) { const r = oben.getBoundingClientRect(); zoom(e.scale / weite, e.clientX - r.left, e.clientY - r.top); weite = e.scale; } });

  // ---------- Zusammensetzen ----------
  const kp = knopf('Probespiel', { art: 'gross', titel: 'Frei bauen, ohne die Karte abzulegen. Esc öffnet die Rast. Von dort geht es zurück zum Entwurf.', on: () => spielen('probe') });
  const kb = knopf('Darauf bauen', { art: 'gross', on: () => spielen('bauen') }), kf = knopf('Darauf fechten', { art: 'haupt gross', on: () => spielen('gefecht') }), bk = (t, b, on) => knopf(t, { bild: svg(icon(b, { size: 26 })), on }), ka = bk('Ablegen', 'save', () => ablegen());
  const el = rahmen(m, { titel: 'Kartenwerkstatt', unter: 'Berge versetzen im Sitzen', rechts: [bk('Neues Blatt', 'map', neuesBlatt), bk('Mappe', 'load', mappeAuf), bk('Verschicken', 'order', post), ka], tasten: [['1 – 8', 'Werkzeug'], ['Q W', 'Größe'], ['A S', 'Stärke / Drehung'], ['Leertaste', 'Blatt schieben'], ['Rechtsklick', 'radieren'], ['Z Y', 'zurück, vor']], knoepfe: [kp, kb, kf], leib: [h('.mw-links', kiste, zettelblatt), h('.mw-mitte', feld, leistenbrett), bogen] }); el.classList.add('mw');
  const augen = new ResizeObserver(mass); augen.observe(feld); if (args.karte) { const k = mappe.L.find(k => k.id === args.karte), v = !k && KARTEN.find(k => k.id === args.karte); if (k && k.id !== id()) oeffne(k.R, k.id); else if (v?.gen) oeffne(vorlage(v.gen, freierName(v.n)), null); }
  if (stand) M = maengel(stand, stand.R); nimm(T.wz); stelle(); land(); tafel(); leiste(); siegelzeile();
  const probe = { get R() { return R; }, get stand() { return stand; }, get maengel() { return M; }, get gewaehlt() { return gewaehlt; }, get zeichen() { return Z; }, get ruht() { return ruhig_(); }, get T() { return T; }, nimm, oeffne, ablegen, zoom, ort: (x, z) => { const r = oben.getBoundingClientRect(), f = r.width / W; return [r.left + (B.x + x * B.s) * f, r.top + (B.y + z * B.s) * f]; }, blick: (z, x, y) => { T.blick = { z, x: x / N(), y: y / N() }; richte(); feiner(); } }; // für Prüfungen
  return { el, probe, merkzettel: () => ({}), fertig, taste: tasten, zurueck, fokus: () => oben, raus: () => { zugAb(); zu = true; augen.disconnect(); for (const [o, was, f, frueh] of lauscher) o.removeEventListener(was, f, !!frueh); for (const t of [frist, feinfrist, sicherfrist, redefrist]) clearTimeout(t); entwurf(); vorn.ende(); hinten.ende(); nachstempeln = () => {}; } };
}
export const werkstatt = { mache: seite };
