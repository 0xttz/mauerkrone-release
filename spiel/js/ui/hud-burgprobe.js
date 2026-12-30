// Burgprobe: ein Siegel neben der Minikarte sagt, ob der Mauerring dicht ist, und führt zur Lücke. Im freien Bauen hängt daneben ein Horn: Damit bestellt man sich einen Angriff und bekommt danach ein Blatt mit der Auswertung.
//   const bp = new Burgprobe(hud)   Teil der Oberfläche wie die anderen: neu() bei Partiebeginn, tick() zweimal je Sekunde, el = Leiste mit Siegel und Horn
// Gerechnet wird in js/sim/dicht.js (rein lesend, höchstens einmal je Sekunde und nur nach Umbauten) und js/sim/besuch.js (Drehbuch des Besuchs). Marken im Gelände laufen über stage.over.ping, die Kamera über game.focus
import { h, I, txt, cls, att, sty, zeig, kopf, zeile, fuss, eigen, wahl, z0, kl } from './hud-core.js';
import { F, T, N, S, ic } from './art/pinsel.js';
import { C } from './art/siegel.js';
import { WIMPEL } from './verbandsbilder.js';
import { ringCheck, bestand } from '../sim/dicht.js';
import { uebrig } from '../sim/besuch.js';
import { BESUCH, GROESSEN, RUF, FRIST, MEHR, MEHRMAX, HALTEN, aufgebot, koepfe, groesser } from '../data/besuch.js';
import { UNITS } from '../data/units.js';
import { BLD, WALLS } from '../data/buildings.js';

