// Gebäudebilder als WebP-Blätter. Das historische Bild lädt der Browser erst bei Auswahl eines Bauwerks.
import { iconURL, hasIcon } from './icons.js';
import { THUMBS_HISTORISCH } from '../thumbs-historisch.js';
let T = null;
export const setThumbs = t => { T = t; };
// Blatt: ein anderes Blatt als das gemeinsame, etwa die Turmformen (js/ui/thumbs-formen.js). Fehlt id dort, kommt null
export function thumb(id, Blatt) {
  if (!Blatt && THUMBS_HISTORISCH.ids.includes(id)) Blatt = THUMBS_HISTORISCH;
  const B = Blatt || T, i = B ? B.ids.indexOf(id) : -1;
  if (i >= 0) {
    const x = i % B.cols, y = (i / B.cols) | 0;
    const bild = `url("${B.url}") ${B.cols > 1 ? x / (B.cols - 1) * 100 : 0}% ${B.rows > 1 ? y / (B.rows - 1) * 100 : 0}% / ${B.cols * 100}% ${B.rows * 100}% no-repeat`;
    // Auch die verkohlten Pfähle und Brandstätten müssen sich vom dunklen Holz abheben.
    return B === THUMBS_HISTORISCH ? bild + ', radial-gradient(#dfc89f, #a2885f 78%, #725c41)' : bild;
  }
  return Blatt ? null : `${iconURL(hasIcon('b:' + id) ? 'b:' + id : id)} center / contain no-repeat`;
}
