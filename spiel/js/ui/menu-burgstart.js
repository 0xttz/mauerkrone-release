// Grundrisse für Freies Bauen. Das Kartenbild zeigt den ersten Ring,
// nicht die späteren Ausbaustufen aus den Beschreibungen der Burgherren.
import { GRUNDRISSE, burgplan, einzelkarte, uebernehmen } from '../burgstart.js';
import { CASTLES } from '../data/castles.js';
import { WALLS } from '../data/buildings.js';
import { bestand } from '../sim/dicht.js';
import { LORDS } from '../data/lords.js';
import { World } from '../sim/world.js';
import { generate } from '../sim/mapgen.js';
import { icon, portrait } from './art/index.js';
import { h, knopf, svg, wahl } from './menu-kit.js';
import { gefechtSetup } from './menu-partie.js';
import { drawMap } from './mapimg.js';
import { kartenbild } from './menu-karten.js';

const herren = [...new Set(GRUNDRISSE.map(id => CASTLES[id].lord))];
const plaene = herr => GRUNDRISSE.filter(id => CASTLES[id].lord === herr).sort((a, b) => CASTLES[a].size - CASTLES[b].size);

// Die Grundrisse sind maßstäblich vergleichbar. Nur sehr große Ringe brauchen mehr Rand.
function zeichne(bild, w) {
  const { sx, sz } = w.pl[0], { mauer, tore, feld } = bestand(w, 0);
  const rand = Math.max(37, sx - feld[0] + 3, sz - feld[1] + 3, feld[2] - sx + 4, feld[3] - sz + 4);
  const g = bild.getContext('2d'), mass = bild.width / (2 * rand);
  g.save();
  g.translate(bild.width / 2 - sx * mass, bild.height / 2 - sz * mass);
  drawMap(g, w, { size: w.N * mass });
  g.restore();

  const holz = w.wk.includes(WALLS.palisade.k), stein = w.wk.some(k => k === WALLS.wall.k || k === WALLS.wallLow.k);
  return [holz && stein ? 'Stein und Palisaden' : holz ? 'Palisaden' : 'Steinmauern', mauer + ' Schritt', tore.length === 1 ? '1 Tor' : tore.length + ' Tore'].join(' · ');
}

function entwurf(m, k, st, vermessen) {
  const setup = gefechtSetup(st, k, 'bauen'), vor = CASTLES[burgplan(k, st.burgstart)];
  let lord = vor?.lord || herren[0], groesse = vor?.size ?? 0, frame;
  return m.schau(zu => {
    const bild = h('canvas', { width: 574, height: 574, role: 'img' });
    const titel = h('h2', k.n), zeile = h('p', 'Der Grundriss wird eingepasst …');
    const beschriftung = h('.bs-plan', { 'aria-live': 'polite' }, titel, bild, zeile);
    const ok = knopf('Burg übernehmen', { art: 'haupt', on: () => zu(setup.burgstart) });
    const koepfe = herren.map(id => {
      const l = LORDS[id];
      return h('button', { type: 'button', title: l.n, 'data-herr': id, 'data-erst': id === lord, onclick: () => { lord = id; vorschau(); } },
        svg(portrait(l.bild || id, 'neutral', { size: 96, crop: 'kopf' })), l.kurz || l.n);
    });
    const formen = wahl([0, 1, 2].map(i => [i, '']), groesse, i => { groesse = i; vorschau(); }, { name: 'Grundriss' });
    // Die erste Vermessung ist aufwendig. Zuerst die vorhandene Karte und Bildnisse zeigen.
    const uebersicht = kartenbild(k, { eilig: true }).then(r => {
      if (r) bild.getContext('2d').drawImage(r.bild, 0, 0, bild.width, bild.height);
    });
    const sichtbar = Promise.allSettled([uebersicht, ...koepfe.map(b => b.querySelector('image')?.decode?.())])
      .then(() => new Promise(requestAnimationFrame));
    function vorschau() {
      const ids = plaene(lord), id = ids[groesse], plan = CASTLES[id];
      for (const b of koepfe) b.setAttribute('aria-pressed', b.dataset.herr === lord);
      ids.forEach((v, i) => { formen.children[i].textContent = CASTLES[v].n; });
      setup.burgstart = id;
      ok.disabled = true;
      beschriftung.setAttribute('aria-busy', 'true');
      const malen = () => {
        if (!bild.isConnected || bild.closest('[inert]')) return;
        try {
          const w = new World(vermessen(setup.map.gen), { players: setup.players, settings: setup.opt, seed: setup.opt.seed });
          uebernehmen(w, setup);
          const stand = zeichne(bild, w);
          titel.textContent = plan.n;
          zeile.textContent = k.n + ' · ' + stand;
          bild.setAttribute('aria-label', plan.n + ' auf ' + k.n + ', ' + stand);
          ok.disabled = false;
        } catch (e) {
          titel.textContent = plan.n;
          bild.getContext('2d').clearRect(0, 0, bild.width, bild.height);
          zeile.textContent = 'Dieser Grundriss ist hier nicht verfügbar. Wähle einen anderen.';
          console.warn('Burgvorschau', e);
        }
        beschriftung.removeAttribute('aria-busy');
      };
      // Bei einem Wechsel den letzten Grundriss stehen lassen, bis der nächste gezeichnet ist.
      sichtbar.then(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(malen); });
    }
    vorschau();
    return h('.pergament.urkunde.mm-burgwahl', { 'aria-label': 'Burg übernehmen' },
      beschriftung,
      h('.bs-buch', h('h2', 'Burg übernehmen'),
        h('p', 'Der erste Ring steht schon. Du baust unter deinem Banner weiter und behältst dein ganzes Startgut.'),
        h('h3', 'Entwurf von'), h('.bs-koepfe', koepfe),
        h('h3', 'Grundriss'), formen),
      h('.mm-knoepfe',
        knopf('Zurück', { on: () => zu() }),
        knopf('Ohne Mauerring', { on: () => zu('') }), ok));
  });
}

export function burgwahl(m, st) {
  let karte, land;
  const vermessen = gen => land ??= generate(gen); // In einer Kartenwahl nur einmal zeichnen.
  const text = h('span'), taste = knopf(text, { 'aria-haspopup': 'dialog', art: 'gross mm-burgstart',
    bild: svg(icon('keep', { size: 28 })),
    on: async () => {
      const id = await entwurf(m, karte, st, vermessen);
      if (id === null) return;
      st.burgstart = id;
      setz(karte);
    } });
  function setz(k) {
    if (karte !== k) land = null;
    karte = k;
    const id = burgplan(k, st.burgstart);
    if (!id) delete st.burgstart;
    taste.disabled = !einzelkarte(k);
    taste.title = taste.disabled ? 'Für Karten mit einem Bauplatz' : 'Grundriss wählen oder ohne Mauerring beginnen';
    text.textContent = id ? CASTLES[id].n + ' · ändern' : 'Burg übernehmen';
  }
  return { knopf: taste, setz };
}
