// Werkzeug der Spieloberfläche: Elemente bauen, nur Geändertes schreiben, Zahlen, Hinweisfenster, Tastenbeschriftung.
import { icon, hasIcon } from './art/index.js';
import { auswahlbild, truppenbild } from './art/aufgebot.js';
import { KINDS } from '../data/kinds.js';

// ---------- Elemente ----------
// h('button.knopf.klein', { ui: 'tool:raze', on: { click: f }, tip: f, data: {…}, … }, Kinder…)
export function h(t, p, ...k) {
  if (p instanceof Node || typeof p !== 'object' || Array.isArray(p)) { k.unshift(p); p = null; }
  const [tag, ...cls] = t.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' '); if (tag === 'button') e.type = 'button';
  for (const a in p || {}) { const v = p[a]; if (v === null || v === undefined || v === false) continue;
    if (a === 'on') for (const ev in v) e.addEventListener(ev, v[ev]); else if (a === 'click') e.addEventListener('click', v); else if (a === 'tip') tip(e, v); else if (a === 'ui') e.dataset.ui = v; else if (a === 'data') Object.assign(e.dataset, v); else if (a === 'html') e.innerHTML = v; else if (a === 'style') for (const s in v) e.style.setProperty(s, v[s]); else e.setAttribute(a, v === true ? '' : v); }
  put(e, k); return e;
}
export const put = (e, ...k) => { e.append(...k.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '')); return e; };
// Nur schreiben, was sich ändert
export const txt = (e, s) => { s = String(s); if (e._t !== s) { e._t = s; e.textContent = s; } };
export const cls = (e, c, on) => { on = !!on; const k = '_c' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } };
export const sty = (e, s, v) => { v = String(v); const k = '_s' + s; if (e[k] !== v) { e[k] = v; e.style.setProperty(s, v); } };
export const att = (e, a, v) => { const k = '_a' + a; if (e[k] !== v) { e[k] = v; if (v === null || v === false) e.removeAttribute(a); else e.setAttribute(a, v === true ? '' : v); } };
export const zeig = (e, on) => { on = !!on; if (e._z !== on) { e._z = on; e.hidden = !on; } };
export const bild = (e, id, size) => { const k = id + '|' + size; if (e._i !== k) { e._i = k; e.innerHTML = id ? ic(id, size) : ''; } };
export const male = (e, key, make) => { if (e._n !== key) { e._n = key; e.innerHTML = make(); } }; // für fertiges SVG
export const neu = (e, key, make) => { if (e._n !== key) { e._n = key; e.replaceChildren(...[make()].flat(9).filter(Boolean)); } };
// Liste mit Schlüsseln abgleichen: vorhandene Zeilen bleiben stehen
export function liste(parent, items, key, make, upd) {
  const M = parent._m || (parent._m = new Map()), seen = new Set(); let prev = null;
  for (const it of items) { const k = key(it); seen.add(k); let e = M.get(k); if (!e) { e = make(it); M.set(k, e); } upd?.(e, it); const want = prev ? prev.nextSibling : parent.firstChild; if (want !== e) parent.insertBefore(e, want); prev = e; }
  for (const [k, e] of M) if (!seen.has(k)) { M.delete(k); e.remove(); }
}

// ---------- Bilder ----------
// Eigener Name -> Namen im Bilderschatz, der erste vorhandene gewinnt
const ALT = {}, EIGEN = {};
export const alias = o => Object.assign(ALT, o), eigen = o => Object.assign(EIGEN, o);
const cache = new Map(), da = id => !!EIGEN[id] || hasIcon(id);
export const icId = id => { if (EIGEN[id]) return id; for (const a of ALT[id] || []) if (da(a)) return a; return id; }, icDa = id => da(icId(id));
// Auch von der Kaserne über den Trupp bis ins Heerbuch bleibt es dieselbe Person.
// Befehlssymbole, Tiere und Gerät behalten ihre gezeichneten Erkennungszeichen.
const truppen = new Set(KINDS.mil.flatMap(t => [t, 'u:' + t]));
export function ic(id, size = 20, tone) {
  const k = id + '|' + size + '|' + (tone || '');
  if (cache.has(k)) return cache.get(k);
  const real = icId(id);
  const bild = truppen.has(real) && truppenbild(real, { size, crop: 'kopf' });
  const s = rem(bild || (EIGEN[real]
    ? `<svg class="mk" viewBox="0 0 32 32" aria-hidden="true" width="${size}" height="${size}">${EIGEN[real]}</svg>`
    : icon(real, { size, ...(tone ? { tone } : null) })));
  if (da(real)) cache.set(k, s);
  return s;
}
export const I = (id, size = 20, tone) => h('span.bi', { html: ic(id, size, tone) });
// Wappen, Bildnisse und Schriftzug kommen mit festen Pixeln: hier in rem umrechnen, damit sie mit der Oberfläche wachsen
export const rem = svg => svg.replace(/ width="([\d.]+)" height="([\d.]+)"/, (_, w, k) => ` style="width:${w / 16}rem;height:${k / 16}rem"`);

