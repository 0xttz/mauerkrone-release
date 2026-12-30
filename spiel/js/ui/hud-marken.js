// Weltbild der Kapitel: Marken mit Schild, Wege, Kreise und Zeichen über Figuren. Was zu sehen ist, sagt weltbild(w, ctx)
// aus js/sim/preussen.js (dort steht auch die Form der Daten), hier wird es nur gezeichnet:
//   Boden und Abzeichen   js/render/overlay.js, je Bild über den Haken stage.marken in stage.signs()
//   Schilder              HTML in der Ebene .marken, unter allen Tafeln, denn das Overlay kann keinen Text
//   Randpfeile            Randpfeil aus js/ui/wegweiser.js, einer je Ziel außerhalb des Bildes
//   Minikarte             karte(), gerufen aus js/ui/hud-karte.js
// Geholt wird fünfmal je Sekunde, gezeichnet je Bild. Hängt mit Absicht nicht an settings.tips.
// Ausprobieren ohne Missionsdaten: window.__weltbild, siehe js/ui/kapitel-daten.js.
import { h, txt, zeig, kopf } from './hud-core.js';
import { Randpfeil, TEILE, kasten, schneidet } from './wegweiser.js';
import { weltbildVon } from './kapitel-daten.js';

const { hypot, max, min, sin, cos, tan, round, PI } = Math;
const TAKT = 200, RADIUS = 3;
const NEBEN = 0.25, HINTER = 0.35; // Deckung: Kreis, der gerade nicht gilt, und Versteck, das schon hinter der Gruppe liegt
// Auswahlringe und Prußen sind blau. Darum ist hier nichts blau: eigenes Ziel und eigener Weg golden, Gefahr rot, Orte hell

// Farbe am Boden, Deckung und Rang des Schilds: Je höher, desto eher behält es seinen Platz
const MARKE = {
  ziel: { farbe: 'warn', a: 0.95, rang: 3 },
  gefahr: { farbe: 'foe', a: 0.9, rang: 2 },
  ort: { farbe: 'neutral', a: 0.6, rang: 1 },
};
const WEG = {
  weg: { farbe: '#ffe09a', a: 1, w: 0.24, karte: '#f4d283' },
  grenze: { farbe: 'bad', a: 1, w: 0.46, karte: '#d8431f' },
  moeglich: { farbe: '#d9b48a', a: 0.8, w: 0.15, karte: '#b08a5c' },
  streife: { farbe: 'foe', a: 0.85, w: 0.16, karte: '#d8431f' },
  feind: { farbe: 'foe', a: 0.95, w: 0.28, karte: '#d8431f' },
};
const KREIS = {
  sicht: { farbe: 'foe', a: 0.85, saum: 1.6 },
  wacht: { farbe: 'warn', a: 0.55, saum: 1.6 }, // so weit reicht ein eigener Posten
  'sicht-nah': { farbe: 'foe', a: 0.75, flaeche: 1 },
  hoer: { farbe: 'warn', a: 0.6, saum: 1.6 },
  'bau-ok': { farbe: 'good', a: 0.8, saum: 3, bau: 1 },
  'bau-nein': { farbe: 'bad', a: 0.8, saum: 5, bau: 1 },
};
const ZEICHEN = {
  liegt: { bild: 'liegt', farbe: 'neutral', px: 22, a: 0.95 },
  gesehen: { bild: 'eye', farbe: 'bad', px: 28, a: 1 },
  knapp: { bild: 'eye', farbe: 'warn', px: 24, a: 1 },
  horcht: { bild: 'ohr', farbe: 'warn', px: 24, a: 1 },
  schlaeft: { bild: 'sleep', farbe: 'neutral', px: 22, a: 0.9 },
};

