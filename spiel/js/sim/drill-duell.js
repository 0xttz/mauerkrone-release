// Selbst fechten: ein Zweikampf Mann gegen Mann in Nahansicht. Reine Rechnung, eigener Zufall, gleiche Eingabe = gleicher Verlauf.
//   const D = new Duell({ ich: { t, s, gr }, er: { t, s, gr }, stufe: 'lehrling' | 'geselle' | 'walpurgis', seed, bild, leben });   leben = Anteil der Lebenskraft zu Beginn (Gang um den Platz: GANG.leben)
//   D.eingabe({ hieb: true })      gedrueckt / false losgelassen; was fehlt, bleibt wie es war. Tasten: hieb, halt, abwehr, vor, zurueck, meister
//   D.schritt(dt) → [Ereignis…]    je Bild aufrufen, innen feste Schritte von 1/120 s; fuer Zeitlupe einfach ein kleineres dt geben
//   D.lage → { t, phase: 'gruss' | 'kampf' | 'ende', abstand, sieger, ich: Kaempfer, er: Kaempfer }
//     Kaempfer { x, hp, mhp, atem, lust, zustand, anim, animT, yaw, u, matt, offen, laden, wut }   x in Kacheln auf der Linie, 0 = Mitte, ich links mit Blick nach +x
//     zustand: gruss, hut, schritt, ausholen, laden, nachschwung, abwehr, getroffen, taumel, sieg, tot · u = 0..1 Fortschritt darin · matt = ausser Atem · offen = der naechste Treffer zaehlt doppelt
//     animT laeuft in der Zeit der Bewegung, nicht der Uhr: Der Aufprall liegt immer auf blow aus js/data/drill.js. Mit bild(truppe, bewegung, schule) → { dur, hit } trifft er das Bild genau
//   Ereignisse { k, t, wer: 'ich' | 'er', … }, wer = der Handelnde: los · ausholen { anim, zeit, meister } · laden · finte · treffer { schaden, wucht, doppelt, wuchtig, konter, meister } · abwehr { schaden, wucht } · versatz · daneben { grund: 'fern' | 'ausgewichen' }
//     taumel { grund: 'versatz' | 'deckung' } · ausser_atem · bei_atem · meisterstueck { n } · lust_voll · schritt { dir } · rand · ende { sieger, zeit, treffer, gegentreffer, versatz, grund: 'tot' | 'zeit' }
//   D.verlauf → wertung(verlauf), LEHRSTUECKE[i].pruef(verlauf); D.aufnahme() → JSON, Duell.aus(json) spielt genau dieselbe Fechtstunde bis zu diesem Augenblick nach
import { UNITS, MULT } from '../data/units.js';
import { GRADES, SCHOOLS, IMPACT, school, trained, traits } from '../data/drill.js';
import { reachOf, swing } from './army.js';
import { RNG } from '../core/rng.js';

const { min, max, abs, sqrt, round, PI } = Math, kl = (v, a, b) => (v < a ? a : v > b ? b : v), DT = 1 / 120, TASTEN = ['hieb', 'halt', 'abwehr', 'vor', 'zurueck', 'meister'], z2 = v => Math.round(v * 100) / 100;

// ---------- Stellschrauben. Alles, was die Truppen unterscheidet, kommt aus units.js und drill.js; hier steht nur, wie daraus ein Zweikampf wird ----------
export const DUELL = {
  hiebe: 17, mitte: 8, zug: 0.24, spanne: [9, 28],     // Treffer bis zum Sieg = hiebe · (Hiebe in der Schlacht / mitte) ^ zug, in dieser Spanne: Ungleiche bleiben ungleich, aber jeder hat eine Aussicht
  start: 2.6, eng: 0.62, rand: 3, gruss: 1.5, zeit: 120, // Abstand zu Beginn, engster Abstand, halbe Laenge des Kampfplatzes (Kacheln), Gruss und laengste Dauer (s)
  sicht: 0.28, vor: 0.05, satz: 0.32, luft: 0.12,      // kuerzestes Ausholen (s), Zuschlag auf blow, Ausfallschritt im Hieb und Nachsicht beim Abstand (Kacheln)
  halt: 0.5, voll: 0.45, lang: 1.3, wucht: 0.65,       // an diesem Anteil des Ausholens wartet der gehaltene Hieb, volle Wucht nach, laengstens (s), Zuschlag auf den Schaden bei voller Wucht
  fenster: 0.15, frisch: 0.45, doppelt: 2, doppeltWucht: 0.4, taumel: 0.85, offen: 1.3, // Versatz: Zeitfenster (s), so lange muss die Abwehr vorher geruht haben, Faktor des naechsten Treffers, so viel zaehlt Wucht dabei noch, Taumeln und Dauer der Bloesse (s)
  rest: 0.24, bruch: 0.95,                             // Schaden durch die Abwehr hindurch, Taumeln bei durchbrochener Abwehr
  atem: { hieb: 11, kette: 0.22, wucht: 16, finte: 4, abwehr: 8, halten: 2, vor: 2.5, zurueck: 7, meister: 6, ruhe: 0.35, zu: 25, matt: 21, heb: 18, wieder: 40, versatz: 14 }, // Kosten; kette = Aufschlag je Hieb ohne Pause; ruhe = Pause bis zum Verschnaufen (s), zu/matt = Rueckkehr je Sekunde, heb = so viel braucht der Matte, um die Deckung wieder zu heben, wieder = ab hier wieder bei Atem
  mattZeit: 1.6, ladeTreffer: 1.35, mattTreffer: 1.25, mattRest: 0.25, mattKraft: 0.45, // im Halten getroffen; ausser Atem: Ausholen dauert laenger, Treffer schmerzen mehr, die Abwehr haelt weniger, eigene Hiebe sind matt
  vorT: 0.2, vorL: 0.42, rueckT: 0.27, rueckL: 0.56, weg: [0.02, 0.17], // Schritte: Dauer, Laenge bei Tempo 2, unverwundbar von bis (s)
  steif: 0.24, steifJe: 0.055, steifMax: 0.85,         // aus dem Tritt nach einem Treffer: Grundwert und Zuschlag je Takt stagger
  puffer: 0.22, meister: 1.3,                          // so lange wird ein zu frueher Tastendruck gemerkt (s), Zuschlag auf das Meisterstueck
};
export const GANG = { leben: 0.6, siege: 2 }; // Zweikampf um den Platz: drei Gaenge, zwei gewinnen. Ein Gang ist kuerzer als ein Kampf auf Leben und Tod, damit alle drei zusammen so lange dauern wie einer
// Drei Stufen. Alle fechten nach denselben Regeln und mit denselben Zahlen; Lehrling und Geselle holen nur laenger aus.
// wert = Faktor der Wertung, tempo = Faktor aufs Ausholen, sieht = Verzoegerung (s) mit Streuung, acht = bemerkt und beantwortet einen Angriff, versatz/aus = wie oft durch Versatz oder Ausweichen, ziel = Streuung des Versatzes (s), straft = nutzt Bloessen, gegenWucht = sticht in einen gehaltenen Hieb hinein, um = bricht den eigenen Hieb ab, wenn der andere schneller ist, riposte = schlaegt nach einer Abwehr sofort zurueck, deckung = hebt vorsorglich den Schild (dagegen helfen Finte und Wucht), pause = Faktor auf die Bedenkzeit, zoegern = haelt den Hieb einen Wimpernschlag zurueck, damit der Versatz zu frueh kommt; umso oefter, je oefter er versetzt wurde, atem = Reserve, die er schont
export const STUFEN = {
  lehrling: { n: 'Lehrling', d: 'Holt weit aus, guckt vorher hin und vergisst das Atmen.', wert: 0.84, tempo: 1.4, sieht: [0.42, 0.1], acht: 0.36, versatz: 0.06, aus: 0.08, ziel: 0.09, straft: 0.22, gegenWucht: 0.12, um: 0, riposte: 0.25, deckung: 0.12, pause: 1.9, finte: 0, zoegern: 0, wucht: 0.6, atem: 6, kombi: 0.6 },
  geselle: { n: 'Geselle', d: 'Hat schon Prügel bezogen und daraus gelernt. Täuscht gelegentlich an.', wert: 1, tempo: 1.18, sieht: [0.27, 0.05], acht: 0.9, versatz: 0.36, aus: 0.14, ziel: 0.055, straft: 0.86, gegenWucht: 0.5, um: 0.75, riposte: 0.75, deckung: 0.35, pause: 1.05, finte: 0.6, zoegern: 0.4, wucht: 1, atem: 22, kombi: 1 },
  walpurgis: { n: 'Meisterin Walpurgis', d: 'Lächelt, bevor du ausholst. Sie weiß es dann schon.', wert: 1.12, tempo: 1, sieht: [0.18, 0.03], acht: 0.97, versatz: 0.72, aus: 0.2, ziel: 0.032, straft: 1, gegenWucht: 0.85, um: 1, riposte: 1, deckung: 0.45, pause: 0.95, finte: 0.8, zoegern: 0.55, wucht: 0.8, atem: 32, kombi: 1.3 },
};
// Zu Fuss im Nahkampf: alle mit Kampfschule ausser Ritter (sitzt) und Feldscher (naeht). Schuetzen und Werfer fechten mit der Seitenwaffe
export const DUELLANTEN = Object.keys(SCHOOLS).filter(t => UNITS[t] && !UNITS[t].mount && !UNITS[t].heals);
const SEITE = { archer: { hew: 5, hew2: 3 }, xbowman: { hew: 3, hew2: 3 }, pavisier: { hew: 3, hew2: 3 }, ranger: { hew: 3, hew2: 3 }, firebug: { hew: 5, hew2: 5 } }; // Takte bis zum Aufprall der Seitenwaffe, passend zu stile-schuetzen.js und stile-wurf.js
const HOLZ = new Set(['spearman', 'maceman', 'swordsman', 'javelin', 'pavisier']); // traegt einen Schild
// Meisterstuecke, die in der Schlacht ein Schuss oder Wurf sind, heissen im Zweikampf anders; mehrfache Hiebe schlagen einzeln ein
const NAHSTUECK = {
  schnellschuss: ['Zwei Kleine', 'Zwei schnelle Schnitte, der zweite schon unterwegs, bevor der erste fertig ist.'], weitschuss: ['Tief Luft holen', 'Ein einziger Hieb in die Lücke der Rüstung. Vorher wird ausgeatmet.'], setzschild: ['Brett voraus', 'Erst das Brett, dann die Klinge. Beides kommt an.'], guertelhaken: ['Haken dran', 'Der Gürtelhaken ist eigentlich zum Spannen da. Eigentlich.'], schildmauer: ['Schild voraus', 'Die Pavese deckt die Flanke, der Stich trifft die Lücke.'], wechselspanner: ['Schneller Stich', 'Nicht lange fackeln, kurz zustechen und wieder hoch.'],
  pirsch: ['Fangstoß', 'Sauber, leise, endgültig. Gelernt ist gelernt.'], laufschuss: ['Im Vorbeigehen', 'Zwei Schnitte, und er ist schon wieder woanders.'], anlauf: ['Bis zum Schaft', 'Diesmal lässt er den Speer nicht los, nur fast.'], doppelwurf: ['Links und rechts', 'Zwei Speere, zwei Stiche, eine Bewegung.'], hoherbogen: ['Topf auf den Kopf', 'Der Topf ist leer. Schwer ist er trotzdem.'], pechregen: ['Nachschlag', 'Einer für dich und noch einer für dich.'],
};
const FOLGE = { wirbelkolben: 3, ausfall: 2, schnellschuss: 2, laufschuss: 2, doppelwurf: 2, pechregen: 2 }, GRUND = ['Alles hinein', 'Ohne Schule, ohne Plan, mit voller Kraft.'];
export function meisterstueck(t, s) { const S = school(t, s), N = S ? NAHSTUECK[S.id] || [S.feat.n, S.feat.d] : GRUND; return { n: N[0], d: N[1] }; }

