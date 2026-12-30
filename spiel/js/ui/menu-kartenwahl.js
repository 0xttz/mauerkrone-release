// Kartenschrank für Freies Bauen und Gefecht. Die Werkstatt liest und prüft die Mappe.
// Gesucht wird nach Namen, gewählt und gestartet wird immer über die Kennung.
import { h, zeichen, wahl, fass, spring } from './menu-kit.js';
import { KARTEN } from './menu-daten.js';
import { bildchen } from './menu-karten.js';

const stil = `
.mm-kartenfach { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.mm-kartenfach .mm-blaetter { flex: 1; }
.mm-kartenfach [data-karte] { min-width: 0; scroll-margin-block: 1.75rem; }
.mm-kartenfach [data-karte] b, .mm-gefecht .mm-kartenname h2 { overflow-wrap: anywhere; min-width: 0; }
.mm-kartenfach .mm-kartenblatt { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr auto; }
.mm-kartenfach .mm-kartenblatt small { display: flex; align-items: center; justify-content: center; gap: .375rem; }
.mm-kartenfach .mm-eigen { color: var(--zinnober-dunkel); }
.mm-kartensuche { display: flex; align-items: center; justify-content: space-between; gap: .625rem; margin: 0 1.375rem .625rem .625rem; }
.mm-kartensuche .wahl { flex: none; }
.mm-kartensuche .wahl button { white-space: nowrap; }
.mm-kartensuchfeld { display: flex; align-items: center; position: relative; min-width: 0; flex: 1; max-width: 20rem; }
.mm-kartensuche .feld { min-width: 0; padding-right: 2rem; }
.mm-kartensuchfeld button { position: absolute; right: 0; width: 2rem; height: 100%; color: var(--zinnober-dunkel); }
.mm-kartensuchfeld button:not([hidden]) { display: grid; place-items: center; }
.mm-kartensuche output { flex: 1; font-weight: 500; color: var(--pergament-hell); }
.mm-kartenleer { grid-column: 1 / -1; padding: 1rem 0; text-align: center; font-weight: 700; }
.mm-gefecht .mm-kartenbild[hidden] { display: none; }
.mm-gefecht:has(.mm-kartensuche) .mm-kartenplatz .mm-kartenbild { flex: 0 1 21rem; width: auto; min-height: 0; }
.mm-gefecht:has(.mm-kartensuche) .mm-kartenplatz .mm-kartenbild > canvas { position: absolute; inset: 0; }
.mm-kartenplatz .mm-kartenfach { flex: 1; min-height: 4.5rem; --fokus: var(--zinnober-dunkel); }
.mm-kartenplatz .mm-kartenfach:has(.mm-kartensuche) { min-height: 10.5rem; }
.mm-kartenplatz .mm-kartensuche { margin: 0 0 .25rem; gap: .375rem; }
.mm-kartenplatz .mm-kartensuche .wahl button { padding-inline: .5rem; gap: .25rem; }
.mm-kartenplatz .mm-kartensuche .feld { padding-left: .5rem; font-size: 1rem; }
.mm-kartensuche + .mm-kleinkarten { grid-template-columns: minmax(0, 1fr); gap: .125rem; padding-inline: .25rem .5rem; }
.mm-kartensuche + .mm-kleinkarten button { display: flex; align-items: center; gap: .625rem; padding: .25rem; aspect-ratio: auto; box-shadow: inset 0 -1px var(--linie); }
.mm-kartensuche + .mm-kleinkarten button:hover { transform: none; background: var(--mulde); }
.mm-kartensuche + .mm-kleinkarten button[aria-selected=true] { background: #ffe8ad88; box-shadow: inset 0 0 0 .125rem var(--zinnober); }
.mm-kartensuche + .mm-kleinkarten :is(.mm-karte,.mm-wurf) { flex: none; width: 3rem; height: 3rem; box-shadow: 0 0 0 1px #5a3d20; }
.mm-kartensuche + .mm-kleinkarten b { text-align: left; flex: 1; line-height: 1.1; }
.mm-kartensuche + .mm-kleinkarten small { color: var(--text-leise); white-space: nowrap; margin-right: .25rem; }
`;

export function kartenFuer(bau) {
  const karten = KARTEN.filter(k => bau || k.platz > 1);
  // Wie bisher: im Freien Bauen zuerst die Einzelkarten.
  return bau ? karten.sort((a, b) => (a.platz > 1) - (b.platz > 1)) : karten;
}

