// Release-Abnahme & Sandbox-Leiste: springt direkt zu vorbereiteten Test-Stationen und gibt Sandbox-Werkzeuge + Bauhütte-Feedback an die Hand.
import { ABNAHME } from '../data/abnahme.js';
import { schnellstart } from '../schnellstart.js';
import { ausrufen, marktkunde } from '../sim/fest.js';
import { zaehlen } from '../sim/people.js';
import { orderUnits } from '../sim/army.js';
import { UNITS } from '../data/units.js';
import { erstelleVeteranBeispiel } from '../data/stammheer.js';
import { fieldSetup } from './menu-partie.js';

const WAREN = ['wood', 'stone', 'iron', 'pitch', 'bread', 'cheese', 'apple', 'ale', 'bow', 'xbow', 'spear', 'sword', 'mace', 'pike', 'mail', 'leather'];
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  n.append(...kids.filter(Boolean));
  return n;
};

/**
 * Lädt eine Station aus ABNAHME komplett spielfertig (inkl. Vorspulen, Sandbox-Truppen und Kamera).
 */
export async function vorbereiteStation(game, st) {
  const warSzenen = game.settings.szenen;
  game.settings.szenen = 'nie';
  if (game.stage) game.stage.quick = true;
  try {
    if (st.art === 'fechtboden') {
      if (globalThis.menu) globalThis.menu.open('fechtboden', { von: 'start', ...(st.ziel || {}) });
      return;
    }
    if (st.art === 'stammheer') {
      if (globalThis.menu) {
        const beispiel = erstelleVeteranBeispiel();
        globalThis.menu.stammheer = beispiel;
        globalThis.menu.stammNachbericht = null;
        globalThis.menu.feldwahl = { ...(globalThis.menu.feldwahl || {}), modus: 'heerzug' };
        globalThis.menu.open('feldschlacht', { von: 'start', wahl: { modus: 'heerzug' } });
      }
      return;
    }
    if (globalThis.menu?.isOpen) globalThis.menu.close();
    let setup;
    if (st.art === 'mission') {
      setup = await schnellstart('mission', new URLSearchParams({ id: st.ziel.id, stufe: String(st.ziel.stufe || 2) }));
    } else if (st.art === 'belagerung') {
      setup = await schnellstart('belagerung', new URLSearchParams(Object.entries(st.ziel).map(([k, v]) => [k, String(v)])));
    } else if (st.art === 'feldschlacht') {
      const z = st.ziel || {};
      setup = fieldSetup(z.heer || 240, z.gegner ?? null, z.karte || 'pass', {
        eigenePartei: z.partei || null,
        wetter: z.wetter || 'klar',
        zeit: z.zeit || 'mittag',
        vorbereitung: z.vorbereitung !== false,
        vorlage: z.vorlage || 'ausgewogen',
      });
    } else {
      const p = { burg: st.ziel?.burg || 'volkmar-b', rang: String(st.ziel?.rang ?? 7) };
      if (st.ziel?.zeit !== undefined) p.zeit = String(st.ziel.zeit);
      if (st.ziel?.karte) p.karte = st.ziel.karte;
      if (st.ziel?.partei) p.partei = st.ziel.partei;
      if (st.ziel?.seed !== undefined) p.seed = String(st.ziel.seed);
      setup = await schnellstart('bauen', new URLSearchParams(p));
    }
    if (Number.isFinite(st.ziel?.stunde)) { (setup.opt ||= {}).hour = st.ziel.stunde; }
    await game.start(setup);
    const w = game.world, p = w?.pl?.[game.me];
    if (!w || !p) return;

    if (st.ziel?.wetter) {
      const k = st.ziel.wetter, a = k === 'clear' ? 0 : (st.ziel.wetterStaerke ?? 0.78);
      w.flags.wx = { k, a, amt: a, lock: 1, n: 1e9 };
      w.opt.rain = k === 'rain' ? a : k === 'storm' ? a * 0.8 : k === 'snow' ? a * 0.4 : 0;
    }

    if (st.art === 'sandbox') {
      p.rank = st.ziel?.rang ?? 7;
      p.maxRank = Math.max(p.maxRank || 8, 8);
      p.honour = st.ziel?.ehre ?? 310;
      p.gold = st.ziel?.gold ?? 1200;
      // Der Werkstatthof hat nur Startgebäude und Waren. Stellenbesetzung,
      // Laufwege und Produktion folgen den Regeln einer normalen Partie.
      for (const [t, x, z] of st.ziel?.betriebe || []) {
        const grund = w.canBuild(game.me, t, x, z, 0, { free: true });
        if (grund) throw new Error(`${st.id} · ${t} · ${grund}`);
        w.place(t, game.me, x, z, 0, { free: true, done: true });
      }
      for (const [g, n] of Object.entries(st.ziel?.vorrat || {})) w.give(game.me, g, n);
      const n = st.ziel?.soldaten || 0;
      for (let i = 0; i < n; i++) {
        w.addSoldier(i < Math.ceil(n / 2) ? 'swordsman' : 'archer', game.me, p.sx + (i % 8 - 3.5) * 0.9, p.sz + 10 + ((i / 8) | 0) * 0.9);
      }
      zaehlen(w, p);
      if (st.ziel?.fest && !ausrufen(w, p, st.ziel.fest)) throw new Error(`${st.id} · Kein Platz für das Fest`);
    }

    if (st.pionierWerke?.length && w.mission?.vorbereitung?.aktiv) {
      for (const wk of st.pionierWerke) w.cmd({ t: 'pionier', pl: game.me, o: 'bau', ...wk });
    }

    if (st.vorspulen) {
      for (let i = 0; i < st.vorspulen && !w.over; i++) { game.tick(); w.ev.length = 0; }
    } else if (st.vorspulenBis === 'tanzeinladung') {
      for (let i = 0; i < 1100 && p.auflauf && !p.auflauf.paar && !w.over; i++) { game.tick(); w.ev.length = 0; }
    } else if (st.vorspulenBis === 'einkauf') {
      for (let i = 0; i < 1200 && p.auflauf && !marktkunde(w, p) && !w.over; i++) { game.tick(); w.ev.length = 0; }
    } else if (st.vorspulenBis === 'mb2-zaun') {
      for (let i = 0; i < 850 && !w.over; i++) {
        game.tick();
        w.ev.length = 0;
        if (w.flags.g?.probe && (w.flags.g.probe.d ?? 99) <= 13) break;
      }
    }

    if (st.gabe) {
      if (st.gabe.gold) p.gold += st.gabe.gold;
      if (st.gabe.goods) for (const [g, m] of Object.entries(st.gabe.goods)) w.give(game.me, g, m);
      if (st.gabe.truppen) {
        const [bx, bz] = st.gabe.bei || [p.sx, p.sz + 8], ids = [];
        let k = 0;
        for (const [u, m] of Object.entries(st.gabe.truppen)) {
          for (let i = 0; i < m; i++) {
            ids.push(w.addSoldier(u, game.me, bx + (k % 4 - 1.5) * 0.85, bz + ((k / 4) | 0) * 0.85).id);
            k++;
          }
        }
        if (ids.length) game.select?.(ids);
      }
      if (st.gabe.selectLord && p.lordId && w.unit(p.lordId)?.hp > 0) game.select?.([p.lordId]);
    }

    game.paused = false;
    const kam = st.kamera || { x: p.sx, z: p.sz, dist: 42 };
    if (game.stage?.rig && Number.isFinite(kam.x) && Number.isFinite(kam.z)) {
      game.stage.rig.goto(kam.x, kam.z, { dist: kam.dist ?? 40, yaw: kam.yaw ?? null, tilt: kam.tilt, secs: 0 });
      game.stage.rig.update(0.016);
    }
  } finally {
    game.settings.szenen = warSzenen || 'immer';
    if (game.stage) game.stage.quick = false;
  }
}

