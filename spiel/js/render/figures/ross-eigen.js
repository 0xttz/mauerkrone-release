// Eigenart der Pferde: Fellfarben, Masse je Tier und die Kennungen, an denen das Material Fell, Langhaar und Zeug erkennt. Reine Werte ohne three.js, gezeichnet wird in ross-fell.js.
import { CLS } from './mesh.js';
import { LAGE } from './stoffstapel.js';

export const FELL = 5, LANGHAAR = 6, ZEUG = 7; // Muster in faux.w (mesh.js PAT 0 bis 4, GERAET 8)
// Sechzehn Pferde: Fell, Langhaar, punkte = wie dunkel Beine, Maul und Ohren sind (Farbe des Langhaars), apfel = Apfelung. Die Zahl der Zeilen je Farbe ist die Haeufigkeit: sieben Braune, zwei Rappen, vier Fuechse, zwei Falben, ein Schimmel
export const PFERDE = [
  ['#7a4b2a', '#1d1613', 1.0, 0], ['#80502a', '#211813', 1.0, 0], ['#5e3a24', '#1a1412', 1.0, 0.15], ['#6d4329', '#1d1613', 0.9, 0], ['#8a5c30', '#2a1d16', 1.0, 0], ['#46301f', '#171210', 0.8, 0], ['#523420', '#1a1412', 0.9, 0.1],
  ['#292523', '#171412', 0, 0], ['#332b27', '#1b1715', 0, 0],
  ['#80461f', '#6e3d1e', 0, 0], ['#6e3a1c', '#552e19', 0, 0], ['#8a5226', '#a08456', 0, 0], ['#5f341d', '#4a2a1a', 0.2, 0],
  ['#a08450', '#2a211b', 1.0, 0], ['#8c764a', '#241c17', 1.0, 0],
  ['#b4aea2', '#8f8a80', 0.55, 1],
];
// Groesse je Pferd: fuenf Hundertstel auf und ab
export const wuchs = seed => 0.955 + 0.095 * (seed * 57.31 % 1);
// Kennungen in ein fertiges Netz schreiben. Horn, Leder und Eisen bleiben ohne
export function kennzeichnen(N) {
  const u = N.u.slice(); for (let i = 0; i < u.length; i += 12) { const c = u[i + 7], l = u[i + 8]; if (c === CLS.HORSE) u[i + 11] = FELL; else if (c === CLS.HORSEP) u[i + 11] = LANGHAAR; else if (!c && (l === LAGE.LEINEN || l === LAGE.WOLLE)) u[i + 11] = ZEUG; } return { ...N, u };
}
// Zufallswert eines Pferdes fuer den Instanzpuffer: auf ein Zweitausendstel gerundet, damit er auch neben der Fahrt genau bleibt. fahrt 0..1 = wie heftig Decke, Maehne und Schweif schlagen, liegt in Sechzehnern obenauf
export const rosswert = (zufall, fahrt) => Math.floor(zufall) + Math.min(2047, Math.round((zufall % 1) * 2048)) / 2048 + 16 * Math.round(15 * Math.min(1, Math.max(0, fahrt)));
