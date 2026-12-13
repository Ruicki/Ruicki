// Recuerda qué ofertas ya se notificaron y cuándo se consultó cada fuente.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function loadState(file) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    return { exists: true, seen: data.seen || {}, lastRun: data.lastRun || {} };
  } catch (err) {
    if (err.code !== 'ENOENT')
      console.warn(`⚠️  No se pudo leer ${file} (${err.message}); se empieza de cero.`);
    return { exists: false, seen: {}, lastRun: {} };
  }
}

export async function saveState(file, state, { rememberDays = 45, now = Date.now() } = {}) {
  const cutoff = now - rememberDays * 86_400_000;
  const seen = Object.fromEntries(Object.entries(state.seen).filter(([, ts]) => Date.parse(ts) >= cutoff));
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify({ version: 1, lastRun: state.lastRun, seen }, null, 1));
  await rename(tmp, file);
  return Object.keys(seen).length;
}
