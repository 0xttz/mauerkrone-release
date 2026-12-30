// Bilder in klein: Waren, Truppen, Befehle, Stimmung, Bedienung, Bauten. ICONS[id] = Zeichnung in einem Feld von 32 x 32.
// Namen sind die Kennungen aus js/data und js/sim; dazu Vorsilben (cat: Baumenue, b: Bau, ev: Ereignis, o: Befehl, u: Truppe, why: Stockung) und deutsche Zweitnamen in ALIAS.
import { svg, tone, dataURL, p, INK, C } from './pinsel.js';
import { buchzeichen } from './buchzeichen.js';
import { WAREN } from './icons-waren.js';
import { TRUPPEN } from './icons-truppen.js';
import { BEFEHLE } from './icons-befehle.js';
import { WELT, brauche } from './icons-welt.js';
import { BAUTEN } from './icons-bauten.js';
import { GOOD_IDS } from '../../data/goods.js';
// Die Kapitel haben eigene Miniaturen. Als Federzeichnung dient das jeweilige Bauzeichen.
const KAPITEL = { 'kap:keep': BAUTEN.keep, 'kap:wall': BAUTEN.wall, 'kap:hamlet': BAUTEN.hamlet };
export const ICONS = { ...WAREN, ...TRUPPEN, ...BEFEHLE, ...WELT, ...KAPITEL, ...Object.fromEntries(Object.entries(BAUTEN).map(([k, v]) => ['b:' + k, v])) };
const W = Object.keys(WELT), von = (a, b) => W.slice(W.indexOf(a), W.indexOf(b) + 1), B = Object.keys(BEFEHLE), bis = (a, b) => B.slice(B.indexOf(a), B.indexOf(b) + 1);
export const GROUPS = {
  kapitel: Object.keys(KAPITEL),
  waren: GOOD_IDS, werte: ['gold', 'honour', 'pop', 'people', 'idle', 'homes', 'army'], truppen: Object.keys(TRUPPEN), befehle: bis('move', 'trap'), bauen: bis('build', 'prio'), tempo: bis('pause', 'speed4'), bedienung: bis('settings', 'trendDown'),
  baumenue: von('cat:castle', 'cat:mil'), beliebtheit: von('food', 'joust'), stimmung: von('mood0', 'mood4'), ereignisse: von('ev:fair', 'ev:geese'), zeit: von('season0', 'night'), wetter: von('clear', 'fog'), tugenden: von('milte', 'zuht'), zuenfte: von('smiths', 'brewers'), alarm: von('lvl0', 'lvl3'), raenge: von('rank1', 'rank8'), meldungen: von('wallFell', 'noworker'), spielarten: von('campaign', 'homes'), sonstiges: von('book', 'white'), bauten: Object.keys(BAUTEN).map(k => 'b:' + k),
};
// Zweitnamen: links das Bild, rechts alles, was auch so heissen darf
const ZWEIT = {
  move: 'o:move vorruecken bewegen', amove: 'o:amove vormarsch', patrol: 'o:patrol streife patrouille', hold: 'halten', defend: 'verteidigen haltung stance guard', attack: 'o:att att angriff angreifen kampf msg:attack wave', stop: 'o:stop halt anhalten', disband: 'entlassen aufloesen abdanken', dig: 'o:dig graben', fill: 'o:fill zuschuetten', ladderUp: 'o:ladder leiter', tunnel: 'o:tunnel stollen', dock: 'o:dock andocken noDock docked ebenhoch', crew: 'o:crew bemannen besetzen', leave: 'o:leave verlassen', ignite: 'o:ignite anzuenden brandlegen',
  repair: 'reparieren wall:repair ausbessern', raze: 'abreissen lostBuilding', upgrade: 'ausbauen ausbau', gateOpen: 'tor tor:1 offen gateLost gateWon', gateClose: 'tor:2 geschlossen', gateAuto: 'tor:0 auto selbsttaetig', rally: 'sammeln sammelpunkt', target: 'ziel zielen outOfRange tooClose', reload: 'nachladen noAmmo munition', trap: 'falle', build: 'bauen o:build building', undo: 'zurueckpfeil rueckgaengig', rotate: 'drehen', restart: 'neustart wieder', cancel: 'abbrechen kreuz', confirm: 'haken check ja', power: 'an powerOn', powerOff: 'aus stillgelegt off', prio: 'vorrang',
  pause: 'speed0 tempo0', speed1: 'tempo1', speed2: 'tempo2 play', speed3: 'tempo3', speed4: 'tempo4', settings: 'einstellungen', sound: 'ton', soundOff: 'stumm', music: 'musik', voice: 'stimmen sprache', sfx: 'geraeusche', amb: 'umgebung', menu: 'menue', close: 'zu schliessen', save: 'speichern', load: 'laden', quit: 'ende hinaus', help: 'hilfe', info: 'hinweis lvl:1', search: 'suche', camera: 'auge blick', eye: 'sicht', map: 'karte', compass: 'kompass', left: 'zurueck', right: 'weiter pfeil', up: 'auf', down: 'ab', lock: 'schloss gesperrt', star: 'stern', edit: 'feder', trash: 'loeschen korb', list: 'liste', chart: 'verlauf statistik', goal: 'auftrag quest questDone questLate aufgabe', time: 'sanduhr frist uhr dauer', key: 'taste', dice: 'wuerfel', fullscreen: 'vollbild', trendUp: 'steigt', trendDown: 'faellt popFalling',
  food: 'nahrung kost', tax: 'abgaben steuer', ration: 'verpflegung', faith: 'glaube segen', want: 'wunsch', crowd: 'wohnungsnot enge', regime: 'regiment strenge', waste: 'unrat', rats: 'ratten ev:rats msg:rats', crime: 'diebe crimeFirst theft thief ev:thieves', sick: 'krank krankheit ev:sickness msg:sick', decor: 'zierrat pracht', bath: 'badehaus', bonus: 'wohnhaeuser', feast: 'fest festmahl ev:feast', dance: 'tanz ev:dance', joust: 'turnier ev:joust', order: 'ev:order bestellung brief ansage', 'ev:lightning': 'blitz', 'ev:drought': 'sonne duerre', 'ev:harvest': 'erntedank',
  clear: 'wetter:clear', rain: 'wetter:rain', storm: 'wetter:storm', snow: 'wetter:snow', fog: 'wetter:fog', cloud: 'wetter:cloud', season0: 'jahr0 fruehling', season1: 'jahr1 sommer', season2: 'jahr2 herbst', season3: 'jahr3 winter', day: 'tag', night: 'nacht', milte: 'virt:milte', maze: 'virt:maze recht', triuwe: 'virt:triuwe buendnis ally', staete: 'virt:staete', zuht: 'virt:zuht', smiths: 'guild zunft', lvl2: 'warnung fehlt acht', lvl3: 'alarm glocke bell', fire: 'feuer brand brandgefahr', wallFell: 'mauer', claimed: 'erobert siteWon unlock campDone', white: 'aufgeben plead', deer: 'wild tier', crack: 'riss beschaedigt', measure: 'laenge groesse', pin: 'ort stelle', work: 'arbeit werk arbeitskraft', book: 'buch', bookmark: 'gruppe merken', engine: 'geraet geschuetz engineReady', full: 'voll', pop: 'leben gesundheit health', people: 'leute volk', idle: 'frei unbeschaeftigt', homes: 'wohnraum', army: 'heer truppen', honour: 'ehre', gold: 'geld', rank7: 'krone rang rank', mood0: 'laune0', mood1: 'laune1 popLow', mood2: 'laune2', mood3: 'laune3 stimmung', mood4: 'laune4', campaign: 'kampagne', skirmish: 'gefecht', eco: 'wirtschaft', sandbox: 'freibau', trail: 'burgenpfad', editor: 'karteneditor', tutorial: 'lehrzeit',
  bow: 'arrow pfeile', xbow: 'bolt bolzen armbrust', sword: 'blade klinge', mace: 'blunt keule', spear: 'thrust spiess', axeman: 'axe axt', knight: 'plate', robe: 'cloth',
  bandit: 'banditRaid ev:bandits', wolf: 'ev:wolves beast', lord: 'lordDead lordHurt burgherr', bread: 'starving foodLow hunger', 'ev:wedding': 'hochzeit', 'ev:fair': 'jahrmarkt', 'b:market': 'handel markt trade', 'b:oxpost': 'cartStuck cartLost fuhre', 'b:stock': 'lager stock lagerplatz', 'b:hamlet': 'siteLost weiler', 'b:abbey': 'priester', monk: 'priest', ladder: 'laddermen', music: 'ev:minstrels', 'b:moat': 'moatInWay tunnelWet wassergraben', pitch: 'noPitch', noworker: 'noWorker keineleute workers', noway: 'noWay unerreichbar', claims: 'ansprueche', hope: 'hoffnung', 'ev:dead': 'trauer tote',
};
export const ALIAS = {}; for (const [k, v] of Object.entries(ZWEIT)) for (const a of v.split(' ')) if (a && ICONS[k]) ALIAS[a] ??= k;
// Vorsilben: g: Ware, u: Truppe, kat: Baumenue, why:/need: Stockung, msg: Meldung
function finde(id) {
  if (typeof id !== 'string') return null;
  if (Object.hasOwn(ICONS, id)) return id;
  if (Object.hasOwn(ALIAS, id)) return ALIAS[id];
  const i = id.indexOf(':');
  if (i < 0) return finde('ev:' + id) || finde('b:' + id);
  const v = id.slice(0, i), r = id.slice(i + 1);
  if (v === 'need') return Object.hasOwn(WAREN, r) ? id : null;
  if (v === 'kat') return finde('cat:' + r);
  if (v === 'full' || v === 'nostore') return v;
  if (v === 'w') return finde('b:' + r);
  return /^(g|u|o|why|msg|cmd|act|guild|rank|top|virt)$/.test(v) ? finde(r) : null;
}
export const hasIcon = id => !!finde(id);
export const LOST = new Set(); // nicht gefundene Namen, fuer die Pruefung
const lost = id => { LOST.add(id); return p('M4 5H28V17C28 24 21 28 16 30 11 28 4 24 4 17Z', C.holz, { stroke: INK, 'stroke-width': 2 }) + `<text x="16" y="20" font-family="Alegreya Sans, sans-serif" font-size="11" font-weight="800" text-anchor="middle" fill="${C.perg}">${String(id).replace(/^.*:/, '').replace(/[^a-zäöüß]/gi, '').slice(0, 2)}</text>`; };
function zeichnung(id, o) {
  const name = finde(id);
  if (!name) return lost(id);
  if (name.startsWith('need:')) {
    const ware = name.slice(5);
    return brauche(ware, buchzeichen(ware, o, () => WAREN[ware]));
  }
  const d = ICONS[name], zeichne = () => typeof d === 'function' ? d(o) : d;
  return buchzeichen(name, o, zeichne) || zeichne();
}

export function icon(id, o = {}) {
  const s = o.size ?? 24;
  return svg('0 0 32 32', s, s, tone(zeichnung(id, o), o.tone), {
    'data-i': id, ...(o.title ? { role: 'img', 'aria-hidden': undefined, 'aria-label': o.title } : null),
  });
}
// In Bild-URLs sind verschachtelte externe Bilder gesperrt. Dort und beim
// Ausfall eines Bogens übernehmen die eigenständigen Federzeichnungen.
export const iconURL = (id, o) => dataURL(icon(id, { size: 64, ...o, vektor: true }));
if (typeof document !== 'undefined') document.addEventListener?.('error', e => {
  if (!e.target?.matches?.('image.mk-buchzeichen')) return;
  const rahmen = e.target.closest('svg[data-i]');
  if (rahmen) rahmen.innerHTML = zeichnung(rahmen.getAttribute('data-i'), { vektor: true });
}, true);
