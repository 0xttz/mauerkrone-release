// Bücher der Marienburg-Kampagne: Tagebuch (aufgeschlagene Doppelseite), Nachwort und Schlussabrechnung. Beides sind Seiten des Fensters aus hud-menue.js, das Spiel ruht solange.
// Dazu nachwort(): die Schlussreden jeder Mission für die Endseite.
import { h, I, rem, txt, cls, att, z0, z1, kopf, taste, wahl, knopf } from './hud-core.js';
import { figur } from './hud-melden.js';
import { portrait } from './art/index.js';
import * as PR from '../sim/besatzung.js';
import * as KAL from '../data/preussen/kalender.js';
import { RATION } from '../data/preussen/werte.js';
import { SIEGEL, KOST, mutWort, zeileTag, namenListe, WIE } from '../data/preussen/texte.js';
import { TAGE, QUELLEN, MONDE } from '../data/preussen/tagebuch-1410.js';
import { ABRECHNUNG } from '../data/preussen/abrechnung-1410.js';

export const TASTE = 'KeyY'; // auf deutscher Tastatur das Z
const BUECHER = { 1410: TAGE };
export const tagebuchDa = w => !!(w?.opt.tagebuch && BUECHER[String(w.opt.tagebuch.ab || KAL.KAL.ab).slice(0, 4)]);
export const abrechnungDa = w => ABRECHNUNG[w?.mission?.id] || null;

// Wachssiegel: verbürgt = voll mit Kreuz, man erzählt = halb, dazuerfunden = nur der Ring. Form und Wort sagen dasselbe wie die Farbe
const SVG = {
  v: '<path fill="#647b3e" stroke="#394620" stroke-width="1.45" d="M16 2C20 2 21 4 25 6S30 12 29 17Q30 25 23 27Q16 32 10 28C4 27 1 21 3 16Q2 7 9 5Q12 2 16 2Z"/><circle cx="16" cy="16" r="10.6" fill="#43592d" stroke="#b3bf71" stroke-width="1.15"/><path d="M14 8H18L17.6 12.7 22.5 12V16L17.6 15.5 18.2 24H13.8L14.4 15.5 9.5 16V12L14.4 12.7Z" fill="#fff1c8"/>',
  e: '<circle cx="16" cy="16" r="12.4" fill="none" stroke="#6b4219" stroke-width="3.5"/><path d="M16 3.6a12.4 12.4 0 0 1 0 24.8Z" fill="#d49630" stroke="#7d4a19" stroke-width="1.3"/><circle cx="16" cy="16" r="12.4" fill="none" stroke="#e9b657" stroke-width="1.9"/><path d="M18 7Q28 11 23.5 21Q26 12 18 10Z" fill="#ffe195"/>',
  d: '<circle cx="16" cy="16" r="12.2" fill="none" stroke="#7d2c1f" stroke-width="4" stroke-dasharray="6.3 3.28"/><circle cx="16" cy="16" r="12.2" fill="none" stroke="#ed8158" stroke-width="1.8" stroke-dasharray="6.3 3.28"/>',
};
export const siegel = (s, klein) => h('span.sg.sg-' + s + (klein ? '.sg-k' : ''), { title: SIEGEL[s].d }, h('span.sg-b', { html: `<svg viewBox="0 0 32 32" aria-hidden="true">${SVG[s]}</svg>` }), h('span', SIEGEL[s].n));
const seite = (c, ...k) => h('.bk-s' + c, ...k), punkt = (l, r) => h('.bk-p', h('span', l), h('i'), h('b.zahl', r));

