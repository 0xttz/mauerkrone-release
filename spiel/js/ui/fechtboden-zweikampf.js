// Fechtboden, Bereich „Selbst fechten“: ein Fechter, ein Gegner, drei Gaenge. Entwurf: docs/FECHTBODEN-OBERFLAECHE.md, Abschnitt 5.
// Regeln und Gegner: js/sim/drill-duell.js · Bild, Ton und Kamera: fechtboden-duell.js · Worte der Meisterin: js/data/drill-texte.js. Hier stehen Bedienung, Ablauf und Anzeige.
// Zustaende: wahl (Blatt forderung) → kampf (Lesepult zweikampf) ⇄ pause → ausgang. Dazu die Lehrstuecke und die erste Fechtstunde.
import { h, knopf, wahl, lesen, merken, ruhig, kl, zeichen } from './menu-kit.js';
import { grund, siegel } from './menu-malen.js';
import { ic, taste as kappe } from './hud-core.js';
import { UNITS } from '../data/units.js';
import { SCHOOLS } from '../data/drill.js';
import { spruch, zuruf, ausgang as ausspruch } from '../data/drill-texte.js';
import { Duell, DUELL, DUELLANTEN, STUFEN, GANG, LEHRSTUECKE, Automat, Geduld, werte, wertung, gesamt, eigenart, meisterstueck, aussicht } from '../sim/drill-duell.js';
import { Duellbuehne } from './fechtboden-duell.js';
import { REIHE, truppenzeile, rangwahl, schulwahl, schulname, muster, tusche, strich, nenn, minuten, meistersiegel } from './fechtboden-teile.js';

const STUNDE = 'mk.fechtboden.stunde', { max, min, round } = Math, FECHTER = REIHE.filter(t => DUELLANTEN.includes(t)), ZAHLWORT = ['Erster', 'Zweiter', 'Dritter'];
const SPERRE = { knight: 'Steigt für niemanden vom Pferd. Zum Zusehen: Übung.', medic: 'Näht lieber zu, was andere aufmachen. Zum Zusehen: Übung.' }, sperre = t => (DUELLANTEN.includes(t) ? '' : SPERRE[t] || 'Hat zu tun und ficht nicht. Zum Zusehen: Übung.');
// Griffe: Kennung, Tasten, Name, ein Satz fuer die Regeln
const GRIFFE = [
  ['hieb', ['KeyH'], 'Hieb', 'Kurz drücken. Gehalten wird er wuchtig.'], ['wucht', ['KeyJ'], 'Wuchthieb', 'Holt von selbst weit aus. Bricht müde Deckung.'], ['abwehr', ['Space', 'KeyB'], 'Abwehr', 'Halten deckt. Genau im Aufprall gedrückt, taumelt er.'],
  ['zurueck', ['KeyA', 'ArrowLeft'], 'Zurück', 'Aus dem Hieb heraus. Spät ist besser als früh.'], ['vor', ['KeyD', 'ArrowRight'], 'Vor', 'Heran an den Mann.'], ['meister', ['KeyM'], 'Meisterstück', 'Erst bei voller Kampflust. Treffer und Abwehr füllen sie.'],
], TASTE = Object.fromEntries(GRIFFE.flatMap(([id, L]) => L.map(c => [c, id])));
const RUF = { los: 5, meister: 5, versatz: 5, doppelt: 4, bruch: 4, atem: 4, atemEr: 4, bereit: 4, spaet: 4, frueh: 3, sass: 3, versetzt: 3, leer: 3, fern: 2, finte: 2, rand: 2, treffer: 1, abwehr: 1, kassiert: 1, bei: 0 }; // wie dringend ein Zuruf ist; 0 bleibt ungesagt
const kbd = c => h('kbd.taste', kappe(c)), raute = f => h('i.fb-zk-raute', { class: f });

