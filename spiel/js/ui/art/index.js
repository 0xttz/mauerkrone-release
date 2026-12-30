// Bildsprache der Oberfläche: Federzeichnungen und eingebettete Buchmalereien. Jede Funktion liefert SVG-Text (class="mk"), einsetzbar über innerHTML.
//   icon(id, { size = 24, tone, title })      Waren, Truppen, Befehle, Stimmung, Bedienung … Liste: GROUPS, Prüfung: hasIcon(id)
//       id ohne Vorsilbe = Kennung aus js/data und js/sim (wood, archer, crowd, season2, rank3 …) oder deutscher Zweitname (halten, laune3, sanduhr …)
//       Vorsilben: b: Bau  cat:/kat: Baumenü  ev: Ereignis  o: Befehl  u: Truppe  g: Ware  virt: Tugend  guild: Zunft  msg: Meldung
//                  why: Stockung  need:<ware> Ware mit rotem Kreuz  full:/nostore: Lager voll oder fehlt. Unbekanntes steht danach in LOST (icons.js)
//       tone: tinte pergament gold eisen stumm gut schlecht lasur oder '#rrggbb'. Truppen und Geräte nehmen zusätzlich { color } für die Heeresfarbe
//   iconURL(id, { size, tone })               reine Vektorfassung als CSS-Wert url("data:…") wie bei icon(id, { vektor: true })
//   portrait(id, mood = 'neutral', { size = 240, crop, color })    mood: neutral froh zornig besorgt; Format 4:5, mit crop: 'kopf' quadratisch
//       id: PORTRAITS (zehn Burgherren, beraterin herzog moench raeuberin kaufmann burgwart vater spieler spielerin unbekannt); color färbt Spielfigur und Burgwart
//   arms({ div, a, b, charge, c }, { size })  Wappenschild. CHARGES { id: Name }, DIVS [ids], DIV_NAMES { id: Name }
//   logo({ size, form })                      form: 'voll' | 'zeichen' | 'zeile'
//   thumb(id), setThumbs(…)                   Gebäudebild als CSS-Hintergrund: gerendertes Vorschaubild, sonst das Zeichen b:<id>
export { icon, iconURL, hasIcon, GROUPS } from './icons.js';
export { portrait, PORTRAITS } from './portraits.js';
export { arms, CHARGES, DIVS, DIV_NAMES } from './arms.js';
export { logo } from './logo.js';
export { thumb, setThumbs } from './thumbs.js';
