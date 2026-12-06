import type { ApiErrorBody, ErrorCode } from '@discordia/shared';
import type { ErrorRequestHandler } from 'express';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

function body(code: ErrorCode, message: string, details?: unknown): ApiErrorBody {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
    return;
  }
  // JSON malformado no corpo da requisição (body-parser).
  if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    res.status(400).json(body('VALIDATION', 'JSON inválido'));
    return;
  }
  console.error(err);
  res.status(500).json(body('INTERNAL', 'Erro interno do servidor'));
};
