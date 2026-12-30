// Fechtboden, Bereich „Übung“: eine Figur, jede Bewegung einzeln, dazu die Zeitleiste zum Ziehen. Entwurf: docs/FECHTBODEN-OBERFLAECHE.md, Abschnitt 3 und 7.1.
import { h, wahl, blaettern, schalter, ruhig, zahl, kl, zeichen } from './menu-kit.js';
import { ic, taste as kappe } from './hud-core.js';
import { SCHOOLS, GRADES, school } from '../data/drill.js';
import { UNITS } from '../data/units.js';
import { FREI } from '../data/fechtboden-frei.js';
import { lesson, closed } from '../sim/drill.js';
import { REIHE, truppenzeile, rangwahl, rangwort, schulwahl, schulkarte, muster, tusche, strich, viele, nenn, komma, schulname } from './fechtboden-teile.js';

const TEMPO = [[0.1, '0,1', 'Zeitlupe, ein Zehntel'], [0.25, '0,25', 'Zeitlupe, ein Viertel'], [0.5, '0,5', 'halbes Tempo'], [1, '1', 'wie im Kampf'], [2, '2', 'doppelt so schnell']];
const KL = { w: 40, h: 44, boden: false }; // Groesse der Tastenbilder
const ERST = { schuss: 'Angriff', werk: 'Angriff', hieb: 'Angriff', abwehr: 'Abwehr', treffer: 'Abwehr', klettern: 'Sonstiges', gruss: 'Sonstiges' };
const WARUM = { rang: 'Noch keiner erprobt: erst kämpfen oder bei der Kaserne üben.' };

