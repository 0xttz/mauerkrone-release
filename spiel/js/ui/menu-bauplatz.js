// Freies Bauen: Am Fuß der Fahne steht nach dem Spatenstich die Mitte der Hauptburg.
import { h, svg, spring } from './menu-kit.js';
import { arms, icon } from './art/index.js';

const stil = `
.mm-kartenbild:has(.mm-bauwahl) { flex: 0 1 21rem; width: auto; min-height: 0; }
.mm-kartenbild:has(.mm-bauwahl) .mm-karte { position: absolute; inset: 0; }
.mm-bauwahl .mm-startmarke {
  width: 2.5rem; height: 2.75rem; margin: -2.125rem 0 0 -.625rem;
  transform-origin: .625rem 2.125rem; opacity: 1;
}
.mm-bauwahl .mm-startmarke::before, .mm-bauwahl .mm-startmarke::after { content: none; }
.mm-bauwahl .mm-startmarke:hover, .mm-bauwahl .mm-startmarke:focus-visible { z-index: 1; transform: scale(1.12); }
.mm-bauwahl .mm-startmarke:focus-visible { outline: .15rem solid #37220f; box-shadow: 0 0 0 .25rem #ffecab; }
.mm-bauwahl .mm-startmarke[aria-pressed=true] { margin-left: -1.25rem; transform-origin: 50% 2.125rem; }
.mm-bauwahl .mm-svg { display: block; position: absolute; inset: 0; pointer-events: none; }
.mm-bauwahl svg { width: 100%; height: auto; }
.mm-bauwahl .mm-bauschild { width: 1.75rem; margin: 0 auto; }
.mm-bauweg { flex: 0 0 100%; display: flex; align-items: center; justify-content: center; gap: .375rem; white-space: nowrap; font-size: .9375rem; min-height: 1.875rem; color: var(--tinte); }
.mm-bauweg b { color: var(--zinnober-dunkel); font-size: 1rem; }
.mm-bauweg b:has(+ span)::after { content: '·'; margin-left: .375rem; color: var(--text-leise); }
.mm-bauweg span { display: inline-flex; align-items: center; gap: .125rem; }
.mm-bauweg svg { width: 1.25rem; height: 1.25rem; }
`;

// Weiße Schwalbenschwänze auf den freien Plätzen, das eigene Wappen auf dem gewählten.
// Die Nummer sitzt bei beiden auf demselben Kartenpunkt.
const fahne = (nr, frei) => svg(`<svg viewBox="0 0 40 44" xmlns="http://www.w3.org/2000/svg">
  <g stroke="#422819" stroke-width="1.55" stroke-linejoin="round">
    ${frei ? `<path fill="#a6652e" d="M8.7 4h2.6v29H8.7z"/>
    <path fill="#fff8e4" d="M11 6C20 1 25 10 36 5L30 14L36 20C24 25 21 16 11 21Z"/>
    <path fill="#d8ad73" stroke="none" d="M20 5.2Q21.7 11 19 19.6L24 20.5Q20 14 24 6.1ZM30 14L29 16 34 19Z"/>
    <path fill="none" stroke="#996130" stroke-width="1.2" d="M12 8C18 4 23 10 32.5 7.9M12 18.3Q17 16 23 18.3T32.4 19.1"/>
    <circle cx="10" cy="4" r="2.7" fill="#db992e"/><circle cx="9.4" cy="3.5" r="1.2" fill="#ffe28b" stroke="none"/>` : ''}
    <circle cx="${frei ? 10 : 20}" cy="34" r="${frei ? 7 : 9}" fill="${frei ? '#fff5d9' : '#f6c251'}"/>
  </g>
  <text x="${frei ? 10 : 20}" y="38" text-anchor="middle" fill="#251404" font-weight="800" font-size="13">${nr}</text>
</svg>`);

