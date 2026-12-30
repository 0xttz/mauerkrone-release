// Menü: alle Bildschirme außerhalb der Partie.
//   const menu = new Menu(root, game);  menu.open('start');
//   open(seite, args)   start · kampagne · frieden · weg · gefecht · bauen · fraktion · laden · speichern · einstellungen · handbuch · wappen · mitwirkende · pause · ladebild (werkstatt kommt aus menu-werkstatt.js)
//                       args je Seite: kampagne/frieden/weg { id } wählt eine Station, handbuch { id } schlägt einen Eintrag auf ('b:mill', 'g:wheat', 'u:archer', 'k:…')
//   back() eine Seite zurück · close() alles zu · isOpen · deckt (true: das Bild dahinter ist ganz verdeckt, die Bühne darf ruhen)
// Das Menü hört selbst auf game: 'loading' (Ladebild), 'start' (zu), 'quit' (auf), 'end' (Fortschritt), 'settings' (Größe).
import { h, ruhig, spring, fass, griffe, halte, kl } from './menu-kit.js';
import { grund, wand, pergament } from './menu-malen.js';
import { fortschritt } from './menu-stand.js';
import { start, pause } from './menu-start.js';
import { ladebild } from './menu-lade.js';
import { kampagne } from './menu-kampagne.js';
import { preussen } from './menu-preussen.js';
import { gefecht, bauen } from './menu-gefecht.js';
import { fraktion } from './menu-fraktion.js';
import { belagerung } from './menu-belagerung.js';
import { frieden } from './menu-frieden.js';
import { weg } from './menu-weg.js';
import { laden, speichern } from './menu-staende.js';
import { einstellungen } from './menu-einstellungen.js';
import { handbuch } from './menu-handbuch.js';
import { wappen } from './menu-wappen.js';
import { feldschlacht } from './menu-feldschlacht.js';
import { PREUSSEN_AKTIV } from '../data/campaign.js';
import { mitwirkende } from './menu-mitwirkende.js';

const SEITEN = { start, pause, ladebild, kampagne, preussen, frieden, weg, gefecht, belagerung, bauen, fraktion, laden, speichern, einstellungen, handbuch, wappen, feldschlacht, mitwirkende };
// Eigenes Paket, wird erst beim Öffnen geholt
const SPAETER = { werkstatt: () => import('./menu-werkstatt.js'), fechtboden: () => import('./fechtboden.js'), fehde: () => import('./menu-fehde.js') };
const auch = { main: 'start', menu: 'start', titel: 'start', campaign: 'kampagne', eco: 'frieden', trail: 'weg', skirmish: 'gefecht', sandbox: 'bauen', load: 'laden', save: 'speichern', settings: 'einstellungen', codex: 'handbuch', help: 'handbuch', credits: 'mitwirkende', arms: 'wappen', editor: 'werkstatt', loading: 'ladebild', duell: 'fehde', burgduell: 'fehde' };

export class Menu {
  constructor(root, game) {
    this.root = root; this.game = game; this.weg = []; this.seite = null; this.dialog = null;
    this.el = h('.mm', { hidden: true, tabindex: -1 }); this.wand = h('.mm-wand'); this.ort = h('.mm-ort'); this.oben = h('.mm-oben'); this.el.append(this.wand, this.ort, this.oben); root.append(this.el);
    grund(this.wand, (g, w, H) => wand(g, w, H), { s: 0.75 }); document.fonts?.load?.('600 20px "Grenze Gotisch"').catch?.(() => { }); // die gemalten Karten beschriften sich damit
    this.mass(); addEventListener('resize', () => this.mass());
    this.el.addEventListener('keydown', e => this.taste(e)); addEventListener('keydown', e => { if (this.isOpen && !this.el.contains(e.target)) { this.taste(e); e.stopImmediatePropagation(); } }, true); this.el.addEventListener('keyup', e => e.stopPropagation()); this.el.addEventListener('scroll', e => e.target.classList?.toggle('gerollt', e.target.scrollTop > 4), true);
    this.el.addEventListener('click', e => { const k = e.target.closest('button,.wahl'); if (k && !k.disabled) game.play?.(k.dataset.ton || (k.getAttribute('role') === 'tab' ? 'tab' : 'click')); }); this.el.addEventListener('pointerover', e => { const k = e.target.closest('button'); if (k === this.ueber) return; this.ueber = k; if (k && !k.disabled && e.pointerType === 'mouse') game.play?.('hover'); });
    game.on?.('settings', () => this.mass()); game.on?.('toast', o => { if (this.isOpen && this.seite?.id !== 'ladebild') this.melde(o.txt); else if (this.seite?.id === 'ladebild' && o.lvl > 2) this.nachricht = String(o.txt).replace(/:[^]*$/, '. Vielleicht klappt es beim zweiten Mal.'); }); game.on?.('start', () => this.vorhangAuf()); game.on?.('fehlstart', () => this.zurueckVomLaden(true)); game.on?.('quit', () => this.nachPartie()); game.on?.('end', e => this.ende(e)); game.on?.('loading', o => { if (o) this.laedt(o.p, o.txt, o); else if (this.seite?.id === 'ladebild') this.zurueckVomLaden(); });
  }
  get isOpen() { return !this.el.hidden; }
  get deckt() { return this.isOpen && !!this.seite?.deckt; }

