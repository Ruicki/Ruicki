// Fuentes de vacantes y proyectos. Cada una devuelve ofertas con el mismo formato:
// { nativeId, title, company, url, location, date, salary, tags, description, jobType, budgetUsd? }
// Solo se usan APIs y feeds públicos, sin cuentas ni scraping de HTML.
// `ctx.warn(msg)` reporta fallos parciales (ej. una de varias búsquedas) sin detener la fuente.

import { getJson, getText } from './http.mjs';
import { parseFeed, tag } from './feed.mjs';
import { cleanUrl, formatRange, parseDate, stripHtml } from './text.mjs';

const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(String).filter(Boolean);

/** Exige que la respuesta traiga un arreglo; si el sitio cambió su formato, falla con un error claro. */
function expectArray(value, what) {
  if (!Array.isArray(value)) throw new Error(`Formato inesperado: no viene el arreglo "${what}"`);
  return value;
}

/**
 * Ejecuta varias consultas de una misma fuente ({ label, url }) y une los resultados sin repetir.
 * Si falla solo alguna, se avisa con ctx.warn y se sigue; si fallan todas, se lanza el error.
 */
async function fetchMany(requests, fetchOne, ctx = {}) {
  const results = await Promise.allSettled(requests.map((r) => fetchOne(r.url)));
  const items = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(`${requests[i].label}: ${r.reason?.message || r.reason}`);
  });
  if (errors.length && errors.length === requests.length) throw new Error(errors.join(' · '));
  errors.forEach((e) => ctx.warn?.(e));
  const seen = new Set();
  return items.filter((it) => (seen.has(it.nativeId) ? false : seen.add(it.nativeId)));
}

const qs = (s) => encodeURIComponent(s);

