// Ein Trupp aus der Spielkamera: Was unterscheidet Leute, die nur noch dreißig bis sechzig Bildpunkte hoch sind? Muster, Falten und Gesichter sind dort weg, von oben sieht man Schultern, Hut und Rock. Es bleiben also drei Dinge, und die ändern sich hier von Mann zu Mann:
//   Schnitt    wo er die Herrschaftsfarbe trägt: auf den Schultern (die meisten), am Rock mit eigener Gugel dazu, oder an beidem. Jeder zeigt sie von hinten und oben mindestens einmal groß, dazu am Schild
//   Hell, Dunkel  des ganzen Mannes und der Ton seines eigenen Zeugs, ungefärbt oder gegerbt, nie bunt: So verwechselt ihn niemand mit einem Gegner
//   Wuchs      groß und klein, breit und schmal
// Alles kommt aus dem Zufallswert der Figur und wird je Eckpunkt gerechnet, kostet je Bildpunkt also nichts. Schnitt und Wuchs gelten immer, die Streuung von Hell und Dunkel wächst stufenlos mit dem Abstand. Sie hängt am Ort des Mannes und nicht an seiner Detailstufe, beim Zoomen springt nichts.
// figures.js legt auf den Zufallswert: FUSSMANN für Soldaten zu Fuß, HAUPT dazu für Führer und Bannerträger, SCHNITT dazu, wenn das Netz den Tausch verträgt. Alles, was der Mann trägt, bekommt denselben Wert, sonst säße es neben ihm. Reiter, Volk und Tiere bleiben ohne
import * as THREE from '../../../lib/three.webgpu.js';
import { cameraPosition, uniformArray, attribute, vec3, float, mix, smoothstep, step, fract, floor, dot, distance, clamp, max } from '../../../lib/three.tsl.js';
import { lin } from './mesh.js';
import { B } from './gelenke.js';
import { WOLLE, LEINEN, LEDER, METALL } from './farben.js';

export const FUSSMANN = 16, HAUPT = 32, SCHNITT = 64;
export const FERN = { ab: 14, voll: 38, hoch: 0.07, breit: 0.12, tief: 0.08, gugel: 0.26, rock: 0.44 }; // ab, voll = Abstand, in dem die Streuung wächst. hoch, breit, tief = Körpermaße, je auf und ab. Anteil mit eigener Gugel, Anteil mit Rock in Herrschaftsfarbe (die mit eigener Gugel zählen mit)
export const ZEUG = [LEINEN.hell, WOLLE.schiefer, WOLLE.hell, LEDER.mittel, LEINEN.dunkel, WOLLE.ruß, LEDER.roh, WOLLE.grau]; // hell und dunkel im Wechsel: Mittelgrau und Mittelbraun verschwinden vor der Wiese
const LEIB = [B.PEL, B.TOR, B.SFL, B.SFR, B.SBL, B.SBR, B.RBL, B.RBR, B.CP1, B.CP2, B.BRU], LAGEN = 16, KRAGEN = 48; // Lagen wie in zuordnen.js

// Verträgt ein Netz den Tausch? Nur wer am Leib Tuch trägt, das nicht schon Herrschaftsfarbe ist. Über Kettenhemd und Leder ginge sie sonst mit der Gugel verloren. Trachten einer Partei (Name mit @, außer dem Aufgebot @volk) bleiben, wie sie sind: Der weiße Mantel gehört zum Orden. Kutte, Arzt, Herr und wer gar keine Herrschaftsfarbe trägt, tauscht auch nicht
export function schnittVon(id, { u }) {
  if (/@(?!volk)|^(monk|medic|lord)/.test(id)) return 0; let rock = 0, leib = 0, herr = 0; for (let i = 0; i < u.length; i += 12) if (LEIB.includes(u[i + 4])) { const l = u[i + 8] % LAGEN; leib++; if (u[i + 9] > 127) herr++; if (l >= 1 && l <= 4 && u[i + 8] < KRAGEN) rock++; } return herr && rock > leib * 0.45 ? SCHNITT : 0;
}

