// Startbild und Pause: ein Wegweiser aus Eichenbrettern vor der lebenden Szene.
import { h, wegzeichen } from './menu-kit.js';
import { initiale } from './menu-initiale.js';
import { grund, brett, maserung, zitter, zug, F } from './menu-malen.js';
import { ich, spielzeit } from './menu-stand.js';
import { fortsetzen } from './menu-standlage.js';
import { FERTIG } from './teilen-kit.js';
import { abnahmeSichtbar, entwicklerWechsel, frei } from './entwickler.js';
import { ABNAHME } from '../data/abnahme.js';

// Pfosten des Wegweisers: Vierkantholz mit Dachkappe und eisernem Fuß
function pfosten(g, w, H) {
  const x = w / 2 - 17, b = 34, U = zitter([[x, 16], [x + b, 16], [x + b, H + 9], [x, H + 9]], 1.2, 14, 5, true, 0.05); g.save(); g.translate(5, 4); zug(g, U, true); g.fillStyle = 'rgba(8,5,2,.42)'; g.fill(); g.restore();
  zug(g, U, true); g.save(); g.clip(); g.translate(x + b, 0); g.rotate(Math.PI / 2); maserung(g, H + 10, b, { seed: 12, farben: ['#5a3f27', '#22150c', '#80603d'], aeste: 3 }); g.restore(); g.save(); g.clip(); g.fillStyle = 'rgba(255,224,170,.17)'; g.fillRect(x, 0, 5, H); g.fillStyle = 'rgba(10,5,2,.42)'; g.fillRect(x + b - 11, 0, 11, H); g.restore(); g.lineWidth = 1.8; g.strokeStyle = '#140c06'; zug(g, U, true); g.stroke();
  const D = zitter([[x - 15, 20], [w / 2, 1], [x + b + 15, 20], [x + b + 15, 27], [x - 15, 27]], 0.8, 6, 3, true); zug(g, D, true); g.fillStyle = '#7a3a24'; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(255,210,160,.3)'; g.beginPath(); g.moveTo(x - 15, 20); g.lineTo(w / 2, 1); g.lineTo(w / 2, 27); g.lineTo(x - 15, 27); g.fill(); g.fillStyle = 'rgba(20,8,4,.35)'; g.fillRect(0, 22, w, 6); g.restore(); zug(g, D, true); g.stroke();
}
// Arm des Wegweisers
function arm(text, unter, on, { nr = 0, klein, haupt, bild, erst } = {}) {
  const lang = [0, 1.1, 0.35, 1.6, 0.7, 1.3][nr % 6], pf = 76 - lang * 16, e = h('button.mm-arm', { type: 'button', class: [klein && 'klein', haupt && 'haupt'].filter(Boolean).join(' '), onclick: on, 'data-erst': erst, style: { '--dreh': [-0.5, 0.35, -0.2, 0.55, -0.4, 0.3][nr % 6] + 'deg', '--lang': lang + 'rem' } }, bild, h('span.mm-armtext', h('b', text), unter && h('small', unter)));
  return grund(e, (g, w, H) => brett(g, w, H, { seed: 20 + nr * 7 + (klein ? 60 : 0), spitz: klein ? 0 : H * 0.42, farbe: haupt ? '#8e2c1b' : null, farben: klein ? ['#5c412a', F.eicheD, '#83613f'] : [['#73512f', '#6a4a2e', '#7b5938', '#664629'][nr % 4], F.eicheD, F.eicheH], dicke: klein ? 4 : 6, naegel: klein ? [[10, H * 0.45, 2.8], [w - 10, H * 0.45, 2.8]] : bild ? [[14, H * .44, 3.7]] : [[pf - 9, H * 0.27, 3.8], [pf + 8, H * 0.62, 3.8]] }), { rand: 2 });
}
function wegweiser(kopf, arme, kleine, fuss) {
  const p = h('.mm-pfosten'); grund(p, pfosten);
  // Ein Wegweiser, ein Pfeil. Die ruhende Maus behält keinen zweiten Goldton,
  // wenn man mit den Pfeiltasten weiterzieht. Der Tastaturfokus bleibt erhalten.
  const brett = h('.mm-wegweiser', { 'data-rund': true,
    onpointermove: e => { if (e.pointerType === 'mouse') brett.classList.add('maus'); },
    onpointerleave: () => brett.classList.remove('maus'),
    onkeydown: () => brett.classList.remove('maus'),
  }, p, arme, kleine && h('.mm-kleine', kleine));
  return h('.mm-start', h('.mm-startlogo', kopf), brett, fuss);
}

