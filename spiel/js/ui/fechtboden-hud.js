// Fechtboden in der laufenden Partie: Rangzeichen, Name, Erfahrung, Kampfschulen und Unterricht im Auswahlfeld, „Auf dem Hof“ an der Kaserne, Meldungen, Tipp, Handbuch.
// hud-wahl.js, hud-melden.js, hud-lehre.js, hud.js und menu-wissen.js rufen nur hier hinein. Entwurf: docs/FECHTBODEN-OBERFLAECHE.md 7.2, 7.3, 13.6. Aussehen: css/fechtboden-hud.css
// Gerechnet wird nichts Eigenes: Preis, Dauer und Gruende kommen aus lesson() und closed(), Worte aus effects(), ausgeloest wird mit { t: 'drill', ids, s }.
import { h, I, txt, cls, att, zeig, neu, sty, kopf, zeile, fuss, kbd, taste as kappe, z0, kl } from './hud-core.js';
import * as K from './hud-info.js';
import { tipTruppe } from './hud-tips.js';
import { lesen, merken } from './menu-kit.js';
import { REIHE, RANGE, nenn, viele, rangzeichen, rangwort, wirkungen, artmarke, schulkarte, tusche } from './fechtboden-teile.js';
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { DRILL, GRADES, SCHOOLS, school } from '../data/drill.js';
import { FREI } from '../data/fechtboden-frei.js';
import { rangsatz } from '../data/drill-texte.js';
import { lesson, closed, def } from '../sim/drill.js';

const EINER = ['Neuling', 'Erprobter', 'Veteran', 'Meister'], BIS = ['', 'bis er erprobt ist', 'bis zum Veteranen', 'bis zum Meister'], ARTEN = [['ruhig', 'Die ruhige'], ['wild', 'Die stürmische']], GOLD = 'Es fehlt Gold', TASTE = 'KeyI';
const reift = u => !!u.mil && !!UNITS[u.u] && !UNITS[u.u].engine && !UNITS[u.u].beast, balken = () => h('span.balken.schmal.gold', h('i')), ist = (n, a, b) => (n === 1 ? a : b);
export const gesperrt = p => !FREI.partie || !!p?.locked?.includes('drill'); // Missionen ohne Ausbildung
export const lernt = u => (u.o?.k === 'drill' ? u.o.s : 0), uebt = u => !!u.sp && !u.o && !u.tg && !u.path;

