// Dev-Modus gilt für dieses Geräteprofil. ?dev=1 oder ?dev=0 hat nur für den aktuellen Aufruf Vorrang.
import { ABNAHME } from '../data/abnahme.js';

function amStart() {
  const dev = new URLSearchParams(globalThis.location?.search).get('dev');
  if (dev !== null) return dev === '1';
  try {
    const gemerkt = localStorage.getItem('mk.dev');
    if (gemerkt === '1') return true;
    if (gemerkt === '0') return false;
  } catch { /* Ohne Speicher gilt der Standard. */ }
  // In der Dev-Mac-App ist der Abnahme-Rundgang standardmäßig sichtbar; in Freigabe-App und Browser bleibt er hinter Shift+D.
  if (globalThis.__freigabe) return false;
  return !!globalThis.__app;
}

let aktiv = amStart();
export const abnahmeSichtbar = () => aktiv && ABNAHME.aktiv;
export function entwicklerWechsel() {
  aktiv = !aktiv;
  try {
    if (aktiv) localStorage.setItem('mk.dev', '1');
    else if (globalThis.__app) localStorage.setItem('mk.dev', '0');
    else localStorage.removeItem('mk.dev');
  } catch { /* Ohne Website-Daten gilt der Modus bis zum nächsten Start. */ }
}

export const frei = e => !e.defaultPrevented && !e.repeat && !e.isComposing && !e.metaKey && !e.ctrlKey && !e.altKey &&
  !e.target?.closest?.('input, textarea, select, [contenteditable], [role="textbox"]');
