// Schlussblatt der Partie. Das Buch dieser Runde liegt in flags, das der früheren in opt.
// Für die eigene Entscheidung zählt nur die laufende Runde, auch beim erneuten Spielen.
import { nextMission } from '../data/campaign.js';
import { WEEK } from '../data/balance.js';
import { measure, ok } from '../sim/mission.js';
import { zeilen } from '../sim/wende.js';
import { ORTE, legeLand } from './menu-tafel.js';
import { fluss, haus, mauer, weg } from './menu-land.js';
import { leinwand } from './menu-malen.js';
import { h, rem, z0 } from './hud-core.js';
import { RANG } from './hud-info.js';
import { arms, portrait } from './art/index.js';
import { figur } from './hud-melden.js';
import { lineButton } from './voice-playback.js';

export function kuerZeilen(w, mi) {
  if (!w.mission || (mi?.kind !== 'story' && mi?.kind !== 'eco')) return [];
  return w.mission.goals.filter(g => g.opt && !g.weg && !g.aus).map(g => {
    // Bei einer Niederlage kann die letzte Zielprüfung ausfallen. Nur Halteziele
    // brauchen den Endwert. Einmal Erreichtes steht auch nach dem Laden in done.
    const erfuellt = g.keep ? ok(w, g) : !!g.done;
    let text = g.txt.replace(/^Kür:\s*/, '').replace(/^./, c => c.toUpperCase());
    if (g.k === 'stat' && g.s === 'lost' && g.below)
      text = `${z0(measure(w, g)[0])} gefallen, höchstens ${z0(g.n - 1)} erlaubt`;
    if (g.keep && g.k === 'people')
      text = `${z0(measure(w, g)[0])} Einwohner am Ende (mindestens ${z0(g.n)})`;
    if (g.keep && g.k === 'pop') text = `Am Ende mindestens ${z0(g.n)} Stimmungspunkte`;
    return { erfuellt, text };
  });
}

export function kuer(zeilen) {
  if (!zeilen.length) return null;
  return h('section', { style: { display: 'grid', 'grid-template-columns': '18rem minmax(0, 1fr)', gap: '1.75rem', 'align-items': 'center', 'border-top': '1px solid var(--linie)', 'margin-top': '.5rem', padding: '.625rem .5rem .125rem' } },
    h('h3', { style: { 'text-align': 'center' } }, 'Deine Kür'),
    h('div', zeilen.map(({ erfuellt, text }) => h('div', { style: { display: 'grid', 'grid-template-columns': '4.375rem minmax(0, 1fr)', gap: '.625rem' } },
      erfuellt ? h('b.plus', 'Erfüllt') : h('b.minus', 'Verfehlt'), h('span', text)))));
}

export function schlussreden(w, mi) {
  // Nach einem früheren Sieg kann im Buch z.B. noch „gewartet“ stehen,
  // obwohl Firnegg diesmal erstürmt wurde. Nur für die Anzeige ausblenden.
  const buch = w.opt.buch;
  if (mi?.buch === 'buch-firngau' && buch?.notiz) {
    const notiz = Object.fromEntries(Object.entries(buch.notiz).filter(([k]) => !k.startsWith(mi.id + '.')));
    w = Object.assign(Object.create(w), { opt: { ...w.opt, buch: { ...buch, notiz } } });
  }
  return zeilen(mi?.outro, w).map(o => typeof o === 'string' ? { txt: o } : o)
    .filter(o => !o.szene || !globalThis.szenen?.gelaufen(o.szene));
}

