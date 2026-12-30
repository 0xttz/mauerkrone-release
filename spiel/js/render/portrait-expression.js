import { BufferAttribute, InstancedInterleavedBuffer, InterleavedBufferAttribute, DynamicDrawUsage } from '../../lib/three.webgpu.js';
import { attribute, vec3, vec4, mix, smoothstep } from '../../lib/three.tsl.js';
import { hash2 } from '../core/rng.js';
import { B } from './figures/gelenke.js';
import { LAGE } from './figures/stoffstapel.js';
import { STOFF } from './figures/stoffe.js';
import { bindHands, FINGER_ARC } from './portrait-hands.js';
import { browCue } from './portrait-brow.js';
import { lipBand } from './portrait-mouth.js';
import { speechPose } from './portrait-speech.js';
export { lipTrack } from './portrait-speech.js';

function ease(x) {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
}

// Keep each blink inside its own window so seeking, pausing and cuts need no state.
export function blink(id, time) {
  const period = 3.45 + 1.25 * hash2(id, -1, 1);
  const phase = time + period * hash2(id, -1, 2);
  const cycle = Math.floor(phase / period);
  const t = phase - period * (cycle + 0.15 + 0.56 * hash2(id, cycle));
  if (t <= 0 || t >= 0.64) return 0;
  // Hold contact for at least one frame at 30 Hz, then lift more slowly.
  const pulse = dt => ease(dt / 0.064) * (1 - ease((dt - 0.104) / 0.13));
  if (t < 0.27) return pulse(t / (0.88 + 0.24 * hash2(id, cycle, 1)));
  if (hash2(id, cycle, 2) >= 0.13) return 0;
  const delay = 0.31 + 0.1 * hash2(id, cycle, 3);
  return (0.62 + 0.24 * hash2(id, cycle, 4)) * pulse((t - delay) * 1.2);
}

const lidDepth = 0.00035;

