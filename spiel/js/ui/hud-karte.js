// Minikarte: Kartenbild, Truppen, Sichtfeld, Alarmringe. Klicken und Ziehen bewegt den Blick, Rechtsklick schickt Truppen.
import { vorruecken } from '../render/verband.js';
import { h, I, kopf, fuss, taste, kl } from './hud-core.js';
import { TER } from '../data/terrain.js';
import { teamHex } from '../data/teams.js';
import { BLD } from '../data/buildings.js';

let malen = null, ortZeichen; try { ({ drawMap: malen, ortZeichen } = await import('./mapimg.js')); } catch { /* einfaches Kartenbild */ }
export const kannMalen = () => malen;
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
// Farben nach Verhältnis (auf Wunsch): eigen blau, Freund hellblau, Feind orange, sonst grau
export const BEZUG = { own: '#3f8fe0', ally: '#8fd0f2', foe: '#f0862a', neutral: '#d9cfae' };

// Einfaches Kartenbild, falls mapimg.js fehlt
const GRUND = { [TER.GRASS]: [112, 128, 66], [TER.MEADOW]: [92, 122, 48], [TER.DRY]: [146, 138, 84], [TER.SAND]: [190, 170, 118], [TER.ROCK]: [138, 130, 118], [TER.DEEP]: [48, 84, 108], [TER.SHALLOW]: [86, 124, 138], [TER.MARSH]: [86, 92, 62], [TER.FOREST]: [84, 100, 52], [TER.DIRT]: [132, 106, 72] };
function ersatz(ctx, w, { size, players, hide }) {
  const N = w.N, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), D = g.createImageData(N, N), q = D.data, H = w.h || w.map.h, ter = w.map.ter, W = N + 1, px = (i, r, a, b) => { q[i * 4] = r; q[i * 4 + 1] = a; q[i * 4 + 2] = b; q[i * 4 + 3] = 255; };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const i = z * N + x, f = GRUND[ter[i]] || GRUND[0], s = kl(1 + (H[z * W + x + 1] - H[(z + 1) * W + x]) * 0.22, 0.7, 1.3), k = ((x * 7 + z * 13) % 5 - 2) * 1.2; px(i, f[0] * s + k, f[1] * s + k, f[2] * s + k); }
  for (const t of w.trees) if (t.st !== 2) { const i = (t.z | 0) * N + (t.x | 0); px(i, 52, 74, 36); } for (let i = 0; i < N * N; i++) { if (w.moat[i] === 2) px(i, 58, 98, 124); }
  for (const b of w.blds) { if (BLD[b.t].trap || hide?.(b)) continue; const f = b.pl >= 0 ? hex(players[b.pl]) : b.pl === -1 ? [206, 190, 150] : [90, 40, 30], feld = BLD[b.t].field; for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && z >= 0 && x < N && z < N) { const e = x === b.x || z === b.z || x === b.x + b.w - 1 || z === b.z + b.d - 1, k = feld && !e ? 0.35 : 1, i = (z * N + x) * 4; for (let a = 0; a < 3; a++) q[i + a] = q[i + a] * (1 - k) + f[a] * (e ? 0.72 : 1) * k; } }
  for (let i = 0; i < N * N; i++) if (w.wk[i]) { const f = w.wown[i] >= 0 ? hex(players[w.wown[i]]) : [120, 120, 120]; if (w.wk[i] === 1) px(i, 116, 82, 46); else px(i, 214 * 0.72 + f[0] * 0.28, 208 * 0.72 + f[1] * 0.28, 194 * 0.72 + f[2] * 0.28); }
  g.putImageData(D, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, size, size);
}

