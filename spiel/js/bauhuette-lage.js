// Was eine Rückmeldung über den Augenblick erzählt: die Lage in Worten und Zahlen (lage.json), ein ladbarer Spielstand (stand.json.gz) und die Spur der letzten Klicks und Tasten.
// Ohne eigene Oberfläche, gerufen von js/bauhuette.js. Was jemand in ein Textfeld tippt, steht nie in der Spur, nur dass dort getippt wurde.
//   horche(game)            einmal beim Start: führt Spur, Befehle, Zurufe und Konsole mit
//   lage(game, zusatz)      Beschreibung des Augenblicks, reines JSON
//   was(game, treffer)      benennt, worauf der Zeiger zeigt: { was, wem, x, z, … }; inWorten(o) macht einen Satzteil daraus
//   teil(element)           benennt ein Bedienteil: Kennung und Aufschrift
//   nachspiel(game)         { vorher, nach }: ein Spielstand von vor ein bis zwei Spielminuten und jeder Befehl seither, damit sich der Weg in die Lage nachrechnen lässt
//   abzug(game)             Spielstand im Format von game.save als JSON-Text, typisierte Felder als { $feld, b64 }; auspacken(text) macht daraus wieder, was game.load versteht
//   gz(text), ungz(daten)   packen und entpacken
import { BLD, WALL_BY_K } from './data/buildings.js';
import { UNITS } from './data/units.js';
import { TER_NAME } from './data/terrain.js';
import { GOODS } from './data/goods.js';
import { Mitschrift } from './core/nachspiel.js';
import { MONTHS, TPS, SPEEDS } from './data/balance.js';
import { measure } from './sim/mission.js';

const jetzt = () => performance.now(), r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000, leer = o => { for (const k in o) if (o[k] === undefined || o[k] === '' || o[k] === null) delete o[k]; return o; };
export const kurz = (s, n = 60) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
export const TEXTFELD = 'input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]';
let K = null; // js/ui/hud-info.js kennt Berufe, Tätigkeiten und Meldungstexte. Kommt nach; ohne sie bleiben die Kennungen stehen

