// Das Rechnungsbuch der Marienburg. Links die Landtafel zwischen Weichsel und Pregel,
// rechts der Auftragsbrief. Die spielbaren Blätter bestimmt allein PREUSSEN.
import { nachweis } from './menu-siegel.js';
import { h, fass } from './menu-kit.js';
import { grund, kurve } from './menu-malen.js';
import { T, strich, form, papier } from './feder.js';
import * as L from './menu-land.js';
import { legeLand } from './menu-tafel.js';
import { knecht } from './menu-leute.js';
import { fenster, quader } from './menu-stein.js';
import { rahmen, brief } from './menu-rahmen.js';
import { legeBrief, marke } from './menu-kampagne.js';
import { missionStarten } from './menu-partie.js';
import { fortschritt } from './menu-stand.js';
import { PREUSSEN } from '../data/campaign.js';
import { KAPITEL } from '../data/preussen/kapitel.js';

// Ansichten vom Ufer, mit den Zeichen der Landtafel. Die Lage im Gelände
// zeigt weiterhin die tatsächliche Spielkarte am Ende des Briefs.
function kahn(g, x, y, b) {
  g.save(); g.translate(x, y); g.scale(b / 52, b / 52);
  form(g, [[-26, -11], [-12, -8], [14, -8], [26, -13], [18, -2], [-17, -2]], T.holz, 1.3);
  strich(g, [[-22, -8], [0, -5], [22, -8]], 1);
  strich(g, [[-2, -8], [-2, -48]], 2, T.tinte, 3, false);
  strich(g, [[-24, -10], [-2, -44], [24, -12]], 0.9);
  form(g, kurve([[-17, -41], [15, -38], [20, -25], [17, -15], [-16, -18], [-13, -28]], 4, true), '#f3e7c9', 1);
  L.fahne(g, -2, -42, 11, T.zinnober);
  strich(g, [[-15, -20], [3, -19], [17, -17]], 1.5, T.krapp, 2, false);
  strich(g, [[-23, -10], [-11, -7], [15, -7], [23, -11]], 1.2, T.ocker);
  for (const q of [-9, -1, 7]) strich(g, [[q, -39], [q + 4, -26], [q + 1, -17]], 0.8, T.umbra);
  strich(g, [[-30, 0], [3, 0], [32, -2]], 1.2);
  g.restore();
}

function koenigsberg(g) {
  L.weg(g, [[120, 115], [175, 114], [233, 142], [310, 144]]);
  L.dorf(g, 106, 115, 145, { seed: 3 });
  L.kuppe(g, 338, 117, 134, 31, 14);
  const turm = (x, y) => L.vierkant(g, x, y, 27, 47, { dach: 'sattel', df: T.umbra });
  L.ring(g, [[254, 94], [455, 94], [415, 143], [212, 143]], 22, {
    ecken: [turm, turm, turm, turm], z: 4, innen() {
      L.vierkant(g, 354, 96, 46, 61, { dach: 'sattel', df: T.krapp, dh: 29 });
      // Zehn Küchen hinter der Mauer. Am Rauch misst Glande den Hunger.
      for (const [i, x] of [266, 306, 346, 386, 426, 250, 286, 322, 358, 394].entries()) {
        L.haus(g, x, i < 5 ? 105 : 129, 36, { seed: i, rauch: 1, fach: false, dach: i % 3 ? T.umbra : T.krapp });
      }
    },
  });
  L.tor(g, 316, 144, 32, 34, { zu: 1 });
}

function bartenstein(g) {
  for (const [x, y, b] of [[85, 105, 88], [206, 70, 65], [474, 93, 79]]) L.burg(g, x, y, b, { art: 'holz', farbe: T.krapp });
  const zaun = (x, y, n) => {
    for (let i = 0; i < n; i++, x += 5) {
      const t = y - 16 + Math.sin(i * 4);
      form(g, [[x, y], [x, t], [x + 2.5, t - 4], [x + 5, t], [x + 5, y]], i % 3 ? '#aa895e' : T.holz, 0.95);
    }
    strich(g, [[x - n * 5, y - 11], [x, y - 11]], 2.2, T.tinte, 1, false);
  };
  L.kuppe(g, 295, 139, 158, 19, 13);
  zaun(191, 101, 48);
  for (let i = 0; i < 10; i++) {
    zaun(191 - i * 3, 104 + i * 5, 1);
    zaun(430 - i, 104 + i * 5, 1);
  }
  for (const [x, y] of [[234, 104], [387, 107], [202, 139], [402, 140]]) L.haus(g, x, y, 55, { schnee: 1 });
  L.kirche(g, 326, 132, 98, { schnee: 1 });
  zaun(165, 151, 51);
  L.vierkant(g, 227, 155, 32, 30, { dach: 'sattel', stein: T.holz, df: T.hell, fenster: 0 });
  form(g, [[216, 155], [216, 133], [227, 133], [227, 155]], T.eiche, 1);
}

