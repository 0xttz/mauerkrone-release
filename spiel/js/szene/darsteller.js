// Darsteller: eine einzelne Hauptfigur in höchster Stufe, in Echtzeit bewegt, für Trailer und Zwischenszenen. Nur Darstellung, die Simulation weiß nichts davon.
//
//   const d = await Darsteller.lade('ritter', { stage });          Rollen: ritter, maurer, baumeister
//   d.stelle(x, z, drehung);                                       drehung 0 blickt nach +z, PI/2 nach +x. Die Höhe kommt vom Gelände, stelle(x, z, drehung, y) gibt sie vor
//   d.spiele('auftritt');                                          der große Auftritt der Rolle (auftritte.js). d.dauer sagt, wie lange er geht
//   d.spiele('stehen', { uebergang: 0.6 });                        Bewegung nach Namen: aus auftritte.js oder aus figures/clips.js ('walk', 'idle' …)
//                                                                  { ab: Sekunde, in der eingestiegen wird, tempo, schleife, uebergang: Sekunden }
//   d.gehe(x, z, { tempo: 0.7, drehung });                         zu Fuß an einen Punkt, dort stehen bleiben und sich drehen
//   d.blick(punkt, 0.8);                                           Augen, dann Kopf, dann Schultern folgen einem Punkt der Welt (THREE.Vector3, [x, y, z] oder Kamera). null = geradeaus, d.blick() gibt den Blick an den Auftritt zurück
//   d.miene({ laecheln: 0.4 }, 0.5);                               lid schmal weit zorn hoch sorge laecheln lachen auf teilen pressen ernst atem, je 0 … 1. null = ruhig
//   d.kulisse(true);                                               Mauerstück oder Zeichentisch zum Auftritt dazustellen, dazu ein zertretener Platz
//   d.platz(4, 3);                                                 zertretener Boden statt hoher Halme: Halbmesser rundum, dazu so weit nach vorn, wo die Kamera steht. platz(0) nimmt ihn zurück
//   d.nimm('hammer', 'R');                                         schwert hammer klopfholz stein rolle zirkel oder ein eigenes Object3D (Ursprung = Griff, Schaft nach +y) in R, L oder B (beide). null leert die Hand
//   d.schritt(dt);                                                 jedes Bild einmal, vor dem Zeichnen
//   d.weg();                                                       räumt alles ab
//   d.ort('gesicht') · d.welt([links, hoch, vorn])                 Weltpunkt von gesicht, brust, handL, handR (für Kamera und Schärfe) · beliebiger Punkt im Raum der Figur, Augenhöhe 0,88 mal d.groesse
//   d.zurueck()                                                    alles auf Anfang, danach neu spielen: gleiche Schritte geben dieselben Bilder. Zum Vorspulen: d.schritt(1 / 60, true) rechnet nur
//
// Reihenfolge je Bild: Kamera setzen, d.schritt(dt), dann stage.frame(dt). Nur so sieht jemand mit dem Blickziel 'kamera' wirklich in die Linse.
// Dauer: ritter 6,2 s (Kopf hebt ab 1,5 s, Griff 3,7 s, Klinge frei 4,5 s, steht ab 5,5 s) · maurer 5,0 s Schleife (hebt 0,2 s, setzt 1,3 s, klopft 2,8 und 3,1 s, lacht 3,8 bis 4,4 s) · baumeister 5,4 s (Brille 1,5 bis 1,9 s, Hand oben 3,1 s, fällt 3,7 s)
// Ansehen und prüfen: darsteller.html?rolle=ritter&live=1 (js/dev/darsteller.js). Netze backt tools/figurbau/darsteller.mjs, den Maurer tools/figurbau/darsteller/backen.mjs
//
// Was von selbst läuft: Atmen, kleine Verlagerung des Gewichts, Blinzeln, feine Blicksprünge, Nachschwingen des Mantels. Alles aus einer eigenen Würfelfolge, gleiche Schritte geben gleiche Bilder.
// Ablauf je Bild: Haltung der Bewegung → Übergang → Atem und Gewicht → Kopf und Augen → Hände an Dingen → solve() aus rig.js → Knochentextur. Das Material ist das der Truppen, verfeinert in film.js.
import * as THREE from '../../lib/three.webgpu.js';
import { NB, B, J, HAND, RIG, pose, solve, eul, mul, app, inv, add, sub, sc, len, norm, dot, cross, mixR, ID, Rx, Rz, Ry } from '../render/figures/rig.js';
import { LEN } from '../render/figures/gelenke.js';
import { mische, becken, kopie } from '../render/figures/bewegung.js';
import { mass, zieh } from '../render/figures/altmass.js';
import { CLIPS } from '../render/figures/clips.js';
import { ladePaket } from '../render/figures/netz.js';
import { ausStoff } from '../render/figures/zuordnen.js';
import { stoffeLaden, LAGE } from '../render/figures/stoffstapel.js';
import { STOFF } from '../render/figures/stoffe.js';
import { lin, CLS } from '../render/figures/mesh.js';
import { FILM, FILME, Nahschatten, regler, figurMaterial, augapfelNetz, augenRegler, augenMaterial } from './film.js';
import { AUFTRITTE, BEWEGUNG, vorbereiten } from './auftritte.js';
import { ding, kulisse } from './dinge.js';
import { brillenglas } from './brillenglas.js';

// groesse gegen die übliche Figur (0,95 Einheiten). lippen = wie dunkel die Lippen gegen die Haut stehen (0 wie gebacken): Unter einem Schnurrbart sieht man nur die Unterlippe, und eine helle wirkt wie ein offener Mund. fassung = Stärke der Brillenfassung gegen das Netz. saum = so weit laufen Stoppeln über die Kante eines Vollbarts auf die Wange aus, sonst sitzt er wie aufgeklebt. stoppeln = Dichte kurzer Haare, davon bart im Gesicht und kranz rund um eine Glatze. streu = wie rot das Licht an der Schattengrenze durch die Haut scheint, auf einer hellen Glatze reicht wenig. haut und haar füllen die Palette, iris und stoppeln gelten nur hier
export const ROLLEN = {
  ritter: { groesse: 1.0, haut: '#c39274', haar: '#1d1511', iris: '#4b2d18', stoppeln: 1.8, stoppelfarbe: '#1b130e', farbe: '#2f3a48', seed: 0.3352, unterwimpern: false },
  maurer: { groesse: 0.945, haut: '#cf9f84', haar: '#2b2019', iris: '#4d3b2a', stoppeln: 2.9, bart: 0.72, kranz: 1, streu: 0.55, stoppelfarbe: '#221812', farbe: '#5a4632', seed: 0.61, ruhe: { weit: 0.12 }, grob: true },
  baumeister: { groesse: 1.055, haut: '#ab8158', haar: '#1a1310', iris: '#38220f', brille: true, fassung: 0.66, lippen: 1, stoppeln: 1.5, saum: 0.0045, stoppelfarbe: '#17100c', farbe: '#2f3a48', seed: 0.24 },
};
// Aus der Spielkamera sind Ringe und Gewebe gröber gemalt, als sie waren. Von nahem gilt das echte Maß: je Lage des Stoffstapels ein Faktor. Neuere Netze (uv im Kopf der Stufe) bringen es aus teile.mjs schon mit, grob = eigenes Backwerk ohne diesen Schritt
const FEIN = { [LAGE.GEFLECHT]: 2.1, [LAGE.WOLLE]: 1.9, [LAGE.KOEPER]: 1.9, [LAGE.LEINEN]: 1.9, [LAGE.STEPP]: 1.2, [LAGE.LEDER]: 1.5 };
const TIEF = 0.0032; // so weit unter Augenhöhe sitzt eine Nietbrille: Der Niet liegt zwischen den Brauen, nicht darüber
const ERSATZ = 'bruder-1410', BLK = NB * 3, WID = BLK * 4, { PI, sin, cos, min, max, abs, exp, sqrt, hypot, atan2, floor } = Math, cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = (x, a = 0, b = 1) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
const wuerfel = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const euler = m => [Math.asin(cl(-m[5], -1, 1)), atan2(m[2], m[8]), atan2(m[3], m[4])]; // Umkehrung von eul()
// ruhiges Rauschen über der Zeit, -1 … 1
const welle = (t, s) => (sin(t * 1.0 + s * 7.1) + sin(t * 0.618 + s * 3.3) * 0.8 + sin(t * 1.732 + s * 1.7) * 0.45) / 2.25;
// Feder mit Zielwert: hz Eigenfrequenz, d Dämpfung (1 = gerade kein Überschwingen)
class Feder { constructor(x = 0) { this.x = x; this.v = 0; } zu(z, dt, hz, d = 1) { const w = 2 * PI * hz, n = max(1, Math.ceil(dt * w / 0.35)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (w * w * (z - this.x) - 2 * d * w * this.v) * h; this.x += this.v * h; } return this.x; } setze(x) { this.x = x; this.v = 0; return x; } }