// ---------- Mitschreiben ----------
const SPUR = [], BEFEHLE = [], ZURUFE = [], KONSOLE = [], merk = (L, o, n) => { L.push({ ms: jetzt(), ...leer(o) }); if (L.length > n) L.shift(); };
const modus = g => { const m = g.mode; return m ? [m.k, m.b || m.w || m.o || m.e].filter(Boolean).join(':') : ''; };
export function horche(g) {
  import('./ui/hud-info.js').then(m => { K = m; }, () => { });
  for (const art of ['error', 'warn']) { const war = console[art]; console[art] = (...a) => { try { const s = kurz(a.map(gesagt).join(' '), 500), l = KONSOLE.at(-1); if (l?.txt === s) l.mal = (l.mal || 1) + 1; else merk(KONSOLE, { art, txt: s }, 40); } catch { /* Unbeschreibliches */ } war.apply(console, a); }; }
  addEventListener('pointerdown', e => { if (e.target.closest?.('.bauhuette')) return; const da = e.target.id === 'c'; merk(SPUR, { art: ['Klick', 'Klick (Mitte)', 'Rechtsklick'][e.button] || 'Klick', ziel: da ? inWorten(was(g)) : teil(e.target), modus: modus(g), mit: tasten(e), bei: [Math.round(e.clientX), Math.round(e.clientY)] }, 60); }, true);
  addEventListener('keydown', e => {
    if (e.repeat || e.target.closest?.('.bauhuette') || /^(Shift|Alt|Control|Meta)/.test(e.code)) return; const f = e.target.closest?.(TEXTFELD), l = SPUR.at(-1);
    if (!f) merk(SPUR, { art: 'Taste', ziel: tasten(e, e.code), modus: modus(g) }, 60); else if (l?.art === 'Tippen' && l.ziel === teil(f)) { l.mal++; l.ms = jetzt(); } else merk(SPUR, { art: 'Tippen', ziel: teil(f), mal: 1 }, 60);
  }, true);
  // Lesbar: die letzten 20 Befehle mit Takt und, wenn die Welt ablehnte, dem Grund. Genau: die Mitschrift fürs Nachspiel, mit allen gewählten Einheiten und ungerundeten Zahlen
  g.on('befehl', ({ c, r, pl: ich }) => { NACH.befehl(g.world, { pl: ich, ...c }, r); if (c.quiet) return; const { t, pl, quiet, ids, pts, ...x } = c; for (const k in x) if (typeof x[k] === 'number') x[k] = r1(x[k]); merk(BEFEHLE, { takt: g.world?.t, t, ...x, ids: ids && `${ids.length} gewählt`, pts: pts && `${pts.length} Kacheln`, abgelehnt: r.ok ? undefined : r.why || 'ohne Grund', hinweis: r.ok && r.why ? r.why : undefined }, 20); }); g.on('toast', o => merk(ZURUFE, { txt: kurz(o.txt, 200) }, 15));
  setInterval(() => { try { NACH.merke(g.world); } catch (e) { console.warn('Zwischenstand:', e); } }, 2000); // zwischen zwei Takten; ein Zwischenstand kostet wenige Millisekunden je Spielminute
}
// Große Dinge (eine ganze Welt) nur beim Namen nennen, nie in voller Länge
const gesagt = x => (x instanceof Error ? x.stack || x.message : x && typeof x === 'object' ? x.message || `${x.constructor?.name || 'Ding'} { ${Object.entries(x).slice(0, 8).map(([k, v]) => k + ': ' + (v && typeof v === 'object' ? '…' : kurz(v, 40))).join(', ')} }` : String(x));
const tasten = (e, c = '') => [e.metaKey && 'Cmd', e.ctrlKey && 'Strg', e.altKey && 'Alt', e.shiftKey && 'Umschalt', c].filter(Boolean).join('+');
const NACH = new Mitschrift();
// Früherer Spielstand und alle Befehle seither, mit der Prüfsumme des Augenblicks: → { vorher, nach } oder null (js/core/nachspiel.js)
export const nachspiel = g => { try { return NACH.paket(g.world); } catch { return null; } };
const abgelesen = (L, bis) => L.map(({ ms, ...o }) => ({ vor: r1(Math.max(0, bis - ms) / 1000), ...o })); // vor = Sekunden vor der Rückmeldung

