// Fuentes de vacantes y proyectos. Cada una devuelve ofertas con el mismo formato:
// { nativeId, title, company, url, location, date, salary, tags, description, jobType }
// Solo se usan APIs y feeds públicos, sin cuentas ni scraping de HTML.

import { getJson, getText } from './http.mjs';
import { parseFeed, tag } from './feed.mjs';
import { formatRange, parseDate, stripHtml } from './text.mjs';

const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(String).filter(Boolean);

/** Exige que la respuesta traiga un arreglo; si el sitio cambió su formato, falla con un error claro. */
function expectArray(value, what) {
  if (!Array.isArray(value)) throw new Error(`Formato inesperado: no viene el arreglo "${what}"`);
  return value;
}

/** Ejecuta varias consultas de una misma fuente y une los resultados sin repetir. */
async function fetchMany(urls, fetchOne) {
  const results = await Promise.allSettled(urls.map(fetchOne));
  const items = [];
  const errors = [];
  for (const r of results) {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(r.reason);
  }
  // Si fallaron TODAS las consultas, se reporta el error; si falló solo alguna, se sigue.
  if (!items.length && errors.length) throw errors[0];
  const seen = new Set();
  return items.filter((it) => (seen.has(it.nativeId) ? false : seen.add(it.nativeId)));
}

