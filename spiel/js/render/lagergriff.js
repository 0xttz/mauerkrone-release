// Nur echte Lagerbuchungen lösen einen Griff aus. Die Rechnung kann bereits
// auf dem Rückweg sein, während der Müller noch Mehl abstellt und Weizen hebt.
// Für diese wenigen Takte bleiben Hand und sichtbarer Vorrat auf derselben Uhr.
import { GOODS } from '../data/goods.js';
import { GRIFF } from '../data/gewerke.js';
import { ITEMS } from './models/goods.js';
import { lagergang } from '../sim/gewerk.js';
import { LOADS } from './figures/props.js';
import { PEOPLE } from './figures/people.js';
import { hash2 } from '../core/rng.js';

const HALT = 1.5; // Takte, bis der Körper steht
const { atan2, max, min, hypot, sin, cos, PI } = Math;
const weich = t => t * t * (3 - 2 * t);
const pakete = (menge, n, per) => Math.ceil(max(0, menge + n) / per) - Math.ceil(max(0, menge) / per);

export function haelt(m, T) {
  const g = m.lager, vorher = T < g.t + GRIFF / 2;
  if (g.art === 'heb') return vorher ? null : g.last;
  return vorher ? g.last : g.rest || null;
}

// Am offenen Lager sucht er vor sich den nächsten passenden Stapel oder
// einen freien Platz. Ist die Reihe belegt, erfolgt die Übergabe am Rand.
function ziel(view, b, e, A) {
  const r = view.record(b), item = ITEMS[e.g], X = e.x - b.cx, Z = e.z - b.cz;
  const hof = b.t === 'armoury';
  // Ein angebrochenes Paket wächst zunächst am selben Ort. Bei der
  // Buchung enthält der Bestand die Lieferung schon, beim Anlauf noch nicht.
  const vor = max(0, view.world.pl[b.pl].goods[e.g] - (e.t == null ? 0 : e.n));
  // Mehrere Meldungen desselben Takts haben bereits den gemeinsamen
  // Endbestand. Bis lagen() ihn aufteilt, den ersten Platz vormerken.
  const neu = e.n > 0 && !A[GOODS[e.g].s].some(v => v.g === e.g) && !view.umschlag?.some(v => v.pl === b.pl && v.g === e.g);
  const zuwachs = pakete(vor, e.n, item.per) || (neu ? 1 : 0);
  const seitlich = Math.abs(X) > Math.abs(Z), sx = seitlich ? Math.sign(X) : 0, sz = seitlich ? 0 : Math.sign(Z);
  let wert = Infinity, ort;
  r.slots.forEach(([x, y, z], i) => {
    const s = b.id * 16 + i, q = A.map.get(s);
    if (q && q.g !== e.g) return;
    // Zwei Personen können gleichzeitig am selben Stapel sein. Ganze
    // Pakete haben eigene Plätze, zum Auffüllen bleibt das letzte liegen.
    let n = q?.n || 0;
    for (const v of view.umschlag || []) if (v.s === s) {
      if (v.g !== e.g || Math.sign(v.n) !== Math.sign(e.n)) return;
      n += v.last?.ort.zuwachs || 0;
    }
    if (e.n > 0 ? n + zuwachs > 10 || !n && !zuwachs : !q?.n) return;
    if (!hof && (x - b.cx) * sx + (z - b.cz) * sz < 1) return;
    const d = hypot(x - e.x, z - e.z);
    if (d > (hof ? 2.5 : 2.15) || d + (q ? 0 : 0.45) >= wert) return;
    wert = d + (q ? 0 : 0.45);
    const k = max(0, zuwachs > 0 ? n : n - 1);
    ort = { s, x, z, standX: hof ? e.x : x + sx * 0.84, standZ: hof ? e.z : z + sz * 0.84, zuwachs,
      h: min(0.7, max(0.1, y - b.y + item.at(k)[1] + item.h / 2)),
      platz: MASS[e.g] ? paketplatz(r, i, item, k) : null };
  });
  return ort;
}

