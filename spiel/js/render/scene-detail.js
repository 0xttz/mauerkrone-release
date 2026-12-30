import { attribute, varying, cameraProjectionMatrix, positionGeometry, positionView, normalWorldGeometry, normalView, dot, vec2, vec3, vec4, texture, float, smoothstep, mix, abs } from '../../lib/three.tsl.js';
import { U, noiseTex } from './atmos.js';
import { B, MARK } from './figures/gelenke.js';
import { CLS } from './figures/mesh.js';
import { LAGE } from './figures/stoffstapel.js';
import { lies } from './figures/netz.js';
import { ausStoff } from './figures/zuordnen.js';
import { refineSkin } from './portrait-skin.js';
import { makeFigureMaterial } from './figures/skin.js';
import { animateFace, bindFace, lipTrack, setFace } from './portrait-expression.js';
import { dialogueGaze } from './portrait-gaze.js';
import { gesture } from './portrait-hands.js';
import { portraitHeads } from './portrait-head.js';
import { combGuardBeard } from './guard-beard.js';
import { drapeVeil, smoothShoulders } from './portrait-shoulders.js';
import { mouthInterior } from './portrait-mouth.js';
import { blocking } from './portrait-acting.js';
import { closeDialogue, recordedLine } from './kanzlei-spiel.js';
import { fitDetails } from './kanzlei-hand.js';
import { paintFace, uncovered } from './kanzlei-haut.js';

const variants = new WeakMap();

// These keys also exist in the regular outfit packs. Keep them out of the global registry.
async function loadPortraits(signal, file, meshes) {
  const response = await fetch(new URL('../../assets/figuren/' + file, import.meta.url), { signal });
  if (signal.aborted || !response.ok) return;
  const stream = response.body.pipeThrough(new DecompressionStream('deflate-raw'));
  const data = await new Response(stream).arrayBuffer();
  if (!signal.aborted) for (const { name, stufen, anchors } of lies(data).netze) meshes.set(name, { ...stufen[0], anchors });
}

// Start during the existing fade. Do not retain decoded packs across scenes.
export function preparePortraits(firngau, scene) {
  const request = new AbortController(), meshes = new Map();
  const pack = { meshes, firngau, pendingFirngau: firngau, cancel() { request.abort(); meshes.clear(); } };
  // Either cast can still appear if the other pack is missing or interrupted.
  const load = file => loadPortraits(request.signal, file, meshes).catch(() => {});
  if (firngau && closeDialogue(scene)) load('kanzlei.mkf');
  if (firngau) load('firngau-portraits.mkf').finally(() => { pack.pendingFirngau = false; });
  load('portraits.mkf');
  return pack;
}

