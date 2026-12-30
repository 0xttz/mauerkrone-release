// Aufnahme des Fotomodus: Bild in Zielgröße, Rahmen darum, Datei. Der Rahmen hat einen einzigen Maler für Vorschau und Datei, nur der Maßstab ist ein anderer.
//   const B = blatt('quer', 'gold')                       Maße der Datei in Bildpunkten: { W, H, bild: { x, y, w, h } }
//   rahmenMalen(g, 'gold', B, k, { ort, zeit })           malt alles außer dem Bildfenster, k = Maßstab (Datei 1)
//   const { canvas } = aufnehmen(stage, L, { format, rahmen, fov, worte }); await datei(canvas, 'jpg')
// Schriften müssen vorher geladen sein: await schriften()
import { RNG } from '../core/rng.js';
import { EngineError } from '../render/engine.js';
import { klar, mix, pergament, siegel, wand, zitter, feder } from './menu-malen.js';
import { dateiname, ortVon, zeitpunkt } from './teilen-kit.js';

export const FORMATE = [{ id: 'quer', n: 'Quer', b: 16, h: 9, kante: 3840 }, { id: 'kino', n: 'Kino', b: 21, h: 9, kante: 3840 }, { id: 'quadrat', n: 'Quadrat', b: 1, h: 1, kante: 2880 }, { id: 'hoch', n: 'Hoch', b: 4, h: 5, kante: 3840 }, { id: 'handy', n: 'Handy', b: 9, h: 16, kante: 3840 }];
export const RAHMEN = [{ id: 'ohne', n: 'Ohne' }, { id: 'passepartout', n: 'Passepartout' }, { id: 'gold', n: 'Goldrahmen' }, { id: 'urkunde', n: 'Urkunde' }];
export const schriften = () => Promise.all(['600 40px "Grenze Gotisch"', '400 40px "Alegreya Sans"', 'italic 400 40px "Alegreya Sans"'].map(s => document.fonts.load(s, 'ÄÖÜßabc123'))).catch(() => { });

const ggt = (a, b) => (b ? ggt(b, a % b) : a), gerade = v => Math.round(v / 2) * 2;
// Ränder in Anteilen der kurzen Bildkante: oben, seitlich, unten
const RAND = { ohne: [0, 0, 0], passepartout: [0.085, 0.085, 0.115], gold: [0.088, 0.088, 0.088], urkunde: [0.082, 0.082, 0.285] };
export function blatt(format, rahmen = 'ohne', kante = 0) {
  const f = FORMATE.find(q => q.id === format) || FORMATE[0], [o, s, u] = RAND[rahmen] || RAND.ohne, K = Math.min(f.kante, kante || f.kante), t = ggt(f.b, f.h), b = f.b / t * 2, h = f.h / t * 2, m = Math.min(b, h); // b × h = kleinster Schritt mit genauem Seitenverhältnis und geraden Zahlen
  if (!o) { const q = K / Math.max(f.b, f.h), w = gerade(f.b * q), H = gerade(f.h * q); return { W: w, H, bild: { x: 0, y: 0, w, h: H }, kurz: Math.min(w, H) }; }
  const n = Math.floor(K / Math.max(b + 2 * s * m, h + (o + u) * m) + 1e-6), w = b * n, H = h * n, k = m * n, x = gerade(s * k), y = gerade(o * k), v = gerade(u * k), rest = K - Math.max(w + 2 * x, H + y + v), e = gerade(rest), d = gerade(e / 2); // der Rest bis zur vollen Kante geht in die Ränder
  return { W: w + 2 * x + e, H: H + y + v + e, bild: { x: x + d, y: y + d, w, h: H }, kurz: k };
}