// A single bind-pose displacement field per costume. Restrict changes to the
// front of the head, keeping the coif, nose and neck stationary.
function faceDeltas({ f, u, anchors, painted }, band) {
  const { eye, radius, mouth, width } = anchors;
  const lashes = [[], []];
  const eyes = new Float32Array(3 * f.length / 8);
  const delta = new Float32Array(f.length / 2), lift = new Float32Array(f.length / 8);
  for (let i = 0, k = 0, j = 0; i < f.length; i += 8, k += 12, j += 4) {
    if (u[k + 4] !== B.HEAD) continue;
    const material = u[k + 8], skin = material === STOFF.HAUT, inset = material === STOFF.LEDER;
    if (!skin && !inset && material !== STOFF.HAAR) continue;
    const x = Math.abs(f[i]), y = f[i + 1], z = f[i + 2];
    const dx = (x - eye[0]) / radius, dy = (y - eye[1]) / radius;
    if (skin && dy > 0.63 && dy < 2.45 && z > eye[2] - 0.001) {
      const brow = ease((dy - 0.63) / 0.32) * ease((2.45 - dy) / 1.1) * ease((1.66 - Math.abs(dx)) / 0.89);
      lift[j / 4] = brow * (f[i] > 0 ? 0.00185 : 0.0014);
    }
    if ((inset || skin) && Math.abs(dx) < 1.55 && Math.abs(dy) < 1.1 && z > eye[2] - 0.001) {
      // The upper lid travels further. Sink the painted iris and its glint behind the seam.
      const influence = inset ? 1 : ease((1.42 - Math.abs(dx)) / 0.65) * ease((0.63 - Math.abs(dy)) / 0.29);
      const overlap = skin ? Math.sign(dy) * 0.00085 : 0;
      // Both rows of the lash strip have their own tiny UVs. Some roots
      // sit below the eye center or inside the corneal radius.
      const lash = inset && u[k] < 32 && f[i + 7] >= 0 && f[i + 7] < 0.003;
      // Only the lids and lashes trace the curved seam. A curved cornea
      // still presents a sliver of iris when viewed along the closed lid.
      const curve = inset && !lash ? -0.14 : -0.14 + 0.12 * dx * dx;
      delta[j] = ((curve - dy) * radius - overlap) * influence;
      delta[j + 1] = (inset && !lash ? -0.00195 : lidDepth) * influence;
      // Rotate the front of the eyeball and its glint around the baked
      // center. Taper into the hidden rim and keep both lash rows fixed.
      const depth = z - eye[2];
      if (inset && !lash && Math.hypot(dx, dy, depth / radius) < 1.055) {
        const weight = ease((depth / radius - 0.18) / 0.60), at = 3 * j / 4;
        eyes[at] = Math.sign(f[i]) * (x - eye[0]) * weight;
        eyes[at + 1] = (y - eye[1]) * weight;
        eyes[at + 2] = depth * weight;
      }
      if (lash) lashes[Number(f[i] > 0)].push(j);
    }
    const h = y - mouth[1], w = x / width;
    if (h > 0.007 || h < -0.075 || w > 3.4 || z < mouth[2] - 0.045) continue;
    // The beard hangs from the jaw beyond the skin's fade into the neck.
    // Keep the sideburns anchored and the moustache on the upper lip.
    const falloff = material === STOFF.HAAR ? ease((h + 0.075) / 0.016) : ease((h + 0.049) / 0.024);
    const lip = ease((1.26 - w) / 0.94) * ease((0.007 - Math.abs(h)) / 0.0045);
    // On a portrait with a painted lip line, the upward-facing rim
    // of the lower lip lies just above the band. It belongs to the jaw.
    const lowerLip = band && skin && w < 0.9 && h < 0 && f[i + 4] > 0.15 && z < mouth[2] - 0.0015;
    const seam = band && (!skin || w >= 1.26) ? 0.00095 + w * w * 0.001 :
      lowerLip ? -0.00085 : w * w * 0.0006;
    // A few upper-lip vertices dip below the seam. Their downward-facing
    // underside must not be pulled into the opening by the lower jaw.
    const upperLip = skin && h > -0.0013 && w < 0.85 && (f[i + 4] < -0.75 ||
      (f[i + 5] < -0.5 && f[i + 4] < 0 && z < mouth[2] - 0.004));
    // Beyond the lip corners the cheek stretches across the jaw line.
    // Spread the narrow lip hinge through the skin, leaving the seam intact.
    const cheek = skin ? ease((w - 1.26) / 0.46) * ease((2.75 - w) / 0.65) : 0;
    const drop = ease((0.007 * cheek - h - seam) / (0.00085 + 0.013 * cheek));
    const jaw = upperLip ? 0 : drop * falloff
      * ease((3.4 - w) / 2.8) * ease((z - mouth[2] + 0.045) / 0.031);
    const corner = ease((w - 0.34) / 0.73) * ease((h + 0.014) / 0.007);
    delta[j + 2] = 0.00065 * lip - jaw * (0.0033 + 0.0023 * lip) * (1 - 0.78 * corner);
    delta[j + 3] = lip;
  }
  // Lash strips vary in width between faces. Bring both UV rows of
  // each lash strip to the crease and taper them at the actual corners.
  for (const row of lashes) {
    if (!row.length) continue;
    const x = row.map(j => f[2 * j]);
    const lo = Math.min(...x), width = Math.max(...x) - lo;
    for (const j of row) {
      const t = width ? (f[2 * j] - lo) / width : 0.5;
      const taper = ease(Math.min(t, 1 - t) / 0.37);
      const upper = f[2 * j + 7] > 0.001;
      if (painted) {
        // A little more overlap on the four close portraits. Otherwise
        // the upturned rim of the lower lid catches a line of sunlight.
        delta[j] += -0.00038 + (upper ? 0.001 : -0.00028) * taper;
        delta[j + 1] = lidDepth + 0.00138 * taper;
      } else {
        delta[j] += -0.00034 + (upper ? 0.00058 : -0.00014) * taper;
        delta[j + 1] = lidDepth + 0.00043 * taper;
      }
    }
  }
  return { delta, lift, eyes };
}

