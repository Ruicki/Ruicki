#!/usr/bin/env node
// Busca vacantes y proyectos freelance nuevos y los envía al celular con ntfy.
//
//   node src/index.mjs              → busca y notifica lo nuevo
//   node src/index.mjs --dry-run    → solo muestra qué notificaría (no envía ni guarda)
//   node src/index.mjs --test-ntfy  → envía una notificación de prueba

import { appendFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

import { SOURCES } from './sources.mjs';
import { compileProfile, evaluate, fingerprint } from './filter.mjs';
import { formatItem, ntfyConfig, publish } from './ntfy.mjs';
import { loadState, saveState } from './state.mjs';
import { truncate } from './text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// JOB_ALERTS_CONFIG permite usar otro archivo de configuración (útil para pruebas)
const CONFIG_FILE = resolve(process.env.JOB_ALERTS_CONFIG || join(ROOT, 'config.mjs'));
const { default: config } = await import(pathToFileURL(CONFIG_FILE).href);
const STATE_FILE = process.env.STATE_FILE || join(ROOT, '.state', 'seen.json');
const HOUR = 3_600_000;
const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const IN_ACTIONS = process.env.GITHUB_ACTIONS === 'true';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Anotaciones de GitHub Actions (se ven en la página de la ejecución) ─────
function annotate(level, title, message) {
  if (!IN_ACTIONS) return;
  const esc = (s, prop) => {
    let out = String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    if (prop) out = out.replace(/:/g, '%3A').replace(/,/g, '%2C');
    return out;
  };
  console.log(`::${level} title=${esc(title, true)}::${esc(message)}`);
}

function describe(item) {
  const date = item.date ? item.date.toISOString().slice(0, 10) : 'sin fecha';
  return [
    item.title,
    item.company && `— ${item.company}`,
    `| 📍 ${item.location || '—'}`,
    `| 💰 ${item.salary || '—'}`,
    `| ${date}`,
  ]
    .filter(Boolean)
    .join(' ');
}

async function testNtfy() {
  const ntfy = ntfyConfig();
  await publish(ntfy, {
    topic: ntfy.topics.jobs,
    title: '🔔 Prueba de alertas de empleo',
    message: '¡Funciona! Así te llegarán las vacantes y proyectos nuevos.',
    tags: ['white_check_mark'],
    click: 'https://github.com/Ruicki/Ruicki/tree/main/job-alerts',
    actionLabel: 'Ver configuración',
  });
  console.log(`✅ Notificación de prueba enviada a ${ntfy.server}/<tu tópico>`);
}

async function main() {
  if (args.has('--test-ntfy')) return testNtfy();

  const ntfy = ntfyConfig();
  if (!DRY_RUN && !ntfy.topics.jobs) {
    throw new Error('Falta la variable NTFY_TOPIC (o usa --dry-run para solo ver resultados).');
  }

  const now = Date.now();
  const state = await loadState(STATE_FILE);
  const profiles = Object.fromEntries(
    Object.entries(config.profiles).map(([key, p]) => [key, compileProfile(p)]),
  );

  // 1) Consultar las fuentes en paralelo ────────────────────────────────────
  const enabled = Object.entries(config.sources).filter(([key, cfg]) => cfg.enabled && SOURCES[key]);
  const report = await Promise.all(
    enabled.map(async ([key, cfg]) => {
      const name = SOURCES[key].name;
      const last = Date.parse(state.lastRun[key] || '');
      if (!DRY_RUN && cfg.everyHours && last && now - last < cfg.everyHours * HOUR - 10 * 60_000) {
        return { key, name, cfg, status: 'omitida', note: `se consulta cada ${cfg.everyHours} h` };
      }
      const warnings = [];
      const ctx = { warn: (msg) => warnings.push(msg) };
      try {
        const items = await SOURCES[key].fetch(cfg, ctx);
        const note = warnings.length ? `falló en parte → ${warnings.join(' · ')}` : undefined;
        return { key, name, cfg, status: 'ok', items, note };
      } catch (err) {
        return { key, name, cfg, status: 'error', error: err.message || String(err) };
      }
    }),
  );

  // 2) Filtrar y separar lo nuevo ───────────────────────────────────────────
  const fresh = []; // ofertas nuevas para notificar
  const seeded = []; // coincidencias de fuentes que se consultan por primera vez
  const runFingerprints = new Set();

  for (const r of report.filter((x) => x.status === 'ok')) {
    const profile = profiles[r.cfg.type];
    if (!profile) throw new Error(`La fuente ${r.key} usa un tipo desconocido: "${r.cfg.type}"`);
    const firstTime = !state.lastRun[r.key];
    r.total = r.items.length;
    r.matched = 0;
    r.fresh = 0;
    r.rejected = {}; // motivo → cantidad, para entender por qué no coincide algo
    r.matches = [];

    for (const item of r.items) {
      if (!item.title || !item.url || item.nativeId === undefined || item.nativeId === null) continue;
      const ev = evaluate(item, profile, { now, titleMustInclude: r.cfg.titleMustInclude || [] });
      if (!ev.ok) {
        r.rejected[ev.reason] = (r.rejected[ev.reason] || 0) + 1;
        continue;
      }
      r.matched++;
      r.matches.push(item);

      const id = `${r.key}:${item.nativeId}`;
      const fp = fingerprint(item);
      if (state.seen[id] || state.seen[fp] || runFingerprints.has(fp)) continue;
      runFingerprints.add(fp);

      const entry = { item, id, fp, priority: ev.priority, profileKey: r.cfg.type, sourceName: r.name };
      if (firstTime) seeded.push(entry);
      else {
        fresh.push(entry);
        r.fresh++;
      }
    }
  }

  fresh.sort(
    (a, b) => b.priority - a.priority || (b.item.date?.getTime() ?? 0) - (a.item.date?.getTime() ?? 0),
  );

  // 3) Mostrar / enviar ──────────────────────────────────────────────────────
  printReport(report);

  if (DRY_RUN) {
    printDryRun(report, fresh, seeded, state.exists);
    await writeSummary(report, { fresh: fresh.length, seeded: seeded.length, sent: 0, dryRun: true });
    return checkSources(report);
  }

  const markSeen = (e) => {
    const ts = new Date(now).toISOString();
    state.seen[e.id] = ts;
    state.seen[e.fp] = ts;
  };
  let sent = 0;
  let ntfyError = null;

  try {
    // Mensaje de bienvenida / fuentes nuevas (una sola notificación, sin inundar)
    const anyOk = report.some((r) => r.status === 'ok');
    if (anyOk && (seeded.length || !state.exists)) {
      const newSources = report.filter((r) => r.status === 'ok' && !state.lastRun[r.key]).map((r) => r.name);
      await publish(ntfy, buildWelcome(seeded, newSources, ntfy, state.exists));
      seeded.forEach(markSeen);
      sent++;
    }

    const max = config.notify?.maxPerRun ?? 10;
    for (const e of fresh.slice(0, max)) {
      const profile = config.profiles[e.profileKey];
      const msg = formatItem(e.item, profile, e.sourceName);
      await publish(ntfy, {
        ...msg,
        topic: ntfy.topics[e.profileKey],
        tags: [profile.emoji, ...(e.priority >= 4 ? ['fire'] : [])].filter(Boolean),
        priority: e.priority,
      });
      markSeen(e);
      sent++;
      await sleep(400);
    }

    // Lo que no cupo llega agrupado en un resumen por tópico
    const rest = fresh.slice(max);
    for (const profileKey of new Set(rest.map((e) => e.profileKey))) {
      const group = rest.filter((e) => e.profileKey === profileKey);
      const profile = config.profiles[profileKey];
      await publish(ntfy, {
        topic: ntfy.topics[profileKey],
        title: `📋 ${group.length} ofertas nuevas más (${profile.label})`,
        message: digestLines(group),
        tags: [profile.emoji],
        priority: 2,
      });
      group.forEach(markSeen);
      sent++;
    }
  } catch (err) {
    ntfyError = err;
  }

  for (const r of report) if (r.status === 'ok') state.lastRun[r.key] = new Date(now).toISOString();
  const remembered = await saveState(STATE_FILE, state, { rememberDays: config.rememberDays, now });

  console.log(`\n📨 Notificaciones enviadas: ${sent} · ofertas recordadas: ${remembered}`);
  await writeSummary(report, { fresh: fresh.length, seeded: seeded.length, sent, dryRun: false });

  if (ntfyError) {
    annotate('error', 'ntfy', ntfyError.message);
    throw ntfyError;
  }
  return checkSources(report);
}

function digestLines(entries) {
  return entries
    .map(
      (e) =>
        `• ${truncate(e.item.title, 70)}${e.item.company ? ` — ${truncate(e.item.company, 30)}` : ''} (${e.sourceName})\n  ${e.item.url}`,
    )
    .join('\n');
}

function buildWelcome(seeded, newSources, ntfy, stateExisted) {
  const title = stateExisted
    ? `➕ Fuentes nuevas activadas: ${newSources.join(', ') || 'historial reiniciado'}`
    : '✅ Alertas de empleo y freelance activadas';
  const intro = seeded.length
    ? `Ahora mismo hay ${seeded.length} ofertas que coinciden con tus filtros. Desde ya te aviso solo de las NUEVAS.`
    : 'Por ahora no hay ofertas que coincidan con tus filtros. Te aviso en cuanto salga alguna.';
  const top = seeded
    .sort((a, b) => b.priority - a.priority || (b.item.date?.getTime() ?? 0) - (a.item.date?.getTime() ?? 0))
    .slice(0, 12);
  return {
    topic: ntfy.topics.jobs,
    title,
    message: [intro, top.length ? '\nAlgunas de las actuales:\n' + digestLines(top) : ''].join('\n'),
    tags: ['white_check_mark'],
    priority: 3,
  };
}

function printReport(report) {
  console.log('\nFuente               Estado    Ofertas  Coinciden  Nuevas');
  console.log('──────────────────── ───────── ───────  ─────────  ──────');
  for (const r of report) {
    const cols = [
      r.name.padEnd(20),
      r.status.padEnd(9),
      String(r.total ?? '-').padStart(7),
      String(r.matched ?? '-').padStart(9),
      String(r.fresh ?? '-').padStart(7),
    ];
    console.log(`${cols.join(' ')}${r.error ? `  ⚠️  ${r.error}` : ''}${r.note ? `  (${r.note})` : ''}`);
  }
}

function printDryRun(report, fresh, seeded, stateExisted) {
  console.log('\n🧪 Modo prueba: no se envía nada ni se guarda historial.');
  for (const r of report) {
    if (r.status === 'ok') {
      const sample = r.matches[0] || r.items.find((i) => i.title && i.url);
      if (sample) {
        const why = Object.entries(r.rejected)
          .map(([reason, n]) => `${n} ${reason}`)
          .join(', ');
        const label = r.matches.length ? 'Ejemplo que coincide' : 'Ejemplo leído (no coincide)';
        console.log(`\n[${r.name}] ${label}: ${describe(sample)}\n  ${sample.url}`);
        if (why) console.log(`  descartadas: ${why}`);
        annotate(
          'notice',
          `${r.name}: ${r.total} ofertas, ${r.matched} coinciden`,
          `${label}: ${describe(sample)} ${sample.url}${why ? `\nDescartadas: ${why}` : ''}${r.note ? `\n${r.note}` : ''}`,
        );
      } else {
        annotate('warning', `${r.name}: 0 ofertas`, 'La fuente respondió pero no trajo ofertas.');
      }
    } else if (r.status === 'error') {
      annotate('warning', `${r.name}: error`, r.error);
    }
  }
  const show = (title, list) => {
    console.log(`\n${title} (${list.length})`);
    for (const e of list.slice(0, 40)) {
      console.log(
        `  ${e.priority >= 4 ? '🔥' : '• '} [${e.sourceName}] ${describe(e.item)}\n     ${e.item.url}`,
      );
    }
    if (list.length > 40) console.log(`  … y ${list.length - 40} más`);
  };
  if (fresh.length || stateExisted) show('📬 Se notificarían como nuevas', fresh);
  if (seeded.length)
    show('🌱 Coincidencias actuales (en la primera ejecución solo van en el mensaje de bienvenida)', seeded);
}

async function writeSummary(report, totals) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  const rows = report.map(
    (r) =>
      `| ${r.name} | ${r.status === 'ok' ? '✅' : r.status === 'error' ? '❌' : '⏭️'} ${r.status} | ${r.total ?? '-'} | ${r.matched ?? '-'} | ${r.fresh ?? '-'} | ${(r.error || r.note || '').replace(/\|/g, '/')} |`,
  );
  const md = [
    `### ${totals.dryRun ? '🧪 Prueba (sin enviar)' : '📨 Alertas de empleo'}`,
    '',
    '| Fuente | Estado | Ofertas | Coinciden | Nuevas | Nota |',
    '|---|---|---:|---:|---:|---|',
    ...rows,
    '',
    `Nuevas: **${totals.fresh}** · primera vez (bienvenida): **${totals.seeded}** · notificaciones enviadas: **${totals.sent}**`,
    '',
  ].join('\n');
  await appendFile(file, md);
}

/** Falla (código 1) solo si TODAS las fuentes consultadas fallaron. */
function checkSources(report) {
  const tried = report.filter((r) => r.status !== 'omitida');
  const failed = tried.filter((r) => r.status === 'error');
  for (const r of failed) if (!DRY_RUN) annotate('warning', `${r.name}: error`, r.error);
  for (const r of tried) if (r.status === 'ok' && r.note && !DRY_RUN) annotate('warning', r.name, r.note);
  if (tried.length && failed.length === tried.length) {
    throw new Error('Todas las fuentes fallaron; revisa la conexión o los formatos de las APIs.');
  }
}

main().catch((err) => {
  console.error(`\n❌ ${err.message}`);
  process.exitCode = 1;
});
