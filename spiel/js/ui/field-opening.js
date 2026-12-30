// Einmal unter dem Ladebild, sobald Leiste und Heerpult ihre wirkliche Größe haben.
import { LIMITS } from '../render/camera.js';

export function fieldOpening(H, { loaded, setup } = {}) {
  const { game, w } = H, rig = game.stage?.rig;
  if (w?.mission?.id !== 'field' || !rig || !setup?.mission?.openingView) return;
  // Game.attach hat die gespeicherte Position schon gesetzt. Auch vor dem
  // ersten Bild muss game.view beim erneuten Sichern genau diese zurückgeben.
  if (loaded) return rig.update(0);
  const { x, z, dist: minimum } = setup.mission.openingView;
  // Nur solange die Kamera noch am Startpunkt steht, auch bei Takt null.
  if (rig.t.x !== x || rig.t.z !== z || rig.t.dist !== minimum || rig.t.tilt || rig.ride || rig.target) return;
  const goal = w.mission.goals[0].wo;
  const army = H.heer.alle();
  if (!army.length) return;
  const rear = Math.max(...army.map(u => u.z));
  const flank = Math.max(...army.map(u => Math.abs(u.x - x)));

  // Die Karten erscheinen beim ersten Befehl. 120/240 Mann brauchen eine
  // Reihe, 400/600 zwei (verband.css). Das Dorf ins innere Feld des Wegweisers
  // legen, damit sein Knopf den Anmarsch nicht verdeckt.
  const head = H.top.el.getBoundingClientRect().bottom;
  const desk = H.unten.getBoundingClientRect().top;
  const rows = army.filter(u => u.u !== 'lord').length > 240 ? 2 : 1;
  const top = head + 0.22 * (desk - head);
  const bottom = desk - (4.25 * rows + 1) * 16 * game.hudUi;
  if (!(bottom > top)) return;

  // Blick nach Norden. Schnitt der beiden Bildzeilen mit dem Boden relativ
  // zum Blickpunkt, je Einheit Kameradistanz. Vorn ist das Bild schmaler.
  const pitch = LIMITS.pitchMin, height = 2 * Math.tan(LIMITS.fovFar * Math.PI / 360);
  const depth = y => {
    const k = (y / innerHeight - 0.5) * height;
    return k / (Math.sin(pitch) + k * Math.cos(pitch));
  };
  const near = depth(bottom), far = depth(top);
  const width = height * (innerWidth / innerHeight) * (1 - near * Math.cos(pitch));
  const dist = Math.min(LIMITS.far, Math.max(minimum, (rear - goal.z) / (near - far), (flank + 2) * 2 / width));
  rig.goto(x, rear - near * dist, { dist, tilt: pitch - rig._pitch(dist, 0), secs: 0 });
  rig.update(0);
}
