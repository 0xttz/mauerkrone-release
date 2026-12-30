// Schlussabrechnung und „Was stimmt?“ je Kapitel. posten: Funktionen, die aus den Kennzahlen (bilanz() in js/sim/besatzung.js, dazu win, flags) eine Zeile machen oder null
import { zahlwort } from './texte.js';
import { QUELLEN } from './tagebuch-1410.js';
const z = n => (n < 1000 ? zahlwort(n) : new Intl.NumberFormat('de-DE').format(n)), stueck = (n, eins, viele) => (n === 1 ? eins : `${z(n)} ${viele}`), keiner = n => (n === 1 ? 'einer' : n ? z(n) : 'keiner');
export const ABRECHNUNG = {
  mb9: {
    titel: 'Abrechnung über siebenundfünfzig Tage', wer: 'Geführt von Mechthild, Schreiberin.',
    posten: [
      () => 'Item eine Stadt, verbrannt.',
      b => (b.flags.bruecke ? 'Item eine Brücke, verbrannt. Die eigene.' : null),
      b => (b.flags.loch ? 'Item ein Loch in der Mauer, geflickt mit Eichenbalken.' : 'Item ein Loch in der Mauer, offen geblieben.'),
      b => (b.sk0 ? `Item ${stueck(b.sk0, 'ein Schiffskind', 'Schiffskinder')}, davon zurückgekommen ${b.sk ? z(b.sk) : 'keins'}.` : null),
      b => `Item ${stueck(b.mann0, 'ein Mann', 'Mann')} zum Verteidigen, davon gefallen ${keiner(b.gefallen)}${b.gestorben ? `, an der Ruhr gestorben ${keiner(b.gestorben)}` : ''}${b.verhungert ? `, verhungert ${keiner(b.verhungert)}` : ''}${b.fort ? `, nachts gegangen ${keiner(b.fort)}` : ''}.`,
      b => (b.flags.verwundet ? (b.flags.verwundet === 1 ? 'Item Plauen, einmal zusammengenäht. Neun Stiche.' : `Item Plauen, ${b.flags.verwundet === 2 ? 'zweimal' : 'dreimal und öfter'} zusammengenäht. Das Garn ist aufgebraucht.`) : null),
      b => (b.genesen ? `Item ${stueck(b.genesen, 'ein Kranker', 'Kranke')}, wieder aufgestanden.` : null),
      b => (b.ausf ? `Item ${stueck(b.ausf, 'ein Ausfall', 'Ausfälle')}, davon gelungen ${keiner(b.gut)}.` : 'Item Ausfälle, keine. Die Seeleute haben sich beschwert.'),
      b => (b.br ? `Item die Mauer, gefallen an ${b.br === 1 ? 'einer Stelle' : z(b.br) + ' Stellen'}.` : 'Item die Mauer, steht.'),
      b => (b.feind ? `Item Feinde, ${z(b.feind)}. Auch deren Mütter führen Buch.` : null),
      b => (b.flags.wBieten ? 'Item ein Angebot, drei Länder. Nicht angenommen.' : b.flags.wStolz ? 'Item ein Stuhl im Lager des Königs, leer geblieben.' : null),
      b => (b.flags.wKranke ? 'Item ein Kessel Fleisch, der letzte. Den Kranken.' : b.flags.wMauer ? 'Item ein Kessel Fleisch, der letzte. Der Mauer.' : null),
      b => (b.flags.meister ? 'Item ein Büchsenmeister, ohne Zehen. Kann bleiben.' : b.flags.wZu ? 'Item ein Paar Schuhe, vorn ausgestopft. Niemand hat danach gefragt.' : null),
      b => { const v = b.vorrat; return v.cheese || v.meat || v.bread ? `Item übrig: ${[v.bread && `Brot, ${z(v.bread)}`, v.cheese && `Käse, ${z(v.cheese)} Laib`, v.meat && `Fleisch, ${z(v.meat)} Stück`].filter(Boolean).join('. ')}.` : 'Item übrig: Roggen im Topf, sonst nichts.'; },
      b => `Item Gulden in der Truhe, ${b.gold ? z(b.gold) : 'keine'}.`,
      b => (b.win ? `Item Mut. Lässt sich nicht zählen. Es war gerade genug.` : 'Item Mut. Lässt sich nicht zählen. Es war nicht genug.'),
    ],
    summe: b => (b.win ? 'Summa: ein Haus. Es steht.' : `Summa: ein Haus, verloren am ${b.tag === 1 ? 'ersten' : b.tag + '.'} Tag.`),
    stimmt: [
      { s: 'v', q: 'P', t: 'Vierhundert Danziger Seeleute mit Äxten kamen in die Burg. Der Chronist lobt sie und klagt, dass sie nach dem Ausfall nicht zurückwollten.' },
      { s: 'v', q: 'DP', t: 'Plauen ließ die eigene Stadt niederbrennen, damit der König darin keine Deckung findet. Rathaus und Pfarrkirche blieben stehen.' },
      { s: 'e', q: 'DH', t: 'Das offene Loch in der Mauer am ersten Abend und die verbrannte Brücke in derselben Nacht.' },
      { s: 'e', q: 'P', t: 'Der Büchsenmeister ohne Zehen. Zeitnah aufgeschrieben, aber nur einmal.' },
      { s: 'v', q: 'DP', t: 'Plauen bot dem König Pommerellen, das Kulmer und das Michelauer Land. Die Antwort war: erst die Burg.' },
      { s: 'e', q: 'O', t: 'Der Schiffer Heinrich Husmann aus Elbing trug heimlich Briefe in die Burg. Dass er auch Brot brachte und was es kostete, haben wir dazuerfunden.' },
      { s: 'd', t: 'Der letzte Kessel Fleisch, der leere Stuhl und die Schuhe vor dem Tor. Meister Wachsmut, die Ruhr und der Knecht mit dem Auftrag zum Brandstiften stehen in den Quellen.' },
      { s: 'v', q: 'DP', t: 'Der König ging am 19. September. Niemand hat die Burg befreit. Sie war nur noch nicht gefallen.' },
      { s: 'e', q: 'D', t: 'Fünfzehn Tage Frist, der Pfarrer mit dem Gold, zwei Hammel und drei Speckseiten.' },
      { s: 'v', q: 'LH', t: 'In Wahrheit waren es viel mehr Leute: Forscher rechnen heute mit 2.500 bis 3.000 in der Burg, die Chroniken mit bis zu 15.000.' },
      { s: 'd', t: 'Mechthild und alles, was sie denkt. Der Älteste der Schiffskinder. Die Namen der Gefallenen: Vornamen und Berufe passen in die Zeit, die Menschen dazu haben wir erfunden.' },
      { s: 'd', t: 'Die sieben Stürme an festen Tagen und wer sie führte. Überliefert sind Beschuss, Ausfälle und viel Warten. Die Ruhr beginnt bei uns einige Wochen zu früh.' },
    ],
    quellen: 'PDLH'.split('').map(k => QUELLEN[k]),
  },
};