// Doppelte Namen bekommen eine Nummer, damit jede Marke ihr eigenes Schild behält
function kennungen(L) {
  const zahl = new Map();
  return L.map(m => {
    const k = String(m.id ?? m.n ?? m.art), n = zahl.get(k) || 0;
    zahl.set(k, n + 1);
    return n ? `${k}#${n}` : k;
  });
}
const mitte = pts => {
  let lang = 0;
  const L = pts.slice(1).map((p, i) => hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  for (const l of L) lang += l;
  let rest = lang / 2, i = 0;
  while (i < L.length - 1 && rest > L[i]) rest -= L[i++];
  const t = L[i] ? rest / L[i] : 0;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
};

export class Marken {
  constructor(H) {
    this.H = H;
    this.ebene = h('.marken', { hidden: true });
    H.el.prepend(this.ebene);
    this.ziele = new Map();
    this.schilder = new Map();
    const gleich = () => { this.takt = 0; };
    for (const e of ['sel', 'mode', 'cmd', 'goal', 'szene']) H.game.on(e, gleich);
    this.leeren();
  }

  leeren() {
    this.bild = null;
    this.takt = this.gemalt = 0;
    this.meide = [];
    for (const z of this.ziele.values()) z.pfeil?.el.remove();
    this.ziele.clear();
    this.schilder.clear();
    this.ebene.replaceChildren();
    zeig(this.ebene, false);
  }

  neu() {
    this.leeren();
    const S = this.H.game.stage;
    if (S) S.marken = O => this.male(O);
  }

  get an() {
    const { H } = this, g = H.game;
    return H.an && !!H.w && !H.w.over && !g.paused && !g.szene && !g.busy && g.stage?.over?.group.visible !== false;
  }

  // Zeigt gerade ein Kapitel den Weg? Dann schweigt der Wegweiser der Aufträge
  get fuehrt() { return !!this.bild && [...this.ziele.values()].some(z => z.m.art === 'ziel'); }

  // Was wird gerade gesetzt? Eine Bauart aus BLD oder eine Mauerart aus WALLS
  get bau() {
    const m = this.H.game.mode;
    return m?.k === 'build' ? m.b : m?.k === 'wall' ? m.w : null;
  }

  // Mitte der Bauvorschau unter dem Zeiger
  get bauplatz() {
    const m = this.H.game.mode;
    if (m?.k !== 'build' || m.x === undefined) return null;
    const [W, D] = this.H.w.dims(m.b, m.rot || 0);
    return { x: m.x + W / 2, z: m.z + D / 2 };
  }

  // Warum hier nicht gebaut werden soll. js/ui/controls.js zeigt es am Zeiger, wenn canBuild selbst nichts einwendet
  get bauGrund() { return (this.bau && this.an && this.bild?.bauGrund) || ''; }

  // Kacheln eines Zauns, den das Kapitel vorzeichnet. js/ui/controls.js fährt ihn mit der Palisade nach
  get umriss() { return (this.an && this.bild?.umriss) || null; }

  // Einheit unter einer Gefahrenmarke: im Ring am Boden oder auf ihrem Schild. js/ui/controls.js greift sie an
  feindBei(px, py, h) {
    if (!this.an || !this.gemalt) return 0;
    const { w, me } = this.H;
    for (const [k, z] of this.ziele) {
      const u = z.m.art === 'gefahr' && w.unit(z.m.id);
      if (!u || u.hp <= 0 || u.rm || !w.foe(me, u.pl)) continue;
      if (hypot(h.x - z.x, h.z - z.z) <= (z.m.r || RADIUS) + 0.5) return u.id;
      const e = this.schilder.get('m' + k)?.e, r = e && !e.hidden && e.getBoundingClientRect();
      if (r && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) return u.id;
    }
    return 0;
  }

  // ---------- Holen ----------
  tick() {
    const { H } = this, { w, game } = H;
    this.takt = performance.now() + (this.bau ? TAKT / 2 : TAKT); // beim Setzen soll der Grund am Zeiger nicht nachhinken
    const W = this.bild = weltbildVon(w, { bau: this.bau, bei: this.bauplatz, sel: [...game.sel.units] });
    const L = (W?.marken || []).filter(m => Number.isFinite(m.x) && Number.isFinite(m.z)), K = kennungen(L);
    for (const [k, z] of this.ziele) if (!K.includes(k)) { z.pfeil?.el.remove(); this.ziele.delete(k); }
    L.forEach((m, i) => {
      const alt = this.ziele.get(K[i]);
      if (!alt) { this.ziele.set(K[i], { m, x: m.x, z: m.z }); return; }
      alt.m = m;
      if (hypot(alt.x - m.x, alt.z - m.z) > 8) { alt.x = m.x; alt.z = m.z; } // ein Sprung ist kein Gang
    });
    const von = this.standort();
    for (const z of this.ziele.values()) {
      if (z.m.art !== 'ziel' && !z.m.pfeil) { z.pfeil?.el.remove(); z.pfeil = null; continue; }
      z.pfeil ||= this.neuerPfeil(z);
      const d = hypot(z.m.x - von.x, z.m.z - von.z);
      txt(z.pfeil.name, z.m.n || 'Ziel');
      txt(z.pfeil.weite, `${d > 20 ? round(d / 5) * 5 : round(d)} Schritt`);
    }
    if (this.fuehrt) this.meide = kasten(document, TEILE);
  }

  neuerPfeil(z) {
    const p = new Randpfeil(this.H, {
      ui: 'marke', click: () => this.H.game.focus(z.m.x, z.m.z),
      on: { contextmenu: e => { e.preventDefault(); this.H.game.emit('markenziel', z.m); } }, // js/ui/controls.js schickt die Gewählten hin
      tip: () => [kopf(z.m.n || 'Ziel'), h('p', `Von ${this.H.game.sel.units.length ? 'den gewählten Leuten' : 'der Bildmitte'} aus gemessen. Anklicken: Die Kamera fliegt hin. Rechtsklick: Die gewählten Leute gehen hin.`)],
    });
    p.weite = h('small.we-w');
    p.name.after(p.weite);
    return p;
  }

  // Entfernungen zählen von den gewählten Leuten aus, sonst von der Bildmitte
  standort() {
    const { w, game } = this.H, L = game.sel.units.map(id => w.unit(id)).filter(Boolean);
    if (!L.length) return game.view;
    return { x: L.reduce((a, u) => a + u.x, 0) / L.length, z: L.reduce((a, u) => a + u.z, 0) / L.length };
  }

  // ---------- Zeichnen, je Bild ----------
  male(O) {
    if (!this.an) { this.weg(); return; }
    const jetzt = performance.now();
    if (jetzt >= this.takt) this.tick();
    const W = this.bild, S = this.H.game.stage;
    if (!W || !S.rig) { this.weg(); return; }
    const dt = min(0.1, (jetzt - this.gemalt) / 1000);
    this.gemalt = jetzt;
    zeig(this.ebene, true);
    this.tafeln = [];
    this.pfeile = [];
    for (const [i, k] of (W.kreise || []).entries()) this.kreis(O, S, k, i);
    for (const [i, g] of (W.wege || []).entries()) this.weglinie(O, g, i);
    this.stellen(O, S, dt);
    for (const z of W.zeichen || []) this.zeichen(O, S, z);
    this.legen(S);
  }

  // Aus stage.signs() kommt in Zwischenszenen kein Ruf mehr: Dann räumt hud.update() auf
  wache() { if (this.gemalt && performance.now() - this.gemalt > 250) this.weg(); }

  weg() {
    if (!this.gemalt) return;
    this.gemalt = 0;
    zeig(this.ebene, false);
    for (const z of this.ziele.values()) z.pfeil?.weg();
  }

  // Wo die Figur gezeichnet steht. Außerhalb des Bildes hat die Bühne keinen Stand, dort genügt der gerechnete
  figur(S, id) {
    const u = this.H.w.unit(id);
    if (!u || u.rm || u.hp <= 0 || u.inside) return null;
    const m = S.mem.get(id);
    if (m?.x !== undefined && S.time - m.t < 0.1) return m;
    const a = this.H.game.alpha, zw = (o, n) => (o === undefined ? n : o + (n - o) * a);
    return { x: zw(u.ox, u.x), y: zw(u.oy, u.y), z: zw(u.oz, u.z) };
  }

  kreis(O, S, k, i) {
    const art = KREIS[k.art], p = k.id !== undefined ? this.figur(S, k.id) : k, v = S.rig.view;
    if (!art || !p || !(k.r > 0) || (art.bau && !this.bau)) return;
    if (hypot(p.x - v.x, p.z - v.z) > v.dist * 2.2 + k.r) return; // weit außerhalb: Ecken sparen
    const a = art.a * (k.gilt === 0 ? NEBEN : 1); // gilt = 0: Kreis der anderen Gangart, nur angedeutet
    O.circle(p.x, p.z, k.r, art.farbe, art.flaeche && k.gilt !== 0 ? { area: 1, a } : { fade: min(art.saum || 1.2, k.r * 0.4), a });
    if (!k.n) return;
    const x = p.x + sin(v.yaw) * k.r, z = p.z + cos(v.yaw) * k.r; // am fernen Rand, dort steht niemand davor
    this.schild('k' + i, k.n, `linie ${art.farbe}`, 0, x, this.H.w.hAt(x, z) + 0.1, z);
  }

  weglinie(O, g, i) {
    const art = WEG[g.art] || WEG.weg;
    if (!(g.pts?.length > 1)) return;
    O.line(g.pts, art.farbe, { w: art.w, a: art.a });
    if (!g.n) return;
    const [x, z] = mitte(g.pts);
    this.schild('w' + i, g.n, `linie ${g.art in WEG ? g.art : 'weg'}`, 0, x, this.H.w.hAt(x, z) + 0.3, z);
  }

  stellen(O, S, dt) {
    const { w } = this.H, v = S.rig.view, puls = S.rig.reduced ? 0 : sin(O.t * 2.6);
    const cam = S.camera, e = cam.matrixWorldInverse.elements, px = innerHeight / 2 / tan(cam.fov * PI / 360);
    const L = [];
    for (const [k, z] of this.ziele) {
      const { m } = z, art = MARKE[m.art] || MARKE.ort, g = 1 - Math.exp(-dt * 6);
      z.x += (m.x - z.x) * g;
      z.z += (m.z - z.z) * g;
      const y = max(w.hAt(z.x, z.z), -0.35), r = m.r || RADIUS;
      if (hypot(z.x - v.x, z.z - v.z) < v.dist * 2.2 + r) O.circle(z.x, z.z, r + (m.art === 'ziel' ? 0.14 * puls : 0), art.farbe, { a: art.a * (m.hinter ? HINTER : 1), fade: min(1.4, r * 0.45) });
      const [a, b] = S.screen(z.x, y, z.z), t = -(e[2] * z.x + e[6] * y + e[10] * z.z + e[14]);
      const q = { x: a, y: b, vor: t > 1, X: z.x, Z: z.z, r: r * px / max(1, t) };
      L.push([z, q, k, y, art]);
    }
    const meide = [...this.meide], l = innerHeight / 840, Q = L.map(([, q]) => q);
    for (const [z, q, k, y, art] of L) {
      const { m, pfeil: p } = z, schild = () => m.n && this.schild('m' + k, m.n, m.art in MARKE ? m.art : 'ort', art.rang, z.x, y + 1.5, z.z);
      if (!p) { schild(); continue; }
      p.meide = this.meide;
      const f = l * (p.fern ? 1.5 : 1); // kommt spät, geht früh: Am Rand flackert nichts
      p.fern = p.verdeckt(q, 36 * f, 26 * f, 48 * f);
      if (!p.fern) { p.weg(); schild(); continue; } // Schild oder Pfeil, nie beides
      p.meide = meide;
      p.F = { ...p.frei(), bottom: innerHeight }; // neben dem Pult ist auch unten Platz, das Pult selbst steht in meide
      p.zeige(q, S, Q);
      meide.push(p.kasten());
      this.pfeile.push(p.kasten());
    }
  }

  zeichen(O, S, z) {
    const art = ZEICHEN[z.z], m = art && this.figur(S, z.id);
    if (!m) return;
    const fern = kleiner(S.rig.view.dist), px = round(art.px * fern), y = m.y + 1.55, hat = z.wert !== undefined;
    O.badge(m.x, y, m.z, art.bild, z.stufe === 'knapp' ? 'bad' : art.farbe, px, { a: art.a, dy: hat ? 7 : 0 });
    if (hat) O.bar(m.x, y, m.z, z.wert, (z.stufe ? z.stufe === 'knapp' : z.wert > 0.6) ? 'bad' : 'warn', round(30 * fern), { h: 5, dy: -px / 2 });
  }

  // ---------- Schilder ----------
  schild(k, n, art, rang, x, y, z) {
    let s = this.schilder.get(k);
    if (!s) {
      s = { e: h('.ma') };
      this.schilder.set(k, s);
      this.ebene.append(s.e);
    }
    if (s.n !== n || s.art !== art || s.rem !== this.H.ui) {
      Object.assign(s, { n, art, rem: this.H.ui, w: 0 });
      s.e.className = 'ma ' + art;
      txt(s.e, n);
    }
    this.tafeln.push({ k, s, rang, x, y, z });
  }

  // Erst alle messen, dann schreiben. Wo zwei sich träfen, rückt das unwichtigere nach oben
  legen(S) {
    const da = new Set(), gelegt = this.pfeile, e = S.camera.matrixWorldInverse.elements;
    for (const { s } of this.tafeln) if (!s.w) { zeig(s.e, true); s.w = s.e.offsetWidth; s.h = s.e.offsetHeight; }
    this.tafeln.sort((a, b) => b.rang - a.rang);
    for (const { k, s, x, y, z } of this.tafeln) {
      const [a, b] = S.screen(x, y, z), vor = -(e[2] * x + e[6] * y + e[10] * z + e[14]) > 1;
      if (!vor || a < -s.w / 2 || a > innerWidth + s.w / 2 || b < 0 || b > innerHeight + s.h) continue;
      const r = { left: a - s.w / 2, right: a + s.w / 2, top: b - s.h, bottom: b };
      for (let i = 0; i < 4; i++) {
        const q = gelegt.find(o => schneidet(r, o, 3));
        if (!q) break;
        r.top = q.top - s.h - 4;
        r.bottom = r.top + s.h;
      }
      gelegt.push(r);
      da.add(k);
      s.e.style.transform = `translate(${round(r.left)}px, ${round(r.top)}px)`;
      zeig(s.e, true);
    }
    for (const [k, s] of this.schilder) if (!da.has(k)) {
      zeig(s.e, false);
      if (!this.tafeln.some(t => t.k === k)) { s.e.remove(); this.schilder.delete(k); }
    }
  }

  // ---------- Minikarte ----------
  karte(g, k, px) {
    if (!this.bild || !this.an) return;
    g.save();
    g.lineJoin = g.lineCap = 'round';
    for (const { pts, art } of this.bild.wege || []) {
      const A = WEG[art] || WEG.weg;
      if (!(pts?.length > 1)) continue;
      g.beginPath();
      pts.forEach(([x, z], i) => (i ? g.lineTo(x * k, z * k) : g.moveTo(x * k, z * k)));
      g.setLineDash([]);
      g.globalAlpha = 0.5;
      g.strokeStyle = '#1d1712';
      g.lineWidth = 2.6 * px;
      g.stroke();
      g.setLineDash([3.2 * px, 3.2 * px]);
      g.globalAlpha = 1;
      g.strokeStyle = A.karte;
      g.lineWidth = 1.5 * px;
      g.stroke();
    }
    g.setLineDash([]);
    g.strokeStyle = '#ffb81f'; // Hörweite: Nachts muss man auf einen Blick sehen, wer noch darin läuft
    g.lineWidth = 1.5 * px;
    for (const { x, z, r, art } of this.bild.kreise || []) if (art === 'hoer' && x !== undefined) { g.beginPath(); g.arc(x * k, z * k, r * k, 0, 2 * PI); g.stroke(); }
    const L = [...this.ziele.values()].sort((a, b) => (MARKE[a.m.art]?.rang || 0) - (MARKE[b.m.art]?.rang || 0));
    for (const { m, x, z } of L) {
      const ziel = m.art === 'ziel', r = (ziel ? 4.2 : 3) * px;
      g.beginPath();
      g.arc(x * k, z * k, r, 0, 2 * PI);
      g.fillStyle = ziel ? '#f4d283' : m.art === 'gefahr' ? '#d8431f' : '#ecdfc4';
      g.strokeStyle = '#2a1b07';
      g.lineWidth = 1.5 * px;
      g.fill();
      g.stroke();
      if (ziel) { g.beginPath(); g.arc(x * k, z * k, 1.3 * px, 0, 2 * PI); g.fillStyle = '#2a1b07'; g.fill(); }
    }
    g.restore();
  }
}

// Aus großer Höhe sollen fünfzig Abzeichen das Bild nicht zudecken
const kleiner = dist => max(0.65, min(1, 42 / dist));
