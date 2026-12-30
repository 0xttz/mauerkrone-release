// Bewegung einzelner Einheiten entlang von Knotenpfaden, inklusive Ebenenwechsel.
import { TER } from '../data/terrain.js';
import { PFAD } from '../data/balance.js';
import { hyp } from './unit.js';
import { NO_DECK } from './nav.js';
import { UNITS } from '../data/units.js';
import { BRAUCH, ZEIT } from '../data/schlacht.js';
import { MARSCH } from '../data/marsch.js';

const LEICHT_MOOR = new Set(['ranger', 'javelin', 'axeman', 'lightcav']);
export function istMoorFlott(w, u) {
  if (!u) return false;
  if (LEICHT_MOOR.has(u.u)) return true;
  const b = BRAUCH.moor, j = w.opt?.jahr || w.mission?.jahr || (w.flags?.kal && w.time().year) || ZEIT.vorgabe, p = w.pl[u.pl]?.partei;
  return !!b && j >= b.ab && j <= b.bis && (!b.partei || (Array.isArray(b.partei) ? b.partei.includes(p) : b.partei === p));
}
import { wegSchritt } from './lauf.js';
import { hatWendeltreppe, treppenHoeheP, treppenSeite } from '../data/treppe.js';
import { kannTreppeBetreten, startTreppe } from './treppe.js';
import { bahnen, umHaufen, aufBahn, umrundet, voraus, entlang as wegEntlang } from './weg.js';
import { ausweichKraft, umgehe } from './hindernis.js';

