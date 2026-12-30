// Welcher errechnete Klang einspringt, wenn das ganze Verzeichnis der Aufnahmen fehlt, etwa auf einer Seite, die ohne assets/klang ausgeliefert wird.
// Dieselben Angaben stehen in assets/klang/klang.json (alt, altvol, Gruppe, Vorrang). tests/klang.mjs prüft, dass beide übereinstimmen.
export const ERSATZ = {
  arrow_earth: { alt: 'arrow_hit', altvol: 0.6, g: 'treffer', p: 2, max: 4, gap: 0.03 },
  arrow_fly: { alt: 'throw', altvol: 0.5, g: 'schuss', p: 2, max: 3, gap: 0.09 },
  bell_alarm: { alt: 'bell_small', g: 'glocke', p: 8, max: 1, gap: 3 },
  bridge: { alt: 'gate_open', g: 'geraet', p: 7, max: 2, gap: 0.2 },
  campfire: { alt: 'fire_loop', altvol: 0.5, g: 'feuer', p: 1, max: 4 },
  charge: { alt: 'cheer', g: 'volk', p: 7, max: 1, gap: 4 },
  crumble: { alt: 'stone_fall', altvol: 0.35, g: 'einsturz', p: 2, max: 3, gap: 0.12 },
  gate_break: { alt: 'collapse', altvol: 0.8, g: 'einsturz', p: 8, max: 2, gap: 0.2, duck: 1.2 },
  ladder_hit: { alt: 'ladder', g: 'geraet', p: 5, max: 3, gap: 0.05 },
  mail: { alt: 'sword_c', g: 'nahkampf', p: 4, max: 4, gap: 0.03 },
  panic: { alt: 'boo', g: 'volk', p: 6, max: 1, gap: 6 },
  seal: { alt: 'letter', g: 'melde', p: 6, max: 1, gap: 0.3 },
  splinter: { alt: 'raze', altvol: 0.5, g: 'einschlag', p: 4, max: 4, gap: 0.06 },
  volley: { alt: 'bow', g: 'schuss', p: 6, max: 1, gap: 1.2 },
  well: { alt: 'splash', g: 'wasser', p: 2, max: 2, gap: 1 },
};
