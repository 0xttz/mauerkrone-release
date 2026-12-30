// Was die Burgherren sagen und verschenken. Ein Satz fällt nur, wenn er stimmt: lage() sieht nach, was der Nachbar wirklich sieht, die Sätze mit ihren Bedingungen stehen in js/data/lagewort.js, die ohne in lines.js.
//   sprich(S, anlass, pause, ort)   sagt etwas zum Anlass, frühestens nach pause Takten wieder
//   worte(S)                        Gruß, Spott, Alltag, Not, Hilferuf und Geschenk. In Missionen spricht das Drehbuch
// Gedächtnis in p.brain.w: said { anlass: Takt }, wort { satz: Takt }, lage [was er zuletzt gesehen hat], lz/lg gescheiterter Angriff (Takt, auf wen), ruf/da Hilferuf und ob Hilfe kam. Kein Griff in w.rng: Worte sollen keine Schlacht entscheiden
import { LINES, CAST } from '../data/lines.js';
import { LAGE } from '../data/lagewort.js';
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { FOODS } from '../data/goods.js';
import * as BAL from '../data/balance.js';
import { hash2 } from '../core/rng.js';
import { value, centre, geo, hyp } from './ai-util.js';

const JZ = ['fruehling', 'sommer', 'herbst', 'winter'], mensch = w => w.pl.find(q => !q.ai && q.alive && q.goods) || null, PAUSE = 2600, ALLE = 1400; // PAUSE: so lange schweigt einer nach einem Satz, ALLE: so lange schweigen auch die anderen

// ---------- Was sieht p, wenn er zu q hinüberschaut? ----------
export function lage(w, p, q) {
  const F = new Set(), ja = (k, b) => { if (b) F.add(k); }, n = {}, W = p.brain?.w || {}, S = w.N * w.N; let pal = 0, stein = 0, graben = 0; for (let i = 0; i < S; i++) if (w.wown[i] === q.id) { if (w.wk[i] === 1) pal++; else if (w.wk[i]) stein++; } else if (w.moat[i] === 2 && w.moatOwn[i] === q.id) graben++;
  let turm = 0, tor = 0, brand = 0, wund = 0; for (const b of w.blds) { if (b.pl === p.id && b.hitBy === q.id && w.t - (b.hitT || 0) < BAL.YEAR / 2 && (b.hp < b.mhp * 0.93 || b.burn > 0.05)) wund++; if (b.pl !== q.id || b.prog < 1) continue; n[b.t] = (n[b.t] || 0) + 1; const d = BLD[b.t]; if (d.tower) turm++; if (b.gate) tor++; if (b.burn > 0.05 && b.hitBy !== p.id) brand++; } let heer = 0; for (const u of w.units) if (u.mil && u.hp > 0 && u.pl === q.id && u.u !== 'lord' && !UNITS[u.u].engine) heer++;
  const K = w.bld(q.keep), d = K && w.door(K), ring = pal + stein, T = w.time(), x = w.flags.wx, N = Math.max(1, q.people), essen = FOODS.reduce((a, g) => a + q.goods[g], 0), wochen = essen / (N * BAL.RATIONS[2].use), platz = w.cap(q.id, 'food');
  ja('ohne', ring < 6); ja('holz', pal >= 10 && stein < 10); ja('stein', stein >= 10); ja('offen', ring >= 14 && d && !w.nav.inner(w.idx(d[0], d[1]))); ja('tor', tor); ja('turm', turm); ja('einturm', turm === 1); ja('graben', graben >= 8); ja('trocken', stein >= 10 && graben < 1);
  ja('leerteller', q.ration === 0); ja('halb', q.ration === 1); ja('voll', q.ration >= 3); ja('wucher', q.tax >= 7); ja('milde', q.tax <= 3); ja('streng', q.regime >= 5); ja('mau', q.pop < 50 && N > 6); ja('froh', q.pop >= 82 && N >= 20);
  ja('arm', q.gold < 120); ja('reich', q.gold >= 3000); ja('knapp', wochen < 5 && N > 8); ja('satt', wochen >= 20 && N > 14); ja('halbvoll', platz > 0 && essen > platz * 0.3 && essen < platz * 0.7); ja('holzarm', q.goods.wood < 12 && w.t > 2400); ja('holzer', (q.stats.made?.wood || 0) >= 240 || n.woodcutter > 2);
  ja('wenig', heer < 8 && w.t > 3600); ja(JZ[T.season], 1); ja('schnee', x?.k === 'snow' && x.a > 0.2); ja('regen', (x?.k === 'rain' || x?.k === 'storm') && x.a > 0.2); ja('bruch', n.quarry); ja('markt', n.market); ja('ohnemarkt', !n.market && w.t > 4000); ja('brunnen', n.well); ja('ohnebrunnen', !n.well && !n.firewatch && n.house > 3);
  ja('krank', q.sick > 2 && !n.healer); ja('diebe', q.thieves > 0 && !n.court); ja('fest', q.feast); ja('baut', q.undo?.length && w.t - q.undo[q.undo.length - 1].t < BAL.WEEK * 2); ja('brand', brand); ja('getroffen', wund); ja('verloren', W.lg === q.id && w.t - W.lz < BAL.YEAR * 1.2); F.add(w.foe(q.id, p.id) ? 'feind' : 'freund'); for (const o of w.pl) if (o.ai?.lord && o.alive && w.foe(o.id, p.id)) F.add('gegen-' + o.ai.lord); return F;
}
export const gilt = (b, F) => b.split(' ').every(k => k.split('|').some(v => (v[0] === '!' ? !F.has(v.slice(1)) : F.has(v))));

