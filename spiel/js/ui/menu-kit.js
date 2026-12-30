// Werkzeugkasten des Menüs: DOM-Helfer, Bedienelemente (Aussehen aus css/base.css) und Steuerung per Tastatur.
import { icon } from './art/icons.js';

export const MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent); // auf dem MacBook heißen manche Tasten anders
export const lesen = (k, sonst = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? sonst; } catch { return sonst; } };
export const merken = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const kl = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ruhig = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const zf = new Intl.NumberFormat('de-DE'); export const zahl = n => zf.format(Math.round(n));
export const roemisch = n => (n > 0 && n < 40 ? 'X'.repeat(n / 10) + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10] : String(n));
export const bildlauf = () => new Promise(ok => requestAnimationFrame(() => setTimeout(ok, 0)));

// h('button.knopf.haupt', { onclick: f, title: '…' }, kind, …) – Kinder als Text oder Element, null fällt weg
export function h(t, p, ...k) {
  if (p instanceof Node || typeof p !== 'object' || Array.isArray(p)) { k.unshift(p); p = null; }
  const [tag, ...cls] = t.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [a, v] of Object.entries(p || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (a.startsWith('on')) e.addEventListener(a.slice(2), v); else if (a === 'html') e.innerHTML = v; else if (a === 'data') Object.assign(e.dataset, v);
    else if (a === 'style') for (const [s, w] of Object.entries(v)) e.style.setProperty(s, w); else if (a === 'class') e.classList.add(...String(v).split(' ').filter(Boolean)); else e.setAttribute(a, v === true ? (a.startsWith('aria-') ? 'true' : '') : v);
  }
  e.append(...k.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '')); return e;
}
export const svg = (html, cls = 'mm-svg') => h('span', { html, class: cls, 'aria-hidden': 'true' });

// Dasselbe Buchzeichen begleitet vom Wegweiser auf die zugehörige Seite.
const WEGZEICHEN = {
  kampagne: 'campaign', preussen: 'kap:keep', frieden: 'eco', weg: 'trail', gefecht: 'skirmish',
  belagerung: 'kap:wall', bauen: 'sandbox', weiter: 'crown', handbuch: 'book', feldschlacht: 'army',
  fraktion: 'team', laden: 'time', speichern: 'edit',
};
export const wegzeichen = (seite, klasse = 'mm-wegzeichen') => {
  const id = WEGZEICHEN[seite];
  return id ? svg(icon(id, { size: 52 }), klasse) : null;
};

// Gleiche Bedienzeichen wie im Spiel. Die Vektorfassung bleibt auch in
// einer schmalen Blätterleiste scharf und benötigt kein nachgeladenes Bild.
const ZEICHEN = {
  links: 'left', rechts: 'right', auf: 'up', ab: 'down', haken: 'confirm', kreuz: 'close', plus: 'plus',
  schloss: 'lock', wuerfel: 'dice', wieder: 'restart', korb: 'trash', stern: 'star', uhr: 'time', feder: 'edit',
};
export const zeichen = (k, g = 1.25) => svg(icon(ZEICHEN[k] || 'star', { size: g + 'rem', vektor: true }));

// art: 'haupt' (Zinnober), 'still' (nur Schrift), 'klein', 'gross', 'gefahr' … wie in css/base.css
export const knopf = (text, { art = '', on, bild, sub, aus, titel, ton, ...rest } = {}) => h('button.knopf', { class: art, type: 'button', disabled: !!aus, title: titel, onclick: on, data: ton ? { ton } : {}, ...rest }, bild && (typeof bild === 'string' ? zeichen(bild) : bild), text, sub && h('small', sub));
const taste = (e, f) => e.addEventListener('keydown', ev => { if (f(ev)) { ev.preventDefault(); ev.stopPropagation(); } });

