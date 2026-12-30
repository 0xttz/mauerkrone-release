// Von der Rechnung ins Bild: Die Rechnung setzt zehnmal je Sekunde Ort, Blick und Bewegung. Hier wird daraus ein Körper, der anfährt, bremst, sich dreht, umtritt und nie versetzt wird.
// Rein: ohne three.js und ohne DOM. Alles läuft in Spielzeit (T = Takt mit Bruchteil), bei Pause steht es still und bei vierfachem Tempo sieht die Bahn genauso aus.
// Das Gedächtnis m je Figur gehört der Bühne (stage.mem): x, y, z, yaw wie gezeichnet, dazu vx, vy, vz, vd (Tempo), an und anT (gezeigte Bewegung und ihr Beginn), sicht (0 weg … 1 da), wx, wy, wz (der Körper selbst: die Belagerung darf x, y, z danach auf ihr Bild setzen, hier geht es vom Körper weiter), blick (gewünschte Blickrichtung für dieses Bild statt der gerechneten), will (gewünschte Bewegung statt der gerechneten: hinken, stemmen, jubeln), rx, rz, ry (was der Körper noch vor sich hat), schwung (Beschleunigung nach vorn), roll (Radweg), sx, sz (so weit neben dem gerechneten Ort soll er stehen: aneinander vorbei, platz(), oder auf der freien Fläche einer Turmplatte, stage.rueck), ex, ez und ruhig (eigener Platz im Glied und weichere Feder, solange die Rechnung stockt: leben.js)
import { approachPickup } from './stock-pickup.js';
import { deliverFood } from './granary-delivery.js';
import { lagergriff } from './lagergriff.js';
import { schiebt, handgriff } from './handgriff.js';
import { folge, setze, MASSE, winkel } from './figures/uebergang.js';
import { OFF } from '../sim/siege.js';
import { harvestYaw } from './harvest.js';
import { poseGuest, passTable } from './feast-passage.js';

const { sin, cos, min, max, abs, sqrt } = Math, hypot = (a, b) => sqrt(a * a + b * b);
export const LAEUFT = new Set(['walk', 'run', 'carry', 'ride', 'charge', 'gallop', 'push', 'rueck', 'seitL', 'seitR', 'flucht', 'hinken', 'torkeln']); const RUHT = new Set(['idle', 'guard', 'stemmen', 'jubel']), UNTEN = new Set(['pray', 'sit', 'milk', 'sew', 'sleep', 'ill', 'deckung', 'binden', 'ernten', 'schoepfen', 'sitzbrot', 'sitzkrug']); // UNTEN: kniet, sitzt, liegt oder ist tief gebückt. Wer von dort losgeht, steht erst auf
const TIERE = new Set(['cow', 'ox', 'pig', 'sheep', 'horse', 'deer', 'stag', 'wolf', 'dog', 'dachshund', 'chicken', 'goose', 'cat', 'rat', 'crow', 'heron', 'oxcart']);
const WEG = 0.16, DA = 0.20, TURM = 0.85, FERN = 1.7; // Ausblenden, Einblenden in s; Höhensprung, ab dem es durchs Innere eines Turms geht, und Weg in einem Takt, den niemand läuft
const AUF = 0.42, EILE = 0.5; // so lange steht einer auf, s; um so viel geht er danach schneller, bis er aufgeholt hat, Kacheln/s
export const masse = (u, d) => d?.engine ? MASSE.geraet : d?.mount ? MASSE.reiter : TIERE.has(u.kind) ? u.kind === 'oxcart' ? MASSE.karren : MASSE.tier : MASSE.mensch;

