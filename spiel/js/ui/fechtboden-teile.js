// Gemeinsame Bauteile des Fechtbodens: Tuschezeichnung, Rangzeichen, Truppenzeile, Rang- und Schulwahl, Schulkarte, Musterrolle, Siegel der Meisterin.
// Aussehen: css/fechtboden.css, Entwurf: docs/FECHTBODEN-OBERFLAECHE.md. Alle Zahlen kommen aus js/data, hier wird nichts erfunden.
import { h, knopf, wahl, zeichen, zahl } from './menu-kit.js';
import { grund, siegel, TAU } from './menu-malen.js';
import { ic } from './hud-core.js';
import { strichbild, rangbild } from './fechtboden-zeichen.js';
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { GRADES, SCHOOLS, school, effects } from '../data/drill.js';
import { FREI } from '../data/fechtboden-frei.js';
import { rangsatz } from '../data/drill-texte.js';
import { teamHex } from '../data/teams.js';
import { figur } from './fechtboden-zeichner.js';

// ---------- Truppen ----------
export const GRUPPEN = { nah: ['Nahkampf', ['militia', 'spearman', 'pikeman', 'halberdier', 'maceman', 'swordsman', 'lightcav', 'knight', 'monk', 'axeman', 'climber']], fern: ['Fernkampf', ['archer', 'xbowman', 'pavisier', 'ranger', 'javelin', 'firebug']], bei: ['Beistand', ['banner', 'medic']], hand: ['Handwerk', ['ladder', 'engineer', 'sapper']] };
export const REIHE = Object.values(GRUPPEN).flatMap(g => g[1]);
const HAUS = { barracks: 'aus der Kaserne', merc: 'aus dem Söldnerlager', siegeyard: 'aus dem Blidenhaus', abbey: 'aus dem Kloster' };
export const herkunft = t => HAUS[Object.keys(HAUS).find(b => BLD[b].recruit.includes(t))] || '';
export const nenn = (t, n = 1) => (n === 1 ? UNITS[t].n : UNITS[t].pl || UNITS[t].n); // „Schwertknecht“, ab zwei „Schwertknechte“
export const viele = (t, n) => `${zahl(n)} ${nenn(t, n)}`;
export const schulname = (t, s) => school(t, s)?.n || 'ohne Schule';
export const RANGE = ['Neulinge', 'Erprobte', 'Veteranen', 'Meister']; // Mehrzahl der Raenge

// ---------- Tusche: Zeichnungen entstehen nach und nach, hoechstens ein paar Millisekunden je Bild ----------
const tinte = new Map(), wartend = []; let laeuft = false;
const uhr = () => performance.now();
// Was gerade zu sehen ist, kommt zuerst dran: Wer schnell durch die Truppen blaettert, wartet nicht auf die uebersprungenen
function arbeite() { const t = uhr(); while (wartend.length && uhr() - t < 5) wartend.splice(Math.max(0, wartend.findIndex(q => q.e.isConnected)), 1)[0].f(); if (wartend.length) requestAnimationFrame(arbeite); else laeuft = false; }
const spaeter = (e, f) => { wartend.push({ e, f }); if (!laeuft) { laeuft = true; requestAnimationFrame(arbeite); } };
export function tuscheText(t, s, anim, u, o = {}) { if (typeof o.farbe === 'number') o = { ...o, farbe: teamHex(o.farbe) }; const k = [t, s, anim, Math.round(u * 1000), o.w, o.h, o.farbe, o.blick, o.ausschnitt, o.boden].join('|'); let q = tinte.get(k); if (q === undefined) { if (tinte.size > 600) tinte.clear(); try { q = figur(t, s, anim, u, o); } catch (e) { console.error('[fechtboden] Zeichnung', t, s, anim, e); q = ''; } tinte.set(k, q); } return q; }
// Element mit einer Haltung als Tuschezeichnung. o: { w, h, farbe, blick, ausschnitt }, .setz(t, s, anim, u) zeichnet neu
export function tusche(t, s, anim, u, o = {}) { const e = h('span.fb-tusche', { 'aria-hidden': 'true' }); let soll = ''; e.setz = (a, b, c, d) => { const k = [a, b, c, d].join('|'); if (k === soll) return; soll = k; spaeter(e, () => { if (soll === k) e.innerHTML = tuscheText(a, b, c, d, o); }); }; if (t) e.setz(t, s, anim, u); return e; }

