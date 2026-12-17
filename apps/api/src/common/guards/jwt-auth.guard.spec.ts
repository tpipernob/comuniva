import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChurchRole, ErrorCode } from '@comuniva/shared';
import { AppException } from '../errors/app.exception';
import type { AuthenticatedRequest } from '../types/authenticated-context';
import type {
  AuthTokenVerifier,
  IdentityContextResolver,
} from '../../modules/identity/ports/auth-token-verifier.port';
import { JwtAuthGuard } from './jwt-auth.guard';

function createHttpExecutionContext(headers: Record<string, string | undefined>): {
  context: ExecutionContext;
  request: AuthenticatedRequest;
} {
  const request = { headers } as unknown as AuthenticatedRequest;
  const context = {
    getHandler: () => jest.fn(),
    getClass: () => jest.fn(),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return { context, request };
}

describe('JwtAuthGuard', () => {
  let reflector: Reflector;
  let tokenVerifier: jest.Mocked<AuthTokenVerifier>;
  let contextResolver: jest.Mocked<IdentityContextResolver>;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    tokenVerifier = {
      verify: jest.fn(),
    };
    contextResolver = {
      resolveFromVerifiedToken: jest.fn(),
    };
    guard = new JwtAuthGuard(reflector, tokenVerifier, contextResolver);
  });

  it('allows @Public() routes without checking Authorization header', async () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(true);
    const { context } = createHttpExecutionContext({});

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(tokenVerifier.verify).not.toHaveBeenCalled();
  });

  it('rejects missing, non-Bearer, or empty Bearer Authorization headers with 401 UNAUTHORIZED', async () => {
    for (const authHeader of [undefined, '', 'Basic abc123', 'Bearer   ']) {
      const { context } = createHttpExecutionContext({ authorization: authHeader });

      await expect(guard.canActivate(context)).rejects.toMatchObject({
        code: ErrorCode.UNAUTHORIZED,
      });
    }
  });

  it('propagates 401 UNAUTHORIZED when token verification fails', async () => {
    tokenVerifier.verify.mockRejectedValue(
      new AppException(ErrorCode.UNAUTHORIZED, 'Token inválido.', HttpStatus.UNAUTHORIZED),
    );
    const { context } = createHttpExecutionContext({ authorization: 'Bearer invalid.jwt' });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });

  it('rejects unverified email with 403 EMAIL_NOT_VERIFIED before resolving DB context', async () => {
    tokenVerifier.verify.mockResolvedValue({
      subject: 'sub-1',
      email: 'member@gmail.com',
      emailVerified: false,
    });
    const { context } = createHttpExecutionContext({ authorization: 'Bearer valid.jwt' });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: ErrorCode.EMAIL_NOT_VERIFIED,
    });
    expect(contextResolver.resolveFromVerifiedToken).not.toHaveBeenCalled();
  });

  it('resolves DB-backed AuthenticatedContext and attaches it to request.user', async () => {
    const verified = {
      subject: 'sub-1',
      email: 'leader@gmail.com',
      emailVerified: true,
      name: 'Leader',
    };
    const resolvedContext = {
      userId: '550e8400-e29b-41d4-a716-446655440001',
      authUserId: 'sub-1',
      email: 'leader@gmail.com',
      churchId: '550e8400-e29b-41d4-a716-446655440000',
      role: ChurchRole.LEADER,
    };

    tokenVerifier.verify.mockResolvedValue(verified);
    contextResolver.resolveFromVerifiedToken.mockResolvedValue(resolvedContext);
    const { context, request } = createHttpExecutionContext({
      authorization: 'Bearer valid.jwt',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(contextResolver.resolveFromVerifiedToken).toHaveBeenCalledWith(verified);
    expect(request.user).toEqual(resolvedContext);
  });

  it('propagates 403 USER_INACTIVE thrown by IdentityContextResolver', async () => {
    tokenVerifier.verify.mockResolvedValue({
      subject: 'sub-2',
      email: 'inactive@gmail.com',
      emailVerified: true,
    });
    contextResolver.resolveFromVerifiedToken.mockRejectedValue(
      new AppException(ErrorCode.USER_INACTIVE, 'Usuário inativo.', HttpStatus.FORBIDDEN),
    );
    const { context } = createHttpExecutionContext({ authorization: 'Bearer valid.jwt' });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      code: ErrorCode.USER_INACTIVE,
    });
  });

  it('fails closed with 500 INTERNAL_ERROR when IdentityContextResolver is missing', async () => {
    const guardWithoutResolver = new JwtAuthGuard(reflector, tokenVerifier, undefined);
    tokenVerifier.verify.mockResolvedValue({
      subject: 'sub-1',
      email: 'user@gmail.com',
      emailVerified: true,
    });
    const { context } = createHttpExecutionContext({ authorization: 'Bearer valid.jwt' });

    await expect(guardWithoutResolver.canActivate(context)).rejects.toMatchObject({
      code: ErrorCode.INTERNAL_ERROR,
    });
  });
});