// Neues Gedächtnis. frisch: eben erst entstanden oder aus dem Haus getreten, blendet ein
export const anfang = (u, d, seed, frisch) => ({ x: u.x, y: u.y, z: u.z, yaw: u.yaw, vx: 0, vy: 0, vz: 0, vd: 0, seed, T: -99, M: masse(u, d), an: u.anim, anT: u.at, seit: -99, gang: null, steht: 0, sicht: frisch ? 0 : 1, schwung: 0, turm: 0, tief: 0, hier: null, fest: 0, rx: 0, rz: 0, ry: 0, auf: 0, lx: 0, lz: 0, neben: 0, quer: 0, sx: 0, sz: 0, ex: 0, ez: 0, ruhig: null, roll: u.roll || 0, zt: -1, zuck: null, hieb: null,
  // Was andere Bausteine später eintragen, steht von Anfang an da: So haben alle dieselbe Form, sonst sind es in der Schlacht fünfzig verschiedene und jeder Zugriff sucht
  deckFade: undefined, stube: undefined, will: undefined, hp: undefined, hT: undefined, leben: undefined, schritt: undefined, dt: undefined, wx: undefined, wy: undefined, wz: undefined, gier: undefined, blick: undefined, t: undefined, gr: undefined, ring: undefined, balken: undefined, ox: undefined, oy: undefined, oz: undefined, war: undefined, ohne: undefined, stride: undefined, v: undefined, spiess: undefined, vgang: undefined, vgz: undefined, lage: 0, lageT: undefined, stepCut: undefined, bindCut: undefined, pikeTick: undefined, pikeUntil: undefined, });