// ---------- Eigenart je Schule: woran man sie erkennt und was hilft ----------
// [Satz, Rat, { druck Lust anzugreifen, kombi Hiebe hintereinander, konter Abwehr mit Gegenstoss, versatz, aus, finte, wucht, fern Wunschabstand in Reichweiten }]
const RUHIG = { druck: 0.62, kombi: 1.2, konter: 1.3, versatz: 1.25, aus: 0.9, finte: 0.7, wucht: 1, fern: 1.05 }, WILD = { druck: 1.45, kombi: 2.3, konter: 0.72, versatz: 0.75, aus: 0.9, finte: 1.1, wucht: 1, fern: 0.85 }, SCHLICHT = { druck: 1, kombi: 1.6, konter: 1, versatz: 0.8, aus: 1, finte: 0.7, wucht: 1, fern: 0.95 };
const ART = {
  zinkenwand: ['Hält die Gabel vor und wartet, dass du hineinläufst.', 'Lauf nicht hinein. Geh zwischen zwei Stößen vor.', { fern: 1.15, druck: 0.7 }], drescher: ['Schlägt weit und fröhlich, trifft auch Zurückweichende.', 'Stehen bleiben und abwehren. Er braucht lange zum Ausholen.', { wucht: 1.6, kombi: 1.8 }],
  schildwall: ['Bleibt hinter dem Schild und stößt darüber.', 'Wuchtige Hiebe machen den Schildarm müde.', { konter: 1.5, druck: 0.55 }], ausfall: ['Kommt aus einer Entfernung, die eben noch sicher war.', 'Geh nach seinem Stoß sofort dicht heran.', { fern: 1.12, kombi: 1.7, finte: 1.5 }],
  igel: ['Hält dich auf Länge und lässt sich Zeit.', 'Unter die Spitze kommen: Ganz nah stößt er schwach.', { fern: 1.15, druck: 0.5, aus: 1.4 }], gewalthaufen: ['Geht geradeaus und schiebt dich an den Rand.', 'Nicht zurück, sondern versetzen und hinein.', { druck: 1.6, fern: 0.98, aus: 0.3 }],
  gassenbrecher: ['Weite Hiebe, die dich zurückdrängen.', 'Eng bleiben oder rechtzeitig versetzen.', { kombi: 1.8, wucht: 1.5, druck: 1.3 }], rossreisser: ['Wartet ruhig und nimmt dir mit dem Haken den Takt.', 'Erst antäuschen, dann durch die Lücke.', { konter: 1.5, versatz: 1.3, druck: 0.65 }],
  schildmauer: ['Steht hinter dem Brett und lässt sich Zeit.', 'Geduld und wuchtige Hiebe gegen die Deckung.', { konter: 1.4, druck: 0.5 }], wechselspanner: ['Flotter Wechsel zwischen Deckung und kurzem Stich.', 'Abwehren und sofort nachsetzen.', { druck: 1.3, kombi: 2.0 }],
  eisenknacker: ['Holt lange aus. Danach ist es sehr laut.', 'Seine Schläge kommen langsam: ideal für den Versatz.', { wucht: 2.6, druck: 0.75, versatz: 0.8 }], wirbelkolben: ['Links, rechts, links, ohne Pause.', 'Decken, bis ihm die Luft ausgeht. Dann bist du dran.', { kombi: 3.6, druck: 1.7, konter: 0.5, wucht: 0.3 }],
  schildhut: ['Wartet hinter dem Schild und sticht nach jeder Abwehr.', 'Täusch an. Er wehrt auch Hiebe ab, die nicht kommen.', { konter: 1.6, versatz: 1.6, druck: 0.45, aus: 0.4 }], zornhau: ['Kommt mit weiten Hieben und kümmert sich wenig um Deckung.', 'Nach zwei Hieben ist er offen. Dann zurückgeben.', { kombi: 2.4, konter: 0.5, wucht: 1.4 }],
  stillehut: ['Wehrt freundlich ab und trifft mit dem anderen Stabende.', 'Nie blind zuschlagen: erst antäuschen, dann treffen.', { konter: 1.5, versatz: 2, druck: 0.42 }], muehlrad: ['Der Stab kreist. Wer zurückweicht, bekommt ihn trotzdem ab.', 'Vorwärts oder abwehren, nur nicht nach hinten.', { kombi: 2, aus: 0.4 }],
  schnellschuss: ['Zwei schnelle Schnitte und wieder weg.', 'Den ersten abwehren, den zweiten versetzen.', { kombi: 2.4, aus: 1.7, wucht: 0.3 }], weitschuss: ['Tut lange nichts. Dann etwas sehr Genaues.', 'Lass ihn nie zur Ruhe kommen.', { druck: 0.42, aus: 1.5, fern: 1.25 }],
  setzschild: ['Hat ein Brett auf dem Rücken und keine Eile.', 'Geduld. Seine Klinge ist kurz.', { konter: 1.4, druck: 0.5 }], guertelhaken: ['Will es schnell hinter sich bringen.', 'Abwehren, atmen, zurückschlagen.', { druck: 1.6, kombi: 2.2 }],
  pirsch: ['Lauert. Der erste Hieb nach einer Pause sitzt besonders.', 'Greif an, solange er noch zielt.', { druck: 0.4, aus: 1.5, fern: 1.25 }], laufschuss: ['Steht nie dort, wo du hinschlägst.', 'Mit einem Schritt vor nachsetzen, dann erst schlagen.', { aus: 2.6, druck: 1.3, kombi: 1.6 }],
  anlauf: ['Springt vor, stößt und schiebt dich weg.', 'Einen Schritt zurück, dann in den Stoß hinein.', { druck: 1.7, wucht: 1.5, kombi: 2 }], doppelwurf: ['Links täuscht, rechts sticht. Oder umgekehrt.', 'Auf den Stoß warten, nicht auf das Zucken.', { finte: 2, druck: 0.6 }],
  zimmermann: ['Hieb für Hieb auf dieselbe Stelle, am liebsten auf deinen Schild.', 'Nicht zu lange decken: Holz splittert.', { wucht: 1.8, druck: 0.85 }], baerenwut: ['Wird mit jedem Treffer stärker.', 'Zum Ende hin vorsichtig werden. Er wird es nicht.', { druck: 1.5, konter: 0.4, wucht: 1.5 }],
  hoherbogen: ['Hält Abstand und den Topf bereit.', 'Nah heran. Das ist er nicht gewohnt.', { fern: 1.3, aus: 1.8, druck: 0.6 }], pechregen: ['Kommt nah heran und riecht nach Pech.', 'Kurz halten: Er hat wenig Deckung.', { druck: 1.4 }],
  nachtschatten: ['Wartet auf deinen Fehler. Nur darauf.', 'Triff oder lass es. Jeder Fehlhieb wird teuer.', { druck: 0.4, konter: 1.1, aus: 1.8 }], klingentanz: ['Tänzelt, weicht aus und sticht nach.', 'Zwei Hiebe hintereinander, der zweite trifft.', { aus: 2, versatz: 1.2, kombi: 2.4, wucht: 0.2 }],
  sturmfahne: ['Schwingt die Fahne und meint es ernst.', 'Der Schaft ist lang, der Mut auch. Abwehren.', { druck: 1.4 }], schirmfahne: ['Weicht nicht. Aus Grundsatz.', 'Mit Wucht auf die Deckung, bis sie nachgibt.', { konter: 1.4, aus: 0.1, druck: 0.55 }],
};
export function eigenart(t, s) { const S = school(t, s), A = S && ART[S.id], G = !S ? SCHLICHT : S.art === 'ruhig' ? RUHIG : WILD; return { d: A ? A[0] : 'Kämpft, wie man es zu Hause lernt: vorne anfangen, weitermachen.', rat: A ? A[1] : 'Abwehren, warten, treffen.', art: S?.art || 'schlicht', w: { ...G, ...(A?.[2] || null) } }; }

