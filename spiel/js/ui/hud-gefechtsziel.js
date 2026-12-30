// Nur der Einstieg ins freie Burggefecht. Die Sanduhr bleibt das einzige Ziel.
import { h, I, neu, tip, zeig } from './hud-core.js';
import { sperre, ware, warum } from './hud-info.js';
import { BLD, CATS } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { bann, friede } from '../sim/schonzeit.js';
import { verbandVon } from '../sim/verband.js';

function einstieg({ w, p, game, me }) {
  return game.setup?.kind === 'skirmish' && !game.setup.fehde && !game.setup.werkprobe && !w.mission && !p.fieldArmy &&
    !w.over && p.alive && !p.ai && p.id === me && !game.gast && !game.szene && friede(w) > 0;
}

// Der Befehl sucht nach canRecruit noch den tatsächlich verfügbaren Einwohner.
const aufgebot = (w, p) => !w.canRecruit(p, 'militia') && w.idler(p);

export function aushebungsrat(H, t, grund) {
  if (!grund || !einstieg(H) || !BLD.barracks.recruit.includes(t) || t === 'militia') return;
  const { w, p } = H, g = Object.keys(UNITS[t].kit).find(g => grund === 'Es fehlt: ' + ware(g));
  if (!g && grund !== 'Es fehlt Gold') return;
  const jetzt = aufgebot(w, p) ? `${UNITS.militia.n} für ${UNITS.militia.gold} Gold verfügbar.` : '';
  const lager = g && g !== 'horse' && !w.count(p.id, 'armoury', true) ? 'Die Rüstkammer fehlt.' : '';
  const rat = [g && warum('need:' + g).rat, lager, jetzt].filter(Boolean).join(' ');
  if (rat) return { fehlt: g ? `${ware(g)} fehlen` : grund, rat, kurz: jetzt || rat };
}

function freierWeiler(H, von) {
  const { w, p, game } = H, fog = H.karte?.fog, { nav } = w;
  // Wie bei den Lieferwegen nur fertige Gebietskarten lesen, sonst die unabhängige Bodenkarte.
  const boden = nav.dirty || nav.comp.get(p.team)?.bad !== 0;
  let ziel, beste = Infinity;
  for (const id of w.sites) {
    const b = w.bld(id);
    if (!b || b.t !== 'hamlet' || b.gone || !w.inside(b.cx, b.cz) || game.stage?.geheim?.(b)) continue;
    const i = w.idx(b.cx, b.cz);
    if (fog?.length === nav.S && !fog[i]) continue;
    if (b.pl === p.id || (b.cap > 0 && b.capBy === p.id)) return;
    if (b.pl !== -1 || b.cap > 0) continue;
    const d = Math.hypot(von.x - b.cx, von.z - b.cz);
    if (d >= beste || w.room(p.id, b.good) < 1) continue;
    if (w.near(b.cx, b.cz, 5.5).some(u => u.mil)) continue; // Dorfplatz wie in World.tickSite
    if (bann(w, p.id, b.cx, b.cz) || !nav.reach(w.idx(von.x, von.z), i, p.id, boden)) continue;
    beste = d; ziel = b;
  }
  return ziel;
}

