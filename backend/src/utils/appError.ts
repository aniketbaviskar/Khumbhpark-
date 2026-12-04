export interface FieldError {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly errors?: FieldError[];
  public readonly isOperational = true;

  constructor(status: number, message: string, code: string, errors?: FieldError[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static badRequest(message = 'Bad request', code = 'BAD_REQUEST'): AppError {
    return new AppError(400, message, code);
  }

  static unauthorized(message = 'Authentication required.', code = 'UNAUTHORIZED'): AppError {
    return new AppError(401, message, code);
  }

  static forbidden(message = 'Access forbidden.', code = 'FORBIDDEN'): AppError {
    return new AppError(403, message, code);
  }

  static notFound(message = 'Resource not found.', code = 'NOT_FOUND'): AppError {
    return new AppError(404, message, code);
  }

  static conflict(message = 'Conflict.', code = 'CONFLICT'): AppError {
    return new AppError(409, message, code);
  }

  static validation(message = 'Validation failed.', errors?: FieldError[]): AppError {
    return new AppError(422, message, 'VALIDATION_ERROR', errors);
  }

  static rateLimited(message = 'Too many requests.'): AppError {
    return new AppError(429, message, 'RATE_LIMITED');
  }

  static serviceUnavailable(message = 'Database temporarily unavailable.'): AppError {
    return new AppError(503, message, 'SERVICE_UNAVAILABLE');
  }
}
