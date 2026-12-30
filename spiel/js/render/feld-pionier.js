// Darstellung der Pionierwerke (Spitzpfähle, Erdgräben) sowie der Hinterhalt-Ringe
// und der Aufstellungslinie während der Vorbereitungsphase.
import * as THREE from '../../lib/three.webgpu.js';
import { Topf, MITTEL } from './sturm-feld-modelle.js';
import { FIELD_MAPS } from '../data/field-maps.js';

const { hypot, atan2, sin } = Math;
const Y_UP = new THREE.Vector3(0, 1, 0);
const POS = new THREE.Vector3();
const SCL = new THREE.Vector3(1, 1, 1);
const QUAT = new THREE.Quaternion();
const STAKES_LIST = { pfahl: MITTEL.pfahl };
const STAKE_CAP = 240;

export class FeldPionierView {
  constructor(root, world) {
    this.root = root;
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'feld:pionier';
    root.add(this.group);

    this.pfaehleTopf = new Topf(this.group, 'pionier_pfaehle', STAKES_LIST, STAKE_CAP, { schatten: true });
    this.pfaehleTopf.warm = 3;
    this.pfaehleNodes = new Map();
    this.pfaehleProg = new Map();

    this.grabenGroup = new THREE.Group();
    this.grabenGroup.name = 'feld:erdgraeben';
    this.group.add(this.grabenGroup);
    this.grabenMeshes = new Map();
    this.grabenMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c1e,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0x5c4631,
      roughness: 0.95,
      metalness: 0.0,
    });

    this.overlayGroup = new THREE.Group();
    this.overlayGroup.name = 'feld:vorbereitung-overlay';
    this.group.add(this.overlayGroup);
    this.overlayBuiltFor = null;
  }

  _syncPfaehle() {
    const list = this.world.pfaehle || [];
    const alive = new Set();
    for (const pf of list) {
      alive.add(pf.id);
      const pr = Math.max(0, Math.min(1, pf.prog ?? 1));
      const sy = 0.22 + 0.78 * pr;
      let node = this.pfaehleNodes.get(pf.id);
      const prev = this.pfaehleProg.get(pf.id);
      if (!node) {
        const y = this.world.hAt(pf.x, pf.z);
        QUAT.setFromAxisAngle(Y_UP, pf.yaw || 0);
        POS.set(pf.x, y, pf.z);
        SCL.set(1, sy, 1);
        const m = new THREE.Matrix4().compose(POS, QUAT, SCL);
        node = this.pfaehleTopf.neu({
          art: 'pfahl',
          M: m,
          dreck: 0.55,
          z: (pf.id * 0.37) % 1,
        });
        if (node) {
          this.pfaehleNodes.set(pf.id, node);
          this.pfaehleProg.set(pf.id, pr);
        }
      } else if (prev === undefined || Math.abs(prev - pr) > 0.01) {
        const y = this.world.hAt(pf.x, pf.z);
        QUAT.setFromAxisAngle(Y_UP, pf.yaw || 0);
        POS.set(pf.x, y, pf.z);
        SCL.set(1, sy, 1);
        node.M.compose(POS, QUAT, SCL);
        this.pfaehleTopf.melde(node);
        this.pfaehleProg.set(pf.id, pr);
      }
    }
    for (const [id, node] of this.pfaehleNodes) {
      if (!alive.has(id)) {
        this.pfaehleTopf.weg(node);
        this.pfaehleNodes.delete(id);
        this.pfaehleProg.delete(id);
      }
    }
    SCL.set(1, 1, 1);
    this.pfaehleTopf.schick();
  }

  _buildGrabenMesh(wk) {
    const holder = new THREE.Group();
    const x0 = wk.x;
    const z0 = wk.z;
    const x1 = wk.x2 ?? wk.x;
    const z1 = wk.z2 ?? wk.z;
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    const len = Math.max(1.2, hypot(x1 - x0, z1 - z0));
    const angle = atan2(x1 - x0, z1 - z0);
    const y = this.world.hAt(mx, mz);

    const ditchGeo = new THREE.BoxGeometry(1.15, 0.08, len + 0.3);
    const ditch = new THREE.Mesh(ditchGeo, this.grabenMat);
    ditch.position.set(0, 0.02, 0);
    ditch.receiveShadow = true;
    holder.add(ditch);

    // Flacher Erdwall auf der dem Besitzer zugewandten Seite.
    const bermGeo = new THREE.BoxGeometry(0.65, 0.24, len + 0.2);
    const berm = new THREE.Mesh(bermGeo, this.wallMat);
    const ownerZ = wk.pl === 0 ? 1 : -1;
    const side = -sin(angle) * ownerZ >= 0 ? 0.68 : -0.68;
    berm.position.set(side, 0.1, 0);
    berm.castShadow = true;
    berm.receiveShadow = true;
    holder.add(berm);

    holder.position.set(mx, y, mz);
    holder.rotation.y = angle;
    return holder;
  }

  _syncGraeben() {
    const werke = this.world.mission?.vorbereitung?.werke || [];
    const alive = new Set();
    for (const wk of werke) {
      if (wk.art !== 'erdgraben') continue;
      alive.add(wk.id);
      let obj = this.grabenMeshes.get(wk.id);
      if (!obj) {
        obj = this._buildGrabenMesh(wk);
        this.grabenGroup.add(obj);
        this.grabenMeshes.set(wk.id, obj);
      }
      const pr = Math.max(0, Math.min(1, wk.prog ?? 1));
      obj.scale.y = 0.2 + 0.8 * pr;
    }
    for (const [id, obj] of this.grabenMeshes) {
      if (!alive.has(id)) {
        this.grabenGroup.remove(obj);
        obj.traverse(ch => {
          if (ch.geometry) ch.geometry.dispose();
        });
        this.grabenMeshes.delete(id);
      }
    }
  }

  _buildOverlay(bf) {
    while (this.overlayGroup.children.length) {
      const ch = this.overlayGroup.children[0];
      this.overlayGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
    const def = FIELD_MAPS[bf];
    if (!def) return;
    const w = this.world;

    // Sanfte waldgrüne Bodenringe für die Hinterhaltzonen.
    for (const z of def.ambushZones || []) {
      const ringGeo = new THREE.RingGeometry(Math.max(0.5, z.r - 0.55), z.r, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x4e8c46,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(z.x, w.hAt(z.x, z.z) + 0.14, z.z);
      this.overlayGroup.add(ring);
    }

    // Feine gepunktete Aufstellungslinie für den Spieler (z = linieZ + 2).
    const lineZ = (def.eigenschaften?.linieZ ?? 72) + 2;
    const x0 = def.eigenschaften?.aufstellungSued?.[0] ?? 44;
    const x1 = def.eigenschaften?.aufstellungSued?.[2] ?? 100;
    const pts = [];
    for (let x = x0; x <= x1; x += 1.5) {
      pts.push(new THREE.Vector3(x, w.hAt(x, lineZ) + 0.18, lineZ));
    }
    if (pts.length >= 2) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineDashedMaterial({
        color: 0xdcc78e,
        dashSize: 1.4,
        gapSize: 1.0,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.computeLineDistances();
      this.overlayGroup.add(line);
    }
    this.overlayBuiltFor = bf;
  }

  _syncOverlay() {
    const aktiv = !!this.world.mission?.vorbereitung?.aktiv;
    this.overlayGroup.visible = aktiv;
    if (!aktiv) return;
    const bf = this.world.mission?.battlefield || 'ford';
    if (this.overlayBuiltFor !== bf) this._buildOverlay(bf);
  }

  update(_dt) {
    this._syncPfaehle();
    this._syncGraeben();
    this._syncOverlay();
  }

  dispose() {
    this.pfaehleTopf.dispose();
    for (const obj of this.grabenMeshes.values()) {
      obj.traverse(ch => {
        if (ch.geometry) ch.geometry.dispose();
      });
    }
    this.grabenMeshes.clear();
    this.grabenMat.dispose();
    this.wallMat.dispose();
    while (this.overlayGroup.children.length) {
      const ch = this.overlayGroup.children[0];
      this.overlayGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
    this.group.removeFromParent();
  }
}