export const SOURCES = {
  // https://github.com/remotive-com/remote-jobs-api
  remotive: {
    name: 'Remotive',
    async fetch() {
      const data = await getJson('https://remotive.com/api/remote-jobs?limit=300');
      return expectArray(data.jobs, 'jobs').map((j) => ({
        nativeId: j.id,
        title: j.title,
        company: j.company_name,
        url: j.url,
        location: j.candidate_required_location,
        date: parseDate(j.publication_date),
        salary: j.salary || null,
        tags: list(j.tags).concat(list(j.category)),
        description: stripHtml(j.description),
        jobType: j.job_type,
      }));
    },
  },

  // https://remoteok.com/api — el primer elemento del arreglo es el aviso legal.
  remoteok: {
    name: 'Remote OK',
    async fetch() {
      const data = await getJson('https://remoteok.com/api');
      return expectArray(data, '[]')
        .filter((j) => j && j.id && (j.position || j.title))
        .map((j) => ({
          nativeId: j.id,
          title: j.position || j.title,
          company: j.company,
          url: j.url || j.apply_url || `https://remoteok.com/remote-jobs/${j.slug || j.id}`,
          location: j.location,
          date: parseDate(j.epoch ?? j.date),
          salary: formatRange(j.salary_min, j.salary_max, { period: 'año' }),
          tags: list(j.tags),
          description: stripHtml(j.description),
        }));
    },
  },

  // Feeds RSS por categoría: https://weworkremotely.com/categories/<categoria>.rss
  weworkremotely: {
    name: 'We Work Remotely',
    async fetch(cfg) {
      const feeds = list(cfg.feeds);
      return fetchMany(
        feeds.map((f) => `https://weworkremotely.com/categories/${encodeURIComponent(f)}.rss`),
        async (url) =>
          parseFeed(await getText(url)).map((e) => {
            // El título viene como "Empresa: Puesto"
            const [company, ...rest] = e.title.split(':');
            const hasCompany = rest.length > 0;
            return {
              nativeId: e.id || e.link,
              title: (hasCompany ? rest.join(':') : e.title).trim(),
              company: hasCompany ? company.trim() : null,
              url: e.link,
              location: tag(e.raw, 'region') || tag(e.raw, 'country') || null,
              date: parseDate(e.date),
              salary: null,
              tags: list(tag(e.raw, 'category')).concat(list(tag(e.raw, 'skills'))),
              description: stripHtml(e.description),
              jobType: tag(e.raw, 'type'),
            };
          }),
      );
    },
  },

  // https://jobicy.com/jobs-rss-feed (API v2)
  jobicy: {
    name: 'Jobicy',
    async fetch() {
      const data = await getJson('https://jobicy.com/api/v2/remote-jobs?count=100');
      return expectArray(data.jobs, 'jobs').map((j) => ({
        nativeId: j.id,
        title: decode(j.jobTitle),
        company: decode(j.companyName),
        url: j.url,
        location: j.jobGeo,
        date: parseDate(j.pubDate),
        salary: formatRange(j.annualSalaryMin ?? j.salaryMin, j.annualSalaryMax ?? j.salaryMax, {
          currency: j.salaryCurrency || 'USD',
          period: 'año',
        }),
        tags: list(j.jobIndustry).concat(list(j.jobLevel)).map(decode),
        description: stripHtml(j.jobExcerpt || j.jobDescription),
        jobType: list(j.jobType).join(', '),
      }));
    },
  },

  // Get on Board (Latinoamérica): https://www.getonbrd.com/api/v0  (formato JSON:API)
  getonbrd: {
    name: 'Get on Board',
    async fetch(cfg) {
      const queries = list(cfg.queries);
      return fetchMany(
        queries.map(
          (q) =>
            `https://www.getonbrd.com/api/v0/search/jobs?query=${encodeURIComponent(q)}&per_page=30&expand=${encodeURIComponent('["company"]')}`,
        ),
        async (url) => {
          const data = await getJson(url);
          return expectArray(data.data, 'data').map((j) => {
            const a = j.attributes || {};
            const companyAttrs = a.company?.data?.attributes;
            const countries = list(a.countries);
            const remote = a.remote === true || /remote/.test(a.remote_modality || '');
            return {
              nativeId: j.id,
              title: a.title,
              company: companyAttrs?.name || null,
              url: j.links?.public_url || a.public_url || `https://www.getonbrd.com/jobs/${j.id}`,
              location: [remote ? 'Remoto' : null, ...countries].filter(Boolean).join(', ') || null,
              date: parseDate(a.published_at),
              salary: formatRange(a.min_salary, a.max_salary, { period: 'mes' }),
              tags: list(a.category_name),
              description: stripHtml(a.description || a.functions),
              jobType: a.modality?.data?.attributes?.name,
            };
          });
        },
      );
    },
  },

  // Proyectos activos de Freelancer.com (API pública, sin cuenta).
  freelancer: {
    name: 'Freelancer',
    async fetch(cfg) {
      const queries = list(cfg.queries);
      return fetchMany(
        queries.map(
          (q) =>
            'https://www.freelancer.com/api/projects/0.1/projects/active/' +
            `?query=${encodeURIComponent(q)}&limit=30&full_description=false&job_details=true`,
        ),
        async (url) => {
          const data = await getJson(url);
          return expectArray(data?.result?.projects, 'result.projects').map((p) => {
            const currency = p.currency?.code || 'USD';
            const kind = p.type === 'hourly' ? 'hora' : '';
            const budget = formatRange(p.budget?.minimum, p.budget?.maximum, { currency, period: kind });
            const bids = p.bid_stats?.bid_count;
            return {
              nativeId: p.id,
              title: p.title,
              company: null,
              url: p.seo_url
                ? `https://www.freelancer.com/projects/${p.seo_url}`
                : `https://www.freelancer.com/projects/${p.id}`,
              location: null,
              date: parseDate(p.time_submitted ?? p.submitdate),
              salary: budget ? `${budget}${p.type === 'fixed' ? ' (precio fijo)' : ''}` : null,
              tags: list(p.jobs?.map((jb) => jb.name)),
              description: stripHtml(p.preview_description || p.description),
              jobType: Number.isFinite(bids) ? `${bids} propuestas` : null,
            };
          });
        },
      );
    },
  },

  // Publicaciones nuevas de subreddits de trabajo (feed Atom, sin cuenta).
  reddit: {
    name: 'Reddit',
    async fetch(cfg) {
      const subs = list(cfg.subreddits).map(encodeURIComponent).join('+');
      const xml = await getText(`https://www.reddit.com/r/${subs}/new/.rss?limit=100`);
      return parseFeed(xml).map((e) => {
        const sub = e.raw.match(/<category[^>]*term=["']([^"']+)["']/i)?.[1];
        return {
          nativeId: e.id,
          title: e.title,
          company: sub ? `r/${sub}` : null,
          url: e.link,
          location: null,
          date: parseDate(e.date),
          salary: null,
          tags: [],
          description: stripHtml(e.description)
            .replace(/submitted by .*$/i, '')
            .trim(),
        };
      });
    },
  },
};

function decode(v) {
  return typeof v === 'string' ? stripHtml(v) : v;
}
