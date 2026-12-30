// Gemalte Bildnisse (assets/bildnis, gebacken mit tools/bildnis). Sie sitzen in einem SVG wie die gezeichneten, damit jede Stelle, die portrait() benutzt, ohne Änderung passt.
// Jede Person hat ein großes Bild (900 × 1125) und ein kleines mit engerem Ausschnitt (200 × 250).
export const GEMALT = new Set(['schreiberin', 'plauen', 'techwitz', 'haugwitz', 'schiffer', 'feyerabend', 'wachsmut', 'pfarrer', 'buechsenmeister', 'jagiello', 'posilge',
  'glande', 'gilbirs', 'palstock', 'berisko', 'nalubo', 'monte', 'chronist62', 'blinder', 'ruprecht', 'hedwig', 'posdraupote', 'kropf', 'geseke', 'kropelto', 'widego',
  'winrich', 'herkus', 'kestutis', 'niederhof']); // die letzten vier: Anführer der Parteien im Gefecht (js/data/leiter.js, tools/bildnis/leiter.js)
// Die Leute aus dem Firngau, mit der Wappenfarbe als schmalem Rand
const FIRNGAU = new Set(['meinloh', 'zwiesel', 'ortlieb', 'hiltrud', 'adelheid', 'richenza', 'volkmar', 'gerwig', 'eberwin', 'irmhild',
  'beraterin', 'burgwart', 'herzog', 'moench', 'raeuberin', 'kaufmann', 'vater', 'spieler', 'spielerin']);
for (const id of FIRNGAU) GEMALT.add(id);
// Ihr kleines Bild gibt es zusätzlich in drei Mienen: <id>-froh, <id>-besorgt, <id>-zornig. Das große bleibt ernst.
export const MIT_MIENE = FIRNGAU;
GEMALT.add('wagenmeister'); // M15, nur der erwachsene Fuhrmann. Neutrales Bild ohne Wappen.
const ORT = new URL('../../../assets/bildnis/', import.meta.url).href, MIENEN = ['froh', 'besorgt', 'zornig'], geholt = new Set();
// Beim ersten Auftritt die übrigen Mienen holen, damit die Sprechblase beim Wechsel nicht kurz leer ist
const vorholen = id => { if (geholt.has(id) || typeof Image === 'undefined') return; geholt.add(id); for (const m of MIENEN) new Image().src = `${ORT}${id}-${m}.webp`; };
const datei = (id, gross, m) => { if (gross) return id; if (!MIT_MIENE.has(id)) return id + '-klein'; if (m !== undefined) vorholen(id); return id + (MIENEN.includes(m) ? '-' + m : '-klein'); };
// farbe: Wappenfarbe als schmaler Rand, nur bei den Leuten aus dem Firngau
export const gemaelde = (id, kopf, gross, m, farbe) => { const h = kopf ? 250 : 300, w = kopf ? 200 : 240; return `<rect width="${w}" height="${h}" fill="#17120e"/><image href="${ORT}${datei(id, gross, m)}.webp" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>${farbe && FIRNGAU.has(id) ? `<rect x="3" y="${kopf ? 17 : 3}" width="${w - 6}" height="${kopf ? 194 : h - 6}" fill="none" stroke="${farbe}" stroke-width="6"/>` : ''}`; };
