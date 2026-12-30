// Verbände im Gelände: Banner, Rechteck, Flankenzeichen, Vorschau der gezogenen Front und die Wucht von Anlauf, Aufprall, Salve und Flucht.
//   const B = new VerbandBild(stage, w, game)
//   B.event(e, w)           Ereignisse 'verband' in einen Klang, Staub und Rütteln übersetzen
//   B.bild(dt, w, g, a, sp) je Bild vor fx.update: Banner, Staub. B.zeichen(dt, w, g, O, sel) je Bild in den Anzeigen: Rechteck, Vorschau, Flanke
//   B.haltung(w, u, m)      Name der Bewegung eines Mannes im Verband (m = sein Gedächtnis in stage.mem)
//   B.gefasst(sel)          Verbände, die ganz gewählt sind: Dort ersetzen Rechteck und Banner die Ringe und Balken der einzelnen Leute
//   frontPlan(w, g, a, b, kehrt), frontBefehl(g, P, q)   Front von a nach b: planen (ändert nichts) und befehlen. Rechnen rein, laufen auch in Node
//   vorruecken(g, x, z, q, form)   Knopf „Vorrücken“ (X): alle Gewählten im Schritt nach x, z, auch die Reiter
// Regeln und Zahlen: docs/SCHLACHT.md. Alles als Instanzen: ein Zeichenaufruf je Stange, Tuch, Strich und Pflock.
import * as THREE from '../../lib/three.webgpu.js';
import { attribute, varying, uniform, positionGeometry, positionView, cameraViewMatrix, vec2, vec3, vec4, float, mix, smoothstep, step, max as tmax, abs as tabs, length, cross, fwidth } from '../../lib/three.tsl.js';
import { U } from './atmos.js';
import { visibleArcherTarget } from './archer-focus.js';
import { REL } from './overlay.js';
import { pull } from './fx.js';
import { lin } from './kit.js';
import { TEAM } from '../data/teams.js';
import { ANIM } from '../data/kinds.js';
import { UNITS } from '../data/units.js';
import { PARTEIEN } from '../data/parteien.js';
import { LORDS } from '../data/lords.js';
import { SCHLACHT as S } from '../data/schlacht.js';
import { verband, vorschau, platz, glieder, seite, tauglich, gattung, breite, haufen, deploymentSize, queueResult, kannSchwenken } from '../sim/verband.js';
import { bleibtOben, obenText } from '../sim/befolgen.js';
import { bannerStoffe, bannerNetz, wappenbild } from './feldbanner.js';
import { Torblick } from './torblick.js';
import { Lagezeichen, STURM } from './lagezeichen.js';
import { ketten } from './befehlskette.js';
import { LAGEZEICHEN } from '../data/lagezeichen.js';
import { stufe, wankt } from '../sim/moral.js';
import { clamp, lerp, smooth } from '../core/math.js';
import { TPS } from '../data/balance.js';
import { hash2 } from '../core/rng.js';

const { PI, sin, cos, min, max, abs, hypot, atan2, ceil, floor, exp, random } = Math;
const wink = d => atan2(sin(d), cos(d)), nach = (v, z, k) => v + (z - v) * k;

// ---------- Maße des Bildes ----------
const TUCH = { fuss: { L: 1.3, h: 0.92, form: 0 }, reiter: { L: 1.5, h: 0.78, form: 1 }, schuetzen: { L: 1.55, h: 0.8, form: 2 } }; // Banner, Schwalbenschwanz, Wimpel: Die Form nennt die Gattung
const HALTUNG = { fest: [0.05, 1], wankt: [0.5, 0.92], weicht: [0.85, 0.82], flieht: [1.22, 0.78], liegt: [1.5, 1] }; // Neigung in Bogenmaß und Länge der Stange
const STANGE = 2.9, AUFPRALL = { paar: 80, anlauf: 1, marsch: 0.7, sonst: 0.5 };                                          // paar: So viele Takte gilt derselbe Zusammenstoß als ein Ereignis
const NEUTRAL = lin('#b9ab8c'), STAUB = lin('#b7a27c'), GOLD = lin('#ffc23a'), FARBE = Object.fromEntries(Object.entries(REL).map(([k, v]) => [k, lin(v)])), FAHNE = TEAM.map(t => lin(t.fahne)), PFLOCK = lin('#8fc4ff');
const GEHT = new Set(['walk', 'run', 'ride', 'charge']), SPIESSE = new Set(['spearman', 'pikeman', 'halberdier', 'militia']), GANG = { steht: 0.15, rueck: 1.8, seit: 1.3, halten: 0.3, klar: 1.2 }; // Kacheln je Sekunde: darunter steht der Mann, darüber dreht er sich lieber um. halten in Sekunden
const WACH = { ross: 17, feind: 9 }; // Kacheln: So nah senkt die Reihe vor Reitern die Spieße, so nah nimmt Fußvolk vor Fußvolk die Waffen hoch
// Selection outlines, active footprints and up to eight dashed fronts share one buffer.
const NB = 96, NS = 6144, NP = 1024;

