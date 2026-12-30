// Friedliche Jahre: ein aufgeschlagenes Stundenbuch, jeder Auftrag ist ein Bild unter einem goldenen Bogen.
import { nachweis } from './menu-siegel.js';
import { h } from './menu-kit.js';
import { grund, pergament, siegel, kurve, klar } from './menu-malen.js';
import { ERDE as F, form, strich as feder } from './feder.js';
import { bogenbild, motivVon, schneckenkampf } from './menu-bilder.js';
import { rahmen, brief } from './menu-rahmen.js';
import { legeBrief } from './menu-kampagne.js';
import { AUFTRAEGE } from './menu-daten.js';
import { fortschritt } from './menu-stand.js';
import { missionStarten } from './menu-partie.js';

// Farbige Efeublätter, goldene Dreipässe und eingerollte Triebe greifen
// die Ranke der Ritterdrolerie auf. Jeder Stiel wächst aus der Hauptranke.
export function ranke(g, P, { seed = 1, farben = [F.lasur, F.zinnober, F.gold], d = 22 } = {}) {
  const K = kurve(P, 26), stiel = '#485334';
  feder(g, K, 2.55, '#54351a', seed, false);
  feder(g, K, 1.4, '#a29754', seed, false);
  let L = 0, n = seed;
  for (let i = 1; i < K.length; i++) {
    const [ax, ay] = K[i - 1], [x, y] = K[i];
    L += Math.hypot(x - ax, y - ay);
    if (L < d) continue;
    L -= d; n++;
    g.save();
    g.translate(x, y); g.rotate(Math.atan2(y - ay, x - ax));
    g.scale(.85, n % 2 ? .85 : -.85);
    if (n % 4 === 1) {
      feder(g, kurve([[0, 0], [4, 2], [6, 8], [2, 13], [-5, 12], [-6, 6], [-2, 4], [1, 7], [-1, 9]], 5), 1.5, stiel, n);
    } else {
      feder(g, kurve([[0, 0], [5, 3], [6, 8]], 4), 1.4, stiel, n);
      g.translate(6, 8); g.rotate(-.43);
      if (n % 3 === 0) {
        for (const a of [-1.12, 0, 1.12]) {
          g.save(); g.rotate(a);
          form(g, kurve([[0, 0], [-3.1, 4], [0, 8.5], [3.1, 4]], 4, true), farben[2], .8);
          feder(g, [[-1.6, 3], [0, 7]], 1.3, '#ffe8a6', n);
          g.restore();
        }
      } else {
        const blatt = [[0, 0], [-4, -1], [-7, 1], [-9, 6], [-4, 5], [-2, 8], [0, 13], [2, 8], [4, 5], [9, 6], [7, 1], [4, -1]];
        form(g, blatt, farben[n % 2], .8);
        for (const spitze of [[0, 12], [-7, 4], [7, 4]]) feder(g, [[0, 0], spitze], .85, klar('#ffe8b7', .93), n);
      }
    }
    g.restore();
  }
}
export const buchseite = (g, w, H) => { // Doppelseite mit Falz und Blattlagen am Rand
  for (let i = 3; i > 0; i--) { g.save(); g.translate(i * 2.4, i * 2.8); g.fillStyle = i % 2 ? '#bfa878' : '#d8c596'; g.fillRect(2, 2, w - 10, H - 12); g.lineWidth = 1; g.strokeStyle = 'rgba(40,24,10,.55)'; g.strokeRect(2, 2, w - 10, H - 12); g.restore(); }
  pergament(g, w - 8, H - 10, { seed: 21, rand: 4, riss: 0.4 }); const m = (w - 8) / 2, k = g.createLinearGradient(m - 60, 0, m + 60, 0); k.addColorStop(0, 'rgba(70,42,16,0)'); k.addColorStop(0.46, 'rgba(70,42,16,.36)'); k.addColorStop(0.5, 'rgba(40,22,8,.62)'); k.addColorStop(0.54, 'rgba(70,42,16,.3)'); k.addColorStop(1, 'rgba(70,42,16,0)'); g.fillStyle = k; g.fillRect(m - 60, 5, 120, H - 20);
  for (const s of [0, 1]) { const x = q => (s ? w - 8 - q : q); ranke(g, [[x(20), H - 34], [x(23), H * 0.72], [x(23), H * 0.45], [x(24), H * 0.2], [x(30), 26], [x(120), 28], [x(m * 0.55), 26]], { seed: 3 + s }); ranke(g, [[x(24), H - 30], [x(110), H - 34], [x(m * 0.6), H - 34]], { seed: 6 + s }); }
};
export const frieden = {
  mache(m, args = {}) {
    const L = AUFTRAEGE, ids = L.map(a => a.id), quer = L.length <= 6;
    let nr = Math.max(0, ids.indexOf(args.id || args.nach?.ref || fortschritt.zuletzt('frieden') || fortschritt.naechste(ids)));
    if (args.nach?.win && ids[nr + 1]) nr++;
    // Auf breiten Bildschirmen bekommt der Brief mehr Platz für die Ziele. Das Buch behält seinen Falz.
    const breite = 'clamp(32rem, 50vw - 18rem, 36rem)';
    const naechst = fortschritt.naechste(ids), B = h('.mm-briefplatz', { style: { width: breite } });
    const S = L.map((mi, i) => {
      const f = fortschritt.von(mi.id), gen = mi.map?.gen || {}, o = { wo: gen.template, zeit: mi.zeit ?? gen.season ?? i % 4, seed: i + 3, motiv: mi.motiv || motivVon(mi) };
      const bild = grund(h('span.mm-bogen', f && grund(h('span.mm-bogensiegel', { title: nachweis(f) }), (g, w, H) => siegel(g, w / 2, H / 2, w / 2 - 3, { seed: i + 2 }))), (g, w, H) => bogenbild(g, w, H, o));
      // Nach dem Sieg bleibt die letzte Zeile bei ihrem Bild, auch wenn der nächste Brief schon offen ist.
      const satz = (f ? mi.blatt?.nachher : mi.blatt?.vorher) || mi.sub;
      const frisch = args.nach?.win && args.nach.ref === mi.id;
      const bogen = 'min(14.25rem, 42%, 100% - 12rem)', wort = 'minmax(0, 1fr)';
      return h('button.mm-blattbild', {
        type: 'button', class: [f ? 'fertig' : '', mi.id === naechst && !f ? 'dran' : ''].join(' ').trim(),
        style: quer && { 'grid-template-columns': i % 2 ? wort + ' ' + bogen : bogen + ' ' + wort },
        'aria-label': `${mi.n}${f ? ', vollbracht' : ''}`, 'aria-description': [satz, nachweis(f)].filter(Boolean).join(' '),
        onclick: () => waehle(i), onfocus: () => { if (m.perTaste) waehle(i); },
      }, bild, h('span.mm-blattwort', h('b', mi.n), satz && h('small', { style: frisch && { color: 'var(--zinnober-dunkel)' } }, satz)));
    });
    const waehle = i => {
      nr = i; const mi = L[i]; if (!mi) return;
      fortschritt.zuletzt('frieden', mi.id);
      S.forEach((e, j) => { e.classList.toggle('an', j === i); e.toggleAttribute('data-erst', j === i); });
      // Auf besiegelten Blättern lässt sich der Anfang noch im Brief nachlesen.
      const anfang = fortschritt.von(mi.id) && mi.blatt?.vorher;
      const zeile = `${i + 1}. Blatt von ${L.length}` + (anfang ? ' · ' + mi.sub : '');
      legeBrief(B, brief(m, anfang ? { ...mi, sub: anfang } : mi, { zeile, los: stufe => missionStarten(m, mi, stufe), wort: 'Ans Werk' }));
    }; waehle(nr);
    const spalten = Math.max(4, 2 * Math.ceil(L.length / 4));
    const scherz = (quer || L.length % spalten > 0) && grund(h('.mm-randscherz', { style: quer && { height: 'min(4.25rem, 8%)' }, title: 'Der Schreiber hatte an diesem Tag wenig zu tun.' }), schneckenkampf);
    const falz = quer ? { 'column-gap': 'clamp(3rem, 10vw - 5.5rem, 5rem)' } : {};
    const buch = grund(h('.mm-buch', { 'data-gruppe': true, class: quer ? 'quer' : '', style: { '--n': spalten, right: `calc(${breite} + 3rem)`, ...falz } }, S, scherz), buchseite);
    const el = rahmen(m, { titel: 'Friedliche Jahre', unter: 'Alle Blätter stehen offen. Auf den besiegelten steht, was aus den Leuten wurde.', leib: [buch, B], tasten: [['← → ↑ ↓', 'blättern'], ['Eingabe', 'zum Auftrag']] }); el.classList.add('mm-frieden');
    return { el, fokus: () => S[nr], taste: e => { if (e.key === 'Enter' && e.target.classList?.contains('mm-blattbild')) { B.querySelector('[data-los]:not([disabled])')?.focus({ focusVisible: true }); return true; } }, merkzettel: () => ({ id: ids[nr] }) };
  },
};
