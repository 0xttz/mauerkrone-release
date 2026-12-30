// Wehrhafter Bergfried, Burgherren-Leibgarden, Zwieselbrüder-Duo und Kasernen-Alarmrufe.
// Rein rechnerisch: kein DOM, kein three.js, voll deterministisch über w.rng.
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { HERR_PROFIL, profilVon } from '../data/burgherren-kampf.js';
import { hyp } from './unit.js';
import { nodeOf, setAnim } from './move.js';
import { orderUnits, shoot, power, rangeOf, verdeckt } from './army.js';

const { max, min } = Math;

export const keepCap = b => 4 + ((b?.lvl || 0) * 2);

// Wendet Charakterwerte eines Burgherrn auf die konkrete Figur an
export function applyLordProfile(pl, u, sub = null) {
  const pr = profilVon(pl.lord);
  u.hp = u.mhp = sub?.hp ?? pr.hp;
  u.nam = sub?.nam || pl.name;
  if (sub?.vip) u.vip = sub.vip;
  if (pr.zuflucht) u.df = pr.df ?? 1;
}

// Liefert ein übersteuertes Einheitenprofil für einen Burgherrn (Nah-/Fernkampf, Aura, Heilung)
export function lordStats(w, u, base) {
  if (u.u !== 'lord') return base;
  const p = w.pl[u.pl], pr = p && HERR_PROFIL[p.lord];
  if (!pr) return base;
  const sub = u.vip && pr.two ? pr.two.find(q => q.vip === u.vip) : null;
  const dmg = sub?.dmg ?? pr.dmg ?? base.dmg;
  const out = { ...base, dmg, armor: pr.armor || base.armor };
  if (pr.aura) out.aura = pr.aura;
  if (pr.rng) { out.rng = pr.rng; out.rdmg = pr.rdmg; out.rtype = pr.rtype; out.rcd = pr.rcd; }
  if (pr.heals) out.heals = pr.heals;
  return out;
}

// Spawnt ein oder zwei Burgherren (Hartnid & Hadmar von Zwieselburg!) samt Leibgarde
export function spawnLordDuoAndGarde(w, pl, x, z) {
  const pr = profilVon(pl.lord);
  if (pl.lord === 'zwiesel' && pl.keep && pr.two) {
    pl.lordIds = [];
    for (const sub of pr.two) {
      const u = w.addSoldier('lord', pl.id, x + sub.ox, z + sub.oz);
      u.sex = pl.sex;
      u.st = 'defend';
      applyLordProfile(pl, u, sub);
      pl.lordIds.push(u.id);
    }
    pl.lordId = pl.lordIds[0];
  } else {
    const u = w.addSoldier('lord', pl.id, x, z);
    u.sex = pl.sex;
    u.st = 'hold';
    if (pl.lord && HERR_PROFIL[pl.lord]) applyLordProfile(pl, u);
    pl.lordId = u.id;
    pl.lordIds = [u.id];
  }

  // Leibgarde nur in Burgschlachten / Gefechten für KI-Burgherren (verhindert frühe Söldner-Rushs,
  // ohne abgezählte Missions-Szenen oder Feldschlachten zu verfälschen)
  const sollGarde = pl.ai && pl.keep && !w.flags?.pr && w.mission?.id !== 'field' && (!w.mission || w.mission?.kind === 'story' && w.mission?.id !== 'm10');
  if (sollGarde && pr.garde) {
    const lead = w.unit(pl.lordId);
    if (!lead) return;
    let i = 0;
    for (const [art, n] of Object.entries(pr.garde)) {
      if (!UNITS[art]) continue;
      for (let k = 0; k < n; k++) {
        const ang = (i * 1.15) - 1.8;
        const rad = 2.0 + ((i / 5) | 0) * 1.1;
        const g = w.addSoldier(art, pl.id, lead.x + Math.sin(ang) * rad, lead.z + Math.cos(ang) * rad, { st: 'defend' });
        g.leibHerr = lead.id;
        g.hx = g.x; g.hz = g.z;
        i++;
      }
    }
  }
}