export const bereich = F => {
  const { R, st, m } = F, d0 = st.duell || {}, gut = (o, t) => ({ t: DUELLANTEN.includes(o?.t) ? o.t : t, s: kl(o?.s | 0, 0, 2), gr: kl(o?.gr ?? 1, 0, 3) });
  const W = st.duell = { ich: gut({ t: st.t, s: st.s, gr: st.gr }, 'swordsman'), er: gut(d0.er, 'maceman'), stufe: STUFEN[d0.stufe] ? d0.stufe : 'lehrling', lehr: Array.isArray(d0.lehr) ? d0.lehr : [], best: d0.best || {} };
  let B = null, zustand = 'wahl', K = null, D = null, teile = {}, seite = null, L0 = null, A = null, n = (Date.now() / 1000) | 0;

  // ---------- Blatt „forderung“: wer gegen wen ----------
  const stelle = () => { F.zeig({ t: W.ich.t, s: W.ich.s, gr: W.ich.gr, nam: '' }); B.paar(W.ich, W.er); };
  const partei = (k, name) => {
    const q = W[k], setz = o => { const neu = o.t && o.t !== q.t; if (neu) o.s = min(q.s, SCHOOLS[o.t] ? 2 : 0); Object.assign(q, o); stelle(); if (neu) forderung(''); else rat(); }, T = teile[k] = { rang: rangwahl(q.gr, gr => setz({ gr }), { name: `Rang, ${name}` }), schule: schulwahl(q.t, q.s, s => setz({ s }), { name: `Kampfschule, ${name}` }), setz };
    return h('.fb-zk-partei', h('.fb-zk-kopf', raute(k), h('span.unterzeile', name), T.rang), truppenzeile(q.t, { klein: true, on: () => zuMuster(k) }), T.schule);
  };
  const ratplatz = h('.fb-zk-rat'), rat = () => { const e = eigenart(W.er.t, W.er.s), a = aussicht(W.ich, W.er), g = v => max(1, round(v * GANG.leben)); ratplatz.replaceChildren(h('span.fb-zk-bild', tusche(W.er.t, W.er.s, 'guard', 0.25, { w: 58, h: 71, blick: 'links', farbe: gegner() })), h('div', h('p', e.d), h('p.fb-zk-tipp', h('b', 'Walpurgis: '), e.rat)), h('p.fb-sub', `Je Gang brauchst du rund ${g(a.ich)} Treffer, er ${g(a.er)}.`)); };
  const stufenwort = h('p.fb-sub'), stufe = () => { stufenwort.textContent = STUFEN[W.stufe].d; }, gegner = () => (F.farbe === 1 ? 0 : 1);
  const regeln = () => h('.fb-zk-regeln', h('span.unterzeile', 'So wird gefochten'), h('ul', GRIFFE.map(([, T, name, d]) => h('li', kbd(T[0]), h('span', h('b', name), ' ', d)))));
  function forderung(wie = 'um') {
    zustand = 'wahl'; seite = null; K = D = null; F.el.classList.remove('laeuft', 'haelt'); stufe(); rat(); const offen = LEHRSTUECKE.filter(q => W.lehr.includes(q.id)).length;
    F.blatt('forderung', [h('h2.fb-zk-titel', 'Selbst fechten'), partei('ich', 'Du'), partei('er', 'Dein Gegner'), h('.fb-zk-haerte', h('span.unterzeile', 'Härte'), wahl([['lehrling', 'Lehrling'], ['geselle', 'Geselle'], ['walpurgis', 'Walpurgis']].map(q => [...q, STUFEN[q[0]].d]), W.stufe, s => { W.stufe = s; stufe(); F.sichern(); }, { name: 'Härte' })), stufenwort, ratplatz, A = h('button.knopf.haupt.breit', { type: 'button', 'data-erst': '', title: 'Drei Gänge, zwei gewinnen (Leertaste)', onclick: () => antreten() }, 'Antreten'),
      h('.fb-zk-neben', knopf(`Lehrstücke (${offen} von ${LEHRSTUECKE.length})`, { art: 'still klein', ton: 'page', on: () => lehrstuecke() }), knopf('Fechtstunde', { art: 'still klein', titel: 'Abwehren, zurückschlagen, Atem holen: in einer Minute', on: () => fechtstunde(false) })), regeln()], wie);
  }
  function zuMuster(k) { seite = k; F.blatt('muster', muster({ t: W[k].t, wort: 'Zurück zur Aufstellung', sperre, on: t => { if (t !== W[k].t) { Object.assign(W[k], { t }); stelle(); } forderung('um'); }, zurueck: () => forderung('um') }), 'um'); requestAnimationFrame(() => F.el.querySelector(`.fb-blatt:not([inert]) .fb-wer[data-t="${W[k].t}"]`)?.focus({ preventScroll: true, focusVisible: m.perTaste })); }

  // ---------- Lehrstuecke ----------
  const haken = an => h('span.fb-zk-haken', { class: an ? 'an' : '' }, an ? zeichen('haken', 0.9) : null);
  function lehrstuecke(wie = 'um') {
    zustand = 'wahl'; seite = 'lehr'; K = D = null; F.el.classList.remove('laeuft', 'haelt'); F.blatt('lehrstuecke', [h('h2.fb-zk-titel', 'Lehrstücke'), h('p.fb-sub', 'Zwölf Aufgaben, je ein Kampf. Truppe und Gegner stelle ich.'), h('.fb-zk-lehren', { 'data-gruppe': '' }, LEHRSTUECKE.map(q => h('button.fb-zk-lehre', { type: 'button', title: q.rat, 'data-ton': 'page', 'data-id': q.id, onclick: () => lehrstueck(q) }, haken(W.lehr.includes(q.id)), h('span', h('b', q.n), h('small', q.d))))), h('.fb-fussknopf', knopf('Zurück zur Aufstellung', { art: 'still klein', ton: 'page', on: () => { stelle(); forderung('um'); } }))], wie);
  }
  function lehrstueck(q) {
    zustand = 'wahl'; seite = 'stueck'; const ich = { ...q.ich, gr: q.id === 'meister' ? 3 : 1 }, er = { ...q.er, gr: 1 }; B.paar(ich, er); const zeile = (k, n0, o) => h('.fb-zk-wer', raute(k), h('span.fb-zk-wb', { html: ic(o.t, 28) }), h('span', h('b', nenn(o.t)), h('small', `${n0}, ${schulname(o.t, o.s)}`)));
    F.blatt('lehrstuecke', [h('.unterzeile', `Lehrstück ${LEHRSTUECKE.indexOf(q) + 1} von ${LEHRSTUECKE.length}`), h('h2.fb-zk-titel', q.n), h('p.fb-zk-auftrag', q.d), zeile('ich', 'du', ich), zeile('er', STUFEN[q.stufe].n, er), h('.fb-zk-spruch', meistersiegel(), h('p', `„${q.rat}“`)), A = h('button.knopf.haupt.breit', { type: 'button', 'data-erst': '', onclick: () => beginne({ ich, er, stufe: q.stufe, lehr: q }) }, 'Antreten'), h('.fb-fussknopf', knopf('Zurück zu den Lehrstücken', { art: 'still klein', ton: 'page', on: () => lehrstuecke() }))], 'um'); requestAnimationFrame(() => A.focus({ preventScroll: true, focusVisible: m.perTaste }));
  }

  // ---------- Lesepult „zweikampf“: aendert nur, was sich geaendert hat ----------
  const alt = new Map(), schreib = (e, k, v) => { const q = alt.get(e) || alt.set(e, {}).get(e); if (q[k] === v) return false; q[k] = v; return true; }, text = (e, v) => { if (schreib(e, 'text', v)) e.textContent = v; }, an = (e, c, v) => { if (schreib(e, c, !!v)) e.classList.toggle(c, !!v); };
  const anzeige = (k, name, wer) => { const zahl = h('b.zahl'), hp = h('span.balken.fb-zk-hp', { title: 'Lebenskraft' }, h('u'), h('i'), zahl), at = h('span.balken.schmal.lasur', { title: 'Atem: Jeder Hieb kostet, Stillstehen bringt ihn zurück.' }, h('i')), pfeif = h('small.fb-zk-pfeif', 'außer Atem'); return { e: h('.fb-zk-seite', { class: k }, h('.fb-zk-name', raute(k), h('b', name), h('small', wer), pfeif), h('.fb-zk-bz', h('span', { html: ic('leben', 16) }), hp), h('.fb-zk-bz', strich('atem', 1), at)), hp, at, zahl, pfeif }; };
  const griffe = {}; let Pult = null;
  function pult() {
    alt.clear(); const w = werte(K.ich, K.er), a = DUELL.atem, kost = { hieb: w.kost, wucht: w.kost + a.wucht * DUELL.voll, abwehr: a.abwehr * w.last, zurueck: a.zurueck, vor: a.vor }; const I = anzeige('ich', 'Du', nenn(K.ich.t)), E = anzeige('er', nenn(K.er.t), STUFEN[K.stufe].n), uhr = h('b.zahl.fb-zk-uhr', '0:00'), mitte = h('.fb-zk-gaenge'), M = meisterstueck(K.ich.t, K.ich.s);
    for (const [id, T, name, d] of GRIFFE) {
      const o = griffe[id] = { kost: kost[id] || 0, e: null }, e = o.e = h('button.knopf.klein.fb-griff', { type: 'button', 'data-id': id, title: id === 'meister' ? `${M.n}: ${M.d} ${d}` : d, tabindex: -1 }, kbd(T[0]), h('span', name), kost[id] ? h('small.zahl', { title: 'Atem' }, String(round(kost[id]))) : null, id === 'meister' ? h('i.fb-zk-lust') : null);
      e.addEventListener('pointerdown', ev => { if (ev.button > 0) return; ev.preventDefault(); try { e.setPointerCapture(ev.pointerId); } catch { /* der Zeiger ist schon wieder weg */ } druck(id, 1); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(k, () => druck(id, 0)); e.addEventListener('click', ev => { ev.stopPropagation(); if (!ev.detail) { druck(id, 1); druck(id, 0); } }); e.addEventListener('contextmenu', ev => ev.preventDefault());
    }
    Pult = { I, E, uhr, mitte }; marken(); F.leiste('zweikampf', [h('.fb-zk-stand', I.e, h('.fb-zk-mitte', mitte, uhr), E.e), h('.fb-griffe', { role: 'toolbar', 'aria-label': 'Griffe' }, GRIFFE.map(q => griffe[q[0]].e))]);
  }
  const marken = () => { if (K.lehr) { const q = K.lehr.pruef(D ? D.verlauf : LEER); Pult.mitte.replaceChildren(h('span.fb-zk-ziel', { title: K.lehr.d }, q.gut ? zeichen('haken', 0.9) : null, q.von > 1 ? `${q.stand} von ${q.von}` : K.lehr.n)); } else if (K.stunde) Pult.mitte.replaceChildren(h('span.fb-zk-ziel', 'Fechtstunde')); else Pult.mitte.replaceChildren(...Array.from({ length: 3 }, (_, i) => { const s = K.gaenge[i]; return h('i.fb-gang', { class: s === 'ich' ? 'mein' : s ? 'sein' : i === K.gaenge.length ? 'jetzt' : '', title: s === 'ich' ? 'gewonnen' : s === 'er' ? 'verloren' : s ? 'unentschieden' : 'offen' }); })); };
  const LEER = new Duell().verlauf;
  function zeige(L) {
    for (const [k, P] of [[L.ich, Pult.I], [L.er, Pult.E]]) { const v = round(k.hp / k.mhp * 200) / 200, a = round(k.atem / 2) / 50; if (schreib(P.hp, 'w', v)) { P.hp.style.setProperty('--w', v); P.hp.className = `balken fb-zk-hp ${v > 0.6 ? 'gut' : v > 0.3 ? 'gold' : 'schlecht'}`; } text(P.zahl, String(Math.ceil(k.hp))); if (schreib(P.at, 'w', a)) P.at.style.setProperty('--w', a); an(P.at, 'leer', k.matt); an(P.pfeif, 'an', k.matt); }
    text(Pult.uhr, minuten(L.t)); const a = L.ich.atem, l = round(L.ich.lust / 4) / 25; for (const id in griffe) { const g = griffe[id]; if (g.kost) an(g.e, 'knapp', a < g.kost || L.ich.matt); } const M = griffe.meister.e; if (schreib(M, 'w', l)) { M.style.setProperty('--w', l); if (schreib(M, 'voll', l >= 1)) { M.classList.toggle('bereit', l >= 1); l >= 1 ? M.removeAttribute('aria-disabled') : M.setAttribute('aria-disabled', 'true'); } }
  }

  // ---------- Griffe: Taste und Knopf tun dasselbe, die Eingabe geht sofort in den Kampf ----------
  const unten = {}; function druck(id, v) {
    if (!!unten[id] === !!v) return; unten[id] = v; const g = griffe[id]; g?.e.classList.toggle('an', !!v); if (v && g && !ruhig()) g.e.animate({ transform: ['translateY(.125rem) scale(.965)', 'none'] }, { duration: 120 }); if (zustand !== 'kampf' || !D) return; if (v && K.warte > 0 && K.warte < 1.5 && id !== 'vor' && id !== 'zurueck') { K.warte = 0.001; return; }
    if (id === 'wucht') { if (v && !K.wucht) { D.eingabe({ halt: 1 }); K.wucht = 0.001; } return; } D.eingabe({ [id]: v }); if (id === 'abwehr' && v) { K.abAn = K.uhr; if (K.uhr - (K.kassiert ?? -9) < 0.3) { rufe('spaet', spruch('duell.ruf.spaet')); K.kassiert = -9; } if (K.stunde?.brems) { K.stunde.brems = 0; B.traege = 1; } }
  }
  const alleLos = () => { for (const id in unten) if (unten[id]) druck(id, 0); D?.eingabe({ hieb: 0, halt: 0, abwehr: 0, vor: 0, zurueck: 0, meister: 0 }); if (K) K.wucht = 0; };

  // ---------- Zurufe: wenige, der dringendste zaehlt ----------
  function rufe(k, t) { const p = RUF[k] ?? 0, seit = K.uhr - K.ruf.t; if (!p || !t || seit < (p > K.ruf.p ? 0.3 : p >= 3 ? 1.2 : 2.6)) return; K.ruf = { t: K.uhr, p }; F.ruf(t); }
  function ereignis(e, L) {
    if (!K) return; if (K.stunde) stundeEreignis(e); const q = zuruf(e, K.zahl[e.k + e.wer] = (K.zahl[e.k + e.wer] ?? n % 5) + 1); if (q && !(K.stunde && K.stunde.schritt < 3 && RUF[q.k] < 4)) { if (q.k === 'kassiert') { const frueh = K.uhr - (K.abAn ?? -9) < 0.7 && !unten.abwehr; K.kassiert = K.uhr; if (frueh) rufe('frueh', spruch('duell.ruf.frueh')); else rufe('kassiert', q.t); } else rufe(q.k, q.t); }
    if (K.lehr && !K.fertig && e.k !== 'schritt' && e.k !== 'ausholen') { const p = K.lehr.pruef(D.verlauf); marken(); if (p.gut || p.aus) { K.fertig = p.gut ? 'gut' : 'aus'; if (e.k !== 'ende') { K.ruf = { t: K.uhr, p: 9 }; F.ruf(p.gut ? 'Geschafft.' : 'Das zählt nicht mehr.'); K.warte = p.gut ? 1.5 : 1.2; } } }
    if (e.k === 'ende') { alleLos(); K.gaenge.push(e.sieger); K.V.push(D.verlauf); if (!K.lehr && !K.stunde) marken(); K.warte = e.grund === 'tot' ? 3.4 : 1.6; if (e.grund === 'zeit') F.ruf('Die Zeit ist um.'); K.kassiertGanz += e.gegentreffer; }
  }
  function bild(L, dt) {
    if (!K || zustand !== 'kampf') return; K.uhr += dt; zeige(L); if (K.wucht) { K.wucht += dt; const z = L.ich.zustand, holt = z === 'laden' || z === 'ausholen'; if ((z === 'laden' && L.ich.laden >= 0.99) || (K.wucht > 0.6 && !holt)) { D.eingabe({ halt: 0 }); K.wucht = 0; } } if (K.stunde) stundeBild(L, dt);
    if (L.ich.matt && L.phase === 'kampf') { K.hauch = (K.hauch || 0) + dt; if (K.hauch > 1.5) { K.hauch = 0; B.atem(0); } } else K.hauch = 0.9; if (K.warte > 0 && (K.warte -= dt) <= 0) { K.warte = 0; weiterNachGang(); }
  }

  // ---------- Ablauf: Antreten, Gaenge, Anhalten, Ausgang ----------
  function antreten() { if (!lesen(STUNDE)) return fechtstunde(true); beginne({ ich: { ...W.ich }, er: { ...W.er }, stufe: W.stufe }); }
  function beginne(o) {
    K = { gaenge: [], V: [], uhr: 0, warte: 0, ruf: { t: -9, p: 0 }, zahl: {}, kassiertGanz: 0, saat: (Math.random() * 1e6) | 0, ...o }; F.sichern(); F.ansage(null); F.blatt(null); F.el.classList.add('laeuft'); F.el.classList.remove('haelt'); if (R.blick !== 'verfolgen' && R.blick !== 'nah') R.kamera('seite'); m.el.focus({ preventScroll: true }); D = null; pult(); gang();
  }
  function gang() {
    const s = K.stunde, q = K.lehr; D = new Duell({ ich: K.ich, er: K.er, stufe: K.stufe, seed: K.saat + K.V.length * 17, leben: q || s ? 1 : GANG.leben, bild: (t, a, sc) => R.info({ t, s: sc }, a) }); zustand = 'kampf'; for (const k in unten) unten[k] = 0; K.warte = 0; K.fertig = ''; K.kassiert = K.abAn = -9; if (s) s.G = D.kopf[1] = new Geduld(D);
    B.paar(K.ich, K.er); B.start(D, { wink: K.stufe === 'lehrling' }); marken(); zeige(B.lage); K.ruf = { t: K.uhr, p: 9 }; if (!s) F.ruf(q ? q.n : `${ZAHLWORT[K.V.length]} Gang`);
  }
  const blende = f => { if (ruhig()) return f(); const e = h('.fb-zk-blende'); F.el.prepend(e); e.animate({ opacity: [0, 1] }, { duration: 170, fill: 'forwards' }).onfinish = () => { if (!B) return e.remove(); f(); e.animate({ opacity: [1, 0] }, { duration: 260, delay: 60, fill: 'both' }).onfinish = () => e.remove(); }; };
  const siege = k => K.gaenge.filter(q => q === k).length;
  function weiterNachGang() { if (K.stunde) return stundeAus(); if (K.lehr) return ausgangLehre(); if (siege('ich') >= GANG.siege || siege('er') >= GANG.siege || K.gaenge.length > 2) return ausgang(); const war = K; blende(() => { if (K === war && zustand === 'kampf') gang(); }); }
  function halt(ja) {
    if (!K || (ja ? zustand !== 'kampf' : zustand !== 'pause')) return false; if (!ja) { zustand = 'kampf'; F.ansage(null); F.blatt(null); F.el.classList.remove('haelt'); B.halt(false); B.zeitlupe(0.15, 0.2, 0.4); m.el.focus({ preventScroll: true }); if (K.stunde?.schritt >= 0) stundeSagt(); if (D.phase === 'ende' && !(K.warte > 0)) K.warte = 0.05; return true; }
    alleLos(); zustand = 'pause'; B.halt(true); F.el.classList.add('haelt'); F.ansage(null); const e = eigenart(K.er.t, K.er.s);
    F.blatt('forderung', [h('.unterzeile', K.lehr ? 'Lehrstück' : K.stunde ? 'Fechtstunde' : `${ZAHLWORT[min(2, K.V.length)]} Gang · ${siege('ich')} zu ${siege('er')}`), h('h2.fb-zk-titel', 'Angehalten'), h('.fb-zk-spruch', meistersiegel(), h('p', K.lehr ? `„${K.lehr.d} ${K.lehr.rat}“` : `„${e.d} ${e.rat}“`)), A = h('button.knopf.haupt.breit', { type: 'button', 'data-erst': '', title: 'Esc oder Leertaste', onclick: () => halt(false) }, 'Weiterfechten'), h('.fb-zk-neben', knopf('Aufgeben', { art: 'still klein gefahr', on: () => aufgeben() })), regeln()], 'rein'); requestAnimationFrame(() => A.focus({ preventScroll: true, focusVisible: m.perTaste })); return true;
  }
  function raeume() { alleLos(); F.leiste(null); F.el.classList.remove('laeuft', 'haelt'); B.halt(false); B.traege = 1; }
  function aufgeben() { const l = K?.lehr; raeume(); if (l) lehrstuecke(); else { stelle(); forderung('um'); } F.ansage(spruch('duell.auf', n++)); }

  // ---------- Blatt „ausgang“ ----------
  // ein Rat, der zu dem passt, was wirklich geschehen ist: das Teuerste zuerst
  function ratschlag(V) {
    const a = V.a, b = V.b, L = [], dazu = (g, t) => L.push([g, t]), er = eigenart(V.er.t, V.er.s), T = c => kappe(c);
    if (a.matt) dazu(a.matt * 1.5, `Du warst ${a.matt === 1 ? 'einmal' : a.matt + '-mal'} außer Atem. Nach zwei Hieben ${T('KeyA')} drücken und den blauen Balken abwarten.`); if (a.hiebe > 5 && a.daneben / a.hiebe > 0.28) dazu(a.daneben / a.hiebe * 6, `${a.daneben} von ${a.hiebe} Hieben gingen ins Leere. Erst mit ${T('KeyD')} heran, dann schlagen.`);
    if (b.treffer > 5 && a.abwehr + a.versatz < b.treffer * 0.5) dazu(2.6, `Von ${b.treffer + a.abwehr + a.versatz} Hieben hast du ${a.abwehr + a.versatz} abgewehrt. ${T('Space')} halten, sobald er ausholt, und danach loslassen.`); if (!a.versatz && a.abwehr > 2) dazu(2.1, `Du deckst gut, aber zu früh. Erst drücken, wenn die Waffe schon unterwegs ist: Dann taumelt er, und dein nächster Treffer zählt doppelt.`);
    if (a.versatz > 1 && a.doppelt < a.versatz * 0.6) dazu(2.2, `Er stand ${a.versatz}-mal offen, genutzt hast du es ${a.doppelt}-mal. Nach dem hellen Klang sofort zuschlagen.`); if (a.meister > a.meisterTreffer) dazu(1.7, 'Dein Meisterstück ging daneben. Warte, bis er taumelt oder nach Luft schnappt.'); if (!a.meister && a.treffer + a.abwehr > 14) dazu(1.4, `Du hast dein Meisterstück nicht gezeigt. Glänzt der Knopf ${T('KeyM')}, ist es frei.`); if (b.abwehr > a.treffer * 0.7 && !a.wuchtig) dazu(1.8, `Er stand oft hinter seiner Deckung. ${T('KeyJ')} macht sie müde.`);
    dazu(1, er.rat); return L.sort((p, q) => q[0] - p[0])[0][1];
  }
  const sg = (i, da) => (da ? grund(h('span.fb-zk-sg.an', { style: { '--i': i } }), (g, w, H) => siegel(g, w / 2, H / 2, min(w, H) / 2 - 1, { seed: 9 + i })) : h('span.fb-zk-sg'));
  const zeile = (name, a, b) => [h('b.zahl.ich', String(a)), h('span', name), h('b.zahl.er', String(b))], wer = o => `${nenn(o.t)} (${schulname(o.t, o.s)})`;
  const unterschrift = t => h('.fb-zk-spruch', meistersiegel(), h('p', `„${t}“`, h('span.fb-zk-name2', 'Walpurgis, Fechtmeisterin'))), tipp = t => h('p.fb-zk-tipp', h('b', 'Zum Üben: '), t);
  const bilanz = (V, g) => h('.fb-zk-bilanz', g && zeile('Gänge', siege('ich'), siege('er')), zeile('Treffer', V.a.treffer, V.b.treffer), zeile('abgewehrt', V.a.abwehr + V.a.versatz, V.b.abwehr + V.b.versatz), zeile('davon versetzt', V.a.versatz, V.b.versatz), zeile('Meisterstücke', V.a.meisterTreffer, V.b.meisterTreffer));
  function ausgang() {
    const s = siege('ich') > siege('er') ? 'ich' : siege('er') > siege('ich') ? 'er' : 'x', V = gesamt(K.V, s), P = wertung(V), k = K, ST = Object.keys(STUFEN), hoch = ST[ST.indexOf(k.stufe) + 1]; zustand = 'ausgang'; if (P.siegel > (W.best[k.stufe] || 0)) W.best[k.stufe] = P.siegel; F.sichern(); raeume(); const noch = () => beginne({ ich: k.ich, er: k.er, stufe: k.stufe });
    F.blatt('ausgang', [h('.unterzeile', `Zweikampf · ${minuten(V.zeit)}`), h('h2.fb-zk-titel', s === 'ich' ? 'Du behältst den Platz' : s === 'er' ? 'Der Platz gehört dem anderen' : 'Beide stehen noch'), h('p.fb-zk-paar', `${wer(k.ich)} gegen ${wer(k.er)}, ${STUFEN[k.stufe].n}.`), bilanz(V, true),
      h('.fb-zk-wertung', h('.fb-zk-siegel', { title: s === 'ich' ? `${P.siegel} von 3 Siegeln` : 'Siegel gibt es nur für einen Sieg.' }, [0, 1, 2].map(i => sg(i, i < P.siegel)), h('b.zahl', `${P.punkte} von 100`)), h('ul', P.teile.map(q => h('li', { title: `${q.v} von ${q.von} Punkten` }, h('span', q.n), h('span.zahl', q.t), h('i.fb-zk-strich', { style: { '--w': (q.v / q.von).toFixed(2) } }))))), unterschrift(ausspruch(s, k.stufe, n++, { treffer: V.b.treffer, grund: V.grund })), tipp(ratschlag(V)),
      h('.fb-zk-knoepfe', A = h('button.knopf.haupt.klein', { type: 'button', 'data-erst': '', onclick: noch }, s === 'ich' ? 'Noch einmal' : 'Revanche'), knopf('Anderer Gegner', { art: 'klein', on: () => { stelle(); forderung('um'); } })), s === 'ich' && hoch && P.siegel > 1 && h('.fb-zk-neben', knopf(hoch === 'geselle' ? 'Jetzt gegen den Gesellen' : 'Jetzt gegen Walpurgis', { art: 'still klein', on: () => { W.stufe = hoch; beginne({ ich: k.ich, er: k.er, stufe: hoch }); } }))], 'rolle'); requestAnimationFrame(() => A.focus({ preventScroll: true, focusVisible: m.perTaste }));
  }
  function ausgangLehre() {
    const q = K.lehr, V = D.verlauf, gut = q.pruef(V).gut, k = K, i = LEHRSTUECKE.indexOf(q), neu = gut && !W.lehr.includes(q.id), naechste = LEHRSTUECKE.find((x, j) => j > i && !W.lehr.includes(x.id)) || LEHRSTUECKE.find(x => x !== q && !W.lehr.includes(x.id)); zustand = 'ausgang'; seite = 'lehr'; if (neu) W.lehr.push(q.id); F.sichern(); raeume(); B.halt(D.phase !== 'ende'); const noch = () => beginne({ ich: k.ich, er: k.er, stufe: k.stufe, lehr: q });
    F.blatt('ausgang', [h('.unterzeile', `Lehrstück ${i + 1} von ${LEHRSTUECKE.length} · ${minuten(V.zeit)}`), h('h2.fb-zk-titel', gut ? 'Das sitzt' : 'Noch nicht'), h('p.fb-zk-paar', h('b', q.n + '. '), q.d), bilanz(V, false), unterschrift(gut ? spruch('duell.lob', n++) : spruch('duell.tadel', n++)), !gut && tipp(q.rat), h('.fb-zk-knoepfe', gut && naechste ? [A = h('button.knopf.haupt.klein', { type: 'button', 'data-erst': '', onclick: () => { B.halt(false); lehrstueck(naechste); } }, 'Nächstes Lehrstück'), knopf('Noch einmal', { art: 'klein', on: noch })] : A = h('button.knopf.haupt.klein', { type: 'button', 'data-erst': '', onclick: noch }, 'Noch einmal')), h('.fb-zk-neben', knopf('Alle Lehrstücke', { art: 'still klein', ton: 'page', on: () => { B.halt(false); lehrstuecke(); } }))], 'rolle'); requestAnimationFrame(() => A.focus({ preventScroll: true, focusVisible: m.perTaste }));
  }

  // ---------- Erste Fechtstunde: abwehren, zurueckschlagen, Atem holen ----------
  const SCHRITTE = [
    { G: 'abwehren', n: 2, t: () => ['Erstens: abwehren. Gleich blitzt seine Waffe. Dann drückst du ', kbd('Space'), ' und lässt danach wieder los.'], noch: () => ['Genau so. Gleich noch einmal.'] },
    { G: 'schlagen', n: 3, t: () => ['Zweitens: zurückschlagen. Mit ', kbd('KeyD'), ' heran, mit ', kbd('KeyH'), ' zuschlagen. Dreimal, er hält still.'], noch: () => ['Sitzt. Weiter, solange er so freundlich schaut.'] },
    { G: 'atmen', n: 1, t: () => ['Drittens: Atem holen. Der blaue Balken ist fast leer. Geh mit ', kbd('KeyA'), ' zurück und tu nichts, bis er wieder voll ist.'] },
    { G: '', n: 9, t: () => ['Das ist alles: abwehren, treffen, atmen. Und jetzt ficht er zurück.'] },
  ];
  const stundeSagt = (T = SCHRITTE[K.stunde.schritt].t()) => { const s = K.stunde; F.ansage(T, { dauer: s.schritt > 2 ? 6 : 0, knoepfe: s.schritt > 2 ? null : [h('span.leise', `${s.schritt + 1} von 3`), knopf('Überspringen', { art: 'still klein', on: () => { merken(STUNDE, 1); const d = s.dann; raeume(); if (d) beginne({ ich: { ...W.ich }, er: { ...W.er }, stufe: W.stufe }); else { stelle(); forderung('um'); F.ansage(null); } } })] }); };
  function fechtstunde(dann) { beginne({ ich: { t: 'swordsman', s: 1, gr: 1 }, er: { t: 'militia', s: 0, gr: 0 }, stufe: 'lehrling', stunde: { schritt: -1, n: 0, brems: 0, dann } }); }
  function stundeWeiter() { const s = K.stunde, [a, b] = D.f; s.schritt++; s.n = 0; s.brems = 0; B.traege = 1; const S = SCHRITTE[s.schritt]; a.hp = max(a.hp, a.voll * 0.7); if (S.G === 'atmen') { a.atem = min(a.atem, 16); alleLos(); } if (S.G) s.G.setz(S.G, s.schritt ? 0.4 : 1.4); else { b.hp = min(b.hp, b.voll * 0.45); a.hp = a.voll; D.kopf[1] = new Automat(D, 1, STUFEN.lehrling); merken(STUNDE, 1); } stundeSagt(); }
  function stundeEreignis(e) {
    const s = K.stunde; if (e.k === 'los') return stundeWeiter(); if (s.schritt === 0) { if (e.k === 'ausholen' && e.wer === 'er' && !s.n) s.brems = D.t + max(0.05, e.zeit - 0.3); else if ((e.k === 'abwehr' || e.k === 'versatz') && e.wer === 'ich') { if (++s.n >= SCHRITTE[0].n) stundeWeiter(); else { s.brems = 0; B.traege = 1; stundeSagt(SCHRITTE[0].noch()); } } else if (e.k === 'treffer' && e.wer === 'er') { s.brems = 0; B.traege = 1; stundeSagt(['Der kam durch. Macht nichts. Warte auf das Blitzen, dann ', kbd('Space'), '.']); } } else if (s.schritt === 1 && e.k === 'treffer' && e.wer === 'ich') { if (++s.n >= SCHRITTE[1].n) stundeWeiter(); else if (s.n === 1) stundeSagt(SCHRITTE[1].noch()); }
  }
  function stundeBild(L) { const s = K.stunde, [a, b] = D.f; if (s.schritt < 0 || s.schritt > 2) return; if (a.hp < a.voll * 0.4) a.hp = a.voll * 0.6; if (b.hp < b.voll * 0.5) b.hp = b.voll * 0.75; if (s.brems && D.t >= s.brems && B.traege === 1) { B.traege = 0.04; K.ruf = { t: K.uhr, p: 9 }; F.ruf('Jetzt!'); } if (s.schritt === 2 && L.ich.atem > 82) stundeWeiter(); if (D.t > 90) { D.t -= 60; s.G.los -= 60; } } // die Stunde hat keine Uhr
  function stundeAus() { const won = K.gaenge[0] === 'ich'; raeume(); stelle(); forderung('um'); F.ansage(won ? 'Siehst du. Der Nächste holt nicht mehr so freundlich aus.' : 'Das war der Übungshieb, den jeder einmal braucht. Noch einmal, dann sitzt es.'); }

  const zurueckZu = () => { if (seite === 'stueck') lehrstuecke(); else { stelle(); forderung('um'); } F.ton('page'); };
  return {
    an(a = {}) {
      uebernimm(a); B = R.duell = new Duellbuehne(R); B.farben(F.farbe, gegner()); B.hoer = { ereignis, bild }; stelle(); forderung(a.erst ? 'rein' : 'um');
      if (!lesen(STUNDE)) setTimeout(() => { if (B && zustand === 'wahl' && !K) F.ansage('Zum ersten Mal hier? Drei Handgriffe, eine Minute. Danach weißt du, wo vorn ist.', { dauer: 0, knoepfe: [h('span.leise'), knopf('Zeig es mir', { art: 'klein', on: () => fechtstunde(false) }), knopf('Ich kann das schon', { art: 'still klein', on: () => { merken(STUNDE, 1); F.ansage(null); } })] }); }, 450);
    },
    neu(a) { if (zustand === 'kampf' || zustand === 'pause') return; uebernimm(a); stelle(); forderung('um'); },
    aus() { alleLos(); F.leiste(null); F.el.classList.remove('laeuft', 'haelt'); K = D = null; B?.weg(); B = null; F.el.querySelectorAll('.fb-zk-blende').forEach(e => e.remove()); F.sichern(); },
    fokus: () => A, weg() { if (zustand === 'kampf') halt(true); else alleLos(); },
    // Leertaste: antreten, weiterfechten, im Gang die Abwehr
    leer(e) { if (zustand === 'kampf') { if (!e.repeat) druck('abwehr', 1); return true; } if (e.repeat || seite === 'ich' || seite === 'er' || seite === 'lehr' && zustand === 'wahl') return false; if (zustand === 'pause') { halt(false); return true; } A?.click(); return true; },
    vor(e) { if (zustand !== 'kampf') return false; const g = TASTE[e.code]; if (g) { if (!e.repeat) druck(g, 1); return true; } return /^Digit[1-4]$/.test(e.code) || e.code === 'Tab'; }, // ein Fehlgriff auf die Lesezeichen soll keinen Gang kosten
    los(e) { const g = TASTE[e.code]; if (g) druck(g, 0); },
    taste(e) {
      if (zustand !== 'wahl' || seite || e.repeat) return false; const c = e.code; if (c === 'KeyA' || c === 'KeyD') { const i = FECHTER.indexOf(W.ich.t); teile.ich.setz({ t: FECHTER[(i + (c === 'KeyD' ? 1 : -1) + FECHTER.length) % FECHTER.length] }); F.ton('page'); return true; } if (c === 'KeyS') { const s = (W.ich.s + 1) % 3; teile.ich.schule?.setz(s); teile.ich.setz({ s }); F.ton('click'); return true; } return false;
    },
    zurueck() { if (zustand === 'kampf') return halt(true); if (zustand === 'pause') return halt(false); if (zustand === 'ausgang' || seite) { B.halt(false); zurueckZu(); return true; } return false; },
  };
  function uebernimm(a) { if (a.t && DUELLANTEN.includes(a.t)) W.ich.t = a.t; if (a.s !== undefined) W.ich.s = kl(a.s | 0, 0, 2); if (a.gr !== undefined) W.ich.gr = kl(a.gr | 0, 0, 3); if (a.er && DUELLANTEN.includes(a.er.t)) W.er = gut(a.er, 'maceman'); if (STUFEN[a.stufe]) W.stufe = a.stufe; }
};
