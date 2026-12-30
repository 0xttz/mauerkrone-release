// Menueseite „Fechtboden“: eine aufgeschlagene Seite aus dem Fechtbuch der Meisterin Walpurgis ueber der lebenden Szene.
//   menu.open('fechtboden', { von: 'start' | 'kaserne', t, s, gr, ids, bereich: 'uebung' | 'kampf' | 'duell' | 'rolle', id })
// Hier steht der Rahmen: Lesezeichen, Kamera, Ansage, Tasten, Gesten, Einfuehrung. Die vier Bereiche sind eigene Dateien und liefern
//   export const bereich = F => ({ an(args), aus(), fokus?(), taste?(e), leer?(), zurueck?(), neu?(args), groesse?() })
// F ist der gemeinsame Zugriff: { m, game, R, st, w, p, farbe, blatt(), leiste(), ansage(), ruf(), geh(), ton(), sichern(), el }. Entwurf: docs/FECHTBODEN-OBERFLAECHE.md
import { h, knopf, lesen, merken, ruhig, zeichen } from './menu-kit.js';
import { zurueck } from './menu-rahmen.js';
import { grund, banner, pergament } from './menu-malen.js';
import { taste as kappe } from './hud-core.js';
import { UNITS } from '../data/units.js';
import { SCHOOLS } from '../data/drill.js';
import { FREI } from '../data/fechtboden-frei.js';
import { regie } from './fechtboden-regie.js';
import { meistersiegel, strich } from './fechtboden-teile.js';

const BEREICHE = [['uebung', 'Übung', () => import('./fechtboden-uebung.js')], ['kampf', 'Schaukampf', () => import('./fechtboden-kampf.js')], ['duell', 'Selbst fechten', () => import('./fechtboden-zweikampf.js')], ['rolle', 'Stammrolle', () => import('./fechtboden-rolle.js')]].filter(q => FREI[q[0]]), da = id => BEREICHE.some(q => q[0] === id); // was noch in Arbeit ist, steht in js/data/fechtboden-frei.js
const LOCKT = { kampf: 'Schaukampf für den ehrlichen Vergleich', duell: 'Selbst fechten für die Mutigen', rolle: 'die Stammrolle für alle, die schon einen Namen haben' };
const KAMERA = [['nah', 'Aus der Nähe'], ['halb', 'Auf Abstand'], ['seite', 'Von der Seite'], ['platz', 'Der ganze Platz'], ['verfolgen', 'Mitgehen', 'mit']];
const GRUSS = 'mk.fechtboden.gruss', STAND = 'mk.fechtboden';
export const TASTEN = [BEREICHE[1] && [BEREICHE.map((_, i) => i + 1).join(' '), 'Bereich wählen'], ['Leer', da('duell') ? 'abspielen, anhalten, im Gang abwehren' : 'abspielen und anhalten'], [', .', 'Zeitleiste zurück und vor'], ['− +', 'langsamer, schneller'], ['L', 'Zeitlupe'], ['W', 'wiederholen'], ['A D', 'vorige, nächste Truppe'], ['S', 'Schule wechseln'], ['P', 'beide Schulen zugleich'], ['C', 'nächste Kamera'], ['Q E', 'Kamera drehen'], da('kampf') && ['O', 'Boden oder Mauer'], ['Esc', 'einen Schritt zurück']].filter(Boolean);

