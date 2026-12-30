// Texte der Besatzung und Bausteine für Tagebuch und Abrechnung. Reine Daten und Textfunktionen, ohne DOM.
export const wahl = (L, n) => L[Math.abs(n | 0) % L.length];
const EINS = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'], ZEHN = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
// 311 → „dreihundertelf“, wie in der Rechnung ausgeschrieben. ein = Form der bloßen Eins: 'ein', 'eine', 'einen'
export function zahlwort(n, ein = 'eins') {
  n = Math.round(n); if (n < 0) return 'minus ' + zahlwort(-n, ein); if (n === 1) return ein; if (n < 20) return EINS[n]; if (n < 100) { const e = n % 10; return (e ? (e === 1 ? 'ein' : EINS[e]) + 'und' : '') + ZEHN[(n / 10) | 0]; }
  if (n < 1000) { const h = (n / 100) | 0, r = n % 100; return (h === 1 ? 'ein' : EINS[h]) + 'hundert' + (r ? zahlwort(r) : ''); } if (n < 1e6) { const t = (n / 1000) | 0, r = n % 1000; return (t === 1 ? 'ein' : zahlwort(t).replace(/eins$/, 'ein')) + 'tausend' + (r ? zahlwort(r) : ''); } return String(n);
}
export const gross = s => s.charAt(0).toUpperCase() + s.slice(1);
const n1 = (n, e, m) => (n === 1 ? e : `${n < 13 ? zahlwort(n) : n} ${m}`), N1 = (n, e, m) => gross(n1(n, e, m));

export const MELD = {
  kahnLos: 'Husmann nimmt das Gold und fragt nicht. Morgen früh, wenn nichts dazwischenkommt.',
  kahn: ['Der Kahn war da. Neunzig Brote und ein Hering, der auf keiner Liste steht.', 'Der Kahn war da. Neunzig Brote. Eins ist nass geworden, das bekommt der Koch.', 'Der Kahn war da. Husmann sagt, auf der anderen Seite schlafen sie im Stehen.'],
  wund: 'Heinrich von Plauen ist schwer verwundet. Man trägt ihn ins Hochschloss.',
  wundRede: ['Stillhalten, Herr. Neun Stiche. Ihr habt dreimal geflucht, also lebt Ihr. Draußen fragen sie schon, ob es stimmt.', 'Wieder Ihr. Ich habe das Garn vom letzten Mal aufgehoben. Die Männer haben gesehen, wie man Euch hereingetragen hat. Das heilt langsamer.', 'Herr, ich nähe inzwischen auf Genähtem. Bleibt liegen. Es wäre gut, wenn draußen jemand sagt, dass Ihr noch atmet.'],
  schwach: 'Seit Tagen zu wenig im Topf. Den Leuten werden die Arme schwer.', leer: 'Der Speicher ist leer. Heute gab es für die meisten nichts.',
  knapp: t => (t < 1 ? 'Morgen ist der Speicher leer.' : `Der Vorrat reicht noch ${t < 2 ? 'einen Tag' : `für ${zahlwort(Math.floor(t))} Tage`}.`),
  ruhr: 'Die Ruhr ist in der Burg. Wer sie hat, liegt in der Firmarie und kann nicht kämpfen.', krank: (n, da) => `${N1(n, 'Einer', 'Leute')} mit der Ruhr in die Firmarie.${da > n ? ` Dort liegen jetzt ${da}.` : ''}`,
  fort: n => `${N1(n, 'Einer ist', 'Leute sind')} in der Nacht aus der Burg verschwunden.`, sold: g => `${g} Gulden ausgeteilt. Man zählt nach, und man bleibt.`,
  ration: ['Ab heute wieder volle Ration.', 'Ab heute halbe Ration.', 'Ab heute Roggen, in Wasser gekocht. Sonst nichts.'],
  taub: [n => `${N1(n, 'Ein Schiffskind hört', 'Schiffskinder hören')} den Ruf nicht und ${n === 1 ? 'schlägt' : 'schlagen'} weiter zu.`, n => `${N1(n, 'Ein Schiffskind will', 'Schiffskinder wollen')} noch nicht heim. Man hat Arbeit und Mühe mit ihnen.`, n => `Das Horn ruft. ${N1(n, 'Ein Schiffskind hält', 'Schiffskinder halten')} es für ein anderes Horn.`],
};

