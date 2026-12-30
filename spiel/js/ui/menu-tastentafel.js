// Merkblatt der Einstellungen. Die Tasten der Partie bleiben bei HUD und Controls.
import { h, MAC } from './menu-kit.js';
import { taste, WEG } from './hud-core.js';
import { REIHE, bautaste } from './hud-bau.js';
import { bauReihe, ding, spalten } from './hud-info.js';
import { CATS } from '../data/buildings.js';
import { PREUSSEN_AKTIV } from '../data/campaign.js';
import { FREI } from '../data/fechtboden-frei.js';

const STRG = MAC ? 'Cmd' : 'Strg', ALT = MAC ? 'Wahl' : 'Alt', weg = taste(WEG);
const bild = MAC ? 'fn + ↑ ↓' : 'Bild_auf Bild_ab', anfang = MAC ? 'fn + ←' : 'Pos1';

// Einzelne Buchstaben sind die Positionen (KeyboardEvent.code) wie auf den Karten.
// Widerrufen und die Werkstatt werten dagegen den getippten Buchstaben aus.
export const TASTEN = [
  ['Bauen', [
    ['B', 'Kürzel am Baupult ein- oder ausschalten'],
    ['B → W', 'Holzfäller bei offenem Reiter „Rohstoffe“'],
    ['B → 2 → W', 'Über „Rohstoffe“ direkt zum Holzfäller'],
    ['B → 1 … 7', 'Bereich wählen, dann die goldene Taste'],
    ['Tab', 'Im Baupult weiter, mit Umschalt zurück'],
    ['R', 'Bau rechts drehen, mit Umschalt links'],
    [', .', 'Bau links oder rechts drehen'],
    ['Linksklick', 'Gebäude setzen oder Mauer ziehen'],
    ['Umschalt + Ziehen', 'Mauer gerade ziehen'],
    ['Eingabe', 'In der Bausuche ersten Treffer wählen'],
  ]],
  ['Blick über die Burg', [
    ['W A S D', 'Ohne Baukürzel die Karte schieben'],
    ['← ↑ ↓ →', 'Karte in jede Richtung schieben'],
    ['Umschalt', 'Beim Schieben schneller sein'],
    ['Q E', 'Kamera drehen'],
    [bild, 'Kamera neigen'],
    ['Leer + Ziehen', 'Karte unter dem Zeiger verschieben'],
    ['H', 'Zur Hauptburg, mit Truppen Halt'],
    [anfang, 'Auch mit Truppen zur Hauptburg'],
    ['C', 'Ohne freie Rüstmeister zur Auswahl'],
    ['Mausrad_ziehen', 'Kamera drehen und neigen'],
  ]],
  ['Einem Dorfbewohner folgen', [
    ['Doppelklick', 'Dem Dorfbewohner folgen'],
    ['F', 'Dem Gewählten folgen oder damit aufhören'],
    [', .', 'Zum Vorigen oder Nächsten'],
    ['Umschalt + , .', 'Nur in der eigenen Familie'],
    ['Mausrad', 'Von oben bis auf Augenhöhe'],
    ['Esc', 'Aufhören, die Kamera kehrt zurück'],
  ]],
  ['Zeit und Partie', [
    ['P | Pause', 'Anhalten und weiterspielen, auch am Baupult'],
    ['+ −', 'Schneller oder langsamer spielen'],
    ['Leer', 'Zur letzten Meldung oder zur größten Gefahr'],
    ['Esc', 'Abbrechen, Auswahl lösen, zuletzt zur Rast'],
    [STRG + ' + =Z', 'Letzten Bau zurücknehmen'],
    [weg, 'Bau abreißen, ohne Auswahl widerrufen'],
    [globalThis.__app ? 'F6 | Cmd + =S' : 'F6', 'Schnell speichern'],
    [globalThis.__app ? 'F9 | Cmd + =L' : 'F9', 'Schnell laden, zweimal drücken'],
  ]],
  ['Bücher und Audienz', [
    ['V', 'Herrschaftsbuch auf- oder zuschlagen'],
    ['1 … 7', 'Bei offenem Buch den Reiter wählen'],
    ['M', 'Direkt zum Handel'],
    ['O', 'Ohne Fähnlein zur Audienz oder ins Hofbuch'],
    ['Tab', 'Bei der Audienz zu den Antworten'],
    ['↑ ↓', 'Antwort wählen, mit Eingabe bestätigen'],
    ...(PREUSSEN_AKTIV ? [
      ['Y', 'Marienburg · Tagebuch, falls vorhanden'],
      ['← →', 'Im Tagebuch blättern'],
    ] : []),
  ]],
  ['Wählen und befehlen', [
    ['Linksklick', 'Wählen oder einen Rahmen ziehen'],
    ['Doppelklick', 'Gleiche Truppen im Bild wählen'],
    ['Umschalt + Klick', 'Zur Auswahl dazunehmen'],
    [ALT + ' + Klick', 'Einen Mann aus dem Fähnlein wählen'],
    ['Rechtsklick', 'Befehl geben oder Werkzeug weglegen'],
    ['Rechts_ziehen', 'Mit Truppen die Front ausrichten'],
    ['R', 'Beim Ausrichten die Front umkehren'],
    ['F', 'Beim Ziehen mit Fußvolk und Reitern zwischen freier Linie, Reitern außen und Reserve wechseln'],
    ['Umschalt', 'Beim Befehlen den Auftrag anhängen'],
    ['Rücktaste', 'Bei gewählten Truppen den letzten Folgeauftrag streichen'],
  ]],
  ['Trupps und Rotten', [
    [ALT + ' + 1 … 0', 'Auswahl als Trupp merken'],
    ['1 … 0', 'Trupp rufen, zweimal zum Hinspringen'],
    ['Umschalt + 1 … 0', 'Trupp dazuwählen'],
    ['1 … 5', 'Ohne Burg wählen freie Ziffern die Rotten'],
    ['B', 'In der Kaserne oder beim Gerätebau die Kartentasten einschalten'],
    ['B → B', 'Von den Truppenkarten zum Baupult'],
    ['Umschalt + Klick', 'Fünf Mann auf einmal anwerben'],
    FREI.partie && ['I', 'Ohne Fähnlein zum Fechtboden'],
  ].filter(Boolean)],
  ['Einzelne Truppen', [
    ['X', 'Zum gewählten Ziel vorrücken'],
    ['H', 'Anhalten und Befehle aufheben'],
    ['F', 'Geschlossen marschieren'],
    ['U', 'Front ziehen, wenn ein Fähnlein möglich ist, sonst Streife gehen'],
    ['J', 'Haltung der Truppen wechseln'],
  ]],
  ['Ganzes Fähnlein', [
    ['X H', 'Vorrücken oder halten'],
    ['O', 'Sichtbaren Feind stürmen'],
    ['I', 'Geordnet zurückziehen'],
    ['U', 'Front mit der linken Maustaste ziehen'],
    ['F', 'Reihe dicht oder locker stellen'],
    ['.', 'Feuer frei, Salve oder Feuer halten'],
    [',', 'Nachsetzen ein- oder ausschalten'],
  ]],
  ['Gerät und Gräben', [
    ['G', 'In gemischter Truppe mit Rüstmeistern Gerät bauen, sonst Graben ausheben'],
    ['Umschalt + G', 'Statt Ausheben den feindlichen Graben zuschütten'],
    ['C', 'Mit freien Rüstmeistern Gerät besetzen'],
    ['N', 'Geschütz mit Steinen nachladen'],
    ['L', 'Leiter an die Mauer legen'],
    ['T', 'Stollen graben oder Ebenhoch anlegen'],
    ['Z', 'Pechspur anzünden'],
  ]],
  ['Belagerte Burg', [
    ['Tab', 'Zur größten Gefahr, erneut zum nächsten Ort'],
    ['Umschalt + Tab', 'Zum letzten gemeldeten Ort'],
    ['R', 'Alle zur bedrohten Stelle rufen'],
    ['F', 'Ohne Truppenwahl die Bresche flicken'],
    ['T', 'Ohne Truppenwahl Tor verriegeln oder öffnen'],
    ['X', 'Ohne Truppenwahl einen Ausfall wagen'],
  ]],
  ['Heer vor feindlicher Burg', [
    ['B', 'Beschuss beginnen'],
    ['K', 'Zum Sturm rufen, erneut den Rückhalt schicken'],
    ['O', 'Heer sammeln, mit Fähnlein stürmen'],
    ['I', 'Ziel zeigen, mit Fähnlein zurückziehen'],
  ]],
  ['Feldschlacht', [
    ['V', 'Feldbuch öffnen · 5 Heer, 6 Aufträge, 7 Verlauf'],
    ['L', 'Nach Lodenried blicken'],
    ['B', 'Zur Furt oder zur Höhe auf dem Hohenfeld'],
    ['N', 'Zum Fährhof oder zum Wachhof'],
    ['Y', 'In der freien Feldschlacht zum Burgherrn'],
    ['Rechtsklick', 'Leibwache stellen · Mit Spießen, Schwertern oder Rittern den eigenen Herrn anklicken'],
    ['Rechtsklick', 'Vom Feind lösen · Im Gedränge hinter die eigene Reihe klicken'],
    ['Rechtsklick', 'Ablösen · Mit frischem Fußvolk ein eigenes Fähnlein im Gedränge anklicken'],
  ]],
  ['Maus und Trackpad', [
    ['Rad', 'Näher heran oder weiter fort'],
    [ALT + ' + Ziehen', 'Kamera drehen und neigen'],
    ['Zwei_Finger', 'Karte schieben'],
    ['Aufziehen', 'Näher heranholen'],
    ['Zwei_tippen', 'Rechtsklick'],
    [ALT + ' + Zwei_Finger', 'Kamera drehen und neigen'],
  ]],
  ['Szenen und weitere Hilfen', [
    ['Leer | Esc', 'Zwischenszene überspringen'],
    ['1 … 9', 'Die Antwort mit dieser Ziffer geben'],
    ['Tab', 'Zur nächsten Antwort, mit Eingabe bestätigen'],
    ['I', 'Auf dem Fechtboden alle Tasten zeigen'],
    ['Eingabe', 'Wenn die Feder zu sehen ist, Rückmeldung öffnen. Erneut drücken sendet sie ab.'],
    globalThis.__app && ['Cmd + =F', 'Rückmeldung öffnen'],
    globalThis.__app && ['Cmd + Umschalt + =A', 'Aufnahme starten oder beenden'],
  ].filter(Boolean)],
  ['Kartenwerkstatt', [
    ['1 … 8', 'Werkzeuggruppe durchgehen, 8 für Zier'],
    ['=G =R', 'Greifen oder radieren'],
    ['=Q =W', 'Ersten Regler verstellen'],
    ['=A =S', 'Zweiten Regler verstellen'],
    ['+ −', 'Näher heran oder weiter fort'],
    ['0', 'Ganze Karte zeigen'],
    ['Leer', 'Zum Verschieben festhalten'],
    [weg, 'Gewähltes entfernen'],
    ['=Z =Y', 'Zurück oder wieder vor'],
    [STRG + ' + =S', 'Karte ablegen'],
  ]],
  ['Fotomodus', [
    ['K', 'Fotomodus öffnen oder schließen'],
    ['H | ?', 'Alle Griffe des Hofmalers zeigen'],
    ['W A S D', 'Gehen, mit Umschalt schneller'],
    ['Q E', 'Kamera drehen'],
    ['Leer', 'Bild festhalten'],
    globalThis.navigator?.clipboard?.write && globalThis.ClipboardItem && ['C', 'Bild kopieren'],
    ['Tab', 'Werkzeug ein- oder ausblenden'],
    ['1 … 8', 'Bildstimmung wählen'],
    ['0', 'Zum Ausgangsblick'],
    ['R F', 'Höher oder tiefer gehen'],
    ['Z X', 'Bild schräg stellen'],
    ['T G', 'Brennweite ändern'],
    ['N M', 'Schärfe ändern'],
    [', .', 'Stunde verstellen'],
    ['B', 'Bei Gewitter den Blitz halten'],
  ].filter(Boolean)],
];