function portraits({ cancel, meshes }, pair) {
  let scene, line, cast;
  const gaze = dialogueGaze(), heads = portraitHeads();
  const groups = new Map(), deferred = new Set();
  return {
    cue(player, text, duration) {
      scene = player;
      cast = blocking(player);
      deferred.clear();
      const actor = player.redet && player.A.die(player.B.spricht)[0];
      const spk = player.game?.stimme?.speaker?.(player.B.who) ?? player.B.who;
      line = actor && { id: actor.id, start: player.redet[0], duration, track: lipTrack(text),
        key: spk + '|' + text, previous: player.game?.stimme?.an };
      if (line && cast && player.id === 'p01.auftakt' && !player.probe?.ersteProbe) {
        const baked = recordedLine(spk + '|' + text, text);
        if (baked) Object.assign(line, baked);
      }
    },
    outfit(view, base, id) {
      if (view.lod !== 0 && view.alt !== 0) return;
      const direction = cast?.get(id);
      const acting = direction?.(scene.bt / scene.dauer);
      const late = deferred.has(base.id);
      if (late && !acting) return;
      let mesh = late ? null : meshes.get(base.id);
      if (!mesh?.idx.length) {
        // While the curtain is closed the shot clock is still zero.
        // Once visible, keep the same model until the next cut.
        if (scene?.bt > 0) deferred.add(base.id);
        // Even with a late pack or on low detail, keep the performance and
        // the grip on the prop. Only the finer facial controls need anchors.
        if (!acting) return;
        if (!base.L) base.open();
        return { pose: heads.pose(view, id, scene, null, line, acting), prop: acting.prop,
          schnitt: base.schnitt, rang: base.rang, L: base.L };
      }
      if (!base.L) base.open();
      let group = groups.get(base);
      if (!group) {
        let close;
        if (closeDialogue(scene) && mesh.anchors) {
          const designs = pair.designs ??= new Map();
          close = designs.get(base.id);
          if (!close) {
            const map = paintFace(base.id);
            if (map) {
              close = portraitMaterial(makeFigureMaterial(view.tex, view.dyn, animateFace), true, map);
              designs.set(base.id, close);
            }
          }
          if (close) mesh = uncovered(mesh);
        }
        mesh = refineSkin(mesh);
        if (closeDialogue(scene)) mesh = fitDetails(mesh, base.id, meshes);
        group = view.grp('portrait:' + base.id, null, { spaet: true });
        const portrait = mouthInterior(mesh);
        const outfit = smoothShoulders(drapeVeil(ausStoff(portrait), base.id));
        combGuardBeard(outfit, base.id);
        group.netze([outfit]);
        // Keep the normal shadow budget. Each geometry owns its GPU buffers.
        const { f, u, idx } = base.L[0].wurfNetz;
        group.L[0].schatten({ f, u, idx });
        if (mesh.anchors) {
          const material = close ?? (pair.actor ??= portraitMaterial(makeFigureMaterial(view.tex, view.dyn, animateFace), true));
          bindFace(group.L[0], portrait, material, scene?.id === 'p01.auftakt' && !scene.probe?.ersteProbe);
        }
        groups.set(base, group);
      }
      const aim = acting || (mesh.anchors && gaze(view, id, mesh.anchors.eye, scene, line));
      if (mesh.anchors) setFace(group.L[0], id, scene, line, aim, acting ? acting.hands : gesture(view, id, scene, line), acting);
      return { pose: heads.pose(view, id, scene, aim, line, acting), prop: acting?.prop,
        schnitt: base.schnitt, rang: base.rang, L: [group.L[0], base.L[1], base.L[2], base.L[3]] };
    },
    dispose(view) {
      cancel();
      heads.dispose(view);
      for (const group of groups.values()) {
        const index = view.groups.indexOf(group);
        if (index >= 0) view.groups.splice(index, 1);
        group.L[0].weg();
      }
      groups.clear();
    },
  };
}

