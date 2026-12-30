// Alle Missionen an einer Stelle. Der Aufbau einer Mission steht in docs/DESIGN.md (Abschnitt 10), dazu kommt hier:
//   ort      Schluessel der Station auf der Landtafel (js/ui/menu-tafel.js)
//   prep     was vor dem ersten Takt schon steht: Mauern, Doerfer, Besatzungen (js/data/missions/prep.js, prepare(world, mission) nach startMission)
//   goals[]  zusaetzlich kurz (Hinweis am hervorgehobenen Bedienteil) und ui (Bedienteil oder Liste davon)
//   opt.hour feste Tageszeit fuer das Licht, zum Beispiel 23 fuer eine Nachtmission
import { LEHRZEIT } from './missions/lehrzeit.js';
import { AUFBRUCH } from './missions/aufbruch.js';
import { KAPITEL1 } from './missions/kapitel1.js';
import { KAPITEL2 } from './missions/kapitel2.js';
import { KAPITEL3 } from './missions/kapitel3.js';
import { KAPITEL4 } from './missions/kapitel4.js';
import { AUFGEBOT } from './missions/aufgebot.js';
import { FRIEDEN } from './missions/frieden.js';
import { WEG } from './missions/weg.js';
import { KAP9 } from './preussen/kap9.js';
import { KAP1 } from './preussen/kap1.js';
import { KAP3 } from './preussen/kap3.js';
import { KAP2 } from './preussen/kap2.js';
export { CAST } from './lines.js';
export { prepare } from './missions/prep.js';

const byId = (liste, id) => liste.find(m => m.id === id);

// Das gestraffte Firngau: 4 Kapitel, 12 Aufträge (keine separate Lehrzeit im Menü).
export const CAMPAIGN = [
  { id: 'ausbruch', n: 'Der Ausbruch', sub: 'Aus Hofstatt verjagt, mit deinen Getreuen über den Pass bis zu Adelheids Grenzposten.', missionen: [byId(AUFBRUCH, 'p01'), byId(AUFBRUCH, 'p02')].filter(Boolean) },
  { id: 'zinnwart', n: 'Zinnwart', sub: 'Eine Grenzsiedlung am Rand des Reiches – Stein auf Stein zur eigenen Stammburg.', missionen: KAPITEL1 },
  { id: 'siegel', n: 'Das Siegel', sub: 'Winter im Tal, Ortliebs Verrat und ein Handstreich bei Nacht.', missionen: [byId(KAPITEL2, 'm07'), byId(KAPITEL3, 'm09'), byId(KAPITEL3, 'm10')].filter(Boolean) },
  { id: 'krone', n: 'Die Mauerkrone', sub: 'Recht auf Zinnwart, Zuflucht in Marktbrugg und der steile Weg hinauf nach Firnegg.', missionen: KAPITEL4 },
];
// Zurückgestellte Nebenaufträge bleiben im Repo und für Tests/Direktaufruf erhalten.
export const FIRNGAU_ARCHIV = [
  byId(AUFBRUCH, 'p03'),
  byId(KAPITEL2, 'm05'),
  byId(KAPITEL2, 'm06'),
  byId(KAPITEL2, 'm08'),
  byId(KAPITEL3, 'm11'),
  AUFGEBOT,
].filter(Boolean);
export const ECO = FRIEDEN, TRAIL = WEG;
// Preußen-/Marienburg-Kampagne (zurückgestellt im Menü, Handbuch, Heerzug & Tastentafel).
// Auf `true` setzen, um Marienburg-Kampagne, Preußischen Heerzug, Handbuch-Orte und Tagebuch-Taste wieder einzublenden.
export const PREUSSEN_AKTIV = false;
export const PREUSSEN = [KAP1, KAP2, KAP3, KAP9];
export const TUTORIAL = LEHRZEIT.map(m => m.id);
export { LEHRZEIT };
export const MISSIONS = Object.fromEntries([...CAMPAIGN.flatMap(k => k.missionen), ...FIRNGAU_ARCHIV, ...LEHRZEIT, ...ECO, ...TRAIL, ...PREUSSEN].map(m => [m.id, m]));
export const mission = id => MISSIONS[id] || null;
// Naechste Mission derselben Reihe oder null
export function nextMission(id) { for (const L of [CAMPAIGN.flatMap(k => k.missionen), ECO, TRAIL, PREUSSEN]) { const i = L.findIndex(m => m.id === id); if (i >= 0) return L[i + 1] || null; } return null; }