// Beim eigenen Heer hat der Burgherr anders als im Handbuch ein bekanntes Gesicht.
export function truppenkopf(H, id, size) {
  const u = id === 'lord' && H.p.lordId && H.w.unit(H.p.lordId);
  if (!u) return I(id, size);
  const bild = auswahlbild(u, H.p, null, { size, me: H.me, mission: H.w.mission?.id });
  return h('span.bi', { html: rem(bild) });
}

// ---------- Zahlen ----------
const NF = new Intl.NumberFormat('de-DE'), N1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const z0 = n => NF.format(Math.round(n) || 0);
export const z1 = n => N1.format(Math.round(n * 10) / 10 || 0);
export const zk = n => (Math.abs(n) >= 9.95 || Math.abs(n - Math.round(n)) < 0.05 ? z0(n) : z1(n)); // kurz: 4,7 oder 12
export const vz = (n, f = zk) => (n > 0.049 ? '+' : n < -0.049 ? '−' : '±') + f(Math.abs(n));
export const pz = n => Math.round(n * 100) + ' %';
export const wochen = n => (n >= 1.95 ? z0(n) + ' Wochen' : n >= 1 ? 'eine Woche' : 'weniger als eine Woche');
export const kl = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- Tastenbeschriftung ----------
const LAB = { KeyY: 'Z', KeyZ: 'Y', BracketLeft: 'Ü', BracketRight: '+', Semicolon: 'Ö', Quote: 'Ä', Backslash: '#', Minus: 'ß', Slash: '-', Space: 'Leer', Escape: 'Esc', Delete: 'Entf', Backspace: 'Rück', Tab: 'Tab', Enter: 'Eingabe', Comma: ',', Period: '.' };
let LM = null; const hooks = new Set();
if (typeof navigator !== 'undefined' && navigator.keyboard?.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { if (m.get('KeyA')) { LM = m; for (const f of hooks) f(); } }).catch(() => { });
export const WEG = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent) ? 'Backspace' : 'Delete'; // auf dem MacBook gibt es keine Entf-Taste
export const taste = code => { const v = LM && /^(Key|Bracket|Semi|Quote|Back[^s]|Minus|Slash)/.test(code) && LM.get(code); return v ? v.toUpperCase() : LAB[code] || code.replace(/^(Key|Digit)/, ''); };
export const beiTastatur = f => hooks.add(f);
export const kbd = (code, c = '') => h('kbd.kz' + c, taste(code));

