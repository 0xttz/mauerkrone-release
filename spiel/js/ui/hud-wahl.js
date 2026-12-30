// Auswahlfeld: Was ist gewählt, wie geht es ihm, was kann man damit tun? Gebäude, Truppen, Mauern, Fremdes.
import { tafelVon } from './kapitel-daten.js';
import { auswahlbild } from './art/aufgebot.js';
import { h, I, truppenkopf, rem, ic, txt, cls, sty, att, zeig, bild, neu, liste, z0, z1, zk, pz, knopf, sicher, wahl, kopf, zeile, fuss, taste, WEG, kbd, tip, wochen, kl } from './hud-core.js';
import * as K from './hud-info.js';
import { weilerLage } from './hud-weiler.js';
import { lieferweg } from './hud-lieferwege.js';
import { aushebungsrat } from './hud-gefechtsziel.js';
import { litterIds } from '../sim/litters.js';
import { mittel, ruht } from '../sim/reife.js';
import { kosten, tipTruppe, tipWare } from './hud-tips.js';
import { REIHE, weich } from './hud-bau.js';
import * as FB from './fechtboden-hud.js';
import { thumb } from './art/index.js';
import { BLD, WALLS } from '../data/buildings.js';
import { GOODS, FOODS, LUX, ARMS, STOCK } from '../data/goods.js';
import { UNITS as GRUND, ENGINES, MOUNTED } from '../data/units.js';
import { PARTEIEN } from '../data/parteien.js';
import { WORT } from '../data/schlacht.js';
import * as BAL from '../data/balance.js';
import { formVon } from '../data/turmformen.js';
import { baubild } from './baubild.js';
import { bergfriedStatus } from '../sim/bergfried.js';
// In den Preußen-Kapiteln heißen die Truppen, wie sie dort hießen: Keulenreiter statt Ritter (Namen aus js/data/parteien.js, dazu LAND)
let volk = ''; const LAND = { prussen: { spearman: ['Spießträger', 'Spießträger'], javelin: ['Wurfspießer', 'Wurfspießer'], archer: ['Bogenschütze', 'Bogenschützen'], militia: ['Bauer', 'Bauern'], lightcav: ['Witing-Reiter', 'Witing-Reiter'], halberdier: ['Axtknecht', 'Axtknechte'] }, orden: { knight: ['Ritterbruder', 'Ritterbrüder'], monk: ['Priesterbruder', 'Priesterbrüder'], militia: ['Bauhelfer', 'Bauhelfer'], axeman: ['Knecht mit Axt', 'Knechte mit Äxten'], lightcav: ['Turkopolen', 'Turkopolen'], halberdier: ['Hellebardier', 'Hellebardiere'], pavisier: ['Pavesenschütze', 'Pavesenschützen'] } }, merk = new Map();
const UNITS = new Proxy(GRUND, { get(o, k) { const d = o[k]; if (!d || !volk) return d; const s = volk + k; if (!merk.has(s)) { const L = LAND[volk]?.[k], P = PARTEIEN[volk]?.truppen.find(t => t.basis === k); merk.set(s, L ? { ...d, n: L[0], pl: L[1] } : P ? { ...d, n: P.n, pl: P.pl } : d); } return merk.get(s); } });

function auswahlkopf(H, u, zeichen) {
  const bild = auswahlbild(u, H.w.pl[u.pl], u.pl >= 0 ? H.farbe(u.pl) : null, { me: H.me, mission: H.w.mission?.id });
  return bild ? h('span.bi', { html: rem(bild) }) : I(zeichen, 84);
}

const art = (w, t) => (volk && UNITS[t] !== GRUND[t] ? UNITS[t] : K.art(w, t)), ruestung = a => (volk === 'prussen' && a === 'plate' ? 'Kettenhemd' : K.ruestung(a));

// ---------- Bausteine ----------
const balken = c => { const e = h('span.balken.schmal' + (c || ''), h('i')); e.stell = (f, farbe) => { sty(e, '--w', kl(f, 0, 1).toFixed(3)); if (farbe) { cls(e, 'gut', f > 0.6); cls(e, 'gold', f <= 0.6 && f > 0.3); cls(e, 'schlecht', f <= 0.3); } }; return e; };
export const lebensbalken = () => { const b = balken('.gut'), n = h('span.zahl'), e = h('.hp', I('leben', 16), b, n); e.stell = (v, m) => { b.stell(m ? v / m : 0, true); txt(n, v >= m - 0.5 ? z0(m) : `${z0(Math.ceil(v))} / ${z0(m)}`); }; return e; };
// Lose Leute, die vor einer verschlossenen feindlichen Burg stehen und nicht hineinkommen. Fähnlein sagen das auf ihrer Karte (V.wart, js/ui/hud-verband.js), Lose standen bisher nur „in Bereitschaft“.
// Gezählt wird, wer am Boden steht, gerade niemanden schlägt und höchstens VOR_MAUER Kacheln vor einer feindlichen Mauer steht, hinter der er weder den Bergfried noch das nächste feindliche Gebäude erreicht. → { n, beschuss } oder null
const VOR_MAUER = 12, BESCHUSS = 40;
export function vorMauer(w, ids) {
  const L = []; let x0 = w.N, z0 = w.N, x1 = 0, z1 = 0;
  for (const id of ids) { const u = w.unit(id); if (!u?.mil || u.hp <= 0 || u.vb || u.up || u.inside || u.under || u.crew || u.tg || (u.o && (u.o.k !== 'amove' || u.path)) || w.t - (u.at || -99) < 20) continue; L.push(u); x0 = Math.min(x0, u.x); z0 = Math.min(z0, u.z); x1 = Math.max(x1, u.x); z1 = Math.max(z1, u.z); }
  if (!L.length) return null;
  const M = [], B = w.blds.filter(b => w.foe(L[0].pl, b.pl) && b.t !== 'camp' && b.prog >= 1 && !b.gate && !BLD[b.t].tower && (d => w.nav.pass(w.idx(...d), L[0].pl))(w.door(b))); // Türme und Tore stehen in der Mauer und sind von außen erreichbar. Wessen Tür niemand betreten kann (Geschütz auf dem Turm, Brücke), taugt nicht als Maßstab
  for (let z = Math.max(0, Math.floor(z0 - VOR_MAUER)); z <= Math.min(w.N - 1, z1 + VOR_MAUER); z++) for (let x = Math.max(0, Math.floor(x0 - VOR_MAUER)); x <= Math.min(w.N - 1, x1 + VOR_MAUER); x++) { const i = z * w.N + x; if (w.wk[i] && w.foe(L[0].pl, w.wown[i])) M.push([x + 0.5, z + 0.5]); }
  if (!M.length || !B.length) return null;
  const rein = (u, b) => { const [x, z] = w.door(b); return w.nav.reach(w.idx(u.x, u.z), w.idx(x, z), u.pl); }, K = B.filter(b => b.t === 'keep');
  let n = 0, beschuss = 0;
  for (const u of L) {
    if (!M.some(([x, z]) => Math.hypot(x - u.x, z - u.z) <= VOR_MAUER)) continue;
    let b = null, d = 40; for (const q of B) { const e = Math.hypot(q.cx - u.x, q.cz - u.z); if (e < d) { d = e; b = q; } } if (!b) continue;
    if (rein(u, b) || K.some(q => rein(u, q))) continue;
    n++; if (w.t - (u.ht ?? -999) < BESCHUSS) beschuss++;
  }
  return n ? { n, beschuss } : null;
}
const zustand = () => { const i = h('span.bi'), t = h('b'), r = h('span.rat'), e = h('.zust', i, h('span', t, r)); e.stell = (s, b, a, rat) => { bild(i, b, 18); txt(t, a); txt(r, rat || ''); for (let k = 0; k < 4; k++) cls(e, 's' + k, k === s); }; return e; };
const block = (t, ...k) => h('.blk', h('.unterzeile', t), ...k);
const tastencode = t => (!t ? null : /^[a-z]$/i.test(t) ? 'Key' + t.toUpperCase() : t); // 'H' und 'KeyH' meinen dasselbe
const tat = (n, b, o = {}) => h('button.knopf.klein.tat' + (o.cls || ''), { ui: o.ui, click: o.click, tip: o.tip, 'aria-label': n }, I(b, 18), h('span', n), o.taste && kbd(o.taste));
// Säulen der letzten Wochen: eine Ware, blasse Säule = laufende Woche
function saeulen(b, g, soll) {
  const S = Array.from({ length: 7 }, () => h('i')), n = h('b.zahl'), e = h('.saeulen', { tip: () => [kopf(`${GOODS[g].n} je Woche`), h('p', b.hist4?.length ? `Zuletzt: ${b.hist4.map(q => zk(q[g] || 0)).join(', ')}.` : 'Noch keine volle Woche gearbeitet.'), zeile('Laufende Woche', zk(b.madeW?.[g] || 0)), soll() > 0 && zeile('Bei kurzen Wegen', `etwa ${zk(soll())}`)] }, I(g, 20), h('span.sl', S), n);
  e.stell = () => { const H = (b.hist4 || []).slice(-6), L = [...Array(6 - H.length).fill(null), ...H.map(q => q[g] || 0), b.madeW?.[g] || 0], m = Math.max(1, soll() * 1.25, ...L.map(v => v || 0)); S.forEach((s, i) => { sty(s, '--h', L[i] === null ? 0 : (L[i] / m).toFixed(3)); cls(s, 'leer', L[i] === null); cls(s, 'jetzt', i === 6); }); txt(n, zk(K.schnitt(b)[g] || 0)); }; return e;
}
const vorrat = (H, g) => { const n = h('b.zahl'), e = h('span.vorr', { tip: () => tipWare(H, g) }, I(g, 22), n); e.stell = () => { const v = H.p.goods[g]; txt(n, z0(Math.floor(v))); cls(e, 'leer', v < 1); }; return e; };