// ---------- Werte im Zweikampf, hergeleitet aus den Werten der Schlacht ----------
const aus = a => { const t = DUELLANTEN.includes(a?.t) ? a.t : 'swordsman'; return { t, s: school(t, a?.s | 0) ? a.s | 0 : 0, gr: kl(a?.gr | 0, 0, 3), nam: a?.nam || '' }; };
export function werte(a, b, tempo = 1) { // a ficht gegen b
  a = aus(a); b = aus(b); const D = DUELL, d0 = UNITS[a.t], d = trained(a.t, a.s, a.gr), z = traits(a.t, a.s, a.gr), S = school(a.t, a.s), F = S?.feat, y = F?.z || {}, e = UNITS[b.t], zb = traits(b.t, b.s, b.gr), R = reachOf(d), blow = S?.blow?.hew ? S.blow : null, sei = SEITE[a.t], fern = !!d0.rng;
  const m = MULT[d0.type]?.[e.armor] ?? 1, n = kl(D.hiebe * (e.hp / (d0.dmg * m) / D.mitte) ** D.zug, ...D.spanne), rf = fern ? sqrt(d.rdmg / d0.rdmg) : 1, rc = fern ? sqrt(d.rcd / d0.rcd) : 1, au = q => q.aura || null, A = au(d), B = au(trained(b.t, b.s, b.gr)); // Schuetzen: wer schneller schiesst, ficht auch schneller
  const v = e.hp / n * (d.dmg / d0.dmg) * rf * GRADES[a.gr].atk * GRADES[b.gr].def * (zb.taken || 1) * (A ? A.dmg / 1.1 : 1) * (B ? B.def / 0.94 : 1), cd = d.cd * rc / 10, sw = swing[d0.type] || 'smash', T = (k, i) => (blow ? blow[i] ?? blow.hew : sei ? sei[i] ?? sei.hew : IMPACT.slot[a.t] ?? IMPACT[sw] ?? 3) / 10, W = k => max(D.sicht, k + D.vor) * tempo;
  const eigen = blow && !NAHSTUECK[S.id], zug = (anim, k, f = 1, zz = null, zahl = 1) => { const q = zz || {}, s = q.sweep || z.sweep || null; return { anim, k, w: W(k), n: max(0.24, (cd - k) * 0.42) , f, stagger: q.stagger || z.stagger || 0, push: q.push || z.push || 0, breit: s ? (s[2] ? 2 : 1) : 0, pierce: q.pierce || 0, zahl }; };
  const an = blow || sei ? ['hew', 'hew2'] : [sw, sw], hiebe = [zug(an[0], T(sw, 'hew')), zug(an[1], T(sw, 'hew2'))], zahl = FOLGE[S?.id] || 1, ff = !F ? 1.5 : F.immer ? 1.35 : fern && y.twin ? y.twin * 2 : F.f * (y.aimed ? 1.2 : 1) * (y.burst ? 1.1 : 1), k = eigen ? T(sw, 'feat') : T(sw, 'hew2') , m0 = zug(eigen ? 'feat' : an[1], k, max(1.25, ff) * D.meister, y, zahl); m0.w = max(m0.w, (eigen ? 0.34 : 0.44) * tempo);
  if (y.pierce || y.through) m0.pierce = max(y.pierce || 0, y.through ? 0.5 : 0); if (pierceOf(z)) for (const h of hiebe) h.pierce = z.pierce; const p = z.parry || 0, sch = HOLZ.has(a.t), pf = z.arrow || 1;
  return {
    t: a.t, s: a.s, gr: a.gr, id: S?.id || '', d, z, mhp: d0.hp, R, dmg: v, noetig: e.hp / v, cd, hiebe, feat: m0, nach: F?.nach === 'parry', fahne: F?.immer && A ? A : null, nam: a.nam,
    fenster: D.fenster + p * 0.2 + (S ? (S.art === 'ruhig' ? 0.01 : -0.015) : 0), rest: kl(D.rest * (sch ? 0.85 : 1.1) * (1 - p) * (sch ? 0.55 + 0.45 * pf : 1), 0.08, 0.4), last: (sch ? 0.9 : 1.05) * (1 - p) * (1 - (z.wall || 0) * 2.5) * (sch ? 0.6 + 0.4 * pf : 1), // Abwehr: Fenster, was durchgeht, was sie an Atem kostet
    nachstich: p > 0.05 ? 1 - p : 1, stemmt: z.brace ? 1 + (z.brace - 1) * 0.5 : 1, straft: z.flank ? 1 + (z.flank - 1) * 0.6 : 1, ruhe: z.aimed ? 1 + (z.aimed - 1) * 0.55 : y.aimed ? 1.15 : 1, fury: z.fury || 0, holz: z.wood || 1, ruecken: z.pavise ? 0.5 + z.pavise * 0.5 : 1, lang: R > 1.4,
    kost: D.atem.hieb * sqrt(cd / 1.4), vorL: D.vorL * (d.spd / 2) ** 0.4, rueckL: D.rueckL * (d.spd / 2) ** 0.4, weg: [D.weg[0], D.weg[1] + (!sch && pf < 1 ? (1 - pf) * 0.3 : 0)], lust: F?.nach ? [9, 13, 34] : [100 / ((F?.jede || 4) * 1.55), 4, 15], // Kampflust je Treffer, Abwehr, Versatz
  };
}
const pierceOf = z => z.pierce || 0;
// Wie stehen die Aussichten? { ich, er: noetige einfache Treffer, reich: [ich, er] in Kacheln, vorteil −1..1 }
export function aussicht(a, b) { const A = werte(a, b), B = werte(b, a), q = (B.noetig * B.cd) / (A.noetig * A.cd); return { ich: round(A.noetig), er: round(B.noetig), reich: [A.R, B.R], vorteil: z2(kl(Math.log(q), -1, 1)) }; }

// ---------- ein Fechter ----------
class Fechter {
  constructor(i, w, leben = 1) { this.i = i; this.w = w; this.x = i ? DUELL.start / 2 : -DUELL.start / 2; this.dir = i ? -1 : 1; this.mhp = w.mhp; this.voll = this.hp = w.mhp * leben; this.atem = 100; this.lust = 0; this.z = 'gruss'; this.zt = 0; this.zd = DUELL.gruss; this.hg = null; this.nr = 0; this.art = 0; this.lad = 0; this.matt = false; this.offen = 0; this.ruht = 9; this.seitAb = 9; this.seitHieb = 9; this.seitRueck = 9; this.wehrt = 0; this.nachT = 0; this.stand = 0; this.rausch = 0; this.sd = 0; this.gang = 0; this.taste = {}; this.wunsch = null; this.abGe = 9; this.schlag = 0; this.satz = 0; this.teil = 0; this.zuck = 9; }
  geh(z, d = 0) { this.z = z; this.zt = 0; this.zd = d; }
  get frei() { return this.z === 'hut' || (this.z === 'abwehr' && this.zt >= 0.12 && this.wehrt <= 0); }
}

