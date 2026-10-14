import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { CalendarError, SchedulerError } from 'shared';

export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(code: string, message: string, details?: unknown): HttpError {
  return new HttpError(400, code, message, details);
}

export function unauthorized(message = 'Anda harus masuk terlebih dahulu.'): HttpError {
  return new HttpError(401, 'UNAUTHORIZED', message);
}

export function forbidden(message = 'Anda tidak punya akses ke data ini.'): HttpError {
  return new HttpError(403, 'FORBIDDEN', message);
}

export function notFound(message = 'Data tidak ditemukan.'): HttpError {
  return new HttpError(404, 'NOT_FOUND', message);
}

export function conflict(code: string, message: string, details?: unknown): HttpError {
  return new HttpError(409, code, message, details);
}

export function validationError(message: string, details?: unknown): HttpError {
  return new HttpError(422, 'VALIDATION_ERROR', message, details);
}

/** Membungkus handler async supaya error diteruskan ke middleware error Express. */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

export function zodIssues(error: ZodError): { path: string; message: string }[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || '_',
    message: issue.message,
  }));
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Rute tidak ditemukan: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details ?? {} },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Data yang dikirim tidak valid.',
        details: { issues: zodIssues(error) },
      },
    });
    return;
  }

  if (error instanceof CalendarError || error instanceof SchedulerError) {
    const code = error instanceof SchedulerError ? error.code : 'INVALID_CALENDAR';
    res.status(422).json({
      error: { code, message: error.message, details: {} },
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'DUPLICATE_DATA',
          message: 'Data dengan nilai unik tersebut sudah ada.',
          details: { target: error.meta?.target ?? [] },
        },
      });
      return;
    }
    if (error.code === 'P2003' || error.code === 'P2014') {
      res.status(409).json({
        error: {
          code: 'RELATION_CONSTRAINT',
          message: 'Operasi tidak bisa dilakukan karena masih ada data terkait.',
          details: {},
        },
      });
      return;
    }
    if (error.code === 'P2025') {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Data tidak ditemukan.', details: {} },
      });
      return;
    }
  }

  console.error('[server] error tak terduga:', error);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Terjadi kesalahan pada server. Coba lagi beberapa saat lagi.',
      details: {},
    },
  });
}
