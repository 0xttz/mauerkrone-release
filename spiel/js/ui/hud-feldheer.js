// Das Aufgebot bei Lodenried. Die Kamera bleibt auch mit ausgewählten Truppen bedienbar.
import { h, I, truppenkopf, txt, att, cls, sty, zeig, kbd, kopf, taste } from './hud-core.js';
import { TPS } from '../data/balance.js';
import { UNITS } from '../data/units.js';
import { verdeckt } from '../sim/army.js';
import { flieht, tauglich, leute } from '../sim/verband.js';
import { wankt } from '../sim/moral.js';
import { RANG } from './hud-info.js';

export function reserveVerbaende(w, me) {
  const vbs = (w?.vb || []).filter(v => v.pl === me && v.n > 0 && v.ph !== 'flieht');
  const fightingAny = vbs.filter(v => v.g !== 'schuetzen' && v.ph === 'gedraenge');
  if (!fightingAny.length) return [];
  const fightingInf = fightingAny.filter(v => v.g === 'fuss');
  const frisch = v => v.g !== 'schuetzen' && v.ph !== 'gedraenge' && v.ph !== 'weicht' && v.ph !== 'sammelt' && !v.oben && !wankt(v) && v.mo >= 50;
  const inf = vbs.filter(v => v.g === 'fuss' && frisch(v));
  const dahinter = fightingInf.length ? inf.filter(v => fightingInf.some(f => (v.mx - f.mx) * (f.mx - f.fx) + (v.mz - f.mz) * (f.mz - f.fz) > 0)) : [];
  if (dahinter.length) return dahinter;
  return inf.length ? inf : vbs.filter(frisch);
}

export const FELDROTTEN = [
  { k: 'spiesse', n: 'Spieße', b: 'pikeman', hat: u => u.u === 'pikeman' || u.u === 'spearman' || u.u === 'halberdier', d: 'Stell die Spieße in die erste Reihe. Sie fangen die Reiter ab; Hellebardiere schlagen aus dem zweiten Glied über sie hinweg.' },
  { k: 'schwerter', n: 'Schwerter', b: 'swordsman', hat: u => u.u === 'swordsman' || u.u === 'maceman' || u.u === 'axeman' || u.u === 'militia' || u.u === 'monk', d: 'Halte die schweren Nahkämpfer an den Flanken bereit. Im Gedränge schützt sie ihre Rüstung.' },
  { k: 'reiter', n: 'Reiter', b: 'knight', hat: u => u.u === 'knight' || u.u === 'lightcav', d: 'Reite den Schützen in die Seite. Leichte Reiter locken und stören; meide die Spitzen der Spieße.' },
  { k: 'bogen', n: 'Bögen', b: 'archer', hat: u => u.u === 'archer' || u.u === 'ranger' || u.u === 'javelin' || u.u === 'firebug', d: 'Lass die Bogenschützen und Plänkler aus der zweiten Reihe auf die anrückenden Truppen schießen.' },
  { k: 'armbrust', n: 'Armbrüste', b: 'xbowman', hat: u => u.u === 'xbowman' || u.u === 'pavisier', d: 'Bolzen durchdringen schwere Rüstung. Pavesenschützen decken sich hinter ihrem Setzschild beim Nachladen.' },
];

export const GEFOLGEROTTEN = [
  { k: 'spiesse', n: 'Spieße', b: 'spearman', hat: u => u.u === 'pikeman' || u.u === 'spearman' || u.u === 'halberdier', d: 'Halten Reiter auf und decken Engstellen mit dem Schild.' },
  { k: 'nahkampf', n: 'Nahkampf', b: 'maceman', hat: u => ['swordsman', 'maceman', 'axeman', 'militia', 'climber'].includes(u.u), d: 'Brechen Sperren, räumen Wehrgänge und schlagen im Gedränge hart zu.' },
  { k: 'bogen', n: 'Bögen', b: 'archer', hat: u => u.u === 'archer' || u.u === 'xbowman' || u.u === 'pavisier', d: 'Schießen aus der zweiten Reihe und über Mauern hinweg.' },
  { k: 'spaeher', n: 'Späher', b: 'ranger', hat: u => u.u === 'ranger' || u.u === 'javelin' || u.u === 'lightcav', d: 'Schnell am Waldrand. Waldschützen bleiben unter Bäumen verborgen, bis sie schießen.' },
  { k: 'helfer', n: 'Begleiter', b: 'medic', hat: u => ['engineer', 'medic', 'monk'].includes(u.u), d: 'Werkmeister und Feldscher. Hinter den Kämpfern halten, nicht in die erste Reihe schicken.' },
];

