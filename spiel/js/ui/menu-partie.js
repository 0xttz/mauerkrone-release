// Aus Menüangaben wird eine Partie: Setup für Missionen, Aufträge, Langen Weg, Gefecht und Freies Bauen.
import { fieldBattle } from '../data/field-battle.js';
import { buch } from '../gedaechtnis.js';
import { ladeGefolgeFuer, ladeStammburgFuer } from '../data/stammburg.js';
import { ich } from './menu-stand.js';
import { burgplan } from '../burgstart.js';
import { START } from '../data/balance.js';
import { TEAM } from '../data/teams.js';
import { LORD_IDS, eigenesGefolge } from '../data/lords.js';
import { FRAKTIONEN, FRAKTION_IDS, gegner, gegnerInfo, partei, spieler } from '../data/fraktionen.js';

const kopie = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
export function fieldSetup(size, lord, battlefield, opt = null) {
  const setup = missionSetup(opt == null ? fieldBattle(size, lord, battlefield) : fieldBattle(size, lord, battlefield, opt));
  const [self, enemy] = setup.players;
  // Keep the opponent's banner distinct even for custom player colours.
  if ([[6, 1], [6, 2], [6, 7], [1, 4], [3, 5]].some(pair => pair.includes(self.color) && pair.includes(enemy.color))) {
    enemy.color = 0;
  }
  return { ...setup, kind: 'skirmish', ref: null };
}

// Schwierigkeit 1..3: Gegner werden schwächer oder stärker, die eigene Truhe voller oder leerer, die Schonzeit länger oder kürzer
export function missionSetup(mi, stufe = 2) {
  const M = kopie(mi); if (stufe === 3 && M.hard) for (const [k, v] of Object.entries(M.hard)) M[k] = v && typeof v === 'object' && !Array.isArray(v) && M[k] ? { ...M[k], ...v } : v; const d = stufe - 2, P = (M.players?.length ? M.players : [{}]).map(p => ({ ...p }));
  const ichda = P.find(p => !p.ai) || P[0]; ichda.name = ichda.fest ? ichda.name : ich.name; ichda.sex ??= ich.sex; ichda.color ??= ich.color; ichda.arms ??= ich.arms; if (d < 0) { ichda.gold = Math.round((ichda.gold ?? START[ichda.preset || 'normal'].gold) * 1.6 + 100); ichda.income = (ichda.income ?? 1) * 1.15; } if (d > 0) { ichda.gold = Math.round((ichda.gold ?? START[ichda.preset || 'normal'].gold) * 0.65); }
  const farben = new Set([ichda.color, ...P.map(p => p.color)]), schon = new Set([ichda.color]); for (const p of P) if (p !== ichda) { if (p.color === undefined || schon.has(p.color)) { const f = TEAM.findIndex((_, i) => !farben.has(i)); if (f >= 0) p.color = f; } farben.add(p.color); schon.add(p.color); } // zwei Heere in gleicher Farbe hält keiner auseinander
  for (const p of P) if (p.ai) { p.ai = { ...p.ai, lvl: Math.max(1, Math.min(4, (p.ai.lvl || 2) + d)) }; p.income = (p.income ?? 1) * (1 + d * 0.15); }
  const opt = { ...(M.opt || {}) }; if (opt.peace) opt.peace = Math.round(opt.peace * (1 - d * 0.35)); for (const t of M.trig || []) if (t.schonzeit) t.at = opt.peace; opt.difficulty = stufe; if (M.spielmittel) opt.buch = buch(); if (M.buch === 'buch-firngau') { const gefolge = ladeGefolgeFuer(M.id), stammburg = ladeStammburgFuer(M.id); if (gefolge) opt.gefolge = gefolge; if (stammburg) opt.stammburg = stammburg; } return { map: M.map, players: P, opt, mission: M.goals?.length || M.fail?.length ? M : null, kind: { eco: 'eco', tutorial: 'tutorial', trail: 'trail', marienburg: 'marienburg', preussen: 'marienburg' }[M.kind] || 'campaign', ref: M.id, stufe };
}
export const missionStarten = (m, mi, stufe) => m.beginne(missionSetup(mi, stufe));