// ---------- Rechnung ----------
// Was kann diese Truppe (L, alle von einer Art) an Schule s lernen? k = Gold, das noch da ist. Gleiche Reihenfolge und gleiche Pruefung wie drillCmd, damit Anzeige und Ergebnis uebereinstimmen
export function lage(w, L, s, k = w.pl[L[0].pl].gold) {
  const q = { n: L.length, frei: 0, ids: [], gold: 0, je: 0, um: 0, roh: 0, kann: 0, lernt: 0, rest: 0, teil: 0, sek: 0, voll: 0, zu: '' }; q.zu = closed(w, L[0].pl, L.reduce((a, u) => a + u.x, 0) / L.length, L.reduce((a, u) => a + u.z, 0) / L.length);
  for (const u of [...L].sort((a, b) => b.gr - a.gr || a.id - b.id)) {
    if (lernt(u) === s) { const T = DRILL.time * DRILL.rebate[u.gr || 0]; q.lernt++; if (u.dl > q.rest) { q.rest = u.dl; q.teil = 1 - u.dl / T; } continue; } if (u.sc === s) { q.kann++; continue; } const e = lesson(w, u, s); if (e.why && e.why !== GOLD) { u.gr ? q.voll++ : q.roh++; continue; }
    q.frei++; if (!q.je || e.gold < q.je) q.je = e.gold; if (e.gold > k) continue; k -= e.gold; q.gold += e.gold; q.sek = Math.max(q.sek, e.t); q.ids.push(u.id); if (u.sc || lernt(u)) q.um++;
  } return q;
}
const KURZ = t => (/Kaserne$/.test(t) && /^Dafür/.test(t) ? 'keine Kaserne' : /^Feinde/.test(t) ? 'Feinde zu nah' : 'geht gerade nicht');
const ROH = 'Erprobt wird, wer gekämpft hat oder eine Weile ohne Auftrag bei der Kaserne steht (nicht auf „Stellung halten“). Dann darf er eine Schule lernen.';
// Zustand einer Karte: k = frei | teuer | lernt | gelernt | teils | zu, kurz steht auf der Karte, lang im Hinweis
export function zustand(q) {
  const rest = `noch ${z0(Math.ceil(q.rest / 10))} s`; if (q.kann === q.n) return { k: 'gelernt', kurz: 'gelernt', lang: ist(q.n, 'Das kann er schon.', 'Das können alle schon.') };
  if (q.lernt && !q.ids.length) return { k: 'lernt', kurz: q.n === 1 ? rest : `${q.lernt} im Unterricht, ${rest}`, lang: ist(q.lernt, 'Er lernt das gerade.', `${q.lernt} lernen das gerade.`) };
  if (!q.frei && q.kann) return { k: 'teils', kurz: `${q.kann} gelernt`, lang: q.roh ? `Von den übrigen ist noch keiner erprobt. ${ROH}` : 'Die übrigen sind gerade beschäftigt.' };
  if (q.zu) return { k: 'zu', kurz: KURZ(q.zu), lang: `${q.zu}.` }; if (q.ids.length) return { k: 'frei', kurz: '', lang: '' }; if (q.frei) return { k: 'teuer', kurz: '', lang: `Es fehlt Gold: ${z0(q.je)} je Mann.` };
  return q.roh ? { k: 'zu', kurz: 'noch nicht erprobt', lang: `Noch nicht erprobt. ${ROH}` } : { k: 'zu', kurz: 'beschäftigt', lang: 'Gerade beschäftigt. Gerät verlassen oder auftauchen, dann geht es.' };
}
// Gemischte Auswahl: je Truppe die ruhige oder die stuermische Schule, das Gold reicht der Reihe nach
export function gemischt(w, G, art) {
  let k = null; const R = { L: [], n: 0, gold: 0, je: 0, roh: 0, um: 0, kann: 0, lernt: 0, frei: 0, ohne: [], zu: '' };
  for (const [t, L] of G) { const s = (SCHOOLS[t] || []).findIndex(S => S.art === art) + 1; if (!s) { R.ohne.push([t, L.length]); continue; } k ??= w.pl[L[0].pl].gold; const q = lage(w, L, s, k); if (q.zu) q.ids.length = q.gold = q.um = 0; k -= q.gold; R.L.push({ t, s, q }); R.n += q.ids.length; R.gold += q.gold; R.frei += q.frei; if (q.frei && (!R.je || q.je < R.je)) R.je = q.je; for (const f of ['roh', 'um', 'kann', 'lernt']) R[f] += q[f]; R.zu ||= q.zu; } return R;
}
// „3 Veteranen, 5 Erprobte, 4 Neulinge · 5 Schildhut, 7 ohne Schule“
export function zaehlung(L) {
  const A = [3, 2, 1, 0].map(g => [g, L.filter(u => (u.gr || 0) === g).length]).filter(q => q[1]).map(([g, n]) => `${n} ${n === 1 ? EINER[g] : RANGE[g]}`), t = L[0]?.u, S = FREI.partie && SCHOOLS[t] ? [1, 2, 0].map(s => [s, L.filter(u => (u.sc || 0) === s).length]).filter(q => q[1]).map(([s, n]) => `${n} ${s ? school(t, s).n : 'ohne Schule'}`) : []; return [A.join(', '), S.join(', ')].filter(Boolean).join(' · ');
}
// Kennzahlen aus der ausgebildeten Fassung. gut: 1 besser, -1 schlechter als ohne Schule
const FELD = { Nahkampf: 'dmg', Schuss: 'rdmg', Reichweite: 'rng', 'Gegen Mauern': 'bdmg', Tempo: 'spd' };
export function werteVon(u) { const d = def(u), b = UNITS[u.u], L = K.werte(u.u, d).map(([n, v]) => { const f = FELD[n], x = f ? Math.sign((d[f] || 0) - (b[f] || 0)) : 0; return [n, v, x]; }); if (u.kl > 0) { L.push(['Besiegte', z0(u.kl), 0]); if (L.length > 6) L.shift(); } return L; } // bei Schuetzen steht die Lebenskraft schon neben dem Herzen
export const eigenname = u => (u && u.u !== 'lord' && u.nam) || '', untertitel = u => (eigenname(u) ? [u.bei, UNITS[u.u].n].filter(Boolean).join(', ') : '');

