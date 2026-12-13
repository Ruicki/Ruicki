# 🔔 Alertas de empleo y freelance con ntfy

Bot que cada 2 horas revisa portales de empleo remoto y de proyectos freelance, filtra con **tus** palabras clave y te manda una notificación al celular con [ntfy](https://ntfy.sh) en cuanto aparece algo nuevo.

```
GitHub Actions (cada 2 h, gratis)
   │
   ├─ Remotive · Remote OK · We Work Remotely · Jobicy · Get on Board   → 💼 Empleo
   ├─ Freelancer.com · Reddit (opcional, desde tu PC)                       → 🛠️ Freelance
   │
   ├─ filtros: palabras clave, exclusiones, ubicación (LATAM/Worldwide), antigüedad
   ├─ quita repetidas (la misma oferta en 2 portales llega 1 vez)
   ▼
 ntfy  ──►  📱 notificación con botón "Ver oferta"
```

- **Sin servidor ni base de datos:** corre en GitHub Actions y guarda el historial en la caché de Actions.
- **Sin dependencias:** solo Node.js 20+.
- **Sin spam:** la primera vez llega **un** mensaje de bienvenida con lo que ya existe. Después solo llegan ofertas nuevas: máximo 10 por ejecución, y el resto agrupado en un resumen.
- Las de prioridad alta (ej. "React", "Next.js", "Junior", "logo", "merch") llegan con 🔥 y suenan más fuerte.

## Fuentes

| Fuente | Tipo | Qué trae | Nota |
|---|---|---|---|
| [Remotive](https://remotive.com) | Empleo | Remotos recientes | Su API pública trae pocas ofertas (≈12) y con 24 h de retraso. Se consulta cada 6 h (piden máx. 4 veces al día). |
| [Remote OK](https://remoteok.com) | Empleo | Remotos por etiqueta (react, frontend, design…) | Etiquetas en `config.mjs` |
| [We Work Remotely](https://weworkremotely.com) | Empleo | Front-end, Full-stack, Diseño | Categorías en `config.mjs` |
| [Jobicy](https://jobicy.com) | Empleo | Remotos por etiqueta | Etiquetas en `config.mjs` |
| [Get on Board](https://www.getonbrd.com) | Empleo | Tech en Latinoamérica, mucho en español | Solo 100% remotas o en Panamá (`remoteOnly`) |
| [Freelancer.com](https://www.freelancer.com) | Freelance | Proyectos activos | Muestra el presupuesto en USD y descarta los de menos de 50 USD (`minBudgetUsd`) |
| Reddit | Freelance | Publicaciones `[Hiring]` de r/forhire, r/DesignJobs, r/HungryArtists | **Desactivado por defecto:** Reddit bloquea a GitHub Actions. Actívalo si corres el bot desde tu PC. |

Si una fuente falla, las demás siguen funcionando. El resumen de cada ejecución en la pestaña **Actions** muestra el estado de cada una.

## Configurarlo (5 minutos)

### 1. Instala ntfy y suscríbete a un tópico secreto

En ntfy.sh cualquiera que conozca el nombre de un tópico puede leerlo, así que el nombre debe ser difícil de adivinar. Genera uno:

```bash
node -e "console.log('empleos-' + crypto.randomUUID())"
# → empleos-3f2b9c1e-8a7d-4e21-b0c4-9d1f6a2e7b55
```

Instala la app ([Android](https://play.google.com/store/apps/details?id=io.heckel.ntfy) · [iOS](https://apps.apple.com/app/ntfy/id1625396347) · [web](https://ntfy.sh/app)), toca **+** y suscríbete a ese tópico.

> ¿Quieres los proyectos freelance en un canal aparte, para silenciarlos por separado? Crea un segundo tópico y suscríbete también.

### 2. Guarda el tópico como secreto en GitHub

En el repositorio, ve a **Settings → Secrets and variables → Actions → New repository secret**:

| Secreto | Valor | ¿Obligatorio? |
|---|---|---|
| `NTFY_TOPIC` | tu tópico de empleos | Sí |
| `NTFY_TOPIC_GIGS` | tópico para freelance | No: si falta, todo llega a `NTFY_TOPIC` |
| `NTFY_TOKEN` | token de acceso de ntfy | Solo si usas tópicos reservados o tu propio servidor |

Si tienes tu propio servidor de ntfy, crea además una **variable** (no secreto) `NTFY_SERVER` con su URL.

### 3. Actívalo

1. Fusiona esta rama en `main`. GitHub solo ejecuta los horarios (`schedule`) desde la rama principal.
2. Ve a **Actions → Alertas de empleo (ntfy) → Run workflow**. Te llegará el mensaje de bienvenida ✅.
3. Desde ahí corre solo cada 2 horas.

Para ver qué encontraría sin enviarte nada, marca la casilla *"Solo mostrar resultados"* al ejecutarlo a mano.

## Personalizar

Todo se edita en [`config.mjs`](./config.mjs):

- `include`: palabras que te interesan (en título o etiquetas). Basta con que aparezca una.
- `exclude`: si el título tiene alguna, se descarta (ej. `principal`, `director`; descomenta `senior` si buscas solo junior/mid).
- `highPriority`: estas llegan con 🔥.
- `locations`: deja pasar *Worldwide / LATAM / Americas / Panamá* y descarta *solo USA / Europa*, etc.
- `sources`: activa o desactiva portales, y cambia búsquedas y categorías.
- `notify.maxPerRun`: cuántas notificaciones individuales enviar por ejecución.

Reglas de las palabras clave: no distinguen mayúsculas ni acentos, buscan palabras completas (`react` no coincide con `reactor`), y un `*` al final busca por prefijo (`diseñ*` coincide con diseño, diseñador, diseñadora).

Para cambiar la frecuencia, edita el `cron` en [`.github/workflows/job-alerts.yml`](../.github/workflows/job-alerts.yml) (la hora es UTC; Panamá es UTC-5).

## Probarlo en tu PC

```bash
cd job-alerts
npm run dry-run                                  # muestra lo que encontraría, sin enviar nada
NTFY_TOPIC=tu-topico npm run test:ntfy           # manda una notificación de prueba
NTFY_TOPIC=tu-topico npm start                   # ejecución real (guarda historial en .state/)
npm test                                         # pruebas automáticas (no usan internet)
```

En Windows (PowerShell): `$env:NTFY_TOPIC="tu-topico"; npm start`.

## Extra: Workana, LinkedIn, Computrabajo y Konzerta (sin código)

Esos sitios no tienen API pública, pero **sí mandan alertas por correo**. ntfy.sh convierte correos en notificaciones: lo que envíes a `ntfy-TU_TOPICO@ntfy.sh` llega al celular. Cómo verlo en la [documentación de ntfy](https://docs.ntfy.sh/publish/#e-mail-publishing).

1. Activa las alertas por correo en Workana (proyectos de tus categorías), LinkedIn Jobs, Computrabajo Panamá o Konzerta.
2. En Gmail, crea un filtro (*De:* `alerts@workana.com`, `jobalerts-noreply@linkedin.com`, etc.) que **reenvíe** a `ntfy-TU_TOPICO@ntfy.sh`.
3. Gmail te pedirá confirmar esa dirección, y el código de confirmación te llegará como notificación de ntfy.

Así todo, vacantes locales y freelance, te llega al mismo lugar.

## Bueno saber

- **Repositorio público:** GitHub pausa los workflows programados después de 60 días sin actividad en el repo. Si te pasa, se reactiva con un clic en Actions. En un repo privado no pasa, y el plan gratis incluye 2,000 minutos al mes (este bot usa menos de 800).
- **Límites de ntfy.sh gratis:** el servidor público limita cuántos mensajes al día puede enviar cada usuario. Con 10 notificaciones + 1 resumen cada 2 horas estás muy por debajo.
- **Historial:** se guarda 45 días en la caché de GitHub Actions. Si se borra (por ejemplo, tras una semana sin ejecuciones), el bot vuelve a mandar un solo mensaje de bienvenida en lugar de reenviarte todo.
- **Atribución:** Remotive y Remote OK piden que se enlace a su oferta original y se les mencione como fuente. Cada notificación hace las dos cosas. Es para uso personal: no republiques estas ofertas en otro sitio.
