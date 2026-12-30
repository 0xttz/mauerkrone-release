// Herrschaftsbuch, zweiter Teil: Hof, Heer, Aufträge, Verlauf.
import { rem, h, I, truppenkopf, txt, cls, sty, att, zeig, bild, neu, liste, z0, z1, zk, vz, pz, wochen, knopf, kopf, zeile, fuss, kl } from './hud-core.js';
import * as K from './hud-info.js';
import { kosten, tipTruppe } from './hud-tips.js';
import { linien } from './hud-bild.js';
import { buende } from './hud-buende.js';
import { figur, vorlaeufig, zielstand } from './hud-melden.js';
import { nachwort as dialogue } from './buch.js';
import { KAPITEL } from '../data/preussen/kapitel.js';
import { BURG2 } from '../data/preussen/karten-kap2.js';
import { SZENEN } from '../data/szenen.js';
import { imBett } from '../sim/besatzung.js';
import { measure } from '../sim/mission.js';
import { gilt as matchesBook } from '../sim/wende.js';
import { arms } from './art/index.js';
import { festmahl } from './hud-tafel.js';
import { rankCost, JOUST_WAIT } from '../sim/court.js';
import { heerUnterhalt } from '../sim/people.js';
import { BLD } from '../data/buildings.js';
import { ARMS, GOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';

const seiten = (l, r) => h('.bu-d', h('.bu-l', l), h('.bu-r', r)), titel = (t, ...r) => h('.bu-t', h('h3', t), ...r);

// ---------- Hof ----------
// Show two examples in the row, with the full selection in its existing tooltip.
const highlights = ['kitchen', 'siegeyard', 'guild', 'church', 'tourney', 'stable'];
function rankRow(p, entry, rank) {
  const name = K.RANG(p, rank), locked = rank > p.maxRank;
  const current = rank === p.rank, reached = rank < p.rank;
  const cost = rank > 1 ? entry.need - BAL.RANKS[rank - 2].need : 0;
  const buildings = locked || rank === 1 ? [] : Object.values(BLD).filter(b =>
    b.rank === rank && !b.unbuildable && (!b.partei || b.partei === p.partei) && !p.locked?.includes(b.id));
  const order = b => highlights.includes(b.id) ? highlights.indexOf(b.id) : highlights.length;
  const names = buildings.sort((a, b) => order(a) - order(b)).map(b => b.n);
  const privilege = locked ? '' : rank === 7 ? 'Alle 7 Meisterbriefe wählbar'
    : rank === 8 ? `+${z0(BAL.MAUERKRONE.pop)} Beliebtheit · +${z0(BAL.MAUERKRONE.heerFrei)} Gefolge` : '';
  const tip = () => {
    if (locked) return [kopf(name), zeile('Höchster Rang dieser Partie', K.RANG(p, p.maxRank))];
    const upgrades = [BLD.house, BLD.keep].flatMap(b => b.up.filter(u => u.rank === rank).map(u => u.n));
    return [kopf(name), rank > p.rank && zeile('Aufstieg kostet', z0(cost) + ' Ehre'),
      names.length > 0 && h('p', h('b', 'Bauten ab diesem Rang'), h('br'), names.join(', ')),
      upgrades.length > 0 && zeile('Ausbau', upgrades.join(', ')),
      rank === 6 && zeile('Stehendes Gefolge', `${z0(BAL.heerFrei({ rank: 6 }))} Mann abgabenfrei`),
      rank === 7 && zeile('Vorrecht', 'Alle 7 Meisterbriefe wählbar'),
      rank === 8 && zeile('Mauerkrone', `+${z0(BAL.MAUERKRONE.pop)} Beliebtheit dauerhaft`),
      rank === 8 && zeile('Stehendes Gefolge', `${z0(BAL.heerFrei({ rank: 8 }))} Mann abgabenfrei (+${z0(BAL.MAUERKRONE.heerFrei)})`),
      rank === 8 && zeile('Krönung', `Tugenden +${z0(BAL.MAUERKRONE.virt)}, +${z0(BAL.MAUERKRONE.eventPop)} Beliebtheit (${wochen(BAL.MAUERKRONE.eventWeeks)})`),
      (rank === 1 || rank >= 7) && h('p', entry.d)];
  };
  const show = !locked && (current || rank === p.rank + 1);
  const examples = show && (names.length > 0
    ? h('span.ho-examples', names.slice(0, 2).join(' · '), names.length > 2 && h('b', ' +' + (names.length - 2) + ' weitere'))
    : privilege && h('span.ho-examples', { style: { 'min-width': '0' } }, privilege));
  const status = locked || reached
    ? h('span.ho-status', { role: 'img', 'aria-label': locked ? 'Gesperrt' : 'Erreicht' }, I(locked ? 'lock' : 'haken', 17))
    : h('span.ho-status', current ? 'Dein Rang' : [z0(cost), I('honour', 16)]);
  const state = locked ? '.zu' : current ? '.jetzt' : reached ? '.da' : '';
  return h('li.ho-r' + state, { tip, 'aria-current': current ? 'step' : null },
    h('span.ho-s', rank), h('span.ho-n', name), examples, status);
}

export function hof(H) {
  const { game } = H, T = [], ranks = h('ol.ho-l');
  T.push(() => {
    const p = H.p;
    neu(ranks, [p.rank, p.maxRank, p.sex, p.partei, ...(p.locked || [])].join('|'),
      () => BAL.RANKS.map((entry, i) => rankRow(p, entry, i + 1)));
  });
  const eh = h('b.zahl.vo-w'), je = h('span.leise.zahl'), bk = h('.balken.gold', h('i')), wie = h('span.zahl'), stg = knopf('Aufsteigen', { bild: 'krone', cls: '.haupt', ui: 'act:rank', click: () => { if (game.cmd({ t: 'rank' }).ok) { H.top.tick(); H.buch.frisch(); } } }); T.push(() => { const p = H.p, c = rankCost(p), zu = c && p.rank < p.maxRank; txt(eh, z0(Math.floor(p.honour))); txt(je, p.last?.honour !== undefined ? `zuletzt +${z1(p.last.honour)} je Woche` : ''); sty(bk, '--w', zu ? kl(p.honour / c, 0, 1).toFixed(3) : 1); txt(wie, zu ? `${z0(Math.floor(p.honour))} von ${c} ${K.zumRang(p, p.rank + 1)}` : c ? 'Höchster Rang dieser Partie' : 'Höchster Rang'); att(stg, 'aria-disabled', zu && p.honour >= c ? null : 'true'); cls(stg, 'haupt', zu && p.honour >= c); });
  const tug = Object.entries(BAL.VIRTUES).map(([k, v]) => { const q = h('span.balken.schmal.gold', h('i')), n = h('b.zahl'), e = h('.dk.tu', { tip: () => [kopf(v.n), h('p', v.d), zeile('Ehre je Woche', '+' + z1(H.p.virt[k] * BAL.HONOUR_PER_WEEK))] }, I('virt:' + k, 20), h('span', v.n), q, n); T.push(() => { sty(q, '--w', (H.p.virt[k] / 100).toFixed(3)); txt(n, z0(H.p.virt[k])); }); return e; });
  // Festmahl
  const { fk, fw, fe, fb, tick } = festmahl(H);
  T.push(tick);
  const jw = h('p.ho-w'), jb = knopf('Ausrufen', { bild: 'joust', ui: 'act:joust', click: () => { game.cmd({ t: 'joust' }); T.forEach(f => f()); } }); T.push(() => { const { w, p } = H, wt = (p.joustT ?? -1e9) + JOUST_WAIT - w.t, da = w.count(p.id, 'tourney'); txt(jw, !da ? 'Dafür braucht es einen Turnierplatz.' : p.joust ? `Läuft noch ${Math.ceil((p.joust.end - w.t) / BAL.TPS)} Sekunden.` : wt > 0 ? `Die Rüstungen sind in ${wochen(wt / BAL.WEEK)} wieder geflickt.` : 'Mindestens 16 Ehre, mehr mit eigenen Rittern.'); cls(jw, 'leise', !da || wt > 0); att(jb, 'aria-disabled', !da || p.joust || wt > 0 || p.gold < 90 ? 'true' : null); });
  const tw = h('p.ho-w'); T.push(() => { const { w, p } = H, b = w.blds.find(q => q.pl === p.id && q.t === 'bower' && q.prog >= 1); txt(tw, !b ? 'Dafür braucht es eine Kemenate.' : p.dance ? 'Es wird getanzt.' : `${Math.floor(b.robes || 0)} von ${BLD.bower.job.robes} Gewändern liegen bereit. Sind alle da, beginnt der Tanz von selbst.`); cls(tw, 'leise', !b); });
  // Zünfte
  const Zn = h('b.zahl'), zu = Object.entries(BAL.GUILDS).map(([k, g]) => { const e = h('button.zu-k', { ui: 'guild:' + k, click: () => { if (game.cmd({ t: 'guild', g: k }).ok) T.forEach(f => f()); }, tip: () => [kopf(g.n), h('p', g.d), H.p.guilds[k] ? h('p', h('b', 'Meisterbrief verliehen.')) : h('.tk', kosten(H.p, g.cost))] }, I('guild:' + k, 26), h('b', g.n)); T.push(() => { const p = H.p; cls(e, 'da', !!p.guilds[k]); att(e, 'aria-disabled', p.guilds[k] ? null : !H.w.count(p.id, 'guild') || H.w.has(p.id, g.cost) || Object.keys(p.guilds).length >= frei(p) ? 'true' : null); }); return e; }), frei = p => (p.rank >= 7 ? 7 : Math.max(1, p.rank - 1)); const zt = h('p.leise.bu-n'); T.push(() => { const p = H.p, n = Object.keys(p.guilds).length; txt(Zn, `${n} von ${frei(p)}`); txt(zt, !H.w.count(p.id, 'guild') ? 'Meisterbriefe verleiht das Zunfthaus.' : n < frei(p) ? 'Ein Meisterbrief kostet Gold und Ehre und wirkt für immer.' : 'Weitere Meisterbriefe erst mit höherem Rang.'); });
  return { tick() { for (const f of T) f(); }, el: seiten([titel('Rang und Ehre'), h('.ho-k', h('span', { html: '' }), I('honour', 44), eh, h('.vo-r', je, bk, wie), stg), ranks, h('.unterzeile.vo-u', 'Tugenden, aus denen jede Woche Ehre wächst'), ...tug], [titel('Festmahl', fe), h('.ho-z', h('div', fk, fw), fb), titel('Turnier'), h('.ho-z', jw, h('span.posten.ho-p', I('gold', 18), 90), jb), titel('Tanz in der Kemenate'), tw, titel('Zünfte', Zn), h('.zu-g', zu), zt]) };
}

// ---------- Heer ----------
export function heer(H) {
  const { game } = H, L = h('.he-l.rollen'), T = [], ges = h('b.zahl', {
    tip: () => {
      const u = heerUnterhalt(H.w, H.p);
      if (!u.aktiv) return [kopf('Truppenstärke'), zeile('Obergrenze', z0(H.p.mods.limit || 320))];
      return [kopf('Stehendes Heer'), zeile('Kämpfer im Sold', z0(u.soldaten)),
        zeile('Abgabenfreies Gefolge', `${z0(u.frei)} Mann`),
        u.ueber > 0 && zeile('Heersold je Woche', `−${z1(u.sold)} Gold`),
        u.ueber > 0 && zeile('Tross je Woche', `−${z1(u.kost)} Speisen`),
        H.p.unpaid > 0 && h('p', h('b', 'Ausstehender Heersold drückt die Stimmung.')),
        fuss('Ab Markgraf und Fürst wächst das freie Burggefolge.')];
    },
  }), leer = h('p.leise', 'Noch keine Truppen. Bisher hat das allen gefallen.');
  const schiff = H.w.mission?.id === 'mb9' && H.me === 0 && H.w.opt.schiffskinder;
  const zl = g => { const u = g.u === schiff ? K.art(H.w, g.u) : UNITS[g.u], n = h('b.zahl'), b = h('span.balken.schmal.gut', h('i')), v = h('span.leise'), e = h('button.he-z', { click: ev => { game.select(e.g.ids, { add: ev.shiftKey }); const q = H.w.unit(e.g.ids[0]); if (q && !ev.shiftKey) { game.focus(q.x, q.z); } }, tip: () => [...tipTruppe(H, g.u), fuss('Klicken: alle wählen. Mit Umschalttaste: zur Auswahl dazu.')] }, truppenkopf(H, g.u, 30), n, h('span.he-n', u.n), b, v); e.stell = g => { e.g = g; txt(n, g.ids.length); txt(e.querySelector('.he-n'), g.ids.length > 1 ? u.pl : u.n); const f = g.hp / g.mhp; sty(b, '--w', f.toFixed(3)); cls(b, 'gut', f > 0.6); cls(b, 'gold', f <= 0.6 && f > 0.3); cls(b, 'schlecht', f <= 0.3); let ob = 0; for (const id of g.ids) if (H.w.unit(id)?.up) ob++; txt(v, ob ? `${ob} auf der Mauer` : ''); }; return e; };
  const alle = f => H.w.units.filter(u => u.pl === H.me && u.mil && u.hp > 0 && u.u !== 'hound' && f(u)).map(u => u.id), kn = [knopf('Feldheer', { bild: 'heer', click: () => { game.select(alle(u => !u.up && !u.crew && !UNITS[u.u].engine && u.u !== 'lord')); }, tip: () => [kopf('Feldheer wählen'), h('p', 'Alle, die nicht auf der Mauer stehen und kein Gerät bedienen.')] }), knopf('Verletzte', { bild: 'leben', click: () => game.select(alle(u => u.hp < u.mhp * 0.5 && u.u !== 'lord')), tip: () => [kopf('Verletzte wählen'), h('p', 'Alle, denen mehr als die Hälfte ihrer Kraft fehlt. Der Feldscher wartet.')] }), knopf('Mauerwache', { bild: 'mauer', click: () => game.select(alle(u => u.up && !u.crew)), tip: () => [kopf('Mauerwache wählen'), h('p', 'Alle, die auf Mauern und Türmen stehen.')] })];
  const W = ARMS.map(g => { const n = h('b.zahl'), e = h('span.vorr', { tip: () => [kopf(GOODS[g].n), h('p', `Benötigt von: ${Object.values(UNITS).filter(u => u.kit?.[g]).map(u => u.pl).join(', ')}.`)] }, I(g, 22), n); T.push(() => { const v = Math.floor(H.p.goods[g]); txt(n, v); cls(e, 'leer', v < 1); }); return e; }), pf = h('b.zahl'); T.push(() => txt(pf, H.w.blds.reduce((a, b) => a + (b.pl === H.me ? b.horses || 0 : 0), 0)));
  const TO = h('.he-t'), tz = b => {
    const ort = K.torname(H.w, b), name = ort || BLD[b.t].n;
    // Bei mehreren gleichartigen Toren muss die Sprachausgabe auch den Ort nennen.
    const ziel = ort || `${name} bei Kachel ${Math.floor(b.cx)}, ${Math.floor(b.cz)}`;
    const sprung = h('button.be-k', { 'aria-label': ziel, click: () => { game.selectBld(b.id); game.focus(b.cx, b.cz); } }, I('tor', 20), h('span', name));
    const s = h('span.leise'), e = h('.to-z', sprung, s, h('.wahl.eng', ['auto', 'offen', 'zu'].map((t, m) => {
      const q = h('button', { click: () => { game.cmd({ t: 'gate', id: b.id, m }); e.stell(b); }, 'aria-label': (m === 0 ? 'automatisch' : t) + ' · ' + ziel }, t);
      q.m = m; return q;
    })));
    e.stell = b => {
      txt(s, b.gate.cap >= 0 && b.gate.cap !== b.pl ? 'vom Feind besetzt' : b.gate.open > 0.5 ? 'steht offen' : 'ist zu');
      for (const q of e.lastChild.children) att(q, 'aria-pressed', b.gate.m === q.m ? 'true' : 'false');
    };
    return e;
  }, torl = h('p.leise', 'Noch kein Tor. Dann ist die ganze Mauer eines.');
  // Auch unter den fünf Toren der Marienburg muss eine Meldung ganz zu lesen sein.
  const geg = H.w.pl.some(q => q.id !== H.me && q.goods), KU = h('.ku.rollen', { style: { 'min-height': '3rem' } });
  // Wie auf der Minikarte zählt die Kachel in der Mitte. Die Nebelmaske ist optional.
  const bekannt = (x, z) => {
    const { w } = H, fog = H.karte?.fog;
    return Number.isFinite(x) && Number.isFinite(z) && w.inside(x, z) && (fog?.length !== w.N * w.N || !!fog[w.idx(x, z)]);
  };
  // In „Drei Werke“ entsteht die Burg erst im Aufbau. Der letzte Aufbauort ist die Stadt.
  // Nur eine eindeutige Hauptburg zählt. null = nachweislich gefallen, undefined = keine Auskunft.
  const burg = q => {
    if (!q.alive) return;
    const { w } = H, k = w.bld(q.keep);
    let b = k;
    if (k?.t !== 'keep' || k.pl !== q.id) {
      const burgen = w.blds.filter(a => a.t === 'keep' && a.pl === q.id && !a.gone);
      if (burgen.length > 1) return;
      b = burgen[0];
    }
    if (!b) {
      // Beim Einsturz bleibt die ID erhalten. Bei nachträglich gesetzten Burgen bleibt nur die Drehung kr.
      if (!k && (q.keep > 0 ? bekannt(q.sx, q.sz) : q.kr != null && !H.karte?.fog)) return null;
      return;
    }
    if (!bekannt(b.cx, b.cz) || game.stage?.geheim?.(b)) return;
    return b.gone || b.hp <= 0 ? null : b;
  };
  const kz = q => {
    const { w } = H, F = figur(H, q.id), z = h('span.leise.zahl'), s = h('b.ku-s');
    const schild = q.arms || F.arms || H.wappen(q);
    // Das ältere „lion“ der Kreuzfahrer bezeichnet den einfachen Löwen im Wappenbuch.
    const wappen = schild.charge === 'lion' ? { ...schild, charge: 'loewe' } : schild;
    const e = h('button.ku-z', {
      style: { 'outline-offset': '-.125rem', '--fokus': 'var(--lasur)' },
      click: () => {
        if (!e.isConnected || game.world !== w || game.gast || game.szene) return;
        const b = burg(q);
        if (!b) return;
        H.buch.zu();
        game.focus(b.cx, b.cz);
      },
      tip: () => burg(q) && [kopf(F.n), !!q.lordId && zeile('Rang', K.RANG(q)), fuss('Zur Hauptburg springen.')],
    }, h('span.wapp', { html: rem(arms(wappen, { size: 28 })) }),
    h('span.ku-t', h('span.he-n', F.n), z), s);
    e.stell = q => {
      const { p } = H, b = burg(q), freund = w.friend(q.id, p.id);
      // Bartenstein ist eine befestigte Siedlung ohne Hauptgebäude. Ein Feldlager ist keine Burg.
      const heim = burg(p) ?? (w.mission?.id === 'mb2' && p.id === 0 ? { cx: BURG2.x, cz: BURG2.z } : null);
      let m = 0, g = 0, vor = 0;
      for (const u of w.units) {
        if (u.pl !== q.id || !u.mil || u.u === 'lord' || u.hp <= 0 || u.rm || u.inside || u.under || !bekannt(u.x, u.z)) continue;
        if (UNITS[u.u].engine) g++; else m++;
        if (heim && (u.x - heim.cx) ** 2 + (u.z - heim.cz) ** 2 < 1600) vor++;
      }
      const lage = [];
      if (m) lage.push(m === 1 ? 'Ein Kämpfer' : z0(m) + ' Kämpfer');
      if (g) lage.push(g === 1 ? 'Ein Gerät' : z0(g) + ' Geräte');
      if (!m && !g) lage.push('Keine Truppen in Sicht');
      if (b) lage.push(b.mhp > 0 && Number.isFinite(b.hp) ? 'Hauptburg ' + pz(b.hp / b.mhp) : 'Hauptburg');
      if (b === null) lage.push('Hauptburg zerstört');
      txt(z, q.alive ? lage.join(' · ') : 'Das Banner ist eingeholt.');
      txt(s, !q.alive ? 'besiegt' : freund ? 'verbündet' : vor > 2 ? `${vor} vor deiner Burg` : '');
      cls(s, 'minus', q.alive && !freund && vor > 2);
      cls(e, 'fertig', !q.alive);
      att(e, 'disabled', !b);
      att(e, 'aria-description', b ? 'Zur Hauptburg springen' : null);
      sty(e, 'pointer-events', b ? '' : 'none');
    };
    return e;
  };
  const gefecht = game.setup?.kind === 'skirmish' && !game.setup.fehde && !H.w.mission && !H.p.fieldArmy;
  const bund = geg && gefecht ? buende(H) : null;
  const mau = h('b.zahl'), mk = h('b.zahl'), pr = h('b.zahl'), zt = [0, 0]; const tick = () => { const { w, p } = H, ids = w.units.filter(u => u.pl === p.id && u.mil && u.hp > 0).map(u => u.id), G = K.gruppen(w, ids); liste(L, G, g => g.k, zl, (e, g) => e.stell(g)); zeig(leer, !G.length); txt(ges, `${ids.length} von ${p.mods.limit || 320}`); for (const f of T) f(); const GT = w.blds.filter(b => b.pl === p.id && b.gate && b.prog >= 1); liste(TO, GT, b => b.id, tz, (e, b) => e.stell(b)); zeig(torl, !GT.length); if (w.t !== zt[0] || !zt[1]) { zt[0] = w.t; zt[1] = 1; let n = 0, k = 0; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === p.id) { n++; if (w.whp[i] < w.wallHp(i) * 0.67) k++; } txt(mau, z0(n)); txt(mk, z0(k)); cls(mk, 'minus', k > 0); } txt(pr, z0(p.pr || 0)); if (bund) bund.tick(); else if (geg) liste(KU, w.pl.filter(q => q.id !== p.id && q.goods), q => q.id, kz, (e, q) => e.stell(q)); };
  const truppen = [titel('Truppen', ges), h('.he-k', kn)];
  if (schiff) {
    // Das Überlebensziel zählt auch die Kranken. Die Auswahl darunter bleibt auf das Heer beschränkt.
    const ziel = { k: 'units', u: schiff }, stand = h('p.he-sk');
    truppen.push(stand);
    T.push(() => {
      const [leben] = measure(H.w, ziel), krank = imBett(H.w, schiff);
      txt(stand, `${leben} ${leben === 1 ? 'Schiffskind lebt' : 'Schiffskinder leben'} · ${leben - krank} im Heer · ${krank} in der Firmarie`);
    });
  }
  truppen.push(L, leer);
  const kammer = [titel('Rüstkammer'), h('.vr.viele', W, h('span.vorr', { tip: () => [kopf('Pferde'), h('p', 'Gesattelt im Stall, bereit für Ritter.')] }, I('horse', 22), pf))];
  const tore = [titel('Tore'), TO, torl];
  const mauern = [titel('Mauern'), h('.be-s', h('span', h('span.leise', 'Mauerstücke'), mau), h('span', h('span.leise', 'rissig'), mk), h('span', h('span.leise', 'Burgpracht'), pr))];
  if (!bund) return { tick, el: seiten(truppen, [kammer, tore, mauern, geg && titel('Kundschafter melden'), geg && KU]) };
  const kopfzeile = titel('Kundschafter melden', bund.frist);
  sty(kopfzeile, 'flex-wrap', 'wrap');
  const el = seiten([truppen, kammer, mauern], [kopfzeile, bund.el, tore]);
  // Auf niedrigen Buchseiten bleiben beide Spalten unabhängig erreichbar, auch mit acht Bannern.
  sty(el, 'min-height', '0');
  sty(el, 'padding-block', 'clamp(.375rem, 10cqh - 2rem, .875rem)');
  sty(el, '--fokus', 'var(--lasur)');
  sty(L, 'flex', '0 1 auto');
  sty(L, 'min-height', '2.375rem');
  sty(torl, 'margin', '0');
  for (const spalte of el.children) {
    spalte.classList.add('rollen');
    sty(spalte, 'padding-right', '.3125rem');
  }
  return { tick, el };
}

