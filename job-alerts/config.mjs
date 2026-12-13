// ─────────────────────────────────────────────────────────────────────────────
//  Configuración de las alertas. Edita este archivo a tu gusto.
//
//  Cómo funcionan las palabras clave:
//   - No distinguen mayúsculas ni acentos ("diseño" = "DISENO").
//   - Buscan palabras completas: "react" no coincide con "reactor".
//   - Un * al final busca por prefijo: "diseñ*" coincide con diseño, diseñador...
// ─────────────────────────────────────────────────────────────────────────────

export default {
  // Cada tipo de oferta tiene sus propios filtros y puede ir a otro tópico de ntfy
  // (NTFY_TOPIC para empleos, NTFY_TOPIC_GIGS para freelance; si no defines el
  // segundo, todo llega a NTFY_TOPIC).
  profiles: {
    // ── Empleos (tiempo completo, medio tiempo, contrato) ──────────────────
    jobs: {
      label: 'Empleo',
      emoji: 'briefcase', // 💼  (códigos de emoji: https://docs.ntfy.sh/emojis/)

      // La oferta pasa si su título o etiquetas contienen AL MENOS UNA.
      include: [
        'react', 'next.js', 'nextjs', 'frontend', 'front-end', 'front end',
        'typescript', 'javascript', 'tailwind', 'web developer', 'ui developer',
        'desarrollador web', 'desarrollador frontend', 'programador web',
        'graphic designer', 'diseñador grafico', 'diseñador web', 'ui designer',
        'ui/ux', 'ux/ui', 'product designer', 'figma',
      ],

      // Si el título contiene alguna, se descarta.
      exclude: [
        'principal', 'staff', 'director', 'head of', 'vp',
        // 'senior', 'sr', 'lead',   // ← descomenta si quieres solo junior/mid
      ],

      // Si el título contiene alguna, la notificación llega con prioridad alta 🔥
      highPriority: ['react', 'next.js', 'nextjs', 'junior', 'jr', 'latam'],

      // Buscar también en la descripción (más resultados, pero más ruido).
      searchDescription: false,

      // Ignora ofertas publicadas hace más de N días.
      maxAgeDays: 7,

      // Filtro de ubicación para empleos remotos:
      //  1) sin ubicación → pasa
      //  2) contiene algo de `allow` → pasa
      //  3) contiene algo de `block` → se descarta
      //  4) cualquier otra cosa (ej. "Remote") → pasa
      locations: {
        allow: [
          'worldwide', 'anywhere', 'global', 'latam', 'latin america',
          'latinoamerica', 'americas', 'central america', 'centroamerica',
          'panama', 'remoto', 'utc-5',
        ],
        block: [
          'usa', 'us', 'u.s.', 'united states', 'canada', 'uk', 'united kingdom',
          'europe', 'eu', 'emea', 'germany', 'france', 'spain', 'india', 'apac',
          'asia', 'australia', 'philippines',
        ],
      },
    },

    // ── Proyectos freelance / encargos ─────────────────────────────────────
    gigs: {
      label: 'Freelance',
      emoji: 'hammer_and_wrench', // 🛠️
      include: [
        // Desarrollo
        'react', 'next.js', 'nextjs', 'javascript', 'typescript', 'frontend',
        'website', 'web site', 'web app', 'landing page', 'landing', 'pagina web',
        'sitio web', 'tailwind', 'web developer',
        // Diseño gráfico
        'logo', 'branding', 'graphic design*', 'graphic designer', 'diseñ*',
        'illustrat*', 'ilustra*', 'flyer', 'poster', 'banner', 'social media design',
        'figma', 'ui/ux', 'ux/ui', 'ui design',
        // Ropa / merch (tu negocio de DTF y sublimación)
        't-shirt', 'tshirt', 'shirt design', 'apparel', 'merch', 'merchandise',
        'hoodie', 'sweater', 'sublimation', 'sublimacion', 'dtf', 'print design',
        'camiseta*', 'sueter*',
      ],
      exclude: ['unpaid', 'for exposure', 'free', 'gratis', 'sin pago'],
      highPriority: ['react', 'next.js', 'nextjs', 'landing page', 'logo', 'apparel', 'merch', 'dtf', 't-shirt'],
      searchDescription: true,
      maxAgeDays: 3,
      // Descarta proyectos cuyo presupuesto máximo sea menor a esto (en USD, cuando se conoce).
      minBudgetUsd: 50,
      locations: null, // sin filtro de ubicación
    },
  },

  // Fuentes. `type` decide qué perfil de filtros aplica.
  // `everyHours` limita cada cuánto se consulta (respeta los límites de cada sitio).
  sources: {
    remotive: {
      enabled: true,
      type: 'jobs',
      // Su API pública devuelve pocas ofertas (≈12) y con 24 h de retraso; pide máx. 4 consultas al día.
      everyHours: 6,
    },
    remoteok: {
      enabled: true,
      type: 'jobs',
      tags: ['react', 'javascript', 'frontend', 'design'],
    },
    weworkremotely: {
      enabled: true,
      type: 'jobs',
      feeds: [
        'remote-front-end-programming-jobs',
        'remote-full-stack-programming-jobs',
        'remote-design-jobs',
      ],
    },
    jobicy: {
      enabled: true,
      type: 'jobs',
      tags: ['react', 'frontend', 'javascript', 'designer'],
    },
    getonbrd: {
      enabled: true, // Get on Board: empleos tech en Latinoamérica, muchos en español
      type: 'jobs',
      queries: ['react', 'frontend', 'javascript', 'diseñador'],
      remoteOnly: true, // descarta presenciales, híbridas y "remoto solo desde Chile" (salvo Panamá)
    },
    freelancer: {
      enabled: true,
      type: 'gigs',
      queries: ['react', 'nextjs', 'landing page', 'logo design', 't-shirt design'],
    },
    reddit: {
      // Reddit bloquea las consultas desde GitHub Actions (responde 429/404).
      // Actívalo solo si corres el bot desde tu PC o un servidor propio.
      enabled: false,
      type: 'gigs',
      subreddits: ['forhire', 'DesignJobs', 'HungryArtists', 'freelance_forhire'],
      titleMustInclude: ['hiring'], // solo publicaciones "[Hiring]", no "[For Hire]"
    },
  },

  notify: {
    // Máximo de notificaciones individuales por ejecución; el resto llega en un resumen.
    maxPerRun: 10,
  },

  // Días que se recuerda una oferta ya notificada (para no repetirla).
  rememberDays: 45,
};
