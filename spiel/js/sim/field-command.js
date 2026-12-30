import { wingCharge } from './field-charge.js';
import { commandDoctrineArmy, initDoktrin, mapInfoFromWorld, tickDoktrin } from './field-doktrin.js';
import { commandPlain, villagePatrol } from './field-plain.js';
import { SCHLACHT } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';
import { dorfwache, planen, planwechsel } from './field-plan.js';
import { centre, flankArchers } from './field-targets.js';

const CLASSIC_LORDS = new Set([null, undefined, 'meinloh', 'zwiesel', 'richenza']);
const CLASSIC_MAPS = new Set(['ford', 'plain']);

// Share sightings, not orders or destinations. Several companies may spot the same rider.
function sightings(w, army) {
  const range = w.mission?.sichtWeite || SCHLACHT.SICHT;
  const spotted = new Set(), routed = new Set(w.vb.filter(v => v.ph === 'flieht').map(v => v.id));
  for (const v of army) {
    for (const u of w.near(v.x, v.z, range)) {
      if (u.pl === 0 && u.mil && !u.inside && !u.under && !routed.has(u.vb)) spotted.add(u);
    }
  }
  return [...spotted];
}

// Only prepare a covered approach if both lanes have a visible screen
// and the army has spotted archers or actually taken fire.
function screenedFord(w, seen, foot) {
  const bank = seen.filter(u => u.z >= 68);
  const guards = bank.filter(u => u.z <= 84 && !UNITS[u.u].rng && !UNITS[u.u].mount);
  const minimum = Math.max(SCHLACHT.MIN, seen.length / 6);
  if (![false, true].every(right => guards.filter(u => (u.x >= 72) === right).length >= minimum)) return false;
  return bank.filter(u => UNITS[u.u].rng).length >= SCHLACHT.MIN || foot.some(v => w.t - v.bs < SCHLACHT.LOESEN);
}

// The same line, but standing deeper: a short front puts half its ranks behind the first tiles.
function deepLine(seen, standing) {
  const minimum = Math.max(SCHLACHT.MIN, seen.length / 6);
  return [false, true].every(right => standing.filter(u => (u.x >= 72) === right).length >= minimum);
}

