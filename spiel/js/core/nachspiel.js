// Nachspiel: Damit sich eine gemeldete Lage Takt für Takt nachrechnen lässt, führt das Spiel einen früheren Spielstand und alle Befehle seither mit.
// Rein, ohne Oberfläche: läuft im Spiel (js/bauhuette-lage.js) und in Node (tools/mac/rueckmeldung.mjs --nachspielen, tests/nachspiel.mjs).
//   pruefsumme(w)                 kurze Kennung des Zustands: Takt, dazu Ort und Leben aller Einheiten und der Zustand aller Gebäude
//   new Mitschrift({ alle })      alle = Takte zwischen zwei Zwischenständen (600 = eine Spielminute)
//     .merke(w)                   regelmäßig rufen, zwischen zwei Takten: legt einen Zwischenstand an, wenn einer fällig ist. Eine neue Welt beginnt von vorn
//     .befehl(w, c, r)            jeder Befehl des Spielers samt Antwort der Welt, auch der abgelehnte
//     .paket(w)                   → { vorher: { takt, ab, data }, nach: { von, bis, pruefsumme, befehle: [{ nr, takt, c, ok, why, n }] } } oder null
//   nachspielen(World, vorher, nach) → { w, pruefsumme, gleich }: lädt den früheren Stand, gibt jeden Befehl im selben Takt und rechnet bis zum gemeldeten Takt
const H = 16777619;
export function pruefsumme(w) {
  let h = 2166136261; const f = x => { h ^= x | 0; h = Math.imul(h, H) >>> 0; }, r = x => Math.round((+x || 0) * 1000);
  f(w.t); for (const u of w.units) { f(u.id); f(u.pl); f(r(u.x)); f(r(u.z)); f(r(u.hp)); }
  for (const b of w.blds || []) { f(b.id); f(b.pl); f(r(b.hp)); }
  return h.toString(16).padStart(8, '0');
}
export class Mitschrift {
  constructor({ alle = 600, hoechst = 3000 } = {}) { this.alle = alle; this.hoechst = hoechst; this.w = null; this.St = []; this.B = []; this.nr = 0; this.voll = false; }
  neu(w) { this.w = w; this.St = []; this.B = []; this.nr = 0; this.voll = false; }
  merke(w) {
    if (!w) { if (this.w) this.neu(null); return false; } if (w !== this.w) this.neu(w);
    const l = this.St.at(-1); if (l && w.t - l.takt < this.alle) return false;
    this.St.push({ takt: w.t, ab: this.nr, data: w.save() }); if (this.St.length > 2) this.St.shift();
    const ab = this.St[0].ab; while (this.B.length && this.B[0].nr < ab) this.B.shift(); // was vor dem älteren Zwischenstand lag, braucht niemand mehr
    return true;
  }
  befehl(w, c, r) {
    if (!w || w !== this.w) return; const { quiet, ...x } = c; let kopie; try { kopie = JSON.parse(JSON.stringify(x)); } catch { return; }
    this.B.push({ nr: this.nr++, takt: w.t, c: kopie, ok: !!r?.ok, why: r?.why || undefined, n: r?.n }); if (this.B.length > this.hoechst) { this.B.shift(); this.voll = true; }
  }
  paket(w) {
    if (!w || w !== this.w || !this.St.length) return null; const v = this.St[0], B = this.B.filter(b => b.nr >= v.ab);
    return { vorher: { takt: v.takt, ab: v.ab, data: v.data }, nach: { von: v.takt, bis: w.t, pruefsumme: pruefsumme(w), lueckenhaft: this.voll && B[0]?.nr > v.ab ? true : undefined, befehle: B } };
  }
}
export function nachspielen(World, vorher, nach, { bis = nach.bis } = {}) {
  const w = World.load(vorher.data), B = nach.befehle.filter(b => b.nr >= vorher.ab); let i = 0; const antworten = [];
  const gib = () => { while (i < B.length && B[i].takt <= w.t) { const b = B[i++], r = w.cmd(b.c); antworten.push({ nr: b.nr, takt: w.t, ok: !!r?.ok, why: r?.why || undefined, gleich: !!r?.ok === b.ok }); } };
  while (w.t < bis) { gib(); w.tick(); if (w.ev) w.ev.length = 0; } gib();
  const s = pruefsumme(w); return { w, pruefsumme: s, gleich: bis === nach.bis ? s === nach.pruefsumme : undefined, antworten };
}
