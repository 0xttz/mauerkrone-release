// Sturmlage: Was passiert gerade, wo ist es brenzlig, was kann ich tun? Erscheint nur während einer Belagerung, für Verteidiger und Angreifer.
// Tafel links unter den Aufträgen (Akt, Kräfteverhältnis, die dringendsten Orte mit Sprung und Notbefehl), Zeichen über bedrohten Toren, Pfeile am Bildrand, Marken auf der Minikarte, ein Band für die großen Augenblicke.
// Grundlage: lage() aus js/sim/bresche.js, dreimal je Sekunde. Akt und Lage kommen von der Regie (js/render/sturm-regie.js), damit Horn und Titel zugleich wechseln; ohne sie rechnet die Tafel selbst. Worte: js/data/sturm-texte.js
// Tasten: Tab springt zum dringendsten Ort, R ruft alle dorthin; ohne gewählte Truppen auch F flicken, T Tor verrammeln, X Ausfall.
import { h, I, txt, cls, sty, att, zeig, bild, liste, kbd, kopf, zeile, taste, kl } from './hud-core.js';
import { kosten } from './hud-tips.js';
import { AKTE, ORTE as WORTE, TATEN, AUGENBLICKE } from '../data/sturm-texte.js';
import { STELLE } from '../data/sturm.js';
import { lage, flickPlan, rufPlan, ausfallPlan, torHp, kraefte } from '../sim/bresche.js';
import { ortsname } from '../sim/ai-belagerung.js';
import { UNITS } from '../data/units.js';
import { laufStand } from '../sim/sturmlauf.js';
import { heerWeg } from '../sim/heerweg.js';
import { Akte } from '../render/sturm-regie.js';
import * as BAL from '../data/balance.js';