export const fechtboden = {
  deckt: false,
  mache(m, args = {}) {
    const g = m.game, R = regie(g, g.stage), w = g.world, p = w?.pl?.[g.me] || null, alt = lesen(STAND, {}), ab = [];
    let weg = false, bereit = false, B = null, ansageUhr = 0, rufUhr = 0, dreh = 0, blattName = '', leisteName = '', schritt = -1;
    const mann = args.ids?.length === 1 ? w?.unit?.(args.ids[0]) : null, t0 = UNITS[args.t] ? args.t : UNITS[alt.t] && !args.von ? alt.t : UNITS[alt.t] ? alt.t : 'swordsman';
    const st = { t: t0, s: args.s ?? (args.t ? mann?.sc || 1 : alt.s ?? 1), gr: args.gr ?? (mann ? mann.gr : alt.gr ?? 2), nam: mann?.nam || '', ids: args.ids?.length ? args.ids.slice() : null, bereich: args.bereich || (args.t ? 'uebung' : alt.bereich !== 'rolle' ? alt.bereich : 'uebung') || 'uebung', tempo: alt.tempo ?? 1, kampf: alt.kampf || null, duell: alt.duell || null, wieder: alt.wieder ?? true, paar: !!alt.paar }; if (!SCHOOLS[st.t]) st.s = 0; if (!da(st.bereich)) st.bereich = 'uebung';

    // ---------- Teile des Rahmens ----------
    const frei = h('.fb-frei'), kopf = h('.fb-kopf', zurueck(m), h('h1', 'Fechtboden')), links = h('.fb-links'), unten = h('.fb-unten'), zettel = h('.fb-ansage.pergament', { role: 'status', hidden: true }), ruf = h('.fb-ruf', { role: 'status' });
    const lz = BEREICHE.map(([id, n], i) => { const zu = id === 'rolle' && !p, b = h('button.fb-lz', { type: 'button', role: 'tab', 'aria-selected': 'false', 'aria-disabled': zu || null, 'data-id': id, onclick: () => F.geh(id) }, h('span', zu ? zeichen('schloss', 0.9) : h('kbd', String(i + 1)), n)); return grund(b, (q, W, H) => { const an = b.getAttribute('aria-selected') === 'true'; banner(q, W, H, { farbe: zu ? '#40352a' : an ? '#b23a24' : '#5a2116', seed: 3 + i, borte: an }); }); }), zeichenReihe = h('.fb-zeichen', { role: 'tablist', 'aria-label': 'Bereiche' }, lz);
    // Ein Lesezeichen haengt erst, wenn sein Bereich geladen ist. So gibt es keine toten Knoepfe, und der Wechsel geht spaeter sofort
    lz.forEach((b, i) => { b.hidden = true; BEREICHE[i][2]().then(() => { b.hidden = false; b._mal?.(true); }, () => { }); });
    const kam = KAMERA.map(([id, n, bild]) => h('button.knopf.bild.klein', { type: 'button', role: 'radio', 'aria-checked': 'false', hidden: id === 'verfolgen', title: n, 'data-id': id, onclick: () => R.kamera(id) }, strich(bild || id, 1.15))), rand = h('.fb-rand.tafel.schlicht', h('.fb-kamera', { role: 'radiogroup', 'aria-label': 'Kamera' }, kam), h('button.knopf.bild.klein', { type: 'button', title: 'Griffe und Tasten (I)', onclick: () => hilfe() }, '?'));
    const lade = h('.fb-lade.pergament', h('p', 'Der Fechtboden wird gefegt …'), h('span.balken.gold', h('i'))), el = h('.fb', { class: p ? 'partie' : '' }, frei, kopf, zeichenReihe, links, unten, rand, ruf, lade); unten.append(zettel);

    // ---------- gemeinsamer Zugriff der Bereiche ----------
    const F = {
      m, game: g, R, st, w, p, el, farbe: p ? p.color : alt.farbe ?? 0,
      ton: k => g.play?.(k), sichern() { merken(STAND, { t: st.t, s: st.s, gr: st.gr, bereich: st.bereich, tempo: st.tempo, kampf: st.kampf, duell: st.duell, wieder: st.wieder, paar: st.paar, farbe: p ? alt.farbe : undefined }); },
      // Blatt links: name = eins der acht Blaetter, inhalt = Elemente, wie = 'um' (umblaettern) | 'rein' | 'rolle' (Urkunde) | '' (sofort). null raeumt es weg
      blatt(name, inhalt, wie = 'um') {
        const war = [...links.children].find(e => !e.inert); if (!name) { blattName = ''; if (war) { war.inert = true; gehRaus(war); } feld(); return null; }
        if (war && blattName === name && wie === '') { war.querySelector('.fb-inhalt').replaceChildren(...[inhalt].flat(9).filter(Boolean)); return war; }
        const e = h('.fb-blatt.auf-hell', { 'data-blatt': name, class: name === 'urkunde' || name === 'ausgang' ? 'fb-urk' : '' }, h('.fb-inhalt', inhalt)); grund(e, (q, W, H) => pergament(q, W, H, { seed: 3 + name.length, rand: 6, falten: 1 }), { rand: 7 }); blattName = name; links.append(e);
        if (war) { war.inert = true; if (ruhig() || wie === '') war.remove(); else if (wie === 'um') war.animate({ transform: ['perspective(60rem) rotateY(0)', 'perspective(60rem) rotateY(-70deg)'], opacity: [1, 0] }, { duration: 140, easing: 'ease-in', fill: 'forwards' }).onfinish = () => war.remove(); else gehRaus(war); }
        if (!ruhig() && wie) e.animate(wie === 'um' ? { transform: ['perspective(60rem) rotateY(50deg)', 'none'], opacity: [0, 1] } : wie === 'rolle' ? { clipPath: ['inset(0 0 100% 0)', 'inset(0 -1rem -1rem -1rem)'] } : { transform: ['translateX(-1.5rem)', 'none'], opacity: [0, 1] }, { duration: wie === 'rolle' ? 260 : 220, delay: war && wie === 'um' ? 60 : 0, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }); if (wie === 'um' && war) F.ton('page'); feld(); return e;
      },
      get blattName() { return blattName; },
      // Lesepult unten: name = 'zeit' | 'verlauf' | 'zweikampf' | 'taten', null nimmt es weg
      leiste(name, inhalt) {
        const war = [...unten.children].find(e => e.classList.contains('fb-leiste') && !e.inert); if (war) { war.inert = true; if (ruhig()) war.remove(); else { war.classList.add('geht'); war.animate({ opacity: [1, 0], transform: ['none', name ? 'none' : 'translateY(1rem)'] }, { duration: 130, fill: 'forwards' }).onfinish = () => war.remove(); } } leisteName = name || ''; if (!name) { feld(); return null; }
        const e = h('.fb-leiste.tafel.schlicht', { 'data-leiste': name }, inhalt); unten.append(e); if (!ruhig()) e.animate({ opacity: [0, 1], transform: ['translateY(1rem)', 'none'] }, { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' }); feld(); return e;
      },
      // Walpurgis spricht. o: { dauer (s, 0 = bleibt), knoepfe }
      ansage(text, o = {}) {
        clearTimeout(ansageUhr); if (!text) { if (!zettel.hidden) { const z = () => { zettel.hidden = true; }; ruhig() ? z() : (zettel.animate({ opacity: [1, 0] }, { duration: 150 }).onfinish = z); } return; } zettel.replaceChildren(meistersiegel(), h('div', h('b', 'Walpurgis'), h('span', text), o.knoepfe && h('.fb-aknoepfe', o.knoepfe))); zettel.hidden = false; if (!ruhig()) zettel.animate({ opacity: [0, 1], transform: ['translateY(.5rem)', 'none'] }, { duration: 150, easing: 'ease-out' }); if (o.dauer !== 0) ansageUhr = setTimeout(() => F.ansage(null), (o.dauer || 8) * 1000);
      },
      // Zuruf ueber dem freien Feld (Zweikampf)
      ruf(text) { clearTimeout(rufUhr); ruf.textContent = text; if (ruhig()) { rufUhr = setTimeout(() => { ruf.textContent = ''; }, 1500); return; } ruf.getAnimations().forEach(a => a.cancel()); ruf.animate({ opacity: [0, 1, 1, 0], transform: ['translate(-50%, .375rem) scale(.96)', 'translate(-50%, 0)', 'translate(-50%, 0)', 'translate(-50%, -.375rem)'], offset: [0, 0.06, 0.8, 1] }, { duration: 1490, fill: 'forwards' }); },
      // Truppe, Schule oder Rang an die Regie geben
      zeig(o = {}) { Object.assign(st, o); if (!SCHOOLS[st.t]) st.s = 0; R.zeig({ t: st.t, s: st.s, gr: st.gr, nam: st.nam, farbe: F.farbe }); F.sichern(); },
      async geh(id, a = {}) {
        if (!bereit || !da(id)) return; if (id === 'rolle' && !p) { F.ton('deny'); F.ansage('Die Stammrolle führe ich nur in einer laufenden Partie. Hier draußen hat noch keiner einen Namen.'); return; } if (B && id === st.bereich && !a.neu) { B.neu?.(a); return; }
        const M = await BEREICHE.find(q => q[0] === id)[2](); if (weg) return; const erst = !B; if (schritt >= 0) grussAus(); B?.aus?.(); F.ansage(null); st.bereich = id; el.dataset.bereich = id; el.classList.remove('laeuft'); for (const b of lz) { b.setAttribute('aria-selected', b.dataset.id === id); b._mal?.(true); }
        R.setzArt(id === 'kampf' ? 'kampf' : id === 'duell' ? 'duell' : 'uebung'); kam[4].hidden = id !== 'kampf'; // mitgehen kann man nur mit einem Kampf
        R.tempo = R.soll = id === 'uebung' ? st.tempo || 1 : 1; B = M.bereich(F); F.B = B; B.an(a); F.sichern(); feld(); if (!erst) F.ton('page'); if (!a.still) fokus();
      },
    };
    const gehRaus = e => { if (ruhig()) return e.remove(); e.animate({ transform: ['none', 'translateX(-1.5rem)'], opacity: [1, 0] }, { duration: 120, easing: 'ease-in', fill: 'forwards' }).onfinish = () => e.remove(); }, fokus = () => { const z = B?.fokus?.() || links.querySelector('[data-erst],button') || lz[0]; z?.focus?.({ preventScroll: true, focusVisible: m.perTaste }); };

    // ---------- Groesse: Klassen und freies Feld fuer die Kamera ----------
    const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const feld = () => requestAnimationFrame(() => { if (weg) return; const e = rem(), l = [...unten.children].find(q => q.classList.contains('fb-leiste') && !q.inert); R.frei = { l: (blattName ? 21.5 : 1) * e, o: 4.5 * e, r: 4.75 * e, u: l ? l.offsetHeight + 1.5 * e : e }; });
    const groesse = () => { const e = rem(), W = innerWidth / e, H = innerHeight / e; el.classList.toggle('eng', W < 90); el.classList.toggle('flach', H < 56); el.classList.toggle('weit', W > 120); B?.groesse?.(); feld(); }; addEventListener('resize', groesse); ab.push(() => removeEventListener('resize', groesse)); groesse();

    // ---------- Kamera: Knoepfe, Tasten, Gesten ----------
    const kamMal = (id, eigen) => { for (const b of kam) { const an = b.dataset.id === id; b.setAttribute('aria-checked', an); b.classList.toggle('an', an && !eigen); b.classList.toggle('fast', an && !!eigen); } }; ab.push(R.on('kamera', id => kamMal(id, false)));
    const eigen = () => kamMal(R.blick, true), rig = () => R.platz?.rig; let zeiger = null;
    frei.addEventListener('pointerdown', e => { if (e.button > 0 || !bereit) return; zeiger = { x: e.clientX, y: e.clientY }; frei.setPointerCapture(e.pointerId); frei.classList.add('zieht'); document.activeElement?.blur?.(); m.el.focus({ preventScroll: true }); }); frei.addEventListener('pointermove', e => { if (!zeiger) return; const dx = e.clientX - zeiger.x, dy = e.clientY - zeiger.y; zeiger.x = e.clientX; zeiger.y = e.clientY; if (!dx && !dy) return; rig().rotate(-dx * 0.0062); rig().tilt(dy * 0.0042); eigen(); });
    for (const k of ['pointerup', 'pointercancel']) frei.addEventListener(k, () => { zeiger = null; frei.classList.remove('zieht'); }); frei.addEventListener('dblclick', () => R.kamera(R.blick)); frei.addEventListener('wheel', e => { e.preventDefault(); if (!bereit) return; if (e.ctrlKey) rig().zoom(Math.exp(e.deltaY * 0.011)); else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) rig().rotate(e.deltaX * 0.0045); else rig().zoom(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0028))); eigen(); }, { passive: false });
    ab.push(R.on('bild', dt => { if (dreh && rig()) { rig().rotate(dreh * dt * 1.7); } })); const hoch = e => { if ((e.code === 'KeyQ' && dreh < 0) || (e.code === 'KeyE' && dreh > 0)) dreh = 0; B?.los?.(e); }; addEventListener('keyup', hoch, true); ab.push(() => removeEventListener('keyup', hoch, true)); const aus = () => { dreh = 0; B?.weg?.(); }; addEventListener('blur', aus); ab.push(() => removeEventListener('blur', aus));

    // ---------- Tastenhilfe und Einfuehrung ----------
    const hilfe = () => m.schau(zu => h('.pergament.urkunde.fb-hilfe', { 'aria-label': 'Griffe und Tasten' }, h('h2', 'Griffe und Tasten'), h('.fb-tasten', TASTEN.map(([k, was]) => h('span', k.split(' ').map(q => h('kbd.taste', q)), ' ', was))), h('p.leise', 'Die Buchstaben der Bewegungen stehen auf ihren Knöpfen. Ziehen dreht die Kamera, zwei Finger holen heran, doppelt klicken stellt sie zurück.'), h('.mm-knoepfe', knopf('Schließen', { art: 'haupt', on: () => zu() }), knopf('Einführung noch einmal', { art: 'still', on: () => { zu(); F.geh('uebung').then(() => gruss(0)); } }))));
    const GRUESSE = [[() => links.querySelector('.fb-blatt'), 'Willkommen auf dem Fechtboden. Ich bin Walpurgis und bringe deinen Leuten bei, wo vorn ist. Links wählst du, wen du sehen willst und welche Schule er ficht.'], [() => unten.querySelector('.fb-streifen'), 'Das ist mein Fechtbuch, Bild für Bild. Zieh an dem Streifen, und der Kämpfer folgt dir vor und zurück, so langsam du willst.'], [() => unten.querySelector('.fb-zuege'), 'Jede Bewegung hat ihr Bild und ihre Taste. Schau erst mit einem Zehntel des Tempos zu, dann mit einem ganzen. Danach glaubst du mir, dass es Arbeit ist.'], BEREICHE[1] && [() => zeichenReihe, `Oben die Lesezeichen: ${BEREICHE.slice(1).map(q => LOCKT[q[0]]).join(', ')}.`]].filter(Boolean);
    const grussAus = () => { if (schritt < 0) return; schritt = -1; merken(GRUSS, 1); el.querySelectorAll('.fb-zeig').forEach(e => e.classList.remove('fb-zeig')); F.ansage(null); }; function gruss(i) { el.querySelectorAll('.fb-zeig').forEach(e => e.classList.remove('fb-zeig')); if (i >= GRUESSE.length) return grussAus(); schritt = i; const [wo, text] = GRUESSE[i]; wo()?.classList.add('fb-zeig'); F.ansage(text, { dauer: 0, knoepfe: [h('span.leise', `${i + 1} von ${GRUESSE.length}`), knopf(i < GRUESSE.length - 1 ? 'Weiter' : 'Verstanden', { art: 'klein', on: () => gruss(i + 1) }), i < GRUESSE.length - 1 && knopf('Genug geredet', { art: 'still klein', on: grussAus })] }); } F.grussSchritt = i => { if (schritt === i) gruss(i + 1); };

    // ---------- los ----------
    R.bau((q, txt) => { lade.querySelector('.balken').style.setProperty('--w', q); }).then(() => { if (weg) return; bereit = true; lade.remove(); R.an(); R.zeig({ t: st.t, s: st.s, gr: st.gr, nam: st.nam, farbe: F.farbe }); kamMal(R.blick); return F.geh(st.bereich === 'rolle' && !p ? 'uebung' : st.bereich, { ...args, still: false, erst: true }).then(() => { if (!lesen(GRUSS) && st.bereich === 'uebung') setTimeout(() => { if (!weg && st.bereich === 'uebung') gruss(0); }, 500); }); }, e => { console.error('[fechtboden]', e); if (weg) return; m.melde('Der Fechtboden wird gerade gefegt. Bitte später noch einmal.'); m.back(); });
    // Leertaste gehoert dem Bereich, auch wenn eine Wahl den Fokus hat
    el.addEventListener('keydown', e => { if (e.code !== 'Space' || m.dialog || !B?.leer || e.target.closest?.('.fb-ansage')) return; if (B.leer(e)) { e.preventDefault(); e.stopPropagation(); } }, true);

    return {
      el, fokus: () => el.querySelector('.mm-zurueck'), merkzettel: () => ({ von: args.von, t: st.t, s: st.s, gr: st.gr, ids: st.ids, bereich: st.bereich }),
      zurueck() { if (m.dialog) return false; if (schritt >= 0) { grussAus(); return true; } return !!B?.zurueck?.(); },
      taste(e) {
        if (m.dialog || !bereit) return false; const c = e.code, um = e.shiftKey; if (c === 'Space') return !!B?.leer?.(e); if (B?.vor?.(e)) return true; // vor: Tasten, die im Gang Vorrang haben
        if (/^Digit[1-4]$/.test(c) && !um) { const i = c.slice(5) - 1; if (lz[i] && !lz[i].hidden) F.geh(BEREICHE[i][0]); return true; } if (c === 'KeyC') { const L = KAMERA.map(q => q[0]).filter((_, n) => !kam[n].hidden), i = L.indexOf(R.blick); R.kamera(L[(i + (um ? L.length - 1 : 1)) % L.length]); F.ton('click'); return true; } if (c === 'KeyQ' || c === 'KeyE') { dreh = c === 'KeyQ' ? -1 : 1; eigen(); return true; } if (c === 'KeyI') { hilfe(); return true; } return !!B?.taste?.(e);
      },
      raus() { if (weg) return; weg = true; clearTimeout(ansageUhr); clearTimeout(rufUhr); B?.aus?.(); for (const f of ab) f(); F.sichern(); R.frei = null; R.aus(); },
    };
  },
};
export { kappe };
