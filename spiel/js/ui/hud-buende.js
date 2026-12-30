// Banner im freien Burggefecht. Erst zwei miteinander verbündete Parteien bilden hier einen Bund.
import { h, I, rem, txt, sty, cls, att, zeig, liste, kopf, fuss, zeile, pz, z0 } from './hud-core.js';
import { figur, schonTipp } from './hud-melden.js';
import { RANG } from './hud-info.js';
import { arms } from './art/index.js';
import { FRAKTIONEN } from '../data/fraktionen.js';
import { UNITS } from '../data/units.js';
import { WEEK } from '../data/balance.js';
import { friede, schonUhr } from '../sim/schonzeit.js';

// gefechtSetup zählt ab null. Eine einzelne Partei bekommt keine Bundnummer.
const nummer = ['I', 'II', 'III', 'IV'];
const staerke = (mann, geraet) => z0(mann) + ' Kämpfer' + (geraet ? ' · ' + z0(geraet) + (geraet === 1 ? ' Gerät' : ' Geräte') : '');

// Nur die an uns zugestellte Ortsmeldung der laufenden Chronik. Der Ruf belegt keinen fortdauernden Angriff.
function hilferuf(H, q) {
  const { w, game, me } = H;
  if (!q.alive || q.id === me || !w.friend(me, q.id)) return;
  const id = 'beistand' + q.id;
  // Wie im Verlauf höchstens die letzten 120 Meldungen, hier nur diese und die vorige Woche.
  const seit = Math.max(0, (Math.floor(w.t / WEEK) - 1) * WEEK);
  for (let i = game.log.length - 1; i >= Math.max(0, game.log.length - 120); i--) {
    const m = game.log[i];
    if (m.id === id && m.pl === me && m.txt && Number.isFinite(m.t) && m.t <= w.t && m.t >= seit &&
        Number.isFinite(m.x) && Number.isFinite(m.z) && w.inside(m.x, m.z)) return m;
  }
}

function banner(H, q) {
  const { game, w } = H, ich = q.id === H.me, F = figur(H, q.id);
  const name = ich ? q.name + ' · Du' : F.n, land = FRAKTIONEN[q.partei]?.name;
  const farbe = h('span.farb', { style: { width: '.375rem', height: '2rem' } });
  const stand = h('span.leise.zahl'), burg = h('span.zahl'), not = h('b.ku-s.minus'), ruf = h('span.posten.minus', I('ort', 16), h('b'));
  const e = h('button.ku-z', {
    ui: 'heer:banner:' + q.id, style: { 'outline-offset': '-.125rem', gap: '.5rem' },
    tip: () => {
      const m = hilferuf(H, q);
      return [kopf(name), zeile('Rang', RANG(q)), land && zeile('Herrschaft', land),
        h('p.leise', 'Die Kundschafter zählen sichtbare Kämpfer und Geräte. Die Heerführung zählt nicht mit.'),
        m && h('p', m.txt), fuss(m ? 'Zum Ort des Hilferufs springen.' : 'Zur Burg springen.')];
    },
    click: () => {
      if (!e.isConnected || game.world !== w || game.gast || game.szene) return;
      const m = hilferuf(H, q);
      H.buch.zu();
      game.focus(m?.x ?? q.sx, m?.z ?? q.sz);
    },
  }, farbe, h('span.wapp', { html: rem(arms(q.arms || F.arms || H.wappen(q), { size: 30 })) }),
  h('span.ku-t', { style: { 'overflow-wrap': 'anywhere' } }, h('span.he-n', name), stand),
  h('span.ku-s', { style: { display: 'grid', 'justify-items': 'end' } }, not, ruf, burg));
  e.stell = ({ mann, geraet, vor }) => {
    const b = w.bld(q.keep), m = hilferuf(H, q);
    att(e, 'aria-description', m ? 'Zum Ort des Hilferufs springen' : 'Zur Burg springen');
    sty(farbe, 'background-color', H.farbe(q.id));
    cls(e, 'fertig', !q.alive);
    txt(stand, !q.alive ? 'Das Banner ist eingeholt.' : (land ? land + ' · ' : '') + staerke(mann, geraet));
    txt(burg, !q.alive ? 'besiegt' : b ? 'Hauptburg ' + pz(b.hp / b.mhp) : 'Hauptburg zerstört');
    zeig(not, q.alive && vor > 2);
    if (vor > 2) txt(not, z0(vor) + ' vor deiner Burg');
    zeig(ruf, !!m);
    if (m) txt(ruf.lastChild, Math.floor(w.t / WEEK) === Math.floor(m.t / WEEK) ? 'Hilferuf diese Woche' : 'Hilferuf vorige Woche');
  };
  return e;
}

