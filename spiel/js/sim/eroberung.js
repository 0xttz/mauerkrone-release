// Eroberung besiegter Burgen: Statt toter weißer Flaggen entscheidet der Sieger am gefallenen Bergfried
// zwischen Besetzen (Außenposten mit Mauern & wöchentlichem Tribut) oder Plündern & Schleifen (Beutekarren + Gold + Ehre).
import { BLD } from '../data/buildings.js';
import { LORDS } from '../data/lords.js';
import { WEEK } from '../data/balance.js';
import { freeCrew } from './siege.js';
import { leave } from './people.js';
import { UNITS } from '../data/units.js';
import { hyp } from './unit.js';
import { raeumeKeep } from './bergfried.js';

const { max, floor } = Math;
const UEBERNAHME_BAUTEN = new Set([
  'wall', 'gateWood', 'gate1', 'gate2', 'bridge', 'lookout', 'turret', 'towerSq', 'towerRd', 'towerGr',
  'barracks', 'armoury', 'merc', 'siegeyard', 'stock', 'granary', 'market', 'well', 'chapel', 'church', 'stable',
]);

// Wird aus World.checkEnd() gerufen, sobald ein Burgherr endgültig gefallen ist
export function handleCastleDefeat(w, p, weiter) {
  const killerId = p.killer >= 0 && w.pl[p.killer] ? p.killer : (w.pl[0]?.alive && w.foe(p.id, 0) ? 0 : -1);
  const k = killerId >= 0 ? w.pl[killerId] : null;
  const keep = p.keep ? w.bld(p.keep) : null;
  if (keep) raeumeKeep(w, keep, false);

  const goldBeute = max(220, floor(p.gold * 0.7) + 180);
  const beute = {
    von: killerId,
    vorbesitzer: p.id,
    herr: p.name,
    lord: p.lord || null,
    gold: goldBeute,
    stone: max(30, floor((p.goods.stone || 0) * 0.5) + 24),
    iron: max(6, floor((p.goods.iron || 0) * 0.6) + 6),
    wood: max(40, floor((p.goods.wood || 0) * 0.5) + 32),
    bread: 40,
    t: w.t,
  };

  const wahlOffen = weiter && killerId === 0 && !!keep && !keep.gone;
  if (wahlOffen) {
    keep.erobert = beute;
    keep.pl = -1;
    // Mauern und Gebäude bleiben stehen, bis der Spieler entscheidet!
    for (const b of [...w.blds]) {
      if (b.pl !== p.id || b === keep) continue;
      if (b.gate) { b.gate.m = 1; b.gate.cap = -1; b.gate.ct = 0; }
      if (b.crew) freeCrew(w, b);
      b.vorbesitzer = p.id;
      b.pl = -1;
    }
    w.emit('msg', {
      pl: 0, id: 'burgErobert', lvl: 2, x: keep.cx, z: keep.cz,
      txt: `${p.name} ${/^Die\s/.test(p.name || '') || p.lord === 'zwiesel' ? 'sind' : 'ist'} bezwungen! Klickt auf die eroberte Hauptburg: Als Außenposten besetzen oder plündern.`,
    });
  } else {
    // 1v1-Sieg oder KI-Eroberung: Sofortige Kriegsbeute und klare Bannerübernahme
    if (k && k.id !== p.id) {
      k.gold += floor(p.gold * 0.5);
      k.honour += 25;
      k.stats.lords = (k.stats.lords || 0) + 1;
    }
    if (keep && k) {
      keep.pl = k.id;
      keep.erobert = null;
    }
    for (const b of [...w.blds]) {
      if (b.pl !== p.id) continue;
      if (b.gate) { b.gate.m = 1; b.gate.cap = -1; b.gate.ct = 0; }
      if (b.crew) freeCrew(w, b);
      if (b.t === 'keep') { b.pl = k ? k.id : -1; }
      else if (w.rng.chance(0.5)) { b.pl = -1; w.ignite(b, 0.3); }
      else b.pl = -1;
    }
  }

  for (const u of w.units) {
    if (u.pl !== p.id) continue;
    if (u.mil && !UNITS[u.u].engine) { u.o = { k: 'flee' }; u.st = 'hold'; }
    else if (u.u === 'civ') leave(w, u);
    else u.rm = 1;
  }
  for (const b of w.blds) if (b.ws) b.ws = b.ws.filter(id => w.unit(id)?.job === b.id);
  w.nav.reset();
}

