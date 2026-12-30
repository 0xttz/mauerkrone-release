// Plan des gegnerischen Feldherrn in der Feldschlacht: Wache am eigenen Dorf, Abbruch eines gescheiterten Sturms, Sammeln, neuer Anlauf.
// Gedächtnis nur in w.mission.plan = { p, t, n, k, g, s, f }, reines JSON: p 'angriff' | 'sammeln' | 'stand', t seit, n Stärke beim Aufbruch, k Abbrüche, g Fähnlein der Dorfwache, s gesehene Stärke des Feindes (im Angriff die letzte, beim Sammeln die größte), f Seite des nächsten Anlaufs (-1 West, 1 Ost). An der Furt dazu b = Takt, seit dem er eine wartende Linie beschießt, h = 1, sobald er danach zum Sturm geblasen hat, w = 1, sobald er eine wartende Linie sah, in die seine Reiter nicht reiten (js/sim/field-command.js).
// Er rechnet nur mit eigenen Leuten und mit Feinden, die seine Fähnlein sehen. Jeder Befehl geht über w.cmd wie beim Spieler. Zahlen: SCHLACHT.FELDHERR.FELD
import { SCHLACHT } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';

const F = SCHLACHT.FELDHERR.FELD, { hypot, max, round } = Math;
const zahl = army => army.reduce((n, v) => n + v.n, 0);
const posten = w => F.WACHE[w.mission.battlefield] ?? w.mission?.karteInfo?.wacheZ ?? null;
const linienZ = w => F.LINIE[w.mission.battlefield] ?? w.mission?.karteInfo?.linieZ ?? F.LINIE.ford;
const faul = v => v.ph === 'flieht' || v.ph === 'weicht';

// Die Spießer, die dem Dorf am nächsten stehen, bilden vor der ersten Aufstellung die Wache
export function planen(w, cmd) {
  const plan = w.mission.plan = { p: 'angriff', t: w.t, n: 0, k: 0, g: 0, s: 0, f: 0 }, W = F.WACHE;
  if (!posten(w)) return plan;
  const own = w.units.filter(u => u.pl === 1 && u.mil && u.hp > 0 && u.u !== 'lord');
  const n = max(SCHLACHT.MIN, round(own.length * W.anteil)), weg = u => hypot(u.x - W.x, u.z - posten(w));
  const pikes = own.filter(u => UNITS[u.u].vsMount && !UNITS[u.u].mount && !u.vb).sort((a, b) => weg(a) - weg(b) || a.id - b.id);
  if (pikes.length < 3 * n) return plan;
  const r = cmd({ o: 'bilden', ids: pikes.slice(0, n).map(u => u.id), yaw: 0 });
  if (r.ok) plan.g = r.vb[0];
  return plan;
}

// Steht vor dem Dorf und geht nur auf Eindringlinge los
export function dorfwache(w, seen, send) {
  const v = w.vb.find(v => v.id === w.mission?.plan?.g && v.pl === 1), W = F.WACHE;
  if (!v || faul(v)) return;
  const weg = u => hypot(u.x - v.mx, u.z - v.mz);
  const am = (r, L = seen) => L.filter(u => hypot(u.x - W.x, u.z - W.dorf) < r);
  // Einem Reitertrupp tritt sie früher entgegen, einzelnen Spähern nicht
  const near = am(W.weit), horse = am(W.reiter, seen.filter(u => UNITS[u.u].mount && !near.includes(u)));
  if (near.length + horse.length >= SCHLACHT.MIN) near.push(...horse);
  // Reserve: Bricht vor ihr ein eigenes Fähnlein, stopft sie die Lücke
  if (near.length < SCHLACHT.REST && w.vb.some(a => a.pl === 1 && a.g === 'fuss' && a !== v && faul(a) && hypot(a.mx - v.mx, a.mz - v.mz) < W.luecke)) {
    near.push(...seen.filter(u => !UNITS[u.u].rng && weg(u) < W.luecke));
  }
  if (near.length < SCHLACHT.REST) return send(v, 'halten', W.x, posten(w), v.W, 0, 0);
  const t = near.reduce((a, b) => weg(a) <= weg(b) ? a : b);
  send(v, 'vor', t.x, t.z, v.W, t.vb || t.id);
}

