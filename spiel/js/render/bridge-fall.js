// Die Bohlen und Verbände des gebackenen Modells bewegen sich in einem einzigen
// Einsturznetz. Die Simulation entscheidet weiterhin über Weg, Wasser und Pfähle.
import { BufferAttribute, Euler, Quaternion, Vector3 } from '../../lib/three.webgpu.js';
import { hash2 } from '../core/rng.js';
import { WATER_Y } from './terrain.js';
import { FX } from './fx.js';

const { abs, atan2, exp, floor, max, min, sin, sqrt } = Math;
const oben = new Vector3(0, 1, 0), eins = new Vector3(1, 1, 1);
const p = new Vector3(), feuer = new Vector3(), q = new Quaternion(), euler = new Euler();
const weich = x => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); };

// Wasserfächer aus den vorhandenen Tropfen und dem Dampf. Am Boden bleiben
// höchstens einzelne Spritzer, auf dem Fluss zieht zusätzlich die Welle fort.
function faecher(f, x, y, z, vx, vz, s) {
  const { rs, rr, T, C } = FX;
  for (let i = 0; i < 13 * f.density; i++) {
    const o = f.p(T.drop, x + rs(0.35), y + 0.1, z + rs(0.35),
      rs(1.05) + vx, rr(2, 4.7) * s, rs(1.05) + vz, 1.65, rr(0.045, 0.087), 0.032, C.foam, 0.91);
    f.F[o + FX.GY] = y;
  }
  for (let i = 0; i < 4 * f.density; i++) {
    f.p(T.steam, x + rs(0.37), y + 0.07, z + rs(0.37),
      vx * 0.76, s * rr(0.95, 2.1), vz * 0.76, rr(0.43, 0.74), 0.27 * s, 0.57 * s, C.water, 0.67);
  }
}

function herde(M, b) {
  const id = 'brand' + b.id + '.';
  return M.B.emit.filter(q => q.kind === 'fire' && String(q.id).startsWith(id));
}

// Beim Löschen zielt die Simulation auf die Gebäudemitte. Am Übergang gibt es
// dort Holz unter dem Eimer. Die normalen Wasserringe würden in der Luft hängen.
export function loeschwasser(M, e, w) {
  if (w.mission?.id !== 'mb9') return;
  const b = w.blds.find(b => b.t === 'mb_bruecke' && b.cx === e.x && b.cz === e.z && b.y + 1 === e.y);
  if (!b) return;
  let herd;
  for (const q of herde(M, b)) if (!herd || q.s > herd.s) herd = q;
  const { x, z } = herd || e, y = b.y + 0.56;
  if (M.fx.sees(x, y, z, 2)) faecher(M.fx, x, y, z, -0.5, 0, 0.62);
  return true;
}

// Aus zwei Hälften der Fahrbahn, zwei losen Randbohlen und den Holmen je Feld.
// Die Abschläge einer Bohle (Spuren, Seiten und Kopfholz) dürfen nie auseinanderreißen.
function verband(art, i, s, pregel) {
  if (art === 'bohle') {
    const n = pregel ? 67 : 100, feld = floor(i * 10 / n);
    if (i === Math.ceil(feld * n / 10) || i === Math.ceil((feld + 1) * n / 10) - 1) return [art, feld, (i + 0.5) / n * 10 - feld - 0.5];
    return ['bahn', feld, (i + 0.5) / n * 10 < feld + 0.5 ? -1 : 1];
  }
  if (art === 'schwelle' && (pregel || s !== (i % 2 ? 1.15 : -1.15))) return ['bahn', i, Math.sign(s)];
  if (art === 'pfahl' && !pregel) return ['lager', 0, 0];
  return [art, i, s];
}

function kleid(M, L, b, r, pregel) {
  const { joche, roh } = r.q.form.f, g = r.q.geo.clone(), ids = new Uint8Array(roh.length * 4);
  const teile = new Map();
  // Auch das letzte angekohlte Brett muss beim Abreißen seine Farbe behalten.
  const brand = M.B.byKey.get(r.q.key + '/fire/' + b.id)?.geo.attributes.color;
  if (brand) {
    const col = g.attributes.color.array;
    for (let j = 0; j < roh.length; j++) for (let k = 0; k < 3; k++) col[4 * j + k] = brand.array[4 * roh[j] + k];
  }
  for (let k = 0; k < joche.length; k++) {
    const [von, art, i, s] = joche[k], [typ, feld, seite] = verband(art, i, s, pregel);
    const key = typ + ':' + feld + ':' + seite;
    if (!teile.has(key)) teile.set(key, { id: teile.size, typ, feld, seite });
    const nr = teile.get(key).id, bis = joche[k + 1]?.[0] ?? roh.length;
    for (let j = von; j < bis; j++) ids[j * 4] = nr;
  }
  g.setAttribute('zelle', new BufferAttribute(ids, 4, true));
  L.kleid(g, true);
  L.mesh.visible = true;
  return [...teile.values()];
}

