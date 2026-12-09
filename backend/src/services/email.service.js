import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig() {
  const host =
    process.env.SMTP_HOST !== undefined ? process.env.SMTP_HOST.trim() : env.SMTP_HOST || '';
  const portRaw = process.env.SMTP_PORT ?? env.SMTP_PORT;
  const port = Number(portRaw) || 587;
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : Boolean(env.SMTP_SECURE);
  const user =
    process.env.SMTP_USER !== undefined ? process.env.SMTP_USER.trim() : env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS !== undefined ? process.env.SMTP_PASS : env.SMTP_PASS || '';
  const from =
    process.env.SMTP_FROM !== undefined && process.env.SMTP_FROM.trim() !== ''
      ? process.env.SMTP_FROM.trim()
      : env.SMTP_FROM;

  return { host, port, secure, user, pass, from };
}

async function sendMail({ to, subject, text, html, devPreview }) {
  const smtp = getSmtpConfig();

  if (!smtp.host) {
    if ((process.env.NODE_ENV || env.NODE_ENV) !== 'test') {
      console.info(`[email:dev-log] To ${to} | ${subject}: ${devPreview || text}`);
    }
    return {
      delivered: true,
      mode: 'dev-log',
      previewUrl: devPreview || null,
    };
  }

  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    ...(smtp.user && smtp.pass ? { auth: { user: smtp.user, pass: smtp.pass } } : {}),
  });

  const info = await transport.sendMail({
    from: smtp.from,
    to,
    subject,
    text,
    html,
  });

  return {
    delivered: true,
    mode: 'smtp',
    messageId: info.messageId,
  };
}

/**
 * Transactional email service (SMTP when configured or dev-log fallback).
 */
export const emailService = {
  async sendPasswordReset({ to, name, resetUrl }) {
    const recipientName = name?.trim() || 'User';
    const subject = 'SupportDesk - Password Reset';
    const text = [
      `Hello ${recipientName},`,
      '',
      'We received a request to reset your SupportDesk password.',
      `Use the link below to choose a new password: ${resetUrl}`,
      '',
      'If you did not request this, you can safely ignore this email.',
    ].join('\n');

    const safeName = escapeHtml(recipientName);
    const safeUrl = escapeHtml(resetUrl);
    const html = `<p>Hello ${safeName},</p><p>We received a request to reset your SupportDesk password.</p><p><a href="${safeUrl}">Reset your password</a></p><p>If you did not request this, you can safely ignore this email.</p>`;

    return sendMail({ to, subject, text, html, devPreview: resetUrl });
  },

  async sendNotificationEmail({ to, name, title, message, ticketUrl }) {
    const recipientName = name?.trim() || 'Colaborador';
    const subject = `SupportDesk — ${title}`;
    const text = [
      `Olá ${recipientName},`,
      '',
      title,
      message,
      ticketUrl ? `Acesse o chamado: ${ticketUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const safeName = escapeHtml(recipientName);
    const safeTitle = escapeHtml(title);
    const safeMessage = escapeHtml(message);
    const safeUrl = ticketUrl ? escapeHtml(ticketUrl) : '';
    const linkHtml = safeUrl
      ? `<p><a href="${safeUrl}">Abrir chamado no SupportDesk</a></p>`
      : '';
    const html = `<p>Olá ${safeName},</p><p><strong>${safeTitle}</strong></p><p>${safeMessage}</p>${linkHtml}`;

    return sendMail({ to, subject, text, html, devPreview: ticketUrl || title });
  },
};

export default emailService;
