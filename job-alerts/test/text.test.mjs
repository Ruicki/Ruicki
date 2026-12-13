import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileMatcher, formatRange, parseDate, stripHtml } from '../src/text.mjs';
import { parseFeed } from '../src/feed.mjs';

test('las palabras clave ignoran acentos y mayúsculas, y respetan palabras completas', () => {
  const m = compileMatcher(['react', 'diseñ*', 'next.js', 'ui/ux', 'us']);
  assert.equal(m('Senior REACT dev'), 'react');
  assert.equal(m('Reactor engineer'), null);
  assert.equal(m('Diseñador gráfico'), 'disen*');
  assert.equal(m('DISENO de marca'), 'disen*');
  assert.equal(m('Built with Next.js'), 'next.js');
  assert.equal(m('Nextjs'), null);
  assert.equal(m('UI/UX designer'), 'ui/ux');
  assert.equal(m('Remote, US'), 'us');
  assert.equal(m('Plus benefits'), null);
});

test('formatRange y parseDate', () => {
  assert.equal(formatRange(60000, 80000, { period: 'año' }), '$60k–80k/año');
  assert.equal(formatRange(2500, 0, { period: 'mes' }), '$2.5k/mes');
  assert.equal(formatRange(250, 750, { currency: 'EUR' }), '250–750 EUR');
  assert.equal(formatRange(0, 0), null);
  assert.equal(parseDate(1700000000).toISOString(), '2023-11-14T22:13:20.000Z');
  assert.equal(parseDate('2024-05-01 10:00:00').toISOString(), '2024-05-01T10:00:00.000Z');
  assert.equal(parseDate('Wed, 01 May 2024 10:00:00 +0000').toISOString(), '2024-05-01T10:00:00.000Z');
  assert.equal(parseDate('no es fecha'), null);
});

test('stripHtml decodifica HTML escapado', () => {
  assert.equal(stripHtml('&lt;p&gt;Next.js &amp;amp; React&lt;/p&gt;'), 'Next.js & React');
  assert.equal(stripHtml('<b>Hola</b><br>mundo &#8211; ok'), 'Hola mundo – ok');
});

test('parseFeed lee RSS con CDATA y Atom', () => {
  const rss = parseFeed(`<rss><channel><item><title><![CDATA[A & B: Dev]]></title>
    <link>https://x.com/1</link><guid>g1</guid><pubDate>Wed, 01 May 2024 10:00:00 +0000</pubDate></item></channel></rss>`);
  assert.equal(rss.length, 1);
  assert.equal(rss[0].title, 'A & B: Dev');
  assert.equal(rss[0].id, 'g1');

  const atom = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>t3_x</id>
    <link href="https://r.com/x" /><title>[Hiring] X &amp; Y</title><published>2024-05-01T10:00:00+00:00</published></entry></feed>`);
  assert.equal(atom[0].link, 'https://r.com/x');
  assert.equal(atom[0].title, '[Hiring] X & Y');
});
