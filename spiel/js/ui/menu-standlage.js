// Galerie und „Weiterspielen“ lesen nur die kleine Vorschau. Auch alte Fächer kennen meist die Missionskennung.
import { D } from './menu-daten.js';
import { zahl } from './menu-kit.js';
import { spielzeit } from './menu-stand.js';
import { SEASONS, TPS } from '../data/balance.js';
import { MON } from '../data/preussen/kalender.js';
import { ausZahl } from '../sim/preussen-kalender.js';

const ART = { marienburg: 'Die Marienburg', preussen: 'Die Marienburg', campaign: 'Kampagne', tutorial: 'Lehrzeit', eco: 'Friedliche Jahre', trail: 'Der Lange Weg', sandbox: 'Freies Bauen', skirmish: 'Gefecht', sturm: 'Belagerung' };
const text = s => typeof s === 'string' ? s : '';
const datum = i => {
  if (Number.isFinite(i.tag)) {
    const d = ausZahl(i.tag);
    if (MON[d.monat - 1]) return `${d.tag}. ${MON[d.monat - 1]} ${d.jahr}`;
  }
  const saison = Number.isInteger(i.season) && SEASONS[i.season];
  return text(i.datum) || (Number.isFinite(i.year) ? [saison, i.year].filter(Boolean).join(' ') : '');
};

export function standort(s) {
  const i = s.info || {}, ort = text(i.map), ref = text(i.ref);
  const karte = i.kind === 'sandbox' || i.kind === 'skirmish';
  const seite = !karte && { a: 'Angriff', v: 'Verteidigung' }[/^sturm-([av])-/.exec(ref)?.[1]];
  const mission = !karte && D.camp.mission?.(ref)?.n;
  const art = s.feldschlacht ? 'Feldschlacht' : seite ? 'Belagerung' : Object.hasOwn(ART, i.kind) && ART[i.kind];
  const titel = (seite && [seite, ort].filter(Boolean).join(' · ')) || mission || ort || art || text(s.name) || 'Unbekannter Ort';
  const dauer = Number.isFinite(i.t) && i.t >= 0 ? (i.t < 60 * TPS ? 'unter 1 Min.' : spielzeit(i.t)) : '';
  return { titel, partie: seite ? `${art} · ${seite}` : mission || art, ort, zeit: datum(i), dauer };
}
export const fortsetzen = s => {
  const { titel, zeit, dauer } = standort(s);
  return [titel, zeit, dauer].filter(Boolean).join(' · ');
};

export function lage(i) {
  const l = i.lage, werte = [];
  const mit = (n, einheit) => { if (Number.isFinite(n)) werte.push(`${zahl(n)} ${einheit}`); };
  const wert = (name, n, zusatz = '') => { if (Number.isFinite(n)) werte.push(`${name} ${zahl(n)}${zusatz}`); };
  if (l) {
    mit(l.maenner, l.maenner === 1 ? 'Mann' : 'Männer'); wert('Geduld', l.geduld); wert('Im Wald', l.wald);
    mit(l.mark, 'Mark'); mit(l.holz, 'Holz');
    mit(l.leute, l.leute === 1 ? 'Person' : 'Leute'); wert('Besuche', l.besuche);
    wert('Argwohn', l.argwohn, ' %'); wert('Mitgezählt', l.geuebt, ' Mal'); wert('Glockenschläge', l.schlaege);
    wert('Mut', l.mut);
    mit(l.schuetzen, l.schuetzen === 1 ? 'Schütze' : 'Schützen'); mit(l.geraet, l.geraet === 1 ? 'Gerät' : 'Geräte');
    mit(l.abgewehrt, l.abgewehrt === 1 ? 'Welle abgewehrt' : 'Wellen abgewehrt');
  } else {
    // Frühere Fassungen legten auch für Kapitel ohne Burg zwei bedeutungslose Nullen ab.
    const karte = i.kind === 'sandbox' || i.kind === 'skirmish';
    const kapitel = !karte && (/^mb[123]$/.test(i.ref) || (['marienburg', 'preussen'].includes(i.kind) && i.ref !== 'mb9'));
    if (!kapitel) {
      if (karte || (i.kind !== 'sturm' && !/^sturm-/.test(i.ref))) mit(i.people, i.people === 1 ? 'Mensch' : 'Menschen');
      mit(i.gold, 'Gold');
    }
  }
  const bau = Number.isInteger(l?.bau) && ['Ringmauer', 'Kapelle', 'Nordflügel', 'Pultdächer'][l.bau];
  return { werte: werte.join(' · '), bau, auftrag: text(i.auftrag) };
}