// Can riders leave the ford on this side and pass the end of the line?
function openEnd(seen, side) {
  const U = SCHLACHT.FELDHERR.FELD.UMRITT;
  const [x, z] = side < 0 ? U.west : U.ost, dx = 72 + side * U.aussen - x, dz = 83 - z;
  return seen.filter(u => {
    if (UNITS[u.u].rng || UNITS[u.u].mount) return false;
    const t = Math.max(0, Math.min(1, ((u.x - x) * dx + (u.z - z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(u.x - x - t * dx, u.z - z - t * dz) < U.frei;
  }).length < SCHLACHT.REST;
}

function formiereRollen(w, cmd) {
  const min = SCHLACHT.MIN;
  const free = w.units.filter(u => u.pl === 1 && u.mil && u.hp > 0 && !u.vb && !UNITS[u.u]?.engine && u.u !== 'lord');
  if (!free.length) return;
  if (!w.mission?.doktrin) initDoktrin(w);
  const d = w.mission?.doktrin?.[1];
  const rollen = d ? (d.rollen ||= {}) : null;

  const waldL = [], waldR = [];
  const flankeL = [], flankeR = [];
  const schuetzenL = [], schuetzenR = [];
  const reserve = [];
  const vornL = [], vornR = [];

  for (const u of free) {
    const def = UNITS[u.u];
    const right = u.x >= 72;
    if (Math.abs(u.x - 72) >= 22 && (u.u === 'ranger' || u.u === 'firebug' || u.u === 'javelin')) {
      (right ? waldR : waldL).push(u);
    } else if (def?.mount) {
      (right ? flankeR : flankeL).push(u);
    } else if (def?.rng) {
      (right ? schuetzenR : schuetzenL).push(u);
    } else if (u.z < 48 || u.u === 'banner' || u.u === 'medic') {
      reserve.push(u);
    } else {
      (right ? vornR : vornL).push(u);
    }
  }

  // Zu kleine Gruppen sinnvoll zusammenlegen, damit keine verwaisten Einheiten bleiben.
  if (waldL.length > 0 && waldL.length < min) {
    (schuetzenL.length ? schuetzenL : vornL).push(...waldL.splice(0));
  }
  if (waldR.length > 0 && waldR.length < min) {
    (schuetzenR.length ? schuetzenR : vornR).push(...waldR.splice(0));
  }
  if (flankeL.length > 0 && flankeL.length < min && flankeR.length > 0) {
    flankeR.push(...flankeL.splice(0));
  } else if (flankeR.length > 0 && flankeR.length < min && flankeL.length > 0) {
    flankeL.push(...flankeR.splice(0));
  }
  if (flankeL.length > 0 && flankeL.length < min) {
    vornL.push(...flankeL.splice(0));
  }
  if (flankeR.length > 0 && flankeR.length < min) {
    vornR.push(...flankeR.splice(0));
  }
  if (schuetzenL.length > 0 && schuetzenL.length < min && schuetzenR.length > 0) {
    schuetzenR.push(...schuetzenL.splice(0));
  } else if (schuetzenR.length > 0 && schuetzenR.length < min && schuetzenL.length > 0) {
    schuetzenL.push(...schuetzenR.splice(0));
  }
  if (schuetzenL.length > 0 && schuetzenL.length < min) {
    vornL.push(...schuetzenL.splice(0));
  }
  if (schuetzenR.length > 0 && schuetzenR.length < min) {
    vornR.push(...schuetzenR.splice(0));
  }
  if (reserve.length > 0 && reserve.length < min) {
    (vornL.length <= vornR.length ? vornL : vornR).push(...reserve.splice(0));
  }
  if (vornL.length > 0 && vornL.length < min && vornR.length > 0) {
    vornR.push(...vornL.splice(0));
  } else if (vornR.length > 0 && vornR.length < min && vornL.length > 0) {
    vornL.push(...vornR.splice(0));
  }

  const chunkBilden = (list, rolle, maxChunk = 40) => {
    if (!list.length) return;
    if (list.length <= maxChunk) {
      const r = cmd({ o: 'bilden', ids: list.map(u => u.id), yaw: 0 });
      if (r?.ok && r.vb && rollen) for (const id of r.vb) rollen[id] = rolle;
      return;
    }
    const sorted = list.slice().sort((a, b) => a.x - b.x || a.id - b.id);
    const nChunks = Math.ceil(sorted.length / maxChunk);
    const per = Math.ceil(sorted.length / nChunks);
    for (let i = 0; i < sorted.length; i += per) {
      const slice = sorted.slice(i, i + per);
      if (slice.length < min) continue;
      const r = cmd({ o: 'bilden', ids: slice.map(u => u.id), yaw: 0 });
      if (r?.ok && r.vb && rollen) for (const id of r.vb) rollen[id] = rolle;
    }
  };

  chunkBilden(waldL, 'wald', 20);
  chunkBilden(waldR, 'wald', 20);
  chunkBilden(flankeL, 'flankeL', 16);
  chunkBilden(flankeR, 'flankeR', 16);
  chunkBilden(schuetzenL, 'schuetzen', 18);
  chunkBilden(schuetzenR, 'schuetzen', 18);
  chunkBilden(reserve, 'reserve', 24);
  chunkBilden(vornL, 'vorn', 28);
  chunkBilden(vornR, 'vorn', 28);
}

// At Lodenried the north bank defends the ferry and attacks the south village.
// Existing company orders retain the chosen wing across save and load.
export function commandFieldArmy(w) {
  // Während der Pionier-Vorbereitung wartet die gegnerische Feld-KI ruhig ab.
  if (w.mission?.vorbereitung?.aktiv) return;
  const cmd = order => w.cmd({ t: 'verband', pl: 1, ...order });
  const lord = w.pl[1].lord;
  const partei = w.pl[1].partei;
  const bf = w.mission?.battlefield || 'ford';
  const mounted = lord === 'meinloh', crossbows = lord === 'richenza';
  const classic = !partei && CLASSIC_LORDS.has(lord) && CLASSIC_MAPS.has(bf);
  if (!w.vb.some(v => v.pl === 1)) {
    if (w.mission && !w.mission.plan) planen(w, cmd);
    if (!classic) {
      formiereRollen(w, cmd);
    } else {
      for (const right of [false, true]) {
        const ids = w.units.filter(u => u.pl === 1 && u.mil && u.hp > 0 && !u.vb && (u.x >= 72) === right).map(u => u.id);
        if (ids.length) cmd({ o: 'bilden', ids, yaw: 0 });
      }
    }
  }
  // The village guard shares its sightings but never marches with the army.
  const watch = w.mission?.plan?.g;
  const present = w.vb.filter(v => v.pl === 1 && v.ph !== 'flieht' && v.ph !== 'weicht');
  const army = present.filter(v => v.id !== watch);
  const foot = army.filter(v => v.g === 'fuss');
  const lead = Math.max(46, ...(foot.length ? foot : army).map(v => v.mz));
  const seen = sightings(w, present);
  function send(v, o, x, z, width, target = 0, yaw) {
    if (v.ph === 'gedraenge') return;
    if (v.zg === target && v.bef === o && v.ort && Math.hypot(v.ort[0] - x, v.ort[1] - z) < 3 &&
        (v.ziel || v.fd < v.rw || Math.hypot(v.mx - x, v.mz - z) < 4)) return;
    cmd({ o, vb: v.id, x, z, W: width, tg: target, yaw });
  }
  if (!classic) {
    if (!w.mission?.doktrin) initDoktrin(w);
    tickDoktrin(w);
    dorfwache(w, seen, send);
    if (planwechsel(w, army, seen, send)) return;
    return commandDoctrineArmy(w, 1, army, seen, send, mapInfoFromWorld(w));
  }
  if (w.pl[0]?.partei) {
    if (!w.mission?.doktrin) initDoktrin(w);
    tickDoktrin(w);
  }
  dorfwache(w, seen, send);
  if (planwechsel(w, army, seen, send)) return;
  if (bf === 'plain') return commandPlain(w, army, seen, send);
  // A regrouping firing line and its own screen can each wait for the other.
  // Stop the bows for one order interval so the foot can take the lead again.
  if (foot.every(v => v.ph === 'marsch' && v.fd > SCHLACHT.DREHEN && w.t - v.pt >= 120) &&
      foot.filter(v => v.st === 2).length > foot.length / 2) {
    const waiting = army.filter(v => v.g === 'schuetzen' && v.ph === 'marsch' && v.st === 2);
    if (waiting.length) return cmd({ o: 'halten', vb: waiting.map(v => v.id) });
  }
  // First the bows, then the assault. The volleys are the warning, the horn starts the attack.
  const plan = w.mission?.plan, { BESCHUSS, UMRITT } = SCHLACHT.FELDHERR.FELD;
  // Only against a line that stands and waits. Once it moves, he answers at once.
  const still = seen.filter(u => u.z >= 68 && !UNITS[u.u].rng && !UNITS[u.u].mount &&
    w.vb.some(v => v.id === u.vb && v.ph === 'steht'));
  const standing = still.length >= 2 * SCHLACHT.MIN;
  const wall = w.t < BESCHUSS.bis && standing && deepLine(seen, still);
  const shot = seen.filter(u => u.z >= 68 && UNITS[u.u].rng).length >= SCHLACHT.MIN || foot.some(v => w.t - v.bs < SCHLACHT.LOESEN);
  const screened = w.t < BESCHUSS.bis && screenedFord(w, seen, foot) || wall && shot;
  // No volleys once his foot is across. The riders keep out of the line in any case, bows or not.
  if (plan && screened && standing && lead < 68) plan.b ??= w.t;
  if (plan && (screened && standing || wall)) plan.w = 1;
  const opposed = plan?.b !== undefined, since = opposed ? w.t - plan.b : 0;
  if (opposed && !plan.h && (!standing || since >= BESCHUSS.dauer)) {
    plan.h = 1;
    if (foot.length) w.sfx('horn_attack', foot[0].mx, foot[0].mz);
  }
  const volleys = opposed && !plan.h;
  const incoming = screened || volleys;
  const engaged = foot.some(v => v.ph === 'gedraenge');
  for (const side of [-1, 1]) {
    const onWing = x => (x >= 72 ? 1 : -1) === side;
    const wing = army.filter(v => onWing(v.ort?.[0] ?? v.mx));
    const local = seen.filter(u => onWing(u.x));
    if (side > 0) wing.reverse(); // Formation IDs run from east to west on both banks.
    const nearFerry = (x, z) => Math.hypot(x - 72, z - 46) < 22;
    const raiders = local.filter(u => nearFerry(u.x, u.z));
    const home = raiders.length >= SCHLACHT.REST && centre(raiders);
    // Check the patrol already in contact before sending another company.
    const holding = home && wing.some(v => v.g === 'reiter' && v.ph === 'gedraenge' &&
      v.bef === 'sturm' && v.ort && nearFerry(...v.ort) && w.t - v.kt < SCHLACHT.KONTAKT &&
      v.n >= 2 * raiders.length && v.mo >= SCHLACHT.MORAL.weichen &&
      raiders.every(u => Math.hypot(u.x - v.mx, u.z - v.mz) < SCHLACHT.RUHE.gegner));
    const patrol = home && !holding && villagePatrol(wing, 86);
    const reinforce = home && !holding && (!patrol || patrol.n < 2 * raiders.length);
    const defenders = local.filter(u => u.z >= 68);
    const gap = seen.length >= SCHLACHT.MIN && defenders.length < Math.max(SCHLACHT.REST, seen.length / 6);
    const infantry = wing.filter(v => v.g === 'fuss');
    const front = Math.max(46, ...infantry.map(v => v.mz));
    const support = infantry.length ? Math.min(lead, front + 4) : lead;
    const reserve = infantry.find(v => v.ort?.[1] < 68) || infantry.at(-1);
    // Hadmar waits for his brother to open the crossing. An attack on
    // his own bank takes priority, and he never recalls a marching wing.
    const second = lord === 'zwiesel' && side > 0 && w.t < 420 && lead < 78 && !home;
    let waiting = second && !infantry.some(v => v.ort?.[1] >= 68);
    // Relieve an outnumbered vanguard if the east bank cannot muster a company.
    if (waiting && gap && defenders.length < SCHLACHT.MIN) {
      const exposed = foot.filter(v => v.mx < 72 && v.mz >= 68).reduce((n, v) => n + v.n, 0);
      if (exposed && seen.filter(u => u.x < 72 && u.z >= 68).length > exposed) waiting = false;
    }
    const archers = wing.filter(v => v.g === 'schuetzen');
    // Richenza covers her crossbows until they can fire from the river.
    const screen = crossbows && w.t < 420 && archers.length &&
      !archers.some(v => v.mz >= 60 || v.fd < v.rw) && !infantry.some(v => v.ort?.[1] >= 68);
    // Resume once half the firing lines are in range, or when the reserve goes in.
    const cover = incoming && !home && !waiting && !screen && front < 68 && (volleys && archers.length > 0 ||
      archers.filter(v => v.fd < v.rw - 1).length < archers.length / 2);
    // Riders never walk into a standing line. In the first assault they stay on
    // the bank as a reserve. In the next one they gather there in plain sight
    // until the foot has pinned the line, then ride around its open end.
    const barred = !mounted && plan?.w && defenders.filter(u => u.z < 92 && !UNITS[u.u].rng && !UNITS[u.u].mount &&
      Math.abs(u.x - 72 - side * 8) < UMRITT.breit).length >= SCHLACHT.MIN;
    // Around which end? Their own if it is open, else the other. With both shut they stay in reserve.
    const round = barred && (openEnd(seen, side) ? side : openEnd(seen, -side) ? -side : 0);
    // Do not leave an advancing vanguard to fight alone.
    const committed = mounted && wing.some(v => v.g === 'reiter' && v.mz >= front && v.ort?.[1] > 68);
    // Keep an entry lane open on each side for the second wave.
    infantry.forEach((v, i) => {
      if (reinforce && v === reserve && v.mz < 82) return send(v, 'vor', home.x, home.z, 6);
      if (second && !waiting && !incoming && front < 65) {
        // Start with the front company in each lane. An advanced reserve
        // can otherwise block the very company meant to lead it across.
        if (infantry.some((other, j) => j % 2 === i % 2 &&
          (other.mz > v.mz || other.mz === v.mz && j < i))) return;
      } else if (i >= 2 && w.t < 420 && front < 65) {
        // Spread the reserves along the bank. Step the middle file
        // forward to leave the mounted staging area clear.
        const x = 72 + side * (i - 1) * 6, z = i === 3 ? 63 : 55;
        // Order placement can round a target by a fraction of a tile.
        if (!v.ort || (v.bef === 'halten' && Math.hypot(v.ort[0] - x, v.ort[1] - z) < 0.5)) {
          return send(v, 'halten', x, z, 6);
        }
      }
      // Preserve the brothers' crossing lanes when other companies break or rally.
      const through = lord === 'zwiesel' && v.ort?.[1] >= 68;
      const lane = through ? v.ort[0] : 72 + side * (i % 2 ? 9 : 3);
      if (waiting || screen) return send(v, 'halten', lane, screen ? 66 : 59, 6);
      if (cover && !committed && v.fd > 7) {
        const bank = i < 2 ? 63 : 57;
        return send(v, v.z > bank + 1 ? 'zurueck' : 'halten', lane, bank, 6);
      }
      // Attack-move chases the nearest man. March through an open wing
      // instead of abandoning the ford for a scout or the other wing's fight.
      const crossing = v.bef === 'halten' && Math.abs(v.ort?.[1] - 87) < 0.1 && v.mz < 79 && v.fd > 8;
      const bypass = crossing || (v.mz < 98 && v.fd < SCHLACHT.SICHT && (gap || local.length < SCHLACHT.REST));
      send(v, bypass ? 'halten' : 'vor', lane, v.mz < 79 ? 87 : 126, 6);
    });
    // The archers shoot from both banks behind the pikes. Empty lanes
    // between files let the other companies move through the crossing.
    archers.forEach((v, i) => {
      if (v.bef === 'vor' && v.fd < v.rw - 1) return;
      // A broken company must not send the next one across the firing line.
      // Resolve the previous lane even if the ford displaced the destination.
      const outer = crossbows && v.ort ? Math.abs(v.ort[0] - 72) > (3 + 10) / 2 : i % 2 === 1;
      const x = 72 + side * (outer ? 10 : 3);
      const line = cover ? 65 : Math.max(crossbows ? 62 : 54, support - (crossbows ? 4 : 6));
      const z = line - Math.floor(i / 2) * 4;
      send(v, 'vor', x, foot.length && support < 114 ? Math.max(v.mz, z) : 123, 8);
    });
    // Keep a withdrawing company's place in the crossing order. Only
    // active riders receive commands or count towards the release sequence.
    const crossingOrder = w.vb.filter(v => v.pl === 1 && v.g === 'reiter' && onWing(v.ort?.[0] ?? v.mx));
    if (side > 0) crossingOrder.reverse();
    wing.filter(v => v.g === 'reiter').forEach((v, i) => {
      if (v === patrol) return send(v, 'sturm', home.x, home.z, 4);
      // Meinloh sends his vanguard first. Leave room for his other
      // companies to follow the infantry instead of blocking the ford.
      // Order placement can round a target by a fraction of a tile.
      const staged = !v.ort || v.ort[1] < 58 || (incoming && v.mz < 59);
      const blind = !mounted && plan?.w && lead < 68; // until the foot is close enough to show them the line again
      const holds = barred && round !== side || (barred && (!engaged || !plan.k) || blind) && w.t - plan.t < UMRITT.warten;
      if ((!mounted || i > 0) && foot.length && v.mz < 63 && (holds || support < 70 && w.t < 420 && staged)) {
        // After a failed assault they change sides behind their own foot, in plain sight.
        const bank = holds && plan.k && round || side;
        return send(v, 'halten', 72 + bank * 13, 57 - i * 6, 4);
      }
      // Meinloh uses a clear lane to reach unprotected bows before he
      // wheels out. A closing screen gives his infantry time to catch up.
      if (mounted && v.mz > front && v.mz < 74 && !v.st) {
        const lane = defenders.filter(u => u.z >= v.mz && Math.abs(u.x - v.mx) <= 6 &&
          Math.hypot(u.x - v.mx, u.z - v.mz) < SCHLACHT.SICHT);
        const bows = lane.filter(u => UNITS[u.u].rng);
        const guards = lane.filter(u => !UNITS[u.u].rng);
        if (bows.length >= SCHLACHT.MIN) {
          const distance = u => Math.hypot(u.x - v.mx, u.z - v.mz);
          const target = bows.reduce((a, b) => distance(a) <= distance(b) ? a : b);
          if (guards.filter(u => u.z <= target.z + 3).length < SCHLACHT.REST) {
            return send(v, 'sturm', target.x, target.z, 4, target.vb || target.id);
          }
        }
        if (infantry.length && v.mz > front + 4 && guards.length >= v.n && v.ort?.[1] > 74) {
          return send(v, 'halten', v.mx, v.mz, 4);
        }
      }
      if (v.mz < 74) {
        // The destination also selects the wing. Route extra companies
        // outside the first three lanes instead of across the centre.
        const slot = crossingOrder.indexOf(v);
        if (barred) return round === side ? send(v, 'halten', 72 + side * (UMRITT.aussen + slot * 5), 83, 4) :
          foot.length && v.fd > 7 ? send(v, 'halten', 72 + side * 13, 57 - i * 6, 4) : undefined;
        const lane = slot < 3 ? 8 - 3 * slot : 11 + 3 * (slot - 3);
        return send(v, 'halten', 72 + side * lane, 82, 4);
      }
      // Ride around a formed front before turning in on its archers.
      const outer = (!mounted && plan?.w ? UMRITT.aussen : 20) + i * 5;
      const turn = defenders.length >= SCHLACHT.MIN && v.mz < 89 && side * (v.mx - 72) < outer - 3;
      const bend = { x: 72 + side * outer, z: 83, turn };
      if (mounted && v.mz < 95 && wingCharge(w, v, seen, side, send, bend)) return;
      if (turn) return send(v, 'halten', bend.x, bend.z, 4);
      const bows = defenders.filter(u => UNITS[u.u].rng && Math.hypot(u.x - v.mx, u.z - v.mz) < (mounted ? 20 : 16));
      if ((mounted || v.mz >= 95 && !gap) && bows.length >= SCHLACHT.MIN && v.mz < 111) {
        const line = centre(bows);
        const distance = u => Math.hypot(u.x - line.x, u.z - line.z);
        const preferred = bows.reduce((a, b) => distance(a) <= distance(b) ? a : b);
        const target = mounted ? flankArchers(w, v, defenders, bows, preferred) : preferred;
        return send(v, 'sturm', target.x, target.z, 4, target.vb || target.id);
      }
      if (v.mz < 95) return send(v, 'halten', 72 + side * outer, 102, 4);
      if (gap && v.mz < 111) return send(v, 'halten', 72 + side * 13, 117, 4);
      send(v, 'sturm', 72 + side * 4, 127, 4);
    });
  }
}