// Erste Bruchstellen an den Brandnestern in der Mitte der Nogat. Am Pregel
// hacken die Ausfallenden die Pfähle von beiden Ufern her durch.
const NOGAT = [2.02, 1.74, 1.26, 0.91, 0.55, 0.08, 0.29, 0.79, 1.11, 1.68, 2.04];
const PREGEL = [0.71, 0.97, 1.23, 1.56, 1.87, 2.13, 1.8, 1.41, 1.03, 0.86, 0.59];
const PFÄHLE = 2.25; // Wechsel vom alten Pfahlwerk zu den echten Brandstümpfen

export class Brueckenfall {
  constructor(M, L, b, r, team) {
    this.M = M; this.L = L; this.t = 0;
    this.id = b.id; this.takt = M.c.world.t;
    this.art = b.t; this.cx = b.cx; this.cz = b.cz; this.y = b.y;
    this.R = 1.5; this.weit = max(b.w, b.d) / 2; this.h = r.q.h;
    const pr = this.pregel = b.t === 'pr_bruecke';
    this.brand = !pr && r.brand !== undefined && M.B.time - r.brand < 2;
    this.dreh = new Quaternion().setFromAxisAngle(oben, r.yaw);
    this.feld = pr ? 2.035 : 2.88;
    this.bahn = pr ? 0 : 0.49;
    this.hub = max(0.08, b.y + this.bahn - WATER_Y);
    this.fallzeit = sqrt(2 * this.hub / 9.81);
    this.bruch = pr ? PREGEL : NOGAT;
    this.T = min(...this.bruch) + this.fallzeit;
    this.teile = kleid(M, L, b, r, pr);
    // Nach dem Verlust des Bauwerks folgen die noch brennenden Herde ihrer
    // jeweiligen Bohle bis zum Auftreffen. Das Bohlenraster beginnt bei −15.
    if (this.brand) for (const h of herde(M, b)) {
      if (h.s < 0.26) continue;
      const ort = new Vector3(h.x - b.cx, h.y - b.y, h.z - b.cz).applyQuaternion(q.copy(this.dreh).invert());
      const [typ, feld, seite] = verband('bohle', floor((ort.x + 15) / 0.3), 0, false);
      const teil = this.teile.find(z => z.typ === typ && z.feld === feld && z.seite === seite);
      if (teil) (teil.feuer ??= []).push({ ort, s: h.s, ab: 0.035 });
    }
    // Beim Abbau der Flusssperre liegt der Pregel noch unter dem Weg.
    // Erst nach dem Geländeereignis ist seine Uferlinie wieder messbar.
    if (!pr) this.ufer();
    for (const z of this.teile) this.lage(z);
    this.weg = max(...this.teile.map(z => z.ende));
    L.farbe(team, pr ? 0.35 : 0.86, r.rnd);
    this.bild();
  }

  ufer() {
    this.tiefen = this.bruch.map((_, i) => {
      this.ort((i - 5) * this.feld, 0, 0);
      const h = this.M.boden(p.x, p.z);
      return min(this.hub, max(0, this.y + this.bahn - h - 0.06));
    });
  }

