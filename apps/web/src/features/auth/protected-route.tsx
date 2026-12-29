import { useEffect, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './auth-context';
import { savePostAuthRedirect } from './auth-helpers';
import { AuthBlockedCard, AuthErrorCard, AuthLoadingScreen } from './auth-status-views';

export interface ProtectedRouteProps {
  children?: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { status } = useAuth();
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;

  useEffect(() => {
    if (status === 'unauthenticated') {
      savePostAuthRedirect(from);
    }
  }, [status, from]);

  if (status === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from }} replace />;
  }

  if (status === 'blocked') {
    return <AuthBlockedCard />;
  }

  if (status === 'error') {
    return <AuthErrorCard />;
  }

  return children ? <>{children}</> : <Outlet />;
}
