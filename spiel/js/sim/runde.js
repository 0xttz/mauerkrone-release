// Die Runde: Wo Leute beieinander stehen, redet einer und die anderen hören zu. Dazu der Gruß im Kommen, Gehen und Vorbeigehen.
// Der Schritt in u.q bleibt ein gewöhnliches ['do', Bewegung, Rest, Blick, Ort, Platz, Tätigkeit]. gesellig() setzt darin Zug um Zug Bewegung und Blick, gemeinsam für alle am selben Ort.
// Der Takt der Züge folgt aus Ort und Weltzeit, wer spricht aus dem Stand der Schritte. Gespeichert wird nur der Gruß im Vorbeigehen: u.gz [ab wann, wem]. Kein w.rng, nur hash2.
import { TUN, LAGE, RUNDE } from '../data/musse.js';
import { hash2 } from '../core/rng.js';
import { hyp } from './unit.js';

// Sind zwei Leute über Partner, Eltern oder Geschwister verwandt? (wie verwandt in person.js)
export function verwandt(a, b) {
  if (!a?.fam && !b?.fam) return false;
  const x = a.vor || a.id, y = b.vor || b.id, A = a.fam || [], B = b.fam || [];
  return A.includes(y) || B.includes(x) || !!(A[1] && A[1] === B[1]) || !!(A[2] && A[2] === B[2]);
}

const { floor, atan2, abs, min, max } = Math, ZUG = RUNDE.zug, dreh = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const dabei = (c, key) => { const q = c.q?.[0]; return !!q && q[0] === 'do' && q[4] === key && q[6] !== undefined && !c.path && !c.inside; };
const schluessel = key => ((key % 9973) + 9973) % 9973;
const sitztAuf = o => !(TUN[o[6]]?.ab != null && o[5] >= TUN[o[6]].ab);
// letzte Takte an diesem Ort? Danach kommt hier nichts mehr
const letzter = (u, o) => o[2] <= RUNDE.gruss && !u.q.some((s, i) => i && s[6] !== undefined && s[4] === o[4]);
const unterwegs = (w, u, key) => w.units.some(c => c !== u && c.u === 'civ' && c.pl === u.pl && c.path && c.q.some(s => s[4] === key && s[6] !== undefined));
const musikant = (w, u) => w.near(u.x, u.z, 6.5).find(c => c !== u && c.u === 'civ' && c.pl === u.pl && !c.inside && c.hp > 0 && c.q?.[0]?.[0] === 'do' && c.q[0][1] === 'lute');
export const kreis = (w, u, key) => w.near(u.x, u.z, RUNDE.weit).filter(c => dabei(c, key)).sort((a, b) => a.id - b.id);