function kappe(k) {
  if (k.startsWith('=')) return k.slice(1);
  return /^[A-Z]$/.test(k) ? taste('Key' + k) : k.replaceAll('_', '\u00a0');
}

const falt = text => text.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss').replaceAll('\u00a0', ' ');
const kurz = t => t.toLowerCase().replace(/[ →+]/g, '');

// Erst auf Nachfrage die Baukarten zeigen. Der Rang begrenzt die Auswahl,
// verschiebt aber keine Tasten. Das eigene Bauwerk zählt beim Aufteilen mit.
function baukarten(g, suche) {
  const treffer = [], eingabe = kurz(suche).replace('⇧', 'umschalt');
  for (const [i, k] of Object.keys(CATS).entries()) {
    const reihe = bauReihe(k, g.world?.flags.pr ? '' : g.p?.partei), sp = spalten(reihe.length);
    const anfang = kappe('B') + ' → ' + (i + 1) + ' → ';
    reihe.forEach((id, j) => {
      const code = REIHE[Math.floor(j / sp)]?.[j % sp];
      if (!code) return;
      const t = taste(code), n = ding(id).n + ' · ' + CATS[k].n;
      const griff = bautaste(code), folge = anfang + griff;
      // Auch die alte Folge (B1P bzw. B5P) und das goldene ⇧P führen zum gültigen Kürzel.
      const alias = griff !== t && (kurz(anfang + t) === eingabe || kurz(griff) === eingabe);
      if (suche === t.toLowerCase() || suche === String(i + 1) || alias || (suche.length > 1 && (falt(n).includes(falt(suche)) || kurz(folge) === eingabe))) {
        treffer.push([folge, n]);
      }
    });
  }
  return treffer;
}

