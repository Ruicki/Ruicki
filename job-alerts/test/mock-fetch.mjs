// Se carga con `node --import` para que index.mjs use respuestas falsas en lugar de internet.
// Las notificaciones que irían a ntfy se guardan en el archivo NTFY_LOG.

import { appendFileSync } from 'node:fs';
import { fixtures } from './fixtures.mjs';

const extra = process.env.MOCK_EXTRA_REMOTIVE ? JSON.parse(process.env.MOCK_EXTRA_REMOTIVE) : [];
const data = fixtures({ extraRemotive: extra });
const failHosts = new Set((process.env.MOCK_FAIL_HOSTS || '').split(',').filter(Boolean));

globalThis.fetch = async (url, init = {}) => {
  const { host } = new URL(url);
  if (host === 'ntfy.test') {
    appendFileSync(process.env.NTFY_LOG, `${init.body}\n`);
    return new Response('{"id":"x"}', { status: 200 });
  }
  if (failHosts.has(host)) return new Response('blocked', { status: 403 });
  const body = data[host];
  if (body === undefined) throw new Error(`mock: host desconocido ${host}`);
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
};