// ---------- Plätze am Tisch (menu-gefecht.js): { art: 'ich' | 'lord' | 'leer', lord, lvl, team, color, partei } ----------
// Farbe c, solange sie am Tisch noch keiner trägt, sonst die nächste freie
export const freieFarbe = (L, c) => { const da = new Set(L.filter(p => p.art !== 'leer').map(p => p.color)); return da.has(c) ? Math.max(0, TEAM.findIndex((_, i) => !da.has(i))) : c; };
// Wer man heute ist, geht vor: Der eigene Platz bekommt Banner und Farbe von ich, ohne Partei die vom eigenen Wappen. Die Farbe einer Partei darf man von Hand ändern, sie bleibt, bis man das Banner wechselt. Wer dieselbe Farbe trägt, weicht aus.
// Und wer das neue Banner selbst anführt, kann nicht zugleich als Gast dasitzen: Für ihn kommt die Partei, die man verlässt, sonst die nächste, die noch fehlt. Liefert dann [wer ging, wer kam]. farbe = eigene Farbe vorgeben
export function einkleiden(L, farbe) {
  const a = L.find(p => p.art === 'ich'), P = partei(ich.partei), war = a?.partei, gaeste = L.filter(p => p.art === 'lord'); let tausch = null; if (!a) return tausch;
  if (farbe !== undefined) a.color = farbe; else if (!P || war !== P) a.color = P ? FRAKTIONEN[P].farbe : ich.color; a.partei = P || 'frei';
  const neueFarbe = p => { p.color = null; p.color = freieFarbe(L, gegnerInfo(p.lord)?.color ?? 1); };
  for (const p of gaeste) if (p.lord === P) { p.lord = [partei(war), ...FRAKTION_IDS, ...LORD_IDS].find(id => id !== P && gegnerInfo(id) && !gaeste.some(q => q.lord === id)); tausch = [P, p.lord]; neueFarbe(p); }
  for (const p of gaeste) if (p.color === a.color) neueFarbe(p); return tausch;
}

// st: Zustand der Gefechtsseite (menu-gefecht.js), k: Karte aus menu-daten.js
export function gefechtSetup(st, k, art = 'gefecht') {
  const bau = art === 'bauen', da = st.plaetze.filter(p => p.art !== 'leer'), allein = 10;
  const players = da.map((p, i) => {
    const platz = st.bauplatz, n = k.gen?.players ?? k.map?.starts?.length;
    const start = bau && da.length === 1 && p.art === 'ich' && platz?.karte === k.id && Number.isInteger(platz?.start) && platz.start > 0 && platz.start < n ? platz.start : i;
    const team = p.team ? p.team - 1 : allein + i, o = { team, color: p.color, preset: st.start, start }; return p.art === 'ich' ? spieler(partei(p.partei ?? ich.partei), ich, { ...o, ...(bau && st.rang ? { rank: 8 } : {}), ...(!bau && st.gefolge ? eigenesGefolge(START[st.start]?.gold ?? START.normal.gold) : {}) }) : gegner(p.lord, p.lvl, { ...o, name: gegnerInfo(p.lord).n }); });
  const gen = k.gen && { ...k.gen, players: Math.max(k.gen.players || 1, players.length) }, r = st.regeln || {};
  const burgstart = bau && players.length === 1 && burgplan(k, st.burgstart);
  return { ...(burgstart && { burgstart }), map: gen ? { gen } : k.map, players, opt: { ...r, raids: r.raids !== false, peace: bau ? 0 : (st.frist || 0) * 600, friede: bau ? 0 : (st.frist || 0) * 600, start: (k.season || 0) * 2880 }, mission: null, kind: bau ? 'sandbox' : 'skirmish', ref: k.id };
}
