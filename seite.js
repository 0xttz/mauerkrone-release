const SZENEN = {
  burgdorf: {
    titel: 'Burg & Dorfwerk',
    text: 'Holzfäller, Bäcker, Schmiede, Ochsenkarren und Baustellen greifen sichtbar ineinander.',
  },
  belagerung: {
    titel: 'Belagerung & Mauerbruch',
    text: 'Bliden, Leitern, Torsturm und Mannschaften im Takt — Steine hinterlassen echte Breschen.',
  },
  feldschlacht: {
    titel: 'Offene Feldschlacht',
    text: 'Geschlossene Fähnlein mit eigenem Banner, Flankenstößen, Rückhalt und echter Moral.',
  },
  winterburg: {
    titel: 'Jahreszeiten & Stimmung',
    text: 'Schnee auf Dächern und Feldern, gefrorene Ufer, Feuerlicht und wechselndes Wetter.',
  },
};

const formatDatum = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
};

const formatMB = bytes => (bytes ? `${(bytes / (1024 * 1024)).toFixed(0)} MB` : '');

// Betriebssystem erkennen und passenden Knopf leicht hervorheben
const isWin = /Windows/i.test(navigator.userAgent);
if (isWin) {
  document.getElementById('btn-mac')?.classList.remove('haupt');
  document.getElementById('btn-win')?.classList.add('haupt');
  const macBadge = document.querySelector('#btn-mac .lade-badge');
  const winBadge = document.querySelector('#btn-win .lade-badge');
  if (macBadge) { macBadge.textContent = 'Apple Silicon'; macBadge.classList.add('neutral'); }
  if (winBadge) { winBadge.textContent = 'Empfohlen'; winBadge.classList.remove('neutral'); }
}

// Szenen-Umschalter
const video = document.getElementById('schau-video');
const caption = document.getElementById('schau-caption');
const buttons = [...document.querySelectorAll('.reiter-knopf')];

for (const btn of buttons) {
  btn.addEventListener('click', () => {
    const key = btn.dataset.szene;
    const info = SZENEN[key];
    if (!info || btn.classList.contains('aktiv')) return;
    for (const b of buttons) {
      const an = b === btn;
      b.classList.toggle('aktiv', an);
      b.setAttribute('aria-selected', an ? 'true' : 'false');
    }
    video.poster = `schau/${key}.jpg`;
    video.src = `schau/${key}.mp4`;
    video.load();
    video.play().catch(() => {});
    caption.innerHTML = '';
    const st = document.createElement('strong');
    st.textContent = info.titel;
    const sp = document.createElement('span');
    sp.textContent = info.text;
    caption.append(st, sp);
  });
}

// Aktuelle Fassung aus dem Freigabekanal lesen
fetch('kanal/aktuell.json', { cache: 'no-store' })
  .then(r => (r.ok ? r.json() : null))
  .then(f => {
    if (!f) throw new Error('kein Kanal');
    const ver = f.version ? `Version ${f.version}` : `Stand ${f.commit || f.id}`;
    const datum = formatDatum(f.stand || f.zeit);
    const groesse = formatMB(f.groesse);

    const heroStand = document.getElementById('hero-stand');
    if (heroStand) heroStand.textContent = [ver, datum, f.commit ? `(${f.commit})` : ''].filter(Boolean).join(' · ');

    const sv = document.getElementById('stand-version');
    const sd = document.getElementById('stand-datum');
    const sg = document.getElementById('stand-groesse');
    const sl = document.getElementById('stand-liste');
    if (sv) sv.textContent = ver;
    if (sd) sd.textContent = [datum, f.commit ? `Build ${f.commit}` : ''].filter(Boolean).join(' · ');
    if (sg) sg.textContent = groesse ? `Update-Paket: ${groesse}` : '';
    if (sl) {
      sl.innerHTML = '';
      const liste = Array.isArray(f.neu) && f.neu.length ? f.neu : ['Erste freigegebene Vorabversion für macOS, Windows und Browser.'];
      for (const zeile of liste) {
        const li = document.createElement('li');
        li.textContent = zeile;
        sl.append(li);
      }
    }
    if (f.macUrl) document.getElementById('btn-mac')?.setAttribute('href', f.macUrl);
    if (f.winUrl) document.getElementById('btn-win')?.setAttribute('href', f.winUrl);
  })
  .catch(() => {
    const heroStand = document.getElementById('hero-stand');
    if (heroStand) heroStand.textContent = 'Vorabversion · macOS, Windows & Browser';
    const sv = document.getElementById('stand-version');
    const sl = document.getElementById('stand-liste');
    if (sv) sv.textContent = 'Aktuelle Vorabversion';
    if (sl) sl.innerHTML = '<li>Hinweis: Die Kanal-Datei wurde noch nicht erreicht — Downloads nutzen immer die neueste Veröffentlichung.</li>';
  });
