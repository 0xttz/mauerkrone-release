// Kampagne: die gemalte Landtafel des Firngaus mit Stationen, Kapitelwimpeln und dem Auftragsbrief.
import { nachweis } from './menu-siegel.js';
import { h, roemisch, ruhig } from './menu-kit.js';
import { grund, banner, siegel } from './menu-malen.js';
import { T } from './feder.js';
import { landtafel, ORTE, kampagnenmass, schildbreite } from './menu-tafel.js';
import { rahmen, brief } from './menu-rahmen.js';
import { D, KAPITEL, STUFEN } from './menu-daten.js';
import { RANKS, WEEK } from '../data/balance.js';
import { fortschritt, ich } from './menu-stand.js';
import { missionStarten } from './menu-partie.js';

// Ort einer Mission: Schlüssel oder Name aus mission.ort, sonst aus Unterzeile, Karte und Briefen herausgelesen
const ZWEIT = { kaltenwart: 'zinnwart', salzburg: 'salzau' };
export function ortVon(mi, i) { const o = typeof mi.ort === 'string' ? mi.ort.toLowerCase() : ''; if (ORTE[ZWEIT[o] || o]) return ZWEIT[o] || o; const T = [mi.sub, mi.map?.name, mi.map?.gen?.name, mi.n, ...(mi.goals || []).map(z => z.txt), ...(mi.intro || []).map(t => t.txt)].filter(Boolean); for (const t of T) for (const [k, q] of Object.entries(ORTE)) if (t.includes(q.n)) return k; return Object.keys(ORTE)[i % 19] || 'marktbrugg'; }

// Siegel einer Station: rotes Wachs (geschafft), Bienenwachs (offen), graues Wachs (gesperrt)
export const marke = art => (g, w, H) => siegel(g, w / 2, H / 2, Math.min(w, H) / 2 - 2.5, { seed: Math.round(w), farbe: { fertig: '#8e2f25', offen: '#c39a45' }[art] || '#6a645a', bild: () => { } });

// Stationen über einem gemalten Bild: L [{ id, n, nr?, o: { n, x, y, b, gross }, art: 'fertig'|'offen'|'zu' }]. passe(w, h) → { f, oben } wie beim Bild darunter
export function stationen(m, feld, L, passe, waehle) {
  const gruppen = new Map(), S = L.map(({ id, n, o, art, nr: z }, i) => {
    const nr = z || String(i + 1), k = `${o.x},${o.y}`, M = grund(h('span.mm-marke', nr), marke(art), { rand: 2 });
    if (!gruppen.has(k)) gruppen.set(k, []);
    const mal = gruppen.get(k).push(i), erfolg = nachweis(fortschritt.von(id));
    return h('button.mm-station', { type: 'button', class: art + (mal > 1 ? ' zweite' : '') + (o.still ? ' still' : ''), title: erfolg ? n + ' · ' + erfolg : n, 'aria-description': erfolg, 'aria-label': `${nr}. ${n}${{ fertig: ', vollbracht', zu: ', noch verschlossen' }[art] || ''}`, onclick: () => waehle(i, true), onfocus: () => { if (m.perTaste) waehle(i); } }, M);
  });
  const lege = () => {
    const px = m.f || 1, { f, oben, links = 0 } = passe(feld.offsetWidth / px, feld.offsetHeight / px);
    S.forEach((e, i) => {
      const { x, y, b, gross } = L[i].o, s = schildbreite(L[i].o), bb = Math.max(b, s), r = q => q * f / 16 + 'rem';
      const gruppe = gruppen.get(`${x},${y}`), hoch = b * .62 + 34;
      // Drei Aufträge in Zinnwart. Links und rechts vom Schild sind zwei
      // Plätze, der dritte liegt über dem Tor. Auch die Pfeiltasten brauchen
      // getrennte Rechtecke statt drei deckungsgleicher Knöpfe.
      const platz = links && gruppe.length === 3 ? gruppe.indexOf(i) : -1;
      const rechts = platz === 2, mitte = platz === 1, unten = platz === 0 || rechts;
      const dx = rechts ? bb / 2 : 0, dy = unten ? hoch / 2 : 0;
      const mx = mitte ? bb / 2 : (bb - s) / 2 - (links ? 25 : 19), my = b * .62 + (gross ? 24 : 19) - dy;
      e.style.cssText = `left:${r(links + x - bb / 2 + dx)};top:${r(y + oben - b * .62 + dy)};width:${r(unten ? bb / 2 : bb)};height:${r(platz < 0 ? hoch : hoch / 2)};--mx:${r(mx)};--my:${r(my)}`;
      if (links) {
        e.dataset.ort = L[i].o.n;
        if (mitte) e.classList.remove('zweite');
        if (mitte || rechts) e.style.setProperty('--tor', r(mitte ? hoch / 4 : my - 22));
        e.style.setProperty('--siegelmass', r(42));
        e.style.setProperty('--ortmitte', r(bb / 2 - dx));
        e.style.setProperty('--schild', r(s + 2));
        e.style.setProperty('--schriftgrad', r(gross ? 20.4 : 17));
      }
    });
  }, RO = new ResizeObserver(lege); RO.observe(feld);
  return { S, raus: () => RO.disconnect(), zeig: i => S.forEach((e, j) => { e.classList.toggle('an', j === i); e.toggleAttribute('data-erst', j === i); }), taste: (e, brief) => { if (e.key === 'Enter' && e.target.classList?.contains('mm-station')) { brief.querySelector('[data-los]:not([disabled])')?.focus({ focusVisible: true }); return true; } } };
}
// Neuer Brief im Briefplatz, mit kurzem Aufflattern
export function legeBrief(B, neu) { const war = B.firstChild; B.replaceChildren(neu); if (war && !ruhig()) neu.animate({ opacity: [0.2, 1], transform: ['translateY(.75rem) rotate(.4deg)', 'none'] }, { duration: 160, easing: 'ease-out' }); }