// ---------- Tagebuch ----------
export function tagebuch(F, tag) {
  const { H } = F, { w, game } = H, hat = PR.hatBesatzung(w), S = PR.zustand(w), jetzt = PR.heute(w), L = BUECHER[String(w.opt.tagebuch.ab || KAL.KAL.ab).slice(0, 4)], n = Math.min(L.length, jetzt.von || L.length), bis = Math.min(jetzt.i, n - 1); let i = Math.max(0, Math.min(bis, tag ?? bis));
  const links = h('.bk-in'), rechts = h('.bk-in'), leiste = h('.bk-leiste', { role: 'group', 'aria-label': 'Tage' }), zu = knopf('Zuschlagen', { cls: '.still', click: () => F.zu(), tip: () => [kopf('Zuschlagen', { taste: 'Esc' })] });
  const vor = h('button.knopf.bild.klein', { 'aria-label': 'Früherer Tag', ui: 'tagebuch:vor', click: () => geh(i - 1), tip: () => [kopf('Früherer Tag', { taste: '←' })] }, I('zurueckpfeil', 18)), nach = h('button.knopf.bild.klein.bk-nach', { 'aria-label': 'Späterer Tag', ui: 'tagebuch:nach', click: () => geh(i + 1), tip: () => [kopf('Späterer Tag', { taste: '→' })] }, I('zurueckpfeil', 18));
  const T = Array.from({ length: n }, (_, k) => { const s = KAL.stand({ ...w.opt.tagebuch, stunde: 0 }, k * (w.opt.tagebuch.tag || KAL.KAL.tag)), e = h('button' + (s.wti === 6 ? '.so' : '') + (L[k] ? '.t-' + L[k].s : ''), { 'aria-label': KAL.datumText(s), disabled: k > bis, click: () => geh(k), title: k > bis ? 'Noch nicht geschrieben' : KAL.datumText(s) }, s.t); if (s.t === 1 || !k) e.dataset.m = KAL.MON[s.m - 1]; return e; }); leiste.append(...T);
  function geh(k) { k = Math.max(0, Math.min(bis, k)); if (k !== i) game.play('page'); i = k; mal(); }
  function mal() {
    const s = KAL.stand({ ...w.opt.tagebuch, stunde: 12 }, i * (w.opt.tagebuch.tag || KAL.KAL.tag)), e = L[i], sp = KAL.speise(s), da = i === jetzt.i, x = da ? PR.tagesblatt(w) : S.tage[i], mond = MONDE[`${s.t}.${s.m}.`];
    links.replaceChildren(h('.bk-k', h('span', KAL.tagText(s)), h('span', [sp.fest?.n, mond].filter(Boolean).join(', '))), h('h2', KAL.datumText(s)), h('p.bk-t', e.t), h('.bk-q', siegel(e.s), h('span.leise', [e.q ? 'Nach: ' + [...e.q].map(q => QUELLEN[q].split(',')[0].replace(/ \(.*/, '')).join('; ') + '.' : 'Ohne Quelle, von uns geschrieben.', e.g ? ' Der genaue Tag ist nicht überliefert.' : ''].join(''))), h('p.bk-kost', sp.fast ? 'Fasttag. Kein Fleisch.' : sp.fleisch ? 'Fleischtag für die Brüder, soweit vorhanden.' : `${s.wt}. Kein Fleisch für die Brüder.`));
    const R = [h('.bk-k', h('span', da ? 'Heute bei dir' : 'Bei dir'), h('span', x ? KOST[x.ration] : ''))]; R.push(h('p.bk-t.bk-du', zeileTag(x))); if (x) R.push(h('.bk-l', punkt('Mann auf den Beinen', z0(x.mann)), x.krank > 0 && punkt('In der Firmarie', z0(x.krank)), hat && punkt('Speisen im Speicher', z0(x.vorrat)), hat && punkt('Das reicht noch für', x.tage > 98 ? 'über 98 Tage' : x.tage === 1 ? 'einen Tag' : `${x.tage} Tage`), hat && punkt('Mut der Besatzung', `${x.mut} von 100, ${mutWort(x.mut)}`)));
    const G = hat ? S.log.filter(q => q[0] === i) : []; if (G.length) R.push(h('p.bk-g', h('b', 'Mut: '), G.map(([, d, g]) => `${g} ${d > 0 ? '+' : '−'}${z1(Math.abs(d)).replace(',0', '')}`).join(', ') + '.'));
    for (const [k, t] of S.wahl || []) if (k === i) R.push(h('p.bk-g', h('b', 'Entschieden: '), t));
    if (hat && da && !w.over) { const Wa = wahl(RATION.map((r, k) => [k, r.n.replace(' Ration', ''), null, [kopf(r.n), h('p', r.d)]]), k => { game.cmd({ t: 'ration', n: k }); mal(); }, { name: 'Ration', ui: 'ration' }); Wa.stell(S.ration); const p = H.p, k = x.mann + S.krank.length, gold = knopf(`Gold austeilen: ${z0(2 * k)}`, { bild: 'gold', ui: 'tagebuch:sold', aus: p.gold < 2 * k, click: () => { game.cmd({ t: 'sold', n: 2 }); mal(); }, tip: () => [kopf('Gold austeilen'), h('p', 'Zwei Gulden für jeden. Hebt den Mut, beim zweiten Mal schon weniger.')] }), K = PR.kahnStand(w), boot = K && knopf(K.warte || /unterwegs/.test(K.why) ? 'Kahn aus Elbing' : `Kahn aus Elbing: ${z0(K.preis)}`, { bild: 'bread', ui: 'tagebuch:kahn', aus: !K.ok, click: () => { game.cmd({ t: 'kahn' }); mal(); }, tip: () => [kopf('Kahn aus Elbing'), h('p', `Der Schiffer Husmann bringt über Nacht ${K.brot} Brote über den Fluss. Jede Fahrt wird teurer.`), K.why && h('p.zu', h('b', K.why))] }); R.push(h('.bk-tun', h('.bk-r', h('span', 'In den Topf kommt'), Wa), h('.bk-r', gold, boot), K?.why && h('p.leise', K.why + '.'))); }
    rechts.replaceChildren(...R.filter(Boolean)); T.forEach((b, k) => att(b, 'aria-current', k === i ? 'date' : null)); vor.disabled = i <= 0; nach.disabled = i >= bis;
  }
  mal(); const el = h('.bk.bk-tag.hf', { 'data-tipseite': '' }, h('.bk-d', seite('.bk-li', links), seite('.bk-re', rechts)), h('.bk-f', vor, leiste, nach, zu)); el.blatt = c => { if (c === 'ArrowLeft') geh(i - 1); else if (c === 'ArrowRight') geh(i + 1); else if (c === 'Home') geh(0); else if (c === 'End') geh(bis); else if (c === TASTE) F.zu(); }; return el;
}

// ---------- Nachwort: die Schlussreden einer Mission ----------
export function nachwort(H, L) { return h('.nw', (L || []).map(r => { const F = figur(H, r.who); return h('.nw-z', h('span.bildnis.nw-b', { html: rem(portrait(F.id, r.mood || 'neutral', { size: 52, crop: 'kopf' })) }), h('p', h('b', F.n), ' ', r.txt)); })); }

// ---------- Abrechnung: Rechnungsbuch am Ende eines Kapitels ----------
export function abrechnung(F, e, reiter = 'rechnung') {
  const { H } = F, { w, game } = H, A = abrechnungDa(w), b = { ...PR.bilanz(w), win: !!e.win, flags: w.flags }, S = PR.zustand(w), out = game.setup?.mission?.outro || [], s = PR.heute(w), D = h('.bk-d'), n = game.setup?.mission?.n || '';
  const kf = (l, r) => h('.bk-k', h('span', l), h('span', r)), TOT = S.tot, ART = Object.keys(WIE).map(k => [k, TOT.filter(q => q[4] === k)]).filter(q => q[1].length);
  const SEITEN = {
    rechnung: () => [[kf(n, KAL.tagText(s)), h('h2', e.win ? 'Das Haus steht' : 'Das Haus ist verloren'), h('p.bk-t', e.win ? KAL.datumText(s) + '.' : `${KAL.datumText(s)}. ${e.why || ''}`), e.win ? nachwort(H, out) : h('p.bk-t', 'Man kann das Kapitel noch einmal beginnen. In Wirklichkeit ging das nicht.')], [kf(A.titel, ''), h('ol.bk-item', A.posten.map(f => f(b)).filter(Boolean).map(t => h('li', t))), h('p.bk-sum', A.summe(b)), h('p.leise.bk-wer', A.wer)]],
    namen: () => { const Z = ART.flatMap(([k, L]) => [h('h3', `${WIE[k].charAt(0).toUpperCase() + WIE[k].slice(1)}: ${L.length}`), h('p.bk-namen', namenListe(L).join(', ') + '.')]), halb = Math.ceil(ART.length / 2) * 2; return [[kf('Die Namen', `${TOT.length}`), ...(Z.length ? Z.slice(0, halb) : [h('p.bk-t', 'Niemand. Diese Seite bleibt leer, und das ist die beste im ganzen Buch.')])], [kf('', ''), ...Z.slice(halb), h('p.leise.bk-wer', 'Vornamen, Berufe und Orte sind aus der Zeit, die Menschen dahinter haben wir erfunden. Die wirklichen Namen hat niemand aufgeschrieben.')]]; },
    stimmt: () => { const X = A.stimmt.map(q => h('.bk-st', siegel(q.s, 1), h('p', q.t, q.q && h('span.leise', ' (' + [...q.q].map(k => QUELLEN[k].split(',')[0].replace(/ \(.*/, '')).join('; ') + ')')))), m = Math.ceil(X.length / 2) + 1; return [[kf('Was stimmt?', ''), ...X.slice(0, m)], [kf('', ''), ...X.slice(m), h('h3', 'Quellen'), h('ul.bk-quellen', A.quellen.map(q => h('li', q)))]]; },
  };
  const R = [['rechnung', 'Abrechnung'], ['namen', 'Die Namen'], ['stimmt', 'Was stimmt?']], B = R.map(([k, t]) => h('button', { role: 'tab', ui: 'abrechnung:' + k, click: () => zeig(k) }, t)); function zeig(k) { if (k !== reiter) game.play('page'); reiter = k; const [l, r] = SEITEN[k](); D.replaceChildren(seite('.bk-li', h('.bk-in.rollen', l)), seite('.bk-re', h('.bk-in.rollen', r))); B.forEach((q, i) => att(q, 'aria-selected', R[i][0] === k ? 'true' : 'false')); }
  zeig(reiter); const weiter = h('button.knopf.haupt', { 'data-erst': true, ui: 'ende:weiter', click: () => { F.ausEnde = false; F.zu(true); game.quit(); } }, e.win ? 'Weiter' : 'Zum Menü'), neu = knopf('Noch einmal', { bild: 'neustart', click: () => { F.ausEnde = false; F.zu(true); game.restart(); } });
  const el = h('.bk.bk-ende.hf', h('.reiter.bk-reiter', { role: 'tablist' }, B, h('button', { role: 'tab', 'aria-selected': 'false', ui: 'abrechnung:zahlen', click: () => F.auf('ende', e, 'zahlen') }, 'Zahlen')), D, h('.bk-f', knopf('Weiter zusehen', { cls: '.still', click: () => F.weiterschauen() }), h('.luft'), neu, weiter)); el.blatt = c => { const k = R.findIndex(q => q[0] === reiter) + (c === 'ArrowRight' ? 1 : c === 'ArrowLeft' ? -1 : 0); if (R[k]) zeig(R[k][0]); }; return el;
}
void txt; void cls; void taste;
