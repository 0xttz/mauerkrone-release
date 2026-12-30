// Fechtboden, Bereich „Stammrolle“: was die eigenen Leute erlebt haben. Links die Namen, auf dem Boden der Gewaehlte, unten seine Taten. Entwurf: docs/FECHTBODEN-OBERFLAECHE.md, Abschnitt 6.
// Oeffnen mit einem Bestimmten: { bereich: 'rolle', id } fuer Lebende, { bereich: 'rolle', nam } auch fuer Gefallene. Aussehen: css/fechtboden-rolle.css
import { h, wahl, knopf, ruhig, zahl, zeichen } from './menu-kit.js';
import { ic } from './hud-core.js';
import * as BAL from '../data/balance.js';
import * as WORTE from '../data/drill-texte.js';
import { GRADES, SCHOOLS } from '../data/drill.js';
import { UNITS } from '../data/units.js';
import { REIHE, RANGE, tusche, rangzeichen, schulname, nenn, viele, balken, strich } from './fechtboden-teile.js';

const EINER = ['Neuling', 'Erprobter', 'Veteran', 'Meister'], LEER = { leben: 'Noch hat sich keiner einen Namen gemacht. Das kommt mit dem ersten ernsten Kampf.', tot: 'Kein Name auf dieser Seite. So darf es bleiben.' };
// Brustbilder: wo in der Zeichnung der ruhig stehenden Figur (90 x 112) der Kopf sitzt, [quer, hoch, Hoehe einer Kachel] als Anteile des Blatts. So werden alle Koepfe gleich gross, auch der des Ritters
const KOPF = { militia: [0.5, 0.304, 0.667], spearman: [0.5, 0.304, 0.667], pikeman: [0.519, 0.304, 0.667], halberdier: [0.515, 0.304, 0.667], maceman: [0.494, 0.184, 0.796], swordsman: [0.468, 0.184, 0.796], lightcav: [0.412, 0.343, 0.456], knight: [0.412, 0.343, 0.456], archer: [0.466, 0.184, 0.796], xbowman: [0.453, 0.184, 0.796], pavisier: [0.453, 0.184, 0.796], monk: [0.401, 0.184, 0.796], ranger: [0.471, 0.184, 0.796], javelin: [0.5, 0.304, 0.667], axeman: [0.432, 0.184, 0.796], firebug: [0.447, 0.187, 0.792], climber: [0.527, 0.184, 0.796], banner: [0.494, 0.304, 0.667], medic: [0.527, 0.184, 0.796], ladder: [0.572, 0.303, 0.667], engineer: [0.527, 0.184, 0.796], sapper: [0.447, 0.184, 0.796] };
function brustbild(t, farbe) { const [x, y, m] = KOPF[t] || KOPF.swordsman, H = 1 / (0.56 * m), B = H * 90 / 112, pz = v => `${(v * 100).toFixed(1)}%`, e = tusche(t, 0, 'idle', 0.25, { w: 90, h: 112, farbe, boden: false }); for (const [k, v] of [['width', B], ['height', H], ['left', 0.5 - x * B], ['top', 0.4 - y * H]]) e.style.setProperty(k, pz(v)); return h('span.fb-brust', e); }
const gemerkt = new WeakMap(); // je Partie: { seite, k }, damit man nach einem Abstecher in die Uebung wieder beim selben Mann steht
const besiegte = n => (n ? `${zahl(n)} ${n === 1 ? 'Besiegter' : 'Besiegte'}` : 'noch keinen besiegt');

