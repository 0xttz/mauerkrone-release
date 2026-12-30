// Abschrift der Welt für eine Zwischenszene: eine Wegwerfkopie, in der die Burg weiterlebt und Darsteller auftreten, während die Partie steht. Rein, ohne DOM, in Node prüfbar.
// Die echte Welt wird nur gelesen (world.save()), nichts von hier geht zurück. Darum darf eine Szene alles: Figuren hinstellen, Tore öffnen, es schneien lassen.
//   const a = new Abschrift(world, szene, me, { oben });   a.k = die Kopie, a.leute[name] = Figur oder Gruppe, a.buehne = der Platz der Szene
//   a.tu(name, tat);  a.takt() → Ereignisse dieses Takts (fx, proj, die, sfx);  a.wo(name, sek) → Punkte, an denen die Leute in sek Sekunden stehen
//   a.richte(bild, sekunden) frames a shot and returns sight lines plus actor paths. a.zone keeps extras away.
// In der Kopie herrscht Frieden: niemand greift an, kein Drehbuch, keine Ereignisse, kein Kalender. Es geschieht nur, was die Szene sagt.
import { World } from '../sim/world.js';
import { cookingFires } from '../sim/preussen-hunger.js';
import { run, ok } from '../sim/mission.js';
import { setAnim } from '../sim/move.js';
import { anker, blick, linie, platz, verdeckt, weg, sanft, lerp, lesezeit, TIERE, MENSCH } from './kameramann.js';
const { hypot, max, min, sin, cos, atan2, abs, PI, floor } = Math, RUHE = { events: false, raids: false, crime: false, illness: false, audienz: false }, NIE = new Set(['win', 'lose', 'goal', 'say', 'cam', 'szene', 'frage', 'besuch', 'mittel', 'wave', 'event']), KLANG = 22, UNTEN = new Set(['ill', 'pray', 'sit', 'sleep']), schritt = u => (TIERE.has(u.kind) ? 0.4 : u.kind === 'child' ? 0.5 : 0.64); // KLANG limits sound range. UNTEN lists poses that should stand up before walking.

// Keep asset preloading and casting in the scene copy in sync.
export const rulerModel = (role, player) => role.wer === 'herr' && player?.sex === 'f' ? 'lady' : null;

