// Namen für einfache Leute in den Preußen-Kapiteln, statt der oberdeutschen aus dem Firngau.
// Prußisch: aus Chronik und Urkunden (docs/research/preussen/06-schauplaetze.md 1.4), Träger und Herkunft hier erfunden. Leute des Ordens: nieder- und mitteldeutsche Namen, dazu Herkunftsorte der Siedler
const PR = ['Matto', 'Girdaw', 'Troppo', 'Tyrune', 'Schardimo', 'Butilabes', 'Kropelto', 'Posdraupote', 'Maudelo', 'Miligedo', 'Nalubo', 'Tirsko'], PO = ['aus Quednau', 'aus Kalgen', 'aus Sakkeim', 'aus Lipnick', 'aus Medenau', 'aus Rudau', 'vom Haff', 'vom Pregel', 'aus dem Moor', 'mit den zwei Hunden', 'der Jüngere', 'der Ältere', 'der Schweiger'];
const OR = ['Henning', 'Ludeke', 'Tideke', 'Hinrik', 'Johann', 'Klaus', 'Arnold', 'Gerhard', 'Konrad', 'Werner', 'Dietrich', 'Hartmut', 'Bertram', 'Volrad', 'Eckhart'], OO = ['aus Elbing', 'aus Lübeck', 'aus Magdeburg', 'aus Thorn', 'aus Kulm', 'aus Westfalen', 'aus Meißen', 'aus Halle', 'vom Harz', 'der Lange', 'der Rote'];
export function namePreussen(partei, id) { const [V, H] = partei === 'prussen' ? [PR, PO] : [OR, OO], n = Math.abs(id | 0); return `${V[(n * 7) % V.length]} ${H[(n * 5 + Math.floor(n / V.length)) % H.length]}`; }
// Meldungen der Simulation, die in den Kapiteln anders klingen müssen (kein Kuno, kein Volk, keine Mauer): [Text, Bild]
export const MELDUNG = {
  cartLost: ['Ein Wagen aus den Dörfern ist weg. Der Fahrer lebt, er ist zu Fuß.', 'warnung'], cartStuck: ['Ein Wagen aus den Dörfern findet keinen Weg zum Lager.', 'hinweis'],
  lordHurt: ['Du bist verwundet. Zurück hinter deine Leute!', 'angriff'], siteWon: ['Das Dorf gehört wieder zu euch und schickt Wagen.', 'hinweis'], siteLost: ['Ein Dorf schickt seine Wagen jetzt in die Burg.', 'warnung'],
};