export const bereich = F => {
  const { R, st, w, p, game } = F, ab = []; let letzte = 'hieb', wunsch = 'hieb', zug = null, zellen = [], teile = null, vor = null, sicherUhr = 0, zeigUhr = 0;
  const eigene = t => (w ? w.units.filter(u => u.mil && u.pl === game.me && u.u === t && u.hp > 0 && !u.rm && !u.inside) : []), menge = t => eigene(t).length;

  // ---------- Blatt „karte“ ----------
  const kartenplatz = h('.fb-kartenplatz'), rangname = h('b.fb-rangwort'), rangsatz = h('p.fb-sub');
  const karteNeu = weich => { const k = schulkarte(st.t, st.s, st.gr, { farbe: F.farbe, lehre: lehre() }); kartenplatz.replaceChildren(k); if (weich && !ruhig()) k.animate({ opacity: [0.2, 1] }, { duration: 120 }); };
  const rangNeu = () => { rangname.textContent = GRADES[st.gr].n; rangsatz.textContent = rangwort(st.gr); };
  function blatt(wie) {
    teile = { rang: rangwahl(st.gr, gr => { stell({ gr }); }), schule: schulwahl(st.t, st.s, s => stell({ s })) }; if (teile.schule) { teile.schule.dataset.erst = ''; teile.paar = schalter(st.paar, an => paar(an), { name: 'Beide Schulen nebeneinander' }); } rangNeu(); karteNeu();
    F.blatt('karte', [truppenzeile(st.t, { menge: menge(st.t), on: () => zuMuster(), vor: () => blaettere(-1), nach: () => blaettere(1) }), h('.fb-zeile', h('span.unterzeile', 'Rang'), teile.rang, rangname), rangsatz, teile.schule, kartenplatz, teile.paar && h('label.fb-paar', { title: 'Zwei Kämpfer, dieselbe Bewegung, zwei Schulen (P)' }, h('span', 'Beide Schulen nebeneinander'), teile.paar)], wie);
  }
  // neue Truppe, Schule oder neuer Rang: Figur umziehen, Blatt nachfuehren, letzte Bewegung von vorn
  function stell(o, wie = '') { const neu = o.t && o.t !== st.t; if (neu) { o.s ??= st.s && SCHOOLS[o.t] ? st.s : SCHOOLS[o.t] ? 1 : 0; o.nam = ''; if (st.ids && !st.ids.some(i => w?.unit?.(i)?.u === o.t)) st.ids = null; } F.zeig(o); if (st.paar && SCHOOLS[st.t] && !R.paar) R.zuZweit(true); if (neu) { blatt(wie); zuegeNeu(); } else { teile?.schule?.setz(st.s); teile?.rang?.setz(st.gr); rangNeu(); karteNeu(true); zuegeNeu(); } los(); }
  function paar(an) { st.paar = an; teile?.paar?.setz(an); R.zuZweit(an); los(); F.sichern(); }
  const blaettere = d => { const i = REIHE.indexOf(st.t); stell({ t: REIHE[(i + d + REIHE.length) % REIHE.length] }); F.ton('page'); };
  const los = id => { const L = R.moves(), will = id || wunsch, q = L.find(m => m.id === will && (!m.ab || st.gr >= m.ab)) || L.find(m => m.id === 'hieb') || L.find(m => m.id === 'schuss') || L.find(m => m.id === 'hut') || L[0]; tu(q.id, will); };

  // ---------- Musterrolle ----------
  function zuMuster() {
    vor = { t: st.t, s: st.s }; const zurueck = () => { const v = vor; vor = null; clearTimeout(zeigUhr); if (v?.gezeigt) { F.zeig({}); if (st.paar && SCHOOLS[st.t] && !R.paar) R.zuZweit(true); zuegeNeu(); los(); } blatt('um'); };
    F.blatt('muster', muster({ t: st.t, menge: w ? menge : null, on: t => { if (t === st.t) return zurueck(); vor = null; clearTimeout(zeigUhr); stell({ t }, 'um'); }, zurueck, vorschau: t => { clearTimeout(zeigUhr); zeigUhr = setTimeout(() => { if (!vor || R.ich.t === t) return; vor.gezeigt = true; R.zeig({ t, s: SCHOOLS[t] ? 1 : 0, gr: st.gr, farbe: F.farbe }); R.tu('hut') || R.tu('steh'); }, 110); } }), 'um'); vor.zu = zurueck;
    requestAnimationFrame(() => F.el.querySelector(`.fb-wer[data-t="${st.t}"]`)?.focus({ preventScroll: true, focusVisible: F.m.perTaste }));
  }

  // ---------- Lehrzeile: ausbilden in der laufenden Partie ----------
  function lehre() {
    if (!FREI.partie || !p || !st.s || !SCHOOLS[st.t]) return null; const S = school(st.t, st.s), wahlIds = st.ids ? st.ids.map(i => w.unit(i)).filter(u => u && u.u === st.t && u.hp > 0) : null, L = wahlIds?.length ? wahlIds : eigene(st.t); if (!L.length) return h('.fb-lehre', h('span', `Du hast keine ${nenn(st.t, 2)}.`));
    const zu = closed(w, game.me, L[0].x, L[0].z); if (zu) return h('.fb-lehre', h('span', satz(zu)));
    let frei = [], roh = 0, kann = 0, um = 0, gold = 0, sek = 0, grund = ''; for (const u of L) { if (u.sc === st.s) { kann++; continue; } if (!u.gr) { roh++; continue; } const q = lesson(w, u, st.s); if (q.why && q.why !== 'gold' && !/Gold/.test(q.why)) { grund = q.why; continue; } frei.push([u, q]); if (u.sc) um++; }
    let reicht = 0, k = p.stock.gold; for (const [, q] of frei) { if (q.gold > k) break; k -= q.gold; gold += q.gold; sek = Math.max(sek, q.t); reicht++; } const zeilen = [roh && `${zahl(roh)} noch nicht erprobt`, kann && `${zahl(kann)} können es schon`, um && `${zahl(um)} ${um === 1 ? 'gibt' : 'geben'} dafür die alte Schule auf`].filter(Boolean).join(' · ');
    if (!reicht) return h('.fb-lehre', h('span', frei.length ? `Es fehlt Gold: ${zahl(frei[0][1].gold)} je Mann.` : grund ? satz(grund) : roh ? WARUM.rang : kann === L.length ? `${kann === 1 ? 'Er kann' : 'Alle können'} es schon.` : WARUM.rang, zeilen && !!frei.length && h('small', zeilen)));
    const text = reicht < frei.length ? `Lernen lassen (${reicht})` : 'Lernen lassen', b = h('button.knopf.haupt.klein', { type: 'button', onclick: () => { if (um && !b.dataset.frage) { b.dataset.frage = 1; b.textContent = 'Wirklich umlernen?'; b.classList.add('gefahr'); b.classList.remove('haupt'); sicherUhr = setTimeout(() => { delete b.dataset.frage; b.textContent = text; b.classList.remove('gefahr'); b.classList.add('haupt'); }, 3000); return; } clearTimeout(sicherUhr); lerne(frei.slice(0, reicht).map(q => q[0].id), roh); } }, text);
    return h('.fb-lehre', h('span', h('b', viele(st.t, reicht)), ` ${reicht === 1 ? 'kann' : 'können'} lernen. Lehrgeld ${zahl(gold)} Gold, ${zahl(sek / 10)} s.`, h('small', [wahlIds?.length ? 'aus deiner Auswahl' : '', reicht < frei.length ? `Gold reicht für ${reicht} von ${frei.length}` : '', zeilen].filter(Boolean).join(' · '))), b);
  }
  const satz = t => { t = String(t); return t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.'); };
  function lerne(ids, roh) { const e = game.cmd({ t: 'drill', ids, s: st.s }); if (!e || e.ok === false) { F.ton('deny'); F.ansage(`Daraus wird nichts: ${satz(e?.why || 'gerade geht es nicht')}`); return; } F.ton('coins'); F.ansage(`${zahl(e.n)} Mann, ${zahl(e.gold)} Gold. Sie fangen an, sobald du wieder in der Burg bist.${roh ? ` ${zahl(roh)} davon sind noch nicht so weit und bleiben stehen.` : ''}`); karteNeu(true); }

  // ---------- Lesepult „zeit“ ----------
  const reihe = h('.fb-zugreihe', { role: 'toolbar', 'aria-label': 'Bewegungen', 'data-gruppe': '' }), spiel = h('button.knopf.bild.fb-spiel', { type: 'button', title: 'Abspielen und anhalten (Leertaste)', onclick: () => leer() }), wieder = h('button.knopf.bild.fb-wieder', { type: 'button', title: 'Wiederholen (W)', 'aria-pressed': st.wieder, onclick: () => schleife() }, strich('kreis', 1.2));
  const rubrik = h('b'), laenge = h('small'), bilder = h('.fb-bilder'), skala = h('.fb-skala'), prall = h('span.fb-prall', { title: 'Aufprall: Hier fällt der Schaden.' }), prall2 = h('span.fb-prall.zwei', { title: 'Aufprall der anderen Schule', hidden: true }), schulen = h('span.fb-reihen'), zeit = h('span'), zeiger = h('span.fb-zeiger', zeit), achse = h('.fb-achse', bilder, skala, prall, prall2, zeiger), streifen = h('.fb-streifen.auf-hell', { role: 'slider', tabindex: 0, 'aria-label': 'Zeitleiste', 'aria-valuemin': 0 }, h('.fb-rubrik', rubrik, laenge, schulen), achse), tempoPlatz = h('span.fb-tempoplatz'), zuege = h('.fb-zuege', reihe, tempoPlatz); // zwei Halte fuer Tab: die Bewegungen und das Tempo
  let tempo = null; const tempoNeu = () => { const E = F.el.classList.contains('eng'); if (tempo?.eng === E) { tempo.setz(st.tempo); return; } tempo = E ? blaettern(TEMPO, st.tempo, setzTempo, { name: 'Tempo', art: 'fb-tempo' }) : wahl(TEMPO, st.tempo, setzTempo, { name: 'Tempo', art: 'fb-tempo' }); tempo.eng = E; tempoPlatz.replaceChildren(h('span.fb-uhr', { html: ic('time', 16) }), tempo); };
  function setzTempo(v) { st.tempo = v; R.soll = v; if (R.zug || !R.letzter) R.tempo = v; F.sichern(); mal(); }
  function schleife() { st.wieder = !st.wieder; R.wieder = st.wieder; wieder.setAttribute('aria-pressed', st.wieder); if (st.wieder && !R.zug) los(); F.sichern(); F.ton('click'); }
  function zuegeNeu() {
    let gruppe = 'Haltung'; const L = R.moves(), aus = []; for (const q of L) { const n = ERST[q.id]; if (n && n !== gruppe) { gruppe = n; aus.push(h('span.trenner.senkrecht')); } const zu = q.ab && st.gr < q.ab; aus.push(h('button.fb-zug', { type: 'button', class: zu ? 'zu' : '', 'data-id': q.id, title: `${q.n}${zu ? ', ab Rang Meister' : ''} (${kappe(q.taste)})`, 'aria-label': q.n, 'aria-pressed': 'false', onclick: () => druck(q) }, h('span.fb-zb', tasteBild(q)), zu ? h('span.fb-schloss', zeichen('schloss', 0.75)) : null, h('kbd', kappe(q.taste)))); }
    reihe.replaceChildren(...aus); tempoNeu(); aktiv();
  }
  // die bezeichnendste Haltung einer Bewegung: beim Aufprall, sonst kurz vor der Mitte
  function tasteBild(q) { const A = R.ablauf(q.id); if (!A || !A.ich.length) return tusche(R.ich.t, R.ich.s, 'guard', 0, KL); const t = q.id === 'treffer' ? A.hit + 0.12 : q.id === 'klettern' ? 0.3 : q.id === 'schuss' && A.ich.length > 1 ? 0.6 : q.id === 'abwehr' || A.hit != null ? A.hit + 0.02 : A.dur * 0.36, z = R.haltung(Math.min(t, A.dur - 0.01), { spur: R.spur(A) }); return tusche(R.ich.t, R.ich.s, z.anim, z.u, { ...KL, farbe: F.farbe }); }
  const aktiv = () => { for (const b of zuege.querySelectorAll('.fb-zug')) { const an = b.dataset.id === letzte; b.setAttribute('aria-pressed', an); b.classList.toggle('an', an); } };
  function druck(q) { if (q.ab && st.gr < q.ab) { F.ansage('Das Meisterstück zeigt dir nur ein Meister. Also ist er jetzt einer.'); wunsch = q.id; stell({ gr: 3 }); return; } tu(q.id); }
  function tu(id, will = id) { letzte = id; wunsch = will; R.tu(id, { schleife: st.wieder }); R.tempo = R.soll = st.tempo; aktiv(); mal(); }
  const laeuft = () => !!(R.zug || R.weg) && R.tempo > 0, symbol = { an: null }; const mal = () => { const an = laeuft(); if (symbol.an !== an) { symbol.an = an; spiel.replaceChildren(strich(an ? 'halt' : 'spiel', 1.2)); spiel.setAttribute('aria-label', an ? 'Anhalten' : 'Abspielen'); F.el.classList.toggle('haelt', !an); } };
  function leer() { if (laeuft()) R.tempo = 0; else if (R.zug || R.weg) R.tempo = R.soll; else tu(letzte, wunsch); mal(); return true; }

  // neun Zeichnungen auf einer echten Zeitachse; die naechste am Aufprall rueckt genau dorthin. Zu zweit: zwei Reihen auf derselben Achse, oben die gewaehlte Schule, unten die andere
  // bald: Der Mann geht erst noch an seinen Platz, solange sind die Bilder blass
  function film(z, bald = false) {
    streifen.classList.toggle('bald', bald); if (z === zug) { stand(z); mal(); return; } zug = z; rubrik.textContent = z.n; laenge.textContent = `${komma(z.dur)} s`; const zwei = z.zwei, n = F.el.classList.contains('eng') ? 7 : 9, T = z.dur; streifen.classList.toggle('zwei', !!zwei); zellen = []; bilder.replaceChildren();
    const zeile = (q, f, cls, w, H) => { const O = []; for (let i = 0; i < n; i++) O.push((i + 0.5) / n * T); let treff = -1; if (q.hit != null && q.hit < T) { treff = O.reduce((b, t, i) => (Math.abs(t - q.hit) < Math.abs(O[b] - q.hit) ? i : b), 0); O[treff] = q.hit; } O.forEach((t, i) => { const k = R.haltung(t, q, f), e = h('span.fb-zelle', { class: `${cls}${i === treff ? ' treff' : ''}`, style: { left: `${(t / T * 100).toFixed(2)}%` } }, tusche(f.t, f.s, k.anim, k.u, { w, h: H, farbe: F.farbe })); zellen.push({ t, e, r: cls }); bilder.append(e); if (!ruhig()) e.animate({ opacity: [0, 0.5], translate: ['0 .25rem', '0 0'] }, { duration: 90, delay: i * 30, fill: 'backwards' }); }); return treff; };
    const treff = zwei ? zeile(z, R.ich, 'oben', 42, 36) : zeile(z, R.ich, '', 60, 66); if (zwei) zeile({ ...zwei, dur: T }, R.zwei, 'unten', 42, 36); schulen.replaceChildren(...(zwei ? [h('i', schulname(R.ich.t, R.ich.s)), h('i', schulname(R.zwei.t, R.zwei.s))] : []));
    for (const [e, q] of [[prall, z], [prall2, zwei]]) { e.hidden = !q || q.hit == null || q.hit >= T; if (!e.hidden) e.style.left = `${(q.hit / T * 100).toFixed(2)}%`; } prall.classList.toggle('hoch', !!zwei); skala.style.setProperty('--n', (T * 10).toFixed(3)); streifen.setAttribute('aria-valuemax', T.toFixed(2)); stand(z); mal();
  }
  function stand(z) { const t = kl(z.t, 0, z.dur), a = `${(t / z.dur * 100).toFixed(2)}%`; zeiger.style.left = a; zeiger.classList.toggle('rechts', t / z.dur > 0.9); const s = `${komma(t)} s`; if (zeit.textContent !== s) zeit.textContent = s; const B = {}; for (const q of zellen) if (!B[q.r] || Math.abs(q.t - t) < Math.abs(B[q.r].t - t)) B[q.r] = q; for (const q of zellen) q.e.classList.toggle('an', q === B[q.r]); streifen.setAttribute('aria-valuenow', t.toFixed(2)); streifen.setAttribute('aria-valuetext', `${komma(t)} von ${komma(z.dur)} Sekunden`); }
  // Zu zweit steht unter jedem Mann, welche Schule er ficht, in der Farbe seiner Zeile
  const schilder = [h('span.fb-wessen'), h('span.fb-wessen.zwei')];
  const beschildern = () => { const an = R.paar && R.zwei.da; [R.ich, R.zwei].forEach((f, i) => { const e = schilder[i]; e.hidden = !an; if (!an) return; const [x, y] = R.platz.screen(f.x, R.H(f.x, f.z) + f.heb, f.z), n = schulname(f.t, f.s); if (e.textContent !== n) e.textContent = n; e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, .75rem)`; }); };
  const jetzt = () => R.zug || R.letzter || zug, schieb = t => { const z = jetzt(); if (!z) return; R.schieb(kl(t, 0, z.dur)); mal(); F.grussSchritt(1); };
  let zieht = false; const hin = e => { const b = achse.getBoundingClientRect(), z = jetzt(); if (z) schieb((e.clientX - b.left) / b.width * z.dur); };
  streifen.addEventListener('pointerdown', e => { if (e.button > 0) return; zieht = true; streifen.setPointerCapture(e.pointerId); hin(e); }); streifen.addEventListener('pointermove', e => { if (zieht) hin(e); }); for (const k of ['pointerup', 'pointercancel']) streifen.addEventListener(k, () => { zieht = false; });
  streifen.addEventListener('wheel', e => { e.preventDefault(); const z = jetzt(); if (z) schieb(z.t + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY) / achse.clientWidth * z.dur * 0.6); }, { passive: false });
  const ruck = (d, bild) => { const z = jetzt(); if (!z) return; if (bild) { const L = zellen.map(q => q.t), t = d > 0 ? L.find(q => q > z.t + 0.004) ?? z.dur : [...L].reverse().find(q => q < z.t - 0.004) ?? 0; schieb(t); } else schieb(z.t + d * Math.max(0.01, z.dur / 40)); };
  streifen.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { ruck(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey); e.preventDefault(); e.stopPropagation(); } });
  const stufe = d => { const L = TEMPO.map(q => q[0]), i = L.indexOf(st.tempo), v = L[kl(i + d, 0, L.length - 1)]; if (v !== st.tempo) { setzTempo(v); tempo.setz(v); } if (R.zug) R.tempo = R.soll; mal(); };
  const blitz = () => { if (!ruhig()) prall.animate({ transform: ['scale(1)', 'scale(1.7)', 'scale(1)'] }, { duration: 170 }); };

  return {
    an(a = {}) {
      R.wieder = st.wieder; ab.push(R.on('zug', z => film(z)), R.on('bald', z => film(z, true)), R.on('zeit', stand), R.on('bild', beschildern), R.on('fertig', z => { stand({ ...z, t: z.dur }); mal(); }), R.on('treffer', blitz), R.on('abwehr', blitz)); if (a.t || a.ids) uebernimm(a);
      F.el.querySelector('.fb-frei').append(...schilder); blatt(a.erst ? 'rein' : 'um'); zuegeNeu(); F.leiste('zeit', [zuege, h('.fb-zeit', spiel, streifen, wieder)]); F.zeig({}); if (st.paar) R.zuZweit(true); los(a.tu);
    },
    neu(a) { if (a.t || a.ids || a.s !== undefined) { uebernimm(a); F.zeig({}); blatt('um'); zuegeNeu(); los(a.tu); } },
    aus() { clearTimeout(sicherUhr); clearTimeout(zeigUhr); for (const f of ab) f(); ab.length = 0; vor = null; for (const e of schilder) e.remove(); R.zuZweit(false); F.el.classList.remove('haelt'); },
    fokus: () => teile?.schule || F.el.querySelector('.fb-tk'), leer, groesse: () => { if (teile) tempoNeu(); },
    zurueck() { if (vor?.zu) { vor.zu(); F.ton('page'); return true; } return false; },
    taste(e) {
      const c = e.code, um = e.shiftKey; if (e.repeat && !['Comma', 'Period'].includes(c)) return false;
      switch (c) { case 'Comma': case 'Period': ruck(c === 'Period' ? 1 : -1, um); return true; case 'Slash': case 'Minus': case 'NumpadSubtract': stufe(-1); return true; case 'BracketRight': case 'NumpadAdd': stufe(1); return true; case 'KeyL': { const v = st.tempo === 0.25 ? 1 : 0.25; setzTempo(v); tempo.setz(v); if (R.zug) R.tempo = v; mal(); return true; } case 'KeyW': schleife(); return true; case 'KeyA': case 'KeyD': if (vor) return false; blaettere(c === 'KeyD' ? 1 : -1); return true; case 'KeyP': if (vor || !SCHOOLS[st.t]) return false; paar(!st.paar); F.ton('click'); return true; case 'KeyS': if (vor || !SCHOOLS[st.t]) return false; stell({ s: (st.s + 1) % 3 }); F.ton('click'); return true; }
      if (vor) return false; const q = R.moves().find(m => m.taste === c); if (q) { druck(q); F.ton('click'); return true; } return false;
    },
  };
  function uebernimm(a) { if (a.ids?.length) { st.ids = a.ids.slice(); const u = w?.unit(a.ids[0]); if (u) { st.t = u.u; st.gr = u.gr; st.nam = a.ids.length === 1 ? u.nam || '' : ''; st.s = a.s ?? (u.sc || 1); } } if (a.t && UNITS[a.t]) st.t = a.t; if (a.s !== undefined) st.s = a.s; if (a.gr !== undefined) st.gr = a.gr; if (a.nam !== undefined) st.nam = a.nam; if (!SCHOOLS[st.t]) st.s = 0; else if (a.t && a.s === undefined && !a.ids) st.s = st.s || 1; }
};
