import { h } from './menu-kit.js';
import { arms } from './art/arms.js';
import { GEMALT } from './art/gemalt.js';
import { ladedaten } from './lademotiv.js';
import { karte, federstand } from './landbrief.js';

export const ladebild = {
  fluechtig: true,
  mache(m, { setup, info, bild } = {}) {
    return landbrief(m.game, ladedaten(setup, info, bild));
  },
};

export function landbrief(game, { motiv, titel, rubrik, ziel, person, schilde }) {
  const gross = titel.length > 32 ? '.lb-klein' : titel.length > 16 ? '.lb-lang' : '';
  const eng = titel.length > 32 || ziel.length > 145 || rubrik.length > 54;
  const personen = person && h('.lb-personen',
    GEMALT.has(person.id) && h('img.lb-bildnis', { alt: '', src: 'assets/bildnis/' + person.id + '-klein.webp' }),
    h('div', person.n), schilde.map(w => h('span.lb-schild', { html: arms(w, { size: 96 }), 'aria-hidden': 'true' })));
  const balken = h('.lb-stand', { role: 'progressbar', 'aria-label': 'Ladefortschritt', 'aria-valuenow': 0 }, h('i'));
  const zeile = h('span.mm-ladestand', { role: 'status' }, 'Aufbruch'), zahl = h('span.zahl', { 'aria-hidden': 'true' }, '0 %');
  const el = h('.mm-lade.landbrief', h('section.lb-satz' + (eng ? '.lb-eng' : ''),
    rubrik && h('.lb-rubrik', rubrik), h('h1' + gross, titel),
    h('img.lb-rebe', { alt: '', src: 'assets/landbrief/rebe.webp' }),
    ziel && h('p.lb-ziel', ziel), personen, h('footer', balken, h('.lb-zustand', zeile, zahl))));
  karte(el, motiv);
  let p = 0;
  function stand(v, txt) {
    if (!Number.isFinite(v) || v < p) return;
    p = Math.min(1, v);
    const n = Math.round(p * 100);
    federstand(el, p);
    balken.firstElementChild.style.width = n + '%';
    balken.setAttribute('aria-valuenow', n);
    zahl.textContent = n + ' %';
    if (txt) zeile.textContent = txt;
  }
  const ab = game.on?.('start', () => stand(1, 'Bereit'));
  return { el, stand, raus: ab, zurueck: () => true };
}
