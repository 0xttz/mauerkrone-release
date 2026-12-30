// Truppen: Befehle, Zielwahl, Nah- und Fernkampf, Formationen, Wild und Woelfe.
import { wacht } from './befolgen.js';
import { eilplaetze, anlauf, fest } from './ankunft.js';
import { UNITS, MULT, STANCE } from '../data/units.js';
import { BLD, WALLS } from '../data/buildings.js';
import { plattform, zugestellt, drinnen } from '../data/turmformen.js';
import * as BAL from '../data/balance.js';
import { TER } from '../data/terrain.js';
import { NO_DECK } from './nav.js';
import { anschluss, tickVerbaende, imGlied, treffer, verlust, wucht, gesenkt, speerAbprall, hinterhalt, feuerfrei, zielfrei, tauglich, verbandVon, posten, verbandOrder, queueResult, verband } from './verband.js'; // Verbände: docs/SCHLACHT.md, Abschnitt Schnittstelle
import { wankt } from './moral.js';
import { SCHLACHT } from '../data/schlacht.js';
import { feldherr, pruneBanners } from './bannerfolge.js';
import { pathTo, step, slide, setAnim, nodeOf, stufe } from './move.js';
import { releaseWorker, shun } from './jobs.js';
import { hyp } from './unit.js';
import { carrying, litterIds, marchSpeed } from './litters.js';
import { tickFluss, ruht } from './fluss.js';
import { beginne, tickLauf } from './lauf.js';
import { event } from './court.js';
import { hitTor } from './bresche.js';
import { entzuende, tickEngine, tickCrew, tickTunnel, igniteTile, freeCrew, specialOrder, siegeOrder, siegeAttack } from './siege.js';
import { def, edge, braced, stroke, ausklang, plan, release, land, struck, missile, learn, practice, drillOrder, attacking } from './drill.js'; // Raenge und Kampfschulen
import { GRADES } from '../data/drill.js';
import { verwundet, gefallen } from './besatzung.js';
import { streife } from './streifen.js';
import { trauer, inDeckung } from './regung.js';
import { TREPPEN_KAMPF } from '../data/treppe.js';
import { tickTreppe, startTreppe, kannTreppeBetreten } from './treppe.js';
import { umgehe } from './hindernis.js';
import { doktrinSchadenFaktor, doktrinTempoFaktor, heulbolzenTreffer } from './field-doktrin.js';
import { grabenDeckung, grabenTempoFaktor, imWaldHinterhalt } from './field-pionier.js';
import { lordStats, wacheRufen, tickLeibgarde } from './bergfried.js';
import { hangGrad } from '../data/field-maps.js';

const _ah = [0, 0];

// Mannschaft unter einem Schutzdach oder hinter der Schirmwand, dort nur gegen Schuetzen (x, z), die von vorn kommen
const roofed = (w, u, x, z) => { const e = u.crew && w.unit(u.crew), d = e && UNITS[e.u]; if (!d) return null; if (d.roof) return e; if (!d.cover || x === undefined) return null; const a = x - e.x, b = z - e.z; return a * Math.sin(e.yaw) + b * Math.cos(e.yaw) > 0.3 * hyp(a, b) ? e : null; };
const RT = { arrow: 'arrow', bolt: 'bolt', javelin: 'javelin', fire: 'fire', stone: 'stone', boulder: 'stone', firebolt: 'fire', spear: 'bolt', rocks: 'stone' };
const FLY = { arrow: 2.3, bolt: 3, javelin: 1.5, fire: 0.95, stone: 1.35, boulder: 1.15, firebolt: 2.6, spear: 3.2, rocks: 1.35 };
export const soldier = u => !!u.mil && !UNITS[u.u].engine;
export const lead = u => STANCE[u.st]?.lead ?? 9;
export const swing = { blade: 'slash', thrust: 'stab', blunt: 'smash', axe: 'smash', stone: 'smash' };
const act = (w, u, a) => { u.anim = a; u.at = w.t; };
export const face = (u, x, z) => { u.yaw = Math.atan2(x - u.x, z - u.z); };
export const armorOf = t => UNITS[t.u]?.armor || (t.u === 'wild' ? 'beast' : 'cloth');
export const istRegen = w => { const x = w.flags?.wx; if (x) return (x.k === 'rain' || x.k === 'storm') && (x.a ?? 0) > 0.2; return (w.opt?.rain || 0) > 0.2; };
const schwerImNass = (w, u, d) => { if (!d.mount || d.lightMount) return false; const ter = w.map.ter[w.idx(u.x, u.z)]; return ter === TER.SHALLOW || ter === TER.MARSH; };

// ---------- Schaden ----------
export function hurt(w, u, dmg, by = -1, src = 0) {
  if (u.hp <= 0 || u.rm || u.under || u.bett > w.t) return; /* bett: liegt verwundet in seiner Kammer */ if (u.trb && src) { const a = w.unit(src); if (a?.trb === u.trb && u.trp > a.trp + 0.02) dmg *= TREPPEN_KAMPF.hoehenBonusDef; } if (u.dfT > w.t) dmg *= u.df; if (u.gr) dmg *= GRADES[u.gr].def; if (src && w.vb.length) dmg = treffer(w, u, dmg, by, src); if (w.opt.god !== undefined && u.pl === w.opt.god) return;
  const vor = u.hp, previousHit = u.ht;
  u.hp -= dmg; u.ht = w.t;
  if (by >= 0) u.hbp = by;
  if (src) u.hb = src;
  if (u.hp <= 0 && u.u === 'lord' && w.opt.vorrat && verwundet(w, u)) return;
  if (u.hp <= 0) kill(w, u, by);
  else if (u.u === 'lord') {
    const p = w.pl[u.pl];
    // In a field battle, alert on first contact and after a lull. The last
    // 40 percent of the lord's health can disappear in a single volley.
    const field = (w.mission?.id === 'field' || !!w.mission?.feldSchlacht) && u.pl === 0 && p.lordId === u.id;
    const warn = field ? dmg > 0 && (vor >= u.mhp || previousHit == null || w.t - previousHit >= 10 * BAL.TPS)
      : u.hp < u.mhp * 0.4 && !(p.seen.lordlow > w.t);
    if (warn) {
      if (!field) p.seen.lordlow = w.t + 400;
      w.msg(u.pl, 'lordHurt', 3, u.x, u.z, field ? 'field' : undefined);
    }
  } else if (u.vip) {
    const p = w.pl[u.pl];
    if (p && u.hp < u.mhp * 0.65 && !(p.seen['vip_' + u.vip] > w.t)) {
      p.seen['vip_' + u.vip] = w.t + 300;
      w.msg(u.pl, 'vipHurt', 3, u.x, u.z, u.nam || UNITS[u.u]?.n);
    }
  }
  if (src) learn(w, src, u, Math.min(vor, dmg));
}
export function kill(w, u, by = -1) {
  u.hp = 0; u.trb = u.trp = u.trd = u.treppe = 0; if (u.vb) verlust(w, u, by); const d = UNITS[u.u], p = w.pl[u.pl], q = w.pl[by];
  if (d?.engine) { freeCrew(w, u); w.fx('collapse', u.x, u.y, u.z, { w: 1.4, d: 1.4, h: 1.4, wood: true }); w.sfx('raze', u.x, u.z); } else { { const a = u.hb && w.unit(u.hb), q = a ? hyp(u.x - a.x, u.z - a.z) || 1 : 0; w.emit('die', { u: { id: u.id, kind: u.kind, x: u.x, y: u.y, z: u.z, yaw: u.yaw, pl: u.pl, sex: u.sex, fem: u.u === 'civ' ? u.fem : undefined, up: u.up || u.lk === 2 ? 1 : 0, dir: q ? [(u.x - a.x) / q, (u.z - a.z) / q] : null } }); } if (u.u !== 'wild') w.sfx(u.u === 'wolf' || u.u === 'hound' ? 'yelp' : u.fem ? 'die_f' : 'die_m', u.x, u.z, 0.7); }
  trauer(w, u); // wer daneben steht, erschrickt
  if (u.mil && u.hb && !/^mb\d/.test(w.mission?.id || '')) react(w, u, u.hb);
  if (u.u === 'cart') { if (q && u.cn) w.give(by, u.carry, Math.ceil(u.cn / 2)); if (p) w.msg(p.id, 'cartLost', 1, u.x, u.z); return; }
  if (u.u === 'civ') { const b = w.bld(u.job); if (b && u.hb && w.t - (u.ht || -99) < 3 && w.foe(u.pl, w.unit(u.hb)?.pl ?? u.pl)) shun(w, b); releaseWorker(w, u); if (p) event(p, 'dead', -Math.min(5, ((p.events.find(e => e.id === 'dead')?.v || 0) * -1) + 0.5), 'Trauer um die Toten', 3); if (q) { q.stats.civ = (q.stats.civ || 0) + 1; q.virt.zuht = Math.max(0, q.virt.zuht - 0.8); } return; }
  if (u.crew) { const b = w.unit(u.crew) || w.bld(u.crew), L = b?.cw || b?.crew; if (L) { const i = L.indexOf(u.id); if (i >= 0) L.splice(i, 1); } }
  if (u.mil) { if (p) p.stats.lost++; if (w.flags.bes) gefallen(w, u); if (q && by !== u.pl) { q.stats.killed++; const v = (d.gold || 8) / 60 + (u.u === 'bandit' || u.u === 'poacher' ? 0.35 : 0); q.virt.staete = Math.min(100, q.virt.staete + v * 0.5); } if (u.u === 'lord' && p) p.killer = by; }
}
export function power(w, a, da, t, base, type) {
  const mult = MULT[type]?.[armorOf(t)] ?? 1;
  let v = base * (da.pierce ? mult + (1.05 - mult) * da.pierce : mult);
  const p = w.pl[a.pl]; if (p) v *= BAL.REGIME[p.regime].dmg * p.mods.atk; if (a.bfT > w.t) v *= a.bf; const dt = UNITS[t.u]; if (dt?.mount && da.vsMount) v *= da.vsMount; if (w.mission?.id === 'field' || w.mission?.feldSchlacht) { v *= doktrinSchadenFaktor(w, a, t, type); if (w.pl[a.pl]?.partei !== 'prussen' && imWaldHinterhalt(w, a) && !a.up && !da.mount) v *= 1.12; } return a.gr || a.sc ? v * edge(w, a, t, type) : v;
}

export function hangTempo(w, x, z, ux, uz, d) {
  const H = SCHLACHT.HOEHE;
  const grad = hangGrad(w, x, z, ux, uz);
  if (Math.abs(grad) <= H.hangAb) return 1;
  if (grad > H.hangAb) {
    const excess = grad - H.hangAb;
    if (d?.mount && !d.lightMount) return Math.max(H.bergaufMinRitter, 1 - excess * H.bergaufRitter);
    if (d?.mount && d.lightMount) return Math.max(H.bergaufMinFuss, 1 - excess * H.bergaufLeicht);
    return Math.max(H.bergaufMinFuss, 1 - excess * H.bergaufFuss);
  }
  return Math.min(H.bergabMax, 1 + (-grad - H.hangAb) * H.bergabPlus);
}

