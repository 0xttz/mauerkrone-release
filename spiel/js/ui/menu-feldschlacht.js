// Die freie Feldschlacht: klares Zweiseiten-Buch (links das Schlachtfeld samt Wetter & Zeit,
// rechts dein Gesamtheer und alle Gegner in einer Ansicht) sowie der Stammheer-Zug.
import { h, svg, knopf, wahl, schalter } from './menu-kit.js';
import { grund } from './menu-malen.js';
import { buchseite } from './menu-frieden.js';
import { rahmen } from './menu-rahmen.js';
import { truppenbild } from './art/aufgebot.js';
import { ich, fortschritt } from './menu-stand.js';
import { nachweis } from './menu-siegel.js';
import { HEERPROBE } from '../data/missions/heerprobe.js';
import { portrait, arms } from './art/index.js';
import { ARMY_SIZES, FIELD_MAP } from '../data/field-battle.js';
import { PLAIN_MAP } from '../data/field-plain.js';
import { FIELD_MAPS, FIELD_MAP_IDS, FIELD_WEATHER, FIELD_WEATHER_IDS, FIELD_DAYTIME, FIELD_DAYTIME_IDS } from '../data/field-maps.js';
import { ALL_FIELD_LORDS, FIELD_FACTIONS, FIELD_PROFILES, getFieldProfile, feldTyp } from '../data/field-parteien.js';
import { SICHTBARE_HEERZUEGE, erstelleStammheer } from '../data/stammheer.js';
import { renderStammheerSpread } from './menu-stammheer.js';
import {
  ARMY_SIZE_LABELS,
  ARMY_TEMPLATES,
  PARTEI_HEER_NAMEN,
  feldEinheitName,
  feldEinheitBild,
} from '../data/field-armee.js';
import { gegnerInfo, FRAKTIONEN } from '../data/fraktionen.js';
import { bildchen } from './menu-karten.js';
import { fieldSetup, missionSetup } from './menu-partie.js';

const FALLBACK_FIELDS = {
  ford: { map: FIELD_MAP, name: 'Die Furt von Lodenried', goal: 'Fährhof', middle: 'Furt', tipp: 'Die Reiterei muss durch die Furt Schritt gehen. Stelle Spieße ans Ufer.' },
  plain: { map: PLAIN_MAP, name: 'Hohenfeld', goal: 'Wachhof', middle: 'Höhe', tipp: 'Offener Rücken ohne Deckung. Halte eine Reserve gegen Reiterstöße.' },
};

const WEATHER_LABELS = { klar: 'Klar', regen: 'Landregen', sturm: 'Sturm', nebel: 'Nebel', schnee: 'Schnee' };
const DAYTIME_LABELS = { morgen: 'Morgen', mittag: 'Mittag', abend: 'Abend', nacht: 'Nacht' };

const MAP_LABELS = {
  ford: 'Lodenried',
  plain: 'Hohenfeld',
  pass: 'Hohlweg',
  ridge: 'Höhenrücken',
  causeway: 'Moordamm',
  clearing: 'Waldschneise',
  frozen: 'Firnweiher',
};

const kopieListe = L => (L || []).map(e => ({ typ: e.typ, n: e.n, rolle: e.rolle || 'vorn' }));

function feldEintrag(id) {
  const f = FIELD_MAPS?.[id] || FALLBACK_FIELDS[id] || FALLBACK_FIELDS.ford;
  return {
    id,
    map: f.map || (id === 'plain' ? PLAIN_MAP : FIELD_MAP),
    name: f.n || f.name || id,
    et: MAP_LABELS[id] || f.ortMitte || f.et || f.n || id,
    guard: f.guard || f.wache || 'Wache',
    goal: f.ortNord || f.goal || f.ziel || 'Zielhof',
    middle: f.ortMitte || f.middle || f.mitte || 'Mitte',
    tipp: f.tipp || f.plan || f.d || '',
  };
}

function gegnerBild(id, size = 96) {
  if (!id) return truppenbild('spearman', { size, crop: 'kopf' });
  const info = gegnerInfo(id);
  const face = portrait(info?.bild || id, 'neutral', { size, crop: 'kopf' });
  return face || truppenbild('knight', { size, crop: 'kopf' });
}