// Schieber mit Wertanzeige; on bei jeder Bewegung, fertig beim Loslassen
export function schieber({ min = 0, max = 1, schritt = 0.05, wert, zeige = v => Math.round(v * 100) + ' %', on, fertig, name }) {
  const r = h('input.regler', { type: 'range', min, max, step: schritt, 'aria-label': name }), out = h('output.zahl'), mal = () => { r.style.setProperty('--w', (r.value - min) / (max - min)); out.textContent = zeige(+r.value); r.setAttribute('aria-valuetext', zeige(+r.value)); };
  r.value = wert; r.addEventListener('input', () => { mal(); on?.(+r.value); }); r.addEventListener('change', () => fertig?.(+r.value)); mal(); const e = h('.mm-schieber', r, out); e.setz = v => { r.value = v; mal(); }; return e;
}
// Wahl aus wenigen Möglichkeiten nebeneinander. werte: [[wert, text, hinweis?], …]; ein Halt für die Tastatur, ← → wechseln
export function wahl(werte, wert, on, { name, art = '' } = {}) {
  let i = Math.max(0, werte.findIndex(w => w[0] === wert)); const T = werte.map((w, k) => h('button', { type: 'button', tabindex: -1, title: w[2], role: 'radio', onclick: () => { setz(k); e.focus({ preventScroll: true }); } }, w[1])), e = h('.wahl', { class: art, role: 'radiogroup', tabindex: 0, 'aria-label': name }, T);
  const mal = () => T.forEach((t, k) => t.setAttribute('aria-checked', k === i)), setz = (k, still) => { if (k < 0 || k >= werte.length || k === i) return; i = k; mal(); if (!still) on?.(werte[i][0], i); };
  taste(e, ev => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { setz(i + (ev.key === 'ArrowRight' ? 1 : -1)); return true; } if (ev.key === 'Enter' || ev.key === ' ') { setz((i + 1) % werte.length); return true; } });
  e.setz = w => setz(werte.findIndex(q => q[0] === w), true); mal(); return e;
}
export function schalter(wert, on, { name } = {}) { // Riegel an/aus
  const e = h('input.schalter', { type: 'checkbox', role: 'switch', 'aria-label': name }); e.checked = !!wert; e.addEventListener('change', () => on?.(e.checked)); taste(e, ev => { if (ev.key === 'Enter') { e.click(); return true; } if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { if (e.checked !== (ev.key === 'ArrowRight')) e.click(); return true; } }); e.setz = v => { e.checked = !!v; }; return e;
}
// Blättern: ‹ Wert ›, für längere Listen auf engem Raum
export function blaettern(werte, wert, on, { name, art = '' } = {}) {
  let i = Math.max(0, werte.findIndex(w => w[0] === wert)); const t = h('b'), P = (z, d) => h('button', { type: 'button', tabindex: -1, 'aria-hidden': 'true', onclick: () => { setz(i + d); e.focus({ preventScroll: true }); } }, zeichen(z, 0.9)), e = h('.mm-blatt', { class: art, role: 'spinbutton', tabindex: 0, 'aria-label': name }, P('links', -1), t, P('rechts', 1));
  const n = werte.length, mal = () => { t.replaceChildren(werte[i][1]); e.setAttribute('aria-valuetext', t.textContent); e.title = werte[i][2] || ''; }, setz = (k, still) => { i = (k + n) % n; mal(); if (!still) on?.(werte[i][0], i); };
  taste(e, ev => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { setz(i + (ev.key === 'ArrowRight' ? 1 : -1)); return true; } if (ev.key === 'Enter' || ev.key === ' ') { setz(i + 1); return true; } }); e.setz = w => { const k = werte.findIndex(q => q[0] === w); if (k >= 0) setz(k, true); }; mal(); return e;
}

// ---------- Tastatur: Pfeiltasten springen zum nächsten Bedienelement in der Blickrichtung ----------
const GRIFFE = 'button:not([disabled]):not([tabindex="-1"]),[tabindex="0"],input:not([disabled]):not([tabindex="-1"]),textarea,a[href]';
const sichtbar = e => { if (e.closest('[inert]')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
export const griffe = root => [...root.querySelectorAll(GRIFFE)].filter(sichtbar);
// Tab hält in einer Gruppe gleichartiger Stücke nur einmal, beim gewählten; innerhalb der Gruppe wandern die Pfeile
const GRUPPE = '[role="tablist"],[role="listbox"],[role="radiogroup"]:not([tabindex]),[data-gruppe]', GEWAEHLT = '[aria-selected="true"],[aria-checked="true"],.an,[data-erst]';
export const halte = root => { const a = document.activeElement; return griffe(root).filter(e => { const g = e.closest(GRUPPE); if (!g || e === a) return true; if (g.contains(a)) return false; const s = g.querySelector(GEWAEHLT); return e === (s && sichtbar(s) ? s : griffe(g)[0]); }); };
export const fass = e => { if (!e) return; e.focus({ preventScroll: true, focusVisible: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
export function spring(root, dir) {
  const L = griffe(root), a = document.activeElement; if (!L.length) return null; if (!a || !root.contains(a) || a === root || !L.includes(a)) { const s = root.querySelector('[data-erst]') || L[0]; fass(s); return s; }
  const A = a.getBoundingClientRect(), quer = dir === 'ArrowLeft' || dir === 'ArrowRight', s = dir === 'ArrowRight' || dir === 'ArrowDown' ? 1 : -1; let best = null, bw = 1e9;
  for (const e of L) {
    if (e === a) continue; const B = e.getBoundingClientRect(), vor = quer ? (s > 0 ? B.left - A.right : A.left - B.right) : (s > 0 ? B.top - A.bottom : A.top - B.bottom), mitte = quer ? (B.left + B.right - A.left - A.right) / 2 * s : (B.top + B.bottom - A.top - A.bottom) / 2 * s; if (mitte < 4 || vor < -0.6 * Math.min(quer ? A.width : A.height, quer ? B.width : B.height)) continue;
    const seit = quer ? Math.max(0, B.top - A.bottom, A.top - B.bottom) : Math.max(0, B.left - A.right, A.left - B.right), schief = quer ? Math.abs(B.top + B.bottom - A.top - A.bottom) / 2 : Math.abs(B.left + B.right - A.left - A.right) / 2, w = Math.max(0, vor) + seit * 2.6 + schief * 0.22; if (w < bw) { bw = w; best = e; }
  }
  if (!best && !quer && a.closest('[data-rund]')) { const R = L.filter(e => e !== a).map(e => [e, e.getBoundingClientRect()]), y = s > 0 ? Math.min(...R.map(r => r[1].top)) : Math.max(...R.map(r => r[1].top)); best = R.filter(r => Math.abs(r[1].top - y) < 4).sort((p, q) => Math.abs(p[1].left - A.left) - Math.abs(q[1].left - A.left))[0]?.[0]; } // oben hinaus, unten herein
  if (best) fass(best); return best;
}
