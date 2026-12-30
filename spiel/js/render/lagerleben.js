// Lagerleben: Was tun Soldaten, die lange stehen und weit und breit keinen Feind haben? Sie setzen den Schild ab, stützen sich auf die Waffe, setzen sich hin, wetzen die Klinge, trinken, schwatzen, wärmen sich am Feuer. Auf der Mauer gehen sie auf und ab oder lehnen an der Zinne.
// Reines Bild: Die Simulation weiß davon nichts, w.rng bleibt unberührt. Ob einer rastet, folgt aus ihr: Befehl, Weg, Ziel, Treffer, ein Feind in der Nähe oder eine andere Bewegung wecken ihn sofort. Bewegungen: figures/rast.js.
//
//   const L = new Lagerleben(stage); L.beginn(w, T) einmal je Bild, L.stelle(u, m) je Mann nach laufe() und Mannschaft.stelle(). Setzt m.dienst (welche Bewegung zeichne() zeigt) und rückt m.x, m.z, m.yaw, höchstens WEIT Kacheln neben die Rechnung. Ring und Auswahl folgen m.
//
// Zwei Hälften: denkt() läuft im Takt der Simulation für alle Truppen, je Mann alle SCHLAG Takte, unabhängig von Kamera und Bildrate. Alles Zufällige kommt aus der Nummer des Mannes, gleicher Same gibt das gleiche Bild. stelle() rechnet daraus nur noch Zeit und Lage.
// Wer gerade sitzt, sagt ein wanderndes Fenster über den Nummern (goldener Schnitt): So sitzen in jedem Trupp zu jeder Zeit höchstens rund ein Drittel, ohne dass jemand zählen muss, und jeder kommt einmal dran.
import { ANIM } from '../data/kinds.js';
import { UNITS } from '../data/units.js';
import { hash2 } from '../core/rng.js';
import { verband } from '../sim/verband.js';
import { wankt } from '../sim/moral.js';
import { EXTRA, UEBER } from './figures.js';
import { rastet, RAST_DAUER, LEHN } from './figures/rast.js';
import { U } from './atmos.js';
import { aufMauer } from './mauer-wuchs.js';

const { sin, cos, abs, min, max, floor, round, sqrt, atan2, PI } = Math, hypot = (a, b) => sqrt(a * a + b * b), dreh = a => { a %= 2 * PI; return a > PI ? a - 2 * PI : a < -PI ? a + 2 * PI : a; }, glatt = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), wurf = (id, k) => hash2(id, k, 733);
export const LAGER = {
  an: 1,                    // 0 = alle stehen wie bisher
  nah: 3, fern: 4,          // Feind: so viele Felder zu ZELLE Kacheln im Umkreis wecken, so viele müssen leer sein, bevor einer rastet
  nachher: 220,             // so lange nach Alarm oder Treffer rastet keiner, Takte
  erst: [95, 220],          // erst nach dieser Zeit im Stehen setzt der Erste und der Letzte ab, Takte
  setzt: [330, 900],        // und so lange dauert es, bis sich der Erste und der Letzte setzen
  runde: 2600, unten: 0.37, // ein Umlauf des Fensters und sein Anteil: So viele sitzen oder knien
  regen: 0.05,              // bei Regen und Schnee sitzt fast keiner
  weit: 0.46,               // Kacheln neben der Rechnung, mehr nie
  auf: 3.4,                 // so schnell steht einer bei Alarm, Takte
  holt: 1.7,                // damit holt er den Rest des Weges ein, Kacheln je Sekunde
};
const ZELLE = 8, SCHLAG = 8, WACH = 0, AB = 1, STEHT = 2, SETZT = 3, UNTEN = 4, ERHEBT = 5, HOCH = 7, GEHT = 8, GOLD = 0.6180339887;
const X = EXTRA, D = n => RAST_DAUER[n] * 10, ZEIT = { ab: D('rAb'), setz: D('rSetz'), knie: D('rKnie') };
const HAND = { [X.rTrink]: D('rTrink'), [X.rStirn]: D('rStirn'), [X.rRiemen]: D('rRiemen'), [X.rGaehn]: D('rGaehn'), [X.rSpaeh]: D('rSpaeh'), [X.rPruef]: D('rPruef'), [X.rSiTrink]: D('rSiTrink') }, WORT = D('rRede');
const P = [0, 0, 0, 0]; UEBER[X.rSetz] = UEBER[X.rKnie] = 0.2; // bei Alarm kommt er schnell hoch

