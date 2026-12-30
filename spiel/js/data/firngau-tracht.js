// Nur der Firngau hat diese Besetzung. In der Abschrift fehlen Missionsnummer
// und Truppentyp, die Nummer der eigenen Spielfigur bleibt erhalten.
export function firngauTracht(mission, szene) {
  if (mission === 'm15') return 'feldherr';
  if (mission === 'm14' && szene === 'm14.abgang') return 'krone';
  return /^(lehre[1-4]|p0[1-3]|m0[1-9]|m1[0-4])$/.test(mission) ? 'jung' : null;
}

export function firngauGestalt(u, o, tracht, ich, leute) {
  if (u.id === ich.lordId && u.pl === ich.id) {
    const frau = ich.sex === 'f';
    o.tracht = tracht + (frau ? '-f' : ''); o.seed = 0.42; o.scale = frau ? 0.95 : 1;
    return 'lord';
  }
  if (leute && (u === leute.father || u === leute.korbinian)) {
    o.tracht = 'korbinian'; o.seed = 0.657; o.scale = 1;
    return 'peasant';
  }
  if (leute && (u === leute.steward || u === leute.mechthild)) {
    o.tracht = tracht === 'feldherr' ? 'mechthild-alt' : 'mechthild'; o.seed = 0.535; o.scale = 1;
    return 'peasantF';
  }
  return u.kind;
}
