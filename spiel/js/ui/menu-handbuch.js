// Handbuch: ein aufgeschlagenes Buch mit Registerlaschen, links Verzeichnis oder Suche, rechts der Artikel.
import { h, roemisch, ruhig } from './menu-kit.js';
import { grund, zitter, zug, mix, klar } from './menu-malen.js';
import { buchseite } from './menu-frieden.js';
import { rahmen } from './menu-rahmen.js';
import { initiale } from './menu-initiale.js';
import { ABTEILUNGEN, artikel, kachel, finde, suche, name } from './menu-wissen.js';

const lasche = farbe => (g, w, H) => { const P = zitter([[w, 3], [13, 3], [4, 11], [4, H - 13], [13, H - 5], [w, H - 5]], 0.8, 9, Math.round(H + w), true, 0.05); g.save(); g.translate(1, 4); zug(g, P, true); g.fillStyle = 'rgba(8,4,2,.5)'; g.fill(); g.restore(); const k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, mix(farbe, '#ffffff', 0.18)); k.addColorStop(0.4, farbe); k.addColorStop(1, mix(farbe, '#120a05', 0.34)); zug(g, P, true); g.fillStyle = k; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#150c06'; g.stroke(); g.setLineDash([4, 4]); g.lineWidth = 1; g.strokeStyle = klar('#ffe9b8', 0.5); g.beginPath(); g.moveTo(w, 9); g.lineTo(15, 9); g.lineTo(10, 14); g.lineTo(10, H - 16); g.lineTo(15, H - 11); g.lineTo(w, H - 11); g.stroke(); g.setLineDash([]); };

function buchartikel(k, auf) {
  const seite = artikel(k, auf), absatz = seite.querySelector('p.initiale'), text = absatz?.firstChild;
  // Das Verzeichnis und alle Querverweise bleiben beim Originalartikel.
  if (text?.nodeType === Node.TEXT_NODE && /^[A-ZÄÖÜ]/.test(text.data)) {
    absatz.classList.remove('initiale');
    text.splitText(1);
    text.replaceWith(initiale(text.data));
  }
  return seite;
}

export const handbuch = {
  mache(m, args = {}) {
    let offen = finde(args.id) || 'k:anfang', abt = args.abt || ABTEILUNGEN.find(a => a.gruppen.some(q => q[1].includes(offen)))?.id || 'k'; const V = [], L = h('.mm-verzeichnis.rollen', { 'data-gruppe': true }), R = h('.mm-artikelseite.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Artikel' }), F = h('input.feld', { type: 'text', placeholder: 'Suchen, etwa: Brot', 'aria-label': 'Im Handbuch suchen', spellcheck: 'false', oninput: () => zeigL(), onkeydown: e => { if (e.key === 'Enter') { const k = L.querySelector('[data-k]'); if (k) { e.preventDefault(); e.stopPropagation(); k.click(); k.focus({ focusVisible: true }); } } else if (e.key === 'Escape' && F.value) { e.preventDefault(); e.stopPropagation(); F.value = ''; zeigL(); } } });
    const mark = () => { for (const e of L.querySelectorAll('[data-k]')) e.classList.toggle('an', e.dataset.k === offen); }, auf = (k, still) => { if (!still && k !== offen) V.push([offen, abt]); offen = k; const a = buchartikel(k, auf); R.replaceChildren(a); R.scrollTop = 0; if (!ruhig()) a.animate({ opacity: [0.15, 1], transform: ['translateX(.75rem)', 'none'] }, { duration: 150, easing: 'ease-out' }); const zu = ABTEILUNGEN.find(q => q.gruppen.some(z => z[1].includes(k))); if (zu && zu.id !== abt && !F.value) { abt = zu.id; zeigL(); } mark(); L.querySelector('.an')?.scrollIntoView({ block: 'nearest' }); if (!still) m.game.play?.('page'); }; auf.fecht = t => m.open('fechtboden', { t });
    const zeile = (k, i) => h('button.mm-inhaltszeile', { type: 'button', data: { k }, onclick: () => auf(k) }, h('i', roemisch(i + 1)), h('b', name(k)), h('span'), h('small', String(i * 2 + 3)));
    const zeigL = () => { const q = F.value.trim(); for (const t of T) t.setAttribute('aria-selected', !q && t.dataset.a === abt); if (q) { const E = suche(q); L.replaceChildren(h('h3', E.length ? 'Gefunden' : 'Nichts gefunden'), E.length ? h('.mm-kacheln', E.map(k => kachel(k, auf))) : h('p', 'Der Schreiber hat gründlich gesucht. Vielleicht heißt es hier anders.')); } else { const A = ABTEILUNGEN.find(a => a.id === abt); L.replaceChildren(...A.gruppen.flatMap(([n, K]) => [h('h3', n), abt === 'k' ? h('.mm-inhalt', K.map(zeile)) : h('.mm-kacheln', { class: abt === 'l' ? 'nachbarn' : '' }, K.map(k => kachel(k, auf)))])); } L.scrollTop = 0; mark(); };
    const T = ABTEILUNGEN.map(a => grund(h('button.mm-lasche', { type: 'button', role: 'tab', data: { a: a.id }, onclick: () => { F.value = ''; abt = a.id; zeigL(); }, onfocus: () => { if (m.perTaste && abt !== a.id) { F.value = ''; abt = a.id; zeigL(); } } }, a.n), lasche(a.farbe), { rand: 2 }));
    const buch = grund(h('.mm-handbuchseiten', h('.mm-linkeseite', h('.mm-suchzeile', F), L), R), buchseite), el = rahmen(m, { titel: 'Handbuch', unter: 'Vom Halm zum Laib, vom Stein zur Mauer', leib: [h('.mm-laschen', { role: 'tablist' }, T), buch], tasten: [['← → ↑ ↓', 'blättern'], ['Eingabe', 'aufschlagen']] }); el.classList.add('mm-handbuch'); zeigL(); auf(offen, true); mark();
    return { el, fokus: () => { const e = L.querySelector('.an'); e?.scrollIntoView({ block: 'nearest' }); return e || T[0]; }, merkzettel: () => ({ id: offen, abt }), zurueck: () => { if (!V.length) return false; const [k, a] = V.pop(); abt = a; F.value = ''; zeigL(); auf(k, true); return true; }, taste: e => { if (e.key.length === 1 && /[a-zäöüß]/i.test(e.key) && e.target !== F) { F.focus(); F.value += e.key; zeigL(); return true; } } };
  },
};