export class Duell {
  constructor({ ich, er, stufe = 'geselle', seed = 1, bild = null, auto = null, leben = 1 } = {}) { // auto = Stufe, nach der auch der eigene Fechter von selbst ficht (Vorfuehrung)
    if (!STUFEN[stufe]) stufe = 'geselle'; ich = aus(ich); er = aus(er); leben = kl(+leben || 1, 0.1, 1); this.opt = { ich, er, stufe, seed, auto, ...(leben < 1 ? { leben } : null) }; this.stufe = stufe; this.bild = bild; this.rng = new RNG(seed); this.k = 0; this.acc = 0; this.t = 0; this.phase = 'gruss'; this.sieger = null; this.ev = []; this.band = []; this.gedr = {};
    this.f = [new Fechter(0, werte(ich, er), leben), new Fechter(1, werte(er, ich, STUFEN[stufe].tempo), leben)]; this.kopf = [auto ? new Automat(this, 0, STUFEN[auto]) : null, new Automat(this, 1, STUFEN[stufe])]; const Z = () => ({ hiebe: 0, treffer: 0, versatz: 0, abwehr: 0, daneben: 0, matt: 0, wuchtig: 0, meister: 0, meisterTreffer: 0, finte: 0, schritte: 0, ausgewichen: 0, doppelt: 0, konter: 0, schaden: 0, serie: 0, serieMax: 0, versatzSerie: 0, versatzMax: 0, atemMin: 100 });
    this.verlauf = { stufe, ich, er, zeit: 0, ende: false, sieger: null, grund: '', rest: [1, 1], a: Z(), b: Z(), folge: [] };
  }
  eingabe(o) { if (!o || this.phase === 'ende') return; const q = {}; let n = 0; for (const k of TASTEN) if (o[k] !== undefined && o[k] !== null && !!o[k] !== !!this.gedr[k]) { q[k] = this.gedr[k] = o[k] ? 1 : 0; n++; } if (!n) return; this.band.push([this.k, q]); if (!this.kopf[0]) this.druck(this.f[0], q); }
  druck(f, q) { for (const k in q) { if (q[k]) { if (!f.taste[k]) { if (k === 'abwehr') f.abGe = 0; f.wunsch = { k, t: this.t }; } f.taste[k] = 1; } else f.taste[k] = 0; } }
  schritt(dt) { if (!(dt > 0)) dt = 0; this.acc = min(this.acc + dt, 0.25); while (this.acc >= DT - 1e-9) { this.acc -= DT; this.tick(); } const E = this.ev; this.ev = []; return E; }
  // Aufnahme und Wiedergabe: Startwerte und Tastendruecke genuegen
  aufnahme() { return JSON.stringify({ v: 1, opt: this.opt, k: this.k, band: this.band }); }
  static aus(json, bild) { const o = typeof json === 'string' ? JSON.parse(json) : json, D = new Duell({ ...o.opt, bild }); let i = 0; const B = o.band; while (D.k < o.k) { while (i < B.length && B[i][0] <= D.k) D.eingabe(B[i++][1]); D.tick(); } while (i < B.length) D.eingabe(B[i++][1]); D.ev = []; return D; }

  melde(k, f, o) { const e = { k, t: z2(max(0, this.t)), wer: f ? (f.i ? 'er' : 'ich') : '', ...o }; this.ev.push(e); if (k !== 'schritt' && k !== 'laden') this.verlauf.folge.push([e.t, k, f ? f.i : -1]); return e; }
  konto(f) { return f.i ? this.verlauf.b : this.verlauf.a; }

  // ---------- ein Zeitschritt ----------
  tick() {
    this.k++; const [a, b] = this.f; if (this.phase === 'gruss') { for (const f of this.f) { f.zt += DT; f.wunsch = null; } if (a.zt >= DUELL.gruss) { this.phase = 'kampf'; for (const f of this.f) f.geh('hut'); this.melde('los', null); } return; }
    if (this.phase === 'ende') { for (const f of this.f) f.zt += DT; return; } this.t += DT; const V = this.verlauf; V.zeit = this.t;
    for (const K of this.kopf) K?.denk(); for (const f of this.f) this.lebt(f); for (const f of this.f) this.handelt(f); const [p, q] = this.k & 1 ? [a, b] : [b, a]; if (this.phase === 'kampf') this.laeuft(p); if (this.phase === 'kampf') this.laeuft(q); this.trenne();
    if (this.phase === 'kampf' && this.t >= DUELL.zeit) { const d = a.hp / a.voll - b.hp / b.voll; this.schluss(abs(d) < 0.01 ? 'x' : d > 0 ? 'ich' : 'er', 'zeit'); }
  }
  lebt(f) { // Uhren, Atem
    const A = DUELL.atem; f.zt += DT; f.ruht += DT; f.seitAb += DT; f.seitHieb += DT; f.seitRueck += DT; f.abGe += DT; f.zuck += DT; f.wehrt = max(0, f.wehrt - DT); f.nachT = max(0, f.nachT - DT); f.stand = max(0, f.stand - DT); f.rausch = max(0, f.rausch - DT); if (f.offen > 0) f.offen = max(0, f.offen - DT);
    if (f.z === 'abwehr') f.atem -= A.halten * DT; else if (f.z === 'laden') { f.atem -= A.wucht * DT; f.ruht = 0; } else if (f.z === 'hut' || f.z === 'taumel' || f.z === 'getroffen') { if (f.ruht > A.ruhe) f.atem += (f.matt ? A.matt : A.zu) * DT * (f.z === 'hut' ? 1 : 0.5); }
    if (f.atem > 100) f.atem = 100; if (f.atem <= 0) { f.atem = 0; this.keucht(f); if (f.z === 'abwehr' && f.wehrt <= 0) f.geh('hut'); } if (f.matt && f.atem >= A.wieder) { f.matt = false; this.melde('bei_atem', f); } const K = this.konto(f); if (f.atem < K.atemMin) K.atemMin = f.atem;
  }
  keucht(f) { if (f.matt) return; f.matt = true; this.konto(f).matt++; this.melde('ausser_atem', f); }
  zahlt(f, n) { f.atem -= n; f.ruht = 0; if (f.atem <= 0) { f.atem = 0; this.keucht(f); } }
  freut(f, n) { const v = f.lust; f.lust = min(100, f.lust + n * (1 + 0.05 * f.w.gr)); if (v < 100 && f.lust >= 100) this.melde('lust_voll', f); }

  // ---------- Tasten in Taten verwandeln ----------
  handelt(f) {
    let w = f.wunsch; if (w && this.t - w.t > DUELL.puffer) w = f.wunsch = null; const T = f.taste;
    // Finte: im Ausholen oder Warten doch lieber die Deckung oder der Schritt zurueck
    if (w && (w.k === 'abwehr' || w.k === 'zurueck') && !f.hg?.meister && (f.z === 'laden' || (f.z === 'ausholen' && f.zt < f.zd * DUELL.halt))) { this.zahlt(f, DUELL.atem.finte); this.konto(f).finte++; this.melde('finte', f); f.geh('hut'); f.hg = null; }
    if (!f.frei) { if (f.z === 'nachschwung' && w && f.zt >= f.zd * 0.72 && (w.k === 'hieb' || w.k === 'halt' || w.k === 'meister') && !f.leer) f.geh('hut'); else return; } // wer dranbleibt, schlaegt fluessig weiter
    if (w) { const k = w.k; if (k === 'meister') { if (f.lust >= 100) { f.wunsch = null; return this.holtAus(f, true); } f.wunsch = null; } else if (k === 'hieb' || k === 'halt') { f.wunsch = null; f.durch = k === 'halt'; return this.holtAus(f, false); } else if (k === 'zurueck' || k === 'vor') { f.wunsch = null; return this.tritt(f, k === 'vor' ? 1 : -1); } else if (k === 'abwehr' && f.z !== 'abwehr') { f.wunsch = null; return this.deckt(f); } }
    if (f.z === 'abwehr') { if (!T.abwehr && f.zt > 0.2) f.geh('hut'); return; } if (T.abwehr) return this.deckt(f); if (f.zt > 0.05) { if (T.zurueck && f.zt > 0.14) this.tritt(f, -1); else if (T.vor) this.tritt(f, 1); }
  }
  deckt(f) { if (f.matt && f.atem < DUELL.atem.heb) return; f.frisch = f.seitAb > DUELL.frisch; f.derb = !!f.grob; f.seitAb = 0; f.geh('abwehr'); } // wer nur flattert, versetzt nichts
  tritt(f, dir) { const D = DUELL, v = f.matt ? 0.7 : 1; f.sd = dir; f.sl = (dir > 0 ? f.w.vorL : f.w.rueckL) * v; if (dir < 0) f.seitRueck = 0; f.geh('schritt', dir > 0 ? D.vorT : D.rueckT); this.zahlt(f, dir > 0 ? D.atem.vor : D.atem.zurueck); this.konto(f).schritte++; this.melde('schritt', f, { dir }); }
  holtAus(f, meister) {
    const D = DUELL, w = f.w, h = meister ? w.feat : w.hiebe[f.nr % 3 === 2 ? 1 : 0]; f.nr++; f.hg = { ...h, meister, id: ++f.schlag, bez: false, von: f.seitHieb }; let W = h.w * (f.matt ? D.mattZeit : 1); if (f.nachT > 0 && (w.nachstich < 1 || meister)) { W = max(D.sicht, W * (meister && w.nach ? 0.6 : w.nachstich)); f.hg.nachstich = 1; } f.lad = 0; f.satz = 0; f.teil = 0; f.leer = false; f.geh('ausholen', W); f.ruht = 0;
    this.konto(f).hiebe++; if (meister) { f.lust = 0; this.konto(f).meister++; this.melde('meisterstueck', f, { n: meisterstueck(w.t, w.s).n }); if (w.fahne) f.rausch = 6; } this.melde('ausholen', f, { anim: h.anim, zeit: z2(W), meister });
  }