// Vor jedem Takt eines Schritts mit Ort (OP.do in jobs.js). runde 1: Gesichter zueinander, 2: alle schauen auf dieselbe Sache, 3: sitzende Runde, 4: Publikum
export function gesellig(w, u, o) {
  if (u.hier?.[0] !== o[4]) u.hier = [o[4], w.t < 5 ? -999 : w.t]; // seit wann er hier ist. Zu Beginn der Partie sitzen alle schon länger
  const art = TUN[o[6]]?.runde; if (!art) return; if (art === 1 && letzter(u, o)) { o[1] = 'idle'; return; } /* zum Abschied redet keiner mehr, man winkt */
  if (art === 1 && o[1] !== 'talk' && (w.t + u.id) % 8 === 0 && w.t - u.at >= RUNDE.allein && kreis(w, u, o[4]).length < 2 && !(w.t - u.at < RUNDE.warte && unterwegs(w, u, o[4]))) { o[2] = 1; return; } /* es kommt keiner: etwas anderes tun */
  const n = schluessel(o[4]), T = w.t + n * 7, f = T % ZUG, s = floor(T / ZUG), L = w.pl[u.pl]?.musse?.l || 0, froh = !(L & (LAGE.unmut | LAGE.hunger));
  if (art === 4) {
    const buehne = o[4] > 0 ? w.bld(o[4] >> 4) : null, spielt = !!buehne && buehne.ws?.length > 0 && w.t - buehne.act < 90;
    if (!spielt) { o[1] = 'sit'; return; }
    const klatscht = !(L & (LAGE.regen | LAGE.gefahr | LAGE.zorn)) && hash2(n, s, 15) < 0.32;
    const lacht = !klatscht && froh && hash2(n, s, 16) < 0.14;
    const v = u.id % 5;
    if (klatscht) { if (f === v) o[1] = 'sitzklatsch'; else if (o[1] === 'sitzklatsch' && f >= v + 22) o[1] = 'sit'; }
    else if (lacht) { const lv = (u.id * 3) % 5; if (f === lv) o[1] = 'lachen'; else if (o[1] === 'lachen' && f >= lv + 20) o[1] = 'sit'; }
    else if (o[1] === 'sitzklatsch' || o[1] === 'lachen') o[1] = 'sit';
    else if (f === 0) o[1] = hash2(u.id, s, 17) < 0.12 ? 'sitzkrug' : 'sit';
    else if (o[1] === 'sitzkrug' && f >= 24) o[1] = 'sit';
    return;
  }
  if (art === 3) {
    const sitztPlatz = sitztAuf(o), kaltAmFeuer = o[6] === 'feuer' && !!(L & (LAGE.nacht | LAGE.winter | LAGE.schnee)), stehRuhe = L & LAGE.schnee ? 'frieren' : 'idle';
    const M = kreis(w, u, o[4]); if (!M.includes(u)) M.push(u);
    if (M.length < 2) {
      if (!sitztPlatz) { o[1] = stehRuhe; return; }
      if (o[1] === 'sitzred' || o[1] === 'sitzhorch' || o[1] === 'talk' || o[1] === 'lachen' || !f) {
        const r = hash2(u.id, s, 11);
        if (kaltAmFeuer) o[1] = r < 0.5 ? 'sitzwarm' : r < 0.9 ? 'sit' : 'sitzkrug';
        else if (o[6] === 'brotzeit' || o[6] === 'mittag') o[1] = r < 0.4 ? 'sitzbrot' : r < 0.6 ? 'sitzkrug' : 'sit';
        else if (o[6] === 'schank' || o[6] === 'feierabend') o[1] = r < 0.3 ? 'sitzkrug' : 'sit';
        else o[1] = r < 0.15 ? 'sitzkrug' : 'sit';
      }
      return;
    }
    const lacht = froh && hash2(n, s, 5) < RUNDE.lacht;
    const prost = !lacht && (o[6] === 'schank' || o[6] === 'brotzeit' || o[6] === 'mittag') && hash2(n, s, 8) < 0.16;
    if (lacht && o[1] !== 'sitzred' && o[1] !== 'talk') {
      const v = (u.id * 3) % 6;
      if (f === v) o[1] = 'lachen';
      else if (o[1] === 'lachen' && f >= v + RUNDE.lachen) o[1] = sitztPlatz ? 'sit' : stehRuhe;
    } else if (prost && sitztPlatz && o[1] !== 'sitzred' && o[1] !== 'talk') {
      const v = (u.id * 2) % 5;
      if (f === v) o[1] = 'sitzkrug';
      else if (o[1] === 'sitzkrug' && f >= v + 22) o[1] = 'sit';
    } else if (o[1] === 'sitzkrug' && f === 0) o[1] = 'sit';
    if (f && f !== ZUG / 2) return;
    if (M[0] !== u) return;
    if (f ? lacht || prost || M.some(c => { const a = c.q[0][1]; return a === 'sitzred' || a === 'talk' || a === 'lachen' || a === 'sitzkrug'; })
      : M.some(c => (c.q[0][1] === 'sitzred' || c.q[0][1] === 'talk') && w.t - c.at < ZUG - 4)) return;
    const stillAmFeuer = kaltAmFeuer && hash2(n, s, 10) < 0.35;
    const vor = M.find(c => c.q[0][1] === 'sitzred' || c.q[0][1] === 'talk');
    const W = M.filter(c => c !== vor), stumm = W.reduce((a, c) => (c.at < a.at ? c : a), W[0]);
    const weiter = vor && w.t - vor.at < ZUG + 4 && w.t - stumm.at < ZUG * 1.5 && hash2(n, s, 2) < RUNDE.weiter;
    const r = lacht || prost || stillAmFeuer ? null : weiter ? vor : stumm;
    for (const c of M) {
      const q = c.q[0], cSitzt = sitztAuf(q);
      if (c === r) q[1] = cSitzt ? 'sitzred' : 'talk';
      else if (cSitzt) {
        if (q[6] === 'feuer' && kaltAmFeuer && hash2(c.id, s, 13) < 0.45) q[1] = 'sitzwarm';
        else if (q[1] === 'sitzkrug' && !f) q[1] = 'sit';
        else if (q[1] !== 'sitzkrug' && q[1] !== 'lachen') q[1] = hash2(c.id, s, 14) < 0.7 ? 'sitzhorch' : 'sit';
      } else q[1] = stehRuhe;
    }
    return;
  }
  const lacht = art === 1 && froh && hash2(n, s, 5) < RUNDE.lacht;
  if (lacht && o[1] !== 'talk') { const v = (u.id * 3) % 6; if (f === v && o[5] >= 0 && kreis(w, u, o[4]).length > 1) o[1] = 'lachen'; else if (o[1] === 'lachen' && f >= v + RUNDE.lachen) o[1] = 'idle'; }
  if (art === 1 && !(L & (LAGE.regen | LAGE.gefahr | LAGE.zorn | LAGE.unmut)) && o[1] !== 'talk' && o[1] !== 'lachen') {
    const spielt = !lacht && hash2(n, s, 12) < 0.45 && !!musikant(w, u);
    const mv = (u.id * 3) % 6;
    if (spielt && f === mv && o[1] === 'idle') o[1] = 'klatschen';
    else if (o[1] === 'klatschen' && (!spielt || f >= mv + 22)) o[1] = 'idle';
  }
  if (o[1] === 'strecken' && f >= 24) o[1] = 'idle';
  if (art === 1 && o[1] === 'idle' && w.t > u.at && (w.t - u.at) % RUNDE.regt === 0) o[3] = dreh(o[3] + ((w.t - u.at) / RUNDE.regt + u.id & 1 ? 0.25 : -0.25)); // wer lange zuhört, wendet sich ein wenig und wieder zurück
  if (f && f !== ZUG / 2) return; const M = kreis(w, u, o[4]); if (!M.includes(u)) M.push(u); const ruhe = L & LAGE.schnee ? 'frieren' : 'idle';
  if (M.length < 2) { o[1] = art === 2 && !f && ruhe === 'idle' && w.t - u.at > RUNDE.steif ? 'strecken' : ruhe; if (art === 1 && !f && w.t - u.at > 20) o[3] = dreh(o[3] + (hash2(u.id, s, 9) < 0.5 ? 0.8 : -0.8)); return; } /* wer allein wartet, sieht sich nach den anderen um */ if (M[0] !== u) return; // einer rechnet für alle
  if (f ? lacht || M.some(c => c.q[0][1] !== ruhe) : M.some(c => c.q[0][1] === 'talk' && w.t - c.at < ZUG - 4)) return; // zur Hälfte des Zugs fängt nur jemand an, wenn alle schweigen, und wer eben erst begonnen hat, redet aus
  const vor = M.find(c => c.q[0][1] === 'talk'), W = M.filter(c => c !== vor), stumm = W.reduce((a, c) => (c.at < a.at ? c : a), W[0]);
  // Wer nur auf eine kurze Arbeitspause vorbeikam, soll noch antworten
  // können, bevor er zur Ware zurückkehrt. Beim Abschied winkt er schon.
  const kurz = art === 1 && W.reduce((a, c) => c.pause === 'plausch' && c.q[0][2] <= 2 * ZUG && !letzter(c, c.q[0]) && (!a || c.at < a.at) ? c : a, null);
  const weiter = vor && w.t - vor.at < ZUG + 4 && w.t - stumm.at < ZUG * 1.5 && hash2(n, s, 2) < RUNDE.weiter, r = lacht ? null : kurz || (weiter ? vor : stumm), an = r && M.filter(c => c !== r)[floor(hash2(n, s, 3) * (M.length - 1))];
  let mx = 0, mz = 0; for (const c of M) { mx += c.x / M.length; mz += c.z / M.length; }
  for (const c of M) { const q = c.q[0]; q[1] = c === r ? 'talk' : art === 2 && ruhe === 'idle' && w.t - c.at > RUNDE.steif + c.id % 20 ? 'strecken' : ruhe; if (art !== 1) continue; const m = atan2(mx - c.x, mz - c.z), z = c === r ? an : r; q[3] = z ? m + 0.6 * dreh(atan2(z.x - c.x, z.z - c.z) - m) : m; }
}