export class Lagerleben {
  constructor(stage) { this.stage = stage; this.M = new Map(); this.w = null; this.t = -1; this.zellen = null; this.feuer = []; this.T = this.dt = 0.5; /* gleich als Bruch angelegt: sonst legte jedes Schreiben eine neue Zahl an */ }
  beginn(w, T) {
    if (w !== this.w || w.t < this.t) { this.M.clear(); this.w = w; this.t = w.t - SCHLAG; this.karte = -99; this.brand = -99; this.anfang = w.t + SCHLAG; }
    this.T = T; const bis = w.t; if (this.t >= bis) return; this.aus = !LAGER.an || !!w.flags?.g || !!this.stage.game?.szene; // Kapitel 2 lebt davon, wohin Wachen sehen. In Szenen führt die Regie
    if (this.aus) { if (this.M.size) for (const r of this.M.values()) this.weck(r, bis); this.t = bis; return; }
    if (bis - this.karte >= 5) this.umschau(w, bis); if (bis - this.brand >= 40) this.brennt(w, bis);
    const n = min(SCHLAG, bis - this.t), von = bis - n + 1; this.t = bis; for (const u of w.units) if (u.mil) { const k = ((von - u.id) % SCHLAG + SCHLAG) % SCHLAG; if (k === 0 || SCHLAG - k < n) this.denkt(w, u, bis); }
    if (bis % 600 < n) for (const [id, r] of this.M) if (bis - r.seh > 60) this.M.delete(id);
  }
  // Wo sind wessen Feinde? Grobes Raster, je Feld ein Bit je Partei. Wölfe stehen in Bit 0
  umschau(w, t) {
    this.karte = t; const n = this.breit = Math.ceil(w.N / ZELLE), Z = this.zellen?.length === n * n ? this.zellen.fill(0) : this.zellen = new Uint32Array(n * n), F = this.gegner ||= []; for (let a = 0; a < w.pl.length; a++) { let b = 0; for (let c = -2; c < w.pl.length; c++) if (c !== -1 && w.foe(a, c)) b |= 1 << c + 3; F[a] = b; }
    for (const u of w.units) if (u.mil && u.hp > 0 && !u.inside && !u.under) { const d = UNITS[u.u]; if (d?.engine && !u.cw?.length) continue; Z[(u.z / ZELLE | 0) * n + (u.x / ZELLE | 0)] |= u.u === 'wolf' ? 1 : 1 << u.pl + 3; }
  }
  gefahr(u, r) {
    const n = this.breit, Z = this.zellen, a = u.x / ZELLE | 0, b = u.z / ZELLE | 0, F = this.gegner[u.pl] || 0; for (let j = max(0, b - r); j <= min(n - 1, b + r); j++) for (let i = max(0, a - r); i <= min(n - 1, a + r); i++) { const q = Z[j * n + i]; if (q & F || q & 1 && abs(i - a) < 2 && abs(j - b) < 2) return true; } return false;
  }
  // Feuerkörbe, Burgfeuer und Kochfeuer der Belagerer, an denen man stehen kann: [x, y, z, so nah geht man heran]
  brennt(w, t) {
    this.brand = t; const F = this.feuer; F.length = 0; for (const b of w.blds) if (b.prog >= 1 && b.hp > 0) { if (b.t === 'brazier') F.push([b.cx, b.y, b.cz, 0.66]); else if (b.t === 'keep') { const p = w.feuerstelle?.(b.pl); if (p) F.push([p[0], b.y, p[1], 0.95]); } }
    const S = this.stage.sturm?.baustein?.('sturm-feld')?.feuerstellen; if (Array.isArray(S)) for (const f of S) F.push([f.x, f.y, f.z, 0.95]); this.nacht = U.night.value > 0.35; const x = w.flags?.wx; this.nass = !!x && (x.k === 'rain' || x.k === 'storm' || x.k === 'snow') && x.a > 0.3; this.kalt = this.nacht || w.time().season === 3;
  }
  // Darf er rasten? Alles, was die Simulation gerade mit ihm vorhat, spricht dagegen
  ruhig(w, u) {
    if (u.anim !== 'idle' || u.hp <= 0 || u.rm || u.o || u.tg || u.aim || u.crew || u.carry || u.lk || u.cl || u.under || u.inside || u.dock || u.bt > w.t || u.path && w.t - u.at < 150) return false; // wer auf dem engen Wehrgang nicht weiterkommt, behält manchmal seinen Weg, obwohl er längst steht
    if (!u.vb) return true; const V = verband(w, u.vb); return !V || V.ph === 'steht' && !V.hin && !wankt(V);
  }

