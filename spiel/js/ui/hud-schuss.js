// Bartenstein, erster Akt. Die Freigabe kommt vom Spiel, das Zeichen von Ruprecht
// erst bei acht Schritt. Der Brotkorb ist auch auf diese Entfernung kein Angriff.
import { h, txt, cls, att, zeig } from './hud-core.js';
import { SPEEDS } from '../data/balance.js';
import { BURG2, TOR2, VOR2 } from '../data/preussen/karten-kap2.js';
import { G, tafel as glockentafel } from '../sim/preussen-glocke.js';

// Beide Trupps biegen zum Westtor ab. Einmal den ganzen Anmarsch bis zum
// Zaun in Blickrichtung einpassen, unabhängig von der Reihenfolge der Leute.
// Der Sammelplatz gehört dazu: Wer früh hinsieht, hat dort noch keinen stehen.
function anmarsch(game, w, probe) {
  const leute = probe.ids.map(id => w.unit(id)).filter(u => u && !u.rm && u.hp > 0);
  if (!leute.length) return;
  const punkte = [...leute, { x: VOR2[0], z: VOR2[1] }, { x: BURG2.x0, z: BURG2.z0 }, { x: BURG2.x0, z: TOR2[1] }];
  const s = Math.sin(game.view.yaw), c = Math.cos(game.view.yaw);
  const quer = punkte.map(p => p.x * c - p.z * s), tief = punkte.map(p => p.x * s + p.z * c);
  const links = Math.min(...quer), rechts = Math.max(...quer), nah = Math.min(...tief), fern = Math.max(...tief);
  // Mehr Tiefe für den Weg aus Norden, mehr Breite beim Vorstoß aus Westen.
  const format = game.stage?.camera?.aspect || 16 / 9;
  const dist = Math.max(42, (fern - nah) * 2.25 + 2, (rechts - links + 4) * 3.2 / format);
  // Die nahe Seite erscheint perspektivisch größer. Links Platz für die Tafel lassen.
  const mitte = (links + rechts) / 2 + dist * .05, blick = nah + (fern - nah) * .31;
  game.focus(mitte * c + blick * s, blick * c - mitte * s, { dist });
}

function phase(g) {
  const q = g.probe;
  if (!q) return 'warten';
  if (g.los) return q.flucht ? 'flucht' : 'schuss';
  if (q.brot) return q.heim ? 'abzug' : 'korb';
  return q.mauer ? 'zaun' : 'trupp';
}

export class Schusszeichen {
  constructor(tafel) {
    this.tafel = tafel;
    const { H } = tafel, { game } = H;
    const aktiv = () => this.probe && H.w?.flags.g?.probe === this.probe && H.w.flags.g.akt === 1 && !game.szene && !game.busy && !H.w.over;
    this.name = h('span');
    this.hilfe = h('small');
    // Ein gehaltener Zeiger gehört zum Besuch beim Drücken. Tastaturklicks
    // haben kein pointerdown und bleiben auch unmittelbar nach dem Laden möglich.
    let gedrueckt;
    this.knopf = h('button.knopf.klein.kt-schuss', { ui: 'chapter:jetzt', click: e => {
      if (e?.detail && gedrueckt !== this.probe) return;
      if (aktiv() && !this.knopf.disabled) game.cmd({ t: 'pr', was: 'jetzt' });
    } }, this.name, this.hilfe);
    this.knopf.addEventListener('pointerdown', () => { gedrueckt = this.probe; });
    // Im festen Kopf bleiben Ziel und Trefferfläche auch beim Scrollen beisammen.
    tafel.kopf.append(tafel.knoepfe);
    tafel.knoepfe.replaceChildren(this.knopf);
    // Auch „Zeigen“ darf beim nächsten Schritt nicht unter dem Zeiger verschwinden.
    this.hinsehen = h('button.kt-o', { click: () => {
      if (!aktiv()) return;
      if (!this.probe.brot && !H.w.flags.g.los) return anmarsch(game, H.w, this.probe);
      const [ort] = glockentafel(H.w).orte;
      if (ort) game.focus(ort.x, ort.z);
    } });
    tafel.el.append(this.hinsehen);
  }

  weg() {
    this.hinsehen.remove();
    this.tafel.knoepfe.replaceChildren();
    this.tafel.el.append(this.tafel.knoepfe);
  }

  // Nach dem letzten Welttakt des Bildes lesen, auch wenn 4× mehrere Takte bündelt.
  bild() {
    const { H } = this.tafel, w = H.w;
    if (!H.an || H.game.szene || !w || w.flags.pr !== 'glocke') return;
    const g = w.flags.g, q = g.probe;
    const neu = q && (q.d !== this.d || phase(g) !== this.phase || H.game.speed !== this.tempo || !!w.over !== this.ende);
    if (g.akt !== 1 || q !== this.probe || neu) this.tafel.inhalt();
  }

  zeige(T) {
    const { game, w } = this.tafel.H, g = w.flags.g, q = g.probe;
    // Nach einem verpassten Schuss kann der Korb schon fünf Takte später
    // kommen. „Trotzdem schießen“ braucht einen eigenen Platz unter den Zahlen.
    if (!!q?.brot !== !!this.probe?.brot) {
      const { el, kopf, knoepfe } = this.tafel;
      if (q?.brot) el.append(knoepfe, this.hinsehen);
      else kopf.append(knoepfe);
    }
    this.probe = q;
    const ort = T.orte.shift();
    zeig(this.hinsehen, !!ort);
    if (ort) txt(this.hinsehen, `Zeigen: ${ort.n}`);
    this.d = q?.d;
    this.phase = phase(g);
    this.ende = !!w.over;
    this.tempo = game.speed;
    const [k] = T.knoepfe, [entfernung] = T.zeilen, tempo = SPEEDS[this.tempo];
    // Die Entfernung trägt das Acht-Schritt-Zeichen der Kapiteltafel.
    // Nur ein anrückender Trupp kann daraus ein Schusszeichen machen.
    const bereit = q && !q.brot && !g.los && !w.over && entfernung[2] === 'gut';
    if (q && !bereit) entfernung[2] = '';
    // Was zu tun ist (naechstes, wie), sagt die Mission. Hier stehen nur Name und Folge des Knopfs
    let name = 'Schießen', hilfe = k.why;
    if (q && g.los) {
      // Der Befehl gilt schon vor der Flucht. „Sie laufen schon“ wäre hier zu früh.
      name = 'Befehl erteilt';
      hilfe = T.satz;
      T.satz = '';
    } else if (q?.brot) {
      name = 'Trotzdem schießen';
      hilfe = 'Nachts kommt eine Streife mehr.';
    } else if (q) {
      name = bereit ? k.n : 'Früh schießen';
      hilfe = bereit ? 'Alle aufstehen und schießen!' : q.d > G.sechzehn ? 'Ihr könntet sie nur verjagen.' : 'Ihr gebt euch zu erkennen.';
      if (tempo > 1) T.satz = `${tempo}× Tempo · P pausiert die Partie.`;
    }
    if (tempo === 0 && q) T.satz = 'Pause · Mit P weiter.';
    txt(this.name, name);
    txt(this.hilfe, hilfe);
    att(this.knopf, 'disabled', !!k.why || this.ende);
    cls(this.knopf, 'haupt', bereit);
  }
}