// Lese-Helfer für die Darstellung (dorfblick.js), damit der Renderer nie u.q liest
export function blickPartner(w, u) {
  if (!u || u.u !== 'civ' || u.inside || u.hp <= 0) return null;
  const q = u.q?.[0];
  if (u.gz?.[1] && ((w.t >= u.gz[0] && w.t < u.gz[0] + RUNDE.winkt) || q?.[6] === 'kurzschwatz')) {
    const c = w.unit(u.gz[1]);
    if (c && c !== u && !c.inside && c.hp > 0) return { id: c.id, x: c.x, z: c.z, y: c.y };
  }
  if (q?.[0] === 'do' && q[4] && TUN[q[6]]?.runde) {
    const M = kreis(w, u, q[4]);
    if (M.length >= 2) {
      let ziel = null;
      if (q[1] === 'talk' || q[1] === 'sitzred') {
        let bd = 1e9;
        for (const c of M) if (c !== u) {
          const d = abs(dreh(atan2(c.x - u.x, c.z - u.z) - u.yaw));
          if (d < bd) { bd = d; ziel = c; }
        }
      } else {
        ziel = M.find(c => c !== u && (c.q[0][1] === 'talk' || c.q[0][1] === 'sitzred')) || null;
      }
      if (ziel) return { id: ziel.id, x: ziel.x, z: ziel.z, y: ziel.y };
    }
  }
  const p = w.near(u.x, u.z, 2.2).find(c => c !== u && c.pl === u.pl && !c.inside && c.hp > 0 && c.kind === 'priest' && c.q?.[0]?.[0] === 'do' && c.q[0][1] === 'bless');
  return p ? { id: p.id, x: p.x, z: p.z, y: p.y } : null;
}

