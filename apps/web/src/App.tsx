import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthCallbackPage } from '@/features/auth/auth-callback-page';
import { AuthProvider } from '@/features/auth/auth-context';
import { LoginPage } from '@/features/auth/login-page';
import { ProtectedRoute } from '@/features/auth/protected-route';
import { HomePage } from '@/features/home/home-page';
import { KidsAlertsPage } from '@/features/kids/kids-alerts-page';
import { KidsPage } from '@/features/kids/kids-page';
import { PrivacyPolicyPage } from '@/features/legal/privacy-policy-page';
import { MyProfilePage } from '@/features/people/my-profile-page';
import { PeoplePage } from '@/features/people/people-page';
import { WorshipRepertoirePage } from '@/features/worship-repertoire/worship-repertoire-page';
import { WorshipSchedulingPage } from '@/features/worship-scheduling/worship-scheduling-page';
import { WorshipTeamPage } from '@/features/worship-team/worship-team-page';

export function AppRoutes() {
  return (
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
        <Route path="/kids" element={<KidsPage />} />
        <Route path="/kids/alerts" element={<KidsAlertsPage />} />
        <Route path="/profile" element={<MyProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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