// Erst der Ausgang von Labenau verrät, wer in Kargenstein sitzt.
function vorschau(mi) {
  if (mi.id === 'm10') return {
    ...mi, players: [], intro: mi.intro.filter(t => t.who === 'burgwart'),
    goals: [{ txt: 'Bei Nacht über die Steinmauer am Küchentor steigen' }, ...mi.goals.filter(z => z.opt)],
  };
  if (mi.id === 'm11') return { ...mi, intro: mi.intro.filter(t => t.who !== 'gerwig') };
  return mi;
}

// Nur wenn der Ablauf der Zeit allein zur Niederlage führt, läuft eine Frist.
function fristImBrief(blatt, mi, kopf) {
  const frist = f => f?.find(z => z.k === 'time' && !z.below && !z.hidden && !z.geheim);
  if (![mi, mi.leicht, mi.hard].some(m => frist(m?.fail))) return;
  const wahl = blatt.querySelector('.mm-stufe .wahl'), zeit = h('span.zahl', { 'aria-live': 'polite' });
  const zeige = () => {
    const stufe = STUFEN.find((_, i) => wahl?.children[i]?.getAttribute('aria-checked') === 'true')?.id;
    const variante = stufe === 1 ? mi.leicht : stufe === 3 ? mi.hard : null;
    const f = frist(variante?.fail ?? mi.fail);
    const dauer = f ? `${f.n / WEEK} ${f.n === WEEK ? 'Woche' : 'Wochen'} Zeit` : '';
    if (zeit.textContent !== dauer) zeit.textContent = dauer;
  };
  kopf.append(' ', zeit);
  // Die Wahl hat beim Klick wie beim Tastendruck zuerst ihren eigenen Stand aktualisiert.
  wahl?.addEventListener('click', zeige);
  wahl?.addEventListener('keydown', zeige);
  zeige();
}

