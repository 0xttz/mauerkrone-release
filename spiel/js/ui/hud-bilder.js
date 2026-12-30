// Bildnamen der Oberfläche und Ergänzungen zum gemeinsamen Bilderschatz.
import { alias, eigen } from './hud-core.js';
import { K, F, S, T, N, ic } from './art/pinsel.js';
import { C } from './art/siegel.js';
import { MARSCHORDNUNG } from './verbandsbilder.js';

eigen({
  leben: ic(
    F('M16 28C11 23 3.2 18.3 3.2 11.6C3.2 4.8 11.5 2.2 16 8.6C20 2.6 28.7 4.2 28.7 11.5C28.7 18.3 20.1 24 16 28Z', C.rot),
    T('M16 28Q13.4 25.6 11.3 23.8C20 24.9 29 10 23.2 5.2C36 9.5 23 21.7 16 28Z', C.rotD),
    T('M4.6 11C4.8 6.6 10 3.6 14 8.2Q7.8 7.3 6.2 15Z', C.rotH),
    N('M6.3 9.5Q7.7 6.9 10.1 7.1M17.5 9.2Q20 5.5 23 7.1', C.goldH, 1.15),
    N('M20.2 20.7L24.5 15.1M21.8 17.4L23.7 14.5', C.rotD, .75),
  ),
  formation: MARSCHORDNUNG,
  staffelei: ic(
    S('M16 2.6V28M12.5 18L6.5 29M19.5 18L25.5 29', C.holz, 2.3),
    F('M4 6H28V22H4Z', C.perg), T('M4.6 6.5H27V8H6V21H4.6Z', C.weiss),
    T('M5 18Q10 14 17 18Q23 15 27 16V21H5Z', C.gruen),
    F('M11 18V11L14 8 17 11V13H19V11H22V18Z', C.blau), T('M11 11L14 8 17 11Z', C.rot),
    N('M13 12V16M20.3 12V13.8', C.blauH, 1.5), N('M6 17L10 16.4M22 18L26 16.7', C.gruenH, .95),
    S('M3.8 22.9H28.2', C.holz, 2.2), N('M4 22.4H27.5', C.goldH, .95),
  ),
  kopie: ic(
    F('M4.2 2.5L19 3.4 17.8 22.2 3 21.3Z', C.pergD), N('M6.9 5.5L16 6M6.6 8.9L12 9.3M6.4 12.2H9', C.holzD, 1.2),
    F('M11 9Q16 9 22.4 8L28.4 14V28.5Q20 29.8 10.2 29Z', C.perg),
    T('M11 9L22 8V10L13 11.6 12 28.8H10.2Z', C.weiss), F('M22.4 8L22 14.6 28.4 14Z', C.pergD),
    T('M14 13H18V18H14Z', C.rot), N('M20.4 17.4L24.5 17M14.4 21L24.4 20.5M14.2 24.3L21.3 24', C.holzD, 1.25),
  ),
  gemischt: ic(
    F(K(16, 16, 12.2), C.eisen), T('M16 3.8A12.2 12.2 0 0 0 16 28.2Z', C.eisenH),
    N(K(16, 16, 9.9), C.eisenD, .85), N('M7.4 11Q10.4 5.3 16 5.5', C.weiss, 1.2),
    F('M8.8 14.3H23.2V17.7H8.8Z', C.eisenDD), N('M9.6 18.4H22.6', C.weiss, .8),
  ),
});
alias({
  laenge: ['measure'],
  jahr0: ['season0'], jahr1: ['season1'], jahr2: ['season2'], jahr3: ['season3'], 'wetter:clear': ['clear'], 'wetter:cloud': ['cloud'], 'wetter:rain': ['rain'], 'wetter:storm': ['storm'], 'wetter:snow': ['snow'], 'wetter:fog': ['fog'],
  nahrung: ['food'], leute: ['people'], buch: ['campaign'], menue: ['menu'], suche: ['search'], schloss: ['lock'], fehlt: ['lvl2'], reparieren: ['repair'], zurueck: ['undo'], pfeil: ['right'], aus: ['powerOff'], an: ['power'], alle: ['list'], vorrang: ['prio'], ausbau: ['upgrade'], bauen: ['build'], feuer: ['fire'], arbeit: ['power'], haken: ['confirm'], riss: ['wallFell'], auge: ['eye'],
  'kat:castle': ['cat:castle'], 'kat:res': ['cat:res'], 'kat:food': ['cat:food'], 'kat:craft': ['cat:craft'], 'kat:town': ['cat:town'], 'kat:court': ['cat:court'], 'kat:mil': ['cat:mil'],
  haltung: ['hold'], angriff: ['attack'], halten: ['hold'], verteidigen: ['defend'], angreifen: ['attack'], vorruecken: ['amove'], halt: ['stop'], streife: ['patrol'], graben: ['dig'], leiter: ['ladderUp'], stollen: ['tunnel'], anlegen: ['dock'], geraet: ['catapult'], besetzen: ['crew'], verlassen: ['leave'], entlassen: ['disband'], gruppe: ['team'], sammeln: ['rally'], heer: ['army'], nachladen: ['reload'],
  handel: ['merchants'], auto: ['rotate'], tor: ['gateClose'], 'tor:auto': ['gateAuto'], 'tor:auf': ['gateOpen'], 'tor:zu': ['gateClose'], pracht: ['star'], ziel: ['target'], house: ['homes'], guild: ['smiths'], 'guild:smiths': ['smiths'], 'guild:masons': ['masons'], 'guild:bakers': ['bakers'], 'guild:merchants': ['merchants'], 'guild:carters': ['carters'], 'guild:bowmen': ['bowmen'], 'guild:brewers': ['brewers'],
  'virt:milte': ['milte'], 'virt:maze': ['maze'], 'virt:triuwe': ['triuwe'], 'virt:staete': ['staete'], 'virt:zuht': ['zuht'], warnung: ['lvl2'], alarm: ['lvl3'], hinweis: ['lvl1'], baum: ['notree'], wild: ['venison'], voll: ['full'], mauer: ['cat:castle'], moat: ['dig'], krone: ['cat:court'], auftrag: ['list'], sonne: ['season1'],
  sanduhr: ['time'], glocke: ['sfx'], ort: ['eye'], zu: ['close'], auf: ['up'], ab: ['down'], weiter: ['speed2'], zurueckpfeil: ['left'], verlauf: ['chart'], neustart: ['restart'], aufgeben: ['quit'], speichern: ['save'], laden: ['load'], einstellungen: ['settings'], tempo0: ['pause'], tempo1: ['speed1'], tempo2: ['speed2'], tempo3: ['speed3'], tempo4: ['speed4'], rally: ['rally'], wunsch: ['want'],
});
