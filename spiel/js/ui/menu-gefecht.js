// Gefecht und Freies Bauen: Karte aussuchen, Nachbarn einladen, Regeln festlegen.
import { h, svg, knopf, wahl, blaettern, schieber, schalter, zeichen, lesen, merken, zahl } from './menu-kit.js';
import { grund, brett, pergament, feder, zitter, kurve, F } from './menu-malen.js';
import { rahmen } from './menu-rahmen.js';
import { portrait, arms } from './art/index.js';
import { LORD_IDS, LVL, KARTEN, LANDSCHAFT, JAHR, spruch } from './menu-daten.js';
import { TEAM } from '../data/teams.js';
import { hashStr } from '../core/rng.js';
import { START } from '../data/balance.js';
import { eigenesGefolge } from '../data/lords.js';
import { UNITS } from '../data/units.js';
import { minSize } from '../sim/mapgen.js';
import { bildchen } from './menu-karten.js';
import { kartenFuer, kartenwahl } from './menu-kartenwahl.js';
import { ich, ichMerken } from './menu-stand.js';
import { gefechtSetup, einkleiden, freieFarbe } from './menu-partie.js';
import { bauherr, nameVon, wappenVon } from './menu-fraktion.js';
import { FRAKTION_IDS, gegnerInfo, partei } from '../data/fraktionen.js';
import { burgwahl } from './menu-burgstart.js';
import { steckbrief } from './menu-wissen.js';

const HERR = id => gegnerInfo(id); // Burgherr oder Partei, gleiche Felder
const wuerfel = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), eins = L => L[Math.floor(Math.random() * L.length)];
export const LAGER = [[0, 'Allein', 'Kämpft auf eigene Rechnung'], [1, 'Bund I', 'Gleicher Bund, gleiche Seite'], [2, 'Bund II', 'Gleicher Bund, gleiche Seite'], [3, 'Bund III', 'Gleicher Bund, gleiche Seite']], FRIST = [[0, 'keine'], [5, '5 Minuten'], [10, '10 Minuten'], [20, '20 Minuten'], [40, '40 Minuten']];
export const REGELN = [['events', 'Ereignisse', 'Jahrmarkt, Dürre, Gänse und was sonst noch dazwischenkommt.'], ['crime', 'Diebe', 'Unzufriedene kommen auf dumme Gedanken.'], ['waste', 'Unrat', 'Viele Menschen hinterlassen viele Haufen.'], ['rats', 'Ratten', 'Folgen dem Unrat, danach dem Speicher.'], ['illness', 'Fieber', 'Folgt den Ratten.'], ['fire', 'Feuer', 'Holz brennt, wenn man es lässt.'], ['raids', 'Räuber', 'Strauchdiebe besuchen einsame Höfe.']], MUT = [null, 'gemütlich', 'lebhaft', 'knifflig'];
const regelnAn = () => Object.fromEntries(REGELN.map(([k]) => [k, true])), leer = () => ({ art: 'leer' }), herr = (lord, lvl = 2, team = 0, color) => ({ art: 'lord', lord, lvl, team, color: color ?? HERR(lord)?.color ?? 1 });

// ---------- Unbekanntes Land: frei gewürfelte Karte mit eigenem Ortsnamen ----------
const VORN = 'Hafer Krumm Otter Birken Hasel Moos Lerchen Schmal Rauch Distel Fuchs Eber Linden Kalten Honig Raben'.split(' '), HINTEN = 'au bach grund leite wang ried feld winkel joch stein schwand furt moos brunn'.split(' ');
const neuland = o => ({ template: 'tal', size: 160, seed: wuerfel(1, 9999), season: 0, rich: 0.5, woods: 0.5, wild: 0.5, sites: 3, camps: 1, ...o }), landname = s => { const a = VORN[(s * 7 + 3) % VORN.length], b = HINTEN[(s * 11 + (s >> 4)) % HINTEN.length]; return a.toLowerCase() === b ? a + 'grund' : a + b; };
export const karteVon = st => { if (st.karte !== 'neu') return KARTEN.find(k => k.id === st.karte) || KARTEN[0]; const g = st.neu, n = Math.max(1, st.plaetze.filter(p => p.art !== 'leer').length), name = landname(g.seed), platz = g.size < 160 ? 4 : g.size < 224 ? 6 : 8; return { id: 'neu', n: name, d: `Auf keiner Karte verzeichnet. ${LANDSCHAFT[g.template]?.d || ''}`, gen: { ...g, name, players: Math.min(platz, n) }, platz, size: Math.max(g.size, minSize(Math.min(platz, n))), season: g.season, wo: LANDSCHAFT[g.template]?.n || '' }; };