function paketplatz(r, i, item, k) {
  const [x, y, z] = r.slots[i], [dx, dy, dz, a = 0] = item.at(k);
  return [x + dx * r.c + dz * r.s, y + dy, z - dx * r.s + dz * r.c, a + r.yaw, hash2(k, x * 10 | 0, 7)];
}

// Das letzte Stück am Rand entlanggehen, bevor sich der Träger bückt.
// So muss er nicht quer durch den Stapel oder über zwei Felder greifen.
function herantreten(view, w, u, m, T) {
  const vor = m.amRand;
  if (vor) { m.amRand = null; m.sx = m.sz = 0; }
  if (view?.world !== w || u.u !== 'civ' || !u.job || u.inb || u.up || u.kind === 'oxcart' || u.wait > w.t) return false;
  const i = u.path?.at(-1);
  if (i == null && !vor || i != null && (w.nav.hof[i] !== 3 || u.pi < u.path.length - 3)) return false;
  const b = w.bld(i != null ? w.occ[i] : vor.b), A = view.alloc.get(u.pl);
  if (b?.t !== 'stock' || !A) return false;
  const e = lagergang(u);
  if (!e || GOODS[e.g]?.s !== 'stock' || !ITEMS[e.g]) return false;
  const a = T - w.t, x = u.ox + (u.x - u.ox) * a, z = u.oz + (u.z - u.oz) * a;
  const X = i == null ? u.x : i % w.N + 0.5, Z = i == null ? u.z : (i / w.N | 0) + 0.5;
  const d = hypot(x - X, z - Z);
  if (d > 3) return false;
  const ort = vor?.b === b.id && vor.g === e.g ? vor.ort : ziel(view, b, { ...e, x: X, z: Z }, A);
  if (!ort || w.nav.solid[w.idx(ort.standX, ort.standZ)]) return false;
  m.amRand = { ort, b: b.id, g: e.g };
  const f = min(1, max(0, (3 - d) / 2.45));
  m.sx = (ort.standX - x) * f; m.sz = (ort.standZ - z) * f;
  m.neben = m.quer = 0;
  if (d < 1.2) m.blick = atan2(ort.x - ort.standX, ort.z - ort.standZ);
  return true;
}

// Eingang für Stage.event. Das Vorzeichen von n unterscheidet Abgabe und
// Abholung. Wer das leere Gefäß behält, hat es auch nach dem Abkippen dabei.
export function uebergabe(view, m, e) {
  const b = view.world.bld(e.lager);
  if (!b || !m || e.t - m.T > 7 || m.turm) return;
  const A = view.alloc.get(e.pl), art = e.n > 0 ? 'setz' : 'heb';
  // In der Zwischenzeit kann eine zweite Person denselben Platz
  // erreicht oder ein angefangenes Paket aufgefüllt haben.
  const ort = (b.t === 'stock' || b.t === 'armoury') && A && ITEMS[e.g] && ziel(view, b, { ...e, x: m.x, z: m.z }, A);
  m.amRand = null;
  let t = e.t;
  if (m.delivery?.id !== b.id) { // die Laube führt den Körper selbst bis zur Stufe
    let vor = m.lager;
    while (vor?.danach) vor = vor.danach;
    t = max(e.t + HALT, vor ? vor.t + GRIFF : 0);
    const g = { t, art, last: e.g, rest: e.rest, job: e.job, lager: b.id,
      yaw: atan2((ort?.x ?? b.cx) - m.x, (ort?.z ?? b.cz) - m.z), h: ort?.h };
    if (vor) vor.danach = g;
    else m.lager = g;
    m.auf = (t + GRIFF - e.t) / 10;
  }
  const ab = t + GRIFF / 2, schub = { ...e, ab, s: ort?.s };
  if (ort?.platz && m.delivery?.id !== b.id) {
    // Beim Abholen beginnt der Weg zum Griff schon mit dem Bücken.
    // Der Buchbestand bleibt jeweils bis zum Ende der Bewegung unverändert.
    const u = view.world.unit(e.id);
    if (u && hypot(m.x - ort.x, m.z - ort.z) <= (ort.zuwachs ? 1.15 : 1.7)) {
      const seed = m.seed ?? u.sd ?? hash2(u.id, 3, 5);
      schub.last = { m, ort, ab: e.n > 0 ? ab : t, wer: u.kind, mass: 0.92 + 0.13 * (seed * 7.77 % 1) };
      if (e.n > 0) schub.ab += GRIFF / 2;
    }
  }
  (view.umschlag ||= []).push(schub);
}