export class Abschrift {
  constructor(w, szene, me = 0, { oben } = {}) {
    this.Q = szene; this.me = me; this.oben = oben; this.leute = {}; this.plan = []; this.zone = null; const k = this.k = World.load(w.save()); this.ab = k.t;
    // The scene copy keeps the kitchen fires going while the siege calendar is paused.
    if (k.flags.pr === 'hunger') this.kitchens = cookingFires(k);
    // The chapel cast replaces its ordinary counterparts only on this disposable stage.
    if (k.flags.pr === 'glocke' && k.flags.g) {
      if (szene.leute?.brother) k.flags.g.stagedBrother = true;
      if (szene.leute?.wounded) k.flags.g.stagedWounded = true;
    }
    // The procession has its own actors and choreography in the cutscene.
    if (k.flags.ton?.ein && szene.leute?.brothers) k.flags.ton.ein = 0;
    // Bartenstein's hearths go cold on tick five, but the opening runs before tick one.
    if (k.flags.pr === 'glocke' && szene.platz === 'auftakt') {
      for (const b of k.blds) if (b.pl === me && b.t === 'house') b.on = 0;
    }
    this.M = k.mission; const heute = k.time(); k.time = () => heute; // der Kalender steht: Auch wer lange über einer Frage sitzt, sieht keinen Schnee schmelzen
    k.ai = null; k.over = null; k.mission = { noauto: true, goals: [], trig: [], fail: [] }; k.opt = { ...k.opt, ...RUHE }; if (k.flags.pr) k.flags.pr = ''; if (k.flags.fragen) k.flags.fragen = []; k.foe = () => false; k.shots.length = 0; for (const u of k.units) if (u.mil) u.tg = 0;
    if (szene.licht?.stunde !== undefined) k.opt.hour = szene.licht.stunde; if (szene.wetter) k.flags.wx = { ...szene.wetter, lock: 1 }; this.schnee = szene.wetter?.k === 'snow'; // im Schnee hinterlässt jeder Spuren
    // On snow, the upper torch otherwise lights the whole roof behind the party.
    const keep = k.bld(k.pl[me]?.keep);
    if (keep && szene.licht?.upperTorchScale !== undefined) keep.upperTorchScale = szene.licht.upperTorchScale;
    for (const a of szene.taten || []) this.tat(a); for (const u of k.units) if (u.u === 'guest' && !Object.values(szene.leute || {}).some(D => D.wer === 'guest')) u.under = 1; // wer gerade in der Audienz wartet, tritt hier als Darsteller auf und steht nicht zweimal da
    if (szene.bilder.some(B => B.blick === 'feuer')) this.wachfeuer(); for (const n in szene.leute || {}) this.hol(n, szene.leute[n]); k.ev.length = 0;
  }
  // Verstellen Häuser den Blick aufs Feuer im Hof, brennt am Dorfrand ein Feuerkorb der Wache. Nur in der Kopie, und nur dann
  wachfeuer() {
    const k = this.k, B = this.buehne; if (!B.W || B.sicht > 0) return; const [ax, az] = this.stelle([0.4, 5.4]), auge = { x: ax, z: az, y: k.hAt(ax, az) + 1.1 };
    for (let h = -6.5; h > -11; h -= 0.5) for (const r of [0.2, -0.8, 1.2, -1.8, 2.2]) { const [x, z] = this.stelle([r, h]), X = floor(x) + 0.5, Z = floor(z) + 0.5, Y = k.hAt(X, Z); if (!platz(k, X, Z) || verdeckt(k, auge, { x: X, y: Y + 0.9, z: Z }, this.oben)) continue; const b = k.place('brazier', this.me, floor(x), floor(z), 0, { free: true, done: true }); if (b) { this.feuer = { x: X, z: Z, y: Y, vorn: B.vorn, r: 1, korb: 1 }; return; } }
  }
  ort(o) { return anker(this.k, o, this); }
  // Der Platz der Szene. Ortsangaben der Darsteller zählen ab hier: [rechts, hinten], gesehen von jemandem, der im Dorf steht und die Straße hinausblickt
  get buehne() { return this._b ||= this.ort(this.Q.buehne || this.Q.bilder[0].ort) || this.ort('burg') || { x: this.k.N / 2, z: this.k.N / 2, y: 0, vorn: 0 }; }
  stelle([r, h]) { const B = this.rahmen || this.buehne, s = sin(B.vorn), c = cos(B.vorn); return [B.x + s * h - c * r, B.z + c * h + s * r]; }
  // Steht dort schon etwas, rückt man auf den nächsten freien Fleck
  frei(x, z, u) { const k = this.k, eng = (a, b) => Object.values(this.leute).flat().some(q => q && q !== u && !q.under && hypot(q.x - a, q.z - b) < 0.42); if (platz(k, x, z) && !eng(x, z)) return [x, z]; for (let r = 0.4; r < 6; r += 0.4) for (let i = 0; i < 12; i++) { const a = i * PI / 6 + r, X = x + sin(a) * r, Z = z + cos(a) * r; if (platz(k, X, Z) && !eng(X, Z)) return [X, Z]; } return [x, z]; }

  // Bedingung in der Sprache der Missionsziele, geprüft gegen den Stand der Mission, wie er beim Abschreiben war
  wahr(c) { const k = this.k, L = k.mission; k.mission = this.M; try { return ok(k, c); } finally { k.mission = L; } }
  // Taten in der Sprache der Missionen (js/sim/mission.js), nur in der Kopie
  tat(a) { if (!NIE.has(a.a)) run(this.k, a); }

