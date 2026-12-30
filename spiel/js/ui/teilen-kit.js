// Gemeinsames Werkzeug für alles Zeigen und Teilen (Fotomodus, Zeitraffer, Burgduell): Dateien sichern und öffnen, die Bühne freiräumen, Tasten an sich ziehen.
//   const o = await sichern(blob, 'Burg.jpg') normaler Download, o = { name, ort }: im Browser „Downloads“, in der Mac-App „Bilder/Mauerkrone“. Wirft mit einem Satz für den Spieler, wenn es nicht geklappt hat
//   IM_FINDER, imFinder()                    nur in der Mac-App: zuletzt gesicherte Datei im Finder zeigen
//   await oeffnen('.burg')                   eine Datei auswählen, null bei Abbruch. Muss direkt aus einem Klick heraus gerufen werden
//   const frei = freieBuehne(game, { ende }) hält die Partie an und blendet die Oberfläche aus; frei.zurueck() stellt alles wieder her
//   const los = tastenfang((e, runter) => …) alle Tasten gehen nur noch hierher, bis los() gerufen wird. Cmd- und Strg-Kürzel bleiben beim Browser und erreichen das Spiel nicht, die Eingabetaste bleibt frei
import { SEASONS } from '../data/balance.js';

// Was schon fertig ist und im Spiel angeboten wird. Was hier fehlt, taucht in keinem Menü auf
export const FERTIG = { foto: true, chronik: false, zeitraffer: false, fehde: false };

// ---------- Aussehen: eigene CSS-Dateien erst laden, wenn man sie braucht ----------
const blaetter = new Map();
export function stil(pfad) {
  if (!blaetter.has(pfad)) blaetter.set(pfad, new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../' + pfad, import.meta.url).href; l.onload = () => ok(true); l.onerror = () => { blaetter.delete(pfad); l.remove(); console.warn('Fehlt: ' + pfad); ok(false); }; document.head.append(l); }));
  return blaetter.get(pfad);
}

// ---------- Dateien ----------
// Namen, die jedes Betriebssystem und jeder Nachrichtendienst verträgt. Umlaute bleiben
export const dateiname = (name, endung) => (String(name).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).trim() || 'Mauerkrone') + '.' + endung;
export const IM_FINDER = !!globalThis.__app; // die Mac-App setzt __app vor dem ersten Skript
export const imFinder = () => (IM_FINDER ? fetch('/bauhuette/zeige').then(r => r.ok, () => false) : Promise.resolve(false));
export function sichern(blob, name) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.style.display = 'none'; setTimeout(() => URL.revokeObjectURL(u), 120000);
  const los = () => { document.body.append(a); a.click(); a.remove(); }; if (!IM_FINDER) { los(); return Promise.resolve({ name, ort: 'Downloads' }); }
  // Die App schreibt selbst und meldet das Ergebnis als Ereignis „gespeichert“
  return new Promise((ok, no) => { const weg = () => { clearTimeout(t); removeEventListener('gespeichert', h); }, h = e => { weg(); const d = e.detail || {}; if (d.fehler) no(new Error('Die Datei ließ sich nicht ablegen: ' + d.fehler)); else ok({ name: d.name || name, ort: d.ort || 'Bilder/Mauerkrone' }); }, t = setTimeout(() => { weg(); no(new Error('Die Mac-App hat das Sichern nicht bestätigt. Vermutlich ist sie noch nicht auf dem neuesten Stand.')); }, 20000 + blob.size / 5000); addEventListener('gespeichert', h); los(); });
}
export function oeffnen(accept = '') {
  return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.style.display = 'none'; const fertig = f => { i.remove(); ok(f || null); }; i.addEventListener('change', () => fertig(i.files[0])); i.addEventListener('cancel', () => fertig(null)); document.body.append(i); i.click(); });
}
export const alsAdresse = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

// ---------- Bühne ----------
let frei = null; // höchstens einer hat die Bühne
// ende: wird gerufen, wenn das Spiel die Bühne zurückverlangt (Laden, neue Partie, Verlassen). Danach ist nichts mehr wiederherzustellen
export function freieBuehne(game, { ende } = {}) {
  if (frei) return null; const ui = document.getElementById('ui'), sicht = ui?.style.visibility || '', lief = !game.paused; game.paused = true; game.hover = null; document.activeElement?.blur?.(); if (ui) ui.style.visibility = 'hidden';
  const weg = []; const aus = () => { for (const f of weg) f(); weg.length = 0; if (ui) ui.style.visibility = sicht; frei = null; }, jaeh = () => { if (frei !== b) return; aus(); try { ende?.(); } catch (e) { console.error(e); } };
  const b = frei = { game, zurueck() { if (frei !== b) return; aus(); if (lief) game.paused = false; } }; weg.push(game.on('loading', o => { if (o) jaeh(); }), game.on('quit', jaeh)); return b;
}
export const buehneBelegt = () => !!frei;

// ---------- Tasten ----------
export function tastenfang(fn) {
  const h = e => {
    if (e.metaKey || e.ctrlKey) { e.stopImmediatePropagation(); if (e.type === 'keyup') fn(e, false); return; } // Cmd+Z darf im Spiel nichts zurücknehmen, der Browser behält seine Kürzel
    if (e.code === 'Enter' || e.target?.closest?.('input[type=text], input:not([type]), textarea, [contenteditable]')) return; // Eingabe gehört der Rückmeldung (und dem Knopf mit Fokus), Textfelder tippen selbst
    e.stopImmediatePropagation(); if (fn(e, e.type === 'keydown')) e.preventDefault();
  };
  addEventListener('keydown', h, true); addEventListener('keyup', h, true); return () => { removeEventListener('keydown', h, true); removeEventListener('keyup', h, true); };
}

// ---------- Worte ----------
export const zeitpunkt = w => { const t = w.time(); return `${SEASONS[t.season]} ${t.year}`; };
export const ortVon = game => game.setup?.mission?.n || game.world?.map?.name || 'Burg';
export const uhr = sek => `${Math.floor(sek / 60)}:${String(Math.floor(sek % 60)).padStart(2, '0')}`;
