// Schon der erste Klick tauscht die Rottenkarte gegen das Auswahlfeld aus.
// Nur am selben Platz im Pult darf der zweite Klick der alten Karte gehören.
export const DOPPELT = 420;

export function rottenklick(heer) {
  const { bau, game, wahl } = heer.H;
  let start;
  const ende = () => { start = null; };
  const einfach = e => e.button === 0 && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !game.mode && !game.busy;
  const hier = e => Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 5;
  bau.el.addEventListener('pointermove', e => { if (start && !hier(e)) ende(); });
  bau.el.addEventListener('pointercancel', ende);
  bau.el.addEventListener('pointerleave', ende);
  bau.el.addEventListener('pointerdown', e => {
    if (start && (!einfach(e) || !hier(e) || start.id !== e.pointerId)) ende();
  }, true);
  bau.el.addEventListener('click', e => {
    if (!start?.sel) return;
    const { sel, r, rect, t } = start;
    const passt = e.detail && einfach(e) && hier(e) && e.timeStamp - t < DOPPELT;
    ende();
    // Verluste kürzen dieselbe Auswahl. Jede Neuwahl, auch derselben Leute, ersetzt sie.
    if (!passt || sel !== game.sel || !wahl.offen || !wahl.el.contains(e.target)) return;
    if (e.clientX < rect.left || e.clientX >= rect.right || e.clientY < rect.top || e.clientY >= rect.bottom) return;
    e.stopPropagation();
    e.preventDefault();
    heer.hin(r);
  }, true);

  const karte = r => ({
    pointerdown(e) {
      start = einfach(e) ? { id: e.pointerId, x: e.clientX, y: e.clientY, r } : null;
    },
    click(e) {
      const rect = start?.r === r && e.detail && einfach(e) && hier(e) && e.currentTarget.getBoundingClientRect();
      const vorher = game.sel;
      heer.waehle(r, e.shiftKey);
      start = rect && vorher !== game.sel ? { ...start, rect, t: e.timeStamp, sel: game.sel } : null;
    },
  });
  return { ende, karte };
}
