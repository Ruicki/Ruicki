// fetch con tiempo límite, User-Agent identificable y un reintento ante fallos temporales.

const USER_AGENT = 'job-alerts-ntfy/1.0 (personal job alerts; +https://github.com/Ruicki/Ruicki)';

export class HttpError extends Error {
  constructor(status, url, body = '') {
    super(`HTTP ${status} en ${new URL(url).host}${body ? `: ${body.slice(0, 120)}` : ''}`);
    this.status = status;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, { accept, timeoutMs = 20000, retries = 1 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: accept },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new HttpError(res.status, url, body.replace(/\s+/g, ' '));
      }
      return res;
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      const retryable = status === 0 || status >= 500; // red caída o error del servidor
      if (!retryable || attempt >= retries) throw err;
      await sleep(2000 * (attempt + 1));
    }
  }
}

export async function getJson(url, opts) {
  const res = await request(url, { accept: 'application/json', ...opts });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Respuesta no es JSON en ${new URL(url).host}: ${text.slice(0, 80)}`);
  }
}

export async function getText(url, opts) {
  const res = await request(url, {
    accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    ...opts,
  });
  return res.text();
}
