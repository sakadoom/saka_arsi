import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { unauthorized } from './error.js';
import type { AuthUserPayload } from 'shared';

export interface TokenPayload extends AuthUserPayload {
  sub: string;
}

export function signToken(user: AuthUserPayload): string {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as TokenPayload;
    if (!payload?.sub) return null;
    return payload;
  } catch {
    return null;
  }
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

/** Memerlukan header `Authorization: Bearer <token>` yang valid. */
export const authenticate: RequestHandler = (req, res, next) => {
  const token = readBearerToken(req);
  if (!token) {
    next(unauthorized('Header Authorization dengan Bearer token wajib dikirim.'));
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    next(unauthorized('Sesi tidak valid atau sudah kedaluwarsa. Silakan masuk lagi.'));
    return;
  }
  res.locals.userId = payload.sub;
  res.locals.userEmail = payload.email;
  res.locals.userName = payload.name;
  next();
};

export function currentUserId(res: Response): string {
  const userId = res.locals.userId as string | undefined;
  if (!userId) {
    throw unauthorized();
  }
  return userId;
}

export type { NextFunction };