export function animateFace(p, n) {
  const bone = attribute('fskin', 'vec4').x.mul(255).round();
  const hand = bone.equal(B.HAL).or(bone.equal(B.HAR));
  const detail = attribute('faceDelta', 'vec4');
  const d = hand.select(vec4(0), detail), a = attribute('iFace', 'vec4');
  const rounded = d.w.mul(a.z), jaw = d.z.mul(a.y);
  const spread = d.w.mul(a.y).mul(0.078).sub(rounded.mul(0.21));
  const sides = attribute('iBrow', 'vec4'), cue = p.x.greaterThan(0).select(sides.x, sides.y);
  // Keep the lip closure and the speech track intact. Move both rims
  // together at the corners, fading out before the chin and nostrils.
  const corner = smoothstep(0.004, 0.014, p.x.abs()).mul(smoothstep(0, 0.27, d.w))
    .mul(p.x.greaterThan(0).select(sides.z, sides.w)).mul(0.0024);
  const inner = smoothstep(0.011, 0.027, p.x.abs()).oneMinus();
  const expression = attribute('faceLift', 'float').mul(a.w.add(inner.mul(cue)));
  // Only lid skin and lash strips have a positive depth delta. A blink
  // always wins, even at the crest of a reaction.
  const upper = d.y.greaterThan(0).select(d.x.negate().clamp(0, 0.005), 0);
  const reaction = upper.mul(cue).mul(a.x.oneMinus()).mul(0.11);
  const eye = attribute('eyeRay', 'vec3'), aim = attribute('iGaze', 'vec4');
  // Move both lids with the iris. Cap the thicker lash strip at the same
  // weight as the lid margin. The gaze already fades to zero on a blink.
  const margin = d.y.div(lidDepth).clamp(0, 1);
  const follow = aim.y.mul(0.0036).add(aim.y.max(0).mul(0.0018));
  const lid = reaction.add(margin.mul(margin.negate().add(2)).mul(follow));
  // Minimal rotation from local +Z to the gaze vector, applied before skinning.
  const along = eye.x.mul(aim.x).add(eye.y.mul(aim.y));
  const depth = aim.x.mul(aim.x).add(aim.y.mul(aim.y)).oneMinus().sqrt();
  const across = eye.z.sub(along.div(depth.add(1)));
  const rotation = vec3(across.mul(aim.x), across.mul(aim.y), eye.z.mul(depth.sub(1)).sub(along));
  // Eye and hand vertices are disjoint. Share their local displacement
  // buffer so the portrait stays within WebGPU's eight input buffers.
  const grip = bone.equal(B.HAL).select(aim.z, aim.w);
  // Curl around the knuckles instead of cutting through the palm.
  // A mirrored arc keeps the baked grip and the open pose exact.
  const arc = grip.mul(grip.oneMinus()).mul(bone.equal(B.HAL).select(FINGER_ARC, -FINGER_ARC));
  const fingers = eye.mul(grip).add(vec3(eye.y, eye.x.negate(), 0).mul(arc));
  const motion = bone.equal(B.HEAD).select(rotation, fingers);
  // Rotate the corneal normal with the surface. Skinning normalizes it
  // after the bone transform, so the existing eye ray is sufficient.
  const cornea = bone.equal(B.HEAD).and(eye.z.greaterThan(0));
  // As the lids meet, the exposed surface follows the eye's arc. Keeping
  // the open socket normals here lights the stretched rim like a spike.
  const lidSkin = bone.equal(B.HEAD).and(attribute('faux', 'vec4').x.equal(LAGE.HAUT));
  const closed = vec3(n.x.mul(0.12).add(p.x.mul(12)), d.x.mul(-8), 1);
  const surface = mix(n, closed, lidSkin.select(smoothstep(0, 0.42, margin).mul(a.x), 0));
  const normal = cornea.select(eye.add(rotation).mul(128), mix(surface, detail.xyz, hand.select(grip.mul(detail.w), 0)));
  const position = p.add(motion).add(vec3(p.x.mul(spread), d.x.mul(a.x).add(jaw).add(expression).add(lid).add(corner),
    d.y.mul(a.x).add(jaw.mul(0.16)).add(rounded.mul(0.00125))));
  return { position, normal };
}

