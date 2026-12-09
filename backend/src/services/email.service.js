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

/**
 * Transactional email service (MVP: password reset via SMTP or dev-log fallback).
 */
export const emailService = {
  /**
   * Send a password reset email via SMTP when configured, or log a dev preview otherwise.
   * @param {{ to: string, name?: string, resetUrl: string }} params
   * @returns {Promise<{ delivered: true, mode: 'dev-log', previewUrl: string } | { delivered: true, mode: 'smtp', messageId: string }>}
   */
  async sendPasswordReset({ to, name, resetUrl }) {
    const smtp = getSmtpConfig();

    if (!smtp.host) {
      if ((process.env.NODE_ENV || env.NODE_ENV) !== 'test') {
        console.info(`[email:dev-log] Password reset for ${to}: ${resetUrl}`);
      }
      return {
        delivered: true,
        mode: 'dev-log',
        previewUrl: resetUrl,
      };
    }

    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      ...(smtp.user && smtp.pass
        ? { auth: { user: smtp.user, pass: smtp.pass } }
        : {}),
    });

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
  },
};

export default emailService;
