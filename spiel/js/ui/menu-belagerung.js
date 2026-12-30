// Belagerung. Der Blick geht vom eigenen Heer nach Norden, von der Burg zur anrückenden Vorhut nach Süden.
import { nachweis } from './menu-siegel.js';
import { h, svg, wahl, blaettern, knopf, lesen, merken } from './menu-kit.js';
import { grund, pergament, siegel, zitter, zug } from './menu-malen.js';
import { T, papier, strich, form, lavur } from './feder.js';
import * as L from './menu-land.js';
import { rahmen } from './menu-rahmen.js';
import { legeBrief } from './menu-kampagne.js';
import { knecht } from './menu-leute.js';
import { quader, brustwehr, schild } from './menu-stein.js';
import { STUFEN, LORDS } from './menu-daten.js';
import { ich, fortschritt, spielzeit } from './menu-stand.js';
import { icon, portrait, arms } from './art/index.js';
import { BURGHOEFE } from '../data/kern.js';
import { readPlan, DIR } from '../sim/castleplan.js';
import { BLD } from '../data/buildings.js';
import { TPS } from '../data/balance.js';
import { CASTLES } from '../data/castles.js';
import { UNITS } from '../data/units.js';
import { TEAM } from '../data/teams.js';
import { STURMBURGEN, STUNDEN, WETTER, DAUER, sturmPartie, sturmZahlen } from '../data/sturm.js';

const MERK = 'mk.belagerung', SEITEN = [['a', 'Angreifen', 'Das Heer steht, die Mauer auch noch.'], ['v', 'Verteidigen', 'Die Burg ist deine. Behalte sie.']];
// Die Klasse „an“ markiert in der Tastaturgruppe nur die gewählte Burg, nie eine ihrer Rauten.
const punkte = n => h('span.mm-schwere', { title: `Schwere ${n} von 6`, 'aria-label': `Schwere ${n} von 6` }, Array.from({ length: 6 }, (_, i) => h('i', i < n ? { class: 'voll' } : {})));
// Nur sichtbare Merkmale der ausgebauten Burg. Verborgene Fallen und die Ziele der Kundschafter bleiben offen.
const ZUGANG = {
  'gerwig-a': {
    a: 'Das einzige Tor liegt zwischen zwei Geschützen. An den Flanken ist die Mauer niedriger.',
    v: 'Beide Geschütztürme decken die Südfront. An den Flanken ist die Mauer niedrig.',
  },
  'meinloh-c': {
    a: 'Der Graben schützt das große Südtor. Im Norden steht ein kleineres Tor in der Palisade.',
    v: 'Die Zugbrücke sichert das Südtor. Am Nordtor schützt dich nur die Palisade.',
  },
  'zwiesel-b': {
    a: 'Das linke Südtor führt gleich zum Haupthof. Hinter dem rechten liegt noch ein Tor.',
    v: 'Bewache beide Südtore. Das rechte führt direkt in den Haupthof.',
  },
  'volkmar-b': {
    a: 'Jede Seite hat eine Zugbrücke. Auf jedem Tor steht ein Pechkessel.',
    v: 'Vier Zugbrücken führen über den Graben. An jedem Tor steht ein Pechkessel bereit.',
  },
  'richenza-c': {
    a: 'Die einzige Brücke führt in den Zwinger. Von dort geht es nach Westen zum inneren Südtor.',
    v: 'Zwischen Brücke und innerem Südtor liegt der Zwinger. Die beiden Mangen stehen auf den Bastionen.',
  },
  'irmhild-c': {
    a: 'Die drei Südtore liegen versetzt. Im Norden schützt eine Mange die einzelne Mauer.',
    v: 'Im Süden führen drei Tore im Zickzack zum Hof. Im Norden hält nur der innere Ring.',
  },
};

