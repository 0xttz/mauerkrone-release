// Fuehrt die Modellpakete zusammen. Fehlt zu einem Bau noch ein Modell, steht ersatzweise eine Bauhuette auf der Flaeche.
import { MODELS as land } from './land.js';
import { MODELS as werk } from './werk.js';
import { MODELS as stadt } from './stadt.js';
import { MODELS as burg } from './burg.js';
import { MODELS as marienburg } from './marienburg.js';
import { MODELS as kapitel } from './kapitel.js';
import { MODELS as ordensland } from './ordensland.js';
import { MODELS as ordenBurg } from './orden-burg.js';
import { haus, treppe } from './orden-haus.js';
import { holzhalle } from './prussen-halle.js';
import { MODELS as prussenBurg, treppe as holztreppe } from './prussen-burg.js';
import { MODELS as danzig } from './danzig-burg.js';
import { MODELS as polen } from './polen-burg.js';
import { MODELS as zelt } from './kapellenzelt.js';
import { MODELS as litauen } from './litauen-burg.js';
import { MODELS as gestuet } from './gestuet.js';
import { MODELS as kran } from './speicherkran.js';
import { MODELS as kern } from './kern.js';
import { BLD } from '../../data/buildings.js';
import { TUEREN } from '../../data/tageslauf.js';
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { markEntrance, portal } from './house-door.js';
export { CROPS } from './crops.js';
export { ITEMS } from './goods.js';
export const MODELS = { ...land, ...werk, ...stadt, ...burg, ...ordensland, ...kapitel, ...ordenBurg, ...prussenBurg, ...danzig, ...polen, ...zelt, ...litauen, ...gestuet, ...kran, ...kern, ...marienburg };
// Hauptburg des Ordens: das Konventshaus. Steht das Hochschloss der Marienburg auf der Karte, bleibt es der Palast des Hochmeisters (buildings.js, bauweise())
MODELS['marienburg:keep'] = MODELS['orden:keep']; MODELS['orden:keep'] = alsBau({ k: { make: (m, v, l) => haus(m, l) } }).k; MODELS['orden:stairs'] = alsBau({ k: { variants: 2, make: (m, v) => treppe(m, v) } }).k; MODELS['danzig:stairs'] = MODELS['orden:stairs']; MODELS['prussen:stairs'] = alsBau({ k: { variants: 2, make: holztreppe } }).k; MODELS['prussen:keep'] = alsBau({ k: { make: (m, v, l) => holzhalle(m, l) } }).k;
const stub = id => ({ variants: 1, stub: true, make(m) { const [w, d] = BLD[id].s, a = w * 0.62, b = d * 0.5; m.box(0, 0, -d * 0.12, a, 0.3, b, { c: P.rubble, lay: LAY.RUBBLE }); m.box(0, 0.3, -d * 0.12, a * 0.96, 1.0, b * 0.96, { c: P.white, lay: LAY.PLASTER }); m.gable(0, 1.3, -d * 0.12, a, b, 1.0, { c: P.tile, lay: LAY.TILES, gable: { c: P.white, lay: LAY.PLASTER }, ov: 0.25, og: 0.2 }); m.box(0, 0, -d * 0.12 + b * 0.5, 0.5, 0.95, 0.08, { c: P.wood, lay: LAY.PLANKS }); m.anchor('smoke', a * 0.25, 2.5, -d * 0.12); } });
for (const id in BLD) if (!MODELS[id]) MODELS[id] = stub(id);
// Alle begehbaren Betriebe mit eingetragener Modelltür erhalten ein schwingendes Türblatt.
for (const t in TUEREN) {
  const def = MODELS[t];
  if (!def || def.parts?.some(p => p.when === 'houseDoor')) continue;
  const orig = def.make;
  def.make = (m, v, lvl, bw, site) => { markEntrance(m, v, lvl, t); return orig(m, v, lvl, bw, site); };
  def.parts = [...(def.parts || []), portal(t, false, { gold: false })];
}
void lin;
