// Historische militärische Schlachtkarte als aufklappbares Overlay für Feldschlachten.
// Stil: dunkler Chronik-Rahmen mit Gold-/Messinglinie und handkolorierter Pergamentkarte.
// Erlaubt Fähnlein-Verschieben per Drag & Drop, Aufstellungs-Skizzen und Schanzwerk-Planung
// mit sichtbar eingezeichneter feindlicher Reichweite für die eigenen Baumeister.
import { h, txt, cls, zeig, att, I, kbd } from './hud-core.js';
import { drawMap } from './mapimg.js';
import { bildrand } from './feder.js';
import { teamHex } from '../data/teams.js';
import { FIELD_MAPS } from '../data/field-maps.js';
import { PIONIER_WERKE, PIONIER_IDS, PIONIER_BUDGET } from '../data/field-pionier.js';
import { feindGefahrZonen, feindGefahrBeiWerk, lebendeBaumeister } from '../sim/field-pionier.js';

const { hypot, sin, cos, atan2, min, max, round, PI } = Math;

const AUFSTELLUNGEN = [
  ['linie', 'Linie', 'Geschlossene Front über das Feld'],
  ['reserve', 'Tiefe Reserve', 'Schweres zweites Treffen hinter der Mitte'],
  ['fluegel', 'Flügel breit', 'Reiterei und Plänkler weit außen'],
  ['schuetzen', 'Schützen vor', 'Fernkämpfer rücken zum ersten Schuss vor'],
  ['wald', 'In den Wald', 'Deckung suchen und Hinterhalt stellen'],
  ['kamm', 'Anhöhe', 'Spieße und Schützen auf den Höhenkamm'],
];
const KAMM_KARTEN = new Set(['plain', 'pass', 'ridge', 'clearing']);

const WERK_BILD = {
  spitzpfaehle: 'b:palisade',
  erdgraben: 'dig',
  pechspur: 'b:pitchline',
  schirmwand: 'mantlet',
  abbau: 'trash',
};

const WERK_FALLBACK = {
  spitzpfaehle: { n: 'Spitzpfähle', kosten: 2, laenge: 7, d: 'Hält Reitersturm auf' },
  erdgraben: { n: 'Flacher Graben', kosten: 2, laenge: 7, d: 'Bremst & deckt dahinter' },
  pechspur: { n: 'Pechspur', kosten: 2, laenge: 7, d: 'Entzündbar im Gefecht' },
  schirmwand: { n: 'Schirmwände', kosten: 2, laenge: 5, d: 'Schutz vor Beschuss' },
  abbau: { n: 'Abbauen', kosten: 0, laenge: 0, d: 'Werk entfernen' },
};

const FALLBACK_IDS = ['spitzpfaehle', 'erdgraben', 'pechspur', 'schirmwand', 'abbau'];

// Kleine gezeichnete Aufstellungs-Miniaturen statt bloßer Textknöpfe
const FORM_SVG = {
  linie: '<rect x="11" y="13" width="12" height="5"/><rect x="25" y="13" width="12" height="5"/><rect x="17" y="21" width="14" height="4" opacity=".68"/><rect x="3" y="15" width="5" height="6" class="cav"/><rect x="40" y="15" width="5" height="6" class="cav"/>',
  reserve: '<rect x="14" y="9" width="20" height="5"/><rect x="16" y="17" width="16" height="4" opacity=".68"/><rect x="14" y="24" width="20" height="5"/><rect x="5" y="16" width="5" height="6" class="cav"/><rect x="38" y="16" width="5" height="6" class="cav"/>',
  fluegel: '<rect x="16" y="14" width="16" height="5"/><rect x="17" y="22" width="14" height="4" opacity=".68"/><rect x="2" y="9" width="6" height="7" class="cav"/><rect x="40" y="9" width="6" height="7" class="cav"/>',
  schuetzen: '<rect x="14" y="10" width="20" height="4" opacity=".82"/><rect x="13" y="17" width="22" height="5"/><rect x="4" y="17" width="5" height="6" class="cav"/><rect x="39" y="17" width="5" height="6" class="cav"/>',
  wald: '<circle cx="9" cy="18" r="7" class="wood"/><circle cx="39" cy="18" r="7" class="wood"/><rect x="5" y="15" width="8" height="5"/><rect x="35" y="15" width="8" height="5"/>',
  kamm: '<path d="M4 17 Q24 6 44 17" class="crest"/><rect x="13" y="12" width="10" height="5"/><rect x="25" y="12" width="10" height="5"/><rect x="15" y="20" width="18" height="4" opacity=".78"/>',
};

