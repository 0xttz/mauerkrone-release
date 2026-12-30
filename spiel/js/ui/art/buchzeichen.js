// Kleine Buchmalereien. Pro Bogen ein lokales Bild, die Ausschnitte liegen
// im SVG. Die Koordinaten beziehen sich auf die handgemalten Originalbögen.
// Ein Clip am Bild selbst verhindert auch bei overflow:visible (Feldbuch,
// Fechtboden) das Durchscheinen des Nachbarfelds. Keine dokumentweiten IDs.
import { at, c, l, p, put, r2, turn } from './pinsel.js';
import { team } from './siegel.js';

const ort = new URL('../../../assets/buchmalerei/', import.meta.url), bilder = new Map();
function bogen(name, breite, hoehe, zeichen, x, y, truppe = false) {
  const href = new URL(name + '.webp', ort).href;
  const spalten = x.length - 1;
  zeichen.split(' ').forEach((id, i) => {
    const sx = i % spalten, sy = Math.floor(i / spalten);
    const rand = truppe ? 1.1 : 0;
    const kx = (32 - rand * 2) / (x[sx + 1] - x[sx]), ky = (32 - rand * 2) / (y[sy + 1] - y[sy]);
    const feld = { href, x: r2(rand - x[sx] * kx), y: r2(rand - y[sy] * ky), width: r2(breite * kx), height: r2(hoehe * ky) };
    bilder.set(id, { feld, truppe, blatt: name.split('/')[1] });
  });
}

// Das Blatt mit den drei Büsten ist höher als die späteren Bildfelder.
// Am unteren Rand etwas vom Gewand fortlassen, damit die Züge groß bleiben.
const wehr = (name, ids, x, y = [0, 504, 1010]) => bogen('truppen/' + name, 1536, 1024, ids, x, y, true);
bogen('truppen/herr', 1942, 809, 'lord archer spearman', [0, 608, 1260, 1942], [0, 705], true);
wehr('wehr', 'militia xbowman pikeman maceman swordsman knight', [0, 496, 1008, 1536]);
wehr('werk', 'monk ladder engineer sapper ranger javelin', [0, 502, 1007, 1536]);
wehr('frei', 'axeman firebug climber banner medic bandit', [0, 502, 1001, 1536], [0, 492, 1004]);
wehr('wild', 'poacher wolf hound catapult trebuchet ram', [0, 493, 1006, 1536], [0, 512, 1024]);
wehr('zeug', 'belfry mantlet firebolt firecart ballista mangonel', [0, 504, 1022, 1536], [0, 509, 1024]);

const reihe = [0, 418, 836, 1254];
const blatt = (name, ids, x = reihe, y = reihe) => bogen(name, 1254, 1254, ids, x, y);
blatt('waren/lager', 'wood stone iron pitch wheat flour hops ale hide', [8, 417, 818, 1232], [12, 398, 802, 1218]);
blatt('waren/speise', 'grape apple cabbage cheese meat fish bread honey wine', [8, 421, 821, 1242], [5, 429, 825, 1248]);
blatt('waren/waffen', 'bow xbow spear pike mace sword leather mail horse', [0, 418, 832, 1254], [0, 418, 830, 1254]);
blatt('waren/wert', 'wool robe wax candle venison gold honour pop homes', reihe, [0, 412, 832, 1254]);
blatt('reich/volk', 'people idle army crowd crime sick dance joust ev:wedding', [0, 410, 828, 1254], [0, 412, 827, 1254]);
blatt('reich/jahr', 'ev:fair ev:harvest ev:veterans order ev:lightning ev:beetles ev:drought ev:dead ev:geese', reihe, [0, 416, 823, 1254]);
blatt('reich/miene', 'mood0 mood1 mood2 mood3 mood4 rats food tax baum', [0, 407, 817, 1254], [0, 418, 826, 1254]);
blatt('reich/zunft', 'cat:castle cat:res cat:food cat:craft cat:town cat:court cat:mil tutorial edit', reihe, [0, 418, 817, 1254]);
blatt('reich/zeiten', 'season0 season1 season2 season3 night cloud rain snow fog', [0, 409, 831, 1254], [0, 422, 826, 1254]);
blatt('reich/handwerk', 'smiths masons bakers merchants carters bowmen brewers campaign book', reihe, [0, 415, 831, 1254]);
blatt('reich/tugend', 'milte maze triuwe staete zuht decor bath feast faith', [0, 411, 830, 1254], [0, 409, 825, 1254]);
blatt('reich/feld', 'skirmish eco sandbox trail editor team hope bonus regime', [0, 419, 826, 1254], [0, 418, 801, 1254]);
blatt('reich/wache', 'sfx amb music fire wallFell claimed horn time full', [0, 417, 827, 1254], [0, 423, 837, 1254]);
blatt('reich/gemeinde', 'want waste crown pay ev:mauerkrone claims kap:keep kap:wall kap:hamlet', [0, 417, 830, 1254], [0, 416, 829, 1254]);