const ORTE = { ...WORTE, anlauf: STELLE.anlauf }, GEZAEHLT = new Set(['anlauf', 'leiter', 'ebenhoch', 'oben', 'bresche', 'torbruch', 'tor', 'innen']); // Stellen, an denen Köpfe entscheiden
const jetzt = () => performance.now(), WEITE = { tor: 28, torbruch: 28, bresche: 28, innen: 30, burgherr: 30, mauer: 34, leiter: 32, anlauf: 34, oben: 32, ebenhoch: 34, turm: 36, geraet: 34, heer: 46 }, DRINGEND = new Set(['burgherr', 'innen', 'torbruch', 'bresche']), RAND = new Set([...DRINGEND, 'oben', 'ebenhoch', 'leiter', 'anlauf', 'tor']), BALKEN = new Set(['burgherr', 'tor', 'turm']);
const wort = (x, q) => (typeof x === 'function' ? x(q.n, q) : x), uhr = t => { const s = Math.max(0, Math.ceil(t / BAL.TPS)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; }, MAX = 4;

export class Sturmlage {
  constructor(H) {
    this.H = H; this.titel = h('h3'); this.satz = h('p.sl-s'); this.welle = h('span.sl-w'); this.wE = h('i.sl-e'); this.waage = h('.sl-waage', { tip: () => { const L = this.L; return L ? [kopf('Kräfteverhältnis'), zeile('Deine Leute', Math.round(L.eigen)), zeile('Der Feind', Math.round(L.fremd)), h('p', 'Gezählt wird nicht nach Köpfen, sondern nach Schlagkraft. Mauern zählen nicht mit, helfen aber.')] : null; } }, this.wE, h('u'));
    this.shortcuts = new Map(); this.orte = h('.sl-orte'); this.el = h('section.sturmlage.pergament', { hidden: true, 'aria-label': 'Lage der Belagerung', role: 'region', 'data-tipseite': 'rechts', on: {
      pointerenter: () => { this.drauf = true; },
      pointermove: e => { if (this.ziel === undefined || e.movementX || e.movementY) this.ziel = e.target.closest('button'); },
      pointerleave: () => { this.drauf = false; this.ziel = undefined; }
    } }, h('.sl-k', this.titel, this.welle), this.satz, this.waage, this.orte);
    this.band = h('.sl-band', { hidden: true, role: 'status' }, h('b'), h('span')); this.welt = h('.sl-welt', { 'aria-hidden': 'true' });
    H.el.append(this.welt, h('.sl-stack', H.ziele.el, this.el), this.band); this.tore = []; this.pfeile = []; this.leer();
    const g = H.game; H.hoer('fallen', e => this.fall(e)); g.on('welt', e => this.ereignis(e));
    // P → F → R kann vollständig zwischen zwei HUD-Takten liegen.
    H.hoer('speed', n => { if (!n && !g.busy && H.p?.keep) { this.halt = null; this.tick(); } });
    H.hoer('cmd', () => { if (g.speed === 0 && this.offen && this.verteidigt) { this.halt = null; this.tick(); } });
  }
  leer() { this.halt = this.plaetze = null; this.ziel = undefined; this.shortcuts.clear(); this.seitT = 0; this.L = null; this.R = []; this.akt = 0; this.seite = 'v'; this.A = new Akte(); this.t0 = 0; this.stand = ''; this.gesagt = new Set(); this.Q = []; this.bandBis = 0; this.zuT = 0; this.nr = (this.nr || 0) + 1; this.drauf = false; this.offen = false; zeig(this.el, false); zeig(this.band, false); this.orte._m?.clear(); this.orte.replaceChildren(); for (const e of [...this.tore, ...this.pfeile]) e.remove(); this.tore = []; this.pfeile = []; this.marken = []; }
  neu() { this.leer(); this.tick(); }
  get regie() { return this.H.game.stage?.sturm?.baustein?.('sturm-regie') || null; }
  get verteidigt() { return this.seite === 'v'; }

  // ---------- Takt: dreimal je Sekunde ----------
  tick() {
    const { H } = this, { w } = H; if (!w || !H.p || w.flags.pr) return;
    const R = this.regie, t = jetzt(), vor = this.akt;
    // Die Regie ruht bei Tempo 0. Nur die Tafel liest den angehaltenen Stand,
    // bis die Regie wieder eine neue Lage samt Akt liefert. Akt 7 bleibt der Ausgang.
    if (H.game.speed === 0 && H.p.keep && R?.akt.n !== 7 && !w.over) {
      if (this.halt?.t !== w.t) this.halt = { lage: lage(w, H.me), vorher: R?.lage, t: w.t };
    } else if (!R || R.akt.n === 7 || w.over) this.halt = null;
    else if (this.halt && R.lage !== this.halt.vorher) {
      // Beim Fortsetzen kommen frische Orte vor dem Akt. Den Titel nicht kurz zurücksetzen.
      const L = R.lage;
      if (L?.seite !== 'v' || L.phase === R.akt.n || (R.akt.n && L.phase !== vor)) this.halt = null;
      else this.halt.lage = L;
    }
    const direkt = this.halt?.lage.seite === 'v';
    const L = this.L = direkt ? this.halt.lage : R?.lage && R.lageT > -1 ? R.lage : lage(w, H.me);
    if (direkt) {
      this.akt = L.phase; this.seite = L.seite;
      if (!R) this.A.geh(this.akt);
    } else if (R) {
      this.akt = R.akt.n; if (this.akt) this.seite = R.akt.seite;
    } else {
      this.A.takt(L.phase, this.t0 ? Math.min(1, (t - this.t0) / 1000) : 0.3); this.akt = this.A.n;
      if (L.phase && (this.akt !== 7 || this.A.seit > 9)) this.seite = L.seite;
    }
    this.t0 = t;
    const D = laufStand(w), pause = D && D.st === 'warten' && D.abgewehrt > 0 && !w.over, an = (this.akt > 0 || pause) && !w.over; if (this.akt !== vor) this.wechsel(vor); if (!an) { if (this.offen) { this.offen = false; this.el.classList.add('weg'); this.zuT = t + 260; } if (this.zuT && t > this.zuT) { this.zuT = 0; zeig(this.el, false); this.el.classList.remove('weg'); } this.marken = []; this.kartentakt(); this.bandTakt(t); return; }
    if (!this.offen) { this.offen = true; this.zuT = 0; this.el.classList.remove('weg'); zeig(this.el, true); } const S = this.seite, verloren = this.akt === 7 && (R ? R.akt.sieg === false : false), T = AKTE[S][verloren ? 8 : this.akt] || AKTE[S][1];
    // Akt 5 kann schon bei der ersten gefallenen Mauerkachel beginnen.
    const bruch = S === 'a' && this.akt === 5 && !H.p.keep;
    const weg = bruch && w.flags.heer?.gegen === L.gegner && heerWeg(w, H.me);
    const hinweis = !weg ? 'Auch hinter einer Bresche kann noch eine Mauer stehen.' : weg.prueft ? 'Der Weg wird geprüft.' :
      weg.offen ? 'Ein Fußweg zur Hauptburg ist frei.' : 'Der Weg zur Hauptburg ist versperrt.';
    txt(this.titel, pause && !this.akt ? 'Atempause' : bruch ? 'Am Mauerring' : T[0]);
    txt(this.satz, pause && !this.akt ? 'Flicken, ausheben, zählen, etwas essen.' : bruch ? hinweis : T[1][this.nr % T[1].length]);
    txt(this.welle, D && S === 'v' ? (pause && !this.akt ? `noch ${uhr(D.bis)}` : D.von ? `Welle ${D.welle}/${D.von}` : `Welle ${D.welle}`) : ''); const s = L.eigen + L.fremd; zeig(this.waage, this.akt > 0 && this.akt < 7 && s > 0); if (s > 0) { sty(this.wE, '--w', kl(L.eigen / s, 0.03, 0.97).toFixed(3)); sty(this.waage, '--ich', H.farbe(H.me)); sty(this.waage, '--er', L.gegner >= 0 ? H.farbe(L.gegner) : '#8c3a2a'); }
    this.reihe(L, t); this.shortcuts.clear();
    liste(this.orte, this.akt === 7 ? [] : this.R, q => this.seite + q.key, q => this.karte(q), (e, q) => {
      e.stell(q);
      sty(e, 'order', this.plaetze ? this.plaetze.indexOf(q.key) : '');
    });
    this.marken = this.akt > 1 && this.akt < 7 ? L.orte.filter(o => !['heer', 'geraet', 'mauer'].includes(o.k)).slice(0, 12) : []; this.kartentakt(); this.augen(L, t); this.bandTakt(t);
  }
  kartentakt() { const k = this.marken.map(m => m.k + (m.x | 0) + ',' + (m.z | 0)).join(); if (k !== this.mk) { this.mk = k; this.H.karte.sicht = ''; } }
  // Die Tasten folgen der Dringlichkeit. Unter dem Zeiger behalten bestehende Karten ihren Platz.
  reihe(L, t) {
    // Wall reports aggregate recent hits across several tiles. They have no live HP.
    // Keep distinct reports in the same six-tile sector independently clickable.
    const S = L.orte.filter(o => !(o.k === 'heer' && L.phase > 2)).slice(0, 9).map(o => ({ ...o, key: o.k + (o.id ? ':' + o.id : ':' + ((o.x / 6) | 0) + ',' + ((o.z / 6) | 0)) }));
    const walls = new Map();
    for (const o of S) if (o.k === 'mauer') {
      const n = walls.get(o.key) || 0;
      walls.set(o.key, n + 1);
      if (n) o.key += ':' + n;
    }
    const neu = S.slice(0, MAX).map(o => o.key), alt = this.R.map(o => o.key), da = new Map(S.map(o => [o.key, o])); const bleibt = alt.filter(k => da.has(k)), fehlt = alt.length !== bleibt.length || alt.length < Math.min(MAX, S.length);
    if (this.verteidigt && this.drauf) {
      const fest = this.plaetze || alt, hinzu = neu.filter(k => !fest.includes(k));
      this.plaetze = fest.map(k => neu.includes(k) ? k : hinzu.shift()).filter(Boolean).concat(hinzu);
    } else this.plaetze = null;
    // Bei Gefahr für den Burgherrn entfällt auch ohne Zeiger die Wartezeit für den Rangwechsel.
    const alarm = S[0]?.k === 'burgherr' && this.R[0]?.k !== 'burgherr';
    if (this.plaetze || (this.verteidigt && (this.H.game.speed === 0 || alarm)) || neu.join() === alt.join()) {
      this.seitT = 0; this.R = neu.map(k => da.get(k)); return;
    }
    this.seitT ||= t;
    if (!this.drauf && (fehlt || t - this.seitT > 2000 || (DRINGEND.has(S[0]?.k) && alt[0] !== neu[0] && t - this.seitT > 500))) { this.seitT = 0; this.R = neu.map(k => da.get(k)); } else this.R = bleibt.map(k => da.get(k));
  }
  klick(e, q) {
    if (!this.verteidigt) return true;
    if (!this.offen || this.akt === 7 || !this.R.includes(q)) return false;
    // Rutscht ein anderer Knopf unter die ruhende Maus, erst das neue Ziel bestätigen.
    if (!e?.detail || !this.drauf || e.pointerType === 'touch' || this.ziel === undefined || this.ziel === e.currentTarget) return true;
    this.ziel = e.currentTarget; return false;
  }
  karte(q0) {
    const { H } = this; let q = q0; const b = h('span.bi'), t = h('span.sl-t'), z = h('span.sl-z', { style: { 'font-size': '.8125rem', 'line-height': 1.15, 'white-space': 'pre-line' } }), l = h('span.balken.schmal', h('i')), T = h('.sl-tat'), hin = h('button.sl-hin', { ui: 'sturm:' + q.k, click: e => this.klick(e, q) && this.hin(q), tip: () => [kopf(wort(ORTE[q.k][this.seite], q), { taste: this.R[0]?.key === q.key ? taste('Tab') : null }), h('p', 'Anklicken springt hin.'), !z.hidden && h('p', STELLE.tip)] }, b, h('span.sl-m', t, z, l)), e = h('.sl-ort', hin, T), K = this.taten(q).map(k => this.knopf(k, () => q)); T.append(...K.map(k => k.e));
    e.stell = n => { q = n; const O = ORTE[q.k]; bild(b, O.b, 28); txt(t, wort(O[this.seite], q)); this.zeile(z, q); zeig(l, BALKEN.has(q.k)); if (BALKEN.has(q.k)) { const f = kl(1 - q.v, 0.02, 1); sty(l, '--w', f.toFixed(3)); cls(l, 'gut', f > 0.6); cls(l, 'gold', f <= 0.6 && f > 0.35); cls(l, 'schlecht', f <= 0.35); } cls(e, 'eilig', DRINGEND.has(q.k) || (q.k === 'tor' && q.v > 0.65)); for (const k of K) k.stell(q); zeig(T, K.some(k => !k.e.hidden)); }; return e;
  }
  // Zweite Zeile der Karte: welche Mauer, wer dort steht und wie viele schon laufen. Rot, wo die eigenen Leute klar zu wenige sind
  zeile(z, q) {
    const an = this.verteidigt && GEZAEHLT.has(q.k); zeig(z, an); if (!an) return; const { w, me } = this.H, K = kraefte(w, me, q.x, q.z), innen = q.k === 'innen';
    txt(z, [[!innen && ortsname(w, me, q.x, q.z), q.s >= 0 && STELLE.gleich(q.s)].filter(Boolean).join(' '), STELLE.zahl({ ...K, naht: q.k === 'anlauf' })].filter(Boolean).join('\n')); const not = K.sie > 0 && K.sie >= K.wir * STELLE.not; cls(z, 'not', not); sty(z, 'color', not ? '#a32d18' : ''); sty(z, 'font-weight', not ? '700' : '');
  }
  // Was der Notruf bringt: wie viele kommen, und wann etwa die Ersten da sind
  antwort(q, ids, n) { const { w } = this.H, L = ids.map(id => w.unit(id)).filter(Boolean).map(u => Math.hypot(u.x - q.x, u.z - q.z) / UNITS[u.u].spd).sort((a, b) => a - b); this.H.meld?.toast({ txt: STELLE.ruf(n, Math.ceil((L[Math.min(2, L.length - 1)] || 0) * STELLE.umweg)), lvl: 0 }); }
  taten(q) { return this.verteidigt ? { bresche: ['flicken', 'ruf'], torbruch: ['ruf'], tor: ['riegel', 'ruf'], leiter: ['ruf'], anlauf: ['ruf'], ebenhoch: ['ruf'], oben: ['ruf'], innen: ['ruf'], burgherr: ['ruf'], geraet: ['ausfall'], heer: ['ausfall'] }[q.k] || [] : { bresche: ['sturm'], torbruch: ['sturm'] }[q.k] || []; }
  // Vorschau eines Befehls an einem Ort: { ok, why, holz? }
  plan(k, q) {
    const { w, me, p } = this.H; if (k === 'flicken') return flickPlan(w, me, q.x, q.z); if (k === 'ruf') return rufPlan(w, me, q.x, q.z); if (k === 'ausfall') { const P = ausfallPlan(w, me, q.k === 'geraet' && q.id ? { tg: q.id } : { x: q.x, z: q.z }); return P; } if (k === 'sturm') return p.keep ? { ok: false, weg: 1 } : { ok: w.flags.heer?.st !== 'sturm', why: 'Das Heer stürmt schon' };
    if (k === 'riegel') { const b = w.bld(q.id), g = b && torHp(w, b); if (!g || g.br) return { ok: false, weg: 1 }; if (g.rg > 0) return { ok: true, auf: 1 }; const n = b.t === 'gateWood' ? 3 : 6; return { ok: p.goods.wood >= n, why: `Es fehlt Holz (${n})`, holz: n }; } return { ok: false, weg: 1 };
  }
  tu(k, q) { const g = this.H.game, P = this.plan(k, q); if (P.weg) return; if (!P.ok) { this.H.meld.toast({ txt: P.why || 'Das geht gerade nicht', lvl: 1 }); g.play('deny'); return; } if (k === 'sturm' && Number.isFinite(q.x) && Number.isFinite(q.z)) g.cmd({ t: 'heer', o: 'stelle', x: q.x, z: q.z, quiet: true }); const c = k === 'sturm' ? { t: 'heer', o: 'sturm' } : k === 'riegel' ? { t: 'riegel', id: q.id, on: P.auf ? 0 : 1 } : k === 'ausfall' ? { t: 'ausfall', ...(q.k === 'geraet' && q.id ? { tg: q.id } : { x: q.x, z: q.z }) } : { t: k, x: q.x, z: q.z }, r = g.cmd(c); if (r.ok) { this.puls(q.x, q.z); this.planT = 0; if (k === 'ruf' && r.n) this.antwort(q, P.ids, r.n); } }
  knopf(k, wo) {
    const TA = { flicken: 'KeyF', ruf: 'KeyR', riegel: 'KeyT', ausfall: 'KeyX' }, n = h('span', TATEN[k][0]), pr = h('span.sl-pr'), kz = TA[k] ? kbd(TA[k]) : null, e = h('button.knopf.klein', { ui: 'sturm:tat:' + k, 'aria-label': TATEN[k][0], click: e => this.klick(e, wo()) && this.tu(k, wo()), tip: () => { const P = this.plan(k, wo()), D = P.auf ? TATEN.offen : TATEN[k]; return [kopf(D[0], { taste: kz && !kz.hidden && taste(TA[k]) }), h('p', D[1]), P.holz > 0 && h('.tk', kosten(this.H.p, { wood: P.holz })), !P.ok && P.why && h('p.zu', h('b', P.why))]; } }, n, pr, kz);
    const stell = q => {
      const P = this.plan(k, q);
      zeig(e, !P.weg); att(e, 'aria-disabled', P.ok ? null : 'true');
      if (k === 'riegel') txt(n, P.auf ? TATEN.offen[0] : TATEN[k][0]);
      txt(pr, P.holz ? `${P.holz} Holz` : '');
      if (kz) {
        // Erster ausführbarer Befehl in der Reihenfolge der Tafel, unabhängig von festgehaltenen Plätzen.
        if (P.ok && !P.weg && !this.shortcuts.has(k)) this.shortcuts.set(k, q);
        zeig(kz, this.shortcuts.get(k) === q);
      }
    };
    return { e, stell };
  }
  hin(q) { this.H.game.focus(q.x, q.z, { dist: WEITE[q.k] || 32 }); this.puls(q.x, q.z); }
  puls(x, z) { this.P = { x, z, t: jetzt() }; }

  // ---------- Tasten ----------
  taste(e) {
    if (!this.offen || !this.akt || this.akt === 7 || e.altKey) return false; const c = e.code; if (c === 'Tab') { if (!this.R.length) return false; const i = e.shiftKey ? this.R.length - 1 : jetzt() - (this.tabT || 0) < 2500 ? ((this.tabI ?? -1) + 1) % this.R.length : 0; this.tabI = i; this.tabT = jetzt(); this.hin(this.R[i]); return true; }
    const k = { KeyR: 'ruf', KeyF: 'flicken', KeyT: 'riegel', KeyX: 'ausfall' }[c]; if (!k || !this.verteidigt || this.H.game.mode || (k !== 'ruf' && this.H.game.soldiers.length)) return false; let q = this.shortcuts.get(k); if (!q && k === 'ruf' && !e.repeat && !this.H.bau?.scharf && !this.R.some(r => this.taten(r).includes('ruf'))) q = lage(this.H.w, this.H.me).orte.find(o => this.taten(o).includes('ruf') && this.plan('ruf', o).ok); /* die Leitern können seit dem letzten Blick losgelaufen sein */ if (!q) { if (k === 'ruf' && !e.repeat && !this.H.bau?.scharf) { const o = this.R.find(o => this.taten(o).includes('ruf')); this.H.meld?.toast({ txt: o ? this.plan('ruf', o).why || STELLE.ruhig : this.R.length ? STELLE.beschuss : STELLE.ruhig, lvl: 0 }); } return false; } /* R ohne freie Leute oder ohne bedrohte Stelle sagt, woran es liegt */ this.tu(k, q); return true;
  }

  // ---------- Große Augenblicke ----------
  ereignis(e) { const { w, me } = this.H; if (!w || !this.akt) return; if (e.k === 'tor' && e.was === 'bruch' && this.dabei(w.bld(e.b)?.pl)) this.sag('torbruch'); else if (e.k === 'mauerfall' && this.dabei(e.pl)) this.sag('bresche'); else if (e.k === 'baufall' && this.dabei(e.b.pl) && /^tower|^gate/.test(e.b.t)) this.sag(e.b.t.startsWith('gate') ? 'torbruch' : 'turm'); void me; }
  dabei(pl) { const { me } = this.H; return this.verteidigt ? pl === me : pl === this.L?.gegner; }
  augen(L) { if (L.orte.some(o => o.k === 'innen' && o.n > 2)) this.sag('innen'); }
  wechsel(vor) { if (this.akt === 7) { const s = this.regie?.akt.sieg; if (s !== undefined) this.sag(s ? 'sieg' : 'ende', 1.2); } else if (!vor || vor === 7) { this.gesagt.clear(); this.nr++; } }
  fall(e) { if (this.akt && this.dabei(e.pl)) this.sag(this.verteidigt ? 'ende' : 'sieg', 1); }
  schluss() { const { w, me, game } = this.H, V = this.verteidigt ? w.pl[me] : w.pl[this.L?.gegner] || w.pl.find(p => p.id !== me && p.keep); if (!V) return false; game.focus(V.sx, V.sz + 5, { dist: 40, secs: 2.6 }); return true; } // die Partie ist entschieden: Blick zur Burg, solange gejubelt wird
  sag(k, s = 0.6) { if (this.gesagt.has(k)) return; this.gesagt.add(k); const A = AUGENBLICKE[k][this.seite]; this.Q.push({ A, t: jetzt() + s * 1000 }); if (this.Q.length > 2) this.Q.shift(); } // erst nach dem Augenblick selbst, das Auge soll am Tor sein
  bandTakt(t) { if (this.bandBis) { if (t < this.bandBis) return; this.bandBis = 0; this.band.classList.add('weg'); this.bandZu = t + 500; return; } if (this.bandZu) { if (t < this.bandZu) return; this.bandZu = 0; zeig(this.band, false); } const q = this.Q[0]; if (!q || t < q.t) return; this.Q.shift(); if (t - q.t > 4000) return; txt(this.band.children[0], q.A[0]); txt(this.band.children[1], q.A[1]); this.band.classList.remove('weg'); zeig(this.band, true); this.bandBis = t + 2900; }

  // ---------- je Bild: Torzeichen, Randpfeile, Puls im Gelände ----------
  bild() {
    const { H } = this, { w } = H, S = H.game.stage; if (!w || !S?.screen) return;
    // Beim Wechsel zum Burgherrn kommen R und seine Beschriftung mit der neuen Regielage.
    // Nach P gilt die direkt gelesene Pausenlage, bis die Regie wieder nachgezogen hat.
    if (this.offen && this.verteidigt && this.akt !== 7 && H.game.speed && this.R[0]?.k !== 'burgherr') {
      const L = this.regie?.lage;
      if (L !== this.L && L !== this.halt?.vorher && L?.seite === 'v' && L.orte[0]?.k === 'burgherr') this.tick();
    }
    const t = jetzt(), k = H.ui || 1; let n = 0, m = 0; if (this.offen && this.akt > 1 && this.akt < 7 && this.L) {
      const W_ = innerWidth, H_ = innerHeight;
      for (const o of this.L.orte) { if (n > 2) break; if (o.k !== 'tor' && o.k !== 'torbruch') continue; const b = w.bld(o.id); if (!b) continue; const f = b.gate?.mhp ? kl(b.gate.br ? 0 : b.gate.hp / b.gate.mhp, 0, 1) : 1, p = S.screen(b.cx, b.y + 6.4, b.cz); if (p[2] > 1 || p[0] < 40 || p[0] > W_ - 40 || p[1] < 60 || p[1] > H_ - 40) continue; const e = this.tore[n] || this.zeichen(this.tore, n, 'sl-tor'); n++; const fs = f.toFixed(3); if (e._f !== fs) { e._f = fs; sty(e, '--f', fs); } cls(e, 'rot', f < 0.35); bild(e.firstChild, b.gate?.br ? 'tor:auf' : 'tor:zu', 20); const tr = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; if (e._tr !== tr) { e._tr = tr; e.style.transform = tr; } zeig(e, true); }
      const bauH = H.bau.el.offsetHeight || 0;
      const W = [], rx = 34 * k, L = { l: rx, r: W_ - rx, o: 62 * k, u: H_ - rx - bauH - 6 }, mx = (L.l + L.r) / 2, mz = (L.o + L.u) / 2; for (const o of this.L.orte) { if (!RAND.has(o.k) || W.length > 2) continue; const p = S.screen(o.x, w.hAt(o.x, o.z) + 1, o.z), hinten = p[2] > 1; let x = hinten ? -p[0] + W_ : p[0], y = hinten ? H_ : p[1]; if (!hinten && x > L.l && x < L.r && y > L.o && y < L.u + 80) continue; const a = Math.atan2(y - mz, x - mx); if (W.some(q => Math.abs(Math.atan2(Math.sin(q.a - a), Math.cos(q.a - a))) < 0.26)) continue; const q = Math.min(Math.abs((L.r - mx) / (Math.cos(a) || 1e-6)), Math.abs((L.u - mz) / (Math.sin(a) || 1e-6))); x = mx + Math.cos(a) * q; y = mz + Math.sin(a) * q; W.push({ a, x, y, o }); }
      const er = W.length ? this.el.getBoundingClientRect() : null;
      for (const q of W) { let x = q.x, y = q.y; if (er && x < er.right + 24 && y > er.top - 20 && y < er.bottom + 20) x = er.right + 26 * k; const e = this.pfeile[m] || this.zeichen(this.pfeile, m, 'sl-pf', true); m++; e._o = q.o; bild(e.children[1], ORTE[q.o.k].b, 22); cls(e, 'eilig', DRINGEND.has(q.o.k)); const tr = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`, rt = `rotate(${q.a.toFixed(3)}rad)`; if (e._tr !== tr) { e._tr = tr; e.style.transform = tr; } if (e._rt !== rt) { e._rt = rt; e.firstChild.style.transform = rt; } zeig(e, true); }
    } for (let i = n; i < this.tore.length; i++) zeig(this.tore[i], false); for (let i = m; i < this.pfeile.length; i++) zeig(this.pfeile[i], false);
    if (this.P) { const f = (t - this.P.t) / 1600, e = this.ring ||= this.zeichen([], 0, 'sl-puls'); if (f >= 1) { this.P = null; zeig(e, false); } else { const a = S.screen(this.P.x, w.hAt(this.P.x, this.P.z) + 0.1, this.P.z), b = S.screen(this.P.x + 1, w.hAt(this.P.x, this.P.z) + 0.1, this.P.z), g = f * 2 % 1, r = Math.max(6, Math.hypot(b[0] - a[0], b[1] - a[1])) * (2 + 1.6 * g); e.style.transform = `translate(${a[0].toFixed(1)}px,${a[1].toFixed(1)}px)`; e.style.width = e.style.height = `${(r * 2).toFixed(0)}px`; e.style.opacity = (0.95 * (1 - g)).toFixed(2); zeig(e, a[2] < 1); } }
  }
  zeichen(L, i, c, klick) { const e = klick ? h('button.' + c, { 'aria-label': 'Zum Ort springen', tabindex: -1, click: () => e._o && this.hin(e._o) }, h('i'), h('span.bi')) : h('.' + c, h('span.bi')); if (klick) this.H.el.append(e); else this.welt.append(e); L[i] = e; return e; }
  // Marken auf der Minikarte, gezeichnet aus js/ui/hud-karte.js
  malen(g, k, r) { const t = jetzt(); for (const o of this.marken) { const x = o.x * k, y = o.z * k, q = r * 2.4; g.lineWidth = r * 1.1; g.strokeStyle = 'rgba(18,8,4,.9)'; g.fillStyle = DRINGEND.has(o.k) ? '#ff5b3a' : '#ffc14a'; g.beginPath(); if (o.k === 'bresche' || o.k === 'torbruch') { const s = q * (1 + 0.18 * Math.sin(t / 180)); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, R = i & 1 ? s * 0.5 : s * 1.25; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * R, y + Math.sin(a) * R); } } else if (o.k === 'tor') g.rect(x - q * 0.7, y - q * 0.7, q * 1.4, q * 1.4); else { g.moveTo(x, y - q); g.lineTo(x + q * 0.85, y + q * 0.7); g.lineTo(x - q * 0.85, y + q * 0.7); } g.closePath(); g.stroke(); g.fill(); } }
}
