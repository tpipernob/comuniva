import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ChurchRole, ErrorCode } from '@comuniva/shared';
import type { AuthenticatedContext, AuthenticatedRequest } from '../types/authenticated-context';
import { RolesGuard } from './roles.guard';

function createRolesContext(user?: AuthenticatedContext): ExecutionContext {
  const request = { user } as AuthenticatedRequest;
  return {
    getHandler: () => jest.fn(),
    getClass: () => jest.fn(),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;
    guard = new RolesGuard(reflector);
  });

  it('allows access when no @Roles metadata is set', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(undefined);
    const context = createRolesContext(undefined);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows access when user role matches one of the required roles', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue([
      ChurchRole.ADMIN,
      ChurchRole.LEADER,
    ]);

    const leaderContext = createRolesContext({
      userId: 'u1',
      authUserId: 'sub1',
      email: 'leader@gmail.com',
      churchId: 'c1',
      role: ChurchRole.LEADER,
    });

    expect(guard.canActivate(leaderContext)).toBe(true);
  });

  it('rejects MEMBER with 403 FORBIDDEN when ADMIN or LEADER is required', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue([
      ChurchRole.ADMIN,
      ChurchRole.LEADER,
    ]);

    const memberContext = createRolesContext({
      userId: 'u2',
      authUserId: 'sub2',
      email: 'member@gmail.com',
      churchId: 'c1',
      role: ChurchRole.MEMBER,
    });

    expect(() => guard.canActivate(memberContext)).toThrow();
    try {
      guard.canActivate(memberContext);
    } catch (error) {
      expect(error).toMatchObject({ code: ErrorCode.FORBIDDEN });
    }
  });

  it('rejects with 401 UNAUTHORIZED when @Roles is set but request.user is missing', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue([ChurchRole.MEMBER]);
    const context = createRolesContext(undefined);

    try {
      guard.canActivate(context);
      fail('Expected RolesGuard to throw');
    } catch (error) {
      expect(error).toMatchObject({ code: ErrorCode.UNAUTHORIZED });
    }
  });
});