function nogat(g) {
  L.weg(g, [[-12, 118], [48, 122], [86, 132], [174, 152], [352, 155], [535, 142]]);
  L.feld(g, [[286, 98], [359, 85], [402, 97], [329, 112]], { n: 9 });
  // Die fünf Höfe an der Furt. Noch steht hier kein Schloss.
  for (const [x, y, b] of [[200, 105, 72], [270, 99, 61], [322, 115, 58], [248, 132, 70], [167, 130, 53]]) {
    L.haus(g, x, y, b, { seed: x, dach: x > 260 ? T.krapp : T.ocker });
  }
  L.haus(g, 429, 122, 74, { rauch: 1, dach: T.umbra });
  quader(g, [[368, 106], [421, 106], [422, 137], [368, 137]], { stein: T.krapp, lage: 4 });
  form(g, [[421, 106], [440, 96], [440, 127], [422, 137]], T.umbra, 1);
  form(g, [[364, 106], [386, 91], [438, 91], [443, 96], [422, 106]], T.krapp, 1);
  for (const x of [381, 405]) fenster(g, x, 136, 11, 16);
  for (let i = 0; i < 6; i++) L.rechteck(g, 64 + i * 8, 124 + i * 2.5, 6, 3, T.stein);
  L.feld(g, [[350, 169], [449, 164], [494, 188], [371, 198]], { n: 9 });
}

function marienburg(g) {
  const ziegel = '#ba7659', dach = { putz: ziegel, dach: T.zinnober }, turm = { stein: ziegel, dach: 'zelt', df: T.krapp };
  L.kuppe(g, 278, 133, 228, 19, 12);
  // Von der Nogat gesehen folgen auf die Vorburg der Palast und das Hochschloss.
  L.bau(g, 76, 134, 106, 32, 34, 20, { ...dach, fenster: 9 });
  L.bau(g, 182, 136, 142, 41, 54, 25, { ...dach, fenster: 10 });
  L.vierkant(g, 408, 113, 35, 83, { ...turm, dach: 'sattel' });
  L.bau(g, 322, 133, 132, 52, 62, 25, { ...dach, fenster: 10 });
  L.bau(g, 228, 142, 68, 32, 68, 25, { ...dach, fenster: 0 });
  for (const [x, y, b] of [[322, 71, 132], [228, 74, 68]]) {
    quader(g, [[x, y], [x + b, y], [x + b, 130], [x, 130]], { stein: ziegel, lage: 4 });
    for (let i = x + 8; i < x + b - 3; i += 12) {
      fenster(g, i, 109, 6, 26);
      strich(g, [[i, 87], [i, 109]], 1, T.ocker);
    }
  }
  L.mauer(g, 62, 150, 300, 24, { stein: ziegel });
  L.mauer(g, 386, 150, 87, 24, { stein: ziegel });
  L.turm(g, 64, 151, 33, 54, { stein: ziegel, df: T.krapp });
  for (const x of [171, 312, 472]) L.vierkant(g, x, 151, 26, 45, turm);
  L.tor(g, 338, 151, 26, 35, { stein: ziegel, zu: 1 });
}

// Die Zahlen beziehen sich auf das ganze Rechnungsbuch, auch wo mehrere
// Jahrzehnte am selben Ort spielen. Anker der Ortsnamen in der Landtafel.
const ORTE = [
  ['Königsberg', 613, 165, [1, 6]],
  ['Bartenstein', 804, 373, [2]],
  ['An der Nogat', 252, 592, [3]],
  ['Marienburg', 440, 413, [4, 8, 9, 10, 12]],
  ['Kaunas', 877, 117, [5]],
  ['Tannenberg', 658, 621, [7]],
  ['Danzig', 110, 309, [11]],
];

