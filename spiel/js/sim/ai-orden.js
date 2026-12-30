// Vor dem Gerätebau den Zugang prüfen (Spielidee nach dem Ausmessen vor Kaunas,
// docs/research/setting/05-orden-prussen.md). Nur bei der Musterung, noch vor der Lagerwahl.
import { FRAKTIONEN } from '../data/fraktionen.js';
import { POP_TIP, arrival } from '../data/balance.js';
import { UNITS } from '../data/units.js';
import { kranz } from './ai-belagerung.js';
import { hyp } from './ai-util.js';
import { schirm } from './ai-wesen.js';

// Der Widder fährt mittig bis vor die Flügel (vorsTor). Liegt hier der schmale
// Damm, muss auch das andere Ende der Durchfahrt tatsächlich in den Hof führen.
function damm(w, pl, g, von, hof) {
  if (g.prog < 1 || g.gate.br || g.gate.m === 1) return false;
  const quer = g.rot & 1 ? w.N : 1, achse = g.rot & 1 ? 1 : w.N;
  const [a, b] = w.gateEnds(g.t, g.x, g.z, g.rot);
  for (const [seite, innen] of [[a, b], [b, a]]) {
    // Bei zwei Spuren fällt die Mitte in w.idx auf die höhere Kachelnummer.
    const i = Math.max(...seite);
    if (!w.nav.reach(von, i, pl, true) || !innen.some(j => w.nav.reach(j, hof, pl, true))) continue;
    const schritt = Math.sign(i - Math.max(...innen)) * achse;
    // vorsTor richtet den Widder auf den letzten drei Feldern gerade aus.
    for (let d = 0; d < 3; d++) {
      const j = i + schritt * d;
      if (w.nav.solid[j]) break;
      if (!w.nav.pass(j - quer, pl) && !w.nav.pass(j + quer, pl)) return true;
    }
  }
  return false;
}

// Den echten Bedarf einschließlich Schirm und zweitem Mittel ermitteln.
// Beim Planen weder einkaufen noch die Rücklagen des Hofs antasten.
function bezahlbar(S, F, M, kit) {
  const probe = { M, m: 0 };
  kit(S, probe, F);
  schirm(S, probe);
  let sold = 0, gold = 0, holz = 0, leute = 0;
  for (const [t, n] of Object.entries(probe.need)) {
    sold += UNITS[t].gold * n;
    leute += n;
  }
  for (const e of probe.e) {
    gold += UNITS[e].gold;
    holz += UNITS[e].wood;
  }
  const p = S.p, nachzug = leute - p.idle;
  if (leute && (p.people < 14 || S.mine.length + S.eng.length + 1 + leute > (p.mods.limit || 320))) return false;
  // Die erste Mannschaft muss jetzt frei sein. Für den Rest gilt die
  // normale Sammelfrist (gather), selbst wenn der Zuzug später ausbleibt.
  if (nachzug > 0 && (p.idle < (UNITS[probe.e[0]]?.crew || 0) || p.pop < POP_TIP || p.full ||
      p.people > p.homes || p.born + (nachzug - 1) * arrival(p.pop) > 1500)) return false;
  const fehlt = Math.ceil(holz - S.has('wood'));
  if (fehlt > 0) {
    if (!S.market || S.w.room(S.p.id, 'wood') < fehlt) return false;
    gold += S.price('wood', fehlt);
  }
  return sold + Math.max(leute ? 40 : 0, gold) <= S.has('gold'); // 40 Gold bleiben bei der Aushebung stehen
}

export function ordensgeraet(S, F, ok, bereit, kit, q) {
  const { w, p } = S, profil = FRAKTIONEN.orden;
  if (p.partei !== profil.id || p.ai?.lord !== profil.herr || p.lord !== profil.leiter ||
      w.mission || w.flags.pr || w.flags.lauf || w.flags.heer || w.opt.tagebuch ||
      ok[0] === 'sturm' || !ok.includes('blide') || !ok.includes('mange')) return ok;
  // Auch ohne Tor zählt die bereits für diesen Zug gewählte Burg.
  if (!q?.alive || !w.foe(p.id, q.id) || F.gates.some(b => b.pl !== q.id)) return ok;
  const burg = w.bld(q.keep), heim = w.bld(p.keep);
  if (burg?.pl !== q.id || heim?.pl !== p.id) return ok;
  const von = w.idx(...w.door(heim)), hof = w.idx(...w.door(burg)), nav = w.nav;
  if (!nav.pass(von, p.id) || !nav.pass(hof, p.id)) return ok;
  const zuerst = (...wahl) => [...wahl, ...ok.filter(m => !wahl.includes(m))];
  let M;
  if (nav.reach(von, hof, p.id, true)) {
    // Bleibt die Durchfahrt offen, braucht es kein schweres Gerät. Bei
    // spätem Verrammeln bleiben die Leitern als Rückhalt.
    if (!ok.includes('leiter')) return ok;
    M = zuerst('sturm', 'leiter');
  } else if (F.gates.length === 1 && bereit('tor') && damm(w, p.id, F.gates[0], von, hof)) {
    M = zuerst('tor');
  } else if (ok[0] === 'ebenhoch' || ok[0] === 'blide') {
    // Wie beim Andocken muss der Mauerfuß auf dem Boden erreichbar sein.
    // Auf einem Wehrgang ohne Abstieg steht der Sturmtrupp in einer Sackgasse.
    if (nav.dirty || nav.regions(p.id).bad) return ok;
    const ring = kranz(w, p.id, q.id, von);
    if (!ring.length) return ok;
    if (ok[0] === 'ebenhoch' && ring.some(c => !c.g && nav.reach(von, c.i + c.nx + c.nz * w.N, p.id, true)
        && nav.reach(c.i + nav.S, hof, p.id))) return ok;
    // campSpot und camp wählen Ort und Zelt erst später. Reicht die Blide
    // schon vom üblichen Lagerabstand aus nicht an den zurückliegenden
    // Ring, müssen die Geschütze nach vorn fahren können.
    const abstand = F.r + (F.mnt && S.V.skill > 0.5 ? 31 : 22) + 2;
    const weit = ring.some(c => abstand - hyp(c.x + 0.5, c.z + 0.5, q.sx, q.sz) > UNITS.trebuchet.rng);
    const blide = zuerst('blide', 'mange');
    if (!weit && bezahlbar(S, F, blide, kit)) return blide;
    M = zuerst('mange', ok.includes('stollen') ? 'stollen' : 'sturm');
  } else return ok;
  return bezahlbar(S, F, M, kit) ? M : ok;
}
