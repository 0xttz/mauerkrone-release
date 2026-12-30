// Schreibt den Spielstand einer laufenden Welt in Scheiben von wenigen Millisekunden ab, damit das Bild dabei nicht stockt. Der Text ist Zeichen für Zeichen derselbe wie bei world.save().
// Solange `offen` gilt, ist noch nicht alles Veränderliche abgeschrieben: Vor dem nächsten Takt oder Befehl muss festhalten() gerufen werden. Danach darf die Welt weiterlaufen.
export class Abschrift {
  constructor(w) { this.g = w.saving(); this.offen = true; this.text = null; this.laengste = 0; this.wart = 0; } // laengste = teuerste einzelne Scheibe in ms, für Messungen; wart = so viele Bilder hat der Takt schon gewartet
  // Höchstens ms Millisekunden weiterschreiben. Liefert den fertigen Text, sonst null
  weiter(ms = Infinity) { const t0 = performance.now(); do this.schritt(); while (this.text === null && performance.now() - t0 < ms); this.laengste = Math.max(this.laengste, performance.now() - t0); return this.text; }
  festhalten() { const t0 = performance.now(); while (this.offen) this.schritt(); this.laengste = Math.max(this.laengste, performance.now() - t0); }
  schritt() { if (this.text !== null) return; const r = this.g.next(); if (r.done) { this.text = r.value; this.offen = false; } else this.offen = r.value; }
}