// Auch eine ausgefallene Verstärkung hat einen erledigten Auslöser. Darum
// dieselbe Buchbedingung wie beim Ausführen der Truppenaktion prüfen.
export function marktbrugg(w) {
  const saetze = [], ende = w.over?.t ?? w.t;
  for (const t of w.mission.trig || []) {
    if (!t.done || t.at === undefined || t.at > ende) continue;
    for (const a of t.do) {
      const b = a.ohne;
      if (b?.k !== 'buch' || !b.below || ok(w, b)) continue;
      if (b.f === 'm07.scheune' && a.a === 'units' && (a.who ?? 0) === 0 && a.units.ranger === 4)
        saetze.push('In Seligenwang öffnetest du die Scheune. Burga brachte dir vier Waldschützen.');
      if (a.a !== 'wave') continue;
      if (b.f === 'm12.brief' && a.who === 1)
        saetze.push('Dein zweiter Brief aus Lotrecht trieb Volkmar an Irmhilds Seite.');
      if (a.who !== 2) continue;
      const zeit = `${z0(t.at / WEEK)} Wochen`, trupp = `${z0(Object.values(a.units).reduce((n, m) => n + m, 0))} Mann`;
      if (b.f === 'm04.tanz') saetze.push(`Dein Tanzgast Meinloh aus Lautenbruck kam schon nach ${zeit} mit ${trupp}.`);
      if (b.f === 'm04.verrat') saetze.push(`Dein Verrat in Lautenbruck saß tief. Meinloh kam erst nach ${zeit} mit ${trupp}.`);
    }
  }
  return saetze;
}

function eintrag(w, id) {
  const jetzt = w.flags.buch || {}, damals = w.opt.buch?.notiz || {}, p = w.pl[0];
  switch (id) {
    case 'p01':
      return 'Mit Korbinians Werkzeugwagen und den Steinmetzen aus dem Zunfthof durch das Osttor von Hofstatt entkommen.';
    case 'p02':
      if (jetzt['p02.wiege']) return 'In der Rauschachklamm den Siedlerwagen samt Wiege vor den Wegelagerern herausgehauen.';
      if (jetzt['p02.kasse']) return 'Ortliebs Zollstelle am Pass ausgeräumt und das Gefolge unterwegs mit den befreiten Knechten verstärkt.';
      return 'Durch die Rauschachklamm bis ins Vorland von Zinnwart durchgebrochen.';
    case 'p03':
      return 'Die überwucherte Ruine Zinnwart von den angeheuerten Freiknechten geräumt und das Mutterwappen aufgestellt.';
    case 'm01': {
      const vorlauf = damals['p02.wiege'] ? 'Die Familie aus der Klamm zog gleich mit ein. ' : damals['p02.kasse'] ? 'Vom Zollhaus am Pass lag noch Silber in der Truhe. ' : '';
      const dach = jetzt['m01.balken'] ? 'Im Dachstuhl steckt die Eiche aus der alten Nordwand.' : jetzt['m01.wand'] ? 'Für den Dachstuhl habt ihr frisches Holz geschlagen. Die Nordwand blieb stehen.' : '';
      return `${vorlauf}In Zinnwart wohnen jetzt ${z0(p.people)} Menschen. ${dach}`.trim();
    }
    case 'm03':
      if (damals['m01.balken']) return 'Wo Korbinian die Balken aus der Nordwand zog, habt ihr den Ring wieder geschlossen.';
      if (damals['m01.wand']) return 'An der alten Nordwand, die du damals geschont hast, stand diesmal ein Turm mehr.';
      break;
    case 'm04':
      if (jetzt['m04.tanz']) return 'Am Ende der Fehde stand ein Tanz. Meinloh war dein Gast.';
      if (jetzt['m04.verrat']) return 'Meinloh öffnete das Tor für seine Gäste. Du gabst Utz das Zeichen zum Angriff.';
      if (jetzt['m04.anstand']) return 'Deine Leute verließen den Hof als Gäste. Utz hatte sich das Maß für zwei Leitern gemerkt.';
      break;
    case 'm07':
      if (jetzt['m07.scheune']) return 'In deiner Scheune schliefen Burga, elf von ihren Leuten und ein Hund.';
      if (jetzt['m07.brot']) return 'Aus dem Kornspeicher ging Wegzehrung an Burgas Leute. Die Scheune blieb ihnen verschlossen.';
      if (jetzt['m07.tor']) return 'Du hast Burga und ihre Leute abgewiesen. Im Frühjahr fehlte einer von den zwölf.';
      break;
    case 'm10':
      if (damals['m07.scheune']) return 'Burga führte fünf Waldschützen zum Kargenstein. Der fünfte kam mit, weil du damals die Scheune geöffnet hattest.';
      break;
    case 'm12':
      if (jetzt['m12.gestanden']) return 'Vier Wochen führte Utz die Bücher, während Mechthild bei Volkmar als Zeugin blieb.';
      if (jetzt['m12.brief']) return 'Mechthild schrieb ein zweites Mal. Volkmar maß das Siegel nach und strich die Gebühr von zwölfhundert Gold.';
      if (jetzt['m12.geschwiegen']) return 'Du hast geschwiegen. Für die Prüfung der vier Artikel gingen zwölfhundert Gold an Volkmar.';
      break;
    case 'm14':
      if (jetzt['m14.gewartet']) return 'Zwölf Wochen hielten deine Wachen die drei Dörfer. Dann öffnete Irmhild die Tore, und du gingst zu Fuß hinauf.';
      break;
    case 'm15':
      return damals['m07.scheune'] ? 'Zwei der acht Waldschützen am linken Flügel hatten im Winter von Seligenwang in deiner Scheune übernachtet.' : 'Von Lodenried bis zum Fährhof ist die Straße für die Heimkehrenden frei.';
    case 'f4': return `Haferschwand zählt jetzt ${z0(p.people)} Menschen und ${z0(p.homes)} Schlafplätze.`;
  }
}

