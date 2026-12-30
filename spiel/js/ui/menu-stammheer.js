// Lager- und Heeresansicht für das persistente Stamm-Heer (Säule 5).
// Unterstützt sowohl die Einzel-Tafel (renderStammheerPanel) als auch die ruhige Doppelseite
// im Feldschlacht-Buch (renderStammheerSpread: links Heerzug & Ausheben, rechts Stamm-Fähnlein).
import { UNITS } from '../data/units.js';
import { GRADES, SCHOOLS, effects, school } from '../data/drill.js';
import {
  ROLLEN, ROLLEN_IDS, EHRENZEICHEN, EHREN_IDS, HEERZUG_KETTEN, SICHTBARE_HEERZUEGE,
  AUSHEB_TYPEN, STANDARD_GROESSE, HEIL_ANTEIL,
  feldTyp, faehnleinPreis,
} from '../data/stammheer.js';
import {
  auffrischVorschau, auffrischen, ausruhenUndHeilen, schuleWaehlen,
  ehrenzeichenVerleihen, neuesFaehnleinAusheben, rolleAendern, faehnleinAufloesen,
} from '../sim/stammheer.js';
import { h, knopf, wahl, roemisch, svg, zahl } from './menu-kit.js';
import { truppenbild } from './art/aufgebot.js';

const TYP_LABEL = {
  halberdier: 'Hellebardier',
  pavisier: 'Pavesenschütze',
  lightcav: 'Leichter Reiter',
};

const WETTER_LABEL = {
  klar: 'Klar',
  nebel: 'Nebel',
  regen: 'Regen',
  schnee: 'Schnee',
  sturm: 'Sturm',
};

const ZEIT_LABEL = {
  morgen: 'Morgen',
  mittag: 'Mittag',
  abend: 'Abend',
};

const typName = (typ, units) => units?.[typ]?.n || TYP_LABEL[typ] || units?.[feldTyp(typ, units)]?.n || typ;