function ordensland(g, w, H) {
  papier(g, 0, 0, w, H, { seed: 1261, falze: [['s', 0.335], ['s', 0.67], ['w', 0.5]], fleck: 2 });
  g.save();
  g.beginPath(); g.rect(9, 9, w - 18, H - 18); g.clip();
  const sx = w / 1000, sy = H / 760, f = Math.min(sx, sy);
  // Bei breiten Monitoren wächst der Abstand der Orte. Die Gebäude und
  // die Schiffe behalten ihre Proportionen.
  const bild = (x, y, s, malen) => {
    g.save(); g.translate(x, y); g.scale(s * f / sx, s * f / sy); malen(g); g.restore();
  };
  g.scale(sx, sy);
  const wasser = '#7097a0';
  // Pregel, Weichsel und ihr östlicher Arm, die Nogat.
  L.fluss(g, [[1030, 63, 5], [952, 118, 8], [812, 184, 12], [683, 135, 13], [580, 159, 16], [440, 182, 20]]);
  L.fluss(g, [[120, 790, 26], [90, 662, 29], [144, 534, 31], [109, 441, 30], [173, 313, 24], [170, 212, 25]]);
  L.fluss(g, [[144, 542, 19], [216, 475, 15], [273, 382, 18], [263, 338, 19], [356, 225, 21]]);
  L.see(g, [[-85,-110],[532,-92],[531,29],[459,78],[474,113],[520,151],[479,190],[385,233],
    [329,280],[233,264],[141,258],[61,223],[-63,230]], { seed: 21, farbe: wasser });
  form(g, kurve([[185,274],[221,235],[314,208],[398,171],[449,153],[406,175],[330,218],[247,246],[208,281]], 7), T.papier, 1);
  L.windrose(g, 91, 100, 46, { strahlen: 1340 });
  for (const [x, y, b] of [[219,205,61], [392,94,46], [466,178,30]]) bild(x, y, b, q => kahn(q, 0, 0, 1));
  for (const [t,x,y,a,b] of [['Ostsee',260,105,-0.13,39], ['Weichsel',50,502,-1.42,24], ['Nogat',201,403,-1.02,24], ['Pregel',769,151,0.28,22]]) {
    g.save(); g.translate(x, y); g.rotate(a);
    g.font = '500 ' + b + 'px "Grenze Gotisch", serif'; g.fillStyle = '#294454';
    g.textAlign = 'center'; g.fillText(t, 0, 0); g.restore();
  }
  for (const weg of [
    [[109,293],[168,287],[252,330],[440,406],[526,369],[618,374],[710,324],[806,367]],
    [[612,161],[698,245],[749,271],[806,367],[851,238],[877,110]],
    [[802,352],[776,477],[713,508],[637,605],[564,546],[438,404]],
    [[644,601],[535,655],[462,609],[405,639],[236,589],[129,552],[72,607],[-15,600]],
    [[440,403],[386,522],[339,547],[247,581]],
  ]) L.weg(g, weg, { breite: 5.5 });
  for (const [x, y] of [[168,288],[263,334],[139,558]]) L.bruecke(g, x, y, 44, { h: 8 });
  for (const [x,y,b] of [[37,423,34],[211,315,38],[399,572,61],[799,553,39],[808,581,56],[566,338,62],[615,317,45],[925,297,42],[422,704,51]]) {
    L.feld(g, [[x,y],[x+b,y-7],[x+b+8,y+13],[x+5,y+22]], { n: 9, seed: x });
  }
  L.streu(g, 150, 300, 270, 988, 744);
  const waelder = [
    [600,55,61,17],[752,71,49,21],[952,264,39,35],[902,494,69,34],[637,439,31,34],
    [663,300,39,19],[469,279,67,22],[47,631,26,28],[42,686,29,30],[450,670,73,28],
    [921,675,83,60],[811,648,43,16],[280,728,99,15],[772,729,61,17],[970,372,31,20],
  ].map(p => [...p, .48, 27]);
  legeLand(g, { waelder });
  bild(822, 550, 1, q => L.dorf(q, 0, 0, 105, { seed: 13 }));
  bild(440, 586, 1, q => L.dorf(q, 0, 0, 87, { seed: 9 }));
  bild(874, 114, .90, q => L.burg(q, 0, 0, 122, { art: 'stein', farbe: T.krapp }));
  bild(110, 304, 1, q => L.stadt(q, 0, 0, 149, { seed: 5 }));
  for (const [i, maler, s] of [[0,koenigsberg,.58],[1,bartenstein,.56],[2,nogat,.55],[3,marienburg,.71]]) {
    const [, x, y] = ORTE[i];
    bild(x, y - 6, s, q => { q.translate(-268, -152); maler(q); });
  }
  // Zwei aufeinander zugehende Banner auf dem Feld von Tannenberg.
  bild(658, 613, .91, q => {
    L.kuppe(q, 0, -4, 95, 10, 9);
    for (const dir of [-1, 1]) {
      const kleid = dir === 1 ? T.krapp : T.lasur;
      strich(q, [[-73*dir,0],[-73*dir,-83]], 2);
      L.fahne(q, -73*dir, -81, 24, kleid);
      knecht(q, -54*dir, -2, 45, { mit: 'spiess', kleid, dir });
      knecht(q, -27*dir, 0, 48, { mit: 'schwert', kleid, dir });
    }
  });
  g.restore();
  L.rahmenleiste(g, w, H, { b: 10 });
}