const _h = [0, 0];
const _bk = [0, 0];
// Prüft, ob eine Einheit gerade flieht (Einzelbefehl oder Moralbruch im Verband)
function istFliehend(w, u) {
  if (u.o?.k === 'flee') return true;
  if (u.vb && w.vb?.length) {
    const V = w._vbm?.get(u.vb);
    if (V && V.ph === 'flieht') return true;
  }
  return false;
}
// Echte physische Feindkörper-Sperre (Zero-Allocation über w.grid):
// Verhindert, dass lebende militärische Einheiten auf derselben Höhenstufe in den Körperkern feindlicher Einheiten eindringen.
// Nur die einwärts gerichtete Annäherungskomponente (newD < curD && newD < minDist) wird geklemmt; tangentiales Gleiten und Wegbewegen bleiben frei.
function feindSperre(w, u, ux, uz, nx, nz, out) {
  out[0] = nx; out[1] = nz;
  const d = UNITS[u.u];
  if (!u.mil || d?.engine || u.kind === 'civ' || u.kind === 'siege' || u.crew || u.under || u.inside || u.cl || u.trb || u.lk) return 0;
  if (istFliehend(w, u) && u.stk >= 2) return 0;
  const g = w.gs, W = w.gw, grid = w.grid, eins = w._eins;
  if (!grid || !g || !W) return 0;
  const uMount = !!d?.mount, uUp = u.up | 0, uPl = u.pl, uY = u.y;
  const pad = 0.68;
  const x0 = Math.max(0, ((Math.min(ux, nx) - pad) / g) | 0);
  const x1 = Math.min(W - 1, ((Math.max(ux, nx) + pad) / g) | 0);
  const z0 = Math.max(0, ((Math.min(uz, nz) - pad) / g) | 0);
  const z1 = Math.min(W - 1, ((Math.max(uz, nz) + pad) / g) | 0);
  let cx = nx, cz = nz, blockedId = 0, blockedD2 = 1e9;
  for (let pass = 0; pass < 2; pass++) {
    let hitPass = false;
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        const ci = gz * W + gx;
        if (eins && eins[ci] === uPl) continue;
        const cell = grid[ci];
        for (let k = 0; k < cell.length; k++) {
          const o = cell[k];
          if (o === u || o.hp <= 0 || o.rm || !o.mil || o.crew || o.under || o.inside || o.cl || o.trb || o.lk) continue;
          if (o.kind === 'civ' || o.kind === 'siege' || (o.up | 0) !== uUp || o.pl === uPl) continue;
          const od = UNITS[o.u];
          if (od?.engine || !w.foe(uPl, o.pl)) continue;
          if (Math.abs(o.y - uY) >= 1.2) continue;
          const minDist = (uMount || od?.mount) ? 0.66 : 0.48;
          const cdx = ux - o.x, cdz = uz - o.z, curD2 = cdx * cdx + cdz * cdz;
          const ndx = cx - o.x, ndz = cz - o.z, newD2 = ndx * ndx + ndz * ndz;
          const minD2 = minDist * minDist;
          if (newD2 < minD2 && newD2 < curD2) {
            const newD = Math.sqrt(newD2), curD = Math.sqrt(curD2);
            const keepD = curD < minDist ? curD : minDist;
            if (newD > 1e-6) {
              cx = o.x + (ndx / newD) * keepD;
              cz = o.z + (ndz / newD) * keepD;
            } else {
              cx = ux; cz = uz;
            }
            hitPass = true;
            if (!blockedId || curD2 < blockedD2) { blockedId = o.id; blockedD2 = curD2; }
          }
        }
      }
    }
    if (!hitPass) break;
  }
  if (!blockedId) return 0;
  // Letzte Absicherung in engen Lücken: niemals tiefer in einen blockierenden Feindkern gleiten
  for (let gz = z0; gz <= z1; gz++) {
    for (let gx = x0; gx <= x1; gx++) {
      const ci = gz * W + gx;
      if (eins && eins[ci] === uPl) continue;
      const cell = grid[ci];
      for (let k = 0; k < cell.length; k++) {
        const o = cell[k];
        if (o === u || o.hp <= 0 || o.rm || !o.mil || o.crew || o.under || o.inside || o.cl || o.trb || o.lk) continue;
        if (o.kind === 'civ' || o.kind === 'siege' || (o.up | 0) !== uUp || o.pl === uPl) continue;
        const od = UNITS[o.u];
        if (od?.engine || !w.foe(uPl, o.pl)) continue;
        if (Math.abs(o.y - uY) >= 1.2) continue;
        const minDist = (uMount || od?.mount) ? 0.66 : 0.48;
        const cdx = ux - o.x, cdz = uz - o.z, curD2 = cdx * cdx + cdz * cdz;
        const ndx = cx - o.x, ndz = cz - o.z, newD2 = ndx * ndx + ndz * ndz;
        if (newD2 < minDist * minDist && newD2 < curD2 - 1e-6) {
          cx = ux; cz = uz;
          break;
        }
      }
    }
  }
  if (!w.inside(cx, cz, 1)) { cx = ux; cz = uz; }
  else {
    const bj = w.idx(cx, cz), uj = w.idx(ux, uz);
    if (bj !== uj && w.nav) {
      if (uUp ? (w.nav.deck[bj] <= NO_DECK || !w.nav.deckStep(uj, bj)) : (!w.nav.pass(bj, uPl) && w.nav.pass(uj, uPl))) {
        cx = ux; cz = uz;
      }
    }
  }
  out[0] = cx; out[1] = cz;
  return blockedId;
}
// Hoehe nachfuehren: kleine Stufen mit hoechstens einem Viertel je Takt (gemessen am Taktbeginn, darum darf man es im selben Takt mehrmals rufen), grosse Spruenge gehen durchs Innere des Turms und gelten sofort
export const stufe = (u, ziel) => { u.y = Math.abs(ziel - u.y) > 0.9 || Math.abs(u.y - u.oy) > 0.9 ? ziel : Math.max(u.oy - 0.25, Math.min(u.oy + 0.25, ziel)); };
export const setAnim = (w, u, a) => { if (u.anim !== a) { u.anim = a; u.at = w.t; } };
// Manche Befehle merken sich, was der Mann gerade tut (o.tut, bisher nur flick in flickwerk.js). Hier führen Schritt und Halt es nach, damit niemand den Namen der Bewegung fragen muss
export const TUT = { steht: 0, geht: 1, schaufelt: 2 };
export const bleibt = u => { if (u.o?.tut) u.o.tut = TUT.steht; };
const geht = (u, zuFuss) => { if (u.o?.tut !== undefined) u.o.tut = zuFuss ? TUT.geht : TUT.steht; };
export const nodeOf = (w, u) => { const i = w.idx(u.x, u.z); return u.up ? i + w.N * w.N : i; };

