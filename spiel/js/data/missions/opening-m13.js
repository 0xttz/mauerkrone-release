const courtyard = [118.5, 129, 0];
const southGate = [120, 141.5];
const eastStairs = [129.5, 138.5];

export default {
  n: 'Ein halber Mann', platz: 'auftakt', buehne: courtyard, umkreis: 10,
  zaehl: '{ort}, im {monat} {jahr} · {leute} Leute, Vorrat für {brotwochen} Wochen.',
  licht: { stunde: 14.35 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [1.15, -1.43], traegt: 'bread' },
    korbinian: { kind: 'peasant', sd: 0.657, ort: [-0.77, 0.26] },
    // Die Geschwister aus Zinnwart stehen in Firnegg wieder beieinander.
    child: { kind: 'child', sd: 0.902, ort: [0.12, 0.11], haltung: 'frieren' },
    sister: { kind: 'child', sd: 0.254, ort: [1.7, -0.48] },
    lord: { wer: 'herr', ort: [-2.15, -0.72], tempo: 1.18 },
    watch: { kind: 'xbowman', pl: 1, sd: 0.48, ort: [-1, 44, -0.95], haltung: 'frieren' },
    archers: { wer: 'archer', n: 3, versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: [117.54, 128.4, 0.23], sieht: ['mechthild', 'sister', 'child'], scharf: '@mechthild', dauer: 6.3, blende: 0.13,
      stell: [{ d: 6.4, s: 0.2, k: 0.86, h: 0.61, zs: -0.12, mm: 83 }, { d: 6.2, s: -0.53, k: 0.75, h: 0.55, zs: -0.03, mm: 91 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Der Kleine will nur eine halbe Scheibe. Er sei erst ein halber Mann.',
      tu: {
        mechthild: [['schau', '@korbinian'], [3.85, 'schau', '@child']],
        child: [['schau', '@mechthild'], [2.4, 'schau', '@sister'], [5.2, 'schau', '@korbinian']],
        sister: [['schau', '@mechthild'], [2, 'schau', '@child']],
        korbinian: ['schau', '@mechthild'], lord: ['schau', '@child'],
      },
    },
    {
      art: 'auge', ort: [118.8, 129.1, 0], scharf: '@child', sieht: ['child', 'korbinian'], dauer: 5.9, ab: 0.74, blende: 0.13,
      stell: [{ d: 5.3, g: -0.25, k: 0.74, h: 0.56, zs: -0.1, mm: 90 }, { d: 4.8, g: -0.1, k: 0.7, h: 0.49, zs: -0.04, mm: 97 }],
      who: 'vater', spricht: 'korbinian', txt: 'Nimm ruhig die ganze. Für deine Schwester ist auch noch eine da.',
      tu: {
        korbinian: [['schau', '@child'], [0.3, 'tu', 'pray']],
        child: [[1.6, 'schau', '@sister'], [3, 'schau', '@korbinian'], [3.65, 'tu', 'eat']],
        sister: [2.65, 'tu', 'eat'], lord: [4.55, 'schau', southGate],
      },
    },
    {
      art: 'auge', ort: [119.65, 188, Math.PI], sieht: ['watch'], scharf: '@watch', dauer: 6.6, blende: 0.095,
      zaehl: 'Irmhilds Lager südlich von Marktbrugg · {feinde} Bewaffnete',
      stell: [{ d: 6.7, s: -1.6, k: 1, h: 0.69, mm: 53 }, { d: 5.1, s: -0.65, k: 0.86, h: 0.7, mm: 65 }],
      who: 'beraterin', txt: 'Die da draußen frieren wie wir. Sie wollen uns aushungern, ehe der Bund kommt.',
      tu: {
        watch: [[1.3, 'tu', 'eat'], [4.9, 'ruhe'], [5.3, 'schau', southGate]],
        lord: ['geh', [120.5, 132.5], 0, null, 0],
      },
    },
    {
      art: 'auge', ort: [121.5, 132.25, Math.PI], sieht: ['lord'], scharf: '@lord', dauer: 7, aus: 1, blende: 0.045,
      zaehl: 'Südtor von Marktbrugg · 22 Wochen bis zum Tauwetter',
      stell: [{ d: 5.5, s: -2.54, k: 0.91, h: 0.62, zs: -0.46, mm: 44 }, { d: 5.84, s: -1.41, k: 1.1, h: 0.91, zs: -0.95, mm: 35 }],
      who: 'spieler', spricht: 'lord', txt: 'Utz, die Schützen aufs Südtor! Löst sie ab, ehe ihnen die Finger steif werden.',
      tu: {
        archers: [['stell', [[-5, 3.3], [-4, 2.8], [-3, 2.3]]], ['schau', '@lord']],
        lord: [['schau', '@archers'], [0.8, 'tu', 'talk'], [2.5, 'ruhe'], [3.95, 'schau', eastStairs], [5.7, 'schau', southGate]],
        'archers:0': [2, 'geh', eastStairs, 0, null, 0],
        'archers:1': [2.75, 'geh', eastStairs, 0, null, 0],
        'archers:2': [3.65, 'geh', eastStairs, 0, null, 0],
      },
    },
  ],
};
