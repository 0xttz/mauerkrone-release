// Eine Ortsmeldung für den besetzten Weiler. Die Marschrichtung ergibt sich
// ausschließlich aus zwei sichtbaren Ständen der Minikarte.
import { TPS } from '../data/balance.js';
import { TER } from '../data/terrain.js';
import { TROOPS, UNITS } from '../data/units.js';
import { friede } from '../sim/schonzeit.js';

const POSTEN = 9, WARNUNG = 48, GRUPPE = 10, ABZUG = 6 * TPS;
const SCHUSS = POSTEN + UNITS.archer.rng;
const krieger = u => u.mil && u.hp > 0 && !u.rm && !u.inside && !u.under && !u.up && !u.crew && !u.dock && TROOPS.includes(u.u);
const aufPosten = u => krieger(u) && u.o?.k !== 'move' && u.o?.k !== 'amove' && u.o?.k !== 'flee';
const offen = (w, fog, x, z) => w.inside(x, z) && (!fog || !!fog[w.idx(x, z)]);

function naehertSich(b, u, d, alt, dt) {
  if (!alt || alt.pl !== u.pl || d > WARNUNG || alt.d - d < 0.5 * dt / TPS) return false;
  // Abstand des Dorfes zur beobachteten Marschlinie. Wer deutlich
  // außerhalb der Bogenschussweite vorbeizieht, löst keinen Alarm aus.
  const dx = u.x - alt.x, dz = u.z - alt.z;
  return Math.abs(dx * (b.cz - u.z) - dz * (b.cx - u.x)) <= SCHUSS * Math.hypot(dx, dz);
}

// Nach dem Laden nur die noch anwesenden Parteien wiedererkennen. Ein
// Bannerwechsel beendet die alte Wache, die Meldung wird nie nachgespielt.
function gemeldet({ game, me }, b) {
  const alt = new Set();
  for (let i = game.log.length - 1; i >= 0; i--) {
    const m = game.log[i];
    if (m.pl !== me || m.x !== b.cx || m.z !== b.cz) continue;
    if (m.id === 'siteWon' || m.id === 'siteLost') break;
    if (m.id === 'vorposten' && Array.isArray(m.a)) for (const pl of m.a) alt.add(pl);
  }
  return alt;
}

export function postenwache(H) {
  const orte = new Map();
  let naechster = 0, zuletzt = -Infinity;
  return () => {
    const w = H.w;
    if (w.t < naechster) return;
    naechster = w.t - w.t % TPS + TPS;
    const { game, me, p, karte } = H, s = game.setup;
    const weg = s?.kind === 'trail' && s.mission?.kind === 'trail' && w.mission?.id === s.ref;
    const frei = s?.kind === 'skirmish' && !s.mission && !w.mission;
    if ((!frei && !weg) || s.fehde || s.werkprobe || !H.an || game.gast || game.szene || game.busy ||
        w.over || !p?.alive || p.id !== me || p.ai || p.fieldArmy || friede(w)) return;
    const dt = w.t - zuletzt, start = zuletzt === -Infinity, fog = karte?.fog;
    zuletzt = w.t;
    for (const id of w.sites) {
      const b = w.bld(id);
      if (!b || b.gone || b.t !== 'hamlet' || b.pl !== me) { orte.delete(id); continue; }
      const ort = orte.get(id) || { alarm: new Map() };
      if (!offen(w, fog, b.cx, b.cz) || game.stage?.geheim?.(b) ||
          !w.some(b.cx, b.cz, POSTEN, u => u.pl === me && aufPosten(u))) {
        ort.vorher = null;
        continue;
      }

      const alt = start && gemeldet(H, b), jetzt = new Map(), heran = [], neu = new Set();
      // Der äußere Streifen liefert die erste Beobachtung schon vor dem
      // Übertritt. Hinter dem Nebel entsteht auch keine Bewegungsspur.
      for (const u of w.near(b.cx, b.cz, WARNUNG + 8, me)) {
        if (!krieger(u) || !w.pl[u.pl]?.alive || !w.foe(me, u.pl) || !offen(w, fog, u.x, u.z)) continue;
        if (UNITS[u.u].stealth && w.map.ter[w.idx(u.x, u.z)] === TER.FOREST && w.t - (u.sT || -99) >= 40) continue;
        const d = Math.hypot(u.x - b.cx, u.z - b.cz), vor = ort.vorher?.get(u.id);
        const naht = dt <= 2 * TPS && naehertSich(b, u, d, vor, dt);
        // Die Schar darf anhalten. Unbeteiligte Wachen am Rand halten den
        // Alarm dagegen nicht fest, wenn der Trupp längst abgezogen ist.
        const geladen = alt && alt.has(u.pl) && d <= WARNUNG;
        const dabei = geladen || naht || d <= SCHUSS || (vor?.dabei && vor.pl === u.pl && d <= WARNUNG + 4);
        jetzt.set(u.id, { pl: u.pl, x: u.x, z: u.z, d, dabei });
        if (geladen || ort.alarm.has(u.pl)) {
          if (dabei) ort.alarm.set(u.pl, w.t);
          continue;
        }
        if (!naht) continue;
        if (heran.some(v => v.pl === u.pl && Math.hypot(u.x - v.x, u.z - v.z) <= GRUPPE)) {
          neu.add(u.pl);
          ort.alarm.set(u.pl, w.t);
        } else heran.push(u);
      }
      for (const [pl, t] of ort.alarm) if (w.t - t >= ABZUG) ort.alarm.delete(pl);
      ort.vorher = jetzt;
      orte.set(id, ort);
      if (neu.size) {
        w.emit('msg', { pl: me, id: 'vorposten', a: [...neu], lvl: 2, x: b.cx, z: b.cz, bild: 'warnung',
          txt: `Feindliche Truppen nähern sich ${b.name}. Posten halten oder abziehen?` });
        game.drain();
      }
    }
  };
}