// Randzeichnung des Kriegsbuchs. Sie folgt der eigenen Farbe, auch wenn beide Seiten dieselbe Hausfarbe hätten.
function randbild(g, w, H, angriff, farbe) {
  const f = Math.min(w / 210, H / 124);
  g.save(); g.translate(w / 2, H * .5 + 59 * f); g.scale(f, f);
  L.huegel(g, -28, -10, 78, 20, { seed: 3 });
  L.huegel(g, 33, -10, 60, 16, { seed: 7 });
  const mann = (x, y, mit) => knecht(g, x, y, 65, { mit, kleid: farbe });
  if (angriff) {
    L.fahne(g, -59, -56, 55, farbe);
    form(g, [[-101, -11], [-59, -77], [-17, -11]], T.hell, 1.3);
    form(g, [[-59, -77], [-17, -11], [-53, -7]], T.tief, 1);
    form(g, [[-74, -9], [-58, -45], [-53, -7]], T.tinte, 1);
    for (const x of [-96, -84, -30]) strich(g, [[-59, -77], [x, -12]], 1.1, T.umbra);
    // Die Zeltbahn ist am Saum mit den Farben der eigenen Herrschaft eingefasst.
    for (const [a, b] of [[-98, -74], [-53, -20]]) {
      strich(g, [[a, -15], [b, -14]], 2.4, farbe, 2, false);
      strich(g, [[a, -17], [b, -16]], .75, T.gold, 1, false);
    }
    mann(-10, -12, 'spiess'); mann(19, -6, 'schwert'); mann(54, -13, 'bogen');
    L.streu(g, 14, -94, -9, 94, 1);
  } else {
    L.fahne(g, -80, -28, 88, farbe);
    mann(-35, -15, 'spiess'); mann(-8, -15, 'bogen'); mann(42, -15, 'armbrust');
    quader(g, [[-87, -32], [76, -32], [76, -5], [-87, -5]], { lage: 8 });
    brustwehr(g, -5.5, -32, 163, { n: 7, z: 10, br: 8 });
    schild(g, -5, -30, 18, farbe);
  }
  g.restore();
}