function passt(t, name, suche) {
  if (!suche) return true;
  if (suche.length > 1) return falt(name + ' ' + t).includes(falt(suche)) || kurz(t) === kurz(suche);
  if (suche === '+') return t.startsWith('+');
  if (/^\d$/.test(suche) && t.includes('1 …')) return (+suche || 10) <= (+t.at(-1) || 10);
  return t.toLowerCase().split(' ').includes(suche);
}

function kappen(t) {
  const teile = t.split(' ');
  return teile.map((k, i) => {
    if (k === '|' || k === '…') return h('i', k === '|' ? 'oder' : 'bis');
    if (i && i < teile.length - 1 && (k === '+' || k === '→')) {
      return h('i', { 'aria-label': k === '+' ? 'zusammen mit' : 'dann', style: { color: 'var(--zinnober-dunkel)', 'font-weight': 700 } }, k);
    }
    return h('kbd.taste', { style: { 'font-size': 'max(11px, .875rem)' } }, k);
  });
}

export function tastentafel(g, text) {
  const suche = text.trim() === '-' ? '−' : text.trim().toLowerCase(), gruppen = [];
  const bau = suche ? baukarten(g, suche) : [];
  for (const [titel, liste] of TASTEN) {
    const zeilen = liste
      .map(([t, n]) => [t.split(' ').map(kappe).join(' '), n])
      .filter(([t, n]) => passt(t, titel + ' ' + n, suche) && !bau.some(([folge]) => folge === t));
    if (zeilen.length) gruppen.push([titel, zeilen]);
  }
  if (bau.length) gruppen.push(['Baupläne nach Rang und Auftrag', bau]);
  if (!gruppen.length) return h('p', { role: 'status' }, 'Keine passende Taste. Mit Esc siehst du wieder alle.');
  return h('.mm-tastentafel', { style: { columns: 'auto', display: 'grid', 'grid-template-columns': 'repeat(auto-fit, minmax(min(100%, max(315px, 26rem)), 1fr))', gap: '1.25rem 2rem', padding: '.45rem .625rem' } },
    gruppen.map(([titel, liste]) => h('section', { style: { margin: 0 } },
      h('h3', { style: { 'font-size': 'max(18px, 1.5rem)', 'border-bottom': '1px solid var(--linie)', 'padding-bottom': '.2rem', 'margin-bottom': '.6rem' } }, titel),
      h('dl', { style: { 'font-size': 'max(14px, 1.0938rem)', 'grid-template-columns': 'max(130px, 10rem) minmax(0, 1fr)', 'row-gap': '.55rem' } },
        liste.map(([t, n]) => [h('dt', kappen(t)), h('dd', n)])))));
}
