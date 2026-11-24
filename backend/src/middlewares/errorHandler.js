import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

export function notFoundHandler(_req, _res, next) {
  next(AppError.notFound('Ruta de API no encontrada', 'ROUTE_NOT_FOUND'));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    const body = {
      status: 'error',
      code: err.code,
      message: err.message,
    };
    if (err.details) {
      body.details = err.details;
    }
    return res.status(err.statusCode).json(body);
  }

  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({
      status: 'error',
      code: 'INVALID_JSON',
      message: 'El cuerpo JSON de la petición es inválido',
    });
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return res.status(422).json({
      status: 'error',
      code: 'VALIDATION_ERROR',
      message: 'Error de validación en los datos enviados',
      details,
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      status: 'error',
      code: 'DUPLICATE_KEY',
      message: 'Ya existe un registro con ese identificador o correo en la organización',
    });
  }

  if (env.nodeEnv !== 'production' && env.nodeEnv !== 'test') {
    console.error('[UnhandledError]', err?.name, err?.message);
  }

  return res.status(500).json({
    status: 'error',
    code: 'INTERNAL_ERROR',
    message: 'Error interno del servidor. Intenta nuevamente más tarde.',
  });
}
