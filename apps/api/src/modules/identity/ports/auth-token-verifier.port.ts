import type { AuthenticatedContext } from '../../../common/types/authenticated-context';

export const AUTH_TOKEN_VERIFIER = Symbol('AUTH_TOKEN_VERIFIER');

export interface VerifiedAuthToken {
  subject: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  avatarUrl?: string;
}

export interface AuthTokenVerifier {
  verify(rawToken: string): Promise<VerifiedAuthToken>;
}

export const IDENTITY_CONTEXT_RESOLVER = Symbol('IDENTITY_CONTEXT_RESOLVER');

export interface IdentityContextResolver {
  resolveFromVerifiedToken(token: VerifiedAuthToken): Promise<AuthenticatedContext>;
}
