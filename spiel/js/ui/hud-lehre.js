// Lernhilfe: hebt ein Bedienteil hervor (über seine data-ui-Kennung) und zeigt höchstens ein paar Worte dazu.
// Ist das Teil gerade verborgen, zeigt sie den nächsten Schritt dorthin: Baureiter, Buchseite, Gebäude oder Trupp im Gelände, außerhalb des Bildes den Fleck auf der Minikarte.
// Die Stelle im Gelände zeigt ihr Gegenstück, der Wegweiser (hud.weiser).
import { h, txt, zeig, cls } from './hud-core.js';
import { CATS, BLD } from '../data/buildings.js';
import { plattform } from '../data/turmformen.js';
import { UNITS, STANCE } from '../data/units.js';
import { REITER } from './hud-buch.js';
import { Wegweiser, anlegen, kasten, reicht } from './wegweiser.js';
import { tipp } from './fechtboden-hud.js';
import { erntestart } from './erntestart.js';

const lehrzeit = w => /^lehre[1-4]$/.test(w?.mission?.id);
const SEITE = { tax: 'volk', ration: 'volk', regime: 'volk', box: 'volk', trade: 'handel', auto: 'handel', guild: 'hof', quest: 'auftraege', rank: 'hof', feast: 'hof', joust: 'hof', dance: 'hof' }, KUNDIG = { engine: 'engineer', crew: 'engineer', ladder: 'ladder', tunnel: 'sapper', dock: 'belfry' };

// Was ginge verloren, wenn der Satz hier läge? Nichts über dem Gelände, wenig auf leerem Pergament oder Holz, viel auf Schrift und Knöpfen
const last = e => (!e || e.tagName === 'CANVAS' || e === document.body || e === document.documentElement ? 0 : e.closest('button, input, .regler, [data-ui]') || [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()) || e.matches('img, svg, svg *, i, canvas') ? 3 : 1);
const verdeckt = (x, y, w, k) => { let n = 0; for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) n += last(document.elementFromPoint(x + w * a / 4, y + k * b / 2)); return n; };

