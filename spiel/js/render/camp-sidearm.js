import { B, J } from './figures/gelenke.js';
import { le } from './figures/body.js';
import { FigMesher } from './figures/mesh.js';
import { beltGrip, drawTime, dagger, IRON, STEEL } from './figures/props.js';
import { ausForm } from './figures/zuordnen.js';

// The middle of the archer's thrust holds the arrow bone at the right fist.
// Keep that grip through the recovery instead of nocking an arrow between cuts.
export function campThrust(u, m, time) {
  if (u.o?.k !== 'bld' || !u.o.sidearm || u.tg || u.path || (u.u !== 'archer' && u.u !== 'ranger')) return -1;
  if (m.an === 'slash') {
    if (m.cutOrder !== u.o || m.anT - m.cutAt > 12.5) m.drawAt = u.u === 'archer' ? m.anT : null;
    m.cutAt = m.anT;
    m.cutOrder = u.o;
  } else if (m.an !== 'idle' || m.cutOrder !== u.o) return -1;
  const t = (time - m.cutAt) / 10;
  if (t < 0 || t > 1.25) return -1;
  // Keep the last sheathed key until the first full knife key. Interpolating
  // across that boundary would draw a partial arrow in the base outfit.
  if (m.drawAt === m.cutAt && t < 0.3) return t < drawTime ? Math.min(t, drawTime - 0.01) : t;
  // Preserve contact at 0.3 s. Stop before the hand returns to the bowstring.
  return t < 0.3 ? 0.1 + t * (2 / 3) : Math.min(0.65, 0.3 + (t - 0.3) * 0.58);
}

function sheath(mesh, filled = false) {
  mesh.neu(() => mesh.on(B.PEL, m => {
    m.move(...beltGrip);
    m.box(0.022, -0.035, 0, 0.046, 0.025, 0.033, le('#50352a'));
    m.rotX(Math.PI);
    m.loft([[0.036, 0.015, 0.021], [0.151, 0.012, 0.016], [0.213, 0.009, 0.010]], { ...le('#644228'), n: 8, cap: 'b' });
    m.loft([[0.035, 0.017, 0.023], [0.042, 0.017, 0.023]], { ...IRON, n: 8 });
    if (filled) knifeGrip(m);
  }, true));
}

export function campBelt(view) {
  return view.campBelt ||= view.grp('camp:belt', mesh => sheath(mesh, true));
}

function knifeGrip(m) {
  dagger(m);
  m.loft([[-0.049, 0.008], [-0.045, 0.015], [-0.036, 0.014]], { ...IRON, n: 6, cap: 'tb' });
}

let knife, equipped;
function makeKnife(withSheath) {
  const mesh = new FigMesher(J);
  if (withSheath) sheath(mesh);
  mesh.on(B.WA, m => {
    m.rotX(-0.22);
    knifeGrip(m);
    m.loft([[0.031, 0.012, 0.016], [0.042, 0.008, 0.014]], { ...STEEL, n: 6 });
    m.loft([[0.041, 0.0065, 0.013], [0.16, 0.005, 0.009], [0.205, 0, 0]], { ...STEEL, c: [0.7, 0.72, 0.76], n: 4 });
  });
  const g = mesh.toGeometry();
  return ausForm({ f: g.attributes.position.data.array, u: g.attributes.fcol.data.array, idx: g.index.array });
}

// Leave every other archer's mesh intact, including simultaneous ranged shots.
function replaceArrow({ f, u, idx }, knife) {
  const offset = f.length / 8;
  const vertices = new Float32Array(f.length + knife.f.length);
  const skin = new Uint8Array(u.length + knife.u.length);
  const faces = new (offset + knife.f.length / 8 > 65535 ? Uint32Array : Uint16Array)(idx.length + knife.idx.length);
  vertices.set(f);
  vertices.set(knife.f, f.length);
  skin.set(u);
  skin.set(knife.u, u.length);
  let count = 0;
  for (let i = 0; i < idx.length; i += 3) {
    if (u[idx[i] * 12 + 4] === B.WA) continue;
    faces[count++] = idx[i];
    faces[count++] = idx[i + 1];
    faces[count++] = idx[i + 2];
  }
  for (const index of knife.idx) faces[count++] = offset + index;
  return { f: vertices, u: skin, idx: faces.subarray(0, count) };
}

export function campSidearm(view, base) {
  if (!base.L) base.open();
  const group = base.sidearm ||= view.grp('camp:' + base.id, null, { spaet: 1 });
  if (group.source !== base.L || group.fertig !== base.fertig) {
    group.source = base.L;
    group.rang = base.rang;
    const blade = base.id.startsWith('archer') ? (equipped ||= makeKnife(true)) : (knife ||= makeKnife(false));
    group.netze(base.L.slice(0, base.fertig + 1).map(stage => replaceArrow(stage.netz, blade)));
  }
  return group;
}
