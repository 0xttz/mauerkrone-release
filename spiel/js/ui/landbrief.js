// Kleine gemeinsame Schicht für Versionsprüfung, Startvorhang und Partie.
// Die Zeichnung ist bereits fertig gedruckt. Nur bei echtem Fortschritt rückt
// die Feder entlang der nach Bogenlänge abgeteilten Wegpunkte vor.
import { LAND } from '../data/landbriefe.js';

export function entlang(weg) {
  const stuecke = weg.slice(1).map(([x, y], i) => Math.hypot(x - weg[i][0], y - weg[i][1]));
  const gesamt = stuecke.reduce((a, b) => a + b);
  return p => {
    let rest = p * gesamt, i = 0;
    while (rest > stuecke[i] && i < stuecke.length - 1) rest -= stuecke[i++];
    return weg[i].map((x, k) => x + (weg[i + 1][k] - x) * rest / stuecke[i]);
  };
}

const wege = new WeakMap();
export function karte(blatt, motiv) {
  const { orte, weg } = LAND[motiv], punkt = entlang(weg);
  blatt.dataset.motiv = motiv;
  const bild = document.createElement('figure');
  bild.className = 'lb-karte';
  bild.setAttribute('aria-label', 'Landkarte mit ' + orte.map(o => o[2]).join(', '));
  const grund = document.createElement('img');
  grund.alt = ''; grund.fetchPriority = 'high';
  grund.className = 'lb-gemarkung';
  grund.src = 'assets/landbrief/' + motiv + '.webp';
  bild.append(grund);
  const position = (klasse, [x, y]) => {
    const s = document.createElement('span');
    s.className = klasse;
    s.style.left = x / 10 + '%'; s.style.top = y / 10 + '%';
    s.setAttribute('aria-hidden', 'true');
    bild.append(s);
    return s;
  };
  const punkte = Array.from({ length: 35 }, (_, i) => position('lb-spur', punkt(i / 34)));
  for (const ort of orte) position('lb-ort', ort).textContent = ort[2];
  const feder = position('lb-reisender', [0, 0]);
  wege.set(blatt, { punkt, feder, punkte, n: -1 });
  blatt.append(bild);
  federstand(blatt, 0);
}

export function federstand(blatt, p) {
  const w = wege.get(blatt);
  if (!w || !Number.isFinite(p)) return;
  const [x, y] = w.punkt(p);
  w.feder.style.transform = 'translate(' + x * 10 + '%, ' + y * 10 + '%)';
  const bis = Math.floor(p * (w.punkte.length - 1));
  while (w.n < bis) w.punkte[++w.n].classList.add('lb-da');
  while (w.n > bis) w.punkte[w.n--].classList.remove('lb-da');
}

export function vorspann(blatt, version) {
  blatt.querySelector('.lb-rubrik').textContent = version ? 'Kanzlei des Herzogs' : 'Im Firngau';
  karte(blatt, version ? 'bote' : 'firngau');
}