export function bindFace(level, mesh, material, closeUp = false) {
  // Extend the dark strip behind the lips inside the cheeks. At its baked
  // width even a resting mouth can reveal the background at the corners.
  const { mouth, width } = mesh.anchors;
  const { f, u } = level.netz;
  let band = null;
  for (let i = 0, k = 0; i < f.length; i += 8, k += 12) {
    if (mesh.u[k + 4] !== B.HEAD || Math.abs(f[i]) > width || f[i + 2] < mouth[2] - 0.016) continue;
    const h = f[i + 1] - mouth[1];
    if (lipBand(mesh, i, k)) {
      band ??= new Uint8Array(f.length / 8);
      band[i / 8] = 1;
    }
    if (mesh.u[k + 8] !== STOFF.LEDER || Math.abs(Math.abs(h) - 0.0045) > 0.0001) continue;
    f[i] *= 2.15;
    f[i + 1] = mouth[1] + Math.sign(h) * 0.0065;
    // Packed center vertices can decode a fraction off the midline.
    const side = Math.abs(f[i]) > width;
    f[i + 2] -= side ? 0.0105 : 0.0026;
    const lower = !side && h < 0;
    u[k] = lower ? 105 : 51; u[k + 1] = lower ? 51 : 23; u[k + 2] = lower ? 47 : 21;
    u[k + 3] = lower ? 166 : 89;
  }
  if (band) {
    // The paint is a separate sheet with two rings of vertices around
    // the dark seam. Follow its triangles to avoid touching real skin
    // of a similar color at the mouth corners.
    const { idx } = mesh;
    for (let ring = 1; ring <= 2; ring++) for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (band[a] !== ring && band[b] !== ring && band[c] !== ring) continue;
      band[a] ||= ring + 1; band[b] ||= ring + 1; band[c] ||= ring + 1;
    }
  }
  if (band) for (let i = 0, k = 0; i < f.length; i += 8, k += 12) {
    if (mesh.u[k + 4] !== B.HEAD || mesh.u[k + 8] !== STOFF.HAUT) continue;
    const w = Math.abs(f[i]) / width, y = f[i + 1] - mouth[1];
    if (w > 1.35 || Math.abs(y) > 0.007 || f[i + 2] < mouth[2] - 0.016) continue;
    // The lip line is a separate painted sheet. Its rim otherwise stretches
    // over the opening like a second lip. Seat the whole strip inside.
    if (band[i / 8]) {
      f[i + 2] -= 0.012;
      u[k] *= 0.54; u[k + 1] *= 0.56; u[k + 2] *= 0.56;
      u[k + 3] = 84;
      continue;
    }
    // The paint left a baked shadow on the newly exposed lower lip.
    // Restore light only on the outward slope, rolling the sharp rim
    // slightly forward to soften its highlight in profile.
    const z = f[i + 2] - mouth[2];
    if (y < 0.0005 && y > -0.0069 && z > -0.014 && z < -0.0013 && w < 1.12) {
      const nx = f[i + 3], ny = f[i + 4], nz = f[i + 5];
      const outside = ease((nz - 0.04) / 0.62) * ease((0.93 - w) / 0.33) *
        ease((y + 0.007) / 0.003) * ease((-y - 0.00045) / 0.00175) * ease((z + 0.010) / 0.004);
      u[k + 3] += Math.max(0, 217 - u[k + 3]) * outside;
      const rim = 0.37 * ease((ny - 0.1) / 0.3) * ease((1.12 - w) / 0.27) * ease((y + 0.0069) / 0.0032) *
        ease((0.0005 - y) / 0.0006) * ease((z + 0.014) / 0.003) * ease((-0.0013 - z) / 0.001);
      const a = nx * (1 - 0.5 * rim), b = ny * (1 - rim) + 0.05 * rim, c = nz * (1 - rim) + 0.95 * rim;
      const length = Math.hypot(a, b, c);
      f[i + 3] = a / length; f[i + 4] = b / length; f[i + 5] = c / length;
    }
    const h = Math.abs(y + 0.00165);
    if (w <= 0.6 || h >= 0.003 || u[k] < 110) continue;
    const fold = ease((w - 0.6) / 0.3) * ease((1.35 - w) / 0.2) *
      ease((0.003 - h) / 0.002) * ease((mouth[2] - f[i + 2] - 0.004) / 0.004);
    u[k] *= 1 - 0.42 * fold;
    u[k + 1] *= 1 - 0.6 * fold;
    u[k + 2] *= 1 - 0.6 * fold;
  }
  const { delta, lift, eyes } = faceDeltas(mesh, !!band);
  // In der Morgensonne verschwimmen Pupille und Iris. Den dunklen
  // Saum mit dem Auge drehen, das Glanzlicht bleibt beim Himmelslicht.
  if (closeUp) for (let j = 0, k = 0; j < eyes.length; j += 3, k += 12) {
    if (eyes[j + 2] <= 0 || u[k] >= 205) continue;
    const r = Math.hypot(eyes[j], eyes[j + 1]) / eyes[j + 2];
    if (r >= 0.63) continue;
    const pupil = 0.43 + 0.48 * ease((r - 0.155) / 0.112);
    const rim = 1 - 0.28 * ease((r - 0.26) / 0.119);
    const light = pupil * rim + (1 - pupil * rim) * ease((r - 0.43) / 0.2);
    for (let c = 0; c < 3; c++) u[k + c] *= light;
  }
  if (mesh.mouthDelta) delta.set(mesh.mouthDelta, delta.length - mesh.mouthDelta.length);
  if (mesh.fingers) {
    const { start, motion, normals } = mesh.fingers;
    eyes.set(motion, start * 3);
    delta.set(normals, start * 4);
    level.hasHands = true;
  }
  level.geo.setAttribute('faceDelta', new BufferAttribute(delta, 4));
  level.geo.setAttribute('faceLift', new BufferAttribute(lift, 1));
  level.geo.setAttribute('eyeRay', new BufferAttribute(eyes, 3));
  level.mesh.material = material;
}