// Die Kartenwerkstatt ist ein eigenes Paket: ihr Schild hängt nur, wenn es sie gibt
let werkstatt; const werkstattDa = () => (werkstatt ||= import('./menu-werkstatt.js').then(x => !!(x.werkstatt || x.seite), () => false));
// Gefecht und freies Bauen fragen beim ersten Mal, unter welchem Banner
const wohin = s => ((s === 'gefecht' || s === 'bauen') && ich.partei === undefined ? ['fraktion', { nach: s }] : [s]);
function formatStand(f, app, neu) {
  const hash = (f?.commit || f?.id || '').replace(/^\d{8}-\d{6}-/, '');
  const d = f?.zeit ? new Date(f.zeit) : null;
  const p2 = n => String(n).padStart(2, '0');
  const datum = d && !Number.isNaN(+d) ? `${p2(d.getDate())}.${p2(d.getMonth() + 1)}., ${p2(d.getHours())}:${p2(d.getMinutes())}` : '';
  return [app ? 'App' : null, hash || null, datum || null, neu ? 'neu verfügbar' : null].filter(Boolean).join(' · ');
}
export const start = {
  deckt: false, fluechtig: false,
  mache(m, args = {}) { // wo: das Schild, von dem man zuletzt losging
    let wo = args.wo; const g = m.game, auf = s => () => { wo = s; m.open(...wohin(s)); }, platz = h('.mm-weiter'), W = [['kampagne', 'Kampagne', 'Vom Landadel zur Mauerkrone'], ['frieden', 'Friedliche Jahre', 'Wirtschaften ohne Kriegsgeschrei'], ['weg', 'Der Lange Weg', 'Zwölf Burgen, ein Paar Stiefel'], ['gefecht', 'Gefecht', 'Fünf Nachbarn, keiner davon nett'], ['feldschlacht', 'Feldschlacht', 'Zwei Heere auf offenem Feld'], ['belagerung', 'Belagerung', 'Ohne Umweg an die Mauer'], ['bauen', 'Freies Bauen', 'Viel Gegend, keine Eile']];
    const arme = [platz, ...W.map(([s, t, u], i) => arm(t, u, auf(s), { nr: i + 1, bild: wegzeichen(s), erst: wo ? s === wo : i === 0 }))], kleine = [FERTIG.fehde && ['fehde', 'Burgduell'], ['laden', 'Laden'], ['handbuch', 'Handbuch'], ['einstellungen', 'Einstellungen'], ['wappen', 'Wappen'], ['mitwirkende', 'Mitwirkende']].filter(Boolean).map(([s, t], i) => arm(t, null, auf(s), { nr: i, klein: true, erst: s === wo }));
    const standEl = h('.mm-stand', { 'aria-label': 'Spielversion' }, ABNAHME.stand ? 'Stand ' + ABNAHME.stand : '');
    const el = wegweiser(h('h1.mm-logo.wortmarke', { 'aria-label': 'Mauerkrone' }, initiale('M'), 'auerkrone'), arme, kleine);
    el.append(standEl);
    const setzeStand = (f, app, neu) => {
      if (!el.isConnected || !f) return;
      const txt = formatStand(f, app, neu);
      if (txt) standEl.textContent = txt;
      standEl.title = [f.id, f.zeit].filter(Boolean).join(' · ');
    };
    if (window.bauhuette?.fassung) setzeStand(window.bauhuette.fassung, !!window.__app, window.bauhuette.neu);
    fetch('/bauhuette/stand', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject())).then(o => {
      setzeStand(o.fassung, !!o.app, o.neu);
    }).catch(() => fetch('fassung.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(f => {
      if (f) setzeStand(f, !!window.__app, false);
    }).catch(() => { }));
    g.saves?.().then(L => { const s = L[0]; if (!s || !el.isConnected) return; const a = arm('Weiterspielen', fortsetzen(s), () => m.lade(s.slot, s), { nr: 0, bild: wegzeichen('weiter'), haupt: true, erst: !wo }); platz.append(a); if (wo) return; if (!m.el.contains(document.activeElement) || document.activeElement === m.el || document.activeElement.dataset.erst !== undefined) a.focus({ preventScroll: true, focusVisible: m.perTaste }); }).catch(() => { });
    werkstattDa().then(da => { if (da) el.querySelector('.mm-kleine').append(arm('Werkstatt', null, auf('werkstatt'), { nr: 5, klein: true, erst: wo === 'werkstatt' })); });
    const starteAbnahme = () => {
      if (m.dialog || window.bauhuette?.offen || g.busy || !window.abnahme || !window.__st?.ready) return;
      m.close();
      window.abnahme.starte();
    };
    const hinweis = h('.mm-dev', {
      role: 'button',
      tabindex: 0,
      title: 'Abnahme-Rundgang starten (R) · Ausblenden mit Umschalt + D',
      onclick: starteAbnahme,
      onkeydown: e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); starteAbnahme(); } },
    }, 'Abnahme-Rundgang ', h('kbd.taste', 'R'));
    const zeigeModus = () => {
      if (abnahmeSichtbar() && window.abnahme) el.append(hinweis);
      else hinweis.remove();
    };
    zeigeModus();
    const taste = e => {
      if (!frei(e) || m.dialog || window.bauhuette?.offen || g.busy || !window.abnahme || !window.__st?.ready) return false;
      if (e.shiftKey && e.code === 'KeyD') {
        entwicklerWechsel();
        zeigeModus();
        window.bauhuette?.karten();
        return true;
      }
      if (!e.shiftKey && e.code === 'KeyR' && abnahmeSichtbar()) {
        m.close();
        window.abnahme.starte();
        return true;
      }
      return false;
    };
    return { el, taste, merkzettel: () => ({ wo }), raus: m.startfilm?.() };
  },
};