function schritt(H) {
  const { w, p, game } = H;
  if (!einstieg(H) || game.settings?.tips === false || p.stats.sites) return;
  // Nach dem ersten Bau bleibt das Werkzeug für eine zweite Kaserne in der Hand.
  if (game.mode && (game.mode.k !== 'build' || game.mode.b !== 'barracks' || !w.count(p.id, 'barracks'))) return;
  const frei = u => u.mil && u.pl === p.id && u.hp > 0 && !u.rm && !u.under && !u.inside && !u.dock && !u.crew && !u.up &&
    !UNITS[u.u].engine && u.u !== 'hound' && u.u !== 'banner' && verbandVon(w, u)?.ph !== 'flieht';
  const feldtrupp = u => u.u !== 'lord' && frei(u);
  const wahl = game.soldiers, trupp = wahl.length ? wahl.map(id => w.unit(id)).find(frei) : w.units.find(feldtrupp);
  if (wahl.length && !trupp) return;
  if (trupp?.o?.k === 'move' && w.bld(w.occ[trupp.o.n])?.t === 'hamlet') return;
  const burg = w.bld(p.keep);
  if (!burg || burg.pl !== p.id) return;
  if (trupp) {
    if (game.mode) return;
    const b = freierWeiler(H, trupp);
    if (!b) return;
    if (!wahl.length && game.speed === 0 && game.stage) {
      // Wie in Stage.actors: Neue Leute blenden erst mit der Spielzeit ein, geladene sind gleich da.
      const frisch = u => {
        if (u.u !== 'militia') return false;
        const m = game.stage.mem?.get(u.id);
        return m ? m.sicht === 0 && !m.turm : u.id >= (game.stage.nid ?? w.nid);
      };
      if (frisch(trupp) && !w.units.some(u => feldtrupp(u) && !frisch(u))) {
        return { text: 'Zeit fortsetzen → Aufgebot wählen', rat: 'Lass die Zeit kurz laufen. Klicke dann auf das Bauernaufgebot vor der Kaserne.' };
      }
    }
    if (!wahl.length) return { text: 'Trupp zum Weiler schicken', rat: 'Wähle einen Trupp aus und klicke dann auf „Freien Weiler zeigen“.' };
    const { x, z } = game.view, rat = `Rechtsklick auf den Dorfplatz und dort bleiben. ${b.name} liefert wöchentlich ${ware(b.good)}.`;
    if (w.occ[w.idx(x, z)] === b.id) return { text: 'Rechtsklick auf den Dorfplatz', rat };
    return { ort: b, text: 'Freien Weiler zeigen', rat };
  }
  if (p.stats.recruited || p.locked?.includes('militia') || p.idle < 1 || p.gold < UNITS.militia.gold) return;
  const kaserne = w.blds.find(b => b.pl === p.id && b.t === 'barracks' && b.prog >= 1);
  if (kaserne) {
    if (!aufgebot(w, p)) return;
  } else {
    if (w.count(p.id, 'barracks', true) || sperre(w, p, 'barracks') || !w.idler(p)) return;
    if (p.mods.limit && w.units.filter(u => u.mil && u.pl === p.id).length >= p.mods.limit) return;
  }
  const [x, z] = w.door(kaserne || burg);
  if (!freierWeiler(H, { x, z })) return;
  return { text: kaserne ? `${BLD.barracks.n} → ${UNITS.militia.n}` : `${CATS.mil.n} → ${BLD.barracks.n} bauen`,
    rat: (kaserne ? 'Klicke auf die fertige Kaserne. ' : '') + `Mit einem Bauernaufgebot (${UNITS.militia.gold} Gold) kannst du schon jetzt einen freien Weiler besetzen.` };
}

// Ein Schritt unter der Frist. Beim Klick weder ein neues Ziel unterschieben noch Befehle geben.
export function gefechtsziel(H, e, q) {
  const s = schritt(H);
  if (!s && !e.schritt) return;
  if (!e.schritt) {
    e.schritt = h('span');
    e.querySelector('.zi-m').append(e.schritt);
    tip(e, () => { const r = schritt(H); return r ? [...q.txt(), h('p', r.rat)] : q.txt(); });
  }
  zeig(e.schritt, !!s);
  if (s) neu(e.schritt, s.ort || s.text, () => s.ort ? h('button.knopf.still.klein', {
    ui: 'ziel:weiler', click: () => {
      if (e.isConnected && schritt(H)?.ort === s.ort) H.game.focus(s.ort.cx, s.ort.cz);
    },
  }, I('auge', 16), s.text) : s.text);
}