export class Abnahme {
  constructor(game, deps = {}) {
    this.game = game;
    this.deps = deps;
    this.aktiv = !!ABNAHME.aktiv;
    this.stationen = ABNAHME.stationen || [];
    this.idx = 0;
    this.offen = false;
    this.zeigtZettel = true;
    this.zeigtSandbox = false;
    this.minimiert = false;
    this.pos = null;
    this.geprueft = new Set();
    this.el = null;
    if (typeof document !== 'undefined') this.baue();
    game.on?.('quit', () => this.schliesse());
  }

  get aktuell() { return this.stationen[this.idx] || null; }

  kontext() {
    if (!this.offen || !this.aktuell) return null;
    return {
      release: ABNAHME.titel,
      station: this.aktuell.id,
      nr: this.idx + 1,
      gesamt: this.stationen.length,
      titel: this.aktuell.titel,
    };
  }

  baue() {
    this.wahl = el('select', { class: 'ab-wahl', 'aria-label': 'Abnahme-Station wählen', onchange: () => this.gehe(+this.wahl.value) },
      ...this.stationen.map((s, i) => el('option', { value: i, text: `${i + 1}/${this.stationen.length} · ${s.bereich}: ${s.titel}` })));
    this.btnZettel = el('button', { type: 'button', class: 'knopf klein', text: 'Prüfzettel', 'aria-pressed': 'true', onclick: () => { this.zeigtZettel = !this.zeigtZettel; this.aktualisiere(); } });
    this.btnSandbox = el('button', { type: 'button', class: 'knopf klein', text: 'Sandbox', 'aria-pressed': 'false', onclick: () => { this.zeigtSandbox = !this.zeigtSandbox; this.aktualisiere(); } });
    this.btnOk = el('button', { type: 'button', class: 'knopf klein ab-geprueft', text: '✓ Passt', 'aria-pressed': 'false', onclick: () => this.haken() });
    this.schild = el('span', { class: 'ab-schild', text: '⋮⋮ Abnahme', title: 'Leiste verschieben (Doppelklick setzt zurück)' });
    this.miniZaehler = el('span', { class: 'ab-mini-nr', hidden: true });
    this.miniText = el('span');
    this.btnMini = el('button', { type: 'button', class: 'knopf klein ab-mini-btn', onclick: () => { this.minimiert = !this.minimiert; this.aktualisiere(); } }, this.miniText, this.miniZaehler);
    this.leiste = el('div', { class: 'ab-leiste leiste', onkeydown: e => { if (e.code === 'Space') e.stopPropagation(); } },
      this.schild,
      el('button', { type: 'button', class: 'knopf klein', text: '←', title: 'Vorige Station (Alt+←)', onclick: () => this.gehe(this.idx - 1) }),
      this.wahl,
      el('button', { type: 'button', class: 'knopf klein', text: '→', title: 'Nächste Station (Alt+→)', onclick: () => this.gehe(this.idx + 1) }),
      this.btnZettel,
      this.btnSandbox,
      this.btnOk,
      el('button', { type: 'button', class: 'knopf haupt klein', text: '✎ Feedback', title: 'Bauhütte öffnen (Enter)', onclick: () => window.bauhuette?.auf?.() }),
      this.btnMini,
      el('button', { type: 'button', class: 'knopf still klein', text: '✕', title: 'Abnahme beenden', 'aria-label': 'Abnahme beenden', onclick: () => this.schliesse() }),
    );
    this.zBereich = el('span', { class: 'ab-bereich' });
    this.zStand = el('span', { class: 'leise', text: ABNAHME.stand || '' });
    this.zWas = el('span');
    this.zWorauf = el('span');
    this.btnSzene = el('button', { type: 'button', class: 'knopf klein', text: 'Szene zeigen', onclick: () => this.szene() });
    this.btnKamera = el('button', { type: 'button', class: 'knopf klein', text: 'Kamera zum Ort', onclick: () => this.kameraZumOrt() });
    this.zettel = el('section', { class: 'ab-zettel pergament', 'aria-label': 'Prüfzettel' },
      el('div', { class: 'ab-zettel-kopf' }, this.zBereich, this.zStand),
      el('p', {}, el('b', { text: 'Was ist neu: ' }), this.zWas),
      el('p', {}, el('b', { text: 'Worauf achten: ' }), this.zWorauf),
      el('div', { class: 'ab-zettel-taten' }, this.btnKamera, this.btnSzene),
    );
    this.werkzeuge = el('div', { class: 'ab-werkzeuge leiste', hidden: true },
      el('button', { type: 'button', class: 'knopf klein', text: '+ Gold & Waren', onclick: () => this.allesGeben() }),
      el('button', { type: 'button', class: 'knopf klein', text: '+ Eigener Trupp', onclick: () => this.trupp(0) }),
      el('button', { type: 'button', class: 'knopf klein', text: '+ Feindprobe', onclick: () => this.trupp(1) }),
      el('button', { type: 'button', class: 'knopf klein', text: '+30 s vorspulen', onclick: () => this.spulen(300) }),
      el('button', { type: 'button', class: 'knopf klein', text: 'Figuren & Animationen', onclick: () => this.fechtboden() }),
      el('button', { type: 'button', class: 'knopf klein', text: 'Station neu laden', onclick: () => this.gehe(this.idx) }),
    );
    this.el = el('aside', { class: 'abnahme', hidden: true, 'aria-label': 'Release-Abnahme' }, this.leiste, this.zettel, this.werkzeuge);
    this.bindeZiehen();
    document.body.append(this.el);
    addEventListener('keydown', e => this.taste(e), true);
  }

