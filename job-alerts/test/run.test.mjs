// Prueba completa: ejecuta src/index.mjs varias veces con APIs y ntfy simulados.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'job-alerts-'));
  return { dir, state: join(dir, 'seen.json'), log: join(dir, 'ntfy.log') };
}

function run(ctx, { args = [], env = {} } = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ['--import', './test/mock-fetch.mjs', 'src/index.mjs', ...args],
      {
        cwd: ROOT,
        env: {
          PATH: process.env.PATH,
          NTFY_SERVER: 'https://ntfy.test',
          NTFY_TOPIC: 'mi-topico-secreto',
          STATE_FILE: ctx.state,
          NTFY_LOG: ctx.log,
          JOB_ALERTS_CONFIG: join(ROOT, 'test', 'test-config.mjs'),
          ...env,
        },
      },
      (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }),
    );
  });
}

async function sent(ctx) {
  if (!existsSync(ctx.log)) return [];
  const lines = (await readFile(ctx.log, 'utf8')).trim().split('\n').filter(Boolean);
  await writeFile(ctx.log, '');
  return lines.map((l) => JSON.parse(l));
}

test('primera ejecución: un solo mensaje de bienvenida con las coincidencias actuales', async () => {
  const ctx = await setup();
  const r = await run(ctx);
  assert.equal(r.code, 0, r.stderr + r.stdout);
  const msgs = await sent(ctx);
  assert.equal(msgs.length, 1);
  assert.match(msgs[0].title, /activadas/);
  // Coinciden: Remotive React LATAM, Remote OK UI Dev, WWR Next.js, Jobicy diseñador,
  // Get on Board frontend, Freelancer landing, Reddit [Hiring] logo  → 7
  // No coinciden: backend Go, React solo USA, oferta de hace 30 días, "[For Hire]"
  assert.match(msgs[0].message, /hay 7 ofertas/);
  assert.equal(msgs[0].topic, 'mi-topico-secreto');
  assert.ok(existsSync(ctx.state));
  for (const url of [
    'remotive.com/remote-jobs/software-dev/frontend-react-1001',
    'getonbrd.com/jobs/programming/desarrollador-frontend-eta-remote',
    'freelancer.com/projects/nextjs/Landing-page-Next-clothing-5001',
    'reddit.com/r/DesignJobs/comments/abc123',
  ]) {
    assert.ok(msgs[0].message.includes(url), `falta ${url} en el mensaje`);
  }
  assert.ok(!msgs[0].message.includes('react-us-1003'), 'no debe incluir la oferta solo para USA');
  assert.ok(!msgs[0].message.includes('def456'), 'no debe incluir "[For Hire]"');
  assert.ok(!msgs[0].message.includes('presencial-theta'), 'no debe incluir empleos presenciales');
  assert.ok(!msgs[0].message.includes('remoto-local-iota'), 'no debe incluir "remoto solo desde Chile"');
  assert.ok(!msgs[0].message.includes('crm-lead'), 'la categoría del feed no cuenta como palabra clave');

  // Segunda ejecución sin cambios: nada que avisar y Remotive se omite (cada 12 h)
  const r2 = await run(ctx);
  assert.equal(r2.code, 0, r2.stderr);
  assert.equal((await sent(ctx)).length, 0);
  assert.match(r2.stdout, /Remotive\s+omitida/);

  // Tercera: pasaron 13 h y Remotive trae una oferta nueva y otra repetida de otro sitio
  const state = JSON.parse(await readFile(ctx.state, 'utf8'));
  state.lastRun.remotive = new Date(Date.now() - 13 * 3_600_000).toISOString();
  await writeFile(ctx.state, JSON.stringify(state));
  const extra = [
    {
      id: 1004,
      url: 'https://remotive.com/remote-jobs/software-dev/nextjs-1004',
      title: 'Next.js Developer',
      company_name: 'Omega',
      tags: ['nextjs'],
      publication_date: new Date().toISOString().slice(0, 19),
      candidate_required_location: 'Worldwide',
      salary: '$40k - $55k',
      description: '<p>Next.js, Tailwind</p>',
    },
    {
      id: 1005, // misma oferta que la de We Work Remotely → no se repite
      url: 'https://remotive.com/remote-jobs/software-dev/dup-1005',
      title: 'Front-End Engineer (Next.js)',
      company_name: 'Epsilon Inc',
      publication_date: new Date().toISOString().slice(0, 19),
      candidate_required_location: 'Worldwide',
    },
  ];
  const r3 = await run(ctx, { env: { MOCK_EXTRA_REMOTIVE: JSON.stringify(extra) } });
  assert.equal(r3.code, 0, r3.stderr);
  const msgs3 = await sent(ctx);
  assert.equal(msgs3.length, 1);
  const [m] = msgs3;
  assert.equal(m.title, 'Next.js Developer — Omega');
  assert.equal(m.priority, 4);
  assert.deepEqual(m.tags, ['briefcase', 'fire']);
  assert.equal(m.click, 'https://remotive.com/remote-jobs/software-dev/nextjs-1004');
  assert.equal(m.actions[0].action, 'view');
  assert.match(m.message, /📍 Worldwide · 💰 \$40k - \$55k · Remotive/);
});