const stil = `
.mm-preussen {
  --rot-b: var(--zinnober-dunkel); --fokus: #87291f;
  --brief: clamp(32rem, 49vw - 15rem, 38rem);
  .mm-briefplatz { width: var(--brief); }
  .bk-register {
    position: absolute; inset: 1rem calc(var(--brief) + 3rem) 1rem 1.5rem;
    isolation: isolate; container-type: size; color: var(--tinte);
    box-shadow: .1rem .25rem .5rem #130700b3;
  }
  .bk-ort {
    position: absolute; transform: translateX(-50%);
    display: flex; flex-direction: column; align-items: center; gap: .48rem;
    --mass: min(5.85cqw, 7.6cqh);
  }
  .bk-name {
    padding: .05em .56em .14em; white-space: nowrap;
    font: 600 min(3.2cqw, 4.1cqh)/1 var(--schrift-titel);
    color: #372315; background: #f6e8c8; border: 1px solid #684524;
    box-shadow: inset 0 0 .45rem #b9905173, .1rem .14rem .14rem #381a094d;
  }
  label.bk-name { cursor: pointer; }
  .bk-ort:has(.bk-kap.an) .bk-name {
    color: #fff3da; background: #84281e; border-color: #58291a;
    box-shadow: inset 0 0 0 1px #e3b664, .1rem .14rem .14rem #381a094d;
  }
  .bk-ort:not(:has(.bk-kap)) .bk-name { background: #d3cec2; color: #51493e; border-color: #756d62; }
  .bk-ort > div { display: flex; justify-content: center; gap: .14rem; }
  .bk-kap, .bk-grau, .bk-schluessel {
    display: grid; position: relative; place-items: center; width: var(--mass); height: var(--mass);
    background: none; border: 0; padding: 0; color: #261b0e;
  }
  .bk-ort b, .bk-schluessel {
    display: grid; place-items: center; position: relative; isolation: isolate; width: 100%; height: 100%;
    font: 700 calc(var(--mass) * .54)/1 var(--schrift-titel);
  }
  .bk-ort button > b { position: absolute; inset: 0; }
  .bk-grau:disabled { opacity: 1; cursor: help; color: #faf4e9; }
  .bk-kap.fertig { color: #ffe8c9; }
  .bk-kap.an b::before, .bk-kap:hover b::before, .bk-ort:has(label:hover) .bk-kap b::before {
    content: ''; position: absolute; inset: 0; border-radius: 50%;
    border: .13em solid #f3c665; box-shadow: 0 0 0 1px #50251a, inset 0 0 0 1px #50251a;
  }
  .bk-ort:has(.bk-kap) label:hover { box-shadow: inset 0 0 0 2px #ca943e, .1rem .14rem .14rem #381a094d; }
  .bk-kap:focus-visible { outline: .15rem solid #852c20; outline-offset: .22rem; border-radius: 50%; }
  .bk-kap.an { z-index: 1; }
  .bk-stand, .bk-fehlt { display: flex; align-items: center; gap: .4rem; color: #efdbb2; font-size: 1.125rem; white-space: nowrap; }
  .bk-schluessel { --mass: 1.875rem; width: var(--mass); height: var(--mass); }
  .mm-brief { --text-leise: #59442e; }
  .mm-brief > .unterzeile { font-size: 1rem; }
  .mm-brief > h2 { font-size: 2.375rem; }
  .mm-briefsub { font-size: 1.1875rem; color: var(--text-leise); }
  .mm-brieftext { font-size: 1.1875rem; padding: .25rem .75rem 1.875rem; }
  .mm-ziele { padding-bottom: .875rem; margin-bottom: 1rem; border-bottom: 1px solid var(--linie); }
  .mm-ziele h3 { margin: 0 0 .5rem; display: flex; justify-content: space-between; align-items: baseline; font: 600 1.5rem/1.1 var(--schrift-titel); }
  .mm-ziele li { font-weight: 700; }
  .mm-ziele li.frei { font-weight: 500; color: var(--text-leise); }
  .mm-ziele .mm-wort { font: 700 1.0625rem/1.45 var(--schrift); }
  .bk-rat { margin: .5rem 0 .75rem; padding-left: 1rem; border-left: .1875rem solid var(--rot-b); }
  .mm-brieffuss { padding-top: .5rem; }
  .mm-brief .wahl { font-size: 1.125rem; }
  .mm-brieftext:focus-visible { outline: .125rem solid var(--rot-b); mask-image: none; }
  @media (max-width: 1150px), (max-height: 640px) {
    .mm-ziele h3 { font-size: max(1.5rem, min(2.2vw, 16px)); }
    .mm-briefsub, .mm-rede b { font-size: max(1.125rem, min(1.8vw, 13px)); }
    .mm-brief > .unterzeile, .mm-ziele .mm-wort, .mm-stufenwort, .mm-erledigt { font-size: max(1rem, min(1.65vw, 12px)); }
    .mm-brieftext, .mm-brief .wahl, .mm-brief [data-los] { font-size: max(1.1875rem, min(1.9vw, 14px)); line-height: 1.25; }
    .mm-brieftext { mask-image: none; }
    .mm-ziele { padding-bottom: .5rem; margin-bottom: .5rem; }
    .mm-stufe { padding-top: .5rem; }
    .mm-stufenwort { line-height: 1.15; }
  }
  @media (max-width: 760px), (max-height: 450px) {
    --brief: 38rem;
    .mm-brief { padding-block: 1.25rem 1rem; }
    .mm-brieftext { font-size: min(1.9vw, 11.5px); line-height: 1.15; }
    .mm-brief > .unterzeile { letter-spacing: 0; }
    .mm-briefsub { margin-bottom: .25rem; }
    .mm-ziele ul { gap: .2rem; }
    .mm-ziele li { line-height: 1.18; }
    .mm-ziele li::before { top: .36rem; }
  }
}
`;

