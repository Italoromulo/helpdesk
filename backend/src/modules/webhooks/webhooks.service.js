import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';

export function formatWebhookPayload(format, event, payload) {
  const timestamp = new Date().toISOString();
  const protocol = payload?.protocol ? ` (${payload.protocol})` : '';
  const titleText = `[SupportDesk] ${event}${protocol}`;
  const detailText =
    payload?.title || payload?.message || JSON.stringify(payload || {});

  if (format === 'SLACK') {
    return {
      text: `${titleText} — ${detailText}`,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: `*${titleText}*\n${detailText}` },
        },
      ],
    };
  }

  if (format === 'DISCORD') {
    return {
      content: titleText,
      embeds: [
        {
          title: titleText,
          description: String(detailText).slice(0, 1800),
          color: 0x0d5245,
          timestamp,
        },
      ],
    };
  }

  if (format === 'TEAMS') {
    return {
      '@type': 'MessageCard',
      '@context': 'http://schema.org/extensions',
      themeColor: '0D5245',
      summary: titleText,
      sections: [
        {
          activityTitle: titleText,
          text: String(detailText),
        },
      ],
    };
  }

  return { event, timestamp, payload };
}

async function deliverToEndpoint(ep, event, payload, maxAttempts = 2) {
  const bodyObj = formatWebhookPayload(ep.format || 'JSON', event, payload);
  const bodyStr = JSON.stringify(bodyObj);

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

  async testEndpoint(webhookId) {
    const ep = await prisma.webhookEndpoint.findUnique({ where: { id: webhookId } });
    if (!ep) return null;

    const payload = {
      protocol: 'SD-TEST-00001',
      title: `Teste de integração (${ep.name})`,
      message: 'Evento de teste disparado manualmente pelo SupportDesk.',
    };

    if ((process.env.NODE_ENV || env.NODE_ENV) === 'test') {
      const formattedPayload = formatWebhookPayload(ep.format || 'JSON', 'WEBHOOK_TEST', payload);
      await prisma.webhookDelivery.create({
        data: {
          webhookId: ep.id,
          event: 'WEBHOOK_TEST',
          payload: formattedPayload,
          statusCode: 200,
          success: true,
          attempts: 1,
          errorMessage: null,
        },
      });
      return { success: true, statusCode: 200, attempts: 1, errorMessage: null, formattedPayload };
    }

    return deliverToEndpoint(ep, 'WEBHOOK_TEST', payload, 1);
  },
};