// Arme, die nur über Winkel gestellt sind, als Handziel im Brustraum ausdrücken. Erst dann lassen sich zwei Haltungen mischen, ohne dass eine Hand springt
let nummer = 0;
const LU = LEN.UPPER;
export function festigen(p) {
  for (const [s, k, U] of [[1, 'L', B.UAL], [-1, 'R', B.UAR]]) if (!p['h' + k]) {
    const a = p['a' + k], R1 = mul(Rz(s * a[1]), mul(Rx(-a[0]), Ry(-s * a[2]))), R2 = mul(R1, Rx(-a[3])), S = J[U], e = add(S, app(R1, [0, -LU, 0])), h = add(e, app(R2, [0, -HAND, 0])), u = norm(sub(h, S)), q = sub(e, S), n = sub(q, sc(u, dot(q, u)));
    p['h' + k] = h; p['e' + k] = len(n) > 0.004 ? norm(n) : app(R1, [0, 0, -1]);
  } return p;
}
// Handziele im Modellraum (viertes Feld 1) in den Brustraum holen, damit sich beide Arten mischen lassen
const rumpf = p => { const Rp = eul(p.pelR), tp = add(J[B.PEL], p.pel), Rt = mul(Rp, eul(p.tor)), tt = add(tp, app(Rp, sub(J[B.TOR], J[B.PEL]))), Rb = p.bru ? mul(Rt, eul(p.bru)) : Rt, tb = add(tt, app(Rt, sub(J[B.BRU], J[B.TOR]))); return { Rp, tp, Rb, tb, in: v => add(tb, app(Rb, sub(v, J[B.BRU]))), aus: v => add(J[B.BRU], app(inv(Rb), sub(v, tb))) }; };
const einraum = p => { let R = null; for (const k of ['hL', 'hR']) if (p[k] && p[k][3]) { R ||= rumpf(p); p[k] = R.aus(p[k]); } return p; };

// ruhe = Miene, die ein Gesicht von sich aus trägt, sie kommt zu jeder anderen dazu
const LEERE_MIENE = () => ({ lid: 0, schmal: 0, weit: 0, zorn: 0, hoch: 0, sorge: 0, laecheln: 0, lachen: 0, auf: 0, teilen: 0, pressen: 0, ernst: 0, atem: 0 });
async function ladeMienen(name) {
  const a = await fetch(new URL(`../../assets/figuren/${name}.mienen`, import.meta.url)); if (!a.ok) throw new Error(`Mienen ${name}: ${a.status}`);
  const b = await new Response(a.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), k = new DataView(b).getUint32(0, true), kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, k))), z = new Int16Array(b.slice(4 + k)), m = 3 * kopf.n; // Hinten kann die genaue Fassung hängen (kopf.ecken): Nummern der Ecken im Netz und ihre eigene Verschiebung. Dann muss niemand Stützpunkte suchen, und Ober- und Unterlippe werden nicht verwechselt
  if (kopf.ecken) { const e = kopf.ecken, o = m * (kopf.namen.length + 1), g = o + e; return { ...kopf, nr: new Uint16Array(z.buffer, z.byteOffset + 2 * o, e), je: Object.fromEntries(kopf.namen.map((n, i) => [n, z.subarray(g + 3 * e * i, g + 3 * e * (i + 1))])) }; }
  return { ...kopf, ort: z.subarray(0, m), je: Object.fromEntries(kopf.namen.map((n, i) => [n, z.subarray(m * (i + 1), m * (i + 2))])) };
}
const MASS = mass(J, HAND);