function portraitMaterial(base, animated = false, paint) {
  const mat = base.clone();
  mat.name = 'Scene portraits';

  // fskin carries normalized bytes. Use the bind pose so the flush follows head turns.
  const skin = attribute('fskin', 'vec4').mul(255).round();
  const head = skin.w.equal(CLS.SKIN).and(skin.x.equal(B.HEAD)).select(1, 0);
  // Keep the mask and coordinates in one slot to fit the WebGPU varying limit.
  let surface = vec4(positionGeometry, head);
  if (animated) {
    // Both eyes and lashes use the leather layer. Keep the whole insert in
    // color space so a lash root cannot interpolate with a head coordinate.
    const ray = attribute('eyeRay', 'vec3'), pigment = attribute('fcol', 'vec4').rgb;
    const insert = attribute('faux', 'vec4').x.mul(255).round().equal(LAGE.LEDER).and(skin.x.equal(B.HEAD));
    // Reserve the unused pattern byte on the oral insert. Keep it outside
    // the interpolated range of the iris, sclera and hidden glints.
    const mouth = attribute('faux', 'vec4').w.equal(1);
    const lash = paint ? attribute('faceDelta', 'vec4').y.greaterThan(0).select(-0.5, 0) : 0;
    const tag = ray.z.greaterThan(0).select(pigment.r.greaterThan(0.8).select(-2, -1), mouth.select(-3, lash));
    // The upper lid shades the corners more deeply than the center.
    const local = ray.xy.div(ray.z.max(0.001)).add(attribute('iGaze', 'vec4').xy);
    const arch = local.y.add(local.x.mul(local.x).mul(0.43));
    const underLid = smoothstep(-0.05, 0.32, arch);
    const color = pigment.mul(pigment).mul(mouth.select(1, underLid.mul(-0.58).add(1)));
    // Interpolate the optical axis across the eyeball. A small pupil
    // baked into the vertex colors can disappear between two rings.
    const iris = vec3(ray.xy.div(ray.z.max(0.001)), underLid);
    const inlay = paint ? tag.equal(-1).select(iris, color) : color;
    surface = insert.select(vec4(inlay, tag), surface);
    const gesture = attribute('iGaze', 'vec4');
    const bare = attribute('faux', 'vec4').x.mul(255).round().equal(LAGE.HAUT);
    const hand = bare.and(skin.x.equal(B.HAL).or(skin.x.equal(B.HAR)));
    const grip = skin.x.equal(B.HAL).select(gesture.z, gesture.w);
    surface = hand.select(vec4(positionGeometry, grip.add(1)), surface);
  }
  const p = varying(surface);
  const height = cameraProjectionMatrix.element(1).y.div(positionView.z.negate().max(0.01));
  const face = p.w.clamp(0, 1).mul(smoothstep(0.85, 2.0, height)).mul(smoothstep(0.78, MARK.chin, p.y));
  const cheek = float(1).sub(smoothstep(0.003, 0.026, abs(p.y.sub((MARK.eyes + MARK.mouth) / 2))));
  const blush = face.mul(cheek).mul(smoothstep(0.015, 0.045, p.z));
  // Sample the existing mipmapped texture at a finer scale than the baked complexion.
  const grain = texture(noiseTex, p.xy.add(p.z.mul(0.42)).mul(15)).g.sub(0.5).mul(face);
  mat.colorNode = base.colorNode.mul(vec3(0.13, -0.07, -0.045).mul(blush).add(grain.mul(0.18)).add(1));
  mat.normalNode = mix(base.normalNode, normalView, face.mul(0.82)).normalize();
  mat.roughnessNode = mix(base.roughnessNode, base.roughnessNode.mul(0.81).add(grain.mul(0.22)).clamp(0.47, 1), face);

  // Broad off-axis bounce + warm subsurface hint on cheeks/nose/ears. Retain key light and night falloff.
  const wrap = dot(normalView, vec3(0.52, 0.54, 0.66)).mul(0.7).add(0.3).clamp(0, 1);
  const fill = wrap.mul(wrap).mul(face).mul(base.aoNode).mul(mix(float(0.31), float(0.04), U.night));
  mat.emissiveNode = base.emissiveNode.add(base.colorNode.mul(vec3(1.04, 0.89, 0.80)).mul(fill));
  if (paint) {
    const coords = p.xy.sub(vec2(0, MARK.eyes)).mul(1 / 0.128).add(0.5);
    const mask = face.mul(smoothstep(0.04, 0.069, p.z));
    const dye = texture(paint, coords).rgb.mul(255 / 200).mul(vec3(0.94, 0.902, 0.9));
    const tone = mix(vec3(1), dye, mask);
    mat.colorNode = mat.colorNode.mul(tone);
    mat.emissiveNode = mat.emissiveNode.mul(tone).mul(mask.mul(-0.43).add(1));
  }
  if (animated) {
    // Drop the paired white decals. Let the curved surface reflect the
    // actual sky and key light, with a softer reflection over the sclera.
    const mouth = p.w.lessThan(-2.5);
    mat.maskNode = p.w.greaterThan(-1.5).or(mouth);
    const eye = mouth.select(0, smoothstep(0.8, 1, p.w.negate()));
    const radius = p.xy.length();
    const white = paint ? smoothstep(0.414, 0.478, radius) : smoothstep(0.09, 0.26, p.r);
    let pigment = p.rgb.mul(mix(float(1.5), float(0.7), white));
    if (paint) {
      const pupil = smoothstep(0.184, 0.236, radius);
      const rim = smoothstep(0.31, 0.422, radius).mul(-0.81).add(1);
      const iris = vec3(0.069, 0.083, 0.056).mul(rim).mul(p.y.mul(-1.25).add(1).max(0.25));
      const cornea = mix(vec3(0.005, 0.003, 0.002), iris, pupil);
      pigment = mix(cornea, vec3(0.345, 0.298, 0.255), white).mul(p.z.mul(-0.75).add(0.85));
    }
    // Soften the occlusion baked into the closed palm as fingers open.
    const open = p.w.sub(1).clamp(0, 1);
    mat.aoNode = mix(base.aoNode, float(1), open.mul(0.8));
    const skinLight = base.aoNode.oneMinus().mul(open).mul(0.7).add(1);
    mat.colorNode = mix(mat.colorNode.mul(skinLight), pigment, eye);
    mat.normalNode = mix(mat.normalNode, normalView, eye);
    mat.roughnessNode = mix(mat.roughnessNode, paint ? float(0.67) : mix(float(0.32), float(0.48), white), eye);
    if (paint) {
      // These strips share the leather layer with the eyes. Keep them matte.
      const lash = p.w.equal(-0.5);
      mat.roughnessNode = lash.select(1, mat.roughnessNode);
      mat.colorNode = lash.select(vec3(0.018, 0.007, 0.004), mat.colorNode);
      mat.normalNode = lash.select(vec3(0, 0, 1), mat.normalNode);
    }
    // A soft patch of sky reflected above the pupil, fading on the sclera.
    const offset = paint ? p.xy.sub(vec2(-0.124, 0.114)) : normalView.xy.sub(vec2(-0.105, 0.055));
    const distance = dot(offset, offset);
    const light = dot(normalWorldGeometry, U.sunDir).mul(0.5).add(0.5);
    const glint = smoothstep(0.0004, paint ? 0.015 : 0.016, distance).oneMinus().mul(paint ? 1.85 : 0.42);
    const sheen = smoothstep(0.01, 0.56, distance).oneMinus().mul(paint ? 0.022 : 0.042);
    const film = glint.add(sheen).mul(light.mul(0.65).add(0.35)).mul(base.aoNode)
      .mul(eye).mul(white.mul(-0.76).add(1));
    // Indirect warmth inside the lips follows the same night fade as the face.
    const bounce = p.rgb.mul(vec3(1, 0.79, 0.72)).mul(mix(float(0.16), float(0.012), U.night));
    mat.emissiveNode = mat.emissiveNode.add(mouth.select(bounce, U.skyHor.mul(film)));
  }
  return mat;
}

// FigureView shares the original material across views and uses its current mat for new meshes.
export function sceneDetail(figures, active, firngau = false, prepared, scene) {
  const current = figures.mat;
  let pair = variants.get(current);
  if (!pair) {
    if (!active) return;
    pair = { original: current, close: portraitMaterial(current) };
    variants.set(current, pair);
    variants.set(pair.close, pair);
  }
  const next = active ? pair.close : pair.original;
  if (current === next) return;
  if (active) {
    if (prepared && prepared.firngau !== firngau) {
      prepared.cancel();
      prepared = null;
    }
    figures.portraits = portraits(prepared ?? preparePortraits(firngau, scene), pair);
  } else {
    figures.portraits?.dispose(figures);
    figures.portraits = null;
  }
  figures.mat = next;
  for (const mesh of figures.root.children) if (mesh.material === current) mesh.material = next;
}
