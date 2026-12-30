// Der Wind über dem Land, eine Quelle für alles, was sich in ihm rührt: Kronen, Gras, hoher Wuchs, Boden, Wasser, Schnee, Fahnen und Rauch.
// Eine Bö ist ein heller Fleck in noiseTex, der mit dem Wind zieht (Weg in U.boe). Wer sie braucht, fragt boe(xz) auf der Karte oder boeAn(x, z) auf der CPU, dann kommt sie überall zur selben Zeit am selben Ort an.
// Wie stark sie zieht, steht in U.wucht (windwucht). Nie mit U.wind.z malnehmen: Bei gewöhnlichem Wetter sähe man sie dann kaum, im Sturm läge alles flach.
import { Fn, dot, smoothstep, texture, vec2 } from '../../lib/three.tsl.js';
import { U, noiseTex } from './atmos.js';
import { smooth } from '../core/math.js';

// Quer zum Wind (1, 0.35) sind die Flecken gut anderthalbmal so lang wie in der Zugrichtung: Fronten statt Tupfen
const FEIN = 0.013, XX = 0.951 * FEIN, XZ = 0.140 * FEIN, ZZ = 0.599 * FEIN, AB = -0.16, VOLL = 0.42;
export const gustUV = xz => vec2(dot(xz, vec2(XX, XZ)), dot(xz, vec2(XZ, ZZ))).sub(U.boe);
export const gust = Fn(([xz]) => texture(noiseTex, gustUV(xz)).r.sub(0.5).mul(2)); // rund -0.5 bis 0.5
export const boeAus = g => smoothstep(AB, VOLL, g); // 0 = Ruhe zwischen zwei Böen, 1 = mitten darin; im Mittel MITTEL
export const boe = xz => boeAus(gust(xz));
export const MITTEL = 0.3;
const _R = noiseTex.image.data;
export function boeAn(x, z) { const B = U.boe.value, i = Math.floor((x * XX + z * XZ - B.x) * 256) & 255, j = Math.floor((x * XZ + z * ZZ - B.y) * 256) & 255; return smooth(AB, VOLL, _R[(j << 8 | i) << 2] / 127.5 - 1); }
