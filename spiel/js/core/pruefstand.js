// Prüft, was von außen kommt: Spielstände aus Rückmeldungen (js/bauhuette.js), Briefe im Burgduell (js/fehde.js).
// Farben, Wappen und Rang landen in SVG-Attributen und CSS. Deshalb gilt nur, was bekannt ist, alles andere fällt auf den Standard zurück. Rein, ohne DOM.
//   farbe(v, sonst)     nur '#rrggbb'                     rang(v, sonst)   ganze Zahl von 1 bis zum höchsten Rang
//   wappen(v)           { div, a, b, charge, c, c2?, krone? } mit bekannten Schlüsseln oder null; fremde Felder fallen weg
//   spieler(p, i)       Abschrift eines Spielers aus Welt oder setup mit geprüftem Rang, Namen, Wappen, Farbe und Burgherrn
//   spielstand(o)       Abschrift eines Spielstands im Format von game.save (data als Text), wirft bei Unlesbarem
import { DIVS, CHARGES } from '../ui/art/arms.js';
import { C } from '../ui/art/pinsel.js';
import { RANKS } from '../data/balance.js';

const ding = v => !!v && typeof v === 'object' && !Array.isArray(v), kennung = v => (typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(v) ? v : null);
export const ganz = (v, von, bis, sonst) => (Number.isInteger(v) && v >= von && v <= bis ? v : sonst);
export const farbe = (v, sonst = null) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : sonst);
export const rang = (v, sonst = 1) => ganz(v, 1, RANKS.length, sonst);
export const wappen = v => (ding(v) ? { div: DIVS.includes(v.div) ? v.div : 'plain', a: farbe(v.a, C.blau), b: farbe(v.b, C.perg), charge: typeof v.charge === 'string' && Object.hasOwn(CHARGES, v.charge) ? v.charge : '', c: farbe(v.c, C.gold), ...Object.fromEntries(['c2', 'krone'].filter(k => farbe(v[k])).map(k => [k, farbe(v[k])])) } : null);
export function spieler(p, i = 0) {
  if (!ding(p)) throw new Error('Unlesbarer Spieler'); const o = { ...p }, hat = k => o[k] !== undefined && o[k] !== null;
  if (hat('rank')) o.rank = rang(o.rank); if (hat('maxRank')) o.maxRank = rang(o.maxRank, RANKS.length); if (hat('color')) o.color = ganz(o.color, 0, 63, farbe(o.color, i)); if (hat('sex')) o.sex = o.sex === 'f' ? 'f' : 'm'; if (hat('name')) o.name = String(o.name).slice(0, 80);
  if (hat('arms')) o.arms = wappen(o.arms); for (const k of ['lord', 'partei', 'bauweise']) if (hat(k)) o[k] = kennung(o[k]); if (hat('ai')) o.ai = ding(o.ai) ? { ...o.ai, lord: kennung(o.ai.lord) } : null; return o;
}
export function spielstand(o) {
  let w = null; try { w = JSON.parse(o.data); } catch { /* gleich gemeldet */ } if (!ding(w) || !Array.isArray(w.pl)) throw new Error('Unlesbarer Spielstand'); const s = ding(o.setup) ? o.setup : null;
  return { ...o, data: JSON.stringify({ ...w, pl: w.pl.map(spieler) }), setup: s && { ...s, ...(Array.isArray(s.players) ? { players: s.players.map(spieler) } : {}) }, thumb: typeof o.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(o.thumb) ? o.thumb : null };
}