// Die Unterbrechungen der Reihe bleiben sichtbar, ohne dass ungeschriebene
// Kapitel in der Pfeilfolge landen oder wie freizuspielende Aufgaben aussehen.
function luecken(angebot) {
  const bloecke = [];
  for (const k of KAPITEL) {
    if (angebot.some(a => a.k === k)) continue;
    const letzter = bloecke.at(-1);
    if (letzter && letzter.bis + 1 === k.nr) letzter.bis = k.nr;
    else bloecke.push({ ab: k.nr, bis: k.nr });
  }
  return new Intl.ListFormat('de').format(bloecke.map(({ ab, bis }) => ab === bis ? String(ab) : `${ab} bis ${bis}`));
}

function einstieg(angebot, { id, nach }) {
  const ref = nach?.ref || id || fortschritt.zuletzt('preussen');
  const letzte = angebot.findIndex(a => a.mi.id === ref);
  if (nach?.win && letzte >= 0) {
    const weiter = angebot.findIndex((a, i) => i > letzte && !a.fertig);
    if (weiter >= 0) return weiter;
  } else if (letzte >= 0 && (id || nach || !angebot[letzte].fertig)) return letzte;
  const offen = angebot.findIndex(a => !a.fertig);
  return offen >= 0 ? offen : Math.max(0, letzte);
}