// Schrägansicht unmittelbar aus den Bauzügen. Die letzte Bauphase ersetzt den früheren Mauerzug.
// Anders als eine Spielkarte zeigt das Blatt weder verborgene Gruben noch vermeintlich sichere Wege.
function burgplan(g, w, H, S, angriff, farbe) {
  const plan = readPlan(S.id), mauern = new Map(), graben = [];
  for (const [k, t, x] of plan.C.steps) {
    if (k === 'wall') for (let i = 1; i < x.length; i++) {
      const A = x[i - 1], B = x[i];
      mauern.set([A, B].sort().join('/'), { A, B, t });
    }
    if (k === 'moat') graben.push(t);
  }
  const bauten = plan.blds.filter(b => BLD[b.t].gate || BLD[b.t].tower || b.t === 'bridge' || b.t === 'bannerpole')
    .map(b => ({ t: b.t, r: b.rot, x: b.x + (b.w - 1) / 2, z: b.z + (b.d - 1) / 2, aussen: b.f === plan.out }));
  // Von der anderen Seite der Diagonale bleibt das Brückentor neben dem inneren Turm der Salzbastion sichtbar.
  const schraege = S.id === 'richenza-c' ? .4 : -.23, blick = angriff ? 1 : -1;
  const proj = ([x, z]) => [blick * (x + z * schraege), blick * z * .66];
  const rand = [...mauern.values()].flatMap(m => [m.A, m.B]).concat(graben.flat()).map(proj);
  const x = rand.map(p => p[0]), y = rand.map(p => p[1]), l = Math.min(...x), r = Math.max(...x), a = Math.min(...y), b = Math.max(...y);
  const f = Math.max(1, Math.min(w * .84 / (r - l + 5), (H - 84) / (b - a + 9)));
  const punkt = p => { const [u, v] = proj(p); return [w / 2 + f * (u - (l + r) / 2), H / 2 + (angriff ? -4 : 42) + f * (v - (a + b) / 2)]; };
  const q = Math.min(13, f), reihe = [], stelle = (y, malen) => reihe.push({ y, malen });
  const staffel = () => { for (const e of reihe.sort((a, b) => a.y - b.y)) e.malen(); reihe.length = 0; };
  const linie = (P, farbe, dicke) => { zug(g, P); g.lineWidth = dicke; g.strokeStyle = farbe; g.stroke(); };
  // Vor den Außentoren läuft die Fahrspur aus. Ein Tor zwischen zwei Höfen hat keinen Weg ins Freie.
  for (const t of bauten) if (t.aussen) {
    const [dx, dz] = DIR[t.r], weg = d => punkt([t.x + d * dx, t.z + d * dz]);
    const bruecke = bauten.some(b => b.t === 'bridge' && b.r === t.r);
    const ende = bruecke ? 9 : 6.5;
    L.weg(g, [weg(0), weg(ende * .55), weg(ende)], { breite: q * 1.8 });
  }
  // Die Grabenbänder teilen sich eine Uferlinie. Die Bohlen der Zugbrücken kommen darüber.
  for (const [ton, dicke] of [[T.umbra, 2.35], [T.wasser, 1.95]]) {
    for (const P of graben) linie(zitter(P.map(punkt), .9, 6, 8), ton, q * dicke);
  }
  // Licht auf dem Wasser in kurzen, waagerechten Federzügen.
  const ufer = (graben[0] || []).map(punkt);
  for (let i = 1; i < ufer.length; i++) {
    const [x, y] = ufer[i - 1], dx = ufer[i][0] - x, dy = ufer[i][1] - y, n = Math.hypot(dx, dy) / 11;
    for (let j = 0; j < n; j++) {
      const X = x + dx * j / n + Math.sin(j * 7 + i) * 2, Y = y + dy * j / n + Math.cos(j * 4 + i) * 2;
      strich(g, [[X - 3, Y], [X + 4, Y]], 1.1, T.hell);
    }
  }
  for (const { A, B, t } of mauern.values()) {
    const p = punkt(A), u = punkt(B), h = q * (t === 'wall' ? 1.85 : 1.12);
    const schatten = Math.abs(p[0] - u[0]) < Math.abs(p[1] - u[1]);
    lavur(g, [p, u, [u[0] + h * .55, u[1] + h * .34], [p[0] + h * .55, p[1] + h * .34]], T.umbra, { a: .4, rand: 0 });
    stelle((p[1] + u[1]) / 2, () => {
      L.wandstueck(g, p, u, h, { z: q * .34, stein: t === 'palisade' ? T.holz : T.putz, schatten });
      if (schatten) {
        const krone = [p, u].map(([x, y]) => [x, y - h]);
        linie(krone, T.tinte, q * .68 + 1.6); linie(krone, t === 'palisade' ? T.holz : T.stein, q * .68);
        L.pfad(g, krone, { w: q * .12, ab: q * .84, farbe: T.hell });
      }
    });
  }
  const hof = BURGHOEFE[S.id];
  for (const [t, x, z, r] of [...hof.lager, ...hof.hof]) {
    if (!['house', 'barracks', 'granary', 'inn', 'chapel', 'siegeyard', 'guild', 'smith', 'armoury'].includes(t)) continue;
    const [b, d] = BLD[t].s, [X, Y] = punkt([x + ((r & 1 ? d : b) - 1) / 2, z + ((r & 1 ? b : d) - 1) / 2]);
    stelle(Y, () => L.haus(g, X, Y + q, q * 4.25, { dach: t === 'granary' || t === 'armoury' ? T.grau : x % 2 ? T.holz : T.krapp, seed: x * 7 + z, rauch: t === 'smith' }));
  }
  const [X, Y] = punkt([0, 0]);
  stelle(Y + q, () => L.burg(g, X, Y + 3 * q, 11 * q, { art: S.art, farbe }));
  staffel(); // Türme und Tore unterbrechen auch lange Mauerzüge, deren Mitte weiter vorn liegt.
  for (const { t, r, x, z, aussen } of bauten) {
    const [X, Y] = punkt([x, z]);
    if (t === 'bridge') {
      const holz = (i, j) => punkt([x + (r & 1 ? j : i), z + (r & 1 ? i : j)]);
      form(g, [holz(-1, -2.6), holz(1, -2.6), holz(1, 2.6), holz(-1, 2.6)], T.ocker, 1.5);
      for (let j = -2; j <= 2; j += .55) strich(g, [holz(-1, j), holz(1, j)], .85);
    } else if (BLD[t].gate) {
      stelle(Y + q, () => {
        const d = t === 'gate2' ? 4.8 : 3.4;
        L.tor(g, X, Y + q * .6, q * d, q * 3, { stein: t === 'gateWood' ? T.holz : T.hell, farbe, zu: 1 });
        if (aussen) L.fahne(g, X - q, Y - q * 2.4, q * 4, farbe);
      });
    } else if (t === 'bannerpole') stelle(Y, () => L.fahne(g, X, Y, q * 1.9, farbe));
    else {
      const turm = t === 'towerRd' || t === 'towerGr' || t === 'turret' ? L.turm : L.vierkant;
      const gross = BLD[t].tower > 1, holz = t === 'lookout';
      stelle(Y + q, () => turm(g, X, Y + q * .7, q * (1.05 + BLD[t].tower * .86), q * (gross ? 3.95 : 2.55),
        { dach: gross ? 'zinne' : holz ? 'zelt' : 'kegel', df: T.grau, holz, fenster: 1 }));
    }
  }
  staffel();
}

