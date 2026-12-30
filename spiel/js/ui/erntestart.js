// Zinnwart · ein Hinweis am vorhandenen Bedienteil, unabhängig vom Auftaktfilm.
import { BLD } from '../data/buildings.js';
import { WEEK } from '../data/balance.js';
import { GOODS, LOT } from '../data/goods.js';
import { kost } from './hud-info.js';

const preis = BLD.woodcutter.cost.wood, menge = new Intl.NumberFormat('de-DE');

function holz({ w, p, bau, game }) {
  const n = w.count(p.id, 'woodcutter', true), da = p.goods.wood;
  if (n >= 2) return;
  if (da < preis) {
    if (n) return; // Auch der erste Bauplatz ist schon bezahlt. Ihn nicht zurücknehmen lassen.
    const u = bau.letzter(), b = u?.id && !u.weg && w.bld(u.id);
    if (b && b.pl === p.id && !b.burn && da + u.cost?.wood >= preis)
      return [['tool:undo'], `„${BLD[b.t].n}“ zurücknehmen bringt ${u.cost.wood} Holz. Ein Holzfäller kostet ${preis}.`];
    if (p.people) return [['top:wood'], `Deine Leute sammeln Reisig. Mit ${preis} Holz kannst du den ersten Holzfäller bauen.`];
    return;
  }
  const reserve = (n || da < 2 * preis ? 1 : 2) * preis;
  const d = game.mode?.k === 'build' && BLD[game.mode.b];
  if (d && d.id !== 'woodcutter' && da >= d.cost.wood && da - d.cost.wood < reserve) {
    const wen = n ? 'den zweiten' : reserve === preis ? 'den ersten' : 'zwei';
    return [['top:wood'], `Nach diesem Bau reicht das Holz nicht mehr für ${wen} Holzfäller. Hebe ${reserve} Holz auf.`];
  }
  if (game.mode || bau.sucht || (w.t >= 2 * WEEK && da >= 2 * preis)) return;
  const ziel = ['build:woodcutter', 'cat:res'];
  if (n) return [ziel, `Der zweite Holzfäller am Waldrand kostet noch ${preis} Holz.`];
  if (da < 2 * preis) return [ziel, 'Für den ersten Holzfäller reicht es. Bau ihn am Waldrand.'];
  return [ziel, `Hebe ${reserve} Holz für zwei Holzfäller am Waldrand auf. Lege früh Gärten an, denn wer zuzieht, isst mit.`];
}

// Nur beim ersten Rückgang nach einem Anstieg, nicht bei jeder Essensausgabe.
// Die Wochenstände (Leute in Spalte 2, Vorrat in 4) überstehen auch das Laden.
function rueckgang(hist) {
  let gestiegen = false;
  for (let i = 1; i < hist.length; i++) {
    const vorher = hist[i - 1][4], jetzt = hist[i][4];
    if (jetzt > vorher) gestiegen = true;
    if (gestiegen && jetzt < vorher) return i === hist.length - 1;
  }
  return false;
}

export function erntestart(H) {
  const { w, p, game } = H;
  if (w.over || game.settings.tips === false || game.paused || H.buch.offen || H.wahl.offen) return;
  const offen = k => w.mission.goals.some(g => g.k === k && !g.done);
  if (!p.stats.made?.wood && offen('goods')) {
    const rat = holz(H);
    if (rat) return rat;
  }
  if (!offen('food') || !rueckgang(p.hist)) return;
  // Am Wochenwechsel wird die Lieferung in last abgelegt, die Ausgabe schon in week.
  const rein = p.last.foodIn, raus = p.week.food, leute = p.hist.at(-1)[2];
  if (raus <= rein || kost(p).da >= p.hist.at(-2)[4]) return;
  const nach = rein ? `Nur ${menge.format(rein)} kamen nach.` : 'Es kam nichts nach.';
  const markt = w.handel(p.id);
  let rat = 'Lege Gärten beim Kornspeicher an.';
  if (markt !== null && p.gold >= Math.ceil(GOODS.apple.buy * LOT * (1 - markt)) && w.room(p.id, 'apple') >= LOT)
    rat = 'Am Markt kannst du Äpfel zukaufen.';
  else if (w.blds.some(b => b.pl === p.id && b.site && (b.t === 'orchard' || b.t === 'cabbage')))
    rat = 'Die neuen Gärten brauchen noch Zeit.';
  return [['top:food'], `${leute} Leute haben ${menge.format(raus)} Vorräte verbraucht. ${nach} ${rat}`];
}