const wert = attribute('iC', 'vec4').w, mann = step(FUSSMANN, wert), haupt = step(HAUPT, wert.mod(SCHNITT)), schnitt = step(SCHNITT, wert), wurf = (seed, k) => fract(seed.mul(k));
// Anteil Herrschaftsfarbe einer Ecke nach dem Tausch. herr = wie gebacken, l = Lage samt Zuschlag, b = Knochen. Der Führer trägt sie an beidem
export function herrschaft(herr, l, b, seed) {
  const t = wurf(seed, 173.9), ist = (...L) => L.map(k => step(k - 0.5, b).mul(step(b, k + 0.5))).reduce((x, y) => x.add(y)), stoff = l.mod(LAGEN), tuch = step(0.5, stoff).mul(step(stoff, 4.5));
  const leib = tuch.mul(float(1).sub(step(KRAGEN - 0.5, l))).mul(step(b, B.TOR + 0.5).add(step(B.SFL - 0.5, b).mul(step(b, B.CP2 + 0.5))).add(ist(B.BRU))), haube = tuch.mul(max(step(KRAGEN - 0.5, l), ist(B.HEAD)));
  return mix(mix(herr, float(1), leib.mul(schnitt).mul(max(step(t, FERN.rock), haupt))), float(0), haube.mul(schnitt).mul(step(t, FERN.gugel)).mul(float(1).sub(haupt)));
}
// q = fertig gebeugter Punkt am Mann (y = Höhe über dem Boden). Gestreckt wird vom Boden aus und quer zum Schritt, die Füße rutschen also nicht
export function wuchsform(q, seed, size) {
  const h = wurf(seed, 77.7).sub(0.5).mul(2), b = wurf(seed, 143.3).sub(0.5).mul(2);
  q.y.mulAssign(mix(h.mul(FERN.hoch), float(FERN.hoch), haupt).mul(mann).add(1)); q.x.mulAssign(b.mul(FERN.breit).mul(mann).add(1)); q.z.mulAssign(b.mul(FERN.tief).mul(mann).mul(smoothstep(0.12, 0.50, q.y.div(max(size, 0.01)))).add(1));
}
// c = Farbe der Ecke (linear), tuch = Tuch oder Leder, herr = Herrschaftsfarbe nach dem Tausch, blech = Eisen, b = Knochen, tausch = Herrschaftsfarbe gewonnen (1) oder verloren (-1): Eine entfärbte Gugel ist hellgrau gebacken und bekommt hier ihren Ton, ein umgefärbter Rock war fürs Auge halb so hell wie das Leinen vorher. Verändert c. Fast weißes und schwarzes Tuch der Trachten (Ordensmantel und Kreuz) behält seinen Ton
export function mannesfarbe(c, seed, tuch, herr, blech, b, tausch) {
  const eigene = max(tausch.negate(), 0);
  const fern = smoothstep(FERN.ab, FERN.voll, distance(attribute('iA', 'vec4').xyz, cameraPosition)).mul(mann).toVar(), g = dot(c, vec3(0.3, 0.59, 0.11)).toVar(), frei = tuch.mul(float(1).sub(herr)), bleibt = smoothstep(0.018, 0.05, g).mul(float(1).sub(smoothstep(0.40, 0.58, g))), eigen = frei.mul(mix(bleibt, float(1), schnitt));
  const zeug = uniformArray(ZEUG.map(h => new THREE.Vector3(...lin(h)))).element(floor(wurf(seed, 211.3).mul(ZEUG.length)).toInt()), m = wurf(seed, 131.7), e = wurf(seed, 59.1);
  c.assign(mix(c, zeug.mul(clamp(g.mul(1.7).add(0.42), 0.5, 1.25)), eigen.mul(mix(mann.mul(mix(float(0.40), float(0.88), eigene)), float(0.88), fern))));
  c.mulAssign(mix(float(1), mix(mix(float(0.62), float(1.62), m), mix(float(0.55), float(1.62), m), herr), tuch.mul(fern)).mul(max(tausch, 0).mul(mann).mul(0.45).add(1)));
  c.mulAssign(mix(float(1), mix(float(0.40), float(1.45), e), blech.mul(fern)));
  c.assign(mix(c, vec3(...lin(METALL.gold)).mul(1.5), haupt.mul(blech).mul(step(B.HEAD - 0.5, b)).mul(step(b, B.HEAD + 0.5)).mul(0.5))); c.mulAssign(haupt.mul(tuch).mul(0.25).add(1)); // Führer: Messing am Helm, frisches Tuch
}