export class Darsteller {
  static async lade(rolle, { stage, netz, schatten = true } = {}) {
    const R = ROLLEN[rolle]; if (!R) throw new Error('Unbekannte Rolle: ' + rolle); const name = netz || 'darsteller-' + rolle, d = new Darsteller(rolle, stage, R);
    const [k, m] = await Promise.all([ladePaket(name).catch(e => { console.warn(`${name} fehlt, ${ERSATZ} springt ein:`, e.message); return ladePaket(ERSATZ); }), ladeMienen(name).catch(() => null), stoffeLaden()]);
    d.baue(k.netze[0], m, schatten); d.spiele('stehen', { uebergang: 0 }); d.schritt(0); return d;
  }
  constructor(rolle, stage, R) {
    this.rolle = rolle; this.R = R; this.ebene = FILM + nummer++ % FILME; this.stage = stage; this.scene = stage.scene || stage; this.groesse = R.groesse; this.x = this.y = this.z = 0; this.drehung = 0; this.M = new Float32Array(NB * 12);
    this.gruppe = new THREE.Group(); this.gruppe.name = 'Darsteller ' + rolle; this.scene.add(this.gruppe);
    this.dinge = new Map(); this.zurueck();
  }
  // Alles auf Anfang: gleiche Schritte geben danach wieder dieselben Bilder
  zurueck() {
    this.t = 0; this.w = wuerfel(floor(this.R.seed * 1e6)); for (const d of this.dinge.values()) if (d.ort !== null) this.nimm(d.name, null); this.lauf = this.alt = null; this.misch = 1; this.griffe = null; this.kipp = this.kippZiel = 0; this.kippF = new Feder(); this.gang = null; this.zuletzt = null; this.frei = false; this.blicktempo = 1;
    this.kopfY = new Feder(); this.kopfX = new Feder(); this.leibY = new Feder(); this.blickKraft = new Feder(); this.augeY = 0; this.augeX = 0; this.ziel = null; this.staerke = 0; this.mantel = [new Feder(), new Feder(), new Feder()]; this.letzt = null;
    this.atemphase = this.w(); this.atemtiefe = new Feder(1); this.atemziel = 1; this.last = new Feder(0.8); this.gewicht = this.lastziel = 0.8; this.lastwechsel = 3 + 3 * this.w(); this.sprung = 0; this.sprungX = this.sprungY = 0;
    this.gesicht = LEERE_MIENE(); this.wunsch = LEERE_MIENE(); this.mienentempo = 0.35; this.blinzel = 1.5 + 2 * this.w(); this.blinzelt = -1; this.zug = 0; this.brille = 0; return this;
  }
  // ---------- Netz ----------
  baue(N, mienen, schatten) {
    const roh = N.stufen[0], { f, u, idx } = ausStoff(roh), n = f.length / 8; const fein = roh.uv && !this.R.grob ? null : FEIN; if (fein) for (let i = 0; i < n; i++) { const k = fein[u[12 * i + 8]]; if (k) { f[8 * i + 6] *= k; f[8 * i + 7] *= k; } } this.titel = N.titel; if (N.groesse) this.groesse = N.groesse; this.knochenDa = new Set(); for (let i = 0; i < n; i++) this.knochenDa.add(u[12 * i + 4]).add(u[12 * i + 5]);
    const d = new Float32Array(WID * 2 * 4), t = this.tex = new THREE.DataTexture(d, WID, 2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; for (let c = 0; c < 16; c++) for (let i = 0; i < 16; i++) d.set([...(c === CLS.SKIN ? lin(this.R.haut) : c === CLS.HAIR ? lin(this.R.haar) : [1, 1, 1]), 1], (c * 16 + i) * 4); t.needsUpdate = true; // Zeile 0 Palette, Zeile 1 das eine Einzelbild
    this.nah = schatten ? new Nahschatten({ ebene: this.ebene }) : null; this.W = regler(); this.W.dichte.value = this.R.stoppeln; this.W.streu.value = this.R.streu ?? 1; this.W.lippen.value = this.R.lippen ?? 0; this.W.stoppel.value.set(this.R.stoppelfarbe); this.mat = figurMaterial(t, this.nah, this.W); this.mat.side = THREE.DoubleSide; // offene Ärmel, Kragen und Mantelkanten: von innen darf man nicht hindurchsehen
    this.merk = N.merk || null;
    // ---- Augäpfel suchen: Teile am Kopf, deren Ecken auf einer kleinen Kugel liegen. Sie werden durch bewegliche ersetzt ----
    const up = new Int32Array(n), wurzel = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, ort = new Map(); for (let i = 0; i < n; i++) { const k = `${Math.round(f[8 * i] * 4e4)},${Math.round(f[8 * i + 1] * 4e4)},${Math.round(f[8 * i + 2] * 4e4)},${u[12 * i + 4]},${u[12 * i + 8]}`, v = ort.get(k); up[i] = v === undefined ? i : v; if (v === undefined) ort.set(k, i); }
    for (let q = 0; q < idx.length; q += 3) for (const j of [idx[q + 1], idx[q + 2]]) { const a = wurzel(idx[q]), b = wurzel(j); if (a !== b) up[b] = a; }
    const teile = new Map(), wahl = {}; for (let i = 0; i < n; i++) { const w = wurzel(i); (teile.get(w) || teile.set(w, []).get(w)).push(i); } const weg = new Uint8Array(n); this.augen = [];
    for (const L of teile.values()) {
      if (L.length < 20 || u[12 * L[0] + 4] !== B.HEAD) continue; const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of L) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], f[8 * i + c]); hi[c] = max(hi[c], f[8 * i + c]); } const mx = (lo[0] + hi[0]) / 2; if (abs(mx) < 0.010 || abs(mx) > 0.032 || lo[1] < 0.862 || hi[1] > 0.902 || hi[2] < 0.05 || hi[0] - lo[0] > 0.024) continue;
      const K = kugel(L.map(i => [f[8 * i], f[8 * i + 1], f[8 * i + 2]])); if (!K || K.r < 0.004 || K.r > 0.013 || K.fehler > 0.0011) continue; const q = N.merk?.auge, S = Math.sign(mx); if (q && hypot(K.m[0] - S * q[0], K.m[1] - q[1], K.m[2] - q[2]) > N.merk.r * 0.7 || wahl[S] && wahl[S].L.length > L.length) continue; wahl[S] = { L, a: (q ? { m: [Math.sign(mx) * q[0], q[1], q[2]], r: N.merk.r * 0.975 } : { m: K.m, r: K.r * 0.985 }) };
    }
    for (const S in wahl) { for (const i of wahl[S].L) weg[i] = 1; this.augen.push(wahl[S].a); }
    for (const L of teile.values()) if (u[12 * L[0] + 4] === B.HEAD && L.length < 60 && this.augen.some(a => L.every(i => abs(hypot(f[8 * i] - a.m[0], f[8 * i + 1] - a.m[1], f[8 * i + 2] - a.m[2]) - a.r * 1.03) < a.r * 0.10))) for (const i of L) weg[i] = 1; // gemalte Lichtpunkte auf dem Auge
    if (this.R.unterwimpern === false) for (const L of teile.values()) if (u[12 * L[0] + 4] === B.HEAD && u[12 * L[0] + 8] === LAGE.LEDER && L.length < 30 && this.augen.some(a => { const i = L[0]; return f[8 * i + 1] < a.m[1] - a.r * 0.12 && hypot(f[8 * i] - a.m[0], f[8 * i + 1] - a.m[1], f[8 * i + 2] - a.m[2]) < a.r * 1.7; })) for (const i of L) weg[i] = 1;
    // Brille: was vor den Augen sitzt und weder Haut noch Haar ist, hängt an X1 und lässt sich auf der Nase schieben
    if (this.R.brille) for (const L of teile.values()) { const o = 12 * L[0]; if (u[o + 4] !== B.HEAD || weg[L[0]] || roh.u[o + 8] === STOFF.HAUT || roh.u[o + 8] === STOFF.HAAR || !L.every(i => f[8 * i + 2] > 0.074 && f[8 * i + 1] > 0.855 && f[8 * i + 1] < 0.918 && abs(f[8 * i]) < 0.042) || L.every(i => this.augen.some(a => hypot(f[8 * i] - a.m[0], f[8 * i + 1] - a.m[1], f[8 * i + 2] - a.m[2]) < a.r * 1.75))) continue; for (const i of L) { u[12 * i + 4] = u[12 * i + 5] = B.X1; u[12 * i + 6] = 0; if (this.R.fassung && N.merk) { const k = this.R.fassung, [ax, ay, az] = N.merk.auge, x = f[8 * i], y = f[8 * i + 1], mx = Math.sign(x) * (ax + 0.0004), my = ay - 0.0026, l = hypot(x - mx, y - my), e = az + N.merk.r + 0.0085 + (y - my) * 0.10 - max(0, abs(x) - 0.004) * 0.10; if (abs(l - 0.0128) < 0.0021) { const q = (0.0128 + (l - 0.0128) * k) / l; f[8 * i] = mx + (x - mx) * q; f[8 * i + 1] = my + (y - my) * q; f[8 * i + 2] = e + (f[8 * i + 2] - e) * k; } } } this.brillentraeger = true; }
    // ---- Haut, Bartwuchs, Mienen ----
    const film = new Uint8Array(n * 4), A = this.augen[0], merk = this.merk || { auge: A ? [abs(A.m[0]), A.m[1], A.m[2]] : [0.0175, 0.8825, 0.072], r: A ? A.r : 0.0072, mund: [0, 0.8415, 0.092], breite: 0.0145, nase: [0, 0.8605, 0.104] }; this.merk = merk; const zone = bartzone(merk), saum = this.R.saum || 0, wuchs = saum ? (x, y, z) => max(zone(x, y, z), y > merk.mund[1] + 0.006 ? 0.8 * zone(x, y - saum, z) : 0) : zone; let sb = 0.040; if (this.R.kranz) for (let i = 0; i < n; i++) if (u[12 * i + 7] === CLS.SKIN && u[12 * i + 4] === B.HEAD && f[8 * i + 1] > 0.904 && f[8 * i + 1] < 0.918) sb = max(sb, abs(f[8 * i])); // halbe Breite des Schädels über den Ohren: weiter außen liegt nur noch Ohr
    for (let i = 0; i < n; i++) { const o = 12 * i, haut = u[o + 7] === CLS.SKIN; if (roh.u[o + 8] === STOFF.MESSING && u[o + 4] === B.HEAD || this.brillentraeger && u[o + 4] === B.X1) film[4 * i + 3] = 255; // die Fassung würfe sonst ein zweites Paar Ringe auf die Wangen
      if (!haut) { if (u[o + 8] === LAGE.HAAR) film[4 * i + 1] = 255; continue; } const x = f[8 * i], y = f[8 * i + 1], z = f[8 * i + 2], kopf = u[o + 4] === B.HEAD || u[o + 4] === B.NEK; film[4 * i] = 255; if (!kopf) continue; film[4 * i + 1] = Math.round(255 * max((this.R.bart ?? 1) * wuchs(x, y, z), (this.R.kranz || 0) * haarkranz(x, y, z, sb))); film[4 * i + 2] = Math.round(255 * sm(hypot(x / 1.7, (y - merk.mund[1]) * 1.1), 0.0085, 0.0045)); }
    if (this.brillentraeger) this.glas = brillenglas(this);
    this.kopfnetz(f, u, idx, film, weg, mienen);
    // ---- Augen ----
    if (this.augen.length) { const g = augapfelNetz(); this.augenNetz = g; this.A = augenRegler(this.R.iris); this.augenMat = augenMaterial(this.A, this.nah); for (const a of this.augen) { const e = a.mesh = new THREE.Mesh(g, this.augenMat); e.matrixAutoUpdate = false; e.frustumCulled = false; e.receiveShadow = true; e.castShadow = false; this.gruppe.add(e); } }
  }
  // Das Gesicht wird ein eigener Mesh, dessen Ecken jedes Bild auf dem Prozessor verschoben werden können. Alles andere liegt fest im Speicher der Grafikkarte
  kopfnetz(f, u, idx, film, weg, Mi) {
    const n = f.length / 8, nah = new Int32Array(n * 4).fill(-1), gew = new Float32Array(n * 4), reg = new Uint8Array(n);
    if (Mi?.nr) Mi.nr.forEach((i, j) => { if (i < n && !weg[i]) { nah[4 * i] = j; gew[4 * i] = 1; reg[i] = 1; } });
    else if (Mi) {
      const m = Mi.n, q = Mi.q, O = Mi.ort, Z = 0.008, netz = new Map(), key = (a, b, c) => (a + 40) * 10000 + (b + 40) * 100 + c + 40; for (let i = 0; i < m; i++) { const k = key(floor(O[3 * i] * q / Z), floor(O[3 * i + 1] * q / Z) - 100, floor(O[3 * i + 2] * q / Z)); (netz.get(k) || netz.set(k, []).get(k)).push(i); }
      const lebt = new Uint8Array(m); for (const s of Mi.namen) { const D = Mi.je[s]; for (let i = 0; i < m; i++) if (abs(D[3 * i]) + abs(D[3 * i + 1]) + abs(D[3 * i + 2]) > 12) lebt[i] = 1; }
      for (let i = 0; i < n; i++) {
        const b = u[12 * i + 4], s = u[12 * i + 8], x = f[8 * i], y = f[8 * i + 1], z = f[8 * i + 2]; if (weg[i] || (b !== B.HEAD && b !== B.NEK) || y < 0.79 || z < -0.01) continue; const amAuge = this.augen.some(a => hypot(x - a.m[0], y - a.m[1], z - a.m[2]) < a.r * 2.1); if (s !== 0 && s !== 10 && !amAuge) continue; // Haut, Haar, Wimpern
        const L = [], X = floor(x / Z), Y = floor(y / Z) - 100, W = floor(z / Z); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (let e = -1; e < 2; e++) for (const j of netz.get(key(X + a, Y + c, W + e)) || []) L.push([(O[3 * j] * q - x) ** 2 + (O[3 * j + 1] * q - y) ** 2 + (O[3 * j + 2] * q - z) ** 2, j]); if (!L.length) continue; L.sort((a, c) => a[0] - c[0]); const V = L.slice(0, 4), aus = 1 - sm(sqrt(V[0][0]), 0.005, 0.010); if (aus <= 0 || !V.some(([, j]) => lebt[j])) continue; let su = 0; for (const [d2] of V) su += 1 / (d2 + 4e-8); V.forEach(([d2, j], k) => { nah[4 * i + k] = j; gew[4 * i + k] = aus / (d2 + 4e-8) / su; }); reg[i] = 1;
      }
    }
    // Dreiecke aufteilen
    const G = [], R = []; for (let q = 0; q < idx.length; q += 3) { const a = idx[q], b = idx[q + 1], c = idx[q + 2]; if (weg[a] && weg[b] && weg[c]) continue; (reg[a] || reg[b] || reg[c] ? G : R).push(a, b, c); }
    const inst = this.inst = new Float32Array(16); inst.set([0, 0, 0, 0, 0, 0, 0, 1, ...lin(this.R.farbe), this.R.seed, 1, 0, 0, 0]); const ib = this.ib = new THREE.InstancedInterleavedBuffer(inst, 16, 1); ib.setUsage(THREE.DynamicDrawUsage);
    const fuege = (g, u8, fi) => { const ub = new THREE.InterleavedBuffer(u8, 12), Q = (b, o) => new THREE.InterleavedBufferAttribute(b, 4, o, b === ub); g.setAttribute('fcol', Q(ub, 0)); g.setAttribute('fskin', Q(ub, 4)); g.setAttribute('faux', Q(ub, 8)); g.setAttribute('ffilm', new THREE.BufferAttribute(fi, 4, true)); for (const [k, o] of [['iA', 0], ['iB', 4], ['iC', 8], ['iD', 12]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, 4, o)); g.instanceCount = 1; };
    const mesh = g => { const e = new THREE.Mesh(g, this.mat); e.frustumCulled = false; e.castShadow = e.receiveShadow = true; e.matrixAutoUpdate = false; e.layers.enable(this.ebene); this.gruppe.add(e); return e; };
    { const g = new THREE.InstancedBufferGeometry(), fb = new THREE.InterleavedBuffer(f, 8), A = (z, o) => new THREE.InterleavedBufferAttribute(fb, z, o); g.setAttribute('position', A(3, 0)); g.setAttribute('normal', A(3, 3)); g.setAttribute('uv', A(2, 6)); fuege(g, u, film); g.setIndex(R); this.leib = mesh(g); }
    if (!G.length) return; const neu = new Map(), V = []; for (const i of G) if (!neu.has(i)) { neu.set(i, V.length); V.push(i); } const m = V.length, P = new Float32Array(3 * m), Nn = new Float32Array(3 * m), uv = new Float32Array(2 * m), U = new Uint8Array(12 * m), Fi = new Uint8Array(4 * m); V.forEach((i, k) => { for (let c = 0; c < 3; c++) { P[3 * k + c] = f[8 * i + c]; Nn[3 * k + c] = f[8 * i + 3 + c]; } uv[2 * k] = f[8 * i + 6]; uv[2 * k + 1] = f[8 * i + 7]; U.set(u.subarray(12 * i, 12 * i + 12), 12 * k); Fi.set(film.subarray(4 * i, 4 * i + 4), 4 * k); });
    const D = {}; for (const s of Mi.namen) { const d = new Float32Array(3 * m), q = Mi.je[s]; let da = 0; V.forEach((i, k) => { for (let a = 0; a < 4; a++) { const j = nah[4 * i + a], g = gew[4 * i + a]; if (j < 0 || !g) continue; for (let c = 0; c < 3; c++) { d[3 * k + c] += q[3 * j + c] * g * Mi.qd; da += abs(q[3 * j + c]); } } }); if (da) { const L = []; for (let k = 0; k < m; k++) if (abs(d[3 * k]) + abs(d[3 * k + 1]) + abs(d[3 * k + 2]) > 2e-6) L.push(k); D[s] = { i: Int32Array.from(L), d: Float32Array.from(L.flatMap(k => [d[3 * k], d[3 * k + 1], d[3 * k + 2]])) }; } }
    const eins = new Map(), gl = new Int32Array(m); for (let k = 0; k < m; k++) { const s = `${Math.round(P[3 * k] * 4e4)},${Math.round(P[3 * k + 1] * 4e4)},${Math.round(P[3 * k + 2] * 4e4)}`, v = eins.get(s); if (v === undefined) eins.set(s, k); gl[k] = v ?? k; }
    const g = new THREE.InstancedBufferGeometry(), pa = new THREE.BufferAttribute(P.slice(), 3), na = new THREE.BufferAttribute(Nn.slice(), 3); pa.setUsage(THREE.DynamicDrawUsage); na.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); fuege(g, U, Fi); const ix = Uint16Array.from(G, i => neu.get(i)); g.setIndex(new THREE.BufferAttribute(ix, 1)); this.kopf = { mesh: mesh(g), P, N: Nn, D, gl, ix, pa, na, N0: null, stand: '' }; this.kopf.N0 = this.flaechen(P);
  }
  flaechen(P, Q) {
    const { gl, ix } = this.kopf, n = P.length; Q ||= new Float32Array(n); Q.fill(0);
    for (let q = 0; q < ix.length; q += 3) { const i = ix[q], j = ix[q + 1], k = ix[q + 2], a = 3 * i, b = 3 * j, c = 3 * k, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, d = 3 * gl[i], e = 3 * gl[j], g = 3 * gl[k]; Q[d] += x; Q[d + 1] += y; Q[d + 2] += z; Q[e] += x; Q[e + 1] += y; Q[e + 2] += z; Q[g] += x; Q[g + 1] += y; Q[g + 2] += z; }
    for (let i = 0; i < n; i += 3) { const x = Q[i], y = Q[i + 1], z = Q[i + 2], l = 1 / (sqrt(x * x + y * y + z * z) || 1); Q[i] = x * l; Q[i + 1] = y * l; Q[i + 2] = z * l; } return Q;
  }
  zeichneMiene() {
    const K = this.kopf; if (!K) return; const an = []; let key = ''; for (const s in this.gesicht) { const w = Math.round(this.gesicht[s] * 128) / 128; if (w && K.D[s]) { an.push([s, w]); key += s + w; } } if (key === K.stand) return; K.stand = key;
    const P = K.pa.array, N = K.na.array, N1 = K.N, N0 = K.N0, gl = K.gl; P.set(K.P); for (const [s, w] of an) { const { i, d } = K.D[s]; for (let q = 0, e = 0; q < i.length; q++, e += 3) { const k = 3 * i[q]; P[k] += d[e] * w; P[k + 1] += d[e + 1] * w; P[k + 2] += d[e + 2] * w; } }
    const Q = K.Q = this.flaechen(P, K.Q); for (let i = 0; i < N.length; i += 3) { const e = 3 * gl[i / 3], x = N1[i] + Q[e] - N0[e], y = N1[i + 1] + Q[e + 1] - N0[e + 1], z = N1[i + 2] + Q[e + 2] - N0[e + 2], l = 1 / (sqrt(x * x + y * y + z * z) || 1); N[i] = x * l; N[i + 1] = y * l; N[i + 2] = z * l; } K.pa.needsUpdate = K.na.needsUpdate = true;
  }

  // ---------- Regie ----------
  stelle(x, z, drehung = this.drehung, y) { const weit = this.boden && hypot(x - this.boden.x, z - this.boden.z) > 0.4; this.x = x; this.z = z; this.drehung = drehung; if (weit) this.platz(this.boden.r, this.boden.vorn); const H = this.stage.terrain?.heightAt; this.y = y ?? (H ? this.stage.terrain.heightAt(x, z) : 0); return this; }
  spiele(b, { ab = 0, tempo = 1, schleife, uebergang = 0.35 } = {}) {
    const q = bewegung(b, this.rolle), jetzt = this.lauf; if (jetzt && uebergang > 0) this.alt = this.alt && this.misch < 1 || this.griffe?.length ? { p: kopie(this.fest || this.roh) } : jetzt; else this.alt = null; // mitten im Übergang neu begonnen, oder eine Hand hing an einem Ding: aus der Haltung heraus, die gerade zu sehen ist
    this.misch = this.alt ? 0 : 1; this.mischzeit = uebergang; this.lauf = { q, t: ab, tempo, schleife: schleife ?? q.schleife ?? false, durch: 0, spur: {} }; this.dauer = q.dauer / tempo; this.fertig = false; this.hart = !this.alt; return this;
  }
  // Ohne Angabe gehört der Blick wieder dem Auftritt
  blick(punkt, staerke = 1, tempo = 1) { this.frei = punkt !== undefined; return this.frei ? this.schau(punkt, staerke, tempo) : this; }
  schau(punkt, staerke = 1, tempo = 1) { this.ziel = punkt; this.staerke = punkt ? staerke : 0; this.blicktempo = tempo; return this; }
  miene(m, dauer = 0.35) { this.wunsch = { ...LEERE_MIENE(), ...m }; this.mienentempo = max(0.02, dauer); return this; }
  atmen(tiefe) { this.atemziel = tiefe; return this; }
  // Gegenstand in die Hand, an den Gürtel ('scheide'), auf den Boden ({ at: [x, y, z], r: [neigung, drehung, rollen] } im Raum der Figur) oder weg (null)
  nimm(was, hand = 'R', { in: zeit = 0.18, griff } = {}) {
    if (was === null) { for (const [k, d] of this.dinge) if (d.ort === hand) this.nimm(k, null); return this; }
    const name = typeof was === 'string' ? was : was.name || was.uuid; let d = this.dinge.get(name);
    if (!d) { const eigen = name === 'schwert' && this.knochenDa.has(B.WH); d = { name, eigen, obj: eigen ? null : typeof was === 'string' ? ding(was, this.nah) : was, ort: null, R: ID, t: [0, 0, 0], von: null, neu: 1 }; if (d.obj) { d.obj.matrixAutoUpdate = false; d.obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.enable(this.ebene); } }); this.gruppe.add(d.obj); } this.dinge.set(name, d); }
    d.von = d.ort !== null && hand !== null && zeit > 0 ? { R: d.R, t: d.t } : null; d.neu = d.von ? 0 : 1; d.zeit = zeit; d.ort = hand; if (griff) d.griff = griff; if (d.obj) d.obj.visible = hand !== null; return this;
  }
  // Zu Fuß geradeaus zu einem Punkt. Die Schritte zählen nach dem Weg, nicht nach der Zeit, deshalb rutscht kein Fuß. tempo in Einheiten je Sekunde (1 Einheit = 1,85 m)
  gehe(x, z, { tempo = 0.72, art = 'walk', dann = 'stehen', drehung } = {}) { this.gang = { x, z, tempo, dann, drehung, v: 0 }; return this.spiele(art, { uebergang: 0.45, schleife: true, tempo: 0 }); }
  schreite(dt) {
    const g = this.gang; if (!g || !dt) return; const dx = g.x - this.x, dz = g.z - this.z, w = hypot(dx, dz), hin = w > 0.06 ? atan2(dx, dz) : this.drehung, dreh = (soll, k) => { let d = (soll - this.drehung) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; this.drehung += cl(d, -k * dt, k * dt); return abs(d); };
    if (g.da) { if (g.drehung === undefined || dreh(g.drehung, 1.8) < 0.01) this.gang = null; return; } const schief = dreh(hin, 2.6), v = min(g.tempo * (1 - sm(schief, 0.5, 1.4) * 0.8), sqrt(2 * 0.9 * max(0, w - 0.01)) + 0.03); g.v += cl(v - g.v, -1.6 * dt, 1.1 * dt); const s = min(w, g.v * dt); this.x += sin(this.drehung) * s; this.z += cos(this.drehung) * s; const H = this.stage.terrain; if (H?.heightAt) this.y = H.heightAt(this.x, this.z);
    const L = this.lauf, q = L.q; if (q.gait) L.t += s / (q.gait * this.groesse) * q.dauer; if (w < 0.03) { g.da = true; this.spiele(g.dann, { uebergang: 0.5 }); }
  }
  // Zertretener Boden unter der Figur und vor ihr, wo meist die Kamera steht: Erde statt kniehoher Halme. Nur im Bild (Wegekanal des Geländes), die Simulation merkt nichts. platz(0) stellt den alten Boden wieder her
  platz(r = 4, vorn = 3) {
    const L = this.stage.terrain?.land; if (this.boden) { zertreten(this.boden.L, this, null); this.boden = null; } if (!L?.road || !L.wQ || !(r > 0)) return this;
    const { E, M } = L, fx = sin(this.drehung), fz = cos(this.drehung), neu = new Map(), R = 1.35 * r + vorn + 2; for (let j = floor(this.z - R); j <= this.z + R; j++) for (let i = floor(this.x - R); i <= this.x + R; i++) { const k = (j + M) * E + i + M; if (i + M < 0 || i + M >= E || j + M < 0 || j + M >= E) continue; const x = i + 0.5 - this.x, z = j + 0.5 - this.z, w = cl(x * fx + z * fz, 0, vorn), d = hypot(x - fx * w, z - fz * w), v = 205 * (1 - sm(d, r * 0.7, r + 0.9 + 0.35 * r)); if (v > 1) neu.set(k, v); }
    zertreten(L, this, neu); this.boden = { L, r, vorn, x: this.x, z: this.z }; return this;
  }
  // Kleine Kulisse zum Auftritt: Mauerstück mit Steinhaufen, Zeichentisch. d.kulisse(true) stellt sie um die Figur, d.kulisse(false) räumt sie weg. Die Regie darf stattdessen eigene Bauten nehmen, Maße stehen in auftritte.js
  kulisse(an = true) { this.umgebung?.removeFromParent(); this.umgebung = null; if (!an) return this; const k = kulisse(typeof an === 'string' ? an : this.rolle, this.nah); if (k) { k.matrixAutoUpdate = false; k.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.layers.enable(this.ebene); } }); this.umgebung = k; this.gruppe.add(k); if (!this.boden) this.platz(); } return this; }
  hat(hand) { for (const d of this.dinge.values()) if (d.ort === hand || d.ort === 'B') return d; return null; }
  // Weltpunkt des Gesichts oder einer Hand, für Kamera und Schärfe
  ort(was = 'gesicht') { const M = this.M, b = was === 'gesicht' ? B.HEAD : was === 'handL' ? B.HAL : was === 'handR' ? B.HAR : B.BRU, r = was === 'gesicht' ? [0, 0.8825, 0.07] : was === 'handL' ? [J[B.HAL][0], 0.41, 0] : was === 'handR' ? [J[B.HAR][0], 0.41, 0] : [0, 0.70, 0.05]; return this.welt(knochen(M, b, r), new THREE.Vector3()); }
  welt(p, v = new THREE.Vector3()) { const c = cos(this.drehung), s = sin(this.drehung), k = this.groesse; return v.set(this.x + (p[0] * c + p[2] * s) * k, this.y + p[1] * k, this.z + (p[2] * c - p[0] * s) * k); }
  modell(v) { const c = cos(this.drehung), s = sin(this.drehung), k = 1 / this.groesse, x = v.x - this.x, y = v.y - this.y, z = v.z - this.z; return [(x * c - z * s) * k, y * k, (x * s + z * c) * k]; }

  // ---------- Ein Bild ----------
  // stumm: nur rechnen, nichts zur Grafikkarte schicken. Zum Vorspulen, das letzte Bild dann ohne
  schritt(dt, stumm = false) {
    dt = min(dt, 0.1); this.stumm = stumm; this.t += dt; this.schreite(dt); let p = this.haltung(dt); this.leben(p, dt); this.schaue(p, dt); this.kipp = this.hart ? this.kippF.setze(this.kippZiel) : this.kippF.zu(this.kippZiel, dt, 5); this.greife(p); this.fest = p; this.schwinge(p, dt); if (!p.sitzt) becken(p, p.pel[1], 0.998, 0.0012); this.p = p;
    const alt = RIG.fein; RIG.fein = 1; try { solve(p, this.M); } finally { RIG.fein = alt; } this.hart = false; this.setzeDinge(p, dt); this.gesichter(dt); if (!stumm) this.ausgeben(); return this;
  }
  haltung(dt) {
    const an = (L, dt) => { if (L.p) return kopie(L.p); const q = L.q; L.t += dt * L.tempo; let t = L.t; if (L.schleife) { if (t >= q.dauer) { const n = floor(t / q.dauer); L.durch += n; t = L.t = t - n * q.dauer; L.spur = {}; } } else if (t > q.dauer) t = q.dauer; const p = pose(); q.f(p, q.dauer ? t / q.dauer : 0, t, this); return einraum(festigen(p)); };
    let p = an(this.lauf, dt); if (!this.lauf.schleife && this.lauf.t >= this.lauf.q.dauer) this.fertig = true; if (this.misch < 1) { this.misch = min(1, this.misch + dt / max(0.01, this.mischzeit)); const q = an(this.alt, dt), w = sm(this.misch), tr = p.tr, tl = p.tl; if (!p.tr !== !q.tr) q.tr = p.tr; if (!p.tl !== !q.tl) q.tl = p.tl; p = mische(q, p, w); p.tr = tr && p.tr; p.tl = tl && p.tl; if (this.misch >= 1) this.alt = null; }
    this.regie(this.lauf); this.roh = kopie(p); return p;
  }
  // Spuren eines Auftritts: Blick, Miene, Atem, Dinge und Griffe folgen der Zeit
  regie(L) {
    const q = L.q, t = min(L.t, q.dauer), neu = (name, fn) => { const S = q[name]; if (!S) return; let i = -1; while (i + 1 < S.length && t >= S[i + 1][0]) i++; for (let k = (L.spur[name] ?? -1) + 1; k <= i; k++) fn(S[k]); L.spur[name] = max(i, L.spur[name] ?? -1); };
    if (!this.frei) neu('blick', ([, z, k = 1, tempo = 1]) => this.schau(z, k, tempo)); neu('mienen', ([, m, d]) => this.miene(m, d)); neu('atem', ([, a]) => this.atmen(a)); neu('dinge', ([, was, hand, o]) => { if (!(o?.runde > L.durch)) this.nimm(was, hand, o); }); neu('klang', ([, k, o]) => this.klang?.(k, this.ort('handR'), o));
    this.griffe = q.griffe ? q.griffe.map(([a, b, hand, was, ein = 0.25, aus = 0.2]) => ({ hand, was, w: sm(t, a, a + ein) * (1 - sm(t, b - aus, b)) * sm(this.misch) })).filter(g => g.w > 0) : null; this.zug = q.zug ? q.zug(t) : this.zug; this.kippZiel = q.kipp ? q.kipp(t) : 0; if (q.brille) this.brille = q.brille(t); if (q.bahn) for (const k in q.bahn) { const d = this.dinge.get(k); if (d && d.ort && typeof d.ort === 'object') Object.assign(d.ort, q.bahn[k](t)); } this.neige = q.neige ? q.neige(t) : null;
  }
  // Atem, Gewicht, feines Schwanken
  leben(p, dt) {
    const q = this.lauf.q, k = q.ruhe ?? 1, A = this.atemtiefe.zu(this.atemziel * (q.atmet ?? 1), dt, 0.7), rate = 0.20 + 0.05 * A; this.atemphase = (this.atemphase + dt * rate) % 1; const u = this.atemphase, b = A * (u < 0.42 ? sm(u / 0.42) : 1 - sm((u - 0.42) / 0.50)) * 2 - A, t = this.t; this.atemzug = b; // ein kürzer als aus, danach eine kleine Pause
    p.bru = p.bru ? [...p.bru] : [0, 0, 0]; p.bru[0] -= 0.020 * b; p.tor[0] += 0.007 * b; p.head[0] += 0.010 * b; p.pel[1] += 0.0010 * b; const h = 0.020 * b; p.cL = [(p.cL?.[0] || 0) + h, (p.cL?.[1] || 0) - 0.010 * b]; p.cR = [(p.cR?.[0] || 0) + h, (p.cR?.[1] || 0) - 0.010 * b];
    p.pel[0] += 0.0030 * k * welle(t * 0.55, 1); p.pel[2] += 0.0026 * k * welle(t * 0.47, 2); p.pelR[2] += 0.007 * k * welle(t * 0.55, 1.2); p.tor[1] += 0.010 * k * welle(t * 0.40, 3); p.head[0] += 0.010 * k * welle(t * 0.80, 4); p.head[1] += 0.014 * k * welle(t * 0.62, 5); p.head[2] += 0.010 * k * welle(t * 0.50, 6);
    for (const [s, e] of [['hL', 7], ['hR', 8]]) if (p[s]) { p[s] = [...p[s]]; p[s][0] += 0.0016 * k * welle(t * 0.9, e); p[s][1] += 0.0016 * k * welle(t * 0.8, e + 2); }
    if (this.lauf.q.last) { this.lastwechsel -= dt; if (this.lastwechsel < 0) { this.lastwechsel = 4.5 + 5 * this.w(); this.lastziel = -Math.sign(this.lastziel || 1) * (0.55 + 0.45 * this.w()); } } this.gewicht = this.last.zu(this.lastziel, dt, 0.33, 1);
  }
  // Augen zuerst, dann der Kopf, zuletzt die Schultern
  schaue(p, dt) {
    if (this.hart) this.blickKraft.setze(this.staerke); const k = this.blickKraft.zu(this.staerke, dt, 1.6 * (this.blicktempo || 1)); let z = this.ziel; if (z?.isCamera) z = z.getWorldPosition(new THREE.Vector3()); else if (z === 'kamera') { const c = this.stage.camera || this.stage.engine?.camera; z = c ? c.getWorldPosition(new THREE.Vector3()) : null; } else if (Array.isArray(z)) z = z[3] === 'figur' ? this.welt(z) : new THREE.Vector3(...z);
    const R = rumpf(p), kopf0 = eul(p.head), grund = euler(kopf0); let ty = 0, tx = 0, da = z ? 1 : 0; if (z) { const v = app(inv(R.Rb), sub(this.modell(z), R.in([0, 0.878, 0.05]))); ty = atan2(v[0], v[2]); tx = -atan2(v[1], hypot(v[0], v[2])); this.fern = len(v); if (abs(ty) > 2.6) da = 0; this.zuletzt = [ty, tx]; } else if (this.zuletzt) [ty, tx] = this.zuletzt; void da;
    // Schultern gehen ein Stück mit, wenn es weit zur Seite geht
    const leib = this.leibY.zu(k * cl(ty * 0.22, -0.30, 0.30) * sm(abs(ty), 0.25, 0.9), dt, 0.9 * (this.blicktempo || 1)); p.tor[1] += leib; ty -= leib;
    const weich = (v, frei) => Math.sign(v) * max(0, abs(v) - frei * sm(abs(v), 0, 0.5)), ky = cl(weich(ty, 0.10), -1.15, 1.15), kx = cl(weich(tx, 0.06), -0.62, 0.55); // kleine Wege machen allein die Augen
    const hz = 1.35 * (this.blicktempo || 1); if (this.hart) { this.kopfY.setze(lerp(grund[1], ky, k)); this.kopfX.setze(lerp(grund[0], kx, k)); } const y = this.kopfY.zu(lerp(grund[1], ky, k), dt, hz, 0.95), x = this.kopfX.zu(lerp(grund[0], kx, k), dt, hz, 0.95), roll = grund[2] * (1 - 0.6 * k) - 0.10 * (y - grund[1]) * k; p.head = [x, y, roll]; p.nek = [(p.nek?.[0] || 0), (p.nek?.[1] || 0), (p.nek?.[2] || 0)];
    // Augen: Rest des Weges, schnelle Sprünge, dazwischen kleine
    this.sprung -= dt; if (this.sprung < 0) { this.sprung = 0.35 + 1.6 * this.w() ** 2; const g = 0.012 + 0.030 * (1 - k); this.sprungY = (this.w() - 0.5) * 2 * g; this.sprungX = (this.w() - 0.5) * 1.4 * g; } const ay = cl((z || k > 0.02 ? ty - y : 0) * max(k, z ? 0.0 : 0) + this.sprungY, -0.42, 0.42), ax = cl((z || k > 0.02 ? tx - x : 0) * k + this.sprungX + (k < 0.5 ? (1 - 2 * k) * (this.lauf.q.senk ?? 0.04) : 0), -0.24, 0.40), e = 1 - exp(-dt / 0.028); if (abs(ay - this.augeY) + abs(ax - this.augeX) > 0.30 && this.blinzelt < 0 && this.blinzel > 0.4 && this.blinzel < 60) this.blinzel = 0; this.augeY += (ay - this.augeY) * e; this.augeX += (ax - this.augeX) * e;
  }
  // Hände, die an etwas liegen (Schwertgriff in der Scheide, Stein, Kante): das Ziel kommt vom Ding, nicht aus der Haltung
  greife(p) {
    for (const d of this.dinge.values()) if (d.ort === 'R') { p.tr ||= {}; if (d.name === 'schwert' && !p.tr.r) p.tr = { r: [2.42, -0.16, 0], m: 1, gR: 0 }; } else if (d.ort === 'L') p.tl ||= {}; // ein blankes Schwert trägt man gesenkt, die Spitze vor den Füßen
    if (!this.griffe) return; const R = rumpf(p); for (const g of this.griffe) {
      const s = g.hand, d = this.dinge.get(g.was), L = this.lauf, W = !d && L.q.bahn?.[g.was]; let S; if (W) S = { R: null, t: W(min(L.t, L.q.dauer)).at }; else if (d) S = typeof d.ort === 'object' && d.ort !== null || d.ort === 'scheide' ? this.sitz(d, R) : { R: d.R, t: d.t }; else if (Array.isArray(g.was)) S = { R: null, t: g.was[3] ? g.was.slice(0, 3) : R.in(g.was) }; else if (g.was === 'brille') { const H = mul(R.Rb, eul(p.head)), N = mixR(R.Rb, H, 0.5), tn = R.in(J[B.NEK]), th = add(tn, app(N, sub(J[B.HEAD], J[B.NEK]))); S = { R: null, t: add(th, app(H, sub([-0.0670, 0.8725 - TIEF + 0.004 * (this.brille || 0), 0.1060], J[B.HEAD]))) }; } else if (g.was === 'scheidenmund') S = this.scheide(R, 0.012, 1); else continue;
      let t = S.t; const gr = d?.obj?.userData.griffe?.[s]; if (gr) t = add(t, app(S.R, gr)); const h = R.aus(t); p['h' + s] = p['h' + s].map((v, i) => i < 3 ? lerp(v, h[i], g.w) : 0); if (g.was === 'schwert' && s === 'R') { const soll = S.R, ist = p.tr && p.tr.r ? (p.tr.m ? eul(p.tr.r) : mul(R.Rb, eul(p.tr.r))) : soll; p.tr = { ...(p.tr || {}), r: euler(mixR(ist, soll, g.w)), m: 1, gR: 0 }; }
    }
  }
  // Mantel und Rock schwingen nach
  schwinge(p, dt) {
    const [a, b, c] = this.mantel, dreh = p.pelR[1] + p.tor[1] + this.drehung, neig = p.tor[0] + p.pelR[0], alt = this.letzt || { dreh, neig, x: this.x, z: this.z, px: p.pel[0], pz: p.pel[2] }, i = dt > 0 ? 1 / dt : 0, vd = (dreh - alt.dreh) * i, vn = (neig - alt.neig) * i, vx = (p.pel[0] - alt.px) * i, vz = (p.pel[2] - alt.pz) * i + hypot(this.x - alt.x, this.z - alt.z) * i / this.groesse; this.letzt = { dreh, neig, x: this.x, z: this.z, px: p.pel[0], pz: p.pel[2] };
    if (!dt && !this.t || this.hart) { a.setze(p.cape[0]); b.setze(p.cape[1]); c.setze(p.cape[2]); } else { p.cape = [a.zu(cl(p.cape[0] + 0.30 * abs(vd) * 0.3 + 0.35 * vz - 0.10 * vn, -0.05, 1.0), dt, 1.1, 0.38), b.zu(cl(p.cape[1] - 0.10 * vd - 0.5 * vx, -0.5, 0.5), dt, 1.0, 0.34), c.zu(cl(p.cape[2] + 0.12 * vz + 0.05 * abs(vd), -0.2, 0.8), dt, 1.5, 0.34)]; p.cape[0] += 0.012 * welle(this.t * 1.3, 11); p.cape[1] += 0.016 * welle(this.t * 1.1, 12); }
  }
  // Scheide am Gürtel, Mund in Taillenhöhe. weg = wie weit das Schwert heraus ist (Einheiten), dreh = Klinge nach unten
  scheide(R, weg = 0) { const n = [0, cos(0.349), sin(0.349)], z = norm([-0.50, 0.50, 0.70]), k = this.kipp || 0, a = norm([n[0] + (z[0] - n[0]) * k, n[1] + (z[1] - n[1]) * k, n[2] + (z[2] - n[2]) * k]), q = bogen(n, a), P = [0.112, 0.572, 0.006], m = add(P, app(q, sub([0.118, 0.560, 0.004], P))), M = mul(q, Rx(0.349)), o = [0, weg, 0], tr = add(m, app(M, o)); return { R: mul(R.Rp, M), t: add(R.tp, app(R.Rp, sub(tr, J[B.PEL]))), q }; }
  sitz(d, R) {
    const o = d.ort; if (o === 'scheide') { const S = this.scheide(R, 0.053 + this.zug * 0.42); return { R: mul(S.R, Rx(PI)), t: S.t }; } if (o && typeof o === 'object') return { R: eul(o.r || [0, 0, 0]), t: o.at };
    if (o === 'B') { const M = this.M, k = B.HND * 12; return { R: [M[k], M[k + 1], M[k + 2], M[k + 4], M[k + 5], M[k + 6], M[k + 8], M[k + 9], M[k + 10]], t: [M[k + 3], M[k + 7], M[k + 11]] }; } const k = (o === 'L' ? B.TL : B.TR) * 12, M = this.M; return { R: [M[k], M[k + 1], M[k + 2], M[k + 4], M[k + 5], M[k + 6], M[k + 8], M[k + 9], M[k + 10]], t: [M[k + 3], M[k + 7], M[k + 11]] };
  }
  setzeDinge(p, dt) {
    const R = rumpf(p), M = this.M, put = (b, q) => { for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[b * 12 + i * 4 + j] = q.R[3 * i + j]; M[b * 12 + i * 4 + 3] = q.t[i]; } };
    if (this.knochenDa.has(B.X3)) { const { q } = this.scheide(R), P = [0.112, 0.572, 0.006], D = mul(R.Rp, q); put(B.X3, { R: D, t: sub(add(R.tp, app(R.Rp, sub(P, J[B.PEL]))), app(D, P)) }); }
    { const k = B.HEAD * 12, o = B.X1 * 12, h = 0.0042 * (this.brille - 1) - TIEF, v = 0.0016 * (1 - this.brille) + 0.0004; for (let i = 0; i < 3; i++) { for (let j = 0; j < 4; j++) M[o + 4 * i + j] = M[k + 4 * i + j]; M[o + 4 * i + 3] += M[k + 4 * i + 1] * h + M[k + 4 * i + 2] * v; } }
    for (const d of this.dinge.values()) {
      if (d.ort === null) { if (d.eigen) for (let i = 0; i < 12; i++) M[B.WH * 12 + i] = 0; continue; } let q = this.sitz(d, R); if (d.neu < 1) { d.neu = min(1, d.neu + dt / d.zeit); const w = sm(d.neu); q = { R: mixR(d.von.R, q.R, w), t: d.von.t.map((v, i) => lerp(v, q.t[i], w)) }; } d.R = q.R; d.t = q.t; if (d.eigen) put(B.WH, q); else { const h = d.obj.userData.halt; let r = q.R, t = q.t; if (h && (d.ort === 'B' || typeof d.ort === 'string') && h[d.ort]) { const e = h[d.ort]; r = mul(q.R, eul(e.r || [0, 0, 0])); t = add(q.t, app(q.R, e.t || [0, 0, 0])); d.R = r; d.t = t; } this.matrix(d.obj.matrix, r, t); d.obj.matrixWorldNeedsUpdate = true; }
    }
  }
  matrix(m, R, t, k = 1) { const c = cos(this.drehung), s = sin(this.drehung), g = this.groesse, W = [c, 0, s, 0, 1, 0, -s, 0, c], Q = mul(W, R), o = this.welt(t); g * k; return m.set(Q[0] * g * k, Q[1] * g * k, Q[2] * g * k, o.x, Q[3] * g * k, Q[4] * g * k, Q[5] * g * k, o.y, Q[6] * g * k, Q[7] * g * k, Q[8] * g * k, o.z, 0, 0, 0, 1); }
  // Miene, Blinzeln, Lider folgen dem Blick
  gesichter(dt) {
    const G = this.gesicht, W = this.wunsch, e = 1 - exp(-dt / (this.mienentempo * 0.45)), lidG = G.lidMiene ?? 0; for (const k in W) if (k !== 'lid') G[k] += (W[k] - G[k]) * e; const lidM = lidG + (W.lid - lidG) * e; Object.defineProperty(G, 'lidMiene', { value: lidM, writable: true, enumerable: false, configurable: true });
    this.blinzel -= dt; if (this.blinzel <= 0 && this.blinzelt < 0) this.blinzelt = 0; let b = 0; if (this.blinzelt >= 0) { this.blinzelt += dt; const t = this.blinzelt; b = t < 0.07 ? sm(t / 0.07) : t < 0.10 ? 1 : 1 - sm((t - 0.10) / 0.16); if (t > 0.27) { this.blinzelt = -1; this.blinzel = this.w() < 0.14 ? 0.12 : 1.8 + 4.2 * this.w(); } }
    const runter = cl(this.augeX * 1.15 + 0.02, -0.12, 0.50), L = cl(max(b, lidM + 0.75 * max(0, runter) * (1 - lidM)), 0, 1); G.lid = L; G.weit = max(G.weit, 0); if (this.A) this.A.lid.value = L; const at = this.atemzug || 0; G.atem = max(G.atem, 0); if (this.kopf && !this.stumm) { const alt = { ...G }; for (const k in this.R.ruhe) G[k] = cl(G[k] + this.R.ruhe[k], 0, 1); G.teilen = cl(G.teilen + 0.06 * max(0, at - 0.6), 0, 1); this.zeichneMiene(); Object.assign(G, alt); }
  }
  ausgeben() {
    this.tex.image.data.set(this.M, WID * 4); this.tex.needsUpdate = true; const I = this.inst; I[0] = this.x; I[1] = this.y; I[2] = this.z; I[3] = this.drehung; I[7] = this.groesse; this.ib.needsUpdate = true; const S = this.stage.engine?.atmos?.sun; if (S) this.W.sonne.value = S.intensity;
    if (this.augen.length) { const D = this.A.dreh.value, m = mul(Ry(this.augeY), Rx(this.augeX)); D.set(...m); const M = this.M, k = B.HEAD * 12, R = [M[k], M[k + 1], M[k + 2], M[k + 4], M[k + 5], M[k + 6], M[k + 8], M[k + 9], M[k + 10]]; const nah = this.blickKraft.x / max(0.35, this.fern || 99); for (const a of this.augen) { this.matrix(a.mesh.matrix, mul(R, Ry(-a.m[0] * nah)), knochen(M, B.HEAD, a.m), a.r); a.mesh.matrixWorldNeedsUpdate = true; } }
    if (this.umgebung) { this.matrix(this.umgebung.matrix, ID, [0, 0, 0]); this.umgebung.matrixWorldNeedsUpdate = true; } this.gruppe.updateMatrixWorld(true); this.nah?.stelle(this.x, this.y + 0.5 * this.groesse, this.z);
  }
  weg() { this.platz(0); this.gruppe.removeFromParent(); this.gruppe.traverse(o => { if (o.isMesh && !this.dinge.size) o.geometry.dispose(); }); this.leib?.geometry.dispose(); this.kopf?.mesh.geometry.dispose(); this.augenNetz?.dispose(); this.augenMat?.dispose(); this.mat.dispose(); this.tex.dispose(); this.nah?.weg(); this.dinge.clear(); }
}