// ---------- Aufträge ----------
function spokenLines(shots, matches) {
  const lines = [];
  for (const shot of shots || []) {
    if (!shot.who || (shot.wenn && !matches(shot.wenn))) continue;
    const text = Array.isArray(shot.txt) ? shot.txt.find(option => matches(option.wenn))?.txt : shot.txt;
    if (typeof text === 'string' && !text.includes('{')) lines.push({ ...shot, txt: text });
  }
  return lines;
}

function storyPage(H, mission, chapter, rest) {
  const opening = SZENEN[mission.id + '.auftakt'];
  const section = chapter ? 'Kapitel ' + chapter.nr : 'Firngau';
  // Read Firngau choices from the start of this mission, as in the briefing.
  const atStart = condition => !chapter && matchesBook(condition, H.w.opt?.buch?.notiz);
  const openingLines = opening?.platz === 'auftakt' ? spokenLines(opening.bilder, atStart) : [];
  const pages = [{
    title: !chapter && openingLines.length && opening.n ? opening.n : 'Zu Beginn',
    lines: openingLines.length ? openingLines : spokenLines(mission.intro, atStart),
  }];

  // Flags can precede playback. Only completed scenes in this run unlock a page.
  for (const id of H.game.sceneJournal || []) {
    const scene = SZENEN[id];
    if (!scene || (scene.platz || 'mitte') !== 'mitte') continue;
    // Playback already checked the scene's gate. Never infer mutable choices or their fallback lines.
    const unlocked = c => c && (c === scene.wenn || (c.k === 'buch' && c.b && H.w.flags?.buch?.[c.b] === c.v));
    const lines = spokenLines(scene.bilder, unlocked);
    // Keep the place, never substitute today's date for an earlier scene.
    const caption = scene.zaehl?.replace('{ort}', scene.ort || H.w.map?.name || '{ort}').replace(/(?:, | · )\{monat\} \{jahr\}\.?$/, '');
    if (lines.length) pages.push({ title: scene.n || 'Rückblick', caption, lines });
  }

  const title = h('h3'), story = h('div');
  const body = h('.au-l.rollen.au-opening', { tabindex: 0 }, story, rest);
  const buttons = pages.length === 1 ? [] : pages.map((page, i) => {
    const label = !i ? 'Beginn' : pages.length === 2 ? 'Rückblick' : i;
    return h('button', { click: () => show(i), title: page.title, 'aria-label': i ? label + ' – ' + page.title : page.title }, label);
  });
  function show(index) {
    const { title: name, caption, lines } = pages[index];
    txt(title, name);
    att(body, 'aria-label', index ? name : 'Ausgangslage');
    buttons.forEach((button, i) => att(button, 'aria-pressed', String(i === index)));
    story.replaceChildren();
    if (!index && chapter) story.append(h('p', 'Du bist ', h('b', chapter.du), '. ', chapter.t));
    else if (caption && !caption.includes('{')) story.append(h('p.leise', caption));
    story.append(h('.nw', lines.map(r => {
      const quote = h('q', r.txt.replace(/^„(.*)“$/, '$1'));
      // A caption can mask the speaker. Never attach the original portrait to an alias.
      if ((index || !chapter) && r.name != null && r.name !== figur(H, r.who).n) return h('p', r.name && h('b', r.name), ' ', quote);
      return dialogue(H, [{ who: r.who, mood: r.miene || r.mood, txt: quote }]).firstElementChild;
    })));
    body.scrollTop = 0;
  }
  show(pages.length - 1);
  const nav = buttons.length ? h('.wahl.eng', { role: 'group', 'aria-label': section }, buttons)
    : h('span.unterzeile', section);
  return [h('.bu-t', title, nav), body];
}

