// Ausschlag der Kampfbewegungen fuer die Spielkamera. Die Schulen (stile-*.js) sind aus der Naehe entworfen, aus Abstand 46 bis 62 verschwindet vieles davon.
// Hier geht jede ihrer Bewegungen durch verstaerke() (kampf-mass.js). Anfang und Ende (die Hut selbst) bleiben gleich, ebenso Dauer und Augenblick des Aufpralls.
import { CLIPS } from './clips.js';
import { pose, J, HAND } from './rig.js';
import { becken, ankleFloor } from './bewegung.js';
import { mass, zieh } from './altmass.js';
import { STILE, FECHT } from './stile.js';
import { verstaerke } from './kampf-mass.js';

const M = mass(J, HAND), { abs, max } = Math;
const rein = p => { for (const k of ['pel', 'pelR', 'tor', 'head', 'fL', 'fR']) p[k] = p[k].slice(); for (const k of ['pelR', 'tor', 'head']) while (p[k].length < 3) p[k].push(0); return p; };
export const neuMass = (c, p, u) => { c.f(p, u); if (!c.neu) zieh(p, M); return rein(p); };
// Bewegung ersetzen: gleiche Zeiten, groesserer Ausschlag. Wer sich einmal ganz um sich dreht, behaelt Drehung und Schritte
export function wucht(id, hut, o) {
  const c = CLIPS[id]; if (!c || c.wucht) return; let H = null, O = o; const bau = () => { H = pose(); H.arm = 1; neuMass(CLIPS[hut], H, 0); for (let i = 0; i <= 12; i++) { const q = pose(); q.arm = 1; neuMass(c, q, i / 12); if (abs(q.pelR[1] - H.pelR[1]) > 1.8) { O = { ...o, dreh: 1, tritt: 1, weg: 1 }; break; } } };
  CLIPS[id] = { ...c, neu: 1, wucht: 1, f: (p, u) => { if (!H) bau(); neuMass(c, p, u); verstaerke(p, H, O); for (const f of ['fL', 'fR']) p[f][1] = max(p[f][1], ankleFloor(p[f][3] || 0)); const y = p.pel[1]; if (becken(p, y, 0.997, 0.002) > y) p.pel[1] = y; } };
}

const NAH = ['spearman', 'swordsman', 'maceman', 'pikeman', 'halberdier', 'axeman', 'militia', 'monk', 'climber', 'sapper', 'banner'];
const HIEB = { weg: 1.55, rueck: 1.9, tief: 1.35, dreh: 1.18, neig: 1.30, tritt: 1.35 }, WEHR = { weg: 1.7, tief: 1.45, dreh: 1.35, neig: 1.45, tritt: 1.5 };
for (const t of NAH) for (const z of [FECHT[t], ...(STILE[t] || [])]) if (z?.guard) { for (const a of ['hew', 'hew2', 'feat']) if (z[a]) wucht(z[a], z.guard, HIEB); if (z.parry) wucht(z.parry, z.guard, WEHR); }
// Ritter: Das Becken bleibt im Sattel und die Fuesse im Buegel (tests/hieb-kontakt.mjs, tests/gang.mjs), aber der Oberkoerper dreht und wirft sich weiter in Stoss und Hieb. Arme, Schild und Waffe haengen am Rumpf und gehen mit
function reiter(id, hut, dreh, neig) {
  const c = CLIPS[id]; if (!c || c.wucht) return; let H = null;
  CLIPS[id] = { ...c, neu: 1, wucht: 1, f: (p, u) => { if (!H) { H = pose(); H.arm = 1; neuMass(CLIPS[hut], H, 0); } neuMass(c, p, u); const d = [0, 1, 2].map(i => (p.tor[i] - H.tor[i]) * (i === 1 ? dreh : neig)); p.bru = d.map(v => v * 0.45); p.tor = p.tor.map((v, i) => i < 3 ? v + d[i] * 0.55 : v); p.head[0] -= d[0] * 0.75; p.head[1] -= d[1] * 0.9; p.head[2] -= d[2] * 0.5; if (p.tr && !p.tr.m && !p.tr.at && p.tr.r && d[0] > 0) p.tr = { ...p.tr, r: p.tr.r.map((v, i) => i ? v : v - d[0] * 0.8) }; } };
}
for (const t of ['knight', 'lightcav']) if (FECHT[t]) for (const z of [FECHT[t], ...(STILE[t] || [])]) for (const [a, dreh, neig] of [['hew', 1.0, 0.85], ['hew2', 1.0, 0.8], ['feat', 0.75, 0.6], ['parry', 0.7, 0.8], ['flinch', 0.7, 0.9]]) if (z[a]) reiter(z[a], z.guard, dreh, neig);
