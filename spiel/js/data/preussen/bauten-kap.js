// Bauten der Kapitel 1 bis 3, in keinem Baumenü. Eingetragen von js/data/buildings.js.
const nie = { unbuildable: true, cat: 'castle' };
export const BAUTEN_KAP = {
  pr_bruecke: { ...nie, n: 'Brücke über den Pregel', s: [3, 21], hp: 800, cost: { wood: 60 }, walk: 'open', d: 'Pfähle, Balken, Bohlen. Sperrt den Fluss für alles, was größer ist als eine Ente.' },
};
