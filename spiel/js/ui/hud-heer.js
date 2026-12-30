// Heerpult: steht unten statt des Baupults, wenn der Spieler ein Heer führt, aber keine Burg hat (Belagerung vor der Mauer).
// Links der Plan, in der Mitte fünf Rotten (Tasten 1 bis 5), rechts die Zurufe: B Beschuss, K Sturm, O Sammeln, I Stelle zeigen. Gehandelt wird nur über game.cmd({ t: 'heer', … }), siehe js/sim/sturmlauf.js.
import { h, I, txt, cls, sty, att, zeig, bild, liste, kbd, kopf, zeile, fuss, taste, kl } from './hud-core.js';
import { LIMITS } from '../render/camera.js';
import * as K from './hud-info.js';
import { UNITS } from '../data/units.js';
import { heerStand, sturmfaehig } from '../sim/sturmlauf.js';
import { heerWeg } from '../sim/heerweg.js';
import * as BAL from '../data/balance.js';
import { rottenVon, feldheer } from './hud-feldheer.js';
import { Heervorlauf } from './hud-heer-vorlauf.js';
import { DOPPELT, rottenklick } from './hud-rottenklick.js';

// The centre of a split army may be an empty field. Frame both flanks above the HUD.
export function focusTroops(H, units) {
  if (!units.length) return;
  const { game } = H;
  if (!H.heer?.feld || !game.stage?.rig) {
    const mean = axis => units.reduce((sum, u) => sum + u[axis], 0) / units.length;
    return game.focus(mean('x'), mean('z'));
  }
  const { yaw, pitch, dist } = game.view, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const bottom = Math.min(...[H.verband.el, H.gruppen.el, H.unten].filter(e => e.offsetHeight).map(e => e.getBoundingClientRect().top)) - 12;
  const top = Math.min(innerHeight * 0.26, Math.max(innerHeight * 0.16, H.ziele.el.getBoundingClientRect().bottom + 14));
  let left = Infinity, right = -Infinity, near = Infinity, far = -Infinity;
  for (const u of units) {
    const across = u.x * cos - u.z * sin, depth = u.x * sin + u.z * cos;
    left = Math.min(left, across); right = Math.max(right, across);
    near = Math.min(near, depth); far = Math.max(far, depth);
  }
  // Estimate the visible ground at the camera's narrowest vertical field of view.
  const height = 2 * Math.tan(LIMITS.fovFar * Math.PI / 360);
  const fitWidth = (right - left + 3) * innerHeight / (0.88 * innerWidth);
  const fitDepth = (far - near + 2.5) * Math.sin(Math.max(pitch, 1)) * innerHeight / Math.max(bottom - top, innerHeight * 0.25);
  const distance = Math.min(LIMITS.far, Math.max(dist, fitWidth / height, fitDepth / height));
  const tilt = Math.max(pitch, distance > dist * 1.5 ? 0.9 : 0);
  const shift = (0.5 - (top + bottom) / (2 * innerHeight)) * height;
  const middle = (left + right) / 2, depth = (near + far) / 2 - distance * shift / (Math.sin(tilt) - shift * Math.cos(tilt));
  game.focus(middle * cos + depth * sin, depth * cos - middle * sin, { dist: distance });
}