// Wenn ein Burgherr fällt: Prüft, ob ein Bruder noch lebt (Hartnid & Hadmar)
export function promoteSurvivingLord(w, p) {
  if (!p.lordIds || p.lordIds.length < 2) return false;
  const lebend = p.lordIds.find(id => {
    const u = w.unit(id);
    return u && u.hp > 0 && !u.rm;
  });
  if (!lebend) return false;
  const alt = p.lordId;
  p.lordId = lebend;
  if (alt !== lebend && p.lord === 'zwiesel') {
    const name = w.unit(lebend)?.nam || 'Der andere Bruder';
    w.emit('msg', { pl: 0, id: 'zwieselHalf', lvl: 2, x: w.unit(lebend).x, z: w.unit(lebend).z, txt: `${name} kämpft allein weiter – erst wenn beide Brüder fallen, ist Zwieselburg bezwungen!` });
    w.emit('say', { who: 'zwiesel', key: 'losing', pl: p.id, txt: 'Mein Bruder! – Ich bin noch da! – Jetzt erst recht, und diesmal ohne Streit!' });
  }
  return true;
}

// Echte Verstärkung aus nahen Kasernen und Wachstuben auf Alarm
export function wacheRufen(w, t, angreifer) {
  if (t.pl <= 0 || !angreifer || t.u === 'civ' || t.u === 'wild' || t.u === 'wolf') return;
  for (const b of w.blds) {
    if (b.pl !== t.pl || b.gone || b.prog < 1 || !b.reserve || b.reserve <= 0) continue;
    if (b.t !== 'guardhouse' && b.t !== 'barracks') continue;
    if ((b.alarmT || 0) > w.t) continue;
    const dist = hyp(b.cx - t.x, b.cz - t.z);
    if (dist > 30) continue;
    b.alarmT = w.t + 280;
    const batch = min(b.reserve, b.t === 'barracks' ? 4 : 3);
    b.reserve -= batch;
    const types = b.reserveUnits?.length ? b.reserveUnits : (b.t === 'barracks' ? ['maceman', 'spearman', 'xbowman'] : ['spearman', 'archer']);
    const [dx, dz] = w.door(b);
    const ids = [];
    for (let k = 0; k < batch; k++) {
      const art = types[(b.reserve + k) % types.length];
      if (!UNITS[art]) continue;
      const u = w.addSoldier(art, b.pl, dx + (k % 2 ? 0.45 : -0.45), dz + (k >> 1) * 0.45, { st: 'attack' });
      u.alT = w.t + 260;
      ids.push(u.id);
    }
    if (ids.length) {
      w.sfx('horn_short', b.cx, b.cz, 0.7);
      w.fx('dust', dx, b.y + 0.3, dz, { w: 1.5, d: 1.5 });
      orderUnits(w, { pl: b.pl, ids, o: 'amove', x: angreifer.x, z: angreifer.z, quiet: 1 });
      if (t.pl === 1 && w.mission?.id === 'p01' && !w.flags.p01AlarmSagt) {
        w.flags.p01AlarmSagt = 1;
        w.flags.wacheAlarm = 1;
      }
    }
    break;
  }
}

// Aus dem Bergfried entlassen (bei Zerstörung, Räumen oder zu starker Beschädigung)
export function raeumeKeep(w, b, nurSchuetzen = false) {
  const [dx, dz] = w.door(b);
  let k = 0;
  for (const u of w.units) {
    if (u.inKeep !== b.id) continue;
    if (nurSchuetzen && u.u === 'lord') continue;
    u.inside = 0; u.inKeep = 0;
    const ox = ((k % 3) - 1) * 0.9, oz = ((k / 3) | 0) * 0.9 + 0.4;
    u.x = dx + ox; u.z = dz + oz; u.y = w.hAt(u.x, u.z); u.path = null;
    u.hx = u.x; u.hz = u.z;
    k++;
  }
  b.wache = [];
  if (!nurSchuetzen) b.glocke = 0;
}

export function bergfriedStatus(w, b) {
  if (!b || b.t !== 'keep') return null;
  let schuetzen = 0, herrDrin = 0;
  for (const u of w.units) if (u.inKeep === b.id && u.hp > 0 && !u.rm) {
    if (u.u === 'lord') herrDrin = 1;
    else schuetzen++;
  }
  return { count: schuetzen, max: keepCap(b), glocke: !!b.glocke, herrDrin: !!herrDrin };
}

