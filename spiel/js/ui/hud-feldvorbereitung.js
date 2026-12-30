// Schlanker Feld-Kopfstreifen + aufklappbare Historische Schlachtkarte (Schlachtkarte & Aufmarsch).
// Verdeckt nicht mehr mit einer breiten Buttonleiste das Schlachtfeld.
import { h, txt, cls, zeig, att, I, kbd } from './hud-core.js';
import { PIONIER_BUDGET } from '../data/field-pionier.js';
import { lebendeBaumeister } from '../sim/field-pionier.js';
import { Schlachtkarte } from './hud-schlachtkarte.js';

export class Feldvorbereitung {
  constructor(hud) {
    this.hud = hud;
    this.el = h('.fv-wrap', { hidden: true });

    // Schlanker Chronik-Streifen oben mittig (während Vorbereitung)
    this.karteBtn = h('button.fv-pill-btn.knopf.klein', {
      ui: 'fv-karte',
      click: () => this.karte.um(),
      tip: () => [h('strong', 'Schlachtkarte & Aufmarsch'), h('p', 'Öffnet die historische Truppenkarte zum Schieben von Fähnlein und Setzen von Schanzwerken (Tab).')],
    }, I('map', 16), h('span', 'Schlachtkarte'), kbd('Tab'));

    this.bmText = h('span.zahl', '4');
    this.bmBtn = h('button.fv-pill-btn.knopf.klein', {
      ui: 'fv-baumeister',
      click: () => this.waehleBaumeister(),
      tip: () => [h('strong', 'Baumeister'), h('p', 'Wählt deine Rüstmeister/Baumeister aus und springt zu ihnen. Sie schanzen nur außerhalb feindlicher Reichweite.')],
    }, I('engineer', 16), this.bmText);

    this.horn = h('button.fv-horn.knopf.haupt.klein', {
      ui: 'fv-horn',
      click: () => this.starteSchlacht(),
      tip: () => [h('strong', 'Schlacht eröffnen'), h('p', 'Beendet die Vorbereitungszeit. Beide Heere treten an.')],
    }, I('o:attack', 16), h('span', 'Horn blasen'));

    this.oben = h('.fv-oben.fv-strip', this.karteBtn, this.bmBtn, this.horn);

    // Während der laufenden Schlacht: kompakte Knöpfe rechts über dem Pult
    this.karteFightBtn = h('button.fv-sonder-btn.knopf.klein', {
      hidden: true,
      ui: 'fv-karte',
      click: () => this.karte.um(),
      tip: () => [h('strong', 'Schlachtkarte öffnen'), h('p', 'Zeigt Truppenblöcke, Feind-Reichweiten und laufende Schanzarbeiten (Tab).')],
    }, I('map', 16), h('span', 'Schlachtkarte'), kbd('Tab'));

    this.kasseBtn = h('button.fv-sonder-btn.knopf.klein', {
      hidden: true,
      ui: 'fv-kriegskasse',
      click: () => this.sende({ t: 'kriegskasse' }),
      tip: () => [h('strong', 'Kriegskasse öffnen'), h('p', 'Danzig wirbt sofort frische Söldner ins Feld.')],
    }, I('gold', 16), h('span', 'Kriegskasse'));

    this.zuendBtn = h('button.fv-sonder-btn.knopf.klein.gefahr', {
      hidden: true,
      ui: 'fv-zuenden',
      click: () => this.sende({ t: 'pionier', pl: this.hud.me, o: 'zuend' }),
      tip: () => [h('strong', 'Pechspur entzünden'), h('p', 'Setzt deine ausgelegten Pechspuren in Brand.')],
    }, I('fire', 16), h('span', 'Pechspur entzünden'));

    this.sonder = h('.fv-sonder', { hidden: true }, this.zuendBtn, this.kasseBtn, this.karteFightBtn);

    this.el.append(this.oben, this.sonder);
    hud.el.append(this.el);

    this.karte = new Schlachtkarte(this);
  }

