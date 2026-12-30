// Hof und Ehre: Festmahl, Tanz, Turnier, Rang, Zuenfte.
import { BLD } from '../data/buildings.js';
import { LUX, FOODS } from '../data/goods.js';
import * as BAL from '../data/balance.js';
import { honour } from './people.js';

export const FEAST_WAIT = BAL.WEEK * 5, JOUST_WAIT = BAL.WEEK * 7;
export function feastPlan(w, p) { // Vorschau: was kostet, was bringt ein Festmahl
  const kinds = LUX.filter(g => p.goods[g] >= 2), food = FOODS.reduce((a, g) => a + p.goods[g], 0), guests = Math.round(Math.min(44, 8 + p.people * 0.3)), ale = p.goods.ale >= 2; const h = Math.round((4 + kinds.length * 7 + (ale ? 3 : 0)) * (0.6 + guests / 44 * 0.7)); let why = null; if (!w.bld(p.keep)) why = 'Ohne Hauptburg fehlt der Festsaal'; else if (!w.count(p.id, 'kitchen')) why = 'Dafür brauchst du eine Hofküche'; else if (p.feast) why = 'Es wird schon gefeiert'; else if ((p.feastT || -1e9) + FEAST_WAIT > w.t) why = `Die Gäste erholen sich noch (${Math.ceil((p.feastT + FEAST_WAIT - w.t) / BAL.WEEK)} Wochen)`; else if (food < 16) why = 'Zu wenig Speisen im Kornspeicher'; else if (!kinds.length) why = 'Es fehlt etwas Feines: Honig, Wildbret oder Wein'; return { kinds, guests, ale, food: 12, honour: h, why };
}
export const event = (p, id, v, n, wk) => { p.events = p.events.filter(e => e.id !== id); p.events.push({ id, v, n, w: wk }); };
export function rankCost(p) { return p.rank >= BAL.RANKS.length ? 0 : BAL.RANKS[p.rank].need - BAL.RANKS[p.rank - 1].need; }
export function courtCmd(w, p, c) {
  const no = why => ({ ok: false, why });
  if (c.t === 'feast') {
    const f = feastPlan(w, p); if (f.why) return no(f.why);
    // Die Küche teilt sich die tatsächlich bezahlten Portionen. Erst eine
    // Runde jeder Sorte, dann die übrigen Teller. Kein zweiter Lagerabzug.
    const anteile = f.kinds.map(g => [g, 2]);
    if (f.ale) anteile.push(['ale', 2]);
    let r = f.food;
    for (const g of FOODS) {
      const n = Math.min(p.goods[g], r);
      if (n > 0) anteile.push([g, n]);
      r -= n; if (!r) break;
    }
    const tafel = [];
    for (const [g, n] of anteile) p.goods[g] -= n;
    for (let i = 0; i < f.food; i++) for (const [g, n] of anteile) if (i < n) tafel.push(g);
    p.feast = { end: w.t + 480, h: f.honour, k: f.kinds.length, tafel };
    p.feastT = w.t; p.stats.feasts++; const k = w.bld(p.keep); w.sfx('feast', k.cx, k.cz); w.msg(p.id, 'feast', 1, k.cx, k.cz); return { ok: true, honour: f.honour };
  }
  if (c.t === 'joust') { if (!w.count(p.id, 'tourney')) return no('Dafür brauchst du einen Turnierplatz'); if (p.joust) return no('Das Turnier läuft schon'); if ((p.joustT || -1e9) + JOUST_WAIT > w.t) return no('Die Ritter flicken noch ihre Rüstungen'); if (p.gold < 90) return no('Es fehlt Gold (90)'); p.gold -= 90; let k = 0; for (const u of w.units) if (u.pl === p.id && u.u === 'knight') k++; p.joust = { end: w.t + 600, h: 16 + Math.min(8, k) * 2.5 }; p.joustT = w.t; const b = w.blds.find(q => q.pl === p.id && q.t === 'tourney'); w.sfx('fanfare', b.cx, b.cz); w.msg(p.id, 'joust', 1, b.cx, b.cz); return { ok: true }; }
  if (c.t === 'rank') { if (p.rank >= BAL.RANKS.length) return no('Höher geht es nicht'); if (p.rank >= p.maxRank) return no('In dieser Mission nicht möglich'); const k = rankCost(p); if (p.honour < k) return no(`Es fehlt Ehre: ${Math.ceil(k - p.honour)}`); p.honour -= k; p.rank++; const b = w.bld(p.keep); if (b) { w.fx('levelup', b.cx, b.y + 6, b.cz); w.sfx('rankup', b.cx, b.cz); } if (p.rank === 8) { event(p, 'mauerkrone', BAL.MAUERKRONE.eventPop, 'Die Mauerkrone errungen', BAL.MAUERKRONE.eventWeeks); for (const v in p.virt) p.virt[v] = Math.min(100, p.virt[v] + BAL.MAUERKRONE.virt); w.sfx('fanfare', b?.cx ?? p.sx, b?.cz ?? p.sz); } w.msg(p.id, 'rank', 1, b?.cx, b?.cz, p.rank); return { ok: true, rank: p.rank }; }
  if (c.t === 'guild') { const g = BAL.GUILDS[c.g]; if (!g) return no('Unbekannte Zunft'); if (p.guilds[c.g]) return no('Schon verliehen'); if (!w.count(p.id, 'guild')) return no('Dafür brauchst du ein Zunfthaus'); const max = p.rank >= 7 ? 7 : Math.max(1, p.rank - 1); if (Object.keys(p.guilds).length >= max) return no('Mehr Meisterbriefe erst mit höherem Rang'); const m = w.has(p.id, g.cost); if (m) return no(`Es fehlt ${w.goodName(m)}`); w.pay(p.id, g.cost); p.guilds[c.g] = 1; if (c.g === 'masons') { for (const b of w.blds) if (b.pl === p.id && !b.att) { const m = w.maxHp(b); b.hp *= m / b.mhp; b.mhp = m; } for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === p.id) w.whp[i] *= 1.25; } w.sfx('rankup', p.sx, p.sz); w.msg(p.id, 'guild', 1, undefined, undefined, g.n); return { ok: true }; }
  return null;
}
export function tickCourt(w) {
  if (w.t % 10) return;
  for (const p of w.pl) { if (!p.alive) continue;
    if (p.feast) { honour(w, p, p.feast.h / 48); p.virt.milte = Math.min(100, p.virt.milte + (0.25 + p.feast.k * 0.14)); if (w.t % 60 === 0) { const k = w.bld(p.keep); if (k) w.fx(w.rng.chance(0.5) ? 'notes' : 'confetti', k.cx + w.rng.range(-3, 3), k.y + 3, k.cz + 5); } if (w.t >= p.feast.end) { event(p, 'feast', 2 + p.feast.k, 'Alle reden noch vom Festmahl', 3); p.feast = null; } }
    if (p.dance) { const b = w.bld(p.dance.b); honour(w, p, 17 / 42); p.virt.zuht = Math.min(100, p.virt.zuht + 0.35); if (b && w.t % 40 === 0) w.fx('notes', b.cx, b.y + 3, b.cz); if (w.t >= p.dance.end) { event(p, 'dance', 2, 'Der Tanz in der Kemenate', 3); p.dance = null; } }
    if (p.joust) { const b = w.blds.find(q => q.pl === p.id && q.t === 'tourney'); honour(w, p, p.joust.h / 60); p.virt.zuht = Math.min(100, p.virt.zuht + 0.3); if (b && w.t % 50 === 0) { w.sfx(w.rng.chance(0.5) ? 'cheer' : 'gallop', b.cx, b.cz); w.fx('confetti', b.cx + w.rng.range(-4, 4), b.y + 2, b.cz); } if (w.t >= p.joust.end || !b) { event(p, 'joust', 3, 'Das Turnier war ein Erfolg', 4); p.joust = null; } }
  }
}