  // ---------- denken: im Takt der Simulation ----------
  denkt(w, u, t) {
    const art = rastet(u.kind); let r = this.M.get(u.id); if (!art) return; if (!r) { if (u.hp <= 0) return; this.M.set(u.id, r = { id: u.id, seh: t, seit: u.at, warnt: -999, ph: WACH, an: 0, ab: 0, bis: 0, tief: 0, naechst: 0, fuss: 0, yaw: 0, zy: 0, dx: 0, dz: 0, zx: 0, zz: 0, vx: 0, vz: 0, sy: 0, mit: 0, rolle: 0, cAb: 0, cBis: 0, fern: -1, posten: wurf(u.id, 1) < 0.15, neu: true, zeigt: false, T: -99, ruf: 0, d: { anim: 0, t: 0, rast: 1 }, up: 0, lx: 0, lz: 0, hx: 0, hz: 0, hy: 0, lehnt: 0, ruht: 0, von: 0, arm: 0, fest: 0, ax: 0, az: 0, n: 0 }); }
    r.seh = t; if (r.ruf && t >= r.ruf) this.weck(r, r.ruf); const h = r.ph !== WACH && r.ph !== HOCH; if (!this.ruhig(w, u) || w.t - (u.ht || -999) < LAGER.nachher) { r.seit = t; if (h) this.weck(r, t); this.fertig(r, t); return; } if (u.at > r.seit) r.seit = u.at;
    if (this.gefahr(u, h ? LAGER.nah : LAGER.fern)) { r.seit = max(r.seit, t - 40); if (h) this.alarm(w, u, r, t); this.fertig(r, t); return; }
    const steht = t - r.seit, erst = LAGER.erst[0] + (LAGER.erst[1] - LAGER.erst[0]) * wurf(u.id, 2);
    if (r.ph === WACH) { if (steht < erst || r.warnt > 0 && t - r.warnt < LAGER.nachher) return; this.lager(w, u, r, t, steht > erst + 120 && t < this.anfang); return; }
    this.fertig(r, t); if (r.ph === WACH || r.ph === HOCH) return; if (r.mit && t > r.cBis) r.mit = 0;
    if (r.ph === GEHT) { if (t >= r.bis) this.wache(w, u, r, t); return; }
    if (r.ph !== STEHT && r.ph !== UNTEN || t < r.bis) return;
    if (r.ph === STEHT && r.up) { if (t >= r.fern) { this.wache(w, u, r, t); return; } this.geste(w, u, r, t); return; }
    const will = this.fenster(u.id, t, steht); if (r.ph === STEHT && will && !r.mit) { r.ph = SETZT; r.ab = t; r.tief = will; r.bis = t + (will === 1 ? ZEIT.setz : ZEIT.knie); r.an = will === 1 ? X.rSetz : X.rKnie; return; }
    if (r.ph === UNTEN && !will) { r.ph = ERHEBT; r.ab = t; r.bis = t + (r.tief === 1 ? ZEIT.setz : ZEIT.knie); r.an = r.tief === 1 ? X.rSetz : X.rKnie; return; } this.geste(w, u, r, t);
  }
  // Ein Übergang ist zu Ende. Gilt auch für Leute, die gerade keiner sieht
  fertig(r, T) { if (T < r.bis) return; if (r.ph === HOCH) r.ph = WACH; else if (r.ph === AB || r.ph === SETZT || r.ph === ERHEBT) { r.ph = r.ph === SETZT ? UNTEN : STEHT; this.grund(r, r.bis); } }
  // 0 = steht, 1 = sitzt, 2 = kniet
  fenster(id, t, steht) {
    const a = LAGER.setzt, v = glatt((steht - a[0] * 0.6) / a[1]), s = (this.nass ? LAGER.regen : LAGER.unten) * v, k = id * GOLD + t / LAGER.runde, x = k - floor(k); if (x >= s || wurf(id, 1) < 0.15) return 0; return this.nass || wurf(id, 40 + floor(k)) < 0.36 ? 2 : 1;
  }
  // Er setzt ab: Platz und Blick aussuchen. gleich = das Bild beginnt mitten im Lagerleben, ohne Übergang
  lager(w, u, r, t, gleich) {
    r.dx = r.dz = r.zx = r.zz = r.vx = r.vz = 0; r.up = u.up ? 1 : 0; r.mit = 0; r.yaw = r.zy = u.yaw; r.fuss = -1; if (r.up) { this.wache(w, u, r, t, gleich); return; }
    let nah = 1.6; for (const q of w.near(u.x, u.z, 1.6)) if (q !== u && q.hp > 0 && !q.under && !q.inside && !!q.up === !!u.up) nah = min(nah, hypot(q.x - u.x, q.z - u.z));
    const a = wurf(u.id, 3) * 2 * PI, l = max(0, min(0.27, (nah - 0.52) * 0.5)) * (0.45 + 0.55 * wurf(u.id, 4)); let zx = sin(a) * l, zz = cos(a) * l, zy = u.yaw + (wurf(u.id, 5) - 0.5) * 2.2; const f = this.amFeuer(u, 4.6), V = u.vb ? verband(w, u.vb) : null;
    if (r.posten && V && V.n > 3) { zy = atan2(u.x - V.mx, u.z - V.mz); r.fuss = -1; } // einer passt auf und schaut nach außen
    else if (f) { const x = f[0] - u.x, z = f[2] - u.z, d = hypot(x, z) || 1, s = max(0, min(LAGER.weit - 0.04, d - f[3], max(0.1, nah - 0.45))); zy = atan2(x, z) + (wurf(u.id, 6) - 0.5) * 0.3; r.fuss = d - s - f[3]; if (r.fuss < 0.75) { zx = x / d * s; zz = z / d * s; } }
    if (this.frei(w, u.x + zx, u.z + zz)) { r.zx = zx; r.zz = zz; } r.zy = zy; r.ph = AB; r.an = X.rAb; r.ab = t; r.bis = t + ZEIT.ab; if (gleich) { const will = this.fenster(u.id, t, t - r.seit); r.dx = r.zx; r.dz = r.zz; r.yaw = r.zy; r.ph = will ? UNTEN : STEHT; r.tief = will; r.neu = true; r.bis = t; r.ruht = 1; this.grund(r, t); }
  }
  frei(w, x, z) { const i = w.idx(x, z); return !w.nav.solid[i] && !w.occ[i]; }
  amFeuer(u, weit) { let b = null, bd = weit; const F = this.feuer; for (let i = 0; i < F.length; i++) { const f = F[i]; if (abs(f[1] - u.y) > 0.6) continue; const d = hypot(f[0] - u.x, f[2] - u.z); if (d < bd) { bd = d; b = f; } } return b && (this.kalt || bd < 2) ? b : null; }
  // Platz bis zum Nächsten auf der Mauer, dort gemessen, wo er steht oder auf und ab geht
  luft(w, u, x, z) { let b = 9; for (const o of w.near(u.x, u.z, 2.4)) { if (o === u || !o.up || o.hp <= 0) continue; const q = this.M.get(o.id), an = q && q.ph !== WACH; b = min(b, an ? q.ph === GEHT ? hypot(o.x - x, o.z - z) - q.arm : hypot(o.x + q.zx - x, o.z + q.zz - z) : hypot(o.x - x, o.z - z)); } return b; }
  zuNah(x, y, z, weit) { for (const f of this.feuer) if (abs(f[1] - y) < 0.6 && hypot(f[0] - x, f[2] - z) < weit) return f; return null; }
  grund(r, t) { r.an = r.ph === UNTEN ? r.tief === 1 ? X.rSi : X.rKn : X.rSt; r.ab = t; r.bis = t + 16 + 55 * wurf(r.id, 100 + ++r.n); r.ruht = 1; }
  // Nächste kleine Handlung oder wieder ein ruhiger Stand
  geste(w, u, r, t) {
    const z = k => wurf(r.id, 100 + ++r.n + k), nacht = this.nacht; if (!r.ruht) { this.grund(r, t); return; } r.ruht = 0; r.ab = t;
    if (r.ph === UNTEN) { if (r.tief === 2) { this.grund(r, t); return; } const q = z(0); if (q < (nacht ? 0.5 : 0.16)) { r.an = X.rSiDoes; r.bis = t + 120 + 170 * z(1); } else if (q < 0.80) { r.an = X.rSiTut; r.bis = t + 78 + 130 * z(1); } else { r.an = X.rSiTrink; r.bis = t + HAND[r.an]; } return; }
    if (r.mit) { this.grund(r, t); return; } const q = z(0), warm = r.fuss > -0.3 && r.fuss < 0.75 && !r.posten;
    if (warm && q < 0.62) { r.an = X.rWarm; r.bis = t + 80 + 130 * z(1); return; }
    if (!r.posten && !r.up && q < 0.42 && this.schwatz(w, u, r, t)) return;
    const s = z(2), an = r.posten && s < 0.55 ? X.rSpaeh : s < (nacht ? 0.34 : 0.06) ? X.rGaehn : s < 0.48 ? X.rTrink : s < 0.62 ? this.kalt ? X.rRiemen : X.rStirn : s < 0.78 ? X.rRiemen : X.rPruef; r.an = an; r.bis = t + HAND[an];
  }
  // Zwei wenden sich einander zu und reden abwechselnd
  schwatz(w, u, r, t) {
    let b = null, bq = null, bd = 1.45; for (const q of w.near(u.x, u.z, 1.45)) { if (q === u || q.pl !== u.pl || !!q.up !== !!u.up) continue; const o = this.M.get(q.id), d = hypot(q.x - u.x, q.z - u.z); if (!o || o.ph !== STEHT || o.mit || o.posten || !o.ruht || d >= bd || d < 0.3) continue; b = o; bq = q; bd = d; } if (!b) return false;
    const n = 2 + floor(4 * wurf(r.id, 100 + ++r.n)), x = bq.x + b.dx - u.x - r.dx, z = bq.z + b.dz - u.z - r.dz; r.mit = b.id; b.mit = r.id; r.rolle = 0; b.rolle = 1; r.cAb = b.cAb = r.ab = b.ab = t; r.cBis = b.cBis = r.bis = b.bis = t + n * WORT; r.zy = atan2(x, z) + (wurf(r.id, 7) - 0.5) * 0.4; b.zy = atan2(-x, -z) + (wurf(b.id, 7) - 0.5) * 0.4; r.ruht = b.ruht = 0; return true;
  }
  // Auf der Mauer: ein Stück auf und ab gehen, an die Zinne lehnen, stehen und tun, was man so tut, sich am Feuerkorb wärmen. Jedes dauert eine Weile
  wache(w, u, r, t, gleich) {
    const k = ++r.n, q = wurf(r.id, 100 + k), dauer = 260 + 300 * wurf(r.id, 300 + k), M = this.stage.walls, i = w.idx(u.x, u.z), mauer = w.wk[i] === 3 && !w.occ[i] && M && aufMauer(M, u.x, u.z, P); r.fern = t + dauer; r.fuss = -1; r.vx = r.vz = 0;
    const f = this.amFeuer(u, 2.2); if (f && q < (this.kalt ? 0.75 : 0.25)) { const x = f[0] - u.x, z = f[2] - u.z, d = hypot(x, z) || 1, s = max(0.04 - LAGER.weit, min(LAGER.weit - 0.04, d - f[3])); if (this.luft(w, u, u.x + x / d * s, u.z + z / d * s) > 0.48) { this.hin(r, t, x / d * s, z / d * s, atan2(x, z), STEHT, gleich); r.fuss = d - s - f[3]; return; } }
    if (mauer) {
      const px = P[0], pz = P[1], nx = P[2], nz = P[3], aus = atan2(nx, nz), quer = abs(nx) > abs(nz) ? 1 : 0; const nah = this.luft(w, u, u.x, u.z);
      if (max(abs(nx), abs(nz)) > 0.93) {
        // Mitte der Zinne liegt auf der Kachelgrenze, der Nachbar muss dieselbe Mauer sein
        const c = quer ? u.z : u.x, g = round(c), j = quer ? w.idx(u.x, g + (g > c ? 0.5 : -0.5)) : w.idx(g + (g > c ? 0.5 : -0.5), u.z), a = g + (g > c ? -0.03 : 0.03), ruecken = q > 0.62 && !/^(archer|ranger|xbowman|maceman)$/.test(u.kind);
        if (q > 0.30 && q < 0.86 && nah > 0.55 && w.wk[j] === 3 && !w.occ[j] && aufMauer(M, quer ? u.x : a, quer ? a : u.z, P)) { // Ort der Körpermitte: so weit vor der Innenseite der Brustwehr (0,30 vor der Mauermitte), wie die Haltung Platz braucht
          const o = P[2] * ((quer ? u.x : a) - floor(quer ? u.x : a) - 0.5) + P[3] * ((quer ? a : u.z) - floor(quer ? a : u.z) - 0.5), v = 0.30 - (ruecken ? LEHN.rRueck : LEHN.rLehn) - max(-0.4, min(0.17, o)), x = P[0] + P[2] * v - px, z = P[1] + P[3] * v - pz; if (hypot(x, z) < LAGER.weit && !this.zuNah(px + x, u.y, pz + z, 0.62) && this.luft(w, u, u.x + x, u.z + z) > 0.5) { this.hin(r, t, x, z, ruecken ? aus + PI : aus - PI / 2, STEHT, gleich); r.lehnt = ruecken ? X.rRueck : X.rLehn; r.fest = 1; r.ax = px + x; r.az = pz + z; return; }
        }
        if (q <= 0.36 && nah > 0.78 && !this.zuNah(px, u.y, pz, 1.1)) { r.ph = GEHT; r.arm = min(0.42, (nah - 0.30) / 2); r.ab = t; r.bis = t + dauer; r.lehnt = r.fest = 0; r.vx = nz; r.vz = -nx; r.sy = aus; r.rolle = wurf(r.id, 500 + k) < 0.5 ? 1 : -1; return; }
      }
      const g = this.zuNah(px, u.y, pz, 0.66); let x = 0, z = 0; if (g) { const a = (px - g[0]) * nz - (pz - g[2]) * nx, l = min(LAGER.weit - 0.04, 0.66 - abs(a)) * (a < 0 ? -1 : 1); x = nz * l; z = -nx * l; } // nicht im Feuerkorb stehen
      this.hin(r, t, x, z, aus + (wurf(r.id, 400 + k) - 0.5) * 0.7, STEHT, gleich); return;
    }
    this.hin(r, t, 0, 0, u.yaw + (wurf(r.id, 400 + k) - 0.5) * 1.0, STEHT, gleich);
  }
  hin(r, t, x, z, yaw, ph, gleich) { const war = r.ph; r.zx = x; r.zz = z; r.zy = yaw; r.lehnt = r.fest = 0; if (gleich) { r.dx = x; r.dz = z; r.yaw = yaw; } if (war === STEHT || gleich) { r.ph = STEHT; this.grund(r, t); } else { r.ph = AB; r.an = X.rAb; r.ab = t; r.bis = t + ZEIT.ab; } }

