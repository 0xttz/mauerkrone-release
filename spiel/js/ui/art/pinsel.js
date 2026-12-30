// Pinsel: Farben und kleine Zeichenhilfen fuer alle Bilder der Oberflaeche. Rein, ohne DOM (laeuft auch in Node).
export const INK = '#1d1712';
export const C = {
  tinte: INK, weiss: '#fbf5e6', perg: '#ecdfc4', pergD: '#cfbb92', pergDD: '#a58d62',
  holz: '#8f5d33', holzH: '#bd8450', holzD: '#5e3a1e', stein: '#b8ab95', steinH: '#ddd3be', steinD: '#857a69', eisen: '#8b97a4', eisenH: '#d3dce4', eisenD: '#56606c', eisenDD: '#363d46',
  gold: '#d9a441', goldH: '#f8dc8a', goldD: '#9c6b1e', rot: '#b83a24', rotH: '#de6b4e', rotD: '#7b2414', blau: '#2f68b5', blauH: '#6fa0df', blauD: '#1b4176', gruen: '#5f8f3a', gruenH: '#97c063', gruenD: '#3b6024',
  haut: '#e3ad7f', hautH: '#f6cfa6', hautD: '#b67a50', lila: '#7b4590', lilaH: '#a873bb', lilaD: '#4e2860', erde: '#7a5b3c', erdeH: '#a27e57', erdeD: '#4d3722', feuer: '#ec7a24', feuerH: '#ffd36b', pech: '#2e2925', pechH: '#6b6058', schnee: '#eef4f8', schneeD: '#b4c8d8', rauch: '#c9c2b6',
};
export const r2 = v => Math.round(v * 100) / 100;
// Werte immer maskieren: Farben, Kennungen und Rang können aus einem fremden Spielstand stammen
const MASKE = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' };
export const at = o => { let s = ''; for (const k in o) { const v = o[k]; if (v !== undefined && v !== null) s += ` ${k}="${typeof v === 'number' ? v : String(v).replace(/[&"<>]/g, m => MASKE[m])}"`; } return s; };
export const p = (d, fill, o) => `<path d="${d}"${at({ fill: fill || 'none', ...o })}/>`;             // Flaeche
export const l = (d, stroke, w = 2, o) => `<path d="${d}"${at({ fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o })}/>`; // Linie
export const c = (x, y, r, fill, o) => `<circle cx="${x}" cy="${y}" r="${r}"${at({ fill: fill || 'none', ...o })}/>`;
export const e = (x, y, a, b, fill, o) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}"${at({ fill: fill || 'none', ...o })}/>`;
export const g = (inner, o) => `<g${at(o)}>${inner}</g>`;
export const svg = (vb, w, h, inner, o) => `<svg class="mk" xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${at({ width: w, height: h, 'aria-hidden': 'true', focusable: 'false', ...o })}>${inner}</svg>`;

// Einfaerbung: bildet die Helligkeit jeder Farbe auf eine Farbrampe ab
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), un = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return un(x.map((v, i) => v + (y[i] - v) * t)); };
export const lum = h => { const [r, g, b] = hex(h); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
export const contrast = (a, b) => { const f = h => hex(h).map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0), x = f(a), y = f(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const TONES = { tinte: ['#1d1712', '#6e5b45', '#ecdfc4'], pergament: ['#3a2a1d', '#c7b48f', '#fbf3df'], gold: ['#2b1c08', '#c08a2e', '#fbe19a'], eisen: ['#15181b', '#7d8791', '#dde4ea'], stumm: ['#2f2a25', '#857b6e', '#c4baa9'], gut: ['#16240c', '#6f9f42', '#d5efb0'], schlecht: ['#2c0b04', '#c0452c', '#ffc9b4'], lasur: ['#0d1f38', '#4379c4', '#cfe2fb'] };
export function tone(s, t) {
  if (!t || t === 'farbe') return s; const R = TONES[t] || (/^#[0-9a-f]{6}$/i.test(t) ? [mix(t, '#120c07', 0.8), t, mix(t, '#ffffff', 0.6)] : null); if (!R) return s;
  return s.replace(/#[0-9a-f]{6}/gi, h => { const v = lum(h); return v < 0.5 ? mix(R[0], R[1], v * 2) : mix(R[1], R[2], (v - 0.5) * 2); });
}
export const dataURL = s => 'url("data:image/svg+xml,' + encodeURIComponent(s).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%3A/g, ':').replace(/%2F/g, '/').replace(/%2C/g, ',').replace(/%22/g, "'") + '")';

// Kleine Federzeichnungen (32 x 32). Die äußere Tinte hält auch schmale
// Stege zusammen. Ein schwächerer Binnenstrich trennt überlappende Flächen.
export const U = .9;
const feder = '#422819', falz = '#59361f';
export const K = (x, y, r) => E(x, y, r, r), E = (x, y, a, b) => `M${r2(x - a)} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0Z`;
export const R = (x, y, w, h, r = 0) => r ? `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${-(w - 2 * r)}q${-r} 0 ${-r} ${-r}v${-(h - 2 * r)}q0 ${-r} ${r} ${-r}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
const J = { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
export const F = (d, f, tr) => ({
  u: p(d, feder, { stroke: feder, 'stroke-width': U * 2, ...J, transform: tr }),
  v: p(d, f, { stroke: falz, 'stroke-width': .62, 'stroke-linejoin': 'round', 'paint-order': 'stroke', transform: tr }),
});
export const S = (d, f, w = 2, tr) => ({ u: l(d, feder, r2(w + U * 2), { transform: tr }), v: l(d, f, w, { transform: tr }) });
export const T = (d, f, o, tr) => ({ u: '', v: p(d, f, { opacity: o, transform: tr }) });                                                                // Flaeche innen, ohne Umriss
export const N = (d, f = feder, w = 1.3, tr, x) => ({ u: '', v: l(d, f, w, { transform: tr, ...x }) });                                               // Linie innen
export const ic = (...s) => s.map(x => x.u).join('') + s.map(x => x.v).join('');
export const turn = (a, s, x = 16, y = 16) => `<g transform="rotate(${a} ${x} ${y})">${s}</g>`;
export const put = (s, dx, dy, k = 1) => `<g transform="translate(${dx} ${dy})${k !== 1 ? ` scale(${k})` : ''}">${s}</g>`;