// ---------- Gruß ----------
// Winkt u gerade? Reine Funktion des Stands, Bild und Tafel fragen dieselbe. 0 = nein, 1 = im Kommen, 2 = zum Abschied, 3 = im Vorbeigehen, 4 = Kopfnicken mit Last
const KNIET = new Set(['sleep', 'pray', 'ill', 'pilloried', 'sitzred', 'sitzhorch', 'sitzwarm', 'sitzklatsch']);
export function gruss(w, u) {
  if (u.u !== 'civ' || u.crim || u.sick || u.leave || u.inside || u.scare > w.t || KNIET.has(u.q?.[0]?.[1])) return 0; const p = w.pl[u.pl], L = p?.musse?.l || 0; if (!p || L & (LAGE.regen | LAGE.gefahr | LAGE.zorn)) return 0;
  const q = u.q?.[0]; if (u.gz && w.t >= u.gz[0] && w.t < u.gz[0] + RUNDE.winkt && q?.[1] !== 'talk') return u.carry ? 4 : 3; if (!q || u.carry) return 0;
  if (q[0] === 'do') {
    if (TUN[q[6]]?.runde !== 1 || !q[4]) return 0; if (letzter(u, q)) return kreis(w, u, q[4]).length > 1 ? 2 : 0;
    if (q[1] === 'talk') return 0; // wer redet, winkt nicht
    const neu = w.near(u.x, u.z, 2.6).find(c => c !== u && c.pl === u.pl && kommt(w, c, q[4])); if (!neu) return 0; const M = kreis(w, u, q[4]).filter(c => c.q[0][1] !== 'talk'); return M[neu.id % M.length] === u ? 1 : 0; // einer aus der Runde grüßt zurück
  }
  const ziel = u.q.find(s => s[6] !== undefined); if (ziel?.[4] && TUN[ziel[6]]?.runde === 1 && kommt(w, u, ziel[4])) return w.near(u.x, u.z, 2.6).some(c => c !== u && dabei(c, ziel[4])) ? 1 : 0;
  return 0;
}
// Zwei kommen einander entgegen: Der eine hebt die Hand (oder nickt mit Last), der andere antwortet. Ohne Last und Eile bleiben zwei Freie auch kurz stehen.
const OHNE_SCHWATZ = new Set(['reigen', 'jahrmarkt', 'gefolge', 'festmahl', 'richtfest', 'kirche', 'messe', 'heim', 'essen', 'unterstand', 'murren', 'hungern', 'kurzschwatz']);
const gehbereit = (w, u) => u.u === 'civ' && u.path && !u.inside && !u.inb && !u.up && !u.lk && !u.crim && !u.sick && !u.leave && u.kind !== 'oxcart' && !(u.scare > w.t) && !(u.wait > w.t) && !(u.gz && w.t - u.gz[0] < 90) && u.q?.[0]?.[0] === 'go';
const frei = (w, u) => !u.carry && gehbereit(w, u);
const darfSchwatz = (w, u) => frei(w, u) && !u.job && !u.pause && !u.siteJob && !u.eng && !(u.sz > w.t) && !u.q[0][3] && w.nav.solid[w.idx(u.x, u.z)] === 0 && !w.occ[w.idx(u.x, u.z)] && !u.q.some(s => OHNE_SCHWATZ.has(s[6]));
const vorTuer = (w, x, z) => w.blds.some(b => { if (abs(b.cx - x) > b.w / 2 + 2 || abs(b.cz - z) > b.d / 2 + 2) return false; const [dx, dz] = w.door(b); return hyp(dx - x, dz - z) < 1.25; });
// Gerufen für jeden, der gerade geht, jeden vierten Takt (umsicht in musse.js): Wer sich entgegenkommt, braucht für die Strecke zwischen Winken und Vorbeisein sechs
export function begegnen(w, u) {
  if (!gehbereit(w, u)) return;
  const p = w.pl[u.pl], L = p?.musse?.l || 0; if (!p || L & (LAGE.regen | LAGE.gefahr | LAGE.zorn | LAGE.nacht)) return; const vx = Math.sin(u.yaw), vz = Math.cos(u.yaw);
  for (const c of w.near(u.x, u.z, RUNDE.vorbei)) {
    if (c === u || c.pl !== u.pl || !gehbereit(w, c)) continue; const dx = c.x - u.x, dz = c.z - u.z, d2 = dx * dx + dz * dz; if (d2 < 1.96 || vx * Math.sin(c.yaw) + vz * Math.cos(c.yaw) > -0.6 || dx * vx + dz * vz < 1 || abs(dx * vz - dz * vx) > 1.2) continue;
    const minId = min(u.id, c.id), maxId = max(u.id, c.id), erst = hash2(maxId, minId, 4) < 0.5 === u.id < c.id ? u : c, dann = erst === u ? c : u;
    const nah = (u.heim && u.heim === c.heim) || verwandt(u, c);
    // Spontaner kurzer Gassen-Schwatz zwischen zwei freien, unbeschäftigten Passanten
    if (w.t >= 20 && !(L & LAGE.fest) && d2 <= 2.8 * 2.8 && darfSchwatz(w, u) && darfSchwatz(w, c)
      && !w.near((u.x + c.x) / 2, (u.z + c.z) / 2, 2.8).some(q => q.kind === 'oxcart')
      && !vorTuer(w, u.x, u.z) && !vorTuer(w, c.x, c.z)
      && hash2(minId, maxId, floor(w.t / 120) + 73) < (nah ? 0.42 : 0.16)) {
      const dauer = 38 + floor(hash2(minId, maxId, floor(w.t / 17) + 31) * 19), t1 = floor(dauer / 2), t2 = dauer - t1;
      const aErst = atan2(dann.x - erst.x, dann.z - erst.z), aDann = atan2(erst.x - dann.x, erst.z - dann.z);
      erst.q.unshift(['do', 'talk', t1, aErst, 0, 0, 'kurzschwatz'], ['do', 'idle', t2, aErst, 0, 0, 'kurzschwatz']);
      dann.q.unshift(['do', 'idle', t1, aDann, 0, 0, 'kurzschwatz'], ['do', 'talk', t2, aDann, 0, 0, 'kurzschwatz']);
      erst.path = dann.path = null;
      erst.sz = dann.sz = w.t + RUNDE.genug;
      erst.gz = [w.t, dann.id]; dann.gz = [w.t, erst.id];
      return;
    }
    if (hash2(minId, maxId, floor(w.t / RUNDE.wieder)) >= (nah ? 0.85 : 0.45)) continue;
    erst.gz = [w.t, dann.id]; dann.gz = [w.t + RUNDE.antwort, erst.id]; break;
  }
}
// geht auf die Runde an diesem Ort zu und ist gleich da
function kommt(w, c, key) { if (c.u !== 'civ' || !(c.path || c.q?.[0]?.[0] === 'in')) return false; let x = 0, z = 0, da = false; for (const s of c.q) { if (s[0] === 'go' || s[0] === 'in') { x = s[1]; z = s[2]; continue; } da = s[6] !== undefined && s[4] === key; break; } if (!da) return false; const d = hyp(x - c.x, z - c.z); return d > 0.5 && d < 2.2; }

