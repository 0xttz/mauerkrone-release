// Charakterprofile der Burgherren im Kampf: Schlagkraft, Ausdauer, Leibgarde und Rückzug in den Bergfried.
// Reine Daten, ohne DOM oder Simulation.
export const HERR_PROFIL = {
  meinloh: {
    hp: 1550, dmg: 74, armor: 'plate', stil: 'krieger', label: 'Turnierfechter',
    aura: { r: 10, dmg: 1.22, def: 0.88 },
    garde: { swordsman: 2 },
  },
  zwiesel: {
    hp: 1080, dmg: 58, armor: 'plate', stil: 'brueder', label: 'Die zwei Brüder',
    two: [
      { nam: 'Hartnid von Zwieselburg', vip: 'hartnid', hp: 1180, dmg: 66, ox: -2.0, oz: 0.4 },
      { nam: 'Hadmar von Zwieselburg', vip: 'hadmar', hp: 1040, dmg: 52, ox: 2.0, oz: 0.4 },
    ],
    garde: { maceman: 2, xbowman: 2 },
  },
  ortlieb: {
    hp: 820, dmg: 32, armor: 'mail', stil: 'vogt', label: 'Zinszähler hinter Söldnern',
    zuflucht: 0.65,
    garde: { axeman: 3, pavisier: 2 },
  },
  hiltrud: {
    hp: 1120, dmg: 48, armor: 'leather', stil: 'jaegerin', label: 'Waldkriegerin mit Bogen',
    rng: 14, rdmg: 36, rtype: 'arrow', rcd: 22,
    garde: { ranger: 3, axeman: 2, hound: 2 },
  },
  adelheid: {
    hp: 960, dmg: 38, armor: 'mail', stil: 'hirtin', label: 'Schirmherrin & Heilerin',
    heals: { r: 8, hp: 4, cd: 22 }, zuflucht: 0.55,
    garde: { spearman: 4, monk: 2 },
  },
  richenza: {
    hp: 850, dmg: 34, armor: 'mail', stil: 'kauffrau', label: 'Mietet ihren Stahl',
    zuflucht: 0.65,
    garde: { pavisier: 3, halberdier: 3 },
  },
  volkmar: {
    hp: 1620, dmg: 70, armor: 'plate', stil: 'richter', label: 'Gepanzerter Landvogt',
    aura: { r: 9, dmg: 1.18, def: 0.86 },
    garde: { halberdier: 2, pikeman: 2 },
  },
  gerwig: {
    hp: 1680, dmg: 66, armor: 'plate', stil: 'baumeister', label: 'Festungsmeister',
    garde: { swordsman: 3 },
  },
  eberwin: {
    hp: 1850, dmg: 82, armor: 'plate', stil: 'klopfer', label: 'Schwerer Bergmeister',
    garde: { maceman: 4 },
  },
  irmhild: {
    hp: 1520, dmg: 62, armor: 'plate', stil: 'graefin', label: 'Geduldige Strategin',
    zuflucht: 0.45,
    garde: { swordsman: 4, pavisier: 2 },
  },
  spieler: {
    hp: 1500, dmg: 68, armor: 'plate', stil: 'held', label: 'Bauherr aus dem Firngau',
    aura: { r: 9, dmg: 1.18, def: 0.88 },
    garde: { spearman: 2, maceman: 1 },
  },
};

export const profilVon = lord => HERR_PROFIL[lord] || HERR_PROFIL.spieler;
