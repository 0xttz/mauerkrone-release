const rest = [0, 0];
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const visible = actor => actor && !actor.under && !actor.inside && !actor.rm && !(actor.hp <= 0);

// A directed exchange has at most one reaction per actor and shot. A
// shivering speaker lifts their brows with their head. Otherwise favor
// the listener, or the actor beginning a reply in the reverse shot.
export function browCue(id, scene, line) {
  if (!line || scene?.zustand !== 'spielt' || scene.bt < line.start) return rest;
  const now = scene.bt, left = line.start + line.duration - now;
  if (left <= 0) return rest;
  const cast = scene.A, actor = cast.k.unit(id);
  if (!visible(actor) || actor.u !== 'szene') return rest;
  const other = actor.eyeTarget && cast.k.unit(actor.eyeTarget);
  const direct = visible(other) && other !== actor && other.eyeTarget === id &&
    !actor.B && !other.B && (actor.anim === 'idle' || actor.anim === 'talk' || actor.anim === 'frieren');
  let cue = line.brows?.get(id);
  if (!cue) {
    if (!direct || (line.id !== id && line.id !== other.id)) return rest;
    const previous = scene.L?.[scene.nr - 1]?.spricht;
    const prior = previous && cast.die(previous)[0]?.id;
    const cold = actor.anim === 'frieren', speaking = id === line.id;
    if (!cold && (other.anim === 'frieren' || (speaking ? other.id !== prior : id === prior))) return rest;
    const gain = cold ? 1.65 : speaking ? 1.22 : 0.85;
    cue = { start: now + (speaking ? 0.08 : 0.23), target: other.id, gain, end: Infinity };
    (line.brows ??= new Map()).set(id, cue);
  }
  if (!direct || other.id !== cue.target) cue.end = Math.min(now, cue.end);
  const t = now - cue.start;
  const gain = cue.gain * smooth(left / 0.4) * smooth(1 - (now - cue.end) / 0.26);
  if (!gain || t <= 0 || t >= 1.94) return rest;
  const crest = dt => gain * smooth(dt / 0.36) * smooth((1.88 - dt) / 1.12);
  const lead = crest(t), follow = crest(t - 0.052) * 0.69;
  return id % 2 ? [follow, lead] : [lead, follow];
}