function lagebild(g, w, H, S, angriff, farbe) {
  papier(g, 0, 0, w, H, { seed: 9, fleck: 0, falze: [['s', .32]] });
  g.save(); g.translate(w * .32, 0);
  const W = w * .68;
  L.streu(g, 85, 24, 28, W - 26, H - 25, (x, y) => Math.abs(x - W * .5) > W * .32 || Math.abs(y - H * .5) > H * .33);
  for (const [x, y, seed] of [[.095, .19, 3], [.932, .81, 5], [.945, .72, 8], [.055, .27, 9]]) {
    const F = L.forst(W * x, H * y, W * .048, H * .052, { h: 25, laub: .48, seed });
    F.ton(g); L.wald(g, F.B);
  }
  burgplan(g, W, H, S, angriff, farbe);
  g.translate(W - 51, 56); if (!angriff) g.rotate(Math.PI);
  L.windrose(g, 0, 0, 27);
  g.restore();
  L.rahmenleiste(g, w, H, { b: 10 });
}

const stil = `
.mm-belagerung .mm-sturmfeld { overflow: hidden; color: var(--tinte); }
.mm-belagerung .mm-lage { position: absolute; inset: 6% 70.5% 5% 3%; display: flex; flex-direction: column; gap: .75rem; font-size: 1.1875rem; line-height: 1.22; text-wrap: pretty; }
.mm-belagerung .mm-lage h3 { font-size: 2.25rem; color: var(--zinnober-dunkel); border-bottom: 2px solid currentColor; padding-bottom: .5rem; }
.mm-belagerung .mm-lage p { margin: 0; }
.mm-belagerung .mm-posten { position: relative; flex: 1; min-height: 0; }
.mm-belagerung .mm-sueden { position: absolute; left: 66%; transform: translateX(-50%); bottom: 4.5%; font: 600 1.375rem/1.1 var(--schrift-titel); color: var(--zinnober-dunkel); }
.mm-belagerung.verteidigt .mm-sueden { bottom: auto; top: 4.5%; }
.mm-belagerung .mm-briefsub { color: var(--zinnober-dunkel); font-style: normal; font-size: 1.125rem; font-weight: 700; }
.mm-belagerung .mm-sturmwahl { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.mm-belagerung.verteidigt .mm-sturmwahl { grid-template-columns: 1.26fr .85fr 1.08fr; gap: .375rem; }
.mm-belagerung .mm-sturmwahl .mm-zeile { display: grid; grid-template-columns: minmax(0, 1fr); gap: .15rem; min-width: 0; }
.mm-belagerung.verteidigt .mm-sturmwahl .mm-blatt { grid-template-columns: 1.375rem minmax(0, 1fr) 1.375rem; font-size: 1rem; }
.mm-belagerung .mm-sturmbrief .mm-brieftext { display: flex; flex-direction: column; padding-bottom: .125rem; }
.mm-belagerung .mm-sturmbrief .mm-brieftext > * { flex: none; }
.mm-belagerung .mm-sturmbrief .mm-heer, .mm-belagerung .mm-sturmbrief .mm-brieftext::after { margin-top: auto; }
.mm-belagerung .mm-sturmbrief .mm-brieftext::after { content: ''; }
.mm-belagerung .mm-sturmwahl .mm-blatt { width: 100%; }
.mm-belagerung .mm-sturmbrief .mm-rede { line-height: 1.24; margin-bottom: .5rem; }
.mm-belagerung .mm-sturmbrief .mm-stufe { padding-top: .625rem; border: 0; }
.mm-belagerung .mm-sturmbrief .mm-sturmwahl { margin-top: .25rem; padding-top: .375rem; }
.mm-belagerung .mm-sturmbrief .mm-blatt:focus-visible { outline-color: var(--zinnober); }
.mm-belagerung .mm-sturmbrief .mm-brieftext .mm-heer h3 { margin-top: .25rem; }
.mm-belagerung .mm-sturmbrief .mm-stufenwort { margin-top: .25rem; }
.mm-belagerung .mm-sturmbrief .mm-trupp { min-width: 3rem; }
.mm-belagerung .mm-sturmbrief .mm-heerliste { gap: .2rem .375rem; }
.mm-belagerung .mm-sturmbrief .mm-brieffuss { padding-top: .5rem; }
.mm-belagerung .mm-briefplatz { container-type: size; }
@container (max-height: 41rem) {
  .mm-belagerung .mm-sturmbrief { padding-block: 1.25rem 1rem; }
  .mm-belagerung .mm-sturmbrief > .wahl { margin-bottom: .375rem; }
  .mm-belagerung .mm-sturmbrief .mm-rede { line-height: 1.18; margin-bottom: .25rem; }
}
@media (max-height: 410px) {
  .mm-belagerung .mm-sturmbrief .mm-briefsub { margin-bottom: .125rem; }
  .mm-belagerung .mm-sturmbrief .mm-stufe, .mm-belagerung .mm-sturmbrief .mm-brieffuss { padding-top: .25rem; }
  .mm-belagerung .mm-sturmbrief .mm-rede { grid-template-columns: 4.125rem 1fr; gap: .5rem; }
  .mm-belagerung .mm-sturmbrief .mm-brieftext .mm-heer h3 { margin: .125rem 0 .0625rem; }
}
@media (max-height: 540px) {
  .mm-belagerung .mm-sturmbrief .mm-brieftext { mask-image: none; }
}
@media (max-width: 1000px) {
  .mm-belagerung .mm-sturmbrief > .wahl > button, .mm-belagerung .mm-sturmbrief .mm-brieffuss .knopf { font-size: min(1.9vw, max(14px, 1.25rem)); }
  .mm-belagerung .mm-sturmbrief .mm-briefsub { font-size: min(1.5vw, max(12px, 1.125rem)); }
}
`;

