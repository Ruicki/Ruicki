// Envío de notificaciones a ntfy (https://docs.ntfy.sh/publish/).
// Se publica como JSON para que los acentos y emojis del título lleguen bien.

import { truncate } from './text.mjs';

const MAX_MESSAGE_BYTES = 3900; // ntfy convierte en adjunto los mensajes de más de 4096 bytes

function clampBytes(str, maxBytes = MAX_MESSAGE_BYTES) {
  const enc = new TextEncoder();
  if (enc.encode(str).length <= maxBytes) return str;
  let s = str;
  while (enc.encode(`${s}…`).length > maxBytes) s = s.slice(0, Math.floor(s.length * 0.9));
  return `${s.trimEnd()}…`;
}

export function ntfyConfig(env = process.env) {
  const server = (env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/+$/, '');
  const topics = {
    jobs: env.NTFY_TOPIC || '',
    gigs: env.NTFY_TOPIC_GIGS || env.NTFY_TOPIC || '',
  };
  return { server, topics, token: env.NTFY_TOKEN || '' };
}

export async function publish(cfg, msg) {
  if (!msg.topic) throw new Error('Falta el tópico de ntfy (define NTFY_TOPIC)');
  const body = {
    topic: msg.topic,
    title: truncate(msg.title, 140),
    message: clampBytes(msg.message || ' '),
    tags: msg.tags,
    priority: msg.priority ?? 3,
  };
  if (msg.click) {
    body.click = msg.click;
    body.actions = [{ action: 'view', label: msg.actionLabel || 'Ver oferta', url: msg.click, clear: true }];
  }

  const headers = { 'Content-Type': 'application/json' };
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;

  const res = await fetch(cfg.server, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`ntfy respondió ${res.status}: ${text.slice(0, 200)}`);
  }
}

/** Texto de la notificación de una oferta. */
export function formatItem(item, profile, sourceName) {
  const title = item.company ? `${item.title} — ${item.company}` : item.title;
  const meta = [
    item.location && `📍 ${truncate(item.location, 60)}`,
    item.salary && `💰 ${item.salary}`,
    item.jobType && truncate(item.jobType, 40),
    sourceName,
  ].filter(Boolean);
  const tags = (item.tags || []).filter(Boolean).slice(0, 6).join(', ');
  const lines = [meta.join(' · ')];
  if (tags) lines.push(`🏷️ ${truncate(tags, 120)}`);
  if (item.description) lines.push('', truncate(item.description, 280));
  return {
    title,
    message: lines.join('\n'),
    click: item.url,
    actionLabel: profile.label === 'Freelance' ? 'Ver proyecto' : 'Ver oferta',
  };
}