  lage(z) {
    const { feld: i, typ: a, seite: s } = z, stiel = a === 'pfahl', kappe = a === 'kappe', holm = a === 'holm';
    const joch = stiel || kappe, lose = a === 'bohle', fass = a === 'fass';
    const u = (i - 5 + (joch ? 0 : 0.5)) * this.feld;
    const v = holm || stiel ? 1.44 * s : a === 'schwelle' ? s : 0;
    z.u = u; z.v = v;
    z.c = this.pregel ? [v, this.bahn, u] : [u, this.bahn, v];
    if (z.feuer) for (const h of z.feuer) h.ort.sub(p.fromArray(z.c));
    const l = this.bruch[i], r = joch ? l : this.bruch[i + 1];
    const h = z.h = hash2(z.id, i, 537), k = hash2(z.id, i, 929);
    z.seite = Math.sign(s) || (k < 0.5 ? -1 : 1);
    // Ein schwaches Ende gibt zuerst nach. Die Kappe reißt vor der Fahrbahn.
    z.links = l; z.rechts = r;
    z.los = min(l, r) + (kappe ? -0.07 : holm ? 0.04 : 0.12) + k * 0.07;
    // Erste Treffer auf der Bootsseite. Die geschwächten Stiele lehnen sich
    // stromab, noch während die restlichen Pfähle die Bohlen tragen.
    if (stiel && s > 0 && (i === 2 || i === 8)) z.los = i === 8 ? 0.04 : 0.22;
    z.wasser = (l + r) / 2 + this.fallzeit;
    z.roll = holm || stiel ? -z.seite * 1.56 : kappe ? 0.38 : fass ? 1.35 : (h - 0.5) * 0.73;
    z.zug = (lose ? 1.38 : fass ? 1.58 : holm ? 1.04 : 0.69) * (0.82 + h * 0.66);
    z.drift = k - 0.5;
    z.sinkt = (lose || fass ? 4.2 : holm ? 2.6 : 1.3) + 2.1 * k;
    z.ende = a === 'lager' ? PFÄHLE : z.wasser + z.sinkt + 1.15;
  }

  verdeckt(b) {
    if (this.pregel || abs(b.cx - this.cx) >= 1 || abs(b.cz - this.cz) >= 1) return false;
    // BuildingView entscheidet vor dem Zeitschritt in bild(). Altes Pfahlwerk
    // erst abgeben, wenn die Stümpfe in genau diesem Bild übernommen haben.
    this.stuempfe = this.t >= PFÄHLE;
    return !this.stuempfe;
  }

  ort(u, y, v) {
    if (this.pregel) p.set(v, y, u); else p.set(u, y, v);
    p.applyQuaternion(this.dreh);
    p.x += this.cx; p.y += this.y; p.z += this.cz;
  }

  // Am morschen Ende springen zuerst die Späne, dann klappt das Feld nach.
  bricht(z) {
    const f = this.M.fx;
    this.ort(z.u, this.bahn, z.v);
    if (!f.sees(p.x, p.y, p.z, 3) || f.density <= 0) return;
    const n = Math.ceil(8 * f.density);
    FX.bits(f, FX.T.chip, p.x, p.y, p.z, n, 2.45, 0.082, FX.WOODS);
    if (this.brand) for (let i = 0; i < n; i++) FX.ember(f, p.x, p.y, p.z, 0.68);
    if (!this.knackt) {
      this.M.spiel?.call(this.M.klang, 'mill_creak', { x: p.x, z: p.z, vol: 1.4, rate: 0.77 });
      this.knackt = true;
    }
  }

  stoss(z) {
    const f = this.M.fx, { typ, feld, seite } = z;
    if (typ !== 'bahn' && !(typ === 'holm' && feld % 2 === 0 && seite < 0)) return;
    this.ort(z.u + seite * 0.53, 0, z.v + seite * 0.65);
    const { x, z: Z } = p;
    if (!f.sees(x, WATER_Y, Z, 3) || this.M.c.heightAt(x, Z) > WATER_Y) return;
    const gross = typ === 'bahn' && seite < 0;
    if (gross && (!this.klang || this.t > this.klang + 0.64)) {
      this.M.spiel?.call(this.M.klang, 'splash', { x, z: Z, vol: 1.3 });
      this.klang = this.t;
    }
    if (f.density <= 0) return;
    const s = (gross ? 1.35 : 0.74) * (this.pregel ? 0.74 : 1);
    const vx = this.pregel ? -0.4 : 0, vz = this.pregel ? 0 : -0.4;
    f.p(FX.T.ring, x, WATER_Y + 0.03, Z, vx, 0, vz, 1.48, 0.23 * s, 1.64 * s, FX.C.water, 0.22);
    if (!gross) return faecher(f, x, WATER_Y, Z, vx, vz, s);
    // Die Bahn schlägt quer aufs Wasser. Zwei ungleiche Gischtkämme seitlich
    // der Außenbalken, ein Fächer schwerer Tropfen, der zur Strömung abknickt.
    for (const rand of [-1, 1]) {
      this.ort(z.u, 0, 1.28 * rand);
      const a = this.pregel ? rand : 0, c = this.pregel ? 0 : rand;
      const v = (rand < 0 ? 1.12 : 0.75) * s;
      faecher(f, p.x, WATER_Y, p.z, a * v, c * v, v);
    }
  }

