// Laden und Speichern: Spielstände hängen als gerahmte Bilder an der Wand, das gewählte liegt vergrößert auf dem Tisch.
import { h, knopf, zeichen, MAC } from './menu-kit.js';
import { grund, pergament, zug, feder, nagel, siegel, mix } from './menu-malen.js';
import { landbild } from './menu-bilder.js';
import { rahmen, taste } from './menu-rahmen.js';
import { standort, lage } from './menu-standlage.js';

const FAECHER = Array.from({ length: 12 }, (_, i) => 's' + (i + 1)), LEER = { neu: 1, slot: null, name: '', info: {} };
const tag = (d, kurz) => {
  const x = new Date(d);
  if (d == null || !Number.isFinite(+x)) return '';
  const heute = new Date(), t = Math.round((new Date(heute.toDateString()) - new Date(x.toDateString())) / 864e5), uhr = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(x);
  return t === 0 ? `Heute, ${uhr} Uhr` : t === 1 ? `Gestern, ${uhr} Uhr` : `${new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', ...(x.getFullYear() !== heute.getFullYear() ? { year: 'numeric' } : {}) }).format(x)}${kurz ? '' : `, ${uhr} Uhr`}`;
};
const selbst = s => /^auto|^quick/.test(s.slot || ''), art = s => (/^auto/.test(s.slot) ? 'Automatisch' : s.slot === 'quick' ? 'Schnellspeicher' : 'Manuell');
export const titelVon = s => (!selbst(s) && s.name) || standort(s).titel;
const bezeichnung = s => { const wann = tag(s.date); return `„${titelVon(s)}“` + (wann ? ` (${wann})` : ''); };
const urls = new WeakMap(), quelle = t => { if (!t || typeof t === 'string') return t; let u = urls.get(t); if (!u) urls.set(t, u = URL.createObjectURL(t)); return u; };
// Vorschaubild; ohne gespeichertes Bild malt der Hofmaler nach Gedächtnis
const bild = s => (s.thumb ? h('img.mm-standbild', { src: quelle(s.thumb), alt: '' }) : grund(h('.mm-standbild'), (g, w, H) => landbild(g, w, H, { wo: ['tal', 'flach', 'wald', 'see'][titelVon(s).length % 4], zeit: s.info?.season ?? 1, seed: (s.date || 7) % 97, motiv: ['burg', 'dorf', 'brot', 'markt'][titelVon(s).length % 4] })));

const leiste = (seed, leer) => (g, w, H) => { // geschnitzter Rahmen mit Schnur und Nagel
  const o = 26, b = 13; feder(g, [[w * 0.2, o + 4], [w / 2, 6], [w * 0.8, o + 4]], 1.8, '#c9a86a', seed, false); nagel(g, w / 2, 6, 4.4); g.save(); g.shadowColor = 'rgba(4,2,1,.7)'; g.shadowBlur = 12; g.shadowOffsetY = 7; g.fillStyle = '#1a110a'; g.fillRect(3, o, w - 6, H - o - 6); g.restore(); const seiten = [[[3, o], [w - 3, o], [w - 3 - b, o + b], [3 + b, o + b]], [[w - 3, o], [w - 3, H - 6], [w - 3 - b, H - 6 - b], [w - 3 - b, o + b]], [[w - 3, H - 6], [3, H - 6], [3 + b, H - 6 - b], [w - 3 - b, H - 6 - b]], [[3, H - 6], [3, o], [3 + b, o + b], [3 + b, H - 6 - b]]], hell = [0.2, -0.24, -0.34, 0.06], gold = leer ? '#5b4330' : '#8a5f33';
  seiten.forEach((P, i) => { const f = hell[i] > 0 ? mix(gold, '#ffe9b8', hell[i]) : mix(gold, '#120a05', -hell[i]); zug(g, P, true); g.save(); g.clip(); g.fillStyle = f; g.fillRect(0, 0, w, H); g.globalAlpha = 0.35; for (let k = 0; k < 7; k++) { const q = (k + 0.5) / 7 * b; i % 2 ? feder(g, [[(i === 1 ? w - 3 - q : 3 + q), o], [(i === 1 ? w - 3 - q : 3 + q), H]], 0.8, '#2a180a', k + i, false) : feder(g, [[0, i ? H - 6 - q : o + q], [w, i ? H - 6 - q : o + q]], 0.8, '#2a180a', k + i, false); } g.restore(); zug(g, P, true); g.lineWidth = 1.2; g.strokeStyle = '#150c06'; g.stroke(); }); if (!leer) { g.lineWidth = 2.2; g.strokeStyle = '#d9a441'; g.strokeRect(3 + b - 2.2, o + b - 2.2, w - 6 - 2 * b + 4.4, H - o - 6 - 2 * b + 4.4); g.lineWidth = 0.8; g.strokeStyle = '#4a2c0c'; g.strokeRect(3 + b - 3.6, o + b - 3.6, w - 6 - 2 * b + 7.2, H - o - 6 - 2 * b + 7.2); }
};