// true = der Plan führt das Heer in diesem Durchgang, sonst läuft der Angriff wie gewohnt weiter
export function planwechsel(w, army, seen, send) {
  const plan = w.mission?.plan;
  if (!plan || !army.length) return false;
  // Wer nur weicht, kommt wieder. Erst wer flieht, fehlt ihm
  const own = zahl(w.vb.filter(v => v.pl === 1 && v.ph !== 'flieht' && v.id !== plan.g)), wechsel = (p, horn) => {
    Object.assign(plan, { p, t: w.t });
    if (p === 'angriff') plan.n = own;
    if (horn) w.sfx(horn, army[0].mx, army[0].mz);
  };
  plan.n ||= own;
  // Auf dem Rückweg verliert er den Feind aus den Augen. Bis zum neuen Anlauf gilt deshalb die größte Zahl, die er sah
  if (seen.length) plan.s = plan.p === 'angriff' ? seen.length : max(plan.s, seen.length);
  if (plan.p === 'angriff') {
    const A = F.ABGEWIESEN;
    if (plan.k >= F.HOECHST || w.t - plan.t < A.wende || own > A.rest * plan.n || own >= A.unter * seen.length) return false;
    // Nur ein Angreifer bricht ab. Wer schon vor dem eigenen Dorf ficht, gäbe es mit jedem Schritt zurück preis
    const zLine = linienZ(w), foot = army.filter(v => v.g === 'fuss');
    if (!foot.length || foot.reduce((n, v) => n + v.mz * v.n, 0) / zahl(foot) < zLine + A.vor) return false;
    // Setzt der Feind selbst über, fände ein Rückzug keinen Platz zum Ordnen: Dann ficht er weiter
    const front = seen.filter(u => !UNITS[u.u].mount && !UNITS[u.u].rng);
    if (front.length && front.reduce((n, u) => n + u.z, 0) / front.length < zLine + A.raum) return false;
    plan.k++;
    // Der nächste Anlauf gilt der Seite, auf der er weniger Feinde sah. Dort sammelt er sichtbar
    const west = seen.filter(u => u.x < 72 && !UNITS[u.u].mount).length, ost = seen.filter(u => u.x >= 72 && !UNITS[u.u].mount).length;
    plan.f = west <= ost ? -1 : 1;
    wechsel('sammeln', 'drum_small');
  }
  const L = F.LINIE, z0 = linienZ(w), plaetze = [];
  // Reiter bleiben auf ihrer Seite, Fußvolk und Schützen ballen sich auf der des nächsten Anlaufs. Von der Straße nach außen gezählt
  for (const g of ['fuss', 'schuetzen', 'reiter']) for (const side of g === 'reiter' ? [-1, 1] : [plan.f]) {
    const wing = army.filter(v => v.g === g && (g !== 'reiter' || (v.mx >= 72 ? 1 : -1) === side)).sort((a, b) => side * ((a.ort?.[0] ?? a.mx) - (b.ort?.[0] ?? b.mx)) || a.id - b.id);
    wing.forEach((v, i) => plaetze.push({ v, x: 72 + side * (g === 'reiter' ? L.reiter + 5 * i : L.seit + L.neben * i), z: g === 'schuetzen' ? z0 - L.schuetzen : z0 }));
  }
  const da = plaetze.filter(({ v, x, z }) => hypot(v.mx - x, v.mz - z) < F.SAMMELN.nah).length >= F.SAMMELN.bereit * plaetze.length;
  const S = F.SAMMELN, dauer = w.t - plan.t;
  if (plan.p === 'sammeln' && dauer >= S.min && (da || dauer >= S.max)) wechsel('stand');
  // Neu gezählt: Stärker als alles, was er zuletzt sah, oder keiner kommt
  if (plan.p === 'stand' && (own >= plan.s || (w.t - plan.t >= F.ABWARTEN && !army.some(v => v.ph === 'gedraenge')))) {
    wechsel('angriff', 'horn_attack');
    return false;
  }
  for (const { v, x, z } of plaetze) {
    // Reiter fallen Schützen ohne Deckung an, die dem Rückzug nachsetzen
    if (v.g === 'reiter' && plan.p === 'stand') {
      const weg = u => hypot(u.x - v.mx, u.z - v.mz), bows = seen.filter(u => UNITS[u.u].rng && weg(u) < SCHLACHT.SICHT);
      if (bows.length >= SCHLACHT.MIN) {
        const t = bows.reduce((a, b) => weg(a) <= weg(b) ? a : b);
        if (seen.filter(u => UNITS[u.u].vsMount && hypot(u.x - t.x, u.z - t.z) < 6).length < SCHLACHT.REST) { send(v, 'sturm', t.x, t.z, 4, t.vb || t.id); continue; }
      }
    }
    send(v, v.mz > z + 3 ? 'zurueck' : 'halten', x, z, v.g === 'reiter' ? 4 : 8, 0, 0);
  }
  return true;
}