// ---------- Rahmen ----------
export function rahmenMalen(g, rahmen, B, k = 1, worte = {}) {
  if (!RAND[rahmen] || rahmen === 'ohne') return; const e = B.kurz / 1000, W = B.W / e, H = B.H / e, b = { x: B.bild.x / e, y: B.bild.y / e, w: B.bild.w / e, h: B.bild.h / e }; // gerechnet wird in Tausendsteln der kurzen Bildkante
  g.save(); g.scale(k * e, k * e); g.lineJoin = 'miter'; g.lineCap = 'butt'; g.save(); g.beginPath(); g.rect(0, 0, W, H); g.rect(b.x, b.y, b.w, b.h); g.clip('evenodd'); MALER[rahmen](g, W, H, b, worte); g.restore(); g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); INS_BILD[rahmen](g, b); g.restore(); g.restore();
}
const stufen = (g, x0, y0, x1, y1, S) => { const v = g.createLinearGradient(x0, y0, x1, y1); for (const [t, f] of S) v.addColorStop(t, f); return v; };
// Vier auf Gehrung geschnittene Leisten um ein Rechteck. a, i = Abstand des äußeren und inneren Randes vom Bild; farbe(seite) liefert die Füllung
function leisten(g, b, a, i, farbe) {
  const A = [[b.x - a, b.y - a], [b.x + b.w + a, b.y - a], [b.x + b.w + a, b.y + b.h + a], [b.x - a, b.y + b.h + a]], I = [[b.x - i, b.y - i], [b.x + b.w + i, b.y - i], [b.x + b.w + i, b.y + b.h + i], [b.x - i, b.y + b.h + i]];
  for (let s = 0; s < 4; s++) { const n = (s + 1) % 4; g.beginPath(); g.moveTo(...A[s]); g.lineTo(...A[n]); g.lineTo(...I[n]); g.lineTo(...I[s]); g.closePath(); g.fillStyle = farbe(s, A[s], I[s]); g.fill(); g.lineWidth = 0.4; g.strokeStyle = g.fillStyle; g.stroke(); } // s: oben, rechts, unten, links
}
const quer = (g, s, b, a, i, S) => (s === 0 ? stufen(g, 0, b.y - a, 0, b.y - i, S) : s === 1 ? stufen(g, b.x + b.w + a, 0, b.x + b.w + i, 0, S) : s === 2 ? stufen(g, 0, b.y + b.h + a, 0, b.y + b.h + i, S) : stufen(g, b.x - a, 0, b.x - i, 0, S)); // Verlauf quer zur Leiste, von außen nach innen
const schatten = (g, b, t, s) => { for (const [x, y, x1, y1, w, h, q] of [[b.x, b.y, b.x, b.y + t, b.w, t, 1], [b.x, b.y, b.x + t, b.y, t, b.h, 0.8], [b.x + b.w - t * 0.4, b.y, b.x + b.w - t * 0.4, b.y, t * 0.4, b.h, 0], [b.x, b.y + b.h, b.x, b.y + b.h, b.w, 0, 0]]) if (q) { g.fillStyle = stufen(g, x, y, x1, y1, [[0, `rgba(12,8,4,${s * q})`], [0.35, `rgba(12,8,4,${s * q * 0.42})`], [1, 'rgba(12,8,4,0)']]); g.fillRect(x, y, w, h); } };