export const pause = {
  deckt: false,
  mache(m, args = {}) {
    let wo = args.wo; const g = m.game, auf = s => () => { wo = s; m.open(s); }, s = g.setup, ort = s?.mission?.n || g.world?.map?.name || 'Burg';
    const verlassen = async () => { if (await m.frage({ titel: 'Die Burg verlassen?', text: 'Was seit dem letzten Speichern geschah, war dann nur ein schöner Traum.', knoepfe: [[true, 'Verlassen', 'haupt'], [null, 'Hierbleiben']] })) { m.close(); g.quit(); } };
    const neu = async () => { if (await m.frage({ titel: 'Von vorn beginnen?', text: 'Alle Mauern werden wieder zu Steinen, alle Steine wieder zu Berg.', knoepfe: [[true, 'Von vorn', 'haupt'], [null, 'Weiterspielen']] })) m.beginne(s); };
    // Zeigen und Teilen: Modul erst holen, dann in einem Zug das Menü schließen und loslegen, damit dazwischen kein Takt vergeht
    const zeig = (datei, tu) => () => import(datei).then(x => { m.close(); tu(x); }).catch(e => { console.error(e); m.melde('Das klemmt gerade. Bitte noch einmal versuchen.'); });
    const probe = s?.werkprobe;
    const teilen = probe ? [] : [FERTIG.zeitraffer && ['Zeitraffer', zeig('./zeitraffer.js', x => x.zeitraffer(g))], FERTIG.fehde && !s?.fehde && ['Verschicken', () => { wo = 'fehde'; m.open('fehde', { teil: 'senden' }); }, 'fehde']].filter(Boolean).map(([t, f, z], i) => arm(t, null, f, { nr: i, klein: true, erst: wo && z === wo }));
    const L = probe ? [
      ['Weiter', 'Ohne Spielstand', () => m.close()],
      ['Zur Werkstatt', 'Probebauten verwerfen', () => { m.close(); g.quit(); }],
      ['Von vorn beginnen', null, neu],
      ['Handbuch', null, auf('handbuch'), 'handbuch'],
      ['Einstellungen', null, auf('einstellungen'), 'einstellungen'],
    ] : [['Weiter', 'Die Knechte stehen schon herum', () => m.close()], ['Speichern', null, auf('speichern'), 'speichern'], ['Laden', null, auf('laden'), 'laden'], ['Handbuch', null, auf('handbuch'), 'handbuch'], ['Einstellungen', null, auf('einstellungen'), 'einstellungen'], s && ['Von vorn beginnen', null, neu], ['Zum Hauptmenü', null, verlassen]].filter(Boolean);
    const el = wegweiser([h('h1', probe ? 'Probespiel' : 'Rast'), h('p.mm-rast', ort, g.world ? ` · ${spielzeit(g.world.t)}` : '')], L.map(([t, u, f, z], i) => arm(t, u, f, { nr: i, haupt: i === 0, erst: wo ? z === wo : i === 0 })), teilen.length ? teilen : null, h('.mm-startfuss', h('span', h('kbd.taste', 'Esc'), ' weiterspielen'))); el.classList.add('pause');
    return { el, merkzettel: () => ({ wo }) };
  },
};