// Dieselben Ortszeichen wie auf der Landtafel. In der ersten Urkunde ist Zinnwart
// noch keine ausgebaute Festung. Die drei Dächer stehen vor der alten Mauer.
function ortsbild(ort, id, w) {
  const [canvas, g] = leinwand(288, 168, 2);
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.width = '100%';
  const berg = ort.art === 'firn' || ort.kloster;
  const tal = ort.dorf || ort.stadt;
  if (id === 'm15') fluss(g, [[6, 125, 3], [71, 140, 19], [146, 132, 8], [218, 147, 20], [282, 126, 3]]);
  weg(g, [[143, 111], [149, 129], [118, 148], [84, 157]], { breite: 5 });
  legeLand(g, {
    berge: tal ? [] : berg ? [[82, 91, 126, 77, 3], [201, 88, 125, 65, 5]] : [[87, 94, 132, 44, 8], [181, 91, 139, 59, 2]],
    waelder: tal ? [[77, 99, 60, 19, 0.64, 34], [219, 101, 48, 16, 0.35, 38]] :
      [[51, 108, 38, 17, 0.2, 27], [232, 103, 37, 19, 0.12, 31]],
    orte: id === 'm01' || id === 'p03' ? [] : [{ ...ort, x: 144, y: 125, b: ort.art ? 112 : 160 }],
  });
  if (id === 'p03') mauer(g, 84, 96, 123, 17);
  if (id === 'm01') {
    if (w.flags.buch?.['m01.wand']) mauer(g, 84, 96, 123, 17);
    haus(g, 141, 107, 64, { rauch: 1 });
    haus(g, 84, 125, 52, { seed: 3 });
    haus(g, 187, 131, 57, { seed: 4, rauch: 1 });
  }
  return canvas;
}

function ausgang(mi, pr, sieg) {
  if (!sieg) return 'Niederlage';
  if (pr) return pr === 'ton' ? 'Einzug' : 'Abzug';
  if (mi?.id === 'm14') return 'Belehnung mit dem Firngau';
  if (mi?.id === 'm15') return 'Ende der Kampagne';
  if (mi?.kind === 'tutorial') return 'Übung bestanden';
  if (mi?.kind === 'story' || mi?.kind === 'eco') return 'Auftrag erfüllt';
  return 'Sieg';
}

