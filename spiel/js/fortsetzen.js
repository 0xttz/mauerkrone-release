// Nur auf der privaten Webseite von Belang: Erscheint dort eine neue Fassung, lädt die Seite von selbst neu. Die laufende Partie wird vorher
// festgehalten und danach an derselben Stelle fortgesetzt. Ohne diese Umgebung (eigener Rechner, lokaler Server) tut die Datei nichts.
const hot = globalThis.claude?.hot, bereit = () => new Promise(ok => { const t = setInterval(() => { const s = window.__st; if (s?.fehlschlag || s?.ready) { clearInterval(t); ok(!!s.ready); } }, 120); });
if (hot?.snapshot) try { hot.snapshot(() => { try { const z = window.game?.zustand?.(); return !z ? {} : z.data.length < 6e6 ? { partie: z } : { zuGross: true }; } catch { return {}; } }); } catch { /* dann eben ohne */ }
const sag = () => window.game?.toast?.('Eine neue Fassung ist da. Deine Partie ließ sich nicht mitnehmen, die letzte Sicherung liegt unter „Laden“.', 3);
const weiter = async d => { if (!(d?.partie || d?.zuGross) || !(await bereit())) return; if (d.zuGross) return sag(); window.menu?.close?.(); if (!(await window.game.weiter(d.partie))) { window.menu?.open?.('start'); sag(); } };
if (hot?.ready) hot.ready(weiter); else if (hot?.data) weiter(hot.data);