export const rottenVon = m => m?.feld?.rotten === 'gefolge' ? GEFOLGEROTTEN : FELDROTTEN;

// Beide Feldkarten führen vom eigenen Aufmarsch nach Norden; kleine Gefolgschaften marschieren in jede Richtung.
function alleinVoraus({ w, p, me, karte }, lord) {
  const { o, x, z } = lord, r = UNITS.lord.aura.r;
  if (!lord.path || (o?.k !== 'move' && o?.k !== 'amove') || lord.inside || lord.under || lord.up) return false;
  const feld = !!w.mission?.feld;
  const zielX = (o.n % w.N) + 0.5, zielZ = Math.floor((o.n % w.nav.S) / w.N) + 0.5;
  if (!feld && (z >= p.sz - r || !(zielZ < z))) return false;
  if (w.flags.wx?.k === 'fog') return false;
  const bereit = u => tauglich(u) && !u.inside && !u.up && !u.cl && !u.lk && u.o?.k !== 'flee' && !flieht(w, u);
  if (w.some(x, z, r, u => u.pl === me && bereit(u))) return false;
  // Suchweite der Bogenschützen wie in army.js. Keine Information aus
  // unbekannten Feldern, von getarnten Einheiten oder hinter einer Mauer.
  const fog = karte?.fog, dx = zielX - x, dz = zielZ - z;
  return w.near(x, z, UNITS.archer.rng + 5, me).some(u => (feld ? (u.x - x) * dx + (u.z - z) * dz > 0 : u.z < z) && w.foe(me, u.pl) && bereit(u) &&
    u.u !== 'banner' && !UNITS[u.u].stealth && (!fog || fog[w.idx(u.x, u.z)]) && !verdeckt(w, lord, u));
}

// Die Krone bleibt ein Kameraziel. Nur „Einzeln wählen“ wechselt
// die Auswahl. Der Hinweis folgt der Lage, ohne Meldung, Ton oder eigenen Timer.
function feldkrone(H, oben, blick) {
  const { w, game } = H, titel = h('span'), health = h('span.zahl');
  let mit, allein;
  function eigenerHerr() {
    if (game.world !== w || !H.p.alive) return;
    const u = w.unit(H.p.lordId);
    if (u?.hp > 0 && !u.rm && u.u === 'lord' && u.pl === H.me) return u;
  }
  const gefahr = lord => !w.over && !game.szene && !game.gast && !game.paused && alleinVoraus(H, lord);
  const focus = () => {
    const lord = eigenerHerr();
    if (lord) game.focus(lord.x, lord.z, { dist: 34 });
  };
  blick.set('KeyY', focus);
  const leader = h('button.field-lord', { ui: 'heer:lord', click: focus, tip: () => [
    kopf(titel.textContent, { taste: taste('KeyY') }),
    allein && h('p', 'Feinde voraus. Zieh dich hinter deine Leute zurück.'),
    mit && h('p', 'Der Marschbefehl gilt auch dir. Über „Dein Heer“ kannst du die Truppen ohne dich wählen.'),
    h('p.leise', 'Zeigt deine Position und behält die Auswahl.'),
  ] }, truppenkopf(H, 'lord', 18), titel, health, kbd('KeyY'));
  const einzeln = h('button.field-pick', { ui: 'heer:einzeln', hidden: true, 'aria-label': RANG(H.p) + ' einzeln wählen',
    click: () => {
      const lord = eigenerHerr();
      if (lord && !einzeln.hidden && !game.mode && gefahr(lord)) game.select([lord.id], { einzeln: true });
    },
    tip: () => [kopf(RANG(H.p) + ' einzeln wählen'), h('p', 'Danach mit Rechtsklick hinter die eigenen Reihen zurückziehen.')],
  }, 'Einzeln wählen');
  oben.push(leader, einzeln);

  return () => {
    const lord = eigenerHerr();
    zeig(leader, !!lord);
    if (!lord) return zeig(einzeln, false);
    const ids = game.sel.units, rang = RANG(H.p);
    mit = ids.length > 1 && ids.includes(lord.id);
    allein = gefahr(lord);
    const stand = allein ? 'allein voraus' : mit ? (game.mode ? 'mitgewählt' : 'zieht mit') : '';
    txt(titel, stand ? rang + ' ' + stand : rang);
    cls(leader, 'mit', mit);
    cls(leader, 'allein', allein);
    zeig(einzeln, allein && !game.mode && !(ids.length === 1 && ids[0] === lord.id));
    const value = Math.ceil(100 * lord.hp / lord.mhp) + ' %';
    txt(health, value);
    const hit = lord.hp < lord.mhp && w.t - lord.ht < 6 * TPS;
    cls(leader, 'danger', hit || lord.hp < 0.4 * lord.mhp);
    att(leader, 'aria-label', rang + ' zeigen · ' + value + (stand && ' · ' + stand) + (hit ? ' · unter Angriff' : ''));
  };
}