function sorgeFuerStil() {
  if (typeof document === 'undefined' || document.getElementById('mm-stammheer-style')) return;
  const st = document.createElement('style');
  st.id = 'mm-stammheer-style';
  st.textContent = `
.sh-wrap { display: flex; flex-direction: column; gap: .75rem; color: var(--tinte); font-family: var(--schrift); }
.sh-kopf { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1rem; border-bottom: 1px solid rgba(90,62,28,.3); padding-bottom: .55rem; }
.sh-titel { flex: 1 1 12rem; min-width: 0; }
.sh-titel h2 { margin: 0; font: 600 1.85rem/1.05 var(--schrift-titel); color: var(--zinnober-dunkel); }
.sh-titel .sh-sub { font-size: .92rem; color: var(--tinte-weich); margin-top: .15rem; }
.sh-kasse { display: flex; gap: .55rem; align-items: center; }
.sh-wert { background: rgba(96,68,32,.13); border: 1px solid rgba(96,68,32,.3); border-radius: .2rem; padding: .24rem .6rem; font-variant-numeric: tabular-nums; display: flex; align-items: baseline; gap: .32rem; }
.sh-wert b { font-size: 1.08rem; color: var(--tinte); }
.sh-wert small { font-size: .74rem; color: var(--tinte-weich); text-transform: uppercase; letter-spacing: .04em; }
.sh-wert.gold b { color: #8c5c0d; }
.sh-wert.ruhm b { color: var(--zinnober-dunkel); }
.sh-actions { display: flex; gap: .5rem; align-items: center; }
.sh-etappen { display: grid; grid-template-columns: 1fr; gap: .4rem; }
.sh-etappe { border: 1px solid rgba(90,62,28,.3); background: rgba(255,250,238,.55); border-radius: .2rem; padding: .45rem .65rem; font-size: .88rem; line-height: 1.28; display: grid; gap: .08rem; }
.sh-etappe.fertig { background: rgba(95,138,58,.14); border-color: rgba(63,99,37,.45); }
.sh-etappe.dran { background: rgba(236,197,118,.48); border-color: #935822; box-shadow: inset 0 0 .5rem rgba(166,96,17,.22); }
.sh-etappe.offen { opacity: .68; }
.sh-etappe-top { display: flex; justify-content: space-between; align-items: baseline; gap: .5rem; }
.sh-etappe b { font-size: .96rem; color: var(--tinte); }
.sh-etappe.fertig b { color: #36591e; }
.sh-etappe.dran b { color: #682317; }
.sh-etappe small { color: var(--tinte-weich); font-size: .82rem; }
.sh-bericht { background: rgba(178,58,36,.09); border: 1px solid rgba(178,58,36,.35); border-left: 4px solid var(--zinnober); border-radius: .2rem; padding: .5rem .75rem; font-size: .88rem; }
.sh-bericht.sieg { background: rgba(95,138,58,.12); border-color: rgba(63,99,37,.42); border-left-color: #4f792f; }
.sh-bericht h3 { margin: 0 0 .2rem; font: 600 1.15rem/1.1 var(--schrift-titel); color: var(--zinnober-dunkel); }
.sh-bericht.sieg h3 { color: #36591e; }
.sh-bericht ul { margin: .2rem 0 0; padding-left: 1.1rem; font-size: .84rem; }
.sh-meldung { padding: .35rem .65rem; border-radius: .18rem; font-size: .88rem; background: rgba(96,68,32,.14); border-left: 3px solid #935822; }
.sh-meldung.fehler { background: rgba(178,58,36,.12); border-left-color: var(--zinnober); color: #7c2415; }
.sh-liste { display: grid; grid-template-columns: 1fr; gap: .55rem; }
.sh-karte { display: flex; flex-direction: column; gap: .42rem; background: rgba(255,250,238,.66); border: 1px solid rgba(90,62,28,.34); border-radius: .22rem; padding: .58rem .72rem; box-shadow: 0 1px 2px rgba(30,18,6,.1); }
.sh-karte.tot { opacity: .68; background: rgba(180,150,120,.22); border-style: dashed; }
.sh-karte-kopf { display: flex; gap: .6rem; align-items: flex-start; }
.sh-bild { flex: none; width: 3.35rem; height: 3.35rem; border-radius: .18rem; overflow: hidden; border: 1px solid #5a3d20; background: #1d1712; }
.sh-bild svg { width: 100%; height: 100%; display: block; }
.sh-meta { flex: 1; min-width: 0; }
.sh-name-zeile { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; flex-wrap: wrap; }
.sh-name { font: 600 1.2rem/1.05 var(--schrift-titel); color: var(--zinnober-dunkel); }
.sh-typ { font-size: .84rem; color: var(--tinte-weich); }
.sh-badges { display: flex; flex-wrap: wrap; gap: .26rem; margin-top: .22rem; }
.sh-badge { font-size: .76rem; padding: .08rem .38rem; border-radius: .15rem; background: rgba(96,68,32,.14); border: 1px solid rgba(96,68,32,.26); color: var(--tinte); }
.sh-badge.rang2 { background: rgba(217,164,65,.28); border-color: #96691d; color: #5b3b06; }
.sh-badge.rang3 { background: rgba(178,58,36,.2); border-color: #7c2415; color: #5d180d; }
.sh-badge.schule { background: rgba(44,99,173,.14); border-color: rgba(44,99,173,.42); color: #1b4176; }
.sh-badge.ehre { background: rgba(95,138,58,.18); border-color: rgba(63,99,37,.45); color: #2f5119; }
.sh-stats { display: grid; grid-template-columns: 1fr 1fr; gap: .55rem; font-size: .82rem; }
.sh-bar-zeile { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: .12rem; font-variant-numeric: tabular-nums; }
.sh-bar { height: .38rem; border-radius: .2rem; background: rgba(64,40,16,.22); overflow: hidden; }
.sh-bar > i { display: block; height: 100%; background: #4f792f; width: calc(var(--w, 0) * 100%); }
.sh-bar.warn > i { background: var(--zinnober); }
.sh-bar.xp > i { background: #b58221; }
.sh-rolle-zeile { display: flex; align-items: center; gap: .4rem; font-size: .82rem; }
.sh-select { font: inherit; font-size: .84rem; background: #fbf4e4; color: var(--tinte); border: 1px solid rgba(90,62,28,.42); border-radius: .16rem; padding: .16rem .38rem; }
.sh-chronik { margin: 0; padding: .24rem .45rem; background: rgba(96,68,32,.08); border-left: 2px solid rgba(90,62,28,.35); font-size: .8rem; font-style: italic; color: var(--tinte-weich); list-style: none; }
.sh-chronik li + li { margin-top: .1rem; }
.sh-aktionen { display: flex; flex-direction: column; gap: .32rem; border-top: 1px dashed rgba(90,62,28,.24); padding-top: .38rem; }
.sh-akt-zeile { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; font-size: .82rem; }
.sh-vorschau { font-size: .8rem; color: var(--tinte-weich); font-variant-numeric: tabular-nums; }
.sh-vorschau.warn { color: #8b2010; font-weight: 700; }
.sh-schulen { display: grid; grid-template-columns: 1fr 1fr; gap: .35rem; }
.sh-schule-btn { text-align: left; border: 1px solid rgba(90,62,28,.34); background: rgba(255,252,244,.68); border-radius: .18rem; padding: .28rem .45rem; font-size: .78rem; cursor: pointer; }
.sh-schule-btn:hover { background: rgba(236,197,118,.38); border-color: #935822; }
.sh-schule-btn.an { background: rgba(44,99,173,.14); border-color: #2c63ad; }
.sh-schule-btn b { display: block; color: var(--tinte); font-size: .84rem; }
.sh-schule-btn span { display: block; color: var(--tinte-weich); font-size: .75rem; line-height: 1.2; }
.sh-ausheben { display: grid; gap: .38rem; padding: .58rem .72rem; background: rgba(96,68,32,.1); border: 1px solid rgba(90,62,28,.3); border-radius: .2rem; }
.sh-ausheben h3 { margin: 0; font: 600 1.2rem/1.05 var(--schrift-titel); color: var(--zinnober-dunkel); }
.sh-ausheben-row { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .55rem; font-size: .86rem; }
.sh-heer-chronik { font-size: .82rem; color: var(--tinte-weich); display: grid; gap: .18rem; border-top: 1px solid rgba(90,62,28,.22); padding-top: .4rem; }
.sh-heer-chronik b { color: var(--tinte); font-size: .84rem; }
.sh-wrap .knopf.klein, .sh-col .knopf.klein { font-size: .8rem; padding: .2rem .5rem; min-height: 1.65rem; }
.sh-col { display: flex; flex-direction: column; gap: .6rem; min-height: 0; color: var(--tinte); font-family: var(--schrift); }
.sh-col-rechts-liste { flex: 1; min-height: 0; padding-right: .35rem; }
`;
  document.head.appendChild(st);
}