  // ---------- wecken ----------
  // Einer sieht den Feind, sein ganzes Fähnlein steht auf: jeder einen Augenblick nach dem anderen
  alarm(w, u, r, t) { const V = u.vb ? verband(w, u.vb) : null; r.warnt = t; this.weck(r, t); if (V) for (let i = 0; i < V.ids.length; i++) { const o = this.M.get(V.ids[i]); if (o && o.ph !== WACH && o.ph !== HOCH && !o.ruf) { o.warnt = t; o.ruf = t + 2.5 * wurf(o.id, 8); } } }
  weck(r, T) {
    r.ruf = 0; if (r.ph === WACH || r.ph === HOCH) return; if (r.mit) { const o = this.M.get(r.mit); if (o) { o.mit = 0; if (o.ph === STEHT) { o.bis = min(o.bis, T); o.ruht = 0; } } r.mit = 0; }
    const tief = r.ph === UNTEN ? 1 : r.ph === SETZT ? min(1, (T - r.ab) / (r.bis - r.ab)) : r.ph === ERHEBT ? max(0, 1 - (T - r.ab) / (r.bis - r.ab)) : 0; r.lehnt = r.fest = 0; if (tief > 0.12) { r.ph = HOCH; r.von = tief; r.an = r.tief === 1 ? X.rSetz : X.rKnie; r.ab = T; r.bis = T + LAGER.auf * tief; } else r.ph = WACH;
  }