// ---------- Fernkampf ----------
export function rangeOf(w, u, d, t) {
  const p = w.pl[u.pl]; let r = d.rng;
  if (p?.guilds.bowmen && (d.rtype === 'arrow' || d.rtype === 'bolt')) r += 2;
  if (istRegen(w) && d.rtype === 'arrow') r = Math.max(6, r - 2.5);
  const dy = u.y - (t ? t.y : w.hAt(u.x, u.z));
  if (u.up) { if (dy > 1.6) r += Math.min(4.5, (dy - 1) * 0.75); }
  else { const H = SCHLACHT.HOEHE; if (dy > H.fernAb) r += Math.min(H.fernMax, (dy - 0.45) * H.fernJeMeter); }
  return r;
}
export function cover(w, sx, sz, sy, up, t) {
  const C = BAL.COVER; let k = 1; if (t.y - sy > 1.5) k *= C.merlon; if (t.cv > w.t) k *= C.mantlet; if (t.sc) k *= missile(t); const sl = UNITS[t.u]?.schildlos; if (sl && !(t.cv > w.t)) k *= sl; const ps = UNITS[t.u]?.setzschild; if (ps) { const V = t.vb ? verbandVon(w, t) : null, steht = !t.path && !t.run && !t.cl && !t.lk && (!V || V.ph === 'steht' || V.ph === 'sammelt'), dx = sx - t.x, dz = sz - t.z, dist = hyp(dx, dz) || 1, vorn = dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw); if (steht && vorn > 0.25 * dist) k *= ps; else if (!steht && vorn < -0.25 * dist) k *= 0.78; } const sd = up && !t.up && t.path && !t.lk && UNITS[t.u]?.schild; if (sd && (sx - t.x) * Math.sin(t.yaw) + (sz - t.z) * Math.cos(t.yaw) > 0) k *= sd; /* Schild über den Kopf beim Anlaufen auf eine Mauer: nur gegen Geschosse von oben und von vorn, im Feld gelten die alten Kräfte */ const i = w.idx(t.x, t.z); if (!t.up && w.map.ter[i] === TER.FOREST) k *= C.forest; if (w.mission?.vorbereitung?.werke?.length) k *= grabenDeckung(w, t);
  if (!t.up) { const d = hyp(sx - t.x, sz - t.z) || 1, dx = (sx - t.x) / d, dz = (sz - t.z) / d; if (sy - t.y < 3.5) for (const s of [0.9, 1.8]) { if (s > d - 1) break; const x = t.x + dx * s, z = t.z + dz * s; if (!w.inside(x, z)) break; const j = w.idx(x, z); if (w.nav.deck[j] > NO_DECK && w.nav.deck[j] - t.y > 2.2) { k *= C.wall; break; } } } return k;
}
// o: { k, dmg, bd (Gebaeudeschaden), sp (Streuradius), fire, tg | x,z,y, miss }
export function shoot(w, s, o) {
  const t = o.tg ? w.unit(o.tg) : null; let x = t ? t.x : o.x, z = t ? t.z : o.z, y = t ? t.y + (UNITS[t.u]?.engine ? 0.7 : 0.5) : o.y ?? w.hAt(o.x, o.z); const d = hyp(x - s.x, z - s.z), T = Math.max(2, Math.round(d / FLY[o.k] + (o.k === 'boulder' ? 8 : o.k === 'stone' || o.k === 'rocks' ? 4 : 0)));
  let hit = 1, dm = o.dmg; if (t && !o.sp) { const c = cover(w, s.x, s.z, s.y, s.up, t), mv = t.path ? 0.14 : 0, regen = istRegen(w) && o.k === 'arrow' ? 0.08 : 0, H = SCHLACHT.HOEHE, hoeheAcc = !s.up && !t.up ? (s.y - t.y > 0.7 ? H.treffOben : t.y - s.y > 0.8 ? -H.treffUnten : 0) : 0, acc = Math.max(0.25, 0.96 - d * 0.011 - mv - regen + hoeheAcc) * (0.35 + 0.65 * c); hit = w.rng.next() < acc && !(t.crew && roofed(w, t, s.x, s.z)) ? 1 : 0; dm *= 0.4 + 0.6 * c; if (!hit) { const a = w.rng.next() * 6.283, r = 0.5 + w.rng.next() * 0.9; x += Math.cos(a) * r; z += Math.sin(a) * r; y = w.hAt(x, z); } else t.inc = (t.inc || 0) + dm; }
  else if (o.sp) { const e = (o.err ?? 0.5) * (0.5 + d / 40), a = w.rng.next() * 6.283, r = Math.sqrt(w.rng.next()) * e; x += Math.cos(a) * r; z += Math.sin(a) * r; if (t && t.path && t.path.length) { x += (t.x - t.ox) * T * 0.7; z += (t.z - t.oz) * T * 0.7; } }
  // Ein Stein fällt steil: Was knapp hinter einer Mauer landen würde, schlägt vorher in die Mauer ein (Gefälle rund 48 Grad). Vorher trafen nur vier von zehn Steinen das Mauerwerk. Bei der Ringmauer zählt die volle Höhe der Bauart, sonst hielten die niedrigeren alten Abschnitte (mauerwuchs.js) länger stand als die hohen
  let an = null; if (o.sp && (o.k === 'boulder' || o.k === 'stone') && d > 6) { const ux = (s.x - x) / d, uz = (s.z - z) / d, y0 = w.hAt(x, z); for (let q = 3.6; q > 0.2; q -= 0.2) { const a = x + ux * q, b = z + uz * q; if (!w.inside(a, b, 1)) continue; const j = w.idx(a, b), B = w.occ[j] && w.bld(w.occ[j]), h = w.wk[j] && !w.friend(w.wown[j], s.pl) ? Math.max(w.top[j], w.wk[j] === 3 ? w.tileH(j) + WALLS.wall.h : -99) : B && !w.friend(B.pl, s.pl) && (BLD[B.t].tower || B.gate) ? B.y + (plattform(B) || 2) : -99; if (h > y0 + q * 1.1) { x = a; z = b; y = y0 + q * 1.1; an = [-ux, -uz]; break; } } }
  w.shots.push({ k: o.k, pl: s.pl, src: s.id, tg: t ? t.id : 0, x, z, y, ...(an ? { an } : null), t: w.t + T, dmg: dm, bd: o.bd || 0, sp: o.sp || 0, hit, fire: o.fire || 0, ve: o.ve || 0, bi: o.bi || 0, ...(o.zg ? { zg: o.zg } : null) });
  // Einschlag fuer die Darstellung: Figur, Mauerwerk (an der Aussenseite, damit der Pfeil sichtbar steckt) oder Boden
  let ein; if (t && hit && !o.sp) ein = 'unit'; else { const fest = (a, b) => { const j = w.idx(a, b); return w.wk[j] > 0 ? w.top[j] : w.occ[j] && w.nav.solid[j] === 1 ? w.hAt(a, b) + 2 : -99; }, h = fest(x, z); if (h > w.hAt(x, z) + 0.6) { ein = 'wall'; if (!o.sp) { const ux = (s.x - x) / (d || 1), uz = (s.z - z) / (d || 1); for (let i = 0; i < 12 && fest(x, z) > -99; i++) { x += ux * 0.25; z += uz * 0.25; } y = Math.max(w.hAt(x, z) + 0.3, Math.min(h - 0.2, o.bi || t ? (t ? t.y : y) - 0.3 : y)); } } }
  if (ein === 'wall' && !o.sp) w.shots[w.shots.length - 1].w = 1; // klappert gegen Stein
  w.emit('proj', { id: o.k, a: [s.x, s.y + (o.h ?? 0.8), s.z], b: [x, y, z], t: T, fire: o.fire ? 1 : 0, hit: ein });
}
export function tickShots(w) {
  if (!w.shots.length) return; const keep = [];
  for (const s of w.shots) { if (s.t > w.t) { keep.push(s); continue; }
    const type = RT[s.k]; if (s.sp) { splash(w, s, type); continue; } const t = w.unit(s.tg); if (t && s.hit) { t.inc = Math.max(0, (t.inc || 0) - s.dmg); if (t.hp > 0 && hyp(t.x - s.x, t.z - s.z) < 2.2 && !(t.crew && roofed(w, t))) { hurt(w, t, s.dmg * (s.ve && UNITS[t.u]?.engine ? s.ve : 1), s.pl, s.src); if (s.k === 'bolt' && (w.mission?.id === 'field' || w.mission?.feldSchlacht) && w.pl[s.pl]?.partei === 'orden') heulbolzenTreffer(w, w.unit(s.src), t); if (s.fire && UNITS[t.u]?.engine && (s.k !== 'arrow' || w.rng.chance(0.06))) entzuende(w, t, s.k === 'arrow' ? 0.05 : s.k === 'firebolt' ? 0.25 : 0.2); if (s.zg) struck(w, s, t); react(w, t, s.src); if (s.k !== 'arrow' || w.t % 3 === 0) w.sfx(armorOf(t) === 'plate' || armorOf(t) === 'mail' ? 'mail' : 'arrow_hit', t.x, t.z, 0.4); } } else if (t && t.hp > 0 && hyp(t.x - s.x, t.z - s.z) < 3.5) react(w, t, s.src); if (s.fire) flameAt(w, s);
    if (s.w && w.t % 2) w.sfx('arrow_stone', s.x, s.z, 0.35);
    if (s.bi) { const b = w.bld(s.bi); if (b) w.hitBld(b, s.bd || 1, s.pl, s.fire ? 0.16 : 0); }
  }
  w.shots = keep;
}
function flameAt(w, s) { const i = w.idx(s.x, s.z); if (!w.inside(s.x, s.z, 1)) return; if (w.pitch[i]) igniteTile(w, i, s.pl); if (w.wk[i] && s.bd > 1 && !w.friend(w.wown[i], s.pl)) w.hitWall(i, s.bd * (w.wk[i] > 1 ? BAL.HAND.stone : 1), s.pl); const b = w.occ[i] && w.bld(w.occ[i]); if (b && w.foe(s.pl, b.pl)) w.hitBld(b, s.bd || 1, s.pl, s.k === 'arrow' ? 0.14 : 0.5); }
function splash(w, s, type) {
  const big = s.k === 'boulder' || s.k === 'stone'; w.fx(s.fire ? 'firehit' : big ? 'stonehit' : 'rocks', s.x, s.y, s.z, { r: s.sp }); if (big || w.t % 2) w.sfx(s.fire ? 'fire_hit' : 'stone_hit', s.x, s.z);
  w.forNear(s.x, s.z, s.sp + 0.4, t => { if (s.an && !t.up && (t.x - s.x) * s.an[0] + (t.z - s.z) * s.an[1] > 0.4) return; /* die Mauer fängt es ab: wer dahinter steht, bekommt nichts ab */ if (!w.foe(s.pl, t.pl) && !(big && t.pl === s.pl && t.mil && !t.up && w.rng.chance(0.3))) return; if (t.under || t.inside) return; const q = hyp(t.x - s.x, t.z - s.z), f = 1 - 0.55 * Math.min(1, q / (s.sp + 0.4)); hurt(w, t, s.dmg * f * (MULT[type]?.[armorOf(t)] ?? 1) * (UNITS[t.u]?.engine ? s.ve || 1 : 1), s.pl, s.src); if (s.fire && UNITS[t.u]?.engine) entzuende(w, t, 0.2); if (t.hp > 0) react(w, t, s.src); });
  if (big) for (const [a, b, h] of [[0, 0, 205], [1, 0, 190], [-1, 0, 190], [0, 1, 190], [0, -1, 190]]) { const i = w.idx(s.x + a, s.z + b); if (w.inside(s.x + a, s.z + b, 1) && !w.wk[i] && !w.occ[i]) w.trail[i] = Math.max(w.trail[i], h); } // aufgerissener Boden
  if (s.bd) { const done = new Set(), hit = (x, z, f) => { if (!w.inside(x, z, 1)) return; const i = w.idx(x, z); if (w.wk[i] && !w.friend(w.wown[i], s.pl)) w.hitWall(i, s.bd * f * (w.wk[i] > 1 ? BAL.STEIN.wall : 1), s.pl); const b = w.occ[i] && w.bld(w.occ[i]); if (b && !done.has(b.id) && !w.friend(b.pl, s.pl)) { done.add(b.id); w.hitBld(b, s.bd * f, s.pl, s.fire); } }; hit(s.x, s.z, 1); if (s.sp > 1) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) hit(s.x + a, s.z + b, s.k === 'boulder' ? 0.45 : 0.28); }
  if (s.fire) flameAt(w, { ...s, bd: 1 });
}
// Getroffene schlagen zurück, rufen Kameraden im Umkreis (und echte Kasernen-Verstärkung) und scheuchen Zivilisten auf
export function react(w, t, src) {
  const a = w.unit(src); if (!a || a.hp <= 0 || !w.foe(t.pl, a.pl)) return;
  const pr = /^mb\d/.test(w.mission?.id || '');
  if (!pr && t.mil && !t.inKeep) wacheRufen(w, t, a);
  for (const q of [t, ...w.near(t.x, t.z, pr ? 5 : 13)]) {
    if (!q || q.rm || q.hp <= 0 || q.under || q.inside) continue;
    if (q !== t && q.id === t.id) continue;
    if (q.u === 'civ') {
      if (q.pl === t.pl && !q.leave && !(q.pause === 'alarm' && q.pauseT > w.t) && (pr || hyp(q.x - t.x, q.z - t.z) <= 8) && !verdeckt(w, a, q)) inDeckung(w, q, a);
      continue;
    }
    if (!q.mil || (pr && q.tg) || UNITS[q.u].engine || q.crew || helfer(UNITS[q.u]) || q.vip) continue;
    if (!w.friend(q.pl, t.pl) || !w.foe(q.pl, a.pl)) continue;
    if (q.o && q.o.k !== 'amove' && q.o.k !== 'patrol') continue;
    if (q.st === 'hold' && (pr || q.pl === 0 || q.up) && !UNITS[q.u].rng) continue; // Spieler-Haltung, Preußen-Schleichen und Mauerwachen bleiben auf Posten
    const d = hyp(a.x - q.x, a.z - q.z);
    if (d >= (q.st === 'attack' ? (pr ? 34 : 38) : (pr ? 28 : 30))) continue;
    const erreichbar = UNITS[q.u].rng
      ? !(SCHLACHT.SICHTLINIE?.befehl && verdeckt(w, q, a))
      : w.nav.reach(nodeOf(w, q), nodeOf(w, a), q.pl);
    if (erreichbar) {
      if (pr) { q.tg = a.id; q.alT = w.t + 80; }
      else { q.alT = Math.max(q.alT || 0, w.t + 180); if (!q.tg) q.tg = a.id; }
    } else if (!pr && !UNITS[q.u].rng && !q.up && !q.o && !q.tg && !w.pl[q.pl]?.ai && q.pl > 0 && d < 22) {
      // Von unerreichbarem Schützen beschossen (z.B. über Mauer/Fluss): Schild hoch und kurz in Deckung zurück
      q.cv = w.t + 60;
      const l = hyp(q.x - a.x, q.z - a.z) || 1;
      const rx = q.x + ((q.x - a.x) / l) * 6, rz = q.z + ((q.z - a.z) / l) * 6;
      const n = w.nav.nearest(rx, rz, q.pl, nodeOf(w, q), 6);
      if (n >= 0) { q.o = { k: 'move', n }; q.path = null; q.alT = Math.max(q.alT || 0, w.t + 140); }
    }
  }
}

// ---------- Ziele ----------
export const seen = (w, u, t) => { if (t.under || t.inside || (!t.mil && t.pl >= 0 && !w.pl[t.pl]?.alive)) return false; // wessen Burgherr gefallen ist, der darf unbehelligt gehen
  const d = UNITS[t.u]; if (d?.stealth && !(w.t - (t.sT || -99) < 40) && w.map.ter[w.idx(t.x, t.z)] === TER.FOREST && hyp(t.x - u.x, t.z - u.z) > 4.5) return false; return true; };
// Steht zwischen zweien am Boden eine hohe Mauer, sehen sie sich nicht: Wer im Hof wartet, ist vor Pfeilen von draußen sicher
// SICHTLINIE gilt für jeden Fernkämpfer, ob Spieler, KI oder Räuber: Er erreicht nur, was er sehen kann. Gemessen wird vom Auge des Schützen zur Brust des Ziels gegen die Oberkante von Mauer und Palisade, Halbkachel um Halbkachel. Vorher zählte nur ein Wehrgang, der beide um 2,2 überragt:
// Stand das Ziel einen Meter höher als der Mauerfuß, war der ganze Hof ungedeckt, und durch eine Palisade (kein Wehrgang) schoss man immer
// STURM_WEITER.dicht: Das Ziel des Angriffsmarschs liegt näher als VERSPERRT am letzten erreichbaren Fleck und trotzdem auf der anderen Seite von Mauer oder Palisade (anderes Gebiet im Wegenetz)
export function getrennt(w, pl, i, x, z) { const g = w.nav.nearest(x, z, pl, -1, 1); if (i < 0 || g < 0) return false; const lab = w.nav.regions(pl).lab; return lab[g] !== lab[i]; }
export function verdeckt(w, u, t) {
  if ((u.trb || t.trb) && u.trb !== t.trb) return true;
  const S = SCHLACHT.SICHTLINIE, R = S ? S.rand : 0, D = w.nav.deck; if ((u.up || t.up) && !R) { if (!S?.treppe || u.up) return false; const j = w.idx(t.x, t.z); if (D[j] > NO_DECK && Math.abs(t.y - D[j]) <= S.treppe) return false; } /* treppe: Wer oben auf Wehrgang, Turm oder Torhaus steht, ist zu sehen wie immer, und wer selbst oben steht, sieht wie immer. Nur ein Ziel, das erhöht gilt, aber nicht oben steht (auf der Treppe hinter der Mauer), wird vom Boden aus gerechnet wie eines am Boden */ const dx = t.x - u.x, dz = t.z - u.z;
  if (!S) { const n = Math.ceil(hyp(dx, dz)), h = Math.max(u.y, t.y) + 2.2; for (let k = 1; k < n; k++) { const j = w.idx(u.x + dx * k / n, u.z + dz * k / n); if (D[j] > h) return true; } return false; }
  if (w.nav.freieSicht(u.x | 0, u.z | 0, t.x | 0, t.z | 0)) return false; // im offenen Feld der Regelfall
  const l = hyp(dx, dz), n = Math.ceil(l * 2), a = u.y + S.auge, b = t.y + S.brust, ju = w.idx(u.x, u.z), jt = w.idx(t.x, t.z), N = w.N; let p = ju;
  for (let k = 1; k < n; k++) { const j = w.idx(u.x + dx * k / n, u.z + dz * k / n); if (sperrt(w, S, R, j, k, n, l, u, t, a, b, ju, jt)) return true;
    if (S.ecke && j !== p) { const d = j - p, s = d > 0 ? N : -N; if ((d === s + 1 || d === s - 1) && sperrt(w, S, R, p + s, k, n, l, u, t, a, b, ju, jt) && sperrt(w, S, R, j - s, k, n, l, u, t, a, b, ju, jt)) return true; } /* ecke: Die Linie wechselt schräg die Kachel. Stehen beiderseits der Ecke Mauerstücke, geht sie nicht durch den Spalt einer schräg gesetzten Mauer */ p = j; } return false;
}
// Deckt die Kachel j die Linie an der Stelle k von n?
function sperrt(w, S, R, j, k, n, l, u, t, a, b, ju, jt) {
  if (j === ju || j === jt) return false; const m = w.wk[j]; if (m === 2) return false; /* die niedrige Mauer deckt nicht, das war schon immer so (tests/shelter-wall.mjs) */ const D = w.nav.deck, h = D[j] > NO_DECK ? D[j] : m === 1 || m === 3 ? w.top[j] : NO_DECK; if (h <= a + (b - a) * k / n + S.luft) return false;
  if (S.tor && w.nav.solid[j] === 2) { const g = w.bld(w.occ[j])?.gate; if (g && (g.br || g.open >= S.tor)) return false; } // durch die Durchfahrt eines offenen oder aufgebrochenen Tors sieht man hindurch
  if (R) { const du = l * k / n; if ((u.up && du <= R && Math.abs(h - u.y) <= S.eben) || (t.up && l - du <= R && Math.abs(h - t.y) <= S.eben)) return false; } // wer oben steht, tritt an die Brüstung: Der Wehrgang unter den eigenen Füßen verdeckt nichts
  return true;
}
// Leine am Angriffsmarsch (o.leine, Kacheln um sein Ziel o.n): Wer wegen einer Burg kommt, setzt einem fliehenden Wehrlosen nicht über die ganze Karte nach. Weiter draußen sieht er ihn nicht als Ziel und lässt von ihm ab. Bewaffnete Feinde betrifft das nicht
const zuWeit = (w, o, t) => { const i = o.n % w.nav.S; return hyp(t.x - i % w.N - 0.5, t.z - ((i / w.N) | 0) - 0.5) > o.leine; };
// Prüft ohne Heap-Allokation, ob ein anderer lebender Feind derselben Ebene näher auf dem Strahl zwischen u und t steht (Front-Abschirmung)
function istAbgeschirmt(w, u, t, q, cands) {
  const tx = t.x - u.x, tz = t.z - u.z, maxF = q - 0.8, maxF2 = maxF * maxF, q2 = q * q;
  const uUp = u.up | 0, tUp = t.up | 0, uY = u.y, uPl = u.pl;
  for (let i = 0; i < cands.length; i++) {
    const f = cands[i];
    if (f === u || f === t || f.hp <= 0 || f.rm || !f.mil || f.crew || f.under || f.inside || f.cl || f.trb) continue;
    if ((f.up | 0) !== uUp || (f.up | 0) !== tUp || Math.abs(f.y - uY) >= 1.3 || f.pl === uPl) continue;
    if (UNITS[f.u]?.engine || !w.foe(uPl, f.pl)) continue;
    const fx = f.x - u.x, fz = f.z - u.z, fd2 = fx * fx + fz * fz;
    if (fd2 >= maxF2) continue;
    const dot = fx * tx + fz * tz;
    if (dot > 0 && dot * dot > 0.5625 * fd2 * q2) return true;
  }
  return false;
}
const meleeReach = (d, t) => reachOf(d) + (UNITS[t.u]?.engine ? 0.55 : 0);
const inMeleeReach = (u, d, t) => {
  const dy = Math.abs(t.y - u.y);
  return hyp(t.x - u.x, t.z - u.z) <= meleeReach(d, t) && dy < 1.25 && (!!t.up === !!u.up || dy < 0.8);
};
// Liefert einen physisch blockierenden oder in direkter Reichweite stehenden lebenden Feind (Zero-Allocation über w.grid)
function kontaktFeind(w, u, d, strict) {
  if (d.rng || u.crew || u.under || u.inside || u.cl || u.trb) return null;
  if (u._kontaktFeind) {
    const kf = w.unit(u._kontaktFeind);
    u._kontaktFeind = 0;
    if (kf && kf.hp > 0 && !kf.rm && kf.mil && !kf.crew && !kf.under && !kf.inside && !kf.cl && !kf.trb && w.foe(u.pl, kf.pl) && seen(w, u, kf) && inMeleeReach(u, d, kf) && (!u.up || u.o || posten(w, u, kf))) {
      return kf;
    }
  }
  if (!w.grid || !w.gs || !w.gw) return null;
  const g = w.gs, W = w.gw, E = w._eins, uUp = u.up | 0, uPl = u.pl;
  const r = strict ? (d.mount ? 0.90 : 0.72) : reachOf(d);
  const x0 = Math.max(0, ((u.x - r) / g) | 0), x1 = Math.min(W - 1, ((u.x + r) / g) | 0);
  const z0 = Math.max(0, ((u.z - r) / g) | 0), z1 = Math.min(W - 1, ((u.z + r) / g) | 0);
  let best = null, bd2 = r * r;
  for (let gz = z0; gz <= z1; gz++) {
    for (let gx = x0; gx <= x1; gx++) {
      const ci = gz * W + gx;
      if (E && E[ci] === uPl) continue;
      const cell = w.grid[ci];
      for (let k = 0; k < cell.length; k++) {
        const o = cell[k];
        if (o === u || o.hp <= 0 || o.rm || !o.mil || o.crew || o.under || o.inside || o.cl || o.trb) continue;
        if (UNITS[o.u]?.engine || (o.up | 0) !== uUp || o.pl === uPl || !w.foe(uPl, o.pl)) continue;
        if (strict && !d.mount && UNITS[o.u]?.mount && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 > 0.90 * 0.90) continue;
        const dx = o.x - u.x, dz = o.z - u.z, d2 = dx * dx + dz * dz;
        if (d2 <= bd2 && Math.abs(o.y - u.y) < 1.25 && seen(w, u, o) && (!u.up || u.o || posten(w, u, o))) {
          bd2 = d2; best = o;
        }
      }
    }
  }
  return best;
}
export function acquire(w, u, d, r, still, focus) { // still = nur, was ohne Schritt erreichbar ist
  if (w.mission?.sichtWeite && r > w.mission.sichtWeite) r = w.mission.sichtWeite;
  let best = null, bs = -1e9; const rg = !!d.rng, a = nodeOf(w, u), arr = rg ? MULT[d.rtype] : null;
  const cands = focus ? [focus] : w.near(u.x, u.z, r, u.pl);
  // A named target still has to pass the usual visibility and line of fire checks.
  // A player's own units can never be foes. Keep them out of the candidate list.
  for (const t of cands) {
    if (t === u || (!t.mil && t.u !== 'civ' && t.u !== 'cart') || !w.foe(u.pl, t.pl) || !seen(w, u, t)) continue; if (!t.mil && u.pl === -2 && !u.o && hyp(t.x - u.hx, t.z - u.hz) > 11) continue; if (!t.mil && u.o?.leine && zuWeit(w, u.o, t)) continue; if (d.beast && UNITS[t.u]?.engine) continue; const q = hyp(t.x - u.x, t.z - u.z), dt = UNITS[t.u]; let s;
    if (rg) { if (t.crew && roofed(w, t, u.x, u.z)) continue; const outOfRange = q > rangeOf(w, u, d, t); if (outOfRange && (still || u.st === 'hold')) continue;
      s = 60 - q * 1.7 + (arr[armorOf(t)] || 0.5) * 34; if ((t.inc || 0) >= t.hp) s -= 90; if (dt?.rng) s += 8; if (dt?.engine) s -= t.u === 'mantlet' ? 70 : 34; if (t.u === 'engineer') s += 12; if (t.u === 'ladder') s += q < 7 ? 12 : 0; /* Leitern fallen erst nah an der Mauer auf */ if (!t.mil) s -= 45; if (t.y - u.y > 1.5) s -= 14; if (outOfRange) s -= 30; if (SCHLACHT.REITERFEUER && dt?.mount && u.vb && q < SCHLACHT.REITERFEUER.nah && !w.pl[u.pl]?.ai) s += SCHLACHT.REITERFEUER.plus; /* Schützen des Spielers im Fähnlein nehmen Reiter zuerst, die ihnen nahe kommen */ if (s > bs && verdeckt(w, u, t)) continue; }
    else { if (d.mount && t.up && !u.up) continue; if (still && (q > reachOf(d) + (dt?.engine ? 0.55 : 0) || Math.abs(t.y - u.y) >= 1.25 || (!!t.up !== !!u.up && Math.abs(t.y - u.y) >= 0.8))) continue; if (Math.abs(t.y - u.y) > 1.3 || !!t.up !== !!u.up || q > 2) if (!w.nav.reach(a, nodeOf(w, t), u.pl)) continue; const mc = w.t - (t.mcT || -99) < 14 ? t.mc : 0; s = 60 - q * 9 - Math.min(mc, 3) * 4; if (!t.mil) s -= 26; if (dt?.engine) s += d.type === 'axe' ? 10 : -4; if (d.vsMount && dt?.mount) s += 14; if (t.id === u.hb) s += 6; if (s > bs && q > 1.2 && istAbgeschirmt(w, u, t, q, cands)) s -= 35; }
    if (s > bs && (rg ? !u.vb || zielfrei(w, u, t) : !u.up || u.o || posten(w, u, t))) { bs = s; best = t; }
  }
  if (best && !rg) { best.mc = (w.t - (best.mcT || -99) < 14 ? best.mc : 0) + 1; best.mcT = w.t; } return best;
}
// o.eil setzt nur Kapitel 2 bei Nacht: Die ganze Gruppe geht gleich schnell, auch wer in Rüstung sonst langsamer wäre
const speed = (w, u, d) => { if (u.o?.eil) return u.o.eil; let s = d.spd; if (u.o?.spd) s = Math.min(s, u.o.spd); if (w.mission?.id === 'field' || w.mission?.feldSchlacht) { s *= grabenTempoFaktor(w, u) * doktrinTempoFaktor(w, u, w.map.ter[w.idx(u.x, u.z)]); if (w.flags.wx?.k === 'snow') s *= 0.93; } return s; };
const gait = (u, d, s) => d.mount ? (u.run > 5 ? 'charge' : 'ride') : d.beast ? 'run' : u.carry ? 'carry' : s > 2.15 || (u.u === 'lord' && (u.tg || u.o?.k === 'att' || u.o?.k === 'amove') && s > 1.8) ? 'run' : 'walk';
export function walk(w, u, d, sp) {
  if (u.bt > w.t && !(u.bk & 1)) return 'moving'; /* mitten im Hieb laeuft keiner los: erst trifft die Waffe, dann gehen die Beine */
  let s = sp ?? speed(w, u, d);
  if ((w.mission?.id === 'field' || w.mission?.feldSchlacht) && !u.up && u.path && u.path[u.pi] !== undefined) {
    const i = u.path[u.pi] % w.nav.S;
    s *= hangTempo(w, u.x, u.z, (i % w.N + 0.5) - u.x, (((i / w.N) | 0) + 0.5) - u.z, d);
  }
  const x = u.x, z = u.z, r = step(w, u, s, gait(u, d, s));
  u.run = r === 'moving' && !schwerImNass(w, u, d) ? (u.run || 0) + hyp(u.x - x, u.z - z) : 0;
  return r;
}

