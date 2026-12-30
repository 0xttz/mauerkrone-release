#!/usr/bin/env node
// Erzeugt ein mehrgroessiges Windows-ICO aus app/symbol.png (mit PNG-Eintraegen, unter Windows Vista+ Standard).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const QUELLE = path.resolve(process.argv[2] || path.join(HIER, '../symbol.png'));
const ZIEL = path.resolve(process.argv[3] || path.join(HIER, 'Mauerkrone.ico'));
const GROESSEN = [16, 32, 48, 256];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-ico-'));
try {
  const pngs = GROESSEN.map(s => {
    const f = path.join(tmp, `${s}.png`);
    execFileSync('/usr/bin/sips', ['-z', String(s), String(s), QUELLE, '--out', f], { stdio: 'ignore' });
    return { s, data: fs.readFileSync(f) };
  });

  const kopf = Buffer.alloc(6 + 16 * pngs.length);
  kopf.writeUInt16LE(0, 0); // reserved
  kopf.writeUInt16LE(1, 2); // type: icon
  kopf.writeUInt16LE(pngs.length, 4);

  let versatz = kopf.length;
  pngs.forEach(({ s, data }, i) => {
    const o = 6 + i * 16;
    kopf.writeUInt8(s >= 256 ? 0 : s, o);
    kopf.writeUInt8(s >= 256 ? 0 : s, o + 1);
    kopf.writeUInt8(0, o + 2); // palette
    kopf.writeUInt8(0, o + 3); // reserved
    kopf.writeUInt16LE(1, o + 4); // planes
    kopf.writeUInt16LE(32, o + 6); // bpp
    kopf.writeUInt32LE(data.length, o + 8);
    kopf.writeUInt32LE(versatz, o + 12);
    versatz += data.length;
  });

  fs.mkdirSync(path.dirname(ZIEL), { recursive: true });
  fs.writeFileSync(ZIEL, Buffer.concat([kopf, ...pngs.map(p => p.data)]));
  console.log('ICO erstellt:', ZIEL);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