// ---------- Kamera, Wiedergabe und Rang ----------
export const strich = (k, g = 1.1) => h('span.fb-st', { 'aria-hidden': 'true', html: strichbild(k, g) });
export const rangzeichen = (gr, g = 1) => h('span.fb-rg', { 'aria-hidden': 'true', html: rangbild(gr, g) });
const pz = f => `${Math.round(Math.abs(f - 1) * 100)} %`;
export const rangwort = gr => { const G = GRADES[gr]; return G.atk === 1 ? 'noch ohne Zuschlag' : `+${pz(G.atk)} Schaden, −${pz(G.def)} erlittener Schaden`; };
export const rangwahl = (gr, on, o = {}) => wahl(GRADES.map((G, i) => [i, rangzeichen(i), `${G.n}: ${rangsatz(i)} (${rangwort(i)})`]), gr, on, { name: o.name || 'Rang', art: 'fb-raenge' });
export const schulwahl = (t, s, on, o = {}) => (SCHOOLS[t] ? wahl([[0, 'Ohne', 'ohne Kampfschule'], ...SCHOOLS[t].map((S, i) => [i + 1, S.n, S.d])], s, on, { name: o.name || 'Kampfschule', art: 'fb-schulen' }) : null);

// ---------- Truppenzeile ----------
// o: { klein, menge, on, vor, nach, sub }: on oeffnet die Musterrolle, vor/nach blaettern
export function truppenzeile(t, o = {}) {
  const k = h('button.fb-tk', { type: 'button', onclick: o.on, title: 'Andere Truppe wählen', 'data-ton': 'page' }, h('span.fach', { html: ic(t, o.klein ? 32 : 40) }, o.menge ? h('span.marke', zahl(o.menge)) : null), h('span', h(o.klein ? 'h3' : 'h2', { class: nenn(t).length > 13 ? 'lang' : '' }, nenn(t)), h('small', o.sub ?? herkunft(t))));
  return h('.fb-truppe', { class: o.klein ? 'klein' : '' }, k, o.vor ? h('span.fb-pfeile', h('button.knopf.still.bild.klein', { type: 'button', onclick: o.vor, title: 'vorige Truppe (A)', tabindex: -1 }, zeichen('links', 1)), h('button.knopf.still.bild.klein', { type: 'button', onclick: o.nach, title: 'nächste Truppe (D)', tabindex: -1 }, zeichen('rechts', 1))) : h('span.fb-pfeile', zeichen('rechts', 0.9)));
}

