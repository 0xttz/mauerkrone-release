// Der Lange Weg: zwölf Burgen an einer Serpentinenstraße, von der Sängerwiese bis hinauf nach Firnegg.
import { h } from './menu-kit.js';
import { grund } from './menu-malen.js';
import { T, papier, gemerkt } from './feder.js';
import * as L from './menu-land.js';
import { mensch } from './menu-leute.js';
import { passung, schild, legeLand, gauwappen, ORTE } from './menu-tafel.js';
import { rahmen, brief } from './menu-rahmen.js';
import { stationen, legeBrief } from './menu-kampagne.js';
import { WEG } from './menu-daten.js';
import { fortschritt } from './menu-stand.js';
import { missionStarten } from './menu-partie.js';
import { RNG } from '../core/rng.js';

// Platz auf der Karte (x, y) und Ansicht der Burg. Namen, Gegner und Briefe stehen in js/data/missions/weg.js
const PLATZ = [
  [150, 752, 'lautenbruck'], // Sängerwiese
  [432, 756, 'zwieselburg'], // Zankacker
  [724, 752, 'kargenstein'], // Zollfurt
  [884, 612, 'zwieselburg'], // Brudersteg
  [612, 616, 'kohlstatt'], // Meilerholz
  [334, 612, 'labenau'], // Schwanenau
  [122, 478, 'salzau'], // Salzlände
  [404, 482, 'lotrecht'], // Amtsberg
  [692, 478, 'quaderau'], // Quaderstein
  [880, 352, 'erzwang'], // Stollenried
  [592, 356, 'lotrecht'], // Drei Schwellen
  [640, 214, 'firnegg', { gross: 1, b: 132 }], // Firnegg
];
export const STATIONEN = WEG.map((s, i) => { const [x, y, k, o] = PLATZ[Math.min(i, 11)]; return { ...s, ort: { x, y, b: 112, art: ORTE[k].art, f: ORTE[k].f, ...o, ...s.ort, n: s.ort?.n || s.map?.gen?.name || s.n } }; });

