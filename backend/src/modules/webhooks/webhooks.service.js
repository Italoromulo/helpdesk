import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';

export const webhooksService = {
  async dispatch(event, payload) {
    if ((process.env.NODE_ENV || env.NODE_ENV) === 'test') {
      return { dispatched: 0 };
    }

    const endpoints = await prisma.webhookEndpoint.findMany({
      where: {
        active: true,
        events: { has: event },
      },
    });

    let dispatched = 0;
    const bodyStr = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      payload,
    });

    for (const ep of endpoints) {
      const headers = { 'Content-Type': 'application/json' };
      if (ep.secret) {
        const sig = crypto
          .createHmac('sha256', ep.secret)
          .update(bodyStr)
          .digest('hex');
        headers['X-SupportDesk-Signature'] = `sha256=${sig}`;
      }

      try {
        await fetch(ep.url, {
          method: 'POST',
          headers,
          body: bodyStr,
          signal: AbortSignal.timeout(4000),
        });
        dispatched += 1;
      } catch {
        // Non-blocking outbound webhook
      }
    }

    return { dispatched };
  },
};
