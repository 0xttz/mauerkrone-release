// Je Kapitel gilt der letzte Sieg. Kapitel IX führt sein eigenes Buch in Game.verbuche.
const K = 'mauerkrone.buch';
export function buch() { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch { return {}; } }
export function merke(m, b) {
  if (!m?.spielmittel || !m.kapitel || !b) return;
  const anfang = `kap${m.kapitel}.`;
  const neu = Object.entries(b).filter(([k]) => k.startsWith(anfang));
  if (!neu.length) return;

  // Der Spielstand kann ältere Antworten anderer Kapitel enthalten. Nur das eigene
  // Kapitel ersetzen, damit auch übersprungene Fragen des früheren Siegs entfallen.
  const stand = { ...buch() };
  for (const k of Object.keys(stand)) if (k.startsWith(anfang)) delete stand[k];
  // Bei Fristablauf zählt die Antwort. Die Markierung gehört nur zur laufenden Partie.
  for (const id of Object.keys(m.fragen || {})) delete stand[id + '.stumm'];
  for (const [k, v] of neu) stand[k] = v;
  try { localStorage.setItem(K, JSON.stringify(stand)); } catch { /* ohne Ablage weiterspielen */ }
}
