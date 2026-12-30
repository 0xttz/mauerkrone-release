// Leute in den gezeichneten Bildern: sieben Kopflängen, Haltung aus Gelenken, das Gesicht im Schatten von Gugel, Kappe oder Helm.
//   figur(g, x, y, h, { pose, kleid, kopf, haube, beine, mit, dir })   Füße auf (x, y), h Körperhöhe
//   mensch(), knecht()   kurze Formen für Volk und Kriegsknechte
import { kurve, zug, mix, klar, TAU } from './menu-malen.js';
import { T, form, strich, buendel, schraffur } from './feder.js';

// Gelenke in Hundertsteln der Körperhöhe, Höhe nach oben, Blick nach rechts.
// h Hüfte, s Halsansatz, k Kopfmitte, dann je Seite Knie, Fuß, Ellbogen, Hand. a = abgewandt (hinten), v = vorn
const POSE = {
  stehen: { h: [0, 50], s: [1, 81], k: [4, 92], ka: [5, 27], fa: [8, 2], kv: [-3, 27], fv: [-6, 1], ea: [9, 66], ha: [13, 55], ev: [-4, 64], hv: [4, 53] },
  gehen: { h: [0, 49], s: [3, 80], k: [7, 91], ka: [8, 27], fa: [14, 2], kv: [-4, 26], fv: [-15, 4], ea: [-2, 64], ha: [4, 54], ev: [9, 64], hv: [18, 70] },
  spiess: { h: [0, 50], s: [1, 81], k: [4, 92], ka: [6, 27], fa: [10, 2], kv: [-4, 27], fv: [-8, 1], ea: [8, 66], ha: [6, 53], ev: [8, 64], hv: [17, 72] },
  bogen: { h: [-1, 49], s: [1, 80], k: [5, 91], ka: [8, 27], fa: [14, 2], kv: [-7, 27], fv: [-13, 1], ea: [15, 82], ha: [30, 87], ev: [-16, 86], hv: [6, 86] },
  armbrust: { h: [-1, 49], s: [2, 80], k: [7, 90], ka: [7, 27], fa: [12, 2], kv: [-6, 27], fv: [-11, 1], ea: [12, 70], ha: [21, 80], ev: [-5, 69], hv: [8, 77] },
  schwert: { h: [0, 48], s: [6, 78], k: [11, 89], ka: [13, 28], fa: [17, 2], kv: [-7, 27], fv: [-16, 1], ea: [18, 70], ha: [27, 74], ev: [-10, 87], hv: [-3, 105] },
  steigen: { h: [-3, 52], s: [4, 81], k: [9, 92], ka: [11, 45], fa: [9, 23], kv: [2, 27], fv: [-3, 2], ea: [14, 88], ha: [19, 103], ev: [9, 68], hv: [17, 80] },
  schieben: { h: [-9, 46], s: [9, 72], k: [17, 81], ka: [4, 26], fa: [-6, 2], kv: [-19, 24], fv: [-34, 2], ea: [20, 62], ha: [32, 66], ev: [16, 56], hv: [31, 58] },
  hacken: { h: [-1, 47], s: [4, 76], k: [9, 87], ka: [11, 27], fa: [14, 2], kv: [-8, 26], fv: [-14, 1], ea: [15, 90], ha: [9, 105], ev: [0, 94], hv: [1, 101] },
  knien: { h: [-5, 33], s: [6, 60], k: [12, 70], ka: [13, 30], fa: [12, 2], kv: [-3, 6], fv: [-21, 3], ea: [15, 52], ha: [27, 55], ev: [9, 47], hv: [20, 50] },
  tragen: { h: [0, 49], s: [3, 79], k: [8, 90], ka: [8, 27], fa: [12, 2], kv: [-5, 27], fv: [-11, 3], ea: [9, 63], ha: [20, 59], ev: [4, 61], hv: [18, 57] },
  ziehen: { h: [-9, 43], s: [-13, 71], k: [-9, 82], ka: [5, 25], fa: [15, 2], kv: [-2, 21], fv: [3, 1], ea: [0, 68], ha: [14, 73], ev: [-5, 60], hv: [8, 68] },
  heben: { h: [0, 49], s: [2, 80], k: [5, 91], ka: [7, 27], fa: [11, 2], kv: [-5, 27], fv: [-9, 1], ea: [14, 88], ha: [17, 105], ev: [-7, 90], hv: [0, 107] },
};
const glied = (P, W) => { const A = [], B = []; P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * W[i], ny = (b[0] - a[0]) / l * W[i]; A.push([p[0] + nx, p[1] + ny]); B.push([p[0] - nx, p[1] - ny]); }); return kurve([...A, ...B.reverse()], 3, true); };

