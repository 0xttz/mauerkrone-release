// Einstellungen: fünf Reiter auf Brettern, daneben das Merkblatt mit allen Reglern. Wirkt sofort, gespeichert wird in game.set.
import { h, knopf, wahl, schalter, schieber, blaettern, zahl, bildlauf, MAC } from './menu-kit.js';
import { grund, brett, pergament, F } from './menu-malen.js';
import { rahmen, taste } from './menu-rahmen.js';
import { fortschritt } from './menu-stand.js';
import { SETTINGS } from '../game.js';
import { tastentafel } from './menu-tastentafel.js';
export { TASTEN } from './menu-tastentafel.js';

export const GUETE = [['low', 'Sparsam', 'Einfache Schatten, lichte Wiesen. Für ältere Rechner und lange Akkulaufzeit.'], ['medium', 'Mittel', 'Weiche Schatten und Glanz, etwas weniger Gras.'], ['high', 'Hoch', 'Alles an, volle Schärfe. Dafür ist das Spiel gemacht.'], ['ultra', 'Prächtig', 'Feinere Schatten, dichtere Wälder. Der Lüfter darf mitreden.']];

// Probelauf: drei Kamerafahrten durch die laufende Szene, danach ein ehrlicher Zettel
async function probelauf(m) {
  const s = m.seite, z = h('p', 'Es geht los'), W = h('.mm-probelauf', h('b', 'Probelauf'), z);
  s.el.style.visibility = 'hidden';
  m.oben.append(W);
  let r = null, abbauen;
  try {
    await bildlauf();
    if (m.seite !== s) return;
    if (m.probekulisse && !m.game.world) abbauen = await m.probekulisse((p, txt) => { z.textContent = txt; });
    if (m.seite !== s) return;
    s.deckt = false;
    m.el.classList.remove('deckt');
    r = await m.game.bench({ secs: 3, solange: () => m.seite === s, onStep: o => { z.textContent = o.n; } });
  } catch (e) { console.warn('Probelauf:', e); }
  finally {
    abbauen?.();
    W.remove();
    if (m.seite === s) { s.deckt = true; m.el.classList.add('deckt'); s.el.style.visibility = ''; }
  }
  if (m.seite !== s) return;
  if (!r) return void m.frage({ titel: 'Heute nicht', text: 'Der Probelauf braucht eine laufende Szene mit Grafik.', knoepfe: [[true, 'Schade', 'haupt']] }); const st = id => GUETE.find(g => g[0] === id)?.[1] || id;
  const ja = await m.frage({ titel: 'Ergebnis der Probefahrt', inhalt: h('div', h('table.tabelle', h('thead', h('tr', h('th', 'Blick'), h('th.r', 'Bilder je Sekunde'), h('th.r', 'langsamste'))), h('tbody', r.szenen.map(q => h('tr', h('td', q.n), h('td.r', zahl(q.fps)), h('td.r', `${zahl(1000 / q.p95)}`))))), h('p.leise', `Gemessen mit Stufe ${st(r.stufe)}${r.backend === 'webgl2' ? ', über die sparsame Ersatzgrafik' : ''}.`), h('p', r.rat ? `Rat des Rüstmeisters: Stufe „${st(r.rat)}“ passt besser zu diesem Rechner.` : 'Rat des Rüstmeisters: so lassen.')), knoepfe: r.rat ? [['rat', `Auf „${st(r.rat)}“ stellen`, 'haupt'], [null, 'So lassen']] : [[true, 'Gut so', 'haupt']] }); if (ja === 'rat') { m.game.set('quality', r.rat); m.zeige('einstellungen', { reiter: 'bild' }, 0); }
}

