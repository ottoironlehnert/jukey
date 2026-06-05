// Structured logger. JSON output in production (so Vercel log drains can
// parse it), prettified in dev for human readability.
//
// Use the bound child logger via `logger(request)` in API routes — it
// auto-attaches the request_id pulled from the x-request-id header.

import 'server-only';
import pino, { type Logger } from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

const base = pino({
  level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
  base: {
    app: 'jukey-web',
    env: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'local',
  },
  // Drop common PII keys from logged objects defensively. The Sentry scrubber
  // catches what makes it to crash reports; this catches what makes it to
  // log drains.
  redact: {
    paths: [
      '*.email',
      '*.phone',
      '*.password',
      '*.stripe_payment_intent_id',
      '*.stripe_transfer_id',
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["stripe-signature"]',
    ],
    censor: '[REDACTED]',
  },
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname,app,env' },
      }
    : undefined,
});

export const log: Logger = base;

/**
 * Returns a child logger with the request_id (and optional userId/venueId)
 * already bound. Pass the Next.js request to lift the id out of the
 * x-request-id header set by middleware.
 */
export function logger(request?: Request, extra?: Record<string, unknown>): Logger {
  const ctx: Record<string, unknown> = {};
  if (request) {
    const rid = request.headers.get('x-request-id');
    if (rid) ctx.request_id = rid;
    ctx.method = request.method;
    try {
      ctx.path = new URL(request.url).pathname;
    } catch {
      /* ignore */
    }
  }
  if (extra) Object.assign(ctx, extra);
  return base.child(ctx);
}