// ---------- Hinweisfenster ----------
const TIP = Symbol('tip');
export const tip = (e, f) => { e[TIP] = f; e.dataset.tip = ''; return e; };
export class Hinweis {
  constructor(root) {
    this.root = root; this.el = h('.hinweis.hud-tip', { role: 'tooltip', hidden: true }); root.append(this.el); this.on = null; this.last = 0; this.next = null; this.tm = 0; this.aus = false; this.ruhe = null; // ruhe: eben angeklickt, bleibt ohne Hinweis, bis die Maus es verlässt
    root.addEventListener('pointerover', e => this.over(e.target)); root.addEventListener('pointerout', e => { if (!e.relatedTarget || !root.contains(e.relatedTarget)) this.over(null); });
    root.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) this.over(e.target); }); root.addEventListener('focusout', () => this.over(null)); root.addEventListener('pointerdown', e => { this.hide(); this.ruhe = e.target.closest?.('[data-tip]') || null; }, true); root.addEventListener('scroll', () => { this.hide(); }, true);
  }
  over(t) { const e = t?.closest?.('[data-tip]') || null; if (e && e === this.ruhe) return; this.ruhe = null; if (e === (this.next || this.on)) return; clearTimeout(this.tm); this.next = null; if (!e) { this.next = null; this.tm = setTimeout(() => this.hide(), 60); return; } if (this.on || performance.now() - this.last < 300) this.show(e); else { this.next = e; this.tm = setTimeout(() => this.show(e), 350); } }
  show(e) { clearTimeout(this.tm); this.next = null; this.refresh(e, performance.now()); }
  refresh(e, t) {
    if (this.aus || !e.isConnected || !e.getClientRects().length) return this.hide();
    const c = e[TIP]?.(e);
    if (!c || c.length === 0) return this.hide();
    this.on = e; this.fill(c); this.el.hidden = false; this.place(); this.at = t;
  }
  fill(c) { this.el.replaceChildren(...[c].flat(9).filter(x => x || x === 0).map(x => (x instanceof Node ? x : h('p', String(x))))); }
  hide() { clearTimeout(this.tm); this.next = null; if (this.on) this.last = performance.now(); this.on = null; if (!this.el.hidden) this.el.hidden = true; }
  // lebendige Zahlen: zweimal je Sekunde auffrischen
  tick(t) {
    if (!this.on) return;
    if (!this.on.isConnected) return this.hide();
    if (t - this.at < 500) return;
    this.refresh(this.on, t);
  }
  // nie außerhalb des Bildes, nie über dem Element selbst
  place() {
    const a = this.on.getBoundingClientRect(), W = innerWidth, H = innerHeight, g = 10, t = this.el; t.style.maxHeight = H - 2 * g + 'px'; const w = t.offsetWidth, k = t.offsetHeight, side = this.on.closest('[data-tipseite]')?.dataset.tipseite; let x = kl(a.left + a.width / 2 - w / 2, g, W - w - g), y;
    const oben = a.top - k - g, unten = a.bottom + g; if (side === 'links' && a.left - w - g > g) { x = a.left - w - g; y = kl(a.top + a.height / 2 - k / 2, g, H - k - g); } else if (side === 'rechts' && a.right + w + g < W - g) { x = a.right + g; y = kl(a.top + a.height / 2 - k / 2, g, H - k - g); }
    else if (a.top + a.height / 2 > H / 2 ? oben > g : unten + k > H - g && oben > g) y = oben; else if (unten + k < H - g) y = unten; else { y = kl(a.top, g, H - k - g); x = a.right + g + w < W ? a.right + g : Math.max(g, a.left - w - g); }
    x = kl(x, g, Math.max(g, W - w - g)); y = kl(y, g, Math.max(g, H - k - g)); t.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
}
// Bausteine für Hinweisfenster
export const kopf = (t, o = {}) => h('.hinweis-titel', h('span', t), o.taste && h('kbd.taste', o.taste), o.rechts);
export const zeile = (l, r, c = '') => h('.tz' + c, h('span', l), h('b.zahl', r));
export const fuss = t => h('p.tf', t);

// ---------- Bedienteile ----------
// Knopf mit Bild und Text. o: { ui, bild, tip, cls, taste, click }
export const knopf = (text, o = {}) => h('button.knopf.klein' + (o.cls || ''), { ui: o.ui, tip: o.tip, click: o.click, 'aria-label': text || o.name, disabled: o.aus }, o.bild && I(o.bild, o.gr || 18), text && h('span', text), o.taste && kbd(o.taste));
// Handlung, die man zweimal bestätigen muss
export function sicher(e, f, frage, an = () => true) {
  let t = 0, alt = ''; const l = e.querySelector('span:not(.bi)'), zurueck = () => { clearTimeout(t); t = 0; e.classList.remove('frage'); if (l) txt(l, alt); }; // reine Bildknöpfe färben sich nur
  e.addEventListener('click', () => { if (t) { zurueck(); return f(); } if (!an()) return f(); if (l) { alt = l.textContent; txt(l, frage); } e.classList.add('frage'); t = setTimeout(zurueck, 3200); }); return e;
}
// Regler mit Stufen: input = Vorschau, change = übernehmen
export function regler({ n, wert, ui, name, vor, setz, tip: tp }) {
  const e = h('input.regler', { type: 'range', min: 0, max: n - 1, step: 1, value: wert, ui, 'aria-label': name, tip: tp }), mal = () => e.style.setProperty('--w', e.value / (n - 1)); mal(); let zieht = false, neu = false; // neu: verstellt, aber noch nicht übernommen (auch per Pfeiltaste)
  e.addEventListener('pointerdown', () => { zieht = true; }); e.addEventListener('input', () => { neu = true; mal(); vor?.(+e.value); }); e.addEventListener('change', () => { mal(); setz?.(+e.value); neu = false; vor?.(null); if (zieht) { zieht = false; e.blur(); } });
  e.stell = v => { if (!zieht && !neu && +e.value !== v) { e.value = v; mal(); } }; return e;
}
// Wahl aus wenigen Möglichkeiten: [[wert, text, bild, tip]…]
export function wahl(L, f, o = {}) { const B = L.map(([v, t, b, tp]) => h('button', { click: () => f(v), 'aria-pressed': 'false', ui: o.ui && o.ui + ':' + v, tip: tp && (() => tp), 'aria-label': t || String(v) }, b && I(b, o.gr || 18), t && h('span', t))), e = h('.wahl' + (o.cls || ''), { role: 'group', 'aria-label': o.name, ui: o.ui }, B); e.stell = v => L.forEach((q, i) => att(B[i], 'aria-pressed', q[0] === v ? 'true' : 'false')); return e; }