// Weg zu einem Knoten, sonst so nah wie moeglich. Rueckgabe wie walk, 'no' = kommt nicht hin
// ers = 1: Der Pfad fuehrt nur zum naechstbesten erreichbaren Ort. Geht das Ziel unterwegs auf (Tor, Bresche), wird neu geplant; am Ende ist man ohne „near“ nicht da
export function goNode(w, u, d, n, near) {
  if (nodeOf(w, u) === n && !u.path) { const S = w.nav.S, i = n >= S ? n - S : n; if (hyp(u.x - i % w.N - 0.5, u.z - ((i / w.N) | 0) - 0.5) < 0.75) return 'arrived'; }
  if (u.ers && u.path && u.goal === n && (w.t + u.id) % 10 === 0 && w.nav.reach(nodeOf(w, u), n, u.pl)) { u.path = null; u.pw = 0; }
  if (!u.path || u.goal !== n) { if (u.pw > w.t) { setIdle(w, u, d); return 'wait'; } const r = pathTo(w, u, n); if (r === undefined) return 'wait'; if (r === false) { u.pw = w.t + 12; if (!near) return 'no'; const S = w.nav.S, i = n >= S ? n - S : n, m = w.nav.nearest(i % w.N, (i / w.N) | 0, u.pl, nodeOf(w, u), 40); if (m < 0 || m === nodeOf(w, u)) return 'no'; const q = pathTo(w, u, m); if (q === undefined) { u.pw = 0; setIdle(w, u, d); return 'wait'; } if (!q) return 'no'; u.goal = n; u.ers = 1; } if (!u.path) return 'arrived'; }
  const e = u.ers, r = walk(w, u, d); if (r === 'blocked') { u.pw = w.t + 3; } return r === 'arrived' && e && !near ? 'no' : r;
}
const setIdle = (w, u, d) => {
  if (w.t - u.at > 9 || u.anim === 'walk' || u.anim === 'run' || u.anim === 'ride' || u.anim === 'charge') {
    const kampf = u.u === 'lord' && (u.tg || u.o?.k === 'att' || u.o?.k === 'amove' || u.alT > w.t || w.t - (u.ht || -999) < 80 || w.some(u.x, u.z, 11, q => q.mil && w.foe(q.pl, u.pl) && !q.under && !q.inside && q.hp > 0));
    setAnim(w, u, kampf ? 'guard' : 'idle');
  }
};

// ---------- Angriff ----------
export const reachOf = d => (d.mount ? 1.25 : d.kind === 'pikeman' ? 1.5 : d.kind === 'spearman' ? 1.25 : 1.0) + (d.reach || 0);
const ready = (w, u) => { if (u.anim !== 'guard') setAnim(w, u, 'guard'); }; // zwischen zwei Angriffen in Kampfhaltung
export function strike(w, u, d, t, extra = 1) {
  face(u, t.x, t.z); if (u.cd > 0) { if (w.t - u.at > ausklang(u)) ready(w, u); return; }
  const nassBlock = schwerImNass(w, u, d);
  if (d.mount && !nassBlock && u.run > 3 && !u.up && t.vb && gesenkt(w, t, u)) { u.cd = Math.max(d.cd, 16); speerAbprall(w, u, t); return; }
  const k = stroke(u, d, 0); u.cd = d.cd; act(w, u, k.a || swing[d.type] || 'smash'); let v = power(w, u, d, t, d.dmg, d.type) * extra;
  if (d.charge && !nassBlock && u.run > 4 && !braced(t) && !(t.vb && gesenkt(w, t, u))) { v *= d.charge; w.fx('dust', t.x, t.y, t.z); }
  if (u.vb) v *= wucht(w, u, d, t);
  if (!UNITS[t.u]?.engine) { const amb = hinterhalt(w, u, d, t); if (amb > 1) v *= amb; u.sT = w.t; }
  u.run = 0; if (!u.trb) u.path = null; if (UNITS[t.u]?.engine) v = d.bdmg * 2.2 + v * 0.4;
  plan(w, u, k, t, v); // der Schaden faellt erst, wenn die Waffe ankommt: land() in drill.js
}
export function aimDelay(w, u, d) {
  const aimed = u.anim === 'aim' ? w.t - u.at : u.anim === 'xload' ? 9 : 0;
  const required = d.rtype === 'arrow' ? 4 : d.rtype === 'bolt' ? 3 : 0;
  return Math.max(0, required - aimed);
}
function volley(w, u, d, t) {
  face(u, t.x, t.z); if (u.vb && !feuerfrei(w, u, d, t)) return; if (u.cd > 0) { const k = w.t - u.at; if (d.rtype !== 'arrow' && k > (d.rtype === 'bolt' ? 7 : 12) && u.cd > 8 && u.anim !== 'aim' && u.anim !== 'xload' && !(u.sc && d.rtype !== 'bolt')) setAnim(w, u, d.rtype === 'bolt' ? 'xload' : 'guard'); else if (u.cd <= 8 && d.rtype === 'arrow') setAnim(w, u, 'aim'); return; } // der Bogenschuss zieht selbst den naechsten Pfeil, die Hut dazwischen risse ihn mitten im Griff ab
  const delay = aimDelay(w, u, d); if (delay) { u.cd = delay; setAnim(w, u, 'aim'); return; } // jeder Schuss beginnt mit Heben und Zielen, auch der erste nach dem Laufen. Wer steht und schiesst, zielt ohnehin schon laenger
  // The target or a friendly interceptor may have moved since the volley was called.
  if (u.vb && !u.up && !t.up && !w.pl[u.pl]?.ai && tauglich(t) && !zielfrei(w, u, t, true)) return;
  const k = stroke(u, d, 1); u.cd = istRegen(w) && d.rtype === 'arrow' ? Math.round(d.rcd * 1.28) : d.rcd; act(w, u, k.a || (d.rtype === 'bolt' ? 'xshoot' : d.rtype === 'arrow' ? 'shoot' : 'throw')); const fire = d.ignites ? 1 : d.rtype === 'arrow' && u.fa > w.t ? 1 : 0, amb = hinterhalt(w, u, d, t), dm = power(w, u, d, t, d.rdmg * (fire && !d.ignites ? 1.15 : 1), d.ignites ? '' : RT[d.rtype]) * amb; u.sT = w.t; release(w, u, k, { k: d.rtype, dmg: dm, tg: t.id, fire, sp: d.ignites ? 1.1 : 0, bd: d.ignites ? 14 : 0, err: 0.35 }, d.rtype === 'bolt' ? 'xbow' : d.rtype === 'arrow' ? 'bow' : 'throw');
}
// Ziel bekaempfen. chase: darf nachsetzen. true = beschaeftigt
export function fight(w, u, d, t, chase) {
  if (t.trb > 0 && !u.trb && !d.engine && !d.mount) {
    const b = w.bld(t.trb);
    if (!u.up && t.trp < 0.45 && b && b.dx >= 0 && hyp(u.x - (b.dx + 0.5), u.z - (b.dz + 0.5)) < 1.8) {
      if (kannTreppeBetreten(w, u, b, 1) === 'ok') { startTreppe(w, u, b, 1); return true; }
    }
    if (u.up && t.trp > 0.55 && b && w.occ[w.idx(u.x, u.z)] === b.id) {
      if (kannTreppeBetreten(w, u, b, -1) === 'ok') { startTreppe(w, u, b, -1); return true; }
    }
  }
  const q = hyp(t.x - u.x, t.z - u.z), dy = Math.abs(t.y - u.y), adj = q <= reachOf(d) + (UNITS[t.u]?.engine ? 0.55 : 0) && dy < 1.25 && (!!t.up === !!u.up || dy < 0.8);
  // At a camp, close with the guard instead of aiming indefinitely into a friendly melee.
  const drawBlade = u.o?.sidearm && u.vb && !zielfrei(w, u, t);
  if (d.rng && !drawBlade) { if ((w.t + u.id) % 14 === 0 && u.o?.k !== 'att' && verdeckt(w, u, t)) { u.tg = 0; return false; } const r = rangeOf(w, u, d, t) - (chase && u.path && (u.anim === 'run' || u.anim === 'walk') ? 0.9 : 0); /* wer nachsetzt, laeuft ein Stueck in die Reichweite hinein, statt an ihrem Rand zwischen Zielen und Laufen zu zucken */ const zu = SCHLACHT.SICHTLINIE?.befehl && u.o?.k === 'att' && q <= r + 1 && verdeckt(w, u, t); /* auch der ausdrückliche Angriffsbefehl schießt nicht über die Mauer in den Hof */ if (q <= r && !zu && !(adj && t.mil && !UNITS[t.u].engine)) { u.path = null; u.run = 0; volley(w, u, d, t); return true; } if (adj) { strike(w, u, d, t); return true; } if (!chase) return false; if (zu && !w.nav.reach(nodeOf(w, u), nodeOf(w, t), u.pl)) { u.path = null; u.run = 0; face(u, t.x, t.z); setIdle(w, u, d); return true; } /* kein Schussfeld und kein Weg hinein: stehen bleiben und warten, bis sich das Ziel zeigt */ const g = goNode(w, u, d, nodeOf(w, t), true); if (g === 'no') return false; if (u.path && (w.t + u.id) % 20 === 0) u.path = null; return true; }
  if (adj) { strike(w, u, d, t); return true; } if (!chase) return false;
  if (!u.path && u.pw > w.t) { setIdle(w, u, d); return true; } if (!u.path || ((w.t + u.id) % 14 === 0 && u.goal !== nodeOf(w, t) && hyp(u.goal % w.nav.S % w.N + 0.5 - t.x, ((u.goal % w.nav.S / w.N) | 0) + 0.5 - t.z) > 1.4)) { const r = pathTo(w, u, nodeOf(w, t)); if (r === false) { u.pw = w.t + 20; return false; } if (r === undefined) { setIdle(w, u, d); return true; } if (!u.path || !u.path.length) { slide(w, u, t.x, t.z, d.spd, u.up ? u.y : undefined, gait(u, d, d.spd)); u.path = null; return true; } }
  walk(w, u, d); return true;
}
// Gebaeude oder Mauer mit der Waffe bearbeiten. Rueckgabe true = beschaeftigt
export function ringOf(w, T) { // Bodenkacheln rund um das Ziel
  const out = [], x0 = T.b ? T.b.x : T.i % w.N, z0 = T.b ? T.b.z : (T.i / w.N) | 0, x1 = x0 + (T.b ? T.b.w : 1), z1 = z0 + (T.b ? T.b.d : 1); for (let x = x0; x < x1; x++) { out.push([x, z0 - 1], [x, z1]); } for (let z = z0; z < z1; z++) { out.push([x0 - 1, z], [x1, z]); } return out.filter(([x, z]) => w.inside(x, z, 1)).map(([x, z]) => z * w.N + x);
}
// Wie weit steht (x, z) seitlich der Durchfahrt? Neben dem Torhaus zaehlt der Weg um die Ecke mit
export const quer = (b, x, z) => { const q = b.rot & 1, t = (q ? b.w : b.d) / 2 - Math.abs(q ? x - b.cx : z - b.cz); return Math.abs(q ? z - b.cz : x - b.cx) + Math.max(0, t); };
// Widder am Tor: jeder meldet sich jeden Takt in seiner Spur, gate.wr = [[Nummer, Spur -1 | 0 | 1, Takt], …]. 0 ist die Mitte der Durchfahrt
export const SPUR = 2.05, spuren = (w, b) => (b?.gate && !b.gate.br && b.gate.wr || []).filter(q => w.t - q[2] < 20 && w.unit(q[0])?.hp > 0);
// Liegt (x, z) in der Spur eines anderen Widders der eigenen Seite? Dort hat das Fussvolk nichts verloren
const imWeg = (w, b, u, x, z) => { const L = b?.gate?.wr?.length ? spuren(w, b) : []; if (!L.length) return false; const q = b.rot & 1, l = q ? z - b.cz : x - b.cx; if (Math.abs(q ? x - b.cx : z - b.cz) < (q ? b.w : b.d) / 2 - 0.01) return false; return L.some(e => e[0] !== u.id && Math.abs(l - e[1] * SPUR) < (e[1] ? 1.3 : 0.95) && w.friend(w.unit(e[0]).pl, u.pl)); };
export function slotFor(w, u, T, cap = 2) { // freier Platz am Ziel; am Tor zuerst vor der Durchfahrt, die ein Widder fuer sich braucht
  const tor = T.b?.gate && !T.b.gate.br ? T.b : null;
  let best = -1, bs = 1e9; const from = nodeOf(w, u), sl = (w._slots ||= new Map()); for (const i of ringOf(w, T)) { if (!w.nav.pass(i, u.pl) || w.nav.solid[i]) continue; if (!w.nav.reach(from, i, u.pl, UNITS[u.u]?.engine)) continue; const n = sl.get(i) || 0; if (n >= cap && !(u.slot === i)) continue; const x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5; let q = hyp(x - u.x, z - u.z) + n * 3; if (tor) { if (imWeg(w, tor, u, x, z)) continue; q += quer(tor, x, z) * 0.6; } if (q < bs) { bs = q; best = i; } } return best;
}
export function handOn(w, d, T) { // wie gut taugt die Waffe gegen dieses Bauwerk?
  if (d.engine) return !T.b && w.wk[T.i] > 1 ? BAL.STEIN.wall : 1; const c = T.b && (BLD[T.b.t].cost || {}), stone = T.b ? (c.stone || 0) > (c.wood || 0) || T.b.t === 'keep' : w.wk[T.i] > 1, axe = d.type === 'axe'; return axe ? (!stone ? BAL.HAND.axeWood : T.b?.gate ? 1 : BAL.HAND.axeStone) : stone ? BAL.HAND.stone : 1;
}
export function demolish(w, u, d, T) {
  const b = T.b, x = b ? b.cx : T.i % w.N + 0.5, z = b ? b.cz : ((T.i / w.N) | 0) + 0.5; if (b ? b.gone || !w.bld(b.id) : !w.wk[T.i]) return false;
  const nx = b ? Math.max(b.x, Math.min(b.x + b.w, u.x)) : Math.max(T.i % w.N, Math.min(T.i % w.N + 1, u.x)), nz = b ? Math.max(b.z, Math.min(b.z + b.d, u.z)) : Math.max((T.i / w.N) | 0, Math.min(((T.i / w.N) | 0) + 1, u.z)), q = hyp(nx - u.x, nz - u.z);
  // Kessel und Geschuetze stehen oben: wer hinaufkommt, schlaegt dort zu. Die anderen nehmen sich vor, worauf sie stehen
  const auf = b?.att && b.y > w.hAt(b.cx, b.cz) + 1.3; if (auf && !(u.up && q <= 0.95 && Math.abs(b.y - u.y) < 1.3)) { const i = w.idx(b.cx, b.cz), n = i + w.nav.S; if (!d.engine && w.nav.reach(nodeOf(w, u), n, u.pl)) { const r = goNode(w, u, d, n, true); return r === 'no' ? 'full' : true; } return demolish(w, u, d, w.occ[i] ? { b: w.bld(w.occ[i]) } : { i }); }
  const weg = b?.gate && !d.engine && !u.up && imWeg(w, b, u, u.x, u.z); // dem Widder Platz machen
  // A line of troops otherwise stops at the first corner they pass, even if they booked a flank.
  const spread = b?.t === 'camp' && u.o?.k === 'bld' && u.o.id === b.id && !d.engine && w.pl[u.pl] && !w.pl[u.pl].ai;
  const atSlot = !spread || (u.slot >= 0 && u.pathT === b.id &&
    hyp(u.x - (u.slot % w.N + 0.5), u.z - (Math.floor(u.slot / w.N) + 0.5)) <= 0.58);
  if (q <= 0.95 && (auf || !u.up) && !weg && atSlot) { u.path = null; face(u, q > 0.02 ? nx : x, q > 0.02 ? nz : z); if (u.cd > 0) { if (w.t - u.at > 8) setIdle(w, u, d); return true; } u.cd = d.cd; act(w, u, u.sc && !d.rng && d.kind !== 'banner' && d.kind !== 'medic' ? 'hew' : swing[d.type] || 'smash');
    // A bowman's blade can cut tent ropes. Keep ordinary siege damage for anything in the way.
    const damage = b?.t === 'camp' && u.o?.sidearm && u.o.id === b.id ? BAL.HAND.campSidearm : d.bdmg;
    const v = damage * (w.pl[u.pl] ? w.pl[u.pl].mods.atk : 1) * handOn(w, d, T); if (b?.gate && !b.gate.br) hitTor(w, b, v, u.pl, u.id); else if (b) w.hitBld(b, v, u.pl, d.ignites ? 0.5 : 0.012); else w.hitWall(T.i, v, u.pl); w.sfx(b && !(BLD[b.t].cost.stone > 8) ? 'chop' : 'pick', u.x, u.z, 0.5); if (w.t % 3 === 0) w.fx('chips', nx, u.y + 0.6, nz); return true; }
  if (!u.path || u.pathT !== (b ? b.id : -T.i)) { if (u.pz > w.t) { setIdle(w, u, d); return true; } const s = slotFor(w, u, T, d.engine ? 99 : spread ? 1 : 2); if (s < 0) { u.slot = -1; return 'full'; } const sl = w._slots; sl.set(s, (sl.get(s) || 0) + 1); u.slot = s; const r = pathTo(w, u, s); if (r === undefined) return true; if (r === false) return 'full'; u.pathT = b ? b.id : -T.i; if (!u.path || !u.path.length) { slide(w, u, s % w.N + 0.5, ((s / w.N) | 0) + 0.5, d.spd); u.path = null; return true; } }
  walk(w, u, d); return true;
}
const NOWAY = 600; // so lange gilt „da kommen wir nicht hin“
// Wo bricht man durch? Zwischengespeichert je Team und Zielgebiet. undefined = spaeter noch einmal fragen, die Wegsuche hat gerade keine Zeit
export function breach(w, u, goal, mode = {}) {
  const c = w.nav.regions(u.pl), from = nodeOf(w, u), N = w.N, S = w.nav.S, team = w.pl[u.pl]?.team ?? u.pl, la = c.lab[from], lb = c.lab[goal], cell = n => ((n % S / N / 12) | 0) * 64 + (n % N / 12 | 0), B = (w._br ||= new Map());
  // Kein Weg, auch nicht mit Gewalt: Das gilt fuer das ganze Gebiet und bleibt eine Minute gemerkt, solange sich am Zielgebiet nichts aendert. Sonst graste jeder Trupp alle acht Sekunden von neuem die Karte ab
  const no = `${team}:${la || '#' + from}>${lb && goal < S ? lb : '#' + goal}`, v = B.get(no), z = c.n.get(lb) || 0; if (v && v.z === z && w.t - v.t < NOWAY) return v;
  const key = `${team}:${la}:${cell(from)}:${lb}:${cell(goal)}:${mode.gate || 0}:${mode.moat || 0}:${mode.hook || 0}`, h = B.get(key); if (h && w.t - h.t < 80 && (h.i < 0 || w.nav.solid[h.i])) return h; if (B.size > 80) for (const [k, q] of B) if (w.t - q.t >= (q.z === undefined ? 80 : NOWAY)) B.delete(k);
  const g = goal >= S && w.nav.breachCost(goal - S, u.pl, mode) >= 0 ? goal - S : goal >= S ? w.nav.nearest((goal - S) % w.N, ((goal - S) / w.N) | 0, u.pl, -1, 8) : goal; if (g < 0) return null; const p = w.nav.find(from, g, u.pl, { siege: { moat: 26, ...mode } }); if (p === undefined) return h; const r = { t: w.t, i: -1, g: from }; if (!p) { r.z = z; B.set(no, r); return r; } for (const n of p) { if (n < S && w.nav.solid[n] && !w.nav.pass(n, u.pl)) { r.i = n; break; } r.g = n; } if (r.i < 0) r.frei = 1; // nichts mehr im Weg: gerade ist etwas aufgegangen, die Wegkarte zieht gleich nach
  if (r.i >= 0 && !w.moat[r.i]) { const q = [r.i], vis = new Set(q), al = [], seenB = new Set(); for (let a = 0; a < q.length && al.length < 18; a++) { const i = q[a], b = w.occ[i] ? w.bld(w.occ[i]) : null; if (b) { if (seenB.has(b.id)) continue; seenB.add(b.id); if (i !== r.i) al.push({ b: b.id }); if (!b.gate) continue; for (const k of w.tiles(b)) if (!vis.has(k)) { vis.add(k); q.push(k); } seenB.delete(b.id); seenB.add(b.id); } else if (i !== r.i) al.push({ i }); for (const j of [i + 1, i - 1, i + N, i - N]) if (!vis.has(j) && ((w.wk[j] && !w.friend(w.wown[j], u.pl)) || (w.occ[j] && w.bld(w.occ[j])?.gate && !w.friend(w.bld(w.occ[j]).pl, u.pl)))) { vis.add(j); q.push(j); } } r.al = al; }
  B.set(key, r); return r;
}
// Wer nicht graben kann, sucht einen trockenen Weg. Die Suche ist teuer: gibt es keinen, gilt das 30 s fuer alle aus diesem Gebiet. Schuetten eigene Leute dort schon zu, bleibt man beisammen.
function dry(w, u, goal, mode) {
  const h = breach(w, u, goal, mode); if (!h || h.i < 0 || w.moat[h.i] !== 2) return h; const N = w.N, c = w.nav.regions(u.pl), k = `nass:${c.p}:${c.lab[nodeOf(w, u)]}:${c.lab[goal]}`, B = w._br; if (B.get(k)?.t > w.t) return h;
  const wir = w.units.some(q => q.fill >= 0 && w.friend(q.pl, u.pl) && hyp(q.fill % N - h.i % N, (q.fill / N | 0) - (h.i / N | 0)) < 12), q = wir ? h : breach(w, u, goal, { ...mode, moat: 900 }); if (!q) return h; if (q.i >= 0 && w.moat[q.i] !== 2) return q; B.set(k, { t: w.t + (wir ? 30 : 300), i: -1 }); return h;
}
function storm(w, u, d, goal) { // Ziel ist versperrt: Hindernis angreifen. 'wait' = die Suche nach der schwachen Stelle ist noch nicht dran
  const h = (d.can?.includes('dig') ? breach : dry)(w, u, goal); if (h === undefined) { setIdle(w, u, d); return 'wait'; } if (h?.frei && w.t - h.t < 30) { u.pw = 0; setIdle(w, u, d); return true; } if (!h || h.i < 0) return false; const i = h.i; if (w.moat[i] === 2) { if (d.can?.includes('dig') && slotFor(w, u, { i }, 2) >= 0) { u.fill = i; u.fillT = w.t + 200; return true; } const r = goNode(w, u, d, h.g, true); if (r === 'arrived' || r === 'no') setIdle(w, u, d); return true; }
  const T = w.wk[i] ? { i } : { b: w.bld(w.occ[i]) }; if (!T.i && !T.b) return false; if (!d.bdmg) { const r = goNode(w, u, d, h.g, true); if (r !== 'moving') setIdle(w, u, d); return true; } if (u.pf > w.t && !(u.stT && u.stT.t > w.t)) { const rr = goNode(w, u, d, h.g, true); if (rr !== 'moving') setIdle(w, u, d); return true; }
  // einmal gewaehltes Stueck behalten, sonst das naechste freie suchen
  if (u.stT && u.stT.t > w.t) { const q = u.stT, X = q.b ? { b: w.bld(q.b) } : { i: q.i }; if ((q.b ? X.b : w.wk[q.i]) && demolish(w, u, d, X) === true) return true; u.stT = null; }
  let r = demolish(w, u, d, T), pick = T.b ? { b: T.b.id } : { i }; if (r === 'full' && h.al) for (const a of h.al) { const X = a.b ? { b: w.bld(a.b) } : a; if (a.b ? !X.b : !w.wk[a.i]) continue; u.path = null; r = demolish(w, u, d, X); if (r === true) { pick = a; break; } }
  if (r === true) { u.stT = { ...pick, t: w.t + 150 }; return true; } if (r === 'full') { u.pf = w.t + 14 + u.id % 9; const rr = goNode(w, u, d, h.g, true); if (rr !== 'moving') setIdle(w, u, d); }
  return true;
}
function fillMoat(w, u, d) { const i = u.fill; if (w.moat[i] !== 2) { u.fill = -1; return false; } return digAt(w, u, d, i, -1); }
export function digAt(w, u, d, i, dir) { // Graben ausheben (+1) oder zuschuetten (-1), von einer Nachbarkachel aus
  const x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5, q = hyp(x - u.x, z - u.z); if (q > 1.45 || w.idx(u.x, u.z) === i && dir > 0 && q < 0.2) { if (!u.path) { const s = slotFor(w, u, { i }, 2); if (s < 0) return false; w._slots.set(s, (w._slots.get(s) || 0) + 1); u.slot = s; const r = pathTo(w, u, s); if (r === undefined) return true; if (r === false) return false; } if (u.path) { walk(w, u, d); return true; } }
  u.path = null; face(u, x, z); setAnim(w, u, 'dig'); if ((w.t - u.at) % 14 === 7) { w.sfx('dig', u.x, u.z, 0.4); w.fx('dirt', x, w.hAt(x, z), z); } const v = (u.u === 'spearman' || u.u === 'militia' ? 1.1 : 0.75) * (dir > 0 ? 1 : 1.7); if (dir > 0) { const k = Math.min(100, w.dugW[i] + v + w.rng.next() * 0.5); w.dugW[i] = Math.floor(k); if (k >= 100) { w.moat[i] = 2; w.dugW[i] = 100; done(w, i); } } else { const k = Math.max(0, (w.dugW[i] || 100) - v - w.rng.next() * 0.5); w.dugW[i] = Math.ceil(k); if (k <= 1) { w.moat[i] = 0; w.dugW[i] = 0; done(w, i); } } return true;
}
function done(w, i) { const x = i % w.N, z = (i / w.N) | 0; w.nav.refresh(i); w.nav.touch(); w.emit('wall', { x, z }); w.sfx('splash', x, z, 0.5); if (w.moat[i] === 2) w.forNear(x + 0.5, z + 0.5, 1, u => { if (!u.up && w.idx(u.x, u.z) === i) { const n = w.nav.nearest(u.x, u.z, u.pl); if (n >= 0) { u.x = n % w.N + 0.5; u.z = ((n / w.N) | 0) + 0.5; u.path = null; } } }); }

