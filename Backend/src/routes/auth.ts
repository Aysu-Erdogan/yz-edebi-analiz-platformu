import { Router, type Request } from 'express';
import { AppError } from '../lib/errors.js';
import { sendOk } from '../lib/http.js';
import { SESSION_COOKIE, readSessionCookie } from '../middleware/auth.js';
import { createLoginLimiter } from '../middleware/rate-limit.js';
import type { AuthService } from '../services/auth.service.js';

// Çerez yalnızca API'ye gider. Secure, TLS arkasında (TRUST_PROXY ve X-Forwarded-Proto ile) otomatik eklenir.
const cookieOptions = (req: Request) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: req.secure,
  path: '/api',
});

/** Yönetici girişi: oturum, imzalı httpOnly çerezde tutulur (ADR 0013). */
export function createAuthRouter(auth: AuthService): Router {
  const router = Router();

  router.use('/auth', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/auth/login', createLoginLimiter(), async (req, res) => {
    const { user, token, maxAgeSec } = await auth.login(req.body);
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: maxAgeSec * 1000 });
    sendOk(res, user);
  });

  router.post('/auth/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
    sendOk(res, {});
  });

  router.get('/auth/me', async (req, res) => {
    const user = await auth.authenticate(readSessionCookie(req));
    if (!user) throw AppError.unauthorized();
    sendOk(res, user);
  });

  return router;
}
