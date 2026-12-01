import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./i18n/index.js";
import { AuthProvider, useAuth } from "./lib/auth.js";
import { LandingPage } from "./pages/LandingPage.js";

const LoginPage = lazy(() =>
  import("./pages/LoginPage.js").then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import("./pages/RegisterPage.js").then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/ForgotPasswordPage.js").then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import("./pages/ResetPasswordPage.js").then((m) => ({ default: m.ResetPasswordPage })),
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage.js").then((m) => ({ default: m.DashboardPage })),
);
const TestNewPage = lazy(() =>
  import("./pages/TestNewPage.js").then((m) => ({ default: m.TestNewPage })),
);
const TestDetailPage = lazy(() =>
  import("./pages/TestDetailPage.js").then((m) => ({ default: m.TestDetailPage })),
);
const AttemptPage = lazy(() =>
  import("./pages/AttemptPage.js").then((m) => ({ default: m.AttemptPage })),
);
const ResultPage = lazy(() =>
  import("./pages/ResultPage.js").then((m) => ({ default: m.ResultPage })),
);
const ProgressPage = lazy(() =>
  import("./pages/ProgressPage.js").then((m) => ({ default: m.ProgressPage })),
);
const PublicTestPage = lazy(() =>
  import("./pages/PublicTestPage.js").then((m) => ({ default: m.PublicTestPage })),
);
const CompanyResultsPage = lazy(() =>
  import("./pages/CompanyResultsPage.js").then((m) => ({ default: m.CompanyResultsPage })),
);
const CompanyReviewPage = lazy(() =>
  import("./pages/CompanyReviewPage.js").then((m) => ({ default: m.CompanyReviewPage })),
);
const CompanySharePage = lazy(() =>
  import("./pages/CompanySharePage.js").then((m) => ({ default: m.CompanySharePage })),
);
const CompanyAttemptPage = lazy(() =>
  import("./pages/CompanyAttemptPage.js").then((m) => ({ default: m.CompanyAttemptPage })),
);
const PrivacyPage = lazy(() =>
  import("./pages/LegalPages.js").then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import("./pages/LegalPages.js").then((m) => ({ default: m.TermsPage })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage.js").then((m) => ({ default: m.SettingsPage })),
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage.js").then((m) => ({ default: m.ProfilePage })),
);
const PublicProfilePage = lazy(() =>
  import("./pages/ProfilePage.js").then((m) => ({ default: m.PublicProfilePage })),
);
const FeedbackPage = lazy(() =>
  import("./pages/FeedbackPage.js").then((m) => ({ default: m.FeedbackPage })),
);
const AdminFeedbackPage = lazy(() =>
  import("./pages/AdminFeedbackPage.js").then((m) => ({ default: m.AdminFeedbackPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="p-8 text-center">Chargement…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<div className="p-8 text-center">Chargement…</div>}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/dashboard"
                element={
                  <RequireAuth>
                    <DashboardPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/tests/new"
                element={
                  <RequireAuth>
                    <TestNewPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/tests/:id"
                element={
                  <RequireAuth>
                    <TestDetailPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/attempts/:attemptId"
                element={
                  <RequireAuth>
                    <AttemptPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/attempts/:attemptId/result"
                element={
                  <RequireAuth>
                    <ResultPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/progress"
                element={
                  <RequireAuth>
                    <ProgressPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/settings"
                element={
                  <RequireAuth>
                    <SettingsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/profile"
                element={
                  <RequireAuth>
                    <ProfilePage />
                  </RequireAuth>
                }
              />
              <Route path="/profile/:id" element={<PublicProfilePage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route
                path="/admin/feedback"
                element={
                  <RequireAuth>
                    <AdminFeedbackPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/company/tests/:id/review"
                element={
                  <RequireAuth>
                    <CompanyReviewPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/company/tests/:id/share"
                element={
                  <RequireAuth>
                    <CompanySharePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/company/attempts/:attemptId"
                element={
                  <RequireAuth>
                    <CompanyAttemptPage />
                  </RequireAuth>
                }
              />
              <Route path="/t/:token" element={<PublicTestPage />} />
              <Route path="/legal/privacy" element={<PrivacyPage />} />
              <Route path="/legal/terms" element={<TermsPage />} />
              <Route
                path="/tests/:id/results"
                element={
                  <RequireAuth>
                    <CompanyResultsPage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