// ---------- Sprechen ----------
// Sätze zum Anlass, die gerade stimmen: [Kennung, Satz, Gewicht]. Wer etwas Bestimmtes gesehen hat, redet lieber darüber
const passend = (wer, key, F) => [...(LAGE[wer]?.[key] || []).map(([b, t], i) => [key + '.' + i, t, 3, b]).filter(q => gilt(q[3], F)), ...(LINES[wer]?.[key] || []).map((t, i) => [key + i, typeof t === 'string' ? t : t.txt, 1])];
function waehle(S, L) { // was er lange nicht gesagt hat, sonst das Älteste
  const { w, p } = S, M = (S.B.w.wort ||= {}), alt = w.t - BAL.YEAR * 1.5, A = L.filter(q => !(M[q[0]] > alt)), B = A.length ? A : L.slice().sort((a, b) => M[a[0]] - M[b[0]]).slice(0, 1); let r = hash2(w.t, p.id, 77) * B.reduce((s, q) => s + q[2], 0); for (const q of B) { r -= q[2]; if (r <= 0) return q; } return B[B.length - 1];
}
const aus = (S, key, q, ort) => { const { w, p, B } = S; B.w.wort ||= {}; if (q) B.w.wort[q[0]] = w.t; w.flags.rede = w.t; w.emit('say', { who: p.lord || p.ai.lord, key, pl: p.id, ...(q ? { txt: q[1] } : {}), ...ort }); };
export function sprich(S, key, pause = 0, ort) {
  const { w, p, B } = S, W = B.w; if ((W.said[key] ?? -1e9) + pause > w.t) return false; W.said[key] = w.t; const h = mensch(w), L = h ? passend(p.lord || p.ai.lord, key, lage(w, p, h)) : []; aus(S, key, L.length ? waehle(S, L) : null, ort); return true;
}

// ---------- Geschenke ----------
// Eine Fuhre für q: Der Ochse startet vor der Burg des Gebers und bringt die Ware wie eine Weilerfuhre ins Lager. Er kann überfallen werden
function fuhre(S, q) {
  const { w, p, L } = S, [g, n] = L.gibt || []; if (!g) return null; if (p.goods[g] < n) S.buy(g, n - Math.floor(p.goods[g]), 300); if (p.goods[g] < n) return null; const K = w.bld(q.keep); if (!K) return null; const d = w.door(K), her = w.nav.nearest(d[0], d[1], q.id), l = hyp(q.sx, q.sz, p.sx, p.sz) || 1, r = geo(w, p).r + 7, i = her < 0 ? -1 : w.nav.nearest(p.sx + (q.sx - p.sx) / l * r, p.sz + (q.sz - p.sz) / l * r, q.id, her, 14); if (i < 0) return null;
  p.goods[g] -= n; const x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5; w.addUnit({ u: 'cart', kind: 'oxcart', pl: q.id, x, z, hp: 140, mhp: 140, carry: g, cn: n, tr: 0, wait: w.t + 40 }); w.msg(q.id, 'gabe', 1, x, z, [g, n, p.lord]); return { x, z };
}
const schenkt = (S, q, pause) => { const W = S.B.w; if ((W.said.gift ?? -1e9) + pause > S.w.t) return false; const o = fuhre(S, q); if (!o) { W.said.gift = S.w.t - pause + 900; return false; } return sprich(S, 'gift', 0, o); }; // hat er selbst nichts, fragt er in ein paar Wochen wieder nach

