// Einstieg: Bühne, Spielkern, Ton, Oberfläche, Menü und Bedienung zusammenstecken; danach läuft hier nur noch die Bildschleife.
// Zum Testen: ?direkt=gefecht|bauen startet ohne Menü, ?q=low|medium|high|ultra setzt die Grafikstufe, ?gl erzwingt WebGL2, ?lauf=1 schaltet die Probe der neuen Truppenbewegung ein (im Spiel F8), ?fps=1 bremst die Bildschleife (Prüfläufe ohne Grafikkarte)
import { Game } from './game.js';
import { Stage } from './stage.js';
import { Controls } from './ui/controls.js';
import { Kulisse } from './kulisse.js';
import { ORTE } from './kulisse-orte.js';
import { federstand } from './ui/landbrief.js';
import { menuefilm } from './ui/menuefilm.js';
import { Klang } from './klang.js';
import { Laufschalter } from './ui/laufschalter.js';
import { Szenen } from './szene/spieler.js';
import { abnahmeSichtbar } from './ui/entwickler.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), fehler = []; const st = window.__st = { ready: false, fehler };
addEventListener('error', e => fehler.push(String(e.error?.stack || e.message).slice(0, 600))); addEventListener('unhandledrejection', e => fehler.push('Zusage: ' + String(e.reason?.stack || e.reason).slice(0, 600)));
const vorhang = $('vorhang'), luft = () => new Promise(ok => setTimeout(ok, 0));
// Das Menü lässt sich sofort bedienen. Nur der Abruf des ersten Films
// wartet auf das Ende der vorhandenen Ladeblende.
let blendeFertig;
const freieSicht = new Promise(ok => { blendeFertig = ok; });
function sag(p, txt) {
  const balken = $('vh-balken'), n = Math.round(Math.min(1, Math.max(0, p)) * 100);
  federstand(vorhang, n / 100);
  balken.style.width = n + '%';
  balken.parentNode.setAttribute('aria-valuenow', n);
  $('vh-zahl').textContent = n + ' %';
  if (txt) $('vh-zeile').textContent = txt;
}
function aufziehen() {
  if (vorhang.classList.contains('weg')) return;
  vorhang.classList.add('weg');
  setTimeout(() => {
    if (!vorhang.classList.contains('weg')) return;
    vorhang.hidden = true;
    blendeFertig();
  }, 700);
}
const wahl = (pfad, name) => import(pfad).then(m => m[name]).catch(e => { console.warn('Modul fehlt noch: ' + pfad + ' (' + e.message + ')'); return null; });

function schlimm(titel, text) { vorhang.hidden = false; vorhang.classList.remove('weg'); vorhang.classList.add('fehler'); vorhang.querySelector('.vh-name').textContent = titel; $('vh-zeile').textContent = text; if (!vorhang.querySelector('.vh-neuladen')) { const b = document.createElement('button'); b.className = 'vh-neuladen'; b.textContent = 'Neu laden'; b.onclick = () => location.reload(); vorhang.querySelector('.vh-mitte').append(b); } }

