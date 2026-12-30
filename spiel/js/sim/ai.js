// KI-Burgherren. world.ai = aiTick; world.tick ruft sie alle 10 Ticks je KI-Spieler. Gedächtnis nur in p.brain (reines JSON), Zufall nur über world.rng, Handeln nur über world.cmd.
import { LORDS, AI_LEVELS } from '../data/lords.js';
import { BLD } from '../data/buildings.js';
import { planSteps, readPlan, threats } from './castleplan.js';
import { View, boxPlan, nextFoe, clamp } from './ai-util.js';
import { feldherr, feldschlacht, vorrang } from './ai-feldherr.js';
import { eco } from './ai-eco.js';
import { war, scan, warBrain } from './ai-war.js';
import { burgwart } from './burgwart.js';
import { aiDrill } from './drill.js';
import { einrichten } from './hof.js';
import { geo } from './ai-util.js';

function init(w, p) {
  const L = LORDS[p.ai.lord] || LORDS.meinloh, V = AI_LEVELS[p.ai.lvl] || AI_LEVELS[2]; if (p.mods.income === 1) p.mods.income = V.income; w.cmd({ t: 'regime', pl: p.id, v: L.regime });
  return { v: 1, n: 0, no: {}, wide: {}, wait: {}, need: 0, goal: 40, hold: 0, alarm: 0, sites: 0, wk: -1, plan: null, pick: null, w: warBrain() };
}
// Größe der Burg nach Können und Karte
const size = (w, p) => { const l = p.ai.lvl || 2, k = (l > 3 ? 2 : l > 2 ? 1.4 : l > 1 ? 0.7 : 0) + (w.N > 170 ? 0.5 : w.N < 120 ? -1 : 0) + w.rng.next() * 0.6 - 0.3; return clamp(Math.round(k), 0, 2); };
// Bauplan wählen: je Aufruf wird eine Ausrichtung probegebaut, die dem Feind zugewandte zuerst. Schluss, sobald keine andere mehr besser werden kann. true = noch nicht fertig
const LOSS = t => (BLD[t].gate ? 9 : BLD[t].tower ? 3 : t === 'bridge' ? 2 : t === 'stairs' ? 1.5 : 0.3);
const buried = (w, steps) => { let n = 0; for (const s of steps) if (s.k === 'wall' || s.k === 'moat') for (const q of s.pts) if (w.map.dep[q[1] * w.N + q[0]]) n++; return n; }; // Mauern über Vorkommen verschenken Stein
function order(w, p, id) { // Ausrichtungen nach der Bedrohung, beste zuerst: [[Drehung, Wert der Lage]…]
  const P = readPlan(id); if (!P) return []; const T = threats(w, p.id, P.r + 6), sum = T.reduce((a, t) => a + t[2], 0) || 1; return [0, 1, 2, 3].map(r => [r, 12 * T.reduce((a, t) => a + (t[0] * [0, 1, 0, -1][r] + t[1] * [1, 0, -1, 0][r]) * t[2], 0) / sum]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}
function plan(w, p) {
  const B = p.brain, L = LORDS[p.ai.lord] || LORDS.meinloh; if (B.plan && !B.pick) return false; if (!B.pick) { const id = p.ai.castle || L.castles[size(w, p)]; B.pick = { id, k: 0, v: -1e9, R: order(w, p, id) }; return true; }
  const q = B.pick, r = q.R[q.k++]; if (r) {
    const s = planSteps(w, p.id, q.id, r[0]), I = s.info; if (I && s.some(e => e.k === 'wall')) { const v = r[1] - I.extra * 0.35 - I.moved * 0.5 - (I.open ? 60 : 0) - I.lost.reduce((a, t) => a + LOSS(t), 0) - buried(w, s) * 0.3; if (v > q.v) { q.v = v; B.plan = { k: r[0] + 1, id: q.id, rot: r[0], bad: {}, steps: JSON.parse(JSON.stringify(s)) }; } }
    if (q.k < q.R.length && q.v < q.R[q.k][1]) return true;
  }
  if (!B.plan || q.v < -45) { const c = L.castles.indexOf(q.id); if (c > 0) { const id = L.castles[c - 1]; B.pick = { id, k: 0, v: q.v, R: order(w, p, id) }; return true; } if (!B.plan) { const f = nextFoe({ w, p }), dx = (f ? f[0].sx : w.N / 2) - p.sx, dz = (f ? f[0].sz : w.N / 2) - p.sz, rot = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2; B.plan = { k: 9, id: 'box', rot, bad: {}, steps: boxPlan(w, p, rot) }; } } B.pick = null; hof(w, p); return true;
}
// Steht der Bauplan fest, bekommt der Burgherr seinen Hof (js/data/kern.js): Hauptburg und Startlager drehen sich mit der Burg. Nur ganz am Anfang, in alten Spielständen und fertigen Burgen bleibt alles stehen
function hof(w, p) { const P = p.brain.plan; if (w.t > 300 || p.hofrot !== undefined || !P) return; const G = geo(w, p).bits; einrichten(w, p.id, P.id, P.rot, { frei: i => !(G[i] & 3) }); }
const home = (w, p) => p.alive && p.ai && w.bld(p.keep);
// Beim Laden einer neuen Partie aufrufen (nach world.ai = aiTick): die Baupläne entstehen vor dem ersten Bild statt in den ersten Takten. Ohne Aufruf plant aiTick verteilt.
export function aiStart(w) { for (const p of w.pl) if (home(w, p)) { p.brain ||= init(w, p); for (let i = 0; i < 24 && plan(w, p); i++); } }

function think(w, p) {
  if (p.ai.wache) return burgwart(w, p); // Burgduell: nur die Besatzung führen, nicht wirtschaften
  if (p.ai.feld) return feldschlacht(w, p); // Feldschlacht ohne Burg: nur der Feldherr
  const B = p.brain ||= init(w, p); B.n++; if (!home(w, p) || w.over || plan(w, p)) return; const S = new View(w, p), f = nextFoe(S); if (f) { const l = f[1] || 1; S.foeDir = [(f[0].sx - p.sx) / l, (f[0].sz - p.sz) / l]; } scan(S); eco(S); vorrang(S); war(S); feldherr(S); aiDrill(S);
}
// Schonende Fehlerrettung: aktive Züge, Trupps und Wachposten bleiben bei einem einmaligen Denkfehler erhalten;
// erst wenn derselbe Burgherr kurz hintereinander dreimal stolpert, werden die Züge geleert, um Endlosschleifen zu brechen.
function retteKrieg(w, B, e) {
  B.err = (B.err || 0) + 1;
  B.errRecent = w.t - (B.lastErr?.t ?? -9999) < 1200 ? (B.errRecent || 0) + 1 : 1;
  B.lastErr = { t: w.t, msg: String(e?.message || e).slice(0, 160) };
  if (B.err === 1) console.warn(`KI ${B.lord || '?'}, Takt ${w.t}:`, e);
  const alt = B.w, neu = warBrain();
  if (!alt || typeof alt !== 'object' || B.errRecent >= 3) {
    B.w = { ...neu, k: alt?.k || 0, n: alt?.n || 0, next: Math.max(alt?.next || 0, w.t + 600) };
    return;
  }
  B.w = {
    ...neu,
    z: Array.isArray(alt.z) ? alt.z.filter(z => z && Array.isArray(z.ids)) : [],
    r: Array.isArray(alt.r) ? alt.r.filter(r => r && Array.isArray(r.ids)) : [],
    post: alt.post && typeof alt.post === 'object' ? alt.post : {},
    k: alt.k || 0,
    n: alt.n || 0,
    next: Math.max(alt.next || 0, w.t + 200),
    said: alt.said && typeof alt.said === 'object' ? alt.said : {},
  };
}
// Ein Denkfehler der KI darf die Partie nicht anhalten: schonend abfangen, weiterspielen, einmal melden. Tests setzen opt.strict und bekommen den Fehler sofort zu sehen
export function aiTick(w, p) {
  if (w.opt.strict) return think(w, p);
  try { think(w, p); } catch (e) { const B = p.brain; if (!B) throw e; B.lord = p.ai?.lord; retteKrieg(w, B, e); }
}