export class Lehre {
  constructor(H) {
    this.H = H; this.ring = h('.lehr-r', { hidden: true }); this.wort = h('.lehr-w', { hidden: true, role: 'status' }); this.faden = h('.lehr-f', { hidden: true });
    H.el.append(this.ring, this.faden, this.wort); H.weiser = new Wegweiser(H); this.ziel = this.P = null; this.text = '';
    // Erst wenn Pult, Auswahl und Ziel umgestellt sind, den Rahmen nachziehen.
    const gleich = () => queueMicrotask(() => { if (H.w && H.an) this.tick(); });
    for (const k of ['mode', 'sel', 'cmd', 'speed']) H.game.on(k, gleich);
    for (const k of ['goal', 'settings']) H.game.on(k, () => { if (lehrzeit(H.w)) gleich(); });
    H.el.addEventListener('click', gleich);
    H.buch.el.addEventListener('animationend', e => { if (e.target === H.buch.el) gleich(); });
    // Nach Laden und Kartensprüngen steht die Kamera erst am Ende des Bildes.
    // Nur ein Rahmen im Gelände muss ihr zwischen zwei HUD-Takten folgen.
    H.game.on('frame', () => {
      if (!this.blick || !H.an || H.game.paused) return;
      queueMicrotask(() => {
        if (!this.blick || !H.w || !H.an) return;
        const v = H.game.view;
        if (Object.keys(this.blick).some(k => Math.abs(v[k] - this.blick[k]) > 0.001)) this.tick();
      });
    });
  }
  neu() { this.zeige(null); this.auto = null; this.H.weiser.neu(); }
  // ui: 'build:woodcutter' | 'top:pop' | [mehrere, der erste sichtbare zählt] | null
  zeige(ui, text = '', o = {}) { this.ziel = ui ? [ui].flat() : null; this.text = text || ''; this.vonHand = !!ui && !o.auto; this.tick(); }
  teil(q) { for (const e of this.H.el.querySelectorAll(`[data-ui="${CSS.escape(q)}"]`)) if (!e.closest('[hidden]') && e.getClientRects().length) return e; return null; }
  // [Bedienteil oder Rechteck, Text]. Regler, die schon stehen, wie sie sollen, sind erledigt; sind es alle, bleibt nur der Ring um das, was sich jetzt ändert
  finde() {
    const { p } = this.H, R = /^(tax|ration):(\d)$/, steht = u => { const [, a, b] = R.exec(u) || []; return !!a && (a === 'tax' ? p.tax <= +b : p.ration >= +b); }, L = this.ziel.filter(u => !steht(u)), Z = L.length ? L : this.ziel; if (Z.length < this.ziel.length && !Z.some(u => R.test(u))) return [Z.map(u => this.teil(u)).find(Boolean) || null, ''];
    for (const u of Z) { const a = u.split(':')[0], e = (/^(tax|ration|regime)$/.test(a) && this.teil('box:' + a)) || this.teil(u) || (/^(stance|gate|product|menge):/.test(u) && this.teil(a)); if (e) return [e, this.text]; } // Abgaben, Rationen und Regiment: die ganze Anordnung samt Überschrift und Wirkung
    for (const u of Z) { const z = this.umweg(...u.split(':')); if (z) return z; } return [null, this.text];
  }
  umweg(a, b) {
    const { H } = this, { w, me } = H, kat = a === 'build' && H.bau.kategorieVon(b); if (kat) return [this.teil('cat:' + kat), `Zuerst: ${CATS[kat].n}`];
    const s = a === 'buch' ? b : SEITE[a] || (a === 'act' && SEITE[b]); if (s) return H.buch.offen ? H.buch.seite !== s && [this.teil('buch:' + s), `Zuerst: ${REITER.find(r => r[0] === s)[1]}`] : [this.teil('btn:buch'), 'Zuerst: Herrschaftsbuch'];
    const art = a === 'recruit' ? Object.keys(BLD).filter(t => BLD[t].recruit?.includes(b)) : a + ':' + b === 'act:rally' ? Object.keys(BLD).filter(t => BLD[t].recruit) : a === 'gate' ? Object.keys(BLD).filter(t => BLD[t].gate) : a + ':' + b === 'act:upgrade' ? Object.keys(BLD).filter(t => BLD[t].up) : null;
    if (art) { // steht das Gebäude schon? Dann anklicken lassen, sonst bauen
      const v = H.game.view, L = w.blds.filter(q => q.pl === me && q.prog >= 1 && art.includes(q.t) && (b !== 'upgrade' || (q.lvl || 0) < BLD[q.t].up.length)).sort((p, q) => Math.hypot(p.cx - v.x, p.cz - v.z) - Math.hypot(q.cx - v.x, q.cz - v.z)), g = L[0]; if (g && H.game.sel.bld === g.id) return null;
      return g ? this.ort(g.x, g.z, g.x + g.w, g.z + g.d, g.y || 0, plattform(g) || 3, `${BLD[g.t].n} anklicken`) : art[0] && (this.teil('build:' + art[0]) ? [this.teil('build:' + art[0]), `Zuerst bauen: ${BLD[art[0]].n}`] : this.umweg('build', art[0]));
    }
    if ((a === 'fv-form' || a === 'pionier') && !H.feldvorb?.offen) {
      const k = this.teil('fv-karte');
      if (k) return [k, 'Zuerst: Schlachtkarte öffnen (Tab)'];
    }
    if (a === 'cmd' && b === 'abloesen') {
      const res = this.teil('heer:reserve');
      if (res) return [res, 'Zuerst: Reserve wählen'];
    }
    if ((a === 'cmd' || a === 'stance' || a === 'engine') && !H.game.soldiers.some(i => !KUNDIG[a === 'engine' ? a : b] || w.unit(i).u === KUNDIG[a === 'engine' ? a : b])) {
      const n = KUNDIG[a === 'engine' ? a : b], L = w.units.filter(u => u.pl === me && u.mil && u.hp > 0 && u.u !== 'lord' && !u.crew && (!n || u.u === n));
      return L.length ? this.trupp(L, `Zuerst wählen: ${n ? UNITS[n].pl || UNITS[n].n : 'Truppen'}`) : null;
    } return null;
  }
  trupp(L, text) {
    const v = this.H.game.view, nah = (x, z) => u => Math.hypot(u.x - x, u.z - z), f = nah(v.x, v.z), k = L.reduce((p, q) => (f(q) < f(p) ? q : p)), G = L.filter(u => nah(k.x, k.z)(u) < 3.5), X = G.map(u => u.x), Z = G.map(u => u.z);
    return this.ort(Math.min(...X) - 0.5, Math.min(...Z) - 0.5, Math.max(...X) + 0.5, Math.max(...Z) + 0.5, k.y || 0, 1.2, text);
  }
  // Gerstwang: Nur die noch fehlenden Schützen zeigen. Der Umkreis gilt wie im
  // Auftrag am alten Platz und an jedem eigenen Tor, auch nach dem Laden.
  torwache(g, halten) {
    const { w, me, game } = this.H, { soldiers } = game, tore = [g.b].flat(), orte = [[g.x, g.z]];
    for (const b of w.blds) if (b.pl === me && tore.includes(b.t)) orte.push([b.cx, b.cz]);
    const amTor = (x, z) => orte.some(([a, b]) => Math.hypot(x - a, z - b) <= (g.r || 6));
    const leute = w.units.filter(u => u.pl === me && u.u === g.u && u.hp > 0 && !u.rm);
    const oben = u => u.up && amTor(u.x, u.z);
    if (halten) {
      const wache = leute.filter(u => oben(u) && u.st !== 'hold');
      if (!wache.length) return [];
      if (wache.some(u => soldiers.includes(u.id))) return [this.teil('stance:hold'), STANCE.hold.n];
      return this.trupp(wache, 'Bogenschützen am Tor wählen');
    }
    // Ein Rechtsklick auf den Wehrgang gibt ein Marschziel im oberen Wegenetz.
    const unterwegs = u => {
      const i = u.o?.n - w.nav.S;
      return u.o?.k === 'move' && i >= 0 && amTor(i % w.N + 0.5, Math.floor(i / w.N) + 0.5);
    };
    const fehlt = leute.filter(u => !oben(u) && !unterwegs(u));
    if (leute.length - fehlt.length >= g.n) return [];
    if (!fehlt.length) return this.umweg('recruit', g.u) || [this.teil('recruit:' + g.u), 'Bogenschützen ausheben'];
    if (fehlt.some(u => soldiers.includes(u.id))) return [null, 'Rechtsklick auf den Wehrgang am Tor'];
    return this.trupp(fehlt, fehlt.length === 1 ? 'Diesen Bogenschützen wählen' : 'Doppelklick auf einen Bogenschützen');
  }
  // Erst den tatsächlich möglichen Handgriff zeigen. Ein offenes Buch verdeckt
  // das Gelände, bei angehaltener Zeit kommt eine Baustelle nicht voran.
  schritt() {
    const { H } = this, { w, game } = H;
    const g = !this.vonHand && lehrzeit(w) && w.mission.goals[this.auto];
    if (g) {
      if (game.settings.tips === false || w.over) return [];
      if (H.buch.offen && (g.wo || ['build', 'units', 'near'].includes(g.k) || g.ui === 'stance')) return [H.buch.el.querySelector('.bu-x'), 'Buch schließen'];
      if (game.speed === 0 && reicht(w, H.me, g)) return [this.teil('tempo:' + game.last), 'Zeit fortsetzen'];
      if (w.mission.id === 'lehre3') {
        const ziel = g.ui === 'stance' ? w.mission.goals.find(q => q.k === 'near') : g;
        if (ziel?.k === 'near' && ziel.u === 'archer') return this.torwache(ziel, ziel !== g);
        if (g.k === 'units') {
          const karte = this.teil(g.ui);
          if (karte) return [karte, UNITS[g.u].pl + ' ausheben'];
        }
      }
    }
    return this.ruht() ? [] : this.finde();
  }
  // Rechteck um einen Ort im Gelände; liegt er nicht im freien Bild, der Fleck auf der Minikarte
  ort(x0, z0, x1, z1, y, k, t) {
    const { H } = this, S = H.game.stage, lernen = !this.vonHand && lehrzeit(H.w);
    if (lernen) this.blick = { ...H.game.view };
    if (S?.screen) {
      const P = []; for (const x of [x0, x1]) for (const z of [z0, z1]) for (const a of [y, y + k]) P.push(S.screen(x, a, z)); const X = P.map(p => p[0]), Y = P.map(p => p[1]), l = Math.min(...X), r = Math.max(...X), o = Math.min(...Y), u = Math.max(...Y), mx = (l + r) / 2, my = (o + u) / 2, frei = H.bau.el.getBoundingClientRect().top;
      if (P.every(p => Math.abs(p[2]) <= 1) && mx > 20 && mx < innerWidth - 20 && my > H.top.el.offsetHeight + 10 && my < frei - 30 && (!lernen || !H.el.contains(document.elementFromPoint(mx, my)))) return [{ left: l, top: o, width: r - l, height: u - o, right: r, bottom: u }, t];
    }
    const m = H.karte.cv.getBoundingClientRect(), N = H.w.N, g = m.width / 12, x = m.left + (x0 + x1) / 2 / N * m.width, z = m.top + (z0 + z1) / 2 / N * m.height; return [{ left: x - g / 2, top: z - g / 2, width: g, height: g, right: x + g / 2, bottom: z + g / 2 }, lernen ? 'Hier auf die Karte klicken' : t];
  }
  // Ziele mit ui-Kennung heben sich selbst hervor, solange sie offen sind
  ausZielen() {
    const { H } = this, M = H.w?.mission;
    if (this.vonHand || !M) return;
    if (M.id === 'm01') {
      this.auto = -1;
      [this.ziel, this.text] = erntestart(H) || [null, ''];
      return;
    }
    const g = M.goals.find(q => !q.done && !q.opt);
    // The chapter drops the original build hint once the first lookout stands.
    if (M.id === 'mb1' && g?.f === 'werke') {
      const ui = H.kapitel.workGuide(g);
      this.auto = M.goals.indexOf(g);
      this.ziel = ui ? [ui] : null;
      this.text = { 'build:lookout': 'Holzausguck wählen', 'build:palisade': 'Palisade wählen' }[ui] || '';
      return;
    }
    if (H.game.settings.tips === false) return;
    const k = g?.ui ? M.goals.indexOf(g) : -1;
    if (k === this.auto) return;
    this.auto = k;
    if (k >= 0) this.zeige(g.ui, g.kurz || '', { auto: true });
    else this.zeige(null);
  }
  weg() { zeig(this.ring, false); zeig(this.wort, false); zeig(this.faden, false); this.stand = ''; this.P = null; }
  // Ist das Gewünschte schon in der Hand oder gesetzt, ruht die Hilfe am Pult: Jetzt zählt die Stelle im Gelände, und die zeigt der Wegweiser. Der Rat zum Tempo geht, sobald man ihm folgt
  ruht() {
    const { H } = this; if (this.ziel.some(u => /^tempo:\d$/.test(u) && H.game.speed >= +u[6])) return true; const m = H.game.mode, b = m?.k === 'build' ? m.b : m?.k === 'wall' ? m.w : null, g = !this.vonHand && this.auto >= 0 ? H.w.mission?.goals[this.auto] : null; return !!b && (this.ziel.includes('build:' + b) || !!g && [g.b].flat().includes(b)) || !!g && reicht(H.w, H.me, g);
  }
  tick() {
    this.blick = null; tipp(this.H); this.ausZielen(); const { H } = this; if (!this.ziel || !H.w || H.offenesFenster) return this.weg(); const [e, t] = this.schritt(); if (!e && !t) return this.weg();
    const zinnwart = H.w.mission?.id === 'm01';
    const meide = (lehrzeit(H.w) || zinnwart ? ', .hud-tip, .steht-b, .untertitel, .kt-l' : '') + (zinnwart ? ', .zuruf' : '');
    const B = e instanceof Element && !!e.closest('.buch'), r = !e ? null : e instanceof Element ? e.getBoundingClientRect() : e, p = B ? 0 : 5, M = t ? kasten(H.el, '.ziele, .blase, .meldung, .modus, .kapitel, .kfrage, .sturmlage, .aud-k, .aud-n' + meide + (B ? ', .bu-b, .bu-l > *, .bu-r > *' : '')) : [], V = this.P, s = (r ? [r.left | 0, r.top | 0, r.width | 0, r.height | 0] : 'frei') + t + (H.buch.offen ? H.buch.seite : '') + M.map(q => [q.left | 0, q.top | 0, q.right | 0, q.bottom | 0]).join('|');
    cls(this.ring, 'knapp', B); cls(this.wort, 'schmal', B); zeig(this.ring, !!r); zeig(this.wort, !!t); if (s === this.stand && (!V || verdeckt(V.x, V.y, V.w, V.k) === V.d)) return; this.stand = s; // neu suchen, wenn das Ziel wandert oder sich unter dem Satz etwas geändert hat
    if (r) { const R = this.ring.style; R.transform = `translate(${r.left - p}px,${r.top - p}px)`; R.width = r.width + p * 2 + 'px'; R.height = r.height + p * 2 + 'px'; } cls(this.wort, 'frei', !r); this.P = null; if (!t) return zeig(this.faden, false);
    // Der Satz sucht sich einen Platz, an dem er nichts verdeckt: keine der Tafeln, die gerade etwas sagen, und sonst so wenig Schrift und Knöpfe wie möglich. Karten im Pult: über den Reitern, mit einem Faden bis zur Karte. Ohne sichtbares Ziel steht er mittig über dem Pult
    txt(this.wort, t); const U = H.unten.getBoundingClientRect(), dach = !r || (e instanceof Element && e.closest('.unten')) ? U.top : Infinity, q = r || { left: U.left, right: U.right, width: U.width, top: U.top, bottom: innerHeight, height: innerHeight - U.top }, w = this.wort.offsetWidth, k = this.wort.offsetHeight, a = anlegen(q, w, k, M, { dach, last: (x, y) => verdeckt(x, y, w, k) }), Z = this.wort.style, auf = r && a.seite === 'ueber' ? r.top - p - a.y - k : 0;
    this.P = { x: a.x, y: a.y, w, k, d: verdeckt(a.x, a.y, w, k) }; for (const c of ['unter', 'rechts', 'links']) cls(this.wort, c, a.seite === c); Z.setProperty(/s$/.test(a.seite) ? '--py' : '--px', a.px + 'px'); Z.left = a.x + 'px'; Z.top = a.y + 'px';
    zeig(this.faden, auf > 24); if (auf > 24) { const F = this.faden.style; F.left = a.x + a.px + 'px'; F.top = a.y + k + 'px'; F.height = auf + 'px'; }
  }
}
