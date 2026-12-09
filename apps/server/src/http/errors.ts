import { type ApiErrorBody, type ErrorCode, IMAGE_CONTENT_TYPES } from '@discordia/shared';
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

const MIB = 1024 * 1024;

function isBodyParserError(err: unknown): err is Error & { type: string; limit?: number } {
  return err instanceof Error && 'type' in err && typeof err.type === 'string';
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
    return;
  }
  // Corpo acima do limite do body-parser.
  if (isBodyParserError(err) && err.type === 'entity.too.large') {
    // JSON grande demais: o limite (100 kb) não cabe numa mensagem em MB.
    if (!req.is([...IMAGE_CONTENT_TYPES])) {
      res.status(413).json(body('VALIDATION', 'Requisição grande demais'));
      return;
    }
    const mb = typeof err.limit === 'number' ? Math.round(err.limit / MIB) : 2;
    res.status(413).json(body('VALIDATION', `Arquivo grande demais (máximo de ${mb} MB)`));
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