// Maße der getragenen Stücke relativ zum Lagerpaket. Weizen und Pech
// stehen im Lager, Bier liegt mit der Fassachse in lokaler z-Richtung.
const MASS = { wood: 0.60, wheat: 0.82, flour: 0.60, ale: 0.47, pitch: 0.5, hide: 0.58, robe: 0.8, wax: 0.63, candle: 0.6 };
const kurz = a => a - PI * Math.round(a / PI);
function nachschieben(view, e, T) {
  const { last: H, g } = e, { m, ort, ab, mass, wer } = H;
  const holt = e.n < 0, t = (T - ab) / (GRIFF / 2), f = weich(holt ? 1 - t : t), hand = 1 - f;
  const start = holt ? m : H.start ||= { x: m.x, y: m.y, z: m.z, yaw: m.yaw };
  const [x, y, z, a] = ort.platz, schulter = LOADS[g].mode === 'S', steht = g === 'wheat' || g === 'pitch';
  const quer = schulter ? 1.45 - (steht || g === 'ale' ? 0 : PI / 2) : 0;
  // Dieselbe Seite des Pakets bleibt vorn, auch wenn sich die Figur
  // beim Bücken noch über die 90-Grad-Grenze dreht.
  const richtung = H.richtung ??= start.yaw, winkel = start.yaw - richtung;
  const nach = atan2(sin(winkel), cos(winkel));
  const yaw = start.yaw + f * (kurz(a - richtung - quer) - nach);
  // Mitte der Absetzpose (arbeit-griff.js), bei Kisten und Tuch steht
  // die Last eine Handbreit vor dem Griff (props.js).
  const hoch = ort.h > 0.25, groesse = mass * (PEOPLE[wer]?.s || 1);
  const [vor, hoehe] = schulter ? (hoch ? [0.30, 0.49] : [0.235, 0.08])
    : !hoch ? [0.2, 0.10] : ort.h < 0.38 ? [0.28, 0.372] : ort.h > 0.55 ? [0.3, 0.63] : [0.27, 0.47];
  const v = groesse * (vor + (schulter ? 0 : g === 'robe' ? 0.045 : 0.055)), h = groesse * hoehe;
  const mitte = ITEMS[g].h / 2, hub = (steht ? 0.14 : 0.05) * sin(PI * f);
  const X = start.x + sin(start.yaw) * v, Y = start.y + h, Z = start.z + cos(start.yaw) * v;
  const zu = Math.abs(ort.zuwachs), sicht = zu ? f : weich(max(0, 2 * f - 1));
  if (e.rest !== g) (view.ruhe ||= []).push([0, g,
    hand * X + f * x - sin(yaw) * v, hand * Y + f * (y + mitte) + hub - h,
    hand * Z + f * z - cos(yaw) * v, yaw, ort.h, wer, mass, 1 - sicht]);
  // Bei einer Teilmenge bleibt das Paket im Stapel. Sonst fahren
  // Trage- und Lagernetz über denselben Mittelpunkt ineinander über.
  if (!zu) return;
  const M = view.griffBild ||= new Map();
  let bild = M.get(e.s);
  if (!bild) M.set(e.s, bild = { g, weg: 0, teile: [] });
  if (holt) bild.weg += zu;
  for (const [px, py, pz, ry, rnd] of H.plaetze) {
    const d = ry - hand * (kurz(ry - richtung - quer) - nach), s = f + hand * groesse * MASS[g];
    const c = cos(d) * s, l = sin(d) * s, u = steht ? hand * PI / 2 : 0, C = cos(u), S = sin(u);
    // Um die Mitte aufrichten. Am Ende stimmen Lage, Winkel, Maß
    // und Holzmaserung exakt mit BuildingView.heap überein.
    bild.teile.push({ sicht, rnd, matrix: [
      c, 0, -l, 0, l * S, s * C, c * S, 0, l * C, -s * S, c * C, 0,
      hand * X + f * px - mitte * l * S, hand * Y + f * (py + mitte) + hub - mitte * s * C,
      hand * Z + f * pz - mitte * c * S, 1,
    ] });
  }
}

