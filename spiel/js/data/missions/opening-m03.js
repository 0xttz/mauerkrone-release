const southRoad = [110.5, 119.5, 0];
const gateSite = [110.5, 117.5, 0];

export default {
  n: 'Im Vorbeigehen', platz: 'auftakt', buehne: southRoad, umkreis: 8,
  zaehl: 'Zinnwart, Herbst 1251 · Du verteidigst deine Burg gegen Meinlohs drei Angriffe.',
  licht: { stunde: 8.5 }, wetter: { k: 'clear', a: 0 }, nebel: 0,
  leute: {
    woodcutter: { kind: 'peasant', sd: 0.043, traegt: 'wood', ort: [-0.5, 3.2, 0], tempo: 1.12 },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [2.45, -0.3] },
    lord: { wer: 'herr', ort: [0.75, -0.1] },
    korbinian: { kind: 'peasant', sd: 0.657, ort: [1.6, -1.35] },
  },
  bilder: [
    {
      art: 'auge', ort: southRoad, scharf: '@woodcutter', sieht: ['woodcutter', 'mechthild'], dauer: 6.5, blende: 0.09,
      stell: [{ d: 7.25, g: 2.22, zs: -0.55, k: 1.1, h: 0.55, mm: 48 }, { d: 6.7, g: 2.06, zs: 1.93, k: 1.08, h: 0.57, mm: 46 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Da geht der Dritte heute Morgen. Keiner fragt ihn, was er hier will.',
      tu: {
        woodcutter: ['geh', [110.5, 113.5], 0, null, 0],
        mechthild: [['schau', '@woodcutter'], [3.4, 'schau', '@lord']],
        lord: [['schau', '@woodcutter'], [3.2, 'schau', '@woodcutter'], [5.1, 'schau', '@mechthild']],
        korbinian: [['schau', '@woodcutter'], [3.5, 'schau', '@woodcutter']],
      },
    },
    {
      art: 'auge', ort: '@lord', sieht: ['lord', 'mechthild'], dauer: 4.2, blende: 0.1,
      stell: [{ d: 6.1, g: 0.46, k: 0.83, h: 0.76, zs: -0.45, mm: 119 }, { d: 5.87, g: 0.39, k: 0.8, h: 0.75, zs: -0.42, mm: 120 }],
      who: 'spieler', spricht: 'lord', txt: 'Den kenn ich doch. Der bringt uns Holz.',
      tu: {
        lord: [3.45, 'schau', '@korbinian'],
        korbinian: ['schau', '@lord'],
        woodcutter: [2.1, 'geh', [115, 114], 0, null, 0],
      },
    },
    {
      art: 'auge', ort: '@korbinian', sieht: ['korbinian', 'lord'], scharf: '@korbinian', dauer: 5.4, blende: 0.15,
      stell: [{ d: 6.32, g: -0.38, k: 0.78, h: 0.74, zs: 0.46, mm: 76 }, { d: 6.18, g: -0.44, k: 0.8, h: 0.7, zs: 0.52, mm: 76 }],
      who: 'vater', spricht: 'korbinian', txt: 'Meinloh bringt auch Holz, Kind. Seins hat einen eisernen Kopf.',
      tu: { korbinian: [2.65, 'schau', 'kartentor:0'], lord: [3.55, 'schau', 'kartentor:0'] },
    },
    {
      art: 'kran', ort: gateSite, sieht: [], dauer: 8, blende: 0, aus: 1,
      stell: [{ d: 14, g: 0.21, n: 0.39, h: 0.75, mm: 33 }, { d: 40, g: 0, n: 0.71, h: 1.4, mm: 35 }],
      who: 'spieler', spricht: 'lord', txt: 'Zuerst das Torhaus, hier auf der Südstraße. Dann schließt den Ring. Uns bleiben sieben Wochen.',
      tu: {
        lord: [[1.24, 'geh', gateSite, 0, null, 0], [3.6, 'schau', 'kartentor:0']],
        mechthild: [[1.8, 'schau', '@lord'], [3.9, 'schau', '@lord']],
        korbinian: [3.6, 'schau', '@lord'],
      },
    },
  ],
};
