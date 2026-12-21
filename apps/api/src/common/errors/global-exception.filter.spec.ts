import {
  ArgumentsHost,
  ForbiddenException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ErrorCode } from '@comuniva/shared';
import { AppException } from './app.exception';
import { GlobalExceptionFilter } from './global-exception.filter';

function createMockHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { method: 'GET', url: '/api/v1/test' };

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('GlobalExceptionFilter', () => {
  const filter = new GlobalExceptionFilter();

  it('formats AppException with its exact status, code, message, and details', () => {
    const { host, status, json } = createMockHost();
    const exception = new AppException(
      ErrorCode.VALIDATION_ERROR,
      'Dados inválidos.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      { fieldErrors: { name: ['Obrigatório'] } },
    );

    filter.catch(exception, host);

    expect(status).toHaveBeenCalledWith(422);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos.',
        details: { fieldErrors: { name: ['Obrigatório'] } },
      },
    });
  });

  it('maps NestJS HttpExceptions (401, 403, 404) to standard APIError codes', () => {
    const cases = [
      { exception: new UnauthorizedException('Token ausente'), status: 401, code: 'UNAUTHORIZED' },
      { exception: new ForbiddenException('Sem permissão'), status: 403, code: 'FORBIDDEN' },
      { exception: new NotFoundException('Não encontrado'), status: 404, code: 'NOT_FOUND' },
    ];

    for (const testCase of cases) {
      const { host, status, json } = createMockHost();
      filter.catch(testCase.exception, host);

      expect(status).toHaveBeenCalledWith(testCase.status);
      expect(json).toHaveBeenCalledWith({
        error: {
          code: testCase.code,
          message: testCase.exception.message,
        },
      });
    }
  });

  it('maps unexpected errors to 500 INTERNAL_ERROR without leaking internal message or stack', () => {
    const { host, status, json } = createMockHost();
    const internalError = new Error('SELECT password FROM secret_table failed');

    filter.catch(internalError, host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Erro interno do servidor.',
      },
    });
  });
});