function gegnerKurz(id) {
  if (!id) return 'Wache';
  if (id === 'zwiesel') return 'Brüder';
  if (id === 'orden') return 'Orden';
  if (id === 'prussen') return 'Prußen';
  if (id === 'litauen') return 'Litauen';
  if (id === 'polen') return 'Polen';
  if (id === 'danzig') return 'Danzig';
  return gegnerInfo(id)?.kurz || FRAKTIONEN[id]?.name || id;
}

function fasseTruppenZusammen(liste) {
  const m = new Map();
  for (const e of liste || []) {
    const t = feldTyp(e.typ);
    m.set(t, (m.get(t) || 0) + (e.n | 0));
  }
  return [...m.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
}

function vorlagenName(t, eigenePartei) {
  if (t.id === 'partei' && eigenePartei !== 'frei' && PARTEI_HEER_NAMEN[eigenePartei]) {
    return PARTEI_HEER_NAMEN[eigenePartei];
  }
  return t.n;
}

function mache(m, { wahl: zuletzt = m.feldwahl } = {}) {
  const mapIds = Array.isArray(FIELD_MAP_IDS) && FIELD_MAP_IDS.length ? FIELD_MAP_IDS : ['ford', 'plain'];
  const weatherIds = Array.isArray(FIELD_WEATHER_IDS) && FIELD_WEATHER_IDS.length ? FIELD_WEATHER_IDS : ['klar', 'regen', 'sturm', 'nebel', 'schnee'];
  const daytimeIds = Array.isArray(FIELD_DAYTIME_IDS) && FIELD_DAYTIME_IDS.length ? FIELD_DAYTIME_IDS : ['morgen', 'mittag', 'abend', 'nacht'];
  const factionIds = Array.isArray(FIELD_FACTIONS) && FIELD_FACTIONS.length ? FIELD_FACTIONS : ['orden', 'prussen', 'litauen', 'polen', 'danzig'];
  const allLords = Array.isArray(ALL_FIELD_LORDS) && ALL_FIELD_LORDS.length ? ALL_FIELD_LORDS : [null, 'meinloh', 'zwiesel', 'richenza'];
  const burgLords = allLords.filter(id => !id || !factionIds.includes(id));

  let {
    modus = 'einzel',
    size = ARMY_SIZES[0],
    lord = null,
    terrain = mapIds[0],
    eigenePartei = 'frei',
    wetter = weatherIds[0],
    zeit = daytimeIds.includes('mittag') ? 'mittag' : daytimeIds[0],
    vorbereitung = true,
    vorlage = 'ausgewogen',
  } = zuletzt || {};

  if (!mapIds.includes(terrain)) terrain = mapIds[0];
  if (!ARMY_TEMPLATES.some(t => t.id === vorlage)) vorlage = 'ausgewogen';

  const baueHeer = () => {
    const tpl = ARMY_TEMPLATES.find(t => t.id === vorlage) || ARMY_TEMPLATES[0];
    return tpl.baue(size, eigenePartei === 'frei' ? null : eigenePartei);
  };
  let armeeListe = baueHeer();

  // ---------- Stammheer-Zustand (nur sichtbare Heerzüge, kein Preußen wenn zurückgestellt) ----------
  const ketten = SICHTBARE_HEERZUEGE;
  let stammheer = m.stammheer || null;
  const standardKette = ketten[0]?.id || 'firngau';

  const speichereStammheer = next => {
    stammheer = next;
    m.stammheer = next;
    try { m.game?.keep?.('stammheer', next)?.catch?.(() => {}); } catch {}
  };
  const stelleStammheerNeu = () => {
    const p = eigenePartei === 'frei' ? 'frei' : eigenePartei;
    const neu = erstelleStammheer({ name: ich.name || 'Firngauer Banner', partei: p, ketteId: standardKette });
    m.stammNachbericht = null;
    speichereStammheer(neu);
    baueHeerzugBuch();
  };

  // ---------- Kopfbalken: Modus-Umschalter + eigenes Wappenschild ----------
  const probeDone = fortschritt.von('lehre4');
  const einzelTab = h('button.mm-field-tab', { type: 'button', role: 'tab', 'aria-selected': modus === 'einzel' ? 'true' : 'false', onclick: () => setModus('einzel') }, 'Einzelschlacht');
  const zugTab = h('button.mm-field-tab', { type: 'button', role: 'tab', 'aria-selected': modus === 'heerzug' ? 'true' : 'false', onclick: () => setModus('heerzug') }, 'Stammheer-Zug');
  const probeTab = h('button.mm-field-tab', { type: 'button', role: 'tab', 'aria-selected': modus === 'probe' ? 'true' : 'false', title: 'Die Heerprobe am Kammstein — Übung in vier Gängen', onclick: () => setModus('probe') },
    'Heerprobe (Übung)',
    probeDone ? h('span.mm-probe-mark.fertig', { title: nachweis(probeDone) || 'Gemeistert' }, '✓') : h('span.mm-probe-mark.neu', { title: 'Empfohlen zum Kennenlernen' }, '•'),
  );
  const tabs = h('.mm-field-tabs', { role: 'tablist', 'aria-label': 'Schlachtmodus' }, einzelTab, zugTab, probeTab);
  const wappenKopf = h('span.mm-field-heading');
  const aktualisiereKopfWappen = () => {
    const f = eigenePartei !== 'frei' ? FRAKTIONEN[eigenePartei] : null;
    wappenKopf.title = f ? f.name : ich.name;
    wappenKopf.replaceChildren(svg(arms(f?.wappen || ich.arms, { size: 46 })));
  };

  // ---------- LINKE SEITE: DAS SCHLACHTFELD (Karte, 7 Miniaturen, Wetter, Zeit, Pionierphase) ----------
  const initField = feldEintrag(terrain);
  const mapCanvas = bildchen(initField.map, { eilig: true });
  const preview = h('.mm-kartenbild', mapCanvas);
  const titleEl = h('h2'), tipEl = h('p.mm-field-land-tip');

  function selectField(id) {
    const field = feldEintrag(id);
    const { ops = [], size: side = 144 } = field.map?.gen || {};
    const label = (name, x, z) => h('span.mm-field-site', {
      style: { left: (100 * x / side) + '%', top: (100 * z / side) + '%' },
    }, name);
    if (terrain !== id) mapCanvas.setz(field.map, true);
    terrain = id;
    titleEl.textContent = field.name;
    tipEl.textContent = field.tipp || `Erobere ${field.goal} oder schlage das gegnerische Heer.`;
    preview.replaceChildren(
      mapCanvas,
      ...ops.filter(op => op.op === 'site').map(site => label(site.name, site.x, site.z)),
      label(field.middle, side / 2, side / 2),
    );
    if (!lord) aktualisiereSteckbrief();
  }

  const landscapes = wahl(
    mapIds.map(id => {
      const f = feldEintrag(id);
      return [id, [bildchen(f.map, { size: 64, eilig: true }), h('span', f.et)], f.name];
    }),
    terrain,
    selectField,
    { name: 'Schlachtfeld', art: 'mm-field-terrain' },
  );

  const wetterWahl = wahl(
    weatherIds.map(id => [id, WEATHER_LABELS[id] || FIELD_WEATHER?.[id]?.n || id, FIELD_WEATHER?.[id]?.d || '']),
    wetter,
    v => { wetter = v; },
    { name: 'Wetter', art: 'mm-field-pills' },
  );
  const zeitWahl = wahl(
    daytimeIds.map(id => [id, DAYTIME_LABELS[id] || FIELD_DAYTIME?.[id]?.n || id, FIELD_DAYTIME?.[id]?.d || '']),
    zeit,
    v => { zeit = v; },
    { name: 'Tageszeit', art: 'mm-field-pills' },
  );
  const vorbSwitch = schalter(vorbereitung, v => { vorbereitung = v; }, { name: 'Vorbereitungs- & Pionierphase' });

  const envBox = h('.mm-field-env',
    h('.mm-field-env-row', h('span.mm-field-env-label', 'Wetter'), wetterWahl),
    h('.mm-field-env-row', h('span.mm-field-env-label', 'Tageszeit'), zeitWahl),
    h('label.mm-field-toggle',
      h('span', 'Pionierphase vor dem Kampf', h('small', 'Spitzpfähle, Gräben & Pechspuren vor dem Hornstoß stellen')),
      vorbSwitch,
    ),
  );

  const linksSeite = h('.mm-field-land',
    h('.mm-field-land-head', titleEl, tipEl),
    preview,
    landscapes,
    envBox,
  );

  // ---------- RECHTE SEITE: DEIN HEER (Größe, Banner, Gesamtheer-Wahl + Truppenbildnisse) & ALLE GEGNER ----------
  const strength = wahl(
    ARMY_SIZES.map(n => [n, String(n), ARMY_SIZE_LABELS[n] || String(n)]),
    size,
    n => {
      size = n;
      armeeListe = baueHeer();
      aktualisiereHeer();
    },
    { name: 'Heeresgröße', art: 'mm-field-size' },
  );
  strength.dataset.erst = '';

  const bannerEintraege = [
    ['frei', [svg(arms(ich.arms, { size: 22 })), 'Haus'], 'Eigenes Haus'],
    ...factionIds.map(id => {
      const F = FRAKTIONEN[id];
      const kurz = id === 'orden' ? 'Orden' : F?.name || id;
      return [id, [F?.wappen ? svg(arms(F.wappen, { size: 22 })) : null, kurz], F?.name || id];
    }),
  ];
  const bannerWahl = wahl(
    bannerEintraege,
    eigenePartei,
    id => {
      eigenePartei = id;
      if (id !== 'frei') vorlage = 'partei';
      else if (vorlage === 'partei') vorlage = 'ausgewogen';
      armeeListe = baueHeer();
      aktualisiereKopfWappen();
      baueHeerAuswahl();
      aktualisiereHeer();
    },
    { name: 'Eigenes Banner', art: 'mm-field-banner' },
  );

  const heerHost = h('.mm-field-heer-host');
  const heerDesc = h('p.mm-field-heer-desc');
  const troopStrip = h('.mm-field-troops', { 'aria-label': 'Truppenübersicht' });

  function baueHeerAuswahl() {
    const sichtbar = ARMY_TEMPLATES.filter(t => t.id !== 'partei' || eigenePartei !== 'frei');
    if (!sichtbar.some(t => t.id === vorlage)) vorlage = sichtbar[0].id;
    const comp = wahl(
      sichtbar.map(t => [
        t.id,
        [h('b', vorlagenName(t, eigenePartei)), h('small', t.kurz)],
        t.d,
      ]),
      vorlage,
      id => {
        vorlage = id;
        armeeListe = baueHeer();
        aktualisiereHeer();
      },
      { name: 'Heeresart', art: 'mm-field-archetypes' },
    );
    heerHost.replaceChildren(comp);
  }

  function aktualisiereHeer() {
    const tpl = ARMY_TEMPLATES.find(t => t.id === vorlage) || ARMY_TEMPLATES[0];
    heerDesc.textContent = tpl.d;
    const gruppen = fasseTruppenZusammen(armeeListe);
    const kurzTyp = typ => feldEinheitName(typ).replace(/^Leichte /, 'L. ').replace(/schütze$/, '').replace(/knecht$/, '').replace(/^Langspießer$/, 'Langspieß');
    troopStrip.replaceChildren(...gruppen.map(([typ, count]) => {
      const face = truppenbild(typ, { size: 64, crop: 'kopf' }) || truppenbild(feldEinheitBild(typ), { size: 64, crop: 'kopf' });
      return h('.mm-field-troop', { title: `${count} × ${feldEinheitName(typ)}` },
        h('.mm-field-troop-img', face ? svg(face) : null, h('span.zahl', String(count))),
        h('small', kurzTyp(typ)),
      );
    }));
  }

  // ---------- ALLE GEGNER IN EINER ANSICHT (Burgherren 2 Zeilen + Große Parteien 1 Zeile) ----------
  const gegnerBtns = new Map();
  function macheGegnerKnopf(id, istPartei) {
    const info = id ? gegnerInfo(id) : null;
    const shield = istPartei && info?.arms ? h('span.mm-field-mini-wappen', { html: arms(info.arms, { size: 18 }) }) : null;
    const b = h(`button.mm-field-gegner${istPartei ? '.partei' : ''}`, {
      type: 'button',
      role: 'radio',
      'aria-checked': lord === id ? 'true' : 'false',
      title: id ? (info?.n || id) : feldEintrag(terrain).guard,
      onclick: () => waehleGegner(id),
    },
    h('.mm-field-gegner-img', svg(gegnerBild(id, 64)), shield),
    h('span', gegnerKurz(id)),
    );
    gegnerBtns.set(id, b);
    return b;
  }

  const gegnerGroup = h('.mm-field-gegner-wrap', { role: 'radiogroup', 'aria-label': 'Gegner' },
    h('.mm-field-lords-grid', burgLords.map(id => macheGegnerKnopf(id, false))),
    h('.mm-field-factions-row', factionIds.map(id => macheGegnerKnopf(id, true))),
  );

  const cardArt = h('.mm-field-card-art');
  const cardName = h('b'), cardStil = h('span.mm-field-stil');
  const cardGut = h('span.mm-field-chip.gut'), cardSchlecht = h('span.mm-field-chip.schlecht');
  const card = h('.mm-field-card',
    cardArt,
    h('.mm-field-card-body',
      h('.mm-field-card-head', cardName, cardStil),
      h('.mm-field-traits', cardGut, cardSchlecht),
    ),
  );

  function waehleGegner(id) {
    lord = id;
    for (const [k, btn] of gegnerBtns) btn.setAttribute('aria-checked', k === lord ? 'true' : 'false');
    aktualisiereSteckbrief();
  }

  function aktualisiereSteckbrief() {
    const info = lord ? gegnerInfo(lord) : null;
    const p = (typeof getFieldProfile === 'function' ? getFieldProfile(lord) : null) || FIELD_PROFILES?.[lord] || {};
    const f = feldEintrag(terrain);
    const face = svg(gegnerBild(lord, 96));
    const shield = info?.arms ? h('span.mm-field-card-wappen', { html: arms(info.arms, { size: 26 }) }) : null;
    cardArt.replaceChildren(face, ...(shield ? [shield] : []));
    cardName.textContent = p.n || info?.n || f.guard;
    cardStil.textContent = p.stil || (lord ? 'Feldherr' : 'Garnison');
    const gut = (p.staerken || [])[0];
    const schlecht = (p.schwaechen || [])[0];
    cardGut.textContent = gut ? '+ ' + gut : '';
    cardGut.hidden = !gut;
    cardSchlecht.textContent = schlecht ? '− ' + schlecht : '';
    cardSchlecht.hidden = !schlecht;
  }

  const rechtsSeite = h('.mm-field-orders',
    h('.mm-field-sec',
      h('.mm-field-sec-head', h('h3', 'Dein Heer'), strength),
      bannerWahl,
      heerHost,
      heerDesc,
      troopStrip,
    ),
    h('.mm-field-sec.mm-field-sec-gegner',
      h('.mm-field-sec-head', h('h3', 'Dein Gegner'), h('span.mm-field-sec-meta', 'Burgherren & Große Parteien')),
      gegnerGroup,
      card,
    ),
  );

  // ---------- STAMMHEER-ZUG (ruhiges Zweiseiten-Buch ohne Preußen-Umschalter) ----------
  // WICHTIG: zwei feste Container behalten, damit `shBuch.replaceChildren` nie das gemalte `.mm-grund`-Canvas löscht!
  const shLinksSlot = h('.sh-slot');
  const shRechtsSlot = h('.sh-slot');
  const shBuch = grund(h('.mm-buch.sh-buch', shLinksSlot, shRechtsSlot), buchseite);
  function baueHeerzugBuch() {
    if (!stammheer) {
      shLinksSlot.replaceChildren(h('.sh-col', h('h2', 'Stammheer-Zug'), h('p.mm-field-land-tip', 'Noch kein Stamm-Heer im Lager.')));
      shRechtsSlot.replaceChildren();
      return;
    }
    const { links, rechts } = renderStammheerSpread(stammheer, {
      nachbericht: m.stammNachbericht || null,
      onChange: next => { m.stammNachbericht = null; speichereStammheer(next); },
      onReset: () => stelleStammheerNeu(),
      onStartBattle: (stand, etappe) => { m.stammNachbericht = null; startHeerzug(etappe, stand); },
    });
    shLinksSlot.replaceChildren(links);
    shRechtsSlot.replaceChildren(rechts);
  }

  function startHeerzug(etappeArg, standArg) {
    const stand = standArg || stammheer;
    if (!stand) return;
    const kette = ketten.find(k => k.id === (stand.ketteId || stand.kette)) || ketten[0];
    const idx = Math.min(stand.schlachtNr ?? stand.etappe ?? 0, (kette?.etappen?.length || 1) - 1);
    const et = etappeArg || kette?.etappen?.[idx] || {};
    const eSize = (et.feindStaerke || 1) >= 1.25 ? 240 : 120;
    const eLord = et.gegner ?? et.lord ?? lord;
    const eMap = et.map || et.terrain || terrain;
    const opt = {
      stammheer: stand,
      eigenePartei: eigenePartei === 'frei' ? (stand.partei && stand.partei !== 'frei' ? stand.partei : null) : eigenePartei,
      wetter: et.wetter || wetter,
      zeit: et.tageszeit || et.zeit || zeit,
      vorbereitung: true,
    };
    speichereStammheer(stand);
    m.feldwahl = merkenWahl();
    m.beginne(fieldSetup(eSize, eLord, eMap, opt));
  }

  // ---------- Heerprobe (Übung am Kammstein) ----------
  const probeMapCanvas = bildchen(HEERPROBE.map, { eilig: true });
  const probeFace = svg(portrait('burgwart', 'froh', { size: 96, crop: 'kopf' }) || truppenbild('knight', { size: 96, crop: 'kopf' }));
  const probeNachweis = probeDone ? (nachweis(probeDone) || 'Bereits gemeistert') : 'Empfohlen vor großen Einzelschlachten';
  const probeSteps = [
    ['1', 'Schlachtkarte & Baumeister', 'Auf der historischen Schlachtkarte (Tab) die Linie auf die Anhöhe schieben und Baumeister Spitzpfähle außerhalb feindlicher Reichweite einschlagen lassen.', 'pikeman', 'engineer'],
    ['2', 'Zweites Treffen & Ablösen', 'Hellebardiere rücken frisch hinter den Kamm nach und lösen die ermüdete erste Reihe per Knopfdruck mitten im Gedränge ab.', 'halberdier', 'medic'],
    ['3', 'Wurfspeer, Scheinflucht & Hinterhalt', 'Leichte Reiter plänkeln vor Spießen, locken hitzige Verfolger zur Wende — und Waldschützen eröffnen den Hinterhalt vom Waldrand.', 'lightcav', 'ranger'],
    ['4', 'Freies Finale mit Pechspur', 'Ohne Stützräder gegen Kunz’ Hauptbanner: Entzündet die Pechspur am Nordhang, haltet das Haldenlager oder brecht sein Heer.', 'knight', 'swordsman'],
  ];
  const probeLinks = h('.mm-field-land.mm-probe-land',
    h('.mm-field-land-head', h('h2', HEERPROBE.n), h('p.mm-field-land-tip', HEERPROBE.sub)),
    h('.mm-kartenbild', probeMapCanvas),
    h('.mm-field-card.mm-probe-card',
      h('.mm-field-card-art', probeFace),
      h('.mm-field-card-body',
        h('.mm-field-card-head', h('b', 'Burgwart Utz Riegel'), h('span.mm-field-stil', probeDone ? 'Gemeistert' : 'Lehrmeister')),
        h('p.mm-field-plan', '„Ehe Ihr ganze Heere verheizt: Kommt an den Kammstein. Vier Gänge, ein Bergrücken, und am Ende kein Netz.“'),
        h('span.mm-probe-status', { class: probeDone ? 'fertig' : '' }, probeNachweis),
      ),
    ),
  );
  const probeRechts = h('.mm-field-orders.mm-probe-orders.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Die vier Gänge der Heerprobe' },
    h('.mm-field-sec-head', h('h3', 'Vier Gänge in einer Schlacht'), h('span.mm-field-sec-meta', 'Etwa 8–12 Minuten')),
    h('ol.mm-probe-liste', probeSteps.map(([nr, titel, text, u1, u2]) =>
      h('li.mm-probe-gang',
        h('span.mm-probe-nr', nr),
        h('.mm-probe-copy', h('b', titel), h('p', text)),
        h('.mm-probe-icons', svg(truppenbild(u1, { size: 42, crop: 'kopf' })), svg(truppenbild(u2, { size: 42, crop: 'kopf' }))),
      ),
    )),
  );
  const probeBuch = grund(h('.mm-buch.mm-probe-buch', probeLinks, probeRechts), buchseite);

  // ---------- Startknopf & Umschalten ----------
  const einzelBuch = grund(h('.mm-buch', linksSeite, rechtsSeite), buchseite);
  const startBtn = knopf('Ins Feld', {
    art: 'haupt gross',
    on: () => {
      if (modus === 'heerzug') return startHeerzug();
      if (modus === 'probe') {
        m.feldwahl = merkenWahl();
        return m.beginne({ ...missionSetup(HEERPROBE, 2), rueckkehr: 'feldschlacht' });
      }
      m.feldwahl = merkenWahl();
      const opt = {
        eigenePartei: eigenePartei === 'frei' ? null : eigenePartei,
        wetter,
        zeit,
        vorbereitung,
        armeeListe: kopieListe(armeeListe),
        vorlage,
      };
      m.beginne(fieldSetup(size, lord, terrain, opt));
    },
  });

  function merkenWahl() {
    return { modus, size, lord, terrain, eigenePartei, wetter, zeit, vorbereitung, vorlage };
  }

  function setModus(next) {
    modus = next;
    einzelTab.setAttribute('aria-selected', modus === 'einzel' ? 'true' : 'false');
    zugTab.setAttribute('aria-selected', modus === 'heerzug' ? 'true' : 'false');
    probeTab.setAttribute('aria-selected', modus === 'probe' ? 'true' : 'false');
    einzelBuch.hidden = modus !== 'einzel';
    shBuch.hidden = modus !== 'heerzug';
    probeBuch.hidden = modus !== 'probe';
    startBtn.textContent = modus === 'heerzug' ? 'Zur nächsten Schlacht' : modus === 'probe' ? 'Heerprobe beginnen' : 'Ins Feld';
    startBtn.disabled = false;
    if (modus === 'heerzug') {
      if (!stammheer) stelleStammheerNeu();
      else baueHeerzugBuch();
    } else if (modus === 'einzel') {
      aktualisiereHeer();
    }
  }

  if (!stammheer && m.game?.keep) {
    m.game.keep('stammheer').then(data => {
      if (data && !stammheer) {
        stammheer = data;
        m.stammheer = data;
        if (modus === 'heerzug') baueHeerzugBuch();
      }
    }).catch(() => {});
  }

  aktualisiereKopfWappen();
  selectField(terrain);
  baueHeerAuswahl();
  aktualisiereHeer();
  waehleGegner(lord);
  setModus(modus);

  const el = rahmen(m, {
    titel: 'Feldschlacht',
    unter: 'Feld, Heer und Gegner auf einen Blick wählen',
    rechts: [tabs, wappenKopf],
    leib: [einzelBuch, shBuch, probeBuch],
    tasten: [['↑ ↓', 'wandern'], ['← →', 'wählen']],
    knoepfe: [startBtn],
  });
  el.classList.add('mm-field');
  return { el, fokus: () => (modus === 'heerzug' || modus === 'probe' ? startBtn : strength), merkzettel: () => ({ wahl: merkenWahl() }) };
}

export const feldschlacht = { mache };
