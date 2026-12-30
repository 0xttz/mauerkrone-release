// Kontaktschatten unter den Füßen: ein weicher dunkler Fleck je Figur, ein Zeichenaufruf für alle. Aus der Spielkamera ist die Schattenkarte am Fuß zu grob und die Leute schweben, hier bekommen sie Boden.
//   const F = new Fussschatten(root); F.n = 0 zu Beginn des Bildes, F.lege(x, y, z, yaw, breit, lang, deckung) je Figur, F.fertig() am Ende
import * as THREE from '../../../lib/three.webgpu.js';
import { attribute, varying, positionGeometry, positionView, vec2, vec3, float, smoothstep, length, sin, cos } from '../../../lib/three.tsl.js';
import { U } from '../atmos.js';
import { pull } from '../fx.js';

const KEEP = () => {}, f = Math.fround;

export class Fussschatten {
  constructor(root) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; this.n = 0; this.prevN = -1; this.dirty = true; this.bereich = { start: 0, count: 0 }; this.wachse(256);
    const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), q = positionGeometry, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), c = cos(A.w), s = sin(A.w), x = q.x.mul(B.x), z = q.z.mul(B.y);
    m.positionNode = vec3(x.mul(c).add(z.mul(s)), 0.02, z.mul(c).sub(x.mul(s))).add(A.xyz); m.vertexNode = pull(positionView, 0.16); m.colorNode = vec3(0.012, 0.012, 0.016);
    // Nah zeichnet die Schattenkarte den Fuß selbst, dort bleibt nur ein Hauch. Nachts liegt ohnehin alles im Dunkeln
    const p = varying(vec2(q.x, q.z)), fern = varying(smoothstep(12, 42, positionView.z.negate()).mul(0.40).add(0.16).mul(B.z)); m.opacityNode = smoothstep(1, 0.12, length(p)).mul(fern).mul(float(1).sub(U.night.mul(0.55)));
    const e = this.netz = new THREE.Mesh(g, m); e.name = 'fussschatten'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.renderOrder = -2; root.add(e);
  }
  wachse(cap) { const d = new Float32Array(cap * 8); if (this.d) d.set(this.d); this.d = d; this.cap = cap; this.prevN = -1; this.dirty = true; const b = this.puffer = new THREE.InstancedInterleavedBuffer(d, 8, 1); b.setUsage(THREE.DynamicDrawUsage); b.updateRanges = [this.bereich]; b.clearUpdateRanges = KEEP; this.geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); this.geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); } // immer derselbe Bereich: kein Speichermüll je Bild
  lege(x, y, z, yaw, breit, lang, deckung) {
    const n = this.n++; if (n >= this.cap) this.wachse(this.cap * 2); const d = this.d, i = n * 8;
    const fx = f(x), fy = f(y), fz = f(z), fyaw = f(yaw), fb = f(breit), fl = f(lang), fd = f(deckung);
    if (!this.dirty && (n >= this.prevN || d[i] !== fx || d[i + 1] !== fy || d[i + 2] !== fz || d[i + 3] !== fyaw || d[i + 4] !== fb || d[i + 5] !== fl || d[i + 6] !== fd)) this.dirty = true;
    d[i] = fx; d[i + 1] = fy; d[i + 2] = fz; d[i + 3] = fyaw; d[i + 4] = fb; d[i + 5] = fl; d[i + 6] = fd;
  }
  fertig() {
    const n = this.n; this.geo.instanceCount = n; this.netz.visible = n > 0;
    if (n && (this.dirty || n !== this.prevN)) { this.bereich.start = 0; this.bereich.count = n * 8; this.puffer.needsUpdate = true; }
    this.prevN = n; this.dirty = false;
  }
  weg() { this.netz.removeFromParent(); this.geo.dispose(); this.netz.material.dispose(); }
}