const knochen = (M, b, r) => { const k = b * 12; return [0, 1, 2].map(i => M[k + 4 * i] * r[0] + M[k + 4 * i + 1] * r[1] + M[k + 4 * i + 2] * r[2] + M[k + 4 * i + 3]); };
const bogen = (a, b) => { const k = cross(a, b), l = len(k), c = dot(a, b); if (l < 1e-6) return ID; const [x, y, z] = norm(k), s = l, t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
// Zertretener Boden aller Darsteller eines Geländes. Jede Kachel merkt sich den Stand davor und zeigt den stärksten Tritt, so bleibt nichts liegen, egal in welcher Reihenfolge Nachbarn abgehen
const BODEN = new WeakMap();
function zertreten(L, wer, neu) {
  let S = BODEN.get(L); if (!S) BODEN.set(L, S = { vor: new Map(), wer: new Map() }); const K = new Set([...(S.wer.get(wer)?.keys() || []), ...(neu?.keys() || [])]); if (neu) S.wer.set(wer, neu); else S.wer.delete(wer);
  for (const k of K) { if (!S.vor.has(k)) S.vor.set(k, L.road[k]); let v = S.vor.get(k), da = false; for (const M of S.wer.values()) if (M.has(k)) { da = true; v = max(v, M.get(k)); } if (!da) S.vor.delete(k); const x = k % L.E - L.M, z = floor(k / L.E) - L.M, i = x >= 0 && z >= 0 && x < L.N && z < L.N ? z * L.N + x : -1; L.road[k] = v; L.wQ[4 * k] = max(L.world.trail?.[i] || 0, v); }
  L.wTex.needsUpdate = true; L.version++;
}
// Kugel durch Punkte: kleinste Quadrate
function kugel(P) {
  const m = [0, 0, 0]; for (const p of P) for (let c = 0; c < 3; c++) m[c] += p[c] / P.length; const A = new Float64Array(16), b = new Float64Array(4); for (const p of P) { const q = [(p[0] - m[0]) * 100, (p[1] - m[1]) * 100, (p[2] - m[2]) * 100, 1], s = q[0] ** 2 + q[1] ** 2 + q[2] ** 2; for (let i = 0; i < 4; i++) { b[i] += q[i] * s; for (let j = 0; j < 4; j++) A[4 * i + j] += q[i] * q[j]; } }
  for (let i = 0; i < 4; i++) { let k = i; for (let j = i + 1; j < 4; j++) if (abs(A[4 * j + i]) > abs(A[4 * k + i])) k = j; if (abs(A[4 * k + i]) < 1e-12) return null; for (let c = 0; c < 4; c++) [A[4 * i + c], A[4 * k + c]] = [A[4 * k + c], A[4 * i + c]]; [b[i], b[k]] = [b[k], b[i]]; for (let j = 0; j < 4; j++) if (j !== i) { const f = A[4 * j + i] / A[4 * i + i]; for (let c = i; c < 4; c++) A[4 * j + c] -= f * A[4 * i + c]; b[j] -= f * b[i]; } }
  const x = [0, 1, 2, 3].map(i => b[i] / A[5 * i]), c = [x[0] / 2, x[1] / 2, x[2] / 2], r2 = x[3] + c[0] ** 2 + c[1] ** 2 + c[2] ** 2; if (!(r2 > 0)) return null; const r = sqrt(r2) / 100, M = c.map((v, i) => v / 100 + m[i]); let f = 0; for (const p of P) f += abs(hypot(p[0] - M[0], p[1] - M[1], p[2] - M[2]) - r) / P.length; return { m: M, r, fehler: f };
}
// Wo ein Bart wächst: Oberlippe, Kinn, Kiefer bis zu den Schläfen, nicht auf den Lippen
function bartzone({ mund, breite, nase }) {
  const my = mund[1], L = [[0, nase[1] - 0.004], [16, my + 0.0085], [34, my + 0.0055], [52, my + 0.0165], [66, my + 0.032], [78, 0.880], [86, 0.876], [94, 0.840]], wange = a => { let i = 0; while (i < L.length - 2 && a > L[i + 1][0]) i++; return lerp(L[i][1], L[i + 1][1], sm(a, L[i][0], L[i + 1][0])); };
  return (x, y, z) => { const a = atan2(abs(x), z - 0.022) / PI * 180; return a > 98 ? 0 : sm(wange(a) - y, -0.005, 0.006) * (1 - sm(a, 88, 98)) * sm(y - 0.800, -0.012, 0.004) * sm(hypot(x / (breite * 0.95), (y - my + 0.0005) / 0.0058), 0.75, 1.3) * (1 - 0.55 * exp(-((x / 0.010) ** 2) - ((y - my + 0.0105) / 0.0035) ** 2)); };
}

// Geschorener Haarkranz: seitlich über den Ohren und am Hinterkopf, zum Scheitel hin läuft er aus, Stirn und Oberkopf bleiben blank
const RAND = [[56, 0.908], [66, 0.896], [78, 0.876], [90, 0.893], [112, 0.891], [126, 0.857], [180, 0.834]], haarkranz = (x, y, z, sb) => { const a = atan2(abs(x), z - 0.022) / PI * 180; if (a < 54) return 0; let i = 0; while (i < RAND.length - 2 && a > RAND[i + 1][0]) i++; const unten = lerp(RAND[i][1], RAND[i + 1][1], sm(a, RAND[i][0], RAND[i + 1][0])), ohr = 1 - (1 - sm(y, 0.900, 0.908)) * sm(abs(x), sb + 0.0010, sb + 0.0036); return ohr * sm(a, 54, 78) * sm(y, unten - 0.006, unten + 0.009) * (1 - sm(y, 0.912, 0.950)); };

// ---------- Bewegungen nach Namen ----------
const FERTIG = new Map();
function bewegung(b, rolle) {
  if (typeof b === 'object') return b.f ? b : vorbereiten(b); const n = b === 'auftritt' ? rolle : b, k = n; let q = FERTIG.get(k); if (q) return q;
  if (AUFTRITTE[n]) q = vorbereiten(AUFTRITTE[n]); else if (BEWEGUNG[n]) q = BEWEGUNG[n]; else if (CLIPS[n]) { const c = CLIPS[n]; q = { dauer: c.dur, schleife: c.loop, gait: c.gait, f: (p, u) => { p.arm = c.arm || 0; c.f(p, u); if (!c.neu) zieh(p, MASS); } }; } else throw new Error('Bewegung fehlt: ' + n); FERTIG.set(k, q); return q;
}