// ---------- Fechtboden aufschlagen ----------
const menue = () => globalThis.menu || null;
export function auf(H, o = {}) { const M = menue(); if (!M) return false; H.game.setMode(null); H.hinweis?.hide(); M.open('fechtboden', { von: 'kaserne', ...o }); return true; }
// Taste I: gewaehlte Truppe oder Kaserne auf den Fechtboden
export function taste(H) {
  const { w, p, game } = H, L = game.soldiers.map(i => w.unit(i)).filter(u => u && REIHE.includes(u.u)), b = game.sel.bld && w.bld(game.sel.bld); if (gesperrt(p)) return false; if (b && b.pl === H.me && b.t === 'barracks') return auf(H); if (!L.length) return false;
  const M = new Map(); for (const u of L) M.set(u.u, (M.get(u.u) || 0) + 1 + (SCHOOLS[u.u] ? 1e4 : 0)); const t = [...M].sort((a, c) => c[1] - a[1])[0][0]; return auf(H, { t, ids: L.filter(u => u.u === t).map(u => u.id) });
}
const zumBoden = (H, o, mit = true) => h('button.knopf.bild.fb-zf', { ui: 'fechtboden', 'aria-label': 'Fechtboden', click: () => auf(H, o()), tip: () => [kopf('Fechtboden', { taste: mit && kappe(TASTE) }), h('p', 'Ansehen, vergleichen, selbst fechten. Die Partie wartet so lange.')] }, I('angriff', 26), mit && kbd(TASTE));

// ---------- Linke Spalte: Rangzeichen, Erfahrung ----------
export function marke(H, T, u0) {
  if (!reift(u0)) return null; const e = h('button.fb-hr', { hidden: true, ui: 'rang', tip: () => { const u = H.w.unit(u0.id); return u?.gr > 0 && [kopf(EINER[u.gr]), h('p', rangsatz(u.gr)), h('p.fb-rw', rangwort(u.gr)), blatt(u) && fuss('Klicken: in der Stammrolle aufschlagen.')]; }, click: () => { const u = H.w.unit(u0.id); if (u && blatt(u)) auf(H, { bereich: 'rolle', id: u.id }); } }), blatt = u => FREI.rolle && u.gr > 1 && u.pl === H.me && u.u !== 'lord' && !!menue();
  T.push(() => { const u = H.w.unit(u0.id), g = u?.gr || 0; zeig(e, g > 0); neu(e, g, () => rangzeichen(g, 1.25)); cls(e, 'geht', !!u && blatt(u)); if (g) att(e, 'aria-label', EINER[g]); }); return e;
}
export function erfahrung(H, T, u0) {
  if (!reift(u0) || !UNITS[u0.u].gold) return null; const b = balken(), e = h('.hp.fb-xp', { tip: () => { const u = H.w.unit(u0.id), N = GRADES[(u?.gr || 0) + 1]; return N && [kopf('Erfahrung'), h('p', `${z0(Math.floor(u.xp))} von ${z0(N.xp)} ${BIS[u.gr + 1]}.`), h('p', 'Kommt aus dem Kampf, bis zum ersten Rang auch vom Üben an der Kaserne.')]; } }, h('i.fb-raute'), b, h('span', 'Erfahrung'));
  T.push(() => { const u = H.w.unit(u0.id), N = u && GRADES[(u.gr || 0) + 1]; zeig(e, !!N); if (N) sty(b, '--w', kl(u.xp / N.xp, 0, 1).toFixed(3)); }); return e;
}
export const bildhinweis = (H, u) => FREI.partie && ({ tip: () => UNITS[u.u] && tipTruppe(H, u.u) });
export function werte(H, T, u0) {
  const zeilen = L => {
    // Beim Gebäudebefehl leistet der Herr Beistand. Ein Rechtsklick auf die Mauer lässt ihn dagegen vorrücken (army.js, storm).
    if (u0.u === 'lord' && u0.pl === H.me) {
      const mauer = L.find(([n]) => FELD[n] === 'bdmg');
      if (mauer) mauer[0] = 'Mauer im Weg';
      L.push(['Bei Gebäuden', 'hilft nur']);
      if (L.length > 6) L.shift(); // wie in werteVon steht die Lebenskraft auch neben dem Herzen
    }
    return L.map(([a, v, x]) => zeile(a, x ? h(x > 0 ? 'span.plus' : 'span.minus', v) : v));
  };
  if (!FREI.partie) return h('.wz.zwei', zeilen(K.werte(u0.u)));
  const e = h('.wz.zwei.fb-wz'); T.push(() => { const u = H.w.unit(u0.id); if (u) neu(e, [u.sc, u.gr > 2, u.kl].join(), () => zeilen(werteVon(u))); }); return e;
}