  // ---------- Darsteller ----------
  // Create with kind or kinds, n, sd (appearance), ort (lateral and depth offsets), bei (origin), haltung, gang, traegt, dreh.
  // Geborgt aus der eigenen Burg: { wer: 'volk' | 'heer' | 'herr' | 'guest' | Truppe, n, nah, ort }. versteckt: 1 = erst da, wenn ihn ein Bild mit 'stell' hinstellt
  hol(n, D) {
    const k = this.k, viele = !!D.kinds || (D.n || 1) > 1, je = (v, i) => (Array.isArray(v) ? v[i % v.length] : v); let L;
    if (D.wer && D.wer !== 'guest' || D.wer && k.units.some(u => u.u === 'guest')) {
      const A = this.ort(D.nah || 'tor') || this.buehne; L = k.units.filter(u => u.hp > 0 && !u.inside && !u.under && !u.crew && (D.wer === 'guest' ? u.u === 'guest' : u.pl === this.me && (D.wer === 'volk' ? u.u === 'civ' && !u.leave && !u.sick && u.kind !== 'child' : D.wer === 'heer' ? u.mil && u.u !== 'lord' : D.wer === 'herr' ? u.u === 'lord' : u.u === D.wer))).sort((a, b) => hypot(a.x - A.x, a.z - A.z) - hypot(b.x - A.x, b.z - A.z) || a.id - b.id).slice(0, D.n || 1);
      const model = rulerModel(D, k.pl[this.me]);
      if (model) for (const actor of L) actor.kind = model;
    } else { const A = D.bei ? this.ort(D.bei) || this.buehne : this.buehne, m = D.kinds?.length || D.n || 1; L = Array.from({ length: m }, (_, i) => k.addUnit({ u: 'szene', kind: je(D.kinds || D.kind, i), pl: D.pl ?? -1, x: A.x + (i % 3) * 0.9, z: A.z + floor(i / 3) * 0.9, off: 0, of2: 0, ...(D.sd !== undefined ? { sd: je(D.sd, i) } : null) })); }
    L.forEach((u, i) => { Object.assign(u, { u: 'szene', D, nr: i, path: null, job: 0, q: [], mil: 0, vb: 0, vs: -1, /* The squad closes the gap automatically. */ B: null, carry: D.traegt ? je(D.traegt, i) || null : u.kind === 'szene' ? u.carry : null, ruhe: je(D.haltung, i) || 'idle', gang: je(D.gang, i) || 'walk' }); u.anim = u.ruhe; u.at = k.t - 7 * i; }); this.leute[n] = viele ? L : L[0]; if (D.ort) this.stell(n, D.ort); if (D.versteckt) for (const u of L) u.under = 1;
  }
  die(n) { const [a, i] = n.split(':'), L = [this.leute[a]].flat().filter(Boolean); return i === undefined ? L : [L[+i]].filter(Boolean); }
  // Facing the village is 0. Positive angles turn right as seen from the village. p[2] overrides dreh.
  dreh(u, p, i = u.nr) { const d = u.D.dreh; return p?.[2] ?? (Array.isArray(d) ? d[i % d.length] : d) ?? 0.16 * sin(i * 2.7 + 1); }
  // Ohne Weg hinstellen (nur am Schnitt), Blick ins Dorf
  stell(n, orte) { const O = Array.isArray(orte[0]) ? orte : [orte]; this.die(n).forEach((u, i) => { const p = O[O.length > 1 ? min(i, O.length - 1) : 0]; u.eyeTarget = null; u.under = p ? 0 : 1; if (!p) return; u.platz = p; const [x, z] = this.frei(...this.stelle(p), u); u.x = u.ox = x; u.z = u.oz = z; u.y = u.oy = this.k.hAt(x, z); u.up = 0; u.B = null; u.yaw = (this.rahmen || this.buehne).vorn + PI + this.dreh(u, p); setAnim(this.k, u, u.ruhe); }); }

