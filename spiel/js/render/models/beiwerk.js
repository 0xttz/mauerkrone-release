// Alltagsdinge an den Bauten: Holzstoss, Fass, Leiter, Waesche, Netz … passend zu Gewerbe und Jahreszeit.
//   beistellen(m, typ, v, lvl)  stellt am fertigen Modell auf, was immer dasteht, und gibt { warm, herbst, winter } zurueck: [{ name, form, x, y, z, ry }]
// Niemand traegt Plaetze von Hand ein: Das Modell wird in ein Raster gelegt, daraus ergeben sich freie Wandstuecke und freier Hof.
// Tueren, Fenster, bewegliche Teile, Wege von der Tuer zu den Arbeitsplaetzen, Weiden und Felder bleiben frei.
import { BLD } from '../../data/buildings.js';
import { DRIN } from '../../data/tageslauf.js';
import { SPOTS } from '../../data/spots/index.js';
import { GEWERKE, HALDE } from '../../data/gewerke.js';
import { LAY } from '../kit.js';
import { P } from '../palette.js';
import { hash2 } from '../../core/rng.js';
import { DINGE, ding, wandfuss } from './dinge.js';
import { V, sheet } from './goods.js';

const { min, max, abs, floor, ceil, hypot, sin, cos, PI } = Math, H = PI / 2;
// immer | warm (Fruehling, Sommer) | herbst | winter. Die Reihenfolge ist der Vorrang, gebaut wird, was Platz findet. viele = hoechstens so viele feste Dinge
const W = 'schlitten holzstoss', T = (immer, warm = '', herbst = '', winter = W, viele = 3) => ({ immer: immer.split(' ').filter(Boolean), warm: warm.split(' ').filter(Boolean), herbst: herbst.split(' ').filter(Boolean), winter: winter.split(' ').filter(Boolean), viele });
// Sechs Grundrisse je Stufe in stadt.js, dann ihre Spiegelbilder. Im Hof steht
// schon der Hühnerstall, Hackklotz, Stall, Apfelbaum, Bienenstand oder Fasskarren.
const garten = T('regentonne korb', 'waescheleine', 'kohl', 'holzstoss reisig', 2);
const holz = T('saegebock bretterstapel schemel', 'schubkarre', 'saecke', 'schlitten holzstoss reisig', 2);
const stall = T('eimer', 'garben', 'kohl', 'heuhaufen reisig');
const apfel = T('regentonne', 'kruege', 'aepfel', 'reisig', 2);
const kraut = T('bank korb', 'waescheleine kruege', 'aepfel', 'reisig', 2);
const fass = T('bretterstapel schemel', 'fass kruege', 'aepfel', 'holzstoss reisig', 2);
const handel = T('fass bank', 'schubkarre kruege', 'saecke', 'holzstoss reisig korb', 2);
const KATE = [garten, holz, stall, apfel, kraut, fass];
const BUERGER = [garten, holz, stall, handel, kraut, fass];
const PATRIZ = [kraut, holz, handel, handel, kraut, fass];
export const GEWERBE = {
  house: [KATE, BUERGER, PATRIZ],
  // Rohstoffe
  woodcutter: T('leiter schubkarre regentonne', '', '', W), forester: T('leiter eimer regentonne', 'schubkarre', 'reisig'), hunter: T('holzstoss regentonne eimer', '', '', W), fisher: T('reuse fass eimer', 'netz stockfisch', 'stockfisch netz', 'schneehaufen holzstoss'),
  oxpost: T('joch garben eimer', '', 'garben'), quarry: T('schubkarre leiterQuer schleifstein'), ironmine: T('schubkarre leiterQuer balken'), pitchery: T('fass holzstoss schubkarre'), market: T('fass saecke korb', '', 'aepfel kohl', 'schneehaufen'),
  // Nahrung
  granary: T('saecke leiter karren', '', 'garben saecke', W), mill: T('saecke muehlstein karren', '', 'garben saecke'), bakery: T('holzstoss saecke fass', 'kruege', '', 'holzstoss schneehaufen'), brewery: T('fass saecke holzstoss', 'fass', 'saecke'), inn: T('fass bank holzstoss', 'waescheleine kruege', 'aepfel', 'schneehaufen holzstoss'),
  orchard: T('korb', 'kruege', 'aepfel', 'reisig'), cabbage: T('rechen schubkarre', '', 'kohl kohl'), wheat: T('rechen karren', '', 'garben garben'), hopyard: T('korb', 'schubkarre', 'saecke', 'schlitten'), dairy: T('butterfass schemel', 'kruege', 'kruege', 'korb'), piggery: T('eimer garben', '', 'aepfel'),
  // Werkstaetten
  smith: T('holzstoss schubkarre wagenrad'), armourer: T('schleifstein holzstoss regentonne'), bowyer: T('bretterstapel regentonne schemel'), shafter: T('balken bretterstapel schemel'), tanner: T('fass regentonne holzstoss', '', 'reisig'), weaver: T('korb regentonne bank', 'waescheleine', '', 'holzstoss schneehaufen'),
  chandler: T('holzstoss fass kruege'), winepress: T('fass leiterQuer korb', '', 'fass korb', 'holzstoss'), bees: T('leiter eimer'), sheep: T('regentonne garben', '', 'garben'), vineyard: T('korb leiterQuer', '', 'fass'), kitchen: T('holzstoss fass saecke', '', 'kohl aepfel', 'holzstoss schneehaufen'),
  // Hof und Heer
  tithe: T('saecke karren leiter', '', 'garben saecke'), armoury: T('fass bretterstapel leiter'), barracks: T('holzstoss fass bank', 'waescheleine', '', 'schneehaufen holzstoss'), merc: T('fass bank', 'waescheleine'), stable: T('garben schubkarre wagenrad', '', 'heuhaufen garben'), siegeyard: T('balken saegebock schleifstein'),
  hamlet: T('holzstoss reisig leiterQuer', 'waescheleine rechen', 'kohl garben', 'schneehaufen holzstoss'),
  // Stadt
  firewatch: T('leiterQuer eimer regentonne', '', '', 'schneehaufen'), healer: T('korb regentonne kruege', 'waescheleine', 'aepfel', 'schneehaufen holzstoss'), bath: T('holzstoss regentonne eimer', 'waescheleine', '', 'holzstoss schneehaufen'), nightman: T('schubkarre eimer fass', '', '', 'schneehaufen'), ratter: T('korb holzstoss eimer', '', '', 'holzstoss'),
  guardhouse: T('holzstoss fass bank', '', '', 'schneehaufen holzstoss'), guild: T('fass leiter bank', '', '', 'schneehaufen'), chapel: T('leiterQuer regentonne', '', '', 'schneehaufen', 1), church: T('leiterQuer regentonne bretterstapel', '', '', 'schneehaufen', 2),
};
// Bauten, um die herum Hof ist: Wandfuss mit Trittspuren statt Gras
const HOF = new Set('smith armourer bowyer shafter tanner brewery bakery inn kitchen barracks stable siegeyard armoury guardhouse market guild'.split(' '));
export const FORMEN = 2; // so viele Formen je Ding der Jahreszeit, jede wird nur einmal gebaut

