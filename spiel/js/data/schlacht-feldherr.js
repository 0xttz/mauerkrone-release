// Schlacht, Teil Feldherr (Paket S3b): was ein Burgherr im Feld beherrscht, Treffen, Reserve, Flanke, Rückzug. Gelesen über SCHLACHT.FELDHERR aus js/data/schlacht.js.
// Zeiten in Takten (10 = 1 s), Strecken in Kacheln, Kräfte als Verhältnis eigene zu fremde.
export const FELDHERR = {
  // Können = skill der Stufe (0,25 | 0,55 | 0,85 | 1) + mal × (Wesenszug − 0,5). Ab der Schwelle beherrscht er es. Gemächliche Burgherren beherrschen nichts davon und stürmen einfach.
  KANN: {
    treffen: { ab: 0.4 },                             // Fußvolk vorn, Schützen dahinter, erst schießen, dann anlaufen
    spiesse: { ab: 0.5 },                             // Reiter meiden stehende Spieße
    zurueck: { ab: 0.5, zug: 'defend', mal: 0.3 },    // bricht eine verlorene Schlacht ab
    reserve: { ab: 0.65, zug: 'wait', mal: 0.4 },     // hält ein Treffen zurück
    flanke: { ab: 0.65, zug: 'aggro', mal: 0.3 },     // umgeht mit dem schnellsten freien Verband
    abloesen: { ab: 0.8, zug: 'wait', mal: 0.2 },     // nimmt ein wankendes Fähnlein aus der Reihe, sobald die Reserve steht
  },
  TAKT: 4,                         // so viele Sekunden braucht der langsamste Burgherr höchstens für eine Entscheidung (sonst react der Stufe)

  // ---------- Wann er führt ----------
  HEER: 8, FEIND: 5, ANTEIL: 0.15, // ab so vielen eigenen und fremden Leuten im freien Feld, die Fremden mindestens so stark wie dieser Anteil
  SICHT: 30, FERTIG: 40,           // Umkreis der Lage. So lange kein Feind mehr zu sehen: Das Heer geht an den Feldzug zurück
  LAGER: 0.35,                     // am Belagerungslager erst gegen einen Ausfall in dieser Stärke

  // ---------- Gliederung ----------
  ORDNEN: 11,                      // näher am Feind wird nicht mehr umgestellt
  RESERVE: { anteil: 0.2, min: 6, ab: 14, nebenFluegel: 26, weit: 6 }, // Teil des Fußvolks, kleinste Zahl, ab so viel Fußvolk (geht schon ein Teil in die Flanke: ab nebenFluegel), so weit hinter dem Vordertreffen
  FLUEGEL: { anteil: 0.35, min: 6, ab: 14, auch: 40 }, // ohne Reiter umgeht dieser Teil des Fußvolks, die Schnellsten. Ab so viel Fußvolk auch neben Reitern
  SCHUETZEN: 3,                    // so weit hinter dem letzten Glied des Vordertreffens
  FOLGT: 5,                        // Schützen und Reserve rücken nach, wenn sie so weit von ihrem Platz sind
  HITZIG: 0.7,                     // ab dieser Angriffslust setzt das Vordertreffen von selbst nach

  // ---------- Stehen oder angreifen ----------
  MUT: { grund: 0.95, aggro: 0.6, fluegel: 0.25 },     // greift an ab diesem Kräfteverhältnis, je Angriffslust weniger, mit einem Flügelverband weniger
  GEDULD: { grund: 100, wait: 200 },                   // so lange steht er höchstens vor einem Feind, der nicht kommt
  GEGENSTOSS: 2.5,                 // erst so nah schlägt das Vordertreffen von sich aus los. Bis dahin steht es geschlossen vor seinen Schützen: Wer dem Feind entgegenläuft, verliert Ordnung und Deckung. Spieße bleiben ganz stehen, solange er Reiter hat
  LAEUFT: 14,                      // so viele Kacheln weiter weg gilt ein fliehender Gegner bei der Wahl des nächsten
  RESERVE_AB: { moral: 45, zeit: 250, flanke: 11 },    // Reserve greift ein: Moral eines Fähnleins vorn darunter, so lange im Gedränge, Feind so nah in der Flanke
  UMGEHEN: { seit: 4, neben: 4, hinter: 3, nah: 3, frei: 8, gebunden: 0.5, vor: 6, schon: 0.7, warten: 80 }, 
  // seit: so weit neben der eigenen Linie wartet der Flügel. neben: so weit neben den feindlichen Flügel geht er dann, Reiter gegen Spieße noch hinter weiter in den Rücken. nah: ab hier stürmt er. frei: Er nimmt die Seite, an der in diesem Umkreis weniger andere Feinde stehen
  // gebunden: Er geht los, sobald dieser Anteil des feindlichen Fußvolks ficht oder näher als vor an der Front ist, spätestens warten nach dem Aufprall. schon: Steht er so weit seitlich (Sinus des Winkels), spart er sich den Umweg
  SPIESS: 0.5,                     // ab diesem Anteil Spießträger gilt ein stehender Verband für Reiter als Wand
  ABLOESEN: 42,                    // wankt ein Fähnlein im Gedränge darunter, geht es hinter die Schützen
  WIEDER: 50,                      // mit dieser Moral darf ein gesammelter Verband wieder nach vorn

  // ---------- Abziehen ----------
  AB: { grund: 0.55, aggro: 0.3 }, // unter diesem Kräfteverhältnis bricht er ab, je Angriffslust später
  ABZUG: { weit: 22, min: 200, frei: 18, wieder: 0.8, ruhe: 600 }, // Weg, Mindestdauer, so weit muss der Feind weg sein, Verhältnis für einen neuen Angriff, so lange greift er sonst nicht mehr an
  BLOSS: 22,                       // Umkreis, in dem nur noch Schützen ohne Deckung stehen: Dann greift er an, statt zu gehen
  SCHEINFLUCHT: { nach: 40, sperre: 700, moral: 45 }, // nach so viel Gedränge, höchstens so oft, nur mit dieser Moral. Strecke steht in BRAUCH.scheinflucht

  // ---------- Feldschlacht (js/sim/field-plan.js): Dorfwache und Planwechsel nach einem gescheiterten Sturm ----------
  FELD: {
    WACHE: { anteil: 0.05, x: 72, plain: 56, dorf: 46, weit: 13, reiter: 22, luecke: 16 },
    // So ein Teil des Heeres bleibt als Spießwache vor dem eigenen Dorf (Mitte bei z = dorf), nur auf der Ebene (Posten plain): An der Furt hält schon der Fluss Reiter auf. Der Posten liegt am Rand des Dorfes, sonst wäre es eingenommen, ehe sie ficht.
    // weit: So nah am Dorf geht sie auf Eindringlinge los, auf einen Reitertrupp ab MIN Leuten schon ab reiter. luecke: Weicht in diesem Umkreis ein Fähnlein, tritt sie an seine Stelle
    ABGEWIESEN: { rest: 0.72, unter: 0.8, wende: 300, vor: 8, raum: 17 }, // Sturm gescheitert: höchstens dieser Rest der Angriffsstärke, dazu so viel schwächer als alles, was er sieht, frühestens so lange nach dem Aufbruch. vor: Sein Fußvolk steht dabei im Mittel so weit vor der Sammellinie. raum: So weit davor steht das gesehene feindliche Fußvolk im Mittel mindestens, sonst setzt es schon selbst nach
    SAMMELN: { min: 200, max: 450, bereit: 0.7, nah: 7 }, // so lange ordnet er sich auf der eigenen Seite. bereit: Teil der Fähnlein, der dazu am Platz stehen muss
    ABWARTEN: 350,                 // so lange steht er dort höchstens. Bei 600 stand die Schlacht über 40 s still, wenn er schwächer ist und kein Fähnlein ficht
    LINIE: { ford: 58, plain: 60, schuetzen: 7, reiter: 27, seit: 5, neben: 8 }, // Sammellinie: z des Fußvolks, Schützen dahinter, Reiter außen, Abstand der Fähnlein von der Straße
    HOECHST: 2,                    // so oft bricht er einen Sturm ab
    // Furt: Steht drüben eine wartende Linie mit Schützen, bleibt sein Fußvolk so lange am eigenen Ufer, die Schützen ziehen vor und schießen. Dann bläst er zum Sturm, sofort, wenn die Linie sich rührt
    BESCHUSS: { dauer: 60, bis: 420 }, // bis: nur in der Eröffnung
    // Reiter reiten nicht in eine wartende Linie. Beim ersten Sturm bleiben sie als Rückhalt am Ufer, danach nur, bis das eigene Fußvolk ficht, und gehen dann außen herum. Höchstens warten nach dem Aufbruch. breit: so weit neben ihrer Gasse zählt ein Verteidiger als Sperre
    // west, ost: Rand der Furt am Südufer (x, z), dort kommen sie an Land. aussen: so weit neben der Straße reiten sie vorbei. frei: Steht auf dem Weg vom Rand dorthin jemand so nahe, ist die Seite zu. Dann wechseln sie auf die andere, sind beide zu, bleiben sie Rückhalt
    UMRITT: { warten: 900, breit: 10, west: [61, 77], ost: [88, 74], aussen: 26, frei: 6 },
    // Ebene: So lange ficht sein Fußvolk schon, ehe die Reiter vom Flügel in Flanke und Schützen reiten. Bis dahin stehen sie sichtbar neben der Linie, rund 8 s. nah: Geht jemand so nahe auf sie zu, warten sie nicht, ebenso wenig, wenn Reiter sie außen umgehen. Steht der Feind in ihrem Dorf, reiten sie dorthin. Wer nur dasteht, zählt nicht. bis: danach auch nicht mehr. seit: so weit neben dem gesehenen Ende der Linie stellen sie sich auf, höchstens weit neben der Straße. hoechst: So lange stehen sie dort höchstens, auch wenn ihr Fußvolk nie lange genug ficht
    FLANKE: { warten: 130, hoechst: 140, nah: 8, bis: 900, seit: 8, weit: 44 },
  },
};