// ---------- Front planen ----------
// Wer steht in der Auswahl? ganze Verbände, lose Leute, die ein Fähnlein bilden können, und der Rest (Geräte, Helfer, einzeln Gewählte)
function auswahl(w, ids, split = false, layout) {
  const Z = new Map(), vb = [], los = [], rest = [], G = {}; for (const id of ids) { const u = w.unit(id); if (!u) continue; if (u.vb) Z.set(u.vb, (Z.get(u.vb) || 0) + 1); else if (tauglich(u)) (G[gattung(u)] ||= []).push(u); else rest.push(id); }
  for (const [id, n] of Z) {
    const V = verband(w, id);
    if (V && n >= deploymentSize(w, V)) { vb.push(V); continue; }
    // A drawn front can detach part of a company. Banners stay with their own ranks.
    const detach = split && V && V.ph !== 'flieht' && !wankt(V);
    for (const i of ids) {
      const u = w.unit(i);
      if (u?.vb !== id) continue;
      if (detach && u.u !== 'banner' && tauglich(u)) (G[gattung(u)] ||= []).push(u);
      else rest.push(i);
    }
  }
  // Dieselbe Teilung wie bilden() in js/sim/verband.js, nur gedacht: So zeigt die Vorschau schon die Fähnlein, die beim Loslassen entstehen
  const wings = layout === 'wings' && !vb.some(v => v.g === 'reiter') &&
    (G.fuss?.length >= S.MIN || vb.some(v => v.g === 'fuss'));
  let nr = 0; for (const g of ['fuss', 'schuetzen', 'reiter']) {
    const A = G[g]; if (!A) continue; if (A.length < S.MIN) { rest.push(...A.map(u => u.id)); continue; } const ross = g === 'reiter' ? S.ROSS : 1, H = haufen(A, g, { wings });
    for (const L of H.L) {
      const n = L.length; if (!n) continue;
      const W = breite(n, g), gl = S.GLIED * ross, offset = (glieder(n, W) - 1) * gl / 2;
      const mx = L.reduce((s, u) => s + u.x, 0) / n, mz = L.reduce((s, u) => s + u.z, 0) / n;
      // Navigation starts at the same front rank as a newly formed company.
      los.push({ id: 1e9 + nr++, ids: L.map(u => u.id), pl: L[0].pl, g, n, W, ab: S.ABSTAND.dicht * ross, gl, mx, mz,
        x: mx + sin(H.yaw) * offset, z: mz + cos(H.yaw) * offset, yaw: H.yaw });
    }
  }
  return { vb, los, rest, wings };
}
// Eine gleich breite Linie durch die Leute kann knapp hinter dem Schwenkbereich
// liegen. Nur dort auf das erste Glied einrasten, höchstens eine halbe Rotte daneben.
function durchMitte(w, v, plan, mx, mz, length) {
  if (v.n < S.MIN || v.We !== v.W || plan.W !== v.W || abs(length - v.W * v.ab) > v.ab / 2 ||
      v.bef === 'zurueck' || v.q.length || v.hin || v.zg || wankt(v)) return false;
  const spiel = min(v.ab, v.gl) / 2, weg = hypot(mx - v.x, mz - v.z);
  return weg > S.DRUCK.halten && weg <= S.DRUCK.halten + spiel && hypot(mx - v.mx, mz - v.mz) <= spiel &&
    plan.x === mx && plan.z === mz && plan.p.every(p => p[2]) &&
    abs(wink(plan.yaw - v.yaw)) >= S.RUHE.front * PI / 180 && kannSchwenken(w, v, v.x, v.z, plan.yaw);
}
// a = erster Flügel, b = zweiter Flügel (oder gleich a: Breiten bleiben). kehrt dreht die Front um. → Plan oder null, wenn niemand ein Fähnlein ist
export function frontPlan(w, g, a, b, kehrt, layout, amOrt = true) {
  const ids = g.soldiers, Q = auswahl(w, ids, true, layout), L = [...Q.vb, ...Q.los]; if (!L.length) return null; const N = w.N - 2, k = q => [clamp(q.x, 1, N), clamp(q.z, 1, N)], [x, z] = k(a), [x2, z2] = k(b);
  // Die Front steht immer auf der gezogenen Linie. Feinde in Sicht entscheiden nur, welche ihrer beiden Seiten vorn ist, sonst schaut sie weg vom jetzigen Standort. R kehrt sie um. Nur ein Tipp ohne Zug schaut geradewegs zum Feind
  let fx = 0, fz = 0, n = 0; const mx = (x + x2) / 2, mz = (z + z2) / 2; for (const u of w.near(mx, mz, S.SICHT)) if (u.mil && u.hp > 0 && !u.under && !u.inside && w.foe(g.me, u.pl)) { fx += u.x; fz += u.z; n++; } const zu0 = n && hypot(fx / n - mx, fz / n - mz) > 1 ? atan2(fx / n - mx, fz / n - mz) : undefined;
  const canDeploy = L.some(v => v.g === 'reiter') && L.some(v => v.g === 'fuss');
  if (!canDeploy || (layout !== 'wings' && layout !== 'reserve')) layout = undefined;
  // Fold only a first click on an idle mixed field army. A detached wing can
  // appear loose in the preview even though its soldiers already have a company.
  if (!layout && !g.form && canDeploy && (w.mission?.id === 'field' || w.mission?.feldSchlacht) &&
      a.x === b.x && a.z === b.z && !Q.vb.length && !Q.rest.length &&
      ids.every(id => {
        const u = w.unit(id);
        return !u.vb && !u.o && !u.oq.length && !u.path;
      })) {
    let front = 0, rear = 0;
    for (const v of Q.los) {
      const span = v.W * v.ab + S.STELL.luecke;
      if (v.g === 'schuetzen') rear += span;
      else front += span;
    }
    if (max(front, rear) - S.STELL.luecke > w.N * 2 / 3) layout = 'compact';
  }
  // A turn in place keeps a mounted reserve behind the bowmen.
  if (!layout && canDeploy && hypot(x2 - x, z2 - z) < S.STELL.kurz && L.every(v => v.fest)) {
    const lastFoot = max(...L.filter(v => v.g !== 'reiter').map(v => v.line));
    if (L.every(v => v.g !== 'reiter' || v.line > lastFoot)) layout = 'reserve';
  }
  let A = vorschau(w, L, x, z, x2, z2, zu0, layout); if (!A.length) return null;
  const length = hypot(x2 - x, z2 - z);
  let direction = A[0].yaw;
  if (length > 0 && length < S.STELL.kurz) {
    // A short drag preserves widths, but its line still sets the facing.
    const normal = atan2(z2 - z, x - x2);
    direction = cos(normal - direction) >= 0 ? normal : normal + PI;
  }
  if (kehrt) direction += PI;
  if (direction !== A[0].yaw) A = vorschau(w, L, x, z, x2, z2, wink(direction), layout);
  let schwenk;
  if (amOrt && !kehrt && length >= S.STELL.kurz && L.length === 1 && Q.vb.length && !Q.rest.length &&
      durchMitte(w, L[0], A[0], mx, mz, length)) {
    const v = L[0], dx = v.x - mx, dz = v.z - mz;
    const neu = vorschau(w, L, x + dx, z + dz, x2 + dx, z2 + dz, A[0].yaw);
    if (neu[0].W === v.W && hypot(neu[0].x - v.x, neu[0].z - v.z) < 1e-8 && neu[0].p.every(p => p[2])) {
      schwenk = { x: x + dx, z: z + dz, x2: x2 + dx, z2: z2 + dz };
      A = neu;
    }
  }
  let blocked = A.reduce((sum, a) => sum + a.p.reduce((n, p) => n + (p[2] ? 0 : 1), 0), 0);
  // A blocked first click may fold more deeply. Only replace the preview
  // when the entire army fits with the same center and facing.
  if (blocked && layout === 'compact' && !kehrt && A[0].cx === x && A[0].cz === z) {
    const narrow = vorschau(w, L, x, z, x2, z2, direction, 'narrow');
    if (narrow.length && narrow.every(v => v.p.every(p => p[2]))) {
      A = narrow;
      blocked = 0;
      layout = 'narrow';
    }
  }
  const { yaw, cx = mx, cz = mz } = A[0];
  // Count every deployment line, including archers between the front and reserve.
  const lines = [];
  for (const a of A) {
    const line = lines[a.line ?? 0] ??= { width: 0, rows: 0 };
    line.width += a.W;
    line.rows = max(line.rows, a.glieder);
  }
  const width = lines.reduce((largest, line) => max(largest, line.width), 0), rows = lines.reduce((sum, line) => sum + line.rows, 0);
  const archers = A.reduce((sum, a) => sum + (a.rear ? a.p.length : 0), 0);
  let txt = `${width} breit, ${rows} tief`;
  if (schwenk) txt = `Am Ort schwenken · ${txt}`;
  if (canDeploy) {
    const name = layout === 'wings' ? 'Reiter außen' : layout === 'reserve' ? 'Reiter in Reserve' : 'Freie Linie';
    txt = `F · ${name} · ${txt}`;
  } else if (archers) txt += ` · ${archers} Schützen hinten`;
  if (blocked) txt += blocked === 1 ? ' · ein Platz versperrt' : ` · ${blocked} Plätze versperrt`;
  let escort = null;
  if (Q.rest.length) {
    const distance = max(...A.map(a => a.back)) + 3;
    escort = { x: clamp(cx - sin(yaw) * distance, 1, N), z: clamp(cz - cos(yaw) * distance, 1, N) };
  }
  return { A, ...Q, x, z, x2, z2, schwenk, cx, cz, yaw, escort, canDeploy, layout, txt, schlecht: blocked > 0 };
}
export function frontBefehl(g, P, q) {
  const vb = P.vb.map(V => V.id); if (P.los.length) { const r = g.cmd({ t: 'verband', o: 'bilden', ids: P.los.flatMap(V => V.ids), wings: P.wings, q }); if (r.vb) vb.push(...r.vb); } if (!vb.length) return { ok: false };
  const { x, z, x2, z2 } = !q && P.schwenk || P; // Folgeaufträge behalten die gezeichnete Linie.
  const r = g.cmd({ t: 'verband', o: 'stell', vb, x, z, x2, z2, yaw: P.yaw, layout: P.layout, q });
  if (r.ok && P.escort) g.cmd({ t: 'order', o: 'move', ids: P.rest, ...P.escort, dir: P.yaw, form: 1, q, quiet: true });
  return r;
}

