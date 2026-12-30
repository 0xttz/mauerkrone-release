// Blickrichtungen vom Südtor aus. Der langsame Bogen schließt sich am Anfang,
// auch nach längerem Aufenthalt bleibt die Szene im selben Ort.
export const ORTE = ['muehle', 'winterhof', 'ernte', 'abendtor', 'weide'];
const MERKER = 'mk.kulisse';
export function ortWaehlen(zuletzt) {
  const wunsch = new URLSearchParams(globalThis.location?.search).get('kulisse');
  if (ORTE.includes(wunsch)) return { ort: wunsch }; // Die Fotoprobe verändert die Reihenfolge nicht.
  try { zuletzt ??= globalThis.localStorage.getItem(MERKER); } catch { /* privates Fenster */ }
  const ort = ORTE[(ORTE.indexOf(zuletzt) + 1) % ORTE.length];
  return { ort, merken() {
    try { globalThis.localStorage.setItem(MERKER, ort); } catch { /* letzte Kulisse bleibt im Speicher */ }
  } };
}

const { sin, cos, PI, atan2, hypot, atan, tan, min } = Math;
export function blick(ort, g, k, r, a) {
  const s = sin(a), h = (1 - cos(a)) / 2;
  let auge;
  switch (ort) {
    case 'winterhof': auge = [7.6 + 1.6 * s, 5.2 + 3.3 * h, -.64 - 1.6 * h, -.9 - 1.1 * s, 4.74 + .87 * h, -14, 56]; break;
    case 'ernte': auge = [4 + 5.3 * s, 2.7 + 4.8 * h, 26 + 2.6 * h, .6 + 3 * s, 3.3 + .8 * h, 10, 43]; break;
    case 'abendtor': auge = [-7 + 3.2 * s, 2.2 + 1.3 * h, 16.8 + 1.2 * h, -.4 + 1.1 * s, 3.54, 1.2, 45]; break;
    case 'weide': auge = [10.5 + 4.7 * s, 3.5 + 1.8 * h, 22.8 - 1.6 * s, 7.3, 2.55, 13.3, 49]; break;
  }
  const [x, y, z, tx, ty, tz, fov] = auge;
  const d = hypot(tx - x, tz - z), frei = min(.44, .62 / k.aspect);
  const yaw = atan2(tx - x, tz - z) + atan((frei + .04) * k.aspect * tan(fov * PI / 360));
  const pitch = atan2(y - ty, d);
  k.position.set(g.cx + x, g.y + y, g.cz + z);
  k.rotation.set(-pitch, yaw + PI, 0, 'YXZ');
  if (k.fov !== fov || k.near !== .5) { k.fov = fov; k.near = .5; k.updateProjectionMatrix(); }
  Object.assign(r.view, { x: k.position.x + sin(yaw) * d, y: g.y + ty, z: k.position.z + cos(yaw) * d, dist: d, yaw, pitch });
}
