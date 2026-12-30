// Partien ohne Umweg über das Menü: für Tests, Fotos und den Leistungstest. ?direkt=gefecht|bauen|mission|belagerung|feld, bei mission dazu &id=m03&stufe=2, bei feld &heer=120|240|600&ort=furt|ebene
//   &partei=orden|prussen|litauen|polen|danzig   Partei des Spielers samt Wappen, Farbe und Bauweise; fehlt sie, ist es das eigene Banner
//   &gegner=polen,irmhild,meinloh:danzig         Gegner der Reihe nach: Partei (ihr Anführer), Burgherr oder Burgherr:Partei (spielt wie er, baut und kleidet sich wie sie)
//   &burg=volkmar-b   fertige Burg aus castles.js für den Spieler (bei direkt=belagerung die umkämpfte)      &rang=8   Rang von Anfang an      &farbe=0..7   Farbe des Spielers      &zeit=0..3   Beginn im Frühling, Sommer, Herbst, Winter
import { CASTLES } from './data/castles.js';
import { gegner, gegnerInfo, partei, spieler } from './data/fraktionen.js';
import { PARTEIEN } from './data/parteien.js';
import { TEAM } from './data/teams.js';

export async function schnellstart(art, q = new URLSearchParams()) {
  if (art === 'belagerung') { const { sturmPartie } = await import('./data/sturm.js'); return sturmPartie({ burg: q.get('burg'), seite: q.get('seite') || 'a', stufe: +(q.get('stufe') || 2), stunde: q.get('stunde') || 'abend', wetter: q.get('wetter') || 'klar', wellen: +(q.get('wellen') || 3), ich: { name: 'Burgherr', color: 0 } }); } // &seite=a|v &burg=gerwig-a
  if (art === 'mission') { const [{ mission }, { missionSetup }] = await Promise.all([import('./data/campaign.js'), import('./ui/menu-partie.js')]), m = mission(q.get('id') || 'm01'); if (!m) throw new Error('Diese Mission gibt es nicht: ' + q.get('id')); return missionSetup(m, +(q.get('stufe') || 2)); }
  if (art === 'feld') {
    const { fieldSetup } = await import('./ui/menu-partie.js'), n = +q.get('heer'), size = [120, 240, 400, 600].includes(n) ? n : 120;
    const ortRaw = q.get('karte') || q.get('ort');
    const battlefield = ortRaw === 'ebene' ? 'plain' : ortRaw || 'ford';
    const hasExt = q.has('gegner') || q.has('partei') || q.has('wetter') || q.has('zeit') || q.has('vorlage') || q.has('pionier') || (ortRaw && !['furt', 'ebene', 'ford', 'plain'].includes(ortRaw));
    if (!hasExt) return fieldSetup(size, null, battlefield);
    const lord = q.get('gegner') || null;
    const opt = {
      eigenePartei: q.get('partei') || null,
      wetter: q.get('wetter') || 'klar',
      zeit: q.get('zeit') || 'mittag',
      vorbereitung: q.get('pionier') !== '0',
      vorlage: q.get('vorlage') || 'ausgewogen',
    };
    return fieldSetup(size, lord, battlefield, opt);
  }
  const seed = +(q.get('seed') || 7), lvl = +(q.get('lvl') || 2), wer = art === 'gefecht' ? (q.get('gegner') || 'zwiesel').split(',').map(s => s.trim().split(':')).filter(([l]) => gegnerInfo(l)) : [], n = 1 + wer.length, P = partei(q.get('partei')), burg = CASTLES[q.get('burg')] && q.get('burg'), zeit = Math.max(0, Math.min(3, +(q.get('zeit') || 0)));
  const ich = spieler(P, { name: 'Burgherr', color: 0 }, { team: 0, preset: q.get('start') || 'normal', ...(q.has('farbe') ? { color: +q.get('farbe') % TEAM.length } : {}), ...(q.has('rang') ? { rank: +q.get('rang') } : {}) }), farben = new Set([ich.color]);
  // Gegner: Parteien und Burgherren in ihrer eigenen Farbe; niemand trägt eine Farbe doppelt
  const frei = (c, i) => { if (c === undefined || farben.has(c)) c = [1, 2, 3, 4, 5, 6, 7, 0].slice(i).concat(1, 2, 3, 4, 5, 6, 7, 0).find(k => !farben.has(k)) ?? 1; farben.add(c); return c; };
  const andere = wer.map(([l, kleid], i) => { const k = partei(kleid), eigen = gegnerInfo(l).partei || k; return gegner(l, lvl, { ...(k && k !== gegnerInfo(l).partei ? { partei: k, arms: PARTEIEN[k].wappen } : {}), color: frei(eigen ? PARTEIEN[eigen].farbe : gegnerInfo(l).color, i), team: i + 1 }); });
  return { kind: art === 'bauen' ? 'sandbox' : 'skirmish', ref: 'schnell', map: { gen: { size: +(q.get('n') || (n > 2 ? 192 : 160)), seed, template: q.get('karte') || 'tal', players: n, season: zeit } }, players: [ich, ...andere], opt: { limit: 1000, seed, ...(zeit ? { start: zeit * 2880 } : {}) }, ...(burg ? { mission: { id: 'schnell', goals: [], prep: [{ pl: 0, castle: burg }] } } : {}) };
}
