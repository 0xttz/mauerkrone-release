// Nur für den Goldhinweis. Die Chronik enthält gerundete Kassenstände nach
// Abgaben und Markt. p.last.gold lässt Ausgaben aus und beginnt eine Abrechnung früher.
import { TAXES, WEEK } from '../data/balance.js';
import { GOODS } from '../data/goods.js';
import { abgaben } from './hud-info.js';

const GRUND = {
  build: 'Bauten', upgrade: 'Ausbau', repair: 'Reparaturen', raze: 'Abriss', undo: 'Bau zurückgenommen',
  recruit: 'Anwerbung', engine: 'Belagerungsgerät', drill: 'Ausbildung', guild: 'Meisterbriefe',
  joust: 'Turnier', quest: 'Bestellungen', audienz: 'Audienz',
};

function posten(liste, name, wert) {
  if (name && Math.abs(wert) >= 0.05) liste.set(name, (liste.get(name) || 0) + wert);
}

// Bei der Wochenmeldung ist die neue Woche erst mit Abgaben bzw. Geschenken
// und automatischen Verkäufen gefüllt. Spätere Verkäufe zählen schon zur Folgezeit.
function abschluss(w, p, liste) {
  const g = p.week.gold, satz = TAXES[p.tax];
  if (!Object.values(p.auto).some(a => a.max != null)) {
    posten(liste, g < 0 ? 'Geschenke' : 'Abgaben', g);
    return;
  }
  // Geschenke fallen bei leerer Kasse aus. Das hält die Stimmung vor dem Handel fest.
  const verteilt = p.popList.some(f => f.id === 'tax' && f.v === satz.p);
  const steuer = satz.g >= 0 ? abgaben(w, p) : verteilt ? satz.g * p.people : 0;
  const verkauf = g - steuer;
  // Ein Verkauf bringt immer ganze Münzen. Bei Widerspruch nur den Saldo zeigen.
  if (verkauf < -1e-6 || Math.abs(verkauf - Math.round(verkauf)) > 1e-6) return;
  posten(liste, steuer < 0 ? 'Geschenke' : 'Abgaben', steuer);
  posten(liste, 'Marktverkäufe', verkauf);
}

export function goldverlauf(game) {
  let p, takt, vorher, woche, anfang, letzte, laufend;
  function merke() {
    takt = game.world.t;
    vorher = p.gold;
    // Spieler rechnen um je einen Takt versetzt ab. Maßgeblich ist der
    // tatsächliche Wechsel von p.week, auch bei abweichendem Kalender.
    if (woche === p.week) return;
    const ende = p.hist.at(-1);
    const genau = ende?.[0] === takt && ende[3] === Math.round(vorher);
    letzte = null;
    if (genau && anfang && takt - anfang.t === WEEK) {
      abschluss(game.world, p, laufend);
      const saldo = vorher - anfang.gold;
      letzte = { saldo, liste: laufend };
      // Nachkäufe sind im Saldo enthalten, aber nicht einzeln belegt. Bei
      // ungeklärtem Abfluss nur auf die damals geltenden Aufträge hinweisen.
      if (saldo < [...laufend.values()].reduce((sum, n) => sum + n, 0) - 0.05) {
        const kauf = Object.keys(p.auto).filter(g => p.auto[g].min > 0);
        if (kauf.length && game.world.handel(p.id) !== null) {
          letzte.nachkauf = kauf.length === 1 ? GOODS[kauf[0]].n : kauf.length + ' Waren';
        }
      }
    }
    anfang = genau ? { t: takt, gold: vorher } : null;
    laufend = new Map();
    woche = p.week;
  }
  game.on('start', () => {
    p = game.p?.keep && !game.world.flags.pr && !game.world.opt.tagebuch ? game.p : null;
    if (!p) return;
    woche = p.week;
    merke();
    anfang = p.hist.length ? null : { t: takt, gold: vorher };
    letzte = null;
    laufend = new Map();
  });
  game.on('quit', () => { p = woche = null; });
  // Nur tatsächlich gezahlte Beträge desselben Takts zuordnen. Das erfasst
  // auch Teilkäufe, Preisnachlässe und Rückzahlungen.
  const standMerken = () => { if (p && game.p === p) merke(); };
  game.on('week', standMerken);
  game.on('frame', standMerken);
  game.on('cmd', c => {
    if (!p || game.p !== p) return;
    const wert = p.gold - vorher;
    if (wert && takt === game.world.t && woche === p.week && (c.pl ?? p.id) === p.id) {
      const name = c.t === 'trade' ? GOODS[c.g].n + (wert < 0 ? ' gekauft' : ' verkauft') : GRUND[c.t];
      posten(laufend, name, wert);
    }
    merke();
  });
  return () => {
    if (!p || game.p !== p) return null;
    const a = p.hist.at(-1), b = p.hist.at(-2);
    if (!a) return { seit: p.gold - anfang.gold, geladen: anfang.t > 0, laufend };
    // Nach dem Laden fehlen Einzelposten. Die Chronik wird nach 400 Wochen
    // ausgedünnt, deshalb nie mehrere Wochen als eine ausgeben.
    const genau = anfang?.t === a[0], stand = genau ? anfang.gold : a[3];
    const vergleich = b && a[0] - b[0] === WEEK && { saldo: a[3] - b[3], rund: true };
    return { stand, rund: !genau, seit: (genau ? p.gold : Math.round(p.gold)) - stand,
      laufend, woche: (genau && letzte) || vergleich };
  };
}