// Eine Bank, drei Nutzungen. Die beiden Bohlen bleiben am Haus, ihren Belag
// wechselt BuildingView wie die übrigen Jahresstücke. Maße inklusive Überstand.
const MILCHBANK = { b: 0.50, t: 0.196, h: 0.64, top: 0.32 };
const SORTIERTISCH = { b: 0.50, t: 0.21, h: 0.64, top: 0.32 };
const DARRE = { b: 0.56, t: 0.26, h: 1.13, top: 0.25 };
const eiche = { c: P.oakLight, lay: LAY.TIMBER };
function hofbank(m, bank, wurf) {
  const y = bank.top, lang = bank === DARRE, l = lang ? 1.03 : 0.95;
  for (const q of [-1, 1]) {
    if (bank === SORTIERTISCH) {
      // Schragen mit gekreuzten Beinen. Die hintere Leiste hält das Obst auf dem Brett.
      for (const s of [-1, 1]) {
        const x = q * l * 0.35 + s * 0.025;
        m.beam(x, -0.015, s * 0.15, x, y - 0.045, -s * 0.115, 0.05, { ...eiche, open: true });
      }
    } else m.box(q * l * 0.36, -0.025, 0, 0.075, y - 0.016, 0.29, { ...eiche, taper: 0.014, skip: 'bt' });
    m.box(0.008 * q, y - 0.041, q * 0.09, l - wurf(301 + q) * 0.025, 0.041, 0.178, { c: q < 0 ? P.woodGrey : P.woodPale, lay: LAY.PLANKS });
  }
  if (bank === SORTIERTISCH) {
    m.box(0, y - 0.04, -0.19, 0.94, 0.125, 0.032, eiche);
    return;
  }
  if (bank === MILCHBANK) {
    // Abtropftuch mit eingewebter Kante. Über das Brett gelegt, mit Falten am Saum.
    const x = wurf(305) < 0.5 ? -0.21 : 0.21;
    const reihen = [[-0.14, 0, 0], [0.178, 0, 0], [0.185, 0.023, 0], [0.187, 0.17, 1], [0.187, 0.19, 1], [0.187, 0.23, 1]];
    const G = reihen.map(([z, fall, k]) => [-2, -1, 0, 1, 2].map(i =>
      V(x + i * 0.078 + z * 0.12, y + 0.005 - fall - k * (0.009 * i + 0.012 * wurf(310 + i)), z + k * 0.009 * cos(i * 2.8))));
    sheet(m, G.reverse(), { lay: LAY.CLOTH, c: P.cloth, col: i => i === 1 ? { c: P.red } : null });
    return;
  }
  // Zwei Kräuterbündel und ein Zwiebelzopf über der Bank am Zaun.
  for (const q of [-1, 1]) m.beam(q * 0.49, -0.02, -0.20, q * 0.48, 1.09, -0.21, 0.054, eiche);
  m.beam(-0.55, 1.055, -0.17, 0.55, 1.04, -0.17, 0.045, { c: P.woodGrey, lay: LAY.BARK });
  const bast = { lay: LAY.STRAW, c: P.hay, skip: 't' };
  for (let i = 0; i < 3; i++) {
    const x = -0.33 + 0.3 * i + 0.06 * wurf(320 + i), y = 1.05 - x * 0.014;
    if (i === 1) {
      m.cyl(x, y - 0.355, -0.15, 0.019, 0.028, 0.375, 4, bast);
      for (let j = 0; j < 4; j++) {
        const u = x + sin(j * 2.4) * 0.042, z = -0.15 + cos(j * 2.4) * 0.042;
        m.blob(u, y - 0.125 - j * 0.073, z, 0.065, { nu: 5, nv: 3, noise: 0.06, c: j % 2 ? P.plasterOchre : P.linen });
      }
      continue;
    }
    m.cyl(x, y - 0.11, -0.15, 0.035, 0.018, 0.13, 4, bast);
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4 + i, r = 0.056 + 0.047 * wurf(340 + i * 9 + j);
      const len = 0.22 + 0.12 * wurf(370 + i * 9 + j) + i * 0.025;
      const blatt = (u, t, w) => V(x + sin(a) * u + cos(a) * w, y - t, -0.14 + cos(a) * u - sin(a) * w);
      m.quad(blatt(r * 0.68, len + 0.04 + r / 2, sin(a) * 0.032), blatt(r, len, 0.043), blatt(0, 0.079, 0), blatt(r, len - 0.045, -0.04),
        { lay: LAY.LEAF, c: [P.leafDark, P.leafGold, P.moss, P.leaf][(i + j) % 4] });
    }
  }
}