// Share one instance buffer to stay within WebGPU's eight input buffers.
function channels(level) {
  const geo = level.geo;
  let buffer = geo.getAttribute('iFace')?.data;
  if (!buffer || buffer.count <= level.n) {
    const data = new Float32Array((buffer ? buffer.count * 2 : level.cap) * 12);
    if (buffer) data.set(buffer.array);
    buffer = new InstancedInterleavedBuffer(data, 12).setUsage(DynamicDrawUsage);
    geo.setAttribute('iFace', new InterleavedBufferAttribute(buffer, 4, 0));
    geo.setAttribute('iGaze', new InterleavedBufferAttribute(buffer, 4, 4));
    geo.setAttribute('iBrow', new InterleavedBufferAttribute(buffer, 4, 8));
  }
  buffer.needsUpdate = true;
  return geo;
}

export function setFace(level, id, scene, line, gaze, hands, acting) {
  const lid = acting?.lid ?? (scene ? blink(id, scene.s) : 0);
  const [jaw, round, accent = 0] = line && line.id === id ? speechPose(scene, line) : [0, 0];
  const geo = channels(level);
  geo.getAttribute('iFace').setXYZW(level.n, lid, jaw, round, accent);
  geo.getAttribute('iBrow').setXYZW(level.n, ...(acting?.brow ?? browCue(id, scene, line)), ...(acting?.corners ?? [0, 0]));
  const x = gaze ? gaze.x * (1 - lid) : 0, y = gaze ? gaze.y * (1 - lid) : 0;
  if (hands && !level.hasHands) bindHands(level, acting?.openPalm);
  // Pack both hands with gaze to stay within the WebGL2 attribute limit.
  geo.getAttribute('iGaze').setXYZW(level.n, x, y, hands?.[0] || 0, hands?.[1] || 0);
}
