// Am Auftrag bleibt auch die Geschichte des Siegels lesbar. Beste Zeit
// und höchste Stufe können aus unterschiedlichen Partien stammen.
import { STUFEN } from './menu-daten.js';
import { TPS } from '../data/balance.js';

const datum = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
function dauer(t) {
  const s = Math.floor(t / TPS), m = Math.floor(s / 60);
  return [m >= 60 && Math.floor(m / 60) + ' Std.', m % 60 && m % 60 + ' Min.', s % 60 + ' Sek.'].filter(Boolean).join(' ');
}

export function nachweis(f) {
  if (!f) return '';
  const stufe = STUFEN.find(s => s.id === f.stufe), zeit = new Date(f.am);
  return [
    (f.mal || 1) + ' Mal vollbracht',
    stufe && 'Höchste Stufe: ' + stufe.n,
    f.t > 0 && 'Beste Spielzeit: ' + dauer(f.t),
    f.am > 0 && Number.isFinite(+zeit) && 'Zuletzt geschafft: ' + datum.format(zeit),
  ].filter(Boolean).join(' · ');
}