export const SOURCES = {
  // https://github.com/remotive-com/remote-jobs-api
  remotive: {
    name: 'Remotive',
    async fetch(cfg, ctx) {
      const categories = list(cfg.categories);
      const requests = categories.length
        ? categories.map((c) => ({ label: c, url: `https://remotive.com/api/remote-jobs?category=${qs(c)}` }))
        : [{ label: 'todas', url: 'https://remotive.com/api/remote-jobs' }];
      return fetchMany(
        requests,
        async (url) => {
          const data = await getJson(url);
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
        ctx,
      );
    },
  },

  // https://remoteok.com/api — el primer elemento del arreglo es el aviso legal.
  remoteok: {
    name: 'Remote OK',
    async fetch(cfg, ctx) {
      const tags = list(cfg.tags);
      const requests = tags.length
        ? tags.map((t) => ({ label: t, url: `https://remoteok.com/api?tag=${qs(t)}` }))
        : [{ label: 'todas', url: 'https://remoteok.com/api' }];
      return fetchMany(
        requests,
        async (url) => {
          const data = await getJson(url);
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
        ctx,
      );
    },
  },

  // Feeds RSS por categoría: https://weworkremotely.com/categories/<categoria>.rss
  weworkremotely: {
    name: 'We Work Remotely',
    async fetch(cfg, ctx) {
      const feeds = list(cfg.feeds);
      return fetchMany(
        feeds.map((f) => ({ label: f, url: `https://weworkremotely.com/categories/${qs(f)}.rss` })),
        async (url) =>
          parseFeed(await getText(url)).map((e) => {
            // El título viene como "Empresa: Puesto"
            const [company, ...rest] = e.title.split(':');
            const hasCompany = rest.length > 0;
            return {
              nativeId: cleanUrl(e.id || e.link),
              title: (hasCompany ? rest.join(':') : e.title).trim(),
              company: hasCompany ? company.trim() : null,
              url: cleanUrl(e.link),
              location: tag(e.raw, 'region') || tag(e.raw, 'country') || null,
              date: parseDate(e.date),
              salary: null,
              // Ojo: <category> es la del feed, no la del puesto, así que no se usa para filtrar
              tags: list(tag(e.raw, 'skills')),
              description: stripHtml(e.description),
              jobType: [tag(e.raw, 'type'), tag(e.raw, 'category')].filter(Boolean).join(' · '),
            };
          }),
        ctx,
      );
    },
  },

  // https://jobicy.com/jobs-rss-feed (API v2)
  jobicy: {
    name: 'Jobicy',
    async fetch(cfg, ctx) {
      const tags = list(cfg.tags);
      const requests = tags.length
        ? tags.map((t) => ({ label: t, url: `https://jobicy.com/api/v2/remote-jobs?count=50&tag=${qs(t)}` }))
        : [{ label: 'todas', url: 'https://jobicy.com/api/v2/remote-jobs?count=100' }];
      return fetchMany(
        requests,
        async (url) => {
          const data = await getJson(url);
          // Jobicy responde sin "jobs" cuando una búsqueda no tiene resultados
          if (data && !data.jobs && Number(data.jobCount ?? 0) === 0) return [];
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
        ctx,
      );
    },
  },

  // Get on Board (Latinoamérica): https://www.getonbrd.com/api/v0  (formato JSON:API)
  getonbrd: {
    name: 'Get on Board',
    async fetch(cfg, ctx) {
      const queries = list(cfg.queries);
      return fetchMany(
        queries.map((q) => ({
          label: q,
          url: `https://www.getonbrd.com/api/v0/search/jobs?query=${qs(q)}&per_page=30&expand=${qs('["company"]')}`,
        })),
        async (url) => {
          const data = await getJson(url);
          const jobs = expectArray(data.data, 'data').map((j) => {
            const a = j.attributes || {};
            const companyAttrs = a.company?.data?.attributes;
            const countries = list(a.countries);
            // remote_modality: fully_remote | remote_local (solo dentro del país) | hybrid | no_remote
            const modality = a.remote_modality || (a.remote === true ? 'fully_remote' : 'no_remote');
            const where = countries.join(', ');
            const location =
              modality === 'fully_remote'
                ? ['Remoto', where].filter(Boolean).join(', ')
                : modality === 'remote_local'
                  ? `Remoto solo desde ${where || 'el país'}`
                  : `${modality === 'hybrid' ? 'Híbrido' : 'Presencial'}${where ? ` en ${where}` : ''}`;
            return {
              nativeId: j.id,
              title: a.title,
              company: companyAttrs?.name || null,
              url: j.links?.public_url || a.public_url || `https://www.getonbrd.com/jobs/${j.id}`,
              location,
              fullyRemote: modality === 'fully_remote',
              date: parseDate(a.published_at),
              salary: formatRange(a.min_salary, a.max_salary, { period: 'mes' }),
              tags: list(a.category_name),
              description: stripHtml(a.description || a.functions),
              jobType: modality,
            };
          });
          // Con remoteOnly, solo pasan las 100% remotas o las que son en Panamá
          return cfg.remoteOnly === false
            ? jobs
            : jobs.filter((j) => j.fullyRemote || /panam/i.test(j.location));
        },
        ctx,
      );
    },
  },

  // Proyectos activos de Freelancer.com (API pública, sin cuenta).
  freelancer: {
    name: 'Freelancer',
    async fetch(cfg, ctx) {
      const queries = list(cfg.queries);
      return fetchMany(
        queries.map((q) => ({
          label: q,
          url:
            'https://www.freelancer.com/api/projects/0.1/projects/active/' +
            `?query=${qs(q)}&limit=30&full_description=false&job_details=true`,
        })),
        async (url) => {
          const data = await getJson(url);
          return expectArray(data?.result?.projects, 'result.projects').map((p) => {
            const currency = p.currency?.code || 'USD';
            const kind = p.type === 'hourly' ? 'hora' : '';
            const min = Number(p.budget?.minimum) || 0;
            const max = Number(p.budget?.maximum) || min;
            let budget = formatRange(min, max, { currency, period: kind });
            // Presupuesto aproximado en USD (la API trae la tasa de cambio de cada moneda)
            const rate = currency === 'USD' ? 1 : Number(p.currency?.exchange_rate);
            const budgetUsd = rate > 0 && max > 0 ? Math.round(max * rate) : null;
            if (budget && currency !== 'USD' && rate > 0) {
              budget += ` (≈ ${formatRange(min * rate, max * rate, { period: kind })})`;
            }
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
              budgetUsd,
            };
          });
        },
        ctx,
      );
    },
  },

  // Publicaciones nuevas de subreddits de trabajo (feed Atom, sin cuenta).
  reddit: {
    name: 'Reddit',
    async fetch(cfg, ctx) {
      const subs = list(cfg.subreddits);
      return fetchMany(
        subs.map((sub) => ({
          label: `r/${sub}`,
          url: `https://www.reddit.com/r/${qs(sub)}/new/.rss?limit=50`,
        })),
        async (url) =>
          (await parseFeed(await getText(url))).map((e) => {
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
          }),
        ctx,
      );
    },
  },
};

function decode(v) {
  return typeof v === 'string' ? stripHtml(v) : v;
}