  bild() {
    // Der Pregel wird erst im nächsten Takt der Flusssperre wieder geflutet.
    const w = this.M.c.world;
    if (this.pregel && w.flags.h?.bruecke === this.id && w.t - this.takt <= 10) this.t = min(this.t, 0.52);
    else if (!this.tiefen) this.ufer();
    const t = this.t;
    if (t >= this.weg) { this.ende = true; return; }
    for (const z of this.teile) {
      if (z.typ === 'lager' ? this.stuempfe : t >= z.ende) { this.L.weg(z.id); continue; }
      if (z.typ === 'lager') {
        this.ort(0, this.bahn, 0);
        this.L.setz(z.id, [0, this.bahn, 0], p, this.dreh, eins, 1, 0);
        continue;
      }
      if (!z.bruch && t >= z.los && (z.typ === 'kappe' || (z.typ === 'pfahl' && z.seite === 1))) {
        z.bruch = true;
        this.bricht(z);
      }
      if (!z.nass && t >= z.wasser) { z.nass = true; this.stoss(z); }
      this.bewege(z, t);
    }
  }

  bewege(z, t) {
    const nass = max(0, t - z.wasser), s = z.seite, holm = z.typ === 'holm';
    // Freier Fall an den zwei Auflagern. Aus dem Höhenunterschied folgt die
    // Neigung des ganzen Feldes, bis das jeweils zweite Ende nachgibt.
    const l = this.tiefen?.[z.feld] ?? this.hub;
    const r = z.typ === 'kappe' || z.typ === 'pfahl' ? l : this.tiefen?.[z.feld + 1] ?? this.hub;
    const a = min(l, 4.905 * max(0, t - z.links) ** 2);
    const b = min(r, 4.905 * max(0, t - z.rechts) ** 2);
    const frei = weich((t - z.los) / (this.fallzeit + (z.typ === 'pfahl' ? 0.84 : 0.25)));
    const land = (l + r) / 2 < this.hub - 0.04;
    const schlag = exp(-2.2 * nass) * sin(8 * nass) * (land ? 0.13 : 1);
    const neig = atan2(a - b, this.feld), sink = weich((nass - z.sinkt) / 1.15);
    const d = land ? 0 : nass - 0.5 * (1 - exp(-2 * nass)); // Strömung beschleunigt das Holz
    const bohle = z.typ === 'bohle';
    const dreh = z.drift * (frei * 0.26 + (bohle ? 2.7 : 1.2) * (1 - exp(-0.74 * d))) + 0.07 * sin(2 * nass);
    const roll = frei * z.roll * (bohle ? exp(-1.3 * nass) : 1) + (holm ? 0.55 : 0.33) * schlag + 0.09 * sin(3.1 * nass);
    const quer = neig + s * (0.29 * frei * exp(-2.4 * nass) + 0.12 * schlag);
    const u = z.u + z.drift * (0.53 * frei + 1.32 * (1 - exp(-1.3 * d))) + (land ? (b - a) * weich(nass) * 0.48 : 0);
    const v = z.v - z.zug * d + frei * (holm ? s * 0.38 : z.drift * 0.46);
    const y = this.bahn - (a + b) / 2 - 0.55 * schlag + 0.05 * sin((3.7 + z.h) * nass) - sink * 2.6;
    this.ort(u, y, v);
    // Quer- und Längsachsen sind an den beiden Übergängen vertauscht.
    if (this.pregel) euler.set(-quer, -dreh, -roll, 'YXZ');
    else euler.set(roll, dreh, quer, 'YZX');
    q.setFromEuler(euler).premultiply(this.dreh);
    this.L.setz(z.id, z.c, p, q, eins, 1, 0);
    if (z.feuer && !z.nass) for (const h of z.feuer) {
      if (t < h.ab) continue;
      const f = this.M.fx, { x, y, z: Z } = feuer.copy(h.ort).applyQuaternion(q).add(p);
      if (f.density <= 0 || y < WATER_Y + 0.12 || !f.sees(x, y, Z, 2)) continue;
      const s = h.s * (1 - 0.68 * weich((t - z.los) / this.fallzeit));
      h.ab = t + 0.06 / f.density;
      FX.flame(f, x, y, Z, s);
    }
  }
}