// ---------- Kampfschulen: zwei Karten ----------
const boese = (H, t) => { H.game.play('deny'); H.game.toast(t, 2); }, leise = (H, t) => H.game.toast(t, 1);
// Auftraege [{ t, s, ids }] losschicken und in einem Satz berichten
function schicke(H, A, roh, art) {
  const { w, game } = H, einer = A.length === 1 && A[0].ids.length === 1 && w.unit(A[0].ids[0]); let n = 0, gold = 0; for (const a of A) { const r = game.cmd({ t: 'drill', ids: a.ids, s: a.s }); if (r.ok) { n += r.n; gold += r.gold; } } if (!n) return 0;
  const S = !art && school(A[0].t, A[0].s), geld = gold ? ` ${z0(gold)} Gold Lehrgeld.` : ' Bezahlt ist es schon.', wer = einer && eigenname(einer) ? `${einer.nam} lernt ${S?.n}.` : art ? `${z0(n)} Mann gehen zur Kaserne: ${art.toLowerCase()} Schule.` : `${viele(A[0].t, n)} ${ist(n, 'lernt', 'lernen')} ${S.n}.`;
  game.play('coin'); leise(H, wer + geld + (roh ? ` ${z0(roh)} ${ist(roh, 'ist noch nicht erprobt und bleibt', 'sind noch nicht erprobt und bleiben')} stehen.` : '')); H.wahl.tick(); return n;
}
// Umlernen verlangt einen zweiten Klick. frag(e, wort) → true, wenn jetzt gehandelt werden darf
const frag = e => { if (e.fragt) { clearTimeout(e.fragt); e.fragt = 0; cls(e, 'frage', false); return true; } cls(e, 'frage', true); e.fragt = setTimeout(() => { e.fragt = 0; cls(e, 'frage', false); e.neuMal?.(); }, 3200); e.neuMal?.(); return false; };
function karte(H, t, s, leute, einer) {
  const S = school(t, s), z = h('span.fb-skz'), b = balken(), art = S.art === 'wild' ? 'stürmisch' : 'ruhig'; let q = null, st = null;
  const e = h('button.wk.fb-sk', { ui: 'schule:' + s, 'aria-label': `${S.n}, ${art}`, tip: () => tipp(), click: ev => {
    rechne(); if (!q) return; if (st.k === 'gelernt') return leise(H, st.lang); if (st.k !== 'frei') return boese(H, st.lang); const ids = ev.shiftKey ? q.ids.slice(0, 1) : q.ids, um = ids.some(i => { const u = H.w.unit(i); return u.sc || lernt(u); }); if (um && !frag(e)) return; schicke(H, [{ t, s, ids }], ev.shiftKey ? 0 : q.roh); } },
  h('span.fb-skb', tusche(t, s, 'guard', 0.25, { w: 40, h: 46, farbe: H.farbe(H.me) })), h('span.fb-skt', h('b', S.n), z), b);
  const rechne = () => { const L = leute(); q = L.length ? lage(H.w, L, s) : null; st = q && zustand(q); };
  const mal = e.neuMal = () => {
    rechne(); if (!q) return; const k = st.k, zahl = k === 'frei' || k === 'teuer', preis = k === 'frei' ? q.gold : q.je; cls(e, 'an', k === 'gelernt'); cls(e, 'zu', k === 'zu'); cls(e, 'fehl', k === 'teuer'); att(e, 'aria-disabled', k === 'zu' || k === 'teuer' ? 'true' : null); zeig(b, k === 'lernt'); if (k === 'lernt') sty(b, '--w', q.teil.toFixed(3)); if (e.fragt && k !== 'frei') { clearTimeout(e.fragt); e.fragt = 0; cls(e, 'frage', false); }
    neu(z, [k, e.fragt ? 1 : 0, preis, q.ids.length, st.kurz].join(), () => (e.fragt ? 'Wirklich umlernen?' : zahl ? [preis ? h('span.posten' + (k === 'teuer' ? '.fehlt' : ''), I('gold', 15), z0(preis)) : h('span', 'schon bezahlt'), h('span.leise', einer ? art : k === 'teuer' ? 'je Mann' : `${q.ids.length} von ${q.n}`)] : [k === 'gelernt' || k === 'teils' ? I('haken', 14) : k === 'zu' ? I('schloss', 13) : null, h('span', st.kurz)]));
  };
  // Hinweis: was sie kann, was sie kostet, warum es nicht geht
  const tipp = () => {
    rechne(); if (!q) return null; const k = st.k, um = q.um && L1(leute(), s), rat = k === 'frei' ? [!einer && [q.roh && `${z0(q.roh)} noch nicht erprobt`, q.kann && `${z0(q.kann)} ${ist(q.kann, 'kann', 'können')} es schon`, q.lernt && `${z0(q.lernt)} im Unterricht`, q.frei > q.ids.length && `Gold reicht für ${z0(q.ids.length)} von ${z0(q.frei)}`].filter(Boolean).join(' · '), um && `${einer ? 'Er gibt' : `${z0(q.um)} ${ist(q.um, 'gibt', 'geben')}`} dafür ${um} auf.`].filter(Boolean) : [];
    return [kopf(S.n, { rechts: artmarke(S) }), h('p', S.d), wirkungen(t, s), h('p.fb-ms', h('b', `Meisterstück: ${S.feat.n}. `), S.feat.d), k !== 'frei' && k !== 'gelernt' && h('p' + (k === 'lernt' ? '' : '.zu'), k !== 'lernt' && I(k === 'teuer' ? 'fehlt' : 'schloss', 16), h('span', st.lang)), k === 'gelernt' && h('p.plus', h('b', st.lang)), rat.map(r => fuss(r)), k === 'frei' && fuss(`Klicken: lernen lassen${q.gold ? ` für ${z0(q.gold)} Gold` : ', bezahlt ist schon'}, ${z0(Math.ceil(q.sek / 10))} s an der Kaserne.${!einer && q.ids.length > 1 ? ' Mit Umschalttaste: nur einen.' : ''}`)];
  };
  return { e, mal };
}
const L1 = (L, s) => { const S = new Set(L.map(u => (lernt(u) || u.sc)).filter(x => x && x !== s)); return S.size ? school(L[0].u, [...S][0]).n : ''; };
const leuteVon = (H, W, t) => () => W.ids.map(i => H.w.unit(i)).filter(u => u && u.hp > 0 && u.pl === H.me && (!t || u.u === t));
// Block fuer einen oder mehrere derselben Truppe. null: diese Truppe lernt nichts oder die Mission kennt keine Ausbildung
export function block(H, W, T, t, einer) {
  if (!SCHOOLS[t] || gesperrt(H.p)) return null; const L = leuteVon(H, W, t), A = [1, 2].map(s => karte(H, t, s, L, einer)); T.push(() => { for (const k of A) k.mal(); }); return h('.blk.fb-ks', h('.unterzeile', 'Kampfschule'), h('.fb-kk', A.map(k => k.e), menue() && zumBoden(H, () => ({ t, ids: L().map(u => u.id) }))));
}
// Gemischte Auswahl: eine Zeile, zwei Knoepfe, je Truppe die passende Schule
export function mischzeile(H, W, T) {
  const L = leuteVon(H, W), G = () => { const M = new Map(); for (const g of K.gruppen(H.w, W.ids)) if (g.pl === H.me && UNITS[g.u] && !UNITS[g.u].engine) M.set(g.u, g.ids.map(i => H.w.unit(i))); return [...M]; }; if (gesperrt(H.p) || !L().some(u => SCHOOLS[u.u])) return null;
  const B = ARTEN.map(([art, n]) => {
    let R = null; const wort = h('span'), geld = h('span.posten'), grund = () => (R.zu ? `${R.zu}.` : R.frei ? `Es fehlt Gold: mindestens ${z0(R.je)}.` : R.roh ? `Noch keiner erprobt. ${ROH}` : R.lernt ? 'Sie sind schon im Unterricht.' : 'Das können alle schon.');
    const e = h('button.knopf.klein', { ui: 'schule:' + art, 'aria-label': `${n} Schule`, tip: () => { R = gemischt(H.w, G(), art); return [kopf(`${n} Schule`), h('p', 'Jede Truppe hat eine ruhige und eine stürmische.'), R.L.map(({ t, s, q }) => zeile(viele(t, q.ids.length || q.n), h(q.ids.length ? 'span' : 'span.leise', school(t, s).n))), !R.n && h('p.zu', I(R.zu || !R.frei ? 'schloss' : 'fehlt', 16), h('span', grund())), R.n > 0 && R.gold > 0 && zeile('Lehrgeld', `${z0(R.gold)} Gold`, '.summe'), fuss([R.ohne.map(([t, c]) => `${viele(t, c)} ${ist(c, 'lernt', 'lernen')} nichts.`).join(' '), R.n > 0 && R.roh && `${z0(R.roh)} ${ist(R.roh, 'ist', 'sind')} noch nicht erprobt.`, R.n > 0 && R.kann && `${z0(R.kann)} ${ist(R.kann, 'kann', 'können')} es schon.`, R.um && `${z0(R.um)} ${ist(R.um, 'lernt', 'lernen')} dafür um.`, 'Eine Gruppe anklicken, um genauer zu wählen.'].filter(Boolean).join(' '))]; },
      click: () => { R = gemischt(H.w, G(), art); if (!R.n) return boese(H, grund()); if (R.um && !frag(e)) return; schicke(H, R.L.filter(a => a.q.ids.length).map(a => ({ t: a.t, s: a.s, ids: a.q.ids })), R.roh, n); } }, wort, geld);
    const mal = e.neuMal = () => { R = gemischt(H.w, G(), art); const v = R.n ? R.gold : R.je; if (e.fragt && !R.n) { clearTimeout(e.fragt); e.fragt = 0; cls(e, 'frage', false); } txt(wort, e.fragt ? 'Wirklich umlernen?' : n); zeig(geld, !e.fragt && v > 0); cls(geld, 'fehlt', !R.n); neu(geld, v, () => [I('gold', 15), z0(v)]); att(e, 'aria-disabled', R.n ? null : 'true'); }; return { e, mal };
  });
  T.push(() => { for (const b of B) b.mal(); }); return h('.fb-kz', h('span.unterzeile', 'Kampfschule'), B.map(b => b.e), menue() && zumBoden(H, () => { const g = G().filter(q => SCHOOLS[q[0]]).sort((a, b) => b[1].length - a[1].length)[0]; return g ? { t: g[0], ids: g[1].map(u => u.id) } : {}; }));
}
// Gruppenkachel: hoechster Rang oben rechts, im Hinweis die Aufschluesselung
export function kachel(H) { const e = h('span.fb-wgr', { hidden: true }); e.stell = ids => { let g = 0; for (const i of ids) { const u = H.w.unit(i); if (u && reift(u) && u.gr > g) g = u.gr; } zeig(e, g > 0); neu(e, g, () => rangzeichen(g, 1)); }; return e; }
export const gliederung = (H, ids) => { const L = ids.map(i => H.w.unit(i)).filter(u => u && reift(u)); return L.length ? h('p.fb-gl', zaehlung(L)) : null; };