// ---------- Schulkarte ----------
export const wirkungen = (t, s) => h('ul.fb-wirk', effects(t, s).map(q => h('li', { class: q.gut ? 'plus' : 'minus' }, h('i', q.gut ? '+' : '−'), h('span', q.t), h('span.zahl', q.v))));
export const artmarke = S => h('span.fb-art', { class: S.art === 'wild' ? 'wild' : '' }, S.art === 'wild' ? 'stürmisch' : 'ruhig');
const TEMPO = v => (v < 1.5 ? 'langsam' : v < 2.1 ? 'mittel' : v < 3 ? 'schnell' : 'sehr schnell');
const einfach = t => { const d = UNITS[t]; return h('ul.fb-wirk', [['Lebenskraft', zahl(d.hp)], [d.rng ? 'Schaden je Schuss' : 'Schaden je Hieb', zahl(d.rng ? d.rdmg : d.dmg)], ['Tempo', TEMPO(d.spd)]].map(([a, b]) => h('li.schlicht', h('i'), h('span', a), h('span.zahl', b)))); };
export function schulkarte(t, s, gr, { farbe, lehre } = {}) {
  const S = school(t, s), schulen = !!SCHOOLS[t], bild = h('span.fb-bild', tusche(t, s, 'guard', 0.25, { w: 72, h: 88, farbe }));
  if (!S) return h('.fb-karte', h('.fb-kkopf', bild, h('div', h('b', schulen ? 'Ohne Schule' : nenn(t)), h('p', schulen ? 'Kämpft, wie es in der Kaserne gelehrt wird: ordentlich, ohne Handschrift.' : UNITS[t].d))), schulen && einfach(t), (!schulen || FREI.partie) && h('p.fb-kfuss', schulen ? 'Eine Schule lernt, wer mindestens erprobt ist.' : 'Handwerker lernen keine Kampfschule. Sie haben zu tun.'));
  return h('.fb-karte', h('.fb-kkopf', bild, h('div', h('b', S.n), ' ', artmarke(S), h('p', S.d))), wirkungen(t, s), h('.fb-meister', h('b', `Meisterstück: ${S.feat.n}`), h('span', S.feat.d, S.feat.immer ? ' (wirkt ständig)' : ''), gr < 3 && h('small', 'ab Rang Meister')), lehre || null);
}

// ---------- Musterrolle: Truppe waehlen, ohne dass sich etwas vor die Figur legt ----------
// o: { t, on(t), zurueck, wort, sperre(t) → '' | Grund, menge(t), vorschau(t) }
export function muster(o) {
  const alle = [], zeile = t => { const grund = o.sperre?.(t) || '', n = o.menge?.(t) || 0, e = h('button.fb-wer', { type: 'button', role: 'option', 'aria-selected': t === o.t, 'aria-disabled': !!grund || null, title: grund || UNITS[t].d, 'data-t': t, onclick: () => (grund ? null : o.on(t)), onfocus: () => !grund && o.vorschau?.(t), onpointerenter: ev => ev.pointerType === 'mouse' && !grund && o.vorschau?.(t) }, h('span.fb-wb', { html: ic(t, 28) }, n ? h('span.marke', zahl(n)) : null), h('span', nenn(t))); alle.push(e); return e; };
  const block = k => [h('.unterzeile', GRUPPEN[k][0]), ...GRUPPEN[k][1].map(zeile)];
  return [h('h2', 'Musterrolle'), h('.fb-muster', { role: 'listbox', 'aria-label': 'Truppen' }, h('div', block('nah')), h('div', block('fern'), block('bei'), block('hand'))), h('.fb-fussknopf', knopf(o.wort || 'Zurück zur Karte', { art: 'still klein', on: o.zurueck }))];
}

// ---------- Siegel der Fechtmeisterin: Buckler, dahinter schraeg das Schwert ----------
export function buckler(g, b, farbe) {
  const r = b * 0.27; g.save(); g.fillStyle = g.strokeStyle = farbe; g.save(); g.beginPath(); g.rect(-b, -b, b * 2, b * 2); g.arc(0, 0, r * 1.2, 0, TAU, true); g.clip(); g.rotate(-0.78);
  g.beginPath(); g.moveTo(-b * 0.045, b * 0.34); g.lineTo(-b * 0.045, -b * 0.46); g.lineTo(0, -b * 0.58); g.lineTo(b * 0.045, -b * 0.46); g.lineTo(b * 0.045, b * 0.34); g.closePath(); g.fill(); g.fillRect(-b * 0.16, b * 0.33, b * 0.32, b * 0.065); g.fillRect(-b * 0.03, b * 0.38, b * 0.06, b * 0.14); g.beginPath(); g.arc(0, b * 0.54, b * 0.06, 0, TAU); g.fill(); g.restore();
  g.lineWidth = b * 0.075; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.36, 0, TAU); g.fill(); g.restore();
}
export const meistersiegel = () => grund(h('span.fb-siegel', { 'aria-hidden': 'true' }), (g, w, H) => siegel(g, w / 2, H / 2, Math.min(w, H) / 2 - 2, { seed: 5, bild: buckler }));