  // ---------- Bewegungen laufen lassen ----------
  laeuft(f) {
    const D = DUELL, g = this.f[1 - f.i]; switch (f.z) {
      case 'schritt': { const u = min(1, f.zt / f.zd), v = min(1, (f.zt - DT) / f.zd), e = q => (f.sd > 0 ? q * q * (3 - 2 * q) : 1 - (1 - q) ** 2); this.rueck(f, f.dir * f.sd * f.sl * (e(u) - e(max(0, v)))); if (u >= 1) f.geh('hut'); break; }
      case 'ausholen': {
        const h = f.hg, H = f.zd * D.halt; if (!h.bez && f.zt >= H) { h.bez = true; f.reihe = h.von < 0.75 + h.w ? min(5, (f.reihe || 0) + 1) : 0; this.zahlt(f, h.meister ? D.atem.meister : f.w.kost * (1 + D.atem.kette * max(0, f.reihe - 1))); if (!h.meister && (f.taste.hieb || f.taste.halt)) { f.rest = f.zd - H; f.geh('laden'); this.melde('laden', f); break; } }
        if (h.bez) { const q = abs(g.x - f.x), z = f.w.R * 0.88, s = min(D.satz - f.satz, q - z, D.satz * DT / max(0.1, f.zd * (1 - D.halt))); if (s > 0) { f.satz += s; this.rueck(f, f.dir * s); } }
        if (f.zt >= f.zd) this.prallt(f, g); break;
      }
      case 'laden': { f.lad = min(1, f.zt / D.voll); if ((!f.taste.hieb && !f.taste.halt) || f.zt >= D.lang || f.matt) { const zd = f.rest / (1 - D.halt); if (f.lad >= 0.5) f.hg.wuchtig = 1; f.geh('ausholen', zd); f.zt = zd * D.halt; } break; }
      case 'nachschwung': { const h = f.hg; if (h && h.zahl > f.teil + 1 && f.zt >= 0.15) { f.teil++; f.zt = 0; this.prallt(f, g, true); break; } if (f.zt >= f.zd) f.geh('hut'); break; }
      case 'getroffen': case 'taumel': if (f.zt >= f.zd) f.geh('hut'); break;
    }
  }
  rueck(f, d) { const D = DUELL, x = kl(f.x + d, -D.rand, D.rand); if (d && x !== f.x + d && !f.amRand && f.dir * d < 0) { f.amRand = true; this.melde('rand', f); } else if (abs(x) < D.rand - 0.2) f.amRand = false; f.gang += x - f.x; f.x = x; }
  trenne() { const [a, b] = this.f, q = DUELL.eng - (b.x - a.x); if (q > 0) { a.x -= q / 2; b.x += q / 2; const R = DUELL.rand; if (a.x < -R) { b.x += -R - a.x; a.x = -R; } if (b.x > R) { a.x -= b.x - R; b.x = R; } } }

  // ---------- Aufprall ----------
  prallt(f, g, weiter = false) {
    const D = DUELL, w = f.w, h = f.hg, q = abs(g.x - f.x), K = this.konto(f), G = this.konto(g), mehr = h.zahl > f.teil + 1; if (!weiter) { f.geh('nachschwung', h.n * (h.wuchtig ? 1.15 : 1) * (f.matt ? 1.25 : 1)); f.seitHieb = 0; }
    const leer = grund => { if (g.seitRueck < DUELL.rueckT + 0.25) grund = 'ausgewichen'; f.leer = true; if (!mehr) f.zd = f.zt + h.n * 1.2 + (h.wuchtig ? 0.32 : 0.14); K.daneben++; f.nachT = 0; if (grund === 'ausgewichen') G.ausgewichen++; this.melde('daneben', f, { grund }); };
    if (q > w.R + D.luft + (h.breit ? 0.08 : 0)) return leer('fern'); if (g.z === 'schritt' && g.sd < 0 && h.breit < 2) { const [v, b] = g.w.weg, bis = h.breit ? v + (b - v) * 0.55 : b; if (g.zt >= v && g.zt <= bis) return leer('ausgewichen'); }
    let v = w.dmg * h.f / h.zahl * (1 + D.wucht * f.lad * (g.offen > 0 ? D.doppeltWucht : 1)); if (w.fury) v *= 1 + w.fury * (1 - f.hp / f.voll); if (w.lang && q < w.R * 0.52) v *= 0.6; if (h.von > 1.5) v *= w.ruhe; if (f.matt && !h.meister) v *= D.mattKraft; if (f.rausch > 0) v *= 1.2; if (g.rausch > 0) v *= 0.8; const m = MULT[w.d.type]?.[g.w.d.armor] ?? 1; if (h.pierce && m < 1) v *= 1 + (1 - m) * h.pierce * 0.45; if (g.matt) v *= D.mattTreffer; const wucht = kl(v / g.mhp * 3.2 + (h.wuchtig ? 0.2 : 0) + (h.meister ? 0.2 : 0), 0.1, 1);
    if (g.z === 'abwehr') {
      if (!g.derb && g.frisch && g.zt <= g.w.fenster && g.wehrt <= 0) { // Versatz. derb: der Automat wollte nur decken
        G.versatz++; G.versatzSerie++; G.versatzMax = max(G.versatzMax, G.versatzSerie); g.atem = min(100, g.atem + D.atem.versatz); this.freut(g, g.w.lust[2]); g.zuck = 0; g.nachT = 0.9; g.geh('hut'); f.hg = null; f.geh('taumel', D.taumel); f.offen = D.offen; this.melde('versatz', g, { wucht }); this.melde('taumel', f, { grund: 'versatz' }); return;
      }
      const schwer = 1 + (h.wuchtig ? 1.1 : 0) + (h.meister ? 0.7 : 0), rest = min(0.7, (g.w.rest + (g.matt ? D.mattRest : 0)) * (h.wuchtig || h.meister ? 1.25 : 1) * (1 + (h.pierce || 0) * 0.5)); v *= rest; G.abwehr++; G.versatzSerie = 0; this.freut(g, g.w.lust[1] / h.zahl); this.zahlt(g, D.atem.abwehr * g.w.last * schwer * w.holz * kl(w.dmg / g.mhp * 9.5, 0.6, 1.7) / h.zahl); g.wehrt = 0.16; g.zuck = 0; g.nachT = 0.7; this.rueck(g, g.dir * -1 * (0.05 + h.push * 0.45)); this.melde('abwehr', g, { schaden: z2(v), wucht: wucht * 0.6 });
      this.schade(f, g, v); if (g.hp > 0 && g.atem <= 0) { g.geh('taumel', D.bruch); g.wehrt = 0; this.melde('taumel', g, { grund: 'deckung' }); } return;
    }
    const doppelt = g.offen > 0, konter = g.z === 'nachschwung' || g.z === 'taumel' || g.matt; if (doppelt) { v *= D.doppelt; g.offen = 0; K.doppelt++; } if (konter) { v *= w.straft; if (g.z === 'nachschwung') { v *= g.w.ruecken; K.konter++; } } if (g.z === 'schritt' && g.sd > 0) v *= w.stemmt; if (g.z === 'laden' || (g.z === 'ausholen' && g.hg.wuchtig)) v *= D.ladeTreffer;
    G.versatzSerie = 0; G.serie = 0; if (!weiter || h.zahl > 1) { K.treffer++; K.serie++; K.serieMax = max(K.serieMax, K.serie); } if (h.wuchtig) K.wuchtig++; if (h.meister) K.meisterTreffer++; if (!h.meister) this.freut(f, w.lust[0] * (doppelt ? 1.4 : 1)); this.freut(g, 4);
    this.rueck(g, g.dir * -1 * (0.09 + h.push * 0.8 + f.lad * 0.12)); let st = D.steif + h.stagger * D.steifJe + (h.wuchtig ? 0.14 : 0) + (doppelt ? 0.1 : 0); if (g.stand > 0) st = min(st, D.steif * 0.8); else if (st > 0.45) g.stand = 1.6; st = min(st, D.steifMax); // niemand wird festgenagelt
    this.melde('treffer', f, { schaden: z2(v), wucht: kl(wucht * (doppelt ? 1.5 : 1), 0, 1), doppelt, wuchtig: !!h.wuchtig, konter, meister: h.meister }); this.schade(f, g, v); if (g.hp <= 0) return;
    if (g.z === 'ausholen' && (g.hg.meister || (g.zt > g.zd * 0.6 && h.stagger < 5 && !h.wuchtig && !g.hg.wuchtig))) return; g.hg = null; g.lad = 0; g.zuck = 0; g.geh('getroffen', st); // wer schon im Schwung ist, trifft auch noch; ein wuchtiger Hieb laesst sich bis zuletzt stoeren
  }
  schade(f, g, v) { const x = min(g.hp, v); g.hp -= x; if (g.hp < 1e-6) g.hp = 0; this.konto(f).schaden += x; if (g.hp <= 0) this.schluss(f.i ? 'er' : 'ich', 'tot'); }
  schluss(s, grund) {
    if (this.phase === 'ende') return; this.phase = 'ende'; this.sieger = s; const V = this.verlauf, [a, b] = this.f; V.ende = true; V.sieger = s; V.grund = grund; V.rest = [a.hp / a.voll, b.hp / b.voll]; for (const f of this.f) { f.hg = null; f.taste = {}; f.wunsch = null; f.geh(f.hp <= 0 ? 'tot' : s === (f.i ? 'er' : 'ich') ? 'sieg' : 'hut'); }
    this.melde('ende', null, { sieger: s, grund, zeit: z2(this.t), treffer: V.a.treffer, gegentreffer: V.b.treffer, versatz: V.a.versatz, rest: V.rest.map(z2) });
  }

