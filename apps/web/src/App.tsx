import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/features/auth/auth-context';
import { ProtectedRoute } from '@/features/auth/protected-route';

const AuthCallbackPage = lazy(() =>
  import('@/features/auth/auth-callback-page').then((m) => ({ default: m.AuthCallbackPage })),
);
const LoginPage = lazy(() =>
  import('@/features/auth/login-page').then((m) => ({ default: m.LoginPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('@/features/legal/privacy-policy-page').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const HomePage = lazy(() =>
  import('@/features/home/home-page').then((m) => ({ default: m.HomePage })),
);
const PeoplePage = lazy(() =>
  import('@/features/people/people-page').then((m) => ({ default: m.PeoplePage })),
);
const MyProfilePage = lazy(() =>
  import('@/features/people/my-profile-page').then((m) => ({ default: m.MyProfilePage })),
);
const WorshipTeamPage = lazy(() =>
  import('@/features/worship-team/worship-team-page').then((m) => ({ default: m.WorshipTeamPage })),
);
const WorshipSchedulingPage = lazy(() =>
  import('@/features/worship-scheduling/worship-scheduling-page').then((m) => ({
    default: m.WorshipSchedulingPage,
  })),
);
const WorshipRepertoirePage = lazy(() =>
  import('@/features/worship-repertoire/worship-repertoire-page').then((m) => ({
    default: m.WorshipRepertoirePage,
  })),
);
const SongChartPage = lazy(() =>
  import('@/features/worship-chord-editor/song-chart-page').then((m) => ({
    default: m.SongChartPage,
  })),
);
const ServiceChartsPage = lazy(() =>
  import('@/features/worship-chord-editor/service-charts-page').then((m) => ({
    default: m.ServiceChartsPage,
  })),
);
const KidsPage = lazy(() =>
  import('@/features/kids/kids-page').then((m) => ({ default: m.KidsPage })),
);
const KidsCheckinShortcutPage = lazy(() =>
  import('@/features/kids/kids-checkin-shortcut-page').then((m) => ({
    default: m.KidsCheckinShortcutPage,
  })),
);
const KidsAlertsPage = lazy(() =>
  import('@/features/kids/kids-alerts-page').then((m) => ({ default: m.KidsAlertsPage })),
);
const KidsTeamPage = lazy(() =>
  import('@/features/kids/kids-team-page').then((m) => ({ default: m.KidsTeamPage })),
);
const KidsSchedulingPage = lazy(() =>
  import('@/features/kids-scheduling/kids-scheduling-page').then((m) => ({
    default: m.KidsSchedulingPage,
  })),
);
const UsersPage = lazy(() =>
  import('@/features/users/users-page').then((m) => ({ default: m.UsersPage })),
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh items-center justify-center bg-bg px-4 text-sm text-muted"
    >
      Carregando...
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/worship/team" element={<WorshipTeamPage />} />
          <Route path="/worship/team/me" element={<Navigate to="/worship/team" replace />} />
          <Route path="/me" element={<Navigate to="/worship/team" replace />} />
          <Route path="/worship/schedules" element={<WorshipSchedulingPage />} />
          <Route path="/worship/repertoire" element={<WorshipRepertoirePage />} />
          <Route path="/worship/repertoire/songs/:songId/chart" element={<SongChartPage />} />
          <Route
            path="/worship/repertoire/services/:serviceId/charts"
            element={<ServiceChartsPage />}
          />
          <Route path="/kids" element={<KidsPage />} />
          <Route path="/checkin" element={<KidsCheckinShortcutPage />} />
          <Route path="/checkin/:roomRef" element={<KidsCheckinShortcutPage />} />
          <Route path="/kids/schedules" element={<KidsSchedulingPage />} />
          <Route path="/kids/team" element={<KidsTeamPage />} />
          <Route path="/kids/alerts" element={<KidsAlertsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/profile" element={<MyProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
