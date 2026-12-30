// Folgebefehle mehrerer Fähnlein zu wenigen Wegen und Nummern zusammenfassen. Rechnet rein, läuft auch in Node. Gezeichnet wird in js/render/verband.js, Zahlen in LAGEZEICHEN.kette.
//   ketten(wege, luecke, einzeln, merk)   wege: je Fähnlein { x, z, w, halte: [{ x, z, w, c }] }, w = Breite der Front in Kacheln, c = Farbe. merk = {} behält die Gruppen, solange die Halte dieselben sind
//   → { striche: [[x, z, X, Z, c]], nummern: [{ x, z, n, c: [Farben] }] }
// Zusammen gehört nur, was Seite an Seite steht. Eine Nummer steht deshalb immer dort, wo auch jemand hingeht.
const { hypot, min, max } = Math;

export function ketten(wege, luecke, einzeln, merk = {}) {
  const in2 = (x, z, r) => x * x + z * z <= r * r, nah = (a, b) => in2(a.x - b.x, a.z - b.z, (a.w + b.w) / 2 + luecke), striche = [], nummern = [];
  // Nachbarn sammeln, der Reihe nach über Zwischenstehende hinweg
  const haufen = (L, nachbar) => { const offen = new Set(L), G = []; for (const a of offen) { offen.delete(a); const g = [a]; for (const x of g) for (const b of offen) if (nachbar(x, b)) { offen.delete(b); g.push(b); } G.push(g); } return G; };
  // Mitte eines Haufens. Liegt sie leer, etwa in einem Bogen, gilt der nächste Halt
  const ort = g => {
    const m = { x: g.reduce((s, o) => s + o.x, 0) / g.length, z: g.reduce((s, o) => s + o.z, 0) / g.length, w: 0 };
    return g.some(o => nah(m, o)) ? m : g.reduce((a, b) => hypot(a.x - m.x, a.z - m.z) <= hypot(b.x - m.x, b.z - m.z) ? a : b);
  };
  const alle = wege.filter(L => L.halte.length > 1), buendel = alle.length > einzeln, marke = [];
  for (const L of alle) { marke.push(L.halte.length); for (const o of L.halte) marke.push(o.x, o.z, o.w); }
  if (marke.length !== merk.marke?.length || marke.some((v, i) => v !== merk.marke[i])) { merk.marke = marke; merk.gruppen = gruppen(alle.map(L => L.halte), nah, in2, luecke); }
  for (const G of merk.gruppen) {
    const g = G.map(([i]) => alle[i]), stufen = [], los = [], wo = new Map();
    for (const [i, s] of G) { const L = alle[i]; (los[s] ||= []).push(L); L.halte.forEach((o, i) => (stufen[s + i] ||= []).push(o)); }
    stufen.forEach((S, i) => { for (const h of haufen(S, nah)) { const p = ort(h); for (const o of h) wo.set(o, p); nummern.push({ x: p.x, z: p.z, n: i + 1, c: h.map(o => o.c) }); } });
    if (!buendel) { for (const L of g) L.halte.forEach((o, i) => { const v = i ? L.halte[i - 1] : L; striche.push([v.x, v.z, o.x, o.z, o.c]); }); continue; }
    for (const S of los) if (S) for (const h of haufen(S, nah)) { const p = ort(h); for (const L of h) wo.set(L, p); }
    const da = new Map(); // jede Strecke nur einmal
    for (const L of g) L.halte.forEach((o, i) => { const v = wo.get(i ? L.halte[i - 1] : L), p = wo.get(o); let z = da.get(v); if (!z) da.set(v, z = new Set()); if (z.has(p)) return; z.add(p); striche.push([v.x, v.z, p.x, p.z, o.c]); });
  }
  return { striche, nummern };
}

// Welche Ketten gehören zusammen, und um wie viele Halte ist jede im Rückstand? H: je Kette ihre Halte → [[[Nummer der Kette, Rückstand], …], …]
function gruppen(H, nah, in2, luecke) {
  const zahl = (a, b, d) => { let k = 0; for (let i = max(0, d); i < min(a.length, b.length + d); i++) if (nah(a[i], b[i - d])) k++; return k; }; // gemeinsame Halte, wenn b um d Halte später beginnt
  // Derselbe Befehl: vom letzten Ziel rückwärts gleich, denn unterwegs hat der Vordere nur schon Halte hinter sich. Zwei Flügel mit gleich langem Weg zählen gleich, auch wenn sie weit auseinanderstehen
  const gemeinsam = (a, b) => {
    const n = min(a.length, b.length), p = a.length, q = b.length, X = a[p - 1].x - b[q - 1].x, Z = a[p - 1].z - b[q - 1].z;
    let i = 2; while (i <= n && in2(a[p - i].x - b[q - i].x - X, a[p - i].z - b[q - i].z - Z, luecke)) i++;
    return i > n || zahl(a, b, p - q) === n;
  };
  const ab = H.map(() => 0), bei = H.map((_, i) => [i]), paare = [];
  const einen = (i, j, s) => { const g = bei[i], h = bei[j]; if (g === h) return; const d = ab[i] + s - ab[j]; for (const k of h) { ab[k] += d; bei[k] = g; g.push(k); } };
  const jedes = f => { for (let j = 1; j < H.length; j++) for (let i = 0; i < j; i++) if (bei[i] !== bei[j]) f(i, j, H[i], H[j]); };
  jedes((i, j, a, b) => { if (gemeinsam(a, b)) einen(i, j, a.length - b.length); });
  // Der Rest teilt nur einzelne Halte, etwa wenn einer noch einen Befehl mehr hat. Die meisten gemeinsamen Halte zuerst
  jedes((i, j, a, b) => { const ende = a.length - b.length; let k = zahl(a, b, ende), s = ende; for (let d = a.length - 1; d > -b.length; d--) { const n = zahl(a, b, d); if (n > k) { k = n; s = d; } } if (k) paare.push([k, i, j, s]); });
  for (const [, i, j, s] of paare.sort((p, q) => q[0] - p[0])) einen(i, j, s);
  return [...new Set(bei)].map(g => { const erste = min(...g.map(i => ab[i])); return g.sort((i, j) => i - j).map(i => [i, ab[i] - erste]); });
}