// ---------- Kaserne: Auf dem Hof ----------
export function hof(H, T, b) {
  if (b.t !== 'barracks' || gesperrt(H.p)) return null; const n = h('b.zahl'), r = h('span.leise.fb-hs'); T.push(() => { let a = 0, c = 0; for (const u of H.w.units) if (u.pl === b.pl && u.mil) { if (u.o?.k === 'drill' && u.o.b === b.id) c++; else if (u.sp === b.id && uebt(u)) a++; } txt(n, `${z0(a)} üben · ${z0(c)} lernen`); txt(r, a + c ? '' : 'Wer hier ohne Auftrag steht, übt von selbst.'); });
  return h('.fb-hof', h('span.fb-hz', { tip: () => [kopf('Auf dem Hof'), h('p', 'Wer ohne Auftrag bei der Kaserne steht, übt von selbst und ist bald erprobt. Wer Stellung hält, übt nicht.'), h('p', 'Erprobte lernen eine Kampfschule: Truppe wählen, Karte anklicken.')] }, I('angriff', 20), h('span', 'Auf dem Hof'), n, r), menue() && h('button.knopf.klein', { ui: 'fechtboden', click: () => auf(H), tip: () => [kopf('Fechtboden', { taste: kappe(TASTE) }), h('p', 'Ansehen, vergleichen, selbst fechten. Die Partie wartet so lange.')] }, h('span', 'Fechtboden'), kbd(TASTE)));
}
// Fremder Kaempfer: welche Schule ficht er?
export function fremdschule(u) { const S = FREI.partie && school(u.u, u.sc); return S ? h('.fb-fs', h('span.unterzeile', 'Kampfschule'), h('b', S.n), h('span.leise', S.art === 'wild' ? 'stürmisch' : 'ruhig')) : null; }