// Befehle an den Bergfried: Schützen bemannen, räumen oder Sturmglocke läuten
export function bergfriedCmd(w, p, c) {
  if (c.t !== 'bergfried') return null;
  const b = w.bld(c.id);
  if (!b || b.t !== 'keep' || b.pl !== p.id || b.prog < 1) return { ok: false, why: 'Kein eigener Bergfried' };
  if (c.sub === 'glocke') {
    b.glocke = b.glocke ? 0 : 1;
    w.sfx(b.glocke ? 'bell_alarm' : 'bell_small', b.cx, b.cz, 0.9);
    if (b.glocke) {
      w.emit('msg', { pl: p.id, id: 'sturmglocke', lvl: 2, x: b.cx, z: b.cz, txt: 'Sturmglocke! Der Bergfried nimmt Verwundete auf und deckt den Hof.' });
      // Dorfbewohner im Umkreis ziehen sich kurz in Sicherheit zurück
      for (const u of w.near(b.cx, b.cz, 24)) if (u.u === 'civ' && u.pl === p.id && !u.inside && !u.sick) { u.scare = w.t + 260; }
    } else {
      w.emit('msg', { pl: p.id, id: 'sturmglockeAus', lvl: 1, x: b.cx, z: b.cz, txt: 'Die Sturmglocke verstummt. Alle kehren an ihre Arbeit zurück.' });
    }
    return { ok: true };
  }
  if (c.sub === 'raeumen') {
    raeumeKeep(w, b, false);
    return { ok: true };
  }
  if (c.sub === 'besetzen') {
    const maxN = keepCap(b);
    const aktuell = w.units.filter(u => u.inKeep === b.id && u.u !== 'lord' && u.hp > 0 && !u.rm).length;
    let frei = maxN - aktuell;
    if (frei <= 0) return { ok: false, why: 'Die Schießscharten sind voll besetzt' };
    const kands = w.near(b.cx, b.cz, 28)
      .filter(u => u.pl === p.id && (u.u === 'archer' || u.u === 'xbowman' || u.u === 'pavisier') && !u.inKeep && !u.up && !u.under && !u.crew && !u.vb && u.hp > 0 && !u.rm)
      .sort((a, q) => hyp(a.x - b.cx, a.z - b.cz) - hyp(q.x - b.cx, q.z - b.cz));
    if (!kands.length) return { ok: false, why: 'Keine Schützen in der Nähe des Bergfrieds' };
    let n = 0;
    for (const u of kands) {
      if (frei <= 0) break;
      u.inside = b.id; u.inKeep = b.id; u.path = null; u.o = null; u.oq = []; u.tg = 0;
      u.x = b.cx; u.z = b.cz; u.y = b.y + 6.2;
      (b.wache ||= []).push(u.id);
      frei--; n++;
    }
    w.sfx('door', b.cx, b.cz, 0.5);
    return { ok: true, n };
  }
  return { ok: false, why: 'Unbekannter Bergfried-Befehl' };
}