function schulKurztext(typ, sc, units) {
  const real = feldTyp(typ, units);
  const L = effects(typ, sc).length ? effects(typ, sc) : effects(real, sc);
  if (!L.length) return '';
  return L.slice(0, 2).map(e => `${e.t} ${e.v}`).join(' · ');
}

function sichereKette(stamm) {
  if (!SICHTBARE_HEERZUEGE.some(k => k.id === stamm.ketteId)) {
    const neu = SICHTBARE_HEERZUEGE[0]?.id || 'firngau';
    stamm.ketteId = neu;
    stamm.schlachtNr = Math.min(stamm.schlachtNr | 0, (HEERZUG_KETTEN[neu]?.etappen?.length || 4) - 1);
  }
  return HEERZUG_KETTEN[stamm.ketteId] || SICHTBARE_HEERZUEGE[0] || HEERZUG_KETTEN.firngau;
}

function baueStammSteuerung(stamm, { onChange, onStartBattle, onReset, onBack, nachbericht = null, units = UNITS } = {}) {
  sorgeFuerStil();
  const zustand = {
    auffrisch: {},
    offenSchule: null,
    offenEhre: null,
    neuTyp: 'spearman',
    neuRolle: 'vorn',
    meldung: '',
    fehler: false,
  };
  let zeichneFn = () => {};

  const melde = (txt, fehler = false) => {
    zustand.meldung = txt;
    zustand.fehler = fehler;
  };

  const fuehreAus = (res, erfolgText) => {
    if (!res || !res.ok) melde(res?.why || 'Nicht möglich.', true);
    else {
      melde(erfolgText || 'Ausgeführt.', false);
      onChange?.(stamm);
    }
    zeichneFn();
  };

  function zeichneEtappen(kette) {
    const akt = stamm.schlachtNr | 0;
    return h('.sh-etappen', kette.etappen.map((et, i) => {
      const cls = i < akt ? 'fertig' : i === akt ? 'dran' : 'offen';
      const status = i < akt ? 'Geschlagen' : i === akt ? 'Nächstes Treffen' : 'Bevorstehend';
      return h(`.sh-etappe.${cls}`,
        h('.sh-etappe-top',
          h('b', `${et.nr}. ${et.n}`),
          h('small', `${et.gold} G · ${et.ruhm} R`),
        ),
        h('small', `${status} · ${et.gegnerName} · ${WETTER_LABEL[et.wetter] || et.wetter}, ${ZEIT_LABEL[et.tageszeit] || et.tageszeit}`),
      );
    }));
  }

  function zeichneNachbericht() {
    if (!nachbericht) return null;
    const cls = nachbericht.sieg ? 'sieg' : '';
    const kopf = nachbericht.sieg
      ? `Sieg bei ${nachbericht.ort}! (+${nachbericht.belohnungGold} G, +${nachbericht.belohnungRuhm} R)`
      : `Rückzug bei ${nachbericht.ort} (+${nachbericht.belohnungGold} G, +${nachbericht.belohnungRuhm} R)`;
    const zeilen = [];
    if (nachbericht.aufstiege?.length) zeilen.push(h('li', `Aufstiege: ${nachbericht.aufstiege.map(a => `${a.name} → ${a.rang}`).join(', ')}`));
    if (nachbericht.gefalleneNamen?.length) zeilen.push(h('li', `Vollständig gefallen: ${nachbericht.gefalleneNamen.join(', ')}`));
    for (const t of (nachbericht.eintraege || []).slice(0, 3)) zeilen.push(h('li', t));
    return h(`.sh-bericht.${cls}`,
      h('h3', kopf),
      h('div', `Bilanz: ${nachbericht.siege} Siege · ${nachbericht.ueberlebende} kehrten zurück · ${nachbericht.verluste} gefallen`),
      zeilen.length ? h('ul', zeilen) : null,
    );
  }

  function zeichneFaehnleinKarte(f) {
    const real = feldTyp(f.typ, units);
    const bild = truppenbild(real, { size: 64, crop: 'kopf', title: typName(f.typ, units) });
    const gr = Math.max(0, Math.min(3, f.gr | 0));
    const grad = GRADES[gr] || GRADES[0];
    const nextGrad = GRADES[gr + 1] || null;
    const xpBasis = grad.xp;
    const xpAnteil = nextGrad ? Math.max(0, Math.min(1, ((f.xp || 0) - xpBasis) / Math.max(1, nextGrad.xp - xpBasis))) : 1;
    const fehl = Math.max(0, (f.n0 | 0) - (f.n | 0));
    const staerkeAnteil = f.n0 > 0 ? f.n / f.n0 : 0;

    const aktSchule = f.sc ? (school(f.typ, f.sc) || school(real, f.sc)) : null;
    const schulen = SCHOOLS[f.typ] || SCHOOLS[real] || [];
    const kannSchule = gr >= 1 && schulen.length > 0;
    const kannEhre = gr >= 2;

    if (zustand.auffrisch[f.id] === undefined && fehl > 0) zustand.auffrisch[f.id] = fehl;
    const gewaehlt = Math.max(0, Math.min(fehl, zustand.auffrisch[f.id] | 0));
    const vorschau = fehl > 0 ? auffrischVorschau(f, gewaehlt, units) : null;
    const heilMenge = fehl > 0 ? Math.min(fehl, Math.max(1, Math.ceil(fehl * HEIL_ANTEIL))) : 0;

    const rollenSel = h('select.sh-select', {
      'aria-label': `Rolle für ${f.name}`,
      onchange: ev => fuehreAus(rolleAendern(stamm, f.id, ev.target.value), `${roemisch(f.nr)}. ${f.name}: Rolle „${ROLLEN[ev.target.value]}“.`),
    }, ROLLEN_IDS.map(rid => h('option', { value: rid, selected: f.rolle === rid }, ROLLEN[rid])));

    const schulBlock = zustand.offenSchule === f.id && kannSchule
      ? h('.sh-schulen', [1, 2].map(scNr => {
        const S = school(f.typ, scNr) || school(real, scNr);
        if (!S) return null;
        return h(`button.sh-schule-btn${f.sc === scNr ? '.an' : ''}`, {
          type: 'button',
          onclick: () => {
            const res = schuleWaehlen(stamm, f.id, scNr, units);
            if (res.ok) zustand.offenSchule = null;
            fuehreAus(res, `${roemisch(f.nr)}. ${f.name} lernt „${S.n}“.`);
          },
        }, h('b', `${S.n}${f.sc === scNr ? ' (aktiv)' : ''}`), h('span', schulKurztext(f.typ, scNr, units) || S.d));
      }))
      : null;

    const ehrenBlock = zustand.offenEhre === f.id && kannEhre
      ? h('.sh-akt-zeile', EHREN_IDS.map(eid => {
        const e = EHRENZEICHEN[eid];
        const hat = (f.ehren || []).includes(eid);
        const offen = !hat && gr >= e.abGrad;
        return knopf(`${e.n} (${e.ruhm} R)`, {
          art: 'klein',
          aus: !offen || (stamm.ruhm | 0) < e.ruhm,
          titel: e.d,
          on: () => {
            const res = ehrenzeichenVerleihen(stamm, f.id, eid);
            if (res.ok) zustand.offenEhre = null;
            fuehreAus(res, `${roemisch(f.nr)}. ${f.name} erhält „${e.n}“.`);
          },
        });
      }))
      : null;

    const letzteChronik = (f.chronik || []).slice(-2);

    return h(`.sh-karte${f.n <= 0 ? '.tot' : ''}`,
      h('.sh-karte-kopf',
        h('.sh-bild', bild ? svg(bild) : null),
        h('.sh-meta',
          h('.sh-name-zeile',
            h('.sh-name', `${roemisch(f.nr)}. ${f.name}`),
            h('.sh-typ', typName(f.typ, units)),
          ),
          h('.sh-badges',
            h(`.sh-badge.rang${gr}`, grad.n),
            aktSchule ? h('.sh-badge.schule', aktSchule.n) : (kannSchule ? h('.sh-badge', 'Schule offen') : null),
            ...(f.ehren || []).map(eid => EHRENZEICHEN[eid] ? h('.sh-badge.ehre', EHRENZEICHEN[eid].n) : null),
          ),
        ),
      ),
      h('.sh-stats',
        h('div',
          h('.sh-bar-zeile', h('span', 'Köpfe'), h('b', `${f.n} / ${f.n0}`)),
          h(`.sh-bar${staerkeAnteil < 0.7 ? '.warn' : ''}`, { style: { '--w': staerkeAnteil } }, h('i')),
        ),
        h('div',
          h('.sh-bar-zeile', h('span', nextGrad ? `XP bis ${nextGrad.n}` : 'Meisterrang'), h('b', nextGrad ? `${Math.round(f.xp || 0)} / ${nextGrad.xp}` : `${Math.round(f.xp || 0)}`)),
          h('.sh-bar.xp', { style: { '--w': xpAnteil } }, h('i')),
        ),
      ),
      h('.sh-rolle-zeile', h('span', 'Treffen:'), rollenSel,
        stamm.faehnlein.length > 1
          ? knopf('Auflösen', {
            art: 'still klein',
            titel: 'Fähnlein aus dem Stamm-Heer entlassen',
            on: () => fuehreAus(faehnleinAufloesen(stamm, f.id), `${roemisch(f.nr)}. ${f.name} wurde aufgelöst.`),
          })
          : null,
      ),
      letzteChronik.length ? h('ul.sh-chronik', letzteChronik.map(z => h('li', z))) : null,
      h('.sh-aktionen',
        fehl > 0 ? h('.sh-akt-zeile',
          h('span', 'Neulinge:'),
          knopf('−', { art: 'klein', aus: gewaehlt <= 1, on: () => { zustand.auffrisch[f.id] = Math.max(1, gewaehlt - 1); zeichneFn(); } }),
          h('b', String(gewaehlt)),
          knopf('+', { art: 'klein', aus: gewaehlt >= fehl, on: () => { zustand.auffrisch[f.id] = Math.min(fehl, gewaehlt + 1); zeichneFn(); } }),
          knopf(`Auffrischen (${vorschau.kosten} G)`, {
            art: 'klein',
            aus: (stamm.gold | 0) < vorschau.kosten || gewaehlt <= 0,
            on: () => {
              const res = auffrischen(stamm, f.id, gewaehlt, units);
              if (res.ok) zustand.auffrisch[f.id] = Math.max(0, (f.n0 | 0) - (f.n | 0));
              fuehreAus(res, `${roemisch(f.nr)}. ${f.name} mit ${gewaehlt} Neulingen aufgefrischt.`);
            },
          }),
          knopf(`Ausruhen (+${heilMenge})`, {
            art: 'klein',
            aus: !!f.geheilt,
            titel: f.geheilt ? 'Bereits gerastet' : 'Leichtverwundete kehren ohne XP-Verlust zurück',
            on: () => fuehreAus(ausruhenUndHeilen(stamm, f.id), `${roemisch(f.nr)}. ${f.name}: ${heilMenge} Verwundete genasen ohne XP-Verlust.`),
          }),
        ) : null,
        vorschau && fehl > 0
          ? h(`.sh-vorschau${vorschau.verliertRang ? '.warn' : ''}`,
            `Vorschau: XP ${vorschau.xpAlt} → ${vorschau.xpNeu}` +
            (vorschau.verliertRang ? ` · Rang sinkt von ${GRADES[vorschau.grAlt].n} auf ${GRADES[vorschau.grNeu].n}!` : ` · Rang bleibt ${GRADES[vorschau.grNeu].n}`),
          )
          : null,
        (kannSchule || kannEhre) ? h('.sh-akt-zeile',
          kannSchule ? knopf(aktSchule ? 'Schule wechseln' : 'Kampfschule wählen', {
            art: 'klein',
            on: () => { zustand.offenSchule = zustand.offenSchule === f.id ? null : f.id; zustand.offenEhre = null; zeichneFn(); },
          }) : null,
          kannEhre ? knopf('Ehrenzeichen verleihen', {
            art: 'klein',
            on: () => { zustand.offenEhre = zustand.offenEhre === f.id ? null : f.id; zustand.offenSchule = null; zeichneFn(); },
          }) : null,
        ) : null,
        schulBlock,
        ehrenBlock,
      ),
    );
  }

  function zeichneAusheben() {
    const gr = STANDARD_GROESSE[zustand.neuTyp] || 12;
    const preis = faehnleinPreis(zustand.neuTyp, gr, units);
    const typSel = h('select.sh-select', {
      'aria-label': 'Truppengattung ausheben',
      onchange: ev => { zustand.neuTyp = ev.target.value; zeichneFn(); },
    }, AUSHEB_TYPEN.map(t => h('option', { value: t, selected: zustand.neuTyp === t }, `${typName(t, units)} (${STANDARD_GROESSE[t] || 12})`)));
    const rollSel = h('select.sh-select', {
      'aria-label': 'Rolle für neues Fähnlein',
      onchange: ev => { zustand.neuRolle = ev.target.value; },
    }, ROLLEN_IDS.map(rid => h('option', { value: rid, selected: zustand.neuRolle === rid }, ROLLEN[rid])));

    return h('.sh-ausheben',
      h('h3', 'Neues Fähnlein ausheben'),
      h('.sh-ausheben-row',
        typSel,
        rollSel,
        knopf(`Ausheben (${zahl(preis)} G)`, {
          art: 'klein',
          aus: (stamm.gold | 0) < preis,
          on: () => {
            const res = neuesFaehnleinAusheben(stamm, zustand.neuTyp, zustand.neuRolle, gr, units);
            fuehreAus(res, res.ok ? `${roemisch(res.faehnlein.nr)}. ${res.faehnlein.name} ausgehoben.` : '');
          },
        }),
      ),
    );
  }

  function baueKetteWahl() {
    if (SICHTBARE_HEERZUEGE.length <= 1 || stamm.schlachtNr !== 0 || (stamm.siege | 0) !== 0) return null;
    return wahl(
      SICHTBARE_HEERZUEGE.map(k => [k.id, k.n]),
      stamm.ketteId,
      id => { stamm.ketteId = id; onChange?.(stamm); zeichneFn(); },
      { name: 'Heerzug wählen' },
    );
  }

  return {
    zustand,
    setZeichne: fn => { zeichneFn = fn; },
    sichereKette: () => sichereKette(stamm),
    baueKetteWahl,
    zeichneEtappen,
    zeichneNachbericht,
    zeichneFaehnleinKarte,
    zeichneAusheben,
    startInfo: kette => {
      const fertig = (stamm.schlachtNr | 0) >= kette.etappen.length;
      return {
        fertig,
        naechste: fertig ? null : kette.etappen[stamm.schlachtNr | 0],
        gesamtKopf: (stamm.faehnlein || []).reduce((s, f) => s + (f.n | 0), 0),
        kopfSoll: (stamm.faehnlein || []).reduce((s, f) => s + (f.n0 | 0), 0),
      };
    },
    onStartBattle,
    onReset,
    onBack,
  };
}