// Ein Zivilist, den etwas mitten auf Treppe, Leiter oder in der Turmtür aufgehalten hat, steht danach dort, wo er wirklich ist: oben nur, wenn ein Wehrgang unter ihm liegt, sonst am Boden.
// Sonst zählt er weiter zur Mauerkrone, findet nie wieder einen Weg und bleibt für immer stehen. Heilt auch alte Spielstände. Soldaten auf Leitern regelt der Sturm selbst
export function landen(w, u) {
  if (u.u !== 'civ' || (!u.up && !u.lk)) return false;
  const d = w.nav.deck[w.idx(u.x, u.z)], oben = u.up && d > NO_DECK, neu = !!u.up !== !!oben;
  u.up = oben ? 1 : 0; u.lk = 0; u.lift = 0; if (!u.inb || neu) u.y = oben ? d : w.hAt(u.x, u.z);
  return neu;
}

// Am Lagerplatz stehen die Stapel dicht an dicht: Abgelegt und geholt wird vom Rand aus. Aus der gewünschten Kachel wird die am Rand, die ihr und dem Kommenden am nächsten liegt, nie eine Ecke, dort stehen Pfosten, und nicht dort, wo gerade ein Karren hält
const _r = [0, 0];
function rand(w, b, i) { const x = i % w.N - b.x, z = ((i / w.N) | 0) - b.z, kx = x === 0 ? -1 : x === b.w - 1 ? 1 : 0, kz = z === 0 ? -1 : z === b.d - 1 ? 1 : 0; _r[0] = kx; _r[1] = kz; return !!kx !== !!kz; }
function ablage(w, u, node) {
  const b = w.bld(w.occ[node]); if (b?.t !== 'stock') return node; const N = w.N, X = node % N, Z = (node / N) | 0; let best = node, bd = 1e9;
  for (const i of w.tiles(b)) { if (!rand(w, b, i) || !w.nav.pass(i + _r[0] + _r[1] * N, u.pl)) continue; const x = i % N, z = (i / N) | 0, d = hyp(x + 0.5 + _r[0] - u.x, z + 0.5 + _r[1] - u.z) + 0.7 * hyp(x - X, z - Z) + (w.nav.voll[i + _r[0] + _r[1] * N] > 4 ? 5 : 0); if (d < bd) { bd = d; best = i; } }
  return best;
}