if (typeof document !== 'undefined' && !document.querySelector('link[href$="burgprobe.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: new URL('../../css/burgprobe.css', import.meta.url).href }));
eigen({
  horn: ic(
    S('M8.2 12.5C10 2.2 18.3 1.8 23.2 10.1', C.holz, 1.8),
    N('M8 11Q12 1.5 18.5 5.3', C.holzH, .85),
    F('M2.5 10.8L5.5 9.2C11 18.5 18.9 18.5 20.1 10.9L29.7 8.3C30.4 18.3 25.2 26 17.8 26C9.2 26 4.1 18.6 2.5 10.8Z', C.perg),
    T('M5 16C10 22.2 23 25.4 26.8 9.8L29.7 8.3C29 32 10 29.8 5 16Z', C.pergDD),
    N('M6.3 14.5Q16 24 22.2 14M13.5 19.8Q18 20.9 20.8 18', C.weiss, 1.2),
    F('M9 13Q7 14.5 6.4 19L9.2 22.1Q9.3 17.7 12.1 15.1ZM18 15Q20.3 20.1 18.8 26L22.5 25Q24.3 18.9 21 11.6Z', C.gold),
    N('M8 18.8L9.8 14.8M20 15.6Q22 19 21.3 22.1', C.goldH, 1.32),
    F('M19.2 11Q18.8 8.1 24.7 6.7C31.5 5 32.2 10.4 25.7 12.4Q20 14.1 19.2 11Z', C.gold),
    T('M20.9 10.7C21.5 8.4 29.5 6.6 28.5 9.1C28 10.9 21 12.7 20.9 10.7Z', C.holzD),
    N('M21 8.6Q24 6.7 27.1 7', C.goldH, .95), S('M2.8 10.9L6.1 9.3', C.goldH, 2),
  ),
  'bp:banner': WIMPEL, // „banner“ gehört dem Bannerträger im Truppenbild.
});

// ---------- Himmelsrichtungen: Norden ist oben auf der Karte ----------
const WIND = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'], WIND16 = ['Norden', 'Nordnordosten', 'Nordosten', 'Ostnordosten', 'Osten', 'Ostsüdosten', 'Südosten', 'Südsüdosten', 'Süden', 'Südsüdwesten', 'Südwesten', 'Westsüdwesten', 'Westen', 'Westnordwesten', 'Nordwesten', 'Nordnordwesten'];
const winkel = (dx, dz) => (Math.atan2(dx, -dz) + 2 * Math.PI) % (2 * Math.PI); // 0 = Norden, im Uhrzeigersinn
export const himmel = (dx, dz, L = WIND) => L[Math.round(winkel(dx, dz) / (2 * Math.PI) * L.length) % L.length];
const uhr = t => { const s = Math.max(0, Math.ceil(t / 10)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; }, stueck = (n, eins, viele) => (n === 1 ? eins : `${z0(n)} ${viele}`), jetzt = () => performance.now();

// ---------- Worte ----------
const W = {
  zu: ['Der Ring ist zu. Ab jetzt muss man klopfen.', 'Rundum Mauer. Der Wind muss jetzt außen herum.', 'Geschlossen. Wer hereinwill, braucht eine Leiter oder gute Manieren.', 'Der letzte Stein sitzt. Die Burg hat jetzt ein Drinnen und ein Draußen.'],
  geflickt: ['Geflickt. Der Ring ist wieder zu.', 'Wieder zu. Der Mörtel ist noch feucht, aber das weiß draußen keiner.', 'Der Ring hält wieder. Man sieht die Naht nur, wenn man danach sucht.'],
  bresche: [r => `Bresche im ${r}: Der Ring ist auf. Geklopft haben sie nicht.`, r => `Im ${r} ist der Ring auf. Das bleibt draußen nicht lange geheim.`, r => `Im ${r} hält der Ring nicht mehr. Da zieht es jetzt.`],
  offen: [r => `Im ${r} ist der Ring wieder offen. Das warst du selbst.`, r => `Offen im ${r}. Wer umbaut, lebt gefährlich.`, r => `Im ${r} klafft wieder eine Lücke. Absicht, nehme ich an.`],
  breit: [[1, ['Für einen schlanken Feind reicht das.', 'Da passt nur einer durch, aber der kennt die anderen.']], [3, ['Breit genug für zwei, die sich nichts zu sagen haben.', 'Da kommt man hindurch, ohne den Bauch einzuziehen.']], [9, ['Da passt ein Ochsengespann durch, samt Ochsen.', 'Für eine Tür zu breit, für ein Tor zu billig.']], [1e9, ['Das ist keine Lücke mehr, das ist eine Gegend.', 'Hier fehlt kein Stück, hier fehlt eine Seite.']]],
  heil: ['Rundum heil. Hier gibt es nichts zu sehen, und das ist das Schöne daran.', 'Kein Stein locker. Der Maurer darf heute früher heim.', 'Alles fest. Man könnte sich dagegenlehnen.'],
  tor: r => `Das Tor im ${r} ist aufgebrochen. Durch die Mauer muss hier keiner mehr.`,
  offenesTor: r => `Der Ring ist zu, aber das Tor im ${r} steht offen. So zählt er noch nicht als geschlossen.`,
  herr: ['Der Burgherr ist verwundet und zieht sich in die Hauptburg zurück. Den Hof müssen jetzt andere halten.', 'Der Burgherr hat genug gesehen und die Tür hinter sich zugemacht. Jetzt geht es um den Hof.', 'Verwundet, aber zu Fuß: Der Burgherr ist in der Hauptburg. Wer den Hof hat, hat bald auch ihn.'],
  hof: ['Sie halten den Hof. In einer halben Minute gehört ihnen die Burg.', 'Der Hof ist in ihrer Hand. Wer noch laufen kann, sollte in ihre Richtung laufen.', 'Im Hof sind sie in der Überzahl. Lange geht das nicht mehr gut.'],
  ruf: { gleich: ['Das Horn hat man bis ins Nachbartal gehört. Sie sind schon unterwegs.', 'Bestellt. Sie wohnen offenbar gleich um die Ecke.', 'Sie haben nur noch auf das Zeichen gewartet. Das sollte dir zu denken geben.'], spaeter: ['Bestellt. In zwei Minuten sind sie da, und sie sind pünktlich.', 'Der Bote ist fort. Zeit genug, um die Mauern zu bemannen.', 'Zwei Minuten. Wer jetzt noch Mörtel anrührt, sollte sich beeilen.'], ab: ['Abbestellt. Sie drehen um und murren leise.', 'Der Bote hat sie eingeholt. Heute also kein Besuch.', 'Abgesagt. Sie hatten sich schon die Stiefel geputzt.'], schluss: ['Das war der letzte von dieser Sorte. Danach ist Ruhe.'] },
  urteil: {
    sauber: ['Kein Kratzer. Sie haben draußen gewartet, bis keiner mehr da war, der warten konnte.', 'Die Mauer steht, die Leute stehen, nur der Besuch liegt.', 'So hält man Hof: Tor zu, Schützen hoch, fertig.'],
    schrammen: ['Der Putz hat gelitten, der Stolz nicht. So soll es sein.', 'Sie sind draußen geblieben. Aufräumen musst du trotzdem.', 'Es hat geknirscht, aber gehalten. Mörtel ist billiger als Reue.'],
    drin: ['Lange geblieben sind sie nicht. Aber sie kennen jetzt den Weg.', 'Die Mauer hat verhandelt, statt zu halten. Den Rest mussten die Leute erledigen.', 'Hinein kamen sie, hinaus nicht alle. Der Boden im Hof erzählt davon.'],
    feld: ['Den Burgherrn haben sie vor der Mauer erwischt. Die Mauer hat zugesehen.', 'Die Burg hielt, der Burgherr stand nur leider davor.', 'Hineingekommen ist keiner. Das war auch nicht nötig, der Burgherr kam ihnen entgegen.'],
    fern: ['Herein musste keiner. Die Hauptburg war ihnen von draußen gerade recht.', 'Geklopft haben sie nicht, nur geworfen. Es hat gereicht.', 'Die Mauer hat gehalten. An alles, was darüberfliegt, hat niemand gedacht.'],
    burg: ['Sie saßen schon auf deinem Stuhl. Aufgestanden sind sie nur, weil es eine Probe war.', 'Weil es eine Probe war, haben sie dir alles dagelassen, sogar die Schlüssel.', 'Genommen, besichtigt und zurückgegeben. Beim nächsten Mal behalten sie sie vielleicht.'],
  },
};
const GRUND = { zeit: ', dann wurde es ihnen zu lang', flucht: ', dann lief der Rest davon', fest: ', dann kamen sie nicht weiter' };
const TITEL = { sauber: 'Gehalten', schrammen: 'Gehalten, mit Schrammen', drin: 'Sie waren drin', burg: 'Die Burg war ihre' };
const HINEIN = { bresche: r => `durch die Bresche im ${r}`, leiter: r => `über die Mauer im ${r}`, tor: r => `durch das gefallene Tor im ${r}`, offen: r => `durch das offene Tor im ${r}`, luecke: r => `durch die Lücke im ${r}`, burg: () => 'keiner, der Burgherr war draußen', fern: () => 'keiner, nur ihre Steine' };

// ---------- Das Siegel ----------
// Wachs mit eingedrücktem Mauerring, Norden oben. Wo eine Lücke ist, fehlt auch im Siegel ein Stück. Farbe und Form sagen dasselbe: Honig und Zahl = offen, Grün und Turm = zu, Rot und Sprung = Bresche
const WACHS = {
  offen: ['#bf8023', '#734314', '#e9b955', '#fff0bd'], tor: ['#bf8023', '#734314', '#e9b955', '#fff0bd'],
  zu: ['#617940', '#344326', '#a8bb69', '#f9f0c4'], bresche: ['#ae3721', '#642417', '#ef7351', '#ffe8c9'],
};
const KLECKS = (() => { const R = [29.6, 30.6, 29.2, 30.9, 29.8, 28.8, 30.4, 31, 29.4, 30.2, 28.9, 30.7], P = R.map((r, i) => { const a = i / R.length * 2 * Math.PI; return [32 + r * Math.sin(a), 32 - r * Math.cos(a)]; }), m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = p => p.map(v => v.toFixed(1)).join(' '); let d = 'M' + f(m(P.at(-1), P[0])); P.forEach((p, i) => { d += `Q${f(p)} ${f(m(p, P[(i + 1) % P.length]))}`; }); return d + 'Z'; })();
const bogen = (a, b, r, R) => { const q = (w, s) => `${(32 + s * Math.sin(w)).toFixed(2)} ${(32 - s * Math.cos(w)).toFixed(2)}`; return `M${q(a, r)}L${q(a, R)}A${R} ${R} 0 0 1 ${q(b, R)}L${q(b, r)}A${r} ${r} 0 0 0 ${q(a, r)}Z`; };
// art: Zustand; L: [{ w: Winkel, b: halbe Breite }] fehlende Stücke; mitte: Zahl, 'turm' oder 'krone'; sprung: Riss im Wachs
export function siegelBild(art, L = [], mitte = 'turm', sprung = art === 'bresche') {
  const [g, d, l, w] = WACHS[art], n = 14, s = 2 * Math.PI / n, weg = k => { const a = (k + 0.5) * s; return L.some(q => { let e = Math.abs(a - q.w) % (2 * Math.PI); if (e > Math.PI) e = 2 * Math.PI - e; return e < Math.max(q.b, s * 0.51); }); }; let stein = '', schatten = '';
  for (let k = 0; k < n; k++) if (!weg(k)) { const p = bogen(k * s + 0.045, (k + 1) * s - 0.045, 17, k & 1 ? 23.2 : 25.4); stein += p; schatten += p; }
  const m = typeof mitte === 'number' ? `<text x="32" y="41" text-anchor="middle" class="bp-zahl${mitte > 9 ? ' eng' : ''}" fill="${d}" stroke="${d}" stroke-width="3" stroke-linejoin="round">${mitte}</text><text x="32" y="40.200" text-anchor="middle" class="bp-zahl${mitte > 9 ? ' eng' : ''}" fill="${w}">${mitte}</text>`
    : [[d, 1.1], [w, 0]].map(([f, y]) => `<path transform="translate(-3.200 ${y - 3.4}) scale(1.100)" fill="${f}" d="${mitte === 'krone' ? 'M22.7 38.7L21 25.6 27.4 30.5 32 22.9 36.6 30.5 43 25.6 41.3 38.7Q32 37.5 22.7 38.7ZM24 35.6Q32 34.6 40 35.6V34Q32 33.2 24 34Z' : 'M24 40L25.4 29.5 24 28.5V24H28.3V27H30.2V24H33.8V27H35.7V24H40V28.5L38.6 29.5 40 40H34.6V36.5Q34.6 34.1 32 32.7Q29.4 34.1 29.4 36.5V40ZM26.5 31H37.5V29.8H26.5Z'}"/>`).join('');
  return `<svg class="mk" viewBox="0 0 64 64" aria-hidden="true"><path d="${KLECKS}" fill="${g}" stroke="${d}" stroke-width="1.600"/><path d="${KLECKS}" fill="none" stroke="${l}" stroke-width="2" opacity=".55" transform="translate(32 32) scale(.93) translate(-32 -32)" stroke-dasharray="58 200" stroke-dashoffset="-128" stroke-linecap="round"/><circle cx="32" cy="32" r="27.8" fill="${d}" opacity=".55"/><circle cx="32" cy="32" r="28.4" fill="none" stroke="${l}" stroke-width="1.5" stroke-dasharray=".1 4.6" stroke-linecap="round"/><circle cx="32.500" cy="32.800" r="26.400" fill="${g}"/><path d="${schatten}" fill="${d}" transform="translate(.5 1.300)"/><path d="${stein}" fill="${w}" stroke="${d}" stroke-width=".65"/>${m}${sprung ? `<path d="M48.500 7L43.500 14.500L46.500 19.500L41 26M17.500 58L21.500 50.500L18.500 45.500" fill="none" stroke="${d}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"/>` : ''}</svg>`;
}
const DICHT = { zu: 1, tor: 1 }; // Zustände, in denen die Mauer ringsum steht
const LAGE = { sauber: ['zu', 'turm'], schrammen: ['zu', 'turm', true], drin: ['offen', 'turm'], burg: ['bresche', 'krone'] };

const BAUT = { wall: 1, undo: 1, raze: 1, build: 1, gate: 1, repair: 1, flick: 1 }; // Befehle, nach denen der Ring anders aussehen kann
const GEFALLEN = m => m.x !== undefined && (m.id === 'wallFell' || (m.id === 'lostBuilding' && BLD[m.a]?.top)); // Meldungen, nach denen ein Stück Ring fehlen kann

// ---------- Teil der Oberfläche ----------
export class Burgprobe {
  constructor(H) {
    this.H = H; this.r = null; this.sicht = ''; this.st = { k: 'diebe', gate: -1, in: FRIST, rep: 0 }; this.wort = 0; this.fall = []; this.ruhe = {}; this.sagte = {}; this.eben = null;
    this.wachs = h('span.bp-w'); this.kopfz = h('b'); this.fussz = h('small.zahl');
    this.siegel = h('button.bp-s', { ui: 'probe:siegel', hidden: true, click: () => this.zurLuecke(), on: { contextmenu: e => { e.preventDefault(); this.zurSchwaechsten(true); } }, tip: () => this.hinweis() }, this.wachs, h('span.bp-t', this.kopfz, this.fussz));
    this.zeit = h('span.marke.rot', { hidden: true }); this.horn = h('button.knopf.bild.klein.bp-h', { ui: 'probe:besuch', hidden: true, 'aria-label': 'Besuch bestellen', click: () => this.um(), tip: () => this.hornTip() }, I('horn', 20), this.zeit);
    this.el = h('.bp', { role: 'group', 'aria-label': 'Burgprobe', 'data-tipseite': 'oben' }, this.siegel, this.horn); this.blatt = h('section.bp-blatt.pergament', { hidden: true, 'aria-label': 'Besuch', 'data-tipseite': 'rechts' }); H.el.append(this.blatt);
    const R = this.reihe = H.karte.el.querySelector('.kt-l'); R.insertBefore(this.el, R.querySelector('.aud-h')); // fester Platz in der Knopfreihe über der Minikarte; Hofbuch und Audienzsiegel schließen rechts an
    H.hoer('msg', m => { if (GEFALLEN(m)) { this.fall.push([m.x, m.z]); this.bald(); } }); H.game.on('cmd', c => { if (BAUT[c.t]) this.bald(); });
    H.game.on('welt', e => { if (e.k === 'mauerfall' && e.pl === H.me) { this.fall.push([e.x + 0.5, e.z + 0.5]); if (this.fall.length > 80) this.fall.shift(); } this.bald(); }); // gefallene Mauer, aufgebrochenes Tor, eingestürzter Turm
    addEventListener('keydown', e => { if (e.code !== 'Escape' || !this.sicht || H.audienz?.seite || !H.an || H.offenesFenster || H.buch.offen || H.game.mode || H.game.paused || document.activeElement?.matches('input:not([type=checkbox]), textarea')) return; e.preventDefault(); e.stopImmediatePropagation(); this.zu(); }, true); // sonst ginge das Pausenmenü auf
  }
  get w() { return this.H.w; } get B() { return this.H.w?.flags.besuch || null; }
  get frei() { const s = this.H.game.setup; return s?.kind === 'sandbox' && !s.mission && !this.w?.mission; }
  neu() { const { game } = this.H; this.zu(true); this.r = null; this.ver = this.n = -1; this.tR = -1e9; this.art = ''; this.da = false; this.nr = -1; this.ruhe = {}; this.fall = game.log.filter(GEFALLEN).map(m => [m.x, m.z]); this.warZu = this.fall.length > 0; this.gesehen = this.B?.letzte?.t0 ?? -1; this.gerufen = !!this.B?.an?.ruf; this.lief = !!this.B?.da; this.sagte = { herr: this.B?.da?.herr === 2, hof: this.B?.da?.halt > 0 }; this.eben = null; this.st.gate = -1; this.tick(); }
  sag(L, ...a) { const s = L[this.wort++ % L.length]; return typeof s === 'function' ? s(...a) : s; }
  burg() { return this.w.bld(this.H.p.keep) || { cx: this.H.p.sx, cz: this.H.p.sz }; }
  wo(x, z) { const k = this.burg(); return himmel(x - k.cx, z - k.cz); }

  // ---------- Takt ----------
  // Sofort nachsehen statt auf den nächsten Takt zu warten, aber nie öfter als einmal je Sekunde. So schnappt das Siegel im selben Augenblick zu, in dem das letzte Stück steht
  bald() { if (this.wecker || !this.w) return; this.wecker = setTimeout(() => { this.wecker = 0; if (this.H.an) this.tick(); }, Math.max(60, 1010 - (jetzt() - this.tR))); }
  tick() {
    const { w, H } = this; if (!w || !H.p) return; let n = 0; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === H.me) n++; const t = jetzt();
    if ((n !== this.n || w.nav.ver !== this.ver || w !== this.welt) && t - this.tR >= 1000) { this.n = n; this.ver = w.nav.ver; this.welt = w; this.tR = t; this.werte(ringCheck(w, H.me)); }
    zeig(this.horn, this.frei); zeig(this.siegel, this.da); this.besuch(); this.leise(); this.rand(); if (this.sicht) { this.mal?.(); this.passt(); }
    const q = H.hinweis.on; if (q === this.siegel || q === this.horn) H.hinweis.show(q); // liegt die Maus noch darauf, erzählt das Fenster das Neue. In hud.js käme es unter 57 Bildern je Sekunde nie an die Reihe
  }
  // Wie weit reicht die Knopfreihe samt Audienzsiegel? Bedienzeile und Karten der Fähnlein beginnen erst dahinter (--reihe in rem). Gemessen wird nur, wenn sich etwas daran geändert hat
  rand() {
    const R = this.reihe, L = [...R.children], key = (this.H.buch.offen ? 'Buch' : '') + L.map(e => (e.hidden ? 0 : 1)).join('') + (this.horn.hidden ? 0 : 1) + (this.siegel.hidden ? '' : this.kopfz.textContent + '|' + this.fussz.textContent); if (key === this.breit) return; const e = L.findLast(e => !e.hidden && e.matches('.aud-s')) || R, r = e.getBoundingClientRect(); if (!r.width) return; this.breit = key;
    const b = r.right / parseFloat(getComputedStyle(document.documentElement).fontSize); sty(this.H.el, '--reihe', b.toFixed(2) + 'rem'); cls(this.H.el, 'bp-weit', b > 18);
  }
  // Neues Ergebnis der Ringprüfung: Zustand bestimmen, Siegel zeichnen, Wechsel ansagen
  werte(r) {
    const { H } = this, k = this.burg(), alt = this.art, feind = l => this.w.near(l.x, l.z, 8).some(u => u.mil && !UNITS[u.u]?.beast && this.w.foe(u.pl, H.me)); this.r = r;
    // Bresche oder eigener Umbau? Gefallene Mauer in der Nähe spricht für eine Bresche, Feinde vor der Lücke auch: Sie schütten Gräben zu
    const B = l => l.pts.some(([x, z]) => this.fall.some(([a, b]) => Math.abs(a - x - 0.5) < 3 && Math.abs(b - z - 0.5) < 3)) || (feind(l) && this.fall.push([l.x, l.z]) > 0); if (!this.w.bld(H.p.keep) || !r.mauer) this.da = false; else if (r.hat) this.da = true;
    if (r.zu) { this.warZu = true; this.fall = []; for (const p of H.game.stage?.over?.pings || []) if (p.o?.luecke) p.t = Math.max(p.t, p.life - 0.3); } // geschlossen: Die Marken der Lücke verlöschen gleich mit
    for (const l of r.luecken) l.bresche = this.warZu && B(l); const T = (f, tor) => (r.zu ? r.tore.filter(f).map(t => ({ x: t.x, z: t.z, breite: 1, pts: [[Math.floor(t.x), Math.floor(t.z)]], tor })) : []), kaputt = T(t => t.bruch, 1); // ein aufgebrochenes Tor ist keine Lücke in der Mauer, aber genauso schlimm
    // Verlangt ein Auftrag die geschlossene Burg, zählt für ihn auch ein offen gestelltes Tor als Durchgang. Dann schnappt das Siegel erst zu, wenn der Auftrag es auch so sieht
    const auf = !kaputt.length && this.w.mission?.goals?.some(g => g.k === 'closed' && !g.done) ? T(t => t.offen, 2) : [], art = kaputt.length || r.luecken.some(l => l.bresche) ? 'bresche' : auf.length ? 'tor' : r.zu ? 'zu' : 'offen', L = kaputt.length ? kaputt : auf.length ? auf : [...r.luecken].sort((a, b) => b.bresche - a.bresche); this.folge = L;
    this.nr = -1; this.art = art;
    const g = L.map(l => { const dx = l.x - k.cx, dz = l.z - k.cz; return { w: winkel(dx, dz), b: Math.atan2(l.breite / 2, Math.hypot(dx, dz) || 1) }; }); this.wachs.innerHTML = siegelBild(art, g, DICHT[art] || !L.length ? 'turm' : kaputt.length || r.zahl); for (const a of ['zu', 'offen', 'bresche']) cls(this.siegel, a, a === (art === 'tor' ? 'offen' : art)); cls(this.siegel, 'auf', art === 'zu' && r.tore.some(t => t.offen));
    txt(this.kopfz, { zu: 'Ring zu', bresche: 'Bresche', tor: 'Tor offen', offen: 'Ring offen' }[art]); txt(this.fussz, art === 'tor' ? 'Ring sonst zu' : art === 'zu' ? (r.tore.some(t => t.offen) ? 'Tor offen' : `${z0(r.mauer)} Schritt`) : art === 'bresche' ? `im ${this.wo(L[0].x, L[0].z)}` : r.zahl ? stueck(r.zahl, '1 Lücke', 'Lücken') : r.hat ? 'zu weitläufig' : 'kaum Mauer'); att(this.siegel, 'aria-label', `Burgring ${art === 'zu' ? 'geschlossen' : art === 'tor' ? 'geschlossen, aber ein Tor steht offen' : 'offen'}${r.zahl ? ', ' + stueck(r.zahl, 'eine Lücke', 'Lücken') : ''}`);
    if (alt === art && this.anzahl > r.zahl) this.regung('ruck'); this.anzahl = r.zahl; if (!alt || alt === art || !r.hat || ((art === 'bresche' || art === 'offen') && !DICHT[alt])) return; const t = jetzt(); this.regung({ zu: 'schnapp', tor: 'ruck' }[art] || 'bricht'); if (t - (this.ruhe[art] ?? -1e9) < 20000) return; this.ruhe[art] = t; const l = L[0];
    if (art === 'zu') { for (const q of H.meld.L) if (['probe:offen', 'probe:bresche', 'probe:tor'].includes(q.id)) H.meld.fort(q); H.game.play('gate_close'); H.game.toast(this.sag(alt === 'bresche' ? W.geflickt : W.zu), 1); if (this.frei && !this.B) { this.horn.classList.add('lockt'); setTimeout(() => this.horn.classList.remove('lockt'), 9000); } } // zum ersten Mal zu: Das Horn bringt sich in Erinnerung
    else if (l) { if (art === 'bresche') H.game.play('bell_small'); H.meld.neu1({ id: 'probe:' + art, lvl: art === 'bresche' ? 3 : 1, txt: l.tor ? this.torWort(l) : this.sag(W[art], this.wo(l.x, l.z)), bild: l.tor ? 'tor' : art === 'bresche' ? 'riss' : 'mauer', x: l.x, z: l.z }); }
  }

  torWort(l) { return (l.tor > 1 ? W.offenesTor : W.tor)(this.wo(l.x, l.z)); }
  regung(c) { const k = this.siegel.classList; k.remove('schnapp', 'bricht', 'ruck'); void this.siegel.offsetWidth; k.add(c); }

  // ---------- Siegel: Hinweis und Sprünge ----------
  hinweis() {
    const { r, art } = this; if (!r) return null; const b = bestand(this.w, this.H.me), auf = b.tore.filter(t => t.offen).length, s = b.schwach, kap = b.tore.filter(t => t.bruch).length, fehlt = r.luecken.reduce((a, l) => a + l.breite, 0), kopfT = { zu: 'Der Ring ist zu', tor: 'Zu, bis auf das Tor', offen: 'Der Ring ist offen', bresche: 'Bresche in der Mauer' }[art];
    const rat = art === 'tor' ? h('p.minus', auf > 1 ? 'Ringsum steht die Mauer, aber Tore stehen offen. Für den Auftrag müssen sie zu sein.' : 'Ringsum steht die Mauer, aber ein Tor steht offen. Für den Auftrag muss es zu sein.') : art === 'zu' ? (auf ? h('p.minus', auf === 1 ? 'Ein Tor steht offen. Das ist keine Lücke, das ist eine Einladung.' : `${auf} Tore stehen offen. Das sind keine Lücken, das sind Einladungen.`) : h('p', 'Einmal rundherum, ohne Lücke. Tore zählen als geschlossen.')) : h('p', art === 'bresche' && r.zu ? 'Die Mauer steht noch, aber ein Tor ist aufgebrochen.' : !r.hat ? 'Von der Mauer ist nicht mehr viel übrig.' : r.zahl ? `${stueck(fehlt, 'Eine Kachel fehlt', 'Kacheln fehlen')}${r.zahl > 1 ? ` an ${z0(r.zahl)} Stellen` : ` im ${this.wo(r.luecken[0].x, r.luecken[0].z)}`}. Häuser, Fels, Wasser und Gräben schließen den Ring mit.` : 'Die Mauer umschließt mehr Land, als draußen übrig ist. Das gilt nicht als Burg.');
    const matt = s && (s.anteil < 0.995 ? `${this.wo(s.x, s.z)}, ${Math.max(1, Math.round(s.anteil * 100))} %` : s.art === 'palisade' && b.mauer ? `Palisade im ${this.wo(s.x, s.z)}` : 'überall heil');
    return [kopf(kopfT), rat, zeile('Mauer', `${z0(b.mauer)} Schritt`), zeile('Tore', b.tore.length ? `${b.tore.length}${auf ? `, davon ${auf} offen` : ''}${kap ? `, ${kap} aufgebrochen` : ''}` : 'keines'), zeile('Türme', b.tuerme || 'keine'), b.graben > 0 && zeile('Graben', `${z0(b.graben)} Schritt`), s && zeile('Schwächste Stelle', matt), fuss(`${art === 'zu' ? 'Klicken' : `Klicken: ${art === 'tor' ? 'zum offenen Tor' : 'zur nächsten Lücke'}. Rechtsklick`}: zur schwächsten Stelle.`)];
  }
  leuchte(P, farbe = 'bad', secs = 6, zeichen = 'warn', luecke = 0) {
    const { w } = this, S = this.H.game.stage, O = S?.over; if (!O || !P.length) return; const n = Math.min(P.length, 34); // die Bühne führt höchstens 40 zugleich
    const marke = (art, [x, z], o) => { const i = Math.floor(z + 0.5) * w.N + Math.floor(x + 0.5), auf = w.wk[i] > 0, [a, b] = (auf && S.kronort?.(x, z)) || [x, z]; O.ping(art, a + 0.5, b + 0.5, farbe, secs, { ...o, luecke, ...(auf && { y: w.top[i] + 0.08 }) }); }; // auf der Krone, und dort, wo die Mauer gezeichnet ist (mauer-wuchs.js). Unten steckten die Marken im Stein
    for (let i = 0; i < n; i++) marke('attack', P[Math.floor(i * P.length / n)], { r: 0.42 }); if (zeichen) marke(zeichen, P[P.length >> 1], { r: 0.5, size: 26 });
  }
  // Das Siegel ruft immer nur eines auf einmal: Wer schnell klickt, bekommt den neuesten Satz und nicht drei übereinander
  ruf(s) { const M = this.H.meld, q = M.T.find(q => q.s === this.rief && q.s !== s); if (q) { q.e.remove(); M.T.splice(M.T.indexOf(q), 1); } this.rief = s; this.H.game.toast(s, 1); }
  // derselbe Anlass kurz hintereinander: derselbe Satz, der steht dann einfach länger
  noch(was, f) { const t = jetzt(), q = this.eben; if (q?.was === was && t - q.t < 2500) return q.s; const s = f(); this.eben = { was, s, t }; return s; }
  zurLuecke() {
    const L = this.folge || []; if (!L.length) return this.zurSchwaechsten(); this.nr = (this.nr + 1) % L.length; const { game } = this.H, l = L[this.nr], S = W.breit.find(q => l.breite <= q[0])[1]; game.focus(l.x, l.z, { dist: kl(20 + l.breite * 1.3, 26, 62), secs: 0.7 }); this.leuchte(l.pts, 'bad', 6, 'warn', 1); this.H.karte.ring(l.x, l.z, l.bresche || l.tor ? 2 : 1); if (l.tor) return this.ruf(this.torWort(l));
    this.ruf(`${L.length > 1 ? `Lücke ${this.nr + 1} von ${this.r.zahl}, im ${this.wo(l.x, l.z)}: ${l.breite === 1 ? 'eine Kachel' : z0(l.breite) + ' Kacheln'} breit.` : `Im ${this.wo(l.x, l.z)} ${l.breite === 1 ? 'fehlt eine Kachel' : `fehlen ${z0(l.breite)} Kacheln`}.`} ${this.noch(`${l.x},${l.z}`, () => this.sag(S))}`);
  }
  zurSchwaechsten() {
    const { game } = this.H, s = bestand(this.w, this.H.me).schwach; if (!s) return; if (s.anteil > 0.995 && s.art !== 'palisade') { if (jetzt() - (this.eben?.was === 'heil' ? this.eben.t : -1e9) > 2500) this.leuchte(this.ring(), 'good', 1.8, null); return this.ruf(this.noch('heil', () => this.sag(W.heil))); } /* nirgends etwas zu flicken: Die Kamera bleibt, wo sie ist, und der Ring leuchtet einmal auf */ game.focus(s.x, s.z, { dist: 28, secs: 0.7 }); this.leuchte([[s.x - 0.5, s.z - 0.5]], 'warn', 5);
    const was = WALLS[s.art]?.n || BLD[s.art]?.n || 'Mauer'; this.ruf(s.anteil > 0.995 ? `${was} im ${this.wo(s.x, s.z)}: heil, aber aus Holz. Wer sägt, ist schnell durch.` : `${was} im ${this.wo(s.x, s.z)}, noch ${Math.max(1, Math.round(s.anteil * 100))} % ganz. Weniger hält hier nichts.`);
  }
  ring() { const { w, H } = this, L = []; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === H.me) L.push([i % w.N, (i / w.N) | 0]); return L; }

  // ---------- Besuch: Horn, Fristen, Ansagen ----------
  tore() { const { w } = this, k = this.burg(), G = (w.map.gates?.length ? w.map.gates : [{ x: 5, z: 5 }]).map((g, i) => ({ i, x: g.x, z: g.z, w: winkel(g.x - k.cx, g.z - k.cz), n: himmel(g.x - k.cx, g.z - k.cz) })), dopp = n => G.filter(g => g.n === n).length > 1; for (const g of G.filter(g => dopp(g.n))) g.n16 = himmel(g.x - k.cx, g.z - k.cz, WIND16); for (const g of G) if (g.n16) g.n = g.n16; return G; }
  hornTip() { const B = this.B, a = B?.an, d = B?.da; return this.sicht ? null : d ? [kopf(`${BESUCH[d.k].n} vor der Burg`), h('p', 'Klicken: zum Lagebericht.')] : a ? [kopf(`${BESUCH[a.k].n} bestellt`), zeile('Am Kartentor in', uhr(a.auf - this.w.t))] : [kopf('Besuch bestellen'), h('p', 'Lädt ein paar Angreifer ein, damit du weißt, was deine Burg taugt. Größe, Richtung und Zeit bestimmst du.')]; }
  besuch() {
    const B = this.B, { H, w } = this, a = B?.an, d = B?.da; if (!this.frei) return; zeig(this.zeit, !!a || !!d); if (a) txt(this.zeit, uhr(a.auf - w.t)); else if (d) txt(this.zeit, '!'); cls(this.horn, 'an', !!this.sicht); cls(this.horn, 'los', !!d);
    if (a && !!a.ruf !== this.gerufen) { this.gerufen = !!a.ruf; if (a.ruf) H.game.play('horn_warn'); } if (!a) this.gerufen = false;
    if (d && !this.lief) { const g = this.tore()[d.gate]; H.meld.neu1({ id: 'probe:da', lvl: 2, txt: `${BESUCH[d.k].n} am Kartentor im ${g?.n || 'Westen'}: ${z0(d.kopf)} Köpfe.`, bild: 'bp:banner', x: g?.x, z: g?.z }); } this.lief = !!d; const l = B?.letzte, S = this.sagte;
    if (!d) S.herr = S.hof = false; else { const k = this.burg(), sag = (id, lvl, bild) => { S[id] = true; H.meld.neu1({ id: 'probe:' + id, lvl, txt: this.sag(W[id]), bild, x: k.cx, z: k.cz + 6 }); }; if (d.herr === 2 && !S.herr) sag('herr', 2, 'krone'); if (d.halt >= 50 && !S.hof) sag('hof', 3, 'angriff'); }
    if (l && l.t0 !== this.gesehen) { this.gesehen = l.t0; if (l.urteil === 'burg') H.game.stage?.sturm?.baustein?.('sturm-regie')?.ausgang?.(false); /* sie ziehen freiwillig ab, das hielte die Regie sonst für einen Sieg */ H.game.play(l.urteil === 'sauber' ? 'cheer' : 'page'); this.stelle = -1; this.auf('bericht'); } else if ((this.sicht === 'warten' && !a) || (this.sicht === 'lage' && !d)) this.auf(d ? 'lage' : a ? 'warten' : 'bestellen');
  }
  // Solange die Auswertung liegt, hat sie das Wort: Daneben riefe die Sturmlage nach jedem Abzug einen Sieg aus. Steht schon der Nächste vor der Burg, darf sie wieder reden
  leise() { const { w, H } = this; cls(H.el, 'bp-leise', this.sicht === 'bericht' && !this.B?.da && !w.near(H.p.sx, H.p.sz, 60).some(u => u.mil && w.foe(u.pl, H.me) && u.o?.k !== 'flee' && !UNITS[u.u]?.beast)); }
  um() { const A = this.H.audienz, davor = !!A?.seite; if (davor) A.zu(true); if (this.sicht) return davor || this.zu(); const B = this.B; this.auf(B?.da ? 'lage' : B?.an ? 'warten' : 'bestellen'); }
  auf(s) { const { H } = this; this.sicht = s; this.mal = null; this.blatt.replaceChildren(...this['s_' + s]().flat().filter(Boolean)); this.blatt.dataset.sicht = s; zeig(this.blatt, true); cls(H.el, 'bp-da', true); cls(this.horn, 'an', true); H.hinweis.hide(); this.leise(); this.mal?.(); this.passt(); }
  passt() { cls(this.blatt, 'rollt', this.sicht === 'bericht' && this.blatt.scrollHeight > this.blatt.clientHeight + 2); } // zu wenig Höhe: Die Zeilen rollen, die Knöpfe bleiben stehen
  zu(still) { if (!this.sicht) return; this.sicht = ''; this.mal = null; zeig(this.blatt, false); this.blatt.replaceChildren(); cls(this.H.el, 'bp-da', false); cls(this.H.el, 'bp-leise', false); cls(this.horn, 'an', false); this.H.hinweis.hide(); if (!still) this.H.game.play('click'); }
  kopf(t, unter) {
    const B = this.B, link = this.sicht !== 'bericht' ? B?.letzte && ['probe:letzter', 'Letzter Besuch', () => { this.stelle = -1; this.auf('bericht'); }] : !B?.an && !B?.da && ['probe:neu', 'Neu bestellen', () => this.auf('bestellen')];
    return h('.bp-kopf', h('h3', t), h('button.knopf.still.bild.klein', { 'aria-label': 'Blatt weglegen', click: () => this.zu(), tip: () => [kopf('Weglegen', { taste: 'Esc' })] }, I('zu', 16)), h('p.leise', unter || ''), link && h('button.bp-link', { ui: link[0], click: link[2] }, link[1]));
  }
  truppe(units, c = '') { return h('.bp-tr' + c, Object.entries(units).map(([t, n]) => h('span.posten', { tip: () => [kopf(n === 1 ? UNITS[t].n : `${n} ${UNITS[t].pl}`), h('p', UNITS[t].d || 'Gehört zu den Leuten, die man lieber draußen kennt.')] }, I(t, 22), h('span', n)))); }
  bestelle(k, o = {}) { const S = this.st, { game } = this.H, r = game.cmd({ t: 'visit', k, gate: o.gate ?? S.gate, in: o.in ?? S.in, rep: o.rep ?? S.rep, nr: o.nr || 0 }); if (!r.ok) return false; const gleich = (o.in ?? S.in) <= RUF; game.play('horn_attack'); game.toast(this.sag(gleich ? W.ruf.gleich : W.ruf.spaeter), 1); this.zu(true); this.tick(); return true; }

  // ---------- Blatt: bestellen ----------
  s_bestellen() {
    const S = this.st, { H } = this, G = this.tore(), K = {}, P = []; if (S.gate >= G.length) S.gate = -1; const zus = h('div'), wort = h('p.bp-wort'), woher = h('b'), rat = h('p.bp-rat');
    const karten = h('.bp-ka', { role: 'group', 'aria-label': 'Größe' }, GROESSEN.map(k => (K[k] = h('button.bp-k', { ui: 'probe:' + k, click: () => { S.k = k; mal(); } }, I({ diebe: 'bandit', vorhut: 'ram', belagerung: 'catapult' }[k], 40), h('b', BESUCH[k].n), h('small.zahl', `${koepfe(aufgebot(k))} Köpfe`)))));
    const nimm = i => { S.gate = i; if (i >= 0) H.karte.ring(G[i].x, G[i].z, 1); mal(); }, rose = h('.bp-ro', { html: ROSE }, G.map(g => (P[g.i] = h('button.bp-pf', { ui: 'probe:tor' + g.i, 'aria-label': 'Aus dem ' + g.n, click: () => nimm(g.i), tip: () => [kopf('Aus dem ' + g.n)], style: { '--w': g.w.toFixed(3) + 'rad' } }, h('i'))))), egal = h('button.knopf.klein', { ui: 'probe:egal', click: () => nimm(-1) }, I('dice', 18), h('span', 'Überrascht mich'));
    const wann = wahl([[RUF, 'Gleich', null, 'In 45 Sekunden stehen sie am Kartentor.'], [FRIST, 'In zwei Minuten', null, 'Zeit genug, um die Mauern zu bemannen.']], v => { S.in = v; mal(); }, { name: 'Zeitpunkt', ui: 'probe:wann' }), rep = h('input.haken', { type: 'checkbox', ui: 'probe:wieder', on: { change: () => { S.rep = rep.checked ? 1 : 0; } } }); rep.checked = !!S.rep;
    const mal = () => { for (const k of GROESSEN) att(K[k], 'aria-pressed', S.k === k ? 'true' : 'false'); if (zus._k !== S.k) { zus._k = S.k; zus.replaceChildren(this.truppe(aufgebot(S.k))); } txt(wort, BESUCH[S.k].d); for (const g of G) att(P[g.i], 'aria-pressed', S.gate === g.i ? 'true' : 'false'); att(egal, 'aria-pressed', S.gate < 0 ? 'true' : 'false'); txt(woher, S.gate < 0 ? 'Woher, bleibt offen' : `Aus dem ${G[S.gate].n}`); wann.stell(S.in); const r = this.r, leer = !this.w.units.some(u => u.pl === H.me && u.mil && u.u !== 'lord'); txt(rat, !r || !r.hat ? 'Noch steht kaum Mauer. Das spricht sich herum.' : !r.zu && r.zahl ? `Der Ring hat noch ${stueck(r.zahl, 'eine Lücke', 'Lücken')}. Die findet der Besuch auch ohne Siegel.` : leer ? 'Der Ring ist zu, aber auf den Mauern steht noch niemand.' : 'Der Ring ist zu, die Leute sind bereit. Mehr kann man nicht verlangen.'); }; this.mal = mal;
    return [this.kopf('Besuch bestellen'), karten, zus, wort, h('.bp-wo', rose, h('.bp-re', woher, egal, h('.bp-tz', h('span.unterzeile', 'Wann'), wann), h('label.bp-ha', rep, h('span', 'Alle zehn Minuten wieder, jedes Mal etwas mehr')))), h('.bp-fuss', rat, h('button.knopf.haupt', { ui: 'probe:los', click: () => this.bestelle(S.k) }, I('horn', 20), h('span', 'Ins Horn stoßen')))];
  }
  // ---------- Blatt: bestellt, noch nicht da ----------
  s_warten() {
    const { H } = this, a = this.B.an, G = this.tore(), u = aufgebot(a.k, a.nr), z = h('b.bp-gr.zahl'), t = h('p'), hin = h('button.knopf.klein', { ui: 'probe:kartentor', click: () => { const g = G[this.B?.an?.gate]; if (g) { H.game.focus(g.x, g.z, { dist: 46 }); H.karte.ring(g.x, g.z, 1); } } }, I('auge', 18), h('span', 'Kartentor zeigen'));
    this.mal = () => { const q = this.B?.an; if (!q) return; txt(z, uhr(q.auf - this.w.t)); const g = q.gate >= 0 ? G[q.gate] : null; txt(t, g ? (q.ruf ? `Die Banner sind schon zu sehen, im ${g.n}.` : `Sie kommen aus dem ${g.n}.`) : 'Woher sie kommen, verraten sie nicht.'); zeig(hin, !!g); };
    return [this.kopf(`${BESUCH[a.k].n} bestellt`, `${z0(koepfe(u))} Köpfe${a.nr ? `, ${Math.round(Math.min(a.nr, MEHRMAX) * MEHR * 100)} % mehr als üblich` : ''}`), h('.bp-uhr', I('sanduhr', 30), z, h('div', h('b', 'bis zum Kartentor'), t)), this.truppe(u), a.rep ? h('p.leise', 'Danach alle zehn Minuten wieder, jedes Mal etwas mehr.') : null, h('.bp-fuss', h('button.knopf.still.klein', { ui: 'probe:ab', click: () => { if (H.game.cmd({ t: 'visitOff' }).ok) { H.game.toast(this.sag(W.ruf.ab), 1); this.zu(true); this.tick(); } } }, 'Abbestellen'), hin)];
  }
  // ---------- Blatt: sie sind da ----------
  s_lage() {
    const { H } = this, d = this.B.da, P = (!d.sam ? ['Anmarsch', 'Sturm'] : d.zu ? ['Anmarsch', 'Aufstellung', 'Vorstoß', 'Sturm'] : ['Anmarsch', 'Aufstellung', 'Sturm']).map(n => h('li', n)), Z = P.length - 1, b1 = h('span.balken.schlecht', h('i')), b2 = h('span.balken.schlecht', h('i')), z4 = h('b.zahl'), frist = h('.bp-zl.schlimm', { tip: () => [kopf('Der Hof entscheidet'), h('p', 'Solange im Hof mehr von ihnen stehen als von uns, läuft die Zeit ab. Sind wir mehr, läuft sie zurück.')] }, h('span', 'Burg fällt in'), b2, z4), z1 = h('b.zahl'), z2 = h('b.zahl'), z3 = h('b.zahl'), wo = h('b'), schluss = h('button.knopf.still.klein', { ui: 'probe:schluss', click: () => { if (H.game.cmd({ t: 'visitOff' }).ok) H.game.toast(this.sag(W.ruf.schluss), 1); } }, 'Danach ist Schluss');
    const vorn = q => { const k = this.burg(), L = q.ids.map(id => this.w.unit(id)).filter(u => u && u.hp > 0).map(u => [Math.hypot(u.x - k.cx, u.z - k.cz), u]).sort((a, b) => a[0] - b[0]).slice(0, 12).map(q => q[1]); return L.length ? [L.reduce((s, u) => s + u.x, 0) / L.length, L.reduce((s, u) => s + u.z, 0) / L.length] : null; }; // dorthin, wo die Vordersten sind
    const nah = r => { const { w } = this; for (const id of d.ids) { const u = w.unit(id); if (!u || u.hp <= 0 || u.pl === H.me) continue; const x = u.x | 0, z = u.z | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (!w.inside(x + a, z + b, 1)) continue; const i = (z + b) * w.N + x + a; if (w.wk[i] ? w.wown[i] === H.me : w.occ[i] && BLD[w.bld(w.occ[i])?.t]?.top && w.bld(w.occ[i]).pl === H.me) return true; } } return false; }; let dran = false; // steht schon jemand an der Mauer?
    this.mal = () => { const q = this.B?.da, { w, p } = H; if (!q) return; if (q.ph && !dran) dran = nah(2) || !!q.oben || !!q.drin; const n = uebrig(w, q), ph = q.ph > 1 ? (d.sam || dran ? Z : 0) : q.ph ? 2 : q.ids.some(id => { const u = w.unit(id); return u && !u.crew && !u.o; }) ? 1 : 0; P.forEach((e, i) => { cls(e, 'an', i === ph); cls(e, 'war', i < ph); }); b1.style.setProperty('--w', n / q.kopf); txt(z1, `${n} von ${q.kopf}`); txt(z2, z0(p.stats.lost - q.vor.lost)); let f = 0; for (const i of q.vor.mauer) if (!w.wk[i]) f++; txt(z3, f ? stueck(f, 'eine Kachel', 'Kacheln') : 'keine'); zeig(frist, q.halt > 0); b2.style.setProperty('--w', q.halt / HALTEN); txt(z4, uhr(HALTEN - q.halt)); txt(wo, q.im ? `${stueck(q.im, 'Einer ist im Hof', 'sind im Hof')}${q.halt > 0 && q.im > q.eig ? ' und in der Überzahl' : q.eig ? ', wir halten dagegen' : ''}` : q.drin ? 'Der Hof ist wieder frei' : q.oben ? 'Sie waren schon auf der Mauer' : q.ph === 1 ? (q.ids.some(id => { const u = w.unit(id); return u?.u === 'ram' && u.sh > q.sturm; }) ? 'Der Widder arbeitet, das Fußvolk wartet' : 'Das Gerät geht vor, das Fußvolk wartet') : dran ? 'Sie sind an der Mauer' : q.ph ? 'Sie rücken vor' : ph ? 'Sie stellen sich auf, außer Schussweite' : 'Noch weit weg'); zeig(schluss, !!q.rep); };
    return [this.kopf(`${BESUCH[d.k].n} vor der Burg`), h('ol.bp-ph', P), h('.bp-zl', wo), frist, h('.bp-zl', h('span', 'Angreifer'), b1, z1), h('.bp-zl', h('span', 'Eigene Verluste'), z2), h('.bp-zl', h('span', 'Mauer gefallen'), z3), h('.bp-fuss', schluss, h('button.knopf.klein', { ui: 'probe:hin', click: () => { const m = this.B?.da && vorn(this.B.da); if (m) H.game.focus(m[0], m[1], { dist: 34 }); } }, I('auge', 18), h('span', 'Zum Geschehen')))];
  }
  // ---------- Blatt: Auswertung ----------
  orte(L) { const O = []; if (L.drin) O.push({ ...L.drin, k: 'drin' }); for (const o of L.orte) if (!O.some(q => Math.hypot(q.x - o.x, q.z - o.z) < 4)) O.push(o); return O; }
  zeigStelle() {
    const L = this.B?.letzte, O = L ? this.orte(L) : [], { game } = this.H; if (!O.length) return this.zurSchwaechsten(); this.stelle = ((this.stelle ?? -1) + 1) % O.length; const o = O[this.stelle], r = this.wo(o.x, o.z); game.focus(o.x, o.z, { dist: 28, secs: 0.7 }); this.leuchte([[o.x - 0.5, o.z - 0.5]], 'bad', 6);
    this.ruf(o.k === 'drin' ? (o.wie === 'burg' ? 'Hier stand der Burgherr, als es zu viel wurde.' : o.wie === 'fern' ? 'Hier schlugen ihre Steine ein, bis nichts mehr ging.' : `Hier kamen sie herein, nach ${uhr(o.t)}.`) : o.k === 'mauer' ? `Hier ${o.n === 1 ? 'fiel eine Kachel' : `fielen ${z0(o.n)} Kacheln`} Mauer.` : o.k === 'tor' ? (o.auf ? `Hier haben sie das Tor im ${r} aufgebrochen.` : `Hier stand das Tor im ${r}.`) : `${BLD[o.b]?.n || 'Ein Gebäude'}. Das war einmal.`);
  }
  s_bericht() {
    const { H } = this, L = this.B.letzte, G = this.tore(), k = this.burg(), O = this.orte(L), V = LAGE[L.urteil], gr = groesser(L.k, L.nr), naechst = h('p.leise'), Z = (a, z, c = '') => h('.bp-zl' + c, h('span', a), z), T1 = h('b.zahl'), T2 = h('b.zahl'), T3 = h('b.zahl'), T4 = h('b.zahl'), luecke = L.drin && L.drin.wie !== 'burg' ? [{ w: winkel(L.drin.x - k.cx, L.drin.z - k.cz), b: 0.1 }] : [];
    this.mal = () => { const q = this.B?.letzte, a = this.B?.an; if (!q) return; zeig(naechst, !!a); if (a) txt(naechst, `Der nächste Besuch kommt in ${uhr(a.auf - this.w.t)}.`); txt(T1, `${z0(q.killed - q.geraet)} von ${z0(q.kopf)}${q.geraet ? `, dazu ${stueck(q.geraet, 'ein Gerät', 'Geräte')}` : ''}`); txt(T2, z0(q.lost)); txt(T3, q.mauer ? `${z0(q.mauer)} von ${z0(q.mauern)}` : 'keine'); const nb = q.baun - q.tore, nt = q.tore + (q.auf || 0); txt(T4, [nb ? stueck(nb, 'ein Gebäude', 'Gebäude') : '', nt ? stueck(nt, 'ein Tor', 'Tore') : ''].filter(Boolean).join(', ') || 'keine'); };
    const spruch = W.urteil[{ burg: 'feld', fern: 'fern' }[L.drin?.wie] || L.urteil][(L.t0 / 7 | 0) % 3], hinein = L.drin ? `${HINEIN[L.drin.wie](this.wo(L.drin.x, L.drin.z))}${L.drin.wie === 'burg' || L.drin.wie === 'fern' ? '' : `, nach ${uhr(L.drin.t)}`}` : L.oben ? 'keiner, nur bis auf die Mauer' : 'keiner', noch = (k, nr) => this.bestelle(k, { gate: L.gate, in: this.st.in, nr, rep: this.B.an?.rep || 0 }); // eine laufende Reihe läuft von hier aus weiter
    return [this.kopf(L.drin?.wie === 'burg' ? 'Der Burgherr musste weichen' : TITEL[L.urteil], `${BESUCH[L.k].n} aus dem ${G[L.gate]?.n || 'Westen'}, ${z0(L.kopf)} Köpfe`), h('.bp-ur', h('span.bp-st', { html: siegelBild(V[0], luecke, V[1], V[2] ?? V[0] === 'bresche') }), h('p.bp-wort', spruch)),
      Z('Dauer', h('b.zahl', `${uhr(L.dauer)}${GRUND[L.grund] || ''}`)), Z('Angreifer gefallen', T1), Z('Eigene Leute verloren', T2), Z('Mauerkacheln verloren', T3), Z('Gebäude und Tore verloren', T4), Z('Hineingekommen', h('b', hinein), L.drin ? '.schlimm' : ''),
      naechst, [!L.zu && 'Der Ring stand schon vorher offen. Das hat ihnen Arbeit erspart.', L.herr && 'Der Burgherr wurde verwundet und hat den Rest vom Fenster aus verfolgt.'].filter(Boolean).map(t => h('p.leise.bp-neben', t)),
      this.berichtFuss(L, O, gr, noch)];
  }
  // Was man als Nächstes tun sollte, ist der rote Knopf: Hat es gehalten, eine Nummer größer; sonst erst ansehen, wo nicht
  berichtFuss(L, O, gr, noch) {
    const hielt = L.urteil === 'sauber' || L.urteil === 'schrammen', K = (ui, cl, b, t, click, tp) => h('button.knopf.klein' + (cl ? '.haupt' : ''), { ui: 'probe:' + ui, click, tip: tp }, b && I(b, 18), h('span', t)), duenn = !O.length && (bestand(this.w, this.H.me).schwach?.anteil ?? 1) < 0.97;
    return h('.bp-fuss.drei', (O.length || duenn) && K('stelle', !hielt, 'auge', O.length ? 'Zeig mir die Stelle' : 'Dünnste Stelle', () => this.zeigStelle(), () => [kopf(O.length > 1 ? `${O.length} Stellen` : O.length ? 'Zeig mir die Stelle' : 'Wo es am dünnsten ist'), h('p', O.length > 1 ? 'Jeder Klick führt zur nächsten.' : 'Fährt hin und setzt eine Marke.')]),
      K('nochmal', false, 'neustart', 'Noch einmal', () => noch(L.k, L.nr), () => [kopf('Noch einmal'), h('p', `Dieselbe Truppe aus derselben Richtung, ${this.st.in > RUF ? 'in zwei Minuten' : 'gleich'}.`)]), gr && K('groesser', hielt, null, 'Eine Nummer größer', () => noch(gr.k, gr.nr), () => [kopf(BESUCH[gr.k].n), h('p', `${koepfe(aufgebot(gr.k, gr.nr))} Köpfe, aus derselben Richtung.`)]));
  }
}
// Windrose für das Bestellblatt: die Burg in der Mitte, Norden oben. Die Pfeile der Kartentore sitzen als Knöpfe darüber
const ROSE = (() => { let t = ''; for (let i = 0; i < 32; i++) { const a = i / 32 * 2 * Math.PI, r = i % 8 ? (i % 4 ? 38.500 : 36.500) : 34; t += `M${(50 + 41 * Math.sin(a)).toFixed(1)} ${(50 - 41 * Math.cos(a)).toFixed(1)}L${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`; } const B = [['N', 50, 28], ['O', 76, 54], ['S', 50, 80], ['W', 24, 54]].map(([b, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle">${b}</text>`).join('');
  const strahlen = Array.from({ length: 8 }, (_, i) => {
    const spitze = i % 2 ? 21 : 31;
    return `<g transform="rotate(${i * 45} 50 50)">
      <path d="M50 ${spitze}L54 43H46Z" fill="${i === 0 ? C.rot : i % 2 ? C.blau : C.gold}" stroke="#654321" stroke-width=".75"/>
      <path d="M50 ${spitze}V43H46Z" fill="#fff1cd" opacity=".48"/>
    </g>`;
  }).join('');
  return `<svg class="mk" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="41" fill="rgba(96,68,32,.1)" stroke="#6b4f2a" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="33" fill="none" stroke="#6b4f2a" stroke-width=".6"/>
    <path d="${t}" stroke="#6b4f2a" stroke-width="1.1"/>${strahlen}
    <circle cx="50" cy="50" r="12.6" fill="${C.perg}" stroke="${C.goldD}" stroke-width="1.5"/>
    <path d="M41.5 58L43 48 41.5 46.5V42H45.5V45H48V42H52V45H54.5V42H58.5V46.5L57 48 58.5 58H53V54Q53 51 50 50Q47 51 47 54V58Z" fill="${C.tinte}"/>
    <path d="M43 47.5H57" stroke="${C.perg}"/>${B}
  </svg>`;
})();