const waren = [['stein', 'Stein', 'stone'], ['eisen', 'Eisen', 'iron'], ['pech', 'Pech', 'pitch']];
const gemessen = new WeakMap();
let arbeit;
// Die Bildvorschau enthält keine Geländedaten. Erst nach dem Blättern für die eine
// offene Karte messen. Pro Kartenbild bleiben nur die kurzen Wegeangaben erhalten.
function vermessen(k, r, gruppe, zeig) {
  if (gemessen.has(r)) return zeig(gemessen.get(r));
  setTimeout(() => {
    if (!gruppe.isConnected || typeof Worker === 'undefined') return;
    arbeit?.terminate();
    try {
      const w = arbeit = new Worker(new URL('./menu-bauplatz-wege.js', import.meta.url), { type: 'module' });
      const fertig = () => { w.terminate(); if (arbeit === w) arbeit = null; };
      w.onmessage = ({ data }) => {
        fertig();
        if (data?.length !== r.starts.length) return;
        gemessen.set(r, data);
        if (gruppe.isConnected) zeig(data);
      };
      w.onerror = fertig;
      w.postMessage({ gen: k.gen, map: k.map });
    } catch { /* Auch ohne Hintergrundarbeit sind die Fahnen wählbar. */ }
  }, 250);
}

export function bauplaetze(st, k, r, marken, angabe, wappen) {
  const { starts, N } = r, platz = st.bauplatz;
  let wahl = platz?.karte === k.id && Number.isInteger(platz.start) && starts[platz.start] ? platz.start : 0;
  let blick = wahl, wege;
  const gruppe = h('.mm-bauwahl', { role: 'group', 'aria-label': 'Burgplatz wählen', onkeydown: e => {
    if (e.key.startsWith('Arrow') && !e.altKey && !e.metaKey && !e.ctrlKey && spring(gruppe, e.key)) { e.preventDefault(); e.stopPropagation(); }
  } }, h('style', stil));
  const zeile = h('.mm-bauweg'), schild = svg(arms(wappen, { size: 36 }), 'mm-svg mm-bauschild');
  const zeig = i => {
    blick = i;
    const w = wege?.[i];
    zeile.replaceChildren(h('b', i === wahl ? `Burgplatz ${i + 1}` : `Platz ${i + 1} wählen`));
    if (w) zeile.append('Weg in Kacheln', ...waren.map(([key, name, bild]) =>
      h('span', { title: `Fußweg zum nächsten Vorkommen · ${name}` }, svg(icon(bild)), Number.isFinite(w[key]) ? String(w[key]) : '–')));
    else if (i === wahl) zeile.append('Fahne wählen');
  };
  const setz = i => {
    wahl = i;
    st.bauplatz = { karte: k.id, start: i };
    fahnen.forEach((b, j) => {
      const frei = i !== j;
      b.classList.toggle('frei', frei);
      b.setAttribute('aria-pressed', String(!frei));
      b.replaceChildren(fahne(j + 1, frei));
      if (!frei) b.prepend(schild);
    });
    zeig(i);
  };
  const fahnen = starts.map((s, i) => h('button.mm-startmarke', {
    type: 'button', title: `Burgplatz ${i + 1}`, 'aria-label': `Burgplatz ${i + 1}`,
    style: { left: `${s.x / N * 100}%`, top: `${s.z / N * 100}%` },
    onpointerenter: () => zeig(i), onpointerleave: () => zeig(wahl),
    onfocus: () => zeig(i), onblur: () => zeig(wahl), onclick: () => setz(i)
  }));
  gruppe.append(...fahnen);
  marken.replaceChildren(gruppe);
  for (const t of angabe.children) if (t.textContent === `bis ${k.platz} Burgen`) t.textContent = `${starts.length} Burgplätze`;
  angabe.prepend(zeile);
  setz(wahl);
  vermessen(k, r, gruppe, liste => {
    wege = liste;
    fahnen.forEach((b, i) => {
      const weg = 'Fußweg in Kacheln\n' + waren.map(([key, name]) => `${name} ${Number.isFinite(wege[i][key]) ? wege[i][key] : '–'}`).join(' · ');
      b.title += ' · ' + weg;
      b.setAttribute('aria-description', weg);
    });
    zeig(blick);
  });
}