const fenster = 'M.7 31.3V3.9Q.7.7 4 .7H28Q31.3.7 31.3 3.9V31.3Z';
const saum = farbe => {
  const { t, h, d } = team({ color: farbe });
  return p('M.6 27.1Q16 28.6 31.4 27.1V31.4H.6Z', t, { stroke: d, 'stroke-width': .75 }) +
    l('M1 27.5Q16 29 31 27.5', h, .8) + l('M1 30.7H31', d, .6);
};

// Nur beim ersten Abruf eines Bogens die Federzeichnung mitgeben. Bereits
// gesetzte Symbole (auch im HUD-Cache) blenden sie beim Laden gemeinsam aus.
const vorlagen = new Map();
function bereit(blatt, href) {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return true;
  if (!vorlagen.has(blatt)) {
    const bild = new Image();
    vorlagen.set(blatt, bild);
    bild.onload = () => document.documentElement.style.setProperty('--mk-vorzeichnung-' + blatt, 'none');
    bild.onerror = () => vorlagen.delete(blatt);
    bild.src = href;
  }
  return vorlagen.get(blatt)?.naturalWidth > 0;
}

const motiv = {
  engine: 'catapult', deer: 'venison', day: 'season1', clear: 'season1', storm: 'ev:lightning',
  powerOff: 'night', notree: 'baum', nogame: 'venison', noworker: 'idle', lvl3: 'sfx',
  sound: 'horn', soundOff: 'horn', forestfull: 'baum',
  lightcav: 'javelin', halberdier: 'pikeman', pavisier: 'xbowman',
};
const ausschnitt = { gold: 'M0 0H32V30H0Z', smiths: 'M0 0H32V31.5H0Z', editor: 'M0 0H32V30.8H0Z' };
const rand = { stroke: '#553321', 'stroke-width': .85 };
function einfassung(id, bild) {
  switch (id) {
    case 'notree': case 'nogame': case 'noworker':
      return put(bild, -.2, -.2, .92) + c(24, 24, 6, '#bd3b24', rand) + l('M22 22L26 26M26 22L22 26', '#fff8df', 2);
    case 'forestfull': return put(bild, 0, 1, .61) + put(bild, 12, 1, .61) + put(bild, 5, 9, .7);
    case 'sound': {
      const d = 'M25 10Q28 15 25 20M29 7Q32 15 29 23';
      return put(bild, 0, 4, .76) + l(d, '#553321', 3.6) + l(d, '#ffe2a4', 2);
    }
    case 'soundOff': return put(bild, -.5, 2, .8) + l('M20 20L29 29M29 20L20 29', '#722f18', 4.5) + l('M20 20L29 29M29 20L20 29', '#d84f2a', 2.8);
    case 'lvl3': return turn(-14, put(bild, 1.6, 1.6, .9));
    default: return bild;
  }
}

export function buchzeichen(id, o, vorzeichnung) {
  if (o.vektor || (o.tone && o.tone !== 'farbe')) return null;
  const name = motiv[id] || id, eintrag = bilder.get(name);
  if (!eintrag) return null;
  const { feld, truppe, blatt } = eintrag;
  const clip = truppe ? 'M1.1 30.9V4Q1.1 1.1 4 1.1H28Q30.9 1.1 30.9 4V30.9Z' : ausschnitt[name] || 'M0 0H32V32H0Z';
  const bild = `<image${at(feld)} class="mk-buchzeichen" preserveAspectRatio="none" style="clip-path:path('${clip}') view-box"/>`;
  const skizze = bereit(blatt, feld.href) ? '' :
    `<g style="display:var(--mk-vorzeichnung-${blatt},inline)">${vorzeichnung()}</g>`;
  if (!truppe) return skizze + einfassung(id, bild);
  return p(fenster, '#f3dbad', rand) + skizze + bild + (/^#[0-9a-f]{6}$/i.test(o.color) ? saum(o.color) : '');
}