// Erst vor dem Griff sind auch die übrigen Buchungen desselben Takts
// bekannt. Die Reihenfolge am Stapel richtet sich nach der Ankunft.
function lagen(view, e) {
  const { g, last: H } = e, item = ITEMS[g], r = view.record(view.world.bld(e.lager));
  let vor = view.world.pl[e.pl].goods[g], n = view.alloc.get(e.pl).map.get(e.s)?.n || 0, danach = false;
  for (const q of view.umschlag) if (q.pl === e.pl && q.g === g) {
    if (q === e) danach = true;
    if (q.ab > e.ab || q.ab === e.ab && danach) vor -= q.n;
    else if (q.s === e.s) n += q.last?.ort.zuwachs || 0;
  }
  const delta = H.ort.zuwachs = min(10 - n, max(-n, pakete(vor, e.n, item.per)));
  H.danach = n + delta;
  const k = min(9, max(0, delta > 0 ? n : n - 1)), i = e.s % 16;
  H.ort.platz = paketplatz(r, i, item, k);
  H.plaetze = Array.from({ length: Math.abs(delta) }, (_, j) => paketplatz(r, i, item, k + j * Math.sign(delta)));
}

export function lagergriff(w, u, m, T, view) {
  let g = m.lager;
  if (!g) return herantreten(view, w, u, m, T);
  while (g && T >= g.t + GRIFF) g = g.danach;
  if (!g || T < m.T || u.inside || u.hp <= 0 || u.job !== g.job || !w.bld(g.lager)) {
    m.lager = null; m.will = undefined; m.auf = 0;
    return false;
  }
  m.lager = g; m.will = T < g.t ? 'idle' : g.art; m.blick = g.yaw;
  m.neben = m.quer = m.sx = m.sz = 0;
  return true;
}

export function sichtbestand(view, p) {
  let goods = p.goods;
  for (const e of view.umschlag || []) if (e.pl === p.id) {
    if (goods === p.goods) goods = { ...goods };
    goods[e.g] -= e.n;
  }
  return goods;
}

// Den Stapel genau im Moment der Übergabe ändern. Die bisherige Reihenfolge
// und Höhe der übrigen Stapel bleibt erhalten. Stein und Erz führt lagerplatz.js.
export function umschichten(view, T) {
  view.griffBild?.clear();
  if (!view.umschlag?.length) return;
  let fertig;
  view.umschlag = view.umschlag.filter(e => {
    const b = view.world.bld(e.lager);
    if (b && e.last && !e.last.plaetze && T >= e.last.ab) lagen(view, e);
    if (T < e.ab && b) {
      if (e.last && T >= e.last.ab) nachschieben(view, e, T);
      return true;
    }
    view.allocT = -99;
    const A = view.alloc.get(e.pl);
    if (!b || e.s == null || !A || A.buch?.has(e.g) || A.rueckt || e.last?.ort.zuwachs === 0) return false;
    const L = A[GOODS[e.g].s], q = L.find(k => k.s === e.s);
    if (q && q.g !== e.g) return false;
    if (q) L.splice(L.indexOf(q), 1);
    // allocate() läuft erst nach allen Meldungen. Bei parallelen
    // Lieferungen die eben fertige Lage am benachbarten Platz erhalten.
    for (const k of L) if (k.g === e.g) k.c = fertig?.get(k.s) || A.map.get(k.s)?.n || k.c;
    if (e.last) (fertig ||= new Map()).set(e.s, e.last.danach);
    if ((q || e.n > 0) && e.last?.danach !== 0) L.push({ s: e.s, g: e.g });
    return false;
  });
}