  // ---------- Lage fuer Bild und Anzeige ----------
  get lage() { const [a, b] = this.f; return { t: this.t, phase: this.phase, abstand: b.x - a.x, sieger: this.sieger, ich: this.zeig(a), er: this.zeig(b) }; }
  zeit(f, a) { return this.bild?.(f.w.t, a, f.w.s) || null; }
  zeig(f) { const [anim, animT] = this.haltung(f); return { x: f.x, hp: f.hp, mhp: f.voll, atem: f.atem, lust: f.lust, zustand: f.z, anim, animT: max(0, animT), yaw: f.dir * PI / 2, u: f.zd ? min(1, f.zt / f.zd) : 0, matt: f.matt, offen: f.offen > 0, laden: f.z === 'laden' || f.hg?.wuchtig ? f.lad : 0, wut: f.rausch > 0 }; }
  haltung(f) { // Name der Bewegung und Zeit darin
    const zu = (a, d) => { const q = this.zeit(f, a); return { dur: q?.dur ?? d, hit: q?.hit }; }; switch (f.z) {
      case 'gruss': { const q = zu('salute', 1.9); return ['salute', min(q.dur - 0.01, f.zt * max(1, q.dur / DUELL.gruss))]; } case 'schritt': { const L = zu('walk', 0.5625).dur, g = f.gang * f.dir * 0.62; return ['walk', ((g % L) + L) % L]; }
      case 'ausholen': case 'laden': { const h = f.hg, k = zu(h.anim, 1).hit ?? h.k, p = f.z === 'laden' ? DUELL.halt + 0.1 * f.lad : f.lad ? DUELL.halt + 0.1 * f.lad + (f.zt / f.zd - DUELL.halt) / (1 - DUELL.halt) * (1 - DUELL.halt - 0.1 * f.lad) : f.zt / f.zd; return [h.anim, k * min(1, p)]; }
      case 'nachschwung': { const h = f.hg, q = zu(h.anim, 1), k = q.hit ?? h.k, t = f.zt + f.teil * 0.15; return [h.anim, min(q.dur - 0.01, k + t * kl((q.dur - k) / max(0.1, f.zd), 0.8, 1.5))]; }
      case 'abwehr': { const k = zu('parry', 0.55).hit ?? 0.13; return ['parry', min(f.zt * 1.6, k) + (f.zuck < 0.16 ? Math.sin(f.zuck / 0.16 * PI) * 0.07 : 0)]; } // Schild oder Klinge oben, federt bei jedem Treffer
      case 'getroffen': case 'taumel': { const q = zu('flinch', 0.45); return ['flinch', min(q.dur - 0.01, f.zt * min(1, q.dur / max(0.2, f.zd)))]; } case 'sieg': return f.zt < 0.7 ? ['guard', f.zt] : ['salute', min(zu('salute', 1.9).dur - 0.01, f.zt - 0.7)]; case 'tot': { const q = zu('fall', 1.1); return f.zt < q.dur ? ['fall', f.zt] : ['dead', f.zt - q.dur]; }
      default: if (f.zuck < 0.4 && f.zt < 0.4) { const k = zu('parry', 0.55); return ['parry', min(k.dur - 0.01, (k.hit ?? 0.13) + f.zuck)]; } return ['guard', f.zt];
    }
  }
}

