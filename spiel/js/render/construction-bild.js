// Der Bau im Bild. Die Rechnung lässt b.prog stehen, bis die letzte Fuhre abgeladen ist, und zählt dann in wenigen Sekunden hoch. Mit dem letzten Takt arbeitet das Gebäude, daran ändert sich nichts.
// Das Bild hat sein eigenes, glaubhaftes Tempo und darf der Rechnung nachlaufen: Zwei Leute decken kein Dach in einer Sekunde. Ein kleiner Bau steht deshalb bis zu acht, ein großer bis zu vierzehn Sekunden später da, als er fertig ist (nachzug in buildings.js).
// Ist die Baustelle im Bild, wächst sie nur, solange dort jemand am nächsten Teil arbeitet, und am schnellsten kurz vor seinem Schlag, damit die Teile im Schlag sitzen (construction-gewerke.js).
import { constructionProgress, constructionTicks } from '../sim/construction.js';
import { TPS } from '../data/balance.js';

const { min, max, ceil, sin, PI } = Math;
export const VERZUG = 0.7;   // Sekunden, die das langsamste Teil braucht, bis es sitzt
const FERTIG = 0.95;         // weiter vorn ist die Rechnung mit ihrer letzten Phase nie, als hier steht
const ATEM = 1.6, LAHM = 0.3; // So lange ruht der Bau, wenn niemand am nächsten Teil arbeitet, danach geht es langsam weiter
const VORLAUF = 0.4, EINBAU = 1.3; // Sekunden: so lange fällt ein Teil im Mittel, so lange baut ein Träger an seiner Fuhre