  // Größe: --ui folgt dem Fenster, solange das Menü offen ist; in der Partie und bei der Rast gilt das Maß der Oberfläche (hud.js), damit beim Öffnen nichts springt
  mass() {
    const W = innerWidth, H = innerHeight, s = this.game.settings?.uiScale || 1, offen = this.isOpen && this.seite?.id !== 'pause', f = offen ? Math.min(kl(Math.min(W / 1512, H / 982), 0.78, 2) * s, W / 1360, H / 820) : (this.game.world && this.game.hudUi) || s;
    document.documentElement.style.setProperty('--ui', +f.toFixed(4)); this.el.style.setProperty('--px', +f.toFixed(4)); this.f = f;
  }

  open(name = this.game.world ? 'pause' : 'start', args = {}) {
    name = auch[name] || name; const S = SEITEN[name]; if (!S && SPAETER[name]) { SPAETER[name]().then(x => { SEITEN[name] = x[name] || x.seite; this.open(name, args); }, e => { console.warn(e); this.melde('Diese Tür klemmt. Bitte später noch einmal rütteln.'); }); return this; } if (!S) { console.warn('Menüseite fehlt:', name); return this; } if (!this.isOpen && this.game.world) { this.liefSchon = !this.game.paused; this.game.paused = true; } // die Partie wartet, solange das Menü offen ist
    if (this.seite && !args.ersetzt && this.seite.id !== name && !this.seite.fluechtig) this.weg.push([this.seite.id, this.seite.merkzettel?.() || this.seite.args]); if (name === 'start' || name === 'pause') this.weg.length = 0; this.zeige(name, args, 1); return this;
  }
  back() { if (this.dialog) return this.dialog.zu(null); const z = this.weg.pop(); if (z) this.zeige(z[0], z[1], -1); else if (this.game.world) this.close(); else if (this.seite?.id !== 'start') this.zeige('start', {}, -1); }
  close() { if (!this.isOpen) return; this.game.stimme?.stopReading(); this.dialog?.zu(null); this.weg.length = 0; const s = this.seite; this.seite = null; s?.raus?.(); if (this.liefSchon) { this.liefSchon = false; this.game.paused = false; } const fertig = () => { if (this.seite) return; this.el.hidden = true; this.root.classList.remove('mm-rastet'); this.ort.replaceChildren(); this.mass(); }; if (ruhig()) fertig(); else this.el.animate({ opacity: [1, 0] }, { duration: 160 }).onfinish = fertig; }