test('modo prueba: no envía ni guarda nada', async () => {
  const ctx = await setup();
  const r = await run(ctx, { args: ['--dry-run'], env: { NTFY_TOPIC: '' } });
  assert.equal(r.code, 0, r.stderr);
  assert.equal((await sent(ctx)).length, 0);
  assert.ok(!existsSync(ctx.state));
  assert.match(r.stdout, /Modo prueba/);
  assert.match(r.stdout, /\[Freelancer\] Landing page in Next\.js/);
  // El proyecto de 600–1500 INR (≈ 18 USD) queda fuera por presupuesto bajo
  assert.match(r.stdout, /\[Freelancer\][\s\S]*descartadas: 1 presupuesto bajo/);
  assert.ok(!r.stdout.includes('Simple logo design'));
});

test('si una fuente falla, las demás siguen; si fallan todas, termina con error', async () => {
  const ctx = await setup();
  const r = await run(ctx, { env: { MOCK_FAIL_HOSTS: 'www.reddit.com' } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Reddit\s+error.*HTTP 403/);
  assert.match((await sent(ctx))[0].message, /hay 6 ofertas/);

  const ctx2 = await setup();
  const all =
    'remotive.com,remoteok.com,weworkremotely.com,jobicy.com,www.getonbrd.com,www.freelancer.com,www.reddit.com';
  const r2 = await run(ctx2, { env: { MOCK_FAIL_HOSTS: all } });
  assert.equal(r2.code, 1);
  assert.match(r2.stderr, /Todas las fuentes fallaron/);
  assert.equal((await sent(ctx2)).length, 0);
});

test('lo que excede maxPerRun llega en un resumen, y freelance puede ir a otro tópico', async () => {
  const ctx = await setup();
  const cfgFile = join(ctx.dir, 'config.mjs');
  await writeFile(
    cfgFile,
    `import base from ${JSON.stringify(join(ROOT, 'test', 'test-config.mjs'))};
     export default { ...base, notify: { maxPerRun: 2 } };`,
  );
  // Historial vacío pero con todas las fuentes ya "conocidas" → todo cuenta como nuevo
  const lastRun = Object.fromEntries(
    ['remoteok', 'weworkremotely', 'jobicy', 'getonbrd', 'freelancer', 'reddit'].map((k) => [
      k,
      new Date(0).toISOString(),
    ]),
  );
  await writeFile(
    ctx.state,
    JSON.stringify({ version: 1, lastRun: { ...lastRun, remotive: new Date(0).toISOString() }, seen: {} }),
  );
  const r = await run(ctx, { env: { JOB_ALERTS_CONFIG: cfgFile, NTFY_TOPIC_GIGS: 'topico-freelance' } });
  assert.equal(r.code, 0, r.stderr);
  const msgs = await sent(ctx);
  const individual = msgs.filter((x) => x.click);
  const digests = msgs.filter((x) => /ofertas nuevas más/.test(x.title));
  assert.equal(individual.length, 2);
  // Las de prioridad alta van primero (Freelancer: "landing page"/"next.js"; WWR/Remotive: "react"/"next.js")
  assert.ok(individual.every((x) => x.priority === 4));
  assert.equal(
    digests.reduce((n, d) => n + Number(d.title.match(/\d+/)[0]), 0),
    5,
  );
  for (const x of msgs) {
    const gig = /freelancer\.com|reddit\.com/.test(x.click || x.message);
    if (x.click) assert.equal(x.topic, gig ? 'topico-freelance' : 'mi-topico-secreto');
  }
});