export function urkundenkopf(H, e, datum, dauer) {
  const { p, w, game } = H, mi = game.setup?.mission, pr = w.flags.pr;
  const ort = ORTE[mi?.ort]?.n || mi?.ort?.n || w.map.name;
  const herr = pr || game.setup?.kind === 'marienburg' ? p.name : [RANG(p), p.name !== 'Burgherr' && p.name].filter(Boolean).join(' ');
  const titel = e.draw ? 'Unentschieden' : ausgang(mi, pr, e.win);
  // Die Firngau-Briefe haben feste Jahreszeiten. Eine lange Partie kann
  // rechnerisch über den Zeitpunkt des nächsten Briefs hinausgehen.
  const firngau = mi?.kind === 'story' && !pr && !w.flags.kal;
  const schauplatz = mi?.n || ort || 'Freies Spiel';
  const zeile = [mi?.n && mi.n !== ort && ort, !firngau && datum, 'Spielzeit ' + dauer].filter(Boolean);
  // Das Bild zeigt die Heimkehr des Boten oder den Blick zurück ins Land.
  // Der tatsächliche Ausgang steht in der Überschrift, auch beim Unentschieden.
  const motiv = e.draw ? 'fluss' : !e.win ? 'm13' : mi?.kind === 'eco' ? 'm09' : 'tor';
  return h('header.eu-k',
    h('.eu-banner', { data: { motiv } },
      h('span.wapp', { html: rem(arms(p.arms || H.wappen(p), { size: 80 })) }),
      h('div.eu-ausgang', h('h1' + (titel.length > 12 ? '.lang' : ''), titel), h('b', schauplatz))),
    h('.eu-datum', h('b', herr), h('span', zeile.join(' · '))));
}

export function nachwort(H, lines) {
  const { game, w } = H, mi = game.setup.mission, ort = ORTE[mi.ort];
  const zeilen = h('.eu-n', { style: { 'grid-template-columns': '1fr', 'max-height': 'none', overflow: 'visible', margin: '0', gap: 'calc(.5rem + var(--abstand))' } });
  let absatz;
  for (const [i, o] of lines.entries()) {
    const F = o.who && figur(H, o.who);
    if (!F || o.who !== lines[i - 1]?.who) {
      absatz = h('div', F && h('b', { style: { color: 'var(--zinnober-dunkel)' } }, F.n));
      zeilen.append(h('.eu-w', F && h('span.bildnis', { html: rem(portrait(F.id, o.mood || 'neutral', { size: 60, crop: 'kopf' })) }), absatz));
    }
    absatz.append(h('p', { style: { 'font-size': '1.0625rem', 'line-height': '1.35' } },
      lineButton(game.stimme, mi, lines, o, F?.n), o.txt));
  }
  if (!ort) return zeilen;
  const saetze = mi.id === 'm13' ? marktbrugg(w) : [eintrag(w, mi.id)];
  const stil = { 'font-style': 'italic', 'font-size': '1.1875rem', color: 'var(--eiche)' };
  if (saetze.length > 1) Object.assign(stil, { 'font-size': '1.0625rem', 'line-height': '1.22', margin: '.4375rem 0 0' });
  return h('div', { style: { display: 'grid', 'grid-template-columns': '18rem minmax(0, 1fr)', gap: '1.75rem', 'align-items': 'center', padding: 'var(--abstand) .5rem' } },
    h('div', { style: { 'text-align': 'center', 'text-wrap': 'balance' } },
      ortsbild(ort, mi.id, w), saetze.map(s => s && h('p', { style: stil }, s))),
    zeilen);
}

// Das Menü schlägt nach game.quit() den passenden Brief auf. Der Spieler kann
// dort die Schwierigkeit wählen und behält die übliche Freischaltung.
export function weiterText(setup, sieg) {
  const ziel = { campaign: 'Zur Landtafel', tutorial: 'Zur Landtafel', eco: 'Zu den friedlichen Aufträgen', trail: 'Zum Langen Weg', marienburg: 'Zum Kapitelbuch', skirmish: 'Zum Gefechtsmenü', sturm: 'Zur Belagerung' }[setup?.kind];
  const weiter = sieg && setup?.ref && nextMission(setup.ref);
  if (!weiter) return ziel || 'Zum Menü';
  const wort = weiter.id === 'm15' ? 'Zum Brief vom Herbst 1276' : weiter.kind === 'tutorial' ? 'Nächste Übung' : weiter.kind === 'trail' ? 'Nächste Station' : weiter.kapitel ? 'Zum Kapitel' : 'Zum nächsten Brief';
  return h('span', { style: { 'max-width': '18rem', 'white-space': 'normal' } },
    h('small', { style: { display: 'block', 'font-weight': '500' } }, wort), weiter.n);
}