  // ---------- zeigen: je Bild ----------
  // Wer oben steht, dessen Ort führt sturm-leiter.js (Gedränge, geschwungene Mauer): Dort beginnt der Versatz, und dorthin kommt das Ergebnis zurück
  stelle(u, m) {
    const r = this.M.get(u.id); if (!r) return; const L = this.stage.figs?.lagen?.get(u.id); if (L === undefined) { this.zeig(u, m, r, false, false); return; } const oben = L.art === 'oben'; if (oben) { m.x = L.x; m.y = L.y; m.z = L.z; if (r.ph === WACH) m.yaw = L.yaw; }
    this.zeig(u, m, r, !oben, L.anim >= 0); if (oben) { L.x = m.x; L.z = m.z; L.yaw = m.yaw; }
  }
  // fremd = die Belagerung führt ihn ganz, anders = sie zeigt gerade ihre eigene Bewegung
  zeig(u, m, r, fremd, anders) {
    const T = this.T, dt = T - r.T >= 0 && T - r.T < 8 ? (T - r.T) / 10 : -1; r.T = T; if (r.zeigt) { m.dienst = null; r.zeigt = false; }
    if (r.ph === WACH && r.dx === 0 && r.dz === 0) return; if (u.crew || m.turm || m.li || fremd) { r.ph = WACH; r.dx = r.dz = 0; return; }
    if (dt < 0) { if (r.ph === HOCH) r.ph = WACH; if (r.ph === WACH) { r.dx = r.dz = 0; return; } r.dx = r.zx; r.dz = r.zz; r.yaw = r.zy; } // eben erst ins Bild gekommen
    // Die Simulation hat etwas vor oder die Bühne zeigt schon anderes: auf der Stelle wach
    if (r.ruf && T >= r.ruf) this.weck(r, r.ruf); if (r.ph !== WACH) { const los = u.anim !== 'idle'; if (r.ph !== HOCH && (los || u.o || u.tg || u.aim || u.path && u.at > r.seit)) this.weck(r, T); if (r.ph === HOCH && (T >= r.bis || los && u.anim !== 'walk' && u.anim !== 'run' && u.anim !== 'guard')) r.ph = WACH; }
    const d = r.d; let an = -1, t = 0;
    if (r.ph === WACH || r.ph === HOCH) {
      if (r.ph === HOCH) { const q = max(0, r.von * (1 - (T - r.ab) / (r.bis - r.ab || 1))); an = r.an; t = q * (r.an === X.rSetz ? ZEIT.setz : ZEIT.knie) / 10; r.dx -= m.x - r.lx; r.dz -= m.z - r.lz; const l = hypot(r.dx, r.dz); if (l > LAGER.weit) { r.dx *= LAGER.weit / l; r.dz *= LAGER.weit / l; } } // bis er steht, bleibt er, wo er saß. Die Rechnung geht höchstens WEIT voraus
      else { const l = hypot(r.dx, r.dz), k = l > 1e-3 ? max(0, 1 - LAGER.holt * dt / l) : 0; r.dx *= k; r.dz *= k; }
      r.lx = m.x; r.lz = m.z; this.setz(m, r, u); if (r.ph === HOCH) { m.yaw = r.yaw; } if (an < 0) return; d.anim = an; d.t = t; m.dienst = d; r.zeigt = true; return;
    }
    r.lx = m.x; r.lz = m.z; if (r.fest) { r.zx = r.ax - m.x; r.zz = r.az - m.z; const l = hypot(r.zx, r.zz); if (l > LAGER.weit) { r.zx *= LAGER.weit / l; r.zz *= LAGER.weit / l; } } if (m.an !== 'idle' || anders) { this.setz(m, r, u); return; } // die Bühne zeigt gerade anderes (Jubel, ein Schritt im Gedränge)
    if (r.ph === GEHT) { // hin, schauen, zurück, schauen
      const p = (T - r.ab) / 10 / 9, k = floor(p), f = (p - k) * 9, s = (k & 1 ? -1 : 1) * r.rolle, g = min(1, f / 1.5), x = r.arm * (k === 0 ? s * glatt(g) : s * (2 * glatt(g) - 1)); r.zx = r.vx * x; r.zz = r.vz * x; r.dx = r.zx; r.dz = r.zz; const geht = f > 0.08 && f < 1.42; r.zy = f < 1.5 ? atan2(r.vx * s, r.vz * s) : r.sy + 0.75 * sin((f - 1.5) * 0.84) * s; this.dt = dt; this.wende(r, geht ? 7 : 2.4); this.setz(m, r, u); m.yaw = r.yaw; if (geht) { d.anim = ANIM.walk; d.t = f; m.dienst = d; r.zeigt = true; } return;
    }
    if (T >= r.bis && r.ph !== STEHT && r.ph !== UNTEN) this.fertig(r, T); const hold = T >= r.bis; if (r.ph === AB || r.ph === SETZT || r.ph === ERHEBT) { const l = r.bis - r.ab, q = (T - r.ab) / l; an = r.an; t = (r.ph === ERHEBT ? 1 - q : q) * l / 10; }
    else { t = (T - r.ab) / 10; if (r.mit && T < r.cBis) { const k = floor((T - r.cAb) / WORT); an = k + r.rolle & 1 ? X.rHorch : X.rRede; t = (T - r.cAb - k * WORT) / 10; } else if (r.ph === STEHT && r.lehnt && r.ruht && hypot(r.zx - r.dx, r.zz - r.dz) < 0.02) an = r.lehnt; else an = r.an; if (hold && HAND[an] && t * 10 > HAND[an]) an = r.ph === UNTEN ? X.rSi : X.rSt; }
    // Platz und Blick: Beim Absetzen treten die Füße ohnehin um, dabei rückt er an seinen Platz
    const l = hypot(r.zx - r.dx, r.zz - r.dz); if (l > 1e-4 && dt > 0) { const s = min(l, (r.ph === AB ? 0.34 : 0.26) * dt); r.dx += (r.zx - r.dx) / l * s; r.dz += (r.zz - r.dz) / l * s; } if (r.up && l > 0.06 && r.ph === STEHT) { an = ANIM.walk; t = T / 10; }
    this.dt = dt; this.wende(r, r.ph === UNTEN ? 0.5 : 1.9); this.setz(m, r, u); m.yaw = r.yaw; d.anim = an; d.t = max(0, t); m.dienst = d; r.zeigt = true;
  }
  wende(r, v) { const dt = this.dt; if (dt <= 0 || r.zy === r.yaw) return; const q = dreh(r.zy - r.yaw); if (abs(q) < 0.002) { r.yaw = r.zy; return; } const s = v * dt; r.yaw = dreh(r.yaw + max(-s, min(s, q * min(1, dt * 6)))); }
  setz(m, r, u) { m.x += r.dx; m.z += r.dz; m.rx = m.rz = m.ry = 0; m.schwung = 0; if (u.up || r.dx === 0 && r.dz === 0) return; if (r.hx !== r.dx || r.hz !== r.dz) { r.hx = r.dx; r.hz = r.dz; r.hy = this.w.hAt(m.x, m.z) - this.w.hAt(m.x - r.dx, m.z - r.dz); } m.y += r.hy; } // steht er still, bleibt auch die Höhe
}