const helfer = d => !!(d.heals || d.aura || d.can?.some(c => c === 'crew' || c === 'ladder' || c === 'tunnel')); // greifen von selbst niemanden an, ausser bei „Angreifen“

// Wie viele geplante Grabenkacheln liegen zwischen s und jeder Kachel? Die tiefste zuerst ausheben, sonst schneidet das Wasser den Rest ab
// Wer von s aus ohne Graben dazwischen erreichbar ist, sieht dieselben Tiefen: Ein ganzer Grabtrupp braucht so nur eine Rechnung. Sind alle geplanten Kacheln gefunden, ist Schluss
function depth(w, s, pl) {
  const c = w._tief; if (c && c.t === w.t && c.pl === pl && c.D[s] === 0) return c.D; const N = w.N, nav = w.nav, so = nav.solid, moat = w.moat, Q = nav.hN, D4 = nav.D4, D = new Uint8Array(N * N).fill(255), geplant = i => moat[i] === 1 && !w.occ[i] && w.friend(w.moatOwn[i], pl); let M = 0, X = [s], t = 0; for (let i = 0; i < moat.length; i++) if (moat[i] === 1 && geplant(i)) M++; D[s] = 0;
  while (X.length && t < 250) { let n = 0; for (const j of X) Q[n++] = j; X = []; for (let a = 0; a < n; a++) for (let k = 0; k < 4; k++) { const j = Q[a] + D4[k]; if (D[j] < 255 || (so[j] !== 0 && !nav.pass(j, pl))) continue; if (moat[j] === 1 && geplant(j)) { D[j] = t + 1; X.push(j); M--; } else { D[j] = t; Q[n++] = j; } } if (M < 1) break; t++; }
  w._tief = { pl, t: w.t, D }; return D;
}

// ---------- Verhalten je Einheit ----------
// Vorn ist kein Platz mehr: in die zweite Reihe aufruecken und dort warten, solange die Vorderen Arbeit haben. false = hier geht nichts voran
function aufruecken(w, u, d, T) {
  const b = T.b || { x: T.i % w.N, z: (T.i / w.N) | 0, w: 1, d: 1 }, x = b.x + b.w / 2, z = b.z + b.d / 2; if (!(u.pz > w.t)) u.pz = w.t + 14 + u.id % 9; u.slot = -1; u.pathT = 0;
  if (hyp(Math.max(b.x - u.x, 0, u.x - b.x - b.w), Math.max(b.z - u.z, 0, u.z - b.z - b.d)) > 2.4 + u.id % 4 * 0.8) { const n = w.nav.nearest(x, z, u.pl, nodeOf(w, u), 14); const r = n < 0 ? 'no' : goNode(w, u, d, n, true); if (r === 'moving') { u.stk = 0; return true; } if (r === 'wait' || r === 'blocked') return false; }
  u.path = null; setIdle(w, u, d); face(u, x, z); if (T.b ? w.t - (b.hitT ?? -999) > 150 : !w.wund.some(q => w.t - q.t < 150 && hyp(q.x - x, q.z - z) < 6)) return false; u.stk = 0; return true;
}
// Das Mauerstueck ist besetzt: an der Mauer entlang das naechste nehmen, vor das man auch hinkommt, am Ende kehrtmachen
function entlang(w, u, o) {
  const N = w.N, s = u.id & 1 ? 1 : -1, von = nodeOf(w, u), q = Math.abs(o.d) === 1 ? N : 1, k = (o.d ? [o.d, q * s, -q * s, -o.d] : [s, -s, N * s, -N * s]).find(k => { const j = o.i + k; return w.wk[j] && !w.friend(w.wown[j], u.pl) && ringOf(w, { i: j }).some(n => w.nav.reach(von, n, u.pl)); }); if (k === undefined) return false; o.d = k; o.i += k; return true;
}
const next = (w, u) => { if (u.pl === -2 && u.til > w.t && u.o?.k === 'bld') u.carry = 'loot'; /* ausgeräumt: die Bande trägt die Beute heim */ u.o = u.oq[0]?.k === 'banner' ? null : u.oq.shift() || null; u.path = null; u.tg = 0; u.fill = -1; u.stk = 0; u.hx = u.x; u.hz = u.z; u.hu = u.up; };
const target = (w, u) => { if (!u.tg) return null; const t = w.unit(u.tg); if (!t || t.hp <= 0 || t.rm || !w.foe(u.pl, t.pl) || t.under || t.inside) { u.tg = 0; return null; } return t; };
// Welle ohne Auftrag steht nicht herum: erst der Burgherr, dann das naechste Gebaeude
export function plunder(w, u, d) {
  if ((w.t + u.id) % 50 || d.beast) return false; const from = nodeOf(w, u); let o = null, bd = 45; for (const p of w.pl) { const l = p.alive && w.foe(u.pl, p.id) && w.unit(p.lordId); if (l && !d.engine && hyp(l.x - u.x, l.z - u.z) < 30 && w.nav.reach(from, nodeOf(w, l), u.pl)) o = { k: 'att', id: l.id }; }
  if (!o && d.bdmg > 1) for (const b of w.blds) if (b.pl >= 0 && !b.att && w.foe(u.pl, b.pl)) { const q = hyp(b.cx - u.x, b.cz - u.z); if (q < bd) { bd = q; o = { k: 'bld', id: b.id }; } } if (!o) return false; u.o = o; u.path = null; u.tg = 0; return true;
}
function guard(w, u, d) {
  // Detached archers without a firing line defend their position with sidearms.
  if (u.holdShots) d = { ...d, rng: 0 };
  let t = target(w, u); if (t && u.up && !d.rng && !posten(w, u, t)) { u.tg = 0; t = null; }
  const L = u.holdShots ? 0 : lead(u), lord = u.u === 'lord';
  // The player's field lord may strike in reach on hold, but must not pursue.
  const al = u.alT > w.t;
  const pr = /^mb\d/.test(w.mission?.id || '');
  const unpinHold = !pr && u.pl !== 0 && al && !u.up && !d.rng && !lord && !u.vip && !helfer(d);
  const hold = u.st === 'hold' && (!lord || (u.pl === 0 && (w.mission?.id === 'field' || w.mission?.feldSchlacht))) && !unpinHold;
  const still = u.holdShots || (d.rng && u.up) || hold || (!lord && u.st !== 'attack' && (helfer(d) || u.vip));
  const rg = d.rng ? d.rng + 5 : 0, home = hyp(u.x - u.hx, u.z - u.hz); if (t && !d.rng && u.st !== 'attack' && hyp(t.x - u.hx, t.z - u.hz) > (al ? Math.max(L + 3, 28) : L + 3)) { u.tg = 0; t = null; } if (t && d.rng && hyp(t.x - u.x, t.z - u.z) > rangeOf(w, u, d, t) + (al ? 10 : u.st === 'attack' ? 14 : u.st === 'defend' ? 3 : 0)) { u.tg = 0; t = null; }
  const passiv = !lord && (u.vip || helfer(d));
  if (!d.rng && !passiv && (!t || !inMeleeReach(u, d, t))) {
    const kf = kontaktFeind(w, u, d, false);
    if (kf) { u.tg = kf.id; t = kf; }
  }
  const tFar = t && !d.rng && hyp(t.x - u.x, t.z - u.z) > meleeReach(d, t) + 0.35;
  if ((!t || d.rng || tFar) && (w.t + u.id) % (t ? (d.rng ? 24 : 8) : 7) === 0) { const n = acquire(w, u, d, d.rng ? Math.max(rg, u.st === 'attack' ? L : 0) : Math.max(lord ? 3.2 : 1.6, L), still); if (n && (!t || d.rng || (tFar && hyp(n.x - u.x, n.z - u.z) + 0.9 < hyp(t.x - u.x, t.z - u.z)))) { if (d.rng || u.st === 'attack' || hyp(n.x - u.hx, n.z - u.hz) <= L + 2) { u.tg = n.id; t = n; } } else if (!n && d.rng) { u.tg = 0; t = null; } }
  if (t && fight(w, u, d, t, !still && (d.rng || u.st === 'attack' || (!pr && al) || hyp(t.x - u.hx, t.z - u.hz) <= L + 3))) return; if (t) u.tg = 0; else if (u.pl < 0 && u.st === 'attack' && !u.lau && plunder(w, u, d)) return;
  if (u.leibHerr && tickLeibgarde(w, u, d)) return;
  if (!u.tg && streife(w, u, d)) return; // Wölfe, Vogelfreie und Burgherren haben auch ohne Feind etwas vor
  if ((home > 1.1 || !!u.hu !== !!u.up) && !(u.pw > w.t)) { const n = w.idx(u.hx, u.hz), r = goNode(w, u, d, u.hu ? n + w.nav.S : n, true); if (r === 'moving') return; if (r === 'no' || r === 'arrived') { u.hx = u.x; u.hz = u.z; u.hu = u.up; } } if (practice(w, u, d)) return; setIdle(w, u, d); // auch wer nur am Mauerfuss steht, muss noch hinauf
}
function stall(w, u) { // kein Fortschritt? neu planen, notfalls aufgeben
  if (w.t % 10 !== u.id % 10) return false; const m = hyp(u.x - (u.lx ?? -9), u.z - (u.lz ?? -9)); u.lx = u.x; u.lz = u.z; if (m > 0.25 || w.t - (u.ht || -99) < 20 || w.t - u.at < 14 && attacking(u)) { u.stk = 0; return false; } u.stk = (u.stk || 0) + 1; if (u.stk === 4) { u.path = null; u.pw = 0; } return u.stk > 14;
}
// nach unterbrochenem Auf- oder Abstieg wieder auf festen Boden bringen
export function settle(w, u) {
  if (u.trb > 0) return;
  const i = w.idx(u.x, u.z), k = w.nav.deck[i]; if (u.up) { if (k <= NO_DECK) { u.up = 0; u.lk = 0; if (w.nav.solid[i] === 1) return settle(w, u); u.y = w.hAt(u.x, u.z); } else stufe(u, k); return; }
  if (w.nav.solid[i] === 1 || w.nav.solid[i] === 3) { if (k > NO_DECK && u.y > k - 1.2) { u.up = 1; u.y = k; return; } const n = w.nav.nearest(u.x, u.z, u.pl); if (n >= 0) { u.x = n % w.N + 0.5; u.z = ((n / w.N) | 0) + 0.5; u.y = w.hAt(u.x, u.z); } }
}
// A coordinated assault retains its orders until the player detaches the fighter.
function inAssault(w, u) {
  const assault = w.flags.heer;
  return assault?.st === 'sturm' && assault.von === u.pl && assault.ids.includes(u.id) && !assault.frei.includes(u.id);
}
// Answer an escort in reach without taking up pursuit. The attacker may act later in the tick.
function counterEscort(w, u, d) {
  if (!u.hb || w.t - u.ht > 1 || u.cd || u.bt) return false;
  if (u.vb || u.o.spd || u.up || u.st === 'hold' || d.rng || d.beast || d.climbs || helfer(d)) return false;
  const attacker = w.unit(u.hb);
  if (attacker?.tg !== u.id || attacker.hp <= 0 || attacker.rm || attacker.up || !soldier(attacker)) return false;
  if (!w.foe(u.pl, attacker.pl) || !seen(w, u, attacker)) return false;
  if (inAssault(w, u)) return false;
  return fight(w, u, d, attacker, false);
}
export function escortLord(w, id) {
  const lord = w.unit(id);
  if ((w.mission?.id !== 'field' && !w.mission?.feldSchlacht) || w.pl[0].lordId !== id || lord?.pl !== 0 || lord.u !== 'lord'
      || lord.hp <= 0 || lord.rm || lord.under || lord.inside || lord.o?.k === 'flee') return null;
  return lord;
}