export const bereich = F => {
  const { R, w, p, game } = F, merk = gemerkt.get(w) || gemerkt.set(w, { seite: 'leben', k: 0 }).get(w); let L = [], wer = null, zeigUhr = 0, vorher = 'nah', offen = false, boden = '';
  // dieselbe Zeitrechnung wie die Kopfleiste der Partie (js/ui/hud-top.js, World.time)
  const datum = t => { const T = (t || 0) + (w.opt?.start || 0); return `${BAL.MONTHS[Math.floor(T % BAL.YEAR / BAL.MONTH)]} ${1250 + Math.floor(T / BAL.YEAR)}`; };
  const gegner = by => (by ? UNITS[by]?.n || String(by) : 'unbekannt');

  // ---------- Wer steht in der Rolle? Einheiten und Gefallene auf eine Form gebracht, auch aus alten Spielstaenden ohne diese Felder ----------
  const heer = () => w.units.filter(u => u.mil && u.pl === game.me && u.hp > 0 && !u.rm && UNITS[u.u] && u.u !== 'lord' && !UNITS[u.u].engine && !UNITS[u.u].beast);
  const lebend = u => ({ k: u.id, u, t: u.u, s: u.sc || 0, gr: Math.min(3, u.gr || 0), n: u.nam || nenn(u.u), b: u.bei || '', kl: u.kl || 0, np: u.np || 0, kt: u.kt || {}, tat: u.tat || [], xp: u.xp || 0 });
  const gefallen = (f, i) => ({ k: `g${i}`, f, t: UNITS[f.u] ? f.u : 'swordsman', s: f.sc || 0, gr: Math.min(3, f.gr ?? 2), n: f.n || nenn(f.u), b: f.b || '', kl: f.kl || 0, np: f.np || 0, kt: f.kt || {}, tat: f.tat || [], xp: 0 });
  const lebende = () => heer().filter(u => u.gr > 1).map(lebend).sort((a, b) => b.gr - a.gr || b.kl - a.kl || b.xp - a.xp || a.k - b.k), tote = () => (Array.isArray(p.fallen) ? p.fallen : []).filter(f => f && f.n).map(gefallen).reverse();
  const heerschau = R => [3, 2, 1, 0].map(g => [g, R.filter(q => (q.gr || 0) === g).length]).filter(q => q[1]).map(([g, n]) => `${zahl(n)} ${n === 1 ? EINER[g] : RANGE[g]}`).join(' · ');
  const art = q => [nenn(q.t), SCHOOLS[q.t] && schulname(q.t, q.s)].filter(Boolean).join(' · ');

  // ---------- Blatt „rolle“ ----------
  const schau = h('p.fb-sub'), liste = h('.fb-maenner.rollen', { role: 'listbox' }), lernen = h('.fb-lernen');
  const zeile = q => h('button.fb-mann', { type: 'button', role: 'option', class: q.f ? 'tot' : '', 'aria-selected': 'false', 'data-k': q.k, 'aria-label': `${q.n}${q.b ? `, ${q.b}` : ''}, ${art(q)}, ${GRADES[q.gr].n}, ${besiegte(q.kl)}`, onfocus: () => waehle(q), onclick: e => { const war = wer === q; e.currentTarget.focus({ preventScroll: true }); waehle(q); if (war) gruss(); } },
    brustbild(q.t, F.farbe), h('span.fb-mname', h('b', q.n), q.b && h('em', q.b), h('small', art(q))), h('span.fb-mrang', { title: `${GRADES[q.gr].n}, ${besiegte(q.kl)}` }, rangzeichen(q.gr, 1.125), q.f ? h('span.fb-kreuz', strich('tot', 1)) : h('span.zahl', zahl(q.kl))));
  function listeNeu(weich) {
    L = merk.seite === 'tot' ? tote() : lebende(); schau.textContent = heerschau(merk.seite === 'tot' ? L : heer()); schau.hidden = !schau.textContent; liste.setAttribute('aria-label', merk.seite === 'tot' ? 'Gefallene' : 'Veteranen und Meister'); liste.classList.toggle('leer', !L.length); liste.scrollTop = 0;
    liste.replaceChildren(...(L.length ? L.map(zeile) : [h('p.fb-leer', LEER[merk.seite])])); lernenNeu(); wer = null; if (weich && !ruhig()) for (const e of [liste, lernen]) e.animate({ opacity: [0.1, 1] }, { duration: 140 });
    const q = L.find(m => m.k === merk.k) || L[0]; if (q) { waehle(q); const e = eintrag(q), o = e.offsetTop - liste.clientHeight / 2 + e.offsetHeight / 2; if (e.offsetTop + e.offsetHeight > liste.clientHeight) liste.scrollTop = o; } else niemand();
  }
  const eintrag = q => liste.querySelector(`[data-k="${q.k}"]`);
  // Wer erprobt ist und noch keine Schule kann: ein Klick fuehrt zur Lehrzeile der Uebung
  function lernenNeu() {
    lernen.hidden = merk.seite === 'tot'; if (lernen.hidden) return; if (p.locked?.includes('drill')) { lernen.replaceChildren(h('.unterzeile', 'Wer lernen kann'), h('p.fb-sub', 'In dieser Mission wird nicht ausgebildet.')); return; }
    const M = new Map(); for (const u of heer()) if (u.gr > 0 && !u.sc && SCHOOLS[u.u] && u.o?.k !== 'drill') (M.get(u.u) || M.set(u.u, []).get(u.u)).push(u.id); const T = REIHE.filter(t => M.has(t));
    lernen.replaceChildren(h('.unterzeile', h('span', 'Wer lernen kann'), T.length && h('small', 'erprobt, ohne Schule')), T.length ? h('.fb-lernliste.rollen', { 'data-gruppe': '' }, T.map(t => { const ids = M.get(t), satz = `${viele(t, ids.length)}, erprobt, ohne Schule`; return h('button.fb-lern', { type: 'button', title: `${satz}. Klicken: Schule aussuchen`, 'aria-label': satz, 'data-ton': 'page', onclick: () => F.geh('uebung', { t, ids }) }, h('span.fb-wb', { html: ic(t, 24) }), h('span', viele(t, ids.length)), zeichen('rechts', 0.8)); })) : h('p.fb-sub', 'Im Augenblick kann niemand etwas lernen. Erprobt wird man im Kampf oder beim Üben an der Kaserne.'));
  }

  // ---------- Waehlen: Zeile, Lesepult und Figur gehen miteinander ----------
  function waehle(q) {
    if (wer === q) return; const erst = !wer; wer = q; merk.k = q.k; for (const e of liste.children) { const an = e.dataset.k === String(q.k); if (e.getAttribute('aria-selected') !== String(an)) e.setAttribute('aria-selected', an); if (an) e.dataset.erst = ''; else delete e.dataset.erst; } pult(q);
    clearTimeout(zeigUhr); if (q.f) leeren(); else if (erst) stelle(q); else zeigUhr = setTimeout(() => stelle(q), 90); // wer mit den Pfeilen durchblaettert, laesst nicht jeden einzeln antreten
  }
  const kamera = wie => { if (R.blick !== wie) R.kamera(wie); };
  function stelle(q) { const blick = boden === 'mann' ? R.blick : 'halb'; boden = 'mann'; R.zeig({ t: q.t, s: q.s, gr: q.gr, nam: q.n, farbe: F.farbe, seed: (q.k * 0.618034) % 1 }); R.er.da = 0; kamera(blick); gruss(); } // er tritt allein an, ohne den Uebungspartner
  const gruss = () => { if (wer && !wer.f && boden === 'mann') R.tu('gruss', { schleife: false }); };
  function leeren() { clearTimeout(zeigUhr); if (boden !== 'leer') { boden = 'leer'; R.zeig(null); R.kamera('platz'); } }
  function niemand() { wer = null; merk.k = 0; leeren(); if (offen) { F.leiste(null); offen = false; } }

  // ---------- Lesepult „taten“ ----------
  const person = h('.fb-person'), blatt = h('.fb-tatenblatt.auf-hell.rollen', { 'data-rollen': '', 'aria-label': 'Taten' });
  function pult(q) {
    person.replaceChildren(...(q.f ? grab(q) : mann(q)).filter(Boolean)); blatt.replaceChildren(...taten(q)); blatt.scrollTop = 0; if (!offen) { offen = true; F.leiste('taten', h('.fb-stamm', person, blatt)); } else if (!ruhig()) for (const e of [person, blatt.firstElementChild]) e?.animate({ opacity: [0.15, 1] }, { duration: 130 });
    requestAnimationFrame(() => { if (blatt.scrollHeight > blatt.clientHeight + 2) blatt.tabIndex = 0; else blatt.removeAttribute('tabindex'); });
  }
  const kopf = q => [h('h3', q.n), q.b && h('p.fb-bei', q.b), h('p', [art(q), GRADES[q.gr].n].join(' · '))];
  function mann(q) {
    const u = q.u, arten = Object.entries(q.kt).filter(([t, n]) => UNITS[t] && n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => viele(t, n)).join(', '), G = GRADES[q.gr], N = GRADES[q.gr + 1];
    return [...kopf(q), h('p', [besiegte(q.kl), q.np && `${zahl(q.np)} abgewehrt`].filter(Boolean).join(' · ')), arten && h('p.leise', { title: arten }, arten), N && h('.fb-weg', h('span', `Erfahrung bis ${N.n}`), balken(Math.max(0, Math.min(1, (q.xp - G.xp) / (N.xp - G.xp))), 'schmal gold', `${zahl(q.xp)} von ${zahl(N.xp)}`)),
      h('.fb-pknoepfe', { 'data-gruppe': '' }, knopf('Zeig ihn mir', { art: 'klein', titel: 'Zurück in die Burg, dorthin, wo er gerade steht', on: () => hin(u) }), knopf('Seine Bewegungen', { art: 'klein', ton: 'page', on: () => F.geh('uebung', { t: q.t, s: q.s, gr: q.gr, nam: q.n, ids: [u.id] }) }), !q.s && SCHOOLS[q.t] && !p.locked?.includes('drill') && u.o?.k !== 'drill' && knopf('Schule lehren', { art: 'klein', ton: 'page', on: () => F.geh('uebung', { t: q.t, ids: [u.id] }) }))];
  }
  const grab = q => [...kopf(q), h('p', [besiegte(q.kl), q.np && `${zahl(q.np)} abgewehrt`].filter(Boolean).join(' · ')), h('p.fb-ende', `Gefallen im ${datum(q.f.t)}, Gegner: ${gegner(q.f.by)}`)];
  // Eine Zeile der Chronik. Unbekannte Arten (aeltere oder neuere Staende) fallen still weg
  function spruch(e, u, i) { try { const f = WORTE.GESCHICHTE?.[e[1]]; if (!f) return ''; let wie = 0; for (let k = 0; k < i; k++) if (u.tat[k][1] === e[1]) wie++; return f(e[2], u, wie) || ''; } catch { return ''; } }
  function taten(q) {
    const Z = [], u = q.u || { ...q.f, id: q.f.t | 0, u: q.t, tat: q.tat }; q.tat.forEach((e, i) => { const s = Array.isArray(e) && spruch(e, u, i); if (s) Z.unshift(h('li', h('time', datum(e[0])), h('span', s))); }); const her = WORTE.herkunftSatz?.(q.n); if (her) Z.push(h('li.her', h('time', 'Herkunft'), h('span', her)));
    let nach = ''; if (q.f) { try { nach = WORTE.nachruf?.(q.f, { datum }) || ''; } catch { nach = ''; } nach ||= 'Von ihm steht hier nur noch der Name. Das ist mehr, als die meisten bekommen.'; }
    return [nach && h('p.fb-nachruf', nach), Z.length ? h('ul.fb-taten', Z) : !q.f && h('p.fb-leer', 'Seine Geschichte hat noch keiner aufgeschrieben. Er erzählt sie aber gern.')].filter(Boolean);
  }
  function hin(u) { F.m.close(); if (!w.unit(u.id)) return; game.select([u.id]); game.focus(u.x, u.z, { dist: 15 }); }

  // ---------- Seite: Lebende oder Gefallene, und wer aufgeschlagen wird ----------
  const seiten = () => { const a = lebende().length, b = tote().length; return wahl([['leben', `Lebende ${zahl(a)}`, 'Veteranen und Meister deiner Burg'], ['tot', `Gefallene ${zahl(b)}`, 'Wer nicht zurückgekommen ist']], merk.seite, v => { merk.seite = v; merk.k = 0; listeNeu(true); }, { name: 'Seite der Stammrolle', art: 'fb-seiten' }); };
  function suche(a) { // args.id: Einheit, args.nam: Name, auch eines Gefallenen
    if (a.id && lebende().some(q => q.k === a.id)) { merk.seite = 'leben'; merk.k = a.id; return; } const n = a.nam || (typeof a.id === 'string' ? a.id : ''); if (!n) return; for (const [s, M] of [['leben', lebende()], ['tot', tote()]]) { const q = M.find(m => m.n === n); if (q) { merk.seite = s; merk.k = q.k; return; } }
  }
  const auf = wie => { F.blatt('rolle', [h('h2', 'Stammrolle'), seiten(), schau, liste, lernen], wie); listeNeu(); };
  const weiter = d => { if (!L.length) return; const q = L[(L.indexOf(wer) + d + L.length) % L.length], e = eintrag(q); e.focus({ preventScroll: true, focusVisible: true }); e.scrollIntoView({ block: 'nearest' }); waehle(q); };

  return {
    an(a = {}) { vorher = R.blick === 'platz' ? 'nah' : R.blick || 'nah'; suche(a); auf(a.erst ? 'rein' : 'um'); },
    neu(a) { if (a.id || a.nam) { suche(a); auf('um'); } },
    aus() { clearTimeout(zeigUhr); R.er.da = 1; kamera(vorher); },
    fokus: () => (wer && eintrag(wer)) || F.el.querySelector('.fb-seiten'),
    taste(e) { switch (e.code) { case 'KeyA': weiter(-1); return true; case 'KeyD': weiter(1); return true; case 'Home': case 'End': if (!L.length) return false; weiter(e.code === 'Home' ? -L.indexOf(wer) : L.length - 1 - L.indexOf(wer)); return true; } return false; },
  };
};
