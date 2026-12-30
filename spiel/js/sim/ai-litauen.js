// Kęstutis im freien Gefecht. Die Zwieselbrüder selbst und Burgherren in
// litauischer Tracht behalten ihr Aufgebot. Kein eigenes Spielstandsgedächtnis.
import { FRAKTIONEN } from '../data/fraktionen.js';
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { SCHLACHT } from '../data/schlacht.js';
import { centre, hyp } from './ai-util.js';
import { auszug } from './ai-wesen.js';

const F = FRAKTIONEN.litauen, ritter = UNITS.knight;
const staerke = SCHLACHT.MIN; // genau ein bildbares Fähnlein
export function litauen({ p, w, V }) {
  return p.partei === F.id && p.lord === F.leiter && p.ai?.lord === F.herr && !w.mission &&
    !p.ai.feld && !p.ai.wache && V.skill >= SCHLACHT.FELDHERR.KANN.spiesse.ab;
}

const bedarf = S => staerke - S.mine.filter(u => u.u === 'knight').length;
const ehre = (S, n) => n * ritter.honour + (S.p.rank < 5 ? 30 : 0); // Rücklage wie in canHire
const ruesten = S => litauen(S) && S.p.maxRank >= ritter.rank && !S.p.locked?.includes('knight') &&
  !(S.p.locked?.includes('gestuet') && S.p.locked.includes('stable')) &&
  S.B.alarm <= S.w.t && S.fin('barracks') && S.fin('armoury') && S.food > S.N * 2 &&
  S.p.gold - S.B.need >= BLD.gestuet.cost.gold + staerke * ritter.gold && bedarf(S) > 0;

// Aus Überschüssen den Rang und die Ehre verdienen. Die Hofküche verbraucht
// für jedes Fest echte Vorräte, die Gäste müssen sich erholen.
export function tafel(S) {
  return ruesten(S) && (S.p.rank < ritter.rank || S.p.honour < ehre(S, bedarf(S)));
}

export function pferdezucht(S) {
  if (S.p.rank < BLD.gestuet.rank || S.n('gestuet') || S.n('stable') || !ruesten(S)) return;
  // Nach vergeblicher Suche auch im weiteren Umkreis passt evtl. der kleinere Stall.
  return S.p.locked?.includes('gestuet') || (S.B.wide.gestuet && S.B.no.gestuet > S.w.t) ? 'stable' : 'gestuet';
}

// Sobald Ross und Reiter zusammen reichen, werden die Pferdeknechte frei.
// Nach Verlusten beginnt die Zucht bei entspannter Lage wieder.
export function zuchtpause(S) {
  if (!litauen(S)) return;
  const stall = S.T.gestuet?.[0] || S.T.stable?.[0];
  if (!stall || stall.prog < 1 || stall.shun > S.w.t) return;
  const weiter = (stall.horses || 0) < bedarf(S);
  if (weiter !== !!stall.on && (!weiter || ruesten(S))) S.cmd({ t: 'power', id: stall.id, on: +weiter });
}

// Erst anfangen, wenn die ganze fehlende Ausrüstung zu bezahlen ist.
// Wie jeder andere Burgherr einzeln über hire() anwerben, keine Warteschleife.
export function kannReiten(S, floor) {
  const { p } = S;
  if (!litauen(S) || !p.idle || p.rank < ritter.rank || p.locked?.includes('knight') || !S.fin('barracks')) return false;
  const n = bedarf(S);
  if (n <= 0 || p.honour < ehre(S, n) || S.own.reduce((a, b) => a + (b.horses || 0), 0) < n) return false;
  let preis = ritter.gold * n, platz = 0;
  for (const [g, k] of Object.entries(ritter.kit)) {
    if (g === 'horse') continue;
    const fehlt = n * k - Math.floor(p.goods[g]);
    if (fehlt <= 0) continue;
    if (!S.market) return false;
    preis += fehlt * S.price(g, 1);
    if (p.goods[g] < k) platz++; // ein Satz muss gleichzeitig in die Rüstkammer passen
  }
  return p.gold >= preis + floor && (!platz || S.w.room(p.id, 'sword') >= platz);
}

export const fuss = u => u.u !== 'knight';
const vorne = u => fuss(u) && !UNITS[u.u].rng && !SCHLACHT.OHNE.includes(u.u) && !u.up && !u.under;

// Vor der Schätzung der eigenen Stärke: keine halben oder abgeschnittenen
// Flügel mitzählen. Die Wache bleibt auch bei einem Auszug zu Fuß besetzt.
export function feldbereit(S, free, wache) {
  if (!litauen(S) || free.every(fuss)) return free;
  const { w, p } = S, zuFuss = free.filter(fuss);
  const an = w.idx(...w.door(w.bld(p.keep)));
  const ross = free.filter(u => !fuss(u) && !u.up && !u.under && w.nav.reach(w.idx(u.x, u.z), an, p.id, true));
  if (ross.length < staerke || Math.round(zuFuss.length - wache) < SCHLACHT.MIN ||
      zuFuss.filter(vorne).length < SCHLACHT.MIN) return zuFuss;
  return [...zuFuss, ...ross.slice(0, staerke)];
}

// Ein Vordertreffen bindet die Linie. Die übrigen Plätze nach dem gewohnten
// Mix besetzen. Flankenwahl und Zeitpunkt übernimmt der Feldherr bei Sichtkontakt.
export function aufgebot(S, free, n) {
  if (!litauen(S) || free.every(fuss)) return auszug(S, free, n);
  const front = free.filter(vorne).sort((a, b) => (a.id in S.B.w.post) - (b.id in S.B.w.post) ||
    b.hp / b.mhp - a.hp / a.mhp || a.id - b.id).slice(0, SCHLACHT.MIN);
  const rest = free.filter(u => fuss(u) && !front.includes(u));
  return [...front, ...auszug(S, rest, n - staerke - front.length), ...free.filter(u => !fuss(u))];
}

// Noch beim gemeinsamen Marsch (amove mit Schrittmaß) vor dem Lager
// einmal seitlich ausscheren, nur auf freiem Boden. Bei
// Feindkontakt führt wie bisher allein der Feldherr (einschließlich Anritt).
export function ausscheren(S, A, us) {
  if (!litauen(S) || S.B.fh?.H?.['z' + A.k]) return;
  const ross = us.filter(u => !fuss(u));
  if (ross.length !== staerke || ross.some(u => u.vb || u.tg || u.o?.k !== 'amove' || !u.o.spd)) return;
  const { w, p } = S, D = SCHLACHT.FELDHERR, U = D.UMGEHEN;
  const front = us.filter(vorne);
  if (front.length < SCHLACHT.MIN) return;
  const [x, z] = A.camp, [a, b] = centre(front), d = hyp(x, z, a, b);
  if (d > D.SICHT - U.vor || d < D.ORDNEN) return;
  const dx = (x - a) / d, dz = (z - b) / d, [rx, rz] = centre(ross);
  const seite = (rx - a) * dz > (rz - b) * dx ? 1 : -1;
  for (const s of [seite, -seite]) {
    const X = x - dx * U.vor + s * dz * U.frei, Z = z - dz * U.vor - s * dx * U.frei;
    if (!w.inside(X, Z, 3) || !w.nav.clear(w.idx(rx, rz), w.idx(X, Z), p.id, 1)) continue;
    if (S.cmd({ t: 'order', ids: ross.map(u => u.id), o: 'move', x: X, z: Z }).ok) return;
  }
}