  zeige(name, args, dir) {
    this.game.stimme?.stopReading();
    const S = SEITEN[name], war = this.isOpen, alt = this.seite; alt?.raus?.(); this.dialog?.zu(null); this.el.hidden = false; const s = { id: name, args, deckt: S.deckt !== false, fluechtig: S.fluechtig }; this.seite = s; this.mass(); Object.assign(s, S.mache(this, args)); s.el.classList.add('mm-seite'); s.el.dataset.seite = name;
    this.el.classList.toggle('deckt', s.deckt); this.el.dataset.seite = name; this.root.classList.toggle('mm-rastet', name === 'pause'); const vorher = [...this.ort.children]; this.ort.append(s.el); for (const v of vorher) v.inert = true;
    // Beim Laden sofort das ganze Blatt zeigen. Sonst schiebt sich die
    // Holztafel zwischen die geschlossene Seite und die fertige Chronik.
    if (name === 'ladebild') vorher.forEach(v => v.remove());
    else if (ruhig() || !war) { vorher.forEach(v => v.remove()); if (!war && !ruhig()) this.el.animate({ opacity: [0, 1] }, { duration: 200 }); } else { for (const v of vorher) v.animate({ opacity: [1, 0], transform: ['none', `translateX(${-1.5 * dir}rem)`] }, { duration: 120, easing: 'ease-in', fill: 'forwards' }).onfinish = () => v.remove(); s.el.animate({ opacity: [0, 1], transform: [`translateX(${2 * dir}rem)`, 'none'] }, { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
    if (war && name !== 'ladebild') this.game.play?.('page'); const z = s.fokus?.() || s.el.querySelector('[data-erst]') || s.el.querySelector('button'); if (z) z.focus({ preventScroll: true, focusVisible: this.perTaste }); else this.el.focus({ preventScroll: true });
  }

  taste(e) {
    if (e.defaultPrevented) return; const t = e.target, text = t.matches?.('input[type=text],input:not([type]),textarea'), regler = t.matches?.('input[type=range]'); e.stopPropagation(); if (e.metaKey || e.ctrlKey || e.altKey) return; this.perTaste = true;
    if (e.key === 'Escape' || (e.key === 'Backspace' && !text)) { e.preventDefault(); if (this.seite?.zurueck?.()) return; this.back(); return; }
    if (this.seite?.taste?.(e)) { e.preventDefault(); return; }
    if (t.dataset?.rollen !== undefined && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const d = e.key === 'ArrowDown' ? 1 : -1, v = t.scrollTop; t.scrollTop += d * t.clientHeight * 0.4; if (Math.abs(t.scrollTop - v) > 1) { e.preventDefault(); return; } }
    if (e.key.startsWith('Arrow')) { if ((text || regler) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return; e.preventDefault(); if (spring(this.dialog?.el || this.ort.lastElementChild || this.el, e.key)) this.game.play?.('hover'); }
    if (e.key === 'Tab') { const L = halte(this.dialog?.el || this.ort.lastElementChild || this.el), i = L.indexOf(document.activeElement), n = L[(i + (e.shiftKey ? -1 : 1) + L.length) % L.length]; e.preventDefault(); fass(n); }
  }

  // Fenster über der Seite: baue(zu) liefert das Element, zu(wert) schließt es. Ergebnis: wert oder null (Esc, Klick daneben)
  schau(baue) {
    return new Promise(ok => {
      const war = document.activeElement, zu = (w = null) => { if (this.dialog !== d) return; this.dialog = null; if (ruhig()) el.remove(); else { el.inert = true; el.animate({ opacity: [1, 0] }, { duration: 110, fill: 'forwards' }).onfinish = () => el.remove(); } this.ort.inert = false; fass(war); this.game.play?.('close'); ok(w); }, d = { zu };
      const el = d.el = h('.schleier.mm-frage', { onpointerdown: e => { if (e.target === el) zu(); } }); this.dialog = d; const k = baue(zu); k.setAttribute('role', 'dialog'); k.setAttribute('aria-modal', 'true'); el.append(k); this.ort.inert = true; this.oben.append(el); this.game.play?.('open'); if (!ruhig()) { el.animate({ opacity: [0, 1] }, { duration: 120 }); k.animate({ transform: ['translateY(1rem) scale(.985)', 'none'] }, { duration: 170, easing: 'ease-out' }); } const z = el.querySelector('[data-erst]') || griffe(el)[0]; if (z) z.focus({ preventScroll: true, focusVisible: this.perTaste });
    });
  }
  // Rückfrage auf einem Zettel. knoepfe: [[wert oder Funktion, text, art]], Ergebnis: wert oder null
  frage({ titel, text, knoepfe = [[true, 'Ja', 'haupt'], [null, 'Lieber nicht']], inhalt }) {
    return this.schau(zu => h('.pergament.urkunde.mm-zettel', { 'aria-label': titel }, h('h2', titel), text && h('p', text), inhalt, h('.mm-knoepfe', knoepfe.map(([w, t, a], i) => h('button.knopf', { type: 'button', class: a, onclick: () => zu(typeof w === 'function' ? w() : w), 'data-erst': i === 0 && !inhalt }, t)))));
  }

  // Kurze Nachricht auf einem Zettel am unteren Rand
  melde(txt) { const e = grund(h('.mm-melde', { role: 'status' }, txt), (g, w, H) => pergament(g, w, H, { seed: txt.length, rand: 4 }), { rand: 4 }); this.oben.querySelector('.mm-melde')?.remove(); this.oben.append(e); if (!ruhig()) e.animate({ opacity: [0, 1], transform: ['translate(-50%, 1rem)', 'translate(-50%, 0)'] }, { duration: 160, easing: 'ease-out' }); setTimeout(() => e.remove(), 2600 + txt.length * 40); }

  // ---------- Partie beginnen, laden, beenden ----------
  async beginne(setup) { if (!setup.werkprobe) this.zuletzt = setup; await this.mitLadebild({ setup }, () => this.game.start(setup)); }
  async lade(slot, info) { await this.mitLadebild({ info }, () => this.game.load(slot)); }
  async mitLadebild(args, tu) { const war = this.game.world; this.open('ladebild', args); await new Promise(ok => setTimeout(ok, 60)); let ok = false; try { ok = await tu(); } catch { /* der Kern hat es schon gemeldet */ } if (ok !== false) return; if (this.game.world && this.game.world !== war) this.game.quit(); this.zurueckVomLaden(true); } // eine halb aufgebaute Partie wird verworfen
  // Vor dem ersten Ladetakt gehört game.setup noch zur letzten Partie.
  laedt(p, txt, { setup, info } = {}) {
    if (this.seite?.id !== 'ladebild') this.open('ladebild', { setup: info ? null : setup ?? this.game.setup, info });
    this.seite.stand(p, txt);
  }
  // Das Ladebild bleibt stehen, bis die Bühne ihre ersten Bilder gezeichnet hat, sonst ruckelt es beim Aufblenden. Ohne Bühne geht es gleich los.
  vorhangAuf() {
    this.werkprobe = !!this.game.setup?.werkprobe;
    const s = this.seite; if (s?.id !== 'ladebild' || !this.game.stage) return this.close();
    s.deckt = false; let n = 0;
    const zu = () => {
      ab?.(); clearTimeout(uhr);
      if (this.seite !== s) return;
      this.close();
      if (this.werkprobe) this.game.toast('Probespiel ohne Spielstand. Zurück zum Entwurf über Esc und „Zur Werkstatt“.', 1);
    }, uhr = setTimeout(zu, 3000), ab = this.game.on('frame', () => { if (++n > 3) zu(); });
  }
  zurueckVomLaden(sicher) { if (this.seite?.id === 'ladebild' && (sicher || !this.game.world)) this.back(); if (this.nachricht) { this.melde(this.nachricht); this.nachricht = null; } }
  ende(e) { const s = this.game.setup; if (s?.ref && e.win) fortschritt.geschafft(s, this.game); this.letztes = s ? { kind: s.rueckkehr || (s.mission?.id === 'field' ? 'feldschlacht' : s.kind), ref: s.ref, win: e.win } : null; }
  nachPartie() {
    const l = this.letztes; this.letztes = null; this.weg.length = 0;
    if (this.werkprobe) {
      this.werkprobe = false;
      this.weg.push(['start', { wo: 'werkstatt' }]);
      this.open('werkstatt', { ersetzt: true });
      return;
    }
    const z = l && { marienburg: 'preussen', campaign: 'kampagne', tutorial: 'kampagne', eco: 'frieden', trail: 'weg', skirmish: 'gefecht', feldschlacht: 'feldschlacht', sturm: 'belagerung', fehde: 'fehde' }[l.kind]; if (z && !(z === 'preussen' && !PREUSSEN_AKTIV) && SEITEN[z]) { this.weg.push(['start', { wo: z }]); this.zeige(z, { nach: l }, 1); } else this.open('start'); }
}