export function auftraege(H) {
  const { game } = H, Q = h('.au-q'), M = () => H.w.mission, noq = h('p.leise', 'Der Herzog wünscht gerade nichts. Das hält erfahrungsgemäß nicht lange.');
  const zl = g => { const s = h('span.siegel'), z = h('b.zahl'), b = h('i.lin', h('i')), name = h('b'), hint = h('p.leise'), e = h('.au-z', s, h('.au-m', h('.au-r', name, z), b, hint, g.opt && h('span.kuer-m', g.weg ? 'Anderer Weg' : 'Kür'))); e.stell = g => { txt(name, g.txt || 'Auftrag'); txt(hint, g.hint || ''); zeig(hint, !!g.hint); const q = zielstand(H.w, g); const zu = !!g.done && !vorlaeufig(H.w, g); cls(e, 'fertig', zu); txt(z, zu ? 'erledigt' : q.t); zeig(b, q.f !== null); if (q.f !== null) sty(b, '--w', q.f.toFixed(3)); }; return e; };
  const qz = q => { const z = h('b.zahl'), b = h('i.lin', h('i')), f = h('span.zahl'), li = knopf('Liefern', { bild: 'haken', cls: '.haupt', click: () => { game.cmd({ t: 'quest', id: q.id, ok: 1 }); tick(); } }), ab = knopf('Ablehnen', { cls: '.still', click: () => { game.cmd({ t: 'quest', id: q.id, ok: 0 }); tick(); } }), e = h('.au-b.pergament', h('.au-r', I(q.g, 30), h('b', `${z0(q.n)} ${K.ware(q.g)}`), z), b, h('p', 'Der Hof zahlt ', h('b.zahl', z0(q.gold)), ' Gold und ', h('b.zahl', z0(q.honour)), ' Ehre.'), h('.au-f', h('span.leise', I('sanduhr', 16), 'Frist: ', f), h('.luft'), ab, li)); e.stell = q => { const v = Math.min(q.n, H.p.goods[q.g]); txt(z, `${z0(Math.floor(v))} / ${z0(q.n)}`); sty(b, '--w', (v / q.n).toFixed(3)); txt(f, wochen(Math.max(0, q.t - H.w.t) / BAL.WEEK)); att(li, 'aria-disabled', v < q.n ? 'true' : null); }; return e; };
  const G = h('.au-g'), gz = q => { const F = figur(H, q.id), s = h('span.leise'), e = h('button.he-z', { click: () => game.focus(q.sx, q.sz) }, h('i.farb', { style: { background: H.farbe(q.id) } }), h('span.he-n', F.n), s); e.stell = q => { txt(s, !q.alive ? 'besiegt' : H.w.friend(q.id, H.me) ? 'verbündet' : H.buch.feld ? 'feindlich' : K.RANG(q)); cls(e, 'fertig', !q.alive); }; return e; }, geg = H.w.pl.some(q => q.id !== H.me && q.goods);
  const S = game.setup?.mission;
  const chapter = S && game.setup.kind === 'marienburg' && S.id === M()?.id && KAPITEL.find(k => k.nr === S.kapitel);
  const campaign = S?.kind === 'story' && game.setup.kind === 'campaign' && S.id === M()?.id;
  const story = chapter || campaign;
  const L = h(story ? 'div' : '.au-l.rollen');
  const orders = titel('Bestellungen');
  const priority = g => g.done && !vorlaeufig(H.w, g) ? 2 : g.opt && !g.weg ? 1 : 0;
  const tick = () => {
    // New objectives arrive during play. Keep them ahead of optional and completed tasks.
    const goals = (M()?.goals || []).filter(g => !g.aus && (!campaign || (!g.geheim && !g.hidden)));
    if (campaign) goals.sort((a, b) => priority(a) - priority(b));
    liste(L, goals, g => g, zl, (e, g) => e.stell(g));
    liste(Q, H.p.quests || [], q => q.id, qz, (e, q) => e.stell(q));
    if (story) zeig(orders, !!H.p.quests?.length);
    else zeig(noq, !H.p.quests?.length);
    if (geg) liste(G, H.w.pl.filter(q => q.id !== H.me && q.goods), q => q.id, gz, (e, q) => e.stell(q));
  };
  const neighbours = geg ? [titel(H.buch.feld ? 'Fremde Banner' : 'Burgherren der Gegend'), G] : [];
  const tips = S?.tips?.length ? h('.au-t', h('.unterzeile', 'Guter Rat'), S.tips.map(t => h('p', t))) : null;
  const tasks = story ? h('.au-l.rollen.au-tasks', { tabindex: 0, 'aria-label': 'Missionsziele' }, L, tips) : [L, tips];
  const right = story ? storyPage(H, S, chapter, [orders, Q, neighbours]) : [orders, Q, noq, neighbours];
  return { tick, el: seiten([titel(S?.n || 'Aufgaben'), S?.sub && h('p.leise', S.sub), !M() && (geg ? h('p', 'Besiege die Burgherren der Gegend. Wer zuletzt noch ein Banner auf der Hauptburg hat, gewinnt.') : h('p.bu-frei', I('sandbox', 112), 'Hier gibt niemand Befehle außer dir. Genieße es.')), tasks].filter(Boolean), right) };
}

