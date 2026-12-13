// Decide si una oferta interesa según el perfil (empleo o freelance) de config.mjs.

import { compileMatcher, normalize } from './text.mjs';

export function compileProfile(profile) {
  return {
    ...profile,
    include: compileMatcher(profile.include),
    exclude: compileMatcher(profile.exclude),
    highPriority: compileMatcher(profile.highPriority),
    locAllow: compileMatcher(profile.locations?.allow),
    locBlock: compileMatcher(profile.locations?.block),
  };
}

/**
 * Devuelve { ok: true, priority } o { ok: false, reason }.
 * `titleMustInclude` permite a una fuente exigir algo en el título (ej. "[Hiring]").
 */
export function evaluate(item, p, { now = Date.now(), titleMustInclude = [] } = {}) {
  const title = item.title || '';

  if (titleMustInclude.length && !titleMustInclude.some((t) => normalize(title).includes(normalize(t)))) {
    return { ok: false, reason: 'título sin palabra requerida' };
  }

  if (p.maxAgeDays && item.date && now - item.date.getTime() > p.maxAgeDays * 86_400_000) {
    return { ok: false, reason: 'antigua' };
  }

  const haystack = [title, ...(item.tags || [])].join(' · ');
  const matched = p.include(haystack) || (p.searchDescription ? p.include(item.description || '') : null);
  if (!matched) return { ok: false, reason: 'sin palabras clave' };

  if (p.exclude(title)) return { ok: false, reason: 'excluida' };

  if (p.minBudgetUsd && Number.isFinite(item.budgetUsd) && item.budgetUsd < p.minBudgetUsd) {
    return { ok: false, reason: 'presupuesto bajo' };
  }

  if (p.locations && item.location) {
    if (!p.locAllow(item.location) && p.locBlock(item.location)) {
      return { ok: false, reason: 'ubicación' };
    }
  }

  return { ok: true, matched, priority: p.highPriority(title) ? 4 : 3 };
}

/** Huella para detectar la misma oferta publicada en varios sitios. */
export function fingerprint(item) {
  const clean = (s) =>
    normalize(s || '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return `fp:${clean(item.title)}|${clean(item.company)}`;
}