export function canEscort(w, u) {
  const group = verbandVon(w, u);
  return tauglich(u) && !UNITS[u.u].rng && u.u !== 'banner' && !u.up && !u.lk && !u.cl
    && u.o?.k !== 'flee' && (!group || (group.ph !== 'flieht' && group.ph !== 'weicht' && !wankt(group)));
}

// Replace missing inner guards from the outer ranks. Everyone else keeps
// their post, current opponent and route until the next regular escort scan.
function closeEscortRanks(w) {
  const slots = [];
  let count = 0;
  for (const u of w.units) {
    if (u.o?.k !== 'escort' || u.o.id !== w.pl[0].lordId || u.hp <= 0 || u.rm) continue;
    slots[u.o.slot] = u.o;
    count++;
  }
  let gap = 0;
  for (let i = count; i < slots.length; i++) {
    if (!slots[i]) continue;
    while (slots[gap]) gap++;
    slots[i].slot = gap++;
  }
}

const ESCORT_RANGE = 5;
function escortThreat(w, u, lord) {
  // Share the search and count guards already committed, including those between scans.
  let watch = w._escortWatch;
  if (watch?.tick !== w.t) {
    const threats = w.near(lord.x, lord.z, ESCORT_RANGE, u.pl).filter(t =>
      t.mil && !t.rm && !t.up && !t.crew && !UNITS[t.u].engine && w.foe(u.pl, t.pl)
      && t.o?.k !== 'flee' && verbandVon(w, t)?.ph !== 'flieht');
    const counts = new Map();
    if (threats.length) for (const guard of w.units) {
      if (guard.tg && guard.hp > 0 && !guard.rm && guard.o?.k === 'escort') counts.set(guard.tg, (counts.get(guard.tg) || 0) + 1);
    }
    watch = w._escortWatch = { tick: w.t, threats, counts };
  }
  const { threats, counts } = watch;
  if (u.tg && counts.has(u.tg)) counts.set(u.tg, counts.get(u.tg) - 1);
  let best = null, score = Infinity;
  for (const t of threats) {
    const assigned = counts.get(t.id) || 0;
    if (assigned >= 12 || t.hp <= 0 || !seen(w, u, t)) continue;
    // Leave room for the guards on the threatened side to close in.
    const distance = hyp(t.x - u.x, t.z - u.z);
    if (assigned >= 6 && distance > 3.5 && hyp(lord.x - u.x, lord.z - u.z) > 3.5) continue;
    const attackingLord = t.tg === lord.id || (t.o?.k === 'att' && t.o.id === lord.id);
    const cost = distance + hyp(t.x - lord.x, t.z - lord.z) + assigned * 0.25
      - (attackingLord ? 4 : 0) - (t.id === u.tg ? 1 : 0);
    if (cost < score && !verdeckt(w, u, t) && w.nav.reach(nodeOf(w, u), nodeOf(w, t), u.pl)) {
      best = t;
      score = cost;
    }
  }
  if (best) counts.set(best.id, (counts.get(best.id) || 0) + 1);
  return best;
}

function tickEscort(w, u, d, o) {
  const lord = escortLord(w, o.id);
  if (!lord || u.pl !== 0 || !canEscort(w, u)) return next(w, u);
  const previous = u.tg;
  let t = target(w, u);
  if (t && (hyp(t.x - lord.x, t.z - lord.z) > ESCORT_RANGE || t.o?.k === 'flee' || verbandVon(w, t)?.ph === 'flieht')) t = null;
  if ((w.t + u.id) % 5 === 0 && hyp(u.x - lord.x, u.z - lord.z) < 9) t = escortThreat(w, u, lord);
  u.tg = t?.id || 0;
  if (previous !== u.tg || (t && u.path && (w.t + u.id) % 5 === 0 && u.goal !== nodeOf(w, t))) u.path = null;
  if (t && fight(w, u, d, t, true)) return;
  u.tg = 0;

  // The inner ranks cover the flanks and rear. A swing of the lord's sword
  // should not send the whole escort around him.
  const pair = (o.slot >> 1) + 1, rank = Math.floor(Math.sqrt(pair));
  const index = pair - rank * rank, side = o.slot % 2 ? -1 : 1;
  let angle;
  if (o.facing === undefined || lord.path) o.facing = lord.yaw;
  if (rank <= 2) {
    const flank = rank === 1 ? Math.PI / 2 : Math.PI / 4;
    angle = o.facing + side * (flank + (index + 0.5) * (Math.PI - flank) / (2 * rank + 1));
  } else {
    // Translate the outer ranks behind the lord instead of rotating them through the column.
    const seat = index % 2 ? 2 * rank - (index >> 1) : index >> 1;
    angle = side * (seat + 0.5) * Math.PI / (2 * rank + 1);
  }
  const rear = Math.max(0, rank - 2) * 0.45;
  const radius = rank <= 2 ? 0.9 + rank * 1.1 : 3.1 + (rank - 2) * 0.7;
  const x = lord.x + Math.sin(angle) * radius - Math.sin(o.facing) * rear;
  const z = lord.z + Math.cos(angle) * radius - Math.cos(o.facing) * rear;
  if (hyp(x - u.x, z - u.z) > 0.75) {
    // Stagger route updates for a moving lord. Keep walking between updates.
    if (u.path && (w.t + u.id) % 5) return walk(w, u, d);
    const n = w.nav.nearest(x, z, u.pl, nodeOf(w, u), 4, true);
    if (n >= 0 && goNode(w, u, d, n, false) === 'moving') return;
  } else if (!u.cd && (w.t + u.id) % 5 === 0) {
    // At their posts, guards can answer a blow beyond the lord's immediate circle.
    const enemy = acquire(w, u, d, reachOf(d), true);
    if (enemy?.mil && !UNITS[enemy.u].engine && enemy.o?.k !== 'flee' && verbandVon(w, enemy)?.ph !== 'flieht'
        && fight(w, u, d, enemy, false)) return;
  }
  u.path = null;
  u.run = 0;
  setIdle(w, u, d);
}