// Die Erntephase sagt nichts darüber, ob jemand weiterarbeitet. Der Umweg
// in Deckung (regung.js) kann länger oder kürzer dauern als der Alarm.
function feldarbeit(w, b) {
  if (!b.on || b.burn > 0 || b.why || b.shun > w.t) return { ruht: true };
  let flucht = 0, deckung = 0;
  for (const id of b.ws || []) {
    const u = w.unit(id);
    if (u?.pl !== b.pl || u.job !== b.id || u.hp <= 0 || u.rm) continue;
    if (u.pause === 'alarm') {
      if (u.q.some(o => o[0] === 'hide' || o[4] === 'evade')) {
        if (u.inside) deckung++; else flucht++;
        continue;
      }
      // Schon wieder auf dem Arbeitsweg, obwohl der Ruf noch nachwirkt.
      if (u.pauseT > w.t) return { hinweis: { bereit: true, bild: 'arbeit', text: b.busy ? 'Arbeitet' : 'Läuft' } };
    } else if (u.pauseT > w.t) continue;
    return {}; // Schon eine arbeitende Person hält die Ernte in Gang.
  }
  if (!flucht && !deckung) return { ruht: true };
  const text = flucht ? (flucht === 1 ? 'Arbeitskraft flieht' : 'Arbeitskräfte fliehen')
    : (deckung === 1 ? 'Arbeitskraft in Deckung' : 'Arbeitskräfte in Deckung');
  return { ruht: true, hinweis: { bild: 'angriff', text } };
}

export function siteStatus(w, b) {
  if (!b.on) return 'Bau pausiert';
  const { workers, delivered, required, reason } = b.site;
  let count = 0, fetching = false, carrying = false, fromKeep = false;
  for (const id of workers) {
    const u = w.unit(id);
    if (u?.pl !== b.pl || u.job !== b.id || u.siteJob?.id !== b.id || u.hp <= 0 || u.rm) continue;
    count++;
    fetching ||= u.siteJob.phase === 'fetch';
    carrying ||= u.siteJob.phase === 'carry';
    fromKeep ||= u.siteJob.phase === 'fetch' && u.siteJob.store === w.pl[b.pl].keep;
  }
  if (carrying) return `${count} Arbeiter · Transport`;
  if (fromKeep) return `${count} Arbeiter · Abholung an der Burg`;
  if (fetching) return `${count} Arbeiter · Abholung`;
  if (reason === 'nostore') return 'Kein aktiver Lagerplatz';
  if (reason === 'blocked') return 'Weg versperrt';
  if (!count) return 'Wartet auf Arbeiter';
  if (delivered.wood < required.wood || delivered.stone < required.stone) return 'Wartet auf Baustoffe';
  return `${count} Arbeiter am Bau`;
}

function siteDetails(w, b, T) {
  const status = h('b'), description = h('p.wd', BLD[b.t].d);
  const materials = ['wood', 'stone'].map(g => {
    const amount = h('b.zahl'), row = h('span.vorr', I(g, 22), GOODS[g].n, amount);
    T.push(() => {
      const site = b.site;
      zeig(row, site && site.required[g] > 0);
      if (!row.hidden) txt(amount, `${z0(site.delivered[g])}/${z0(site.required[g])}`);
    });
    return row;
  });
  const details = h('.blk', { style: { 'flex-basis': '100%', 'font-size': 'max(10px, 1.125rem)', 'line-height': 1.1 } },
    h('.vr', { role: 'group', 'aria-label': 'Geliefert / benötigt' }, materials), h('.wert', I('leute', 20), status));
  T.push(() => {
    zeig(description, !b.site);
    zeig(details, b.site);
    if (b.site) txt(status, siteStatus(w, b));
  });
  return [details, description];
}