function truppen(Z, titel, geraet = []) {
  const posten = { ...Z };
  for (const t of geraet) posten[t] = (posten[t] || 0) + 1;
  return h('.mm-heer', h('h3', titel), h('.mm-heerliste', Object.entries(posten).filter(([t]) => UNITS[t]).map(([t, n]) => {
    const name = `${n} ${n === 1 ? UNITS[t].n : UNITS[t].pl}`;
    return h('span.mm-trupp', { title: name, role: 'img', 'aria-label': name, class: geraet.includes(t) ? 'geraet' : '' }, svg(icon(t, { size: 26 })), h('b.zahl', n));
  })));
}

function frist(M) {
  if (M.lauf) return h('p', h('b', `Nach ${M.lauf.erste / TPS} Sekunden`), ' rückt die Vorhut an. Dein Burgherr muss überleben.');
  const regel = M.fail[0].of, ab = regel.find(r => r.k === 'time'), zahl = regel.find(r => r.k === 'units' && r.below);
  return h('p', h('b', `Nachschub nach ${M.nachschub.map(t => t / TPS / 60).join(' und ')} Min.`),
    h('br'), `Ab ${spielzeit(ab.n)} verlierst du mit weniger als ${zahl.n} Kämpfern.`);
}

const seitenname = seite => seite === 'a' ? 'Angriff' : 'Verteidigung';
const ziel = M => M.lauf && !M.lauf.endlos ? `${M.goals[0].n} Wellen abwehren` : M.goals[0].txt;
const zeile = (n, e) => h('.mm-zeile', h('span', n), e);
export const belagerung = {
  mache(m, args = {}) {
    const st = { burg: STURMBURGEN[0].id, seite: 'a', stufe: 2, stunde: 'abend', wetter: 'klar', wellen: 3, ...lesen(MERK, {}), ...(args.wahl || {}) };
    let nr = Math.max(0, STURMBURGEN.findIndex(b => b.id === st.burg));
    st.burg = STURMBURGEN[nr].id;
    if (st.seite !== 'v') st.seite = 'a';
    if (!STUFEN.some(s => s.id === st.stufe)) st.stufe = 2;
    if (!STUNDEN.some(([s]) => s === st.stunde)) st.stunde = 'abend';
    if (!WETTER.some(([w]) => w === st.wetter)) st.wetter = 'klar';
    if (!DAUER.some(([d]) => d === st.wellen)) st.wellen = 3;

    const partie = () => sturmPartie({ ...st, ich: { name: ich.name, sex: ich.sex, color: ich.color, arms: ich.arms } });
    const los = () => { merken(MERK, st); m.beginne(partie()); };
    const B = h('.mm-briefplatz'), bild = h('.mm-sturmfeld');
    const K = STURMBURGEN.map((S, i) => {
      const C = CASTLES[S.id], l = LORDS[C.lord];
      const wachs = grund(h('span.mm-burgsiegel', { 'aria-hidden': true }),
        (g, w, H) => siegel(g, w / 2, H * .47, Math.min(w, H) * .425, { seed: i + 1 }));
      return h('button.mm-burgkarte', {
        type: 'button', onclick: e => { e.currentTarget.focus({ preventScroll: true }); waehle(i); }, onfocus: () => { if (m.perTaste) waehle(i); },
      }, l?.arms && svg(arms(l.arms, { size: 68 }), 'mm-burgwappen'),
      h('span.mm-burgname', h('b', C.n), h('span.mm-burgherr', h('small', (l?.kurz || l?.n || '').replace(/^Die /, '')), punkte(i + 1))), wachs);
    });
    const register = grund(h('.mm-burgen', { 'data-gruppe': true, role: 'group', 'aria-label': 'Burg wählen' }, K),
      (g, w, H) => pergament(g, w, H, { seed: 40, rand: 3, riss: .4, alt: .48, ton: '#e1cda3' }), { rand: 3 });

    function maleLage(S, setup) {
      const a = st.seite === 'a', farbe = pl => TEAM[setup.players[pl].color]?.hex || T.lasur;
      const rand = grund(h('.mm-posten'), (g, w, H) => randbild(g, w, H, a, farbe(0)));
      const blatt = grund(h('.mm-lageplan', { role: 'img', 'aria-label': `${CASTLES[S.id].n}, Blick nach ${a ? 'Norden' : 'Süden'}`,
        style: { position: 'absolute', inset: '0' } }), (g, w, H) => lagebild(g, w, H, S, a, farbe(a ? 1 : 0)));
      bild.replaceChildren(blatt, h('.mm-lage', h('h3', seitenname(st.seite)), h('p', ZUGANG[S.id][st.seite]), rand, frist(setup.mission)),
        h('span.mm-sueden', a ? '↑  Dein Heer im Süden' : 'Vorhut aus Süden  ↓'));
      K.forEach((k, j) => {
        const c = CASTLES[STURMBURGEN[j].id], fertig = fortschritt.von(`sturm-${st.seite}-${STURMBURGEN[j].id}`);
        k.classList.toggle('an', j === nr); k.toggleAttribute('data-erst', j === nr);
        k.setAttribute('aria-pressed', j === nr);
        k.setAttribute('aria-label', `${c.n}, ${LORDS[c.lord]?.kurz || LORDS[c.lord]?.n || ''}, ${seitenname(st.seite)}, Schwere ${j + 1} von ${K.length}${fertig ? ', vollbracht' : ''}`);
        const wachs = k.querySelector('.mm-burgsiegel');
        wachs.hidden = !fertig;
        wachs.title = nachweis(fertig);
        k.setAttribute('aria-description', wachs.title);
      });
      el.classList.toggle('verteidigt', !a);
    }

    function brief(S, setup) {
      const C = CASTLES[S.id], l = LORDS[C.lord], a = st.seite === 'a', Z = sturmZahlen(S.id, st.seite, st.stufe);
      const f = fortschritt.von(setup.ref), auftrag = h('p.mm-briefsub', { 'aria-live': 'polite' }, ziel(setup.mission));
      const merke = (k, v) => { st[k] = v; merken(MERK, st); };
      const dauer = !a && blaettern(DAUER, st.wellen, v => {
        merke('wellen', v); auftrag.textContent = ziel(partie().mission);
      }, { name: 'Dauer' });
      const blatt = h('.mm-brief.mm-sturmbrief',
        wahl(SEITEN, st.seite, v => { merke('seite', v); neu('Seite'); }, { name: 'Seite', art: 'gross' }),
        h('h2', C.n), auftrag,
        h('.mm-brieftext.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Brief' },
          h('.mm-rede', h('span.bildnis', { html: portrait(a ? C.lord : 'burgwart', a ? 'zornig' : 'neutral', { size: 96 }) }),
            h('div', h('b', a ? l?.kurz || l?.n : 'Utz Riegel'), h('p', a ? S.a : S.v))),
          truppen(Z.eigen, a ? 'Dein Heer' : 'Deine Besatzung', Z.geraet), truppen(Z.fremd, a ? 'In der Burg' : 'Die erste Welle')),
        h('.mm-sturmwahl',
          zeile('Stunde', blaettern(STUNDEN.map(s => [s[0], s[1], s[3]]), st.stunde, v => merke('stunde', v), { name: 'Stunde' })),
          zeile('Wetter', blaettern(WETTER.map(w => [w[0], w[1], w[4]]), st.wetter, v => merke('wetter', v), { name: 'Wetter' })),
          dauer && zeile('Dauer', dauer)),
        h('.mm-stufe', wahl(STUFEN.map(s => [s.id, s.n, s.d]), st.stufe, v => { merke('stufe', v); neu('Schwierigkeit'); }, { name: 'Schwierigkeit' }),
          h('p.mm-stufenwort', `${setup.players[0].gold.toLocaleString('de-DE')} Gold zu Beginn`)),
        h('.mm-brieffuss', f ? h('.mm-erledigt', { title: nachweis(f) }, h('span', h('b', 'Vollbracht'), h('br'), `${STUFEN.find(s => s.id === f.stufe)?.n || ''}, ${spielzeit(f.t)}`)) : h('span'),
          knopf(a ? 'Angriff beginnen' : 'Burg verteidigen', { art: 'haupt gross', on: los, 'data-los': true,
            'aria-label': `${a ? 'Angriff beginnen' : 'Burg verteidigen'} – ${C.n}` })));
      return grund(blatt, (g, w, H) => pergament(g, w, H, { seed: 5 + nr, rand: 7, falten: 2 }), { rand: 9 });
    }

    function neu(fokus) {
      const S = STURMBURGEN[nr], setup = partie();
      if (fokus !== 'Schwierigkeit') maleLage(S, setup);
      legeBrief(B, brief(S, setup));
      if (fokus) B.querySelector(`[aria-label="${fokus}"]`)?.focus({ preventScroll: true });
    }
    function waehle(i) {
      if (i === nr) return;
      nr = i; st.burg = STURMBURGEN[i].id; merken(MERK, st); neu();
    }
    const el = rahmen(m, { titel: 'Belagerung', unter: 'Wähle die Burg und entscheide, auf welcher Seite du kämpfst',
      leib: [h('style', stil), h('.mm-sturmlinks', bild, register), B],
      tasten: [['← → ↑ ↓', 'Burg wählen'], ['Tab', 'Seite wählen'], ['Eingabe', 'zum Startknopf']] });
    el.classList.add('mm-belagerung'); neu();
    return { el, fokus: () => K[nr], merkzettel: () => ({ wahl: { ...st } }), taste: e => {
      if (!e.target.classList?.contains('mm-burgkarte')) return;
      const sprung = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key];
      if (sprung) {
        K[(nr + sprung + K.length) % K.length].focus({ preventScroll: true });
        return true;
      }
      if (e.key === 'Enter') {
        B.querySelector('[data-los]')?.focus({ focusVisible: true }); return true;
      }
    } };
  },
};