function tickUnit(w, u, d) {
  if ((u.u === 'banner' && u.oq.length) || (u.u === 'lord' && u.oq.some(o => o.k === 'banner'))) {
    pruneBanners(w, u);
    if (!u.vb && !u.o && u.oq.length && u.oq[0].k !== 'banner') next(w, u);
  }
  if (carrying(w, u)) {
    u.tg = 0;
    u.st = 'hold';
    if (!u.o) return setIdle(w, u, d);
    if (u.o.k === 'amove') u.o.k = 'move';
    if (u.o.k !== 'move') return next(w, u);
    u.o.spd = marchSpeed(w, u);
  }
  if (u.trb) { tickTreppe(w, u, d); return; }
  if (u.til && w.t > u.til) { u.til = 0; u.o = u.oq.pop() || { k: 'flee' }; u.oq = []; u.tg = 0; u.fill = -1; u.path = null; u.cl = null; } // Raubzug vorbei: heim oder davon
  if (u.path && u.lk && u.lift) { walk(w, u, d); return; } if (u.cl && u.cl.s) { climb(w, u, d); return; } if (!u.path && !u.cl) settle(w, u); const o = u.o; if (!o) { if (d.climbs && u.cl) return climb(w, u, d); if (u.vb && imGlied(w, u, d)) return; return guard(w, u, d); } if (u.fill >= 0 && u.fillT > w.t) { if (fillMoat(w, u, d)) return; u.fill = -1; }
  switch (o.k) {
    case 'escort': return tickEscort(w, u, d, o);
    case 'move': { if (d.climbs && u.cl) return climb(w, u, d); if (o.ank) { const r = anlauf(w, u, d, o); if (r === 2) next(w, u); if (r) return; } const auf = d.climbs && !o.nah, r = goNode(w, u, d, o.n, !auf); if (r === 'arrived') { u.hu = u.up; next(w, u); if (!u.o && o.yaw !== undefined) u.yaw = o.yaw; } else if (r === 'no') { if (d.climbs && startClimb(w, u, o.n)) return; if (auf) { o.nah = 1; u.pw = 0; amHolz(w, u, o.n); return; } next(w, u); u.hu = u.up; setIdle(w, u, d); } else if (r === 'wait' || r === 'blocked') { if (u.up && anschluss.notwehr?.(w, u, d)) return; setIdle(w, u, d); if (stall(w, u)) next(w, u); } return; }
    case 'amove': case 'patrol': {
      let t = target(w, u), n = o.n;
      // A replacement ladder can open while the column still heads for a fallen one.
      if (w.ladders.length && o.k === 'amove' && !u.up && u.path && u.path[u.pi + 1] >= w.nav.S && !d.rng && !d.mount && d.bdmg > 1) {
        const foot = u.path[u.pi], top = u.path[u.pi + 1];
        if ((!t || (t.up && !inAssault(w, u))) && !w.nav.links.get(foot)?.some(l => l.to === top)
          && w.ladders.some(l => l.k === 'ladder' && l.up >= 1 && w.friend(l.pl, u.pl) && hyp(l.x + 0.5 - u.x, l.z + 0.5 - u.z) <= lead(u))
          && w.nav.reach(nodeOf(w, u), t ? nodeOf(w, t) : o.n, u.pl)) {
          u.path = null;
          u.pw = 0;
        }
      }
      if (o.k === 'patrol') n = o.pts[o.i]; const passiv = u.u !== 'lord' && (u.vip || d.heals || u.u === 'engineer'); if (passiv) { u.tg = 0; t = null; } if (t && !d.rng && hyp(t.x - u.x, t.z - u.z) > 13) { u.tg = 0; t = null; } if (t && !t.mil && o.leine && zuWeit(w, o, t)) { u.tg = 0; t = null; }
      if (!passiv && !d.rng && (!t || !inMeleeReach(u, d, t))) {
        const kf = kontaktFeind(w, u, d, false);
        if (kf) { u.tg = kf.id; t = kf; }
      }
      const tFar = t && !d.rng && hyp(t.x - u.x, t.z - u.z) > meleeReach(d, t) + 0.35;
      if (!passiv && (!t || d.rng || tFar) && (w.t + u.id) % (t ? (d.rng ? 20 : 8) : 6) === 0) { const a = acquire(w, u, d, d.rng ? d.rng + 5 : u.st === 'attack' ? 11 : 7); if (a) { if (!t || d.rng || (tFar && hyp(a.x - u.x, a.z - u.z) + 0.9 < hyp(t.x - u.x, t.z - u.z))) { u.tg = a.id; t = a; } } else if (d.rng && t && hyp(t.x - u.x, t.z - u.z) > rangeOf(w, u, d, t)) { u.tg = 0; t = null; } }
      if (t && !t.mil && counterEscort(w, u, d)) return;
      if (t) { if (fight(w, u, d, t, !d.rng)) return; u.tg = 0; } if (d.climbs && u.cl) return climb(w, u, d); if (u.sv === w.nav.ver && u.sn === n && w.t < u.su) { if (storm(w, u, d, n)) { if (stall(w, u)) { u.stk = 0; u.path = null; u.sv = -1; } return; } u.sv = -1; } const r = goNode(w, u, d, n, false); if (r === 'arrived') { if (o.k === 'patrol') { o.i = (o.i + 1) % o.pts.length; u.path = null; } else if (o.nach !== undefined) { u.path = null; setIdle(w, u, d); if ((w.t + u.id) % 10 === 0 && w.nav.reach(nodeOf(w, u), o.nach, u.pl)) { o.n = o.nach; delete o.nach; } } else { u.hu = u.up; next(w, u); } } else if (r === 'no' || (r === 'wait' && !u.path && u.pw > w.t)) { if (d.climbs && startClimb(w, u, n)) return; const s = !d.rng && storm(w, u, d, n); if (!s) { if (r === 'no') u.pw = 0; const q = goNode(w, u, d, n, true); if (q === 'no' || q === 'arrived') { u.hu = u.up; if (o.k === 'patrol') o.i = (o.i + 1) % o.pts.length; else if (u.oq.length || !d.rng) next(w, u); else { u.pw = w.t + 20 + u.id % 9; setIdle(w, u, d); } } } else if (s !== 'wait') { u.sv = w.nav.ver; u.sn = n; u.su = w.t + 60 + u.id % 17; } } else if (r === 'wait' || r === 'blocked') { setIdle(w, u, d); if (stall(w, u)) { if (o.k === 'patrol') o.i = (o.i + 1) % o.pts.length; else next(w, u); } } return; }
    case 'att': { const t = w.unit(o.id); if (!t || t.hp <= 0 || !w.foe(u.pl, t.pl)) return next(w, u); const zu = !w.nav.reach(nodeOf(w, u), nodeOf(w, t), u.pl); if (zu) { if (u.tg === t.id) u.tg = 0; if (selfDefence(w, u, d)) return; } if (!d.rng && !inMeleeReach(u, d, t)) { const kf = kontaktFeind(w, u, d, true); if (kf) { u.tg = kf.id; if (fight(w, u, d, kf, false)) return; } } u.tg = t.id; if (fight(w, u, d, t, !zu || !!d.rng)) return; if (d.climbs && (u.cl || startClimb(w, u, nodeOf(w, t)))) return climb(w, u, d); if (!storm(w, u, d, nodeOf(w, t))) { setIdle(w, u, d); if (stall(w, u)) next(w, u); } return; }
    case 'bld': {
      const b = w.bld(o.id);
      if (!b || w.friend(b.pl, u.pl)) return next(w, u);
      u.hx = u.x; u.hz = u.z; u.hu = u.up;
      // Camp demolition orders do not count towards a volley. Use melee
      // self-defence until shooting is permitted, even near a brazier.
      const company = o.sidearm && b.t === 'camp' && verbandVon(w, u);
      const bladeOnly = company && (!company.feuer || (company.feuer === 2 && w.t > company.sa));
      if (selfDefence(w, u, bladeOnly ? { ...d, rng: 0 } : d)) return;
      const topf = d.ignites;
      if (!bladeOnly && d.rng && (topf || u.fa > w.t) && hyp(b.cx - u.x, b.cz - u.z) < d.rng + 1) { u.path = null; face(u, b.cx, b.cz); if (u.cd <= 0) { u.cd = d.rcd; act(w, u, topf ? 'throw' : 'shoot'); shoot(w, u, { k: topf ? d.rtype : 'arrow', dmg: 0, x: b.cx, z: b.cz, y: b.y + 1.2, fire: 1, bi: topf ? 0 : b.id, bd: topf ? 14 * handOn(w, d, { b }) : 1 }); w.sfx(topf ? 'throw' : 'bow', u.x, u.z, 0.5); } else if (w.t - u.at > 12) setIdle(w, u, d); return; } if ((u.pz > w.t && u.slot < 0 ? 'full' : demolish(w, u, d, { b })) === 'full') { if (!ringOf(w, { b }).some(i => w.nav.reach(nodeOf(w, u), i, u.pl)) && storm(w, u, d, w.idx(b.cx, b.cz))) return; if (!aufruecken(w, u, d, { b }) && stall(w, u)) next(w, u); } return; }
    case 'wall': { if (!w.wk[o.i] || w.friend(w.wown[o.i], u.pl)) { if (o.pts?.length) { o.i = o.pts.shift(); o.z = o.i; return; } return next(w, u); } o.z ??= o.i; if (selfDefence(w, u, d)) return; if (d.ignites && w.wk[o.i] === 1) { const [x, z] = mitte(w, o.i); if (hyp(x - u.x, z - u.z) < d.rng + 1) { u.path = null; face(u, x, z); if (u.cd <= 0) { u.cd = d.rcd; act(w, u, 'throw'); shoot(w, u, { k: d.rtype, dmg: 0, x, z, y: w.top[o.i] - 0.6, fire: 1, bd: 14 }); w.sfx('throw', u.x, u.z, 0.5); } else if (w.t - u.at > 12) setIdle(w, u, d); return; } } let r = 'full'; if (!(u.pz > w.t && u.slot < 0)) for (let k = 0; k < 6 && r === 'full' && (!k || entlang(w, u, o)); k++) r = demolish(w, u, d, { i: o.i }); if (r === 'full' && (o.z !== undefined && !w.wk[o.z] || !aufruecken(w, u, d, { i: o.i }) && stall(w, u))) next(w, u); return; } // Bresche geschlagen: wer noch wartet, ist fertig
    case 'dig': { if (selfDefence(w, u, d)) return; if (o.i >= 0 && (o.dir > 0 ? w.moat[o.i] === 1 : w.moat[o.i] === 2)) { if (digAt(w, u, d, o.i, o.dir)) return; (o.no ||= []).push(o.i); o.i = -1; if (o.no.length > 6) return next(w, u); } else if (o.i >= 0) o.no = [];
      const N = w.N, ich = nodeOf(w, u) % w.nav.S, D = o.dir > 0 ? depth(w, o.s ??= ich, u.pl) : null, tief = i => D && (D[i] > 250 || [i + 1, i - 1, i + N, i - N].some(j => w.moat[j] === 1 && D[j] <= 250 && D[j] > D[i])); let b = -1, bd = 1e9;
      for (let i = 0; i < w.moat.length; i++) if (w.moat[i] && !w.occ[i]) if (o.dir > 0 ? w.moat[i] === 1 && w.friend(w.moatOwn[i], u.pl) : w.moat[i] === 2 && (!o.pts || o.pts.includes(i))) { const q = hyp(i % N + 0.5 - u.x, ((i / N) | 0) + 0.5 - u.z) + ((i * 7 + u.id * 13) % 5) * 0.6 - (D ? Math.min(9, D[i]) * 6 : 0); if (q < bd && (o.r ? hyp(i % N - o.x, ((i / N) | 0) - o.z) < o.r : true) && !o.no?.includes(i) && !tief(i)) { bd = q; b = i; } } if (b < 0) { if (D && o.s !== ich) { o.s = ich; return; } return next(w, u); } o.i = b; u.path = null; return; }
    case 'flee': { const g = w.map.gates || [{ x: 3, z: 3 }]; if (!u.path) { let b = g[0], bd = 1e9; for (const q of g) { const e = (q.x - u.x) ** 2 + (q.z - u.z) ** 2; if (e < bd) { bd = e; b = q; } } if (!u.up && bd < 12) { u.rm = 1; return; } let n = w.nav.nearest(b.x, b.z, u.pl, nodeOf(w, u), 14); if (n < 0 && u.up) n = w.nav.nearest(u.x, u.z, u.pl, nodeOf(w, u), 24); const q = n < 0 ? false : pathTo(w, u, n); if (q === undefined) { setIdle(w, u, d); return; } if (!q) { if (u.up && !stall(w, u)) { setIdle(w, u, d); return; } u.rm = 1; return; } } const r = walk(w, u, d, d.spd * 1.15); if ((r === 'arrived' && !u.up) || stall(w, u)) u.rm = 1; return; }
    case 'drill': return drillOrder(w, u, d, o, next);
    default: return specialOrder(w, u, d, o, next);
  }
}
export function selfDefence(w, u, d) { if (u.st === 'hold') return false; let t = target(w, u); if (!t && (w.t + u.id) % 8 === 0) { const a = acquire(w, u, d, d.rng ? 6 : 3); if (a && a.mil) { u.tg = a.id; t = a; } } if (!t || hyp(t.x - u.x, t.z - u.z) > 7) { u.tg = 0; return false; } return fight(w, u, d, t, true); }
// Mauersteiger: am Wurfhaken die Steinmauer hoch und, wo keine Treppe zum Ziel fuehrt, am Seil wieder hinunter. u.cl = { i: Mauerkachel, g: Fuss (hinauf) | e: Fuss (hinab), s: 0 Anmarsch, 1 am Seil }
const HAKEN = { gate: 60, hook: 1 }, mitte = (w, i) => [i % w.N + 0.5, ((i / w.N) | 0) + 0.5];
function startClimb(w, u, goal) {
  const o = u.o; if (o && (o.kw > w.t || o.kl > 7)) return false; const c = u.up ? abseil(w, u, goal) : aufstieg(w, u, goal); if (!c) { if (o) o.kw = w.t + 12; return false; } if (o) o.kl = (o.kl || 0) + 1; u.cl = c; u.path = null; u.pw = 0; return true;
}
function aufstieg(w, u, goal) {
  const h = dry(w, u, goal, HAKEN); if (!h || h.i < 0 || !(w.nav.deck[h.i] > NO_DECK)) return null; const N = w.N, from = nodeOf(w, u), sl = (w._slots ||= new Map()), Q = [h.i], seenI = new Set(Q); let best = null, bs = 1e9;
  for (let a = 0; a < Q.length && a < 26; a++) { const i = Q[a], g = slotFor(w, u, { i }, 1); if (g >= 0 && w.nav.reach(from, g, u.pl)) { const s = hyp(g % N + 0.5 - u.x, ((g / N) | 0) + 0.5 - u.z) + a * 0.5; if (s < bs) { bs = s; best = { i, g, s: 0 }; } } for (const j of [i + 1, i - 1, i + N, i - N]) if (!seenI.has(j) && w.nav.deckStep(i, j)) { seenI.add(j); Q.push(j); } }
  if (best) { sl.set(best.g, (sl.get(best.g) || 0) + 1); u.slot = best.g; } return best;
}
function abseil(w, u, goal) { // naechste Stelle, von deren Fuss aus man ans Ziel kommt; gibt es keine, die dem Ziel am naechsten liegt (dahinter wartet dann die innere Mauer)
  const N = w.N, S = w.nav.S, Q = [nodeOf(w, u) % S], seen = new Set(Q), [gx, gz] = mitte(w, goal % S); let best = null, bs = 1e9;
  for (let a = 0; a < Q.length && a < 90; a++) { const i = Q[a]; for (const m of [1, -1, N, -N]) { const e = i + m; if (w.nav.deck[e] > NO_DECK) { if (!seen.has(e) && w.nav.deckStep(i, e)) { seen.add(e); Q.push(e); } continue; } if (w.nav.solid[e]) continue; const [x, z] = mitte(w, e), v = w.nav.reach(e, goal, u.pl) ? a * 0.5 : 500 + hyp(x - gx, z - gz); if (v < bs) { bs = v; best = { i, e, s: 0 }; } } } return best;
}
function climb(w, u, d) {
  const c = u.cl, ab = c.e !== undefined, [x, z] = mitte(w, c.i); if (!(w.nav.deck[c.i] > NO_DECK) && !(ab && c.s)) { u.cl = null; return; }
  if (!c.s) { const r = goNode(w, u, d, ab ? c.i + w.nav.S : c.g, false); if (r === 'arrived') { c.s = 1; c.y = u.y; if (ab) u.up = 0; w.sfx('ladder', u.x, u.z); } else if (r === 'no' || r === 'blocked') u.cl = null; else if (r === 'wait') { setIdle(w, u, d); if ((c.w = (c.w || 0) + 1) > 40) u.cl = null; } return; }
  const [fx, fz] = mitte(w, ab ? c.e : c.g); face(u, x, z); setAnim(w, u, 'climb'); u.x += (fx + (x - fx) * 0.3 - u.x) * 0.3; u.z += (fz + (z - fz) * 0.3 - u.z) * 0.3; // dicht an den Stein
  if (ab) { const h = w.hAt(fx, fz); u.y -= 0.16; if (u.y > h) return; u.x = fx; u.z = fz; u.y = h; } else { u.y += 0.11; if (u.y < w.nav.deck[c.i]) return; u.x = x; u.z = z; u.y = w.nav.deck[c.i]; u.up = 1; } u.cl = null; u.path = null; u.pw = 0;
}
function amHolz(w, u, goal) { const h = breach(w, u, goal, HAKEN), p = w.pl[u.pl]; if (!p || !h || h.i < 0 || w.wk[h.i] !== 1 || w.t - (p.seen.haken ?? -999) < 200) return; p.seen.haken = w.t; const [x, z] = mitte(w, h.i); w.emit('msg', { pl: u.pl, id: 'haken', lvl: 1, x, z, txt: 'An Holz hält kein Haken. Sucht eine Steinmauer oder bringt Äxte mit.' }); }

// ---------- Wild und Woelfe ----------
function tickWild(w, u) {
  if (u.stop && w.t > u.stop - 34) { setAnim(w, u, 'dead'); if (w.t > u.stop + 500) u.rm = 1; return; } if (u.path) { const f = u.flee > w.t; if (step(w, u, f ? 4.4 : 0.9, f ? 'gallop' : 'walk') !== 'moving') { u.path = null; u.wt = w.t + 30 + w.rng.int(120); } return; }
  if ((w.t + u.id) % 9 === 0) for (const q of w.near(u.x, u.z, 4.2)) if ((q.mil || q.u === 'civ') && q.kind !== 'hunter' || (q.mil && q.u === 'wolf')) { const a = Math.atan2(u.z - q.z, u.x - q.x) + w.rng.range(-0.5, 0.5), n = w.nav.nearest(u.x + Math.cos(a) * 9, u.z + Math.sin(a) * 9, -1, w.idx(u.x, u.z), 6); if (n >= 0) { pathTo(w, u, n); u.flee = w.t + 50; } return; }
  if (w.t > u.wt) { u.wt = w.t + 60 + w.rng.int(160); if (w.rng.chance(0.5)) { const n = w.nav.nearest(u.hx + w.rng.range(-6, 6), u.hz + w.rng.range(-6, 6), -1, w.idx(u.x, u.z), 5); if (n >= 0) { pathTo(w, u, n); return; } } setAnim(w, u, w.rng.chance(0.7) ? 'eat' : 'idle'); }
}

// ---------- Takt ----------
const RUND = 4; // Banner, Feldscher, Deckung und die Belegung der Plätze alle zehn Takte, und zwar im vierten: Auf der glatten Zehn denkt schon der erste Burgherr, und die Woche endet dort
function wurfImRitt(w, u, d) {
  const W = d.wurf;
  if (!W || u.wcd > 0 || u.bt || u.up || u.under || u.inside || u.crew) return;
  const V = u.vb ? verbandVon(w, u) : null;
  if (V && (V.disengage || V.ph === 'flieht' || V.nah <= 2.2)) return;
  let best = null, bd = W.rng;
  for (const q of w.near(u.x, u.z, W.rng, u.pl)) {
    if (!q.mil || q.hp <= 0 || q.rm || q.under || q.inside || q === u || !w.foe(u.pl, q.pl) || UNITS[q.u]?.engine) continue;
    if (V && !V.verf && q.vb && verbandVon(w, q)?.ph === 'flieht') continue;
    const dist = hyp(q.x - u.x, q.z - u.z);
    if (dist < 2.2 || dist > bd || !seen(w, u, q) || verdeckt(w, u, q)) continue;
    bd = dist; best = q;
  }
  if (!best) return;
  shoot(w, u, { k: W.rtype, dmg: power(w, u, d, best, W.rdmg, W.rtype), tg: best.id, h: 1.0 });
  u.wcd = W.rcd;
  u.sT = w.t;
  w.sfx('throw', u.x, u.z, 0.45);
}