export function feldheer(H, alle, karten) {
  const { w, game } = H;
  const truppen = h('button', { ui: 'heer:heer', click: () => game.clearSel() }, I('heer'), 'Dein Heer');
  const blick = new Map();
  function ort(id, name, code, ziel, hilfe) {
    const hin = ziel && (() => game.focus(ziel.x, ziel.z, { dist: 46 }));
    if (hin) blick.set(code, hin);
    return h('button', { ui: 'heer:' + id, click: hin, disabled: !ziel, 'aria-label': name + ' zeigen',
      tip: () => [kopf(name, { taste: taste(code) }), h('p', hilfe)] }, I('eye', 18), name, kbd(code));
  }
  const dorf = name => {
    const site = w.map.sites?.find(s => s.name === name);
    if (site) return site;
    // Spielstände enthalten die gebauten Weiler. Die mittlere Kachel entspricht dem Ort auf der Startkarte.
    const b = w.sites?.map(id => w.bld(id)).find(ort => ort?.name === name);
    if (b) return { x: Math.floor(b.cx), z: Math.floor(b.cz) };
    if (w.mission.id === 'field') return name === 'Lodenried' ? w.mission.fail?.[0] : w.mission.goals[0]?.wo;
  };
  const plain = w.mission.battlefield === 'plain', feld = w.mission.feld, ki = w.mission.karteInfo;
  const suedOrt = ki?.suedZiel || dorf('Lodenried') || { x: 72, z: 127, n: 'Lodenried' };
  const mitteOrt = ki?.mitteZiel || { x: 72, z: 72, n: plain ? 'Höhe' : 'Furt' };
  const nordOrt = ki?.nordZiel || dorf(plain ? 'Wachhof' : 'Fährhof') || w.mission.goals[0]?.wo || { x: 72, z: 46, n: plain ? 'Wachhof' : 'Fährhof' };
  const oben = feld?.orte?.length
    ? [truppen, ...feld.orte.map(o => ort(o.id, o.n, o.code, { x: o.x, z: o.z }, o.hilfe))]
    : [truppen,
        ort('lodenried', suedOrt.n || 'Lodenried', 'KeyL', suedOrt, 'Blick auf das Dorf im Süden. Hier darf der Feind nicht durch.'),
        ort(plain ? 'hoehe' : 'furt', mitteOrt.n || (plain ? 'Höhe' : 'Furt'), 'KeyB', mitteOrt, 'Blick auf die Feldmitte zwischen beiden Heeren.'),
        ort(plain ? 'wachhof' : 'faehrhof', nordOrt.n || (plain ? 'Wachhof' : 'Fährhof'), 'KeyN', nordOrt, 'Blick zum Zielhof im Norden.'),
      ];

  const isField = w.mission.id === 'field' || !!w.mission.feldSchlacht;
  const krone = (isField || !!feld) && feldkrone(H, oben, blick);

  const zahl = () => h('b.zahl'), staerke = zahl(), gefallen = zahl(), besiegt = zahl();
  const zeile = (name, wert) => h('.heer-z', name, wert);
  const links = h('.wl', h('.wb.we', I('heer', 64), h('i.wt', { style: { '--team': H.farbe(H.me) } })),
    h('.wn', h('h3', feld?.titel || 'Aufgebot'), zeile('Unter Waffen', staerke), zeile('Gefallen', gefallen), zeile('Feinde besiegt', besiegt)));
  const gruppe = (id, name, bild, filter, hilfe) => h('button.knopf.klein.tat', {
    ui: 'heer:' + id, style: { 'grid-column': '1 / 3' }, tip: typeof hilfe === 'function' ? hilfe : hilfe && (() => [kopf(name), h('p', hilfe)]),
    click: ev => {
      const ids = alle().filter(filter).map(u => u.id);
      if (ids.length) game.select(ev?.shiftKey ? [...game.soldiers, ...ids] : ids, { einzeln: true });
    },
  }, bild && I(bild, 22), name);
  const guarding = u => u.o?.k === 'escort' && u.o.id === H.p.lordId;
  const available = u => u.u !== 'lord' && !guarding(u);
  const guard = isField ? gruppe('guard', 'Leibwache', 'verteidigen', guarding, 'Wählt nur die Leibwache.') : null;
  const free = guard && gruppe('free', 'Ohne Wache', null, available, 'Wählt das Heer mit Bannern. Die Leibwache bleibt bei dir.');
  const reserveBtn = isField ? h('button.knopf.klein.tat', {
    ui: 'heer:reserve', hidden: true, style: { 'grid-column': '1 / 3' },
    tip: () => {
      const n = reserveVerbaende(w, H.me).length;
      return [kopf('Reserve wählen'), h('p', 'Wählt frische, ungebundene Fähnlein deines zweiten Treffens, um sie nachzuschieben oder abzulösen.'), n > 0 && h('p.leise', `${n} Fähnlein bereit`)];
    },
    click: ev => {
      const ids = reserveVerbaende(w, H.me).flatMap(v => leute(w, v).map(u => u.id));
      if (ids.length) game.select(ev?.shiftKey ? [...game.soldiers, ...ids] : ids, { einzeln: true });
    },
  }, I('vb:vor', 18), h('span', 'Reserve wählen')) : null;
  const aufgebot = gruppe('alle', feld?.alle || 'Heer wählen', 'heer', u => u.u !== 'lord' && !u.vip, () =>
    guard && !guard.hidden
      ? [kopf('Heer mit Wache wählen'), h('p', 'Ein neuer Marschbefehl zieht auch die Leibwache ab.')]
      : [kopf(feld?.alle || 'Heer wählen'), h('p', feld ? 'Wählt das ganze Gefolge außer dir und geschützten Gefährten.' : 'Wählt alle Truppen mit ihren Bannern. Du selbst bleibst zurück.')]);
  const banner = gruppe('banner', 'Bannerträger wählen', 'banner', u => u.u === 'banner', 'Halte die Banner in der Nähe der Kämpfer. Sie stärken Angriff und Abwehr.');
  const vip = gruppe('vip', 'Meister Korbinian', 'engineer', u => !!u.vip, 'Meister Korbinian bleibt aus dem Gefecht heraus. Fällt er, scheitert der Zug.');
  const herr = gruppe('herr', RANG(H.p) + ' wählen', 'lord', u => u.u === 'lord', 'Du stärkst die Truppen in deiner Nähe. Fällst du, ist die Schlacht verloren.');
  if (guard) {
    free.style.gridColumn = '1';
    att(free, 'aria-label', 'Heer ohne Wache wählen');
    zeig(free, false);
    guard.style.gridColumn = '2';
    zeig(guard, false);
  }
  const unten = [links, h('.heer-rotten', karten.map(k => k.e)), h('.wt-a.heer-ruf', reserveBtn, free, aufgebot, banner, vip, herr, guard)];
  function tick(units) {
    att(truppen, 'aria-pressed', H.wahl.offen ? 'false' : 'true');
    if (krone) krone();
    if (H.wahl.offen) return;
    if (reserveBtn) {
      const res = reserveVerbaende(w, H.me);
      zeig(reserveBtn, res.length > 0);
      if (res.length) att(reserveBtn, 'aria-label', `Reserve wählen (${res.length} Fähnlein)`);
    }
    if (guard) {
      const active = units.some(guarding);
      zeig(guard, active);
      zeig(free, active);
      att(free, 'aria-disabled', active && !units.some(available) ? 'true' : null);
      sty(aufgebot, 'grid-column', active ? '2' : '1 / 3');
      zeig(aufgebot.firstChild, !active);
      txt(aufgebot.lastChild, active ? 'Mit Wache' : 'Heer wählen');
      att(aufgebot, 'aria-label', active ? 'Heer mit Wache wählen' : null);
      sty(herr, 'grid-column', active ? '1' : '1 / 3');
      txt(herr.lastChild, active ? RANG(H.p) : RANG(H.p) + ' wählen');
    }
    const n = units.filter(u => u.u !== 'lord').length;
    txt(staerke, n);
    txt(gefallen, H.p.stats.lost);
    txt(besiegt, H.p.stats.killed);
    att(aufgebot, 'aria-disabled', n ? null : 'true');
    const hatBanner = units.some(u => u.u === 'banner');
    zeig(banner, !feld || hatBanner);
    att(banner, 'aria-disabled', hatBanner ? null : 'true');
    const vipUnit = units.find(u => u.vip);
    zeig(vip, !!vipUnit);
    if (vipUnit?.nam) txt(vip.lastChild, vipUnit.nam);
    att(vip, 'aria-disabled', vipUnit ? null : 'true');
    att(herr, 'aria-disabled', units.some(u => u.u === 'lord') ? null : 'true');
  }
  return { oben, unten, tick, guarding, taste(code) {
    const hin = blick.get(code);
    if (!hin) return false;
    hin();
    return true;
  } };
}
