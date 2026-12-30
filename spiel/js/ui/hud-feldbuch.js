// Im Feld gibt es weder Lager noch Untertanen. Zahlen und Sprungziele stammen aus der laufenden Partie.
import { h, I, txt, sty, cls, zeig, rem, knopf, kopf, fuss, zeile, pz, z0 } from './hud-core.js';
import { seiten, titel } from './hud-buch.js';
import { arms } from './art/index.js';
import { drawMap } from './mapimg.js';
import { rottenVon } from './hud-feldheer.js';
import { focusTroops } from './hud-heer.js';
import { RANG } from './hud-info.js';
import { zielstand } from './hud-melden.js';
import { measure } from '../sim/mission.js';

export const imFeld = H => !!(H.p?.fieldArmy && !H.p.keep && (['m15', 'field'].includes(H.w?.mission?.id) || !!H.w?.mission?.feld));

export function feldbuch(H) {
  const { w, p, game } = H, M = w.mission;
  const zahl = () => h('b.zahl'), staerke = zahl(), gefallen = zahl(), besiegt = zahl();
  const rotte = r => {
    const n = zahl(), leben = h('span.balken.schmal.gut', h('i')), zustand = h('span.leise');
    const finde = () => H.heer.alle().filter(r.hat);
    const e = h('button.he-z', {
      ui: 'feldbuch:' + r.k,
      tip: () => [kopf(r.n), h('p', r.d), fuss('Wählen und auf dem Feld zeigen.')],
      click: () => {
        const trupp = finde();
        if (!trupp.length) return;
        H.buch.zu();
        game.select(trupp.map(u => u.id), { einzeln: true });
        focusTroops(H, trupp);
      },
    }, r.b === 'lord' ? h('span.wapp', { html: rem(arms(p.arms || H.wappen(p), { size: 30 })) }) : I(r.b, 30),
    n, h('span.he-n', r.n), leben, zustand);
    return { e, stell(alle) {
      const leute = alle.filter(r.hat), k = leute.length;
      zeig(e, !!k);
      if (!k) return;
      const anteil = leute.reduce((s, u) => s + u.hp, 0) / leute.reduce((s, u) => s + u.mhp, 0);
      txt(n, z0(k));
      sty(leben, '--w', anteil.toFixed(3));
      cls(leben, 'gut', anteil > 0.6);
      cls(leben, 'gold', anteil <= 0.6 && anteil > 0.3);
      cls(leben, 'schlecht', anteil <= 0.3);
      txt(zustand, pz(anteil) + ' Leben');
    } };
  };
  const trupps = [...rottenVon(M),
    { k: 'banner', n: 'Bannerträger', b: 'banner', hat: u => u.u === 'banner', d: 'Die Banner stärken die Kämpfer in ihrer Nähe.' },
  ].map(rotte);
  const herr = rotte({ k: 'herr', n: RANG(p), b: 'lord', hat: u => u.u === 'lord', d: 'Bleib in Deckung. Wenn du fällst, ist die Schlacht verloren.' });

  const ziel = h('b'), stand = zahl(), hinweis = h('p.leise');
  const ki = M.karteInfo;
  const sued = ki?.suedZiel?.n || 'Lodenried';
  const mitte = ki?.mitteZiel?.n || (M.battlefield === 'plain' ? 'Höhe' : 'Furt');
  const nord = ki?.nordZiel?.n || (M.battlefield === 'plain' ? 'Wachhof' : 'Fährhof');
  const karte = (name, code) => knopf(name, { bild: 'eye', ui: 'feldbuch:' + code,
    click: () => { H.buch.zu(); H.heer.feld.taste(code); } });
  const sprung = M.feld?.orte?.length ? M.feld.orte.map(o => karte(o.n, o.code))
    : [karte(sued, 'KeyL'), karte(mitte, 'KeyB'), karte(nord, 'KeyN')];
  const el = seiten([
    titel('Unter Waffen', staerke), h('.he-l.rollen', trupps.map(r => r.e)),
    titel('Dein Banner'), herr.e,
    h('p.leise.bu-n', 'Eine Zeile anklicken, um die Truppe auszuwählen und auf dem Feld zu zeigen.'),
  ], [
    titel(game.setup?.mission?.n || 'Feldschlacht'),
    h('.au-z', h('span.siegel', I('auftrag', 24)), h('.au-m', h('.au-r', ziel, stand), hinweis)),
    titel('Blick ins Gelände'), h('.he-k', sprung),
    titel('Meldung vom Feld'), zeile('Eigene Gefallene', gefallen), zeile('Feinde besiegt', besiegt),
    h('.bu-n', knopf('Alle Aufträge', { bild: 'auftrag', click: () => H.buch.auf('auftraege') })),
  ]);
  const tick = () => {
    const alle = H.heer.alle();
    trupps.forEach(r => r.stell(alle));
    herr.stell(alle);
    txt(staerke, z0(alle.filter(u => u.u !== 'lord').length));
    txt(gefallen, z0(p.stats.lost)); txt(besiegt, z0(p.stats.killed));
    const g = M.goals.find(q => !q.done && !q.aus && !q.geheim && !q.hidden);
    txt(ziel, g?.txt || 'Alle Aufträge erfüllt');
    txt(stand, g ? zielstand(w, g).t : '');
    txt(hinweis, g?.hint || '');
  };
  return { el, tick };
}