export function tickArmy(w) {
  if ((w.mission?.id === 'field' || w.mission?.feldSchlacht) && w.t % 10 === RUND) closeEscortRanks(w);
  const T = w.t; beginne(w); tickFluss(w); if (w.vb.length) tickVerbaende(w); if (SCHLACHT.HERR_HINTEN && T % SCHLACHT.HERR_HINTEN.takt === 0) { const h = w.unit(w.pl[0]?.lordId); if (h?.hinter) herrHinten(w, h); else if (h?.folgt) herrFolgt(w, h); } if (T % 10 === RUND) { const s = (w._slots = new Map()); for (const u of w.units) if (u.mil && u.slot >= 0 && (u.path || u.anim === 'dig' || T - u.at < 30)) s.set(u.slot, (s.get(u.slot) || 0) + 1); else u.slot = -1; auras(w); }
  const G = w._kasten.filter(u => u.mil && u.hp > 0 && !u.rm && !u.dock); // Geraete, in denen niemand stehen soll
  for (const u of w.units) {
    if (u.hp <= 0 || u.rm || u.inKeep) continue; if (u.u === 'wild') { tickWild(w, u); continue; } if (!u.mil) continue; const d = u.sc ? def(u) : u.u === 'lord' ? lordStats(w, u, UNITS[u.u]) : UNITS[u.u]; if (u.cd > 0) u.cd--; if (u.wcd > 0) u.wcd--; if (u.bt && T >= u.bt) land(w, u, d); if (d.engine) { tickEngine(w, u, d); continue; } if (u.under) { tickTunnel(w, u, d); continue; } if (u.crew) { tickCrew(w, u, d); continue; }
    if (d.wurf) wurfImRitt(w, u, d);
    tickUnit(w, u, d); if (T % 10 === u.id % 10 && u.hp < u.mhp && T - (u.ht || -999) > 200 && !carrying(w, u)) { const p = w.pl[u.pl]; if (p && (p.sx - u.x) ** 2 + (p.sz - u.z) ** 2 < 1200) u.hp = Math.min(u.mhp, u.hp + u.mhp * (u.u === 'lord' ? 0.006 : 0.004)); }
    if (u.flT === T || (((T + u.id) % 2 === 0 || u.qx || u.qz) && ruht(w, u))) u.qx = u.qz = 0; else if (!(u.lk && u.path) && !u.cl?.s) { if (fest(w, u)) { if ((T + u.id) % 2 === 0 && G.length) heraus(w, u, G); } else if ((T + u.id) % 2 === 0) { apart(w, u, d); if (G.length && !u.path && !u.up) heraus(w, u, G); } else if (u.qx || u.qz) ruecke(w, u); } else u.qx = u.qz = 0;
  }
  tickLauf(w);
  const ids = litterIds(w);
  if (ids.length) spaceLitters(w, ids);
}
// A pair can straddle two crowd cells. Use both headings and split each
// correction before applying it, so neither the leader nor the rear drifts.
function spaceLitters(w, ids) {
  const group = [];
  for (const id of ids) {
    const u = w.unit(id);
    if (!u || u.hp <= 0 || u.rm || u.up || u.lk || u.tg || (u.o && u.o.k !== 'move' && u.o.k !== 'amove')) continue;
    group.push({ u, s: Math.sin(u.yaw), c: Math.cos(u.yaw), x: 0, z: 0 });
  }
  for (let i = 0; i < group.length; i++) for (let j = 0; j < i; j++) {
    const a = group[i], b = group[j], dx = a.u.x - b.u.x, dz = a.u.z - b.u.z;
    if (dx * dx + dz * dz >= 4) continue;
    const clearance = p => hyp((dx * p.s + dz * p.c) / 2, (dx * p.c - dz * p.s) / 0.82);
    const scale = Math.min(clearance(a), clearance(b));
    if (scale >= 1) continue;
    const amount = scale ? (1 / scale - 1) / 2 : 0;
    const x = scale ? dx * amount : a.c * 0.4, z = scale ? dz * amount : -a.s * 0.4;
    a.x += x; a.z += z;
    b.x -= x; b.z -= z;
  }
  for (const p of group) {
    const length = hyp(p.x, p.z);
    if (length < 0.001) continue;
    const u = p.u, gain = Math.min(1, 0.065 / length);
    const x = u.x + p.x * gain, z = u.z + p.z * gain;
    if (!w.inside(x, z, 1) || w.nav.solid[w.idx(x, z)] || w.nav.solid[w.idx(x, u.z)] || w.nav.solid[w.idx(u.x, z)]) continue;
    u.x = x; u.z = z; u.y = w.hAt(x, z);
    if (!u.o && !u.path) { u.hx = x; u.hz = z; }
  }
}
// Wer in einem Geraet steht, tritt zur Seite oder nach hinten heraus; Feinde bleiben an der Flanke dran
function heraus(w, u, G) {
  for (const e of G) { const dx = u.x - e.x, dz = u.z - e.z; if (dx * dx + dz * dz > 4.4) continue; const [b, h, v] = UNITS[e.u].box, s = Math.sin(e.yaw), c = Math.cos(e.yaw), l = dx * s + dz * c, q = dx * c - dz * s; if (Math.abs(q) >= b || l <= h || l >= v) continue;
    const k = q < 0 || (!q && u.id & 1) ? -0.1 : 0.1, hin = l - h < b - Math.abs(q) && !w.foe(u.pl, e.pl), P = hin ? [[-0.1 * s, -0.1 * c], [k * c, -k * s]] : [[k * c, -k * s], [-0.1 * s, -0.1 * c]]; for (const [a, o] of P) { const x = u.x + a, z = u.z + o, i = w.idx(x, z); if (!w.inside(x, z, 1) || (w.nav.solid[i] && i !== w.idx(u.x, u.z))) continue; u.x = x; u.z = z; u.y = w.hAt(x, z); break; } return; }
}
// Im Gedraenge auseinanderruecken: gerechnet wird jeden zweiten Takt, geschoben in jedem Takt zur Haelfte. Sonst zuckt das ganze Gedraenge fuenfmal je Sekunde. Wer steht und nur gestreift wird, bleibt stehen
function apart(w, u, d) {
  if (u.trb) { u.qx = u.qz = 0; return; }
  let px = 0, pz = 0, c = 0, foeHit = 0;
  const uMount = !!d.mount, uUp = u.up | 0, uPl = u.pl;
  const R = uMount ? 0.75 : 0.52, x = u.x, z = u.z, g = w.gs, W = w.gw;
  const pad = 0.75;
  u.qx = u.qz = 0;
  const x0 = Math.max(0, ((x - pad) / g) | 0), x1 = Math.min(W - 1, ((x + pad) / g) | 0);
  const z0 = Math.max(0, ((z - pad) / g) | 0), z1 = Math.min(W - 1, ((z + pad) / g) | 0);
  for (let gz = z0; gz <= z1; gz++) {
    for (let gx = x0; gx <= x1; gx++) {
      const cell = w.grid[gz * W + gx];
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const q = cell[i];
        if (q === u || q.hp <= 0 || !q.mil || q.up !== uUp || q.crew || q.trb) continue;
        // Most units in a six-tile cell are too far away to push this one.
        const dx = x - q.x, dz = z - q.z, e = dx * dx + dz * dz;
        if (e >= 0.5625) continue;
        const foePair = q.pl !== uPl && !u.cl && !q.cl && !u.lk && !q.lk && !d.engine && !UNITS[q.u]?.engine && u.kind !== 'civ' && q.kind !== 'civ' && w.foe(uPl, q.pl);
        const effR = foePair ? Math.max(R, (uMount || UNITS[q.u]?.mount) ? 0.66 : 0.48) : R;
        if (e < effR * effR) {
          const l = Math.sqrt(e);
          if (foePair && l < ((uMount || UNITS[q.u]?.mount) ? 0.66 : 0.48)) foeHit = 1;
          if (l < 0.01) { px += u.sd - 0.5; pz += (u.sd * 7 % 1) - 0.5; }
          else { const f = (effR - l) / effR / l; px += dx * f; pz += dz * f; }
          if (++c > 6) break;
        }
      }
      if (c > 6) break;
    }
    if (c > 6) break;
  }
  if (!c) return;
  const m = hyp(px, pz) || 1, k = Math.min(foeHit ? 0.14 : 0.07, m * (foeHit ? 0.22 : 0.09));
  if (!foeHit && k < 0.01 && (!u.path || u.anim === 'idle')) return;
  u.qx = px * k / m / 2; u.qz = pz * k / m / 2; ruecke(w, u);
}
function ruecke(w, u) { let x = u.x + u.qx, z = u.z + u.qz; if (!w.inside(x, z, 1)) return; if (!u.up && umgehe(w, u, x, z, _ah)) { x = _ah[0]; z = _ah[1]; } const i = w.idx(x, z), j = w.idx(u.x, u.z); if (i !== j) { if (u.up ? !w.nav.deckStep(j, i) || Math.abs(w.nav.deck[i] - w.nav.deck[j]) > 0.8 : w.nav.solid[i]) return; } else if (u.up && w.nav.deck[i] <= NO_DECK) return; u.x = x; u.z = z; if (!u.up) u.y = w.hAt(x, z); else if (!u.path) stufe(u, w.nav.deck[i]); } // unterwegs bestimmt step() die Hoehe, sonst huepfen sie
function auras(w) {
  for (const u of w.units) { if (!u.mil || u.hp <= 0 || u.inKeep) continue; const d = u.sc ? def(u) : u.u === 'lord' ? lordStats(w, u, UNITS[u.u]) : UNITS[u.u];
    if (d.aura) w.forNear(u.x, u.z, d.aura.r, q => { if (q.mil && w.friend(q.pl, u.pl)) { q.bfT = w.t + 14; q.bf = Math.max(d.aura.dmg, q.bfT > w.t && q.bf || 1); q.dfT = w.t + 14; q.df = d.aura.def; } });
    if (d.cover && (u.cw?.length || !u.path)) { const s = Math.sin(u.yaw), c = Math.cos(u.yaw); w.forNear(u.x, u.z, d.cover, q => { if (q.mil && q !== u && w.friend(q.pl, u.pl)) { const k = (q.x - u.x) * s + (q.z - u.z) * c; if (k < 0.3) q.cv = w.t + 14; } }); }
    if (d.heals && (w.t - RUND) % d.heals.cd === 0) { const H = d.heals, L = w.near(u.x, u.z, H.r).filter(q => q.mil && w.friend(q.pl, u.pl) && !UNITS[q.u].engine && q.hp / q.mhp < 0.98 && !carrying(w, q)).sort((a, b) => a.hp / a.mhp - b.hp / b.mhp || a.id - b.id).slice(0, H.n || 1); for (const b of L) { b.hp = Math.min(b.mhp, b.hp + H.hp + b.mhp * (H.share ?? 0.03)); w.fx('heal', b.x, b.y + 0.8, b.z); } if (L.length && !u.o && !u.path) { face(u, L[0].x, L[0].z); setAnim(w, u, 'bless'); } } }
  for (const b of w.blds) if (b.t === 'brazier' && b.prog >= 1) w.forNear(b.cx, b.cz, 5, q => { if (q.mil && w.friend(q.pl, b.pl) && UNITS[q.u].rtype === 'arrow') q.fa = w.t + 14; });
}

// ---------- Befehle ----------
// Zielplaetze: Formation am Boden, Reihe auf der Mauer
export function spots(w, pl, x, z, n, up, from, dir, alt) { // alt = das alte Raster ohne Wegprüfung (Befehle des Hauptmanns, js/sim/sturmlauf.js)
  const N = w.N, S = w.nav.S, out = [], used = new Set(), i0 = w.idx(Math.max(1, Math.min(N - 2, x)), Math.max(1, Math.min(N - 2, z)));
  if (up && w.nav.deck[i0] > NO_DECK) {
    const q = [i0], vis = new Set(q), zu = [], B0 = w.occ[i0] ? w.bld(w.occ[i0]) : null, stube = (B, i) => !!B?.form && drinnen(B, ...w.localTile(B, i)), eng = (B, i) => !!B?.form && zugestellt(B, ...w.localTile(B, i)) && !stube(B, i), weit = i => ((i % N) - (i0 % N)) ** 2 + (((i / N) | 0) - ((i0 / N) | 0)) ** 2, erst = L => { for (const i of L.sort((a, b) => weit(a) - weit(b) || a - b)) if (out.length < n) { out.push(i + S); used.add(i); } };
    if (B0?.form) { const L = [...w.tiles(B0)], St = L.filter(i => stube(B0, i)); if (St.length || eng(B0, i0)) { erst(L.filter(i => !eng(B0, i) && !stube(B0, i))); erst(St); } } // erst die freien Plätze dieses Turms, im Torhaus dann die Stuben hinter den Schießscharten, dann die Nachbarn, unter Aufsatz und Kran zuletzt
    let a = 0; while (a < q.length && out.length < n) { const i = q[a++], B = w.occ[i] ? w.bld(w.occ[i]) : null; if (eng(B, i)) zu.push(i + S); else if (!used.has(i)) out.push(i + S); for (const j of [i + 1, i - 1, i + N, i - N]) if (!vis.has(j) && w.nav.deckStep(i, j)) { vis.add(j); q.push(j); } } out.push(...zu.slice(0, n - out.length)); while (out.length < n && out.length) out.push(out[out.length % Math.max(1, a)]); return out;
  }
  const base = w.nav.nearest(x, z, pl, from, 40); if (base < 0) return []; const lab = w.nav.regions(pl).lab, L = lab[base], bx = base % N + 0.5, bz = ((base / N) | 0) + 0.5, W = Math.max(1, Math.ceil(Math.sqrt(n * 2.2))), dx = Math.sin(dir || 0), dz = Math.cos(dir || 0); const ok = i => !used.has(i) && w.nav.solid[i] === 0 && lab[i] === L;
  // Das Raster kennt keine Mauern: Ein Platz zählt nur, wenn man vom Zielpunkt ohne großen Umweg zu Fuß hinkommt. Sonst stünde die halbe Truppe auf der anderen Seite der Mauer und wäre dort „angekommen“. Nur für eigene Befehle des Spielers: Der Gegner und der Hauptmann des Heeres (c.heer) rechnen mit dem alten Raster, tests/heer-zwiesel.mjs
  const selbst = !alt && !!w.pl[pl] && !w.pl[pl].ai, D = new Map([[base, 0]]); if (n > 1 && selbst) { const q = [base], weit = Math.min(44, W + Math.ceil(n * 2 / W) + 4); for (let a = 0; a < q.length && a < 6000; a++) { const i = q[a], e = D.get(i); if (e < weit) for (const j of [i + 1, i - 1, i + N, i - N]) if (!D.has(j) && lab[j] === L) { D.set(j, e + 1); q.push(j); } } }
  const nah = i => n < 2 || !selbst || (D.has(i) && D.get(i) <= Math.abs(i % N - base % N) + Math.abs(((i / N) | 0) - ((base / N) | 0)) + 4);
  for (let k = 0; k < n * 2 && out.length < n; k++) { const f = k % W, r = (k / W) | 0, s = (f & 1 ? -(f + 1 >> 1) : f >> 1), X = bx + dz * s - dx * r, Z = bz - dx * s - dz * r; if (!w.inside(X, Z, 1)) continue; const i = w.idx(X, Z); if (ok(i) && nah(i) && Math.abs(X - bx) + Math.abs(Z - bz) < 40) { used.add(i); out.push(i); } }
  if (out.length < n) { const q = [base], vis = new Set(q); let a = 0; while (a < q.length && out.length < n && a < 4000) { const i = q[a++]; if (ok(i)) { used.add(i); out.push(i); } for (const j of [i + 1, i - 1, i + N, i - N]) if (!vis.has(j) && lab[j] === L) { vis.add(j); q.push(j); } } } while (out.length < n) out.push(base); return out;
}
// Wo trifft die Linie vom Heer zum Ziel auf die erste feindliche Mauer? [x, z, Richtung zurueck zum Heer (ex, ez), Abstand]; ohne Mauer das Ziel selbst
function front(w, pl, us, x, z) {
  const ax = us.reduce((a, u) => a + u.x, 0) / us.length, az = us.reduce((a, u) => a + u.z, 0) / us.length, l = hyp(ax - x, az - z) || 1, ex = (ax - x) / l, ez = (az - z) / l;
  for (let q = 0; q < l; q += 0.7) { const X = ax - ex * q, Z = az - ez * q, i = w.idx(X, Z), b = w.occ[i] && w.bld(w.occ[i]); if ((w.wk[i] && !w.friend(w.wown[i], pl)) || (b && (b.gate || BLD[b.t].tower) && !w.friend(b.pl, pl))) return [X, Z, ex, ez, q]; }
  return [x, z, ex, ez, l];
}
// Wer selbst nichts einreisst, geht trotzdem mit. Abstand zur Mauer: Schirmwaende vorn oder, wenn Schuetzen dabei sind, dicht vor diesen; Heiler und Banner in Reichweite der Angreifer, freie Ruestmeister und Leitertraeger ausserhalb der Schussweite
const beistand = (u, weit) => { const d = UNITS[u.u]; return u.u === 'mantlet' ? (weit ? 13.4 : 4.5) : d.heals ? 9 : d.aura ? 7.5 : u.vip ? 12 : u.u === 'engineer' || u.u === 'ladder' ? 22 : 0; };
function aufstellen(w, pl, L, [x, z, ex, ez, l], r, o, put, spd) {
  if (!L.length) return; const k = Math.min(r, l), X = x + ex * k, Z = z + ez * k; if (L[0].u === 'mantlet') { L.forEach((u, n) => { const q = (n - (L.length - 1) / 2) * 3; put(u, { k: o, n: spots(w, pl, X - ez * q, Z + ex * q, 1, 0, nodeOf(w, u))[0] ?? nodeOf(w, u) }); }); return; } // nebeneinander, damit der Schutz breit wird
  const s = spots(w, pl, X, Z, L.length, 0, nodeOf(w, L[0]), Math.atan2(-ex, -ez)); if (s.length) L.forEach((u, n) => put(u, { k: o, n: s[n] ?? s[0], ...(spd ? { spd } : null) }));
}
// Mit Widder oder Schirmwaenden kommt man zusammen an: das schnelle Fussvolk zieht gemaechlich bis vor die Schussweite und greift erst an, wenn die Langsamen so weit sind
function gemeinsam(w, pl, us, nah, mit, F, put) {
  const weg = (u, r) => Math.max(0, hyp(u.x - F[0], u.z - F[1]) - r), T = Math.max(0, ...us.filter(u => u.u === 'ram' && u.o && u.cw?.length).map(u => weg(u, 1) / UNITS.ram.spd), ...mit.map(u => weg(u, 14.6) / UNITS.mantlet.spd / 0.9 + 6)); if (!T) return;
  const L = nah.filter(u => { const v = UNITS[u.u].spd, q = weg(u, 22); return q > 6 && T - 22 / v > q / v * 1.15; }), O = new Map(L.map(u => [u, u.o])); aufstellen(w, pl, L, F, 22, 'amove', put); for (const [u, o] of O) if (u.o.k === 'amove') { u.o.spd = Math.max(0.7, weg(u, 22) / (T - 22 / UNITS[u.u].spd)); u.oq.push(o); }
}
const RANKORD = u => { const d = UNITS[u.u]; return d.engine ? 5 : u.u === 'lord' ? 4 : u.u === 'medic' || u.u === 'engineer' || u.u === 'ladder' || u.u === 'sapper' ? 3 : d.rng ? 2 : d.armor === 'plate' || d.armor === 'mail' ? 0 : 1; };
// Feldschlacht: Der Burgherr ist schneller als ein Fähnlein im Glied. Mit dem Angriffsbefehl des ganzen Heeres lief er seinen Leuten davon und fiel als Erster, die Schlacht war damit verloren.
// Solange u.hinter gesetzt ist, hält er sich hinter dem hintersten dieser Fähnlein, vom Feind aus gesehen. Fliehen sie, geht er mit zurück
function herrHinten(w, h) {
  const H = SCHLACHT.HERR_HINTEN, Vs = (h.hinter || []).map(id => verband(w, id)).filter(V => V && V.n > 0);
  if (!H || !Vs.length || h.hp <= 0 || h.rm || h.up || h.crew) { if (!Vs.length && h.linie && h.o?.k === 'move') h.o = null; h.hinter = null; h.linie = null; return; }
  let cx = 0, cz = 0, n = 0, fx = 0, fz = 0, fn = 0;
  for (const V of Vs) { cx += V.mx * V.n; cz += V.mz * V.n; n += V.n; const [x, z] = V.fd < 99 ? [V.fx, V.fz] : V.hin ? [V.hin[0], V.hin[1]] : V.ziel && !V.wart && V.ph !== 'flieht' ? [V.zx, V.zz] : [NaN, NaN]; if (x === x) { fx += x * V.n; fz += z * V.n; fn += V.n; } }
  if (!fn) return; cx /= n; cz /= n; let dx = fx / fn - cx, dz = fz / fn - cz; const l = hyp(dx, dz); if (l < 1) return; dx /= l; dz /= l;
  let hinten = 0; for (const V of Vs) hinten = Math.min(hinten, (V.mx - cx) * dx + (V.mz - cz) * dz - Math.ceil(V.n / Math.max(1, V.We)) * V.gl / 2);
  const x = cx + dx * (hinten - H.ab), z = cz + dz * (hinten - H.ab);
  if (hyp(h.x - x, h.z - z) < H.los || (h.linie && h.o?.k === 'move' && hyp(h.linie[0] - x, h.linie[1] - z) < H.los)) return;
  if (w.inside(x, z, 1) && individualOrders(w, { pl: h.pl, o: 'move', x, z }, [h]).ok) h.linie = [x, z]; // eigenes Feld: u.hz ist die Heimat des Mannes
}

// Außerhalb der Feldschlacht folgt der Burgherr nur dem Befehl, zu dem er gewählt war. Schickt der Spieler seine Fähnlein ohne ihn weiter, bleibt er, wo er ist. Sonst lief er dem Heer aus der eigenen Burg quer über die Karte nach
const SCHICKT = new Set(['stell', 'vor', 'sturm', 'zurueck', 'halten', 'abloesen']);
export function herrLos(w, c) {
  const h = w.unit(w.pl[c.pl]?.lordId); if (!h?.hinter || c.heer || c.leib || feldherr(w, h) || (c.t === 'verband' && !SCHICKT.has(c.o)) || c.ids?.includes(h.id)) return;
  const V = new Set([c.vb ?? []].flat()); for (const id of c.ids || []) { const u = w.unit(id); if (u?.vb) V.add(u.vb); } if (h.hinter.some(id => V.has(id))) { h.hinter = null; h.linie = null; }
}
// Burgangriff mit losen Leuten: Der mitgewählte Burgherr wartet außer Schuss. Führt ein Fußweg hinein und ist um das Ziel kein Feind mehr, kommt er nach
function herrFolgt(w, h) {
  if (h.hp <= 0 || h.vb || h.up || h.o) return; const [x, z] = h.folgt, n = w.nav.nearest(x, z, h.pl, -1, 6); if (n < 0 || !w.nav.reach(nodeOf(w, h), n, h.pl, true)) return;
  let wir = 0, sie = 0; w.forNear(x, z, SCHLACHT.HERR_HINTEN.drin, u => { if (u.mil && u.hp > 0 && u.id !== h.id && !UNITS[u.u].engine) { if (u.pl === h.pl) wir++; else if (w.foe(h.pl, u.pl)) sie++; } });
  const alle = w.units.filter(u => u.pl === h.pl && u.mil && u.hp > 0 && u.id !== h.id && !u.vb && !UNITS[u.u].engine && hyp(u.x - x, u.z - z) < 40).length;
  if (wir >= Math.min(SCHLACHT.HERR_HINTEN.mann, alle * 0.8) && !sie) { h.folgt = null; individualOrders(w, { pl: h.pl, o: 'move', x, z }, [h]); }
}