// Vorrücken heißt Schritt, für alle: Der alte Befehl amove machte bei Reitern einen Sturm daraus. Liegt Mauer oder Tor im Weg, übernimmt er trotzdem, denn nur er kennt den Sturm auf die Burg
const zuWeit = (P, x, z) => !P || hypot(P.x - x, P.z - z) > S.VERSPERRT;
const versperrt = (w, V, x, z) => { const P = vorschau(w, [V], x, z)[0], a = w.idx(V.x, V.z), b = w.nav.nearest(x, z, V.pl, a, 4); return zuWeit(P, x, z) || (b >= 0 && a !== b && !w.nav.clear(a, b, V.pl) && !!w.nav.find(a, b, V.pl, { force: 1 })?.some(n => n >= w.nav.S)); };
// In der Schonzeit darf ein Fähnlein vorrücken, der Einzelbefehl amove kann gesperrt sein.
// Am Zeiger nur die Aufstellung prüfen. Eine Wegsuche würde den Vorrat an Wegen der laufenden Partie ändern.
export function vorAlsVerband(g, x, z) {
  const w = g.world, { vb, los } = auswahl(w, g.soldiers);
  const gruppen = S.AUTO && !S.EINZELN?.includes(w.mission?.id) ? [...vb, ...los] : vb;
  return gruppen.length > 0 && !gruppen.some(V => zuWeit(vorschau(w, [V], x, z)[0], x, z));
}
export function vorruecken(g, x, z, q, form) {
  const oben = q ? [] : bleibtOben(g.world, g.me, g.soldiers.map(id => g.world.unit(id)).filter(u => u?.hp > 0)).map(u => u.id), wahl = oben.length ? g.soldiers.filter(id => !oben.includes(id)) : g.soldiers; // Schützen auf der Mauer mit Feind in Schussweite bleiben dort
  const w = g.world, alt = (ids, quiet, mit) => g.cmd({ t: 'order', o: 'amove', ids, x, z, q, form, quiet, mit }); // mit: die Fähnlein derselben Auswahl, der Burgherr bleibt hinter ihnen (HERR_HINTEN)
  // Ausdrücklich aufgelöste Leute zählen beim automatischen Bilden nicht zur Mindeststärke.
  const gemeinsam = [], einzeln = [];
  for (const id of wahl) (w.unit(id)?.los ? einzeln : gemeinsam).push(id);
  const Q = auswahl(w, gemeinsam), vb = Q.vb.map(V => V.id), selbst = S.AUTO && !S.EINZELN?.includes(w.mission?.id);
  if ((!vb.length && !(selbst && Q.los.length)) || [...Q.vb, ...(selbst ? Q.los : [])].some(V => versperrt(w, V, x, z))) return alt(g.soldiers); // die Simulation lässt dieselben Schützen oben und sagt es
  const los = Q.los.flatMap(V => V.ids), rest = [...Q.rest, ...einzeln, ...(selbst ? [] : los)];
  if (selbst && los.length) { const r = g.cmd({ t: 'verband', o: 'bilden', ids: los, q, quiet: true }); if (r.vb) vb.push(...r.vb); else rest.push(...los); }
  const order = { t: 'verband', o: 'vor', vb, x, z, q };
  if (q && rest.length) {
    // Ein Klick, zwei Wege durch die Simulation. Erst nach beiden die Annahme quittieren.
    const single = { t: 'order', o: 'amove', ids: rest, x, z, q, form };
    const groups = g.cmd({ ...order, quiet: true });
    const result = queueResult(groups, g.cmd({ ...single, quiet: true }));
    if (!groups.ok && result.ok) g.reportCommand?.(single, result);
    else g.reportCommand?.(order, { ...result, n: groups.n }); // Moralwarnungen zählen nur Fähnlein.
    return result;
  }
  const r = g.cmd(order); if (rest.length) alt(rest, true, vb); if (r.ok && oben.length) g.toast?.(obenText(oben.length), 1); return r;
}

// ---------- Stoffe ----------
const dyn = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
const instanz = (geo, A) => { const g = new THREE.InstancedBufferGeometry(); g.setIndex(geo.index); for (const k of ['position', 'normal', 'uv']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]); for (const k in A) g.setAttribute(k, A[k]); g.instanceCount = 0; return g; };
const hoch = (A, n) => { if (n) for (const k in A) { const b = A[k]; b.clearUpdateRanges(); b.addUpdateRange(0, n * b.itemSize); b.needsUpdate = true; } };
// Striche am Boden: Stücke von A nach B, halbe Breite aus A.w, nie dünner als ein Bildpunkt, dunkle Kante
function strichStoff(px) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }), A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'), q = positionGeometry, r = B.xz.sub(A.xz), n = vec2(r.y.negate(), r.x).div(tmax(length(r), 1e-4)), M = mix(A.xyz, B.xyz, q.y), w = tmax(A.w, length(cameraViewMatrix.mul(vec4(M, 1)).xyz).mul(px).mul(1.15)), wk = w.mul(1.45);
  m.positionNode = M.add(vec3(n.x, 0, n.y).mul(q.x.mul(wk))); m.vertexNode = pull(positionView, 0.12); const u = varying(q.x.mul(1.45)), vC = varying(C), vA = varying(B.w), aa = tmax(fwidth(u), 1e-3), kern = float(1).sub(smoothstep(float(1).sub(aa), float(1).add(aa.mul(0.2)), tabs(u))), rand = float(1).sub(smoothstep(1.05, 1.45, tabs(u)));
  m.colorNode = mix(vC.xyz.mul(0.04), vC.xyz.mul(mix(float(0.95), float(0.6), U.night)), kern); m.opacityNode = tmax(kern, rand.mul(0.5)).mul(vA); return m;
}
function pflockStoff(verdeckt) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }), A = attribute('iA', 'vec4'), C = attribute('iC', 'vec4'), q = positionGeometry, n = attribute('normal', 'vec3'); m.positionNode = A.xyz.add(q.mul(A.w)); m.vertexNode = pull(positionView, 0.35);
  const vC = varying(C), r = varying(length(q.xz)), ho = varying(q.y), l = varying(n.x.mul(0.35).add(0.8)), scheibe = step(ho, 0.055); m.colorNode = mix(vC.xyz.mul(l), vC.xyz.mul(mix(float(0.10), float(1), smoothstep(0.215, 0.185, r))), scheibe).mul(mix(float(1), float(0.6), U.night)); m.opacityNode = mix(float(1), mix(float(0.45), float(0.9), smoothstep(0.115, 0.15, r)), scheibe).mul(vC.w).mul(verdeckt ? 0.4 : 1); if (verdeckt) m.depthFunc = THREE.GreaterDepth; return m; // verdeckt: unter Baumkronen und hinter Mauern scheint der Platz schwach durch
}
function pflockForm() { // Scheibe mit Ring am Boden, darin ein spitzer Pflock
  const a = new THREE.CircleGeometry(0.24, 18).rotateX(-PI / 2).translate(0, 0.045, 0).toNonIndexed(), b = new THREE.ConeGeometry(0.075, 0.52, 6, 1, true).translate(0, 0.32, 0).toNonIndexed(), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const x = a.attributes[k].array, y = b.attributes[k].array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); g.setAttribute(k, new THREE.BufferAttribute(z, 3)); } return g;
}

function visibleDestination(w, o) {
  if (o.x === undefined || o.bef === 'zurueck') return false;
  if (!o.tg) return true;
  // The simulation skips a dead target when this order becomes due.
  const unit = w.unit(o.tg);
  return unit ? unit.hp > 0 && !unit.rm : !!verband(w, o.tg);
}

// Wie bei den Zielzeichen der Schützen zählt die sichtbare Pose, auch beim Rückstoß.
// Einen Gefallenen nur dort markieren, wo ihn die Bühne tatsächlich stürzen lässt.
export function kontaktPose(stage, w, u) {
  if (!stage?.seen || !u || u.under || u.inside || u.rm) return null;
  let m;
  if (u.hp <= 0) m = stage.dead?.find(d => d.id === u.id && !d.neu);
  else {
    m = stage.mem.get(u.id);
    if (!m || m.stube || !(m.sicht > 0) || m.deckFade === 1 || (stage.time === undefined ? !stage.seen.includes(u) : m.t !== stage.time)) return null;
  }
  return m && !stage.sturm?.verhuellt(m.x, m.z) && !stage.dahinter(w, m) ? m : null;
}

