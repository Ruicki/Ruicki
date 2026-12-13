// Lector mínimo de RSS 2.0 y Atom, suficiente para feeds de empleo (sin dependencias).

import { decodeEntities } from './text.mjs';

function unwrap(raw) {
  if (raw === undefined) return undefined;
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return cdata ? cdata[1] : decodeEntities(raw);
}

/** Contenido de la primera etiqueta <name> (acepta prefijos como <dc:creator>). */
export function tag(xml, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i');
  const m = xml.match(re);
  return m ? unwrap(m[1]).trim() : undefined;
}

function attr(xml, tagName, attrName) {
  const re = new RegExp(`<${tagName}\\b[^>]*\\s${attrName}=["']([^"']+)["']`, 'i');
  const m = xml.match(re);
  return m ? decodeEntities(m[1]) : undefined;
}

/**
 * Devuelve las entradas del feed como objetos simples:
 * { id, title, link, date, description, raw }
 * `raw` permite leer etiquetas propias de cada sitio (ej. <region> en We Work Remotely).
 */
export function parseFeed(xml = '') {
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blockName = isAtom ? 'entry' : 'item';
  const blocks = xml.match(new RegExp(`<${blockName}[\\s>][\\s\\S]*?</${blockName}>`, 'gi')) || [];

  return blocks.map((raw) => {
    if (isAtom) {
      const link = attr(raw, 'link(?=[^>]*rel=["\']alternate["\'])', 'href') || attr(raw, 'link', 'href');
      return {
        id: tag(raw, 'id') || link,
        title: tag(raw, 'title') || '',
        link,
        date: tag(raw, 'published') || tag(raw, 'updated'),
        description: tag(raw, 'content') || tag(raw, 'summary') || '',
        raw,
      };
    }
    const link = tag(raw, 'link');
    return {
      id: tag(raw, 'guid') || link,
      title: tag(raw, 'title') || '',
      link,
      date: tag(raw, 'pubDate') || tag(raw, 'dc:date'),
      description: tag(raw, 'description') || tag(raw, 'content:encoded') || '',
      raw,
    };
  });
}
