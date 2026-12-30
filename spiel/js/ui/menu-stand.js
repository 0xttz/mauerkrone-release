// Fortschritt über Partien hinweg (localStorage, Schlüssel mk.fortschritt) und der eigene Burgherr (mk.ich).
import { lesen, merken } from './menu-kit.js';
import { SEASONS, TPS } from '../data/balance.js';

const K = 'mk.fortschritt', leer = () => ({ v: 1, fertig: {}, zuletzt: {} }); let S = null;
const stand = () => (S ||= Object.assign(leer(), lesen(K)));
export const fortschritt = {
  get alles() { return stand(); },
  von(id) { return stand().fertig[id] || null; }, // { stufe, t (Spielticks der besten Zeit), am (Datum), mal }
  offen(liste, id) { const i = liste.indexOf(id); return i <= 0 || !!this.von(liste[i - 1]) || !!this.von(id); }, // Station frei, wenn die davor geschafft ist
  naechste(liste) { return liste.find(id => !this.von(id)) || liste[liste.length - 1]; },
  geschafft(setup, game) { const f = stand().fertig, a = f[setup.ref], t = game?.world?.t || 0, stufe = setup.stufe ?? 1; f[setup.ref] = { stufe: Math.max(stufe, a?.stufe ?? 0), t: a?.t ? Math.min(a.t, t) : t, am: Date.now(), mal: (a?.mal || 0) + 1 }; merken(K, S); },
  zuletzt(art, id) { if (id !== undefined) { stand().zuletzt[art] = id; merken(K, S); } return stand().zuletzt[art]; },
  leeren() { S = leer(); merken(K, S); },
};

// Der eigene Burgherr: Name, Anrede, Farbe, Wappen, dazu die Partei für Gefecht und freies Bauen (Kennung aus js/data/fraktionen.js, 'frei' = eigenes Banner, fehlt = noch nie gewählt). Die Kelle erinnert an den Vater, der Maurermeister war.
const ICH = { name: 'Ulrich', sex: 'm', color: 0, arms: { div: 'chief', a: '#1f4f8f', b: '#e9e6de', charge: 'trowel', c: '#d8a421' } };
export const ich = { ...ICH, ...lesen('mk.ich', {}) };
export const ichMerken = o => { Object.assign(ich, o); merken('mk.ich', { name: ich.name, sex: ich.sex, color: ich.color, arms: ich.arms, partei: ich.partei }); };

// Texte zu Spielständen: Ort und Jahreszeit, gespielte Zeit (Ticks bei einfachem Tempo)
export const ortUndZeit = s => `${s.info?.map || s.name || 'Unbekannter Ort'}, ${SEASONS[s.info?.season ?? 0]} ${s.info?.year ?? 1250}`;
export const spielzeit = t => { const m = Math.max(0, Math.round((t || 0) / TPS / 60)); return m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std. ${m % 60} Min.`; };
