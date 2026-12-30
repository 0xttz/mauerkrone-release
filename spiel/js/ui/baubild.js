// Dieselbe Reihenfolge wie in BuildingView.auftrag: Sonderform, eigenes Modell, Grundmodell.
import { thumb } from './art/thumbs.js';
import { sty } from './hud-core.js';
import { THUMBS_FORMEN } from './thumbs-formen.js';
import { THUMBS_PARTEI } from './thumbs-partei.js';

export const parteibauten = new Set(THUMBS_PARTEI.ids.map(id => id.split('@')[0]));

function eigenesModell(w, pl, t, lvl) {
  let bw = w.pl[pl]?.bauweise;
  if (!bw || !parteibauten.has(t)) return null;
  // Je ein gemeinsames Modell für die Holz- und die Backsteintreppe.
  if (t === 'stairs') {
    if (bw === 'litauen') bw = 'prussen';
    if (bw === 'danzig') bw = 'orden';
  }
  // In der Marienburg ist die Hauptburg der Hochmeisterpalast, unabhängig vom Ausbau.
  if (t === 'keep' && bw === 'orden' && w.blds.some(b => b?.t.startsWith('mb_'))) return 'keep@marienburg-0';
  return t + '@' + bw + (t === 'keep' ? '-' + lvl : '');
}

// Erst beim ersten passenden Gebäude laden. Bis dahin und bei einem Lesefehler
// bleibt das Grundbild stehen. Eine inzwischen umgewidmete Karte darf nicht zurückspringen.
const offen = new Map();
let blatt;
export function baubild(el, w, pl, t, form, lvl = 0) {
  const variante = form && thumb(t + '@' + form, THUMBS_FORMEN);
  const id = !variante && eigenesModell(w, pl, t, lvl);
  const bild = id && thumb(id, THUMBS_PARTEI);
  offen.delete(el);
  if (bild && !blatt) {
    blatt = new Image();
    blatt.onload = () => {
      for (const [e, b] of offen) sty(e, 'background', b);
      offen.clear();
    };
    blatt.onerror = () => offen.clear();
    blatt.src = THUMBS_PARTEI.url;
  }
  if (bild && !blatt.complete) offen.set(el, bild);
  sty(el, 'background', bild && blatt.complete && blatt.naturalWidth ? bild : variante || thumb(t));
}