// Wo steht der Körper? Für Bausteine, die auf ihm aufbauen (sturm-leiter.js). frisch = im letzten Bild gerechnet, sonst genau dort, wohin setze() ihn beim Wiedererscheinen stellt
export function ort(u, m, a, frisch, o) { if (frisch && m?.wx !== undefined) { o.x = m.wx; o.y = m.wy; o.z = m.wz; return o; } const dx = u.x - u.ox, dy = u.y - u.oy, dz = u.z - u.oz, s = a - 1 - (hypot(dx, dz) < 0.8 && abs(dy) < TURM ? 20 / (m?.M || MASSE.mensch).w : 0); o.x = u.x + dx * s; o.y = u.y + dy * s; o.z = u.z + dz * s; return o; }
// Ein Bild einer Einheit. x, y, z = Ort zwischen den Takten, weg = im Haus oder unter der Erde, chef = { u, m, s } des Geräts, an dem sie arbeitet (s = Ausschlag des Rammbocks, solange er schlägt), gefuehrt = klettert, stürzt oder liegt und wird von der Belagerung gezeigt (sturm-leiter.js)
export function laufe(m, u, x, y, z, T, weg, chef, gefuehrt) {
  if (m.wx !== undefined) { m.ox = m.x - m.wx; m.oy = m.y - m.wy; m.oz = m.z - m.wz; m.x = m.wx; m.y = m.wy; m.z = m.wz; } bewege(m, u, x, y, z, T, weg, chef, gefuehrt); m.wx = m.x; m.wy = m.y; m.wz = m.z; m.blick = m.gier = undefined; if (m.turm && (m.ox || m.oz)) { const f = m.turm === 1 ? 1 : m.sicht * m.sicht; m.x += m.ox * f; m.z += m.oz * f; } /* verblasst dort, wo er zu sehen war: auch zur Seite gerückt */ return m;
}
function bewege(m, u, x, y, z, T, weg, chef, gefuehrt) {
  const dt = m.dt = (T - m.T) / 10, vx = (u.x - u.ox) * 10, vy = (u.y - u.oy) * 10, vz = (u.z - u.oz) * 10, blick = (m.blick ?? u.yaw) - m.quer, satz = !gefuehrt && abs(u.y - u.oy) > TURM, fern = !gefuehrt && hypot(u.x - u.ox, u.z - u.oz) > FERN, M = m.M; m.T = T; if (satz) y = u.y; if (fern) { x = u.x; z = u.z; }
  if (!(dt >= 0 && dt < 0.8)) { const s = !satz && hypot(vx, vz) < 8; setze(m, x + m.sx + m.ex, y, z + m.sz + m.ez, blick, s ? vx : 0, s ? vy : 0, s ? vz : 0, M); m.turm = m.fest = 0; m.rx = m.rz = m.ry = m.auf = m.lx = m.lz = 0; zeige(m, u, T, hypot(m.vx, m.vz), 0, chef); return; }
  if (!gefuehrt && m.war && (abs(m.oy) > 1.2 || hypot(m.ox, m.oz) > 2.5)) { m.x += m.ox; m.y += m.oy; m.z += m.oz; m.yaw = m.gier ?? m.yaw; m.vx = m.vy = m.vz = m.ox = m.oz = 0; m.turm = 1; m.tief = m.y; m.hier = [m.x, m.z]; } m.war = gefuehrt; // die Belagerung gibt ihn zurück, die Rechnung ist aber längst woanders: Er verblasst hier und steht dann dort
  if (gefuehrt) { folge(m, x, y, z, blick, dt, M); m.x = x; m.y = y; m.z = z; m.vx = vx; m.vy = vy; m.vz = vz; m.sicht = weg ? max(0, m.sicht - dt / WEG) : min(1, m.sicht + dt / DA); m.turm = m.fest = m.auf = m.lx = m.lz = 0; m.rx = m.rz = m.ry = m.schwung = 0; zeige(m, u, T, hypot(vx, vz), dt, chef); return; }
  // Durchs Innere eines Turms: unten ins Dunkel treten, oben wieder heraus. Die Rechnung hebt die Figur in einem Takt, gezeigt wird das nie
  if (!m.turm) { const ab = fern || hypot(x - m.x - m.lx, z - m.z - m.lz) > 2.5; if (ab || abs(y - m.y) > TURM) { m.turm = 1; m.y += m.oy || 0; m.oy = m.vy = 0; m.tief = m.y; m.hier = ab ? [m.x, m.z] : null; if (m.gier !== undefined) m.yaw = m.gier; } } // dasselbe, wenn ihn die Rechnung an einen anderen Ort setzt (vor die Tür, hinter die Mauer); der Rückstand während eines Griffs ist kein Ortswechsel
  if (m.turm === 1) { m.sicht -= dt / WEG; if (m.sicht > 0) { y = m.tief; if (m.hier) [x, z] = m.hier; } else { m.sicht = 0; m.turm = 2; m.auf = m.lx = m.lz = 0; setze(m, x + m.sx + m.ex, y, z + m.sz + m.ez, blick, vx, 0, vz, M); } }
  else if (weg) m.sicht = max(0, m.sicht - dt / WEG); else if (m.sicht < 1) m.sicht = min(1, m.sicht + dt / DA); else m.turm = 0;
  // Aufstehen dauert: solange bleibt er, wo er kniete, danach holt er den Weg zügig ein
  if (m.auf > 0) { m.auf -= dt; m.lx = x - m.x; m.lz = z - m.z; }
  else if (m.lx !== 0 || m.lz !== 0) {
    // Nach dem Aufstehen ist der Gang zum nächsten Beet oft nur einen
    // Schritt lang. Diesen vor dem ersten Griff zu Ende gehen.
    const amWerk = u.job && !LAEUFT.has(u.anim) && !RUHT.has(u.anim);
    const l = hypot(m.lx, m.lz), k = l > 1e-3 ? max(0, 1 - (amWerk ? 1.8 : EILE) * dt / l) : 0;
    m.lx *= k; m.lz *= k;
  }
  x += m.sx - m.lx + m.ex; z += m.sz - m.lz + m.ez;
  const x0 = m.x, z0 = m.z, vx0 = m.vx, vz0 = m.vz; folge(m, x, y, z, blick, dt, m.ruhig || M); if (dt > 1e-4) m.schwung = ((m.vx - vx0) * sin(m.yaw) + (m.vz - vz0) * cos(m.yaw)) / dt;
  // Bedienung: Wer am Gerät steht, geht mit ihm mit, statt ihm hinterherzugleiten. Am Widder wiegt er sich mit dem Balken
  let nah = 0; if (chef) { const e = chef.u, q = chef.m, [ox, oz] = OFF[max(0, (e.cw || []).indexOf(u.id)) % OFF.length]; let s = sin(e.yaw), c = cos(e.yaw); if (hypot(u.x - (e.x + ox * c + oz * s), u.z - (e.z - ox * s + oz * c)) < 0.8) nah = 1; m.fest = max(0, min(1, m.fest + (nah ? 3 : -3) * dt));
    if (m.fest > 0) { const f = m.fest * m.fest * (3 - 2 * m.fest), w = 0.17 * (chef.s || 0); s = sin(q.yaw); c = cos(q.yaw); m.x += ((q.wx ?? q.x) + (q.ox || 0) + ox * c + (oz + w) * s - m.x) * f; m.z += ((q.wz ?? q.z) + (q.oz || 0) - ox * s + (oz + w) * c - m.z) * f; m.yaw += winkel(q.yaw + winkel(blick - e.yaw) - m.yaw) * f; if (f > 0.5) { m.vx = q.vx; m.vz = q.vz; m.vd = q.vd; } } } else m.fest = 0;
  if (m.fest > 0.9) m.rx = m.rz = m.ry = 0; else { m.rx = u.x + m.sx + m.ex - m.lx - m.x; m.rz = u.z + m.sz + m.ez - m.lz - m.z; m.ry = winkel(blick - m.yaw); } m.roll += (m.x - x0) * sin(m.yaw) + (m.z - z0) * cos(m.yaw); zeige(m, u, T, hypot(m.vx, m.vz), dt, chef);
}
// The trader addresses the closest speaker at this market. Shoppers look back
// only while bargaining, leaving their work and travel orders untouched.
const marketRange = 1.55;
const amStand = u => u.q?.[0]?.[6] === 'markt';
const speaking = (u, t) => u?.anim === 'talk' && u.q?.[0]?.[0] === 'do' && u.q[0][1] === 'talk'
  && !u.inside && !u.path && !u.carry && !(u.wait > t);