// ---------- Verlauf ----------
export function verlauf(H) {
  const { game, w } = H, art = ['Beliebtheit', 'Volk', 'Gold', 'Speisen', 'Heer', 'Ehre, insgesamt'];
  const feld = H.buch?.feld;
  const stand = h('span.leise.zahl'), G = h('.ve-g.rollen', { style: { 'scrollbar-gutter': 'auto' } });
  const C = h('.ve-c.rollen', {
    style: { position: 'relative', 'overflow-anchor': 'none', '--fokus': 'var(--lasur)' }, role: 'region', 'aria-label': 'Chronik',
    on: { keydown(e) {
      // Im Buch blättern, ohne zugleich die Kamera zu bewegen oder den letzten Alarm aufzurufen.
      if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End|Space|Enter)$/.test(e.code)) e.stopPropagation();
      if (e.repeat && (e.code === 'Enter' || e.code === 'Space')) e.preventDefault();
    } },
  });
  const leer = h('p.leise', 'Noch steht hier nichts. Das wird sich ändern.');
  let nWochen = -1, letzteWoche, nMeldungen = -1, letzteMeldung;

  function kurven(X) {
    txt(stand, X.length ? H.datum(X.at(-1)[0]) : '');
    if (feld) {
      // Die Wochenzählung umfasst alle militärischen Einheiten, auch die Heerführung.
      const t = 'Heeresstärke mit Heerführung', werte = X.map(r => [r[0], r[5]]);
      G.replaceChildren(h('figure.ve-f', { style: { 'grid-column': '1 / -1' } }, h('figcaption', t),
        X.length < 2 ? h('p.leise', 'Nach zwei Wochen kannst du die Stärke deines Heeres vergleichen.')
          : linien([{ n: t, farbe: '#2c63ad', werte }], {
            w: 440, h: 196, titel: t + ' · ' + z0(werte.at(-1)[1]), xt: x => H.datum(x), xm: H.jahresmarken(X),
          })));
      return;
    }
    if (X.length < 2) {
      G.replaceChildren(h('p.bu-frei', { style: { 'grid-column': '1 / -1' } }, I('kap:keep', 112), 'Nach zwei Wochen zeigen die Kurven, wie sich deine Burg entwickelt.'));
      return;
    }
    const xm = H.jahresmarken(X);
    G.replaceChildren(...art.map((t, i) => {
      const werte = X.map(r => [r[0], r[i + 1]]);
      const o = i === 0 ? { min: 0, max: 100, marke: [50, 'Kippt bei 50'] } : {};
      return h('figure.ve-f', h('figcaption', t), linien([{ n: t, farbe: '#2c63ad', werte }],
        { w: 296, h: 134, rechts: 62, titel: t + ' · ' + z0(werte.at(-1)[1]), xt: x => H.datum(x), xm, ...o }));
    }));
  }

  function ort(q) {
    return (q.pl === undefined || q.pl === game.me) && Number.isFinite(q.x) && Number.isFinite(q.z) &&
      w.inside(q.x, q.z) && typeof game.stage?.rig?.goto === 'function';
  }
  function eintrag({ q, M }) {
    const hin = ort(q), datum = h('span.leise.zahl');
    const e = h((hin ? 'button' : 'div') + '.ve-z.s' + q.lvl, hin ? {
      style: { 'outline-offset': '-.125rem' }, title: 'Ort zeigen',
      click: () => {
        if (e.isConnected && game.world === w && !game.gast && !game.szene && ort(q) && game.log.includes(q)) game.focus(q.x, q.z);
      },
    } : {}, I(M.bild || 'hinweis', 20), h('span', { style: { flex: 1 } }, datum, M.txt), hin && I('ort', 16));
    e.q = q;
    e.datum = datum;
    return e;
  }
  function chronik(log) {
    const gruppen = new Map(), zeilen = [], fokus = document.activeElement, drin = C.contains(fokus);
    let ersatz;
    for (const q of log.slice(-120).reverse()) {
      const M = q.txt ? q : q.id?.startsWith('szene:')
        ? { txt: SZENEN[q.id.slice(6)]?.n || 'Zwischenszene', bild: 'auftrag' } : K.meldung(q, H.p);
      const key = ort(q) ? q.x + '|' + q.z + '|' + M.txt : '|' + M.txt;
      const alt = gruppen.get(key);
      if (alt && alt.q.t - q.t < BAL.WEEK * 8) {
        alt.n++;
        if (drin && fokus.q === q) ersatz = alt.q;
        continue;
      }
      const z = { q, M, n: 1 };
      gruppen.set(key, z);
      zeilen.push(z);
    }

    // Oben folgt das Buch den Meldungen. Beim Nachlesen bleibt dieselbe Zeile am selben Ort.
    const oben = C.scrollTop;
    let anker, y;
    if (oben > 0) {
      const bleibt = new Set(zeilen.map(z => z.q));
      anker = Array.from(C.children).find(e => bleibt.has(e.q) && e.offsetTop + e.offsetHeight > oben);
      if (anker) y = anker.offsetTop - oben;
    }
    zeig(leer, !log.length);
    liste(C, zeilen, z => z.q, eintrag, (e, { q, M, n }) => {
      const datum = H.datum(q.t) + (n > 1 ? `, ${n}-mal` : '');
      txt(e.datum, datum);
      if (e.tagName === 'BUTTON') att(e, 'aria-label', datum + ' · ' + M.txt + ' · Ort zeigen');
      const aktuell = q === letzteMeldung;
      att(e, 'aria-current', aktuell ? 'true' : null);
      sty(e, 'background-color', aktuell ? 'var(--mulde)' : '');
    });
    att(C, 'tabindex', !C.querySelector('button') && C.scrollHeight > C.clientHeight ? '0' : '-1');
    if (anker) C.scrollTop = anker.offsetTop - y;
    if (drin && document.activeElement !== fokus) {
      // Beim Zusammenfassen kann der Eintrag ganz nach oben, außerhalb des Blickfelds rücken.
      const ziel = C.contains(fokus) ? fokus : Array.from(C.children).find(e => e.q === ersatz);
      const sichtbar = ziel && ziel.offsetTop + ziel.offsetHeight > C.scrollTop && ziel.offsetTop < C.scrollTop + C.clientHeight;
      (sichtbar ? ziel : C).focus({ preventScroll: true });
    }
  }
  function tick() {
    // Beide Reihen bekommen neue Einträge, auch wenn ihre Länge gleich bleibt.
    const X = H.p.hist, L = game.log;
    if (X.length !== nWochen || X.at(-1) !== letzteWoche) {
      nWochen = X.length; letzteWoche = X.at(-1); kurven(X);
    }
    if (L.length !== nMeldungen || L.at(-1) !== letzteMeldung) {
      nMeldungen = L.length; letzteMeldung = L.at(-1); chronik(L);
    }
  }
  return { tick, el: h('.ve', h('div', titel('Verlauf', stand), G), h('div', titel('Chronik'), leer, C)) };
}
void bild; void zk; void vz; void pz;
