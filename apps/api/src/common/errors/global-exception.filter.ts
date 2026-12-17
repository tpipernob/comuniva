import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { APIError, ErrorCode } from '@comuniva/shared';
import type { Request, Response } from 'express';
import { AppException } from './app.exception';

const STATUS_TO_ERROR_CODE: Record<number, ErrorCode> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ErrorCode.VALIDATION_ERROR,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.SERVICE_UNAVAILABLE,
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (exception instanceof AppException) {
      const payload: APIError = {
        error: {
          code: exception.code,
          message: exception.message,
          ...(exception.details !== undefined ? { details: exception.details } : {}),
        },
      };
      response.status(exception.getStatus()).json(payload);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const message = this.extractHttpExceptionMessage(rawResponse, exception.message);
      const code = STATUS_TO_ERROR_CODE[status] ?? ErrorCode.INTERNAL_ERROR;

      const payload: APIError = {
        error: {
          code,
          message,
        },
      };
      response.status(status).json(payload);
      return;
    }

    this.logger.error(
      `Unhandled error on ${request.method} ${request.url}`,
      exception instanceof Error ? exception.stack : String(exception),
    );

    const payload: APIError = {
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: 'Erro interno do servidor.',
      },
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(payload);
  }

  private extractHttpExceptionMessage(rawResponse: string | object, fallback: string): string {
    if (typeof rawResponse === 'string') {
      return rawResponse;
    }

    if ('message' in rawResponse) {
      const msg = (rawResponse as { message?: unknown }).message;
      if (typeof msg === 'string') {
        return msg;
      }
      if (Array.isArray(msg) && msg.length > 0) {
        return msg.map(String).join('; ');
      }
    }

    return fallback;
  }
}