// ---------- der Gegner: ein lesbarer Automat. Er drueckt dieselben Tasten und sieht alles erst nach seiner Verzoegerung ----------
export class Automat {
  constructor(D, i, S) { this.D = D; this.f = D.f[i]; this.g = D.f[1 - i]; this.S = S; this.w = eigenart(this.f.w.t, this.f.w.s).w; this.bilder = []; this.neu = ''; this.plan = null; this.auf = 0; this.los = 0.5 + D.rng.next() * 0.6; this.kette = 0; this.weg = 0; this.sah = -1; this.lade = 0; this.geh = 0; this.deck = 0; this.lernt = 0; this.arg = 0; this.verschnauft = false; this.gesehen = -1; }
  taste(k, v) { const q = {}; q[k] = v; this.D.druck(this.f, q); }
  tipp(k) { this.taste(k, 1); this.taste(k, 0); }
  streu() { const r = this.D.rng; return (r.next() + r.next() + r.next()) / 1.5 - 1; } // −1..1, meist nah bei 0
  denk() {
    const { D, f, g, S, w } = this, t = D.t, R = D.rng, q = abs(g.x - f.x), C = f.w; const key = g.z + g.schlag + (g.matt ? 'm' : '') + (g.offen ? 'o' : ''); if (key !== this.neu) { this.neu = key; this.bilder.push({ t: t + max(0.12, S.sieht[0] + this.streu() * S.sieht[1]), z: g.z, id: g.schlag, prall: g.z === 'ausholen' ? t + g.zd - g.zt : 0, ab: t, rest: g.zd - g.zt, m: g.matt, leer: g.leer, wm: !!g.hg?.meister }); }
    while (this.bilder.length > 1 && this.bilder[1].t <= t) this.bilder.shift(); const b = this.bilder[0] && this.bilder[0].t <= t ? this.bilder[0] : null, frisch = b && b !== this.alt; if (frisch) this.alt = b;
    if (f.taste.abwehr && !(this.plan?.k === 'abwehr' && this.plan.an)) this.taste('abwehr', 0);
    if (this.lade && t >= this.lade) { this.taste('hieb', 0); this.lade = 0; if (this.trug) { this.trug = false; if (R.chance(0.6)) this.tipp('zurueck'); else this.plan = { k: 'abwehr', ab: t, bis: t + 0.22 }; this.los = t + 0.25 + R.next() * 0.3; } }
    // 1. Angriff gesehen: einmal je Hieb entscheiden
    if (b && b.z === 'ausholen' && b.id !== this.gesehen && !this.plan && b.prall > t && (f.frei || f.z === 'laden' || f.z === 'ausholen' || f.z === 'nachschwung' || f.z === 'schritt')) { // wer noch benommen ist, entscheidet danach
      this.gesehen = b.id; const halb = f.z === 'laden' || (f.z === 'ausholen' && !f.hg.meister && f.zt < f.zd * DUELL.halt - 0.02); if (halb && q < g.w.R + DUELL.satz + 0.2 && b.prall - t < (f.z === 'laden' ? 9 : f.zd - f.zt + 0.05) && R.chance(S.um)) { this.lade = 0; this.trug = false; this.kette = 0; this.plan = { k: 'abwehr', ab: t, bis: max(t, b.prall) + 0.14, id: b.id }; } // den eigenen Hieb abbrechen und decken
      else if (q < g.w.R + DUELL.satz + 0.25 && (f.frei || f.z === 'nachschwung' || f.z === 'schritt')) {
        if (R.chance(min(0.97, S.acht * (0.8 + 0.25 * w.konter)))) { const r = R.next(), pv = S.versatz * w.versatz, pa = S.aus * w.aus * (f.amRand ? 0.2 : 1); if (r < pv) { const m = b.prall - C.fenster * 0.5 + this.streu() * S.ziel * 1.6; this.plan = { k: 'abwehr', ab: max(t, m), bis: max(t, b.prall) + 0.12, id: b.id, fein: 1 }; } else if (r < pv + pa) this.plan = { k: 'zurueck', ab: max(t, b.prall - 0.1 + this.streu() * S.ziel), id: b.id }; else this.plan = { k: 'abwehr', ab: t, bis: max(t, b.prall) + 0.16 + R.next() * 0.14, id: b.id }; }
      }
    }
    // Er sieht, dass der Hieb gehalten wird: weiter decken, ausweichen oder hineinstechen
    if (frisch && b.z === 'laden') { const r = R.next(), eil = C.hiebe[f.nr % 3 === 2 ? 1 : 0].w < DUELL.voll + 0.12 - (t - b.ab) + 0.1; if (r < S.gegenWucht && q < C.R + DUELL.satz && (f.frei || f.z === 'ausholen') && f.atem > 12) { this.plan = null; this.taste('abwehr', 0); if (f.frei) { if (eil) this.schlag('stich'); else this.plan = { k: 'zurueck', ab: t, dann: 1 }; } } else if (r < S.gegenWucht + S.aus * w.aus) this.plan = { k: 'zurueck', ab: t, dann: 1 }; else if (R.chance(S.acht)) this.plan = { k: 'abwehr', ab: t, bis: t + (R.chance(S.um) ? 1.6 : 0.5 + R.next() * 0.5) }; } // wer es kann, deckt, bis der Hieb wirklich kommt
    if (D.verlauf[f.i ? 'a' : 'b'].versatz > this.lernt) { this.lernt++; this.arg = min(1, this.arg + 0.34); } const P = this.plan; if (P && frisch && P.k === 'abwehr' && !P.vor && (b.z === 'hut' || b.z === 'nachschwung' || b.z === 'abwehr' || b.z === 'taumel')) P.bis = min(P.bis, t + 0.06); if (P) {
      if (P.k === 'zurueck' && f.atem < 14) Object.assign(P, { k: 'abwehr', bis: P.ab + 0.6 }); if (P.k === 'zurueck') { if (t >= P.ab) { this.plan = P.dann && R.chance(S.um) ? { k: 'abwehr', ab: t + 0.29, bis: t + 1.5 } : null; this.tipp('zurueck'); this.los = min(this.los, t + 0.3); } return; } if (t >= P.ab && !P.an) { P.an = 1; f.grob = !P.fein; this.taste('abwehr', 1); if (f.taste.hieb) this.taste('hieb', 0); } if (P.an && t >= P.bis) { this.plan = null; this.taste('abwehr', 0); if (f.nachT > 0 && R.chance(min(1, S.riposte * (0.7 + 0.3 * w.konter)))) this.schlag('kurz'); else this.los = max(this.los, t + 0.12); } if (P) { if (f.z === 'hut' && f.nachT > 0.6 && g.offen > 0) { this.plan = null; this.taste('abwehr', 0); if (R.chance(0.35 + S.straft * 0.65)) this.los = t + 0.05; } return; }
    }
    if (this.lade || !f.frei) return; const matt = b?.m || false;
    // 2. Atem schonen
    if (f.atem < S.atem || f.matt) this.verschnauft = true; if (this.verschnauft) { if (f.atem > S.atem + 32 && !f.matt) this.verschnauft = false; else { this.kette = 0; if (q < g.w.R + 0.15 && t > this.geh && f.atem > 14 && !f.amRand) { this.geh = t + 0.7 + R.next() * 0.5; if (R.chance(0.6)) this.tipp('zurueck'); } if (!(matt && f.atem > 20)) return; } }
    // 3. Bloesse nutzen
    const blank = b && t - b.t < 0.3 && (b.z === 'taumel' || (b.z === 'nachschwung' && (b.leer || b.rest > S.sieht[0] + C.hiebe[0].w * 0.75))); if (blank && b.id * 10 + (b.z === 'taumel' ? 1 : 0) !== this.sah) { this.sah = b.id * 10 + (b.z === 'taumel' ? 1 : 0); if (R.chance(S.straft)) this.los = t; }
    if (matt && this.los > t + 0.35) this.los = t + 0.2 / S.straft;
    // 4. Abstand halten und angreifen
    if (b?.z === 'laden' && S.um > 0.5 && q > C.R) return; // nicht in einen gehaltenen Hieb hineinlaufen
    const nah = C.R + DUELL.satz * 0.7, will = this.los <= t || this.kette > 0; if (will) { if (q <= nah) { if (this.kette > 0) { this.kette--; this.schlag('folge'); } else { this.kette = max(0, round(w.kombi * S.kombi * (0.6 + R.next() * 0.8)) - 1); if (f.lust >= 100 && R.chance(0.75)) { this.kette = 0; this.tipp('meister'); this.bedenk(); } else this.schlag('erster'); } if (!this.kette) this.bedenk(); } else if (t > this.geh) { this.tipp('vor'); this.geh = t + 0.3 / max(0.7, w.druck); } return; }
    if (q < g.w.R + 0.35 && t > this.deck && f.atem > S.atem + 22) { this.deck = t + 0.8 + R.next() * 1.2; if (R.chance(S.deckung * w.konter)) { const d = min(0.3 + R.next() * 0.6, max(0.25, this.los - t)); this.plan = { k: 'abwehr', ab: t, bis: t + d, vor: 1 }; return; } }
    if (t > this.geh) { const W = max(C.R * w.fern, min(g.w.R + 0.05, C.R + 0.4) * (w.druck < 1 ? 1 : 0.8)); if (q > W + 0.4) { this.tipp('vor'); this.geh = t + (0.35 + R.next() * 0.4) / w.druck; } else if (q < W - 0.42 && w.druck < 1 && !f.amRand && f.atem > 45) { this.tipp('zurueck'); this.geh = t + 0.9 + R.next(); } else this.geh = t + 0.15; }
  }
  bedenk() { this.los = this.D.t + (0.55 + this.D.rng.next() * 1.0) * this.S.pause / this.w.druck + 0.35; }
  schlag(wie) { const { D, f, S, w } = this, R = D.rng, h = f.w.hiebe[f.nr % 3 === 2 ? 1 : 0], r = R.next(), pw = wie === 'kurz' || wie === 'stich' ? 0 : 0.13 * S.wucht * w.wucht * (this.alt?.z !== 'abwehr' ? 1 : D.t - this.alt.ab > 1 ? 5 : S.straft > 0.5 ? 3 : 1), pf = wie === 'kurz' || wie === 'stich' ? 0 : 0.14 * S.finte * w.finte; if (r < pw) { this.taste('hieb', 1); this.lade = D.t + h.w * DUELL.halt + 0.24 + R.next() * 0.32; this.kette = 0; } else if (r < pw + pf) { this.taste('hieb', 1); this.trug = true; this.lade = D.t + h.w * DUELL.halt + 0.02 + R.next() * 0.1; this.kette = 0; } else if (wie !== 'stich' && r < pw + pf + S.zoegern * (0.7 + this.arg * 0.8)) { this.taste('hieb', 1); this.lade = D.t + h.w * DUELL.halt + 0.04 + R.next() * 0.22; this.arg *= 0.8; } else this.tipp('hieb'); if (wie === 'kurz' || wie === 'stich') this.bedenk(); }
}

// ---------- der geduldige Lehrling fuer die erste Fechtstunde: tut nur, was der Schritt gerade braucht. An die Stelle des Automaten setzen: D.kopf[1] = new Geduld(D) ----------
// schritt 'abwehren' schlaegt alle paar Augenblicke weit ausholend zu · 'schlagen' haelt still und deckt nicht · 'atmen' bleibt stehen
export class Geduld {
  constructor(D, { pause = 1.5, langsam = 1.35 } = {}) { this.D = D; this.f = D.f[1]; this.g = D.f[0]; this.schritt = 'warten'; this.pause = pause; this.los = 1.2; for (const h of [...this.f.w.hiebe, this.f.w.feat]) h.w *= langsam; }
  setz(s, warten = 0.7) { this.schritt = s; this.los = this.D.t + warten; }
  denk() {
    const { D, f, g } = this, t = D.t, q = abs(g.x - f.x), R = f.w.R, tipp = k => { D.druck(f, { [k]: 1 }); D.druck(f, { [k]: 0 }); }; if (!f.frei || t < this.los) return; const nah = this.schritt === 'abwehren' ? R + DUELL.satz * 0.5 : g.w.R + DUELL.satz * 0.6;
    if (this.schritt === 'warten' || this.schritt === 'atmen') return; if (q > nah) { tipp('vor'); this.los = t + 0.34; return; } if (this.schritt === 'abwehren' && (g.frei || g.z === 'schritt')) { tipp('hieb'); this.los = t + this.pause + f.w.hiebe[0].w; }
  }
}