function marketYaw(w, u) {
  if (!speaking(u, w.t)) return;
  const step = u.q[0], shopper = step[6] === 'markt';
  const market = w.bld(shopper ? step[4] >> 4 : u.job);
  if (market?.t !== 'market' || !market.on || market.burn > 0) return;
  const trader = w.unit(market.ws[0]);
  if (!speaking(trader, w.t) || trader.inb !== market.id || trader.pauseT > w.t) return;
  if (shopper) {
    if (hypot(trader.x - u.x, trader.z - u.z) <= marketRange) return Math.atan2(trader.x - u.x, trader.z - u.z);
    return;
  }
  if (u !== trader) return;
  let closest, best = Infinity;
  for (const other of w.near(u.x, u.z, marketRange)) {
    if (!speaking(other, w.t) || other.q[0][6] !== 'markt' || other.q[0][4] !== market.id * 16) continue;
    const d = (other.x - u.x) ** 2 + (other.z - u.z) ** 2;
    if (d < best) { closest = other; best = d; }
  }
  if (closest) return Math.atan2(closest.x - u.x, closest.z - u.z);
}

// qz: wer in der Schlange steht oder jemanden vorlässt, ist trotzdem unterwegs (js/sim/gasse.js)
const pedestrian = u => u.u === 'civ' && u.path && (u.x !== u.ox || u.z !== u.oz || u.qz > 0) && !u.up && !u.lk && !u.inb && u.kind !== 'oxcart' && u.q?.[0]?.[0] === 'go';

