// Waren. s = Lagerart: stock (Lagerplatz), food (Kornspeicher), lux (Hofkueche), arms (Ruestkammer). Preise je Stueck.
// Waffen kosten Rohstoff (Rezept in buildings.js) plus 0,4 Gold je Sekunde Arbeit und bringen beim Verkauf knapp die Haelfte.
export const GOODS = {
  wood:    { n: 'Holz', s: 'stock', buy: 5, sell: 2 },
  stone:   { n: 'Stein', s: 'stock', buy: 12, sell: 5 },
  iron:    { n: 'Eisen', s: 'stock', buy: 36, sell: 17 },
  pitch:   { n: 'Pech', s: 'stock', buy: 18, sell: 9 },
  wheat:   { n: 'Weizen', s: 'stock', buy: 14, sell: 5 },
  flour:   { n: 'Mehl', s: 'stock', buy: 22, sell: 9 },
  hops:    { n: 'Hopfen', s: 'stock', buy: 13, sell: 6 },
  ale:     { n: 'Bier', s: 'stock', buy: 14, sell: 6 },
  hide:    { n: 'Häute', s: 'stock', buy: 14, sell: 7 },
  wool:    { n: 'Wolle', s: 'stock', buy: 14, sell: 7 },
  robe:    { n: 'Gewänder', s: 'stock', buy: 80, sell: 38 },
  wax:     { n: 'Wachs', s: 'stock', buy: 12, sell: 6 },
  candle:  { n: 'Kerzen', s: 'stock', buy: 20, sell: 9 },
  grape:   { n: 'Trauben', s: 'stock', buy: 12, sell: 6 },
  apple:   { n: 'Äpfel', s: 'food', buy: 8, sell: 3 },
  cabbage: { n: 'Kraut', s: 'food', buy: 7, sell: 3 },
  cheese:  { n: 'Käse', s: 'food', buy: 9, sell: 4 },
  meat:    { n: 'Fleisch', s: 'food', buy: 9, sell: 4 },
  fish:    { n: 'Fisch', s: 'food', buy: 9, sell: 4 },
  bread:   { n: 'Brot', s: 'food', buy: 8, sell: 3 },
  honey:   { n: 'Honig', s: 'lux', buy: 24, sell: 11 },
  venison: { n: 'Wildbret', s: 'lux', buy: 28, sell: 13 },
  wine:    { n: 'Wein', s: 'lux', buy: 34, sell: 16 },
  bow:     { n: 'Bögen', s: 'arms', buy: 27, sell: 12 },
  xbow:    { n: 'Armbrüste', s: 'arms', buy: 39, sell: 18 },
  spear:   { n: 'Spieße', s: 'arms', buy: 18, sell: 8 },
  pike:    { n: 'Langspieße', s: 'arms', buy: 30, sell: 14 },
  mace:    { n: 'Streitkolben', s: 'arms', buy: 52, sell: 24 },
  sword:   { n: 'Schwerter', s: 'arms', buy: 54, sell: 25 },
  leather: { n: 'Lederharnische', s: 'arms', buy: 27, sell: 12 },
  mail:    { n: 'Kettenpanzer', s: 'arms', buy: 55, sell: 25 },
  horse:   { n: 'Pferde', s: 'none', buy: 0, sell: 0 },
};
export const GOOD_IDS = Object.keys(GOODS);
export const FOODS = GOOD_IDS.filter(g => GOODS[g].s === 'food');
export const LUX = GOOD_IDS.filter(g => GOODS[g].s === 'lux');
export const ARMS = GOOD_IDS.filter(g => GOODS[g].s === 'arms');
export const STOCK = GOOD_IDS.filter(g => GOODS[g].s === 'stock');
export const LOT = 5; // Handelsmenge je Klick
