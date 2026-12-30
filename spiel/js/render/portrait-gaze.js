import { B, MARK, NB } from './figures/gelenke.js';

const neutralEye = [0, MARK.eyes, 0.076];
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// Read the same blended head transform as the figure shader. A dialogue
// partner may still be one frame behind when drawn later in this pass.
function head(view, id, eye, scratch, target) {
  const slot = view.slot.get(id);
  if (slot === undefined || view.mem.seen[slot] < view.tick - 1) return;
  const w = view.weiche, k = slot * 2, h = B.HEAD * 12;
  const p = w.T[k]?.P || w.hole(w.la[k], w.lb[k], w.lm[k], scratch);
  const c = Math.cos(w.lw[k]), s = Math.sin(w.lw[k]), size = w.lg[k];
  const mid = i => size * (p[i + 1] * eye[1] + p[i + 2] * eye[2] + p[i + 3]);
  const x = mid(h), z = mid(h + 8);
  const X = w.lx[k] + x * c + z * s, Y = w.ly[k] + mid(h + 4), Z = w.lz[k] + z * c - x * s;
  if (!target) return [X, Y, Z];

  const dx = target[0] - X, dy = target[1] - Y, dz = target[2] - Z;
  const across = dx * c - dz * s, along = dx * s + dz * c;
  const local = i => p[i] * across + p[i + 4] * dy + p[i + 8] * along;
  return [local(h), local(h + 1), local(h + 2)];
}

// Two listeners may explicitly look at one another while a third person speaks.
// Never infer a partner from proximity or redirect a glance at scenery.
function sharedLook(scene, source, target, speaker) {
  const shot = scene.B?.sieht;
  if (!shot || target.B || target.eyeTarget !== source.id) return false;
  return [source, target, scene.A.k.unit(speaker)].every(actor =>
    actor && !actor.under && shot.some(name => scene.A.die(name).includes(actor)));
}

export function dialogueGaze() {
  const cast = new Map(), scratch = new Float32Array(NB * 12);
  let copy;
  return (view, id, eye, scene, line) => {
    if (!scene || scene.zustand !== 'spielt') return;
    if (scene.A !== copy) { cast.clear(); copy = scene.A; }
    let actor = cast.get(id);
    if (!actor) { actor = { eye, time: -1, x: 0, y: 0 }; cast.set(id, actor); }
    const source = copy.k.unit(id), target = source?.eyeTarget && copy.k.unit(source.eyeTarget);
    if (!line || !target || target === source || source.under || source.B || source.inside || source.rm || source.hp <= 0 ||
        target.under || target.inside || target.rm || target.hp <= 0 ||
        (line.id !== id && line.id !== target.id && !sharedLook(scene, source, target, line.id))) {
      actor.x = actor.y = 0;
      // Start a new glance from rest over the next frames, even mid-line.
      actor.time = scene.s;
      return;
    }
    const other = head(view, target.id, cast.get(target.id)?.eye || neutralEye, scratch);
    if (!other) return;
    const direction = head(view, id, eye, scratch, other);
    if (!direction) return;
    const [x, y, z] = direction;
    const distance = Math.hypot(x, y, z);
    if (distance < 0.24 || distance > 5.5) return;

    // Pick up a voice a little later than the speaker. Briefly release
    // contact within a long line, preserving the original head movement.
    const speaking = line.id === id;
    const t = scene.bt - line.start, beat = (t + (id % 5) * 0.21) % 3.5;
    const release = smooth((beat - 2.03) / 0.18) * smooth((2.69 - beat) / 0.32);
    const focus = smooth((t + (speaking ? 0.12 : -0.035)) / 0.2) * smooth((line.duration - t) / 0.35);
    const gain = focus * (0.93 - release * (speaking ? 0.52 : 0.32)) * smooth((z / distance - 0.53) / 0.31);
    // Lift the chin in bent poses without disturbing the arms or tool.
    actor.lift = 0;
    const sweeping = source.anim === 'sweep' && line.id === target.id;
    if (source.u === 'szene' && (source.anim === 'frieren' || sweeping) && !source.carry && !target.B &&
        (!scene.B?.sieht || scene.B.sieht.some(name => copy.die(name).includes(target)))) {
      const rise = Math.asin(Math.min(1, y / distance)) - 0.22;
      actor.lift = Math.max(0, Math.min(0.155, rise)) * gain;
    }
    const sx = Math.max(-0.27, Math.min(0.27, x / distance)) * gain;
    const sy = Math.max(-0.24, Math.min(0.2, y / distance)) * gain;
    const blend = 1 - Math.exp(-26 * Math.max(0, scene.s - actor.time));
    actor.x += (sx - actor.x) * blend;
    actor.y += (sy - actor.y) * blend;
    actor.time = scene.s;
    return actor;
  };
}
