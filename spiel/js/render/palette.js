// Farbpalette aller Bauten, Maße dafuer in docs/KUNST.md Abschnitt 4. Alle Modelle greifen hierauf zu, damit die Welt aus einem Guss wirkt.
// Gedeckt und gealtert: kein Wert ueber 216 je Kanal (Schnee kommt aus dem Material). Farbe tragen nur Banner, Schilde und Zelte, siehe js/data/teams.js.
import { lin } from './kit.js';
export const P = {
  // Stein. base = dunkler, feuchter Sockel
  stone: lin('#a89f8c'), stoneDark: lin('#7f786a'), stoneWarm: lin('#b3a17f'), stoneCap: lin('#8f8777'), rubble: lin('#9a917f'), rock: lin('#77736a'), base: lin('#6f695d'),
  // Putz: Kalk, Lehm, grau, ocker. plasterRose ist nur noch blasser Kalk mit einer Spur Ziegelmehl
  plaster: lin('#cfc4a8'), plasterWarm: lin('#bfa77e'), plasterRose: lin('#c6b296'), plasterGrey: lin('#b9b3a2'), plasterOchre: lin('#b3986a'),
  // Holz. tool = Geraet und Moebel
  oak: lin('#5a4a3a'), oakLight: lin('#74614c'), wood: lin('#7b6044'), woodPale: lin('#94805f'), woodGrey: lin('#7d7466'), tool: lin('#8a7558'),
  // Daecher
  tile: lin('#8f4a30'), tileDark: lin('#74392a'), tileOld: lin('#7f5540'), brick: lin('#93604a'), brickDark: lin('#795042'), brickPale: lin('#a37458'), slate: lin('#4f5660'), slateDark: lin('#41474f'), thatch: lin('#8f7d54'), thatchOld: lin('#6f6347'), shingle: lin('#6b6052'),
  // Metall, Tuch, Leder
  iron: lin('#3b3d42'), gold: lin('#b08d3e'), copper: lin('#5d7568'), cloth: lin('#c9bea2'), linen: lin('#b8ad92'), leather: lin('#6e4a30'), white: lin('#d6cdb9'),
  // Hof und Feld
  hay: lin('#b39a55'), dirt: lin('#5e4c38'), mud: lin('#4f4334'), leaf: lin('#4b5c2c'), leafDark: lin('#3b4b26'), leafGold: lin('#8f7437'), moss: lin('#5d6338'),
  // Farbstoffe: Krapp und Waid, blass gefaerbt
  red: lin('#8a4032'), blue: lin('#3f5166'), dark: lin('#1d1b20'), soot: lin('#3a3431'), ember: lin('#ff7a2a'),
};
