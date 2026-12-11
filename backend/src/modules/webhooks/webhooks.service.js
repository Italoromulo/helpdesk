import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';

async function deliverToEndpoint(ep, event, payload, maxAttempts = 2) {
  const bodyStr = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    payload,
  });

  const headers = { 'Content-Type': 'application/json' };
  if (ep.secret) {
    const sig = crypto.createHmac('sha256', ep.secret).update(bodyStr).digest('hex');
    headers['X-SupportDesk-Signature'] = `sha256=${sig}`;
  }

  let statusCode = null;
  let success = false;
  let errorMessage = null;
  let attempts = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    attempts = attempt;
    try {
      const res = await fetch(ep.url, {
        method: 'POST',
        headers,
        body: bodyStr,
        signal: AbortSignal.timeout(4000),
      });
      statusCode = res.status;
      if (res.ok) {
        success = true;
        errorMessage = null;
        break;
      }
      errorMessage = `HTTP ${res.status}`;
    } catch (err) {
      errorMessage = err?.message || 'Network error';
    }
  }

  await prisma.webhookDelivery.create({
    data: {
      webhookId: ep.id,
      event,
      payload,
      statusCode,
      success,
      attempts,
      errorMessage,
    },
  });

  return { success, statusCode, attempts, errorMessage };
}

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
    for (const ep of endpoints) {
      const result = await deliverToEndpoint(ep, event, payload, 2);
      if (result.success) dispatched += 1;
    }

    return { dispatched };
  },

  async retryDelivery(deliveryId) {
    const delivery = await prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { webhook: true },
    });
    if (!delivery || !delivery.webhook) {
      return null;
    }
    return deliverToEndpoint(delivery.webhook, delivery.event, delivery.payload, 2);
  },
};
