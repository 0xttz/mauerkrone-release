// Nur für den laufenden Beschuss im Heerpult. Ein neuer Zuruf geht immer vor.
import { h, I, txt, cls, zeig, kopf, fuss } from './hud-core.js';
import { heerWeg } from '../sim/heerweg.js';
import { sturmfaehig } from '../sim/sturmlauf.js';
import { UNITS } from '../data/units.js';
import { SPEEDS, TPS } from '../data/balance.js';

const NORMAL = SPEEDS.indexOf(1), SCHNELL = SPEEDS.indexOf(4);

// Auch ein anvisiertes Gerät zählt, schon vor dem ersten Einschlag.
function kontakt(w, me) {
  const zielt = u => (u.tg && w.unit(u.tg)?.pl === me) || (u.o?.k === 'att' && w.unit(u.o.id)?.pl === me);
  return w.shots.some(s => s.pl !== me) || w.blds.some(b => b.pl === me ? b.burn || w.t - b.hitT < 3 * TPS : zielt(b))
    || w.units.some(u => u.pl === me ? u.tg || u.inc > 0 || u.brand || w.t - u.ht < 3 * TPS : zielt(u));
}

export class Heervorlauf {
  constructor(pult) {
    this.pult = pult;
    this.text = h('span');
    this.el = h('button.knopf.klein.heer-vorlauf', { ui: 'heer:vorlauf', hidden: true, 'aria-keyshortcuts': 'N',
      click: () => this.aktiv ? this.ende() : this.start(),
      on: { keydown: e => { if (e.repeat && ['Enter', 'Space'].includes(e.code)) e.preventDefault(); } },
      tip: () => [kopf(this.aktiv ? 'Zurück auf 1×' : 'Beschuss beschleunigen'),
        h('p', 'Sobald der Weg zur Burg frei ist oder dein Heer in Gefahr gerät, gilt wieder 1×. Den Sturm befiehlst du selbst.'),
        fuss('N wählt den Knopf, Eingabe startet oder beendet den Vorlauf. P pausiert.')]
    }, I('tempo4', 18), this.text, h('kbd.kz', 'N ↵'));
  }
  get aktiv() { return this.pult.H.game.heerVorlauf === this; }

  // Die Anzeige ist nur ein Angebot. Beim Klick und nach jedem Takt neu prüfen.
  grund() {
    const { H, an, el } = this.pult, { game: g, w, me, p } = H;
    if (!an || el.hidden || !H.an || H.wahl.offen || H.offenesFenster || H.buch.offen || g.mode ||
        g.sel.units.length || g.sel.bld || g.sel.wall ||
        g.paused || g.busy || g.gast || g.szene || document.hidden || !w || w.over || !p.alive ||
        g.setup?.kind !== 'sturm' || g.setup.sturm?.seite !== 'a' || !w.mission?.id?.startsWith('sturm-a-') ||
        g.setup.mission?.id !== w.mission.id || g.speed !== (this.aktiv ? SCHNELL : NORMAL)) return 'aus';
    const plan = w.flags.heer;
    if (plan?.st !== 'beschuss' || plan.von !== me || plan.frei.length || !w.pl[plan.gegen]?.alive) return 'aus';
    if (kontakt(w, me) || (this.aktiv && p.stats.lost !== this.verluste)) return 'Dein Heer ist in Gefahr.';
    const weg = heerWeg(w, me);
    // Beim Mauerfall rechnet die Wegekarte kurz neu. Nur ein bestätigter Weg zählt.
    if (!weg || (weg.prueft && (!this.aktiv || w.t - this.geprueft >= TPS))) return 'aus';
    if (!weg.prueft) this.geprueft = w.t;
    if (weg.offen) return 'Der Weg zur Burg ist frei.';
    let bereit = false;
    for (const u of w.units) if (u.pl === me && u.mil && u.hp > 0 && sturmfaehig(u)) {
      if (this.aktiv && u.id >= this.neu) return 'Nachschub im Lager.';
      bereit = true;
    }
    if (!bereit) return 'aus';
    // Ohne neue Schüsse höchstens zwei Ladezeiten warten, auch bei festgefahrenem Gerät.
    if (!plan.eng.some(id => {
      const e = w.unit(id);
      return e?.hp > 0 && !e.rm && e.cw?.length && e.ammo > 0 && ['wall', 'bld'].includes(e.o?.k)
        && w.t - Math.max(plan.t, e.sh || 0) < 2 * UNITS[e.u].rcd;
    })) return 'Beschuss prüfen.';
    return null;
  }

  zeige() {
    zeig(this.el, this.aktiv || !this.grund());
    cls(this.el, 'an', this.aktiv);
    txt(this.text, this.aktiv ? '4× beenden · zurück auf 1×' : '4× bis Weg frei · dann 1×');
  }
  start() {
    if (this.el.hidden || this.grund()) return this.zeige();
    const { game: g, w, p } = this.pult.H;
    this.verluste = p.stats.lost;
    this.neu = w.nid;
    this.basis = g.speed;
    g.heerVorlauf = this;
    const aus = () => this.ende(), halt = () => this.ende(0);
    this.ab = ['sel', 'mode', 'loading', 'quit', 'end', 'szene'].map(k => g.on(k, aus));
    this.ab.push(g.on('msg', m => { if (m.lvl >= 2) aus(); }));
    const sicht = () => { if (document.hidden) halt(); };
    globalThis.addEventListener?.('blur', halt);
    document.addEventListener?.('visibilitychange', sicht);
    this.ab.push(() => globalThis.removeEventListener?.('blur', halt), () => document.removeEventListener?.('visibilitychange', sicht));
    g.setSpeed(SCHNELL);
    if (this.aktiv) this.ab.push(g.on('speed', () => this.ende(g.speed, true)));
    this.zeige();
  }
  pruefe() {
    const grund = this.grund();
    if (!grund) return;
    this.ende();
    if (grund === 'aus') return;
    // Beim automatischen Halt muss die Tafel am Mauerring schon im selben Bild den freien Weg zeigen.
    if (this.pult.st?.offen) this.pult.H.sturm?.tick?.();
    this.pult.H.game.toast(grund + ' Tempo 1×.', 1);
  }
  ende(tempo = this.basis, manuell = false) {
    if (!this.aktiv) return;
    const { game: g } = this.pult.H;
    g.heerVorlauf = null;
    for (const ab of this.ab) ab();
    this.ab = null;
    if (!tempo) g.last = this.basis;
    if (!manuell) g.setSpeed(tempo, { manuell: false }); // Fokusverlust ist keine gewählte Pause.
    if (g.world && !g.busy) this.pult.tick();
    else zeig(this.el, false);
  }
}
