// Fechtboden, Bereich „Schaukampf“: zwei Haufen aufstellen, austragen, Urkunde lesen, hundertmal nachzaehlen, Tafel „Wer schlaegt wen“.
// Entwurf: docs/FECHTBODEN-OBERFLAECHE.md, Abschnitt 4. Der sichtbare Kampf laeuft in der Regie (js/ui/fechtboden-regie.js), die Reihen rechnet js/sim/drill-probe.js mit derselben Aufstellung.
// Seite a ist immer Blau, Seite b immer Rot, gleich welche Farbe der Spieler in seiner Partie traegt.
import { h, wahl, schalter, blaettern, knopf, ruhig, zahl, kl } from './menu-kit.js';
import { rem } from './hud-core.js';
import { icon } from './art/index.js';
import { truppenbild } from './art/aufgebot.js';
import { SCHOOLS, GRADES } from '../data/drill.js';
import { UNITS } from '../data/units.js';
import { teamHex } from '../data/teams.js';
import { Reihe, warum, gleichstand, preis, leitern, wert, LEITER } from '../sim/drill-probe.js';
import { REIHE, RANGE, truppenzeile, rangwahl, schulwahl, schulname, muster, meistersiegel, zaehler, balken, minuten, linien, strich, viele, nenn } from './fechtboden-teile.js';

const TEMPO = [[0.1, '0,1', 'Zeitlupe, ein Zehntel'], [0.25, '0,25', 'Zeitlupe, ein Viertel'], [0.5, '0,5', 'halbes Tempo'], [1, '1', 'wie im Kampf'], [2, '2', 'doppelt so schnell']];
const SEITEN = ['a', 'b'], ANDERE = { a: 'b', b: 'a' }, NAME = { a: 'Blau', b: 'Rot' }, KAEMPFER = REIHE.filter(t => SCHOOLS[t]), HUNDERT = 100, DUTZEND = 12;
const URTEIL = { // Abschnitt 13.5
  klar: 'Das war kein Kampf, das war eine Vorführung.', knapp: 'Knapper geht es nicht. Morgen geht es andersherum aus. Frag die Hundert.', sonst: 'Ehrlich gewonnen. Billig war es nicht.', patt: 'Beide liegen. Sauber gearbeitet, auf beiden Seiten, leider.', zeit: 'Sie stehen noch und sehen sich an. So gewinnt man keine Fehde, aber man verliert auch keine.',
  hielt: 'Eine Mauer ist ein gutes Argument.', nahm: 'Oben angekommen. Merk dir das für deine eigene Mauer.', immer: 'Hundertmal gefochten, fast immer dasselbe Ende. Das ist kein Glück mehr.', offen: 'Hundert Kämpfe und kein Urteil. Hier entscheidet der Tag, nicht die Truppe.', meist: 'Die Richtung ist klar, sicher ist es nicht.',
};
const { sin, cos, tan, abs, min, max, hypot, PI } = Math;
const klettert = t => !!UNITS[t].climbs || !!UNITS[t].rng, rund = g => Math.round(g / 10) * 10, pz = (v, v0) => { const q = v0 ? v / v0 * 100 : 0; return `${q > 0 && q < 1 ? 1 : Math.round(q)} %`; };
function bild(t, farbe, size) {
  const color = teamHex(farbe);
  return rem(truppenbild(t, { size, color, crop: 'kopf' }) || icon(t, { size, color }));
}
const wem = (t, n) => { const w = nenn(t, n); return n === 1 ? (/e$/.test(w) ? w + 'n' : w) : /[ns]$/.test(w) ? w : w + 'n'; }; // „9 von 12 Schwertknechten“
// Was geht nicht? Leer oder der Grund
const sperre = (t, seite, ort) => (!SCHOOLS[t] ? 'Kämpft nicht. Zum Zusehen: Übung.' : ort === 'mauer' && UNITS[t].mount ? (seite === 'a' ? 'Zu Pferd kommt keiner die Leiter hoch.' : 'Auf den Wehrgang kommt kein Pferd.') : '');
const schluessel = (a, b, ort) => [a, b].map(q => [q.t, q.s, q.gr, q.n].join('.')).join('|') + '|' + ort, reihen = new Map(), tafeln = new Map(); // gerechnet bleibt gerechnet, solange die Seite geladen ist