// ---------- Benennen ----------
// Teile der oberen Leiste tragen nur ihre Kennung als Aufschrift
const LEISTE = { top: 'Obere Leiste', 'top:zeit': 'Datum und Wetter', 'top:rank': 'Rang', 'top:food': 'Nahrung', 'top:ale': 'Bier', 'top:people': 'Volk', 'top:pop': 'Beliebtheit', 'top:honour': 'Ehre', 'top:gold': 'Gold', goals: 'Aufträge', tempo: 'Tempo', map: 'Karte' }, leiste = ui => LEISTE[ui] || (ui.startsWith('top:') && GOODS[ui.slice(4)]?.n) || '';
export function teil(e) {
  if (!e?.closest) return ''; const z = e.closest('[data-ui], button, [role=button], [role=tab], [role=radio], [role=radiogroup], a, input, textarea, select, .anz, .meldung, .mm-arm, .karte') || e.closest('[aria-label], [class]') || e, ui = z.dataset?.ui || '', t = leiste(ui) || kurz(z.getAttribute?.('aria-label') || (z.matches?.(TEXTFELD) ? z.getAttribute('placeholder') || 'Textfeld' : z.textContent), 40);
  return [ui, t].filter(Boolean).join(' · ') || String(z.className || z.tagName).slice(0, 40);
}
const wem = (g, pl) => (pl === g.me || pl === -1 || pl === undefined ? '' : pl === -2 ? 'Räuber' : g.world.pl[pl]?.name || '');
const mensch = u => UNITS[u.u]?.n || (u.crim ? 'Langfinger' : u.job && K ? K.beruf(u) : K?.BERUF[u.kind] || (u.u === 'wild' ? 'Wild' : 'Aus dem Volk'));
const einheit = (g, u) => leer({ was: mensch(u), wem: wem(g, u.pl), id: u.id, art: u.u, x: r1(u.x), z: r1(u.z), leben: `${Math.ceil(u.hp)}/${u.mhp}`, tut: K && u.mil ? K.tut(g.world, u) : '', oben: u.up ? 1 : undefined, haltung: u.mil ? u.st : '' });
const bauwerk = (g, b) => leer({ was: BLD[b.t]?.n || b.t, wem: wem(g, b.pl), id: b.id, art: b.t, x: r1(b.cx), z: r1(b.cz), rot: b.rot, stufe: b.lvl || undefined, leben: `${Math.ceil(b.hp)}/${b.mhp}`, fertig: b.prog < 1 ? r3(b.prog) : undefined, steht: b.why && K ? K.warum(b.why)?.txt : b.why });
const mauer = (g, [x, z]) => { const w = g.world, i = z * w.N + x; return leer({ was: WALL_BY_K[w.wk[i]]?.n || 'Mauer', wem: wem(g, w.wown[i]), art: 'mauer', x, z, leben: w.whp[i] }); };
const boden = (g, x, z) => { const w = g.world, i = (z | 0) * w.N + (x | 0); return { was: w.moat[i] ? (w.moat[i] > 1 ? 'Wassergraben' : 'Geplanter Graben') : w.pitch[i] ? 'Pechspur' : w.treeAt[i] >= 0 ? 'Baum' : TER_NAME[w.map.ter[i]] || 'Gelände', art: 'boden', x: r1(x), z: r1(z) }; };
export function was(g, h = g.hover) { const w = g.world; if (!w || !h) return null; const u = h.unit && w.unit(h.unit), b = h.bld && w.bld(h.bld); return u ? einheit(g, u) : b ? bauwerk(g, b) : h.wall ? mauer(g, h.wall) : h.x === undefined || h.hit === false ? null : boden(g, h.x, h.z); }
export const inWorten = o => (o ? `${o.was}${o.wem ? ` (${o.wem})` : ''} bei ${o.x} / ${o.z}` : '');

