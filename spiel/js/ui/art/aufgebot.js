// Bildnistafeln im Handbuch, ihre Köpfe auch auf Anwerbe- und Befehlskarten.
import { KINDS } from '../../data/kinds.js';
import { at, r2, svg } from './pinsel.js';
import { GEMALT } from './gemalt.js';
import { portrait } from './portraits.js';

const ORT = new URL('../../../assets/bildnis/aufgebot/', import.meta.url).href;
const GAESTE = ['trader', 'minstrel', 'jester'];
const TAFELN = new Set([...KINDS.mil, 'civ', 'civf', ...GAESTE]);
// Die historischen Rollen sind an ihr Kapitel gebunden. Der Profilname ist frei wählbar.
const ROLLEN = { mb1: 'glande', mb9: 'plauen' };

// Nur geprüfte Kennungen gelangen in den Pfad. Tafel und engerer Ausschnitt
// sind zwei getrennte Aufnahmen aus tools/bildnis/aufgebot.cjs.
export function truppenbild(kennung, { size = 240, crop, color, title } = {}) {
  const id = typeof kennung === 'string' && kennung.replace(/^u:/, '');
  if (!TAFELN.has(id)) return null;
  const kopf = crop === 'kopf', w = kopf ? 200 : 240, h = kopf ? 250 : 300;
  const bild = ORT + id + (kopf ? '-klein.webp' : '.webp');
  const rahmen = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    ? `<rect x="3" y="${kopf ? 17 : 3}" width="${w - 6}" height="${(kopf ? w : h) - 6}" fill="none" stroke="${color}" stroke-width="6"/>` : '';
  return svg(kopf ? '0 14 200 200' : '0 0 240 300', size, kopf ? size : r2(size * 1.25),
    `<rect width="${w}" height="${h}" fill="#17120e"/><image${at({ href: bild, width: w, height: h })}/>${rahmen}`,
    { 'data-i': kennung, 'data-aufgebot': id, ...(title ? { role: 'img', 'aria-hidden': undefined, 'aria-label': title } : null) });
}

// Ein namentlich bekannter Burgherr behält sein Gesicht aus den Dialogen.
// Menschen aus dem Dorf behalten ihres beim Wechsel des Arbeitsplatzes.
export function auswahlbild(u, p, color, { me, mission, size = 84 } = {}) {
  const o = { size, crop: 'kopf', color };
  if (u.u === 'lord') {
    const herr = p?.lord || p?.ai?.lord;
    if (GEMALT.has(herr)) return portrait(herr, 'neutral', o);
    if (p?.lordId && u.id === p.lordId && u.pl === me) {
      const rolle = mission?.startsWith('mb') ? ROLLEN[mission] : p.sex === 'f' ? 'spielerin' : 'spieler';
      if (rolle) return portrait(rolle, 'neutral', o);
    } else if (p?.sex === 'f' || u.sex === 'f' || u.fem) return portrait('spielerin', 'neutral', o);
  }
  if (u.vip === 'korbinian') return portrait('vater', 'neutral', o);
  if (u.u === 'gast') return GAESTE.includes(u.kind) ? truppenbild(u.kind, o) : null;
  return truppenbild(u.u === 'civ' && u.fem ? 'civf' : u.u, o);
}
