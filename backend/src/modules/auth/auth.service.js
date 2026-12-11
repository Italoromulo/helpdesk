import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { auditService } from '../../services/audit.service.js';
import { emailService } from '../../services/email.service.js';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  verifyTotpCode,
} from './totp.js';

const BCRYPT_SALT_ROUNDS = 10;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function sanitizeUser(user) {
  const sanitized = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
    active: user.active,
    totpEnabled: Boolean(user.totpEnabled),
    isAvailable: user.isAvailable !== false,
    unavailableUntil: user.unavailableUntil || null,
    onCallShift: user.onCallShift || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };

  if (user.department !== undefined) {
    sanitized.department = user.department;
  }

  return sanitized;
}

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
}

function getRefreshTokenExpiresAt() {
  return new Date(Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000);
}

export const authService = {
  /**
   * Public self-registration. Always assigns EMPLOYEE role regardless of request payload.
   */
  async register({ name, email, password, departmentId }, meta = {}) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('Email already in use', 409, 'EMAIL_IN_USE');
    }

    if (departmentId) {
      const department = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!department || !department.active) {
        throw new AppError('Department not found or inactive', 400, 'INVALID_DEPARTMENT');
      }
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: 'EMPLOYEE',
          departmentId: departmentId ?? null,
        },
        include: {
          department: { select: { id: true, name: true } },
        },
      });

      await auditService.log(
        {
          actorId: created.id,
          action: 'AUTH_REGISTER',
          entityType: 'User',
          entityId: created.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return created;
    });

    return { user: sanitizeUser(user) };
  },

  /**
   * Authenticate with email and password, issuing a JWT access token and rotating refresh token.
   */
  async login({ email, password }, meta = {}) {
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        department: { select: { id: true, name: true } },
      },
    });

    if (!user) {
      await auditService.log({
        actorId: null,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        details: { email, reason: 'USER_NOT_FOUND' },
      });
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      await auditService.log({
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        details: { email, reason: 'INVALID_PASSWORD' },
      });
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.active) {
      await auditService.log({
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        details: { email, reason: 'ACCOUNT_INACTIVE' },
      });
      throw new AppError('User account is inactive', 403, 'ACCOUNT_INACTIVE');
    }

    if (user.totpEnabled && user.totpSecret) {
      const mfaToken = jwt.sign(
        { purpose: '2fa_challenge' },
        env.JWT_ACCESS_SECRET,
        { subject: user.id, expiresIn: '5m' }
      );
      return { mfaRequired: true, mfaToken };
    }

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const accessToken = signAccessToken(user);

    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          tokenHash: hashToken(rawRefreshToken),
          userId: user.id,
          expiresAt: getRefreshTokenExpiresAt(),
        },
      });

      await auditService.log(
        {
          actorId: user.id,
          action: 'AUTH_LOGIN_SUCCESS',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: sanitizeUser(user),
    };
  },

  /**
   * Rotate an HttpOnly refresh token. Detects reuse of revoked tokens and revokes all user sessions.
   */
  async refresh(rawRefreshToken, meta = {}) {
    if (!rawRefreshToken) {
      throw new AppError('Refresh token is required', 401, 'REFRESH_TOKEN_MISSING');
    }

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
      include: {
        user: {
          include: {
            department: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!stored) {
      throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
    }

    if (stored.revokedAt !== null) {
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: now },
        });

        await auditService.log(
          {
            actorId: stored.userId,
            action: 'AUTH_REFRESH_REUSE_DETECTED',
            entityType: 'RefreshToken',
            entityId: stored.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            details: { userId: stored.userId },
          },
          tx
        );
      });

      throw new AppError('Refresh token reuse detected', 401, 'REFRESH_TOKEN_REUSED');
    }

    if (stored.expiresAt <= new Date()) {
      await prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });
      throw new AppError('Refresh token expired', 401, 'REFRESH_TOKEN_EXPIRED');
    }

    if (!stored.user.active) {
      await prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });
      throw new AppError('User account is inactive', 403, 'ACCOUNT_INACTIVE');
    }

    const newRawRefreshToken = crypto.randomBytes(48).toString('hex');
    const accessToken = signAccessToken(stored.user);
    const now = new Date();

    const rotated = await prisma.$transaction(async (tx) => {
      const consumed = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: now },
      });

      if (consumed.count === 0) {
        await tx.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: now },
        });

        await auditService.log(
          {
            actorId: stored.userId,
            action: 'AUTH_REFRESH_REUSE_DETECTED',
            entityType: 'RefreshToken',
            entityId: stored.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            details: { userId: stored.userId },
          },
          tx
        );

        return false;
      }

      await tx.refreshToken.create({
        data: {
          tokenHash: hashToken(newRawRefreshToken),
          userId: stored.userId,
          expiresAt: getRefreshTokenExpiresAt(),
        },
      });

      return true;
    });

    if (!rotated) {
      throw new AppError('Refresh token reuse detected', 401, 'REFRESH_TOKEN_REUSED');
    }

    return {
      accessToken,
      refreshToken: newRawRefreshToken,
      user: sanitizeUser(stored.user),
    };
  },

  /**
   * Revoke the current refresh token if present and log AUTH_LOGOUT.
   */
  async logout(rawRefreshToken, meta = {}) {
    if (!rawRefreshToken) {
      return { message: 'Logged out successfully' };
    }

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });

    if (stored && stored.revokedAt === null) {
      await prisma.$transaction(async (tx) => {
        await tx.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        });

        await auditService.log(
          {
            actorId: stored.userId,
            action: 'AUTH_LOGOUT',
            entityType: 'RefreshToken',
            entityId: stored.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
          tx
        );
      });
    }

    return { message: 'Logged out successfully' };
  },

  /**
   * Create a 1h SHA-256 hashed PasswordResetToken and send reset email if the user exists.
   * Always returns a generic success message to prevent email enumeration.
   */
  async forgotPassword({ email }, meta = {}) {
    const user = await prisma.user.findUnique({ where: { email } });

    if (user && user.active) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(
        Date.now() + env.PASSWORD_RESET_EXPIRES_MINUTES * 60 * 1000
      );

      await prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.create({
          data: {
            tokenHash: hashToken(rawToken),
            userId: user.id,
            expiresAt,
          },
        });

        await auditService.log(
          {
            actorId: user.id,
            action: 'AUTH_PASSWORD_RESET_REQUESTED',
            entityType: 'User',
            entityId: user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
          tx
        );
      });

      const baseUrl = env.FRONTEND_URL.replace(/\/$/, '');
      const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;
      await emailService.sendPasswordReset({
        to: user.email,
        name: user.name,
        resetUrl,
      });
    }

    return {
      message: 'If the email exists, a password reset link has been sent',
    };
  },

  /**
   * Validate a password reset token, update passwordHash, mark token used, and revoke all refresh tokens.
   */
  async resetPassword({ token, password }, meta = {}) {
    const stored = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });

    if (!stored || stored.usedAt !== null || stored.expiresAt <= new Date()) {
      throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
    }

    if (!stored.user.active) {
      throw new AppError('User account is inactive', 403, 'ACCOUNT_INACTIVE');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: stored.userId },
        data: { passwordHash },
      });

      await tx.passwordResetToken.update({
        where: { id: stored.id },
        data: { usedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await auditService.log(
        {
          actorId: stored.userId,
          action: 'AUTH_PASSWORD_RESET_COMPLETED',
          entityType: 'User',
          entityId: stored.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );
    });

    return { message: 'Password has been reset successfully' };
  },

  /**
   * Fetch the authenticated user profile including department info.
   */
  async getMe(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        department: { select: { id: true, name: true } },
      },
    });

    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    return { user: sanitizeUser(user) };
  },

  async verifyLogin2fa({ mfaToken, code }, meta = {}) {
    let payload;
    try {
      payload = jwt.verify(mfaToken, env.JWT_ACCESS_SECRET);
    } catch {
      throw new AppError('Sessão 2FA expirada ou inválida.', 401, 'INVALID_MFA_TOKEN');
    }

    if (payload.purpose !== '2fa_challenge') {
      throw new AppError('Token MFA inválido.', 401, 'INVALID_MFA_TOKEN');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { department: { select: { id: true, name: true } } },
    });

    if (!user || !user.active || !user.totpEnabled || !user.totpSecret) {
      throw new AppError('Autenticação 2FA não disponível.', 401, 'INVALID_MFA_TOKEN');
    }

    if (!verifyTotpCode(user.totpSecret, code)) {
      throw new AppError('Código 2FA inválido.', 401, 'INVALID_2FA_CODE');
    }

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const accessToken = signAccessToken(user);

    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          tokenHash: hashToken(rawRefreshToken),
          userId: user.id,
          expiresAt: getRefreshTokenExpiresAt(),
        },
      });
      await auditService.log(
        {
          actorId: user.id,
          action: 'AUTH_LOGIN_SUCCESS',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          details: { mfa: true },
        },
        tx
      );
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: sanitizeUser(user),
    };
  },

  async setup2fa(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    const secret = generateBase32Secret();
    await prisma.user.update({
      where: { id: userId },
      data: { totpSecret: secret, totpEnabled: false },
    });

    return {
      secret,
      otpauthUrl: buildOtpAuthUri({ accountName: user.email, secret }),
    };
  },

  async enable2fa(userId, code, meta = {}) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, totpSecret: true },
    });
    if (!user?.totpSecret) {
      throw new AppError('Configure o 2FA antes de verificar.', 400, 'MFA_NOT_CONFIGURED');
    }
    if (!verifyTotpCode(user.totpSecret, code)) {
      throw new AppError('Código 2FA inválido.', 400, 'INVALID_2FA_CODE');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { totpEnabled: true },
      });
      await auditService.log(
        {
          actorId: userId,
          action: 'AUTH_2FA_ENABLED',
          entityType: 'User',
          entityId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );
    });

    return { totpEnabled: true };
  },

  async disable2fa(userId, code, meta = {}) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, totpEnabled: true, totpSecret: true },
    });
    if (!user?.totpEnabled || !user?.totpSecret) {
      throw new AppError('2FA não está ativo nesta conta.', 400, 'MFA_NOT_ENABLED');
    }
    if (!verifyTotpCode(user.totpSecret, code)) {
      throw new AppError('Código 2FA inválido.', 400, 'INVALID_2FA_CODE');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { totpEnabled: false, totpSecret: null },
      });
      await auditService.log(
        {
          actorId: userId,
          action: 'AUTH_2FA_DISABLED',
          entityType: 'User',
          entityId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );
    });

    return { totpEnabled: false };
  },
};

export default authService;