export const bereich = F => {
  const { R, st } = F, ab = []; let K = null, stufe = '', vorher = '', tempo = 1, E = null, V = null, L = null, teile = {}, arbeit = null, ms = 6, stellUhr = 0, losUhr = 0, endeUhr = 0, farbenAlt = null, alleTreffer = null;

  // ---------- Stand der Aufstellung ----------
  const recht = q => q && SCHOOLS[q.t] && q.s >= 0 && q.s <= 2 && GRADES[q.gr] && q.n > 0, spur = () => [st.t, st.s, st.gr].join('.');
  function lade() { // gemerkte Aufstellung, sonst: die Truppe aus der Uebung gegen ihre andere Schule
    const t = SCHOOLS[st.t] ? st.t : 'swordsman', A = { t, s: SCHOOLS[st.t] ? st.s : 1, gr: st.gr, n: 12 }; K = st.kampf; if (!recht(K?.a) || !recht(K?.b) || !['boden', 'mauer'].includes(K.ort)) K = { a: A, b: { ...A, s: A.s === 2 ? 1 : A.s === 1 ? 2 : 1 }, gleich: true, ort: 'boden', aus: spur() };
    else { K = { a: { ...K.a }, b: { ...K.b }, gleich: K.gleich !== false, ort: K.ort, aus: K.aus }; if (K.aus !== spur() && SCHOOLS[st.t]) { K.a = { ...K.a, t: st.t, s: st.s, gr: st.gr }; K.aus = spur(); } } // wer gerade noch geuebt hat, tritt als Blau an
    for (const k of SEITEN) if (sperre(K[k].t, k, K.ort)) K.ort = 'boden'; ausgleich();
  }
  const ausgleich = () => { if (K.gleich) [K.a.n, K.b.n] = gleichstand(K.a, K.b, { ort: K.ort }); }, merke = () => { st.kampf = K; F.sichern(); };
  const leiternBlau = () => (K.ort === 'mauer' && !klettert(K.a.t) ? leitern(K.a.n) : 0), kosten = k => preis(K[k]) * K[k].n + (k === 'a' ? leiternBlau() * wert(LEITER) : 0);
  // aufstellen, gebuendelt: wer den Zaehler gedrueckt haelt, stellt nicht zwanzigmal je Sekunde um
  const stelleJetzt = () => { clearTimeout(stellUhr); stellUhr = 0; paar = null; R.stell({ a: { ...K.a }, b: { ...K.b }, ort: K.ort }); }, stelle = () => { if (!stellUhr) stellUhr = setTimeout(stelleJetzt, 90); };
  const zeigBlatt = (name, inhalt, wie) => { const e = F.blatt(name, inhalt, wie); fasse(); return e; }, fasse = () => requestAnimationFrame(() => { const a = document.activeElement; if (a && a !== document.body && a.isConnected && !a.closest('[inert]') && a !== F.m.el) return; fokus()?.focus({ preventScroll: true, focusVisible: F.m.perTaste }); });

  // ---------- Blatt „aufstellung“ ----------
  function partei(k) {
    const q = K[k], summe = h('p.fb-sub'), z = zaehler(q.n, n => { q.n = n; summen(); merke(); stelle(); }, { min: 1, max: 60, name: `Zahl, ${NAME[k]}` }), schule = schulwahl(q.t, q.s, s => aendere(k, { s }), { name: `Kampfschule, ${NAME[k]}` }), rang = rangwahl(q.gr, gr => aendere(k, { gr }), { name: `Rang, ${NAME[k]}` }), zeile = truppenzeile(q.t, { klein: true, on: () => zuMuster(k) }); zeile.querySelector('.fach').innerHTML = bild(q.t, k === 'a' ? 0 : 1, 32); z.sperr(K.gleich); teile[k] = { z, summe };
    return h('.fb-partei', { class: k }, h('.unterzeile', h('i.fb-raute'), NAME[k]), zeile, schule, h('.fb-zeile', rang, z), summe);
  }
  const ortswort = () => (K.ort === 'mauer' ? 'Blau stürmt mit Leitern, Rot steht oben.' : 'Offenes Feld, beide gehen aufeinander los.');
  function aufstellung(wie = 'um') {
    teile = {}; stufe = 'auf'; const a = partei('a'), b = partei('b'), gleich = schalter(K.gleich, an => { K.gleich = an; ausgleich(); for (const k of SEITEN) { teile[k].z.setz(K[k].n); teile[k].z.sperr(an); } summen(); merke(); stelle(); F.ton('click'); }, { name: 'Gleicher Preis' }), ort = wahl([['boden', 'Boden', 'Offenes Feld'], ['mauer', 'Mauer', reiter() || 'Sturm auf die Mauer']], K.ort, setzOrt, { name: 'Ort', art: 'fb-ort' }); teile.gleichwort = h('p.fb-sub'); teile.ortswort = h('p.fb-sub', ortswort()); teile.ort = ort; ort.children[1].setAttribute('aria-disabled', !!reiter());
    teile.los = knopf('Kampf beginnen', { art: 'haupt breit', on: los, titel: 'Kampf beginnen (Leertaste)', 'data-erst': '' }); const e = zeigBlatt('aufstellung', [h('h2', 'Schaukampf'), a, b, h('.fb-partei', h('.unterzeile', 'Bedingungen'), h('.fb-bed', h('span', 'Gleicher Preis'), gleich), teile.gleichwort, h('.fb-bed', h('span', 'Ort'), ort), teile.ortswort), h('.fb-startknoepfe', teile.los, knopf('Wer schlägt wen?', { art: 'still klein', on: () => tafel('auf') }))], wie); summen(); return e;
  }
  const reiter = () => SEITEN.map(k => sperre(K[k].t, k, 'mauer')).find(Boolean) || '';
  function summen() {
    for (const k of SEITEN) if (teile[k]) { const n = K[k].n, l = k === 'a' ? leiternBlau() : 0; teile[k].summe.textContent = `${zahl(n)} Mann · ${zahl(kosten(k))} Gold${l ? ` samt ${l} Leitern` : ''}`; } if (!teile.gleichwort) return; const A = kosten('a'), B = kosten('b'), d = Math.round(A - B);
    teile.gleichwort.textContent = K.gleich ? `${zahl(K.a.n)} gegen ${zahl(K.b.n)}, je rund ${zahl(rund((A + B) / 2))} Gold` : abs(d) < 1 ? 'Beide Seiten kosten gleich viel.' : `${d > 0 ? 'Blau' : 'Rot'} gibt ${zahl(abs(d))} Gold mehr aus.`;
  }
  function aendere(k, o, wie = '') { // Truppe, Schule oder Rang einer Seite
    const neu = o.t && o.t !== K[k].t; Object.assign(K[k], o); if (neu) K[k].s = min(2, K[k].s); ausgleich(); merke(); stelle(); if (neu || wie) aufstellung(wie || 'um'); else { for (const q of SEITEN) teile[q].z.setz(K[q].n); summen(); }
  }
  function setzOrt(v) { const zu = v === 'mauer' && reiter(); if (zu) { teile.ort?.setz('boden'); F.ton('deny'); F.ansage(zu + ' Nimm Fußvolk, dann geht es an die Mauer.'); return; } K.ort = v; ausgleich(); merke(); if (teile.a) { for (const k of SEITEN) teile[k].z.setz(K[k].n); teile.ort.setz(v); teile.ortswort.textContent = ortswort(); summen(); } stelleJetzt(); R.kamera('platz'); }
  function zuMuster(k) {
    stufe = 'muster'; vorher = k; const T = k === 't', t = T ? K.a.t : K[k].t, zu = () => (T ? tafel() : aufstellung('um'));
    F.blatt('muster', muster({ t, sperre: q => sperre(q, k, T ? 'boden' : K.ort), wort: T ? 'Zurück zur Tafel' : 'Zurück zur Aufstellung', zurueck: zu, on: q => { if (T) { if (q !== K.a.t) { Object.assign(K.a, { t: q }); if (sperre(q, 'a', K.ort)) K.ort = 'boden'; ausgleich(); merke(); stelle(); } tafel(); } else aendere(k, { t: q }, 'um'); } }), 'um');
    requestAnimationFrame(() => F.el.querySelector(`.fb-blatt:not([inert]) .fb-wer[data-t="${t}"]`)?.focus({ preventScroll: true, focusVisible: F.m.perTaste }));
  }

  // ---------- Der Kampf ----------
  function los() {
    if (stufe === 'lauf') return; arbeit = null; clearTimeout(losUhr); clearTimeout(endeUhr); F.ansage(null); stelleJetzt(); stufe = 'lauf'; V = { a: [[0, 1]], b: [[0, 1]], tote: [], max: 30 }; E = null; F.blatt(null); F.el.classList.add('laeuft'); pult(); fasse();
    losUhr = setTimeout(() => { if (stufe !== 'lauf') return; R.tempo = R.soll = tempo; R.los(); F.ruf(K.ort === 'mauer' ? 'Leitern an!' : 'Fechtet!'); stand(); }, 420); // einen Atemzug stehen die Reihen, dann die Glocke
  }
  const abbruch = () => { clearTimeout(losUhr); clearTimeout(endeUhr); F.leiste(null); F.el.classList.remove('laeuft', 'haelt'); R.tempo = R.soll = 1; };
  const zurAufstellung = () => { abbruch(); stelleJetzt(); aufstellung('rein'); };
  function halten() { if (stufe !== 'lauf' || !R.laeuft) return; if (R.tempo > 0) R.halt(); else R.weiter(tempo); F.el.classList.toggle('haelt', R.tempo === 0); stand(); }
  function setzTempo(v) { tempo = v; L?.tempo.setz(v); if (stufe !== 'lauf') return; const hielt = R.tempo === 0; R.soll = v; if (!hielt) R.tempo = v; }
  const stufig = d => { const T = TEMPO.map(q => q[0]), v = T[kl(T.indexOf(tempo) + d, 0, T.length - 1)]; if (v !== tempo) setzTempo(v); };

  // ---------- Lesepult „verlauf“ ----------
  function seite(k) {
    const q = K[k], b = h('b'), w = h('small'), leben = balken(1, `schmal ${k === 'a' ? 'lasur' : 'schlecht'}`), e = h('.fb-seite', { class: k }, h('span.fb-sb', { html: bild(q.t, k === 'a' ? 0 : 1, 34) }), h('div', b, leben, w)); return { e, b, w, leben };
  }
  function pult() {
    const uhr = h('b.zahl', '0:00'), wort = h('.unterzeile', 'macht sich bereit'), halt = h('button.knopf.bild', { type: 'button', title: 'Anhalten und weiter (Leertaste)', onclick: halten }, strich('halt', 1.2)), t = blaettern(TEMPO, tempo, setzTempo, { name: 'Tempo', art: 'fb-tempo' }), kurve = verlauf(); L = { a: seite('a'), b: seite('b'), uhr, wort, halt, tempo: t, kurve, sym: '' };
    F.leiste('verlauf', [h('.fb-stand', L.a.e, h('.fb-mitte', t, h('.fb-kampfuhr', uhr, wort), h('span')), L.b.e), h('.fb-zeit', halt, h('.fb-linie.auf-hell', kurve), h('button.knopf.bild', { type: 'button', title: 'Abbrechen, zurück zur Aufstellung (Esc)', onclick: zurAufstellung }, strich('kreuz', 1.1)))]); kurve.mal(V); stand();
  }
  const tu = (e, s) => { if (e.textContent !== s) e.textContent = s; }, schlag = (t, n) => `${zahl(n)} ${UNITS[t].rng ? (n === 1 ? 'Angriff' : 'Angriffe') : n === 1 ? 'Hieb' : 'Hiebe'}`;
  function stand() {
    const S = R.lage; if (!S || !L || (stufe !== 'lauf' && stufe !== 'schluss')) return; for (const k of SEITEN) { const q = S[k], T = L[k], t = K[k].t; tu(T.b, `${q.n} von ${q.n0} ${wem(t, q.n0)}`); tu(T.w, `${schlag(t, q.hiebe)} · ${zahl(q.abwehr)} abgewehrt`); const v = q.hp / q.hp0; if (T.v !== v) { T.v = v; T.leben.setz(v); } T.e.classList.toggle('leer', !q.n); }
    tu(L.uhr, minuten(R.laeuft || S.sieger ? S.t : 0)); const haelt = R.laeuft && R.tempo === 0; tu(L.wort, S.sieger ? 'entschieden' : haelt ? 'angehalten' : R.laeuft ? 'läuft' : 'macht sich bereit'); const z = haelt ? 'spiel' : 'halt'; if (L.sym !== z) { L.sym = z; L.halt.replaceChildren(strich(z, 1.2)); L.halt.setAttribute('aria-label', haelt ? 'Weiter' : 'Anhalten'); }
  }
  function laufend(S) { // jedes Bild, solange gekaempft wird
    stand(); if (!V || !R.laeuft) return; const l = V.a[V.a.length - 1]; if (S.t - l[0] < 0.2) return; punkt(S); L?.kurve.mal(V);
  }
  const punkt = S => { for (const k of SEITEN) V[k].push([S.t, S[k].hp / S[k].hp0]); V.max = max(30, Math.ceil((S.t + 1.5) / 10) * 10); };
  function ende(S) {
    if (stufe !== 'lauf') return; stufe = 'schluss'; punkt(S); L?.kurve.mal(V); stand(); L?.halt.setAttribute('aria-disabled', 'true'); const W = { a: S.a, b: S.b, t: S.t, sieger: S.sieger }; E = { S: W, a: { ...K.a }, b: { ...K.b }, ort: K.ort, gleich: K.gleich, gold: rund((kosten('a') + kosten('b')) / 2), V }; F.ruf(titel(E)); if (R.tempo < 1) { R.soll = 1; R.tempo = 1; } // der Jubel wartet nicht auf die Zeitlupe
    endeUhr = setTimeout(() => { if (stufe !== 'schluss') return; abbruch(); urkunde('rolle'); }, 2100);
  }

  // Zwei Tuschelinien und ein Kreuz fuer jeden Gefallenen. Die Kreuze liegen als eigene Zeichen darueber, damit sie beim Strecken nicht verzerren
  const hoehe = v => `${((48 - v * 43) / 52 * 100).toFixed(2)}%`, wo = (P, t) => { for (let i = 1; i < P.length; i++) if (P[i][0] >= t) { const [a, v] = P[i - 1], [b, w] = P[i]; return v + (w - v) * (b > a ? (t - a) / (b - a) : 1); } return P[P.length - 1][1]; };
  function verlauf() {
    const bild = h('span.fb-kurven'), tote = h('span.fb-tote'), skala = h('span.fb-takte', { title: 'Ein Strich je fünf Sekunden' }), sp = { a: h('i.fb-spitze.a'), b: h('i.fb-spitze.b') }, e = h('.fb-verlauf', { role: 'img', 'aria-label': 'Verlauf: verbliebene Lebenskraft beider Seiten' }, skala, bild, tote, sp.a, sp.b);
    e.mal = P => { bild.innerHTML = linien(P, [], P.max); skala.style.setProperty('--n', P.max / 5); tote.replaceChildren(...P.tote.map(q => h('i', { class: q.seite, style: { left: `${(q.t / P.max * 100).toFixed(2)}%`, top: hoehe(wo(P[q.seite], q.t)) } }))); for (const k of SEITEN) { const [t, v] = P[k][P[k].length - 1]; sp[k].style.left = `${(t / P.max * 100).toFixed(2)}%`; sp[k].style.top = hoehe(v); } }; return e;
  }

  // ---------- Blatt „urkunde“ ----------
  const zeitUm = e => e.S.sieger !== 'a' && e.S.a.n > 0 && e.S.b.n > 0;
  const titel = e => { const s = e.S.sieger; if (e.ort === 'mauer') return s === 'a' ? 'Blau nimmt die Mauer' : s === 'b' ? 'Rot hält die Mauer' : 'Keiner hat die Mauer'; return s === 'x' ? (zeitUm(e) ? 'Beide stehen noch' : 'Beide liegen im Staub') : `${NAME[s]} behält den Platz`; };
  const urteil = e => { const s = e.S.sieger; if (s === 'x') return zeitUm(e) ? URTEIL.zeit : URTEIL.patt; const r = e.S[s].hp / e.S[s].hp0; if (e.ort === 'mauer') return s === 'a' ? URTEIL.nahm : URTEIL.hielt; return r > 0.5 ? URTEIL.klar : r < 0.15 ? URTEIL.knapp : URTEIL.sonst; };
  const haufen = q => `${viele(q.t, q.n)} (${schulname(q.t, q.s)}, ${q.n === 1 ? GRADES[q.gr].n : RANGE[q.gr]})`;
  function urkunde(wie) {
    stufe = 'urkunde'; const e = E, S = e.S, fern = UNITS[e.a.t].rng || UNITS[e.b.t].rng, Z = [['übrig', k => `${S[k].n} von ${S[k].n0}`], ['Lebenskraft', k => pz(S[k].hp, S[k].hp0)], [fern ? 'Angriffe' : 'Hiebe', k => zahl(S[k].hiebe)], ['Treffer', k => zahl(S[k].treffer)], ['abgewehrt', k => zahl(S[k].abwehr)], ['Schaden', k => zahl(S[k].schaden)]], kurve = verlauf(), gruende = h('ul.fb-warum'), wort = h('i', `„${urteil(e)}“`), siegel = h('span.fb-stempel', meistersiegel());
    const warumNeu = s => { const G = warum(e.a, e.b, { ort: e.ort, sieger: s === 'x' ? null : s }); gruende.replaceChildren(...(G.length ? G.map(g => h('li', { class: g.gut }, h('i.fb-raute'), h('span', g.t))) : [h('li', h('i.fb-raute'), h('span', 'Zwei gleiche Haufen. Den Unterschied macht der Tag.'))])); }; warumNeu(S.sieger);
    const H = hundert(e, r => { const s = r.a > r.b ? 'a' : r.b > r.a ? 'b' : 'x', o = max(r.a, r.b) / r.n; tu(wort, `„${o >= 0.8 ? URTEIL.immer : o <= 0.6 ? URTEIL.offen : URTEIL.meist}“`); if (s !== S.sieger && s !== 'x' && o > 0.6) warumNeu(s); });
    zeigBlatt('urkunde', [h('.unterzeile.fb-anlass', `Schaukampf ${e.ort === 'mauer' ? 'an der Mauer' : 'auf dem Boden'} · ${minuten(S.t)}`), h('h2', titel(e)), h('p.fb-wer2', `${haufen(e.a)} gegen ${haufen(e.b)}.${e.gleich ? ` Beide Seiten kosten rund ${zahl(e.gold)} Gold.` : ''}`), h('.fb-bilanz', Z.map(([n, f]) => [h('b.a', f('a')), h('span', n), h('b.b', f('b'))])), h('h3', 'Warum'), gruende, h('h3', 'Verlauf'), kurve, H, h('.fb-unterschrift', siegel, h('div', wort, h('b', 'Walpurgis, Fechtmeisterin'))),
      h('.fb-urknoepfe', knopf('Noch einmal', { art: 'haupt klein', on: noch, titel: 'Noch einmal (Leertaste)', 'data-erst': '' }), knopf('Umstellen', { art: 'klein', on: umstellen }), knopf('Wer schlägt wen?', { art: 'still klein', on: () => tafel('urkunde') }))], wie); kurve.mal(e.V);
    if (wie === 'rolle' && !ruhig()) { siegel.animate({ transform: ['scale(1.4)', 'scale(.94)', 'scale(1)'], opacity: [0, 1, 1] }, { duration: 170, delay: 380, easing: 'ease-in', fill: 'backwards' }); setTimeout(() => stufe === 'urkunde' && F.ton('place_wood'), 480); }
  }
  const noch = () => { stufe = ''; los(); }, umstellen = () => { arbeit = null; stelleJetzt(); aufstellung('um'); };

  // ---------- Hundertmal: Dreierbalken und Kerbholz fuellen sich, waehrend gerechnet wird ----------
  function hundert(e, fertig) {
    const k = schluessel(e.a, e.b, e.ort), kopf = h('h3', 'Hundertmal'), satz = h('p.fb-sub', 'Ein Kampf ist ein Kampf. Hundert sind ein Urteil.'), knopfE = knopf('Hundertmal austragen', { art: 'klein', on: () => (arbeit ? halt() : an()) }), zaehl = h('span.fb-sub.fb-gezaehlt'), drei = h('.fb-drei', { role: 'img' }, h('i.a'), h('i.x'), h('i.b')), kerben = h('.fb-kerben', { 'aria-hidden': 'true' }), box = h('.fb-hundert', kopf, h('.fb-hzeile', knopfE, zaehl), drei, kerben, satz); let gezeigt = -1; drei.hidden = kerben.hidden = true;
    const mal = Q => { const r = Q.stand; if (r.n === gezeigt || !r.n) return; gezeigt = r.n; drei.hidden = kerben.hidden = false; const T = [...drei.children]; ['a', 'x', 'b'].forEach((q, i) => { T[i].style.flexGrow = r[q]; T[i].hidden = !r[q]; T[i].textContent = r[q] / r.n > 0.07 ? r[q] : ''; }); drei.setAttribute('aria-label', `Blau gewinnt ${r.a}, Rot ${r.b}, unentschieden ${r.x}`); drei.title = `Blau ${r.a} · unentschieden ${r.x} · Rot ${r.b}`;
      const W = r.werte.sort((p, q) => q - p); kerben.replaceChildren(...W.map(v => h('i', { class: v > 0 ? 'a' : v < 0 ? 'b' : 'x', style: { '--l': max(0.06, abs(v) / 100).toFixed(3) } })), ...Array.from({ length: HUNDERT - W.length }, () => h('i.leer'))); const voll = r.n >= HUNDERT; tu(zaehl, voll ? '' : `${r.n} von ${HUNDERT}`);
      tu(satz, `Im Schnitt bleiben Blau ${Math.round(r.rest[0])} % Lebenskraft, Rot ${Math.round(r.rest[1])} %. Ein Kampf dauert ${Math.round(r.sek)} s.`); if (voll) { knopfE.parentNode.hidden = true; fertig(r); } };
    const halt = () => { arbeit = null; knopfE.textContent = 'Hundertmal austragen'; }, an = () => { let Q = reihen.get(k); if (!Q) { if (reihen.size > 60) reihen.clear(); reihen.set(k, Q = new Reihe(e.a, e.b, { n: HUNDERT, ort: e.ort })); } knopfE.textContent = 'Genug'; tu(zaehl, `${Q.i} von ${HUNDERT}`); arbeit = t => { const aus = Q.schritt(t); mal(Q); if (aus) { arbeit = null; F.ton('quest'); } }; };
    const war = reihen.get(k); if (war?.i) mal(war); return box;
  }

  // ---------- Blatt „tafel“: wer schlaegt wen ----------
  function tafel(von) {
    if (von) vorher = von; stufe = 'tafel'; arbeit = null; const { t, gr } = K.a, key = t + '|' + gr; let T = tafeln.get(key); if (!T) tafeln.set(key, T = {}); const zeile = truppenzeile(t, { klein: true, on: () => zuMuster('t'), sub: GRADES[gr].n }), wort = h('p.fb-sub', { role: 'status' }), F3 = {}, fuss = [0, 1, 2].map(() => h('td.zahl')); zeile.querySelector('.fach').innerHTML = bild(t, 0, 32);
    const male = (g, s) => { const b = F3[g][s], r = T[g]?.[s]; if (!r) return; b.classList.remove('offen'); b.style.setProperty('--a', r.a / DUTZEND); b.style.setProperty('--b', r.b / DUTZEND); tu(b.firstChild, String(r.a)); b.title = `${nenn(t)} (${schulname(t, s)}) gegen ${nenn(g)}: ${r.a} ${r.a === 1 ? 'Sieg' : 'Siege'}, ${r.b} ${r.b === 1 ? 'Niederlage' : 'Niederlagen'}, ${r.na} gegen ${r.nb} Mann.`; if (!ruhig() && b.isConnected) b.firstChild.animate({ opacity: [0, 1] }, { duration: 90 }); };
    const beste = g => { const r = [0, 1, 2].map(s => T[g]?.[s]); if (r.some(q => !q)) return; const v = r.map(q => q.a - q.b), m = max(...v); if (m > min(...v)) r.forEach((q, s) => F3[g][s].classList.toggle('beste', v[s] === m)); };
    const summe = () => { let n = 0; for (const g of KAEMPFER) if (T[g]?.[2]) n++; tu(wort, n < KAEMPFER.length ? `Die Schreiber zählen noch: ${n} von ${KAEMPFER.length}.` : 'Gegen jede Truppe, gleicher Preis, offenes Feld, je zwölf Kämpfe. Die Gegner sind Neulinge ohne Schule.'); fuss.forEach((e, s) => { let a = 0, m = 0; for (const g of KAEMPFER) if (T[g]?.[s]) { a += T[g][s].a; m += DUTZEND; } tu(e, m ? `${Math.round(a / m * 100)} %` : ''); }); };
    const Z = KAEMPFER.map(g => { F3[g] = [0, 1, 2].map(s => h('button.fb-feld.offen', { type: 'button', 'aria-label': `${schulname(t, s)} gegen ${nenn(g)}`, onclick: () => { K.a = { t, s, gr, n: 1 }; K.b = { t: g, s: 0, gr: 0, n: 1 }; K.gleich = true; K.ort = 'boden'; ausgleich(); merke(); stelleJetzt(); arbeit = null; if (R.blick !== 'platz') R.kamera('platz'); aufstellung('um'); } }, h('b'))); return h('tr', h('th', { scope: 'row' }, h('span', { html: bild(g, 1, 20) }), h('span', nenn(g))), F3[g].map(b => h('td', b))); });
    zeigBlatt('tafel', [zeile, wort, h('table.tabelle.fb-wsw', h('thead', h('tr', h('th', 'gegen'), [0, 1, 2].map(s => h('th', { scope: 'col' }, s ? schulname(t, s) : 'Ohne')))), h('tbody', { 'data-gruppe': '' }, Z), h('tfoot', h('tr', h('th', { title: 'Anteil der gewonnenen Kämpfe' }, 'Siege im Ganzen'), fuss))), h('.fb-fussknopf', knopf(vorher === 'urkunde' && E ? 'Zurück zur Urkunde' : 'Zur Aufstellung', { art: 'klein', on: ausTafel }))], 'um');
    for (const g of KAEMPFER) { for (const s of [0, 1, 2]) male(g, s); beste(g); } summe(); let Q = null, wer = null; // Zeile fuer Zeile, in Haeppchen
    const naechste = () => { for (const g of KAEMPFER) for (const s of [0, 1, 2]) if (!T[g]?.[s]) return [g, s]; return null; }; if (naechste()) arbeit = q => { if (!Q) { wer = naechste(); if (!wer) { arbeit = null; return; } Q = new Reihe({ t, s: wer[1], gr }, { t: wer[0], s: 0, gr: 0 }, { n: DUTZEND }); } if (!Q.schritt(q)) return; const [g, s] = wer, r = Q.stand; (T[g] ||= [])[s] = { a: r.a, b: r.b, x: r.x, na: Q.A.n, nb: Q.B.n }; Q = null; male(g, s); if (s === 2) beste(g); summe(); };
  }
  function ausTafel() { arbeit = null; if (vorher === 'urkunde' && E) urkunde('um'); else aufstellung('um'); }

  // ---------- Kamera ----------
  // Der ganze Platz: schraeg von vorn, gerade so weit weg, dass alle Lebenden ins freie Feld passen. Dadurch faehrt sie von selbst heran, wenn die Haufen aufeinander treffen
  const BLICK = { boden: { yaw: PI - 0.72, pitch: 0.36, nah: 7.5 }, mauer: { yaw: PI - 0.62, pitch: 0.3, nah: 9 } }; let ziel = null, letzt = null, eigene = false, paar = null, paarUhr = 0;
  const lebende = () => (R.gruppen ? [...R.gruppen.a, ...R.gruppen.b].filter(u => u.hp > 0) : []);
  function passe(yaw, pitch, nah) { // { x, z, y, dist } fuer alle Lebenden
    const U = lebende(); if (!U.length) return null; const f = R.frei, W = innerWidth, H = innerHeight, r = R.platz.rig, ty = tan((r.t.fov || 34) * PI / 360), tx = ty * W / H * (f ? (W - f.l - f.r) / W : 1) * 0.9, th = ty * (f ? (H - f.o - f.u) / H : 1) * 0.86, sx = sin(yaw), cz = cos(yaw), cp = cos(pitch), sp = sin(pitch), P = U.map(u => [u.x * -cz + u.z * sx, u.x * sx + u.z * cz, (u.y || 0.6) - 0.6]); let s0 = 1e9, s1 = -1e9, f0 = 1e9, f1 = -1e9; for (const [s, v] of P) { s0 = min(s0, s); s1 = max(s1, s); f0 = min(f0, v); f1 = max(f1, v); }
    let s = (s0 + s1) / 2, v = (f0 + f1) / 2, d = nah; for (let i = 0; i < 9; i++) { let l = 0, q = 0, u = 0, o = 0; for (const [a, b, y] of P) { const t = (b - v) * cp - y * sp; l = max(l, (s - a + 0.8) / tx - t); q = max(q, (a - s + 0.8) / tx - t); const e = (b - v) * sp + y * cp; o = max(o, (e + 1.1) / th - t); u = max(u, (0.5 - e) / th - t); } d = max(nah, l, q, u, o); s += (q - l) * tx * 0.45; v += (o - u) * th * 0.4 / max(0.3, sp); v = kl(v, f0, f1); }
    return { x: -s * cz + v * sx, z: s * sx + v * cz, dist: min(d, 33) };
  }
  // ein fechtendes Paar aus der Mitte des Getuemmels, bis einer von beiden liegt
  function getuemmel() {
    const G = R.gruppen; if (!G) return null; const U = lebende(); if (!U.length) return paar && { x: paar.x, z: paar.z, y: paar.y }; if (!paar || performance.now() > paarUhr || !(paar.u.hp > 0)) { let mx = 0, mz = 0; for (const u of U) { mx += u.x / U.length; mz += u.z / U.length; } let b = null, bw = 1e9; for (const u of U) { const g = u.tg ? R.world.unit(u.tg) : null, nah = g && g.hp > 0 ? hypot(g.x - u.x, g.z - u.z) : 9, w = hypot(u.x - mx, u.z - mz) + (nah < 2.4 ? 0 : 14); if (w < bw) { bw = w; b = u; } } paar = { u: b, x: b.x, z: b.z, y: 0.55 }; paarUhr = performance.now() + 3800; }
    const u = paar.u, g = u.tg ? R.world.unit(u.tg) : null, m = g && hypot(g.x - u.x, g.z - u.z) < 3 ? 0.5 : 0; paar.x = u.x + (m ? (g.x - u.x) * m : 0); paar.z = u.z + (m ? (g.z - u.z) * m : 0); paar.y = 0.55 + max(0, (u.y || 0.6) - 0.6); return { x: paar.x, z: paar.z, y: paar.y };
  }
  function kamera(id) { // nach der Regie: in diesem Bereich meint jede Einstellung das Getuemmel, nicht den leeren Uebungsplatz
    const r = R.platz?.rig; if (!r) return; eigene = false; ziel = null; paar = null; const B = BLICK[K.ort], m = K.ort === 'mauer'; if (id === 'platz') { r.follow(null); const p = passe(B.yaw, B.pitch, B.nah); if (!p) return; r.goto(p.x, p.z, { y: m ? 1.2 : 0.7, dist: p.dist, yaw: B.yaw, pitch: B.pitch, fov: 34, secs: 0.9 }); ziel = 'platz'; letzt = null; return; }
    if (id === 'verfolgen') return; const q = getuemmel(); if (!q) return; const [dist, pitch, yaw] = id === 'nah' ? [4.2, 0.2, PI - 0.5] : id === 'halb' ? [7.6, 0.3, PI - 0.62] : [6, 0.12, PI]; r.goto(q.x, q.z, { y: q.y, dist, pitch, yaw, fov: 34, secs: 0.8 }); r.follow(getuemmel);
  }
  function fahre(dt) { // nach dem Zusammenprall langsam naeher; wer selbst an der Kamera dreht, behaelt sie
    const r = R.platz?.rig; if (ziel !== 'platz' || !r || r.fahrt || eigene) return; const B = BLICK[K.ort], t = r.t; if (letzt && (abs(t.yaw - letzt.yaw) > 1e-4 || abs(t.pitch - letzt.pitch) > 1e-4 || abs(t.dist / letzt.dist - 1) > 1e-4)) { eigene = true; return; } const p = passe(t.yaw, t.pitch, B.nah); if (!p) { letzt = { yaw: t.yaw, pitch: t.pitch, dist: t.dist }; return; }
    const k = 1 - Math.exp(-dt * (stufe === 'lauf' ? (R.lage?.a.hiebe || R.lage?.b.hiebe ? 0.75 : 1.5) : stufe === 'schluss' ? 0.9 : 2.6)); t.x += (p.x - t.x) * k; t.z += (p.z - t.z) * k; t.dist *= Math.pow(p.dist / t.dist, k); letzt = { yaw: t.yaw, pitch: t.pitch, dist: t.dist };
  }

  // ---------- Rechnen nebenher: nur, wenn gerade niemand kaempft ----------
  let flott = 1; const bildlauf = dt => { fahre(dt); if (!arbeit || stufe === 'lauf' || stufe === 'schluss') return; flott = min(flott * 1.002, max(dt, 0.004)); ms = dt < flott * 1.25 ? min(9, ms + 0.1) : max(3, ms - 0.8); arbeit(ms); };
  const fokus = () => { const b = [...F.el.querySelectorAll('.fb-blatt')].find(e => !e.inert); return stufe === 'lauf' || stufe === 'schluss' ? L?.halt : b?.querySelector('[data-erst]') || b?.querySelector('button'); };
  const leer = () => { if (stufe === 'auf') los(); else if (stufe === 'lauf') halten(); else if (stufe === 'urkunde') noch(); else return stufe === 'schluss'; return true; };
  // von aussen: menu.open('fechtboden', { bereich: 'kampf', t, s, gr }) stellt Blau auf, a und b beide Seiten
  const uebernimm = q => { if (recht(q.a) && recht(q.b)) K = { a: { ...q.a }, b: { ...q.b }, gleich: q.gleich ?? true, ort: q.ort || 'boden', aus: spur() }; else if (q.t && SCHOOLS[q.t]) Object.assign(K.a, { t: q.t, s: q.s ?? (K.a.t === q.t ? K.a.s : 1), gr: q.gr ?? K.a.gr }); if (SEITEN.some(k => sperre(K[k].t, k, K.ort))) K.ort = 'boden'; ausgleich(); };

  return {
    an(a = {}) {
      lade(); if (a.t || a.a) uebernimm(a); merke(); const P = R.world.pl; farbenAlt = [P[0].color, P[1].color]; P[0].color = 0; P[1].color = 1; ab.push(R.on('stand', laufend), R.on('ende', ende), R.on('tot', q => { V?.tote.push({ seite: q.seite, t: q.t }); }), R.on('bild', bildlauf), R.on('kamera', kamera)); stelleJetzt(); aufstellung(a.erst ? 'rein' : 'um'); kamera('platz');
    },
    neu(a) { if (a.t || a.a) { uebernimm(a); merke(); if (stufe === 'lauf' || stufe === 'schluss') abbruch(); stelleJetzt(); aufstellung('um'); } },
    aus() { arbeit = null; clearTimeout(stellUhr); stellUhr = 0; clearTimeout(losUhr); clearTimeout(endeUhr); for (const f of ab) f(); ab.length = 0; merke(); F.leiste(null); F.el.classList.remove('laeuft', 'haelt'); F.ruf(''); R.platz?.rig?.follow(null); if (farbenAlt) { R.world.pl[0].color = farbenAlt[0]; R.world.pl[1].color = farbenAlt[1]; farbenAlt = null; } stufe = ''; L = V = null; },
    fokus, leer, groesse() { letzt = null; },
    zurueck() { if (stufe === 'auf' || !stufe) return false; F.ton('page'); if (stufe === 'muster') { if (vorher === 't') tafel(); else aufstellung('um'); } else if (stufe === 'tafel') ausTafel(); else if (stufe === 'urkunde') umstellen(); else zurAufstellung(); return true; },
    taste(e) {
      const c = e.code; if (e.repeat) return false; switch (c) { case 'Slash': case 'Minus': case 'NumpadSubtract': stufig(-1); return true; case 'BracketRight': case 'NumpadAdd': stufig(1); return true; case 'KeyL': setzTempo(tempo === 0.25 ? 1 : 0.25); F.ton('click'); return true; case 'KeyO': if (stufe !== 'auf') return false; setzOrt(K.ort === 'boden' ? 'mauer' : 'boden'); F.ton('click'); return true; } return false;
    },
  };
};