export class VerbandBild {
  constructor(stage, w, game) {
    this.stage = stage; this.game = game; this.w = w; this.scene = stage.scene; this.Z = new Map(); this.paar = new Map(); this.flanke = new Map(); this.rufe = new Map(); this.plan = null; this.t = 0; this.tor = new Torblick(stage, w); this.lage = new Lagezeichen(this); this.weg2 = game.on?.('befehl', e => this.lage.befehl(e)); this.h = stage.over.h; this.px = uniform(0.001); const gruppe = this.gruppe = new THREE.Group(); gruppe.name = 'verband-zeichen'; stage.over.group.add(gruppe);
    const A = this.bA = { iP: dyn(NB, 4), iD: dyn(NB, 4), iF: dyn(NB, 4), iT: dyn(NB, 4), iS: dyn(NB, 4) }, [holz, tuch] = bannerStoffe(this.wappen = wappenbild(w)), stange = new THREE.CylinderGeometry(0.026, 0.034, 1, 6, 1).translate(0, 0.5, 0);
    const netz = bannerNetz(); this.banner = [[stange, holz], [netz, tuch]].map(([g, m], i) => { const e = new THREE.Mesh(instanz(g, A), m); e.name = i ? 'banner-tuch' : 'banner-stange'; e.frustumCulled = false; e.renderOrder = 5; e.castShadow = true; e.receiveShadow = !!i; this.scene.add(e); return e; });
    const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); this.sA = { iA: dyn(NS, 4), iB: dyn(NS, 4), iC: dyn(NS, 4) }; this.striche = new THREE.Mesh(instanz(quad, this.sA), strichStoff(this.px)); this.pA = { iA: dyn(NP, 4), iC: dyn(NP, 4) }; this.pfloecke = new THREE.Mesh(instanz(pflockForm(), this.pA), pflockStoff()); this.schein = new THREE.Mesh(this.pfloecke.geometry, pflockStoff(1));
    this.striche.name = 'verband-striche'; this.pfloecke.name = 'verband-pfloecke'; this.schein.name = 'verband-schein'; for (const [e, o] of [[this.striche, 6], [this.schein, 7], [this.pfloecke, 8]]) { e.frustumCulled = false; e.renderOrder = o; gruppe.add(e); } this.ns = this.np = 0; this._warmB = this._warmZ = 0;
    this.weg = game.on?.('cmd', c => { if (c.t !== 'verband' || !/^(stell|halten|vor|sturm|zurueck)$/.test(c.o) || !game.klang?.an) return; const V = verband(this.w, [c.vb].flat()[0]), u = V && this.w.unit(V.fu || V.ids[0]); if (!u || u.pl !== game.me) return; const m = c.o === 'vor' || c.o === 'sturm' ? 'attack' : 'move'; game.stimme?.ruf(u.kind, m, u) || game.audio?.voice?.(u.kind, m); }); // der Führer antwortet, einmal je Befehl
  }
  dispose() { this.weg?.(); this.weg2?.(); this.tor.dispose(); this.gruppe.removeFromParent(); for (const e of [...this.banner, this.striche, this.pfloecke, this.schein]) { e.removeFromParent(); e.geometry.dispose(); e.material.dispose(); } this.wappen?.dispose(); }

  // ---------- Banner und Staub ----------
  stand(V) { let Z = this.Z.get(V.id); if (!Z) this.Z.set(V.id, Z = { x: V.x, z: V.z, yaw: V.yaw, bx: V.mx, by: 0, bz: V.mz, vx: 0, vz: 0, fx: 1, fz: 0, neig: HALTUNG[stufe(V)][0], lang: 1, ry: V.yaw, zeig: 0, staub: random(), neu: 1, seed: hash2(V.id, 3, 7) }); return Z; }
  bild(dt, w, g, a, sp) {
    // Zwischenszenen tauschen die Welt unter derselben Bühne und überspringen zeichen().
    if (g.still && (this.stoesse?.size || this.flanke.size || this.rufe.size)) {
      this.stoesse?.clear(); this.flanke.clear(); this.rufe.clear(); this.striche.geometry.instanceCount = 0;
      if (this._warmZ >= 5) this.striche.visible = false;
    }
    this.t += dt; this.tor.update(dt); const S0 = this.stage, v = S0.rig.view, A = this.bA, wx = U.wind.value.x, wz = U.wind.value.y, wl = hypot(wx, wz) || 1, st = clamp(0.45 + U.wind.value.z * 0.3, 0.45, 0.85), gross = lerp(1, 1.75, clamp((v.dist - 38) / 60, 0, 1)), kz = 1 - exp(-dt * 10 * max(1, sp)), da = this._da ||= new Set(); da.clear(); const haupt = S0.figs?.haupt; let n = 0; haupt?.clear();
    for (const V of w.vb) {
      if (!V.n) continue; da.add(V.id); haupt?.add(V.fu); haupt?.add(V.ba); const Z = this.stand(V), weit = hypot(V.x - Z.x, V.z - Z.z) > 5; Z.x = weit ? V.x : nach(Z.x, V.x, kz); Z.z = weit ? V.z : nach(Z.z, V.z, kz); Z.yaw += wink(V.yaw - Z.yaw) * kz; this.staub(dt * (sp ? 1 : 0), w, V, Z, v); if ((Z.st = (Z.st ?? 0) - dt) < 0) { Z.st = 0.3; this.wach(w, V, Z); }
      if (n >= NB) continue; let u = V.ba ? w.unit(V.ba) : null; if (u && UNITS[u.u] && u.u === 'banner') u = w.unit(V.fu) || u; const traegt = !!u && u.hp > 0 && !u.inside && !u.under; // ein eigener Bannerknecht trägt sein Tuch schon: Das Feldzeichen steht dann beim Führer
      const turm = traegt && u.up ? w.bld(w.occ[w.idx(u.x, u.z)]) : null, first = turm?.form ? S0.buildings.feldzeichen(turm) : null, um = traegt && !!first !== !!Z.first; if (um) { Z.first = !!first; if (!Z.neu) Z.lang = 0.05; } // unter Dach weht das Banner auf dem First (js/render/buildings.js): dort aufgesteckt, wächst es in einer Sekunde hoch
      if (traegt) { const M = S0.mem.get(u.id), m = first ? { x: first[0], y: first[1], z: first[2], yaw: u.yaw } : M && M.t === S0.time ? M : { x: lerp(u.ox, u.x, a), y: lerp(u.oy, u.y, a), z: lerp(u.oz, u.z, a), yaw: u.yaw }; /* dort, wo man den Träger sieht (nachlauf.js) */ const x = m.x, y = m.y + (UNITS[u.u].mount ? 0.55 : 0), z = m.z, q = hypot(x - Z.bx, z - Z.bz), auf = Z.liegt || q > 4 || Z.neu ? 1 : 0; if (auf) { Z.neig = Z.neu ? Z.neig : 1.35; Z.ry = m.yaw; } else if (dt > 0 && !um) { const k = min(1, dt * 5); Z.vx = nach(Z.vx, (x - Z.bx) / dt, k); Z.vz = nach(Z.vz, (z - Z.bz) / dt, k); } Z.bx = x; Z.by = y; Z.bz = z; Z.ry += wink(m.yaw - Z.ry) * min(1, dt * 6); Z.liegt = 0; Z.neu = 0; } else { if (Z.neu) { Z.bx = V.mx; Z.bz = V.mz; Z.neu = 0; } Z.liegt = 1; Z.by = this.h(Z.bx, Z.bz) + 0.07; Z.vx = Z.vz = 0; }
      const s = stufe(V), H = HALTUNG[traegt ? s : 'liegt'], zit = traegt ? s === 'fest' ? 0.025 : 0.08 : 0; Z.neig = nach(Z.neig, H[0], 1 - exp(-dt * (traegt ? 2.6 : 5))); Z.lang = nach(Z.lang, H[1], 1 - exp(-dt * 2.6)); // Banner sinkt mit dem Mut
      const nr = Z.neig + sin(this.t * 1.9 + Z.seed * 30) * zit, seit = sin(this.t * 1.3 + Z.seed * 50) * zit, c = cos(Z.ry), q = sin(Z.ry), o = n * 4, h = -sin(nr), dy = cos(nr), dx = q * h - c * seit, dz = c * h + q * seit, l = hypot(dx, dy, dz), F = TUCH[V.g] || TUCH.fuss, P = w.pl[V.pl], tp = min(1.6, hypot(Z.vx, Z.vz)); // nach hinten geneigt, die Stange steht rechts neben dem Mann
      let fx = wx / wl * st - Z.vx * 0.42, fz = wz / wl * st - Z.vz * 0.42; const fl = hypot(fx, fz) || 1, k = 1 - exp(-dt * 3.5); Z.fx = nach(Z.fx, fx / fl, k); Z.fz = nach(Z.fz, fz / fl, k); const ff = hypot(Z.fx, Z.fz) || 1, spann = (traegt ? clamp(max(st, tp * 0.7), 0, 1) : 0.15) * clamp(dy + 0.35, 0.2, 1), neben = first ? 0 : 0.2 * gross, stange = STANGE * gross * (first ? 0.7 : 1);
      const x = Z.bx - c * neben, y = Z.by + (traegt && !first ? 0.12 : 0), z = Z.bz + q * neben;
      // Extend the standing pole along its axis into the soil without moving the pennant.
      const planted = traegt && !first && !u.up && !UNITS[u.u].mount && V.ph === 'steht' && !GEHT.has(u.anim) && dy > 0.8;
      const drop = planted ? clamp((y - this.h(x, z) + 0.02) / dy, 0, 0.35) : 0;
      const pA = A.iP.array, dA = A.iD.array, fA = A.iF.array, sA = A.iS.array, tA = A.iT.array;
      pA[o] = x - dx * drop; pA[o + 1] = y - dy * drop; pA[o + 2] = z - dz * drop; pA[o + 3] = stange * Z.lang + l * drop;
      const wId = P && (P.arms || PARTEIEN[P.partei]?.wappen || LORDS[P.lord]?.arms) && V.pl < 8 ? V.pl : -1;
      dA[o] = dx / l; dA[o + 1] = dy / l; dA[o + 2] = dz / l; dA[o + 3] = wId;
      fA[o] = Z.fx / ff; fA[o + 1] = Z.fz / ff; fA[o + 2] = F.L * gross; fA[o + 3] = F.h * gross;
      sA[o] = spann; sA[o + 1] = F.form; sA[o + 2] = 1 / gross; sA[o + 3] = stange * Z.lang / gross + l * drop;
      const f = V.pl < 0 || !P ? NEUTRAL : FAHNE[P.color % FAHNE.length];
      tA[o] = f[0]; tA[o + 1] = f[1]; tA[o + 2] = f[2]; tA[o + 3] = Z.seed;
      Z.oben = Z.by + dy * stange * Z.lang; Z.sx = Z.bx + dx * stange; Z.sz = Z.bz + dz * stange; if (first !== false) n++;
    }
    for (const id of this.Z.keys()) if (!da.has(id)) this.Z.delete(id);
    const bWarm = this._warmB < 5; if (bWarm) this._warmB++;
    const bVis = n > 0 || bWarm;
    for (const e of this.banner) { e.geometry.instanceCount = n; e.visible = bVis; }
    hoch(A, n);
  }
  // Wie steht die Reihe da? stemmt = Spieße gesenkt, weil Reiter von vorn kommen, nach denselben Regeln wie in der Simulation. wach = Feind nah, die Waffen sind oben
  wach(w, V, Z) {
    if (Z.sieg && V.ph !== 'gedraenge') { if (w.t - Z.sieg < 200 && V.ph !== 'flieht' && V.ph !== 'weicht') Z.jubel = w.t; Z.sieg = 0; } // die Vordersten hatten beim Bruch noch zu tun: Sie jubeln, wenn das Gedränge zu Ende ist
    const da = V.ph !== 'flieht' && V.g !== 'reiter'; Z.stemmt = da && V.g === 'fuss' && V.dicht === 1 && V.spiess >= S.SPIESS.anteil && (V.ph === 'steht' || V.ph === 'sammelt' || V.ph === 'gedraenge') && w.vb.some(R => R.g === 'reiter' && w.foe(V.pl, R.pl) && R.ph !== 'flieht' && hypot(R.mx - V.mx, R.mz - V.mz) < (Z.stemmt ? WACH.ross + 2 : WACH.ross) && !seite(V, R.mx, R.mz));
    Z.wach = da && (Z.stemmt || V.ph === 'gedraenge' || (V.g === 'fuss' && V.fd < (Z.wach ? WACH.feind + 2 : WACH.feind)));
  }
  // Vor Reitern stemmen die ersten zwei Glieder den Spieß in den Boden. Sonst hält das erste Glied ihn waagerecht, und wer dahinter steht, hebt ihn schräg über die Vorderleute
  hut(V, Z, u) { const g = u.vs / V.We | 0; if (Z?.stemmt && V.ph !== 'gedraenge' && g < 2 && SPIESSE.has(u.u) && ANIM.stemmen !== undefined) return 'stemmen'; return g > 0 && u.u === 'spearman' ? 'block' : 'guard'; }
  // Wie ist ihm zumute? m.lage nur für das Bild (figures/soldat-reihe.js): 0 vorn, angespannt, 1 hinteres Glied, 2 der Mut wankt. Wechselt höchstens alle anderthalb Sekunden, sonst zappelt, wer zwischen zwei Gliedern steht
  zumute(w, V, u, m) { const l = V.ph !== 'flieht' && stufe(V) !== 'fest' ? 2 : u.vs >= V.We ? 1 : 0; if (l !== m.lage && !(w.t - m.lageT < 15)) { m.lage = l; m.lageT = w.t; } }
  // Der Blick bleibt beim Feind, darum zählt die Richtung des Weges: rückwärts, seitwärts, vorwärts. Hiebe und Treffer gehen vor. Fehlt ein Name in ANIM, bleibt die Bewegung der Simulation
  haltung(w, u, m) {
    const a = u.anim, V = verband(w, u.vb), geht = GEHT.has(a); if (!V || (!geht && a !== 'idle' && a !== 'guard')) return a; const ross = !!UNITS[u.u].mount; this.zumute(w, V, u, m);
    if (!geht) { if (V.ph === 'flieht') return a; const Z = this.Z.get(V.id), j = Z?.jubel ? w.t - Z.jubel - u.sd * 9 : -1; if (j > 0 && j < 24 + 26 * (u.sd * 7.3 % 1) && !ross && (V.ph !== 'gedraenge' || u.vs >= V.We && !(u.bt > w.t) && w.t - (u.ht ?? -99) > 12)) return ANIM.jubel !== undefined ? 'jubel' : 'cheer'; return Z?.wach && !ross && !u.up ? this.hut(V, Z, u) : a; }
    if (V.ph === 'flieht') return !ross && ANIM.flucht !== undefined ? 'flucht' : a; const dx = (u.x - u.ox) * 10, dz = (u.z - u.oz) * 10, v = hypot(dx, dz), vor = dx * sin(u.yaw) + dz * cos(u.yaw), li = dx * cos(u.yaw) - dz * sin(u.yaw); /* wohin er blicken will, nicht m.yaw: Der gezeichnete Körper dreht sich erst dorthin, und solange liefe er sonst seitwärts */ if (v < GANG.steht) return V.ph === 'gedraenge' ? this.hut(V, this.Z.get(V.id), u) : a;
    const quer = m.vgang === 'seitL' || m.vgang === 'seitR' ? GANG.klar : 1 / GANG.klar; let neu = abs(li) * quer > abs(vor) ? !ross && v < GANG.seit ? li > 0 ? 'seitL' : 'seitR' : '' : vor < 0 && v < GANG.rueck ? 'rueck' : ''; if (neu !== (m.vgang || '')) { if (this.t - (m.vgz ?? -9) < GANG.halten) neu = m.vgang; else { m.vgang = neu; m.vgz = this.t; } } /* m.gang gehört nachlauf.js */ return neu && ANIM[neu] !== undefined ? neu : a;
  }
  // Staub: Anritt und Sturmlauf ziehen eine geschlossene Fahne hinter dem letzten Glied her, auf der Flucht staubt es an den Fersen Einzelner
  staub(dt, w, V, Z, v) {
    const ross = V.g === 'reiter', F = this.stage.fx, art = V.ph === 'anlauf' ? ross ? 1 : 0.45 : V.ph === 'flieht' ? 1 : ross && V.ph === 'marsch' ? 0.35 : V.ph === 'gedraenge' ? 0.5 : 0; if (!art || hypot(V.mx - v.x, V.mz - v.z) > v.dist * 1.5 + 12) return;
    if (V.ph === 'flieht') { Z.staub += dt * min(V.n, 24) * 0.45 * F.density; for (let i = 0; Z.staub >= 1 && i < 4; i++) { Z.staub--; const u = w.unit(V.ids[floor(random() * V.ids.length)]); if (u && !u.up && hypot(u.x - u.ox, u.z - u.oz) > 0.12) F.burst('schwaden', u.x - sin(u.yaw) * 0.3, u.y, u.z - cos(u.yaw) * 0.3, { s: ross ? 0.6 : 0.38, c: STAUB }); } return; }
    if (V.ph === 'gedraenge') { Z.staub += dt * art * V.We * 0.22; if (Z.staub >= 1) { Z.staub = 0; const q = (random() - 0.5) * V.We * V.ab, x = Z.x - cos(Z.yaw) * q + sin(Z.yaw) * 0.4, z = Z.z + sin(Z.yaw) * q + cos(Z.yaw) * 0.4; F.burst('schwaden', x, w.hAt(x, z), z, { s: 0.34, c: STAUB }); } return; } // im Gedränge scharren die Füße der Vordersten
    Z.staub += dt * 3.4 * art; if (Z.staub < 1) return; Z.staub -= 1; if (hypot(Z.vx, Z.vz) < 0.8) return; const h = (glieder(V.n, V.We) - 1) * V.gl * (0.35 + 0.65 * random()), x = Z.x - sin(Z.yaw) * h, z = Z.z - cos(Z.yaw) * h, B = V.We * V.ab; F.burst('schwaden', x, w.hAt(x, z), z, { w: B, d: 0.5 + random(), rot: Z.yaw / (PI / 2), s: ross ? 0.8 : 0.55, c: STAUB, erde: ross && V.ph === 'anlauf' ? 9 : 0 }); // Hufe werfen im Galopp Schollen auf
  }

  // ---------- Ereignisse: aus vielen kleinen Meldungen wird eine große ----------
  ton(id, x, z, vol, spaeter) { const f = () => this.game?.play?.(id, { x, z, vol }); if (spaeter) this.stage.fx.later(spaeter, f); else f(); }
  // Rütteln nur aus der Nähe: weit herausgezoomt steht das Bild still
  ruettel(k, x, z) { const d = this.stage.rig?.view.dist ?? 99; this.stage.shake(k * clamp((64 - d) / 34, 0, 1), x, z); }
  meldeRuf(V, glyph, color, dauer = 2.2) { this.rufe.set(V.id, { t: this.t, bis: this.t + dauer, glyph, color }); }
  event(e, w) {
    if (e.k !== 'verband') return; const V = verband(w, e.id), G = e.geg && verband(w, e.geg), me = this.game?.me; if (!V) return; const x = V.mx, z = V.mz, ross = V.g === 'reiter', viel = clamp(V.n / 20, 0.35, 1);
    switch (e.was) {
      case 'anlauf': this.ton('charge', x, z, 0.55 + 0.45 * viel); if (ross) this.ton('horse', x, z, 0.8, 0.25); break;
      case 'gedraenge': {
        const k = G ? min(V.id, G.id) + ':' + max(V.id, G.id) : V.id + ':'; if (w.t - (this.paar.get(k) ?? -999) < AUFPRALL.paar) { this.paar.set(k, w.t); break; } this.paar.set(k, w.t); const wucht = max(AUFPRALL[e.von] || AUFPRALL.sonst, G && w.t - G.pt < 12 ? AUFPRALL[G.ph] || 0 : 0) * (ross || G?.g === 'reiter' ? 1.5 : 1) * clamp((V.n + (G?.n || 6)) / 36, 0.4, 1.15);
        // Berührungslinie: in der Mitte zwischen den vorderen Gliedern, so breit wie die schmalere Front
        const gx = G ? G.mx : V.fx, gz = G ? G.mz : V.fz, r = atan2(gx - V.x, gz - V.z), d = min(1.6, hypot(gx - V.x, gz - V.z) / 2), X = V.x + sin(r) * d, Z = V.z + cos(r) * d, B = max(2, min(V.We * V.ab, G ? G.We * G.ab : 9)), F = this.stage.fx; F.burst('schwaden', X, w.hAt(X, Z), Z, { w: B, d: 0.5, c: STAUB, rot: r / (PI / 2), s: 0.7 + 0.2 * min(1.6, wucht), erde: ceil(B * 1.5 * wucht) });
        for (let i = 0, n = ceil(B / 1.6 * wucht); i < n; i++) { const q = ((i + random()) / n - 0.5) * B, a = X - cos(r) * q, b = Z + sin(r) * q; if (i & 1) F.burst('spark', a, w.hAt(a, b) + 0.75, b, { s: 0.5 }); }
        this.ton('shield', X, Z, min(1, 0.6 + wucht * 0.4)); this.ton('mace', X, Z, min(1, 0.45 + wucht * 0.4), 0.05); this.ton('mail', X, Z, min(1, 0.5 + wucht * 0.35), 0.11); if (wucht > 1) this.ton('splinter', X, Z, 0.8, 0.08); this.ruettel(0.34 * wucht, X, Z); break;
      }
      case 'schub': {
        const gx = G ? G.mx : V.fx, gz = G ? G.mz : V.fz, r = atan2(gx - V.x, gz - V.z), d = min(1.4, hypot(gx - V.x, gz - V.z) / 2), X = V.x + sin(r) * d, Z = V.z + cos(r) * d, B = max(1.8, min(V.We * V.ab, G ? G.We * G.ab : 8));
        this.stage.fx.burst('schwaden', X, w.hAt(X, Z), Z, { w: B, d: 0.6, c: STAUB, rot: r / (PI / 2), s: 0.62, erde: ceil(B * 0.9) });
        this.ton('shield', X, Z, 0.48 + 0.25 * viel); this.ruettel(0.12, X, Z); break;
      }
      case 'salve': this.ton('volley', x, z, 0.5 + 0.5 * viel); break;
      case 'abgeprallt': this.ton('horse', x, z, 1); this.ton('splinter', x, z, 0.9, 0.05); this.stage.fx.burst('schwaden', x, w.hAt(x, z), z, { w: 2.8, d: 1.4, s: 1.05, c: STAUB, erde: 10 }); this.ruettel(0.36, x, z); this.meldeRuf(V, 'guard', 'warn'); break;
      case 'scheinflucht': this.stage.fx.burst('schwaden', x, w.hAt(x, z), z, { w: max(1.8, V.We * V.ab * 0.6), d: 1.0, s: 0.75, c: STAUB, erde: 6 }); this.ton(ross ? 'horse' : 'charge', x, z, 0.7); this.meldeRuf(V, 'panik', 'warn'); break;
      case 'hinterhalt': {
        const F = this.stage.fx, B = max(2.2, V.We * V.ab * 0.75), y = w.hAt(x, z);
        F.burst('schwaden', x, y, z, { w: B, d: 1.2, s: 0.95, c: STAUB, erde: 8 });
        for (let i = 0; i < 4; i++) { const a = random() * PI * 2, r = random() * 1.1; F.burst('spark', x + sin(a) * r, y + 0.75, z + cos(a) * r, { s: 0.55 }); }
        this.ton('mace', x, z, 0.85); this.ton('charge', x, z, 0.75, 0.06); this.ruettel(0.28, x, z); this.meldeRuf(V, 'attack', '#ff8420'); break;
      }
      case 'flankenstoss': this.ton('mace', x, z, 0.9); this.stoss(w, e, V, G, me); break;
      case 'flieht': { this.ton('panic', x, z, 0.5 + 0.4 * viel); let N = null; for (const B of w.vb) if (w.foe(B.pl, V.pl) && B.ph !== 'flieht' && (B.geg === V.id || V.geg === B.id)) { const Q = this.stand(B); Q.jubel = w.t + 6; Q.sieg = B.ph === 'gedraenge' ? w.t : 0; N ||= B; } if (N) this.ton('cheer', N.mx, N.mz, 0.7, 0.9); break; } // wer sie geworfen hat, reißt die Waffen hoch, hinten sofort, vorn sobald keiner mehr vor ihm steht
      case 'sammelt': if (V.pl === me) this.ton('drum_small', x, z, 0.6); break;
    }
    if (this.paar.size > 60) for (const [k, t] of this.paar) if (w.t - t > 400) this.paar.delete(k);
  }

  // ---------- Zeichen am Boden ----------
  // geflohen: ganz gewählte Fähnlein auf der Flucht. Ihre Leute behalten den Ring, aber ein Balken für alle genügt
  gefasst(sel) { const w = this.w, Z = this._cntMap ||= new Map(), G = this._g ||= new Set(), F = this.geflohen ||= new Set(); Z.clear(); G.clear(); F.clear(); if (!w.vb.length) return G; for (const id of sel) { const u = w.unit(id); if (u?.vb) Z.set(u.vb, (Z.get(u.vb) || 0) + 1); } for (const [id, n] of Z) { const V = verband(w, id); if (V && n >= deploymentSize(w, V)) { if (this.imFeld(V)) G.add(id); else if (V.ph === 'flieht') F.add(id); } } return G; }
  imFeld(V) { return V.ph !== 'flieht' && !V.oben; } // sonst liegt der Anker nicht bei den Leuten: auf der Mauer und auf der Flucht bleiben die Ringe
  strich(x0, z0, x1, z1, w, c, al) { const l = hypot(x1 - x0, z1 - z0), n = max(1, ceil(l / 1.1)), iA = this.sA.iA.array, iB = this.sA.iB.array, iC = this.sA.iC.array; let x = x0, z = z0, y = this.h(x, z) + 0.05; for (let i = 1; i <= n && this.ns < NS; i++) { const X = lerp(x0, x1, i / n), Z = lerp(z0, z1, i / n), Y = this.h(X, Z) + 0.05, o = this.ns++ * 4; iA[o] = x; iA[o + 1] = y; iA[o + 2] = z; iA[o + 3] = w; iB[o] = X; iB[o + 1] = Y; iB[o + 2] = Z; iB[o + 3] = al; iC[o] = c[0]; iC[o + 1] = c[1]; iC[o + 2] = c[2]; iC[o + 3] = 1; x = X; y = Y; z = Z; } }
  gewaehlt(id) { return !!this._g?.has(id); }
  // Ein Stück frei in der Luft, von [x, y, z] nach [x, y, z]
  stueck(a, b, w, c, al) { if (this.ns >= NS) return; const iA = this.sA.iA.array, iB = this.sA.iB.array, iC = this.sA.iC.array, o = this.ns++ * 4; iA[o] = a[0]; iA[o + 1] = a[1]; iA[o + 2] = a[2]; iA[o + 3] = w; iB[o] = b[0]; iB[o + 1] = b[1]; iB[o + 2] = b[2]; iB[o + 3] = al; iC[o] = c[0]; iC[o + 1] = c[1]; iC[o + 2] = c[2]; iC[o + 3] = 1; }
  // Ecken eines Verbands, einen halben Schritt außerhalb der Leute: [vorn links, vorn rechts, hinten rechts, hinten links]
  ecken(x, z, yaw, W, gl, ab, tief) { const a = W * ab / 2 + 0.12, v = 0.55, h = (gl - 1) * tief + 0.55, s = sin(yaw), c = cos(yaw), p = (q, b) => [x - c * q + s * b, z + s * q + c * b]; return [p(-a, v), p(a, v), p(a, -h), p(-a, -h)]; }
  rahmen(E, c, al) { const [a, b, d, e] = E; this.strich(...a, ...b, 0.062, c, al); for (const [p, q] of [[b, d], [d, e], [e, a]]) this.strich(...p, ...q, 0.022, c, al * 0.5); }
  // Blick: ein Winkel vor der Mitte der Front
  pfeil(x, z, yaw, k, c, al, vor = 1.15) { const s = sin(yaw), q = cos(yaw), X = x + s * (vor + 0.55 * k), Z = z + q * (vor + 0.55 * k); for (const e of [-1, 1]) this.strich(X, Z, X - s * 0.55 * k - q * 0.62 * k * e, Z - q * 0.55 * k + s * 0.62 * k * e, 0.075 * k, c, al); }
  zeichen(dt, w, g, O, sel) {
    const S0 = this.stage, cam = S0.camera; this.px.value = 2 * Math.tan(cam.fov * PI / 360) / (cam.zoom || 1) / (cam.userData.px?.[1] || 720); this.ns = this.np = 0; const G = this.gefasst(sel), hov = g.hover?.unit && w.unit(g.hover.unit)?.vb, P = this.plan, F = this.geflohen; if (this.lage) this.lage.belegt = []; const wege = [];
    for (const V of w.vb) {
      const Z = this.Z.get(V.id); if (!Z) continue; Z.balken = false; if (F.has(V.id) && Z.oben !== undefined) this.staerke(O, V, Z, 'own', dt, Z.liegt || hypot(Z.sx - V.mx, Z.sz - V.mz) > 6); const an = G.has(V.id), rel = V.pl === g.me ? 'own' : V.pl >= 0 && w.friend(V.pl, g.me) ? 'ally' : 'foe', zu = an ? 1 : hov === V.id && this.imFeld(V) ? 0.5 : 0; Z.zeig = nach(Z.zeig, zu, 1 - exp(-dt * 14)); if (Z.zeig < 0.02) { if (!F.has(V.id)) Z.dy = 0; continue; } const c = FARBE[rel], gl = glieder(V.n, V.We), E = this.ecken(Z.x, Z.z, Z.yaw, V.We, gl, V.ab, V.gl); this.rahmen(E, c, (V.ph === 'gedraenge' ? 0.55 : 0.85) * Z.zeig); if (!P) this.pfeil(Z.x, Z.z, Z.yaw, 0.55, c, 0.8 * Z.zeig, 0.85);
      if (an && V.pl === g.me && (!P || P.append)) {
        const focus = !P && sel.length === V.n && visibleArcherTarget(w, S0, V);
        if (focus) {
          const model = S0.mem.get(focus.id);
          O.marker('attack', model.x, model.z, 'foe', { y: model.y + 0.05, r: UNITS[focus.u].mount ? 0.80 : 0.62 });
        }
        const target = V.ziel && V.ph !== 'gedraenge' ? { x: V.zx, z: V.zz, yaw: V.zyaw, bef: V.bef, W: V.W, fest: V.fest } : null;
        const last = V.q.findLast(o => visibleDestination(w, o)) ?? target;
        // A queued click inherits the preceding front's width and approaches
        // from that waypoint. A return to the start is still a destination.
        let previous = V, yaw = V.yaw, width = min(V.W, V.n); const weg = P ? null : { x: Z.x, z: Z.z, w: V.We * V.ab, halte: [] };
        for (let index = target ? -1 : 0; index < V.q.length; index++) {
          const o = index < 0 ? target : V.q[index];
          if (!visibleDestination(w, o)) continue;
          const dx = o.x - previous.x, dz = o.z - previous.z, distance = hypot(dx, dz);
          yaw = o.yaw ?? (distance > S.SCHWENK.nah ? atan2(dx, dz) : yaw);
          width = min(o.W || width, V.n);
          previous = o;
          // While appending, only the previous endpoint should remain behind the preview.
          if (P && o !== last) continue;
          if (o === target && distance <= 1.5) {
            if (o.fest && abs(wink(yaw - V.yaw)) > 0.05) this.pfeil(o.x, o.z, yaw, 0.75, c, 0.85, 0.8);
            continue;
          }
          const current = !P && o.fest && o === target;
          const end = !P && o === last && o !== target;
          const color = o.bef === 'sturm' ? STURM : end ? PFLOCK : c;
          weg?.halte.push({ x: o.x, z: o.z, w: width * V.ab, c: color });
          const box = this.ecken(o.x, o.z, yaw, width, glieder(V.n, width), V.ab, V.gl);
          if (current) this.rahmen(box, c, 0.75);
          else if (o.fest) {
            // Only the active destination gets a full footprint. Queued fronts may cross it.
            const [[x, z], [x2, z2]] = box, count = ceil(width * V.ab);
            for (let i = 0; i < count; i++) {
              const from = i / count, to = (i + 0.65) / count;
              this.strich(lerp(x, x2, from), lerp(z, z2, from), lerp(x, x2, to), lerp(z, z2, to), 0.05, color, end ? 0.9 : 0.55);
            }
          } else this.strich(...box[0], ...box[1], 0.07, color, end ? 0.9 : 0.8);
          this.pfeil(o.x, o.z, yaw, end ? 0.9 : current ? 0.75 : 0.6, color, end ? 1 : current ? 0.85 : 0.8, 0.8);
          if (o.bef === 'sturm') this.pfeil(o.x, o.z, yaw, 0.75, color, 0.9, 1.4); // Sturm: zweiter Winkel
        }
        if (weg?.halte.length > 1) wege.push(weg);
      }
      if (Z.oben !== undefined && zu && !(V.pl === g.me && this.lage?.paar.has(V.id))) this.staerke(O, V, Z, rel, dt, V.pl === g.me && (!!Z.liegt || hypot(Z.sx - V.mx, Z.sz - V.mz) > 6)); else if (!F.has(V.id)) Z.dy = 0; // wer ringt, hat schon den Balken an der Berührung
    }
    if (this.rufe.size) {
      for (const [id, r] of this.rufe) {
        if (this.t >= r.bis) { this.rufe.delete(id); continue; }
        const Z = this.Z.get(id); if (!Z || Z.oben === undefined) continue;
        const a = 1 - smooth(r.bis - 0.6, r.bis, this.t);
        O.badge(Z.sx, Z.oben + 0.7, Z.sz, r.glyph, r.color, 26, { a, dy: (Z.dy || 0) + 18 });
      }
    }
    if (wege.length) this.kette(wege, O);
    this.flanken(dt, w, g, O); this.lage?.zeichne(dt, w, g, O, G); if (P) this.front(P);
    const zWarm = this._warmZ < 5; if (zWarm) this._warmZ++;
    this.striche.geometry.instanceCount = this.ns; this.striche.visible = this.ns > 0 || zWarm; hoch(this.sA, this.ns);
    this.pfloecke.geometry.instanceCount = this.np; this.pfloecke.visible = this.schein.visible = this.np > 0 || zWarm; hoch(this.pA, this.np);
  }
  // Folge von Befehlen: gestrichelter Weg von Ziel zu Ziel, an jedem Halt seine Nummer. Wenige Fähnlein gehen jedes ihren eigenen Weg, viele teilen sich einen je Gruppe
  kette(wege, O) {
    const K = LAGEZEICHEN.kette, { striche, nummern } = ketten(wege, K.luecke, K.einzeln, this._ketten ||= {});
    for (const [x, z, X, Z, c] of striche) { const k = min(60, ceil(hypot(X - x, Z - z) / 1.6)); for (let j = 0; j < k; j++) this.strich(lerp(x, X, j / k), lerp(z, Z, j / k), lerp(x, X, (j + 0.55) / k), lerp(z, Z, (j + 0.55) / k), 0.09, c, 0.9); }
    for (const { x, z, n, c } of nummern) O.badge(x, this.h(x, z) + 0.5, z, n < 10 ? n : 'move', c.includes(STURM) ? '#ff8420' : 'own', 20);
  }
  // Stärke über dem Banner, eigene mit Nummer. Stehen mehrere dicht beieinander, weicht der Balken nach oben aus, weich, damit er beim Drehen der Kamera nicht springt
  // beiLeuten: Das Banner liegt oder blieb zurück, dann steht der Balken über den Leuten
  staerke(O, V, Z, rel, dt, beiLeuten) {
    Z.balken = !beiLeuten; const x = beiLeuten ? V.mx : Z.sx, z = beiLeuten ? V.mz : Z.sz;
    const y = beiLeuten ? this.h(x, z) + 2.4 : Z.oben + 0.3, squad = V.pl === this.game.me ? V.nr : null, ziel = this.lage?.platz(x, y, z, squad ? 44 : 26, 15) || 0;
    Z.dy = Z.dy === undefined ? ziel : nach(Z.dy, ziel, 1 - exp(-dt * 12)); O.bar(x, y, z, V.n / max(1, V.n0), rel, 42, { h: 6, squad, dy: Z.dy });
    if (beiLeuten && V.ph === 'flieht') O.badge(x, y, z, 'panik', 'bad', 22, { dx: V.nr < 10 ? -49 : -56, dy: Z.dy });
  }
  // moral.stoss meldet das Opfer V und den Angreifer A, aber nur die Verbandsmitte.
  // hurt vermerkt den Urheber am getroffenen Mann. Keine Ersatzposition am Banner.
  stoss(w, e, V, A, me) {
    if (w !== this.w || !A || V.shT !== w.t || V.pl !== e.pl || !w.foe(V.pl, A.pl) ||
        (me !== V.pl && me !== A.pl) || (e.seite !== 1 && e.seite !== 2)) return;
    // Tote sind am Taktende bereits aus w entfernt, im letzten Bild aber noch vorhanden.
    const mann = id => w.unit(id) || this.stage.seen?.find(u => u.id === id && u.hp <= 0);
    let paar;
    for (const id of V.ids) {
      const u = mann(id);
      if (!u || u.vb !== V.id || u.ht !== w.t || !u.hb || u.up) continue;
      const a = mann(u.hb);
      if (!a || a.vb !== A.id || a.pl !== A.pl || u.pl !== V.pl) continue;
      // Gleichzeitige frontale Hiebe und Fernschüsse ausscheiden. Rückstoß und
      // Nachrücken können die Positionen bis zum Taktende schon verschoben haben.
      const passt = (x, z, ax, az) => hypot(ax - x, az - z) <= S.NAHKAMPF &&
        seite({ mx: x, mz: z, yaw: V.yaw }, ax, az) === e.seite;
      const jetzt = passt(u.x, u.z, a.x, a.z);
      if (!jetzt && !passt(u.ox, u.oz, a.ox, a.oz)) continue;
      if (paar) return; // mehrere passende Hiebe, der Auslöser ist nicht eindeutig
      const yaw = jetzt ? atan2(u.x - a.x, u.z - a.z) : atan2(u.ox - a.ox, u.oz - a.oz);
      paar = { w, me, t: w.t, u, a, seite: e.seite, yaw };
    }
    if (paar) (this.stoesse ??= new Map()).set(V.id, paar);
  }
  wirkung(w, g, O) {
    const beteiligt = new Set();
    for (const [id, f] of this.stoesse) {
      const zeit = (w.t - f.t + (g.alpha ?? 0)) / TPS;
      if (w !== f.w || g.me !== f.me || zeit < 0 || zeit >= 1.2) { this.stoesse.delete(id); continue; }
      const m = kontaktPose(this.stage, w, f.u);
      if (!m || !kontaktPose(this.stage, w, f.a)) continue;
      const not = f.u.pl === g.me, c = not ? FARBE.bad : GOLD, a = 1 - smooth(0.45, 1.2, zeit);
      beteiligt.add(not ? f.a.vb : id); // Keine gleichzeitige Goldkante am beteiligten Feind
      // Ein Keil von der Schlagseite, beim Rückenstoß zwei. Die Auswahl behält ihre Farbe.
      for (let i = 0; i < f.seite; i++) this.pfeil(m.x, m.z, f.yaw, 0.85, c, a, -0.65 - i * 0.4);
      const y = m.y + (UNITS[f.u.u].mount ? 2.1 : 1.55), px = f.seite === 2 ? 32 : 28;
      // Am eigenen Stärkebalken (42 × 6) sanft nach oben ausweichen. Die
      // Überdeckung hängt von der Blickrichtung ab, nicht nur vom Zoom.
      const Z = this.Z.get(not ? f.u.vb : f.a.vb);
      let dy = 24;
      if (Z?.zeig >= 0.02 && Z.oben !== undefined) {
        const [x0, y0] = this.stage.screen(m.x, y, m.z);
        const [x1, y1] = this.stage.screen(Z.sx, Z.oben + 0.3, Z.sz);
        const ab = y1 - (y0 - dy), breit = 21 + px / 2, frei = 6 + px / 2;
        dy += max(0, frei - ab) * smooth(-2 * frei, -frei, ab) * smooth(breit + 12, breit, abs(x1 - x0));
      }
      O.badge(m.x, y, m.z, not ? 'warn' : 'attack', not ? REL.bad : '#ffc23a', px, { a, dy });
    }
    return beteiligt;
  }
  // Die Stellung der Verbände ist nur eine Gelegenheit. Die Kante bleibt am Boden,
  // die Schwerter gehören ausschließlich zum eingetretenen Stoß.
  flanken(dt, w, g, O) {
    const beteiligt = this.stoesse?.size ? this.wirkung(w, g, O) : null;
    if (g.paused || g.speed === 0) dt = 0;
    const M = this.flanke; for (const f of M.values()) f.an = 0;
    for (const V of w.vb) { if (V.pl !== g.me || !V.geg || (V.ph !== 'gedraenge' && V.ph !== 'anlauf' && !(V.ph === 'marsch' && V.bef !== 'halten')) || V.g === 'schuetzen') continue; const E = verband(w, V.geg); if (!E || !this.imFeld(E) || !w.foe(V.pl, E.pl) || hypot(E.mx - V.mx, E.mz - V.mz) > 11) continue; const s = seite(E, V.mx, V.mz); if (!s) continue; const re = (V.mx - E.mx) * -cos(E.yaw) + (V.mz - E.mz) * sin(E.yaw) > 0, k = E.id + (s === 2 ? 'h' : re ? 'r' : 'l'); let f = M.get(k); if (!f) M.set(k, f = { id: E.id, s, re, a: 0, h: 0 }); f.an = 1; }
    for (const [k, f] of M) {
      f.h = f.an ? 0.7 : f.h - dt;
      f.a = nach(f.a, f.h > 0 ? 1 : 0, 1 - exp(-dt * 9));
      const E = verband(w, f.id), Z = E && this.Z.get(f.id);
      if (!Z || !w.foe(g.me, E.pl) || (f.a < 0.02 && f.h <= 0)) { M.delete(k); continue; }
      if (beteiligt?.has(f.id) || !kontaktPose(this.stage, w, w.unit(E.fu || E.ba))) continue;
      const q = this.ecken(Z.x, Z.z, Z.yaw, E.We, glieder(E.n, E.We), E.ab, E.gl);
      const [i, j] = f.s === 2 ? [2, 3] : f.re ? [1, 2] : [0, 3];
      this.strich(...q[i], ...q[j], 0.11, GOLD, f.a * 0.78);
    }
  }
  // Vorschau: je Mann ein Pflock, je Fähnlein die Vorderkante und der Blick
  front(P) {
    const { iA, iC } = this.pA, groups = [...P.vb, ...P.los];
    for (const A of P.A) {
      const V = groups.find(v => v.id === A.id);
      const mounted = P.canDeploy && V.g === 'reiter';
      const color = mounted ? GOLD : A.rear ? PFLOCK : FARBE.own;
      this.rahmen(this.ecken(A.x, A.z, A.yaw, A.W, A.glieder, V.ab, V.gl), color, 0.95);
      this.strich(A.x + sin(A.yaw) * 0.55, A.z + cos(A.yaw) * 0.55, A.x + sin(A.yaw) * 1.6, A.z + cos(A.yaw) * 1.6, 0.09, color, 1);
      this.pfeil(A.x, A.z, A.yaw, 1, color, 1, 1.1);
      if (mounted) this.pfeil(A.x, A.z, A.yaw, 1, color, 1, 1.7);
      A.p.forEach(([x, z, free], i) => {
        if (this.np >= NP) return;
        const o = this.np++ * 4, c = !free ? FARBE.blocked : mounted ? GOLD : PFLOCK, pA = iA.array, pC = iC.array;
        pA[o] = x; pA[o + 1] = this.h(x, z); pA[o + 2] = z; pA[o + 3] = i < A.W ? 1.12 : 0.92;
        pC[o] = c[0]; pC[o + 1] = c[1]; pC[o + 2] = c[2]; pC[o + 3] = i < A.W || !free ? 1 : 0.8;
      });
    }
    if (P.escort) this.stage.over.marker('move', P.escort.x, P.escort.z, 'own', { r: 0.5 });
  }
}
