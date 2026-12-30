// Vom Lager zur Hauptburg, unabhängig vom Beschussziel und vom Standort des Burgherrn.
// Die Anzeige darf weder das Suchkontingent noch die Wege der Truppen verändern.
const wege = new WeakMap(), prueft = { offen: 0, prueft: true };
function suche(nav) {
  const s = Object.create(nav);
  for (const k of ['st', 'gs', 'from', 'hN', 'hL', 'hE']) s[k] = new nav[k].constructor(nav[k].length);
  s.hE.fill(-1);
  return s;
}

export function heerWeg(w, pl) {
  const H = w.flags.heer;
  if (H?.von !== pl || H.st === 'frei' || w.over || !w.pl[H.gegen]?.alive) return null;
  const { nav } = w;
  let m = wege.get(H);
  if (m?.ver === nav.ver) {
    // Bis zur nächsten Wegekarte keinen gerade verbauten Durchgang mehr anzeigen.
    if (nav.dirty && m.weg.offen && (nav.full || m.weg.art === 'Wehrgang' || nav.chg.some(i => m.pfad.includes(i)))) return prueft;
    return m.weg;
  }
  const team = w.pl[pl].team ?? pl, karte = nav.comp.get(team);
  if (nav.dirty || (karte?.bad && nav.fl <= 0)) return prueft;
  if (!m) wege.set(H, m = { suche: suche(nav) });
  const s = m.suche, V = w.pl[H.gegen], burg = w.bld(V.keep);
  // Fertige Gebietskarte mitlesen. Fehlt sie, nur auf der Kopie rechnen.
  s.recent = [];
  s.comp = new Map();
  if (karte?.bad === 0) s.comp.set(team, { ...karte, to: new Map() });
  const von = s.nearest(...H.lager, pl, -1, 10);
  const bis = s.nearest(...(burg ? w.door({ ...burg }) : [V.sx, V.sz]), pl, -1, 10);
  m.ver = nav.ver;
  m.pfad = von >= 0 && bis >= 0 && s.find(von, bis, pl, { raw: true, force: true });
  m.weg = { offen: m.pfad ? 1 : 0 };
  for (const i of m.pfad || []) {
    const oben = i >= s.S, j = i % s.S, b = w.bld(w.occ[j]);
    if (oben || b?.gate || (w.schuttK[j] & 12) === 4) {
      const art = oben ? 'Wehrgang' : b?.gate ? 'Tor' : 'Bresche';
      m.weg = { offen: 1, art, x: j % w.N + 0.5, z: (j / w.N | 0) + 0.5 };
      break;
    }
  }
  return m.weg;
}