const Z = 0.05, SEITEN = [[0, 1, 0], [1, 0, H], [0, -1, PI], [-1, 0, -H]]; // Rasterweite; Normale nach aussen und Drehung
export function beistellen(m, typ, v = 0, lvl = 0) {
  let G = GEWERBE[typ]; if (!G) return null; if (typ === 'house') G = G[min(lvl, G.length - 1)][v % 6];
  const hof = typ === 'house' || typ === 'dairy' || typ === 'orchard' || typ === 'hopyard';
  const [bw, bd] = BLD[typ].s, nx = round(bw / Z), nz = round(bd / Z), n = nx * nz, X0 = -bw / 2, Z0 = -bd / 2, saat = hash(typ) + v * 31 + lvl * 7, wurf = k => hash2(saat, k, 419), I = (x, z) => floor((z - Z0) / Z) * nx + floor((x - X0) / Z), drin = (x, z) => x >= X0 && z >= Z0 && x < -X0 && z < -Z0;
  const tief = new Float32Array(n).fill(99), grund = new Float32Array(n), glas = new Float32Array(n).fill(99), wand = SEITEN.map(() => new Uint8Array(n)), fuss = SEITEN.map(() => new Float32Array(n).fill(-99)), weg = new Uint8Array(n);
  // 1. Modell abtasten: je Feld die unterste Kante ueber dem Boden, dazu senkrechte Flaechen je Himmelsrichtung
  const P = m.pos, A = m.aux; for (let i = 0, q = 0; i < P.length; i += 9, q += 12) {
    const ax = P[i], ay = P[i + 1], az = P[i + 2], ux = P[i + 3] - ax, uy = P[i + 4] - ay, uz = P[i + 5] - az, wx = P[i + 6] - ax, wy = P[i + 7] - ay, wz = P[i + 8] - az, y0 = ay + min(0, uy, wy); if (y0 > 1.45 || ay + max(0, uy, wy) < -0.02) continue;
    let ex = uy * wz - uz * wy, ey = uz * wx - ux * wz, ez = ux * wy - uy * wx; const l = hypot(ex, ey, ez); if (l < 1e-9) continue; ex /= l; ey /= l; ez /= l;
    const s = abs(ey) > 0.3 ? -1 : ez > 0.93 ? 0 : ex > 0.93 ? 1 : ez < -0.93 ? 2 : ex < -0.93 ? 3 : -1, k = min(200, ceil(max(hypot(ux, uy, uz), hypot(wx, wy, wz), hypot(wx - ux, wy - uy, wz - uz)) / 0.034)), scheibe = A[q] === LAY.GLOW;
    for (let a = 0; a <= k; a++) { const f = a / k, yf = ay + uy * f, gr = abs(wy) > 1e-6 ? (1.45 - yf) / wy * k : yf > 1.45 ? -1 : k; for (let b = wy < -1e-6 ? max(0, ceil(gr)) : 0, bis = wy < -1e-6 ? k - a : min(k - a, gr); b <= bis; b++) {
      const g = b / k, y = yf + wy * g, x = ax + ux * f + wx * g, z = az + uz * f + wz * g; if (!drin(x, z)) continue; const e = I(x, z);
      if (y < 0.09) { if (ey > 0.7 && y > 0) grund[e] = max(grund[e], y); if (y > 0.06 || (s >= 0 && y > 0.045)) tief[e] = min(tief[e], y); } else tief[e] = min(tief[e], y);
      if (s >= 0) { if (y > 0.3 && y < 0.9) wand[s][e] |= y > 0.62 ? 3 : 1; if (y > -0.01 && y < 0.22) fuss[s][e] = max(fuss[s][e], x * SEITEN[s][0] + z * SEITEN[s][1]); } if (scheibe) glas[e] = min(glas[e], y);
    } }
  }
  // 2. Freihalten: Wege, Arbeitsplaetze, Weiden, Felder, Tueren, bewegliche Teile und begehbare Kacheln
  const sperr = (x, z, r) => { for (let a = floor((x - r - X0) / Z); a <= (x + r - X0) / Z; a++) for (let b = floor((z - r - Z0) / Z); b <= (z + r - Z0) / Z; b++) if (a >= 0 && b >= 0 && a < nx && b < nz && hypot(X0 + (a + 0.5) * Z - x, Z0 + (b + 0.5) * Z - z) <= r) weg[b * nx + a] = 1; }, linie = (a, b, c, d, r) => { const k = ceil(hypot(c - a, d - b) / 0.1) || 1; for (let i = 0; i <= k; i++) sperr(a + (c - a) * i / k, b + (d - b) * i / k, r); };
  const S = SPOTS[typ] || {}, [tx, tz] = S.door || [0, bd / 2 + 0.5]; for (const [x, z] of [...(S.work || []), ...(S.idle || [])]) { sperr(x, z, 0.32); linie(tx, tz, x, z, 0.2); } if (S.pile) sperr(...S.pile, 0.5);
  const GW = GEWERKE[typ]; if (GW) { for (const [x, z, a] of [...Object.values(GW.platz), ...(GW.mittag || [])]) { sperr(x, z, 0.28); sperr(x + 0.34 * sin(a), z + 0.34 * cos(a), 0.24); } for (const [k, L] of Object.entries(GW.weg || {})) { const [a, b] = k.split('>').map(p => (p === 'tor' ? [tx, tz] : p === 'mittag' ? GW.mittag?.[0] : GW.platz[p])), T = /drin1?$/.test(k) && DRIN[typ]; let q = a; for (const p of [...L, ...(T ? (typeof T === 'function' ? T({ v }) : T).slice(0, -1) : [b])]) { if (q && p) linie(q[0], q[1], p[0], p[1], 0.2); q = p; } } } // Plätze und Wege des Regiebuchs, auch was vor dem Mann liegt
  { const h = HALDE[typ]; for (const [x, z] of h?.lade || []) sperr(x, z, 0.28); if (h?.stall) for (const r of [-0.45, 0, 0.45]) linie(h.stall[0], h.stall[1] + r, h.tor[0], h.tor[1], 0.3); } // der Stand des Ochsen und sein Weg heraus
  for (const R of [S.herd, S.field]) if (R) for (let x = R[0]; x <= R[2]; x += 0.1) linie(x, R[1], x, R[3], 0.1);
  if (hof) {
    // Auch nach Feierabend muss der Weg vom Hoftor bis in die Stube frei sein.
    const [[x, z], [ix, iz]] = typ === 'house' ? DRIN.house({ v, lvl }) : DRIN[typ];
    linie(tx, tz, x, z, 0.23);
    linie(x, z, ix, iz, 0.23);
  }
  const mitte = S.idle?.[0] || [tx, tz - 0.8], T0 = m.tueren || []; for (const t of T0) { sperr(t.x, t.z, t.w / 2 + 0.14); if (typ === 'house' && drin(t.x, t.z)) linie(t.x, t.z, mitte[0], mitte[1], 0.2); } for (const q in m.anchors) if (!/^(smoke|torch|slot|steam|flies)$/.test(q)) for (const a of m.anchors[q]) if (a.y < 1.6) sperr(a.x, a.z, 0.42); for (const a of m.anchors.slot || []) sperr(a.x, a.z, 0.5);
  const K = BLD[typ].walk; if (Array.isArray(K)) for (let i = 0; i < n; i++) { const a = floor((i % nx) * Z + 1e-6), b = floor(floor(i / nx) * Z + 1e-6); if (!K.some(r => a >= r[0] && b >= r[1] && a <= r[2] && b <= r[3])) weg[i] = 1; }
  // 3. Von aussen erreichbar: Innenraeume fallen weg
  const frei = new Uint8Array(n), Q = []; const rein = i => { if (!frei[i] && tief[i] > 0.3) { frei[i] = 1; Q.push(i); } }; for (let a = 0; a < nx; a++) { rein(a); rein(n - 1 - a); } for (let b = 0; b < nz; b++) { rein(b * nx); rein(b * nx + nx - 1); } while (Q.length) { const i = Q.pop(), a = i % nx; if (a) rein(i - 1); if (a < nx - 1) rein(i + 1); if (i >= nx) rein(i - nx); if (i < n - nx) rein(i + nx); }
  // 4. Plaetze an der Wand: freies Feld, dicht dahinter Wand dieser Richtung
  const rand = SEITEN.map(([ox, oz], s) => { const L = []; for (let i = 0; i < n; i++) if (frei[i] && !weg[i]) { const x = X0 + (i % nx + 0.5) * Z, z = Z0 + (floor(i / nx) + 0.5) * Z; for (let k = 1; k < 5; k++) { const a = x - ox * Z * k, b = z - oz * Z * k; if (!drin(a, b)) break; const e = I(a, b); if (wand[s][e]) { L.push([x - ox * Z * 0.5, z - oz * Z * 0.5, wand[s][e] > 1]); break; } if (!frei[e] && k > 2) break; } } return L; });
  const zu = new Uint8Array(n); let boden = 0;
  // Passt ein Rechteck b x t mit Hoehe h? Rueckseite bei -t in Blickrichtung s
  const passt = (x, z, s, b, t, h, belegt) => { const [ox, oz] = SEITEN[s]; boden = 0; for (let u = -b + 0.02; u <= b + 0.03; u += 0.045) for (let w = -t + 0.03; w <= t + 0.01; w += 0.045) { const a = x + oz * min(u, b) + ox * w, c = z - ox * min(u, b) + oz * w; if (!drin(a, c)) return false; const i = I(a, c); if (!frei[i] || weg[i] || belegt[i] || tief[i] < h + 0.03) return false; boden = max(boden, grund[i]); } return true; };
  const halt = (x, z, s, b, h) => { const [ox, oz] = SEITEN[s]; let g = 0, k = 0; for (let u = -b; u <= b + 0.01; u += Z) { k++; let da = 0; for (let w = 0.02; w < 0.2; w += 0.045) { const a = x + oz * u - ox * w, c = z - ox * u - oz * w; if (!drin(a, c)) break; const i = I(a, c); if (wand[s][i]) da = 1; if (glas[i] < h - 0.12) return 0; } g += da; } return g / k; };
  const lege = (x, z, s, b, t, belegt) => { const [ox, oz] = SEITEN[s]; for (let u = -b - 0.05; u <= b + 0.05; u += 0.04) for (let w = -t; w <= t + 0.05; w += 0.04) { const a = x + oz * u + ox * w, c = z - ox * u + oz * w; if (drin(a, c)) belegt[I(a, c)] = 1; } };
  // Auf engen Höfen den gesamten Grundriss bis zur letzten Rasterzelle
  // prüfen. Über Pflasterfugen sinken die Füße bis auf den tieferen Stein.
  const hofplatz = (x, z, s, b, t, h, belegt) => {
    const dx = s % 2 ? t : b, dz = s % 2 ? b : t;
    if (!drin(x - dx, z - dz) || !drin(x + dx, z + dz)) return false;
    const links = floor((x - dx - X0) / Z), rechts = floor((x + dx - X0) / Z);
    const hinten = floor((z - dz - Z0) / Z), vorn = floor((z + dz - Z0) / Z);
    boden = 99;
    for (let j = hinten; j <= vorn; j++) for (let i = links; i <= rechts; i++) {
      const e = j * nx + i;
      if (!frei[e] || weg[e] || belegt[e] || tief[e] < h + 0.03) return false;
      boden = min(boden, grund[e]);
    }
    return true;
  };
  // Direkt am Hofrand oder unter der Traufe, nie auf der Rückseite.
  const bankplatz = bank => {
    let best, wert = -1;
    for (let j = 0; j < nz; j += 2) for (let i = 0; i < nx; i += 2) {
      const k = j * nx + i, x = X0 + i * Z, z = Z0 + j * Z;
      if (!frei[k] || weg[k] || z < (typ === 'house' ? 0.25 : -1.3)) continue;
      for (let s = 0; s <= (typ === 'house' ? 1 : 0); s++) {
        const q = z * 0.7 + abs(x) * 0.3 + wurf(k) * 0.15 - s * 0.25;
        if (q > wert && hofplatz(x, z, s, bank.b, bank.t, bank.h, zu)) {
          best = { x, z, y: boden, ry: s ? -Math.sign(x) * H : z > 1.25 ? PI : 0 }; wert = q;
        }
      }
    }
    if (best) lege(best.x, best.z, abs(best.ry) === H ? 1 : 0, bank.b, bank.t, zu);
    return best;
  };
  const platz = hof ? hofplatz : passt;
  const suche = (name, nr, belegt) => {
    const e = DINGE[name], w = k => wurf(nr * 97 + k); let best = null, wert = -1;
    // Auch vorstehende Scheite, der gekippte Eimer und die äußeren Kohlköpfe brauchen Platz.
    const b = hof && name === 'kohl' ? 0.4 : hof && name === 'holzstoss' ? 0.60 : e.b;
    const t = hof && name === 'eimer' ? 0.15 : e.t;
    if ((e.platz === 'frei' && !e.lehnt) || (typ === 'hopyard' && name === 'saecke')) {
      const luft = hof ? 0.02 : 0.04;
      for (let j = 0; j < nz; j += 3) for (let i = 0; i < nx; i += 3) {
        const k = j * nx + i, x = X0 + (i + 0.5) * Z, z = Z0 + (j + 0.5) * Z;
        if (weg[k] || (hof && (!frei[k] || belegt[k]))) continue;
        const q = hof ? w(k) * 0.36 + z / bd + abs(x) / bw
          : w(k + 9) * 0.6 + (z > 0 ? 0.35 : 0) + (abs(x) > bw / 4 ? 0.2 : 0);
        if (q <= wert) continue;
        // Auf engen Höfen erst quer, dann längs probieren. Kein zufälliges Verdrehen ins Beet.
        let s = hof ? 0 : floor(w(k) * 4);
        if (!platz(x, z, s, b + luft, t + luft, e.h, belegt)) {
          if (!hof || !platz(x, z, 1, b + luft, t + luft, e.h, belegt)) continue;
          s = 1;
        }
        if (hof && w(5) < 0.5) s += 2;
        wert = q; best = [x, z, s, boden, hof ? 0 : (w(5) - 0.5) * 0.1];
      }
    } else SEITEN.forEach(([ox, oz], s) => {
      rand[s].forEach(([rx, rz, hoch], i) => {
        if (!hoch && (hof ? e.h > 0.5 : e.h >= 0.6)) return;
        const q = hof ? rz / bd + (s === 0 ? 0.25 : 0) + w(I(rx, rz)) * 0.24 + (hoch ? 0.22 : 0)
          : w(i * 5 + s) * 0.55 + [0.4, 0.3, 0, 0.3][s] + (hoch ? 0.5 : 0) + (e.platz === 'klein' ? 0 : 0.05);
        if (q <= wert) return;
        const x = rx + ox * (t + 0.015), z = rz + oz * (t + 0.015);
        if (!platz(x, z, s, b, t, e.h, belegt) || halt(rx, rz, s, b * 0.9, e.h) < (e.lehnt || b > 0.4 ? 0.95 : 0.6)) return;
        wert = q; best = [x, z, s, boden, hof || e.lehnt ? 0 : (w(6) - 0.5) * 0.08];
      });
    });
    if (!best) return null;
    const [x, z, s, y, dreh] = best;
    lege(x, z, s, b, t, belegt);
    return { name, x, y, z, ry: SEITEN[s][2] + dreh, nr };
  };
  // 5. Aufstellen. Zuerst sucht sich jede Jahreszeit ihren Platz (vorn, wo man es sieht), das Feste steht danach drumherum
  const alt = [m.bau, m.krumm, m.seed]; m.bau = 1; m.krumm = 0; let da = 0; const start = floor(wurf(1) * 1.99);
  const bank = G === apfel ? DARRE : typ === 'dairy' ? MILCHBANK : typ === 'orchard' ? SORTIERTISCH : null;
  const ort = bank && bankplatz(bank);
  if (ort) { m.at(ort.x, ort.y, ort.z, ort.ry, m => hofbank(m, bank, wurf)); da++; }
  const leer = zu.slice(), jahr = {};
  for (const [k, name] of ['warm', 'herbst', 'winter'].entries()) {
    const b = leer.slice(), L = [];
    if (ort) {
      L.push({ ...ort, y: ort.y + bank.top, name: G[name][0], nr: 20 + k * 10 });
    } else for (const [i, q] of G[name].entries()) {
      const o = suche(q, 20 + k * 10 + i, b);
      if (o) L.push(o);
      if (L.length >= (hof ? 1 : 2)) break;
    }
    // Eine gemeinsame Instanzgruppe je Hofgerät. Bei Leinen und Karren variiert die Ausrichtung.
    jahr[name] = L.map((o, i) => ({ ...o, form: hof ? 0 : floor(wurf(200 + k * 9 + i) * FORMEN) }));
    for (let i = 0; i < n; i++) zu[i] |= b[i];
  }
  G.immer.forEach((name, i) => { if (da >= G.viele || m.triCount > 13000) return; const o = suche(name, i + 1, zu); if (!o) return; da++; m.at(0, o.y, 0, 0, m => ding(m, name, o.x, o.z, o.ry, 1 + floor(wurf(i + 60) * 900) + start)); });
  // 6. Wandfuss: Erde, Gras und Steine entlang freier Mauerstuecke
  const knapp = m.triCount > 5000 ? 0.4 : 1; SEITEN.forEach(([ox, oz, ry], s) => {
    const R = new Map(); for (const [x, z, hoch] of rand[s]) { if (!hoch) continue; /* nicht an Zaeunen */ const quer = ox ? x : z, u = ox ? z : x, k = round(quer / Z); (R.get(k) || R.set(k, []).get(k)).push(u); }
    for (const [k, U] of R) { U.sort((a, b) => a - b); let a = 0; for (let i = 1; i <= U.length; i++) if (i === U.length || U[i] - U[i - 1] > Z * 1.6) { const l = U[i - 1] - U[a] + Z, u = (U[i - 1] + U[a]) / 2; a = i; if (l < 0.45) continue; const fx = ox ? k * Z : u, fz = ox ? u : k * Z; let ebene = -99, y = 0; for (let t = -l / 2 + 0.05; t < l / 2; t += 0.1) for (let w = -1; w < 4; w++) { const p = fx + abs(oz) * t - ox * (w - 0.5) * Z, q = fz + abs(ox) * t - oz * (w - 0.5) * Z; if (!drin(p, q)) continue; const e = I(p, q); ebene = max(ebene, fuss[s][e]); y = max(y, frei[e] ? grund[e] : 0); } if (ebene < -90 || y > 0.03) continue; m.at(ox ? ox * ebene : fx, y, oz ? oz * ebene : fz, ry, m => wandfuss(m, { w: l, d: 0.01, z: -0.005, ohne: 'enw', saat: saat + s * 11 + k, art: HOF.has(typ) ? 'hof' : 'gras', dichte: knapp })); } }
  });
  [m.bau, m.krumm, m.seed] = alt; return jahr;
}
function round(v) { return Math.round(v); }
function hash(t) { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 99991; return h; }