const gleich = (a, b) => a === b || (a?.eigen && b?.eigen && JSON.stringify(a.gen) === JSON.stringify(b.gen));
const klein = s => s.normalize('NFC').toLowerCase().replaceAll('ß', 'ss');
const schlicht = s => s.normalize('NFD').replace(/\p{M}/gu, '');
const umschrift = s => s.replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue');

export function kartenwahl({ bau, st, karten, mut, nimm, wuerfeln, geaendert, zurueck }) {
  const fach = h('.mm-kartenfach', h('style', stil));
  const liste = h(bau ? '.mm-blaetter.rollen' : '.mm-kleinkarten.rollen', { role: 'listbox', 'aria-label': 'Karten' });
  const art = bau ? 'mm-kartenblatt' : 'mm-kleinkarte';
  const wurf = h('button', { type: 'button', class: art + ' wurf', data: { karte: 'neu' }, title: 'Unbekanntes Land', 'aria-label': 'Unbekanntes Land würfeln', onclick: wuerfeln },
    h('span.mm-wurf', zeichen('wuerfel', bau ? 3.5 : 2.125)), bau && h('b', 'Unbekanntes Land'), bau && h('small', 'selbst gewürfelt'));
  const leer = h('.mm-kartenleer', { role: 'status' }, 'Keine Karte gefunden.');
  let eigene = !!zurueck?.eigene, treffer, blaetter;
  const zahl = h('span'), stand = h('output', { 'aria-live': 'polite' });
  const quelle = wahl([[false, 'Alle'], [true, [zeichen('feder', 1), 'Eigene', zahl]]], eigene, v => {
    eigene = v;
    filtern();
    zeige('nearest');
  }, { name: 'Kartenauswahl' });
  const suche = h('input.feld', { type: 'text', placeholder: bau ? 'Karte suchen' : 'Suchen', 'aria-label': 'Karte suchen', spellcheck: 'false', autocomplete: 'off', value: zurueck?.suche, oninput: () => filtern() });
  const loeschen = h('button', { type: 'button', 'aria-label': 'Suche löschen', onclick: () => { leeren(); fass(suche); } }, zeichen('kreuz', 1));
  const zeile = h('.mm-kartensuche', quelle, bau && stand, h('.mm-kartensuchfeld', suche, loeschen));
  fach.append(liste);

  // Bei einer Ablage im zweiten Fenster die übrigen, teils noch in Arbeit
  // befindlichen Kartenbilder behalten.
  const bilder = new WeakMap();
  function blatt(k, name, mitNamen) {
    const platz = k.platz === 1 ? 'eine Burg' : k.platz + ' Burgen';
    const titel = [name, k.eigen && 'Eigene Karte', platz, k.size + ' × ' + k.size].filter(Boolean).join(' · ');
    const feder = k.eigen && h('span.mm-eigen', zeichen('feder', 1));
    if (!bilder.has(k)) bilder.set(k, bildchen(k, { size: bau ? 320 : 160, faul: true }));
    return h('button', { type: 'button', class: art, role: 'option', data: { karte: k.id }, title: titel, 'aria-label': name, onclick: () => nimm(k.id) },
      bilder.get(k), mitNamen && h('b', name),
      bau ? h('small', feder, [k.eigen ? platz : mut[k.diff], k.size + ' × ' + k.size].filter(Boolean).join(k.eigen ? ' · ' : ', ')) : mitNamen && [feder, h('small', platz)]);
  }

  function aufbauen() {
    const n = karten.filter(k => k.eigen).length;
    zahl.textContent = n ? String(n) : '';
    if (n && !zeile.parentNode) {
      liste.before(zeile);
      if (!bau) wurf.append(h('b', 'Unbekanntes Land'));
    } else if (!n) {
      zeile.remove();
      if (!bau) wurf.querySelector('b')?.remove();
      eigene = false;
      quelle.setz(false);
      suche.value = '';
    }
    const namen = new Map();
    for (const k of karten) {
      const name = klein(k.n);
      if (!namen.has(name)) namen.set(name, []);
      namen.get(name).push(k);
    }
    blaetter = new Map(karten.map(k => {
      const L = namen.get(klein(k.n));
      const name = L.length > 1 ? k.n + ' · ' + (L.indexOf(k) + 1) : k.n;
      return [k.id, blatt(k, name, bau || n > 0)];
    }));
    filtern();
  }

  function filtern() {
    const wort = klein(suche.value.trim()), kurz = schlicht(wort), lang = umschrift(wort);
    treffer = karten.filter(k => {
      if (eigene && !k.eigen) return false;
      const name = klein(k.n);
      return !wort || schlicht(name).includes(kurz) || umschrift(name).includes(lang);
    });
    const kinder = treffer.map(k => blaetter.get(k.id));
    if (!eigene && !wort) kinder.push(wurf);
    liste.replaceChildren(...(kinder.length ? kinder : [leer]));
    liste.scrollTop = 0;
    loeschen.hidden = !suche.value;
    stand.textContent = wort && treffer.length ? treffer.length + ' Treffer' : '';
    markieren();
  }
  function markieren() {
    for (const e of liste.children) if (e.dataset.karte) e.setAttribute('aria-selected', e.dataset.karte === st.karte);
    geaendert();
  }
  const gewaehlt = () => liste.querySelector('[aria-selected=true]');
  const zeige = block => gewaehlt()?.scrollIntoView({ block });
  function leeren() { suche.value = ''; filtern(); zeige('nearest'); }
  function blaettern(d) {
    if (!treffer.length) return;
    const i = treffer.findIndex(k => k.id === st.karte);
    nimm(treffer[i < 0 ? (d > 0 ? 0 : treffer.length - 1) : (i + d + treffer.length) % treffer.length].id);
    zeige('nearest');
  }
  function taste(e) {
    if (!zeile.isConnected || e.isComposing) return false;
    const t = e.target, key = e.key;
    if (t !== suche && key === '/') { fass(suche); suche.select(); return true; }
    if (t === suche && ['ArrowDown', 'ArrowUp', 'Enter'].includes(key)) {
      const ziel = key === 'ArrowUp' ? blaetter.get(treffer.at(-1)?.id) : blaetter.get(treffer[0]?.id);
      if (ziel) { fass(ziel); if (key === 'Enter') ziel.click(); }
      return true;
    }
    if (liste.contains(t)) {
      if (key === 'Home' || key === 'End') { fass(key === 'Home' ? liste.firstElementChild : liste.lastElementChild); return true; }
      if (key.startsWith('Arrow')) {
        if (spring(liste, key)) return true;
        if (key === 'ArrowUp') { fass(suche); return true; }
      }
    }
    return false;
  }

  // Das Hauptmenü lädt die Werkstatt asynchron. Erst nach ihrem eigenen Speicher-
  // Listener die bereits geprüften Einträge übernehmen, auch bei späterer Ankunft.
  let beendet = false, lesen, ablage;
  const inhalt = () => { try { return localStorage.getItem('mk.karten'); } catch { return null; } };
  function abgleich() {
    const alt = new Map(karten.map(k => [k.id, k]));
    const neu = kartenFuer(bau).map(k => gleich(alt.get(k.id), k) ? alt.get(k.id) : k);
    if (neu.length === karten.length && neu.every((k, i) => k === karten[i])) return;
    const vorher = alt.get(st.karte), nachher = neu.find(k => k.id === st.karte);
    const fokus = document.activeElement, imFach = fach.contains(fokus), oben = liste.scrollTop;
    karten = neu;
    aufbauen();
    liste.scrollTop = oben;
    if (imFach && !fokus.isConnected) {
      const ziel = blaetter.get(fokus.dataset.karte);
      fass(ziel?.isConnected ? ziel : zeile.isConnected ? suche : liste.firstElementChild);
    }
    if (vorher !== nachher) {
      geaendert(true);
      if (!vorher) zeige('center');
    }
  }
  function nachlesen() {
    if (!lesen) return false;
    const neu = inhalt();
    if (neu !== ablage) { lesen(); ablage = neu; }
    abgleich();
    return true;
  }
  function speicher(e) {
    if (e.key !== 'mk.karten' && e.key !== null) return;
    if (e.key === null) lesen(); // Auch localStorage.clear() im anderen Fenster.
    ablage = e.newValue;
    abgleich();
  }
  function beobachten() {
    aufbauen();
    return import('./menu-werkstatt.js').then(w => {
      if (beendet) return;
      lesen = w.mappeLesen;
      nachlesen();
      geaendert();
      window.addEventListener('storage', speicher);
      window.addEventListener('focus', nachlesen);
    }, () => { /* Vorlagen bleiben auch ohne die Werkstatt spielbar. */ });
  }
  return {
    el: fach, beobachten, markieren, zeige, blaettern, taste, gewaehlt, nachlesen,
    finde: id => karten.find(k => k.id === id),
    get bereit() { return !!lesen; },
    get treffer() { return treffer; },
    merkzettel: () => ({ eigene, suche: suche.value }),
    fokus: () => (eigene || suche.value) && (gewaehlt() || suche),
    zurueck: () => { if (!suche.value || !fach.contains(document.activeElement)) return false; leeren(); fass(suche); return true; },
    raus: () => { beendet = true; window.removeEventListener('storage', speicher); window.removeEventListener('focus', nachlesen); }
  };
}
