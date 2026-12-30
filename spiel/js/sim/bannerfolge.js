// Ein Platz in beiden Ketten. Die Nummer gilt nur im Fähnlein, auch bei
// mehreren Befehlen im selben Takt. Ein Einzelbefehl löscht den Platz am Mann.
import { verband, tauglich } from './verband.js';
import { enqueueOrder, individualOrders } from './army.js';

// Der Burgherr gehört nie zum Fähnlein. Nur wenn er auf dem Feld mitgewählt
// war, kann er sich für die Wende denselben Platz in der Befehlskette merken.
export const feldherr = (w, u) => u?.u === 'lord' && u.pl === 0 && w.pl[0].lordId === u.id &&
  (w.mission?.id === 'field' || w.mission?.id === 'm15' || !!w.mission?.feld);
function loose(w, u, v) {
  if (!u || u.vb || u.pl !== v.pl) return false;
  if (u.u === 'banner') return tauglich(u);
  return feldherr(w, u) && u.hp > 0 && !u.rm && !u.up && !u.under && !u.inside && !u.crew && !u.dock && u.o?.k !== 'flee';
}

export function pruneBanners(w, u) {
  for (let i = u.oq.length - 1; i >= 0; i--) {
    const o = u.oq[i];
    if (o.k !== 'banner') continue;
    const v = verband(w, o.vb);
    if (!v || !loose(w, u, v) || !v.q.some(q => q.banners?.key === o.key && q.banners.ids.includes(u.id))) u.oq.splice(i, 1);
  }
}

export function queueBanners(w, v, ids) {
  if (!v.q.length && v.bef === 'sturm' && v.fd >= 99) return '';
  const key = 1 + Math.max(0, ...v.q.map(o => o.banners?.key || 0));
  const follow = { key, ids: [] };
  let why = '';
  for (const id of ids) {
    const u = w.unit(id);
    if (!loose(w, u, v) || (u.u === 'lord' && (v.q.at(-1)?.bef ?? v.bef) !== 'zurueck')) continue;
    pruneBanners(w, u);
    if (enqueueOrder(u, { k: 'banner', vb: v.id, key })) follow.ids.push(id);
    else why = u.u === 'lord' ? 'Deine eigene Befehlskette ist voll.' : 'Die Befehlskette eines Bannerträgers ist voll.';
  }
  if (follow.ids.length) {
    if (v.q.length) v.q.at(-1).banners = follow;
    else sendBanners(w, v, follow); // Umschalt bei einem schon stehenden Fähnlein
  }
  return why;
}

export function sendBanners(w, v, follow) {
  const attack = v.bef === 'sturm', slots = new Map();
  for (const id of follow.ids) {
    const u = w.unit(id);
    if (!loose(w, u, v)) continue;
    const i = u.oq.findIndex(o => o.k === 'banner' && o.vb === v.id && o.key === follow.key);
    if (i < 0) continue;
    // Kein Ausweichen auf eine ganz andere Kachel, falls die Krone den Rückweg nicht erreicht.
    if (u.u === 'lord' && (v.bef !== 'zurueck' || !w.nav.reach(w.idx(u.x, u.z), w.idx(v.zx, v.zz), u.pl, true))) continue;
    // Ein Nachzügler auf dem gemeinsamen Marsch wendet mit dem Anker.
    // Ein eigener Wegpunkt bleibt vor dem neuen Auftrag.
    const joint = u.o?.k === 'move' && u.o.march?.includes(v.id);
    slots.set(u, i === 0 && (!u.o || joint) ? -1 : i);
  }
  if (!slots.size || (attack && v.fd >= 99)) return;
  const target = attack ? { o: 'amove', x: v.fx, z: v.fz } : { o: 'move', x: v.zx, z: v.zz };
  individualOrders(w, { pl: v.pl, q: 1, ...target }, [...slots.keys()], { bannerSlots: slots, bannerMarch: [v.id] });
}