export function buende(H) {
  const { w, p } = H;
  const el = h('.ku', { style: { flex: 'none' } }), zeit = h('b.zahl');
  const frist = h('span.posten.ku-s', { tip: schonTipp }, I('sanduhr', 18), zeit);
  const gruppe = () => {
    const seite = h('b'), summe = h('span.zahl'), reihen = h('div');
    const e = h('section', h('.unterzeile', { style: {
      display: 'flex', 'justify-content': 'space-between', gap: '.375rem', 'flex-wrap': 'wrap',
      padding: '.375rem .25rem', background: 'var(--mulde)', 'letter-spacing': 'normal',
    } }, seite, summe), reihen);
    e.stell = ({ kopf, titel, eigene, feind, zeilen }) => {
      att(e, 'aria-label', titel); txt(seite, titel); cls(seite, 'plus', eigene); cls(seite, 'minus', feind);
      const mehrere = kopf && zeilen.length > 1;
      txt(summe, mehrere ? staerke(zeilen.reduce((n, r) => n + r.mann, 0), zeilen.reduce((n, r) => n + r.geraet, 0)) : '');
      liste(reihen, zeilen, r => r.q.id, r => banner(H, r.q), (e, r) => e.stell(r));
    };
    return e;
  };
  function tick() {
    // Zwischen den Takten ist w.ruhig wieder falsch. Maßgeblich ist dieselbe Frist wie bei den Befehlen.
    const rest = friede(w);
    zeig(frist, rest > 0);
    if (rest) txt(zeit, 'Schonzeit · ' + schonUhr(rest));
    const gruppen = [], zeilen = [];
    for (const q of [p, ...w.pl.filter(q => q !== p && q.goods)]) {
      let g = gruppen.find(g => w.friend(g.kopf.id, q.id));
      if (!g) {
        const eigene = w.friend(p.id, q.id), feind = !rest && w.foe(p.id, q.id);
        g = { kopf: q, eigene, feind, zeilen: [] };
        gruppen.push(g);
      }
      const r = zeilen[q.id] = { q, mann: 0, geraet: 0, vor: 0, feind: g.feind };
      g.zeilen.push(r);
    }
    // Gleiche Sicht wie auf der Minikarte. Niemand in einem Stollen oder Haus wird mitgezählt.
    for (const u of w.units) {
      const r = zeilen[u.pl];
      if (!r?.q.alive || !u.mil || u.under || u.inside || u.rm || u.hp <= 0 || u.u === 'lord') continue;
      if (UNITS[u.u].engine) r.geraet++; else r.mann++;
      if (r.feind && (u.x - p.sx) ** 2 + (u.z - p.sz) ** 2 < 1600) r.vor++;
    }
    const lager = [], allein = [];
    for (const g of gruppen) {
      if (g.zeilen.length === 1 && !g.eigene) { allein.push(g.zeilen[0]); continue; }
      const nr = nummer[g.kopf.team];
      const bund = nr ? 'Bund ' + nr : 'Bund';
      g.titel = g.zeilen.length === 1 ? 'Dein Banner' : bund + ' · ' + (g.eigene ? 'Deine Seite' : g.feind ? 'Feinde' : 'Gegenseite');
      lager.push(g);
    }
    if (allein.length) {
      const feind = allein.every(r => r.feind);
      lager.push({ titel: feind ? 'Gegner ohne Bund' : 'Ohne Bund', zeilen: allein, feind });
    }
    liste(el, lager, g => g.kopf?.id ?? 'allein', gruppe, (e, g) => e.stell(g));
  }
  return { el, frist, tick };
}