// ---------- Die Zeile aus der eigenen Partie im Tagebuch ----------
export function zeileTag(x) {
  if (!x) return 'Für diesen Tag ist die Seite leer geblieben.'; const L = [];
  if (x.ausf) L.push(x.ausf === 1 ? (x.gut ? 'Ein Ausfall, er gelang.' : 'Ein Ausfall, er brachte nichts ein.') : `${gross(zahlwort(x.ausf))} Ausfälle, davon gelungen: ${zahlwort(x.gut)}.`); if (x.br) L.push(x.br === 1 ? 'Die Mauer ist an einer Stelle gefallen.' : `Die Mauer ist an ${zahlwort(x.br)} Stellen gefallen.`);
  L.push(x.tot ? `${N1(x.tot, 'Einer', 'der Unseren')} gefallen${x.feind ? `, drüben ${x.feind}` : ''}.` : x.feind ? `Drüben ${x.feind} gefallen, bei uns niemand.` : 'Niemand gefallen.'); if (x.neu) L.push(`${N1(x.neu, 'Einer', 'Leute')} neu in der Firmarie.`); if (x.ruhr) L.push(`${N1(x.ruhr, 'Einer', 'Leute')} dort gestorben.`); if (x.hunger) L.push(`${N1(x.hunger, 'Einer', 'Leute')} verhungert.`); if (x.fort) L.push(`${N1(x.fort, 'Einer', 'Leute')} in der Nacht davongegangen.`);
  return L.join(' ');
}
export const KOST = ['volle Ration', 'halbe Ration', 'Roggenbrei'];
export const mutWort = m => (m >= 80 ? 'zuversichtlich' : m >= 60 ? 'gefasst' : m >= 45 ? 'müde, aber fest' : m >= 30 ? 'unruhig' : m >= 15 ? 'verzagt, nachts gehen Leute' : 'am Ende');
export const SIEGEL = { v: { n: 'verbürgt', d: 'So steht es in zeitnahen Quellen oder in der Forschung.' }, e: { n: 'man erzählt', d: 'Überliefert, aber ausgeschmückt, spät oder nur einmal bezeugt.' }, d: { n: 'dazuerfunden', d: 'Von uns. Es könnte so gewesen sein, belegt ist es nicht.' } };

// ---------- Namen ----------
// Für die Gefallenen: gebräuchliche Vornamen um 1400 mit Handwerk oder Herkunft. Die Verbindung ist ausgewürfelt, die Seite sagt das dazu.
const VOR = ['Hans', 'Niclas', 'Peter', 'Jorge', 'Mattis', 'Steffan', 'Merten', 'Jocob', 'Lorenz', 'Michel', 'Paul', 'Augustin', 'Gregor', 'Thomas', 'Caspar', 'Herman', 'Heincz', 'Tideman', 'Wenczlaw', 'Andris', 'Symon', 'Bartolt', 'Hannus', 'Cuncze', 'Ditterich', 'Gerke', 'Claus', 'Albrecht', 'Bernt', 'Urban'];
const LAND = ['von Elbing', 'von Thorn', 'von der Mewe', 'aus Schlochau', 'von Konitz', 'aus dem Werder', 'von Dirschau', 'aus Schlesien', 'von Braunsberg', 'aus Meißen', 'der Schmied', 'der Zimmermann', 'der Böttcher', 'der Bäcker', 'der Schütze', 'der Lange', 'der Junge', 'der Fuhrmann', 'von Tuchel', 'aus Schwetz'], SEE = ['aus Danzig', 'von der Lastadie', 'aus Hela', 'der Steuermann', 'der Segelmacher', 'von der Brücke', 'der Bootsmann', 'aus Putzig', 'der Ankerschmied', 'mit dem Tau'];
const mix = (a, b) => { let h = Math.imul(a ^ (b * 7919), 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 1; };
// Zwei mit demselben Namen gab es oft, in der Liste sollen es trotzdem zwei Menschen sein
export const namenListe = L => { const da = new Map(); return L.map(nameVon).map(n => { const k = (da.get(n) || 0) + 1; da.set(n, k); return k === 1 ? n : k === 2 ? `noch ein ${n}` : `und wieder ein ${n}`; }); };
export const nameVon = ([id, , sk, , , nam]) => nam || `${wahl(VOR, mix(id, 1))} ${sk ? wahl(SEE, mix(id, 2)) : wahl(LAND, mix(id, 3))}`;
export const WIE = { kampf: 'gefallen', ruhr: 'an der Ruhr gestorben', hunger: 'verhungert', flucht: 'auf der Flucht erschlagen' };