// Abstecken, Mutterboden abtragen und Fundamentgräben brauchen kein Material: So weit kommt der Bau, bevor die erste Fuhre da ist. Das letzte Teil hat den Rang ENDE
export const VOR = 0.1, ENDE = 0.93;
const gross = (b, s) => max(0, min(1, max((constructionTicks(b) - 36) / 34, s ? (s.wood + s.stone - 12) / 24 : 0))), schlusszeit = b => constructionTicks(b) / TPS; // 0 = Wohnhaus und kleiner, 1 = Kirche oder ein hoher Turm
export const NACH = (b, s) => 4.6 + 3.9 * gross(b, s), HOECHSTENS = (b, s) => 8 + 6 * gross(b, s); // Sekunden nach dem Fertigwerden: geplant und äußerstenfalls
const fuhrzeit = s => { const n = ceil(s.wood / 4) + ceil(s.stone / 4); return n < 2 ? 0.2 : n < 3 ? 1.4 : 3 * (n - 1.5); };
// Bauzeit im Bild von der ersten Fuhre bis zum letzten Teil, Sekunden. Danach verteilt baurang.js die Zeit auf Wände, Dachstuhl, Deckung und Kleinkram
export const bauzeit = (b, s = b.site?.required) => { const nach = schlusszeit(b) + NACH(b, s); return nach + (s ? min(2.2 * nach, fuhrzeit(s)) : 0); };
export const tempo = (b, s) => (ENDE - VOR) / bauzeit(b, s); // Rang je Sekunde
// So weit kommt der Bau bis zur letzten Fuhre
export const anteil = (b, s = b.site?.required) => (s ? VOR + (ENDE - VOR) * (1 - (schlusszeit(b) + NACH(b, s)) / bauzeit(b, s)) : 0);
export function lieferung(b) {
  const s = b.site, soll = s?.required ? s.required.wood + s.required.stone : 0;
  return soll ? min(1, (s.delivered.wood + s.delivered.stone) / soll) : 1;
}
// Baustand 0 bis 1, allein aus dem Spielstand: weiter ist das Bild nie. vor = wie weit die Vorarbeit ist, solange noch nichts geliefert wurde (vorarbeit in construction-gewerke.js)
export function bauBild(b, alpha, anfang = anteil(b), vor = 0) {
  const prog = constructionProgress(b, alpha); if (prog >= 1) return 1;
  const schluss = min(1, prog / FERTIG); if (!b.site?.required || !(b.site.required.wood + b.site.required.stone)) return schluss;
  if (b.prog > 0) return anfang + (1 - anfang) * schluss; const da = lieferung(b); return da ? VOR + (anteil(b) - VOR) * da : VOR * vor;
}
// Was beim ersten Blick auf eine laufende Baustelle steht, also auch nach dem Laden: Die letzte Fuhre liegt dann noch da, wie sie auch sonst läge, und die letzte Phase ging im Tempo des Bildes. So springt der Bau beim Laden nicht nach vorn
export function erststand(b, alpha, vor = 0) {
  const p = bauBild(b, alpha, undefined, vor), s = b.site?.required; if (p >= 1 || !s || !(s.wood + s.stone)) return p; const rest = 1.3 * (anteil(b) - VOR) * min(1, 4 / (s.wood + s.stone)); if (b.prog > 0) return min(p, max(VOR, anteil(b) - rest) + 0.9 * tempo(b) * constructionProgress(b, alpha) * schlusszeit(b)); return lieferung(b) ? max(VOR, p - rest) : p;
}
// Schläge drücken und ziehen die Zeit: kurz bevor ein Teil sitzen soll, läuft sie schneller, dazwischen langsamer, im Mittel gleich. Rückgabe: Versatz in Sekunden
function nachSchlag(L, zeit) {
  let a = -Infinity, b = Infinity; for (const t of L) { const x = t - VORLAUF; if (x <= zeit && x > a) a = x; if (x > zeit && x < b) b = x; } const l = b - a; if (!(l < 1.5) || l < 0.25) return 0; return 0.5 * l * sin(2 * PI * (zeit - a) / l) / (2 * PI);
}
// Geglättet: Eine Fuhre ist verbaut, wenn etwa die nächste kommt. s = Stand dieses Baus in der Ansicht, zeit in Spielsekunden (steht in der Pause).
// s.p = jetzt, s.p0 = vor VERZUG Sekunden. Teile mit einem Rang dazwischen sind gerade in der Luft. s.q = Stand ohne den Takt der Schläge, s.v = Tempo, wenn gearbeitet wird, s.fertig = Zeitpunkt, an dem die Rechnung fertig war.
// werk = { da, bleibt, naechste, schlaege, vor, eile }: vor = Vorarbeit, wenn niemand zusieht, da = arbeitet jemand am nächsten Teil (undefined: nicht im Bild), bleibt = einer hat keine Fuhre mehr vor sich, naechste = Sekunden bis zur nächsten Fuhre, wenn ein Meister am Bau bleibt (so lange muss das Material reichen), schlaege = Zeitpunkte der Schläge, eile = in so vielen Sekunden muss alles stehen
export function baustand(s, b, alpha, zeit, werk) {
  const dt = s ? zeit - s.zeit : -1;
  if (!s || dt < 0 || dt > 4) { const p = erststand(b, alpha, werk?.vor); return { p, q: p, p0: p, ziel: p, v: 0, seit: zeit, zeit, anfang: undefined, spur: [], ruht: 0, soll: b.site?.required }; }
  if (!dt) return s;
  const da = werk?.da, mit = da !== undefined && !!s.soll, voll = anteil(b, s.soll) || s.p, takt = tempo(b, s.soll), prog = constructionProgress(b, alpha), schluss = b.prog > 0 || !b.site?.required;
  if (da === false) s.ruht += dt; else s.ruht = max(0, min(s.ruht, ATEM) - 2 * dt); const puls = da === false ? (s.ruht < ATEM ? 0 : LAHM) : 1.1;
  if (b.prog > 0 && b.site?.required) s.anfang ??= dt < 1 ? min(s.q, voll) : voll;
  const leer = !b.prog && !!b.site?.required && !lieferung(b), ziel = leer ? max(s.ziel, VOR * (da === undefined ? werk?.vor || 0 : 1)) : bauBild(b, alpha, s.anfang), vorher = s.q;
  if (b.prog >= 1) s.fertig ??= zeit;
  if (schluss) { // Ab hier fehlt kein Material mehr. Was ein Zögern kostet, verteilt sich auf den ganzen Rest, statt in einem Augenblick aufgeholt zu werden
    if (!mit) s.q = max(s.q, ziel); else {
      const plan = max(0, ENDE - s.q) / takt, frist = (1 - prog) * schlusszeit(b) + HOECHSTENS(b, s.soll) - 2.3 /* das letzte Teil muss noch fallen und sitzen, und kurz vor der Frist wird er langsamer */ - (s.fertig === undefined ? 0 : zeit - s.fertig), f = min(2.5, max(1, plan / max(0.4, frist))); let v = takt * f * (plan > 0.9 * frist ? max(0.8, puls) : puls);
      if (werk.eile !== undefined) { s.bis = min(s.bis ?? Infinity, zeit + werk.eile); v = max(takt, (ENDE - s.q) / max(0.15, s.bis - zeit)); } if (s.q >= ENDE + 0.005) v = max(v, 0.09); // das letzte Teil liegt, der Rest ist nur noch Setzen
      s.v = werk.eile === undefined ? takt * f : min(0.3, v); s.q = min(max(s.q, ziel), s.q + v * dt);
    }
    if (!mit) s.v = (s.q - vorher) / dt;
  }
  else if (leer) { // Vorarbeit: fertig, wenn die erste Fuhre kommt. Nur unter den Händen des Meisters
    if (da === undefined) s.q = max(s.q, ziel); else if (da) s.q = min(ziel, s.q + max(0.012, (ziel - s.q) / max(0.6, (werk.naechste ?? 3) - 0.5)) * dt); s.v = (s.q - vorher) / dt;
  } else {
    if (ziel > s.ziel + 1e-6) { const w = (zeit - s.seit) * 0.75; s.v = (ziel - s.q) / (da === undefined ? min(13, max(4, w)) : werk.bleibt ? min(5, max(EINBAU, w)) : EINBAU); s.seit = zeit; }
    if (werk?.naechste !== undefined && ziel > s.q) s.v = (ziel - s.q) / min(9, max(2, werk.naechste)); if (mit) s.v = min(s.v, 1.2 * takt);
    s.q = min(ziel, s.q + s.v * puls * dt);
  }
  s.p = s.q > 0.985 ? max(s.p, s.q) : min(schluss ? 1 : ziel, max(s.p, s.q + (da ? min(0.5, s.v) * nachSchlag(werk.schlaege, zeit) : 0)));
  s.ziel = ziel; s.zeit = zeit; s.spur.push(zeit, s.p);
  while (s.spur.length > 2 && s.spur[2] <= zeit - VERZUG) s.spur.splice(0, 2);
  s.p0 = s.spur[0] <= zeit - VERZUG ? s.spur[1] : min(s.p0, s.spur[1]);
  return s;
}
// Was von den Fuhren noch neben dem Bau liegt: Verbaut wird in der Reihenfolge, in der es kam. p = Baustand
export function stapel(site, loads, p) {
  let weg = max(0, p - VOR) / (1 - VOR) * (site.required.wood + site.required.stone); const L = [];
  for (const load of loads) { const amount = load.amount - max(0, weg); weg -= load.amount; if (amount > 0.01) L.push({ load, amount }); }
  return L;
}