// Die Bühne begrenzt jeden Eckpunkt einzeln. Für die Karte brauchen wir
// den Schnitt der ganzen Blickfläche mit dem Land, auch an zwei Rändern.
function ausschnitt(game, N) {
  const { stage, view: v } = game;
  let ecken = game.corners();
  if (ecken.length !== 4) {
    const q = v.dist * 0.42;
    ecken = [[-1.4, -1], [1.4, -1], [1.4, 1], [-1.4, 1]].map(([x, z]) => [v.x + x * q, v.z + z * q]);
  } else if (stage?.ray && stage.rig?.heightAt) {
    const [W, H] = stage.camera.userData.px || [innerWidth, innerHeight];
    ecken = ecken.map(([x, z], i) => {
      if (x > 0 && x < N && z > 0 && z < N) return [x, z];
      const { origin: o, direction: d } = stage.ray(i === 1 || i === 2 ? W : 0, i < 2 ? 0 : H);
      if (d.y >= -0.01) return [x, z];
      const l = (stage.rig.heightAt(x, z) - o.y) / d.y;
      return [o.x + l * d.x, o.z + l * d.z];
    });
  }
  for (const achse of [0, 1]) for (const rand of [0, N]) {
    if (!ecken.some(p => rand ? p[achse] > N : p[achse] < 0)) continue;
    const drin = p => rand ? p[achse] <= N : p[achse] >= 0, schnitt = [];
    let a = ecken.at(-1);
    for (const b of ecken) {
      if (drin(a) !== drin(b)) {
        const f = (rand - a[achse]) / (b[achse] - a[achse]);
        schnitt.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
      }
      if (drin(b)) schnitt.push(b);
      a = b;
    }
    ecken = schnitt;
  }
  return ecken;
}

function blick(g, game, N, k, px) {
  const v = game.view, n = k * N, s = Math.sin(v.yaw), c = Math.cos(v.yaw), ecken = ausschnitt(game, N);
  g.save(); g.lineJoin = 'round'; g.beginPath();
  let hinten = Infinity;
  for (let i = 0; i < ecken.length; i++) {
    const [x, z] = ecken[i], [a, b] = ecken[(i + 1) % ecken.length];
    g.lineTo(kl(x * k, px, n - px), kl(z * k, px, n - px));
    // Schnitt der Blickachse mit dem hinteren Bildrand, auch am Kartenrand.
    const u = (x - v.x) * c - (z - v.z) * s, t = (a - v.x) * c - (b - v.z) * s;
    if ((u < 0) === (t < 0)) continue;
    const f = u / (u - t), d = (v.x - x - (a - x) * f) * s + (v.z - z - (b - z) * f) * c;
    if (d > 0) hinten = Math.min(hinten, d * k);
  }
  g.closePath(); g.strokeStyle = '#352315'; g.lineWidth = 2.8 * px; g.stroke();
  g.strokeStyle = '#fff6db'; g.lineWidth = 1.35 * px; g.stroke();
  if (Number.isFinite(hinten)) {
    // Außen an den Rahmen setzen, damit die Spitze keine Durchfahrt im Blickfeld verdeckt.
    // Am Kartenrand rückt sie nach innen.
    const ab = hinten + 4 * px, x = v.x * k - s * ab, z = v.z * k - c * ab;
    g.translate(kl(x, 5 * px, n - 5 * px), kl(z, 5 * px, n - 5 * px)); g.rotate(-v.yaw); g.scale(px, px);
    pfeil(g);
  }
  g.restore();
}

function pfeil(g) {
  g.beginPath(); g.moveTo(-4.2, -1.6); g.lineTo(0, 4.2); g.lineTo(4.2, -1.6); g.lineTo(0, -0.5); g.closePath();
  g.strokeStyle = '#352315'; g.lineWidth = 2.2; g.stroke(); g.fillStyle = '#ffd578'; g.fill();
  g.beginPath(); g.moveTo(-4.2, -1.6); g.lineTo(0, 4.2); g.lineTo(0, -.5); g.closePath(); g.fillStyle = '#fff1be'; g.fill();
}

function truppZeichen(p, art, x, y, r) {
  if (art === 'lord') { r *= 2.55; p.moveTo(x, y - r); p.lineTo(x + r, y); p.lineTo(x, y + r); p.lineTo(x - r, y); p.closePath(); }
  else if (art === 'cw') { r *= 2.2; p.moveTo(x, y - r); p.lineTo(x + r, y + r * 0.8); p.lineTo(x - r, y + r * 0.8); p.closePath(); }
  else p.rect(x - r, y - r, r * 2, r * 2);
}
function tinte(g, p, farbe, eigen, px) {
  g.strokeStyle = '#281c15'; g.lineWidth = (eigen ? 3.2 : 1.8) * px; g.stroke(p);
  if (eigen) { g.strokeStyle = '#fff7da'; g.lineWidth = 1.75 * px; g.stroke(p); }
  g.fillStyle = farbe; g.fill(p);
}

