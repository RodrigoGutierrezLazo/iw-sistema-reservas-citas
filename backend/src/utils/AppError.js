export class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }

  static badRequest(message, details = null, code = 'BAD_REQUEST') {
    return new AppError(400, message, code, details);
  }

  static unauthorized(message = 'Autenticación requerida', code = 'UNAUTHORIZED') {
    return new AppError(401, message, code);
  }

  static forbidden(message = 'No cuentas con permisos para realizar esta acción', code = 'FORBIDDEN') {
    return new AppError(403, message, code);
  }

  static notFound(message = 'Recurso no encontrado', code = 'NOT_FOUND') {
    return new AppError(404, message, code);
  }

  static conflict(message, code = 'CONFLICT', details = null) {
    return new AppError(409, message, code, details);
  }

  static unprocessable(message, details = null, code = 'VALIDATION_ERROR') {
    return new AppError(422, message, code, details);
  }
}