export function orderUnits(w, c) {
  let us = (c.ids || []).map(id => w.unit(id)).filter(u => u && u.pl === c.pl && u.mil && u.hp > 0 && !u.rm && !u.under && !u.dock);
  if (us.length && w.flags?.g?.last && !['move', 'amove', 'stop'].includes(c.o)) {
    us = us.filter(u => !carrying(w, u));
    if (!us.length) return { ok: false, why: 'Die Träger haben beide Hände voll.' };
  }
  if (!us.length) return { ok: false, why: 'Niemand gewählt' };
  us = us.filter(u => !u.crew || c.o === 'leave');
  if (!us.length) return { ok: false, why: 'Diese Leute bedienen gerade ein Gerät' };
  if (c.o === 'escort') {
    if (c.pl !== 0 || (w.mission?.id !== 'field' && !w.mission?.feldSchlacht) || c.heer) return { ok: false, why: 'Leibwachen gibt es nur in der eigenen Feldschlacht.' };
    if (c.q) return { ok: false, why: 'Leibwachen brauchen einen direkten Befehl.' };
    if (!escortLord(w, c.tg)) return { ok: false, why: 'Nur der eigene lebende Burgherr kann beschützt werden.' };
    us = us.filter(u => canEscort(w, u));
    if (!us.length) return { ok: false, why: 'Wähle einsatzbereite Nahkämpfer oder Reiter.' };
  }
  for (const u of us) if (u.hinter || u.folgt) { u.hinter = null; u.linie = null; u.folgt = null; } // ein eigener Befehl löst den Burgherrn von seinem Platz hinter der Linie
  const feedback = {};
  us = wacht(w, c, us, feedback);
  us = verbandOrder(w, c, us, feedback);
  if (SCHLACHT.HERR_HINTEN && (c.o === 'amove' || c.o === 'att') && !c.q && !c.heer) { // Feldschlacht: Der mitgewählte Burgherr greift nicht allein voraus an
    const H = SCHLACHT.HERR_HINTEN, h = us.find(u => !u.vb && u.u === 'lord' && u.id === w.pl[u.pl]?.lordId && !w.pl[u.pl].ai && !u.up && !u.inside && !u.crew); let Vb = h && [...new Set((c.ids || []).map(id => w.unit(id)?.vb).filter(Boolean))];
    // mit: Die Bedienung schickt den Fähnlein „Vorrücken“ oder „Stürmen“ und den losen Leuten derselben Auswahl einen eigenen Befehl. Der nennt in c.mit die Fähnlein, mit denen sie gewählt waren
    if (h && !Vb.length && H.mit && Array.isArray(c.mit)) Vb = [...new Set(c.mit)].filter(id => { const V = verband(w, id); return V && V.pl === h.pl && V.n > 0; });
    if (Vb?.length) { us.splice(us.indexOf(h), 1); h.hinter = Vb; herrHinten(w, h); if (!us.length && !us.r) us.r = { ok: true, n: Vb.length }; }
  }
  let result;
  if (us.gruppen) { // Eilmarsch (js/sim/verband.js): Jedes Fähnlein bekommt seinen eigenen Platz am Ziel, sonst stünden am Ende alle ineinander
    const G = new Map(us.gruppen.map(g => [g.id, g])), rest = us.filter(u => !G.has(u.vb)); let n = 0, why = '';
    for (const g of us.gruppen) { const L = us.filter(u => u.vb === g.id), r = L.length ? individualOrders(w, { ...c, o: g.o || c.o, x: g.x, z: g.z }, L, feedback) : null; if (r?.ok) n++; else if (r) why ||= r.why; } // gezählt wird wie beim Marsch im Glied: ein Fähnlein, nicht seine Leute
    if (rest.length) { const r = individualOrders(w, c, rest, feedback); if (r.ok) n += r.n || rest.length; else why ||= r.why; }
    if (n) eilplaetze(w, us.gruppen, us);
    result = n ? { ok: true, n } : { ok: false, why };
  } else result = us.length ? individualOrders(w, c, us, feedback) : us.r || { ok: true };
  if (!result.ok && feedback.erledigt && !feedback.queued) result = { ok: true, n: 1 };
  if (feedback.queued) result = queueResult(feedback.queued, result);
  return result.ok && feedback.why ? { ...result, why: feedback.why } : result;
}

export function enqueueOrder(u, o) {
  if (u.oq.length >= 12) return false;
  u.oq.push(o);
  return true;
}

export function individualOrders(w, c, us, { bannerMarch, bannerSlots } = {}) {
  let full = 0;
  const put = (u, o) => {
    if (bannerMarch && !u.vb && o.k === 'move' && (u.u === 'banner' || feldherr(w, u))) o.march = [...bannerMarch];
    if (bannerSlots) {
      const i = bannerSlots.get(u);
      if (i >= 0) { u.oq[i] = o; return; }
      u.oq.shift(); // Der vorgemerkte Bannerauftrag beginnt jetzt, der Rest bleibt.
    } else if (c.q && (u.o || u.oq.length)) {
      if (!enqueueOrder(u, o)) full++;
      return;
    } else u.oq = [];
    u.o = o; if (!(u.path && u.lk && u.lift)) u.path = null; u.tg = 0; u.stk = 0; u.pw = 0; u.fill = -1; if (!(u.cl && u.cl.s)) u.cl = null; u.slot = -1;
  };
  const spd = c.form ? Math.min(...us.map(u => UNITS[u.u].spd || 9)) : 0;
  const fightSpds = us.filter(q => !UNITS[q.u].engine && !helfer(UNITS[q.u]) && !q.vip && UNITS[q.u].spd > 0).map(q => UNITS[q.u].spd);
  const paceSpd = fightSpds.length ? Math.min(...fightSpds) : 0;
  switch (c.o) {
    case 'escort': {
      const occupied = new Set();
      for (const u of w.units) if (u.hp > 0 && !u.rm && u.o?.k === 'escort' && u.o.id === c.tg) occupied.add(u.o.slot);
      let slot = 0;
      for (const u of us) {
        while (occupied.has(slot)) slot++;
        const place = u.o?.k === 'escort' && u.o.id === c.tg ? u.o.slot : slot++;
        put(u, { k: 'escort', id: c.tg, slot: place });
      }
      return { ok: true, n: us.length };
    }
    case 'stop':
      for (const u of us) {
        // Individual orders already end by guarding the last waypoint.
        if (c.q && (u.o || u.oq[0]?.k === 'banner')) continue;
        u.o = null; u.oq = []; u.path = null; u.tg = 0; u.hx = u.x; u.hz = u.z; u.hu = u.up; u.fill = -1; u.cl = null;
      }
      return { ok: true };
    case 'move': case 'amove': case 'patrol': {
      if (c.o === 'patrol' ? !(c.pts?.length > 1) && c.x === undefined : c.x === undefined || c.z === undefined) return { ok: false, why: 'Wohin denn?' }; const mx = us.reduce((a, u) => a + u.x, 0) / us.length, mz = us.reduce((a, u) => a + u.z, 0) / us.length, L = us.slice().sort((a, b) => RANKORD(a) - RANKORD(b) || a.id - b.id), P = (x, z, up, dir) => { if (w.pl[c.pl]?.ai || c.heer) return spots(w, c.pl, x, z, L.length, up, nodeOf(w, L.find(u => !UNITS[u.u].engine) || L[0]), dir, 1); const lab = w.nav.regions(c.pl).lab, key = u => (u.up ? -1 : 1) * (lab[nodeOf(w, u) % w.nav.S] + 2), zahl = new Map(), seen = new Set(); for (const u of L) if (!UNITS[u.u].engine) zahl.set(key(u), (zahl.get(key(u)) || 0) + 1); for (const u of L.filter(u => zahl.has(key(u))).sort((a, b) => zahl.get(key(b)) - zahl.get(key(a))).concat(L)) { const k = key(u); if (seen.has(k)) continue; seen.add(k); const s = spots(w, c.pl, x, z, L.length, up, nodeOf(w, u), dir); if (s.length || seen.size > 6) return s; } return []; } /* der Weg zählt von dort, wo die meisten stehen. Ein Einzelner, der abgeschnitten oben auf der Mauer steht, kippt nicht den Befehl für alle */, pts = c.o === 'patrol' ? (c.pts?.length > 1 ? c.pts.slice(0, 8) : [[mx, mz], [c.x, c.z]]) : null, dir = c.dir ?? Math.atan2((c.x ?? pts[1][0]) - mx, (c.z ?? pts[1][1]) - mz); const A = pts ? pts.map(([x, z], k) => P(x, z, 0, dir)) : [P(c.x, c.z, c.up, dir)]; let deep = null, warte = -1; if ((c.o === 'amove' || (c.o === 'move' && us.some(u => UNITS[u.u].climbs))) && !c.up && A[0].length) { const i = A[0][0], q = hyp(i % w.N + 0.5 - c.x, ((i / w.N) | 0) + 0.5 - c.z); if (q > 2.5 || (c.dicht && getrennt(w, c.pl, i, c.x, c.z))) { const g = w.nav.nearest(c.x, c.z, c.pl, -1, 6); if (g >= 0) deep = spots(w, c.pl, c.x, c.z, L.length, 0, -1, dir); } } // Ziel hinter feindlichen Mauern: Sturm. Wer nicht mitstuermt, bleibt beim Heer vor der Mauer, statt ums Schloss herum zum naechstgelegenen Fleck zu laufen
      if (deep && c.o === 'amove') { const [X, Z, ex, ez, l] = front(w, c.pl, us, c.x, c.z), k = Math.min(4, l), s = P(X + ex * k, Z + ez * k, 0, dir); if (s.length) A[0] = s; if (us.length > 1 && !w.pl[c.pl]?.ai && us.some(u => u.id === w.pl[c.pl]?.lordId)) { const q = Math.min(24, l), r = P(X + ex * q, Z + ez * q, 0, dir); if (r.length) warte = r[0]; } } // Der mitgewählte Burgherr wartet außer Schuss, bis ein Weg offen ist
      if (pts) { const g = A.filter(a => a.length); A.length = 0; A.push(...g); } if (A.length < (pts ? 2 : 1) || !A[0].length) return { ok: false, why: us.every(u => u.up && w.nav.nearest(u.x, u.z, c.pl, nodeOf(w, u), 40) < 0) ? 'Von hier oben führt keine Treppe hinunter' : 'Kein Weg dorthin' }; // Streife nur zwischen erreichbaren Punkten
      // innerhalb jeder Reihe nach seitlicher Lage zuordnen, damit sich niemand kreuzt
      const W = Math.max(1, Math.ceil(Math.sqrt(L.length * 2.2))), lat = (x, z) => x * Math.cos(dir) - z * Math.sin(dir), S = w.nav.S, nl = n => { const i = n % S; return lat(i % w.N, (i / w.N) | 0); }, M = new Map(); for (let r = 0; r * W < L.length; r++) { const row = L.slice(r * W, r * W + W).sort((a, b) => lat(a.x, a.z) - lat(b.x, b.z)); const cells = A.map(a => a.slice(r * W, r * W + W).sort((p, q) => nl(p) - nl(q))); row.forEach((u, k) => M.set(u, cells.map(s => s[k]))); }
      for (const u of us) { const n = M.get(u), ud = UNITS[u.u]; if (deep && (ud.climbs || (c.o === 'amove' && (u.u === 'ram' || (!ud.engine && !ud.rng && ud.bdmg > 1))))) n[0] = deep[L.indexOf(u)] ?? deep[0]; if (warte >= 0 && u.id === w.pl[c.pl].lordId) n[0] = warte; const herr = warte >= 0 && u.id === w.pl[c.pl].lordId, o = herr ? (u.folgt = [c.x, c.z], { k: 'move', n: warte }) : c.o === 'patrol' ? { k: 'patrol', pts: n, i: 1 % n.length } : { k: c.o, n: n[0] }; if (spd) o.spd = spd; if (paceSpd && (u.vip || ud.heals || u.u === 'engineer')) o.spd = Math.min(o.spd || 9, paceSpd); if (deep && c.o === 'amove' && !u.vb && !w.pl[c.pl]?.ai && !ud.engine && !herr && n[0] !== deep[L.indexOf(u)]) o.nach = deep[L.indexOf(u)] ?? deep[0]; /* wer die Mauer nicht selbst öffnet, rückt nach, sobald ein Weg offen ist. Gegner führen ihre Schützen selbst, Verbände merken sich das Ziel in V.hin */ if (c.dir !== undefined) o.yaw = c.dir; put(u, o); if (!c.q) { const i = n[0] % S; u.hx = i % w.N + 0.5; u.hz = ((i / w.N) | 0) + 0.5; u.hu = n[0] >= S ? 1 : 0; } }
      if (full && !c.heer && !w.pl[c.pl]?.ai) return { ok: full < us.length, n: us.length - full,
        why: full === 1 ? 'Bei einem Kämpfer ist die Befehlskette voll.' : `Bei ${full} Kämpfern ist die Befehlskette voll.` };
      return { ok: true, n: us.length };
    }
    case 'att': { // jeder nach seiner Art: Sonderauftrag (Leiter, Stollen), selbst zuschlagen, als Schuetze Deckung geben oder Beistand leisten
      const mit = [], bei = [], los = (x, z) => { const F = front(w, c.pl, us, x, z), weit = us.some(u => UNITS[u.u].rng && !UNITS[u.u].engine), schirm = bei.some(u => u.u === 'mantlet' && u.cw?.length), nah = us.filter(u => (u.o?.k === 'bld' || u.o?.k === 'wall') && !UNITS[u.u].engine); if (!c.q) gemeinsam(w, c.pl, us, nah, schirm ? mit : [], F, put); aufstellen(w, c.pl, mit, F, schirm ? 14.6 : 3, schirm ? 'move' : 'amove', put, schirm && UNITS.mantlet.spd * 0.9); /* im Schritt der Schirmwand, sonst stehen sie vor ihr da */ for (const r of [4.5, 7.5, 9, 12, 13.4, 22]) aufstellen(w, c.pl, bei.filter(u => beistand(u, weit) === r && (r < 22 || hyp(u.x - F[0], u.z - F[1]) > r + 1)), F, r, 'move', put); return { ok: true, n: us.length }; }; let an = 0; const ran = (u, o) => { put(u, o); an++; };
      if (c.tg) { const t = w.unit(c.tg); if (!t || !w.foe(c.pl, t.pl)) return { ok: false, why: 'Kein Feind' }; const kampf = us.some(u => !beistand(u) && !UNITS[u.u].engine); for (const u of us) if ((kampf && beistand(u)) || u.vip || UNITS[u.u].heals) bei.push(u); else if (u.u !== 'ram') ran(u, { k: 'att', id: t.id }); else if (!w.nav.reach(nodeOf(w, u), nodeOf(w, t), c.pl, true)) ran(u, { k: 'amove', n: w.idx(t.x, t.z) }); return los(t.x, t.z); } // der Widder macht den Weg frei
      if (c.b) {
        const b = w.bld(c.b);
        if (!b || w.friend(b.pl, c.pl)) return { ok: false, why: 'Das gehört uns' };
        const camp = b.t === 'camp' && b.pl === -2 && !c.heer && w.pl[c.pl] && !w.pl[c.pl].ai;
        us.forEach((u, k) => {
          const d = UNITS[u.u], sp = siegeAttack(w, u, d, { b }, k);
          if (sp) ran(u, sp);
          else if (beistand(u)) bei.push(u);
          else if (camp && !d.wild && d.type === 'blade' && (d.rtype === 'arrow' || d.rtype === 'bolt')) ran(u, { k: 'bld', id: b.id, sidearm: 1 });
          else if (d.engine ? u.u !== 'belfry' : d.ignites || d.bdmg > 1 || (d.rng && u.fa > w.t)) ran(u, { k: 'bld', id: b.id });
          else if (d.rng) mit.push(u);
        });
        return an || mit.length ? los(b.cx, b.cz) : { ok: false, why: 'Damit bekommt man hier nichts klein' };
      }
      if (c.w) { const i = c.w[1] * w.N + c.w[0]; if (!w.wk[i] || w.friend(w.wown[i], c.pl)) return { ok: false, why: 'Hier steht keine feindliche Mauer' }; const auf = w.nav.deck[i] > NO_DECK && us.some(u => u.u === 'ladder' || u.u === 'belfry') ? spots(w, c.pl, c.w[0] + 0.5, c.w[1] + 0.5, us.length, 1) : null; let s = 0; // sind Leitern oder ein Ebenhoch dabei, steigt das Fussvolk hinterher, statt am Stein zu kratzen
        us.forEach((u, k) => { const d = UNITS[u.u], sp = siegeAttack(w, u, d, { i }, k); if (sp) ran(u, sp); else if (beistand(u)) bei.push(u); else if (auf?.length && !d.engine && !d.rng && !d.mount) ran(u, { k: 'amove', n: auf[s++ % auf.length] }); else if (d.engine || d.bdmg > 1 || (d.ignites && w.wk[i] === 1)) ran(u, { k: 'wall', i }); else if (d.rng) mit.push(u); }); return an ? los(c.w[0] + 0.5, c.w[1] + 0.5) : { ok: false, why: 'Davon lässt sich keine Mauer beeindrucken' }; }
      return { ok: false, why: 'Kein Ziel' };
    }
    case 'dig': case 'fill': { const L = us.filter(u => UNITS[u.u].can?.includes('dig')); if (!L.length) return { ok: false, why: 'Diese Truppen graben nicht' }; const dir = c.o === 'dig' ? 1 : -1, N = w.N; let any = false; for (let i = 0; i < w.moat.length && !any; i++) if (dir > 0 ? w.moat[i] === 1 && w.friend(w.moatOwn[i], c.pl) : w.moat[i] === 2) any = true; if (!any) return { ok: false, why: dir > 0 ? 'Es ist kein Graben geplant' : 'Hier ist kein Graben' }; const von = nodeOf(w, L.find(u => !u.up) || L[0]) % w.nav.S; for (const u of L) put(u, { k: 'dig', dir, i: -1, s: von, x: c.x, z: c.z, r: c.x !== undefined ? (dir > 0 ? 0 : 7) : 0 }); return { ok: true, n: L.length }; }
    case 'leave': for (const u of us) if (UNITS[u.u].engine) freeCrew(w, u); else if (u.crew) { const b = w.unit(u.crew) || w.bld(u.crew), L = b?.cw || b?.crew; if (L) L.splice(L.indexOf(u.id), 1); u.crew = 0; u.st = 'hold'; u.hx = u.x; u.hz = u.z; u.hu = u.up; } return { ok: true };
    default: return siegeOrder(w, c, us, put);
  }
}
