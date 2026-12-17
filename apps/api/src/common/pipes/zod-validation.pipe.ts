import { HttpStatus, Injectable, PipeTransform } from '@nestjs/common';
import { ErrorCode } from '@comuniva/shared';
import type { ZodType } from 'zod';
import { AppException } from '../errors/app.exception';

@Injectable()
export class ZodValidationPipe<TOutput> implements PipeTransform<unknown, TOutput> {
  constructor(private readonly schema: ZodType<TOutput>) {}

  transform(value: unknown): TOutput {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Dados de entrada inválidos.',
        HttpStatus.UNPROCESSABLE_ENTITY,
        result.error.flatten(),
      );
    }
    return result.data;
  }
}
