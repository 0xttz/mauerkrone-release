// Der Dorfplatz ist das Marschziel, auch beim Klick auf ein Dach. Nur im freien
// Gefecht schützt die Schonzeit fremden Besitz (World.tick setzt w.ruhig vor tickSite).
import { bann, friede } from '../sim/schonzeit.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { KATZBRUCK } from '../data/missions/katzbruck.js';

const einnehmbar = (w, b, pl) => b.pl < 0 || (!friede(w) && w.foe(pl, b.pl));

export function weilerZiel(w, b, me) {
  const name = b.name || 'Weiler';
  if (!einnehmbar(w, b, me)) {
    const schutz = w.friend(me, b.pl) ? '' : ' · Schonzeit';
    return { k: 'gehen', bild: 'move', txt: 'Nach ' + name + schutz };
  }
  // Nur während des Wettlaufs führt der Ruf an den Westrand des neutralen Kornweilers.
  const bote = w.mission?.id === 'w01' && w.flags?.schutzbrief > 0 && b.pl === -1 && name === KATZBRUCK.ort;
  const platz = { x: bote ? b.cx - KATZBRUCK.west : b.cx, z: b.cz };
  return { k: 'gehen', bild: 'attack', txt: name + ' einnehmen', platz };
}

function sichtbar({ w, me, game, karte }, u) {
  if (u.pl === me) return true;
  const s = game.stage, fog = karte?.fog, figur = s?.mem?.get(u.id);
  if (u.inside || u.under || u.rm || !s?.seen?.includes(u) || figur?.stube || figur?.sicht <= 0 ||
    s.sturm?.verhuellt?.(u.x, u.z) || (figur && s.dahinter?.(w, figur))) return false;
  if (fog?.length === w.N * w.N && !fog[w.idx(u.x, u.z)]) return false;
  return !UNITS[u.u]?.stealth || w.t - (u.sT || -99) < 40 || w.map.ter[w.idx(u.x, u.z)] !== TER.FOREST;
}

function besetzung(H, b) {
  const { w, me } = H;
  // Wie World.tickSite: Auch mehrere Verbündete bilden nur eine Seite. capBy
  // bleibt beim Abzug stehen und verrät weder Stillstand noch Rückgang.
  const leute = w.near(b.cx, b.cz, 5.5).filter(u => u.mil && u.pl >= 0);
  if (!leute.every(u => sichtbar(H, u))) return;
  const wer = leute[0]?.pl, cap = b.cap > 0 && b.cap < 1 ? b.cap : 0;
  if (leute.some(u => !w.friend(wer, u.pl))) {
    return { text: 'Umkämpft', cap, rat: 'Die Übernahme ruht, solange mehrere Seiten den Dorfplatz halten.' };
  }
  if (cap) {
    if (wer == null || !einnehmbar(w, b, wer)) {
      return { text: 'Unterbrochen', cap, rat: wer == null ? 'Ohne Kämpfer auf dem Dorfplatz sinkt der Fortschritt.' : 'Die Verteidiger halten den Dorfplatz. Der Fortschritt sinkt.' };
    }
    if (wer !== b.capBy || leute.some(u => u.pl !== wer)) {
      return { text: 'Übernahme', cap, rat: 'Beim Bannerwechsel entscheidet sich, wer den Weiler erhält.' };
    }
    if (wer === me) return { text: 'Deine Übernahme', cap, rat: 'Halte den Dorfplatz, bis dein Banner weht. Ein Kämpfer allein genügt.' };
    if (w.friend(me, wer)) return { text: 'Verbündete übernehmen', cap, rat: 'Verbündete auf dem Dorfplatz zählen zur selben Seite.' };
    return { text: 'Fremde Übernahme', cap, rat: 'Ein Kämpfer auf dem Dorfplatz hält die Übernahme auf.' };
  }
}

export function weilerLage(H, b) {
  const { w, me, game, karte } = H, fog = karte?.fog, s = game.stage;
  if (b.gone || s?.geheim?.(b) || s?.sturm?.verhuellt?.(b.cx, b.cz) || (fog?.length === w.N * w.N && !fog[w.idx(b.cx, b.cz)])) return { text: 'Außer Sicht' };
  if (s?.screen) {
    const [x, y, z] = s.screen(b.cx, b.y, b.cz);
    const [breite, hoehe] = s.camera?.userData?.px || [globalThis.innerWidth, globalThis.innerHeight];
    if (x < 0 || y < 0 || x > breite || y > hoehe || z < -1 || z > 1) return { text: 'Außer Sicht' };
  }
  const stand = besetzung(H, b);
  if (stand) return stand;
  const mein = b.pl === me, frei = b.pl < 0, freund = !frei && w.friend(me, b.pl);
  const text = mein ? 'Steht unter deinem Schutz' : frei ? 'Sucht einen Schutzherrn' : 'Beliefert ' + w.pl[b.pl].name;
  if (mein) return { text, rat: 'Dein Banner bleibt auch ohne Wache, bis ein Gegner den Weiler einnimmt.' };
  if (freund) return { text, rat: 'Du kannst den Weiler deines Verbündeten mitverteidigen.' };
  if (!frei && friede(w)) return { text, rat: 'Die Schonzeit schützt diesen Weiler vor der Übernahme.' };
  if (friede(w) && bann(w, me, b.cx, b.cz)) return { text, rat: 'Der Dorfplatz liegt während der Schonzeit im Bannkreis einer fremden Burg.' };
  return { text, rat: 'Ein Kämpfer allein auf dem Dorfplatz genügt. Mit vier geht es schneller.' };
}
