// The granary door and market are on opposite sides of the square in Seligenwang.
const granary = [96.95, 113.55, 0];
const market = [108.5, 124.75, 0];
const stall = [108.05, 125.05];
const mark = (x, z) => [granary[0] - x, z - granary[1]];

export default {
  n: 'Unser täglich Brot', platz: 'auftakt', buehne: granary, umkreis: 17,
  zaehl: '{ort}, Herbst {jahr} · Du sorgst für {leute} Menschen.',
  licht: { stunde: 8.3 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    wendelin: { kind: 'monk', sd: 0.59, ort: mark(96.3, 113.15) },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: mark(97.48, 113.28) },
    lord: { wer: 'herr', ort: mark(98.54, 114.04) },
    porter: { kind: 'peasant', sd: 0.043, traegt: 'flour', tempo: 0.77, versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: granary, scharf: '@wendelin', sieht: ['wendelin', 'mechthild', 'lord'], dauer: 5.3, blende: 0.055,
      stell: [{ d: 5.6, s: -1.5, k: 0.89, h: 0.62, zs: 0.35, mm: 41 }, { d: 5.28, s: -0.5, k: 0.8, h: 0.59, zs: 0.41, mm: 41 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Bruder Wendelin? Was gibt es hier noch zu zählen?',
      tu: {
        wendelin: [['schau', [94.58, 112.3]], [3.15, 'schau', '@mechthild']],
        mechthild: ['schau', '@wendelin'], lord: ['schau', '@wendelin'],
      },
    },
    {
      art: 'auge', ort: granary, scharf: '@wendelin', sieht: ['wendelin', 'mechthild'], dauer: 5.8, blende: 0.14,
      stell: [{ d: 5.38, g: 0.68, k: 0.86, h: 0.73, zs: -0.28, mm: 90 }, { d: 5.1, g: 0.61, k: 0.85, h: 0.71, zs: -0.22, mm: 90 }],
      who: 'moench', spricht: 'wendelin', txt: 'Gestern hab ich die Säcke gezählt. Heute zähle ich die Leute.',
      tu: { wendelin: [3.2, 'schau', '@lord'], mechthild: [4.1, 'schau', '@lord'] },
    },
    {
      art: 'auge', ort: [97.85, 113.75, Math.PI], scharf: '@lord', sieht: ['lord', 'wendelin'], dauer: 5.8, blende: 0.1,
      stell: [{ d: 5.9, g: -0.71, s: -0.7, k: 0.82, h: 0.58, mm: 55 }, { d: 5.55, g: -0.61, s: -0.51, k: 0.8, h: 0.57, mm: 55 }],
      who: 'moench', spricht: 'wendelin', txt: 'Könnt Ihr nach dem ersten Schnee sechzig Laibe fürs Kloster bereithalten?',
      tu: { lord: [3.9, 'schau', '@mechthild'], mechthild: [4.6, 'schau', market] },
    },
    {
      art: 'auge', ort: market, scharf: '@mechthild', sieht: ['mechthild', 'lord'], dauer: 7.1, aus: 1, blende: 0.05,
      zaehl: 'Am Markt · Acht Wochen bis zum Schnee, dann zwölf bis zum Tauwetter.',
      stell: [{ d: 5.6, s: 0.4, k: 0.82, h: 0.59, mm: 40 }, { d: 7.5, s: -0.7, k: 1.15, h: 0.87, mm: 36 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Nur wenn wir heute noch Mehl kaufen. Lasst ein Backhaus bauen, dann reicht es für beide.',
      tu: {
        lord: [['stell', mark(109.7, 125.45)], ['schau', stall], [3.4, 'schau', '@porter']],
        porter: [['stell', mark(107.1, 124.45)], ['schau', '@lord'], [2.05, 'geh', [101.6, 125.5], 0, null, 0]],
        mechthild: [['stell', mark(...stall)], ['schau', '@lord'], [2.4, 'schau', '@porter'], [5.3, 'schau', '@lord']],
        wendelin: ['weg'],
      },
    },
  ],
};
