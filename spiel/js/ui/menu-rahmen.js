// Rahmen aller Unterseiten: Balken mit Titel und Wegbrett „Zurück“, untere Leiste mit Tastenhilfe, dazu der Auftragsbrief für Kampagne, Friedliche Jahre und Langen Weg.
import { nachweis } from './menu-siegel.js';
import { h, svg, wahl, zeichen, knopf, wegzeichen } from './menu-kit.js';
import { grund, brett, maserung, eisen, nagel, pergament, siegel, F } from './menu-malen.js';
import { portrait } from './art/index.js';
import { fortschritt, ich, spielzeit } from './menu-stand.js';
import { STUFEN, wer, LORDS, LVL, JAHR, LANDSCHAFT, drawMap } from './menu-daten.js';
import { bildchen } from './menu-karten.js';
import { TEAM } from '../data/teams.js';
import { gilt } from '../sim/wende.js';
import { lineButton, listenButton } from './voice-playback.js';
import { damals } from '../data/missions/wendepunkte.js';

export const balken = unten => (g, w, H) => { // geschnittener Eichenbalken mit Eisenbändern, Schatten auf die Wand
  const y0 = unten ? 10 : 0, h = H - 10, k = g.createLinearGradient(0, unten ? 0 : h, 0, unten ? 10 : H); k.addColorStop(unten ? 1 : 0, 'rgba(8,4,2,.62)'); k.addColorStop(unten ? 0 : 1, 'rgba(8,4,2,0)'); g.fillStyle = k; g.fillRect(0, unten ? 0 : h, w, 10);
  g.save(); g.beginPath(); g.rect(0, y0, w, h); g.clip(); g.translate(0, y0); maserung(g, w, h, { seed: unten ? 31 : 17, farben: ['#4a3220', '#1b110a', '#7d5a39'], dichte: 0.8, aeste: unten ? 1 : 2 }); g.fillStyle = 'rgba(255,226,172,.20)'; g.fillRect(0, 0, w, 2.5); g.fillStyle = 'rgba(8,4,2,.5)'; g.fillRect(0, h - 7, w, 7); g.fillStyle = '#120a05'; g.fillRect(0, h - 1.6, w, 1.6); g.fillRect(0, 0, w, 1); g.restore();
  for (const x of [8, w - 34]) { eisen(g, [[x, y0], [x + 26, y0], [x + 26, y0 + h], [x, y0 + h]], { seed: x }); for (const t of [0.22, 0.78]) nagel(g, x + 13, y0 + h * t, 4.6); }
};
export const zurueck = m => grund(h('button.mm-zurueck', { type: 'button', onclick: () => m.back(), 'data-ton': 'page' }, 'Zurück'), (g, w, H) => brett(g, w, H, { seed: 9, links: H * 0.42, farben: ['#80603f', F.eicheD, '#a07a50'], naegel: [[w - 15, H * 0.44, 3.4]] }), { rand: 2 });
export const taste = (t, was) => h('span', t.split(' ').map((k, i) => [i ? ' ' : null, h('kbd.taste', k)]), ' ' + was);
// Ganze Unterseite. tasten: [['↑ ↓', 'wählen'], …]
export function rahmen(m, { titel, unter, rechts, leib, tasten = [], knoepfe }) {
  const K = grund(h('.mm-kopf', zurueck(m), wegzeichen(m.seite?.id, 'mm-kopfzeichen'), h('h1', titel), unter && h('.mm-unter', unter), h('.mm-luft'), rechts), balken(false)), U = grund(h('.mm-fuss', h('.mm-tasten', tasten.map(([t, w]) => taste(t, w)), taste('Esc', 'zurück')), knoepfe), balken(true)); return h('.mm-rahmen', K, h('.mm-leib', leib), U);
}

// Wer einem im Auftrag begegnet: Köpfe der Burgherren mit Stärke und Seite
function gegenueber(mi) {
  const P = (mi.players || []).filter(p => p.lord && LORDS[p.lord]), ich = (mi.players || []).find(p => !p.ai && !p.lord) || {}; if (!P.length || (P.length === 1 && (mi.intro || []).some(t => t.who === P[0].lord))) return null;
  return h('.mm-gegenueber', P.map(p => { const l = LORDS[p.lord], freund = p.team !== undefined && p.team === (ich.team ?? 0); return h('.mm-gegner', { class: freund ? 'freund' : '', title: l.d }, h('span.bildnis', { html: portrait(p.lord, freund ? 'froh' : 'neutral', { size: 60, crop: 'kopf', color: TEAM[p.color ?? l.color]?.hex }) }), h('span', h('b', l.kurz || l.n), h('small', freund ? 'hält zu dir' : p.ai ? LVL[p.ai.lvl || 2]?.n : l.bei))); }));
}
// Kartenskizze mit Angaben zur Gegend
function gegend(mi) { const g = mi.map?.gen; if (!g || !drawMap) return null; return h('.mm-gegend', bildchen({ id: mi.id, gen: g }, { size: 256, eilig: true }), h('span', h('b', g.name || mi.n), h('small', [LANDSCHAFT[g.template]?.n, `${g.size || 128} × ${g.size || 128}`, `Beginn im ${JAHR[g.season || 0]}`].filter(Boolean).join(', ')))); }