// ---------- Kleinteile ----------
// Schrittzaehler: − 12 +. Gehalten zaehlt er weiter, mit Umschalt in Fuenferschritten
export function zaehler(v, on, { min = 1, max = 60, name = 'Zahl' } = {}) {
  let uhrwerk = 0; const b = h('b.zahl'), geh = (d, gross) => { const n = Math.max(min, Math.min(max, v + d * (gross ? 5 : 1))); if (n === v) return; v = n; mal(); on?.(v); }, stopp = () => { clearTimeout(uhrwerk); uhrwerk = 0; };
  const K = (z, d) => h('button.knopf.bild.klein', { type: 'button', tabindex: -1, 'aria-hidden': 'true', onpointerdown: e => { if (e.button) return; const g = e.shiftKey; geh(d, g); const los = () => { geh(d, g); uhrwerk = setTimeout(los, 60); }; uhrwerk = setTimeout(los, 400); }, onpointerup: stopp, onpointerleave: stopp, onpointercancel: stopp }, strich(z, 0.9));
  const e = h('.fb-zahl', { role: 'spinbutton', tabindex: 0, 'aria-label': name, 'aria-valuemin': min, 'aria-valuemax': max }, K('minus', -1), b, K('plus', 1)), mal = () => { b.textContent = String(v); e.setAttribute('aria-valuenow', v); };
  e.addEventListener('keydown', ev => { const d = ev.key === 'ArrowRight' || ev.key === 'ArrowUp' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 0; if (!d || e.getAttribute('aria-disabled') === 'true') return; geh(d, ev.shiftKey); ev.preventDefault(); ev.stopPropagation(); }); e.addEventListener('wheel', ev => { if (e.getAttribute('aria-disabled') === 'true') return; ev.preventDefault(); if (Math.abs(ev.deltaY) > 3) geh(ev.deltaY < 0 ? 1 : -1, ev.shiftKey); }, { passive: false });
  e.setz = n => { v = n; mal(); }; e.sperr = ja => { e.setAttribute('aria-disabled', !!ja); e.tabIndex = ja ? -1 : 0; for (const q of e.querySelectorAll('button')) q.disabled = !!ja; if (ja) stopp(); }; mal(); return e;
}
export const balken = (w, art = '', titel) => { const e = h('span.balken', { class: art, title: titel, style: { '--w': w } }, h('i')); e.setz = v => e.style.setProperty('--w', v.toFixed(4)); return e; };
export const komma = (v, n = 2) => v.toFixed(n).replace('.', ',');
export const minuten = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// Zwei Tuschelinien uebereinander: Verlauf eines Kampfes. punkte: { a: [[t, 0..1]…], b: […] }, tote: [{ seite, t, w }]
export function linien({ a, b }, tote = [], tmax = 30) {
  const X = t => (t / tmax * 400).toFixed(1), Y = v => (48 - v * 43).toFixed(1), L = P => P.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t)} ${Y(v)}`).join(''), K = tote.map(q => { const x = +X(q.t), y = +Y(q.w); return `<path d="M${x - 2.2} ${y - 2.6}l4.4 5.2M${x + 2.2} ${y - 2.6}l-4.4 5.2" stroke="${q.seite === 'a' ? 'var(--lasur-dunkel)' : 'var(--zinnober-dunkel)'}" stroke-width="1.3"/>`; }).join('');
  return `<svg viewBox="0 0 400 52" preserveAspectRatio="none" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><g style="vector-effect:non-scaling-stroke"><path d="${L(a)}" stroke="var(--lasur-dunkel)" vector-effect="non-scaling-stroke"/><path d="${L(b)}" stroke="var(--zinnober-dunkel)" vector-effect="non-scaling-stroke"/></g>${K}</svg>`;
}