  get offen() { return !!this.karte?.offen; }
  get w() { return this.hud.w; }
  get game() { return this.hud.game; }

  sende(cmd) {
    if (typeof this.game?.cmd === 'function') return this.game.cmd(cmd);
    return this.w?.cmd?.({ pl: this.hud.me, ...cmd });
  }

  waehleWerk(id) {
    const g = this.game;
    if (!g) return;
    g.pionierWerk = g.pionierWerk === id ? null : id;
    this.tick();
  }

  waehleBaumeister() {
    const w = this.w;
    if (!w) return;
    const bm = lebendeBaumeister(w, this.hud.me);
    if (!bm.length) {
      this.game?.toast?.('Keine Baumeister mehr einsatzfähig.', 1);
      return;
    }
    this.game?.select?.(bm.map(u => u.id), { einzeln: true });
    this.game?.focus?.(bm[0].x, bm[0].z, { dist: 34 });
  }

  starteSchlacht() {
    if (this.game) this.game.pionierWerk = null;
    this.karte?.schliesse();
    this.sende({ t: 'pionier', pl: this.hud.me, o: 'start' });
    this.tick();
  }

  hatUngezuendetePechspur() {
    const w = this.w, me = this.hud.me;
    if (!w) return false;
    const liste = w.mission?.vorbereitung?.werke || [];
    return liste.some(x => x && x.pl === me && x.art === 'pechspur' && !x.gezuendet && (x.prog ?? 1) >= 1);
  }

  taste(e) {
    if (!this.w?.mission?.vorbereitung) return false;
    if (this.hud.sturm?.offen || this.hud.buch?.offen || this.hud.fenster?.offen) return false;
    if (e.code === 'Tab') {
      this.karte.um();
      return true;
    }
    if (e.code === 'Escape' && this.karte.offen) {
      this.karte.schliesse();
      return true;
    }
    return false;
  }

  neu() {
    this.karte?.schliesse();
    if (this.game && !this.w?.mission?.vorbereitung) this.game.pionierWerk = null;
    this.tick();
  }

  tick() {
    const w = this.w;
    if (!w || !w.mission) {
      this.karte?.schliesse();
      zeig(this.el, false);
      return;
    }
    const vorb = w.mission.vorbereitung;
    const aktiv = !!vorb?.aktiv;
    const hatFeldKarte = !!vorb;
    const me = this.hud.me;
    const dok = w.mission.doktrin?.[me];
    const istDanzig = (this.hud.p?.partei === 'danzig' || dok?.partei === 'danzig' || w.mission.eigenePartei === 'danzig');
    const zeigKasse = !aktiv && !!istDanzig && !!dok && !dok.danzigKasse;
    const zeigZuend = !aktiv && this.hatUngezuendetePechspur();

    zeig(this.oben, aktiv);
    zeig(this.karteFightBtn, !aktiv && hatFeldKarte);
    zeig(this.kasseBtn, zeigKasse);
    zeig(this.zuendBtn, zeigZuend);
    zeig(this.sonder, (!aktiv && hatFeldKarte) || zeigKasse || zeigZuend);
    zeig(this.el, aktiv || hatFeldKarte || zeigKasse || zeigZuend);

    if (vorb) {
      const budget = Array.isArray(vorb.max) ? (vorb.max[me] ?? 6) : (PIONIER_BUDGET[w.mission?.groesse] ?? 8);
      const punkte = Array.isArray(vorb.punkte) ? (vorb.punkte[me] ?? budget) : budget;
      const bm = lebendeBaumeister(w, me);
      const bauend = (vorb.werke || []).filter(wk => wk.pl === me && (wk.prog ?? 1) < 1).length;
      txt(this.bmText, bauend ? `${bm.length} · ${bauend} im Bau · ${punkte} Pkt.` : `${bm.length} Baumeister · ${punkte} Pkt.`);
      cls(this.karteBtn, 'an', this.karte.offen);
      att(this.karteBtn, 'aria-pressed', this.karte.offen ? 'true' : 'false');
    }

    if (this.karte.offen) this.karte.render();
  }
}