// ---------- Meldungen: Klick fuehrt zum Mann, zu den Ausgebildeten oder in die Stammrolle. true = erledigt ----------
const insBuch = (H, nam) => FREI.rolle && auf(H, { bereich: 'rolle', nam });
export function meldung(H, m) {
  const { w, game } = H, a = m.a || {}, eigen = u => u.pl === H.me && u.mil && u.hp > 0 && u.u === a.u;
  if (m.id === 'veteran' || m.id === 'master') { const u = (a.id && w.unit(a.id)) || w.units.find(q => eigen(q) && q.nam === a.n); if (!u || !(u.hp > 0)) return insBuch(H, a.n); game.select([u.id]); game.focus(u.x, u.z); return true; }
  if (m.id === 'veteranLost') return insBuch(H, a.n);
  if (m.id === 'drilled') { const L = w.units.filter(u => eigen(u) && u.sc === a.s && Math.hypot(u.x - m.x, u.z - m.z) < 14); if (L.length) game.select(L.map(u => u.id)); game.focus(m.x, m.z); return true; } return false;
}

// ---------- Einmaliger Tipp, sobald die erste Kaserne steht ----------
const TIPP = 'mk.fechtboden.tipp', TEXT = 'Neulinge wissen, wo vorn ist. Meistens. Lass sie ohne Auftrag bei der Kaserne stehen, dann üben sie zu zweit und sind bald erprobt. Erprobte lernen eine Kampfschule: Truppe wählen, Karte anklicken.';
let gesagt = null, seit = 0, schau = 0;
export function tipp(H) {
  if (gesagt) return; const n = performance.now(); if (n - schau < 1000) return; schau = n; gesagt ??= !!lesen(TIPP); const { w, p, game } = H; if (gesagt || !w || !p || game.paused || !game.speed || game.settings.tips === false || gesperrt(p) || game.setup?.mission?.kind === 'tutorial' || H.blase.an || H.offenesFenster) return;
  if (!w.blds.some(b => b.pl === p.id && b.t === 'barracks' && b.prog >= 1)) { seit = 0; return; } if (!seit) { seit = n; return; } if (n - seit < 4000) return; gesagt = true; merken(TIPP, 1); H.blase.sag({ who: 'beraterin', key: 'fechtboden', txt: TEXT, mood: 'froh' });
}

// ---------- Handbuch: beide Schulen am Truppeneintrag ----------
export const handbuch = (t, auf) => [auf?.fecht && REIHE.includes(t) && h('p.fb-hbk', h('button.knopf.klein', { click: () => auf.fecht(t) }, I('angriff', 18), h('span', 'Auf dem Fechtboden ansehen'))), FREI.partie && SCHOOLS[t] && [h('h3', 'Zwei Kampfschulen'), h('.fb-hb', [1, 2].map(s => schulkarte(t, s, 0))), h('p.leise.fb-hbl', `Lernt, wer mindestens erprobt ist, an der ${BLD.barracks.n}. Lehrgeld für ${nenn(t, 2)}: ${z0(lehrgeld(t))} Gold je Mann, Veteranen und Meister zahlen weniger.`)]];
const lehrgeld = t => lesson({ pl: [{ gold: 1e9 }] }, { pl: 0, u: t, gr: 1, sc: 0 }, 1).gold;
export const schulnamen = t => ((FREI.partie && SCHOOLS[t]) || []).map(S => S.n);
