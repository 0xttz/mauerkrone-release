// Farben der Figuren: eine Palette für Haut, Haar, Tuch, Leder, Holz und Metall. Werte aus docs/KUNST.md, Abschnitt 4 und 6 (sRGB). Truppen, Volk, Werkzeug und Trachten lesen diese Datei, nachgestellt wird nur hier.
// Tuch bleibt unter 45 Prozent Sättigung. "satt" liegt darüber und gehört Adel, Geistlichen und einzelnen Stücken. "blass" ist dieselbe Farbe nach Jahren in Sonne und Waschzuber: so tragen sie die Bauern.
// Herrschaftsfarbe (TEAM) steht hier nicht: sie sitzt auf Schild, Fahne, Waffenrock, Gugel und Rossdecke, je Truppe in troops.js.
export const HAUT = ['#c49a7c', '#b98a6a', '#a87758', '#caa086', '#9c6f52'];
export const HAAR = ['#33251d', '#4a3627', '#5f4733', '#77593c', '#8f7450', '#a08a63', '#6b3f2a', '#8f887c', '#271e1a', '#564232'];
export const WOLLE = { hell: '#b5a88c', grau: '#8a7d68', dunkel: '#6e6455', schiefer: '#5a5247', kutte: '#6a5a48', ruß: '#453f39' };
export const LEINEN = { hell: '#c9bea2', dunkel: '#b8ad92' };
export const KRAPP = { satt: '#8e3b2c', hell: '#a5523a', dunkel: '#7a3a30', blass: '#96695a', verwaschen: '#9d5f4d' };
export const WAID = { satt: '#3d5068', hell: '#56697c', blass: '#74808a', verwaschen: '#5f7689' };
export const WAU = { satt: '#b09a45', dunkel: '#9a8a4a', blass: '#a3966b', verwaschen: '#ab9552' };
export const GRUEN = { hell: '#5b6a3e', dunkel: '#4d5a3a', blass: '#737a5c', verwaschen: '#6a774b' };
export const SCHWARZ = '#2e2b29';
// Flaechenfarben der Leute im Ordensland (docs/SETTING.md, Abschnitt 16), schon auf das Kunstbuch gedaempft
// Flaechen der Truppen je Partei (js/data/parteien.js), solange es keine gebackene Tracht gibt: Waffenrock (die groesste Flaeche, daran erkennt man die Partei von weitem), Kittel und Kapuze, dunkles Tuch. Weiss tragen beim Orden nur die Ritter
export const PARTEITUCH = {
  orden: ['#5e5a53', '#4a4640', '#433f3a'], prussen: ['#cbbf9f', '#6f8da3', '#6b5138'], litauen: ['#70767b', '#6f2f2a', '#5a4632'], polen: ['#742a22', '#c4b796', '#5a4a3a'], danzig: ['#3a5878', '#7d776c', '#5e2f29'], ordensritter: ['#d8cfb8', '#4a4640', '#433f3a'],
};
export const ORDENSLAND = { weiss: '#d8cfb8', schwarz: '#2b2826', schafgrau: '#8c8578', waidHell: '#7f9bb3', waidTief: '#2f4a6b', krapp: '#a4452f' };
export const LEDER = { hell: '#6b4a2f', mittel: '#5a4632', dunkel: '#4a3526', roh: '#8a6e4e', ruß: '#2c2420' };
export const PELZ = { braun: '#5a4634', hell: '#8f7d64', hermelin: '#cdc4b0' };
export const METALL = { stahl: '#8a8d90', kette: '#5c5f63', eisen: '#3b3d42', gold: '#b08d3e', messing: '#8f7a45' };
export const HOLZ = { esche: '#8a7558', eiche: '#5a4a3a', dunkel: '#5a4632', hell: '#94805f' };
export const PFLANZE = { stroh: '#b39a55', altstroh: '#8f7d54', bast: '#9a8a66', weide: '#8a7048', laub: '#5f6c33', laubHell: '#6a7a38', laubDunkel: '#4f5f2b' };
export const ERDE = { schlamm: '#4f4334', saum: '#4a3f30', acker: '#5e4c38', ton: '#8f5a40' };
