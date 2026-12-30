// Kartenbilder für Gefecht und Freies Bauen: Vorrat an Bildern, Arbeit im Hintergrund, ausgewählte Karte zuerst.
import { drawMap } from './menu-daten.js';
const S = new Map(), offen = []; let W = null, laeuft = null, tot = false;
const schluessel = k => JSON.stringify(k.gen || k.id);
function weiter() {
  if (laeuft || !offen.length) return; laeuft = offen.shift(); const { k, size } = laeuft;
  if (!tot && !W) try { W = new Worker(new URL('./menu-karte-werker.js', import.meta.url), { type: 'module' }); W.onmessage = ({ data }) => fertig(data.fehler ? null : data, data.fehler); W.onerror = e => { e.preventDefault?.(); tot = true; W = null; const l = laeuft; laeuft = null; if (l) offen.unshift(l); weiter(); }; } catch { tot = true; }
  if (W) W.postMessage({ id: 1, gen: k.gen, map: k.map && !k.map.gen ? k.map : undefined, size }); else setTimeout(async () => { try { const { generate } = await import('../sim/mapgen.js'), M = k.map || generate(k.gen), c = document.createElement('canvas'); c.width = c.height = size; drawMap(c.getContext('2d'), M, { size, schnee: M.season === 3 }); fertig({ bild: c, N: M.N, starts: M.starts, sites: M.sites?.length || 0, camps: M.camps?.length || 0 }); } catch (e) { fertig(null, e); } }, 30);
}
function fertig(r, f) { const l = laeuft; laeuft = null; if (f) console.warn('Kartenbild:', String(f).slice(0, 300)); if (l) l.ok(r); weiter(); }
export const kartenRuhe = () => !laeuft && !offen.length; // nichts mehr in Arbeit (Fotos warten darauf)
// → Promise<{ bild, N, starts, sites, camps } | null>
export function kartenbild(k, { size = 512, eilig = false } = {}) { const s = schluessel(k), a = S.get(s); if (a) { if (eilig) { const i = offen.findIndex(o => o.s === s); if (i > 0) offen.unshift(...offen.splice(i, 1)); } return a; } const p = new Promise(ok => { const o = { k, s, size, ok }; eilig ? offen.unshift(o) : offen.push(o); }); S.set(s, p); if (S.size > 60) S.delete(S.keys().next().value); weiter(); return p; }
// faul: erst arbeiten, wenn das Bild in Sicht kommt
const blick = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(L => { for (const e of L) if (e.isIntersecting) { blick.unobserve(e.target); e.target.los?.(); } }, { rootMargin: '120px' });
const wartet = (c, n) => { const g = c.getContext('2d'); g.fillStyle = 'rgba(84, 56, 28, .7)'; g.textAlign = 'center'; g.font = `600 ${Math.round(n * 0.15)}px "Grenze Gotisch", serif`; g.fillText('wird', n / 2, n * 0.47); g.fillText('gezeichnet', n / 2, n * 0.62); }; // auf einem vollen Rechner dauert ein Blatt auch einmal länger
export function bildchen(k, { size = 512, eilig, faul, klasse = 'mm-karte' } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; c.className = klasse;
  c.setz = (k2, e2) => { const s = c._s = schluessel(k2); c.classList.add('warte'); return kartenbild(k2, { size: 512, eilig: e2 }).then(r => { if (c._s !== s) return null; c.classList.remove('warte'); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, size, size); if (r) g.drawImage(r.bild, 0, 0, size, size); return r; }); };
  setTimeout(() => { if (c.classList.contains('warte')) wartet(c, size); }, 400); if (faul && blick) { c.classList.add('warte'); c.los = () => c.setz(k); blick.observe(c); } else c.erstes = c.setz(k, eilig); return c;
}