  // ---------- Taten der Darsteller ----------
  // ['geh', destination, seconds, origin, width, depth] uses width 1 to keep the end formation's lane spacing.
  //    Increase depth to stagger arrivals beyond the end of the shot.
  // ['tu', bewegung] · ['ruhe'] zurück in die eigene Haltung · ['schau', ort] · ['stell', [rechts, hinten, dreh?] oder Liste] · ['traegt', ware] · ['weg'] · ['spur', wohin, sek] nur die Fußspuren dorthin, nach sek Sekunden zugeschneit · ['tor', 'auf' | 'zu' | 'von selbst'] (Figur beliebig)
  // Steht vorn eine Zahl, geschieht es erst nach so vielen Sekunden: [1.5, 'tu', 'talk']
  tu(n, [was, ...a]) {
    const k = this.k; if (typeof was === 'number') { this.plan.push({ t: k.t + was * 10, n, tat: a }); return; }
    if (was === 'tor') { const T = this.ort('tor'), b = T && k.blds.filter(b => b.gate && b.pl === this.me).sort((p, q) => hypot(p.cx - T.x, p.cz - T.z) - hypot(q.cx - T.x, q.cz - T.z))[0]; if (b) b.gate.m = { auf: 1, zu: 2 }[a[0]] ?? 0; return; }
    if (was === 'stell') return this.stell(n, a[0]); if (was === 'geh') return this.geh(n, ...a); if (was === 'spur') { this.geh(n, a[0]); for (const u of this.die(n)) if (u.B) { for (let s = 0.2; s < min(u.B.L, 12); s += schritt(u)) this.tritt(u, ...this.auf(u.B, s), a[1], 0.8); u.B = null; } return; }
    if (was === 'schau') {
      const point = this.ort(a[0]);
      // Match the camera's visible group index. Never lock eyes with a crowd.
      const [name, index] = point && a[0][0] === '@' ? a[0].slice(1).split(':') : [];
      const cast = name ? this.die(name).filter(u => !u.under) : [];
      const target = index !== undefined ? cast[+index] || cast[0] : cast.length === 1 && cast[0];
      for (const actor of this.die(n)) {
        actor.eyeTarget = target && target !== actor && !TIERE.has(target.kind) ? target.id : null;
        if (point) actor.yaw = atan2(point.x - actor.x, point.z - actor.z);
      }
      return;
    }
    this.die(n).forEach((u, i) => { if (was === 'tu') { u.B = null; setAnim(k, u, a[0]); u.at = k.t - i * 3; } else if (was === 'ruhe') { if (u.B?.ziel) { [u.x, u.z] = u.B.ziel; u.ox = u.x; u.oz = u.z; u.y = u.oy = k.hAt(u.x, u.z); u.yaw = u.B.blick; } u.B = null; /* noch unterwegs: am Schnitt ist er angekommen */ setAnim(k, u, u.ruhe); u.at = k.t - 7 * i; } else if (was === 'traegt') u.carry = a[0] || null; else if (was === 'weg') { u.eyeTarget = null; u.under = 1; } });
  }
  // Gemeinsam gehen: Alle folgen derselben Straße, jeder auf seiner Spur und in seinem Abstand. So bleibt der Zug ein Zug und niemand läuft durch einen anderen
  geh(n, nach, sek = 0, von = null, breite = 1, tief = 1) {
    const k = this.k, L = this.die(n); if (!L.length) return; const B = this.buehne, heim = nach === this.Q.buehne || nach === this.Q.bilder[0].ort, Z = heim ? B : this.ort(nach); if (!Z) return;
    const A = von ? this.ort(von) : { x: L.reduce((s, u) => s + u.x, 0) / L.length, z: L.reduce((s, u) => s + u.z, 0) / L.length }; if (!A) return; const S = B.W, reihe = L.map(u => (u.platz || [0, 0])[1]), lo = min(...reihe), hi = max(...reihe), hinaus = /^kartentor/.test(nach); let W; // No path search on the road itself.
    if (S && von && /^kartentor/.test(von) && heim) W = linie(S.P.slice(floor(B.s * 2)).reverse(), 0); else if (S && !von && hinaus) W = linie(S.P.slice(max(0, floor((B.s + lo) * 2))), 0); else if (S && !von && /^(burg|tor|feuer|herr)$/.test(nach)) W = linie(S.P.slice(0, floor((B.s + hi) * 2) + 1).reverse(), 0); else W = weg(k, A, Z, this.me); if (!W || W.L < 1) return;
    L.forEach((u, i) => {
      const v = (u.D.tempo || 1.7) * (0.97 + 0.06 * ((i * 7 + 3) % 5) / 4), O = (heim && u.D.ort && (Array.isArray(u.D.ort[0]) ? u.D.ort[u.nr] : u.D.ort)) || u.platz || [(i % 3 - 1) * 1.1, floor(i / 3) * 1.1], [seit, hinten] = O, P = [], ziel = heim ? this.frei(...this.stelle(O), u) : null;
      const quer = (hinaus ? seit : -seit) * breite, len = heim ? W.L - max(0, hinten) : W.L, start = heim ? max(0, len - v * sek + 0.5 * ((i * 5) % 7) / 7 - (tief - 1) * max(0, hinten)) : S ? (hinaus ? hinten - lo : hi - hinten) : 0; let eng = 1; // Inbound lanes are mirrored. The party starts together and keeps its spacing.
      for (let s = start; s <= len + 1e-6; s += 0.5) { const [x, z] = W.bei(s), d = W.dir(s), rx = -cos(d), rz = sin(d); let f = 1; while (f > 0 && !platz(k, x + rx * quer * f, z + rz * quer * f, 0.3)) f -= 0.34; eng = lerp(eng, max(0, f), 0.4); P.push([x + rx * quer * eng, z + rz * quer * eng]); } if (P.length < 2) return;
      if (ziel) { const [ex, ez] = P[P.length - 1], m = min(P.length, 9); for (let j = 1; j <= m; j++) { const f = 1 - sanft((j - 1) / m), p = P[P.length - j]; p[0] += (ziel[0] - ex) * f; p[1] += (ziel[1] - ez) * f; } } // die letzten Schritte auf den eigenen Platz
      if (!von) { const dx = u.x - P[0][0], dz = u.z - P[0][1], m = min(P.length, 9); for (let j = 0; j < m; j++) { const f = 1 - sanft(j / m); P[j][0] += dx * f; P[j][1] += dz * f; } } // und die ersten von dort weg
      u.eyeTarget = null;
      const l = [0]; for (let j = 1; j < P.length; j++) l.push(l[j - 1] + hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1])); u.B = { P, l, L: l[l.length - 1], v, s: 0, ab: k.t + (von ? 0 : 1 + (i * 5) % 7), ziel, blick: heim ? B.vorn + PI + this.dreh(u, O) : null }; if (von) { const [x, z, y] = this.auf(u.B, 0); u.x = u.ox = x; u.z = u.oz = z; u.y = u.oy = k.hAt(x, z); u.up = 0; u.yaw = y; }
      setAnim(k, u, von || u.B.ab <= k.t ? u.gang : UNTEN.has(u.anim) && !TIERE.has(u.kind) ? 'idle' : u.anim); if (von) u.at = k.t - 40; // Crouching actors stand before moving to avoid clipping into the ground.
    });
  }
  auf(B, s) { const { P, l } = B; let i = 1; while (i < l.length - 1 && l[i] < s) i++; const d = l[i] - l[i - 1] || 1, t = min(1, max(0, (s - l[i - 1]) / d)), a = P[i - 1], b = P[i]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), atan2(b[0] - a[0], b[1] - a[1])]; }
  tritt(u, x, z, yaw, life = 36, a = 0.5) { if (this.schnee) this.k.ev.push({ k: 'fx', id: 'footprints', x, z, yaw, r: TIERE.has(u.kind) ? 0.17 : u.kind === 'child' ? 0.23 : 0.3, life, a }); }
  // Wo stehen die Leute in sek Sekunden? Damit Kamera und Sicht schon vor der Fahrt stimmen
  wo(n, sek = 0) { const k = this.k; return this.die(n).filter(u => !u.under).map(u => { let x = u.x, z = u.z; if (u.B) [x, z] = this.auf(u.B, min(u.B.L, u.B.s + max(0, sek - (u.B.ab - k.t) / 10) * u.B.v)); const t = TIERE.has(u.kind); return { x, z, y: k.hAt(x, z) + (t ? 0.35 : u.kind === 'child' ? 0.5 : 0.8), tier: t, u }; }); }

  // ---------- Ein Bild einrichten ----------
  // Erst tun alle, was das Bild verlangt, dann weiß man, wohin sie gehen, danach sucht der Kameramann seine Stelle, zuletzt geht aus dem Bild, wer im Weg steht.
  // achse: 1 dreht es um: Erst steht die Kamera frei vor ihrem Ziel, dann stellen sich die Leute um die Linie dorthin. So hat ein Bild über Schultern hinweg in jeder Burg denselben Aufbau
  richte(B, sek) {
    const flags = this.k.flags;
    if (flags.g) {
      if (B.litter && flags.buch?.['kap2.verwundete'] === 'getragen') flags.g.litterStart = this.k.t;
      else delete flags.g.litterStart;
    }
    const o = { me: this.me, leute: this.leute, oben: this.oben, feuer: this.feuer }, F = B.achse ? blick(this.k, B, { ...o, leute: {} }) : null; this.rahmen = null; if (F?.B0) { const P = F.pose(0), v = atan2(P.x - F.B0.x, P.z - F.B0.z), d = hypot(P.x - F.A0.x, P.z - F.A0.z); this.rahmen = { x: P.x - sin(v) * d, z: P.z - cos(v) * d, vorn: v }; }
    for (const [n, T] of Object.entries(B.tu || {})) for (const t of Array.isArray(T[0]) ? T : [T]) this.tu(n, t); for (const a of B.taten || []) this.tat(a);
    const alle = Object.keys(this.leute), bis = B.bis ?? 1, orte = (namen, u) => namen.flatMap(n => this.wo(n, sek * u)), wer = B.sieht || (B.ort[0] === '@' ? [B.ort.slice(1)] : alle), da = orte(wer, 0).length > 0, E = blick(this.k, F?.B0 ? { ...B, fest: F.V } : B, { ...o, ziele: da ? u => orte(wer, u * bis) : null, alle: u => orte(alle, u) });
    const strahl = [0, 0.5, 1].flatMap(u => { const P = E.pose(u); return [...(da ? orte(wer, u * bis) : [{ ...E.A0, y: E.A0.y + 0.8 }]), ...(E.B0 && !/^kartentor/.test(B.blick) ? [{ ...E.B0, y: E.B0.y + 1 }] : [])].map(Z => [P, Z]); }); this.raeume(strahl); this.linse = (B.art || 'steh') === 'auge' ? { E, ab: this.k.t, n: max(1, sek * 10) } : null; return { ...E, strahl, stehen: Array.from({ length: 11 }, (_, i) => orte(alle, i / 10)).flat() };
  }

  // Wer zwischen Kamera und Ziel steht oder ihr zu nahe kommt, ist im nächsten Bild nicht mehr da. Nur am Schnitt: Niemand sieht ihn gehen. L: [[Auge, Ziel]…]
  raeume(L, breite = 0.7) {
    const D = new Set(Object.values(this.leute).flat()), B = this.buehne, sv = sin(B.vorn), cv = cos(B.vorn), draussen = u => { if (!B.W || !this.zone) return false; const x = u.x - B.x, z = u.z - B.z, h = x * sv + z * cv; return h > -2 && h < 45 && abs(z * sv - x * cv) < 5 + h * 0.5; }; let n = 0; for (const u of this.k.units) { // draussen: Auf der Straße kommt nur, wer zur Szene gehört
      if (D.has(u) || u.under || (this.zone && (hypot(u.x - this.zone.x, u.z - this.zone.z) < this.zone.r || draussen(u)))) { if (!D.has(u) && !u.under) { this.verstecke(u); n++; } continue; }
      for (const [a, z] of L) { const dx = z.x - a.x, dz = z.z - a.z, t = ((u.x - a.x) * dx + (u.z - a.z) * dz) / (dx * dx + dz * dz || 1); if (hypot(u.x - a.x, u.z - a.z) < 4 || (t > -0.05 && t < 0.94 && hypot(a.x + dx * t - u.x, a.z + dz * t - u.z) < breite && a.y + (z.y - a.y) * t < u.y + 1.2)) { this.verstecke(u); n++; break; } }
    } return n;
  }

  // Aus dem Bild nehmen. Bei Bewaffneten heißt under „im Stollen“, sie warten deshalb in der fernsten Ecke der Karte
  verstecke(u) { if (!u.mil) { u.under = 1; return; } const k = this.k, B = this.buehne, x = B.x > k.N / 2 ? 3.5 : k.N - 3.5, z = B.z > k.N / 2 ? 3.5 : k.N - 3.5; Object.assign(u, { x, z, ox: x, oz: z, hx: x, hz: z, up: 0, path: null, o: null, tg: 0, vb: 0, vs: -1 }); u.y = u.oy = k.hAt(x, z); }

  // ---------- Zeit ----------
  takt() {
    const k = this.k, D = this.dabei ||= new Set(); D.clear(); for (const n in this.leute) for (const u of [this.leute[n]].flat()) if (u) D.add(u); k.tick();
    if (this.kitchens) for (const b of this.kitchens) b.act = k.t;
    if (this.plan.length) { const L = this.plan; this.plan = []; for (const p of L) if (k.t >= p.t) this.tu(p.n, p.tat); else this.plan.push(p); }
    for (const u of D) { const B = u.B; if (!B || k.t < B.ab) continue; const rest = B.L - B.s; B.s = min(B.L, B.s + B.v / 10 * (B.blick !== null && rest < 0.7 ? 0.55 : 1)); const [x, z, y] = this.auf(B, B.s); u.x = x; u.z = z; u.y = k.hAt(x, z); if (B.s - (B.t0 ?? -9) > schritt(u)) { B.t0 = B.s; this.tritt(u, x, z, y); } if (B.s < B.L - 1e-6) { u.yaw = y; setAnim(k, u, u.gang); } else { if (B.blick !== null) u.yaw = B.blick; u.B = null; setAnim(k, u, u.ruhe === 'sit' && !TIERE.has(u.kind) ? 'idle' : u.ruhe); /* Seated people need a stool, which is not present on the road. */ if (B.weg) u.under = 1; } }
    const Z = this.zone, O = this.linse, P = O?.E.pose(min(1, (k.t - O.ab) / O.n)), hin = (u, x, z, r) => { const d = hypot(u.x - x, u.z - z); return d < r && d < hypot(u.ox - x, u.oz - z) - 1e-4; };
    if (Z || P) for (const u of k.units) if (!D.has(u) && !u.under && !u.inside) { if (Z && hin(u, Z.x, Z.z, Z.r) || P && hin(u, P.x, P.z, MENSCH + 0.2)) { u.x = u.ox; u.z = u.oz; u.y = u.oy; setAnim(k, u, 'idle'); const M = Z || O.E.A0; u.yaw = atan2(M.x - u.x, M.z - u.z); } } // wer vorbeikommt, bleibt stehen und sieht zu, auch bevor er der Kamera vor die Linse läuft
    const L = k.ev, B = this.buehne; k.ev = []; return L.filter(e => e.k === 'fx' || e.k === 'proj' || e.k === 'die' || (e.k === 'sfx' && e.x !== undefined && abs(e.x - B.x) < KLANG && abs(e.z - B.z) < KLANG && !/horn|bell|quest|coin|trade|drum|fanfare/.test(e.id)));
  }
}
// Satz eines Bildes: der erste, dessen Bedingung passt. w = Welt oder Abschrift
const wahr = (w, c) => !c || (w instanceof Abschrift ? w.wahr(c) : ok(w, c));
// Satzbeginn nach dem Schnitt. Auch ohne Stimme bleibt danach die ganze Lesezeit.
export const einsatzVon = B => B.ab ?? 0.3;
export const satzVon = (B, w) => (Array.isArray(B.txt) ? B.txt.find(v => wahr(w, v.wenn))?.txt || '' : B.txt || ''), gilt = (B, w) => wahr(w, B.wenn), dauerVon = (B, s) => max(typeof B.dauer === 'number' ? B.dauer : 4, s ? einsatzVon(B) + lesezeit(s) : 0), folgeVon = F => (Array.isArray(F) ? { bilder: F } : F || null);
// Szene für eine Folge: dieselbe Bühne, dasselbe Licht und dieselben Leute, dazu, was die Folge mitbringt
export const folgeszene = (P, F) => ({ buehne: P.buehne || P.bilder[0].ort, licht: P.licht, wetter: P.wetter, umkreis: P.umkreis, ...F, leute: { ...P.leute, ...F.leute } });
