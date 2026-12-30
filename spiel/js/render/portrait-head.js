import { B, J } from './figures/gelenke.js';
import { solveActing } from './portrait-acting.js';
import { DYN, JE_LAGE } from './figures/uebergang.js';
import { shoulderCue, settleShoulders } from './portrait-shoulders.js';

// Postmultiply the existing head basis by a small local pitch. Preserve
// the neck joint in world space, including during a blended gesture.
function raiseHead(pose, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), joint = J[B.HEAD];
  for (let i = 12 * B.HEAD; i < 12 * (B.HEAD + 1); i += 4) {
    const y = pose[i + 1], z = pose[i + 2];
    pose[i + 1] = y * c - z * s;
    pose[i + 2] = y * s + z * c;
    pose[i + 3] += joint[1] * (y - pose[i + 1]) + joint[2] * (z - pose[i + 2]);
  }
}

// Reserve a display-only pose for a chin lift or a shoulder response.
// Never feed it back into the animator or the eye contact calculation.
export function portraitHeads() {
  const rows = new Map();
  let copy;
  function dispose(view) {
    for (const actor of rows.values()) view.tafel.gib(actor.row);
    rows.clear();
  }
  function pose(view, id, scene, gaze, line, acting) {
    if (!scene) return;
    if (copy !== scene.A) { dispose(view); copy = scene.A; }
    const lift = gaze?.lift || 0, cue = !acting && shoulderCue(scene, line, id);
    let actor = rows.get(id);
    if (!actor && !lift && !cue && !acting) return;
    const slot = view.slot.get(id);
    if (slot === undefined || view.mem.seen[slot] !== view.tick) return;
    if (!actor) {
      const row = view.tafel.nimm();
      if (row < 0) return;
      actor = { row, angle: 0, rise: 0, lead: 0, time: scene.s, tick: view.tick };
      rows.set(id, actor);
    }
    if (acting) {
      solveActing(acting, view.tafel.haltung(actor.row));
      view.tafel.lagen.add(Math.floor(actor.row / JE_LAGE));
      return DYN + actor.row;
    }
    // A cut resets the pose. A lost partner or gesture change in the
    // same shot smoothly relaxes it, even when the actor stops speaking.
    if (actor.tick < view.tick - 1) {
      actor.angle = actor.rise = actor.lead = 0;
      actor.height = undefined;
      actor.time = scene.s;
    }
    const dt = Math.min(0.08, Math.max(0, scene.s - actor.time));
    actor.angle += (lift - actor.angle) * (1 - Math.exp(-9 * dt));
    const ease = 1 - Math.exp(-13 * dt);
    actor.rise += ((cue?.rise || 0) - actor.rise) * ease;
    actor.lead += ((cue?.lead || 0) - actor.lead) * ease;
    actor.time = scene.s;
    actor.tick = view.tick;
    const active = cue || actor.rise > 0.0005 || actor.lead > 0.0005;
    if (!lift && actor.angle < 0.0005 && !active) {
      rows.delete(id);
      view.tafel.gib(actor.row);
      return;
    }
    const w = view.weiche, k = slot * 2, display = view.tafel.haltung(actor.row);
    if (w.T[k]?.P) display.set(w.T[k].P);
    else w.hole(w.la[k], w.lb[k], w.lm[k], display);
    if (actor.angle) raiseHead(display, actor.angle);
    if (active) settleShoulders(display, actor);
    view.tafel.lagen.add(Math.floor(actor.row / JE_LAGE));
    return DYN + actor.row;
  }
  return { pose, dispose };
}