// Nur im Firngau: die Ziele an den Kopf des Rollfelds setzen. Reden und Hörknopf
// bleiben zusammen, auch wenn der Brief später noch Zeilen aus dem Buch nachlädt.
function auftragsbrief(m, mi, optionen) {
  const blatt = brief(m, mi, optionen), text = blatt.querySelector('.mm-brieftext'), ziele = text.querySelector('.mm-ziele');
  if (!ziele) return blatt;
  text.prepend(h('div', [...text.querySelectorAll('.mm-anhoeren, .mm-rede')]));
  Object.assign(text.style, { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', readingFlow: 'grid-rows' });
  Object.assign(ziele.style, { gridRow: '1', paddingBottom: '.75rem', marginBottom: '.875rem', borderBottom: '1px solid var(--linie)' });
  const kopf = ziele.querySelector('h3');
  Object.assign(kopf.style, { marginTop: '0', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' });
  if (mi.lehrt) {
    kopf.textContent = mi.lehrt;
    const schritt = mi.goals.find(z => z.txt && !z.hidden && !z.geheim);
    if (schritt?.kurz) ziele.querySelector('li').append(h('i.leise', { style: { display: 'block', 'text-wrap': 'balance', 'font-weight': '400' } }, schritt.kurz));
  }
  fristImBrief(blatt, mi, kopf);
  return blatt;
}

export const kampagne = {
  mache(m, args = {}) {
    // Die Lehrzeit ist freiwillig: ihre Übungen und der erste richtige Auftrag stehen von Anfang an offen
    const LEHRZEIT = D.camp?.LEHRZEIT || [];
    const KAP = LEHRZEIT.length
      ? [{ id: 'lehrzeit', n: 'Lehrzeit', sub: 'Vier freiwillige Übungen: Dorf, Volk, Mauer und offene Feldschlacht', missionen: LEHRZEIT }, ...KAPITEL]
      : KAPITEL;
    let n = 0, b = 0; const alle = KAP.flatMap(k => k.missionen.map(mi => ({ mi, k, uebung: mi.kind === 'tutorial' }))), kap = KAP.filter(k => k.missionen[0]?.kind !== 'tutorial'), ids = alle.map(a => a.mi.id); alle.forEach((a, i) => { const f = !!fortschritt.von(ids[i]); a.nr = a.uebung ? 'abcdefgh'[b++] : String(++n); a.art = f ? 'fertig' : !i || a.uebung || alle[i - 1].uebung || fortschritt.von(ids[i - 1]) ? 'offen' : 'zu'; });
    // Ein ausdrücklicher Aufruf darf jeden Brief aufschlagen. Auf den Merkzettel
    // kommen nur spielbare Stationen, auch bei einer alten, gesperrten Auswahl.
    const letzte = alle.findLastIndex(a => a.art === 'fertig');
    const weiter = letzte < 0 ? alle.findIndex(a => !a.uebung) : Math.min(letzte + 1, alle.length - 1);
    const spielbar = i => i >= 0 && i < alle.length && alle[i].art !== 'zu';
    const gemerkt = ids.indexOf(fortschritt.zuletzt('kampagne')), nach = ids.indexOf(args.nach?.ref);
    let wahl = spielbar(gemerkt) ? gemerkt : weiter;
    if (spielbar(nach)) wahl = args.nach.win && spielbar(nach + 1) ? nach + 1 : nach;
    let nr = ids.indexOf(args.id);
    if (nr < 0) nr = wahl;
    const F0 = h('.mm-tafelbild'), P = h('.mm-stationen', { 'data-gruppe': true }), B = h('.mm-briefplatz'), W = h('.mm-wimpel', { role: 'tablist', 'aria-label': 'Kapitel' }), orte = alle.map(({ mi }, i) => ortVon(mi, i)), reise = orte.slice(1).map((o, i) => [orte[i], o, ids[i]]).filter(([a, b, id]) => a !== b && fortschritt.von(id)); grund(F0, (g, w, H) => landtafel(g, w, H, { reise, kampagne: true }), { s: 1 });
    const st = stationen(m, F0, alle.map(({ mi, nr, art }, i) => ({ id: mi.id, n: mi.lehrt ? `${mi.n} · ${mi.lehrt}` : mi.n, o: ORTE[orte[i]], art, nr })), kampagnenmass, (i, f) => waehle(i, f));
    const wort = k => `Kapitel ${roemisch(kap.indexOf(k) + 1)}`;
    const K = KAP.map((k, i) => {
      const liste = alle.filter(a => a.k === k), { uebung } = liste[0], zu = liste[0].art === 'zu';
      const stand = `${liste.filter(a => a.art === 'fertig').length} von ${liste.length}`;
      const ziel = () => uebung && alle[nr].k === k ? alle[nr] : liste.find(a => a.art === 'offen') || liste[0];
      const title = uebung ? [k.sub, ...liste.map(a => `${a.nr} · ${a.mi.lehrt}`)].join('\n') : k.sub;
      const hinweis = h('span', uebung ? ziel().mi.lehrt : stand);
      const knopf = h('button.mm-kapitel', { type: 'button', role: 'tab', class: zu ? 'zu' : '', title, onclick: () => waehle(alle.indexOf(ziel()), true) },
        h('small', uebung ? `${stand} Übungen` : wort(k)), h('b', k.n), hinweis);
      if (uebung) hinweis.style.textWrap = 'balance';
      const farbe = zu ? '#5a5248' : ['#6f6238', '#9b6b28', T.zinnober, T.lasur, T.moos, '#5d4860'][i % 6];
      const el = grund(knopf, (g, w, H) => banner(g, w, H, { farbe, seed: i + 2, schwanz: 'gabel', borte: zu ? '#8b8272' : true }), { rand: 1 });
      el.style.minWidth = '0';
      el.style.flexShrink = '1';
      return { el, zeig: aktiv => { knopf.setAttribute('aria-selected', aktiv); if (uebung) hinweis.textContent = ziel().mi.lehrt; } };
    });
    Object.assign(W.style, { alignItems: 'start', maxWidth: 'calc(100% - 32rem)' });
    W.append(...K.map(e => e.el));
    const zeig = i => {
      nr = i;
      const { mi, k, uebung, art } = alle[i], offen = art !== 'zu';
      if (offen) {
        wahl = i;
        if (fortschritt.zuletzt('kampagne') !== mi.id) fortschritt.zuletzt('kampagne', mi.id);
      }
      st.zeig(i);
      K.forEach((e, j) => e.zeig(KAP[j] === k));
      const auftrag = uebung ? `${k.n}, Übung ${k.missionen.indexOf(mi) + 1} von ${k.missionen.length}` : `${wort(k)}, Auftrag ${alle[i].nr}`;
      const rang = RANKS[(mi.players[0].rank ?? 1) - 1][ich.sex === 'f' ? 'f' : 'm'];
      legeBrief(B, auftragsbrief(m, offen ? mi : vorschau(mi), {
        zeile: `${offen ? '' : 'Vorschau · '}${auftrag} · ${rang}`, offen, wort: uebung ? 'Üben' : 'Aufbrechen',
        gesperrt: offen ? undefined : `Erst Auftrag ${alle[i - 1].nr} „${alle[i - 1].mi.n}“ erfüllen.`,
        los: stufe => missionStarten(m, mi, stufe),
      }));
    };
    const waehle = (i, fass) => {
      if (i !== nr) zeig(i);
      if (fass) st.S[i].focus({ preventScroll: true });
    };
    zeig(nr);
    const el = rahmen(m, { titel: 'Kampagne', unter: 'Das Firngau · Vom Landadel an den Hof des Königs', leib: [F0, P, W, B], tasten: [['← → ↑ ↓', 'Station wählen'], ['Eingabe', 'zum Brief']] }); P.append(...st.S); el.classList.add('mm-kampagne');
    const taste = e => {
      if (e.key === 'Enter' && e.target === st.S[nr] && !spielbar(nr)) {
        B.querySelector('.mm-brieftext').focus({ focusVisible: true });
        return true;
      }
      return st.taste(e, B);
    };
    return { el, fokus: () => st.S[nr], raus: st.raus, taste, merkzettel: () => ({ id: ids[wahl] }) };
  },
};