// ---------- Die Lage ----------
export const datum = w => { const t = w.time(); return `${(t.week % 4) + 1}. Woche ${MONTHS[t.month]} ${t.year}`; };
export function lage(g, zusatz = {}) {
  const w = g.world, M = window.menu, st = window.__st || {}, bis = jetzt(), s = { ...g.stats }, v = g.view, rig = g.stage?.rig, p = g.p, S = g.setup || {}, o = { ...zusatz, wo: M?.isOpen ? 'Menü: ' + (M.seite?.id || '') : w ? 'Partie' : 'Start', fenster: { b: innerWidth, h: innerHeight, schaerfe: devicePixelRatio, ui: getComputedStyle(document.documentElement).getPropertyValue('--ui').trim(), ...zusatz.fenster }, browser: navigator.userAgent, einstellungen: g.settings, leistung: s };
  if (w) {
    o.partie = leer({ art: S.kind, id: S.ref, karte: w.map.name, groesse: w.N, saat: S.opt?.seed ?? S.map?.gen?.seed, gen: S.map?.gen, stufe: S.stufe, gegner: w.pl.filter(q => q.id !== g.me).map(q => ({ name: q.name, id: q.ai?.lord, stufe: q.ai?.lvl, lebt: q.alive, freund: w.friend(q.id, g.me) })), ende: w.over });
    o.zeit = { takt: w.t, gespielt: `${Math.floor(w.t / TPS / 60)} min ${Math.floor(w.t / TPS % 60)} s`, datum: datum(w), tempo: SPEEDS[g.speed], wetter: w.flags.wx?.k, stunde: r1(g.stage?.hour ?? 0) };
    if (w.mission) o.mission = { id: w.mission.id, name: S.mission?.n, ziele: w.mission.goals.map(q => { let m = []; try { m = measure(w, q); } catch { /* Ziel ohne Messwert */ } return leer({ txt: q.txt, stand: m.length ? `${r1(m[0])} / ${r1(m[1])}` : '', erledigt: q.done ? true : undefined, kuer: q.opt ? true : undefined }); }) };
    if (p) o.herrschaft = { rang: p.rank, gold: Math.floor(p.gold), ehre: Math.floor(p.honour), beliebtheit: r1(p.pop), leute: `${p.people}/${p.homes}`, frei: p.idle, truppen: w.units.reduce((n, u) => n + (u.mil && u.pl === g.me ? 1 : 0), 0), waren: Object.fromEntries(Object.entries(p.goods).filter(([, n]) => n >= 1).map(([k, n]) => [k, Math.floor(n)])) };
    o.kamera = leer({ x: r1(v.x), z: r1(v.z), abstand: r1(v.dist), drehung: r3(v.yaw), neigung: r3(v.pitch), kippung: rig?.c?.tilt ? r3(rig.c.tilt) : undefined });
    o.baumodus = g.mode ? schlicht(g.mode) : null; const L = g.sel.units.map(i => w.unit(i)).filter(Boolean); o.auswahl = L.length ? { zahl: L.length, truppen: K ? K.gruppen(w, g.sel.units).map(q => `${q.ids.length} ${UNITS[q.u]?.pl || UNITS[q.u]?.n || q.kind}`) : undefined, einzeln: L.slice(0, 24).map(u => einheit(g, u)) } : g.sel.bld && w.bld(g.sel.bld) ? bauwerk(g, w.bld(g.sel.bld)) : g.sel.wall ? mauer(g, g.sel.wall) : null;
    o.zeiger = was(g); o.meldungen = g.log.slice(-15).map(m => leer({ vor: r1((w.t - m.t) / TPS), stufe: m.lvl, txt: K ? K.meldung(m, p).txt : m.id, id: m.id, x: m.x && r1(m.x), z: m.z && r1(m.z) }));
  }
  o.zurufe = abgelesen(ZURUFE, bis); o.fehler = { seite: (st.fehler || []).slice(-20), frueh: window.__frueh?.length ? window.__frueh : undefined, konsole: abgelesen(KONSOLE, bis) }; o.befehle = abgelesen(BEFEHLE, bis); o.spur = abgelesen(SPUR, bis); return o;
}
const schlicht = m => { const o = {}; for (const k in m) if (['string', 'number', 'boolean'].includes(typeof m[k])) o[k] = m[k]; else if (Array.isArray(m[k])) o[k] = `${m[k].length} Stück`; return o; };

// ---------- Spielstand ----------
const ARTEN = { Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array };
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
export const gz = async s => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()), ungz = d => new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
// Geht denselben Weg wie das Speichern, nur landet das Ergebnis hier statt in der Ablage. So bleibt das Format immer das von game.save, auch wenn dort etwas dazukommt
export async function abzug(g) {
  let o = null; const fang = Object.create(g, { store: { value: { put: async (wo, x) => { o = x; return true; } } }, emit: { value() { } }, toast: { value() { } } }); if (!(await g.save.call(fang, 'bauhuette', 'Rückmeldung')) || !o) throw new Error('Speichern ging nicht');
  if (typeof o.data !== 'string') o.data = await ungz(o.data); o.lage = { auswahl: g.sel, modus: g.mode && schlicht(g.mode), kippung: g.stage?.rig?.c?.tilt || 0 };
  return JSON.stringify(o, (k, v) => (k[0] === '_' || typeof v === 'function' ? undefined : ArrayBuffer.isView(v) ? { $feld: v.constructor.name, b64: b64(v) } : v));
}
export const auspacken = s => JSON.parse(s, (k, v) => { const A = v && typeof v === 'object' && ARTEN[v.$feld]; if (!A) return v; const b = atob(v.b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); });