// Hier bestimmen die Stufen u.a. Sichtweite und Hochwasser. Die allgemeinen
// Hinweise auf die Goldtruhe und die Schonzeit passen dazu nicht.
const stufen = {
  1: ['Die Besatzung zehrt ihre Vorräte schneller auf.', 'Die Vorräte in der Burg reichen länger.'],
  2: ['Weniger Wachen halten Ausschau und sie sehen nicht so weit.', 'Mehr Wachen halten Ausschau und sie sehen weiter.'],
  3: ['Du brauchst weniger Ziegel. Die Nogat steigt nicht so hoch.', 'Du brauchst mehr Ziegel. Die Nogat steigt höher.'],
  9: ['Du hast mehr Gold. Der König schickt weniger Männer.', 'Du hast weniger Gold. Der König schickt mehr Männer.'],
};

function auftrag(m, { k, mi }) {
  const seite = brief(m, mi, { zeile: `Kapitel ${k.nr} · Du bist ${k.du}`, los: stufe => missionStarten(m, mi, stufe) });
  const wahl = seite.querySelector('.mm-stufe .wahl'), wort = seite.querySelector('.mm-stufenwort');
  if (stufen[k.nr]) {
    const tasten = wahl.querySelectorAll('button');
    [tasten[0].title, tasten[2].title] = stufen[k.nr];
    const hinweis = () => {
      const t = wahl.querySelector('[aria-checked=true]').title;
      if (wort.textContent !== t) wort.textContent = t;
    };
    wahl.addEventListener('keydown', hinweis);
    wahl.addEventListener('click', hinweis);
  }
  const text = seite.querySelector('.mm-brieftext'), ziele = text.querySelector('.mm-ziele');
  text.setAttribute('aria-label', `Auftrag und Vorwort zu ${mi.n}`);
  // Für die erste Handlung lieber die Anleitung zum Proben bzw. Flicken
  // als einen Vorgeschmack auf den gesamten Bau oder die Belagerung.
  const sichtbar = mi.goals.filter(z => z.txt && !z.hidden && !z.geheim);
  const anfang = sichtbar.find(z => z.f === 'proben' || z.flicke) || sichtbar.find(z => !z.opt);
  if (ziele) text.prepend(ziele);
  if (ziele && anfang?.hint) {
    const rat = h('p.bk-rat', { hidden: true, role: 'status' }, anfang.opt && h('b', 'Freiwillig · '), anfang.hint);
    const knopf = h('button.mm-wort', { type: 'button', 'aria-expanded': 'false', 'aria-keyshortcuts': 'H', onclick: () => {
      rat.hidden = !rat.hidden;
      knopf.setAttribute('aria-expanded', String(!rat.hidden));
      knopf.textContent = rat.hidden ? 'Starthilfe' : 'Hilfe schließen';
      text.scrollTop = 0;
    } }, 'Starthilfe');
    ziele.querySelector('h3').append(knopf);
    ziele.querySelector('h3').after(rat);
  }
  return seite;
}

