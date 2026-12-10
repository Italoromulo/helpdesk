import { env } from '../../config/env.js';
import { authService } from './auth.service.js';

const REFRESH_COOKIE_NAME = 'refreshToken';

function getRequestMeta(req) {
  return {
    ipAddress: req.ip || null,
    userAgent: req.get('user-agent') || null,
  };
}

function getBaseCookieOptions() {
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    path: '/api/auth',
  };
}

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...getBaseCookieOptions(),
    maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, getBaseCookieOptions());
}

export const authController = {
  async register(req, res, next) {
    try {
      const result = await authService.register(req.body, getRequestMeta(req));
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async login(req, res, next) {
    try {
      const result = await authService.login(req.body, getRequestMeta(req));
      if (result.mfaRequired) {
        return res.status(200).json({
          mfaRequired: true,
          mfaToken: result.mfaToken,
        });
      }
      setRefreshCookie(res, result.refreshToken);
      return res.status(200).json({
        accessToken: result.accessToken,
        user: result.user,
      });
    } catch (err) {
      return next(err);
    }
  },

  async verifyLogin2fa(req, res, next) {
    try {
      const { accessToken, refreshToken, user } = await authService.verifyLogin2fa(
        req.body,
        getRequestMeta(req)
      );
      setRefreshCookie(res, refreshToken);
      return res.status(200).json({ accessToken, user });
    } catch (err) {
      return next(err);
    }
  },

  async refresh(req, res, next) {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const { accessToken, refreshToken, user } = await authService.refresh(
        rawToken,
        getRequestMeta(req)
      );
      setRefreshCookie(res, refreshToken);
      return res.status(200).json({ accessToken, user });
    } catch (err) {
      clearRefreshCookie(res);
      return next(err);
    }
  },

  async logout(req, res, next) {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const result = await authService.logout(rawToken, getRequestMeta(req));
      clearRefreshCookie(res);
      return res.status(200).json(result);
    } catch (err) {
      clearRefreshCookie(res);
      return next(err);
    }
  },

  async forgotPassword(req, res, next) {
    try {
      const result = await authService.forgotPassword(req.body, getRequestMeta(req));
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async resetPassword(req, res, next) {
    try {
      const result = await authService.resetPassword(req.body, getRequestMeta(req));
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async me(req, res, next) {
    try {
      const result = await authService.getMe(req.user.id);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async setup2fa(req, res, next) {
    try {
      const result = await authService.setup2fa(req.user.id);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async enable2fa(req, res, next) {
    try {
      const result = await authService.enable2fa(
        req.user.id,
        req.body.code,
        getRequestMeta(req)
      );
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },

  async disable2fa(req, res, next) {
    try {
      const result = await authService.disable2fa(
        req.user.id,
        req.body.code,
        getRequestMeta(req)
      );
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  },
};

export default authController;
