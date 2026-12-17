import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@comuniva/shared';
import { z } from 'zod';
import { AppException } from '../errors/app.exception';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const SampleSchema = z.object({
    name: z.string().trim().min(2),
    age: z.number().int().positive(),
  });

  it('returns parsed and transformed output for valid input', () => {
    const pipe = new ZodValidationPipe(SampleSchema);
    const result = pipe.transform({ name: '  Maria  ', age: 25 });

    expect(result).toEqual({ name: 'Maria', age: 25 });
  });

  it('throws AppException with 422 VALIDATION_ERROR and details on invalid input', () => {
    const pipe = new ZodValidationPipe(SampleSchema);

    try {
      pipe.transform({ name: 'A', age: -1 });
      fail('Expected ZodValidationPipe to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      const appError = error as AppException;
      expect(appError.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
      expect(appError.code).toBe(ErrorCode.VALIDATION_ERROR);
      expect(appError.details).toBeDefined();
    }
  });
});