// Jeder Tick (bzw. alle 20–24 Takte): Bergfried-Schießscharten, KI-Zuflucht und Heilung
export function tickBergfried(w) {
  if (w.t % 10 !== 6) return;
  for (const b of w.blds) {
    if (b.t !== 'keep' || b.gone || b.prog < 1 || b.pl < 0 || b.erobert) continue;
    const p = w.pl[b.pl];
    if (!p?.alive) { raeumeKeep(w, b, false); continue; }

    // Wenn der Bergfried stark angeschlagen ist, stürmt die Besatzung hinaus
    if (b.hp < b.mhp * 0.35 || b.burn > 0.72) {
      if (w.units.some(u => u.inKeep === b.id)) raeumeKeep(w, b, false);
      continue;
    }

    // Heilung für Eingeschlossene und Burgherrn in der Nähe bei Sturmglocke
    let schuetzen = 0, lordDrin = null;
    for (const u of w.units) {
      if (u.inKeep !== b.id || u.hp <= 0 || u.rm) continue;
      if (u.u === 'lord') lordDrin = u; else schuetzen++;
      if (u.hp < u.mhp) u.hp = min(u.mhp, u.hp + (b.glocke ? 4 : 2));
    }
    if (b.glocke) {
      const lord = w.unit(p.lordId);
      if (lord && !lord.inKeep && lord.hp > 0 && lord.hp < lord.mhp && hyp(lord.x - b.cx, lord.z - b.cz) < 12) {
        lord.hp = min(lord.mhp, lord.hp + 3);
      }
    }

    // KI-Strategen ziehen sich verwundet in den Bergfried zurück
    if (p.ai) {
      const pr = profilVon(p.lord);
      if (pr.zuflucht && !lordDrin) {
        for (const id of p.lordIds || [p.lordId]) {
          const l = w.unit(id);
          if (l && l.hp > 0 && !l.inKeep && l.hp < l.mhp * pr.zuflucht && hyp(l.x - b.cx, l.z - b.cz) < 18) {
            l.inside = b.id; l.inKeep = b.id; l.path = null; l.o = null; l.oq = []; l.tg = 0;
            l.x = b.cx; l.z = b.cz; l.y = b.y + 6.2;
            b.glocke = 1;
            w.emit('say', { who: p.lord, txt: 'Ins Innere! Die Schießscharten und meine Garde halten sie auf!' });
            break;
          }
        }
      } else if (lordDrin && lordDrin.hp > lordDrin.mhp * 0.85 && !w.someNear(b.cx, b.cz, 18, q => q.mil && w.foe(q.pl, b.pl))) {
        raeumeKeep(w, b, false);
      }
    }

    // Automatische Schießscharten + stationierte Schützen feuern von oben auf nahe Angreifer
    if ((b.cd || 0) > w.t) continue;
    const rng = 20 + (b.lvl || 0) * 2;
    const ziele = w.near(b.cx, b.cz, rng, b.pl).filter(u =>
      u.mil && !u.under && !u.inside && u.hp > 0 && !u.rm && w.foe(b.pl, u.pl) && u.u !== 'wolf'
    ).sort((a, q) => hyp(a.x - b.cx, a.z - b.cz) - hyp(q.x - b.cx, q.z - b.cz));
    if (!ziele.length) continue;

    const schuesse = 1 + (b.lvl || 0) + min(schuetzen, keepCap(b));
    b.cd = w.t + (b.glocke ? 20 : 28);
    const origen = { id: 0, pl: b.pl, x: b.cx, y: b.y + 6.4, z: b.cz, up: 1 };
    for (let k = 0; k < min(schuesse, ziele.length + (schuetzen ? 1 : 0)); k++) {
      const z = ziele[k % ziele.length];
      shoot(w, { ...origen, x: b.cx + ((k % 3) - 1) * 2.1, z: b.cz + ((k / 3) | 0) * 1.6 }, {
        k: b.lvl >= 1 || k < schuetzen ? 'bolt' : 'arrow',
        dmg: b.lvl >= 1 ? 34 : 24,
        tg: z.id,
        h: 0.4,
      });
    }
    if (schuesse > 0) w.sfx('bow', b.cx, b.cz, 0.45);
  }
}

// Leibgardisten bleiben bei ihrem Herrn und fangen frühe Söldner-Rushs sofort ab
export function tickLeibgarde(w, u, d) {
  if (!u.leibHerr) return false;
  const herr = w.unit(u.leibHerr);
  if (!herr || herr.hp <= 0 || herr.rm) { u.leibHerr = 0; return false; }
  if (herr.inKeep) {
    const k = w.bld(herr.inKeep);
    if (k) { u.hx = k.cx + ((u.id % 3) - 1) * 2.5; u.hz = k.cz + 6.2; }
    return false;
  }
  if (!u.o && !u.tg && hyp(u.x - herr.x, u.z - herr.z) > 6.5) {
    u.hx = herr.x + Math.sin(u.id * 1.7) * 2.8;
    u.hz = herr.z + Math.cos(u.id * 1.7) * 2.8;
  }
  return false;
}