// Freie Feldschlacht. Die Kampagne behält ihre eigene Auftragsseite mit den gesprochenen Briefen.
export function feldziele(H) {
  const { w } = H, M = w.mission, g = M.goals[0];
  const [angriff, gegner] = g.of, [schutz, eigen] = M.fail;
  // Einmal dieselbe Geländezeichnung für beide Dörfer, ohne Truppen oder verdeckte Stellungen.
  const karte = h('canvas', { width: 576, height: 576 }), skala = karte.width / w.N;
  drawMap(karte.getContext('2d'), w, { players: H.karte.farben() });
  const seite = (name, dorf, heer, unser) => {
    const dort = h('b.zahl'), stark = h('b.zahl');
    const bild = h('canvas', { width: 448, height: 126, 'aria-hidden': 'true',
      style: { width: '100%', 'border-radius': '.25rem', border: '1px solid var(--linie)' } });
    const ctx = bild.getContext('2d'), x = dorf.x * skala, z = dorf.z * skala;
    ctx.drawImage(karte, bild.width / 2 - x, bild.height / 2 - z);
    ctx.beginPath();
    ctx.arc(bild.width / 2, bild.height / 2, dorf.r * skala, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = H.farbe(dorf.pl);
    ctx.stroke();
    const sprung = knopf(name + ' zeigen', { bild: 'eye', click: () => {
      H.buch.zu();
      H.game.focus(dorf.x, dorf.z, { dist: 46 });
    } });
    const el = [
      titel(name, sprung), bild,
      h('p', unser ? 'Bring ' + dorf.n + ' Mann zum ' + name + '.' : 'Halte die Feinde vom Dorf fern. Mit ' + dorf.n + ' Mann nehmen sie es ein.'),
      zeile(unser ? 'Eigene am Ziel' : 'Feinde im Dorf', dort),
      titel(unser ? 'Dein Heer' : 'Das gegnerische Heer'), zeile('Unter Waffen', stark),
      h('p.leise', 'Unter ' + heer.n + ' Mann löst sich das Heer auf.'),
    ];
    const tick = () => {
      txt(dort, measure(w, dorf)[0] + ' / ' + dorf.n);
      txt(stark, z0(measure(w, heer)[0]));
    };
    return { el, tick };
  };
  const links = seite(g.wo.n, angriff, eigen, true), rechts = seite('Lodenried', schutz, gegner, false);
  return { el: seiten(links.el, rechts.el), tick() { links.tick(); rechts.tick(); } };
}
