// Gemeinsames Mass aller Menschen nach docs/KUNST.md, Abschnitt 5: Knochennummern, Ruhelage der Gelenke, Koerpermarken, Dicken.
// Reine Zahlen ohne three.js: Spiel (rig.js, body.js), Netzwerkzeug (tools/figurbau.mjs) und Tests lesen dieselbe Quelle.
// Kleidung, die noch am alten Koerper modelliert ist, rechnet umrechnen.js um; alte Bewegungen zieht altmass.js nach.
// Aendern nur nach Absprache zwischen F1, F2 und F3, denn Netze, Bewegungen und gebackene Dateien haengen daran.
// Modellraum: y oben, Blick nach +z, LINKE Koerperseite bei +x, Arme haengen. Hoehe 0,95 = 7,0 Kopflaengen, 1 cm = 0,0054.
export const NB = 39;
// 0 bis 32 wie bisher (Werkzeuge, Lasten und Kampfstile haengen daran), neue Knochen nur hinten: Hals, Brustkorb, Schluesselbeine, Handgelenke
export const B = { PEL: 0, TOR: 1, HEAD: 2, UAL: 3, FAL: 4, UAR: 5, FAR: 6, THL: 7, SHL: 8, FTL: 9, THR: 10, SHR: 11, FTR: 12, SFL: 13, SFR: 14, SBL: 15, SBR: 16, RBL: 17, RBR: 18, CP1: 19, CP2: 20, TR: 21, TL: 22, X1: 23, X2: 24, X3: 25, HND: 26, WP: 27, WL: 28, WH: 29, WN: 30, WA: 31, WS: 32, NEK: 33, BRU: 34, CLL: 35, CLR: 36, HAL: 37, HAR: 38 };
// Kette: PEL > TOR (Taille) > BRU (Brustkorb) > NEK > HEAD; BRU > CLL/CLR > UAL/UAR > FAL/FAR > HAL/HAR; PEL > THL/THR > SHL/SHR > FTL/FTR
const O = [0, 0, 0];
export const J = [
  [0, 0.525, 0], [0, 0.575, 0], [0, 0.825, 0],                                  // PEL TOR HEAD
  [0.112, 0.755, 0], [0.112, 0.590, 0], [-0.112, 0.755, 0], [-0.112, 0.590, 0], // UAL FAL UAR FAR
  [0.050, 0.500, 0], [0.050, 0.275, 0], [0.050, 0.045, 0], [-0.050, 0.500, 0], [-0.050, 0.275, 0], [-0.050, 0.045, 0], // THL SHL FTL THR SHR FTR
  [0, 0.550, 0], [0, 0.550, 0], [0, 0.550, 0], [0, 0.550, 0], [0.050, 0.275, 0], [-0.050, 0.275, 0], // Rockecken, Saumknochen
  [0, 0.765, -0.075], [0, 0.500, -0.115],                                       // Umhang oben, unten
  O, O, O, O, O, O, O, O, O, O, O, O,                                           // TR TL X1 X2 X3 HND WP WL WH WN WA WS: eigenes Koordinatensystem, Ursprung = Griff
  [0, 0.788, -0.008], [0, 0.665, -0.004], [0.018, 0.772, 0], [-0.018, 0.772, 0], [0.112, 0.455, 0], [-0.112, 0.455, 0], // NEK BRU CLL CLR HAL HAR
];
// Gliedlaengen. FAUST = Handgelenk bis Mitte der geschlossenen Faust, dort liegen Schaefte und Griffe
export const LEN = { UPPER: 0.165, FORE: 0.135, HAND: 0.095, FAUST: 0.045, THIGH: 0.225, SHANK: 0.230, FOOT: 0.140 };
// Hoehen am stehenden Koerper
export const MARK = { crown: 0.950, eyes: 0.882, ears: 0.878, mouth: 0.842, chin: 0.814, acromion: 0.778, armpit: 0.715, chest: 0.690, waist: 0.595, belt: 0.565, crotch: 0.455, knee: 0.275, calf: 0.215, ankle: 0.045 };
// Breite (x) und Tiefe (z) des nackten mittleren Koerperbaus als Durchmesser. Hager rund 0,90, schwer rund 1,12
export const GIRTH = { head: [0.100, 0.120], neck: [0.064, 0.066], shoulders: [0.265, 0.110], chest: [0.176, 0.126], waist: [0.156, 0.114], hips: [0.186, 0.130], upperArm: [0.052, 0.056], elbow: [0.042, 0.044], wrist: [0.026, 0.032], hand: [0.024, 0.050], thigh: [0.088, 0.094], knee: [0.060, 0.064], calf: [0.060, 0.066], ankle: [0.038, 0.044], foot: [0.053, 0.140] };