// Weg suchen. true = Weg gesetzt, false = unerreichbar, undefined = spaeter erneut versuchen
export function pathTo(w, u, node, opt = {}) {
  if (u.u === 'civ') { landen(w, u); opt = { ...opt, civ: 1 }; if (node < w.nav.S && w.nav.hof[node] === 3 && !u.siteJob && u.q?.[0]?.[0] === 'go') node = ablage(w, u, node); }
  let a = nodeOf(w, u), out = 0; const nav = w.nav, S = nav.S; if (UNITS[u.u]?.engine || (u.kind === 'oxcart' && u.u === 'civ' && !u.up)) opt = { ...opt, ground: true }; // auch kein Ochse steigt auf die Mauer
  if (node >= S && !u.up && UNITS[u.u]?.mount) return false; // kein Pferd geht die Treppe hinauf
  if (!nav.walk(a, u.pl) && a < S) { const n = nav.nearest(u.x, u.z, u.pl, -1, 8); if (n < 0) return false; a = n; out = 1; }
  const E = u.kind === 'oxcart' && nav.wagen?.get(u.id), V = E ? E.map(i => { const v = nav.voll[i]; nav.voll[i] = 0; return v; }) : null; // der eigene Wagen steht ihm nicht im Weg
  try {
    if (MARSCH.GERADE.an && u.mil && !UNITS[u.u]?.engine && !(u.rw > w.t) && (MARSCH.GERADE.alle || eigen(w, u))) return umHaufen(w, u, () => { const p = nav.find(a, node, u.pl, { ...opt, raw: 1 }); if (p === undefined) return undefined; if (!p) return false; if (out) p.unshift(a); u.path = bahnen(w, u, a, p); u.pi = 0; u.goal = node; u.ers = 0; seg(w, u); return true; });
    const p = nav.find(a, node, u.pl, u.rw > w.t ? { ...opt, raw: 1 } : opt); if (p === undefined) return undefined; if (!p) return false;
    if (out) p.unshift(a); u.bahn = null; u.path = p; u.pi = 0; u.goal = node; u.ers = 0; seg(w, u); return true;
  } finally { if (E) E.forEach((i, k) => { nav.voll[i] = V[k]; }); }
}
// Soldaten, die der Spieler selbst führt: nicht der Gegner, nicht der Angreifer der Sturm-Partie (w.flags.lauf), nicht das Heer unter dem Hauptmann
const eigen = (w, u) => { const H = w.flags.heer; return !w.pl[u.pl]?.ai && w.flags.lauf?.von !== u.pl && !(H && H.von === u.pl && H.st !== 'frei' && !H.frei?.includes(u.id)); };
// Leute gehen auf ihrer rechten Seite, jeder ein bisschen anders weit: Wer sich begegnet, kommt so meist ohne Ausweichen aneinander vorbei. Quer zur Mitte zwischen Zulauf und Weiterweg, immer innerhalb der Kachel und an einer Hauswand nicht so weit. Der letzte Punkt bleibt, wie er ist
function spur(w, u, i, oben) {
  const p = u.path, S = w.nav.S, N = w.N; if (u.pi === p.length - 1) return; const eben = n => n !== undefined && n >= S === oben, nx = i % N + 0.5, nz = ((i / N) | 0) + 0.5, v = u.pi ? p[u.pi - 1] : undefined, q = p[u.pi + 1], vor = eben(v), nach = eben(q);
  let ax = nx - (vor ? v % N + 0.5 : u.x), az = nz - (vor ? ((v % S / N) | 0) + 0.5 : u.z), bx = nach ? q % N + 0.5 - nx : 0, bz = nach ? ((q % S / N) | 0) + 0.5 - nz : 0; const la = hyp(ax, az) || 1, lb = hyp(bx, bz) || 1;
  const hx = ax / la + bx / lb, hz = az / la + bz / lb, l = hyp(hx, hz); if (l < 0.2) return; const wand = !oben && w.nav.solid[w.idx(nx - hz / l, nz + hx / l)] === 1, r = (u.kind === 'oxcart' ? 0.1 : oben ? 0.19 : (0.17 + 0.12 * u.sd) * (wand ? 0.4 : 1)) / l; u.tx = nx - hz * r; u.tz = nz + hx * r;
}
function seg(w, u) { // Abschnitt beginnt
  const n = u.path && u.path[u.pi]; if (n === undefined) return; const S = w.nav.S, up = n >= S, i = up ? n - S : n, free = !up && w.nav.solid[i] === 0;
  u.tx = i % w.N + 0.5 + (free ? u.off : u.off * 0.6); u.tz = ((i / w.N) | 0) + 0.5 + (free ? u.of2 : u.of2 * 0.6); if (w.nav.solid[i] === 2 && !up) { u.tx = i % w.N + 0.5; u.tz = ((i / w.N) | 0) + 0.5; } else if (u.bahn && aufBahn(w, u)) { u.tx = u.bahn[2 * u.pi + 2]; u.tz = u.bahn[2 * u.pi + 3]; }
  else if (u.u === 'civ' && !up) {
    if (w.nav.hof[i] === 3 && u.pi === u.path.length - 1) { const b = w.bld(w.occ[i]); if (b?.t === 'stock' && rand(w, b, i)) { if (_r[0]) u.tx = b.cx + _r[0] * (b.w / 2 - 0.1); else u.tz = b.cz + _r[1] * (b.d / 2 - 0.1); } }
    else if (free && !u.siteJob) spur(w, u, i, false);
  } else if (u.u === 'civ' && up && w.nav.dk[i] === 1) spur(w, u, i, true); // auf dem Wehrgang ebenso
  u.sy = u.y; u.sl = Math.max(0.01, hyp(u.tx - u.x, u.tz - u.z)); u.ty = up ? w.nodeY(n) : -1; u.lift = up && u.up ? 2 : up !== !!u.up ? (w.nav.dk[up ? i : w.idx(u.x, u.z)] === 2 ? 2 : 1) : 0; u.treppe = up !== !!u.up && u.lift === 2 ? 1 : 0; u.lk = 0; u.ls = (u.up ? S : 0) + w.idx(u.x, u.z); // lift 1: Treppe oder Leiter, gleichmaessig; 2: Wehrgang und Turmtuer, dort zaehlt der Boden unter den Fuessen
  if (up !== !!u.up) { const ls = w.nav.links.get((u.up ? 1 : 0) * S + w.idx(u.x, u.z)); u.lk = 1; if (ls) for (const l of ls) if (l.to === n) u.lk = l.k; if (u.lk > 1) u.lift = 1; }
}
// Only completed segments count. Stairs and debris beside a breach are not entry points.
function recordEntry(w, u, i, up) {
  if (up) {
    if (u.lk !== 2) return;
    const link = w.ladders.find(l => l.up >= 1 && l.z * w.N + l.x === u.ls && l.tz * w.N + l.tx === i);
    const owner = w.wk[i] ? w.wown[i] : w.bld(w.occ[i])?.pl;
    if (link && owner >= 0 && w.foe(u.pl, owner)) u.entry = { kind: link.k, i, owner, t: w.t };
  } else if (w.nav.solid[i] === 2) {
    const gate = w.bld(w.occ[i]);
    if (gate?.gate?.br && w.foe(u.pl, gate.pl)) u.entry = { kind: 'gate', i, owner: gate.pl, t: w.t };
  } else if ((w.schuttK[i] & 12) === 4 && !w.wk[i] && !w.occ[i]) {
    u.entry = { kind: 'breach', i, t: w.t };
  }
}
// Der gerade Weg streift eine Hausecke, weil jeder ein Stück neben der Kachelmitte geht: Leute im Dorf gehen dann an der Wand entlang um die Ecke, statt stehen zu bleiben und auf Treppenstufen weiterzulaufen
const _e = [0, 0];
function entlang(w, u, dx, dz, mv) {
  const ax = Math.abs(dx), az = Math.abs(dz), x = u.x + Math.sign(dx) * Math.min(ax, mv), z = u.z + Math.sign(dz) * Math.min(az, mv), fx = ax > 0.02 && w.nav.pass(w.idx(x, u.z), u.pl), fz = az > 0.02 && w.nav.pass(w.idx(u.x, z), u.pl);
  if (!fx && !fz) return false; if (fx && (!fz || ax >= az)) { _e[0] = x; _e[1] = u.z; } else { _e[0] = u.x; _e[1] = z; } return true;
}
// ein Schritt. 'arrived' | 'moving' | 'blocked' | 'wait'
export function step(w, u, spd, anim = 'walk') {
  u._kontaktFeind = 0;
  if (!u.path) return 'arrived'; if (u.lf && u.lf.T === w.t) { const r = wegSchritt(w, u, spd, anim); if (r) return r; } const S = w.nav.S; let left = u.flT === w.t ? spd / 10 * u.flV : spd / 10; const T = w.map.ter[w.idx(u.x, u.z)]; if (!u.up) { if (T === TER.SHALLOW) left *= 0.55; else if (T === TER.MARSH) left *= istMoorFlott(w, u) ? 0.82 : 0.62; if (w._sn) { const s = w.schutt[w.idx(u.x, u.z)]; if (s > 15) left *= Math.max(0.5, 1 - s / 230); } }
  while (left > 1e-4) {
    const n = u.path[u.pi]; if (n === undefined) { u.path = null; return 'arrived'; }
    if (n >= S && UNITS[u.u]?.engine) { u.path = null; return 'blocked'; }
    const up = n >= S, i = up ? n - S : n; if (!w.nav.walk(n, u.pl) || (up !== !!u.up && !w.nav.links.get(n)?.some(l => l.to === u.ls))) { if (u.lk) { const m = u.up && !up && u.lk > 1 && w.nav.walk(n, u.pl) ? n : u.ls, a = m % S; u.x = a % w.N + 0.5; u.z = ((a / w.N) | 0) + 0.5; u.y = w.nodeY(m); u.up = m >= S ? 1 : 0; u.lk = 0; u.lift = 0; } u.path = null; return 'blocked'; } // Leiter weg: an ihren Fuss, auch wer gerade herunterkommt
    if (!up && w.nav.solid[i] === 2) { const b = w.bld(w.occ[i]), g = b && (b.gate || w.bridgeGate(b)); if (g && g.open < 0.8) { bleibt(u); setAnim(w, u, 'idle'); return 'wait'; } }
    if (!u.trb && u.treppe && up !== !!u.up && u.lk === 1) {
      const b = w.bld(w.occ[up ? i : w.idx(u.x, u.z)]);
      if (b && hatWendeltreppe(b) && u.mil && !UNITS[u.u]?.engine && !UNITS[u.u]?.mount) {
        const side = treppenSeite(b, u.x, u.z);
        const status = kannTreppeBetreten(w, u, b, up ? 1 : -1, undefined, side);
        if (status === 'busy') { bleibt(u); setAnim(w, u, 'idle'); return 'wait'; }
        if (status === 'ok') { startTreppe(w, u, b, up ? 1 : -1, undefined, side); return 'moving'; }
      }
    }
    if (!u.trb && u.up && up && u.mil && !UNITS[u.u]?.engine && !UNITS[u.u]?.mount) {
      const dstY = w.nodeY(n), dy = dstY - u.y;
      if (Math.abs(dy) > 0.9) {
        const b = w.bld(w.occ[dy > 0 ? i : w.idx(u.x, u.z)]);
        if (b && hatWendeltreppe(b)) {
          const dir = dy > 0 ? 1 : -1;
          const side = treppenSeite(b, u.x, u.z);
          const startP = dy > 0 ? treppenHoeheP(b, u.y) : 0.97;
          const status = kannTreppeBetreten(w, u, b, dir, startP, side);
          if (status === 'busy') { bleibt(u); setAnim(w, u, 'idle'); return 'wait'; }
          if (status === 'ok') { startTreppe(w, u, b, dir, startP, side); return 'moving'; }
        }
      }
    }
    const bahn = u.bahn && !u.lk && aufBahn(w, u); if (bahn && umrundet(w, u)) { if (u.mil) recordEntry(w, u, i, up); u.pi++; seg(w, u); continue; } const vor = bahn && voraus(w, u, spd / 10);
    const dx = (vor ? vor[0] : u.tx) - u.x, dz = (vor ? vor[1] : u.tz) - u.z, d = hyp(dx, dz), k = u.lk === 2 ? 0.34 : u.lk ? 0.6 : 1, steil = u.lift === 1 ? Math.abs((up ? u.ty : w.hAt(u.tx, u.tz)) - u.sy) / u.sl : 0, mv = Math.min(d, left * k, steil > 0.1 ? Math.max(0, 0.36 - Math.abs(u.y - u.oy)) / steil : d); // hoechstens 0,36 Hoehe je Takt: Wer eine steile Treppe hinunterrennt, faellt sie nicht hinab
    if (d > 1e-3) {
      let sx = dx / d, sz = dz / d, deflected = false;
      if (u.mil && !u.up && !up && !bahn && !u.lk && !u.lift && d > 0.35) {
        const s = ausweichKraft(w, u, u.x, u.z, sx, sz, sz, -sx, mv, 1);
        if (s) { const q = Math.max(-0.85, Math.min(0.85, s * 0.55)), g = Math.sqrt(1 - q * q), rx = sz, rz = -sx; sx = sx * g + rx * q; sz = sz * g + rz * q; }
      }
      let nx = u.x + sx * mv, nz = u.z + sz * mv;
      if (bahn && !w.nav.pass(w.idx(nx, nz), u.pl)) { const e = wegEntlang(w, u, dx, dz, mv); if (e) [nx, nz] = e; }
      if (!u.up && !up) {
        if (u.mil && umgehe(w, u, nx, nz, _h)) { nx = _h[0]; nz = _h[1]; deflected = true; }
      }
      let bk = 0;
      if (u.mil && !!u.up === up && !u.lk && !u.cl && !u.trb) {
        bk = feindSperre(w, u, u.x, u.z, nx, nz, _bk);
        if (bk) { nx = _bk[0]; nz = _bk[1]; u._kontaktFeind = bk; }
      }
      if (!u.up && !up) {
        let j = w.idx(nx, nz); if (j !== w.idx(u.x, u.z)) { if (u.u === 'civ' && !bahn && w.nav.solid[j] === 1 && j !== i && entlang(w, u, dx, dz, mv)) { nx = _e[0]; nz = _e[1]; j = w.idx(nx, nz); } if (w.nav.solid[j] && j !== i && !w.nav.pass(j, u.pl) && w.nav.pass(w.idx(u.x, u.z), u.pl)) { u.path = null; u.rw = w.t + 40; return 'blocked'; } if (!u.mil && w.trail[j] < 250) w.trail[j] += 2; else if (u.mil && w.trail[j] < 200) w.trail[j] += 1; if (u.u === 'civ') w.pfad[j] = Math.min(PFAD.max, w.pfad[j] + (u.kind === 'oxcart' ? PFAD.wagen : PFAD.tritt)); }
      }
      const adx = nx - u.x, adz = nz - u.z, moved = hyp(adx, adz);
      u.x = nx; u.z = nz;
      if (deflected && !bk && moved > 0.005) u.yaw = Math.atan2(adx, adz);
      else if (d > 0.05) u.yaw = Math.atan2(dx, dz);
      if (u.lift === 2) { const k = w.nav.deck[w.idx(u.x, u.z)], t = k > NO_DECK ? k : up && u.up ? u.y : w.hAt(u.x, u.z); stufe(u, t); }
      else if (u.lift) { const f = 1 - Math.max(0, d - mv) / u.sl; const ty = up ? u.ty : w.hAt(u.tx, u.tz); u.y = u.sy + (ty - u.sy) * Math.min(1, f); } else u.y = w.hAt(u.x, u.z);
      geht(u, u.lk !== 2 && !UNITS[u.u]?.mount); setAnim(w, u, u.lk === 2 ? 'climb' : anim); left -= mv / k;
      if (bk && moved < mv * 0.25) break;
    } else {
      if (u.lift === 2) { const k = w.nav.deck[w.idx(u.x, u.z)], t = k > NO_DECK ? k : up && u.up ? u.y : w.hAt(u.x, u.z); stufe(u, t); }
      else if (u.lift) { const f = 1 - Math.max(0, d - mv) / u.sl; const ty = up ? u.ty : w.hAt(u.tx, u.tz); u.y = u.sy + (ty - u.sy) * Math.min(1, f); } else u.y = w.hAt(u.x, u.z);
      geht(u, u.lk !== 2 && !UNITS[u.u]?.mount); setAnim(w, u, u.lk === 2 ? 'climb' : anim); left -= mv / k;
    }
    const rem = hyp(u.tx - u.x, u.tz - u.z);
    if (vor ? rem < 0.02 : (!u._kontaktFeind && d - mv < 0.02) || rem < 0.02 || (!u._kontaktFeind && u.mil && !u.up && !up && !u.lk && !u.lift && u.pi < u.path.length - 1 && rem < 0.72 && (u.tx - u.x) * dx + (u.tz - u.z) * dz <= 0.15)) {
      if (u.mil && !u.up) recordEntry(w, u, i, up);
      u.up = up ? 1 : 0; const y = up ? w.nodeY(n) : w.hAt(u.x, u.z); if (u.lift === 2) stufe(u, y); else u.y = y; u.pi++; u.lift = 0; u.treppe = 0; if (u.pi >= u.path.length) { u.path = null; return 'arrived'; } seg(w, u);
    } else break;
  }
  return 'moving';
}
// gerade Bewegung ohne Wegfindung (im Gebaeude, auf dem Feld)
export function slide(w, u, x, z, spd, y, anim = 'walk') {
  u._kontaktFeind = 0;
  const dx = x - u.x, dz = z - u.z, d = hyp(dx, dz), mv = spd / 10;
  if (d <= mv) {
    let tx = x, tz = z;
    if (u.mil && !u.up && umgehe(w, u, tx, tz, _h)) { tx = _h[0]; tz = _h[1]; }
    const bk = u.mil && !u.lk && !u.cl && !u.trb ? feindSperre(w, u, u.x, u.z, tx, tz, _bk) : 0;
    if (bk) { tx = _bk[0]; tz = _bk[1]; u._kontaktFeind = bk; }
    u.x = tx; u.z = tz; u.y = y ?? w.hAt(tx, tz); return !bk;
  }
  let sx = dx / d, sz = dz / d;
  if (u.mil && !u.up && !umgehe(w, u, x, z, _h)) {
    const s = ausweichKraft(w, u, u.x, u.z, sx, sz, sz, -sx, mv, 1);
    if (s) { const q = Math.max(-0.85, Math.min(0.85, s * 0.55)), g = Math.sqrt(1 - q * q), rx = sz, rz = -sx; sx = sx * g + rx * q; sz = sz * g + rz * q; }
  }
  let nx = u.x + sx * mv, nz = u.z + sz * mv;
  const hit = u.mil && !u.up && umgehe(w, u, nx, nz, _h);
  if (hit) { nx = _h[0]; nz = _h[1]; }
  const bk = u.mil && !u.lk && !u.cl && !u.trb ? feindSperre(w, u, u.x, u.z, nx, nz, _bk) : 0;
  if (bk) { nx = _bk[0]; nz = _bk[1]; u._kontaktFeind = bk; }
  const adx = nx - u.x, adz = nz - u.z, moved = hyp(adx, adz);
  u.x = nx; u.z = nz;
  const ty = y != null && d < 0.9 ? y : w.hAt(u.x, u.z), e = (ty - u.y) * (d < 0.9 ? 0.6 : 0.5); u.y += Math.abs(ty - u.y) > 1.2 ? e : Math.max(-0.3, Math.min(0.3, e)); // erhoehte Plaetze erst auf dem letzten Schritt
  u.yaw = !bk && moved > 0.005 ? Math.atan2(adx, adz) : Math.atan2(dx, dz); geht(u, true); setAnim(w, u, anim);
  return (hit || bk) && d <= mv + 1.4 && moved < mv * 0.25;
}
export { seg, eigen, recordEntry }; // für js/sim/fluss.js
