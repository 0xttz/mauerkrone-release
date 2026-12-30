// Fraktionswahl vor Gefecht und freiem Bauen: links sechs Burgen als Tafelbilder, rechts der Brief zur gewählten Partei. Die Wahl steht in ich.partei (menu-stand.js) und bleibt gespeichert.
//   open('fraktion', { nach: 'gefecht' })   nach = Seite, zu der es weitergeht; ohne nach geht es zurück, woher man kam. offen = Tafel, die vorn liegt, noch nicht gewählt
//   wappenVon(id) nameVon(id)               Schild und Name der Partei, 'frei' = eigenes Banner            bauherr(m)   kleine Tafel mit Burg und Banner für andere Seiten
import { h, svg, knopf, zeichen } from './menu-kit.js';
import { grund, pergament } from './menu-malen.js';
import { rahmen } from './menu-rahmen.js';
import { arms, icon, portrait, thumb, hasIcon } from './art/index.js';
import { ich, ichMerken } from './menu-stand.js';
import { FRAKTIONEN, FRAKTION_IDS, EIGENE, gegnerInfo, partei } from '../data/fraktionen.js';
import { TEAM } from '../data/teams.js';

const ALLE = [...FRAKTION_IDS, 'frei'], F = id => FRAKTIONEN[id] || EIGENE;
export const wappenVon = id => FRAKTIONEN[id]?.wappen || ich.arms, nameVon = id => F(id).name, burgbild = id => `assets/fraktionen/${partei(id) || 'frei'}.webp`;
const bild = (id, cls, faul) => h('img.' + cls, { src: burgbild(id), alt: '', decoding: 'async', loading: faul ? 'lazy' : 'eager', draggable: 'false', onerror: e => { e.currentTarget.style.visibility = 'hidden'; } });
const zeile = (e, farbe) => h('li', e.bau ? h('span.mm-fk-bau', { style: { background: thumb(e.bau) } }) : svg(icon(hasIcon(e.bild) ? e.bild : 'krone', { size: 44, color: farbe }), 'mm-svg mm-fk-zeichen'), h('span', h('b', e.n), h('small', e.d)));
// Für wen man baut: Bildnis, Name und Amt. Steht nur da, wenn der Brief hoch genug ist
const bauherrin = id => { const g = partei(id) && gegnerInfo(id); return h('.mm-fk-herr', h('span.bildnis', { html: portrait(g ? g.bild : ich.sex === 'f' ? 'spielerin' : 'spieler', g ? 'neutral' : 'froh', { size: 96, color: TEAM[ich.color].hex }) }), h('span', h('small', g || ich.sex !== 'f' ? 'Dein Bauherr' : 'Deine Bauherrin'), h('b', g ? g.n : ich.name), h('small', g ? g.bei : 'Das bist du selbst'))); };

export const fraktion = {
  fluechtig: true,
  mache(m, { nach, offen } = {}) {
    let wahl = offen || partei(ich.partei) || (ich.partei === undefined ? FRAKTION_IDS[0] : 'frei'); const B = h('.mm-briefplatz');
    const nehmen = () => { ichMerken({ partei: wahl }); if (nach) m.open(nach); else m.back(); }, wort = { gefecht: 'Weiter zum Gefecht', bauen: 'Weiter zum Bauen' }[nach] || 'So soll es sein';
    const K = ALLE.map(id => h('button.mm-fk', { type: 'button', role: 'radio', data: { fraktion: id }, 'aria-label': F(id).name, onclick: () => zeig(id), ondblclick: () => { zeig(id); nehmen(); }, onfocus: () => { if (m.perTaste) zeig(id); } }, bild(id, 'mm-fk-bild'), grund(h('span.mm-fk-schild', svg(arms(wappenVon(id), { size: 58 }), 'mm-svg mm-fk-wappen'), h('span', h('b', F(id).name), h('small', F(id).wo))), (g, w, H) => pergament(g, w, H, { seed: 11 + ALLE.indexOf(id) * 7, rand: 3, riss: 0.5 }), { rand: 3 })));
    const brief = id => grund(h('.mm-brief.mm-fk-brief', h('.mm-fk-kopf', svg(arms(wappenVon(id), { size: 92 })), h('div', h('.unterzeile', F(id).wo), h('h2', F(id).name))), h('p.mm-fk-satz', F(id).satz), h('.mm-brieftext.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Besonderheiten' }, h('h3', partei(id) ? 'Besonderheiten' : 'Das bringst du mit'), h('ul.mm-fk-eigen', F(id).eigen.map(e => zeile(e, TEAM[partei(id) ? F(id).farbe : ich.color].hex))), h('p.mm-fk-wahr', h('b', partei(id) ? 'Verbürgt: ' : 'Erfunden: '), F(id).wahr)), bauherrin(id),
      h('.mm-brieffuss', partei(id) ? h('span') : knopf('Wappen ändern', { art: 'still', on: () => { m.weg.push(['fraktion', { nach, offen: id }]); m.open('wappen'); } /* danach zurück hierher. Gewählt ist erst, was man unten bestätigt */ }), knopf(wort, { art: 'haupt gross', on: nehmen, 'data-los': true }))), (g, w, H) => pergament(g, w, H, { seed: 17, rand: 7, falten: 0 }), { rand: 9 });
    const zeig = id => { if (id === wahl && B.firstChild) return; wahl = id; K.forEach(k => { const an = k.dataset.fraktion === id; k.classList.toggle('an', an); k.setAttribute('aria-checked', an); k.toggleAttribute('data-erst', an); }); B.replaceChildren(brief(id)); };
    const el = rahmen(m, { titel: 'Unter welchem Banner?', unter: 'Danach richtet sich, wie du baust und wer für dich marschiert', leib: [h('.mm-fk-wand', { role: 'radiogroup', 'aria-label': 'Parteien' }, K), B], tasten: [['← → ↑ ↓', 'ansehen'], ['Eingabe', 'wählen']] }); el.classList.add('mm-fraktion'); zeig(wahl);
    return { el, fokus: () => K[ALLE.indexOf(wahl)], taste: e => { if (e.key === 'Enter' && e.target.classList?.contains('mm-fk')) { nehmen(); return true; } } };
  },
};

// Tafel „Für wen baust du?“: Burg, Schild und Name, ein Klick führt zur Wahl
export const bauherr = m => { const id = partei(ich.partei) || 'frei'; return h('button.mm-bauherr', { type: 'button', title: 'Anderes Banner wählen', onclick: () => m.open('fraktion') }, bild(id, 'mm-fk-bild'), h('span.mm-bauherr-schild', { style: { '--f': TEAM[partei(id) ? FRAKTIONEN[id].farbe : ich.color].hex } }, svg(arms(wappenVon(id), { size: 40 })), h('span', h('small', 'Du baust für'), h('b', F(id).fuer || F(id).name)), zeichen('rechts', 1.125))); };