// ---------- Bausteine ----------
const tafelgrund = (e, seed, farbe) => grund(e, (g, w, H) => { brett(g, w, H, { seed, farben: ['#563c26', F.eicheD, '#80603f'], dicke: 5, naegel: [[12, 13, 3.4], [w - 12, 13, 3.4], [12, H - 18, 3.4], [w - 12, H - 18, 3.4]], roh: 0.8 }); if (farbe) { const P = zitter([[7, 26], [19, 24], [19, H - 30], [7, H - 28]], 0.8, 8, seed, true); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = farbe; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(16,9,4,.8)'; g.stroke(); g.fillStyle = 'rgba(255,240,210,.22)'; g.fillRect(8, 28, 3, H - 60); } }, { rand: 1 });
const KR = 'rgba(236,226,204,.5)', strich = (g, P, s, b = 2) => { feder(g, zitter(kurve(P, 7), 0.7, 6, s), b, KR, s, true); feder(g, zitter(kurve(P, 7), 1, 5, s + 9), b * 0.45, 'rgba(236,226,204,.3)', s + 3, true); }, punkt = (g, x, y, r = 1.8) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = KR; g.fill(); };
// Kreidezeichnungen für Plätze, auf denen niemand bauen kann. Mitte unten bei 0,0
const KRITZEL = [
  ['Hier weiden Kühe', g => { strich(g, [[-38, -14], [-37, -36], [-10, -40], [22, -38], [30, -30], [31, -13]], 1); strich(g, [[-37, -15], [-10, -11], [31, -14]], 2); for (const x of [-34, -25, 18, 27]) strich(g, [[x, -14], [x + 0.6, 0]], x + 60); strich(g, [[28, -36], [35, -48], [48, -47], [54, -36], [49, -30], [38, -30], [31, -31]], 5); strich(g, [[36, -48], [33, -56], [37, -58]], 6, 1.6); strich(g, [[45, -48], [49, -56], [45, -58]], 7, 1.6); punkt(g, 42, -41); punkt(g, 50, -34, 1.3); strich(g, [[-38, -34], [-46, -24], [-44, -12]], 8, 1.6); strich(g, [[-22, -37], [-26, -27], [-15, -24], [-8, -31], [-12, -38]], 9, 1.5); strich(g, [[8, -13], [12, -21], [20, -20], [22, -13]], 10, 1.5); for (const x of [58, 63, 68]) strich(g, [[x, 0], [x - 2, -7]], x, 1.4); }],
  ['Hier ist nur Wald', g => { for (const [x, k] of [[-34, 0.86], [0, 1.1], [33, 0.92]]) { const P = [[0, -58], [-9, -42], [-5, -43], [-15, -26], [-9, -27], [-20, -9], [0, -11], [20, -9], [9, -27], [15, -26], [5, -43], [9, -42], [0, -58]].map(([a, b]) => [x + a * k, b * k]); feder(g, zitter(P, 0.8, 6, x + 70), 2, KR, x + 40, false); strich(g, [[x, -11 * k], [x, 0]], x + 90, 2.6); } }],
  ['Hier ist See', g => { strich(g, [[-22, -8], [-30, -20], [-14, -20], [4, -22], [12, -32], [20, -40], [30, -36], [30, -27], [24, -20], [22, -10]], 1); strich(g, [[31, -33], [41, -31], [31, -28]], 2, 1.8); punkt(g, 24, -34, 1.6); strich(g, [[-14, -17], [-4, -10], [10, -15]], 3, 1.6); for (const [x, y, l] of [[-46, -6, 30], [-10, -5, 34], [28, -6, 26], [-34, 3, 26], [6, 4, 30], [44, 3, 14]]) strich(g, [[x, y], [x + l * 0.25, y - 2.500], [x + l * 0.5, y], [x + l * 0.75, y - 2.500], [x + l, y]], x + 80, 1.6); }],
  ['Hier wohnt ein Igel', g => { strich(g, [[-30, -4], [-31, -22], [-12, -36], [12, -31], [24, -17], [38, -10], [42, -5], [34, -2], [-30, -4]], 1); for (let i = 0; i < 13; i++) { const a = 3.05 + i * 0.16, x = -6 + Math.cos(a) * 24, y = -8 + Math.sin(a) * 25; feder(g, [[x, y], [x + Math.cos(a - 0.25) * 11, y + Math.sin(a - 0.25) * 10]], 1.7, KR, i + 2, true); } for (const [x, y] of [[-16, -16], [-6, -22], [4, -17], [-8, -11]]) strich(g, [[x, y], [x - 5, y - 6]], x + 50, 1.4); punkt(g, 27, -12, 1.6); punkt(g, 42, -6, 2.4); for (const x of [-18, 12]) strich(g, [[x, -3], [x + 7, 0]], x + 40, 2.2); strich(g, [[52, 0], [52, -10], [46, -13], [54, -19], [63, -13], [57, -10], [57, 0]], 14, 1.6); }],
  ['Hier passt schon einer auf', g => { strich(g, [[0, 0], [0, -34]], 1, 2.4); strich(g, [[-30, -34], [30, -35]], 2, 2.4); strich(g, [[-16, -36], [-13, -14], [14, -14], [16, -36]], 3); strich(g, [[-9, -48], [0, -39], [9, -48], [7, -56], [-7, -56], [-9, -48]], 4); strich(g, [[-17, -56], [17, -57]], 5); strich(g, [[-9, -57], [-5, -67], [6, -67], [9, -57]], 6); punkt(g, -3, -49, 1.4); punkt(g, 4, -49, 1.4); strich(g, [[24, -36], [22, -42], [28, -47], [36, -43], [42, -41], [33, -36], [24, -36]], 7, 1.6); for (const s of [-1, 1]) for (const d of [0, 5, 10]) strich(g, [[s * 30, -34], [s * (37 - d * 0.3), -31 + d]], s * d + 60, 1.3); }],
];
const kreide = (e, seed, was) => grund(e, (g, w, H) => { g.fillStyle = 'rgba(12,7,3,.28)'; g.fillRect(6, 6, w - 12, H - 12); if (was) { g.save(); g.translate(w / 2 - 4, H * 0.62); const k = Math.min(1.5, H / 150); g.scale(k, k); was(g); g.restore(); } for (let k = 0; k < 2; k++) for (const [a, b] of [[[9, 9], [w - 8, 8]], [[w - 9, 7], [w - 8, H - 9]], [[w - 7, H - 9], [8, H - 8]], [[8, H - 7], [9, 8]]]) feder(g, zitter([a, b], 1.6, 14, seed + k * 5), 1.6, 'rgba(236,226,204,.42)', seed + k, true); });
const farbknopf = (p, frei, neu) => { const c = () => TEAM[p.color], b = h('button.mm-farbe', { type: 'button', onclick: () => { let n = p.color; do n = (n + 1) % TEAM.length; while (!frei(n) && n !== p.color); p.color = n; mal(); neu(); } }), mal = () => { b.style.setProperty('--f', c().hex); b.title = `Farbe: ${c().n}`; b.setAttribute('aria-label', b.title); }; mal(); return b; };
const schliessen = zu => h('button.knopf.still.bild.klein', { type: 'button', 'aria-label': 'Schließen', onclick: () => zu() }, zeichen('kreuz', 1.125));

// Burgherren-Galerie → Kennung oder null. war = wer jetzt auf dem Platz sitzt. Jeder kommt nur einmal, und wer das eigene Banner anführt, ist der Bauherr und kein Gast. Ihren Steckbrief darf man trotzdem lesen
export function galerie(m, belegt = [], war) {
  return m.schau(zu => {
    const D = h('.mm-steckbrief'), zeig = id => D.replaceChildren(...steckbrief(id).flat(3).filter(Boolean)), dein = partei(ich.partei), fest = id => id !== war && (id === dein || belegt.includes(id)), erster = war || [...FRAKTION_IDS, ...LORD_IDS].find(id => !fest(id));
    const kopf = id => { const l = HERR(id), gesperrt = fest(id), wort = id === dein ? 'dein Bauherr' : belegt.includes(id) && (id === war ? 'sitzt schon hier' : 'schon eingeladen'); return h('button.mm-kopfkarte', { type: 'button', class: wort ? (gesperrt ? 'da fest' : 'da') : '', 'aria-disabled': gesperrt, data: gesperrt ? { ton: 'deny' } : {}, onclick: () => { if (!gesperrt) zu(id); }, onfocus: () => zeig(id), onpointerenter: () => zeig(id), 'data-erst': id === erster }, h('span.bildnis', { html: portrait(l.bild, 'neutral', { size: 128 }) }, l.partei && svg(arms(l.arms, { size: 36 }), 'mm-svg mm-kopfwappen')), h('b', l.kurz || l.n.split(' ')[0]), wort && h('small', wort)); };
    const L = [h('h3', 'Parteien'), ...FRAKTION_IDS.map(kopf), h('h3', 'Burgherren des Firngaus'), ...LORD_IDS.map(kopf)]; zeig(erster);
    return h('.tafel.mm-galerie', { 'aria-label': 'Parteien und Burgherren' }, h('.tafel-kopf', h('h2', 'Wen laden wir ein?'), schliessen(zu)), h('.mm-galerieleib', h('.mm-koepfe', { 'data-gruppe': true }, L), h('.pergament', D)));
  });
}
// Eigenes Land würfeln → { karte: 'neu', neu } oder null
export function neuesLand(m, st) {
  return m.schau(zu => {
    const neu = neuland(st.neu), K = () => karteVon({ ...st, karte: 'neu', neu }), bild = bildchen(K(), { eilig: true }), name = h('h3'), d = h('p.leise'), frisch = () => { const k = K(); name.textContent = k.n; d.textContent = LANDSCHAFT[neu.template]?.d || ''; bild.setz(k, true); }, R = (n, e) => h('.mm-zeile', h('span', n), e), saat = h('input.feld.zahl', { type: 'text', inputmode: 'numeric', maxlength: 6, value: neu.seed, 'aria-label': 'Saat', onchange: () => { neu.seed = parseInt(saat.value.replace(/\D/g, ''), 10) || 1; saat.value = neu.seed; frisch(); } }), B = (k, L, n) => blaettern(L, neu[k], v => { neu[k] = v; frisch(); }, { name: n });
    const S = (k, n) => schieber({ min: 0, max: 1, schritt: 0.1, wert: neu[k], name: n, zeige: v => ['wenig', 'wenig', 'mäßig', 'mäßig', 'üblich', 'üblich', 'üblich', 'reichlich', 'reichlich', 'üppig', 'üppig'][Math.round(v * 10)], on: v => { neu[k] = v; }, fertig: frisch }), Z = n => Array.from({ length: n + 1 }, (_, i) => [i, i ? String(i) : 'keine']); frisch();
    return h('.tafel.mm-neulandtafel', { 'aria-label': 'Unbekanntes Land' }, h('.tafel-kopf', h('h2', 'Unbekanntes Land'), schliessen(zu)), h('.mm-neulandleib', h('div', h('.mm-neubild', bild), name, d), h('.mm-neuland', R('Landschaft', B('template', Object.entries(LANDSCHAFT).map(([k, v]) => [k, v.n, v.d]), 'Landschaft')), R('Größe', B('size', [[128, 'klein'], [160, 'mittel'], [192, 'groß'], [224, 'riesig']], 'Größe')), R('Beginn im', B('season', JAHR.map((n, i) => [i, n]), 'Jahreszeit')), R('Erz und Stein', S('rich', 'Vorkommen')), R('Wald', S('woods', 'Wald')), R('Wild', S('wild', 'Wild')), R('Weiler', B('sites', Z(6), 'Weiler')), R('Räuberlager', B('camps', Z(4), 'Räuberlager')), R('Saat', h('.mm-saat', saat, h('button.knopf.bild', { type: 'button', title: 'Neu würfeln', 'aria-label': 'Neu würfeln', 'data-erst': true, onclick: () => { saat.value = neu.seed = wuerfel(1, 9999); frisch(); } }, zeichen('wuerfel', 1.375)))), h('p.leise', 'Gleiche Saat, gleiches Land. Wer die Zahl weitersagt, teilt die Karte.'), h('button.knopf.haupt.gross', { type: 'button', onclick: () => zu({ karte: 'neu', neu }) }, 'Dieses Land nehmen'))));
  });
}

// Auch sehr lange Karten nur einmal in der Mappe ablegen. Ein neuer Name allein ändert das Land nicht.
function kartenstand(k) {
  const { name, ...land } = k.gen;
  const text = JSON.stringify(land);
  return text.length + '-' + hashStr(text);
}

function seite(m, art, zurueck) { // art: 'gefecht' | 'bauen'
  const bau = art === 'bauen', merk = 'mk.' + art, passend = kartenFuer(bau), vor = zurueck?.auswahl || lesen(merk), zuletzt = lesen(merk + '.los');
  const ur = { karte: (passend.find(k => (bau ? k.platz === 1 : k.platz === 4)) || passend[0])?.id, neu: neuland(), start: bau ? 'rich' : 'normal', gefolge: !bau, frist: 10, regeln: regelnAn(), rang: bau, plaetze: [{ art: 'ich', team: 0, color: ich.color }, ...(bau ? [] : [herr('meinloh'), herr('ortlieb')]), leer(), leer(), leer(), leer(), leer()].slice(0, 6) }, st = { ...ur, ...(vor || {}) };
  st.plaetze = (bau ? ur : vor?.plaetze ? vor : ur).plaetze.map(p => (p.art === 'lord' && !HERR(p.lord) ? leer() : { ...p })); st.regeln = { ...regelnAn(), ...(vor?.regeln || {}) }; st.karte ??= ur.karte; const tausch = einkleiden(st.plaetze);
  const liste = kartenwahl({
    bau, st, karten: passend, mut: MUT, zurueck,
    nimm: id => nimm(id),
    wuerfeln: async () => { const r = await neuesLand(m, st); if (r) { Object.assign(st, r); karte(); mal(); } },
    geaendert: neu => { if (neu) { karte(); mal(); } else pruef(); }
  });
  const land = s => s.karte === 'neu' ? karteVon(s) : liste.finde(s.karte);
  const platz = () => land(st)?.platz ?? st.plaetze.length;
  // Wer auf der Karte Platz hat: zuerst du, dann die Nachbarn der Reihe nach. Die übrigen warten vor dem Tor
  const aktiv = () => { const n = platz(), A = new Set(), a = st.plaetze.findIndex(p => p.art === 'ich'); A.add(a); st.plaetze.forEach((p, i) => { if (p.art === 'lord' && A.size < n) A.add(i); }); return A; }, dabei = () => { const A = aktiv(); return st.plaetze.map((p, i) => ({ p, i })).filter(q => A.has(q.i)); };
  const bild = bildchen(land(st) || passend[0], { eilig: true }), marken = h('.mm-startmarken'), kn = h('h2'), kd = h('p'), kf = h('.mm-kartenangabe'), P = h('.mm-plaetze'), meldung = h('.mm-hinweiszeile'), farbeFrei = c => !st.plaetze.some(p => p.art !== 'leer' && p.color === c), erste = c => freieFarbe(st.plaetze, c);
  const flaggen = async r => {
    // Beim Blättern ist das Bild der alten Karte noch da. Keine fremden Plätze anbieten.
    if (bild.classList.contains('warte') || !land(st)) {
      marken.replaceChildren();
      bild._r = null;
      if (st.bauplatz?.karte !== st.karte) delete st.bauplatz;
      return;
    }
    if (bau && r?.starts?.length > 1) {
      const k = land(st), { bauplaetze } = await import('./menu-bauplatz.js');
      if (bild._r === r && st.karte === k.id && !marken.firstChild) bauplaetze(st, k, r, marken, kf, wappenVon(ich.partei));
      return;
    }
    marken.replaceChildren();
    if (!r?.starts) return;
    const da = dabei(); r.starts.forEach((s, i) => { const q = da[i], selbst = q?.p.art === 'ich'; marken.append(h('button.mm-startmarke', { type: 'button', tabindex: q && !selbst ? 0 : -1, class: q ? '' : 'frei', style: { left: `${s.x / r.N * 100}%`, top: `${s.z / r.N * 100}%`, '--f': q ? TEAM[q.p.color].hex : 'transparent' }, title: q ? (selbst ? `${ich.name}: hier beginnst du` : `${HERR(q.p.lord).n} (Klick tauscht den Bauplatz mit dir)`) : 'Unbesetzter Bauplatz', onclick: () => { if (!q || selbst) return; const a = st.plaetze.findIndex(x => x.art === 'ich'); [st.plaetze[a], st.plaetze[q.i]] = [st.plaetze[q.i], st.plaetze[a]]; mal(); } })); }); };
  const burg = bau && burgwahl(m, st);
  const vorschau = h('.mm-kartenbild', bild, marken);
  let folge = 0;
  const karte = () => {
    const k = land(st), auftrag = ++folge;
    liste.markieren();
    vorschau.hidden = !k;
    if (!k) {
      kn.textContent = 'Karte fehlt';
      kd.textContent = 'Diese Karte ist nicht verfügbar. Wähle eine andere aus.';
      kf.replaceChildren();
      return;
    }
    kn.textContent = k.n;
    kd.textContent = k.d;
    const A = [k.diff && MUT[k.diff], `${k.size} × ${k.size}`, k.platz > 1 ? `bis ${k.platz} Burgen` : 'eine Burg', JAHR[k.season || 0]];
    kf.replaceChildren(...A.filter(Boolean).map(t => h('span', t)));
    bild.setz(k, true).then(r => {
      if (!r || auftrag !== folge) return;
      bild._r = r;
      flaggen(r);
      kf.append(...[r.sites > 0 && h('span', r.sites > 1 ? `${r.sites} Weiler` : 'ein Weiler'), r.camps > 0 && h('span', r.camps > 1 ? `${r.camps} Räuberlager` : 'ein Räuberlager')].filter(Boolean));
    });
  };
  const nimm = id => { if (st.karte === id) return; st.karte = id; karte(); mal(); };
  const laden = async i => { const a = st.plaetze[i], id = await galerie(m, st.plaetze.filter(p => p.art === 'lord').map(p => p.lord), a.lord); if (!id || id === a.lord) return; st.plaetze[i] = leer(); /* erst Platz machen, damit seine Farbe frei wird */ st.plaetze[i] = herr(id, a.lvl || 2, a.team || 0, erste(HERR(id).color)); mal(i); const gruss = spruch(HERR(id).bild, 'greet'); if (gruss) m.melde(gruss); };
  const karteP = (p, i, A) => {
    if (p.art === 'leer') { const voll = A.size >= platz(), K = KRITZEL[i % KRITZEL.length]; return kreide(h('button.mm-platz.leer', { type: 'button', class: voll ? 'zu' : '', disabled: voll, onclick: () => laden(i) }, voll ? h('small', K[0]) : h('span', zeichen('plus', 1.75), h('b', 'Platz frei'), h('small', 'Nachbarn einladen'))), i + 3, voll && K[1]); }
    const ichbin = p.art === 'ich', l = ichbin ? null : HERR(p.lord), da = A.has(i), raus = !ichbin && h('button.knopf.still.bild.klein.mm-raus', { type: 'button', title: 'Ausladen', 'aria-label': `${l.n} ausladen`, onclick: () => { st.plaetze[i] = leer(); mal(i); } }, zeichen('kreuz', 1));
    return tafelgrund(h('.mm-platz', { class: da ? '' : 'wartet' }, h('button.mm-platzbild', { type: 'button', title: ichbin ? 'Name und Wappen ändern' : 'Jemand anderen einladen', onclick: () => (ichbin ? m.open('wappen') : laden(i)) }, h('span.bildnis', { html: portrait(ichbin ? (ich.sex === 'f' ? 'spielerin' : 'spieler') : l.bild, 'neutral', { size: 118, color: TEAM[p.color].hex }) }), svg(arms(ichbin ? wappenVon(ich.partei) : l.arms, { size: 44 }), 'mm-svg mm-platzwappen')), h('.mm-platzleib', h('.mm-platzname', h('b', ichbin ? ich.name : l.kurz || l.n), h('small', ichbin ? 'Das bist du' : da ? l.bei || l.vice : 'wartet auf eine größere Karte')), ichbin ? h('button.mm-platzbanner', { type: 'button', title: 'Anderes Banner wählen', 'aria-label': `Partei: ${nameVon(ich.partei)}. Anderes Banner wählen`, onclick: () => m.open('fraktion') }, svg(arms(wappenVon(ich.partei), { size: 24 })), h('span', nameVon(ich.partei)), zeichen('rechts', 0.9)) : blaettern(LVL.slice(1).map((v, k) => [k + 1, v.n, v.d]), p.lvl, v => { p.lvl = v; }, { name: 'Stärke' }), h('.mm-platzfuss', blaettern(LAGER, p.team, v => { p.team = v; pruef(); }, { name: 'Bund' }), farbknopf(p, farbeFrei, () => { if (ichbin && !partei(ich.partei)) ichMerken({ color: p.color }); mal(i); }))), raus), i * 5 + 2, TEAM[p.color].hex);
  };
  const mal = fokus => { if (bau) return flaggen(bild._r); while (st.plaetze.length < platz()) st.plaetze.push(leer()); while (st.plaetze.length > Math.max(6, platz()) && st.plaetze.at(-1).art === 'leer') st.plaetze.pop(); P.classList.toggle('acht', st.plaetze.length > 6); /* sechs Stühle, bei großen Karten acht */ const wo = P.contains(document.activeElement) || m.dialog === null ? fokus : undefined, A = aktiv(); P.replaceChildren(...st.plaetze.map((p, i) => karteP(p, i, A))); if (wo !== undefined) (P.children[wo]?.matches('button') ? P.children[wo] : P.children[wo]?.querySelector('button:not([disabled])'))?.focus({ preventScroll: true, focusVisible: m.perTaste }); flaggen(bild._r); pruef(); };
  const gegnerDa = () => { const D = dabei().map(q => q.p), a = D.find(p => p.art === 'ich'); return D.some(p => p.art === 'lord' && (!a.team || p.team !== a.team)); };
  // Auch beim Wiederholen nie auf die erste Vorlage ausweichen. Kurz vor
  // dem Klick kann die Mappe schon geändert, das Speicherereignis noch unterwegs sein.
  function starte(s, bestaetigt = null) {
    const alt = land(s);
    if (alt?.eigen && !liste.nachlesen()) { m.melde('Die Mappe ist noch nicht bereit.'); return; }
    const k = land(s);
    if (!k || (k.eigen && k !== alt) || (bestaetigt && k !== bestaetigt)) {
      m.melde(k ? 'Die Karte hat sich geändert. Prüfe sie vor dem Start.' : 'Diese Karte ist nicht mehr verfügbar.');
      return;
    }
    const stand = k.eigen && kartenstand(k);
    if (s === zuletzt) {
      if (wieder.disabled) return;
      if (k.eigen && s.kartenstand !== stand && !bestaetigt) {
        const hinweis = s.kartenstand ? 'Diese Karte wurde seit deiner letzten Partie verändert.' : 'Die frühere Fassung dieser Karte lässt sich nicht prüfen.';
        m.frage({
          titel: 'Aktuelle Karte verwenden?',
          text: hinweis + ' Mit „' + k.n + '“ aus deiner Mappe und den bisherigen Regeln spielen?',
          knoepfe: [[true, 'Aktuelle Karte spielen', 'haupt'], [null, 'Zur Kartenwahl']],
        }).then(ja => { if (ja && m.seite?.el === el) starte(s, k); });
        return;
      }
      einkleiden(s.plaetze, st.plaetze.find(p => p.art === 'ich')?.color);
    } else {
      if (los.disabled) return;
      merken(merk, st);
      s = { ...st, plaetze: dabei().map(q => q.p) };
    }
    merken(merk + '.los', k.eigen ? { ...s, kartenstand: stand } : s);
    m.beginne(gefechtSetup(s, k, art));
  }
  const los = knopf(bau ? 'Spatenstich' : 'In die Fehde', { art: 'haupt gross', on: () => starte(st) });
  const wieder = zuletzt?.plaetze && knopf('Noch einmal wie zuletzt', { bild: 'wieder', on: () => starte(zuletzt) });
  const voriges = knopf(null, { art: 'still bild', 'aria-label': 'Vorige Karte', on: () => liste.blaettern(-1), bild: 'links' });
  const naechstes = knopf(null, { art: 'still bild', 'aria-label': 'Nächste Karte', on: () => liste.blaettern(1), bild: 'rechts', 'data-erst': true });
  const pruef = () => {
    const da = bau || gegnerDa(), gewaehlt = liste.gewaehlt(), aktuell = land(st);
    if (bau) {
      if (gewaehlt) burg.setz(aktuell);
      else burg.knopf.disabled = true;
    }
    los.disabled = !gewaehlt || !da || (aktuell?.eigen && !liste.bereit);
    meldung.textContent = !aktuell ? '' : !gewaehlt ? 'Wähle eine Karte aus der Liste.' : da ? '' : st.plaetze.some(p => p.art === 'lord') ? 'Alle im selben Bund? Dann hat niemand etwas zu befürchten.' : 'Eine Fehde braucht wenigstens einen, der beleidigt ist.';
    voriges.disabled = naechstes.disabled = !liste.treffer.length || (liste.treffer.length === 1 && !!gewaehlt);
    wuerfelknopf.disabled = !liste.treffer.some(k => !bau || k.platz === 1);
    if (wieder) {
      const k = land(zuletzt);
      wieder.disabled = !k || (k.eigen && !liste.bereit) || zuletzt.plaetze.length > k.platz || (zuletzt.bauplatz?.karte === k.id && zuletzt.bauplatz.start >= k.platz);
      wieder.title = wieder.disabled ? 'Die letzte Karte ist für diese Partie nicht mehr verfügbar.' : `${bau ? 'Dieselbe Karte' : 'Dieselbe Karte, dieselben Gäste'}, dieselben Regeln. Dein Banner bleibt, wie es hier steht.`;
    }
  };
  const zufall = () => { const k = eins(liste.treffer.filter(q => !bau || q.platz === 1)), n = k.platz, L = [...LORD_IDS, ...FRAKTION_IDS.filter(f => f !== partei(ich.partei))].sort(() => Math.random() - 0.5).slice(0, bau ? 0 : wuerfel(1, Math.max(1, n - 1))); { const a = st.plaetze.find(p => p.art === 'ich'); st.plaetze = [{ art: 'ich', team: 0, color: a?.color ?? ich.color, partei: a?.partei }, ...Array.from({ length: 5 }, leer)]; } L.forEach((id, i) => { st.plaetze[i + 1] = herr(id, wuerfel(1, 3), 0, erste(HERR(id).color)); }); st.karte = null; st.start = eins(Object.keys(START)); st.frist = eins(FRIST)[0]; W.setz(st.start); gut(); FR.setz(st.frist); wort.textContent = schon(); nimm(k.id); liste.zeige('nearest'); };
  const W = wahl(Object.entries(START).map(([k, v]) => [k, v.n]), st.start, v => { st.start = v; gut(); }, { name: 'Startgut' }), gt = h('p.leise'), gut = () => { const v = START[st.start], G = !bau && st.gefolge ? eigenesGefolge(v.gold) : { gold: v.gold }; gt.textContent = `${zahl(G.gold)} Gold, ${zahl(v.goods.wood)} Holz, ${zahl(v.goods.stone)} Stein` + (G.troops ? ` und ${Object.entries(G.troops).map(([t, n]) => `${n} ${UNITS[t].pl || UNITS[t].n}`).join(', ')}` : ''); }, schon = () => (st.frist ? 'Kein Burgherr greift den anderen an. Halte Abstand zu feindlichen Burgen.' : 'Ohne Schonzeit gewinnt meist, wer zuerst beim Nachbarn klopft.'), FR = blaettern(FRIST, st.frist, v => { st.frist = v; wort.textContent = schon(); }, { name: 'Schonzeit' }), wort = h('p.mm-regelwort'), sage = d => () => { wort.textContent = d; }; gut(); wort.textContent = bau ? 'Hier drängt niemand. Auch die Ratten nicht, wenn man sie abschaltet.' : schon();
  const zeile = (n, d, e) => h('.mm-zeile', { onpointerenter: sage(d), onfocusin: sage(d) }, h('span', n), e), regelblatt = grund(h('.mm-regeln', h('h3', 'Startgut'), W, gt, !bau && zeile('Gefolge', 'Ein Fähnlein vom ersten Tag an, bezahlt aus deiner Kasse. Die Nachbarn bringen auch eins mit. Bei kargem Startgut reicht das Gold nicht.', schalter(st.gefolge, v => { st.gefolge = v; gut(); }, { name: 'Gefolge' })), !bau && [h('h3', 'Schonzeit'), FR], bau && zeile('Alle Ränge offen', 'Vom ersten Tag an darf alles gebaut werden. Auch das, was man sich nicht leisten kann.', schalter(st.rang, v => { st.rang = v; }, { name: 'Alle Ränge offen' })), h('h3', bau ? 'Was vorkommen darf' : 'Regeln'), REGELN.map(([k, n, d]) => zeile(n, d, schalter(st.regeln[k], v => { st.regeln[k] = v; }, { name: n }))), wort), (g, w, H) => pergament(g, w, H, { seed: 14, rand: 6 }), { rand: 6 });
  const wuerfelknopf = knopf('Zufällig', { bild: 'wuerfel', on: zufall });
  const links = grund(h('.mm-kartenplatz', vorschau, h('.mm-kartenname', voriges, kn, naechstes), kd, kf, bau ? bauherr(m) : liste.el), (g, w, H) => pergament(g, w, H, { seed: 8, rand: 6 }), { rand: 6 });
  const el = rahmen(m, { titel: bau ? 'Freies Bauen' : 'Gefecht', unter: bau ? 'Kein Auftrag, kein Feind, keine Ausrede' : 'Man könnte auch zusammen essen. Aber darum geht es hier nicht.', rechts: [wuerfelknopf, wieder], tasten: [['← → ↑ ↓', 'wandern'], ['Eingabe', 'ändern']], knoepfe: [meldung, burg && burg.knopf, los], leib: [links, bau ? liste.el : P, regelblatt] });
  el.classList.add('mm-gefecht'); el.classList.toggle('bau', bau);
  // Ein zwischengespeichertes Kartenbild kann schon vor der Mappe fertig sein.
  const fertig = Promise.all([bild.erstes, liste.beobachten()]);
  karte(); mal();
  if (tausch) m.melde(`${HERR(tausch[0]).kurz} ist jetzt dein Bauherr. Neu am Tisch: ${HERR(tausch[1]).kurz}.`);
  return {
    el, fertig,
    merkzettel: () => ({ auswahl: st, ...liste.merkzettel() }),
    raus: () => { liste.raus(); if (land(st)) merken(merk, st); m.oben.querySelector('.mm-melde')?.remove(); /* Grüße der Gäste bleiben am Tisch */ },
    fokus: () => { liste.zeige('center'); return liste.fokus(); },
    taste: e => !m.dialog && liste.taste(e),
    zurueck: () => !m.dialog && liste.zurueck()
  };
}
export const gefecht = { mache: (m, args) => seite(m, 'gefecht', args) }, bauen = { mache: (m, args) => seite(m, 'bauen', args) };