// Use both simulation steps so the two walkers agree even across a grid boundary.
// Keep the passing side through the short delay between the simulation and the visible body.
function passingOffset(w, u, hx, hz) {
  const radius = 2.5, clearance = 0.62, g = w.gs, W = w.gw;
  const x0 = max(0, (u.x - radius) / g | 0), x1 = min(W - 1, (u.x + radius) / g | 0);
  const z0 = max(0, (u.z - radius) / g | 0), z1 = min(W - 1, (u.z + radius) / g | 0);
  const cell = w.idx(u.x, u.z), across = abs(hx) > 0.96 ? w.N : abs(hz) > 0.96 ? 1 : 0;
  const lane = across && w.nav.solid[cell - across] && w.nav.solid[cell + across];
  let target, low = -9, high = 9; // Stehende links und rechts: Dorthin weicht man nicht aus
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) for (const q of w.grid[j * W + i]) {
    const dx = q.x - u.x, dz = q.z - u.z;
    if (q === u || abs(dx) > radius || abs(dz) > radius || q.inside || q.under || q.hp <= 0) continue;
    if (q.x === q.ox && q.z === q.oz && !q.up) { const l = dx * hx + dz * hz, s = dz * hx - dx * hz; if (l > -0.5 && l < 0.9) { if (s > 0) high = min(high, s - 0.4); else low = max(low, s + 0.4); } }
    if (!pedestrian(q)) continue;
    const qx = q.x - q.ox, qz = q.z - q.oz; if (!qx && !qz) continue;
    if (qx * hx + qz * hz >= -0.8 * hypot(qx, qz)) continue;
    const vx = u.x - u.ox - qx, vz = u.z - u.oz - qz, speed = hypot(vx, vz);
    if (!speed) continue;
    const ticks = (dx * vx + dz * vz) / (speed * speed);
    if (ticks > 6 || ticks < -3) continue;
    const gap = (dz * vx - dx * vz) / speed;
    if (abs(gap) >= clearance) continue;
    target ??= 0;
    // On a single-tile lane, keep right for the entire stream instead of switching sides between pairs.
    let shift;
    if (lane) {
      const lateral = across === w.N ? Math.sign(hx) * (u.z % 1 - 0.5) : -Math.sign(hz) * (u.x % 1 - 0.5);
      shift = 0.27 - lateral;
    } else {
      const side = gap > 0.02 ? -1 : 1;
      shift = (side * clearance + gap) * 0.625; // etwas mehr als die Hälfte: Der Körper kommt der Rechnung hinterher und schafft in der kurzen Zeit nur vier Fünftel davon
    }
    shift *= min(1, (6 - ticks) / 2);
    if (abs(shift) > abs(target) && !w.nav.solid[w.idx(u.x - hz * shift, u.z + hx * shift)]) target = shift;
  }
  if (target > 0) target = max(0, min(target, high)); else if (target < 0) target = min(0, max(target, low));
  return target;
}