// Entscheidung des Spielers an einer eroberten Hauptburg
export function eroberungCmd(w, p, c) {
  if (c.t !== 'eroberung') return null;
  const keep = w.bld(c.id);
  if (!keep || keep.t !== 'keep' || !keep.erobert || keep.erobert.von !== p.id) {
    return { ok: false, why: 'Hier steht keine Entscheidung offen' };
  }
  const e = keep.erobert;
  keep.erobert = null;
  const seat = LORDS[e.lord]?.seat || e.herr;

  if (c.wahl === 'besetzen') {
    keep.pl = p.id;
    keep.vogtei = { name: `Vogtei ${seat}`, gold: 35, stone: 8, iron: 2 };
    keep.burn = 0;
    const R = 38;
    // Mauern, Gräben und Bauten unter eigenes Banner stellen
    for (let i = 0; i < w.wk.length; i++) {
      if (w.wown[i] === e.vorbesitzer && hyp((i % w.N) - keep.cx, ((i / w.N) | 0) - keep.cz) <= R) {
        w.wown[i] = p.id;
        w.emit('wall', { x: i % w.N, z: (i / w.N) | 0 });
      }
      if (w.moatOwn[i] === e.vorbesitzer && hyp((i % w.N) - keep.cx, ((i / w.N) | 0) - keep.cz) <= R) {
        w.moatOwn[i] = p.id;
      }
    }
    let uebernommen = 0;
    for (const b of w.blds) {
      if (b === keep || b.gone || b.vorbesitzer !== e.vorbesitzer) continue;
      if (hyp(b.cx - keep.cx, b.cz - keep.cz) > R) continue;
      if (UEBERNAHME_BAUTEN.has(b.t) || BLD[b.t]?.cat === 'castle') {
        b.pl = p.id;
        b.vorbesitzer = undefined;
        if (b.gate) b.gate.m = 0;
        uebernommen++;
      }
    }
    p.honour += 18;
    w.sfx('questdone', keep.cx, keep.cz, 0.8);
    w.emit('msg', {
      pl: p.id, id: 'burgBesetzt', lvl: 2, x: keep.cx, z: keep.cz,
      txt: `${keep.vogtei.name} steht nun unter Eurem Banner (${uebernommen} Bauten übernommen). Sie sendet jede Woche Tribut.`,
    });
    w.nav.reset();
    return { ok: true, wahl: 'besetzen', uebernommen };
  }

  if (c.wahl === 'pluendern') {
    p.gold += e.gold;
    p.stats.goldIn += e.gold;
    p.honour += 35;
    p.stats.lords = (p.stats.lords || 0) + 1;
    // Zwei Beutekarren mit Stein, Eisen, Holz und Brot losrollen lassen
    const [dx, dz] = w.door(keep);
    for (const [good, n] of [['stone', e.stone], ['iron', e.iron], ['wood', e.wood], ['bread', e.bread]]) {
      const k = w.addUnit({ u: 'cart', kind: 'oxcart', pl: p.id, x: dx + w.rng.range(-1, 1), z: dz + w.rng.range(-1, 1), hp: 160, mhp: 160, carry: good, cn: n, tr: 0, wait: 0 });
      if (!k) w.give(p.id, good, n);
    }
    // Festung schleifen und in Brand setzen
    for (const b of [...w.blds]) {
      if (b === keep || b.gone || b.vorbesitzer !== e.vorbesitzer) continue;
      if (hyp(b.cx - keep.cx, b.cz - keep.cz) <= 36) {
        w.ignite(b, 0.45);
        b.burn = Math.max(b.burn || 0, 0.45);
        b.vorbesitzer = undefined;
      }
    }
    for (let i = 0; i < w.wk.length; i++) {
      if (w.wown[i] === e.vorbesitzer && hyp((i % w.N) - keep.cx, ((i / w.N) | 0) - keep.cz) <= 36 && w.rng.chance(0.55)) {
        w.clearWall(i, false);
      }
    }
    w.fx('collapse', keep.cx, keep.y + 3, keep.cz, { w: 4, d: 4, h: 4, wood: false });
    w.sfx('raze', keep.cx, keep.cz, 0.9);
    w.ignite(keep, 0.6);
    keep.burn = Math.max(keep.burn || 0, 0.6);
    keep.hp = Math.min(keep.hp, Math.round(keep.mhp * 0.3));
    w.emit('msg', {
      pl: p.id, id: 'burgGepluendert', lvl: 2, x: keep.cx, z: keep.cz,
      txt: `${seat} wurde geplündert und geschleift! +${e.gold} Gold, +35 Ehre und Beutekarren unterwegs.`,
    });
    w.nav.reset();
    return { ok: true, wahl: 'pluendern', gold: e.gold };
  }

  return { ok: false, why: 'Unbekannte Wahl' };
}

// Wöchentlicher Tribut aus besetzten Burgvogteien
export function tickEroberung(w) {
  if (w.t % WEEK !== 17) return;
  for (const b of w.blds) {
    if (!b.vogtei || b.gone || b.pl < 0) continue;
    const p = w.pl[b.pl];
    if (!p?.alive) continue;
    p.gold += b.vogtei.gold;
    p.stats.goldIn += b.vogtei.gold;
    const [dx, dz] = w.door(b);
    w.addUnit({ u: 'cart', kind: 'oxcart', pl: b.pl, x: dx, z: dz, hp: 140, mhp: 140, carry: 'stone', cn: b.vogtei.stone, tr: 0, wait: 0 });
    w.emit('float', { pl: b.pl, x: b.cx, z: b.cz, y: b.y + 3.2, g: 'gold', n: b.vogtei.gold });
  }
}