export function figur(g, x, y, h, { pose = 'stehen', kleid = T.krapp, kopf = 'gugel', haube = '#6b5a42', beine = '#6e5f48', mit, dir = 1, k = 0.85, lang = 0 } = {}) {
  const J = POSE[pose] || POSE.stehen, p = n => [J[n][0], -J[n][1]], w = k * 100 / h, dk = f => mix(f, '#3a2a1c', 0.3), E = T.eisen, HZ = '#825027', HAUT = '#d1996c'; g.save(); g.translate(x, y); g.scale(dir * h / 100, h / 100);
  const weiss = '#fff3d4', geruestet = kopf === 'eisenhut' || kopf === 'becken';
  const licht = f => mix(f, weiss, .53);
  function bein(K, f, F) {
    const a = p(K), b = p(F), H = p('h');
    form(g, glied([[H[0], H[1] - 2], a, [b[0] - 1, b[1] - 3]], [6, 4.2, 2.4]), f, w * .78);
    strich(g, [[a[0] + 1.8, a[1] - 3], [a[0] + 2.5, a[1]], [b[0], b[1] - 4]], 1.26, licht(f));
    form(g, [[b[0] - 3.9, b[1] - 6], [b[0] + 1.3, b[1] - 6], [b[0] + 2.6, b[1] - 3], [b[0] + 10, b[1] - .5], [b[0] + 9.2, b[1] + 1.1], [b[0] - 3.7, b[1] + 1.1]], '#64391e', w * .73);
    strich(g, [[b[0] + .7, b[1] - 2.5], [b[0] + 8.5, b[1]]], .91, '#d6904a');
  }
  function arm(e, d, f) {
    const s = p('s'), a = p(e), b = p(d), A = [s[0], s[1] + 4];
    const mantel = glied([A, a, b], [5.4, 4, 2.6]);
    form(g, mantel, f, w * .82);
    g.save(); zug(g, mantel, true); g.clip();
    strich(g, kurve([[A[0] + .5, A[1] - 3.3], [a[0] - 1, a[1] - 2.2], [b[0], b[1] - .5]], 3), 1.52, licht(f));
    for (let i = -1; i < 2; i++) strich(g, [[a[0] - 2, a[1] + 2 * i], [a[0] + 2, a[1] + 2 * i + 2]], .7, dk(f));
    g.restore();
    g.save(); g.translate(...b); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
    strich(g, [[-3.6, -2.7], [-3.6, 2.7]], w * 1.4, geruestet ? T.ocker : licht(f), 4, false);
    form(g, [[-2.6, -1.6], [0, -3.4], [2.4, -2.8], [3.3, -.9], [2.5, 2.7], [-1.6, 2.6]], geruestet ? '#a67447' : HAUT, w * .56);
    strich(g, [[-1.6, -1], [1.4, -.35]], .82, '#522c16');
    g.restore();
  }
  if (mit === 'bogen') {
    // Der Köcher liegt hinter Schulter und Kapuzenzipfel.
    for (let i = 0; i < 3; i++) {
      const a = [-18 + 3 * i, -82 - 2 * i];
      strich(g, [a, [-6, -48]], w * .81, T.eiche);
      strich(g, [a, [a[0] + 3, a[1] + 8]], w * 1.87, '#a98b59');
    }
    form(g, [[-17, -72], [-10, -75], [-2, -48], [-9, -46]], '#743f23', w * .7);
  }
  bein('ka', dk(beine), 'fa'); arm('ea', 'ha', dk(kleid)); bein('kv', beine, 'fv');
  // Rock: fällt von den Schultern über den Gürtel bis übers Knie
  const s = p('s'), H = p('h'), KA = p('ka'), KV = p('kv'), v = lang ? 1.35 : 0.72, sa = [H[0] + (Math.max(KA[0], KV[0]) - H[0]) * v + 7, H[1] + (Math.max(KA[1], KV[1]) - H[1]) * v], sv = [H[0] + (Math.min(KA[0], KV[0]) - H[0]) * v - 7.5, H[1] + (Math.max(KA[1], KV[1]) - H[1]) * v + 1], q = t => [s[0] + (H[0] - s[0]) * t, s[1] + (H[1] - s[1]) * t], R = kurve([[s[0] - 3, s[1] - 1], [q(0.16)[0] - 8.6, q(0.16)[1]], [q(0.5)[0] - 8.2, q(0.5)[1]], [q(0.84)[0] - 6.8, q(0.84)[1]], sv, [(sa[0] + sv[0]) / 2, sv[1] + 1.8], sa, [q(0.84)[0] + 6.6, q(0.84)[1]], [q(0.45)[0] + 8.4, q(0.45)[1]], [q(0.14)[0] + 7.4, q(0.14)[1]], [s[0] + 3, s[1] - 1]], 3, true); form(g, R, kleid, w);
  g.save(); zug(g, R, true); g.clip(); g.fillStyle = 'rgba(48,30,16,.24)'; zug(g, dir > 0 ? [[s[0] + 2, s[1] - 4], [H[0] + 1, H[1]], [(sa[0] + sv[0]) / 2 + 2, sv[1] + 6], [H[0] + 40, H[1] + 40], [s[0] + 30, s[1]]] : [[s[0] - 2, s[1] - 4], [H[0] - 1, H[1]], [(sa[0] + sv[0]) / 2 - 2, sv[1] + 6], [H[0] - 40, H[1] + 40], [s[0] - 30, s[1]]], true); g.fill(); g.restore();
  const B = buendel(g, klar(T.tinte, 0.75)), gu = q(0.86); for (const [a, b] of [[-3.6, -0.6], [0.4, 0.15], [3.8, 0.7]]) B.s([[gu[0] + a, gu[1] + 2], [(sa[0] + sv[0]) / 2 + (sa[0] - sv[0]) * 0.42 * b, sv[1] - 1.5]], w * 0.6); B.s([[q(0.3)[0] - 3, q(0.3)[1]], [q(0.7)[0] - 1.5, q(0.7)[1]]], w * 0.5); B.aus(); strich(g, [[gu[0] - 7, gu[1] - 0.4], [gu[0] + 7, gu[1] + 0.4]], w * 1.7, '#3d2a1b', 2, false);
  // Gebrochene Lichter über dem gegürteten Rock, schmaler gewebter Saum.
  const heller = licht(kleid), dunkler = dk(kleid);
  g.save(); zug(g, R, true); g.clip();
  const saum = kurve([[sv[0] - 2, sv[1] - 1.5], [(sa[0] + sv[0]) / 2, sv[1] + .1], [sa[0] + 2, sa[1] - 2]], 6);
  strich(g, saum, 1.88, geruestet ? T.gold : heller, 2, false);
  for (let i = 1; i < 5; i++) {
    const m = i / 5, bx = sv[0] + (sa[0] - sv[0]) * m;
    strich(g, [[gu[0] - 4 + 8 * m, gu[1] + 2], [bx - 1.1, sv[1] - 7], [bx, sv[1] - 2.2]], 1.12, heller);
    strich(g, [[bx + 1.2, sv[1] - 2], [bx - .35, sv[1] - 6.8]], .86, dunkler);
  }
  strich(g, [[s[0] - 5, s[1] + 8], [gu[0] - 4, gu[1] - 1]], 1.6, heller);
  strich(g, [[gu[0] - 6.5, gu[1] - 1], [gu[0] + 7, gu[1]]], 1.1, '#e6b461', 4, false);
  g.restore();
  const hv = p('hv'), ha = p('ha'); // Gerät, das hinter dem vorderen Arm liegt
  if (mit === 'spiess') { strich(g, [[hv[0] - 0.4, 0], [hv[0] + 1.4, -142]], w * 1.7, HZ, 1, false);
    const X = hv[0] + 1.4;
    form(g, [[X, -139], [X - 2.8, -144], [X, -158], [X + 2.6, -144]], E, w * .65);
    strich(g, [[X, -141], [X, -156]], w * .99, weiss);
    strich(g, [[X, -139], [X, -136]], w * 2.6, T.gold, 1, false); }
  else if (mit === 'stab') strich(g, [[hv[0] + 1, 1], [hv[0], -100]], w * 1.5, HZ, 1, false);
  else if (mit === 'bogen') { const a = [ha[0] - 8, ha[1] - 37], b = [ha[0] - 6, ha[1] + 37]; strich(g, kurve([a, [ha[0] - 1, ha[1] - 20], [ha[0] + 1, ha[1]], [ha[0], ha[1] + 20], b], 5), w * 2, '#5f4128', 1, false); strich(g, [a, hv, b], w * 0.55, T.tinte, 1, false); const X = ha[0] + 10, Y = ha[1] - 1;
    strich(g, [hv, [X, Y]], w * .82, T.tinte, 1, false);
    form(g, [[X - 1, Y - 1.68], [X + 4, Y - .18], [X - 1, Y + 1.35]], T.tinte);
    strich(g, [[ha[0] - .8, ha[1] + 2], [ha[0] - .8, ha[1] - 2]], 2, T.ocker); }
  else if (mit === 'armbrust') { strich(g, [[hv[0] - 7, hv[1] + 1], [ha[0] + 13, ha[1] - 1]], w * 2.6, HZ, 1, false); strich(g, kurve([[ha[0] + 5, ha[1] - 15], [ha[0] + 12, ha[1] - 7], [ha[0] + 12, ha[1] + 5], [ha[0] + 5, ha[1] + 13]], 4), w * 2, '#5f4128', 1, false); strich(g, [[ha[0] + 5, ha[1] - 15], [ha[0] - 2, ha[1] - 1], [ha[0] + 5, ha[1] + 13]], w * 0.55, T.tinte, 1, false); }
  else if (mit === 'schwert') { form(g, [[hv[0] - 1, hv[1] - 1], [hv[0] + 29, hv[1] - 32], [hv[0] + 32, hv[1] - 32.5], [hv[0] + 1.6, hv[1] + 1.4]], '#c9cbc6', w * 0.6); strich(g, [[hv[0] - 1.5, hv[1] - 8], [hv[0] + 7, hv[1] + 0.8]], w * 1.4, T.tinte, 1, false); const R2 = Array.from({ length: 13 }, (_, i) => [ha[0] + 2 + Math.cos(i / 13 * TAU) * 7.5, ha[1] + Math.sin(i / 13 * TAU) * 10]); form(g, R2, T.zinnober, w * .9);
    strich(g, R2.slice(3, 11), w * .75, '#efc065');
    strich(g, [[hv[0] + 6, hv[1] - 6], [hv[0] + 29, hv[1] - 31]], 1.35, weiss); form(g, R2.map(([a, b]) => [ha[0] + 2 + (a - ha[0] - 2) * 0.3, ha[1] + (b - ha[1]) * 0.3]), E, w * 0.6); }
  else if (mit === 'picke') { const a = [hv[0] - 9, hv[1] + 9], b = [hv[0] + 23, hv[1] - 18]; strich(g, [a, b], w * 1.8, HZ, 1, false); strich(g, kurve([[b[0] - 15, b[1] - 8], [b[0], b[1] - 1], [b[0] + 8, b[1] + 13]], 5), w * 2.4, '#4d4f50', 1, true); }
  else if (mit === 'gabel') { strich(g, [[hv[0] - 20, hv[1] + 5], [ha[0] + 34, ha[1] - 6]], w * 1.7, HZ, 1, false); strich(g, kurve([[ha[0] + 44, ha[1] - 17], [ha[0] + 34, ha[1] - 6], [ha[0] + 45, ha[1] + 1]], 4), w * 1.6, HZ, 1, false); }
  else if (mit === 'korb') { const c = [ha[0] + 7, ha[1] + 1], K = [[c[0] - 10, c[1] - 6], [c[0] + 10, c[1] - 6], [c[0] + 7, c[1] + 9], [c[0] - 7, c[1] + 9]]; form(g, kurve([[c[0] - 9, c[1] - 6], [c[0], c[1] - 13], [c[0] + 9, c[1] - 6]], 4), '#7d6a50', w * 0.6); form(g, K, '#a58c60', w * 0.8); schraffur(g, K, { dx: 1, dy: 0.1, s: 3, w: w * 0.5 }); }
  else if (mit === 'stein') form(g, kurve([[ha[0] - 3, ha[1] - 8], [ha[0] + 9, ha[1] - 10], [ha[0] + 14, ha[1]], [ha[0] + 6, ha[1] + 8], [ha[0] - 4, ha[1] + 5]], 3, true), T.stein, w * 0.9);
  else if (mit === 'seil') strich(g, [[hv[0] - 14, hv[1] + 12], hv, ha, [ha[0] + 40, ha[1] - 14]], w * 0.9, '#5f4128', 1, false);
  else if (mit === 'schild') { const c = [q(0.35)[0] - 9, q(0.35)[1]]; form(g, kurve([[c[0] - 5, c[1] - 16], [c[0] + 5, c[1] - 14], [c[0] + 4, c[1] + 6], [c[0] - 3, c[1] + 18], [c[0] - 9, c[1] + 2]], 4, true), '#c3b082', w * 0.9); }
  if (mit !== 'bogen') arm('ev', 'hv', kleid);
  // Gesicht im Profil. Unter der Krempe bleibt der Nasenrücken im Licht.
  const c = p('k'), n = [(c[0] + s[0]) / 2, (c[1] + s[1]) / 2];
  form(g, [[c[0] - 4.3, c[1] + 2], [c[0] + 1.6, c[1] + 2], [s[0] + 4.5, s[1] + 1], [s[0] - 2, s[1] + 2]], dk(HAUT), w * .55);
  g.save(); g.translate(...c);
  form(g, [[-5.8, -5], [0, -7.5], [5.4, -5], [5.8, -1.5], [8, 1.5], [6.3, 2.3], [5.5, 6.4], [.2, 7.3], [-5, 4]], HAUT, w * .64);
  form(g, [[6, .2], [7, 1.3], [5.3, 2.2], [2, 2.5], [3, .7]], '#edc69c');
  strich(g, [[1.7, -.1], [4, -.83], [5.38, -.33]], 1.12, T.tinte);
  strich(g, [[3.3, 4.1], [6.3, 3.55]], .79, '#783619');
  g.restore();
  const kapuze = f => { form(g, kurve([[c[0] + 3.6, c[1] - 7.2], [c[0] - 2, c[1] - 9.4], [c[0] - 8, c[1] - 6], [c[0] - 8.4, c[1] + 2], [n[0] - 7, n[1] + 3], [s[0] - 10, s[1] + 5], [s[0] - 3, s[1] + 9], [s[0] + 6, s[1] + 8], [s[0] + 9.4, s[1] + 4], [n[0] + 5.6, n[1] + 3], [c[0] + 4, c[1] + 6.4], [c[0] + 1.2, c[1] + 1], [c[0] + 1.6, c[1] - 4]], 3, true), f, w * 0.85); };
  if (kopf === 'eisenhut') { kapuze(haube); form(g, kurve([[c[0] - 7, c[1] - 4.6], [c[0] - 5.6, c[1] - 11], [c[0] + 0.6, c[1] - 14], [c[0] + 6.4, c[1] - 10.4], [c[0] + 7.6, c[1] - 4]], 4), E, w * 0.8); form(g, kurve([[c[0] - 11.6, c[1] - 2], [c[0] - 6, c[1] - 6], [c[0] + 6, c[1] - 5.6], [c[0] + 13, c[1] - 0.8], [c[0] + 5, c[1] - 2.2], [c[0] - 5, c[1] - 2.4]], 4, true), mix(E, '#4a4038', 0.2), w * 0.8); }
  else if (kopf === 'becken') { kapuze('#77756e'); const Q = buendel(g, klar(T.tinte, 0.55)); for (let i = 0; i < 4; i++) Q.s([[s[0] - 8 + i, s[1] + 5.6 - i * 3], [s[0] + 7 - i, s[1] + 6 - i * 3]], w * 0.5); Q.aus(); form(g, kurve([[c[0] - 8, c[1] + 1], [c[0] - 7.4, c[1] - 7], [c[0] - 1, c[1] - 14.6], [c[0] + 5.4, c[1] - 8], [c[0] + 6.6, c[1] - 1.6], [c[0] - 1, c[1] - 1.4]], 4, true), E, w * 0.85); }
  else if (kopf === 'gugel') { kapuze(haube); form(g, kurve([[c[0] - 6, c[1] - 7], [c[0] - 10, c[1] - 2], [c[0] - 11.6, c[1] + 10], [c[0] - 9.4, c[1] + 10], [c[0] - 7, c[1] + 1]], 3, true), haube, w * 0.7); }
  else if (kopf === 'kappe') form(g, kurve([[c[0] - 7.4, c[1] + 5], [c[0] - 7.6, c[1] - 4], [c[0] - 1, c[1] - 9.4], [c[0] + 5.8, c[1] - 5.6], [c[0] + 5.6, c[1] - 3], [c[0] - 1, c[1] - 2], [c[0] - 3.4, c[1] + 5.6]], 4, true), haube, w * 0.8);
  else form(g, kurve([[c[0] - 6.6, c[1] + 4], [c[0] - 7, c[1] - 4], [c[0], c[1] - 9], [c[0] + 6, c[1] - 5], [c[0] - 1.6, c[1] - 3], [c[0] - 3, c[1] + 4]], 4, true), '#4a3626', w * 0.8);
  if (kopf !== 'frei' && kopf !== 'kappe') {
    const saumblick = kopf === 'gugel' ? licht(haube) : '#c8c0ab';
    strich(g, kurve([[c[0] - 6, c[1] + 2], [c[0] - 3.1, c[1] + 6.1], [s[0] + 3.5, s[1] + 3]], 4), .85, saumblick);
  }
  if (geruestet) {
    const stahl = buendel(g, '#eef4e9');
    stahl.s(kurve([[c[0] - 5.4, c[1] - 6.6], [c[0] - 4.1, c[1] - 10.1], [c[0], c[1] - 13.2]], 4), 1.24);
    if (kopf === 'eisenhut') stahl.s(kurve([[c[0] - 9, c[1] - 3.7], [c[0] - 1.7, c[1] - 5.1], [c[0] + 8, c[1] - 3.7]], 4), .95);
    // Drei Ringreihen am Kettenkragen, bei kleinen Figuren ein Lichtsaum.
    if (h >= 46) for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      const X = s[0] - 6 + i * 3 + j % 2, Y = s[1] + j * 2.5 + 1;
      stahl.s([[X, Y], [X + 1, Y + 1.5], [X + 2, Y]], .79);
    }
    stahl.aus();
  }
  if (kopf !== 'frei') strich(g, [[s[0] - 8.7, s[1] + 4.4], [s[0] - 4, s[1] + 7], [s[0] + 5.4, s[1] + 7]], 1.03, weiss);
  if (mit === 'bogen') arm('ev', 'hv', kleid);
  g.restore();
}
export const mensch = (g, x, y, h, { kleid = T.krapp, haube, dir = 1, arm = 0, mit, gang = 0, pose, lang } = {}) => figur(g, x, y, h, { pose: pose || (gang ? 'gehen' : arm > 0.75 ? 'heben' : arm > 0.25 ? 'tragen' : 'stehen'), kleid, haube: haube || '#7d6a4c', kopf: haube && /f3e8cd|e9e1cc|d6c39d/.test(haube) ? 'kappe' : 'gugel', dir, mit, lang });
const MIT = { bogen: ['bogen', 'gugel'], armbrust: ['armbrust', 'eisenhut'], spiess: ['spiess', 'eisenhut'], schwert: ['schwert', 'becken'], picke: ['hacken', 'gugel'], gabel: ['schieben', 'eisenhut'] };
export const knecht = (g, x, y, h, { kleid = T.krapp, dir = 1, arm = 0, mit, pose, kopf, haube } = {}) => figur(g, x, y, h, { pose: pose || MIT[mit]?.[0] || (arm > 0.75 ? 'steigen' : arm > 0.25 ? 'tragen' : 'stehen'), kopf: kopf || MIT[mit]?.[1] || 'eisenhut', kleid, haube: haube || (mit === 'bogen' ? kleid : '#566575'), dir, mit });