function formIcon(id) {
  const wrap = h('span.sk-form-svg');
  wrap.innerHTML = `<svg viewBox="0 0 48 34" aria-hidden="true">${FORM_SVG[id] || FORM_SVG.linie}</svg>`;
  return wrap;
}

function drawCompass(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(238,225,194,.86)';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3b2818';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Nordspitze
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.82);
  ctx.lineTo(r * 0.24, 0);
  ctx.lineTo(0, -r * 0.16);
  ctx.closePath();
  ctx.fillStyle = '#8b291d';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.82);
  ctx.lineTo(-r * 0.24, 0);
  ctx.lineTo(0, -r * 0.16);
  ctx.closePath();
  ctx.fillStyle = '#c9a15a';
  ctx.fill();

  // Südspitze
  ctx.beginPath();
  ctx.moveTo(0, r * 0.78);
  ctx.lineTo(r * 0.2, 0);
  ctx.lineTo(0, r * 0.14);
  ctx.lineTo(-r * 0.2, 0);
  ctx.closePath();
  ctx.fillStyle = '#4a3522';
  ctx.fill();

  ctx.font = `700 ${Math.max(10, Math.round(r * 0.48))}px "Hoefler Text", Georgia, serif`;
  ctx.fillStyle = '#2c1d12';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('N', 0, -r * 0.92);
  ctx.restore();
}

function drawPlaceBanner(ctx, px, py, text) {
  ctx.save();
  ctx.font = '600 12px "Grenze Gotisch", "Hoefler Text", Georgia, serif';
  const tw = ctx.measureText(text).width + 14;
  const bh = 18;
  ctx.fillStyle = 'rgba(241,231,206,.92)';
  ctx.strokeStyle = 'rgba(56,36,20,.82)';
  ctx.lineWidth = 1;
  ctx.fillRect(px - tw / 2, py - bh / 2, tw, bh);
  ctx.strokeRect(px - tw / 2, py - bh / 2, tw, bh);
  ctx.fillStyle = '#2b1c12';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px, py + 0.5);
  ctx.restore();
}

function drawUnitBlock(ctx, x, y, yaw, bw, bh, color, gattung, nr, opts = {}) {
  ctx.save();
  ctx.translate(x, y);
  // In der Welt ist vorn (sin(yaw), cos(yaw)); auf der Karte ist y nach unten = +z, also drehen um -yaw + PI
  ctx.rotate(PI - yaw);
  if (opts.ghost) ctx.globalAlpha = 0.7;

  ctx.fillStyle = color;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);

  // Kräftige Federkontur + helle Frontkante (oben im lokalen Block = Blickrichtung!)
  ctx.strokeStyle = opts.selected ? '#ffe082' : '#23170e';
  ctx.lineWidth = opts.selected ? 2.4 : 1.45;
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
  ctx.fillStyle = opts.enemy ? '#f4c7b0' : '#f7e5b6';
  ctx.fillRect(-bw / 2, -bh / 2, bw, Math.max(2.5, bh * 0.24));

  // Gattungs-Signatur (historische Truppenzeichen)
  ctx.strokeStyle = 'rgba(255,248,230,.9)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  if (gattung === 'reiter') {
    ctx.moveTo(-bw * 0.42, bh * 0.36);
    ctx.lineTo(bw * 0.42, -bh * 0.36);
  } else if (gattung === 'schuetzen') {
    ctx.moveTo(-bw * 0.34, bh * 0.26);
    ctx.lineTo(0, -bh * 0.22);
    ctx.lineTo(bw * 0.34, bh * 0.26);
  } else {
    ctx.moveTo(-bw * 0.38, -bh * 0.3);
    ctx.lineTo(bw * 0.38, bh * 0.3);
    ctx.moveTo(bw * 0.38, -bh * 0.3);
    ctx.lineTo(-bw * 0.38, bh * 0.3);
  }
  ctx.stroke();

  if (nr && !opts.ghost) {
    ctx.rotate(-(PI - yaw));
    ctx.font = '700 10px "Hoefler Text", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1e140c';
    ctx.fillRect(-8, bh * 0.52, 16, 11);
    ctx.fillStyle = '#f8ecd2';
    ctx.fillText(String(nr), 0, bh * 0.52 + 5.8);
  }
  ctx.restore();
}