export const einstellungen = {
  mache(m, args = {}) {
    const g = m.game, S = () => g.settings, lies = k => (k.includes('.') ? S()[k.split('.')[0]]?.[k.split('.')[1]] : S()[k]), setz = k => v => g.set(k, v), Z = (n, d, e) => h('.mm-einst', h('span', h('b', n), d && h('small', d)), e);
    const an = (k, n, d) => Z(n, d, schalter(lies(k), setz(k), { name: n })), eins = (k, n, d, L) => { const hin = h('small', typeof d === 'function' ? d(lies(k)) : d); return h('.mm-einst', h('span', h('b', n), hin), wahl(L, lies(k), v => { g.set(k, v); if (typeof d === 'function') hin.textContent = d(v); }, { name: n })); }, regler = (k, n, d, a, b, s) => Z(n, d, schieber({ min: a, max: b, schritt: s, wert: lies(k), name: n, zeige: v => Math.round(v * 100) + ' %', on: k.startsWith('vol') ? setz(k) : undefined, fertig: v => { g.set(k, v); if (k === 'vol.sfx' || k === 'vol.master') g.play?.('click'); } }));
    const suche = h('input.feld', { type: 'text', role: 'searchbox', placeholder: 'Taste, Befehl oder Bauwerk suchen', 'aria-label': 'Taste, Befehl oder Bauwerk suchen', autocomplete: 'off', spellcheck: 'false', style: { width: '19rem' } });
    const R = {
      bild: ['Bild', () => [eins('quality', 'Grafikstufe', v => GUETE.find(q => q[0] === v)?.[2] || '', GUETE.map(q => q.slice(0, 2))), eins('scale', 'Auflösung', v => (v === 'full' ? 'Immer die ganze Schärfe, auch wenn es dann ruckelt.' : 'Wird es eng, sinkt kurz die Schärfe statt der Bildrate.'), [['auto', 'Angepasst'], ['full', 'Voll']]), eins('fps', 'Bildrate', v => (v > 60 ? 'Mehr Bilder, mehr Appetit auf Strom.' : v ? 'Weniger Bilder schonen den Akku.' : 'Im Gleichschritt mit dem Bildschirm.'), [[0, 'Automatisch'], [120, '120'], [60, '60'], [30, '30']]), eins('daylight', 'Tageszeit', 'Die Nächte sind hell genug zum Bauen.', [['cycle', 'Tag und Nacht'], ['day', 'Immer Tag']]), an('showFps', 'Bildrate anzeigen', 'Kleine Zahlen oben in der Ecke.'), an('shake', 'Erschütterungen', 'Das Bild wackelt, wenn Steine einschlagen.'), an('gore', 'Blessuren', 'Kleine rote Tupfer. Ohne sie fällt man trotzdem um.'), Z('Leistungstest', 'Drei Kamerafahrten, zehn Sekunden, ein ehrliches Ergebnis.', knopf('Probelauf', { on: () => probelauf(m) }))]],
      ton: ['Ton', () => [regler('vol.master', 'Gesamt', 'Alles zusammen.', 0, 1, 0.05), regler('vol.music', 'Musik', 'Laute, Fiedel und der eine mit der Trommel.', 0, 1, 0.05), regler('vol.sfx', 'Geräusche', 'Hämmer, Sägen, Hufe, Einschläge.', 0, 1, 0.05), regler('vol.voice', 'Stimmen', 'Truppen, Wachen, Volk und Ratgeber.', 0, 1, 0.05), regler('vol.amb', 'Umgebung', 'Wind, Vögel, Wasser, Marktgemurmel.', 0, 1, 0.05), an('speech', 'Rechnerstimme', 'Liest vor, wofür es noch keine Aufnahme gibt.')]],
      spiel: ['Spiel', () => [an('tips', 'Ratschläge', 'Mechthild meldet sich, wenn ihr etwas auffällt.'), eins('szenen', 'Zwischenszenen', v => (v === 'nie' ? 'Was darin gesagt wird, kommt als Sprechblase.' : 'Ein paar Augenblicke mitten in der eigenen Burg. Die Leertaste überspringt sie.'), [['neu', 'Beim ersten Mal'], ['immer', 'Immer'], ['nie', 'Nie']]), Z('Sicherung', 'Drei Stände im Wechsel, ganz von selbst.', blaettern([[0, 'nie'], [2, 'alle 2 Minuten'], [3, 'alle 3 Minuten'], [5, 'alle 5 Minuten'], [10, 'alle 10 Minuten']], lies('autosave'), setz('autosave'), { name: 'Sicherung' })), an('pauseOnBlur', 'Anhalten beim Wegsehen', 'Wechselst du das Fenster, wartet die Burg.'), an('confirmRaze', 'Vor dem Abriss nachfragen', 'Für alle, die schon einmal danebengeklickt haben.'), eins('healthBars', 'Lebensbalken', 'Über Truppen und Gebäuden.', [['hurt', 'Nur Verletzte'], ['all', 'Alle']]), an('grid', 'Raster beim Bauen', 'Zeigt die Kacheln unter dem Zeiger.'), Z('Fortschritt', 'Kampagne, Friedliche Jahre und Langer Weg.', knopf('Vergessen', { on: async () => { if (await m.frage({ titel: 'Alles vergessen?', text: 'Alle Siegel werden abgenommen. Deine Spielstände bleiben hängen.', knoepfe: [[true, 'Vergessen', 'haupt'], [null, 'Behalten']] })) { fortschritt.leeren(); g.keep?.('szenen', []); globalThis.szenen?.gesehen.clear(); m.melde('Vergessen. Was noch mal genau?'); } } }))]],
      bedienung: ['Bedienung', () => [regler('uiScale', 'Größe der Oberfläche', 'Für das Spiel und die Menüs.', 0.8, 1.4, 0.05), eins('pad', 'Zeigegerät', 'Zwei Finger schieben die Karte, ein Mausrad holt sie heran.', [['auto', 'Von selbst'], ['pad', 'Trackpad'], ['mouse', 'Maus']]), an('edge', 'Schieben am Bildrand', 'Der Zeiger stößt an, die Kamera folgt.'), regler('panSpeed', 'Tempo beim Schieben', null, 0.4, 2, 0.1), regler('zoomSpeed', 'Tempo beim Nähern', null, 0.4, 2, 0.1), an('invert', 'Nähern umkehren', 'Rad und Trackpad andersherum.'), an('rotInvert', 'Drehen umkehren', 'Links wird rechts. Beim Drehen, nicht politisch.'), an('colorblind', 'Farbsehhilfe', 'Eigene, Verbündete und Gegner in festen, gut trennbaren Farben.')]],
      tasten: ['Tasten', () => [tastentafel(g, suche.value)]],
    };
    let r = R[args.reiter] ? args.reiter : 'bild', lesestelle = null;
    const B = h('.mm-merkblatt.rollen', { role: 'tabpanel' });
    const T = Object.entries(R).map(([k, [n]], i) => grund(h('button.mm-reiter', {
      type: 'button', role: 'tab', data: { k }, onclick: () => zeig(k),
      onfocus: () => { if (m.perTaste && k !== r) zeig(k); },
    }, n), (c, w, H) => brett(c, w, H, { seed: i * 9 + 4, spitz: H * 0.36, farben: ['#73512f', F.eicheD, F.eicheH], naegel: [[16, H * 0.3, 3.4], [16, H * 0.64, 3.4]] }), { rand: 2 }));
    const anfang = knopf('Alles auf Anfang', { art: 'still', on: async () => {
      if (await m.frage({ titel: 'Alles auf Anfang?', text: 'Alle Regler springen auf die Werte zurück, die der Hersteller für vernünftig hielt.', knoepfe: [[null, 'Lassen'], [true, 'Zurücksetzen', 'haupt']] })) {
        g.apply?.({ ...SETTINGS, vol: { ...SETTINGS.vol }, fps: 0, pad: 'auto' });
        zeig(r);
      }
    } });
    const el = rahmen(m, {
      titel: 'Einstellungen', unter: 'Alles wirkt sofort',
      leib: [h('.mm-reiterbretter', { role: 'tablist', 'aria-label': 'Einstellungen', 'aria-orientation': 'vertical' }, T),
        grund(h('.mm-merkplatz', B), (c, w, H) => pergament(c, w, H, { seed: 31, rand: 7 }), { rand: 8 })],
      knoepfe: [anfang],
    });
    el.classList.add('mm-einstellungen');
    const unter = el.querySelector('.mm-unter'), hilfe = el.querySelector('.mm-tasten');
    const fokus = () => T.find(e => e.dataset.k === r);
    const seiten = () => taste(MAC ? 'fn ↑ ↓' : 'Bild↑ Bild↓', 'blättern');
    function hinweise() {
      if (r !== 'tasten') return;
      const hier = document.activeElement;
      const griffe = hier === suche ? [taste('Eingabe', 'ins Blatt'), seiten()]
        : hier === B ? [taste('↑ ↓', 'lesen'), seiten(), taste('←', 'zu den Reitern'), taste('Tab', 'zur Suche')]
        : [taste('↑ ↓', 'Reiter wählen'), taste('→', 'ins Blatt'), seiten()];
      hilfe.replaceChildren(...griffe, taste('Esc', suche.value ? 'alle Tasten' : 'zurück'));
    }
    el.addEventListener('focusin', hinweise);
    function zeig(k) {
      r = k;
      const liest = k === 'tasten';
      for (const e of T) {
        e.setAttribute('aria-selected', e.dataset.k === k);
        e.toggleAttribute('data-erst', e.dataset.k === k);
      }
      B.dataset.r = k;
      B.tabIndex = liest ? 0 : -1;
      B.setAttribute('aria-label', R[k][0]);
      B.style.setProperty('--fokus', liest ? 'var(--zinnober-dunkel)' : '');
      suche.value = '';
      lesestelle = null;
      if (liest) {
        anfang.replaceWith(suche);
        unter.textContent = 'Tasten · → nacheinander · + zusammen';
        hinweise();
      } else {
        suche.replaceWith(anfang);
        unter.textContent = 'Alles wirkt sofort';
        hilfe.replaceChildren(taste('↑ ↓', 'wandern'), taste('← →', 'verstellen'), taste('Esc', 'zurück'));
      }
      B.replaceChildren(...R[k][1]());
      B.scrollTop = 0;
    }
    zeig(r);

    function suchen() {
      // Nach einem Blick in die Suche am alten Absatz weiterlesen.
      lesestelle ??= B.scrollTop;
      B.replaceChildren(tastentafel(g, suche.value));
      B.scrollTop = suche.value ? 0 : lesestelle;
      if (!suche.value) lesestelle = null;
      hinweise();
    }
    suche.addEventListener('input', suchen);
    const hin = e => e.focus({ preventScroll: true, focusVisible: true });
    function zurueck() {
      if (m.dialog || r !== 'tasten' || !suche.value) return false;
      suche.value = '';
      suchen();
      hin(B);
      return true;
    }
    function blatt(e) {
      if (m.dialog) return false;
      const t = e.target, k = e.key;
      if (r !== 'tasten') {
        if (k !== 'ArrowRight' || !T.includes(t)) return false;
        const z = B.querySelector('button:not([tabindex="-1"]),[tabindex="0"],input');
        if (!z) return false;
        hin(z);
        return true;
      }
      if (t !== B && t !== suche && t !== fokus()) return false;
      if (t === suche) {
        if (['Enter', 'ArrowUp', 'ArrowDown'].includes(k)) { hin(B); return true; }
        if (k !== 'PageUp' && k !== 'PageDown') return false;
      } else if (k.length === 1 && k !== ' ' && !e.isComposing) {
        hin(suche);
        suche.value = k;
        suchen();
        return true;
      }
      if (t === fokus() && ['ArrowRight', 'Enter', ' ', 'ArrowDown'].includes(k)) { hin(B); return true; }
      if (t === B && k === 'ArrowLeft') { hin(fokus()); return true; }
      if (t === B && k === 'ArrowRight') { if (!e.repeat) hin(suche); return true; }
      const seite = B.clientHeight * 0.85, schritt = B.clientHeight / 8;
      if (k === 'Home') B.scrollTop = 0;
      else if (k === 'End') B.scrollTop = B.scrollHeight;
      else if (k === 'PageDown' || k === 'PageUp') B.scrollTop += k === 'PageDown' ? seite : -seite;
      else if (t === B && k === ' ') B.scrollTop += e.shiftKey ? -seite : seite;
      else if (t === B && (k === 'ArrowDown' || k === 'ArrowUp')) B.scrollTop += k === 'ArrowDown' ? schritt : -schritt;
      else return false;
      hin(B);
      return true;
    }
    return { el, fokus, merkzettel: () => ({ reiter: r }), taste: blatt, zurueck };
  },
};