const MALER = {
  // Museumskarton: gebrochenes Weiß mit feiner Faser, Schrägschnitt, darum ein Hauch dunklere Kante
  passepartout(g, W, H, b) {
    g.fillStyle = '#ece7db'; g.fillRect(0, 0, W, H); g.fillStyle = stufen(g, 0, 0, W, H, [[0, 'rgba(255,255,250,.55)'], [0.5, 'rgba(255,255,250,0)'], [1, 'rgba(120,104,78,.14)']]); g.fillRect(0, 0, W, H);
    const r = new RNG(11), n = Math.round(W * H / 420); for (let i = 0; i < n; i++) { const x = r.range(0, W), y = r.range(0, H), a = r.range(0, 3.14), L = r.range(1.5, 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.lineWidth = r.range(0.25, 0.6); g.strokeStyle = r.chance(0.5) ? 'rgba(110,94,70,.10)' : 'rgba(255,255,255,.45)'; g.stroke(); }
    g.lineWidth = 0.7; g.strokeStyle = 'rgba(110,92,62,.42)'; const l = 17; g.strokeRect(b.x - l, b.y - l, b.w + l * 2, b.h + l * 2); g.lineWidth = 0.35; g.strokeRect(b.x - l - 2.6, b.y - l - 2.6, b.w + (l + 2.6) * 2, b.h + (l + 2.6) * 2);
    const t = 5.2; leisten(g, b, t, 0, s => ['#bdb39d', '#f7f3e9', '#fffdf6', '#cfc6b2'][s]); g.lineWidth = 0.5; g.strokeStyle = 'rgba(90,74,48,.35)'; g.strokeRect(b.x - t, b.y - t, b.w + t * 2, b.h + t * 2);
  },
  // Vergoldete Leiste: dunkle Außenkante, Wulst, Hohlkehle, geperlter Stab, schwarze Innenleiste. Licht von links oben
  gold(g, W, H, b) {
    const A = b.x, T = s => (s === 0 || s === 3 ? 1 : 0), G = ['#46300f', '#7c5a1f', '#ad8536', '#d0a856', '#f2e0ae'], zone = (a, i, hell, dunkel) => leisten(g, b, a, i, s => quer(g, s, b, a, i, T(s) ? hell : dunkel));
    g.fillStyle = '#1b120a'; g.fillRect(0, 0, W, H); zone(A, A - 4, [[0, '#2a1a0a'], [1, G[1]]], [[0, '#160d05'], [1, G[0]]]);
    zone(A - 4, A - 34, [[0, G[1]], [0.18, G[3]], [0.36, G[4]], [0.6, G[3]], [0.86, G[1]], [1, G[0]]], [[0, G[0]], [0.25, G[1]], [0.55, G[2]], [0.78, G[3]], [0.94, G[2]], [1, G[0]]]); // Wulst
    zone(A - 34, A - 62, [[0, '#3b2307'], [0.25, G[0]], [0.6, G[1]], [0.88, G[2]], [1, G[4]]], [[0, G[4]], [0.14, G[3]], [0.42, G[2]], [0.78, G[1]], [1, '#3b2307']]); // Hohlkehle
    zone(A - 62, A - 76, [[0, G[3]], [0.35, G[4]], [1, G[1]]], [[0, G[1]], [0.65, G[3]], [1, G[2]]]); zone(12, 5, [[0, '#0e0906'], [0.6, '#2c2018'], [1, '#120c08']], [[0, '#1c130d'], [0.5, '#3a2b20'], [1, '#0f0a07']]); zone(5, 0, [[0, G[1]], [0.5, G[3]], [1, G[2]]], [[0, G[2]], [0.5, G[4]], [1, G[1]]]);
    const r = new RNG(5), a = (A - 34 + A - 62) / 2; g.globalCompositeOperation = 'source-atop'; // Blattgold: Stoßkanten der Blätter und abgeriebene Stellen, unter denen der rote Bolus steht
    for (const [L, s] of [[W, 0], [W, 2], [H, 3], [H, 1]]) for (let p = 0; p < L; p += r.range(48, 66)) { const [x, y, w, h] = s === 0 ? [p, 0, 0.9, A - 12] : s === 2 ? [p, H - A + 12, 0.9, A - 12] : s === 3 ? [0, p, A - 12, 0.9] : [W - A + 12, p, A - 12, 0.9]; g.fillStyle = 'rgba(255,240,196,.16)'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(70,36,6,.14)'; g.fillRect(x + (w < 1 ? 0.9 : 0), y + (h < 1 ? 0.9 : 0), w, h); }
    for (let i = 0; i < (W + H) * 0.36; i++) { const s = r.int(0, 3), q = r.chance(0.7) ? r.range(6, 30) : r.range(60, 74), p = r.range(0, s % 2 ? H : W), [x, y] = s === 0 ? [p, q] : s === 2 ? [p, H - q] : s === 3 ? [q, p] : [W - q, p], l = r.range(0.8, 5), d = r.range(0.4, 1.3); g.beginPath(); g.ellipse(x, y, s % 2 ? d : l, s % 2 ? l : d, r.range(-0.3, 0.3), 0, 7); g.fillStyle = r.chance(0.62) ? `rgba(126,42,18,${r.range(0.12, 0.42)})` : `rgba(255,244,206,${r.range(0.10, 0.35)})`; g.fill(); }
    g.globalCompositeOperation = 'source-over'; const perl = (x, y) => { const v = g.createRadialGradient(x - 1.5, y - 1.7, 0.3, x, y, 5); v.addColorStop(0, '#fff3c4'); v.addColorStop(0.35, G[3]); v.addColorStop(0.8, G[1]); v.addColorStop(1, G[0]); g.fillStyle = v; g.beginPath(); g.arc(x, y, 4.4, 0, 7); g.fill(); }, m = 19; // Perlstab
    for (const [x0, y0, x1, y1] of [[b.x - m, b.y - m, b.x + b.w + m, b.y - m], [b.x - m, b.y + b.h + m, b.x + b.w + m, b.y + b.h + m], [b.x - m, b.y - m, b.x - m, b.y + b.h + m], [b.x + b.w + m, b.y - m, b.x + b.w + m, b.y + b.h + m]]) { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / 11.5); for (let i = 0; i <= n; i++) perl(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); }
    // Eckblätter in der Kehle verdecken die Gehrung
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [W, H, -1, -1], [0, H, 1, -1]]) { g.save(); g.translate(x, y); g.scale(sx, sy); const c = A - a; for (const w of [-0.95, -0.5, 0, 0.5, 0.95]) { g.save(); g.translate(c - 13, c - 13); g.rotate(Math.PI / 4 + w * 1.15); g.beginPath(); g.moveTo(0, -4); g.quadraticCurveTo(20, -11, 40 - Math.abs(w) * 8, 0); g.quadraticCurveTo(20, 11, 0, 4); g.closePath(); const licht = (sx > 0 ? 0.5 : 0.25) + (sy > 0 ? 0.4 : 0.1); g.fillStyle = stufen(g, 0, -9, 0, 9, [[0, mix(G[2], G[4], licht)], [0.5, G[2]], [0.54, G[1]], [1, mix(G[1], G[3], licht * 0.7)]]); g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(58,32,6,.75)'; g.stroke(); g.restore(); } g.beginPath(); g.arc(c - 13, c - 13, 8, 0, 7); const v = g.createRadialGradient(c - 13 - 2.5 * sx, c - 13 - 2.5 * sy, 0.5, c - 13, c - 13, 8.5); v.addColorStop(0, G[4]); v.addColorStop(0.55, G[2]); v.addColorStop(1, G[0]); g.fillStyle = v; g.fill(); g.restore(); }
  },
  // Urkunde: Pergament auf dem Schreibtisch des Hofmalers, Ort in Fraktur, Zeile darunter, Siegel rechts
  urkunde(g, W, H, b, { ort = '', zeit = '' } = {}) {
    wand(g, W, H, { seed: 9, breite: 190 }); g.fillStyle = 'rgba(8,4,2,.34)'; g.fillRect(0, 0, W, H); const R = 17, w = W - R * 2, h = H - R * 2; for (let i = 6; i > 0; i--) { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(R - i * 0.6 + 2, R - i * 0.4 + 5, w + i * 1.8, h + i * 1.8); }
    g.save(); g.translate(R, R); g.lineJoin = 'round'; pergament(g, w, h, { seed: 23, rand: 5, falten: 0, alt: 0.9 }); g.restore(); const rot = '#8e2a1a', tinte = '#2a1a10';
    g.strokeStyle = klar(tinte, 0.85); g.lineWidth = 2.2; g.strokeRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16); g.lineWidth = 0.8; g.strokeRect(b.x - 12.5, b.y - 12.5, b.w + 25, b.h + 25); g.lineWidth = 1; g.strokeRect(b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1);
    const y0 = b.y + b.h + 13, y1 = H - R, hoch = y1 - y0, r = 62, sx = b.x + b.w - r - 8, sy = y0 + hoch * 0.50, xL = b.x + 4, platz = sx - r - 34 - xL, m = /^(\S+)\s+(.+)$/.exec(zeit), satz = (m ? `Im ${m[1]} des Jahres ${m[2]}` : zeit) + (zeit ? ' · ' : '') + 'festgehalten vom Hofmaler';
    const passt = (t, font, s, min) => { for (; ;) { g.font = font.replace('#', s.toFixed(1)); if (g.measureText(t).width <= platz || s <= min) return s; s *= 0.96; } }; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const s1 = passt(ort, '600 #px "Grenze Gotisch", serif', 92, 40); g.font = `600 ${s1}px "Grenze Gotisch", serif`; const erst = [...ort][0] || '', rest = [...ort].slice(1).join(''), yT = y0 + hoch * 0.56, wE = g.measureText(erst).width; g.fillStyle = rot; g.fillText(erst, xL, yT, platz); g.fillStyle = tinte; g.fillText(rest, xL + wE, yT, platz - wE);
    const bT = Math.min(platz, g.measureText(ort).width); g.save(); g.lineCap = 'round'; feder(g, zitter([[xL + 2, yT + 21], [xL + bT * 0.5, yT + 18.5], [xL + bT, yT + 21.5]], 0.6, 9, 5), 1.7, klar(rot, 0.85), 3); g.restore();
    const s2 = passt(satz, 'italic 400 #px "Alegreya Sans", sans-serif', 33, 16); g.font = `italic 400 ${s2}px "Alegreya Sans", sans-serif`; g.fillStyle = klar(tinte, 0.86); g.fillText(satz, xL + 2, yT + 30 + s2, platz);
    g.save(); g.lineJoin = g.lineCap = 'round'; for (const [dx, dr] of [[-20, -0.16], [17, 0.13]]) { g.save(); g.translate(sx + dx, sy + 20); g.rotate(-dr); g.beginPath(); g.moveTo(-13, 0); g.lineTo(-13, r + 34); g.lineTo(0, r + 24); g.lineTo(13, r + 34); g.lineTo(13, 0); g.closePath(); g.fillStyle = stufen(g, -13, 0, 13, 0, [[0, '#5f1d15'], [0.4, '#93332a'], [1, '#501711']]); g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(40,8,4,.7)'; g.stroke(); g.restore(); } siegel(g, sx, sy, r, { farbe: '#8e2f25', seed: 4, bild: zinnenkranz }); g.restore();
  },
};
// Mauerkrone im Siegel: drei Türme, zwei Zinnen, ein Tor
function zinnenkranz(g, b, farbe) { const u = b / 14; g.fillStyle = farbe; g.beginPath(); for (const [x, y, w, h] of [[-7, -1, 14, 5.6], [-7, -4.4, 3.4, 3.6], [3.6, -4.4, 3.4, 3.6], [-1.9, -5.4, 3.8, 4.6], [-3.1, -2.4, 0.9, 1.5], [2.2, -2.4, 0.9, 1.5]]) g.rect(x * u, y * u, w * u, h * u); for (const x of [-7, -4.7, 3.6, 5.9]) g.rect(x * u, -5.6 * u, 1.1 * u, 1.3 * u); for (const x of [-1.9, -0.55, 0.8]) g.rect(x * u, -6.6 * u, 1.1 * u, 1.3 * u); g.fill(); g.fillStyle = 'rgba(70,12,6,.55)'; g.beginPath(); g.moveTo(-1.2 * u, 4.6 * u); g.lineTo(-1.2 * u, 1.4 * u); g.arc(0, 1.4 * u, 1.2 * u, Math.PI, 0); g.lineTo(1.2 * u, 4.6 * u); g.fill(); }

const INS_BILD = { passepartout: (g, b) => schatten(g, b, 13, 0.34), gold: (g, b) => schatten(g, b, 22, 0.55), urkunde: (g, b) => { g.lineWidth = 1.4; g.strokeStyle = 'rgba(42,26,16,.5)'; g.strokeRect(b.x, b.y, b.w, b.h); } };

// ---------- Aufnehmen ----------
// Ein Bild, das die Grafikkarte nicht mehr unterbringt, kommt leer zurück: dann eine Nummer kleiner
const probe = typeof document === 'undefined' ? null : document.createElement('canvas'); if (probe) { probe.width = 32; probe.height = 18; }
function leer(c, B) { const g = probe.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 32, 18); g.drawImage(c, B.bild.x, B.bild.y, B.bild.w, B.bild.h, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s === 0; }
export function aufnehmen(stage, L, { format = 'quer', rahmen = 'ohne', fov, worte = {} } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), grenze = stage.engine.renderer?.backend?.device?.limits?.maxTextureDimension2D || 4096; let fehler = null;
  for (const [fein, kante] of [[1.5, 0], [1.2, 0], [1, 0], [1, 2880], [1, 1920]]) {
    const B = blatt(format, rahmen, kante), { x, y, w, h } = B.bild, ss = Math.min(fein, Math.max(1, Math.sqrt(17e6 / (w * h))), grenze / Math.max(w, h)); c.width = B.W; c.height = B.H; g.imageSmoothingQuality = 'high';
    try { L.gross(w, h, fov, q => g.drawImage(q, 0, 0, q.width, q.height, x, y, w, h), ss); if (!leer(c, B)) { rahmenMalen(g, rahmen, B, 1, worte); return { canvas: c, w: B.W, h: B.H }; } } catch (e) { fehler = e; if (stage.engine.lost) break; }
  }
  c.width = c.height = 0; throw fehler instanceof EngineError ? fehler : new EngineError('foto', 'Das Bild ist nichts geworden: Der Grafikkarte fehlt gerade der Platz dafür. Andere Fenster schließen und noch einmal versuchen.', fehler);
}
export const datei = (canvas, typ = 'jpg') => new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new EngineError('foto', 'Das Bild ließ sich nicht als Datei verpacken.'))), typ === 'png' ? 'image/png' : 'image/jpeg', 0.95));
export const name = (game, typ = 'jpg', nr = 0) => dateiname(`${ortVon(game)}, ${zeitpunkt(game.world)}${nr ? ` (${nr})` : ''}`, typ);

// ---------- Zwischenablage ----------
export const KOPIEREN = !!(globalThis.navigator?.clipboard?.write && globalThis.ClipboardItem);
export const kopieren = zusage => { if (!KOPIEREN) return Promise.resolve(false); try { return navigator.clipboard.write([new ClipboardItem({ 'image/png': zusage })]).then(() => true, e => { console.warn('Kopieren: ' + e.message); return false; }); } catch (e) { console.warn('Kopieren: ' + e.message); return Promise.resolve(false); } };
