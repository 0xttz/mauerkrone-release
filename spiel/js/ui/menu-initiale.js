// Die Farbe liegt hinter dem echten Buchstaben. Der Titel und der erste
// Satz bleiben auch ohne die Malerei lesbar.
import { h } from './menu-kit.js';
import { grund, goldgrund, punze, flaeche, zitter, F } from './menu-malen.js';

function grundierung(g, w, H) {
  g.save();
  g.scale(w / 100, H / 100);
  const rahmen = d => zitter([[d, d], [100 - d, d], [100 - d, 100 - d], [d, 100 - d]], .72, 6, d, true);
  flaeche(g, rahmen(2), F.tinte, 1);
  goldgrund(g, 3, 3, 94, 94, { seed: 9, blatt: 14, punzen: false });
  flaeche(g, rahmen(8), '#203958', 1.4);
  flaeche(g, rahmen(11), '#802a1e', 1.1, '#e7bf73');
  // Das Rautenmuster sitzt nur im roten Spiegel.
  g.clip();
  g.beginPath();
  for (let x = -80; x < 190; x += 16) {
    g.moveTo(x, 10); g.lineTo(x + 80, 90);
    g.moveTo(x, 10); g.lineTo(x - 80, 90);
  }
  g.lineWidth = 1.1; g.strokeStyle = '#e8b56150'; g.stroke();
  g.restore();
  g.save(); g.scale(w / 100, H / 100);
  for (const d of [5.5, 94.5]) {
    for (let i = 16; i <= 84; i += 8.5) { punze(g, d, i, 1.6); punze(g, i, d, 1.6); }
    for (const x of [6, 94]) {
      flaeche(g, [[x, d - 4.5], [x + 4.5, d], [x, d + 4.5], [x - 4.5, d]], F.lasurD, 1.15);
      punze(g, x, d, 2);
    }
  }
  g.restore();
}

export function initiale(buchstabe) {
  return grund(h('span.mm-initiale', h('span', buchstabe)), grundierung, { s: 1.5 });
}