const PFAD = [[-60, 772], [60, 762], [150, 760], [300, 768], [432, 764], [580, 766], [724, 760], [880, 748], [985, 716], [972, 664], [884, 622], [748, 626], [612, 626], [470, 624], [334, 622], [170, 612], [48, 580], [44, 528], [122, 490], [260, 496], [404, 492], [550, 494], [692, 488], [850, 474], [968, 436], [958, 386], [880, 362], [740, 368], [592, 366], [430, 356], [330, 328], [352, 296], [450, 282], [560, 262], [640, 226]];
// Bild der Serpentinenstraße; bei: Station, an der der Wanderer steht; geschafft: so viele Stationen liegen hinter ihm
export const wegtafel = (g, w, h, o = {}) => gemerkt(g, w, h, 'wegtafel', JSON.stringify([o.bei, o.geschafft, o.frei, o.sicht, o.orte]), q => malewegtafel(q, w, h, o));
function malewegtafel(g, w, h, { orte, bei = 0, geschafft = 0, frei, sicht = w - 492 } = {}) {
  const { f, W, oben } = passung(w, h, frei), r = new RNG(5); papier(g, 0, 0, w, h, { seed: 14, falze: [['s', 0.25], ['s', 0.5], ['s', 0.75], ['w', 0.52]], fleck: 2 }); g.save(); g.beginPath(); g.rect(10, 10, w - 20, h - 20); g.clip(); g.scale(f, f); g.translate(0, oben); const breit = P => P.filter(p => p[0] < W + 80);
  L.windrose(g, 112, 108 - oben * 0.5, 46, { strahlen: 2400 }); L.fluss(g, [[996, 276, 1.8], [1026, 362, 5], [1016, 440, 8], [1030, 520, 10], [1050, 600, 12], [1034, 680, 14], [1060, 760, 17], [1050, 850, 20]], { seed: 3 }); L.see(g, [[482, 670], [512, 656], [566, 651], [624, 656], [650, 668], [616, 682], [552, 688], [504, 683]], { seed: 4 });
  L.pfad(g, PFAD, { w: 1.35, ab: 6 }); if (geschafft) { const o = orte[geschafft - 1], n = PFAD.findIndex(p => Math.abs(p[0] - o.x) < 3 && Math.abs(p[1] - o.y) < 16); L.pfad(g, PFAD.slice(0, n + 1), { farbe: T.zinnober, w: 2.1, ab: 6 }); }
  for (const [x, y, b] of [[26, 790, 56], [262, 788, 60], [522, 792, 54], [806, 790, 58], [560, 640, 44], [1080, 770, 90], [1330, 782, 90]]) L.feld(g, [[x, y], [x + b, y - 5], [x + b * 1.15, y + 13], [x + 8, y + 18]], { farbe: x % 3 ? T.ocker : T.laub, seed: x + 3 });
  L.streu(g, 240, 20, 300, W, 812, (x, y) => !orte.some(o => Math.abs(x - o.x) < 78 && y > o.y - 76 && y < o.y + 34) && !PFAD.some(p => Math.hypot(p[0] - x, p[1] - y) < 20) && !(x > 470 && x < 662 && y > 636 && y < 694), 8);
  // Bergreihen: sie werden nach Norden dichter, Firnegg sitzt auf dem höchsten Rücken
  const sx = Math.max(930, sicht / f - 70), Be = [], frei_ = (X, Y) => !(Math.abs(X - 640) < 104 && Y > 130) && !(X < 215 && Y < 236) && !(Math.abs(X - sx) < 100 && Y < 232) && !orte.some(o => Math.abs(X - o.x) < 88 && Y > o.y - 78 && Y < o.y + 44); for (const [k, [y, b, H]] of [[126, 128, 84], [178, 142, 100], [232, 138, 92], [276, 118, 70]].entries()) for (let x = -10 + (k % 2) * 56; x < W + 80; x += b * r.range(0.62, 0.84)) { const X = x + r.range(-10, 10), Y = y + r.range(-8, 8), q = r.range(0.82, 1.26); if (!frei_(X, Y) || k === 3 && X > 300 && X < 640) continue; Be.push([X, Y, b * q, H * q, Math.round(X * 3 + k * 17 + 500)]); } Be.push([640, 142, 190, 112, 77], [556, 158, 130, 84, 52], [728, 164, 136, 88, 58], [742, 326, 92, 46, 23], [462, 334, 84, 44, 31], [40, 336, 100, 58, 33], [980, 312, 104, 60, 37]);
  legeLand(g, { berge: Be, orte, waelder: breit([[180, 336, 60, 16], [462, 392, 44, 12], [262, 436, 62, 20], [548, 418, 50, 12], [798, 420, 48, 14], [28, 420, 30, 22], [30, 640, 22, 20, 0.6], [212, 556, 44, 16, 0.4], [492, 548, 52, 14, 0.7], [800, 548, 50, 18, 0.5], [262, 712, 56, 16, 1], [580, 718, 56, 13, 1], [846, 684, 40, 12, 1], [946, 786, 48, 18, 0.9], [1130, 400, 60, 40], [1200, 520, 110, 40, 0.3], [1440, 420, 180, 50], [1500, 620, 190, 50, 0.4], [1250, 740, 120, 34, 0.8], [1560, 770, 160, 30, 0.7], [1800, 520, 120, 90, 0.2]]), mehr: [[612, () => L.dorf(g, 474, 600, 78, { seed: 5 })], [606, () => L.muehle(g, 742, 604, 40)], [482, () => L.kloster(g, 548, 480, 74)], [700, () => L.huegel(g, 420, 716, 90, 16, { seed: 3 })], [580, () => L.huegel(g, 640, 700, 80, 14, { seed: 6 })], [440, () => L.huegel(g, 640, 402, 84, 15, { seed: 4 })], [570, () => L.huegel(g, 940, 548, 90, 16, { seed: 5 })]] });
  for (const o of orte) schild(g, o.x, o.y + (o.gross ? 24 : 19), o.n, { gross: o.gross });
  const z = orte[bei]; if (z) mensch(g, z.x + z.b * 0.66, z.y + 27, 30, { kleid: T.lasur, haube: '#6b4a2f', mit: 'stab', gang: 1 }); gauwappen(g, sx, 40 - oben * 0.5, 34); L.massstab(g, sx - 34, 150 - oben * 0.5, 68);
  g.restore(); L.rahmenleiste(g, w, h);
}
export const weg = {
  mache(m, args = {}) {
    const alle = STATIONEN, ids = alle.map(a => a.id), fertig = ids.filter(id => fortschritt.von(id)).length; let nr = Math.max(0, ids.indexOf(args.id || args.nach?.ref || fortschritt.zuletzt('weg') || fortschritt.naechste(ids))); if (args.nach?.win && ids[nr + 1]) nr++;
    const F0 = h('.mm-tafelbild'), P = h('.mm-stationen', { 'data-gruppe': true }), B = h('.mm-briefplatz'), bis = ids.findIndex(id => !fortschritt.von(id)), orte = alle.map(a => ({ ...a.ort })); grund(F0, (g, w, H) => wegtafel(g, w, H, { orte, bei: bis < 0 ? 11 : bis, geschafft: bis < 0 ? 12 : bis }));
    const st = stationen(m, F0, alle.map(a => ({ id: a.id, n: a.n, o: a.ort, art: fortschritt.von(a.id) ? 'fertig' : fortschritt.offen(ids, a.id) ? 'offen' : 'zu' })), passung, (i, f) => waehle(i, f));
    const waehle = (i, fass) => {
      nr = i; const s = alle[i]; fortschritt.zuletzt('weg', s.id); st.zeig(i);
      const blatt = brief(m, s, { zeile: `Station ${i + 1} von ${alle.length} · ${s.ort.n}`, offen: fortschritt.offen(ids, s.id), gesperrt: 'Der Weg führt erst an der vorigen Burg vorbei.', los: stufe => missionStarten(m, s, stufe) });
      // Bei mehreren Burgherren zuerst zeigen, wen man bezwingen muss. Die Bildnisse folgen darunter.
      const ziele = blatt.querySelector('.mm-ziele');
      if (ziele) blatt.querySelector('.mm-gegenueber')?.before(ziele);
      legeBrief(B, blatt); if (fass && !m.perTaste) st.S[i].focus({ preventScroll: true });
    }; waehle(nr);
    const el = rahmen(m, { titel: 'Der Lange Weg', unter: fertig ? `${fertig} von ${alle.length} Burgen ${fertig === 1 ? 'liegt' : 'liegen'} hinter dir` : 'Zwölf Burgen, zwölf Meinungen, ein Paar Stiefel', leib: [F0, P, B], tasten: [['← → ↑ ↓', 'Station wählen'], ['Eingabe', 'zum Brief']] }); P.append(...st.S); el.classList.add('mm-weg');
    return { el, fokus: () => st.S[nr], raus: st.raus, taste: e => st.taste(e, B), merkzettel: () => ({ id: ids[nr] }) };
  },
};