async function los() {
  const canvas = $('c'), root = $('ui'), game = new Game({}); window.game = game; if (q.has('q')) game.vor.quality = q.get('q'); if (q.has('gl')) game.vor.backend = 'webgl2'; if (q.has('fps')) game.vor.fps = +q.get('fps'); game.echt = { ...game.settings }; Object.assign(game.settings, game.vor); sag(0.1, 'Die Werkstatt wird aufgesperrt');
  const Bauhuette = await wahl('./bauhuette.js', 'Bauhuette'), bauhuette = Bauhuette ? new Bauhuette(game) : null; // Rückmelde-Taste. Vor dem Menü, damit ihr Tastenhörer zuerst dran ist
  const [Hud, Menu, Audio, Abnahme] = await Promise.all([wahl('./ui/hud.js', 'Hud'), wahl('./ui/menu.js', 'Menu'), wahl('./audio/audio.js', 'AudioEngine'), wahl('./ui/abnahme.js', 'Abnahme')]); try { const [{ setThumbs }, { THUMBS }] = await Promise.all([import('./ui/art/index.js'), import('./ui/thumbs-daten.js')]); setThumbs(THUMBS); } catch { /* dann zeichnet die Oberfläche einfache Bilder */ } sag(0.3, 'Der Maler rührt die Farben an'); await luft();
  let stage; try { stage = await Stage.create(canvas, game.settings); } catch (e) { console.error(e); schlimm('Keine Grafik', e.code ? e.message : 'Dieser Browser stellt weder WebGPU noch WebGL2 bereit. Auf dem Mac laufen Chrome, Edge und Safari ab Version 26.'); st.fehlschlag = String(e.message); return; }
  game.stage = stage; stage.engine.onLost = () => game.toast('Die Grafikkarte hat kurz ausgesetzt. Einen Augenblick.', 3); stage.engine.onRestore = () => game.toast('Weiter geht es.', 1); stage.engine.onError = e => schlimm('Grafik verloren', e.message);
  const hud = Hud ? new Hud(root, game) : null, menu = Menu ? new Menu(root, game) : null, controls = new Controls(canvas, root, game, stage, { hud, menu }), kulisse = new Kulisse(stage, game.settings), klang = new Klang(game, stage, Audio ? new Audio() : null, menu), abnahme = Abnahme ? new Abnahme(game, { menu, hud, stage }) : null; Object.assign(window, { hud, menu, controls, stage, kulisse, klang, abnahme }); window.szenen = new Szenen(game); controls.lauf = new Laufschalter(root, game, q); hud?.hide?.(); if (hud && menu) hud.menue = () => menu.open('pause');
  let baut = false; // während die Bühne umgebaut wird, wird nicht gezeichnet
  const zeigKulisse = async p => { if (baut || game.world || game.busy) return; baut = true; try { await kulisse.auf(p, () => game.busy || !!game.world); if (kulisse.world) canvas.classList.add('da'); } catch (e) { if (e.still) return; console.error('Kulisse:', e); fehler.push('Kulisse: ' + (e.stack || e)); } finally { baut = false; } };
  // Die 3D-Kulisse wird nur noch zur gezielten Fotoprobe oder für den
  // Leistungstest aufgebaut. Im normalen Menü bleibt die Bühne leer.
  const schauburg = !menu || ORTE.includes(q.get('kulisse'));
  if (!schauburg) {
    let probefahrt;
    menu.startfilm = () => menuefilm(menu.el, probefahrt ? Promise.all([freieSicht, probefahrt]) : freieSicht);
    menu.probekulisse = async progress => {
      if (game.world || game.busy || probefahrt) return;
      let fertig;
      probefahrt = new Promise(ok => { fertig = ok; });
      await zeigKulisse(progress);
      return () => {
        if (stage.world && stage.game === kulisse) {
          kulisse.ab();
          canvas.classList.remove('da');
          stage.detach();
        }
        probefahrt = null;
        fertig();
      };
    };
  }
  game.on('loading', o => { if (o) { if ((o.info || o.setup) && menu?.seite?.id === 'ladebild') aufziehen(); kulisse.ab(); canvas.classList.remove('da'); } });
  game.on('fehlstart', () => { if (game.world) canvas.classList.add('da'); else if (schauburg) setTimeout(() => zeigKulisse(), 60); });
  game.on('start', () => { hud?.show?.(); canvas.classList.add('da'); });
  game.on('quit', () => { hud?.hide?.(); canvas.classList.remove('da'); if (schauburg) setTimeout(() => zeigKulisse(), 60); });

  // ---------- Bildschleife ----------
  let last = performance.now(); const bild = now => {
    requestAnimationFrame(bild); if (window.__halt) return; const e = stage.engine; if (!e.due(now, game.settings.fps || undefined)) return; const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
    try {
      if (bauhuette?.steht()) { klang.update(dt); return; } // Rückmeldeblatt offen: Partie, Bedienung und Bild dahinter stehen still
      if (game.gast) { game.gast.frame(dt); return; } // Fechtboden: eigener Ort neben der Partie, die solange ruht
      if (game.world && !game.busy) { game.frame(dt); if (game.world && stage.world === game.world) { controls.update(dt); if (!menu?.deckt) stage.frame(dt, game); hud?.update?.(dt); } }
      else if (kulisse.world && !baut && stage.world === kulisse.world && !menu?.deckt) { kulisse.frame(dt); stage.frame(dt, kulisse); }
      klang.update(dt);
    } catch (err) { if (st.letzter !== err.message) { st.letzter = err.message; console.error(err); fehler.push(String(err.stack || err).slice(0, 600)); } }
  };
  requestAnimationFrame(bild); const ruht = () => game.pauseBeiFokusverlust(); addEventListener('blur', ruht); document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) ruht(); });
  // Aufziehen auf dem Trackpad vergrößert nie die Seite, auch nicht über Menü und Oberfläche. Die Leinwand wertet dieselben Ereignisse selbst aus
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false, capture: true }); addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false, capture: true });

  let nachAbnahme = false; try { nachAbnahme = abnahmeSichtbar() && sessionStorage.getItem('mk.abnahme') === '1'; sessionStorage.removeItem('mk.abnahme'); if (nachAbnahme) sessionStorage.removeItem('mk.weiter'); } catch { /* ohne Merker */ }
  if (abnahme && ((abnahmeSichtbar() && window.__abnahmeStart) || nachAbnahme || q.has('abnahme') || q.has('rundgang'))) { sag(0.65, 'Abnahme-Station wird vorbereitet'); await abnahme.starte(q.get('station') || q.get('abnahme')); sag(1, 'Bereit'); aufziehen(); st.ready = true; return; }
  const film = q.get('film');
  if (q.get('direkt') === 'mission' && q.get('id') === 'p01' && ['hof', 'tusche', 'spiel', 'nah'].includes(film)) {
    window.szenen.probe = { id: 'p01.auftakt', ersteProbe: film === 'hof' || film === 'tusche',
      zweiteProbe: film === 'spiel', stimmung: film === 'tusche' ? 'stundenbuch' : null };
  }
  if (q.has('direkt')) { stage.quick = !q.has('alles'); const { schnellstart } = await import('./schnellstart.js'); const setup = await schnellstart(q.get('direkt'), q); aufziehen(); await game.start(setup); st.ready = true; return; }
  // Nach dem Laden eines neuen Stands geht die gesicherte Partie gleich weiter, ohne Umweg über das Hauptmenü. Sobald der Spielstand bekannt ist, erscheint sein eigener Landbrief
  { const ab = game.on('loading', o => { if (o) sag(0.3 + 0.7 * o.p, o.txt); }), weiter = await bauhuette?.weiter(); ab(); if (weiter) { sag(1, 'Bereit'); aufziehen(); st.ready = true; return; } }
  sag(schauburg ? 0.5 : 0.9, 'Der Wegweiser wird aufgestellt'); await luft();
  menu?.open('start');
  if (schauburg) await zeigKulisse((p, t) => sag(0.5 + 0.5 * p, t));
  // R kann auch noch während des Kulissenaufbaus gedrückt worden sein.
  if (abnahme && abnahmeSichtbar() && window.__abnahmeStart) {
    try { sessionStorage.removeItem('mk.abnahme'); } catch { /* ohne Merker */ }
    menu?.close();
    await abnahme.starte();
  }
  sag(1, 'Bereit'); aufziehen(); st.ready = true;
}
los().catch(e => { console.error(e); fehler.push(String(e.stack || e)); st.fehlschlag = e.message; schlimm('Das ging schief', 'Beim Start ist ein Fehler passiert: ' + e.message); });