// ---------- Ein Satz für die Tafel ----------
const HOERT = { 1: 'hört zu', 2: 'schaut sich das an', 3: 'hört zu', 4: 'schaut den Gauklern zu' };
// Genauer als taetigkeit() in musse.js: Was tut er in diesem Augenblick? '' = nichts Genaueres zu sagen. name(c) nennt den Vornamen eines anderen
export function geradeEben(w, u, name) {
  if (u.job || u.u !== 'civ') return ''; const g = gruss(w, u); if (g === 4) return 'nickt im Vorbeigehen'; if (g === 3) return 'grüßt im Vorbeigehen'; if (g === 2) return 'verabschiedet sich'; if (g === 1 && u.q[0][0] !== 'do') return 'winkt zur Begrüßung';
  const q = u.q?.[0]; if (q?.[0] === 'do' && q[6] === 'kurzschwatz') { const c = u.gz?.[1] && w.unit(u.gz[1]), n = c && name?.(c); return n ? (q[1] === 'talk' ? `spricht kurz mit ${n}` : `hört ${n} kurz zu`) : 'wechselt ein paar Worte'; }
  const art = q?.[0] === 'do' && q[4] ? TUN[q[6]]?.runde : 0; if (!art) return '';
  if (art === 4) { if (q[1] === 'sitzklatsch') return 'klatscht Beifall'; if (q[1] === 'lachen') return 'lacht über die Gaukler'; if (q[1] === 'sitzkrug') return 'nimmt einen Schluck'; return HOERT[4]; }
  const M = kreis(w, u, q[4]);
  if (q[1] === 'sitzwarm') return 'wärmt sich die Hände';
  if (q[1] === 'sitzkrug') return 'stößt kurz an';
  if (q[1] === 'sitzbrot') return 'isst in Ruhe';
  if (q[1] === 'klatschen') return 'klatscht im Takt zur Laute';
  if (M.length < 2) return art === 1 ? 'wartet auf Gesellschaft' : '';
  if (q[1] === 'lachen') return 'lacht über einen Witz';
  if (q[1] === 'talk' || q[1] === 'sitzred') {
    if (art === 2) return 'weiß alles besser';
    let an = null, bd = 1e9; for (const c of M) if (c !== u) { const d = abs(dreh(atan2(c.x - u.x, c.z - u.z) - u.yaw)); if (d < bd) { bd = d; an = c; } }
    const n = an && name?.(an); return n ? `spricht mit ${n}` : 'hält einen Schwatz';
  }
  const r = M.find(c => c.q[0][1] === 'talk' || c.q[0][1] === 'sitzred'), n = r && (art === 1 || art === 3) && name?.(r);
  return n ? `hört ${n} zu` : HOERT[art];
}
