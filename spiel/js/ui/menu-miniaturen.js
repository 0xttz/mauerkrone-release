// Die gemalten Blätter des Stundenbuchs. Alle übrigen Kombinationen aus
// Gegend, Jahreszeit und Motiv zeichnet menu-bilder direkt mit der Feder.
const BOGEN = {
  'vieh/gebirge/0': [0, 0, .52],
  'bier/flach/1': [1, 0, .54],
  'markt/fluss/2': [2, 0, .38],
  'kalt/tal/3': [0, 1, .41],
  'kloster/hochebene/0': [1, 1, .14],
  'fest/hochebene/1': [2, 1, .50],
};
// Die Zuordnung folgt der Burg selbst und bleibt bei umsortierten Karten
// bestehen. Die große strategische Ansicht entsteht stets aus dem Bauplan.
const BURGEN = ['gerwig-a', 'meinloh-c', 'zwiesel-b', 'volkmar-b', 'richenza-c', 'irmhild-c'];
const vorlagen = new Map();

// Ein Abruf für alle sechs Bögen. Solange die Farbe fehlt oder wenn das
// Netz ausfällt, steht bereits die vollständige Federzeichnung im Menü.
// Beim Nachmalen gelten die aktuellen Maße und der aktuelle Auftrag.
function vorlage(g, name) {
  if (typeof Image === 'undefined') return null;
  let blatt = vorlagen.get(name);
  if (!blatt) {
    const bild = new Image(), offen = new Set();
    blatt = { bild, offen };
    vorlagen.set(name, blatt);
    bild.onload = () => {
      for (const el of offen) if (el.isConnected) el._mal?.(true);
      offen.clear();
    };
    bild.onerror = () => offen.clear();
    bild.src = new URL('../../assets/buchmalerei/menue/' + name + '.webp', import.meta.url).href;
  }
  if (blatt.bild.complete) return blatt.bild.naturalWidth ? blatt.bild : null;
  const el = g.canvas.parentElement;
  if (el?._mal) blatt.offen.add(el);
  return null;
}

export function burgkarte(g, id, x, y, w, h) {
  const i = BURGEN.indexOf(id);
  if (i < 0 || w < 1 || h < 1) return false;
  const bild = vorlage(g, 'burgen');
  if (!bild) return false;
  // Die Fahnen sitzen dicht an der Oberkante. Daher stets am oberen Rand
  // anlegen und für schmalere Karten nur etwas vom Landschaftssaum opfern.
  const b = Math.max(545, Math.min(640, 398 * w / h * 1.08));
  const t = Math.max(343, Math.min(398, 640 * h / w * 1.04));
  g.save();
  g.imageSmoothingQuality = 'high';
  g.drawImage(bild, 4 + i % 3 * 647 + (640 - b) / 2, i < 3 ? 1 : 406, b, t, x, y, w, h);
  g.restore();
  return true;
}

export function miniatur(g, w, h, { motiv, wo = 'tal', zeit = 1 }) {
  // Burg und Flusstal erscheinen auch auf alten Spielständen.
  const burg = motiv === 'burg' && wo === 'tal' && zeit === 1;
  const fach = BOGEN[motiv + '/' + wo + '/' + zeit];
  if (!burg && !fach) return false;
  const bild = vorlage(g, burg ? 'bogenburg' : 'stundenbuch');
  if (!bild) return false;
  if (burg) {
    // Der ursprüngliche Bogen gehört zum Bild. Auch im Breitformat bleiben Fahne und Tor zusammen im Ausschnitt.
    g.save();
    g.imageSmoothingQuality = 'high';
    const hoehe = Math.min(1024, Math.max(714, 1536 * h / w));
    g.drawImage(bild, 0, 0, 1536, hoehe, 0, 0, w, h);
    g.restore();
    return true;
  }
  // Die Fuge zwischen zwei Bildern nie mit abtasten. Bei schmalen
  // Bögen um die Hauptfigur beschneiden, bei Panoramen etwas vom Vordergrund.
  const [spalte, zeile, mitte] = fach;
  const b = 561, t = 454;
  const x = 4 + spalte * 568, y = 4 + zeile * 461;
  const sw = Math.min(b, t * w / h * 1.12), sh = Math.min(t, b * h / w * 1.15);
  g.save();
  g.imageSmoothingQuality = 'high';
  // Der Turm des fünften Blatts reicht bis zur Blattkante. Hinter seiner
  // Spitze etwas Azurit aus demselben Himmel unter den Goldbogen legen.
  const spitze = motiv === 'kloster' && sh === t ? h * .066 : 0;
  if (spitze) g.drawImage(bild, x + 250, y, 275, 34, 0, 0, w, spitze + .7);
  g.drawImage(bild, x + (b - sw) * mitte, y + (t - sh) * (motiv === 'fest' ? .86 : motiv === 'kloster' ? .15 : .62), sw, sh, 0, spitze, w, h - spitze);
  g.restore();
  return true;
}

// Die Drolerie ist auf ihren eigenen Pergamentgrund gemalt. Nur die beiden
// Widersacher und ihre Ranke auf den Falz der tatsächlichen Buchseite legen.
let ausschnitt;
export function drolerie(g, w, h) {
  const bild = vorlage(g, 'schneckenkampf');
  if (!bild) return false;
  ausschnitt ||= new Path2D(
    'M75 248L126 140Q90 150 102 117Q110 103 126 109L140 92L189 84L185 53L205 49L211 84L681 13L681 20L219 126L225 174L205 179L194 140L183 145L152 227L242 262L250 140L374 155L356 286L318 272L365 311L437 348Q468 249 523 296Q579 370 521 468Q439 519 425 407L340 361L297 472L288 514L407 556L507 757L588 805L454 808L365 607L277 686L197 725L176 697L68 801L155 847L9 847L18 813L107 669L55 647L128 561L175 455L207 369L190 313Z ' +
    'M607 261L641 247L766 305L644 138L664 123L796 289L699 120L721 111L846 289Q918 350 956 489C1116 101 1525 274 1478 580Q1464 679 1356 748L1518 847L952 838Q880 780 857 635L823 425L742 344L624 311L634 290L714 304Z ' +
    'M0 841Q203 867 417 800Q518 779 664 828L738 801L846 801L971 805L1518 832L1536 859L1536 953L1444 939L1479 869L998 837L1087 962L997 936L993 990L938 940L852 974L886 876L954 830L793 818L833 864L775 900L713 868L725 826L672 860L629 853L672 975L603 941L523 987L519 837L613 865L621 842Q503 791 383 826Q171 874 70 870L101 919L0 952Z'
  );
  const s = Math.min(w / 1536, h / 1024);
  g.save();
  g.translate((w - s * 1536) / 2, (h - s * 1024) / 2);
  g.scale(s, s);
  g.clip(ausschnitt);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bild, 0, 0);
  g.restore();
  return true;
}