export const preussen = {
  mache(m, args = {}) {
    // Anders als im Firngau ist hier jede vorhandene Mission sofort zugänglich.
    const angebot = KAPITEL.flatMap(k => {
      const mi = PREUSSEN.find(a => a.kapitel === k.nr);
      return mi ? [{ k, mi, fertig: !!fortschritt.von(mi.id) }] : [];
    });
    const start = einstieg(angebot, args), fehlt = luecken(angebot);
    const offen = args.nach?.win && !angebot[start].fertig ? start : angebot.findIndex(a => !a.fertig);
    const zahl = angebot.filter(a => a.fertig).length;
    const rechts = h('.mm-briefplatz.bk-re');
    let nr = -1;
    const zeilen = angebot.map(({ k, mi, fertig }, i) => {
      const dran = i === offen && zahl > 0;
      const status = fertig ? 'Vollbracht' : dran ? 'Als Nächstes' : 'Spielbar';
      const erfolg = nachweis(fortschritt.von(mi.id));
      const siegel = grund(h('b.zahl', k.nr), marke(fertig ? 'fertig' : 'offen'));
      const text = `Kapitel ${k.nr}, ${mi.n}, ${k.wo}, ${status}${dran ? ', spielbar' : ''}`;
      return h('button.bk-kap', {
        id: 'bk-' + k.nr, type: 'button', class: fertig ? 'fertig' : dran ? 'dran' : '',
        title: erfolg ? text + ' · ' + erfolg : text, 'aria-description': erfolg, 'aria-label': text,
        onclick: () => waehle(i), onfocus: () => { if (m.perTaste) waehle(i); },
      }, siegel);
    });
    const orte = ORTE.map(([name, x, y, kapitel]) => {
      const nummern = kapitel.map(n => {
        const i = angebot.findIndex(a => a.k.nr === n);
        if (i !== -1) return zeilen[i];
        const k = KAPITEL.find(k => k.nr === n);
        const text = `Kapitel ${n}, ${k.n}, ${k.wo} · Noch nicht erschienen`;
        return h('button.bk-grau', { type: 'button', disabled: true, title: text, 'aria-label': text },
          grund(h('b.zahl', n), marke('zu')));
      });
      const ziel = nummern.find(e => !e.disabled);
      const titel = ziel ? h('label.bk-name', { for: ziel.id }, name) : h('span.bk-name', name);
      return h('.bk-ort', { style: { left: x / 10 + '%', top: y / 7.6 + '%' } }, titel, h('div', nummern));
    });
    function waehle(i) {
      if (nr === i) return;
      nr = i;
      const a = angebot[i];
      fortschritt.zuletzt('preussen', a.mi.id);
      zeilen.forEach((e, j) => {
        e.classList.toggle('an', j === i);
        e.toggleAttribute('data-erst', j === i);
        e.setAttribute('aria-pressed', String(j === i));
      });
      legeBrief(rechts, auftrag(m, a));
    }
    const register = grund(h('.bk-register', {
      'data-gruppe': true, role: 'group', 'aria-label': 'Kapitel auf der Landtafel',
    }, orte), ordensland);
    const fortgang = h('.bk-stand', grund(h('i.bk-schluessel'), marke('fertig')), `${zahl} von ${angebot.length} vollbracht`);
    const legende = fehlt && h('.bk-fehlt', { title: `Kapitel ${fehlt} sind noch nicht erschienen.` },
      grund(h('i.bk-schluessel'), marke('zu')), 'Noch nicht erschienen');
    waehle(start);
    const el = rahmen(m, {
      titel: 'Die Marienburg', unter: 'Das Rechnungsbuch des Ordens · 1261 bis 1460',
      leib: [h('style', stil), register, rechts], rechts: fortgang, knoepfe: legende,
      tasten: [['← → ↑ ↓', 'Kapitel wählen'], ['Tab', 'Brief lesen'], ['Eingabe', 'zum Aufbruch'], ['H', 'Starthilfe']],
    });
    el.classList.add('mm-preussen');
    const rat = () => rechts.querySelector('.mm-ziele button');
    return {
      el, fokus: () => zeilen[nr], merkzettel: () => ({ id: angebot[nr].mi.id }),
      zurueck() {
        if (!m.dialog && rat()?.getAttribute('aria-expanded') === 'true') { rat().click(); return true; }
      },
      taste(e) {
        if (m.dialog) return;
        const t = e.target, key = e.key;
        if (key.toLowerCase() === 'h' && rat()) { if (!e.repeat) rat().click(); return true; }
        if (register.contains(t)) {
          if (key === 'Enter') { fass(rechts.querySelector('[data-los]')); return true; }
          const n = zeilen.length;
          if (key === 'ArrowRight' && nr + 1 >= n) { fass(rechts.querySelector('.mm-brieftext')); return true; }
          const i = { ArrowLeft: Math.max(0, nr - 1), ArrowRight: nr + 1, ArrowUp: (nr + n - 1) % n, ArrowDown: (nr + 1) % n, Home: 0, End: n - 1 }[key];
          if (i !== undefined) { fass(zeilen[i]); m.game.play?.('hover'); return true; }
        }
        if (key === 'ArrowLeft' && rechts.contains(t) && !t.closest('.wahl')) { fass(zeilen[nr]); return true; }
      },
    };
  },
};