// Leute im Dorf gehen aneinander vorbei, nicht durcheinander hindurch: Wer im Gehen einem anderen zu nah kommt, macht einen halben Schritt zur Seite (im Zweifel zur rechten Hand) und kehrt danach in seine Spur zurück. Die Rechnung weiß davon nichts. Vor laufe() rufen
export function platz(w, u, m, mem, T) {
  if (m.tablePass) { m.tablePass = false; m.sx = m.sz = 0; }
  if (m.dining) { m.dining = false; m.will = undefined; m.sx = m.sz = 0; }
  if (u.q?.[0]?.[6] === 'festmahl' && poseGuest(w, u, m, T)) {
    m.dining = true;
    return;
  }
  stepAside(w, u, m, mem, T);
  schiebt(w, u, m); // js/render/handgriff.js: mit der Gabel hinter dem Haufen her
  if (w.pl?.[u.pl]?.feast && pedestrian(u) && passTable(w, u, m, T)) {
    m.neben = m.quer = 0;
    m.tablePass = true;
  }
}
function stepAside(w, u, m, mem, T) {
  if ((m.picking || u.siteJob?.phase === 'fetch') && approachPickup(w, u, m, T)) return;
  if (deliverFood(w, u, m, T) || lagergriff(w, u, m, T, handgriff.view)) return;
  const passage = u.q?.[0];
  if (m.drawingWater) {
    // The queued load and the first step home still report the previous animation.
    const loading = passage?.[0] === 'load' && passage[1] === 'bucket';
    if (u.anim === 'pour' && (loading || u.carry === 'bucket' && passage?.[0] === 'go')) {
      m.will = 'idle'; m.sx = m.sz = 0;
      return;
    }
    m.drawingWater = false; m.will = undefined; m.sx = m.sz = 0;
  }
  if (m.milking) { m.milking = false; m.sx = m.sz = 0; }
  // Keep the body on the narrow threshold instead of sidestepping into the jamb.
  if (passage?.[0] === 'in' && passage[3] == null && passage[4] == null && passage[5] && w.bld(passage[5])?.t === 'house') {
    m.neben = m.quer = m.sx = m.sz = 0;
    m.blick = u.yaw;
    return;
  }
  if (u.anim === 'reap' || u.anim === 'sow' || u.anim === 'ernten') m.blick = harvestYaw(u);
  if (u.anim === 'talk' && (u.kind === 'trader' || amStand(u))) {
    const yaw = marketYaw(w, u);
    if (yaw !== undefined) {
      // Ease back to the stall instead of sidestepping a stationary speaker.
      m.blick = yaw;
      m.neben = m.quer = m.sx = m.sz = 0;
      return;
    }
  }
  if (u.anim === 'pour' && passage?.[6] === 'wasser' && passage[4] && (!u.carry || u.carry === 'eimer')) {
    const well = w.bld(passage[4] >> 4), slot = passage[5];
    if (well?.t === 'well' && well.prog >= 1 && !well.gone && !u.sick && !(u.wait > w.t) && slot >= 0 && slot < 4) {
      // The four shared conversation spots are outside the rim. Take a final step to the water.
      const side = slot === 0 || slot === 3 ? -1 : 1, front = slot < 2;
      const [x, z] = w.toWorld(well, side * (front ? 0.79 : 1.07), front ? 1.07 : 0.52);
      if (hypot(x - u.x, z - u.z) < 0.66 && !w.nav.solid[w.idx(x, z)]) {
        const t = T - u.at, step = min(1, max(0, (32 - t) / 5));
        m.drawingWater = true; m.neben = m.quer = 0;
        m.sx = (x - u.x) * step; m.sz = (z - u.z) * step;
        if (t < 33) m.blick = (well.rot + (front ? 2 : -side)) * Math.PI / 2;
        m.will = t < 3 ? 'walk' : t < 28 ? 'knead' : t < 33 ? 'carry' : 'idle';
        return;
      }
    }
  }
  if (u.anim === 'milk') {
    // Match only the original work spot. Saved routes closer to the udder need no correction.
    const b = w.bld(u.inb), hx = sin(u.yaw), hz = cos(u.yaw);
    for (const cow of b?.an || []) {
      const [x, z] = w.toWorld(b, cow.x, cow.z), yaw = cow.yaw + b.rot * Math.PI / 2;
      const dx = sin(yaw), dz = cos(yaw);
      if (hypot(x - u.x - 0.55 * hx - 0.25 * dx, z - u.z - 0.55 * hz - 0.25 * dz) > 1e-5) continue;
      m.milking = true; m.neben = m.quer = 0;
      m.sx = 0.20 * hx + 0.04 * dx; m.sz = 0.20 * hz + 0.04 * dz;
      return;
    }
  }
  const dt = (T - m.T) / 10;
  if (dt === 0) return;
  const fresh = !(dt > 0 && dt < 0.8), v = hypot(m.vx, m.vz);
  if (!fresh && v < 0.25 && m.neben === 0) return;
  const hx = sin(u.yaw), hz = cos(u.yaw);
  // Grid and steps only change once per tick. Rebuild immediately on load or camera cuts.
  if (fresh || m.passTick !== w.t) {
    m.passTick = w.t;
    m.passOffset = pedestrian(u) ? passingOffset(w, u, hx, hz) : undefined;
  }
  let target = m.passOffset ?? 0;
  if (fresh) {
    m.neben = target; m.quer = 0; m.sx = -hz * target; m.sz = hx * target;
    return;
  }
  if (m.passOffset === undefined && v >= 0.25 && !u.up) for (const q of w.grid[((u.z / w.gs) | 0) * w.gw + ((u.x / w.gs) | 0)] || []) {
    if (q === u || q.inside || q.under || q.up || q.hp <= 0) continue; const n = mem.get(q.id); if (!n || n.sicht < 0.5 || T - n.T > 3) continue; const dx = n.x - m.x + m.sx, dz = n.z - m.z + m.sz, l = dx * hx + dz * hz, r = dz * hx - dx * hz; if (l < -0.15 || l > 1.15 || abs(r) > 0.46) continue;
    const s = (r > 0.10 ? -1 : 1) * (0.46 - abs(r)) * min(1, (1.15 - l) * 2.5); if (abs(s) > abs(target)) target = s;
  }
  if (m.passOffset === undefined && target !== 0 && w.nav.solid[w.idx(u.x - hz * target * 1.6, u.z + hx * target * 1.6)]) target = 0;
  const previous = m.neben; m.neben += (target - m.neben) * (1 - Math.exp(-5.5 * dt)); if (target === 0 && abs(m.neben) < 0.004) m.neben = 0; m.quer = v > 0.25 ? max(-0.5, min(0.5, 0.8 * (m.neben - previous) / dt / max(0.8, v))) : 0; m.sx = -hz * m.neben; m.sz = hx * m.neben;
}
// Only keep a formation step while it still follows the moving body.
// The new direction should be dominant before the next foot is planted.
function keepStep(m, next, speed) {
  const forward = a => a === 'walk' || a === 'run';
  const lateral = a => a === 'rueck' || a === 'seitL' || a === 'seitR';
  if (!(forward(m.an) && lateral(next) || lateral(m.an) && forward(next))) return false;
  if (m.dt === 0) return true;
  const s = sin(m.yaw), c = cos(m.yaw);
  const along = m.vx * s + m.vz * c, left = m.vx * c - m.vz * s;
  const progress = a => a === 'rueck' ? -along : a === 'seitL' ? left : a === 'seitR' ? -left : along;
  return progress(m.an) >= 0 && progress(next) < speed * Math.SQRT1_2;
}

