// Utilidades de texto: normalización, HTML → texto y coincidencia de palabras clave.

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  bull: '•',
  middot: '·',
  euro: '€',
  copy: '©',
};

export function decodeEntities(str = '') {
  return String(str).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Quita etiquetas HTML y deja texto plano en una sola línea. */
export function stripHtml(html = '') {
  // Algunos feeds traen el HTML escapado (&lt;p&gt;), así que se decodifica dos veces.
  const once = decodeEntities(html);
  const text = once
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
}

/** Minúsculas y sin acentos, para comparar ("Diseño" → "diseno"). */
export function normalize(str = '') {
  return String(str).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function truncate(str = '', max = 200) {
  const s = String(str).trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Convierte una lista de términos en una función que dice si un texto contiene
 * alguno, como palabra completa. Un * final busca por prefijo ("diseñ*").
 * Devuelve el primer término que coincide, o null.
 */
export function compileMatcher(terms = []) {
  const patterns = terms
    .map((t) => normalize(t).trim())
    .filter(Boolean)
    .map((t) => {
      const prefix = t.endsWith('*');
      const body = escapeRegex(prefix ? t.slice(0, -1) : t);
      const re = new RegExp(`(?:^|[^a-z0-9])${body}${prefix ? '' : '(?![a-z0-9])'}`);
      return { term: t, re };
    });
  return (text) => {
    if (!patterns.length || !text) return null;
    const norm = normalize(text);
    for (const { term, re } of patterns) if (re.test(norm)) return term;
    return null;
  };
}

/** Formatea montos: 2500 → "2.5k", 800 → "800". */
export function formatAmount(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num >= 1000) {
    const k = num / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(num));
}

/** "60k–80k USD/año" a partir de mínimo, máximo, moneda y periodo. */
export function formatRange(min, max, { currency = 'USD', period = '' } = {}) {
  const a = formatAmount(min);
  const b = formatAmount(max);
  if (!a && !b) return null;
  const range = a && b && a !== b ? `${a}–${b}` : a || b;
  const symbol = currency === 'USD' ? '$' : '';
  const code = currency && currency !== 'USD' ? ` ${currency}` : '';
  return `${symbol}${range}${code}${period ? `/${period}` : ''}`;
}

/** Fecha a partir de ISO, RFC 822, segundos o milisegundos epoch. */
export function parseDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' || /^\d+$/.test(String(value))) {
    const n = Number(value);
    const d = new Date(n < 1e12 ? n * 1000 : n);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  let s = String(value).trim();
  // "2024-05-01 10:00:00" o "2024-05-01T10:00:00" sin zona horaria → UTC
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) s = `${s.replace(' ', 'T')}Z`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Quita parámetros de seguimiento (utm_*) de un enlace. */
export function cleanUrl(url) {
  if (!url) return url;
  try {
    const u = new URL(url);
    for (const key of [...u.searchParams.keys()]) if (/^utm_/i.test(key)) u.searchParams.delete(key);
    return u.toString();
  } catch {
    return url;
  }
}