// Zeilen mit wenn: hängen daran, was in früheren Aufträgen geschah. Das Buch der Kampagne liegt in der Ablage und wird beim Öffnen des Briefs nachgelesen; bis es da ist, gilt der letzte bekannte Stand
const BUCH = {}, nachlesen = async (g, id) => { const n = (await g.keep(id).catch(() => null))?.notiz || {}, neu = JSON.stringify(n) !== JSON.stringify(BUCH[id] || {}); BUCH[id] = n; return neu; };

// ---------- Auftragsbrief ----------
// auftrag: Mission; o: { zeile (Kapitel oder Art), offen, los(stufe), stufe, extra (Element über den Zielen) }
export function brief(m, auftrag, { zeile, offen = true, los, stufe = 2, extra, wort = 'Aufbrechen', gesperrt = 'Erst muss der vorige Auftrag erledigt sein.' }) {
  m.game?.stimme?.stopReading();
  const f = fortschritt.von(auftrag.id), I = (auftrag.intro || []).map(t => (typeof t === 'string' ? { txt: t } : t)), ziele = (auftrag.goals || []).filter(z => z.txt && !z.geheim && !z.hidden); let st = stufe;
  const absatz = (t, i, R) => { const p = t.who && wer(t.who === 'spieler' && ich.sex === 'f' ? 'spielerin' : t.who), vor = i && R[i - 1].who === t.who; return h('.mm-rede', { class: p && !vor ? '' : 'ohne' }, p && !vor && h('span.bildnis', { html: portrait(p.id, t.mood || 'neutral', { size: 74, crop: 'kopf' }), title: p.n }), h('div', lineButton(m.game?.stimme, auftrag, R, t, p?.n), p && !vor && h('b', p.n), h('p', t.txt))); };
  const reden = () => { const R = I.filter(t => gilt(t.wenn, BUCH[auftrag.buch])); return [listenButton(m.game?.stimme, R, 'Anhören', 'mm-anhoeren'), ...R.map(absatz)].filter(Boolean); }; let da = reden(); const merk = h('p.mm-briefsub.mm-damals'), merke = () => { const t = damals(auftrag.id, BUCH[auftrag.buch]); merk.hidden = !t; merk.textContent = t && `Damals: ${t}.`; }; merke(); if (auftrag.buch && m.game) nachlesen(m.game, auftrag.buch).then(neu => { if (!neu) return; merke(); if (!I.some(t => t.wenn)) return; const L = reden(); da[0].before(...L); for (const e of da) e.remove(); da = L; });
  const W = wahl(STUFEN.map(s => [s.id, s.n, s.d]), st, v => { st = v; hin.textContent = STUFEN.find(s => s.id === v).d; }, { name: 'Schwierigkeit' }), hin = h('p.mm-stufenwort', STUFEN.find(s => s.id === st).d);
  const B = h('.mm-brief', h('.unterzeile', zeile), h('h2', auftrag.n), auftrag.sub && h('p.mm-briefsub', auftrag.sub), merk, h('.mm-brieftext.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Brief' }, da, extra, gegenueber(auftrag), ziele.length > 0 && h('.mm-ziele', h('h3', ziele.length > 1 ? 'Was zu tun ist' : 'Der Auftrag'), h('ul', ziele.map(z => h('li', { class: z.opt ? 'frei' : '' }, z.txt, z.opt && h('i', ' (freiwillig)'))))), gegend(auftrag)),
    offen ? h('.mm-stufe', W, hin) : h('p.mm-gesperrt', zeichen('schloss', 1.5), gesperrt), h('.mm-brieffuss', f ? h('.mm-erledigt', h('span.mm-siegelplatz', { title: nachweis(f), role: 'img', 'aria-label': nachweis(f) }), h('span', h('b', 'Vollbracht'), h('br'), `${STUFEN.find(s => s.id === f.stufe)?.n || ''}, ${spielzeit(f.t)}`)) : h('span'), knopf(f ? 'Noch einmal' : wort, { art: 'haupt gross', aus: !offen, on: () => los(st), 'data-los': true })));
  const sp = B.querySelector('.mm-siegelplatz'); if (sp) grund(sp, (g, w, H) => siegel(g, w / 2, H / 2, Math.min(w, H) / 2 - 3, { seed: auftrag.n.length }));
  return grund(B, (g, w, H) => pergament(g, w, H, { seed: 3 + auftrag.n.length, rand: 7, falten: 2 }), { rand: 9 });
}