// Keep the initial step delay. Only release the pose hold once both the ordered
// movement and the visible body are going straight ahead.
function forwardRestart(m, u, next, v, dt) {
  if (m.an !== 'idle' || !m.stride || m.M !== m.stride || next !== m.will || next !== u.anim || (next !== 'walk' && next !== 'run')) return false;
  if (u.cd > 0 || u.bt || u.ht >= m.seit || (u.o && u.o.k !== 'move')) return false;
  if (dt <= 0 || v <= 0.75 || abs(m.vd) > 0.9 || abs(m.ry) > 0.2) return false;
  const s = sin(m.yaw), c = cos(m.yaw), dx = u.x - u.ox, dz = u.z - u.oz;
  return m.vx * s + m.vz * c > 0.98 * v && dx * s + dz * c > 0.98 * hypot(dx, dz);
}

// Welche Bewegung zeigt die Figur? Gehen zählt nach dem Weg, den man sieht, nicht nach dem Takt: Ein kurzer Halt im Gedränge ist noch kein Stehen, und wer nicht vorankommt, geht nicht auf der Stelle
function zeige(m, u, T, v, dt, chef) {
  if (m.lager && m.will === m.lager.art) {
    m.an = m.will; m.anT = m.seit = m.lager.t;
    return;
  }
  let an = m.will || u.anim, t = u.at;
  if (m.dining) {
    // Stagger the existing cup motion and lean in a little as the listener.
    if (an === 'drink') t += (T - u.at) * (0.18 - u.sd * 0.28);
    m.schwung = an === 'idle' ? 5 : an === 'talk' ? 2 : 0;
  }
  // Vor den Marktständen ist die Ware außer Reichweite. Beim Feilschen passt ein kurzes Lachen in dieselben 24 Takte.
  if (an === 'griff' && amStand(u)) an = 'lachen';
  if (an === 'cheer' && u.u === 'civ' && !u.job) {
    // Between seated turns, reach forward with both hands. Spectators and final cheers keep the jump.
    const step = u.q?.[0];
    if (step?.[6] === 'wuerfeln' && step[5] < 2 && (step[1] === 'sit' || u.q[1]?.[1] === 'sit')) an = 'knead';
  }
  if (u.vb && m.stride && an !== m.an && keepStep(m, an, v)) an = m.an;
  const L = LAEUFT.has(an), ging = LAEUFT.has(m.an); if (L) m.gang = an; const tritt = abs(m.vd) > 0.9 && (m.M === MASSE.reiter || m.M === MASSE.tier); // Pferde drehen im Schritt
  if (L && (m.auf > 0 || !ging && UNTEN.has(m.an))) { if (m.auf <= 0) m.auf = AUF; an = 'idle'; m.steht = 0; } // erst in den Stand, dann los
  else if (L && !ging && !tritt && !chef && (v < 0.45 && T - u.at < 2.5 || T - u.at < 1.1)) an = m.an; // noch steht er: Der Hieb klingt aus, der Bogen bleibt oben, bis der Körper wirklich in Gang kommt
  else if (L) { if (v < 0.16 && !tritt && chef?.s == null) { if ((m.steht += dt) > 0.10) an = 'idle'; } else m.steht = 0; }
  else if (RUHT.has(an)) { if (m.gang && (v > (ging ? 0.38 : 0.75) || ging && T - u.at < 1.5)) an = m.gang; /* ob er wirklich steht oder gleich zielt, zeigt der naechste Takt */ else if (tritt) an = m.M === MASSE.reiter ? 'ride' : 'walk'; m.steht = 9; }
  else if (ging && UNTEN.has(an) && v > 0.3 && T - u.at < 6) an = m.gang; // erst ankommen, dann niederknien
  if (an !== m.an && T - m.seit < 4 && (LAEUFT.has(an) || RUHT.has(an)) && (ging || RUHT.has(m.an))
      && !forwardRestart(m, u, an, v, dt)) an = m.an;
  if (an !== u.anim) t = m.an === an ? m.anT : T; else if ((an === 'parry' || an === 'flinch') && m.an === an && t > m.anT && t - m.anT < 2.5) t = m.anT; /* zwei Schläge kurz hintereinander: eine Bewegung, kein Zurückzucken */ if (an !== m.an) m.seit = T; m.an = an; m.anT = t;
}

