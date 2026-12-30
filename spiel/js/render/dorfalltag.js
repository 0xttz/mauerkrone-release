// Ziviles Mikro-Leben im Alltag: reine Darstellung ohne Simulation oder w.rng.
// Freie Zivilisten zeigen nach längerem Stehen kleine Mikro-Posen (Hände in die Hüfte,
// Stirn wischen, Arme verschränken, gen Himmel schauen, anlehnen), am Feuer wärmen sie
// gelegentlich die Hände. Dazu sanft gebeugter Gang im Regen und ruhigerer Schwung im Alter.
import { hash2 } from '../core/rng.js';
import { alter } from '../sim/person.js';

const { floor } = Math;
const STEHEN = ['dHueft', 'dStirn', 'dArme'];
const DAUER = 3.2;

function anWand(w, u) {
  if (!w?.nav?.solid) return false;
  const N = w.N, i = w.idx(u.x, u.z), S = w.nav.solid;
  return !!(S[i - 1] || S[i + 1] || S[i - N] || S[i + N]);
}

export function dorfalltag(w, u, m, o, T, EXTRA, ANIM) {
  if (!w || !u || !m || u.u !== 'civ' || u.kind === 'oxcart' || u.inside || u.up || u.hp <= 0) return null;

  const wx = w.flags.wx;
  const nass = !!wx && (wx.k === 'rain' || wx.k === 'storm') && (wx.a || 0) > 0.35;
  const gehend = m.an === 'walk' || m.an === 'run' || m.an === 'carry';

  // Regen-Haltung: leicht vorgebeugter Gang im Freien
  if (nass && gehend) {
    o.schwung = (o.schwung || 0) + (wx.k === 'storm' ? 2.4 : 1.7);
  }

  // Alters-Charakter: ab 55 Jahren minimal ruhigerer Gangschwung
  if (gehend && alter(w, u) >= 55) {
    o.schwung = (o.schwung || 0) * 0.82;
  }

  // Am Feuer sitzend gelegentlich die Hände wärmen
  if (u.pause === 'feuer' && !o.gruss && (m.an === 'sit' || m.an === 'sitz') && typeof ANIM?.sitzwarm === 'number') {
    const slot = floor(T / 52 + hash2(u.id, 9, 13) * 7);
    if (hash2(u.id, slot, 17) < 0.32) {
      const lokal = ((T + hash2(u.id, 5, 19) * 52) % 52) / 10;
      if (lokal < DAUER) return [ANIM.sitzwarm, lokal];
    }
    return null;
  }

  // Mikro-Posen nur nach > 36 Takten im freien idle ohne Last, Gruß oder Pause
  if (u.carry || m.an !== 'idle' || o.gruss || u.pause) return null;
  const seit = T - (m.anT ?? T);
  if (seit <= 36) return null;

  const zyklus = 68 + hash2(u.id, 1, 7) * 54;
  const versatz = hash2(u.id, 2, 11) * zyklus;
  const pos = (seit + versatz) % zyklus;
  const dauerT = DAUER * 10;
  if (pos >= dauerT) return null;

  const runde = floor((seit + versatz) / zyklus);
  const wahl = [];
  for (let i = 0; i < STEHEN.length; i++) {
    const name = STEHEN[i];
    if (typeof EXTRA?.[name] === 'number') wahl.push(name);
  }
  const wolkig = nass || (!!wx && wx.k === 'cloudy' && (wx.a || 0) > 0.4);
  if (wolkig && typeof EXTRA?.dHimmel === 'number') {
    wahl.push('dHimmel');
    if (nass) wahl.push('dHimmel');
  }
  if (typeof EXTRA?.dLehn === 'number' && anWand(w, u)) {
    wahl.push('dLehn');
  }
  if (!wahl.length) return null;

  const name = wahl[floor(hash2(u.id, runde, 23) * wahl.length) % wahl.length];
  return [EXTRA[name], pos / 10];
}