function seite(m, sichern) {
  const g = m.game, W = h('.mm-galeriewand.rollen', { 'data-gruppe': true }), B = h('.mm-briefplatz'), w = g.world; let L = [], nr = -1, S = [], schreibt = false;
  const jetzt = sichern && { ...LEER, info: g.standInfo(), feldschlacht: g.setup?.mission?.id === 'field' || !!g.setup?.mission?.feldSchlacht }, hier = jetzt && standort(jetzt);
  const vorschlag = hier ? [g.setup?.kind === 'sturm' ? hier.titel : g.setup?.mission?.n || hier.titel, hier.zeit].filter(Boolean).join(', ') : '', entwuerfe = new Map();
  const angaben = s => {
    const { partie, ort, zeit, dauer } = standort(s), { werte, bau, auftrag } = lage(s.info || {});
    const titel = sichern ? '' : titelVon(s), zeigeOrt = ort && ort !== titel, Z = (n, v) => v && [h('dt', n), h('dd', v)];
    const wo = zeigeOrt && zeit ? Z('Ort und Zeit', `${ort} · ${zeit}`) : zeigeOrt ? Z('Ort', ort) : Z('Datum', zeit);
    return h('dl.mm-angaben', { style: { 'grid-template-columns': 'max-content minmax(0, 1fr)', 'overflow-wrap': 'anywhere', 'line-height': '1.2', 'row-gap': sichern ? '.1875rem' : '.25rem', 'margin-top': sichern ? '0' : '.5rem' } },
      Z('Partie', partie !== titel && partie), wo, Z('Lage', werte), Z('Bauabschnitt', bau),
      Z('Auftrag', auftrag), Z('Spielzeit', dauer), Z('Gespeichert', sichern && !s.neu && tag(s.date)));
  };
  const umbruch = text => h('span', { style: { 'overflow-wrap': 'anywhere' } }, text);
  const laden = s => { if (!schreibt) m.lade(s.slot, s); };
  const weg = async s => {
    if (schreibt || m.dialog || !(await m.frage({ titel: 'Spielstand löschen?', text: umbruch(`${bezeichnung(s)} wird endgültig gelöscht.`), knoepfe: [[null, 'Abbrechen'], [true, 'Löschen', 'gefahr']] }))) return;
    schreibt = true;
    try { await g.removeSave(s.slot); entwuerfe.delete(s.slot); await hole(Math.max(0, nr - 1)); }
    finally { schreibt = false; }
  };
  const ablegen = async (s, name) => {
    if (schreibt || m.dialog) return;
    let slot = s.slot;
    if (s.neu || selbst(s)) {
      slot = FAECHER.find(f => !L.some(q => q.slot === f));
      if (!slot) return m.frage({ titel: 'Alle zwölf Speicherplätze sind belegt', text: 'Wähle einen manuellen Spielstand aus und überschreibe oder lösche ihn.', knoepfe: [[true, 'Verstanden', 'haupt']] });
    } else if (!(await m.frage({ titel: 'Spielstand überschreiben?', text: umbruch(`Die laufende Partie ersetzt ${bezeichnung(s)}.`), knoepfe: [[null, 'Abbrechen'], [true, 'Überschreiben', 'haupt']] }))) return;
    schreibt = true;
    try {
      const ok = await g.save(slot, name.trim() || vorschlag);
      if (m.seite?.el !== el) return;
      m.melde(ok === 'fluechtig' ? 'Nur bis zum Schließen des Tabs gespeichert.' : ok ? 'Spielstand gespeichert.' : 'Speichern fehlgeschlagen.');
      if (ok) m.back();
    } finally { schreibt = false; }
  };
  const waehle = i => {
    if (nr === i) return;
    nr = i; const s = L[i]; S.forEach((e, k) => { e.classList.toggle('an', k === i); e.toggleAttribute('data-erst', k === i); e.setAttribute('aria-pressed', String(k === i)); });
    if (!s) { B.replaceChildren(); return; }
    const neu = s.neu || selbst(s), feld = sichern && h('input.feld', {
      type: 'text', maxlength: 60, value: entwuerfe.get(s.slot) ?? (neu ? vorschlag : s.name || vorschlag), 'aria-label': 'Name des Spielstands', spellcheck: 'false',
      oninput: e => entwuerfe.set(s.slot, e.target.value),
      onkeydown: e => {
        if (e.isComposing || e.key.startsWith('Arrow')) { e.stopPropagation(); return; }
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) ablegen(s, feld.value); }
      },
    });
    const vorschau = h('.mm-standgross', bild(s.neu ? jetzt : s), !neu && grund(h('span.mm-standsiegel', { title: 'Manuell gespeichert' }), (c, b, H) => siegel(c, b / 2, H / 2, b / 2 - 3, { seed: i + 3 })));
    B.replaceChildren(grund(h('.mm-brief.mm-stand', vorschau,
      sichern ? h('label.mm-namensfeld', h('span', 'Name des Spielstands'), feld) : h('h2', h('span', { title: titelVon(s), style: { display: '-webkit-box', '-webkit-line-clamp': '2', '-webkit-box-orient': 'vertical', 'overflow-wrap': 'anywhere', overflow: 'hidden' } }, titelVon(s))),
      sichern ? selbst(s) && h('.unterzeile', s.slot === 'quick' ? 'Der Schnellspeicher bleibt erhalten.' : 'Die automatische Sicherung bleibt erhalten.') : h('.unterzeile', [art(s), tag(s.date)].filter(Boolean).join(' · ')),
      h('.mm-brieftext.rollen', angaben(s.neu ? jetzt : s)),
      h('.mm-brieffuss', s.neu ? h('span') : knopf('Löschen', { art: 'still', bild: 'korb', on: () => weg(s) }),
        knopf(!sichern ? 'Laden' : neu ? 'Speichern' : 'Überschreiben', { art: 'haupt gross', on: () => sichern ? ablegen(s, feld.value) : laden(s), 'data-los': true }))),
    (c, b, H) => pergament(c, b, H, { seed: 12, rand: 7, falten: 0 }), { rand: 9 }));
  };
  const hole = async (i = 0) => {
    L = await g.saves?.() || [];
    const anzahl = L.filter(s => !selbst(s)).length;
    el.querySelector('.mm-unter').textContent = sichern ? `${anzahl} von ${FAECHER.length} manuellen Speicherplätzen belegt` : L.length ? 'Neueste Spielstände zuerst' : '';
    if (sichern) L = [LEER, ...L.filter(s => !selbst(s)), ...L.filter(selbst)];
    S = L.map((s, k) => h('button.mm-rahmenbild', {
      type: 'button', class: s.neu ? 'neu' : '', style: { 'grid-template-columns': 'minmax(0, 1fr)' }, 'aria-label': s.neu ? 'Neuer Spielstand' : [titelVon(s), art(s), tag(s.date)].filter(Boolean).join(', '),
      onclick: () => { waehle(k); S[k].focus({ preventScroll: true }); }, ondblclick: () => { if (!sichern) laden(s); }, onfocus: () => waehle(k),
    }, grund(h('span.mm-holzrahmen', s.neu ? h('span.mm-standbild.frei', zeichen('plus', 2.5), h('b', 'Neuer Spielstand')) : bild(s)), leiste(k + 2, s.neu)),
    grund(h('span.mm-schildchen', { style: { 'max-width': 'calc(100% - .5rem)', 'min-width': 'min(11rem, 95%)' } }, h('b', s.neu ? 'Laufende Partie' : titelVon(s)), h('small', s.neu ? vorschlag : [art(s), tag(s.date, true)].filter(Boolean).join(' · '))), (c, b, H) => pergament(c, b, H, { seed: k * 3 + 5, rand: 3, riss: 0.5 }), { rand: 3 })));
    W.style.right = S.length ? '' : '1.75rem';
    W.replaceChildren(...(S.length ? S : [h('.mm-leerwand', h('h2', 'Noch kein Spielstand'), h('p', w ? 'Speichere deine Partie, um sie später hier fortzusetzen.' : 'Drücke im Spiel Esc und wähle „Speichern“. Hier kannst du die Partie später fortsetzen.'), knopf(w ? 'Jetzt speichern' : 'Zur Kampagne', { art: 'haupt', on: () => w ? m.open('speichern', { ersetzt: true }) : m.open('kampagne'), 'data-erst': true }))]));
    nr = null; waehle(Math.min(i, L.length - 1));
    if (m.seite?.el === el && !m.dialog) (S[nr] || W.querySelector('button'))?.focus({ preventScroll: true, focusVisible: m.perTaste });
  };
  const el = rahmen(m, { titel: sichern ? 'Speichern' : 'Laden', unter: ' ', leib: [W, B] }); el.classList.add('mm-staende');
  el.addEventListener('focusin', e => {
    const s = L[nr], fokus = e.target, zeile = el.querySelector('.mm-tasten');
    const hilfe = [];
    if (fokus === S[nr]) {
      if (S.length > 1) hilfe.push(taste('← → ↑ ↓', 'wählen'));
      hilfe.push(taste('Eingabe', sichern ? 'benennen' : 'laden'));
      if (!s.neu) hilfe.push(taste(MAC ? 'fn Rück' : 'Entf', 'löschen'));
    } else if (fokus.matches('input')) hilfe.push(taste('Eingabe', s.neu || selbst(s) ? 'speichern' : 'überschreiben'), taste('Tab', 'weiter'));
    zeile.replaceChildren(...hilfe, taste('Esc', 'zurück'));
  });
  if (sichern && g.stage?.thumb) g.stage.thumb().then(thumb => {
    if (!thumb) return;
    jetzt.thumb = thumb;
    if (L[nr]?.neu) B.querySelector('.mm-standgross')?.replaceChildren(bild(jetzt));
  }).catch(() => { /* Das gemalte Vorschaubild bleibt. */ });
  return { el, fertig: hole(), taste: e => {
    const s = L[nr]; if (m.dialog || !s || e.target !== S[nr]) return;
    if (e.key === 'Delete' && !s.neu) { if (!e.repeat) weg(s); return true; }
    if (e.key === 'Enter') { if (sichern) { const f = B.querySelector('input'); f.focus(); f.select(); } else laden(s); return true; }
  } };
}
export const laden = { mache: m => seite(m, false) }, speichern = { mache: m => (m.game.world ? seite(m, true) : seite(m, false)) };