// ---------- Vieh, Ratten, Turmgeschütze: Dinge ohne eigenen Platz in der Einheitenliste ----------
export class Herde {
  constructor() { this.M = new Map(); this.t = this.n = 0; } // n = Bilder, raeume() zählt mit
  // Ziel x, y, z, yaw; Rückgabe: Gedächtnis mit gezeichnetem Ort und Tempo v
  tier(id, x, y, z, yaw, T, M) { let m = this.M.get(id); if (!m) this.M.set(id, m = { x, y, z, yaw, vx: 0, vy: 0, vz: 0, vd: 0, T: -99, v: 0, an: '', anT: 0 }); const dt = (T - m.T) / 10; m.T = T; const war = m.n >= this.n - 1; m.n = this.n; if (war && dt >= 0 && dt < 0.8) folge(m, x, y, z, yaw, dt, M); else setze(m, x, y, z, yaw); m.v = hypot(m.vx, m.vz); return m; } // im letzten Bild nicht gezeigt: steht gleich richtig
  zeige(m, an, T) { if (an !== m.an) { m.an = an; m.anT = T; } return (T - m.anT) / 10; }
  raeume(T) { this.n++; if (T - this.t < 100 && T >= this.t) return; this.t = T; for (const [id, m] of this.M) if (T - m.T > 50 || m.T - T > 5) this.M.delete(id); }
}

// ---------- Tor ----------
// Die Rechnung öffnet und schließt in Stufen (0,12 je drei Takte). Gezeigt wird ein Gatter mit Gewicht: Die Winde nimmt es langsam an, zu fällt es schneller und setzt am Ende hart auf
const TEMPO = 0.4; // Anteil je Sekunde, wie in World.tickGate
export function gatter(g, soll, T) { // g = { T, l: gleichmäßiger Lauf 0..1, r: Richtung, knall: eben unten aufgeschlagen }; Rückgabe: Öffnung fürs Bild
  const dt = (T - g.T) / 10; g.T = T; if (!(dt >= 0 && dt < 3)) { g.l = g.o = soll; g.r = 0; g.knall = false; return soll; }
  const s = TEMPO * 1.02 * dt, d = soll - g.l; if (abs(d) > 1e-5) g.r = d > 0 ? 1 : -1; g.l += max(-s, min(s, d)); if (d < 0 && g.l <= 1e-6) g.knall = true; const l = g.l, auf = l * l * (3 - 2 * l), zu = 1 - (1 - l) ** 1.7, ziel = g.r < 0 ? zu : auf; g.o += (ziel - g.o) * (1 - Math.exp(-14 * dt)); if (abs(ziel - g.o) < 0.0004) g.o = ziel; return g.o;
}