const uhr = t => { const s = Math.max(0, Math.ceil(t / BAL.TPS)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
// Im gespeicherten Brief stehen die Zusagen, in der laufenden Mission die Auslöser.
function naechsterNachschub({ game, w, me }) {
  const m = game.setup?.mission;
  if (w.over || !Array.isArray(m?.nachschub) || m.id !== w.mission?.id || m.heer?.von !== me) return;
  return m.nachschub.find(t => t > w.t && w.mission.trig?.some(q =>
    q.at === t && !q.done && !q.after && q.do.some(a => a.a === 'wave' && a.who === me && !a.ohne)));
}

// Nur geladene Wurfgeschütze, die „Ziel zeigen“ jetzt tatsächlich umlenkt.
function wurfgeraet(w, S, geschuetze) {
  if (S.st === 'frei' || w.over || !w.pl[S.gegen]?.alive) return;
  const bereit = geschuetze.filter(e => e.ammo > 0 && w.flags.heer.eng.includes(e.id));
  if (!bereit.length) return;
  const typ = bereit[0].u;
  if (bereit.some(e => e.u !== typ)) return 'Geschütze';
  return bereit.length + ' ' + (bereit.length === 1 ? UNITS[typ].n : UNITS[typ].pl);
}

const ROTTEN = [
  { k: 'fuss', n: 'Fußvolk', b: 'swordsman', hat: (u, d) => !d.engine && !d.rng && !['ladder', 'engineer', 'sapper'].includes(u.u), d: 'Klettert über Leitern, geht durch Breschen und räumt oben auf. Vor der Mauer außer Reichweite halten.' },
  { k: 'bogen', n: 'Schützen', b: 'archer', hat: (u, d) => !d.engine && !!d.rng, d: 'Halten den Wehrgang leer, solange die anderen klettern. Mauern beeindrucken sie nicht.' },
  { k: 'leiter', n: 'Leitern', b: 'ladder', hat: u => u.u === 'ladder', d: 'Je zwei Mann, eine Leiter, wenig Rüstung. Eine angelegte Leiter bleibt stehen, bis sie jemand umstößt.' },
  { k: 'geraet', n: 'Gerät', b: 'catapult', hat: (u, d) => !!d.engine, d: 'Bliden und Mangen brechen Mauern, Widder brechen Tore, Schirmwände halten Pfeile ab.' },
  { k: 'ruest', n: 'Rüstmeister', b: 'engineer', hat: u => ['engineer', 'sapper'].includes(u.u) && !u.crew, d: 'Bauen vor Ort neues Gerät und besetzen verwaistes. Ohne sie ist eine Blide ein großer Haufen Holz.' },
];
const KURZ = { wartet: 'bereit', unterwegs: 'marschiert', 'rückt vor': 'rückt vor', 'wacht auf der Mauer': 'auf der Mauer', 'trägt die Leiter vor': 'läuft', 'bricht die Mauer': 'an der Mauer', 'fährt an die Mauer': 'rollt an' }; // kurz genug für schmale Karten
const RESERVE = { ready: 'Rückhalt bereit.', committed: 'Rückhalt im Einsatz.' };
const LAGE = { frei: ['Heer im Feld', 'Bereit für deinen Zuruf.'], beschuss: ['Beschuss', 'Das Gerät arbeitet, die Leute warten.'], sturm: ['Sturm', 'Kein Rückhalt.'] };

export class Heerpult {
  constructor(H) {
    this.H = H; this.an = false; this.max = {}; this.zeit = 0; this.letzte = ''; const g = H.game;
    this.klick = rottenklick(this);
    this.tH = h('button', { ui: 'heer:heer', role: 'tab', 'aria-selected': 'true', click: () => g.clearSel() }, I('heer', 20), h('span', 'Dein Heer'));
    this.tG = h('button', { ui: 'heer:geraet', role: 'tab', 'aria-selected': 'false', click: () => this.bauhof(), tip: () => [kopf('Gerät bauen'), h('p', this.freie().length ? 'Wählt die freien Rüstmeister und zeigt, was sie hier draußen zimmern können.' : 'Alle Rüstmeister stehen gerade an einem Gerät.')] }, I('geraet', 20), h('span', 'Gerät bauen'));
    this.reiter = h('.bau-reiter', { role: 'tablist', hidden: true }, this.tH, this.tG);
    this.vorlauf = new Heervorlauf(this); H.bau.el.append(this.vorlauf.el);
    this.titel = h('h3'); this.satz = h('.leise'); this.fahne = h('i.wt'); this.zeichen = h('span.bi');
    this.weg = h('button.leise.heer-weg', { ui: 'heer:weg', click: () => {
      const weg = heerWeg(H.w, H.me);
      if (weg?.art) g.focus(weg.x, weg.z, { dist: 30 });
    }, tip: () => [kopf('Fußweg zur Hauptburg'), h('p', 'Vom Lager aus zählt jeder begehbare Zugang, auch über eine Leiter.'),
      this.st?.weg?.art && fuss('Anklicken zeigt den Durchgang.')] });
    this.ziel = h('button.heer-ziel', { ui: 'heer:ziel', click: () => {
      const z = this.st?.ziel;
      if (z?.x != null) g.focus(z.x, z.z, { dist: 30 });
    }, tip: () => this.zielTipp() }, I('ziel', 16), this.zT = h('span'), this.zB = h('span.balken.schmal', h('i')));
    this.verl = h('span.zahl'); this.nach = h('span.zahl'); this.nZ = h('.heer-z', I('sanduhr', 16), h('span', 'Nachschub in'), this.nach);
    const links = h('.wl', h('.wb.we', this.zeichen, this.fahne), h('.wn', this.titel, this.satz, this.weg, this.ziel, h('.heer-z', { tip: () => [kopf('Verluste'), h('p', 'Eigene Gefallene und erschlagene Feinde.')] }, I('kreuz', 16), h('span', 'Gefallen'), this.verl), this.nZ));
    this.karten = ROTTEN.map((r, i) => this.karte(r, i));
    const ruf = (o, n, b, code, d) => h('button.knopf.klein.tat', { ui: 'heer:' + o, 'aria-label': n, click: () => this.ruf(o), tip: () => [kopf(n, { taste: taste(code) }), h('p', d)] }, I(b, 20), h('span', n), kbd(code));
    this.sturmText = h('span'); this.sturmTaste = kbd('KeyK');
    this.bS = h('button.knopf.klein.tat.heer-sturm', { ui: 'heer:sturm', click: () => this.ruf('sturm'),
      tip: () => this.sturmTaste.hidden ? [kopf('Kein Sturm möglich'), h('p', 'Dafür brauchst du Fußvolk oder Schützen.')] :
        [kopf('Sturm!', { taste: taste('KeyK') }), h('p', 'Leitern an die Mauer, Widder ans Tor, alle anderen durch die nächste Lücke. Jeder Vierte bleibt zurück und setzt nach, wenn drinnen Platz ist. Ein zweites „Sturm!“ schickt auch die.')]
    }, I('angriff', 20), this.sturmText, this.sturmTaste);
    this.bB = ruf('beschuss', 'Beschuss', 'geraet', 'KeyB', 'Das Gerät schießt auf eine Stelle, bis sie nachgibt. Schützen decken, das Fußvolk wartet außer Reichweite.'); this.bO = ruf('sammeln', 'Sammeln', 'gruppe', 'KeyO', 'Alles zurück ins Lager, was laufen kann.'); this.bI = ruf('stelle', 'Ziel zeigen', 'ziel', 'KeyI', 'Mauer, Tor oder Turm anklicken: Dort soll die Bresche entstehen.'); this.bA = h('button.knopf.klein.tat', { ui: 'heer:alle', 'aria-label': 'Alle wählen', click: () => g.select(this.alle().map(u => u.id)), tip: () => [kopf('Alle wählen'), h('p', 'Das ganze Heer auf einmal, für alles, was sich mit einem Klick sagen lässt.')] }, I('alle', 20), h('span', 'Alle wählen'));
    this.belagerung = { oben: [this.tH, this.tG], unten: [links, h('.heer-rotten', this.karten.map(k => k.e)), h('.wt-a.zwei.heer-ruf', this.bS, this.bB, this.bO, this.bI, this.bA)], karten: this.karten };
    this.el = h('.pult-t.tafel.schlicht.heerpult', { hidden: true, role: 'region', 'aria-label': 'Heer' }, this.belagerung.unten); H.bau.el.prepend(this.reiter); H.bau.el.append(this.el);
  }
  zielTipp() {
    const z = this.st?.ziel;
    if (!z) return [kopf('Stelle'), h('p', 'Der erste Beschuss sucht sich die schwächste Stelle selbst. Mit „Ziel zeigen“ bestimmst du sie.')];
    if (!z.hp) return [kopf(z.txt), h('p', 'Das gewählte Bauteil steht nicht mehr. Weitere Hindernisse können den Weg versperren.')];
    return [kopf(z.bauteil ? z.txt + ' · ' + z.bauteil : z.txt), zeile('Trefferpunkte', z.mhp ? `${Math.ceil(z.hp)} / ${z.mhp}` : Math.ceil(z.hp)),
      z.fluegel != null && zeile('Torflügel', z.fluegel ? Math.round(z.fluegel * 100) + ' %' : 'aufgebrochen'),
      h('p', z.fluegel != null ? 'Der Balken zeigt das Torhaus. Der Widder trifft die Flügel.' :
        'Die Trefferpunkte gelten nur für dieses Bauteil. Daneben kann schon ein Weg frei sein.'), fuss('Anklicken zeigt das Ziel.')];
  }
  karte(r, i) {
    const { H } = this, n = h('b.heer-n'), arten = h('span.heer-a'), l = h('i.lin.gut', h('i')), t = h('span.leise.heer-t'), k = kbd('Digit' + (i + 1)), e = h('button.karte.heer-k', { ui: 'heer:' + r.k, 'aria-label': r.n, on: this.klick.karte(r), tip: () => [kopf(r.n, { taste: H.game.groups[i + 1]?.length ? null : String(i + 1) }), h('p', r.d), ...K.gruppen(H.w, this.von(r).map(u => u.id)).map(g => zeile(UNITS[g.u].pl || UNITS[g.u].n, g.ids.length)), fuss('Doppelklick: hinspringen. Mit Umschalttaste: zur Auswahl dazu.')] }, h('span.heer-b', I(r.b, 60)), n, h('span.heer-name', r.n), arten, t, l, k); return { r, e, n, arten, l, t, k };
  }
  alle() { const { w } = this.H; return w.units.filter(u => u.pl === this.H.me && u.mil && u.hp > 0 && !u.crew && u.u !== 'hound'); }
  von(r) { return this.alle().filter(u => !u.rm && r.hat(u, UNITS[u.u])); }
  freie() { return this.alle().filter(u => u.u === 'engineer'); }
  waehle(r, dazu, ziffer = false) {
    const { game } = this.H, ids = this.von(r).map(u => u.id), now = performance.now();
    if (!ids.length) return game.play('deny');
    if (dazu) game.prune();
    if (ziffer && !dazu && this.letzte === r.k && now - this.zeit < DOPPELT && game.sel.units.length === ids.length && ids.every(id => game.sel.units.includes(id))) this.hin(r);
    game.select(dazu ? [...game.soldiers, ...ids] : ids, { einzeln: true });
    this.letzte = ziffer && !dazu ? r.k : ''; this.zeit = now;
  }
  hin(r) {
    const wahl = new Set(this.H.game.sel.units);
    focusTroops(this.H, this.von(r).filter(u => wahl.has(u.id)));
  }
  bauhof() { const L = this.freie().map(u => u.id), { H } = this; if (!L.length) { H.meld.toast({ txt: 'Alle Rüstmeister stehen gerade an einem Gerät.', lvl: 1 }); return; } H.game.select(L); }
  ruf(o) { const { H } = this, g = H.game; if (o === 'stelle') { g.setMode(g.mode?.o === 'stelle' ? null : { k: 'order', o: 'stelle' }); return; } const r = g.cmd({ t: 'heer', o }); if (r.ok) { g.clearSel(); this.tick(); } }
  taste(e) { // true = erledigt
    const c = e.code, d = /^(?:Digit|Numpad)([1-5])$/.exec(c), { H } = this; if (e.altKey) return false;
    // The last casualty can precede the next refresh of the saved squad bar.
    if (d && !H.buch.offen && !H.game.groups[+d[1]]?.some(id => H.w.unit(id)?.hp > 0)) {
      this.waehle(this.karten[d[1] - 1].r, e.shiftKey, true);
      return true;
    }
    if (this.feld) return this.feld.taste(c);
    // Tab gehört während der Belagerung der Lagekarte. N fokussiert nur, ohne zu starten.
    if (c === 'KeyN' && !H.wahl.offen && !H.buch.offen) {
      this.vorlauf.zeige();
      if (!this.vorlauf.el.hidden) { this.vorlauf.el.focus(); return true; }
    }
    if (c === 'KeyB' && H.wahl.v?.karten) return false; if ((c === 'KeyO' || c === 'KeyI') && H.wahl.offen && H.wahl.el.querySelector(`[data-ui="cmd:${c === 'KeyO' ? 'sturm' : 'zurueck'}"]:not([hidden])`)) return false; // steht die Taste auf einem Knopf im Auswahlfeld (Stürmen, Zurück), gilt der
    const o = { KeyB: 'beschuss', KeyK: 'sturm', KeyO: 'sammeln', KeyI: 'stelle' }[c]; if (!o) return false; this.ruf(o); return true;
  }
  // Feld oder Burg? Einmal beim Start einer Partie und wenn sich daran etwas ändert
  neu() {
    this.klick.ende(); this.letzte = ''; zeig(this.vorlauf.el, false);
    zeig(this.nZ, false); txt(this.nach, '');
    const { H } = this, id = H.w?.mission?.id;
    // Beim Laden zwischen zwei Wellen führt der Angreifer auch mit leeren Rotten das Heer.
    const f = !!H.w && !H.p.keep && !H.w.flags.pr && (id?.startsWith('sturm-a-') || this.alle().length > 0);
    const feld = f && (['m15', 'field'].includes(id) || !!H.w.mission?.feld);
    if (feld || this.feld) {
      this.karten = feld ? rottenVon(H.w.mission).map((r, i) => this.karte(r, i)) : this.belagerung.karten;
      this.feld = feld ? feldheer(H, () => this.alle(), this.karten) : null;
      const pult = this.feld || this.belagerung;
      this.reiter.setAttribute('role', feld ? 'group' : 'tablist');
      this.reiter.replaceChildren(...pult.oben);
      this.el.replaceChildren(...pult.unten);
    }
    this.an = f; this.max = {}; cls(H.el, 'ohne-burg', f); zeig(H.bau.reiter, !f); zeig(this.reiter, f); if (f) { zeig(H.bau.pult, false); H.wahl.bauT = this.el; } else { zeig(this.el, false); H.wahl.bauT = H.bau.pult; } zeig(H.wahl.bauT, !H.wahl.offen); if (f) this.tick();
  }
  tick() {
    const { H } = this, { w, p } = H; if (!w || !this.an) return;
    if (this.feld) {
      const alle = this.alle();
      this.feld.tick(alle);
      if (!H.wahl.offen) this.zeigeKarten(Object.fromEntries(rottenVon(w.mission).map(r => [r.k, alle.filter(r.hat)])));
      return;
    }
    this.vorlauf.zeige();
    const S = this.st = heerStand(w, H.me), offen = !H.wahl.offen; att(this.tH, 'aria-selected', offen ? 'true' : 'false'); att(this.tG, 'aria-selected', H.wahl.v?.karten ? 'true' : 'false'); att(this.tG, 'aria-disabled', this.freie().length ? null : 'true'); if (!offen) return;
    const alle = this.alle(), G = Object.fromEntries(ROTTEN.map(r => [r.k, []]));
    let marching = 0;
    for (const u of alle) {
      const r = ROTTEN.find(r => r.hat(u, UNITS[u.u])); if (r) G[r.k].push(u);
      if (S.st === 'frei' && u.o?.k === 'move') marching++;
    }
    const L = LAGE[S.st] || LAGE.frei, V = w.pl[S.gegen] || w.pl.find(q => q.alive && w.foe(q.id, H.me));
    const sturm = alle.some(sturmfaehig), zeigen = H.game.mode?.o === 'stelle';
    const geschuetze = G.geraet.filter(e => !e.rm && UNITS[e.u].rng && e.cw?.length);
    const werfer = !sturm && wurfgeraet(w, S, geschuetze);
    const status = werfer ? (zeigen ? 'Tor oder Mauer wählen' : 'Ziel zeigen (' + taste('KeyI') + ')') :
      marching ? `${marching} auf dem Marsch.` : sturm ? RESERVE[S.reserve] || L[1] : '';
    txt(this.titel, werfer || (sturm ? L[0] : 'Belagerung'));
    txt(this.satz, status); cls(this.satz, 'heer-hinweis', !!werfer);
    zeig(this.satz, status && (werfer || !S.weg || S.st !== 'beschuss'));
    zeig(this.weg, !!S.weg);
    if (S.weg) {
      txt(this.weg, S.weg.prueft ? 'Weg wird geprüft' : !S.offen ? 'Weg versperrt' : S.weg.art ? 'Weg frei · ' + S.weg.art : 'Weg zur Burg frei');
      att(this.weg, 'aria-disabled', S.weg.art ? null : 'true');
    }
    bild(this.zeichen, werfer || S.st === 'beschuss' ? 'geraet' : sturm && S.st === 'sturm' ? 'angriff' : 'haltung', 72); if (V) sty(this.fahne, '--team', H.farbe(V.id));
    const z = S.ziel;
    const bauteil = z?.bauteil ? 'Mauerstück' : z?.txt;
    txt(this.zT, z?.hp ? `${bauteil} · ${Math.ceil(z.hp)} TP` : bauteil || 'Noch keine Stelle gewählt');
    zeig(this.zB, !!z?.mhp);
    if (z?.mhp) { const f = kl(z.f, 0, 1); sty(this.zB, '--w', f.toFixed(3)); cls(this.zB, 'gut', f > 0.6); cls(this.zB, 'gold', f <= 0.6 && f > 0.3); cls(this.zB, 'schlecht', f <= 0.3); }
    att(this.ziel, 'aria-disabled', z?.x != null ? null : 'true');
    txt(this.verl, `${p.stats.lost} · ${p.stats.killed} Feinde`);
    const nx = naechsterNachschub(H);
    zeig(this.nZ, !!nx); txt(this.nach, nx ? uhr(nx - w.t) : '');
    this.zeigeKarten(G);
    const name = sturm ? 'Sturm!' : 'Keine Sturmtruppe';
    txt(this.sturmText, name); att(this.bS, 'aria-label', name); zeig(this.sturmTaste, sturm);
    cls(this.bS, 'an', sturm && S.st === 'sturm'); att(this.bS, 'aria-disabled', sturm ? null : 'true');
    cls(this.bB, 'an', S.st === 'beschuss'); att(this.bB, 'aria-disabled', geschuetze.length ? null : 'true');
    att(this.bO, 'aria-disabled', alle.some(u => !u.rm && !u.under && !u.dock && UNITS[u.u].spd > 0) ? null : 'true');
    cls(this.bI, 'an', zeigen);
  }
  zeigeKarten(G) {
    const { H } = this, W = new Set(H.game.sel.units);
    for (const [i, k] of this.karten.entries()) {
      const U = G[k.r.k], n = U.length; this.max[k.r.k] = Math.max(this.max[k.r.k] || 0, n); txt(k.n, n); cls(k.e, 'leer', !n); att(k.e, 'aria-disabled', n ? null : 'true'); cls(k.e, 'an', n > 0 && U.every(u => W.has(u.id))); zeig(k.k, !H.game.groups[i + 1]?.length); const hp = U.reduce((a, u) => a + u.hp / u.mhp, 0) / Math.max(1, this.max[k.r.k]); sty(k.l, '--w', kl(hp, 0, 1).toFixed(3)); cls(k.l, 'gut', hp > 0.6); cls(k.l, 'gold', hp <= 0.6 && hp > 0.3); cls(k.l, 'schlecht', hp <= 0.3);
      const A = {}; for (const u of U) A[u.u] = (A[u.u] || 0) + 1; const D = Object.entries(A).sort((a, b) => b[1] - a[1]).slice(0, 4); if (D.length > 1) liste(k.arten, D, q => q[0], q => { const z = h('span.zahl'), e = h('span.heer-art', I(q[0], 18), z); e.z = z; return e; }, (e, q) => txt(e.z, q[1])); else liste(k.arten, [], q => q[0], () => h('i'));
      txt(k.t, !n ? 'niemand mehr' : k.r.k === 'geraet' ? this.munition(U) : this.tun(U));
    }
  }
  tun(U) {
    const { w } = this.H, X = {};
    let guards = 0;
    for (const u of U) {
      if (this.feld?.guarding(u)) guards++;
      const s = K.tut(w, u);
      X[s] = (X[s] || 0) + 1;
    }
    if (X['im Kampf'] > U.length * 0.15) return 'im Kampf';
    if (guards) return guards === U.length ? 'Leibwache' : `Wache · ${guards}`;
    const m = Object.entries(X).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    return KURZ[m] || (/^bedient|^übernim/.test(m) ? 'am Gerät' : U.length > 1 ? K.mehrere(m) : m);
  }
  munition(U) { const G = U.filter(u => UNITS[u.u].ammo), leer = U.filter(u => !(u.cw?.length)).length; if (leer) return leer === 1 ? 'eines verwaist' : `${leer} verwaist`; if (!G.length) return U.some(u => u.o) ? 'rollt' : 'wartet'; const n = G.reduce((a, u) => a + (u.ammo || 0), 0); return n || this.H.p.goods.stone >= 8 ? `${n} Schuss` : 'keine Steine'; }
}