export class Schlachtkarte {
  constructor(owner) {
    this.owner = owner;
    this.hud = owner.hud;
    this.offen = false;
    this.dragVb = null;
    this.dragPos = null;
    this.dragYaw = PI;
    this.dragBuild = null;
    this.hoverPos = null;
    this.warnText = '';
    this.baseCanvas = document.createElement('canvas');
    this.baseKey = '';
    this.dangerCanvas = document.createElement('canvas');
    this.mapSize = 680;

    // Kopf
    this.titel = h('h2.sk-titel', 'Schlachtkarte & Aufmarsch');
    this.sub = h('span.sk-sub', '');
    this.closeBtn = h('button.sk-close.knopf.klein', {
      ui: 'sk:zu',
      click: () => this.schliesse(),
      tip: () => [h('strong', 'Schlachtkarte schließen'), h('p', 'Kehrt zur Feldansicht zurück (Tab oder Esc).')],
    }, 'Aufs Feld', kbd('Tab'));

    // Linke Spalte: Aufstellungs-Variationen mit gezeichneten Skizzen
    this.formKnöpfe = new Map();
    const formList = h('.sk-form-list', { role: 'group', 'aria-label': 'Schlachtordnung' },
      AUFSTELLUNGEN.map(([id, label, hint]) => {
        const b = h('button.sk-form-card', {
          ui: 'fv-form:' + id,
          click: () => {
            this.owner.sende({ t: 'pionier', pl: this.hud.me, o: 'form', form: id });
            this.render();
          },
          tip: () => [h('strong', label), h('p', hint)],
        },
          formIcon(id),
          h('span.sk-form-text', h('b', label), h('small', hint)),
        );
        this.formKnöpfe.set(id, b);
        return b;
      }),
    );
    this.legEigenDot = h('i.sk-dot.eigen');
    this.legFeindDot = h('i.sk-dot.feind');
    this.formCol = h('aside.sk-col.sk-links',
      h('h3.sk-h', 'Schlachtordnung'),
      h('p.sk-lead', 'Wähle eine Grundordnung oder schiebe einzelne Fähnlein direkt auf der Karte.'),
      formList,
      h('.sk-legende',
        h('div.sk-leg-row', this.legEigenDot, 'Eigene Fähnlein (ziehbar)'),
        h('div.sk-leg-row', this.legFeindDot, 'Gegner (sichtbar)'),
        h('div.sk-leg-row', h('i.sk-dot.gefahr'), 'Feind-Reichweite (Bauverbot)'),
        h('div.sk-leg-row', h('i.sk-dot.bm'), 'Deine Baumeister'),
      ),
    );

    // Mitte: Handkolorierte interaktive Militärkarte
    this.canvas = h('canvas.sk-canvas', { width: 680, height: 680, 'aria-label': 'Historische Schlachtkarte' });
    this.ctx = this.canvas.getContext('2d');
    this.hintEl = h('p.sk-map-hint', 'Ziehe ein eigenes Fähnlein an seinen Platz. Mit Umschalt + Ziehen bestimmst du die Blickrichtung.');
    this.mapWrap = h('.sk-map-wrap', this.canvas, this.hintEl);

    // Rechte Spalte: Baumeister & Schanzwerk
    this.punkteEl = h('b.sk-punkte.zahl', '6 / 6');
    this.bmStatus = h('p.sk-bm-status', '4 Baumeister bereit');
    const ids = Array.isArray(PIONIER_IDS) && PIONIER_IDS.length
      ? [...PIONIER_IDS, ...(PIONIER_IDS.includes('abbau') ? [] : ['abbau'])]
      : FALLBACK_IDS;
    this.werkKnöpfe = new Map();
    const werkList = h('.sk-werk-list', { role: 'group', 'aria-label': 'Schanzwerk' });
    for (const id of ids) {
      const def = PIONIER_WERKE?.[id] || WERK_FALLBACK[id] || { n: id, kosten: 2, d: '' };
      const kosten = def.kosten ?? WERK_FALLBACK[id]?.kosten ?? 2;
      const b = h('button.sk-werk-card', {
        ui: 'pionier:' + id,
        click: () => {
          this.owner.waehleWerk(id);
          this.render();
        },
      },
        I(WERK_BILD[id] || 'build', 18),
        h('span.sk-werk-text', h('b', def.n || id), h('small', def.d || '')),
        kosten > 0 && h('em.fv-kosten.zahl', String(kosten)),
      );
      this.werkKnöpfe.set(id, { b, kosten });
      werkList.append(b);
    }

    this.hornBtn = h('button.sk-horn.knopf.haupt', {
      ui: 'fv-horn',
      click: () => {
        this.schliesse();
        this.owner.starteSchlacht();
      },
    }, I('o:attack', 18), h('span', 'Horn blasen — Schlacht eröffnen'));

    this.zuendBtn = h('button.sk-horn.knopf.gefahr', {
      hidden: true,
      ui: 'fv-zuenden',
      click: () => {
        this.owner.sende({ t: 'pionier', pl: this.hud.me, o: 'zuend' });
        this.render();
      },
    }, I('fire', 18), h('span', 'Pechspur entzünden'));

    this.werkCol = h('aside.sk-col.sk-rechts',
      h('.sk-h-row', h('h3.sk-h', 'Baumeister & Schanzwerk'), h('span.sk-pkt-pill', h('small', 'Pkt.'), this.punkteEl)),
      this.bmStatus,
      werkList,
      h('.sk-actions', this.hornBtn, this.zuendBtn),
    );

    this.el = h('.sk-backdrop', { hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Schlachtkarte' },
      h('.sk-sheet',
        h('header.sk-head', h('.sk-head-l', this.titel, this.sub), this.closeBtn),
        h('.sk-body', this.formCol, this.mapWrap, this.werkCol),
      ),
    );

    this.bindEvents();
    this.hud.el.append(this.el);
  }

  get w() { return this.hud.w; }
  get game() { return this.hud.game; }

  oeffne() {
    if (!this.w?.mission) return;
    this.offen = true;
    zeig(this.el, true);
    this.hud.el.classList.add('sk-offen');
    this.render();
    this.hud.lehre?.tick();
  }

  schliesse() {
    if (!this.offen) return;
    this.offen = false;
    this.dragVb = null;
    this.dragBuild = null;
    zeig(this.el, false);
    this.hud.el.classList.remove('sk-offen');
    this.hud.lehre?.tick();
  }

  um() {
    if (this.offen) this.schliesse();
    else this.oeffne();
  }

  toWorld(ev) {
    const r = this.canvas.getBoundingClientRect();
    const N = this.w?.N || 144;
    const x = max(2, min(N - 2, ((ev.clientX - r.left) / max(1, r.width)) * N));
    const z = max(2, min(N - 2, ((ev.clientY - r.top) / max(1, r.height)) * N));
    return [x, z];
  }

  pickOwnVb(x, z) {
    const me = this.hud.me;
    let best = null;
    let bd = 6.5;
    for (const v of this.w?.vb || []) {
      if (v.pl !== me || v.n <= 0 || v.ph === 'flieht') continue;
      const d = hypot(v.mx - x, v.mz - z);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  bindEvents() {
    this.el.addEventListener('pointerdown', ev => {
      if (ev.target === this.el) this.schliesse();
    });

    this.canvas.addEventListener('pointerdown', ev => {
      if (!this.w || (ev.button !== 0 && ev.button !== 2)) return;
      ev.preventDefault();
      const [x, z] = this.toWorld(ev);
      const werk = this.game?.pionierWerk;

      if (ev.button === 2) {
        if (werk) {
          this.game.pionierWerk = null;
          this.owner.tick();
        }
        this.dragBuild = null;
        this.dragVb = null;
        this.render();
        return;
      }

      if (werk === 'abbau') {
        const werke = this.w.mission?.vorbereitung?.werke || [];
        let best = null;
        let bd = 8;
        for (const wk of werke) {
          if (wk.pl !== this.hud.me) continue;
          const mx = (wk.x + (wk.x2 ?? wk.x)) * 0.5;
          const mz = (wk.z + (wk.z2 ?? wk.z)) * 0.5;
          const d = hypot(mx - x, mz - z);
          if (d < bd) { bd = d; best = wk; }
        }
        if (best) this.owner.sende({ t: 'pionier', pl: this.hud.me, o: 'abbau', id: best.id });
        else this.game?.toast?.('Kein eigenes Schanzwerk nahebei.', 1);
        this.render();
        return;
      }

      if (werk) {
        this.dragBuild = { art: werk, ax: x, az: z, bx: x, bz: z };
        this.canvas.setPointerCapture(ev.pointerId);
        this.render();
        return;
      }

      const vb = this.pickOwnVb(x, z);
      if (vb) {
        this.dragVb = vb.id;
        this.dragPos = [x, z];
        this.dragYaw = vb.yaw ?? PI;
        this.canvas.setPointerCapture(ev.pointerId);
        this.render();
      }
    });

    this.canvas.addEventListener('pointermove', ev => {
      if (!this.w) return;
      const [x, z] = this.toWorld(ev);
      this.hoverPos = [x, z];
      if (this.dragBuild) {
        this.dragBuild.bx = x;
        this.dragBuild.bz = z;
        this.render();
      } else if (this.dragVb !== null) {
        if (ev.shiftKey && hypot(x - this.dragPos[0], z - this.dragPos[1]) >= 1.5) {
          this.dragYaw = atan2(x - this.dragPos[0], z - this.dragPos[1]);
        } else {
          this.dragPos = [x, z];
        }
        this.render();
      } else if (this.game?.pionierWerk) {
        this.render();
      }
    });

    this.canvas.addEventListener('pointerup', ev => {
      if (!this.w) return;
      const [x, z] = this.toWorld(ev);
      if (this.dragBuild) {
        const d = this.dragBuild;
        this.dragBuild = null;
        const len = hypot(x - d.ax, z - d.az);
        const cmd = len >= 1.5
          ? { t: 'pionier', pl: this.hud.me, o: 'bau', art: d.art, x: d.ax, z: d.az, x2: x, z2: z }
          : { t: 'pionier', pl: this.hud.me, o: 'bau', art: d.art, x: d.ax, z: d.az, yaw: this.hud.me === 0 ? PI : 0 };
        const res = this.owner.sende(cmd);
        if (res && !res.ok) {
          this.warnText = res.why || res.r || 'Hier können die Baumeister nicht schanzen.';
          this.game?.toast?.(this.warnText, 2);
        } else {
          this.warnText = '';
        }
        this.render();
        return;
      }

      if (this.dragVb !== null) {
        const vid = this.dragVb;
        const pos = this.dragPos || [x, z];
        const yaw = this.dragYaw ?? PI;
        this.dragVb = null;
        this.dragPos = null;
        const aktiv = !!this.w.mission?.vorbereitung?.aktiv;
        const o = aktiv ? 'stell' : 'halten';
        const res = this.owner.sende({ t: 'verband', pl: this.hud.me, o, vb: vid, x: pos[0], z: pos[1], yaw });
        if (res && !res.ok) this.game?.toast?.(res.why || 'Befehl nicht möglich.', 1);
        this.render();
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hoverPos = null;
      if (this.game?.pionierWerk && !this.dragBuild) this.render();
    });
  }

  ensureBaseMap() {
    const w = this.w;
    if (!w) return;
    const sz = this.mapSize;
    const key = `${w.map?.name || ''}|${w.N}|${sz}|${w.flags.wx?.k || ''}`;
    if (this.baseKey === key) return;
    this.baseKey = key;
    this.baseCanvas.width = sz;
    this.baseCanvas.height = sz;
    const bg = this.baseCanvas.getContext('2d');
    try {
      drawMap(bg, w, { size: sz, base: true, schnee: w.flags.wx?.k === 'snow' });
    } catch {
      bg.fillStyle = '#d9c8a3';
      bg.fillRect(0, 0, sz, sz);
    }
    bildrand(bg, sz, sz);
  }

  previewCheck(art, ax, az, bx, bz) {
    const w = this.w;
    const me = this.hud.me;
    const spec = PIONIER_WERKE?.[art] || WERK_FALLBACK[art];
    const len = hypot(bx - ax, bz - az);
    const half = (spec?.laenge || 7) / 2;
    let p1 = [ax, az], p2 = [bx, bz];
    if (len < 1.2) {
      p1 = [ax - half, az];
      p2 = [ax + half, az];
    }
    const mid = [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
    const mz = FIELD_MAPS[w.mission?.battlefield]?.eigenschaften?.linieZ ?? 72;
    const inArea = me === 0 ? p1[1] >= mz - 6 && p2[1] >= mz - 6 : p1[1] <= mz + 6 && p2[1] <= mz + 6;
    const threat = feindGefahrBeiWerk(w, me, [p1, mid, p2]);
    return { p1, p2, ok: inArea && !threat, why: !inArea ? 'Zu weit im feindlichen Raum' : threat ? 'Baumeister in Feind-Reichweite!' : '' };
  }

  render() {
    if (!this.offen || !this.w) return;
    const w = this.w;
    const me = this.hud.me;
    const vorb = w.mission?.vorbereitung;
    const aktiv = !!vorb?.aktiv;
    const werk = this.game?.pionierWerk || null;

    const mapName = w.mission?.karteInfo?.n || w.map?.name || 'Schlachtfeld';
    txt(this.titel, mapName);
    txt(this.sub, aktiv ? 'Vorbereitung — die Zeit ruht' : 'Laufendes Gefecht — Befehle wirken sofort');

    const budget = Array.isArray(vorb?.max) ? (vorb.max[me] ?? 6) : (PIONIER_BUDGET[w.mission?.groesse] ?? 8);
    const punkte = Array.isArray(vorb?.punkte) ? (vorb.punkte[me] ?? budget) : budget;
    txt(this.punkteEl, `${punkte} / ${budget}`);

    const bm = lebendeBaumeister(w, me);
    const bauend = (vorb?.werke || []).filter(wk => wk.pl === me && (wk.prog ?? 1) < 1).length;
    txt(this.bmStatus, bm.length
      ? `${bm.length} Baumeister${bauend ? ` · ${bauend} Werk${bauend > 1 ? 'e' : ''} im Bau` : ' bereit · außerhalb roter Zonen schanzen'}`
      : 'Keine Baumeister mehr einsatzfähig');

    const hatKamm = !!(w.mission?.karteInfo?.hoehe || KAMM_KARTEN.has(w.mission?.battlefield));
    for (const [id, b] of this.formKnöpfe) {
      if (id === 'kamm') zeig(b, hatKamm);
      b.disabled = !aktiv;
    }
    for (const [id, { b, kosten }] of this.werkKnöpfe) {
      const an = werk === id;
      const knapp = kosten > 0 && (punkte < kosten || !bm.length) && !an;
      cls(b, 'an', an);
      att(b, 'aria-pressed', an ? 'true' : 'false');
      b.disabled = knapp;
    }

    zeig(this.hornBtn, aktiv);
    zeig(this.zuendBtn, !aktiv && this.owner.hatUngezuendetePechspur());

    if (werk === 'abbau') txt(this.hintEl, 'Klicke auf ein eigenes Schanzwerk, um es abzubauen.');
    else if (werk) txt(this.hintEl, this.warnText || `Klicke oder ziehe auf die Karte: ${PIONIER_WERKE?.[werk]?.n || werk} (nur außerhalb roter Kreise!).`);
    else txt(this.hintEl, 'Ziehe ein eigenes Fähnlein an seinen Platz. Mit Umschalt + Ziehen bestimmst du den Blick.');

    // ---------- Canvas malen ----------
    this.ensureBaseMap();
    const sz = this.mapSize;
    const N = w.N || 144;
    const s = sz / N;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, sz, sz);
    ctx.drawImage(this.baseCanvas, 0, 0);

    // Leichte Pergament-Tönung für militärischen Kupferstich-Charakter
    ctx.fillStyle = 'rgba(232,216,178,.14)';
    ctx.fillRect(0, 0, sz, sz);

    // Hinterhalt-Zonen
    const bf = FIELD_MAPS[w.mission?.battlefield];
    for (const z of bf?.ambushZones || []) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(z.x * s, z.z * s, z.r * s, 0, PI * 2);
      ctx.fillStyle = 'rgba(63,112,50,.18)';
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(46,84,36,.78)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Feind-Reichweiten (einheitliche, durchscheinende Lavierung ohne dunkle Treppen)
    const ownCol = teamHex(w.pl[me]?.color ?? 0);
    const foePl = w.pl.find(p => p && p.id !== me && w.foe(me, p.id));
    const foeCol = teamHex(foePl?.color ?? 1);
    if (this.legEigenDot) this.legEigenDot.style.background = ownCol;
    if (this.legFeindDot) this.legFeindDot.style.background = foeCol;

    const zonen = feindGefahrZonen(w, me);
    if (zonen.length) {
      if (this.dangerCanvas.width !== sz || this.dangerCanvas.height !== sz) {
        this.dangerCanvas.width = sz;
        this.dangerCanvas.height = sz;
      }
      const dctx = this.dangerCanvas.getContext('2d');
      dctx.clearRect(0, 0, sz, sz);
      dctx.fillStyle = '#9b2218';
      for (const f of zonen) {
        dctx.beginPath();
        dctx.arc(f.x * s, f.z * s, f.r * s, 0, PI * 2);
        dctx.fill();
      }
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.drawImage(this.dangerCanvas, 0, 0);
      ctx.globalAlpha = 0.52;
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#7e1a12';
      ctx.lineWidth = 1.2;
      for (const f of zonen) {
        if (!f.rng && !f.mount) continue;
        ctx.beginPath();
        ctx.arc(f.x * s, f.z * s, f.r * s, 0, PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Feine Aufmarschlinie
    const linieZ = (bf?.eigenschaften?.linieZ ?? 72) + 2;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(110,82,42,.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(20 * s, linieZ * s);
    ctx.lineTo((N - 20) * s, linieZ * s);
    ctx.stroke();
    ctx.restore();

    // Bestehende Schanzwerke (fertig vs. im Bau)
    for (const wk of vorb?.werke || []) {
      const x1 = wk.x * s, y1 = wk.z * s;
      const x2 = (wk.x2 ?? wk.x) * s, y2 = (wk.z2 ?? wk.z) * s;
      const done = (wk.prog ?? 1) >= 1;
      ctx.save();
      ctx.lineCap = 'round';
      if (!done) ctx.setLineDash([5, 4]);
      const col = wk.art === 'pechspur' ? (wk.gezuendet ? '#d85b18' : '#2a221d')
        : wk.art === 'erdgraben' ? '#5e4327'
          : wk.art === 'schirmwand' ? '#8c693a' : '#7b3c1b';
      ctx.strokeStyle = wk.pl === me ? col : '#6e2820';
      ctx.lineWidth = wk.art === 'erdgraben' ? 7 : 4.5;
      ctx.beginPath();
      if (hypot(x2 - x1, y2 - y1) < 2) {
        ctx.moveTo(x1 - 12, y1);
        ctx.lineTo(x1 + 12, y1);
      } else {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();

      if (wk.art === 'spitzpfaehle') {
        const len = max(12, hypot(x2 - x1, y2 - y1));
        const ux = len ? (x2 - x1) / len : 1;
        const uy = len ? (y2 - y1) / len : 0;
        const nx = -uy, ny = ux;
        ctx.fillStyle = '#f2e0ba';
        const steps = max(3, round(len / 9));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const px = (hypot(x2 - x1, y2 - y1) < 2 ? x1 - 12 + 24 * t : x1 + (x2 - x1) * t);
          const py = (hypot(x2 - x1, y2 - y1) < 2 ? y1 : y1 + (y2 - y1) * t);
          ctx.beginPath();
          ctx.arc(px + nx * 2, py + ny * 2, 1.8, 0, PI * 2);
          ctx.fill();
        }
      }
      if (!done) {
        ctx.setLineDash([]);
        const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
        ctx.fillStyle = '#1f1610';
        ctx.fillRect(mx - 14, my - 13, 28, 12);
        ctx.fillStyle = '#f3d189';
        ctx.font = '700 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${round((wk.prog ?? 0) * 100)}%`, mx, my - 7);
      }
      ctx.restore();
    }

    // Live-Vorschau beim Einzeichnen eines Schanzwerks
    const pSrc = this.dragBuild || (werk && werk !== 'abbau' && this.hoverPos
      ? { art: werk, ax: this.hoverPos[0], az: this.hoverPos[1], bx: this.hoverPos[0], bz: this.hoverPos[1] }
      : null);
    if (pSrc) {
      const check = this.previewCheck(pSrc.art, pSrc.ax, pSrc.az, pSrc.bx, pSrc.bz);
      ctx.save();
      ctx.strokeStyle = check.ok ? '#2c7a38' : '#b8251a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(check.p1[0] * s, check.p1[1] * s);
      ctx.lineTo(check.p2[0] * s, check.p2[1] * s);
      ctx.stroke();
      if (!check.ok && check.why) {
        const mx = (check.p1[0] + check.p2[0]) * 0.5 * s;
        const my = (check.p1[1] + check.p2[1]) * 0.5 * s - 16;
        ctx.fillStyle = 'rgba(130,22,16,.92)';
        ctx.fillRect(mx - 88, my - 10, 176, 19);
        ctx.fillStyle = '#ffeed8';
        ctx.font = '700 11px "Hoefler Text", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(check.why, mx, my);
      }
      ctx.restore();
    }

    // Marsch-/Zielpfeile eigener Fähnlein
    for (const v of w.vb || []) {
      if (v.pl !== me || v.n <= 0 || v.ph === 'flieht' || !v.ziel) continue;
      if (hypot(v.zx - v.mx, v.zz - v.mz) < 3) continue;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(255,228,150,.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(v.mx * s, v.mz * s);
      ctx.lineTo(v.zx * s, v.zz * s);
      ctx.stroke();
      ctx.restore();
    }

    // Historische Truppenblöcke (eigene + sichtbare feindliche Fähnlein)
    for (const v of w.vb || []) {
      if (v.n <= 0 || v.ph === 'flieht') continue;
      const own = v.pl === me;
      const color = teamHex(w.pl[v.pl]?.color ?? (own ? 0 : 1));
      const bw = max(18, min(42, (v.We || 6) * 2.8));
      const bh = max(12, min(24, Math.ceil(v.n / max(1, v.We || 6)) * 4.5 + 8));
      drawUnitBlock(ctx, v.mx * s, v.mz * s, v.yaw ?? (own ? PI : 0), bw, bh, color, v.g, own ? v.nr : 0, {
        enemy: !own,
        selected: this.dragVb === v.id,
      });
    }

    // Vorschau-Block beim Verschieben eines Fähnleins
    if (this.dragVb !== null && this.dragPos) {
      const v = (w.vb || []).find(q => q.id === this.dragVb);
      if (v) {
        const bw = max(18, min(42, (v.We || 6) * 2.8));
        const bh = max(12, min(24, Math.ceil(v.n / max(1, v.We || 6)) * 4.5 + 8));
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#ffdf7c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(v.mx * s, v.mz * s);
        ctx.lineTo(this.dragPos[0] * s, this.dragPos[1] * s);
        ctx.stroke();
        ctx.restore();
        drawUnitBlock(ctx, this.dragPos[0] * s, this.dragPos[1] * s, this.dragYaw, bw, bh, teamHex(w.pl[me]?.color ?? 0), v.g, v.nr, {
          ghost: true,
          selected: true,
        });
      }
    }

    // Eigene Baumeister (Zirkel-/Hammer-Punkte)
    for (const u of bm) {
      const px = u.x * s, py = u.z * s;
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#e7b552';
      ctx.strokeStyle = '#2b1b0f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Ortsbanner (z. B. Immenwang, Kammstein, Haldenlager) — Mitte leicht seitlich, damit Truppenblöcke es nicht verdecken
    const ki = w.mission?.karteInfo;
    if (ki?.nordZiel) drawPlaceBanner(ctx, ki.nordZiel.x * s, ki.nordZiel.z * s - 16, ki.nordZiel.n);
    if (ki?.mitteZiel) drawPlaceBanner(ctx, ki.mitteZiel.x * s - 56, ki.mitteZiel.z * s, ki.mitteZiel.n);
    if (ki?.suedZiel) drawPlaceBanner(ctx, ki.suedZiel.x * s, ki.suedZiel.z * s + 16, ki.suedZiel.n);

    drawCompass(ctx, sz - 44, 52, 22);
  }
}
