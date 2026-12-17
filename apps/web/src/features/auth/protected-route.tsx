import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './auth-context';
import { AuthBlockedCard, AuthErrorCard, AuthLoadingScreen } from './auth-status-views';

export interface ProtectedRouteProps {
  children?: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (status === 'unauthenticated') {
    const from = `${location.pathname}${location.search}`;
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
