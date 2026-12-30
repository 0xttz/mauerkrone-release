// Herrschaftsfarben. Index = player.color. Pflanzenfarben nach docs/KUNST.md Abschnitt 4: gedeckt, aber so weit auseinander, dass zwei Heere aus der Spielkamera auf einen Blick zu trennen sind. Nach jeder Aenderung alle 28 Paare messen: tools/kunst/heere.mjs, Messlatte 3.
export const TEAM = [
  { id: 'lasur', n: 'Waidblau', hex: '#1d5a80', fahne: '#2f6f9e' }, { id: 'zinnober', n: 'Krapprot', hex: '#9a241f', fahne: '#bd382d' }, { id: 'moos', n: 'Waldgrün', hex: '#3f7426', fahne: '#58913f' }, { id: 'safran', n: 'Waugelb', hex: '#d2ae30', fahne: '#dcbd3d' },
  { id: 'purpur', n: 'Flechtenviolett', hex: '#6f2f72', fahne: '#935196' }, { id: 'kupfer', n: 'Kalkweiß', hex: '#dedbcd', fahne: '#dedbcd' }, { id: 'rost', n: 'Rostbraun', hex: '#6a4a16', fahne: '#a67a3a' }, { id: 'kohle', n: 'Kohleschwarz', hex: '#0f0f10', fahne: '#2a2929' },
  // drei weitere, damit jeder der zehn Burgherren seine eigene hat und Waidblau dem Spieler bleibt: Eberwin, Irmhild, die Zwieselbrüder (der Färber war müde: einer wollte Rot, einer Weiß)
  { id: 'gruenspan', n: 'Grünspan', hex: '#3b9a92', fahne: '#4fb3a8' }, { id: 'reif', n: 'Reifblau', hex: '#8db0c9', fahne: '#a4c6dc' }, { id: 'rosenkrapp', n: 'Rosenkrapp', hex: '#c9787c', fahne: '#d98c8f' },
];
// fahne: hellerer Ton fuer Fahnen und Banner an Bauten. Das Tuch haengt oft im Gegenlicht und muss aus der Spielkamera den Herrn verraten.
export const teamHex = c => (typeof c === 'string' ? c : TEAM[(c ?? 0) % TEAM.length].hex);
