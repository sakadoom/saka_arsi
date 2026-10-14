import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { validationError, zodIssues } from './error.js';

function parseOrThrow<T extends ZodTypeAny>(schema: T, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw validationError('Data yang dikirim tidak valid.', { issues: zodIssues(result.error) });
  }
  return result.data as T['_output'];
}

/** Memvalidasi dan mengganti `req.body` dengan hasil parsing zod. */
export function validateBody<T extends ZodTypeAny>(schema: T): RequestHandler {
  return (req, _res, next) => {
    try {
      req.body = parseOrThrow(schema, req.body);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Memvalidasi query string; hasilnya dipasang di `res.locals.query`. */
export function validateQuery<T extends ZodTypeAny>(schema: T): RequestHandler {
  return (req, res, next) => {
    try {
      res.locals.query = parseOrThrow(schema, req.query);
      next();
    } catch (error) {
      next(error);
    }
  };
}
