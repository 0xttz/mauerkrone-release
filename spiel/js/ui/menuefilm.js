// Stumme Kulisse des Hauptmenüs. Browser und WebKit spielen selbst, der
// Wegweiser bleibt stehen. Kein Zeichnen ins Canvas und kein eigener Bildtakt.
import { MENUEFILME, naechsterFilm as weiter } from '../data/filmfolge.js';

const datei = (name, typ) => new URL('../../assets/ladefilme/' + name + '.' + typ, import.meta.url).href;
let zuletzt;
function merken(name) {
  zuletzt = name;
  try { localStorage.setItem('mk.startbild', name); } catch { /* privates Fenster */ }
}

// Ein Aufruf pro Besuch. „raus“ räumt auch bei Abbruch mitten im Abruf oder
// während der Blende alle Quellen ab, bevor eine Unterseite oder Partie lädt.
export function menuefilm(menue, nachProbe) {
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  const besuch = new AbortController(), { signal } = besuch;
  const ort = document.createElement('div'), bild = new Image();
  ort.className = 'mm-filme';
  ort.setAttribute('aria-hidden', 'true');
  bild.alt = '';
  try { zuletzt ??= localStorage.getItem('mk.startbild'); } catch { /* ohne Merker */ }
  merken(weiter(zuletzt));
  bild.src = datei(zuletzt, 'jpg');
  ort.append(bild);
  menue.prepend(ort);

  let jetzt, danach, blende, bereit = false, fort = false;
  const defekt = new Set();
  const ruht = () => signal.aborted || !bereit || fort || document.hidden || ruhig.matches;

  function loesen(clip) {
    if (!clip) return;
    clip.abruf.abort();
    const f = clip.film;
    f.ontimeupdate = f.onplaying = f.onerror = null;
    if (clip.bild != null) f.cancelVideoFrameCallback(clip.bild);
    f.pause();
    f.remove();
    if (clip.url) {
      f.removeAttribute('src');
      f.load();
      URL.revokeObjectURL(clip.url);
    } else if (f.hasAttribute('src')) {
      f.removeAttribute('src');
      f.load();
    }
  }
  function stoppen() {
    blende?.cancel();
    loesen(danach);
    loesen(jetzt);
    jetzt = danach = blende = null;
  }

  function fehlt(clip) {
    if (clip.abruf.signal.aborted) return;
    defekt.add(clip.name);
    if (clip === danach) {
      blende?.cancel();
      blende = null;
      loesen(danach);
      danach = null;
      if (jetzt) {
        const f = jetzt.film;
        merken(jetzt.name);
        f.loop = true;
        if (f.paused && !ruht()) abspielen(jetzt);
        if (!ruht()) vorbereiten(weiter(clip.name));
      }
    } else {
      stoppen();
      bild.src = datei(clip.name, 'jpg');
    }
    // Bei gesperrter automatischer Wiedergabe beim Foto bleiben, statt
    // nacheinander sämtliche Filme vom Datenträger zu holen.
  }

  function erstesBild(clip) {
    if (clip !== danach || blende) return;
    const f = clip.film;
    f.onplaying = null;
    f.classList.add('da');
    merken(clip.name);
    const uebernehmen = () => {
      if (clip !== danach) return;
      loesen(jetzt);
      jetzt = clip;
      danach = blende = null;
    };
    if (!jetzt) return uebernehmen();
    // Bis zum ersten fertigen Bild bleibt der vorige Film voll sichtbar
    // und läuft bei verspätetem Anschluss notfalls in einer Schleife.
    jetzt.film.loop = false;
    blende = f.animate({ opacity: [0, 1] }, { duration: 840, easing: 'ease-in-out' });
    blende.onfinish = uebernehmen;
  }

  function abspielen(clip) {
    if (ruht() || !clip?.bereit) return;
    if (!clip.laeuft) {
      const f = clip.film;
      if (f.requestVideoFrameCallback) clip.bild = f.requestVideoFrameCallback(() => erstesBild(clip));
      else f.onplaying = () => erstesBild(clip);
      clip.laeuft = true;
    }
    clip.film.play().catch(() => { if (!ruht()) fehlt(clip); });
  }

  function zeit(clip) {
    if (ruht() || blende) return;
    const f = clip.film, rest = f.duration - f.currentTime;
    // Bei verdeckten Ebenen meldet WebKit den Bildwechsel teils später.
    if (clip === danach && clip.laeuft && f.readyState >= 2 && f.currentTime > 0) erstesBild(clip);
    if (clip !== jetzt) return;
    // Zeitmeldungen kommen etwa viermal in der Sekunde. Die Datei früh
    // einlesen, den zweiten Decoder erst kurz vor dem Übergang abspielen.
    if (!danach && rest < 4) vorbereiten(weiter(clip.name));
    if (danach && !danach.laeuft && rest < 1.24) abspielen(danach);
  }

  async function vorbereiten(name) {
    if (ruht() || danach || defekt.size === MENUEFILME.length) return;
    while (defekt.has(name)) name = weiter(name);
    if (name === jetzt?.name) return;
    const film = document.createElement('video'), abruf = new AbortController();
    const clip = danach = { name, film, abruf };
    try {
      // Der lokale Server und mauerkrone:// liefern ganze Dateien ohne
      // Range-Antworten. WebKit erhält deshalb einen getypten lokalen Blob.
      const direkt = location.protocol === 'https:';
      film.muted = film.defaultMuted = film.playsInline = film.loop = true;
      film.disablePictureInPicture = true;
      film.preload = 'auto';
      film.className = 'lf-film';
      film.dataset.motiv = name;
      film.onerror = () => fehlt(clip);
      film.ontimeupdate = () => zeit(clip);
      if (direkt) {
        film.src = datei(name, 'mp4');
      } else {
        const r = await fetch(datei(name, 'mp4'), { signal: abruf.signal });
        if (!r.ok) return fehlt(clip);
        const blob = await r.blob();
        if (abruf.signal.aborted) return;
        clip.url = URL.createObjectURL(blob.slice(0, blob.size, 'video/mp4'));
        film.src = clip.url;
      }
      clip.bereit = true;
      ort.append(film);
      if (jetzt) zeit(jetzt);
      else abspielen(clip);
    } catch { fehlt(clip); }
  }

  function sicht() {
    if (fort || ruhig.matches) {
      stoppen();
      bild.src = datei(zuletzt, 'jpg');
    } else if (document.hidden) {
      jetzt?.film.pause();
      danach?.film.pause();
      blende?.pause();
    } else if (bereit) {
      if (!jetzt && !danach) vorbereiten(zuletzt);
      else {
        abspielen(jetzt);
        if (!jetzt || danach?.laeuft) abspielen(danach);
        blende?.play();
      }
    }
  }
  ruhig.addEventListener('change', sicht, { signal });
  document.addEventListener('visibilitychange', sicht, { signal });
  window.addEventListener('pagehide', () => { fort = true; sicht(); }, { signal });
  window.addEventListener('pageshow', () => { fort = false; sicht(); }, { signal });

  // Erst wenn der Wegweiser steht. Auch bei einer abgebrochenen Probefahrt
  // darf der Film nicht neben dem Aufbau der 3D-Welt laufen.
  Promise.resolve(nachProbe).then(() => {
    if (!signal.aborted) requestAnimationFrame(() => { bereit = true; sicht(); });
  });
  return () => { besuch.abort(); stoppen(); ort.remove(); };
}
