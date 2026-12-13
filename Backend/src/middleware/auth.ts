import type { Request, RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';
import type { AuthService, AuthUser } from '../services/auth.service.js';

export const SESSION_COOKIE = 'session';

/** `Cookie` başlığından oturum çerezini okur (çerez ayrıştırıcı paketi gerekmez). */
export function readSessionCookie(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return undefined;
}

async function signedInUser(auth: AuthService, req: Request): Promise<AuthUser> {
  const user = await auth.authenticate(readSessionCookie(req));
  if (!user) throw AppError.unauthorized();
  return user;
}

/** Ücretli uçların önüne konur: giriş yapmış herkes (kullanıcı ya da yönetici) geçer. Kullanıcı `res.locals.user` içindedir. */
export function requireLogin(auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    res.locals.user = await signedInUser(auth, req);
    next();
  };
}

/** Yönetici uçlarının önüne konur. Geçerse kullanıcı `res.locals.user` içindedir. */
export function requireAdmin(auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    const user = await signedInUser(auth, req);
    if (user.role !== 'admin') throw AppError.forbidden();
    res.locals.user = user;
    next();
  };
}