export class Karte {
  constructor(H) {
    this.H = H; this.cv = h('canvas.kt-b', { 'aria-label': 'Karte', role: 'img', tip: () => this.legende(), style: { margin: '0' } }); this.al = h('.kt-a'); this.g = this.cv.getContext('2d'); this.grund = document.createElement('canvas'); this.truppen = document.createElement('canvas'); this._truppenT = -1; this._truppenKey = ''; this.alt = -1e9; this.ringe = [];
    // Im Pausenmodus ändert sich die Versionsnummer der Wegfindung noch nicht.
    H.hoer('cmd', c => { if (c.t === 'wall' || c.t === 'raze' || c.t === 'undo' || c.t === 'gate' || c.t === 'riegel') this.alt = -1e9; });
    H.hoer('welt', e => { if (e.k === 'mauerfall' || (e.k === 'tor' && e.was !== 'stoss') || e.k === 'baufall') this.alt = -1e9; });
    const kn = (ui, b, n, code, f, d) => h('button.knopf.bild.klein.kt-k', { ui: 'map:' + ui, click: f, 'aria-label': n, tip: () => [kopf(n, { taste: code && taste(code) }), h('p', d)] }, I(b, 18));
    this.el = h('section.minikarte.tafel.schlicht', { ui: 'map', 'aria-label': 'Karte', 'data-tipseite': 'rechts' }, h('.kt-f', this.cv, this.al), h('.kt-l', kn('home', 'krone', 'Zur Hauptburg', 'Home', () => H.game.home(), 'Zurück nach Hause. Der Weg ist kurz, die Treppe lang.'), kn('alarm', 'glocke', 'Zum letzten Alarm', 'Space', () => H.meld.springe(), 'Springt reihum zu den letzten Vorfällen.'))); H.el.append(this.el);
    let zieht = 0; const ort = e => { const r = this.cv.getBoundingClientRect(), N = H.w.N; return [kl((e.clientX - r.left) / r.width, 0, 1) * N, kl((e.clientY - r.top) / r.height, 0, 1) * N]; }, hin = (e, s) => { const [x, z] = ort(e); H.game.focus(x, z, { secs: s }); this.sicht = ''; };
    this.cv.addEventListener('pointerdown', e => {
      if (!H.w || (e.button !== 0 && e.button !== 2)) return;
      const game = H.game, mode = game.mode, right = e.button === 2 || e.ctrlKey;
      if (right && mode) { game.setMode(null); return; }
      const order = mode?.k === 'order' && ['amove', 'move', 'patrol'].includes(mode.o);
      if (!right && !order && mode?.k !== 'rally') {
        zieht = 1; this.cv.setPointerCapture(e.pointerId); hin(e, 0.35); return;
      }
      const [x, z] = ort(e).map(v => Math.min(v, H.w.N - 0.01));
      if (mode?.k === 'rally') {
        if (game.cmd({ t: 'rally', id: mode.id, x, z }).ok) game.setMode(null);
        return;
      }
      const ids = game.soldiers;
      if (!ids.length) return;
      const q = e.shiftKey ? 1 : undefined, form = game.form ? 1 : undefined;
      const result = mode?.o === 'amove' ? vorruecken(game, x, z, q, form)
        : game.cmd({ t: 'order', ids, o: mode?.o || 'move', x, z, q, form });
      if (!result.ok) return;
      if (mode && !e.shiftKey) game.setMode(null);
      this.ring(x, z, 0);
    });
    this.cv.addEventListener('pointermove', e => { if (zieht) hin(e, 0); }); const los = () => { zieht = 0; }; this.cv.addEventListener('pointerup', los); this.cv.addEventListener('pointercancel', los);
  }
  neu() { this.alt = -1e9; this.sicht = ''; this.ringe = []; this.al.replaceChildren(); this.masz(); this.tick(true); }
  masz() { const r = this.cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), n = Math.max(64, Math.round(r.width * k)); this.px = Math.max(k * 0.88, n / 232); if (n !== this.cv.width || n !== this.cv.height) { this.cv.width = this.cv.height = n; this.grund.width = this.grund.height = n; this.truppen.width = this.truppen.height = n; this._truppenT = -1; this.alt = -1e9; this.sicht = ''; } }
  alarm(x, z, lvl) { this.ring(x, z, lvl); }
  ring(x, z, lvl) { const N = this.H.w.N, t = performance.now(); if (this.ringe.length > 6 || this.ringe.some(r => Math.hypot(r.x - x, r.z - z) < 4 && t - r.t < 2500)) return; const e = h('i.ring.r' + lvl); e.style.left = x / N * 100 + '%'; e.style.top = z / N * 100 + '%'; this.al.append(e); const q = { x, z, t, e }; this.ringe.push(q); setTimeout(() => { e.remove(); const i = this.ringe.indexOf(q); if (i >= 0) this.ringe.splice(i, 1); }, lvl > 2 ? 9000 : lvl ? 6000 : 900); }
  bez(pl) { const { w, game } = this.H; return pl === game.me ? 'own' : pl === -1 ? 'neutral' : w.friend(pl, game.me) ? 'ally' : 'foe'; }
  farben() { const { w, game } = this.H; return w.pl.map(p => (game.settings.colorblind ? BEZUG[this.bez(p.id)] : teamHex(p.color))); }
  legende() {
    const { w, game } = this.H;
    if (!w || game.mode || this.H.buch?.offen || this.H.fenster?.offen || !this.orte) return;
    const arten = { blick: 'Blickrichtung', lord: 'Burgherr', mil: 'Truppen', cw: 'Gerät', frei: 'Ohne Banner', keep: 'Hauptburg', hamlet: 'Weiler', camp: 'Räuberlager', siegetent: 'Rüstzelt', furt: 'Flachwasser', gate: 'Tor passierbar', zu: 'Tor gesperrt' };
    const farben = this.farben(), key = [game.me, ...farben, ...this.orte, ...this.heere].join('|');
    if (this.key !== key) {
      this.key = key;
      const zeichen = t => {
        const cv = h('canvas', { width: 36, height: 32 }), g = cv.getContext('2d');
        g.scale(2, 2); g.lineJoin = 'round';
        if (t === 'blick') { g.translate(9, 9); g.scale(1.25, -1.25); pfeil(g); }
        else if (this.heere.has(t)) {
          const pl = this.heere.get(t), p = new Path2D(); truppZeichen(p, t, 9, 8, t === 'mil' || t === 'frei' ? 3 : 2);
          tinte(g, p, farben[pl] || '#2b1410', pl === game.me, 1);
        } else ortZeichen(g, t, 9, 8, 1.15, this.orte.get(t));
        return h('span.vorr', h('img', { width: 18, height: 16, alt: '', src: cv.toDataURL() }), arten[t]);
      };
      this.schluessel = h('.tg', Object.keys(arten).filter(t => t === 'blick' || this.heere.has(t) || this.orte.has(t)).map(zeichen));
    }
    return [kopf(w.map.name || 'Landkarte'), this.schluessel, fuss('Norden ist oben. Ziehen bewegt den Blick.')];
  }
  tick(voll) {
    const { w } = this.H; if (!w) return; const t = performance.now(), n = this.cv.width; const bv = w.pl[this.H.game.me].bver, av = w.pl.reduce((a, p) => a + (p.bver || 0), 0) + '|' + (w.nav?.ver || 0), alt = t - this.alt; // Grund nur neu malen, wenn gebaut oder zerstört wurde, selten auch wegen gefällter Bäume
    if (voll === true || alt > 45000 || (bv !== this.bv && alt > 700) || (av !== this.av && alt > 3000)) {
      this.alt = t; this.bv = bv; this.av = av;
      const { game } = this.H, c = this.grund.getContext('2d');
      this.orte = new Map();
      const opt = { size: n, schnee: w.flags.pr === 'glocke', hide: b => game.stage?.geheim?.(b), players: this.farben(), mini: { me: game.me, px: this.px, zeichen: this.orte } };
      try {
        (malen || ersatz)(c, this.vorlage(t), opt);
        if (malen && w.map.ter.some((t, i) => t === TER.SHALLOW && !w.nav.fixed[i])) this.orte.set('furt', null);
      } catch (e) {
        if (!this.warn) { this.warn = 1; console.warn('Kartenbild:', e.message); }
        this.orte.clear(); ersatz(c, w, opt);
      }
    }
    this._truppenT = -1;
    this.zeichne();
  }
  // Die Welt, wie der Kartenmaler sie sieht: Der Wald ist ein Schnappschuss. Sonst malt er bei jedem gefällten Baum die ganze Baumschicht neu, und das sind Tausende Bildchen
  vorlage(t) {
    const { w } = this.H;
    if (this.quelle !== w || t - this.waldT > 40000) {
      const n = w.trees.reduce((a, q) => a + (q.st !== 2 ? 1 : 0), 0);
      if (this.quelle !== w || Math.abs(n - this.waldN) > 5) { this.quelle = w; this.waldT = t; this.waldN = n; this.abbild = Object.create(w, { trees: { value: w.trees.map(q => ({ ...q })) } }); }
      else { this.waldT = t; }
    }
    return this.abbild;
  }
  zeichne() {
    const { w, game } = this.H, g = this.g, n = this.cv.width, k = n / w.N, px = this.px, P = this.farben();
    const tKey = `${game.me}|${game.settings.colorblind ? 1 : 0}|${n}`;
    if (this._truppenW !== w || this._truppenT !== w.t || this._truppenKey !== tKey) {
      this._truppenW = w; this._truppenT = w.t; this._truppenKey = tKey;
      const tg = this.truppen.getContext('2d');
      tg.clearRect(0, 0, n, n);
      // Ein Umriss je Heer. Gerät und Burgherren bleiben auch in dichten Reihen kenntlich.
      const reihen = { frei: new Map(), mil: new Map(), cw: new Map(), lord: new Map() };
      for (const u of w.units) {
        if (!u.mil || u.under || u.inside || u.rm || u.hp <= 0) continue;
        const art = u.u === 'lord' ? 'lord' : u.cw ? 'cw' : u.pl < 0 ? 'frei' : 'mil', reihe = reihen[art];
        let p = reihe.get(u.pl); if (!p) reihe.set(u.pl, p = new Path2D());
        truppZeichen(p, art, u.x * k, u.z * k, 1.65 * px);
      }
      tg.save(); tg.lineJoin = 'round';
      this.heere ??= new Map(); this.heere.clear();
      for (const art in reihen) {
        const reihe = reihen[art]; if (!reihe.size) continue;
        this.heere.set(art, reihe.has(game.me) ? game.me : reihe.keys().next().value);
        for (const [pl, p] of reihe) if (pl !== game.me) tinte(tg, p, P[pl] || '#2b1410', false, px);
        if (reihe.has(game.me)) tinte(tg, reihe.get(game.me), P[game.me], true, px);
      }
      tg.restore();
    }
    g.clearRect(0, 0, n, n); g.drawImage(this.grund, 0, 0); g.drawImage(this.truppen, 0, 0);
    this.H.sturm?.malen(g, k, Math.max(1.5, n / 130));
    this.H.marken?.karte(g, k, px);
    blick(g, game, w.N, k, px);
    const { x, y = 0, z, dist, yaw, pitch = 0 } = game.view;
    this.sicht = { x, y, z, dist, yaw, pitch };
  }
  // Auch eine Neigung auf der Stelle verschiebt die Bildränder.
  bild() {
    const v = this.H.game.view, s = this.sicht;
    if (s && Math.abs(s.x - v.x) < 0.1 && Math.abs(s.z - v.z) < 0.1 && Math.abs(s.y - (v.y || 0)) < 0.1 &&
      Math.abs(s.dist - v.dist) < 0.1 && Math.abs(s.yaw - v.yaw) < 0.001 && Math.abs(s.pitch - (v.pitch || 0)) < 0.001) return false;
    this.zeichne(); return true;
  }
}
