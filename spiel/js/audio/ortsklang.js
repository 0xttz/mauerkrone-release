// Was rund um den Blickpunkt von selbst und andauernd klingt: Feuer, Windmühlen, marschierende und reitende Haufen, rollendes Gerät.
// Rein (ohne Ton, ohne DOM): liefert eine Liste, das Tonwerk macht daraus Dauerklänge.
import { UNITS } from '../data/units.js';
const { min, max, hypot } = Math;
const GLUT = { brazier: 0.6, camp: 0.8, siegetent: 0.5 }, ESSE = new Set(['smith', 'armourer']); // Feuerstellen, die immer brennen, und Betriebe mit Blasebalg
const FUSS = new Set(['walk', 'run']), HUF = new Set(['ride', 'charge']);
const weich = x => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
// w: Welt, v: { x, z, dist }, steht: Spiel angehalten → [Schlüssel, Klang, x, z, Lautstärke, Rang, ggf. Abspieltempo], Nächstes und Lautestes zuerst, höchstens n
export function dauerklaenge(w, v, { steht = false, n = 8 } = {}) {
  const R = max(18, v.dist * 0.75), L = [], H = new Map(), dazu = (k, id, x, z, vol, werk = false, rate) => {
    const d = hypot(x - v.x, z - v.z);
    // Der Zoom dämpft schon im Mischpult. Ein wachsender Hörkreis würde beim Herauszoomen ganze Werkstätten neu starten.
    if (werk) { vol *= weich((28 - d) / 18); if (vol < 0.015) return; }
    else if (d >= R) return;
    const eintrag = [k, id, x, z, vol, vol / (1 + (d / 14) ** 2)];
    if (rate !== undefined) eintrag.push(rate);
    L.push(eintrag);
  };
  // Die Aufnahme folgt den Reitern über Rastergrenzen. Weit versprengte Pferde
  // und solche ohne Fähnlein bleiben am Ort, sonst kämen die Hufe aus der leeren Mitte.
  const haufen = (art, x, z, g, vb, weg = 0) => {
    const ritt = vb && H.get('ritt:' + vb);
    const zusammen = vb && (!ritt || hypot(x - ritt.x / ritt.n, z - ritt.z / ritt.n) <= g);
    const k = zusammen ? 'ritt:' + vb : art + (x / g | 0) + ':' + (z / g | 0);
    const q = H.get(k) || { art, n: 0, x: 0, z: 0, weg: 0 };
    q.n++; q.x += x; q.z += z; q.weg += weg; H.set(k, q);
  };
  for (const b of w.blds) {
    if (b.burn > 0) dazu('feuer' + b.id, 'fire_loop', b.cx, b.cz, 0.55 + 0.45 * b.burn);
    else if (b.prog >= 1 && GLUT[b.t]) dazu('korb' + b.id, 'campfire', b.cx, b.cz, GLUT[b.t]);
    else if (!steht && b.prog >= 1 && b.on !== 0 && (b.t === 'mill' || ESSE.has(b.t))) {
      // Nach dem letzten Handgriff noch 12 Takte voll (wie b.busy), dann auslaufen bis zum bisherigen Ende.
      const seit = w.t - (b.act ?? -99); if (seit >= 40) continue;
      const kraft = weich((40 - seit) / 28);
      if (b.t === 'mill') dazu('muehle' + b.id, 'mill_creak', b.cx, b.cz, 0.8 * kraft, true);
      else dazu('balg' + b.id, 'bellows', b.cx, b.cz, 0.5 * kraft, true);
    }
  }
  for (const f of w.fires || []) haufen('glut', f.x, f.z, 6);
  if (!steht) for (const u of w.units) {
    if (!u.mil || u.up || hypot(u.x - v.x, u.z - v.z) > R) continue;
    const D = UNITS[u.u];
    if (D?.engine) { if (FUSS.has(u.anim)) dazu('geraet' + u.id, 'cart', u.x, u.z, 0.8); }
    else if (HUF.has(u.anim)) {
      if (u.inside || u.under || u.rm || u.hp <= 0) continue;
      if (!u.vb) haufen('huf', u.x, u.z, 12);
      else {
        const weg = hypot(u.x - u.ox, u.z - u.oz);
        if (weg > 0.06 && weg < 1) haufen('huf', u.x, u.z, 12, u.vb, weg);
      }
    } else if (FUSS.has(u.anim) && !D?.beast) haufen('fuss', u.x, u.z, 12);
  }
  for (const [k, q] of H) {
    const x = q.x / q.n, z = q.z / q.n;
    if (q.art === 'glut') dazu(k, 'fire_loop', x, z, min(1, 0.4 + q.n * 0.08));
    else if (q.art === 'huf' && q.n >= 2) {
      // Gemessener Weg je Takt: Rangieren und Absetzen treten zurück, erst der volle Galopp erreicht den bisherigen Pegel.
      const vol = min(1, 0.22 + q.n / 12);
      if (!q.weg) { dazu(k, 'gallop', x, z, vol); continue; }
      const zug = weich((q.weg / q.n - 0.18) / 0.32);
      dazu(k, 'gallop', x, z, vol * (0.55 + 0.45 * zug), false, 0.84 + 0.2 * zug);
    } else if (q.art === 'fuss' && q.n >= 4) dazu(k, 'march', x, z, min(1, 0.22 + q.n / 26));
  }
  return L.sort((a, b) => b[5] - a[5]).slice(0, n);
}
