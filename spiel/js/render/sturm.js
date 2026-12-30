// Belagerung im Bild: hält alle Bausteine zusammen (Schutt, Einsturz, Tor, Treffer, Leitern, Feuer, Schlachtfeld, Regie) und ist der einzige Einhängepunkt in js/stage.js.
// Jeder Baustein liegt in einer eigenen Datei und exportiert `class Modul`. Fehlt eine Datei oder wirft sie, läuft das Spiel ohne sie weiter. Vertrag: docs/BELAGERUNG.md
//   constructor(c)                 c = { scene, root, world, stage, game, me, heightAt(x,z), team(pl), quality, warm(material|mesh) }; root = eigene THREE.Group des Bausteins
//   event(e, w)                    jedes Weltereignis. true = Standardeffekt der Bühne unterdrücken
//   update(dt, T, view, cam)       je Bild. dt steht bei Pause auf 0, T = Tick mit Bruchteil
//   quellen(E)                     Dauerquellen für Fx.emitters anhängen ({ id, kind, x, y, z, s, … })
//   figuren(add, o, S, T, a)       weitere Figuren (add wie FigureView.add) und Geräte (S = SiegeView) melden
//   geste(u, T)                    Bewegung für eine untätig stehende Truppe vorschlagen ('cheer', 'block', …) oder nichts
//   ton(e)                         ein Geräusch der Simulation ({ id, x, z, v }) aus game.drain(). true = hier selbst gespielt oder verschoben
//   sicht(an)                      freiwillig: ein- und ausschalten (Vergleichsmessung), sonst wird nur root geschaltet
//   dispose()
// ?ohne=sturm schaltet alles ab, ?ohne=sturm-tor,bresche nur einzelne Bausteine (für Messungen und Vergleiche)
import * as THREE from '../../lib/three.webgpu.js';
import { teamRGB } from './buildings.js';

const DATEIEN = ['bresche', 'sturm-einsturz', 'sturm-tor', 'sturm-treffer', 'sturm-leiter', 'sturm-feuer', 'sturm-feld', 'sturm-regie'], KLASSEN = new Map();
const aus = new Set(typeof location === 'undefined' ? [] : (new URLSearchParams(location.search).get('ohne') || '').split(',').filter(Boolean));
export async function lade() { // einmal je Seite, tolerant
  await Promise.all(DATEIEN.map(async n => { if (KLASSEN.has(n)) return; try { const m = await import('./' + n + '.js'); if (m.Modul) KLASSEN.set(n, m.Modul); } catch (e) { if (!/404|Failed to fetch|error loading|Importing a module/i.test(e.message)) console.error('Belagerung, Baustein ' + n + ':', e); } }));
}

export class Sturm {
  constructor(stage, world, game, heightAt) {
    this.stage = stage; this.world = world; this.M = []; this.ms = {}; this.an = !aus.has('sturm'); if (!this.an) return; const me = Math.max(0, world.pl.findIndex(p => !p.ai));
    for (const n of DATEIEN) {
      const K = KLASSEN.get(n); if (!K || aus.has(n)) continue; const root = new THREE.Group(); root.name = 'sturm:' + n; root.matrixAutoUpdate = false; stage.scene.add(root);
      try { const m = new K({ scene: stage.scene, root, world, stage, game, me: game?.me ?? me, heightAt, team: pl => teamRGB(world, pl), quality: stage.engine.level, sturm: this }); this.M.push({ n, m, root, fehler: 0 }); } catch (e) { console.error('Belagerung, Baustein ' + n + ':', e); root.removeFromParent(); }
    }
  }
  static hat(n) { return KLASSEN.has(n) && !aus.has(n) && !aus.has('sturm'); }
  baustein(n) { return this.M.find(q => q.n === n)?.m || null; } // Zugriff der Bausteine untereinander, darf fehlen
  // ein Baustein, der wiederholt wirft, wird abgeschaltet statt das Spiel anzuhalten
  ruf(q, f) { if (q.fehler > 4) return; try { return f(q.m); } catch (e) { if (!q.fehler++) console.error('Belagerung, Baustein ' + q.n + ':', e); if (q.fehler > 4) q.root.visible = false; } }
  event(e, w) {
    if (!this.an) return false; let r = false; for (const q of this.M) if (q.m.event && this.ruf(q, m => m.event(e, w)) === true) r = true;
    // schlichte Fassung, solange der zuständige Baustein fehlt
    const F = this.stage.fx; if (F && e.k === 'tor' && (e.was === 'stoss' || e.was === 'bruch') && !this.baustein('sturm-tor')) { /* heil und riegel haben keine Schlagrichtung */ const y = w.hAt(e.x, e.z), n = e.was === 'bruch' ? 5 : 1; for (let i = 0; i < n; i++) F.burst('woodhit', e.x + (i % 3 - 1) * 0.5, y + 0.6 + i * 0.3, e.z, { s: n > 1 ? 1.8 : 1, dir: [-e.dir[0], 0, -e.dir[1]] }); F.burst('dust', e.x, y, e.z, { w: n > 1 ? 3 : 1.4, d: n > 1 ? 3 : 1.4 }); this.stage.shake(n > 1 ? 0.5 : 0.12, e.x, e.z); }
    if (F && e.k === 'leiter' && !this.baustein('sturm-leiter')) F.burst('dust', e.x + 0.5, w.hAt(e.x + 0.5, e.z + 0.5), e.z + 0.5, { w: 1.4, d: 1.4 });
    return r;
  }
  // liegt hier gerade ein stürzender Bau in der Luft? Dann keine durchscheinenden Umrisse der eigenen Leute
  verhuellt(x, z) { return this.an ? this.baustein('sturm-einsturz')?.unter?.(x, z) || false : false; }
  // typeof, weil ein Baustein unter demselben Namen auch etwas anderes ablegen kann: Dann warf jedes Geräusch einen Fehler und nach dem fünften schaltete ruf() den Baustein ab
  ton(e) { if (this.an) for (const q of this.M) if (typeof q.m.ton === 'function' && this.ruf(q, m => m.ton(e)) === true) return true; return false; }
  update(dt, T, view, cam) { if (!this.an) return; for (const q of this.M) if (q.m.update) { const t = performance.now(); this.ruf(q, m => m.update(dt, T, view, cam)); this.ms[q.n] = (this.ms[q.n] || 0) * 0.95 + (performance.now() - t) * 0.05; } }
  quellen(E) { if (this.an) for (const q of this.M) if (q.m.quellen) this.ruf(q, m => m.quellen(E)); }
  figuren(add, o, S, T, a) { if (this.an) for (const q of this.M) if (q.m.figuren) this.ruf(q, m => m.figuren(add, o, S, T, a)); }
  geste(u, T) { if (this.an) for (const q of this.M) if (q.m.geste) { const a = this.ruf(q, m => m.geste(u, T)); if (a) return a; } }
  sicht(an, nur) { for (const q of this.M) if (!nur || nur === q.n) { q.root.visible = an; q.m.sicht?.(an); } if (!nur) this.an = an; } // für Vergleichsmessungen im selben Lauf
  dispose() { for (const q of this.M) { try { q.m.dispose?.(); } catch (e) { console.warn(q.n, e.message); } q.root.removeFromParent(); } this.M.length = 0; }
}