export class Wahl {
  constructor(H) {
    this.H = H; this.offen = false; this.menge = 1; this.key = ''; this.geraet = false; this.belegt = new Map(); this.el = h('.pult-t.tafel.schlicht.auswahl', { hidden: true, role: 'region', 'aria-label': 'Auswahl' }); H.bau.el.append(this.el); this.bauT = H.bau.el.querySelector('.pult-t:not(.auswahl)');
    // Beim Wechsel der Farbansicht bleibt die aktuelle Auswahl samt Fokus erhalten.
    H.hoer('settings', () => {
      const id = H.game.sel.units[0], u = id && H.w.unit(id);
      if (!u || u.pl < 0 || !this.offen) return;
      const feld = this.el.querySelector('.wb.we'), farbe = H.farbe(u.pl);
      if (!feld || !/^#[0-9a-f]{6}$/i.test(farbe)) return;
      feld.querySelector('.bi > svg > image + rect[stroke]')?.setAttribute('stroke', farbe);
      feld.querySelector('.wt')?.style.setProperty('--team', farbe);
    });
    // Wer beim Alarm pausiert, soll sofort den Stand dieses Takts lesen.
    H.hoer('speed', tempo => {
      if (tempo || !this.offen) return;
      const b = H.w.bld(H.game.sel.bld);
      if (b?.pl === H.me && b.prog >= 1 && BLD[b.t].job?.k === 'farm') this.tick();
    });
  }
  sel() { volk = this.H.w?.flags.pr ? this.H.p?.partei || '' : '';
    const { H } = this, s = H.game.sel, w = H.w; let key = '', mach = null; this.vbk = undefined; if (!w) return this.zu();
    if (s.bld) { const b = w.bld(s.bld); if (b) { key = `b${b.id}:${b.lvl}:${b.prog >= 1 ? 1 : 0}:${b.pl}`; mach = () => this.gebaeude(b); } }
    else if (s.wall && w.wk[s.wall[1] * w.N + s.wall[0]]) { key = 'w' + s.wall; mach = () => this.mauer(s.wall); }
    else if (s.units.length) { const G = K.gruppen(w, s.units); if (G.length) { const einer = s.units.length === 1, litters = litterIds(w), hasLitter = litters.length && s.units.some(id => litters.includes(id)); key = `u${hasLitter ? 'litter' : ''}${G.map(g => g.k + (g.pl !== H.me ? '!' + g.pl : '')).join()}${einer ? '#' + s.units[0] : ''}${this.vbk = H.verband.schluessel()}`; mach = () => hasLitter ? this.litters() : this.truppen(einer); this.ids = s.units; } }
    if (!mach) return this.zu(); if (key !== this.key) { this.key = key; this.geraet = false; this.weg = null; this.belegt = new Map(); this.v = mach(); this.el.replaceChildren(...this.v.el); this.el.dataset.art = this.v.art; } this.offen = true; zeig(this.el, true); zeig(this.bauT, false); this.v.tick(); H.bau.kopfzeile(); H.bau.schaerfe(false);
  }
  zu() { if (!this.offen) return; this.offen = false; this.belegt = new Map(); this.key = ''; this.v = this.weg = null; zeig(this.el, false); this.el.replaceChildren(); zeig(this.bauT, true); this.H.bau.tick(); }
  tick() { if (this.v) { const s = this.H.game.sel, b = s.bld && this.H.w.bld(s.bld); if (b && this.key !== `b${b.id}:${b.lvl}:${b.prog >= 1 ? 1 : 0}:${b.pl}`) return this.sel(); this.v.tick(); } }
  neuAuf() { this.key = ''; this.sel(); }
  // Tasten, solange das Feld offen ist (B scharf stellen, dann Buchstabe = Karte)
  taste(e) { if (!this.v?.karten || !this.H.bau.scharf) return false; const i = REIHE[0].indexOf(e.code), j = REIHE[1].indexOf(e.code), k = i >= 0 ? i : j >= 0 ? j + this.v.sp : -1, c = this.v.karten[k]; if (c && (i < 0 || i < this.v.sp)) { c.click(); return true; } return i >= 0 || j >= 0; }

  // ---------- Gebäude ----------
  gebaeude(b) {
    const { H } = this, { w, p, game } = H, d = BLD[b.t], mein = b.pl === H.me, T = [], n = b.lvl ? d.up[b.lvl - 1].n : b.t === 'hamlet' ? b.name : K.torname(w, b) || formVon(b)?.n || d.n, hp = lebensbalken(), zu = zustand(), c = o => game.cmd({ id: b.id, ...o });
    const bildK = h('.wb', !mein && b.pl >= 0 && h('i.wt', { style: { '--team': H.farbe(b.pl) } }));
    baubild(bildK, w, b.pl, b.t, b.form, b.lvl);
    const wem = mein ? null : h('.leise', b.pl >= 0 ? `Gehört ${w.pl[b.pl].name}` : b.pl === -2 ? 'Gehört Räubern' : b.t === 'hamlet' ? 'Freies Dorf' : 'Herrenlos'), links = h('.wl', bildK, h('.wn', h('h3', n), wem, hp, zu)); T.push(() => { hp.stell(b.hp, b.mhp); if (K.brandrest(b)) zeig(hp, !K.nurTruemmer(b)); const l = K.lage(w, b); zu.stell(l.s, l.bild, l.txt, l.code?.rat); }); let mitte = [], art = 'info', extra = {};
    if (b.erobert && b.erobert.von === H.me) {
      const e = b.erobert;
      mitte = [
        block('Eroberte Burg', h('p.wd', `Die Fahne ${/^Die\s+Brüder\s+/i.test(e.herr || '') ? e.herr.replace(/^Die\s+Brüder\s+/i, 'der Brüder ') : `von ${e.herr}`} ist gefallen. Wählt, was mit der Festung geschehen soll:`)),
        h('.vr',
          h('span.vorr', I('gold', 20), h('b.zahl', z0(e.gold))),
          h('span.vorr', I('stone', 20), h('b.zahl', z0(e.stone))),
          h('span.vorr', I('iron', 20), h('b.zahl', z0(e.iron))),
          h('span.vorr', I('wood', 20), h('b.zahl', z0(e.wood))),
        ),
        h('.knr',
          knopf('Als Außenposten besetzen', {
            bild: 'krone', ui: 'eroberung:besetzen',
            click: () => { game.cmd({ t: 'eroberung', id: b.id, wahl: 'besetzen' }); this.neuAuf(); },
            tip: () => [kopf('Als Außenposten übernehmen'), h('p', 'Alle intakten Mauern, Türme, Tore und Lager gehen in deinen Besitz über. Die Vogtei schickt jede Woche Gold und Stein.')],
          }),
          knopf('Plündern & Schleifen', {
            bild: 'raze', ui: 'eroberung:pluendern',
            click: () => { game.cmd({ t: 'eroberung', id: b.id, wahl: 'pluendern' }); this.neuAuf(); },
            tip: () => [kopf('Plündern & Schleifen'), h('p', `Sofort +${z0(e.gold)} Gold und +35 Ehre. Beutekarren rollen mit Stein, Eisen, Holz und Brot nach Hause; die Festung geht in Flammen auf.`)],
          }),
        ),
      ];
      art = 'burg';
    } else if (!mein && b.t !== 'hamlet') mitte = [h('p.wd', d.d)]; else if (b.prog < 1) { const f = balken('.gold'), t = h('b.zahl'); mitte = [block('Richtfest', h('.lang', f, t)), ...(mein ? siteDetails(w, b, T) : [h('p.wd', d.d)])]; T.push(() => { f.stell(b.prog); txt(t, pz(b.prog)); }); }
    else { const q = (this['f_' + b.t] || (d.recruit ? this.werbung : d.store ? this.lager : d.gate ? this.tor : d.crew ? this.geschuetz : d.trap ? this.falle : d.punish ? this.zelle : d.job ? this.betrieb : this.sonst)).call(this, b, d, T); mitte = q.el; art = q.art || art; extra = q; }
    const R = mein ? this.taten(b, d, T, c) : null; if (extra.links) links.lastChild.append(extra.links); if (extra.unten) links.append(extra.unten); if (extra.rechts) R.prepend(...extra.rechts); const el = [links, h('.wm', mitte), R].filter(Boolean); return { ...extra, el, art, tick() { for (const f of T) f(); } };
  }
  taten(b, d, T, c) {
    const { H } = this, { w, p, game } = H, A = [];
    if (b.prog < 1 && b.site) {
      const pause = tat('Pause', 'aus', { ui: 'act:power', click: () => {
        if (b.site) c({ t: 'power', on: b.on ? 0 : 1 });
        this.tick();
      } });
      T.push(() => {
        const label = b.on ? 'Pause' : 'Weiter';
        txt(pause.children[1], label); att(pause, 'aria-label', label);
        bild(pause.children[0], b.on ? 'aus' : 'an', 18); cls(pause, 'an', !b.on);
      });
      A.push(pause);
    }
    if (b.prog >= 1 && d.w) {
      const alle = () => w.blds.filter(q => q.pl === b.pl && q.t === b.t), an = tat('Anhalten', 'aus', { ui: 'act:power', click: e => (e.shiftKey ? c({ t: 'powerAll', b: b.t, on: b.on ? 0 : 1 }) : c({ t: 'power', on: b.on ? 0 : 1 })), tip: () => [kopf(b.on ? 'Betrieb anhalten' : 'Betrieb aufnehmen'), h('p', b.on ? 'Die Leute werden frei und suchen sich andere Arbeit.' : 'Der Betrieb sucht wieder Arbeitskräfte.'), alle().length > 1 && fuss(`Mit gedrückter Umschalttaste: alle ${alle().length} auf einmal.`)] });
      const al = tat('Alle', 'alle', { ui: 'act:powerAll', click: () => c({ t: 'powerAll', b: b.t, on: b.on ? 0 : 1 }), tip: () => [kopf(b.on ? `Alle ${alle().length} anhalten` : `Alle ${alle().length} aufnehmen`), h('p', `Gilt für jedes Gebäude der Art ${d.n}.`)] }), vr = tat('Vorrang', 'vorrang', { ui: 'act:prio', click: () => c({ t: 'prio', v: b.prio > 0 ? 0 : 1 }), tip: () => [kopf('Vorrang'), h('p', 'Freie Leute gehen zuerst hierher. Sparsam verwenden, sonst hat alles Vorrang und damit nichts.')] });
      T.push(() => { txt(an.children[1], b.on ? 'Anhalten' : 'Aufnehmen'); bild(an.children[0], b.on ? 'aus' : 'an', 18); cls(an, 'an', !b.on); const k = alle().length; zeig(al, k > 1); txt(al.children[1], `Alle ${k}`); cls(vr, 'an', b.prio > 0); }); A.push(an, al, vr);
    }
    const u = d.up?.[b.lvl]; if (u && b.prog >= 1) { const up = tat(b.t === 'keep' ? 'Ausbauen' : 'Ausbauen', 'ausbau', { ui: 'act:upgrade', click: () => c({ t: 'upgrade' }), tip: () => { const rg = p.rank < u.rank, m = w.has(p.id, u.cost); return [kopf(u.n), h('.tk', kosten(p, u.cost)), (rg || m) && h('p.zu', I(rg ? 'schloss' : 'fehlt', 16), h('b', rg ? `Erst ab Rang ${K.RANG(p, u.rank)}` : `Es fehlt ${K.ware(m)}`)), zeile('Wohnraum', `${K.houseCap(b)} → ${u.house}`), b.t === 'house' && zeile('Abgaben je Kopf', `+${Math.round((d.tax[b.lvl + 1] / d.tax[b.lvl] - 1) * 100)} %`), zeile('Haltbarkeit', `${z0(b.mhp)} → ${z0(w.maxHp({ ...b, lvl: b.lvl + 1 }))}`)]; } }); T.push(() => att(up, 'aria-disabled', p.rank < u.rank || w.has(p.id, u.cost) ? 'true' : null)); A.push(up); }
    if (b.prog >= 1) {
      const titel = b.t === 'mb_pfaehle' ? 'Pfähle sichern' : 'Reparieren';
      const r = tat(titel, 'reparieren', { ui: 'act:repair', click: () => c({ t: 'repair' }), tip: () => {
        const a = w.reparatur(H.me, b);
        return [kopf(titel), b.gate && h('p', K.torZustand(b)),
          b.t === 'mb_pfaehle' && h('p', 'Die Fahrbahn bleibt zerstört.'),
          Object.keys(a.cost).length ? h('.tk', kosten(p, a.cost)) : a.ok && h('p', 'Kein Material nötig.'),
          a.why && h('p.zu', a.why), a.ok && fuss('Nur möglich, wenn es nicht brennt und kein Feind in der Nähe ist.')];
      } });
      T.push(() => {
        const a = w.reparatur(H.me, b);
        if (K.brandrest(b)) zeig(r, a.ok || !K.nurTruemmer(b));
        att(r, 'aria-disabled', a.ok ? null : 'true');
        att(r, 'aria-label', titel + ' · ' + K.repText(a));
      });
      A.push(r);
    }
    if (!w.bleibt(b)) { const z = tat('Abreißen', 'raze', { ui: 'act:raze', cls: '.gefahr', tip: () => { const k = K.abriss(w, b), L = Object.keys(k).length; return [kopf('Abreißen', { taste: taste(WEG) }), L ? h('.tk', kosten(null, k), h('small', 'kommen zurück')) : h('p', b.burn > 0 ? 'Brennendes bringt nichts mehr ein.' : 'Dafür gibt es nichts zurück.')]; } }); sicher(z, () => c({ t: 'raze' }), 'Sicher?', () => H.game.settings.confirmRaze && w.t - b.born > BAL.UNDO_TICKS); this.weg = z; A.push(z); } else this.weg = null;
    return h('.wt-a' + (A.length > 4 ? '.zwei' : A.length > 3 ? '.zwei' : ''), A);
  }
  leute(b, d, T) { // Köpfe: gefüllt = am Platz
    const n = d.w, L = Array.from({ length: n }, () => h('span.kopf-i', { html: ic('leute', 20) })), t = h('span.leise'); T.push(() => { const k = (b.ws || []).length; L.forEach((e, i) => cls(e, 'leer', i >= k)); txt(t, k >= n ? 'vollzählig' : b.on ? `${k} von ${n}` : 'freigestellt'); }); return block(n === 1 ? 'Arbeitskraft' : 'Arbeitskräfte', h('.leute', L, t));
  }
  betrieb(b, d, T) {
    const { H } = this, { w, p, game } = H, el = [this.leute(b, d, T)], j = d.job, R = K.erzeugnisse(b.t);
    if (R.length) { const W = wahl(R.map(r => [r.i, K.ware(r.g), r.g, () => { const y = K.proWoche(w, p, b.t, r.i); return [kopf(K.ware(r.g)), h('.tk', kosten(p, r.ein), I('pfeil', 14), h('span.posten', I(r.g, 18), 1)), zeile('Je Woche', `etwa ${zk(y.aus[r.g])}`), zeile('In der Rüstkammer', z0(p.goods[r.g]))]; }]), i => { game.cmd({ t: 'product', id: b.id, i }); this.neuAuf(); }, { ui: 'product', name: 'Erzeugnis', cls: '.erz' }); T.push(() => W.stell(b.prod || 0)); el.push(block('Hier entsteht', W)); }
    const f = K.fluss(b.t, b.prod || 0);
    if (j.k === 'inn') {
      const lager = vorrat(H, 'ale'), bier = balken('.gold'), rest = h('b.zahl'), volk = balken('.gut'), anteil = h('b.zahl');
      T.push(() => {
        lager.stell(); bier.stell((b.ale || 0) / j.keep); txt(rest, `${z1(b.ale || 0)} von ${j.keep}`);
        volk.stell(p.cov.ale, true); txt(anteil, p.last ? pz(p.cov.ale) : '–');
      });
      el.push(block('Zuletzt versorgt', h('.lang', { tip: () => [kopf('Bier für die Burg'),
        h('p', 'Letzte Woche zählte nur das Bier in besetzten Wirtshäusern. Die Fässer im Lager muss der Wirt erst holen.')] }, volk, anteil)),
        h('.vr', { style: { 'align-items': 'center', 'flex-basis': '100%' } },
          block('Bier im Lager', h('.wert', lager, 'Fass')), I('pfeil', 16),
          block('Hier im Ausschank', h('.lang', bier, rest))));
    } else if (f.ein.length) {
      const V = f.ein.map(g => vorrat(H, g));
      T.push(() => V.forEach(v => v.stell()));
      el.push(block(j.k === 'craft' ? K.ware(f.ein[0]) + ' im Lager' : 'Vorrat an Zutaten', h('.vr', V)));
    }
    if (f.aus.length) { const S = f.aus.slice(0, 3).map(g => saeulen(b, g, () => K.proWoche(w, p, b.t, b.prod || 0, b)?.aus[g] || 0)); T.push(() => S.forEach(s => s.stell())); el.push(block('Ertrag je Woche', h('.sr', S))); }
    const mess = (t, b1, v, m, s) => { const q = balken('.gold'), n = h('b.zahl'); T.push(() => { q.stell(v() / m); txt(n, s()); }); el.push(block(t, h('.lang', b1 && I(b1, 18), q, n))); };
    let feldstand;
    if (j.k === 'farm') {
      T.push(() => { feldstand = feldarbeit(w, b); });
      const steht = () => (b.reif ? mittel(w, b) : b.ph === 2 ? 1 : b.grow || 0), winter = () => b.t === 'wheat' && ruht(w, b); // im Mittel über alle Bäume, Stöcke und Streifen, so wie man es auf dem Feld sieht
      mess('Auf dem Feld', null, steht, 1, () => {
        if (winter()) return 'Winterruhe';
        if (b.ph === 0) return feldstand.ruht ? 'Arbeit ruht' : 'wird bestellt';
        if (b.ph === 2) return feldstand.ruht ? 'Ernte ruht' : 'Ernte läuft';
        return pz(steht());
      });
    }
    if (j.k === 'quarry') mess('Abraum', null, () => b.pile || 0, j.pile, () => `${Math.floor(b.pile || 0)} von ${j.pile}`); if (j.k === 'stable') mess('Pferde im Stall', 'horse', () => b.horses || 0, j.cap, () => `${b.horses || 0} von ${j.cap}`); if (j.k === 'priest') { mess('Kerzen für die Messe', 'candle', () => b.candle || 0, 8, () => z0(b.candle || 0)); this.deckung(el, T, 'faith', 'Gesegnetes Volk'); }
    if (j.k === 'heal') el.push(this.wert(T, 'Kranke im Ort', 'sick', () => p.sick || 0)); if (j.k === 'clean') el.push(this.wert(T, 'Unrathaufen', 'waste', () => w.waste.reduce((a, q) => a + (q.pl === p.id), 0))); if (j.k === 'ratter') el.push(this.wert(T, 'Ratten im Ort', 'rats', () => w.rats.reduce((a, q) => a + (q.pl === p.id), 0))); if (j.k === 'guard' || j.k === 'judge') el.push(this.wert(T, 'Diebe unterwegs', 'crime', () => p.thieves || 0)); if (j.k === 'fire') el.push(this.wert(T, 'Brände', 'feuer', () => w.blds.reduce((a, q) => a + (q.pl === p.id && q.burn > 0), 0)));
    if (['cook', 'dance', 'tourney', 'service', 'show', 'plant', 'ox'].includes(j.k)) el.push(h('p.wd', d.d));
    if (j.k === 'stable' || (!f.aus.length && j.k !== 'inn')) return { el, art: 'betrieb' };

    // Der konkrete Hinweis steht am selben Platz wie der allgemeine Rat. Beim
    // Wechsel zurück zu Arbeit, Feierabend oder Feuer gilt der normale Zustand.
    const links = zustand(), weg = h('.knr'), bestand = h('b.zahl'), kurz = R.length > 0;
    if (kurz) { sty(weg, 'flex', '0 0 7rem'); sty(weg, 'flex-direction', 'column'); }
    el.push(weg);
    const aktuell = () => game.world === w && game.sel.bld === b.id && w.bld(b.id) === b && lieferweg(w, p, b);
    const sprung = (id, art) => {
      const z = w.bld(id);
      return z && knopf(BLD[z.t].n, {
        bild: 'b:' + z.t, ui: 'lieferung:' + art, tip: () => [kopf(BLD[z.t].n + ' zeigen')],
        click: () => { if (aktuell()?.[art] !== id) return; game.selectBld(id); game.focus(z.cx, z.cz); },
      });
    };
    T.push(() => {
      const q = lieferweg(w, p, b) || feldstand?.hinweis;
      zeig(links.previousElementSibling, !q); zeig(links, q);
      if (q) links.stell(q.bereit ? 0 : 2, q.bild, q.text, q.rat);
      zeig(weg, q && (q.ziel || q.kauf || q.ein));
      if (weg.hidden) { neu(weg, '', () => []); return; }
      const { bild, ziel, feld, kauf, ein, t } = q;
      if (ein) txt(bestand, z0(Math.floor(p.goods[ein])));
      neu(weg, [ziel, feld, t, kauf?.g, kauf?.gold, ein].join('|'), () => {
        const ort = ziel && sprung(ziel, 'ziel');
        const preis = kauf && `${kauf.n} ${K.ware(kauf.g)} für ${z0(kauf.gold)} Gold`;
        const markt = kauf && knopf(kurz || j.k === 'inn' ? 'Handel' : 'Handel · ' + preis, {
          bild: kurz || j.k === 'inn' ? kauf.g : 'handel', ui: 'lieferung:handel',
          tip: () => [kopf('Handelsbuch öffnen'), h('p', preis + '. Du entscheidest dort über den Kauf.')],
          click: () => { if (aktuell()?.kauf?.g === kauf.g) H.buch.auf('handel'); },
        });
        if (!ein) return [ort, markt];
        const zutat = feld ? sprung(feld, 'feld') : h('.wert', I(ein, 22), bestand, K.ware(ein));
        if (j.k === 'inn') return [zutat, ort, markt];
        return [h('.wert', zutat, I('pfeil', 14), ort || h('.wert', I('b:' + t, 20), BLD[t].n),
          I('pfeil', 14), I(bild, 22), K.ware(bild)), markt];
      });
    });
    return { el, art: 'betrieb', links };
  }
  wert(T, t, b, f) { const n = h('b.zahl.gross'); T.push(() => txt(n, z0(f()))); return block(t, h('.wert', I(b, 24), n)); }
  deckung(el, T, k, t) { const q = balken('.gut'), n = h('b.zahl'); T.push(() => { q.stell(this.H.p.cov[k], true); txt(n, pz(this.H.p.cov[k])); }); el.push(block(t, h('.lang', q, n))); }
  f_market(b, d, T) { const { H } = this, { p } = H, q = this.betrieb(b, { ...d, job: { k: 'x' } }, T), n = h('b.zahl'); T.push(() => txt(n, Object.keys(p.auto).length)); q.el.push(block('Selbsttätiger Handel', h('.wert', I('auto', 22), n, h('span.leise', 'Waren'))), knopf('Handelsbuch öffnen', { bild: 'handel', ui: 'open:handel', click: () => H.buch.auf('handel'), taste: 'KeyM' }), h('p.wd', p.guilds.merchants ? 'Die Kaufleute gewähren 15 % bessere Preise.' : d.f || d.d)); return q; }
  f_guild(b, d, T) { const q = this.betrieb(b, { ...d, job: { k: 'x' } }, T); q.el.push(knopf('Meisterbriefe', { bild: 'guild', click: () => this.H.buch.auf('hof') }), h('p.wd', d.d)); return q; }
  hof(b, d, T, knoepfe) { const q = this.betrieb(b, { ...d, job: { k: 'x' } }, T); q.el.push(...knoepfe, h('p.wd', d.d)); return q; }
  f_tourney(b, d, T) { return this.hof(b, d, T, [knopf('Turnier ausrichten', { bild: 'joust', ui: 'act:joust', click: () => this.H.buch.auf('hof') })]); }
  f_bower(b, d, T) { const n = h('b.zahl'); T.push(() => txt(n, `${Math.floor(b.robes || 0)} von ${d.job.robes}`)); return this.hof(b, d, T, [block('Gewänder zum Tanz', h('.wert', I('robe', 24), n))]); }
  f_kitchen(b, d, T) { const q = this.lager(b, d, T); q.el.unshift(this.leute(b, d, T)); q.el.push(knopf('Festmahl', { bild: 'feast', ui: 'open:fest', click: () => this.H.buch.auf('hof') })); return q; }
  // ---------- Lager ----------
  lager(b, d, T) {
    const { H } = this, { w, p } = H, k = d.store, L = { stock: STOCK, food: FOODS, lux: LUX, arms: ARMS }[k], V = L.map(g => vorrat(H, g)), f = balken('.gold'), t = h('b.zahl'), nB = w.count(p.id, b.t), voll = () => { if (k === 'stock') { const n = L.reduce((a, g) => a + Math.ceil(p.goods[g] / BAL.SLOT_CAP - 1e-6), 0); return [n, w.count(p.id, 'stock') * BAL.SLOTS_PER_STOCK, 'Stapel']; } return [K.summe(p, L), w.count(p.id, LAGER[k]) * { food: BAL.FOOD_CAP, lux: BAL.LUX_CAP, arms: BAL.ARMS_CAP }[k], 'Stück']; };
    const LAGER = K.LAGERBAU; T.push(() => { V.forEach(v => v.stell()); const [a, m, e] = voll(); f.stell(m ? a / m : 1); txt(t, `${z0(a)} von ${z0(m)} ${e}`); }); const el = [block(nB > 1 ? `Belegt, alle ${nB} zusammen` : 'Belegt', h('.lang', f, t)), h('.vr.viele' + (L.length > 9 ? '.eng' : ''), V)]; if (k === 'food') { const r = h('b.zahl'); T.push(() => { const q = K.kost(p); txt(r, q.wochen === Infinity ? 'es wird nichts verbraucht' : `reicht ${wochen(q.wochen)}`); }); el.splice(1, 0, block(K.rationName(p.ration), r)); } if (k !== 'lux' && w.count(p.id, 'market')) el.push(knopf('Handel', { bild: 'handel', click: () => H.buch.auf('handel'), taste: 'KeyM' })); return { el, art: 'lager' };
  }
  // ---------- Burg ----------
  f_keep(b, d, T) {
    const { H } = this, { w, p, game } = H;
    if (b.vogtei) {
      return { el: [
        this.wert(T, 'Tribut Gold je Woche', 'gold', () => b.vogtei.gold),
        this.wert(T, 'Tribut Stein je Woche', 'stone', () => b.vogtei.stone),
        this.wert(T, 'Schießscharten', 'archer', () => bergfriedStatus(w, b)?.count || 0),
        h('.knr',
          knopf('Schützen bemannen', { bild: 'archer', ui: 'bergfried:besetzen', click: () => { game.cmd({ t: 'bergfried', sub: 'besetzen', id: b.id }); } }),
          knopf('Abrücken', { bild: 'pfeil', ui: 'bergfried:raeumen', click: () => { game.cmd({ t: 'bergfried', sub: 'raeumen', id: b.id }); } }),
        ),
        h('p.wd', 'Eroberte Burgvogtei unter deinem Banner. Sendet jede Woche Gold und Baumaterial.'),
      ], art: 'burg' };
    }
    const gKnopf = knopf('Sturmglocke', {
      bild: 'angriff', ui: 'bergfried:glocke',
      click: () => game.cmd({ t: 'bergfried', sub: 'glocke', id: b.id }),
      tip: () => [kopf('Sturmglocke & Zuflucht'), h('p', 'Ruft Bürger in Sicherheit, heilt Eingeschlossene und beschleunigt die Schüsse aus den Schießscharten.')],
    });
    const wZahl = h('b.zahl.gross');
    T.push(() => {
      const bs = bergfriedStatus(w, b);
      if (!bs) return;
      txt(wZahl, `${bs.count}/${bs.max}`);
      cls(gKnopf, 'an', bs.glocke);
    });
    const el = [
      this.wert(T, 'Wohnraum', 'house', () => K.houseCap(b)),
      block('Turmschützen', h('.wert', I('archer', 22), wZahl)),
      this.wert(T, 'Burgpracht', 'pracht', () => p.pr || 0),
      h('.knr',
        knopf('Schützen bemannen', { bild: 'archer', ui: 'bergfried:besetzen', click: () => game.cmd({ t: 'bergfried', sub: 'besetzen', id: b.id }), tip: () => [kopf('Schützen in den Bergfried'), h('p', 'Zieht nahe Bogen-, Armbrust- und Pavesenschützen hinter die Schießscharten. Sie schießen sicher von oben.')] }),
        knopf('Abrücken', { bild: 'pfeil', ui: 'bergfried:raeumen', click: () => game.cmd({ t: 'bergfried', sub: 'raeumen', id: b.id }), tip: () => [kopf('Besatzung ausrücken lassen'), h('p', 'Alle stationierten Schützen treten wieder vor das Burgtor.')] }),
        gKnopf,
        knopf('Herrschaftsbuch', { bild: 'buch', click: () => H.buch.auf('volk'), taste: 'KeyV' }),
        knopf(p.sex === 'f' ? 'Burgherrin' : 'Burgherr', { bild: 'lord', click: () => { const u = w.unit(p.lordId); if (u) { game.select([p.lordId]); game.focus(u.x, u.z); } }, tip: () => [kopf(p.sex === 'f' ? 'Burgherrin wählen' : 'Burgherrn wählen'), h('p', 'Kämpft gut, sollte es aber nicht müssen.')] }),
        this.sammel(b, T),
      ),
      h('p.wd', d.f),
    ];
    return { el, art: 'burg' };
  }
  f_house(b, d, T) { const { p } = this.H, u = d.up[b.lvl]; const e = h('.wert'); if (u) T.push(() => neu(e, Object.entries(u.cost).map(([g, n]) => +(K.hat(p, g) >= n)).join(), () => kosten(p, u.cost, 20))); return { el: [this.wert(T, 'Wohnraum', 'leute', () => K.houseCap(b)), block('Abgaben je Kopf', h('.wert', I('gold', 22), h('b.zahl.gross', pz(d.tax[b.lvl])))), u && p.rank >= u.rank && block(`Ausbau zum ${u.n}`, e), h('p.wd', u ? (p.rank < u.rank ? `Ausbau zum ${u.n} ab Rang ${K.RANG(p, u.rank)}.` : 'Der Ausbau bringt mehr Platz und mehr Abgaben.') : 'Feiner wohnt in dieser Gegend niemand, dich ausgenommen.')].filter(Boolean), art: 'haus' }; }
  tor(b, d, T) {
    const { H } = this, W = wahl([[0, 'Selbsttätig', 'tor:auto', 'Öffnet für die eigenen Leute und schließt, sobald Feinde nahen.'], [1, 'Offen', 'tor:auf', 'Bleibt offen, komme wer wolle. Es kommt meist jemand.'], [2, 'Geschlossen', 'tor:zu', 'Niemand geht hinein, niemand hinaus.']], m => H.game.cmd({ t: 'gate', id: b.id, m }), { ui: 'gate', name: 'Tor' }), s = h('b');
    const zustand = h('span'), kosten = h('b');
    T.push(() => {
      const g = b.gate, besetzt = g.cap >= 0 && g.cap !== b.pl;
      W.stell(g.m);
      txt(s, besetzt ? 'Vom Feind besetzt' : g.br ? 'Aufgebrochen' : g.open > 0.9 ? 'Steht offen' : g.open < 0.1 ? 'Ist zu' : 'Bewegt sich');
      cls(s, 'minus', besetzt || !!g.br);
      const r = H.w.reparatur(H.me, b);
      txt(zustand, K.torZustand(b));
      txt(kosten, Object.keys(r.cost).length ? 'Reparatur · ' + K.repText(r) : '');
      cls(kosten, 'minus', !r.ok);
    });
    return { el: [block(['Torwache · ', s], W), d.top > 3 && this.oben(b, T),
      h('p.wd', { title: d.d }, zustand, h('br'), kosten)].filter(Boolean), art: 'tor' };
  }
  geschuetz(b, d, T) { const { H } = this, { w, p } = H, M = MOUNTED[d.engine], el = [this.mannschaft(T, d.crew, () => (b.crew || []).length, 'Rüstmeister wählen und hierher schicken')]; if (M) { const rng = Math.round(M.rng + Math.min(4, Math.max(0, ((b.y || 0) - w.hAt(b.cx, b.cz)) * 0.4))); el.push(block('Wirkung', h('.wz', zeile('Reichweite', `${M.minRng}–${rng} Kacheln`), zeile('Schaden', M.rdmg))), h('.knr', knopf('Ziel vorgeben', { bild: 'ziel', ui: 'act:target', click: () => H.game.setMode({ k: 'order', o: 'target', id: b.id }) }))); } if (b.t === 'oil') el.push(this.wert(T, 'Pech im Lager', 'pitch', () => Math.floor(p.goods.pitch))); el.push(h('p.wd', d.d)); return { el, art: 'geschuetz' }; }
  mannschaft(T, n, k, rat) { const L = Array.from({ length: n }, () => h('span.kopf-i', { html: ic('engineer', 22) })), t = h('span.leise'); T.push(() => { const v = k(); L.forEach((e, i) => cls(e, 'leer', i >= v)); txt(t, v >= n ? 'vollzählig' : rat); }); return block('Mannschaft', h('.leute', L, t)); }
  falle(b, d, T) { const { H } = this, { w } = H, t = h('b'), warte = { logs: 900, dogs: 1100 }[d.trap], f = balken('.gold'), k = d.trap !== 'pit' && knopf(d.trap === 'dogs' ? 'Hunde loslassen' : 'Stämme auslösen', { bild: d.trap === 'dogs' ? 'b:kennel' : 'b:logs', ui: 'act:trap', click: () => H.game.cmd({ t: 'trap', id: b.id }) }); T.push(() => { const r = Math.max(0, (b.cdT || 0) - w.t); txt(t, d.trap === 'pit' ? 'Bereit und gut getarnt (löst nur bei Feinden aus)' : r ? `Bereit in ${Math.ceil(r / BAL.TPS)} Sekunden` : 'Bereit'); f.stell(r ? 1 - r / warte : 1); if (k) att(k, 'aria-disabled', r ? 'true' : null); }); return { el: [block('Zustand', h('.lang', warte && f, t)), k, h('p.wd', d.d)].filter(Boolean), art: 'falle' }; }
  zelle(b, d, T) { const n = d.punish.cap || 1, t = h('b.zahl'); T.push(() => txt(t, `${b.held || 0} von ${n}`)); return { el: [block('Belegt', h('.wert', I('crime', 24), t)), block('Je Urteil', h('.wert', I('virt:zuht', 22), h('b.zahl', `+${d.punish.zuht} Zuht`))), h('p.wd', d.d)], art: 'zelle' }; }
  oben(b, T) { const { w, p } = this.H; return this.wert(T, 'Posten oben', 'auge', () => w.near(b.cx, b.cz, Math.max(b.w, b.d) * 0.75).filter(u => u.mil && u.up && u.pl === p.id).length); }
  sonst(b, d, T) { const { w, p } = this.H, el = []; if (d.tower) el.push(this.oben(b, T)); if (d.pr) el.push(block('Burgpracht', h('.wert', I('pracht', 22), h('b.zahl.gross', '+' + d.pr)))); if (d.decor) el.push(block('Wirkung', h('.wert', I('laune3', 22), h('b', 'hebt die Stimmung')))); el.push(h('p.wd', d.d)); return { el, art: 'info' }; }
  f_hamlet(b, d, T) {
    const H = this.H, menge = h('b.zahl.gross'), titel = h('span'), q = balken('.gold'), t = h('b'), rat = h('p.wd');
    T.push(() => {
      const { text, cap = 0, rat: hinweis } = weilerLage(H, b);
      txt(menge, Math.round(b.gn * (b.pl === H.me && H.w.staffed(b.pl, 'tithe') ? 1.5 : 1)));
      txt(titel, cap ? text : 'Bündnis');
      zeig(q, cap); q.stell(cap);
      txt(t, !cap ? text : cap < 0.01 ? '<1 %' : cap > 0.99 ? '>99 %' : pz(cap));
      txt(rat, hinweis || '');
    });
    return { el: [block(b.pl >= 0 && b.pl !== H.me ? 'Grundmenge je Woche' : 'Lieferung je Woche', h('.wert', I(b.good, 24), menge, h('span', GOODS[b.good]?.n || ''))),
      block(titel, h('.lang', q, t)), rat], art: 'info' };
  }
  f_siegetent(b, d, T) { const u = UNITS[b.eng], q = balken('.gold'), t = h('b.zahl'); T.push(() => { q.stell(b.bp / u.build); txt(t, pz(Math.min(1, b.bp / u.build))); }); return { el: [block(`Hier entsteht: ${u.n}`, h('.lang', q, t)), h('p.wd', u.d)], art: 'info' }; }
  sammel(b, T) { const { H } = this, g = H.game, e = knopf('Sammelpunkt', { bild: 'sammeln', ui: 'act:rally', click: ev => { if (ev.shiftKey || g.mode?.k === 'rally') { if (ev.shiftKey) g.cmd({ t: 'rally', id: b.id }); g.setMode(null); } else g.setMode({ k: 'rally', id: b.id }); }, tip: () => [kopf('Sammelpunkt'), h('p', b.rx === undefined ? 'Neue Truppen warten vor der Tür. Anklicken und eine Stelle im Gelände wählen.' : 'Neue Truppen gehen zur Fahne. Anklicken, um sie zu versetzen.'), b.rx !== undefined && fuss('Mit gedrückter Umschalttaste: Fahne einholen.')] }); T.push(() => cls(e, 'an', H.game.mode?.k === 'rally' || b.rx !== undefined)); return e; }

  // ---------- Truppen ausheben ----------
  werbung(b, d, T) {
    const { H } = this, { w, p, game } = H, L = d.recruit, sp = L.length > 4 ? 4 : Math.max(2, L.length), karten = L.map((t, i) => {
      const u = UNITS[t], kit = Object.keys(u.kit).map(g => { const e = h('span.kit', I(g, 18), h('span.zahl')); e.g = g; return e; }), gold = h('span.kit', I('gold', 16), h('span.zahl', u.gold)), ehre = u.honour && h('span.kit', I('honour', 16), h('span.zahl', u.honour)), code = REIHE[(i / sp) | 0][i % sp];
      const e = h('button.wk', { ui: 'recruit:' + t, 'aria-label': u.n, tip: () => tipTruppe(H, t, { kauf: true, taste: `${taste('KeyB')} ${taste(code)}` }), click: ev => {
        const why = w.canRecruit(p, t), hilfe = aushebungsrat(H, t, why);
        if (hilfe) { game.toast(hilfe.fehlt + '. ' + hilfe.kurz, 2); game.play('deny'); return; }
        if (why === 'Keine Unbeschäftigten') { const z = K.zuzug(w, p); game.toast(`Niemand ist frei. ${z.grund}.${z.hilft ? ' ' + z.hilft : ''}`, 1); game.play('deny'); return; }
        const n = ev.shiftKey ? 5 : this.menge, r = game.cmd({ t: 'recruit', u: t, n, b: b.id }); if (r.ok) { if (r.n < n && r.why) game.toast(`${r.n} von ${n} ausgehoben. ${r.why}`, 1); e.classList.remove('blitz'); void e.offsetWidth; e.classList.add('blitz'); } this.tick(); } }, h('span.wk-b', I(t, 40)), h('span.wk-t', h('b', weich(u.n)), h('span.wk-k', gold, ehre, kit)), kbd(code));
      T.push(() => { const why = w.canRecruit(p, t), fest = /Rang|Mission/.test(why); for (const k of kit) { const v = Math.floor(p.goods[k.g]); txt(k.lastChild, v < 1 ? '0' : ''); cls(k, 'fehlt', v < 1); } cls(gold, 'fehlt', p.gold < u.gold); if (ehre) cls(ehre, 'fehlt', p.honour < u.honour); cls(e, 'zu', fest); cls(e, 'fehl', !!why && !fest); att(e, 'aria-disabled', why ? 'true' : null); }); return e;
    }), M = wahl([[1, '1'], [5, '5'], [10, '10']], v => { this.menge = v; M.stell(v); }, { ui: 'menge', name: 'Menge' }); M.stell(this.menge);
    const soeldner = L.every(t => UNITS[t].merc), grund = h('p.wq-g', { tip: () => { const z = K.zuzug(w, p); return [kopf('Niemand frei'), h('p', z.satz), z.hilft && h('p', z.hilft)]; } }), frei = h('b.zahl'), heer = h('b.zahl'), regal = [...new Set(L.flatMap(t => Object.keys(UNITS[t].kit)))].map(g => vorrat(H, g)); T.push(() => { regal.forEach(e => e.stell()); txt(frei, p.idle); cls(frei, 'minus', p.idle < 1 && !soeldner); const rat = !soeldner && p.idle <= K.offen(w, p) ? K.zuzug(w, p).grund : ''; txt(grund, rat); zeig(grund, !!rat); zeig(truppe, !rat); let n = 0; for (const u of w.units) if (u.pl === p.id && u.mil) n++; txt(heer, `${n} / ${p.mods.limit || 320}`); });
    const truppe = h('.wq-z', { tip: () => [kopf('Heer'), h('p', 'Mehr Truppen als diese Grenze lassen sich nicht führen.')] }, I('heer', 20), h('span', 'Heer'), heer);
    const links = h('.wq', h('.wq-z', { tip: () => [kopf('Unbeschäftigte'), h('p', soeldner ? 'Söldner kommen von auswärts. Dafür muss hier niemand den Acker verlassen.' : 'Nur wer keine Arbeit hat, lässt sich anwerben.'), !soeldner && h('p', K.zuzug(w, p).satz)] }, I('idle', 20), h('span', 'Ohne Arbeit'), frei), truppe, grund), unten = regal.length && h('.wq-r', { role: 'group', 'aria-label': 'Rüstkammer' }, regal), rechts = [h('.wq-m', { tip: () => [kopf('Menge'), h('p', 'So viele werden je Klick ausgehoben. Mit gedrückter Umschalttaste sind es immer fünf.')] }, h('span.leise', 'je Klick'), M), this.sammel(b, T)];
    return { el: [h('.wks', { style: { '--sp': sp } }, karten), FB.hof(H, T, b)].filter(Boolean), art: 'werbung', links, unten, rechts, karten, sp };
  }

  // ---------- Mauer ----------
  mauer([x, z]) {
    const { H } = this, { w, p, game } = H, T = [], hp = lebensbalken(), zu = zustand(); let m = K.mauerzug(w, x, z, p.id), t0 = w.t; const d = m.d, mein = m.mein, neuM = () => { if (w.t !== t0) { m = K.mauerzug(w, x, z, p.id) || m; t0 = w.t; } };
    const lang = h('b.zahl.gross'), kap = h('b.zahl.gross'), q = balken('.gut'), qt = h('b.zahl'), c = o => { game.cmd(o); t0 = -1; this.tick(); }; const eins = mein && tat('Diese Stelle', 'reparieren', { ui: 'wall:repair1', click: () => c({ t: 'repair', pts: m.eins, x, z }), tip: () => { const k = m.kost(m.eins); return [kopf('Diese Stelle ausbessern'), Object.keys(k).length ? h('.tk', kosten(p, k)) : h('p', 'Hier ist nichts kaputt.')]; } }), alles = mein && tat('Ganzer Zug', 'reparieren', { ui: 'wall:repair', click: () => c({ t: 'repair', pts: m.pts, x, z }), tip: () => { const k = m.kost(m.pts); return [kopf('Den ganzen Mauerzug ausbessern'), Object.keys(k).length ? h('.tk', kosten(p, k), h('small', `für ${m.kap} ${m.kap === 1 ? 'Kachel' : 'Kacheln'}`)) : h('p', 'Kein Riss zu sehen.'), fuss('Geht nur, wenn keine Feinde in der Nähe sind.')]; } }), weg = mein && tat('Abtragen', 'raze', { ui: 'wall:raze', cls: '.gefahr', tip: () => [kopf('Diese Stelle abtragen'), h('p', 'Die Hälfte des Materials kommt zurück. Für längere Stücke das Werkzeug „Abreißen“ nehmen und die Mauer überstreichen.')] }); if (weg) sicher(weg, () => { game.cmd({ t: 'raze', pts: m.eins }); }, 'Sicher?', () => game.settings.confirmRaze); this.weg = weg;
    T.push(() => { neuM(); hp.stell(m.h, m.mh); zu.stell(m.h < m.mh * 0.34 ? 3 : m.h < m.mh * 0.67 ? 2 : 0, m.h < m.mh * 0.99 ? 'riss' : 'haken', m.h < m.mh * 0.34 ? 'Kurz vor dem Einsturz' : m.h < m.mh * 0.67 ? 'Tiefe Risse' : m.h < m.mh * 0.99 ? 'Leicht beschädigt' : 'Steht fest'); txt(lang, z0(m.n)); txt(kap, z0(m.kap)); cls(kap, 'minus', m.kap > 0); q.stell(m.hp / m.mhp, true); txt(qt, pz(m.hp / m.mhp)); if (mein) { att(eins, 'aria-disabled', m.h >= m.mh * 0.99 ? 'true' : null); att(alles, 'aria-disabled', m.kap ? null : 'true'); } });
    const wt = h('.wb', { style: { background: thumb(d.id) } }), oben = d.walk ? this.wert(T, 'Posten darauf', 'auge', () => { const S = new Set(m.pts.map(q => q[1] * w.N + q[0])); let n = 0; for (const u of w.units) if (u.mil && u.up && S.has((u.z | 0) * w.N + (u.x | 0))) n++; return n; }) : null;
    return { art: 'mauer', el: [h('.wl', wt, h('.wn', h('h3', d.n), !mein && h('.leise', m.own >= 0 ? `Gehört ${w.pl[m.own].name}` : 'Herrenlos'), hp, zu)), h('.wm', block('Zusammenhängend', h('.wert', I('laenge', 22), lang, h('span.leise', 'Kacheln'))), block('Davon beschädigt', h('.wert', I('riss', 22), kap)), block('Zustand des Zuges', h('.lang', q, qt)), oben, h('p.wd', d.d)), mein && h('.wt-a', eins, alles, weg)].filter(Boolean), tick() { for (const f of T) f(); } };
  }

  // ---------- Befehle des Kapitels ----------
  // tafel(w).leiste = [{ was, n, d, taste?, an?, why?, bild?, wert? }]: eine eigene Spalte neben den gewöhnlichen Befehlen.
  // Gesendet wird { t: 'pr', was, wert, ids: gewählte Einheiten }. taste: 'H' oder 'KeyH'. Sie geht dem gewöhnlichen Befehl auf derselben Taste vor, dessen Kappe verschwindet solange.
  missionsbefehle(T) {
    const { H } = this, { w, game } = H, el = h('.mb-l', { role: 'group', 'aria-label': 'Befehle dieses Kapitels', hidden: true });
    const druecke = e => {
      if (e.q.why) { game.toast(e.q.why, 2); game.play('deny'); return; }
      game.cmd({ t: 'pr', was: e.q.was, wert: e.q.wert, ids: this.ids.filter(id => w.unit(id)?.pl === H.me) });
      this.tick();
      H.kapitel?.tick();
    };
    const mach = q => {
      const e = h('button.knopf.klein.tat.mb', {
        ui: 'pr:' + q.was, click: () => druecke(e),
        tip: () => [kopf(e.q.n, { taste: e.code && taste(e.code) }), e.q.d && h('p', e.q.d), e.q.why && h('p.zu', e.q.why)],
      }, q.bild && I(q.bild, 18), h('span'), h('kbd.kz'));
      return e;
    };
    const stell = (e, q) => {
      e.q = q;
      e.code = tastencode(q.taste);
      txt(e.querySelector('span:not(.bi)'), q.n);
      txt(e.lastChild, e.code ? taste(e.code) : '');
      zeig(e.lastChild, !!e.code);
      att(e, 'aria-label', q.n);
      att(e, 'aria-pressed', q.an === undefined ? null : q.an ? 'true' : 'false');
      att(e, 'aria-disabled', q.why ? 'true' : null);
      cls(e, 'an', q.an === true || q.an === 1);
      cls(e, 'gemerkt', q.an === 2); // gilt weiter, wirkt aber erst beim nächsten Marsch
    };
    T.unshift(() => {
      const L = w.flags.pr ? tafelVon(w, this.ids)?.leiste || [] : [];
      liste(el, L, q => q.was + '|' + (q.wert ?? ''), mach, stell);
      zeig(el, L.length > 0);
      this.belegt = new Map([...el.children].filter(e => e.code).map(e => [e.code, e]));
      const K = new Set([...this.belegt.keys()].map(taste));
      for (const e of this.el.querySelectorAll('.kz')) if (!el.contains(e)) cls(e.parentNode, 'ohne-taste', K.has(e.textContent));
    });
    return el;
  }
  missionstaste(c) {
    const e = this.offen && this.belegt?.get(c);
    if (e) e.click();
    return !!e;
  }

  // ---------- Truppen ----------
  litters() {
    const { w, game } = this.H, hp = lebensbalken(), title = h('h3'), status = h('.leise'), count = h('b'), T = [], eigene = this.missionsbefehle(T);
    const stop = tat('Halt', 'halt', { ui: 'cmd:stop', taste: 'KeyH', click: () => game.cmd({ t: 'order', ids: this.ids, o: 'stop' }) });
    const tick = () => {
      for (const f of T) f();
      const ids = litterIds(w), people = this.ids.map(id => w.unit(id)).filter(u => u && !u.rm && u.hp > 0);
      const patients = people.filter(u => ids.includes(u.id)), escorts = people.length - patients.length;
      const moving = patients.filter(u => u.path).length;
      txt(title, patients.length === 1 ? 'Verwundeter' : `${patients.length} Verwundete`);
      txt(status, moving === 0 ? 'Träger rasten' : moving === patients.length ? 'Träger unterwegs' : `${moving} von ${patients.length} Tragen unterwegs`);
      txt(count, escorts ? `Geleit mit ${escorts} ${escorts === 1 ? 'Begleiter' : 'Begleitern'}` : 'Ohne Geleit ausgewählt');
      hp.stell(patients.reduce((n, u) => n + u.hp, 0), patients.reduce((n, u) => n + u.mhp, 0));
    };
    return { art: 'litters', el: [h('.wl', h('.wn', title, status, hp)), h('.wm', h('div', count, h('p', 'Rechtsklick zum Gehen. Bei Halt setzen die Träger ab.'))), eigene, stop], tick };
  }
  truppen(einer) {
    const { H } = this, { w, p, game } = H, T = [], u0 = w.unit(this.ids[0]), mein = u0.pl === H.me && !!u0.mil; if (!mein || (einer && u0.u === 'civ')) return this.fremd(u0);
    const hp = lebensbalken(), zu = zustand(), d0 = art(w, u0.u), name = h('h3'), unter = h('.leise.zahl'), gb = h('.wb.we', einer && FB.bildhinweis(H, u0), auswahlkopf(H, u0, u0.u), einer && FB.marke(H, T, u0)); let G = [], tor = { t: -99, ids: null, q: null };
    const mess = () => { G = K.gruppen(w, this.ids); let a = 0, m = 0, n = 0; for (const g of G) { a += g.hp; m += g.mhp; n += g.ids.length; } hp.stell(a, m); return n; };
    T.push(() => { const n = mess(); if (H.verband.links(name, unter, zu)) return; txt(name, einer ? FB.eigenname(w.unit(this.ids[0])) || (istPerson(u0) ? personName(w, u0) : d0.n) : G.length === 1 ? `${n} ${n === 1 ? art(w, G[0].u).n : art(w, G[0].u).pl}` : `${n} Kämpfer`); const X = {}; for (const id of this.ids) { const u = w.unit(id); if (u) { const s = einer ? K.tut(w, u) : K.mehrere(K.tut(w, u)); X[s] = (X[s] || 0) + 1; } } const S = Object.entries(X).sort((a, b) => b[1] - a[1]), kampf = !!X['im Kampf'], s = einer ? gross(S[0]?.[0] || '') : S.slice(0, 2).map(([t, k]) => `${k} ${t}`).join(', '); if (!(w.t - tor.t < 10 && w.t >= tor.t && tor.ids === this.ids)) tor = { t: w.t, ids: this.ids, q: vorMauer(w, this.ids) }; const q = tor.q, zuTor = q && q.n * 2 > this.ids.length;
      if (zuTor) zu.stell(q.beschuss ? 3 : 1, q.beschuss ? 'angriff' : 'b:gate1', einer ? WORT.wart : `${WORT.wart}, ${q.n} stehen davor`, q.beschuss ? 'Die Mauer beschießt sie' : 'Es führt kein Weg hinein'); else zu.stell(kampf ? 2 : 0, kampf ? 'angriff' : 'haltung', s); const u = w.unit(this.ids[0]); txt(unter, einer && u?.ammo !== undefined && UNITS[u.u].ammo ? `${u.ammo} von ${UNITS[u.u].ammo} Steinen` : einer ? FB.untertitel(u) || `${istPerson(u0) ? d0.n + ', Rüstung' : 'Rüstung'}: ${ruestung(d0.armor)}` : G.length > 1 ? `${G.length} Waffengattungen` : `Rüstung: ${ruestung(UNITS[G[0]?.u]?.armor)}`); });
    const mitte = h('.wm'), links = h('.wl', gb, h('.wn', name, unter, hp, einer && FB.erfahrung(H, T, u0), zu)); const malen = () => { const E = []; this.karten = null; const eng = this.ids.map(i => w.unit(i)).filter(u => u?.u === 'engineer' && !u.crew).length; if (this.geraet || (G.length === 1 && G[0].u === 'engineer' && !einer) || (einer && u0.u === 'engineer')) { const q = this.bauhof(T2, eng); E.push(q.el); v.karten = q.karten; v.sp = 4; } else { v.karten = null; if (einer) E.push(FB.werte(H, T2, u0), FB.block(H, this, T2, u0.u, true) || h('p.wd', d0.d)); else { const grid = h('.wgs'), mehr = G.length === 1 ? FB.block(H, this, T2, G[0].u) : FB.mischzeile(H, this, T2); let breit = '', platz = 0; T2.push(() => { const k = G.length + '/' + (globalThis.innerWidth || 0); if (k !== breit) { breit = k; const b = grid.clientWidth || 0, rem = b ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 : 16; platz = b ? Math.max(1, Math.floor((b + rem * 0.3125) / (rem * 9.8125))) * (mehr ? 2 : 3) : 99; } /* bei schmalem Pult passt nur eine Spalte: Dann rücken die Gattungen schon früher zusammen, sonst waren die letzten abgeschnitten */ cls(grid, 'dicht', G.length > Math.min(mehr ? 4 : 6, platz)); cls(grid, 'schmal', G.length > platz && G.length <= (mehr ? 4 : 6)); liste(grid, G, g => g.k, g => this.typ(g), (e, g) => e.stell(g)); }); E.push(H.verband.werte(T2), grid); if (mehr) E.push(mehr); } } mitte.replaceChildren(...E.filter(Boolean)); }; let T2 = [];
    const v = { art: 'truppen', el: [links, mitte, this.missionsbefehle(T), this.befehle(T, einer, () => { T2 = []; malen(); for (const f of T2) f(); })], tick() { for (const f of T) f(); for (const f of T2) f(); } }; mess(); malen(); return v;
  }
  typ(g) { const u = art(this.H.w, g.u) || { n: K.BERUF[g.kind] || 'Zivilist' }, n = h('b.zahl'), b = balken('.gut'), rz = FB.kachel(this.H), e = h('button.wg', { 'aria-label': u.n, click: ev => { const ids = e.g.ids; if (ev.shiftKey) this.H.game.select(this.ids.filter(i => !ids.includes(i)), { einzeln: true }); else this.H.game.select(ids, { einzeln: true }); }, tip: () => [...tipTruppe(this.H, g.u), FB.gliederung(this.H, e.g.ids), fuss('Klicken: nur diese wählen. Mit Umschalttaste: diese weglassen.')] }, truppenkopf(this.H, g.u, 34), h('span.wg-t', h('span.wg-n', n, h('span', u.n)), b), rz); e.stell = q => { e.g = q; rz.stell(q.ids); txt(n, q.ids.length); txt(e.querySelector('.wg-n').lastChild, q.ids.length === 1 ? u.n : u.pl || u.n); b.stell(q.hp / q.mhp, true); }; return e; }
  // Belagerungsgerät bauen
  bauhof(T, frei) { const { H } = this, { p, game } = H, karten = ENGINES.map((t, i) => { const u = UNITS[t], code = REIHE[i >> 2][i & 3], e = h('button.wk.ger', { ui: 'engine:' + t, 'aria-label': u.n, tip: () => tipTruppe(H, t, { geraet: true, taste: `${taste('KeyB')} ${taste(code)}` }), click: () => { if (e.getAttribute('aria-disabled')) { game.toast(e.w, 2); game.play('deny'); return; } game.setMode({ k: 'engine', e: t }); } }, h('span.wk-b', I(t, 42)), h('b', u.n), h('span.wk-k', h('span.kit', I('gold', 15), h('span.zahl', u.gold)), h('span.kit', I('wood', 15), h('span.zahl', u.wood)), h('span.kit', I('engineer', 15), h('span.zahl', u.crew))), kbd(code)); T.push(() => { const n = this.ids.reduce((a, id) => { const q = H.w.unit(id); return a + (q?.u === 'engineer' && !q.crew ? 1 : 0); }, 0), K1 = e.querySelectorAll('.kit'), f = [p.gold < u.gold, p.goods.wood < u.wood, n < u.crew]; f.forEach((q, k) => cls(K1[k], 'fehlt', q)); e.w = f[2] ? `Dafür braucht es ${u.crew === 1 ? 'einen freien Rüstmeister' : u.crew + ' freie Rüstmeister'}` : f[0] ? 'Es fehlt Gold' : 'Es fehlt Holz'; att(e, 'aria-disabled', f.some(Boolean) ? 'true' : null); cls(e, 'fehl', f.some(Boolean)); cls(e, 'an', game.mode?.k === 'engine' && game.mode.e === t); }); return e; }); return { el: h('.wks.geraete', { style: { '--sp': 4 } }, karten), karten }; }
  befehle(T, einer, neuMalen) {
    const { H } = this, { w, p, game } = H, us = () => this.ids.map(i => w.unit(i)).filter(Boolean), o = (k, x = {}) => game.cmd({ t: 'order', ids: this.ids, o: k, ...x }), mode = (k, x = {}) => game.setMode(game.mode?.k === 'order' && game.mode.o === k ? null : { k: 'order', o: k, ...x });
    const Ha = wahl([['hold', '', 'halten', [kopf(K.HALTUNG.hold.n), h('p', K.HALTUNG.hold.d)]], ['defend', '', 'verteidigen', [kopf(K.HALTUNG.defend.n), h('p', K.HALTUNG.defend.d)]], ['attack', '', 'angreifen', [kopf(K.HALTUNG.attack.n), h('p', K.HALTUNG.attack.d)]]], s => { game.cmd({ t: 'stance', ids: this.ids, s }); this.tick(); }, { ui: 'stance', name: 'Haltung', gr: 22 }), hn = h('span.leise.ha-n');
    T.push(() => { const S = new Set(us().map(u => u.st)), s = S.size === 1 ? [...S][0] : ''; Ha.stell(s); txt(hn, s ? K.HALTUNG[s].n : 'Gemischte Haltung'); }); const kann = k => us().some(u => UNITS[u.u]?.can?.includes(k)), B = [], reicht = () => !einer && H.verband.kannBilden(this.ids), geraete = () => us().some(u => u.u === 'engineer' && !u.crew) && us().some(u => u.u !== 'engineer'), /* mit Rüstmeistern gehört G dem Gerät, der Graben bleibt anklickbar */ bef = (id, n, b, code, d, f, wenn, ohne) => { const e = h('button.knopf.bild.klein.bef', { ui: 'cmd:' + id, 'aria-label': n, click: f, tip: () => [kopf(n, { taste: code && !ohne?.() && !this.belegt.has(code) && taste(code) }), h('p', d)] }, I(b, 22), code && kbd(code)); e.o = id; if (ohne) T.push(() => zeig(e.lastChild, !ohne())); B.push([e, wenn]); return e; }, Vb = H.verband.ganz(); // ganze Fähnlein führt js/ui/hud-verband.js, hier bleiben nur die Sonderaufträge
    if (!Vb.length) { bef('amove', 'Vorrücken', 'vorruecken', 'KeyX', 'Zum Ziel marschieren und unterwegs jeden Feind stellen. Liegt das Ziel hinter feindlichen Mauern, wird gestürmt.', () => mode('amove')); bef('stop', 'Halt', 'halt', 'KeyH', 'Alle Befehle vergessen und stehen bleiben.', () => o('stop')); /* Der erste Druck stellt lose Leute in Fähnlein, danach gilt der Befehl */ for (const [b, code] of [['sturm', 'KeyO'], ['zurueck', 'KeyI']]) bef(b, WORT.bef[b], 'vb:' + b, code, WORT.befD[b], ev => H.verband.auftragLose(b, ev), () => H.verband.loseGeht()); bef('front', WORT.tun.front, 'vb:front', 'KeyU', WORT.tun.frontD, () => game.setMode(game.mode?.k === 'front' ? null : { k: 'front' }), reicht); bef('form', 'Geschlossen marschieren', 'formation', 'KeyF', 'Alle gehen so schnell wie die Langsamsten und kommen gemeinsam an.', () => { game.form = game.form ? 0 : 1; this.tick(); }, () => !einer && us().some(u => UNITS[u.u]?.spd)); bef('bilden', WORT.tun.bilden, 'vb:bilden', null, WORT.tun.bildenD, () => H.verband.bilden(this.ids), reicht); bef('patrol', 'Streife', 'streife', 'KeyU', 'Zwischen zwei Punkten hin und her gehen.', () => mode('patrol'), null, reicht); }
    bef('dig', 'Graben ausheben', 'graben', 'KeyG', 'Geplante Wassergräben ausheben. Mit Umschalttaste: feindliche Gräben zuschütten.', e => (e.shiftKey ? mode('fill') : o('dig')), () => kann('dig'), geraete); bef('ladder', 'Leiter anlegen', 'leiter', 'KeyL', 'Eine feindliche Mauer anklicken, dort wird die Leiter angelegt.', () => mode('ladder'), () => kann('ladder')); bef('tunnel', 'Stollen graben', 'stollen', 'KeyT', 'Eine Mauer oder einen Turm wählen. Darunter wird gegraben, bis er nachgibt.', () => mode('tunnel'), () => kann('tunnel')); bef('dock', 'An die Mauer rollen', 'anlegen', 'KeyT', 'Das Ebenhoch legt an der angeklickten Mauer an.', () => mode('dock'), () => us().some(u => u.u === 'belfry'), () => kann('tunnel')); bef('engine', 'Gerät bauen', 'geraet', 'KeyG', 'Belagerungsgerät auswählen und im Gelände errichten.', () => { this.geraet = !this.geraet; neuMalen(); this.tick(); }, geraete); bef('crew', 'Gerät besetzen', 'besetzen', 'KeyC', 'Ein Gerät oder Turmgeschütz ohne Mannschaft anklicken.', () => mode('crew'), () => us().some(u => u.u === 'engineer' && !u.crew)); bef('leave', 'Gerät verlassen', 'verlassen', null, 'Die Mannschaft steigt ab und wird frei.', () => o('leave'), () => us().some(u => u.crew || u.cw?.length)); bef('reload', 'Steine nachladen', 'nachladen', 'KeyN', 'Acht Steine aus dem Lager ergeben zwölf Schuss.', () => { for (const u of us()) if (UNITS[u.u].ammo && u.ammo < UNITS[u.u].ammo) if (!game.cmd({ t: 'reload', id: u.id }).ok) break; }, () => us().some(u => UNITS[u.u]?.ammo)); bef('ignite', 'Pech anzünden', 'feuer', 'KeyZ', 'Mit einem Brandpfeil eine Pechspur entzünden.', () => mode('ignite'), () => us().some(u => u.fa > w.t || u.u === 'firebug'));
    const los = tat('Entlassen', 'entlassen', { ui: 'cmd:disband', cls: '.gefahr', tip: () => [kopf('Entlassen'), h('p', 'Die Leute legen die Waffen ab und gehen zurück ins Volk, sofern Betten frei sind. Söldner ziehen weiter.')] }); sicher(los, () => game.cmd({ t: 'disband', ids: this.ids }), 'Sicher?'); const merk = tat('Merken', 'gruppe', { ui: 'cmd:gruppe', click: () => H.gruppen.merke(), tip: () => [kopf('Als Trupp merken'), h('p', 'Legt die Auswahl auf eine Zifferntaste.'), fuss(`Direkt mit ${taste('AltLeft') === 'AltLeft' ? 'Alt' : 'Alt'} und Ziffer. Die Ziffer allein ruft den Trupp, zweimal gedrückt springt der Blick hin.`)] }); this.weg = null;
    T.push(() => { const m = game.mode; for (const [e, wenn] of B) { zeig(e, !wenn || wenn()); cls(e, 'an', (m?.k === 'order' && m.o === e.o) || (e.o === 'form' && !!game.form) || (e.o === 'front' && m?.k === 'front') || (e.o === 'engine' && this.geraet)); } zeig(los, us().some(u => u.u !== 'lord' && !u.vip && u.u !== 'hound')); });
    if (Vb.length) return H.verband.tafel(T, Vb, B.map(q => q[0]), merk);
    return h('.wt-a.bef-a', h('.ha', Ha, hn), h('.befs', B.map(q => q[0])), h('.ha.zw', merk, los));
  }
  // Fremde Truppen, Volk, Tiere: nur ansehen
  fremd(u) {
    const { H } = this, { w } = H, d = UNITS[u.u], T = [], hp = lebensbalken(), zu = zustand(), n = this.ids.length;
    if (u.u === 'civ' && n === 1 && u.pl === H.me) return dorfbewohner(H, u, hp, zu);
    const G = K.gruppen(w, this.ids), zivil = u.u === 'civ';
    const name = d ? (n > 1 ? `${n} ${G.length === 1 ? d.pl : 'Kämpfer'}` : FB.eigenname(u) || d.n)
      : zivil ? (u.fem ? 'Dorfbewohnerin' : 'Dorfbewohner') : u.crim ? 'Langfinger' : u.u === 'gast' ? K.beruf(u) : K.BERUF[u.kind] || (u.u === 'wild' ? 'Wild' : 'Aus dem Volk');
    const wem = u.pl === H.me ? null : u.pl >= 0 ? (zivil ? w.pl[u.pl].name : `Dient ${w.pl[u.pl].name}`) : u.pl === -2 ? 'Vogelfrei' : 'Freies Wild';
    T.push(() => {
      let a = 0, m = 0;
      for (const id of this.ids) { const q = w.unit(id); if (q) { a += Math.max(0, q.hp); m += q.mhp; } }
      hp.stell(a, m || 1);
      if (d) zu.stell(0, 'auge', n > 1 ? H.verband.fremd(w.unit(this.ids[0]) || u) || `${n} gewählt` : gross(K.tut(w, u)));
      else if (zivil) {
        // Von fremden Leuten nur zeigen, was an der Figur zu sehen ist.
        const sichtbar = !u.inside && !u.under && H.game.stage?.seen?.includes(u);
        zeig(hp, sichtbar);
        zu.stell(0, 'auge', !sichtbar ? 'Außer Sicht' : GOODS[u.carry] ? `Trägt ${GOODS[u.carry].n}` : K.beruf(u));
      } else zu.stell(u.sick ? 2 : 0, u.sick ? 'sick' : u.crim ? 'crime' : 'leute', u.sick ? 'Liegt krank danieder' : u.crim === 1 ? 'Auf Diebeszug' : u.crim ? 'Ergriffen' : K.pause(w, u) ? gross(K.pause(w, u)) : u.carry && GOODS[u.carry] ? `Trägt ${GOODS[u.carry].n}` : 'Wartet auf Arbeit');
    });
    const mitte = d ? [n > 1 ? h('.wz.zwei', K.werte(u.u).map(([a, q]) => zeile(a, q))) : FB.werte(H, T, u), n < 2 && FB.fremdschule(u), h('p.wd', d.d || '')]
      : zivil ? [] : [h('p.wd', u.u === 'gast' ? 'Kommt mit dem Fest und geht mit ihm.' : 'Es tut, als hätte es dich nicht gesehen.')];
    const figur = h('.wb.we', auswahlkopf(H, u, d ? u.u : zivil ? 'leute' : ICIV(u)), n < 2 && FB.marke(H, T, u), u.pl >= 0 && u.pl !== H.me && h('i.wt', { style: { '--team': H.farbe(u.pl) } }));
    return { art: 'fremd', el: [h('.wl', figur, h('.wn', h('h3', name), wem && h('.leise', wem), hp, zu)), h('.wm', mitte.filter(Boolean))], tick() { for (const f of T) f(); } };
  }
}
import { dorfbewohner } from './hud-dorfbewohner.js';
import { istPerson, name as personName } from '../sim/person.js';
const gross = s => s.charAt(0).toUpperCase() + s.slice(1), ICIV = u => (u.u === 'wild' ? 'wild' : u.crim ? 'crime' : 'leute');