  // Der Öffnen-Knopf bleibt oben rechts. Nur die ausgeklappte Leiste folgt dem Griff.
  positioniere() {
    const stil = this.el.style;
    if (this.minimiert || !this.pos) {
      stil.left = stil.top = stil.right = stil.justifyItems = '';
      return;
    }
    const r = this.el.getBoundingClientRect();
    stil.left = Math.max(8, Math.min(this.pos.x, innerWidth - r.width - 8)) + 'px';
    stil.top = Math.max(8, Math.min(this.pos.y, innerHeight - r.height - 8)) + 'px';
    stil.right = 'auto';
    stil.justifyItems = 'start';
  }

  bindeZiehen() {
    let drag = null;
    this.leiste.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target !== this.schild) return;
      const r = this.el.getBoundingClientRect();
      drag = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top };
      this.el.classList.add('ab-zieht');
      this.leiste.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    this.leiste.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      this.pos = { x: e.clientX - drag.ox, y: e.clientY - drag.oy };
      this.positioniere();
    });
    const ende = e => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      this.el.classList.remove('ab-zieht');
      this.leiste.releasePointerCapture?.(e.pointerId);
    };
    this.leiste.addEventListener('pointerup', ende);
    this.leiste.addEventListener('pointercancel', ende);
    this.schild.addEventListener('dblclick', () => {
      this.pos = null;
      this.positioniere();
    });
    addEventListener('resize', () => { if (this.offen && this.pos) this.positioniere(); });
  }

  taste(e) {
    if (!this.offen || e.repeat || window.bauhuette?.offen) return;
    if (document.activeElement?.matches?.('input, textarea, select')) return;
    if (e.altKey && e.code === 'ArrowLeft') { e.preventDefault(); this.gehe(this.idx - 1); }
    if (e.altKey && e.code === 'ArrowRight') { e.preventDefault(); this.gehe(this.idx + 1); }
  }

  async starte(id) {
    if (!this.stationen.length) return;
    const n = id ? this.stationen.findIndex(s => s.id === id) : 0;
    this.offen = true;
    this.minimiert = false;
    if (this.el) this.el.hidden = false;
    await this.gehe(n >= 0 ? n : 0);
  }

  schliesse() {
    this.offen = false;
    if (this.el) this.el.hidden = true;
  }

  async gehe(i) {
    if (!this.stationen.length || this.laedt) return;
    this.idx = ((i % this.stationen.length) + this.stationen.length) % this.stationen.length;
    const st = this.aktuell;
    this.laedt = true;
    this.aktualisiere();
    try { await vorbereiteStation(this.game, st); } finally { this.laedt = false; }
    if (st.vorspulenBis === 'tanzeinladung') {
      const paar = this.game.world?.pl[this.game.me]?.auflauf?.paar, blick = this.deps.hud?.folge;
      if (paar && blick?.folge(paar.ort)) {
        // Seitlich zur Einladung schauen, damit die beiden sich nicht verdecken.
        const k = blick.kam;
        k.rotate(paar.a + Math.sign(paar.a || 1) * 1.37 - k.t.yaw);
        k.t.dist = 4;
      }
    }
    if (st.vorspulenBis === 'einkauf') {
      const w = this.game.world, u = marktkunde(w, w.pl[this.game.me]), blick = this.deps.hud?.folge;
      if (u && blick?.folge(u.id)) {
        const k = blick.kam;
        k.rotate(st.kamera.yaw - k.t.yaw);
        k.t.dist = 4;
      }
    }
    if (st.folge) {
      const b = this.game.world?.blds.find(b => b.pl === this.game.me && b.t === st.folge && b.ws?.length);
      if (b) this.deps.hud?.folge?.folge(b.ws[0]);
    }
    this.aktualisiere();
  }

  aktualisiere() {
    const st = this.aktuell;
    if (!st || !this.el) return;
    this.wahl.value = String(this.idx);
    this.zBereich.textContent = `${st.bereich} · Station ${this.idx + 1} von ${this.stationen.length}`;
    this.zWas.textContent = st.was || '';
    this.zWorauf.textContent = st.worauf || '';
    this.btnZettel.setAttribute('aria-pressed', this.zeigtZettel ? 'true' : 'false');
    this.btnSandbox.setAttribute('aria-pressed', this.zeigtSandbox ? 'true' : 'false');
    this.btnOk.setAttribute('aria-pressed', this.geprueft.has(st.id) ? 'true' : 'false');
    this.el.classList.toggle('ab-mini', this.minimiert);
    this.miniZaehler.hidden = !this.minimiert;
    this.miniZaehler.textContent = `${this.idx + 1}/${this.stationen.length}`;
    this.btnMini.title = this.minimiert ? 'Abnahme öffnen' : 'Abnahme minimieren';
    this.miniText.textContent = this.minimiert ? this.btnMini.title : '−';
    this.btnMini.setAttribute('aria-label', this.btnMini.title);
    this.btnMini.setAttribute('aria-expanded', String(!this.minimiert));
    this.zettel.hidden = this.minimiert || !this.zeigtZettel;
    this.werkzeuge.hidden = this.minimiert || !this.zeigtSandbox;
    this.btnKamera.hidden = !st.kamera || st.art === 'fechtboden';
    this.btnSzene.hidden = !st.szeneId;
    this.positioniere();
  }

  haken() {
    const st = this.aktuell;
    if (!st) return;
    if (this.geprueft.has(st.id)) { this.geprueft.delete(st.id); this.aktualisiere(); return; }
    this.geprueft.add(st.id);
    this.aktualisiere();
    if (this.idx + 1 < this.stationen.length) this.gehe(this.idx + 1);
    else this.game.toast?.('Alle Abnahme-Stationen abgehakt.', 1);
  }

  kameraZumOrt() {
    const st = this.aktuell, r = this.game.stage?.rig, w = this.game.world, p = w?.pl?.[this.game.me];
    const k = st?.kamera || (p ? { x: p.sx, z: p.sz, dist: 42 } : null);
    if (!r || !k) return;
    r.goto(k.x ?? p?.sx ?? 80, k.z ?? p?.sz ?? 80, { dist: k.dist ?? 40, yaw: k.yaw ?? null, tilt: k.tilt, secs: 0.4 });
  }

  szene() {
    const id = this.aktuell?.szeneId;
    if (!id) return;
    if (!window.szenen) { this.game.toast?.('Szenenspieler noch nicht bereit.', 2); return; }
    window.szenen.spiele(id, { immer: true });
  }

  allesGeben() {
    const w = this.game.world, p = w?.pl?.[this.game.me];
    if (!w || !p) return;
    p.gold += 1500;
    p.honour += 310;
    for (const k of WAREN) w.give(this.game.me, k, 150);
    this.game.toast?.('+1500 Gold, +310 Ehre & alle Waren (150)', 1);
  }

  trupp(feind) {
    const w = this.game.world, r = this.game.stage?.rig;
    if (!w) return;
    const p = w.pl[this.game.me], bx = r?.view?.x ?? p?.sx ?? 80, bz = r?.view?.z ?? p?.sz ?? 80;
    const side = feind ? (w.pl.findIndex((q, i) => i !== this.game.me && w.foe(this.game.me, i)) + 1 || -1) - 1 : this.game.me;
    const pl = feind && side < 0 ? -2 : side;
    const ids = [];
    for (let i = 0; i < (feind ? 6 : 12); i++) {
      const kind = feind ? 'maceman' : (i < 6 ? 'swordsman' : 'archer');
      const ox = feind ? (i - 2.5) * 0.9 : (i % 6 - 2.5) * 0.85, oz = feind ? 10 : ((i / 6) | 0) * 0.9;
      ids.push(w.addSoldier(kind, pl, bx + ox, bz + oz).id);
    }
    if (feind) orderUnits(w, { pl, ids, o: 'amove', x: bx, z: bz, quiet: 1 });
    else this.game.select?.(ids);
    this.game.toast?.(feind ? '6 Angreifer im Anmarsch' : '12 Truppen am Kamerablick gewählt', 1);
  }

  spulen(takte = 300) {
    const w = this.game.world;
    if (!w) return;
    for (let i = 0; i < takte && !w.over; i++) { this.game.tick(); w.ev.length = 0; }
    this.game.toast?.(`+${Math.round(takte / 10)} s vorgespult`, 1);
  }

  fechtboden() {
    const w = this.game.world, first = w && this.game.sel.units.map(id => w.unit(id)).find(u => u && UNITS[u.u]);
    const t = first?.u || 'swordsman';
    window.menu?.open('fechtboden', { von: 'start', t, bereich: 'uebung' });
  }
}