// Doppelseiten-Ansicht für das Feldschlacht-Buch: links Heerzug & Kasse, rechts Fähnlein-Karten.
export function renderStammheerSpread(stamm, opts = {}) {
  const ctl = baueStammSteuerung(stamm, opts);
  const links = h('.sh-col.sh-col-links.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Heerzug-Überblick' });
  const rechts = h('.sh-col.sh-col-rechts');
  const listeHost = h('.sh-col-rechts-liste.rollen', { tabindex: 0, 'data-rollen': true, 'aria-label': 'Stamm-Fähnlein' });
  const rechtsKopf = h('.mm-field-sec-head');
  rechts.append(rechtsKopf, listeHost);

  const zeichne = () => {
    const kette = ctl.sichereKette();
    const { gesamtKopf, kopfSoll } = ctl.startInfo(kette);
    const chronik = (stamm.chronik || []).slice(-3);

    links.replaceChildren(...[
      h('.sh-kopf',
        h('.sh-titel',
          h('h2', stamm.name || 'Stamm-Heer'),
          h('.sh-sub', `${kette.n} · ${stamm.siege | 0} Siege · ${stamm.niederlagen | 0} Niederlagen`),
        ),
        ctl.onReset ? knopf('Neu aufstellen', { art: 'still klein', on: () => ctl.onReset() }) : null,
      ),
      ctl.baueKetteWahl(),
      h('.sh-kasse',
        h('.sh-wert.gold', h('b', zahl(stamm.gold | 0)), h('small', 'Gold')),
        h('.sh-wert.ruhm', h('b', zahl(stamm.ruhm | 0)), h('small', 'Ruhm')),
        h('.sh-wert', h('b', `${gesamtKopf}/${kopfSoll}`), h('small', 'Köpfe')),
      ),
      ctl.zeichneEtappen(kette),
      ctl.zeichneNachbericht(),
      ctl.zustand.meldung ? h(`.sh-meldung${ctl.zustand.fehler ? '.fehler' : ''}`, ctl.zustand.meldung) : null,
      ctl.zeichneAusheben(),
      chronik.length ? h('.sh-heer-chronik', h('b', 'Heereschronik'), ...chronik.map(z => h('span', `„${z}“`))) : null,
    ].filter(Boolean));

    rechtsKopf.replaceChildren(
      h('h3', 'Deine Stamm-Fähnlein'),
      h('span.mm-field-sec-meta', `${(stamm.faehnlein || []).length} Fähnlein`),
    );
    listeHost.replaceChildren(h('.sh-liste', (stamm.faehnlein || []).map(ctl.zeichneFaehnleinKarte)));
  };

  ctl.setZeichne(zeichne);
  zeichne();
  return { links, rechts, aktualisiere: zeichne };
}