// ---------- Wertung ----------
// Mehrere Gaenge zu einem Verlauf zusammenlegen: Zahlen addieren, Serien und tiefster Atem gelten einzeln, sieger = wer den Platz behaelt
export function gesamt(L, sieger) {
  const Z = k => { const o = {}; for (const V of L) for (const q in V[k]) o[q] = q === 'atemMin' ? min(o[q] ?? 100, V[k][q]) : q.endsWith('Max') || q.endsWith('erie') ? max(o[q] ?? 0, V[k][q]) : (o[q] || 0) + V[k][q]; return o; }, n = L.length || 1, letzte = L[L.length - 1];
  return { ...letzte, sieger, zeit: L.reduce((s, V) => s + V.zeit, 0), rest: [0, 1].map(i => L.reduce((s, V) => s + V.rest[i], 0) / n), a: Z('a'), b: Z('b'), folge: [], gaenge: L.map(V => V.sieger) };
}
// Treffer ohne Gegentreffer, eigene Haut, Versatz, Zeit, Atem → { punkte 0..100, siegel 0..3, teile: [{ n, v, von, t }], satz }. Ein Siegel gibt es nur fuer einen Sieg
export function wertung(V) {
  const a = V.a, b = V.b, win = V.sieger === 'ich', T = [], add = (n, v, von, t) => T.push({ n, v: round(kl(v, 0, von)), von, t }); add('Treffer ohne Gegentreffer', a.serieMax * 3, 24, `${a.serieMax} in Folge`); add('Haut gerettet', V.rest[0] * 26, 22, b.treffer ? `${b.treffer} Treffer eingesteckt` : 'Kein einziger Gegentreffer'); add('Versatz', a.versatz * 4, 20, a.versatz ? `${a.versatz}-mal versetzt` : 'Nie versetzt'); add('Zeit', 20 * kl((100 - V.zeit) / 65, 0, 1), 20, `${round(V.zeit)} Sekunden`); add('Atem', a.matt ? 8 - a.matt * 4 : 10 + min(4, a.atemMin * 0.15), 14, a.matt ? `${a.matt}-mal außer Atem` : 'Immer bei Atem');
  let p = round(min(100, T.reduce((s, q) => s + q.v, 0) * STUFEN[V.stufe].wert)); if (!win) p = round(p * 0.4); const s = !win ? 0 : p >= 70 ? 3 : p >= 48 ? 2 : 1, satz = !win ? (V.sieger === 'x' ? 'Beide stehen noch. Man einigt sich auf Suppe.' : V.rest[1] < 0.2 ? 'Knapp daneben. Der andere muss sich auch erst einmal setzen.' : 'Der Boden ist frisch gefegt. Das weißt du jetzt aus der Nähe.') : s === 3 ? 'So steht es im Fechtbuch. Mit Zeichnung.' : s === 2 ? 'Sauber gefochten. Walpurgis hat kurz hochgesehen.' : 'Gewonnen ist gewonnen. Über den Rest reden wir morgen.'; return { punkte: p, siegel: s, teile: T, satz };
}

// ---------- Lehrstuecke: kleine Aufgaben. pruef(verlauf) → { gut, stand, von } laesst sich auch waehrend des Kampfes fragen ----------
const zaehl = (n, von, noch = true) => ({ gut: noch && n >= von, stand: min(n, von), von }), sieg = V => V.sieger === 'ich';
export const LEHRSTUECKE = [
  { id: 'ersterhieb', n: 'Das spitze Ende', d: 'Triff deinen Gegner fünfmal.', rat: 'Kurz drücken, dann wieder in die Hut. Mehr ist es am Anfang nicht.', ich: { t: 'swordsman', s: 0 }, er: { t: 'militia', s: 0 }, stufe: 'lehrling', pruef: V => zaehl(V.a.treffer, 5) },
  { id: 'schild', n: 'Dafür ist der Schild', d: 'Wehre sechs Hiebe ab.', rat: 'Abwehr halten kostet Atem. Zwischendurch loslassen.', ich: { t: 'spearman', s: 1 }, er: { t: 'maceman', s: 2 }, stufe: 'lehrling', pruef: V => zaehl(V.a.abwehr + V.a.versatz, 6) },
  { id: 'versatz', n: 'Im richtigen Augenblick', d: 'Versetze einen Hieb und triff danach doppelt.', rat: 'Erst drücken, wenn die Waffe schon unterwegs ist.', ich: { t: 'swordsman', s: 1 }, er: { t: 'maceman', s: 1 }, stufe: 'lehrling', pruef: V => zaehl(V.a.doppelt, 1) },
  { id: 'dreiversatz', n: 'Dreimal ist kein Zufall', d: 'Versetze drei Hiebe hintereinander, ohne getroffen zu werden oder nur abzuwehren.', rat: 'Schau auf die Schulter, nicht auf die Klinge.', ich: { t: 'monk', s: 1 }, er: { t: 'axeman', s: 1 }, stufe: 'geselle', pruef: V => zaehl(V.a.versatzMax, 3) },
  { id: 'wucht', n: 'Mit Anlauf', d: 'Lande drei wuchtige Hiebe.', rat: 'Halten, bis die Arme zittern. Loslassen, wenn er die Deckung senkt.', ich: { t: 'maceman', s: 1 }, er: { t: 'spearman', s: 1 }, stufe: 'lehrling', pruef: V => zaehl(V.a.wuchtig, 3) },
  { id: 'luft', n: 'Danebenhauen lassen', d: 'Weiche drei Hieben mit einem Schritt zurück aus.', rat: 'Spät zurücktreten, nicht früh. Früh hat er noch Zeit, es sich zu überlegen.', ich: { t: 'climber', s: 2 }, er: { t: 'maceman', s: 1 }, stufe: 'lehrling', pruef: V => zaehl(V.a.ausgewichen, 3) },
  { id: 'nachstich', n: 'Wer wartet, gewinnt', d: 'Gewinne und triff dabei nur nach einer Abwehr oder einem Versatz.', rat: 'Abwehren, zustechen, wieder abwehren. Langweilig ist nur der Gegner.', ich: { t: 'swordsman', s: 1 }, er: { t: 'swordsman', s: 2 }, stufe: 'lehrling', pruef: V => { let ab = -9, frei = 0; for (const [t, k, i] of V.folge) { if ((k === 'abwehr' || k === 'versatz') && i === 0) ab = t; else if (k === 'treffer' && i === 0 && t - ab > 1.6) frei++; } return { gut: sieg(V) && !frei, stand: frei ? 0 : sieg(V) ? 1 : 0, von: 1, aus: frei > 0 }; } },
  { id: 'atem', n: 'Lange Luft', d: 'Gewinne, ohne einmal außer Atem zu kommen.', rat: 'Zwei Hiebe, eine Pause. Der andere atmet auch.', ich: { t: 'axeman', s: 2 }, er: { t: 'maceman', s: 2 }, stufe: 'geselle', pruef: V => ({ gut: sieg(V) && !V.a.matt, stand: sieg(V) && !V.a.matt ? 1 : 0, von: 1, aus: V.a.matt > 0 }) },
  { id: 'finte', n: 'Gar nicht so gemeint', d: 'Täusche dreimal an und gewinne.', rat: 'Hieb halten, dann Abwehr drücken. Er zuckt, du nicht.', ich: { t: 'climber', s: 1 }, er: { t: 'spearman', s: 1 }, stufe: 'geselle', pruef: V => ({ gut: sieg(V) && V.a.finte > 2, stand: min(3, V.a.finte), von: 3 }) },
  { id: 'unterlaufen', n: 'Unter der Spitze', d: 'Besiege einen Langspießer mit einer kurzen Waffe.', rat: 'Nach seinem Stoß zwei Schritte vor. Dort ist sein Spieß nur noch ein Geländer.', ich: { t: 'maceman', s: 2 }, er: { t: 'pikeman', s: 1 }, stufe: 'lehrling', pruef: V => zaehl(sieg(V) ? 1 : 0, 1) },
  { id: 'meister', n: 'Das Meisterstück', d: 'Triff mit einem Meisterstück und gewinne.', rat: 'Erst wenn er taumelt oder nach Luft schnappt. Sonst wehrt er es einfach ab.', ich: { t: 'swordsman', s: 2 }, er: { t: 'axeman', s: 2 }, stufe: 'geselle', pruef: V => ({ gut: sieg(V) && V.a.meisterTreffer > 0, stand: V.a.meisterTreffer > 0 ? 1 : 0, von: 1 }) },
  { id: 'walpurgis', n: 'Die Meisterin persönlich', d: 'Besiege Walpurgis. Höflich bleiben.', rat: 'Sie macht keine Fehler. Du musst ihr einen schenken, der wie deiner aussieht.', ich: { t: 'swordsman', s: 1 }, er: { t: 'swordsman', s: 1 }, stufe: 'walpurgis', pruef: V => zaehl(sieg(V) ? 1 : 0, 1) },
];