// ---------- Hilferuf ----------
// An den verbündeten Menschen: der Satz, dazu die Meldung mit dem Ort. Er merkt sich, dass er gerufen hat: Wer dann kommt, bekommt zum Dank eine Fuhre (worte). Ruft auch beistand() in ai-war.js
export function hilferuf(S, pause, ort) {
  const { w, p, B, L } = S, q = w.mission ? null : mensch(w); if (!q || !w.friend(q.id, p.id) || !sprich(S, 'plead', pause, ort)) return false; B.w.ruf = w.t;
  w.emit('msg', { pl: q.id, id: 'beistand' + p.id, lvl: 2, x: p.sx, z: p.sz, bild: 'heer', txt: `Vor ${CAST[p.lord]?.seat || L.seat} liegt ein feindliches Heer. Besuch aus der Nachbarschaft wäre dort gerade willkommen.` }); return true;
}

// ---------- Alltag ----------
export function worte(S) {
  const { w, p, B, L } = S, W = B.w, q = w.mission ? null : mensch(w); if (!q) return; if (!W.said.greet) { if (B.n > 30 + p.id * 18) sprich(S, 'greet'); return; } if (B.n % 12 !== p.id % 12) return; const feind = w.foe(q.id, p.id);
  if (W.z.some(z => z.tg === q.id && z.why && z.why !== 'sieg' && z.why !== 'hilfe')) { W.lz = w.t; W.lg = q.id; }
  if (feind) {
    const drin = S.foes.filter(u => u.pl === q.id && hyp(u.x, u.z, p.sx, p.sz) < 15).length; if ((drin > 3 || (drin && S.lord && S.lord.hp < S.lord.mhp * 0.5)) && sprich(S, 'losing', 4000)) return; // Feinde im Hof
    const z = W.z.find(z => z.tg === q.id && z.st !== 'sammeln' && z.st !== 'heim' && z.st !== 'aus'); if (z) { if (z.st === 'drin') sprich(S, 'winning', 3000); return; } // vor der Mauer redet er nicht über das Wetter
    if (L.trotzdem && !W.k && W.said.gift === undefined && w.t > 1800 && (L.zeit === 'winter' ? w.time().season === 3 : lage(w, p, q).has('knapp'))) return void schenkt(S, q, 0);
  } else {
    if (W.ruf) { if (!W.da) W.da = +w.near(p.sx, p.sz, 42).some(u => u.mil && u.pl === q.id && u.u !== 'lord'); if (!(B.alarm > w.t)) { const da = W.da; W.ruf = W.da = 0; if (da && schenkt(S, q, 0)) return; } }
    else if (B.alarm > w.t && S.fv > 260 && S.fv > value(S.home) * 0.8 && w.t - (W.said.plead ?? -1e9) > 5000) { const [x, z] = centre(S.foes); if (hilferuf(S, 0, { x, z })) return; }
    const g = L.gibt?.[0]; if (g && w.t > 3000 && !(B.alarm > w.t) && q.goods[g] < L.gibt[1] * 1.5 && schenkt(S, q, 5200)) return;
  }
  const still = w.t - Math.max(W.said.rede ?? 0, W.said.greet), pause = feind ? PAUSE : PAUSE * 1.6; if (still < pause * 0.5 || w.t - (w.flags.rede ?? -1e9) < ALLE) return;
  const wer = p.lord || p.ai.lord, F = lage(w, p, q), alt = new Set(W.lage || []), neu = q => q[3] && q[3].split(/[ |]/).some(k => k[0] !== '!' && F.has(k) && !alt.has(k)), M = W.wort ||= {}, frisch = [...(feind ? passend(wer, 'taunt', F).map(q => ['taunt', q]) : []), ...passend(wer, 'idle', F).map(q => ['idle', q])].filter(([, q]) => q[3] && !(M[q[0]] > w.t - BAL.YEAR * 1.5)), eben = frisch.filter(([, q]) => neu(q));
  if (!eben.length && (still < pause || hash2(w.t, p.id, 31) > 0.22)) return; W.said.rede = w.t; W.lage = [...F]; // etwas Neues zu sehen: sofort, sonst irgendwann
  const A = eben.length ? eben : hash2(w.t, p.id, 53) < 0.7 ? frisch : []; if (A.length) { const [k, s] = A[(hash2(w.t, p.id, 19) * A.length) | 0]; W.said[k] = w.t; aus(S, k, s); return; }
  let his = 0; for (const u of w.units) if (u.mil && u.pl === q.id) his++; const erst = feind && S.army > his ? 'taunt' : 'idle';
  for (const k of feind ? [erst, erst === 'idle' ? 'taunt' : 'idle'] : ['idle']) { const G = passend(wer, k, F).filter(q => !q[3] && !(M[q[0]] > w.t - BAL.YEAR * 1.5)); if (G.length) { W.said[k] = w.t; return void aus(S, k, waehle(S, G)); } } // alles schon gesagt: Dann schweigt er
}