export function renderStammheerPanel(stamm, opts = {}) {
  const ctl = baueStammSteuerung(stamm, opts);
  const root = h('.sh-wrap');

  const zeichne = () => {
    const kette = ctl.sichereKette();
    const { fertig, naechste, gesamtKopf, kopfSoll } = ctl.startInfo(kette);
    const kopfZeile = h('.sh-kopf',
      h('.sh-titel',
        h('h2', stamm.name || 'Stamm-Heer'),
        h('.sh-sub', `${kette.n} · ${gesamtKopf}/${kopfSoll} Köpfe · ${stamm.siege | 0} Siege · ${stamm.niederlagen | 0} Niederlagen`),
      ),
      ctl.baueKetteWahl(),
      h('.sh-kasse',
        h('.sh-wert.gold', h('b', zahl(stamm.gold | 0)), h('small', 'Gold')),
        h('.sh-wert.ruhm', h('b', zahl(stamm.ruhm | 0)), h('small', 'Ruhm')),
      ),
      h('.sh-actions',
        ctl.onBack ? knopf('Zurück', { on: () => ctl.onBack() }) : null,
        knopf(fertig ? 'Heerzug wiederholen' : 'Zur nächsten Schlacht', {
          art: 'haupt gross',
          aus: gesamtKopf <= 0,
          titel: naechste ? `${naechste.n} gegen ${naechste.gegnerName}` : 'Alle vier Etappen geschlagen',
          on: () => ctl.onStartBattle?.(stamm, naechste),
        }),
      ),
    );
    const chronik = (stamm.chronik || []).slice(-2);
    const heerChronik = chronik.length
      ? h('.sh-heer-chronik', h('b', 'Heereschronik:'), ...chronik.map(z => h('span', `„${z}“`)))
      : null;

    root.replaceChildren(...[
      kopfZeile,
      ctl.zeichneEtappen(kette),
      ctl.zeichneNachbericht(),
      ctl.zustand.meldung ? h(`.sh-meldung${ctl.zustand.fehler ? '.fehler' : ''}`, ctl.zustand.meldung) : null,
      h('.sh-liste', (stamm.faehnlein || []).map(ctl.zeichneFaehnleinKarte)),
      ctl.zeichneAusheben(),
      heerChronik,
    ].filter(Boolean));
  };

  ctl.setZeichne(zeichne);
  zeichne();
  return root;
}
